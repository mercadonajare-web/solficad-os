/* ==========================================================================
   SOLFICAD OS v3.0 — Módulos Nivel Bitrix24
   (Robots de Automatización · Tareas + Cronómetro · Calendario Fiscal · BI)
   ========================================================================== */

import { TASK_STATUSES, ROBOT_TRIGGERS, ROBOT_ACTIONS, STAGES } from "./store.js?v=320";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mxn = (n, d = 0) => (Number(n) || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: d, maximumFractionDigits: d });
const fmtLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => fmtLocalIso(new Date());
const offsetIso = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return fmtLocalIso(d); };
const isActiveClient = (c) => (c?.status || "activo") !== "inactivo";

export function fmtDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function fmtHoursShort(totalSeconds) {
  const h = (Number(totalSeconds) || 0) / 3600;
  return h < 0.1 && totalSeconds > 0 ? "<0.1h" : `${h.toFixed(1)}h`;
}

function interpolate(tpl, entity) {
  const name = entity?.empresa || "Cliente / Prospecto";
  const contact = entity?.contacto || "";
  return String(tpl || "").replace(/\{empresa\}/g, name).replace(/\{contacto\}/g, contact);
}

/* ==========================================================================
   1. MOTOR REAL DE AUTOMATIZACIÓN (ROBOTS TIPO BITRIX24)
   ========================================================================== */
export function executeRobots(ctx, triggerKey, entity = {}) {
  const { state, store, persist, toast, pushFeed } = ctx;
  const matched = (state.robots || []).filter((r) => r.enabled && r.trigger === triggerKey);
  if (!matched.length) return 0;

  let ran = 0;
  const entityKind = triggerKey.startsWith("matrix:") ? "client" : "prospect";
  const due = (days) => offsetIso(Number(days) || 0);

  matched.forEach((robot) => {
    const title = interpolate(robot.payloadTitle || robot.name, entity);
    const note = interpolate(robot.payloadNote || "", entity);
    const targetDue = due(robot.dueOffsetDays ?? 1);

    if (robot.action === "create_task") {
      state.tasks = state.tasks || [];
      state.tasks.unshift({
        id: store.uid("tsk"),
        isExample: false,
        title,
        description: note || `Generada automáticamente por el robot "${robot.name}".`,
        status: "pendiente",
        priority: robot.priority || "media",
        assignee: robot.assignee || "Emmanuel",
        dueDate: targetDue,
        linkedType: entity.id ? entityKind : "",
        linkedId: entity.id || "",
        linkedLabel: entity.empresa || "",
        secondsLogged: 0,
        subtasks: [],
        createdByRobot: robot.name
      });
    } else if (robot.action === "create_event") {
      state.events = state.events || [];
      state.events.unshift({
        id: store.uid("evt"),
        title,
        date: targetDue,
        time: robot.eventTime || "10:00",
        type: "seguimiento",
        assignee: robot.assignee || "Emmanuel",
        linkedLabel: entity.empresa || "",
        notes: note || `Agendado por el robot "${robot.name}".`
      });
    } else if (robot.action === "set_followup" && entityKind === "prospect" && entity.id) {
      const p = state.prospects.find((x) => x.id === entity.id);
      if (p) {
        p.nextFollowUp = targetDue;
        p.followUpLabel = title;
      }
    }

    robot.runs = (Number(robot.runs) || 0) + 1;
    robot.lastRunAt = store.timestamp();
    ran += 1;

    pushFeed("robot", `🤖 Robot: ${robot.name}`, `${title}${entity.empresa ? ` · ${entity.empresa}` : ""}`, entity.id ? `${entityKind}:${entity.id}` : "");
  });

  persist();
  if (ran > 0) {
    toast(`🤖 ${ran} robot${ran > 1 ? "s" : ""} ejecutado${ran > 1 ? "s" : ""}`);
  }
  return ran;
}

/* ==========================================================================
   2. CENTRO DE TAREAS (Lista | Kanban | Plazos + Cronómetro Real)
   ========================================================================== */
export function renderTasksView(ctx, uiState) {
  const { state, timer, startTimer, stopTimer, persist, toast, pushFeed, openTaskModal, openEntity, bindTaskLinks } = ctx;
  const container = document.getElementById("tasksMount");
  if (!container) return;

  const tasks = state.tasks || [];
  const q = (uiState.search || "").trim().toLowerCase();
  const owner = uiState.owner || "Todos";
  const statusF = uiState.status || "Todos";

  const filtered = tasks.filter((t) => {
    const mQ = !q || (t.title || "").toLowerCase().includes(q) || (t.linkedLabel || "").toLowerCase().includes(q);
    const mO = owner === "Todos" || t.assignee === owner;
    const mS = statusF === "Todos" || (statusF === "abiertas" ? t.status !== "completada" : t.status === statusF);
    return mQ && mO && mS;
  });

  // KPIs
  const today = todayIso();
  const openCount = tasks.filter((t) => t.status !== "completada").length;
  const overdueCount = tasks.filter((t) => t.status !== "completada" && t.dueDate && t.dueDate < today).length;
  const totalSec = tasks.reduce((s, t) => s + (Number(t.secondsLogged) || 0), 0) + (timer.activeTaskId ? timer.sessionElapsed : 0);
  const doneCount = tasks.filter((t) => t.status === "completada").length;

  const setKpi = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setKpi("tKpiOpen", String(openCount));
  setKpi("tKpiOverdue", String(overdueCount));
  setKpi("tKpiHours", fmtHoursShort(totalSec));
  setKpi("tKpiDone", String(doneCount));

  const renderTaskCard = (t, compact = false) => {
    const isRunning = timer.activeTaskId === t.id;
    const liveSec = (Number(t.secondsLogged) || 0) + (isRunning ? timer.sessionElapsed : 0);
    const subDone = (t.subtasks || []).filter((s) => s.done).length;
    const subTot = (t.subtasks || []).length;
    const dueCls = !t.dueDate || t.status === "completada" ? "due-ok" : t.dueDate < today ? "due-overdue" : t.dueDate === today ? "due-today" : "due-ok";
    const dueTxt = !t.dueDate ? "Sin fecha" : t.dueDate === today ? "Hoy" : t.dueDate < today ? `Vencida (${t.dueDate.slice(5)})` : t.dueDate.slice(5);
    const nextStatus = t.status === "completada" ? "pendiente" : "completada";

    return `
      <article class="task-card ${t.status === "completada" ? "is-done" : ""} ${isRunning ? "is-timing" : ""}" draggable="true" data-task-id="${esc(t.id)}">
        <div class="task-card-top">
          <button type="button" class="task-chk-btn ${t.status === "completada" ? "checked" : ""}" data-task-toggle="${esc(t.id)}" data-next-status="${nextStatus}" title="Marcar completada">${t.status === "completada" ? "✓" : ""}</button>
          <span class="prio-dot prio-${esc(t.priority || "media")}" title="Prioridad ${esc(t.priority || "media")}"></span>
          <strong class="task-title" data-task-edit="${esc(t.id)}">${esc(t.title)}</strong>
        </div>
        ${!compact && t.description ? `<p class="task-desc">${esc(t.description)}</p>` : ""}
        <div class="task-meta">
          ${t.linkedLabel ? `<button type="button" class="task-link-chip" data-task-entity="${esc(t.linkedType)}:${esc(t.linkedId)}">${t.linkedType === "client" ? "🏢" : "🎯"} ${esc(t.linkedLabel)}</button>` : ""}
          ${subTot ? `<span class="exp-pill">Subtareas ${subDone}/${subTot}</span>` : ""}
          ${t.createdByRobot ? `<span class="exp-pill exp-robot">🤖 Robot</span>` : ""}
        </div>
        <div class="task-foot">
          <span class="owner-chip ${t.assignee === "Luis Manuel" ? "owner-LM" : t.assignee === "Mayra" ? "owner-MA" : ""}">${esc(t.assignee || "Emmanuel")}</span>
          <span class="${dueCls}">${esc(dueTxt)}</span>
          <button type="button" class="timer-mini-btn ${isRunning ? "is-live" : ""}" data-task-timer="${esc(t.id)}" title="${isRunning ? "Pausar cronómetro" : "Iniciar cronómetro"}">
            ${isRunning ? "■" : "▶"} <span class="mono-num">${fmtDuration(liveSec)}</span>
          </button>
        </div>
      </article>
    `;
  };

  if (uiState.mode === "kanban") {
    container.innerHTML = `
      <div class="tasks-kanban">
        ${TASK_STATUSES.map((st) => {
          const items = filtered.filter((t) => t.status === st.id);
          return `
            <div class="tk-col" data-tk-status="${st.id}">
              <div class="k-col-head"><div><strong>${st.label}</strong></div><span class="k-count">${items.length}</span></div>
              <div class="tk-col-body">
                ${items.length ? items.map((t) => renderTaskCard(t, true)).join("") : `<div class="k-empty">Arrastra aquí</div>`}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  } else if (uiState.mode === "plazos") {
    const plus7 = offsetIso(7);
    const buckets = [
      { id: "vencidas", label: "Vencidas", tone: "tc-terra", items: filtered.filter((t) => t.status !== "completada" && t.dueDate && t.dueDate < today) },
      { id: "hoy",      label: "Para Hoy", tone: "tc-brass", items: filtered.filter((t) => t.status !== "completada" && t.dueDate === today) },
      { id: "semana",   label: "Próximos 7 días", tone: "tc-ink", items: filtered.filter((t) => t.status !== "completada" && t.dueDate && t.dueDate > today && t.dueDate <= plus7) },
      { id: "futuras",  label: "Más adelante / Sin fecha", tone: "tc-sage", items: filtered.filter((t) => t.status !== "completada" && (!t.dueDate || t.dueDate > plus7)) }
    ];
    container.innerHTML = `
      <div class="plazos-grid">
        ${buckets.map((b) => `
          <div class="triage-card ${b.tone}">
            <div class="triage-head"><div><strong>${b.label}</strong></div><span class="t-count">${b.items.length}</span></div>
            <div class="plazos-list">
              ${b.items.length ? b.items.map((t) => renderTaskCard(t, true)).join("") : `<div class="triage-empty">Sin tareas en este plazo.</div>`}
            </div>
          </div>
        `).join("")}
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="list-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:36px;"></th>
              <th>Tarea / Cliente vinculado</th>
              <th>Estado</th>
              <th>Socio</th>
              <th>Prioridad</th>
              <th>Vence</th>
              <th class="r">Tiempo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map((t) => {
              const isRunning = timer.activeTaskId === t.id;
              const liveSec = (Number(t.secondsLogged) || 0) + (isRunning ? timer.sessionElapsed : 0);
              const dueCls = !t.dueDate || t.status === "completada" ? "due-ok" : t.dueDate < today ? "due-overdue" : t.dueDate === today ? "due-today" : "due-ok";
              const stObj = TASK_STATUSES.find((x) => x.id === t.status) || TASK_STATUSES[0];
              return `
                <tr class="${t.status === "completada" ? "row-done" : ""}">
                  <td><button type="button" class="task-chk-btn ${t.status === "completada" ? "checked" : ""}" data-task-toggle="${esc(t.id)}" data-next-status="${t.status === "completada" ? "pendiente" : "completada"}">${t.status === "completada" ? "✓" : ""}</button></td>
                  <td>
                    <strong class="task-title" data-task-edit="${esc(t.id)}">${esc(t.title)}</strong>
                    ${t.linkedLabel ? `<br/><button type="button" class="task-link-inline" data-task-entity="${esc(t.linkedType)}:${esc(t.linkedId)}">${t.linkedType === "client" ? "🏢" : "🎯"} ${esc(t.linkedLabel)}</button>` : ""}
                    ${t.createdByRobot ? ` <span class="exp-pill exp-robot">🤖 ${esc(t.createdByRobot)}</span>` : ""}
                  </td>
                  <td><span class="exp-pill st-tsk-${esc(t.status)}">${esc(stObj.label)}</span></td>
                  <td><span class="owner-chip ${t.assignee === "Luis Manuel" ? "owner-LM" : t.assignee === "Mayra" ? "owner-MA" : ""}">${esc(t.assignee)}</span></td>
                  <td><span class="prio-label prio-txt-${esc(t.priority || "media")}">${esc(t.priority || "media")}</span></td>
                  <td><span class="${dueCls}">${esc(t.dueDate || "Sin fecha")}</span></td>
                  <td class="r">
                    <button type="button" class="timer-mini-btn ${isRunning ? "is-live" : ""}" data-task-timer="${esc(t.id)}">
                      ${isRunning ? "■" : "▶"} <span class="mono-num">${fmtDuration(liveSec)}</span>
                    </button>
                  </td>
                  <td><button type="button" class="btn btn-outline btn-sm" data-task-edit="${esc(t.id)}">Abrir</button></td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:26px;">No hay tareas que coincidan con el filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  // Bind task actions
  container.querySelectorAll("[data-task-toggle]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-task-toggle");
      const nextSt = btn.getAttribute("data-next-status");
      const t = state.tasks.find((x) => x.id === id);
      if (!t) return;
      if (nextSt === "completada" && timer.activeTaskId === t.id) stopTimer();
      t.status = nextSt;
      pushFeed("task", nextSt === "completada" ? "✓ Tarea completada" : "↺ Tarea reabierta", `${t.title}${t.linkedLabel ? ` · ${t.linkedLabel}` : ""}`, t.linkedId ? `${t.linkedType}:${t.linkedId}` : "");
      persist();
      renderTasksView(ctx, uiState);
    };
  });

  container.querySelectorAll("[data-task-timer]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-task-timer");
      if (timer.activeTaskId === id) {
        stopTimer();
        toast("Cronómetro guardado en la tarea.");
      } else {
        startTimer(id);
      }
      renderTasksView(ctx, uiState);
    };
  });

  container.querySelectorAll("[data-task-edit]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      const t = state.tasks.find((x) => x.id === el.getAttribute("data-task-edit"));
      if (t) openTaskModal(t);
    };
  });

  container.querySelectorAll("[data-task-entity]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      const val = el.getAttribute("data-task-entity") || "";
      const [kind, id] = val.split(":");
      if (kind && id) openEntity(kind, id);
    };
  });

  // Drag & drop in Kanban
  if (uiState.mode === "kanban") {
    container.querySelectorAll(".task-card").forEach((card) => {
      card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/task-id", card.getAttribute("data-task-id")));
    });
    container.querySelectorAll(".tk-col").forEach((col) => {
      col.ondragover = (e) => { e.preventDefault(); col.classList.add("drag-over"); };
      col.ondragleave = () => col.classList.remove("drag-over");
      col.ondrop = (e) => {
        e.preventDefault();
        col.classList.remove("drag-over");
        const tid = e.dataTransfer.getData("text/task-id");
        const newSt = col.getAttribute("data-tk-status");
        const t = state.tasks.find((x) => x.id === tid);
        if (!t || t.status === newSt) return;
        t.status = newSt;
        persist();
        renderTasksView(ctx, uiState);
        toast(`Tarea → ${TASK_STATUSES.find((s) => s.id === newSt)?.label}`);
      };
    });
  }

  if (typeof bindTaskLinks === "function") bindTaskLinks();
}

/* ==========================================================================
   3. CALENDARIO INTEGRADO (Hitos SAT / Jalisco + e.firma + Tareas + CRM + Citas)
   ========================================================================== */
const MONTH_NAMES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const DAY_NAMES = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];

function buildCalendarItems(state, year, month) {
  const ym = `${year}-${String(month + 1).padStart(2, "0")}`;
  const items = [];
  const push = (date, kind, title, sub = "", ref = "") => {
    if (!date || !date.startsWith(ym)) return;
    items.push({ date, kind, title, sub, ref });
  };

  // Hitos oficiales mensuales de SOLFICAD / Jalisco / SAT
  push(`${ym}-05`, "fiscal", "Día 05 · Corte mensual", "Recibir CFDI, bancos e incidencias de nómina");
  push(`${ym}-10`, "fiscal", "Día 10 · Pre-Cierre SOLFICAD", "Envío de estimados antes de ISN y SAT");
  push(`${ym}-12`, "fiscal", "Día 12 · ISN Jalisco", "Fecha límite estatal Impuesto Sobre Nómina");
  push(`${ym}-15`, "fiscal", "Día 15 · Acuses y 32-D", "Entrega de declaraciones y carpeta digital");
  push(`${ym}-17`, "fiscal", "Día 17 · Límite Federal SAT", "Más días hábiles según 6° dígito numérico del RFC");

  // Vencimientos e.firma y CSD (solo clientes activos)
  (state.clients || []).filter(isActiveClient).forEach((c) => {
    if (c.efirmaExp) push(c.efirmaExp, "alerta", `Vence e.firma: ${c.empresa}`, c.rfc || "", `client:${c.id}`);
    if (c.csdExp) push(c.csdExp, "alerta", `Vence CSD: ${c.empresa}`, c.rfc || "", `client:${c.id}`);
  });

  // Tareas con fecha
  (state.tasks || []).forEach((t) => {
    if (t.status !== "completada" && t.dueDate) {
      push(t.dueDate, "tarea", t.title, `${t.assignee}${t.linkedLabel ? ` · ${t.linkedLabel}` : ""}`, t.linkedId ? `${t.linkedType}:${t.linkedId}` : "");
    }
  });

  // Seguimientos CRM (excluir Ganados y Perdidos)
  (state.prospects || []).forEach((p) => {
    if (p.etapa !== "Cerrado" && p.etapa !== "Perdido" && p.nextFollowUp) {
      push(p.nextFollowUp, "crm", `Seguimiento: ${p.empresa}`, p.followUpLabel || p.etapa, `prospect:${p.id}`);
    }
  });

  // Citas / eventos propios
  (state.events || []).forEach((ev) => {
    if (ev.date) push(ev.date, "cita", `${ev.time ? `${ev.time} · ` : ""}${ev.title}`, `${ev.assignee || "Emmanuel"}${ev.linkedLabel ? ` · ${ev.linkedLabel}` : ""}`, "");
  });

  return items;
}

export function renderCalendarView(ctx, calState) {
  const { state, openEventModal, openEntity } = ctx;
  const gridEl = document.getElementById("calendarGrid");
  const titleEl = document.getElementById("calMonthTitle");
  const detailEl = document.getElementById("calDayDetail");
  if (!gridEl || !titleEl || !detailEl) return;

  const { year, month, selectedDate } = calState;
  titleEl.textContent = `${MONTH_NAMES[month]} ${year}`;
  const items = buildCalendarItems(state, year, month);
  const byDate = {};
  items.forEach((it) => { (byDate[it.date] = byDate[it.date] || []).push(it); });

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayIso();

  let html = DAY_NAMES.map((d) => `<div class="cal-dow">${d}</div>`).join("");
  for (let i = 0; i < startOffset; i++) {
    html += `<div class="cal-cell is-pad"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayItems = byDate[iso] || [];
    const cls = ["cal-cell", iso === today ? "is-today" : "", iso === selectedDate ? "is-selected" : ""].filter(Boolean).join(" ");
    html += `
      <button type="button" class="${cls}" data-cal-day="${iso}">
        <span class="cal-num">${d}</span>
        <div class="cal-pills">
          ${dayItems.slice(0, 3).map((it) => `<span class="cal-pill cal-${it.kind}">${esc(it.title)}</span>`).join("")}
          ${dayItems.length > 3 ? `<span class="cal-more">+${dayItems.length - 3} más</span>` : ""}
        </div>
      </button>
    `;
  }
  gridEl.innerHTML = html;

  gridEl.querySelectorAll("[data-cal-day]").forEach((btn) => {
    btn.onclick = () => {
      calState.selectedDate = btn.getAttribute("data-cal-day");
      renderCalendarView(ctx, calState);
    };
  });

  // Panel derecho del día seleccionado
  const selItems = byDate[selectedDate] || [];
  const labelMap = { fiscal: "Hito Fiscal", alerta: "Alerta SAT", tarea: "Tarea", crm: "Seguimiento CRM", cita: "Cita" };
  detailEl.innerHTML = `
    <div class="cal-detail-head">
      <div>
        <span class="eyebrow">Agenda del día</span>
        <h3>${esc(selectedDate)}</h3>
      </div>
      <button type="button" class="btn btn-terra btn-sm" id="calAddForDayBtn">+ Cita</button>
    </div>
    <div class="cal-detail-list">
      ${selItems.length ? selItems.map((it) => `
        <div class="cal-detail-item cal-border-${it.kind}">
          <span class="cal-kind-tag cal-${it.kind}">${labelMap[it.kind] || it.kind}</span>
          <strong>${esc(it.title)}</strong>
          ${it.sub ? `<small>${esc(it.sub)}</small>` : ""}
          ${it.ref ? `<button type="button" class="task-link-inline" data-cal-ref="${esc(it.ref)}">Abrir ficha →</button>` : ""}
        </div>
      `).join("") : `<div class="triage-empty">Sin compromisos programados para esta fecha.</div>`}
    </div>
  `;
  const addBtn = document.getElementById("calAddForDayBtn");
  if (addBtn) addBtn.onclick = () => openEventModal(selectedDate);
  detailEl.querySelectorAll("[data-cal-ref]").forEach((btn) => {
    btn.onclick = () => {
      const [kind, id] = (btn.getAttribute("data-cal-ref") || "").split(":");
      if (kind && id) openEntity(kind, id);
    };
  });
}

/* ==========================================================================
   4. AUTOMATION STUDIO (ROBOTS)
   ========================================================================== */
export function renderRobotsView(ctx) {
  const { state, persist, toast, executeSampleRobot } = ctx;
  const grid = document.getElementById("robotsGrid");
  if (!grid) return;

  const robots = state.robots || [];
  const totalRuns = robots.reduce((s, r) => s + (Number(r.runs) || 0), 0);
  const activeCount = robots.filter((r) => r.enabled).length;

  const elA = document.getElementById("rKpiActive"); if (elA) elA.textContent = String(activeCount);
  const elR = document.getElementById("rKpiRuns"); if (elR) elR.textContent = String(totalRuns);
  const elT = document.getElementById("rKpiTotal"); if (elT) elT.textContent = String(robots.length);

  grid.innerHTML = robots.length ? robots.map((r) => {
    const trg = ROBOT_TRIGGERS.find((t) => t.key === r.trigger)?.label || r.trigger;
    const act = ROBOT_ACTIONS.find((a) => a.key === r.action)?.label || r.action;
    return `
      <article class="robot-card ${r.enabled ? "is-on" : "is-off"}">
        <div class="robot-head">
          <div>
            <span class="robot-trigger-pill">${esc(trg)}</span>
            <h3>${esc(r.name)}</h3>
          </div>
          <label class="sw-toggle" title="Activar o pausar robot">
            <input type="checkbox" data-robot-toggle="${esc(r.id)}" ${r.enabled ? "checked" : ""} />
            <span class="sw-track"></span>
          </label>
        </div>
        <div class="robot-flow">
          <div class="rf-step"><strong>Cuando ocurra:</strong> ${esc(trg)}</div>
          <div class="rf-arrow">↓</div>
          <div class="rf-step"><strong>Entonces:</strong> ${esc(act)} · <em>${esc(r.payloadTitle || "")}</em></div>
          <div class="rf-meta">
            <span>Responsable: <b>${esc(r.assignee || "Emmanuel")}</b></span>
            <span>Plazo: <b>+${Number(r.dueOffsetDays ?? 0)}d</b></span>
          </div>
        </div>
        <div class="robot-foot">
          <span class="mono-num" style="font-size:0.7rem;color:var(--muted);">Ejecuciones: <strong>${Number(r.runs) || 0}</strong>${r.lastRunAt ? ` · Últ.: ${esc(r.lastRunAt)}` : ""}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" data-robot-test="${esc(r.id)}">▶ Probar</button>
            <button type="button" class="btn btn-ghost-danger btn-sm" data-robot-del="${esc(r.id)}">Eliminar</button>
          </div>
        </div>
      </article>
    `;
  }).join("") : `<div class="k-empty" style="grid-column:1/-1;padding:34px;">Sin robots configurados aún. Crea tu primera regla con <strong>+ Nuevo Robot</strong>.</div>`;

  grid.querySelectorAll("[data-robot-toggle]").forEach((cb) => {
    cb.onchange = () => {
      const r = state.robots.find((x) => x.id === cb.getAttribute("data-robot-toggle"));
      if (!r) return;
      r.enabled = cb.checked;
      persist();
      renderRobotsView(ctx);
      toast(`${r.name} ${r.enabled ? "activado" : "pausado"}.`);
    };
  });

  grid.querySelectorAll("[data-robot-test]").forEach((btn) => {
    btn.onclick = () => {
      const r = state.robots.find((x) => x.id === btn.getAttribute("data-robot-test"));
      if (!r) return;
      executeSampleRobot(r);
      renderRobotsView(ctx);
    };
  });

  grid.querySelectorAll("[data-robot-del]").forEach((btn) => {
    btn.onclick = () => {
      const r = state.robots.find((x) => x.id === btn.getAttribute("data-robot-del"));
      if (!r || !confirm(`¿Eliminar el robot "${r.name}"?`)) return;
      state.robots = state.robots.filter((x) => x.id !== r.id);
      persist();
      renderRobotsView(ctx);
      toast("Robot eliminado.");
    };
  });
}

/* ==========================================================================
   5. ANALÍTICA BI (Embudo · Orígenes · Rentabilidad/Hora · Meta 70/30)
   ========================================================================== */
export function renderAnalyticsView(ctx) {
  const { state, timer } = ctx;
  const mount = document.getElementById("analyticsMount");
  if (!mount) return;

  const clients = (state.clients || []).filter(isActiveClient);
  const prospects = state.prospects || [];
  const tasks = state.tasks || [];

  const rev = clients.reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const papaPct = Number(state.settings?.papaShare ?? 70) / 100;
  const emmPct = Number(state.settings?.emmanuelShare ?? 30) / 100;
  const emmAmount = Math.round(rev * emmPct);
  const goal = Number(state.settings?.emmanuelGoal || 6000);
  const goalPct = goal > 0 ? Math.min(100, Math.round((emmAmount / goal) * 100)) : 0;
  const gapMxn = Math.max(0, goal - emmAmount);
  const newBillingNeeded = emmPct > 0 ? Math.ceil(gapMxn / emmPct) : 0;
  const clientsNeeded = Math.ceil(newBillingNeeded / 5000);

  // Panel 1: Embudo CRM (6 etapas + tasa de cierre y perdidos)
  const funnelRows = STAGES.map((st) => {
    const items = prospects.filter((p) => p.etapa === st.id);
    const val = st.id === "Cerrado"
      ? clients.reduce((s, c) => s + (Number(c.iguala) || 0), 0)
      : items.reduce((s, p) => s + (Number(p.igualaEst) || 0), 0);
    return { label: st.label, count: items.length, val, prob: st.prob || 0 };
  });
  const maxFunnel = Math.max(1, ...funnelRows.map((r) => r.count));
  const lostCount = prospects.filter((p) => p.etapa === "Perdido").length;
  const wonCount = prospects.filter((p) => p.etapa === "Cerrado").length;
  const decided = wonCount + lostCount;
  const winRate = decided > 0 ? Math.round((wonCount / decided) * 100) : 0;

  // Panel 2: Orígenes de leads
  const originMap = {};
  prospects.forEach((p) => {
    const k = p.origen || "Sin origen";
    originMap[k] = originMap[k] || { label: k, count: 0, won: 0, value: 0 };
    originMap[k].count += 1;
    originMap[k].value += Number(p.igualaEst) || 0;
    if (p.etapa === "Cerrado") originMap[k].won += 1;
  });
  const originRows = Object.values(originMap).sort((a, b) => b.value - a.value);
  const maxOrigin = Math.max(1, ...originRows.map((r) => r.value));

  // Panel 3: Rentabilidad por hora por cliente (Iguala / Horas registradas en Tareas)
  const profRows = clients.map((c) => {
    const sec = tasks
      .filter((t) => t.linkedType === "client" && t.linkedId === c.id)
      .reduce((s, t) => s + (Number(t.secondsLogged) || 0) + (timer.activeTaskId === t.id ? timer.sessionElapsed : 0), 0);
    const hrs = sec / 3600;
    const rate = hrs > 0 ? Math.round((Number(c.iguala) || 0) / hrs) : null;
    return { id: c.id, empresa: c.empresa, iguala: Number(c.iguala) || 0, sec, hrs, rate };
  }).sort((a, b) => (b.rate || 0) - (a.rate || 0));
  const maxRate = Math.max(500, ...profRows.map((r) => r.rate || 0));

  // SVG Donut para meta 70/30
  const circ = 2 * Math.PI * 44;
  const strokeDash = `${(goalPct / 100) * circ} ${circ}`;

  mount.innerHTML = `
    <div class="bi-grid">
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Conversión Comercial · 6 Etapas</span><h3>Embudo de Ventas CRM</h3></div>
          <span class="t-count">${prospects.length - lostCount} activos · ${lostCount} perd. · Cierre ${winRate}%</span>
        </div>
        <div class="bi-bars">
          ${funnelRows.map((r, i) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl"><strong>${esc(r.label)} <span style="color:var(--muted);font-weight:400;">(${Math.round(r.prob * 100)}%)</span></strong><small>${r.count} · ${mxn(r.val)}</small></div>
              <div class="bi-track"><div class="bi-fill bi-tone-${i % 5}" style="width:${Math.max(r.count ? 10 : 0, Math.round((r.count / maxFunnel) * 100))}%"></div></div>
            </div>
          `).join("")}
        </div>
      </section>

      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Canales de Captación</span><h3>Rendimiento por Origen</h3></div>
          <span class="t-count">${originRows.length} canales</span>
        </div>
        <div class="bi-bars">
          ${originRows.length ? originRows.map((r) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl"><strong>${esc(r.label)}</strong><small>${r.count} lead(s) · ${mxn(r.value)} (${r.won} ganado)</small></div>
              <div class="bi-track"><div class="bi-fill bi-sage" style="width:${Math.max(10, Math.round((r.value / maxOrigin) * 100))}%"></div></div>
            </div>
          `).join("") : `<div class="triage-empty">Agrega prospectos en el CRM para medir tus canales.</div>`}
        </div>
      </section>

      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Control de Esfuerzo</span><h3>Rentabilidad por Hora (Cliente)</h3></div>
          <span class="t-count">Iguala ÷ Horas</span>
        </div>
        <div class="bi-bars">
          ${profRows.length ? profRows.map((r) => {
            const pct = r.rate ? Math.min(100, Math.round((r.rate / maxRate) * 100)) : 4;
            const tone = r.rate === null ? "bi-muted" : r.rate >= 800 ? "bi-sage" : r.rate >= 450 ? "bi-brass" : "bi-terra";
            return `
              <div class="bi-bar-row">
                <div class="bi-bar-lbl">
                  <strong>${esc(r.empresa)}</strong>
                  <small>${mxn(r.iguala)} ÷ ${fmtHoursShort(r.sec)} = <b>${r.rate ? `${mxn(r.rate)}/h` : "Sin horas"}</b></small>
                </div>
                <div class="bi-track"><div class="bi-fill ${tone}" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join("") : `<div class="triage-empty">Registra tiempo en Tareas vinculadas a clientes para ver MXN/hora.</div>`}
        </div>
      </section>

      <section class="bi-card bi-goal-card">
        <div class="bi-head">
          <div><span class="eyebrow">Acuerdo Familiar Interno</span><h3>Reparto ${Math.round(papaPct * 100)}/${Math.round(emmPct * 100)} vs Meta</h3></div>
          <span class="mono-num" style="color:var(--gold);font-size:0.78rem;">Meta: ${mxn(goal)}</span>
        </div>
        <div class="bi-goal-body">
          <svg class="bi-donut" viewBox="0 0 110 110" aria-label="Avance de meta">
            <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(250,247,242,0.14)" stroke-width="11"/>
            <circle cx="55" cy="55" r="44" fill="none" stroke="#E5C675" stroke-width="11" stroke-linecap="round" stroke-dasharray="${strokeDash}" transform="rotate(-90 55 55)"/>
            <text x="55" y="53" text-anchor="middle" fill="#FFFDF9" font-family="Cormorant Garamond, serif" font-size="24" font-weight="600">${goalPct}%</text>
            <text x="55" y="69" text-anchor="middle" fill="#E5C675" font-family="IBM Plex Mono, monospace" font-size="7.5">DE META</text>
          </svg>
          <div class="bi-goal-stats">
            <div><span>Facturación activa</span><strong>${mxn(rev)} / mes</strong></div>
            <div><span>Luis Manuel (${Math.round(papaPct * 100)}%)</span><strong>${mxn(rev * papaPct)}</strong></div>
            <div><span>Emmanuel (${Math.round(emmPct * 100)}%)</span><strong style="color:var(--gold);">${mxn(emmAmount)}</strong></div>
            <div class="bi-gap-note">
              ${gapMxn > 0 ? `Te faltan <b>${mxn(gapMxn)}</b> para tu meta (~<b>${clientsNeeded}</b> PyME${clientsNeeded > 1 ? "s" : ""} Etapa 02 de $5,000 + IVA).` : `¡Meta mensual superada!`}
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}
