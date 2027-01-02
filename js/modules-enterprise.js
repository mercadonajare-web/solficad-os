/* ==========================================================================
   SOLFICAD OS v3.0 — Módulos Nivel Bitrix24
   (Robots de Automatización · Tareas + Cronómetro · Calendario Fiscal · BI)
   ========================================================================== */

import { TASK_STATUSES, ROBOT_TRIGGERS, ROBOT_ACTIONS, STAGES, MATRIX_COLS } from "./store.js?v=321";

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
   5. ANALÍTICA BI — SCORECARD EJECUTIVO DE DESPACHO CONTABLE (CAS · MÉXICO)
   (MRR · ARPC · Cobranza ECR · Salud 32-D · Día 10 / SAT · EHR · Retención ·
    Concentración de Cartera · Cuellos de Botella · Carga · Embudo y Canales)
   ========================================================================== */
function daysUntil(isoDate) {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / 86400000);
}

export function renderAnalyticsView(ctx) {
  const { state, timer } = ctx;
  const mount = document.getElementById("analyticsMount");
  if (!mount) return;

  const allClients = state.clients || [];
  const clients = allClients.filter(isActiveClient);
  const inactiveClients = allClients.length - clients.length;
  const prospects = state.prospects || [];
  const preList = state.preProspects || [];
  const tasks = state.tasks || [];

  // 1. MRR, ARR, ARPC y Concentración de Cartera
  const mrr = clients.reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const arr = mrr * 12;
  const arpc = clients.length > 0 ? Math.round(mrr / clients.length) : 0;
  const sortedByFee = [...clients].sort((a, b) => (Number(b.iguala) || 0) - (Number(a.iguala) || 0));
  const topClient = sortedByFee[0] || null;
  const topClientPct = mrr > 0 && topClient ? Math.round(((Number(topClient.iguala) || 0) / mrr) * 100) : 0;

  // Distribución por etapa
  const stageMix = { e1: 0, e2: 0, e3: 0 };
  clients.forEach((c) => {
    const et = String(c.etapa || "");
    if (et.includes("03") || Number(c.iguala) >= 7500) stageMix.e3 += 1;
    else if (et.includes("02") || Number(c.iguala) >= 4000) stageMix.e2 += 1;
    else stageMix.e1 += 1;
  });

  // 2. Efectividad de Cobranza Mensual (ECR)
  const collectedMrr = clients
    .filter((c) => (c.matrix || {}).cobro === "listo")
    .reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const pendingMrr = Math.max(0, mrr - collectedMrr);
  const ecrPct = mrr > 0 ? Math.round((collectedMrr / mrr) * 100) : 0;
  const ecrTone = clients.length === 0 ? "" : ecrPct >= 95 ? "kpi-sage" : ecrPct >= 75 ? "kpi-brass" : "kpi-warn";

  // 3. Salud Fiscal (Opinión 32-D, Buzón, e.firma/CSD > 60 días) y Puntualidad SAT
  const ok32dCount = clients.filter((c) => String(c.opinion32d || "").toLowerCase().includes("positiv")).length;
  const ok32dPct = clients.length > 0 ? Math.round((ok32dCount / clients.length) * 100) : 0;
  const buzonOkCount = clients.filter((c) => {
    const bz = String(c.buzonStatus || "").toLowerCase();
    return bz.includes("corriente") || bz.includes("ok") || bz.includes("sin novedad") || bz.includes("verificado");
  }).length;
  const buzonOkPct = clients.length > 0 ? Math.round((buzonOkCount / clients.length) * 100) : 0;

  let certExpiringAlerts = 0;
  const certOkCount = clients.filter((c) => {
    const ef = daysUntil(c.efirmaExp);
    const csd = daysUntil(c.csdExp);
    const badEf = ef !== null && ef <= 60;
    const badCsd = csd !== null && csd <= 60;
    if (badEf || badCsd) certExpiringAlerts += 1;
    return !badEf && !badCsd;
  }).length;
  const certOkPct = clients.length > 0 ? Math.round((certOkCount / clients.length) * 100) : 0;
  const satAlertsCount = (clients.length - ok32dCount) + certExpiringAlerts;

  const d10Done = clients.filter((c) => (c.matrix || {}).precierre === "listo").length;
  const d10Pct = clients.length > 0 ? Math.round((d10Done / clients.length) * 100) : 0;
  const sat15Done = clients.filter((c) => (c.matrix || {}).sat_acuses === "listo").length;
  const sat15Pct = clients.length > 0 ? Math.round((sat15Done / clients.length) * 100) : 0;

  // 4. Eficiencia Operativa (Matriz 7 pasos + Cuellos de botella + Carga por persona)
  const stepStats = MATRIX_COLS.map((col) => {
    const listo = clients.filter((c) => (c.matrix || {})[col.key] === "listo").length;
    const cliente = clients.filter((c) => (c.matrix || {})[col.key] === "cliente").length;
    const rev = clients.filter((c) => (c.matrix || {})[col.key] === "revision").length;
    const pct = clients.length > 0 ? Math.round((listo / clients.length) * 100) : 0;
    return { ...col, listo, cliente, rev, pct };
  });
  const blockedClientCount = stepStats.reduce((s, x) => s + x.cliente, 0);
  const revLMCount = stepStats.reduce((s, x) => s + x.rev, 0);

  const today = new Date().toISOString().slice(0, 10);
  const teamLoad = ["Emmanuel", "Luis Manuel", "Mayra"].map((name) => {
    const open = tasks.filter((t) => t.status !== "completada" && (t.assignee || "Emmanuel") === name);
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
    return { name, open: open.length, overdue };
  });

  // 5. Rentabilidad Real por Hora (EHR) y Tiempo Promedio de Cierre por RFC (TPC)
  const profRows = clients.map((c) => {
    const sec = tasks
      .filter((t) => t.linkedType === "client" && t.linkedId === c.id)
      .reduce((s, t) => s + (Number(t.secondsLogged) || 0) + (timer.activeTaskId === t.id ? timer.sessionElapsed : 0), 0);
    const hrs = sec / 3600;
    const rate = hrs > 0 ? Math.round((Number(c.iguala) || 0) / hrs) : null;
    const undervalued = rate !== null && rate < 450;
    return { id: c.id, empresa: c.empresa, iguala: Number(c.iguala) || 0, sec, hrs, rate, undervalued };
  }).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  const totalClientSec = profRows.reduce((s, r) => s + r.sec, 0);
  const totalClientHrs = totalClientSec / 3600;
  const globalEhr = totalClientHrs > 0 ? Math.round(mrr / totalClientHrs) : null;
  const avgHrsPerCli = clients.length > 0 ? totalClientHrs / clients.length : 0;
  const undervaluedCount = profRows.filter((r) => r.undervalued).length;
  const maxRate = Math.max(800, ...profRows.map((r) => r.rate || 0));

  // 6. Retención de Cartera, Embudo CRM, Pipeline Ponderado y Velocidad de Prospección
  const totalPortfolioEver = clients.length + inactiveClients;
  const retentionPct = totalPortfolioEver > 0 ? Math.round((clients.length / totalPortfolioEver) * 100) : 100;

  const funnelRows = STAGES.map((st) => {
    const items = prospects.filter((p) => p.etapa === st.id);
    const val = st.id === "Cerrado"
      ? mrr
      : items.reduce((s, p) => s + (Number(p.igualaEst) || 0), 0);
    return { id: st.id, label: st.label, count: items.length, val, prob: st.prob || 0 };
  });
  const maxFunnel = Math.max(1, ...funnelRows.map((r) => r.count));
  const activeProsCount = prospects.filter((p) => !["Cerrado", "Perdido"].includes(p.etapa)).length;
  const weightedPipeline = prospects
    .filter((p) => !["Cerrado", "Perdido"].includes(p.etapa))
    .reduce((s, p) => {
      const st = STAGES.find((x) => x.id === p.etapa);
      return s + (Number(p.igualaEst) || 0) * (st?.prob || 0);
    }, 0);
  const lostItems = prospects.filter((p) => p.etapa === "Perdido");
  const lostCount = lostItems.length;
  const wonCount = prospects.filter((p) => p.etapa === "Cerrado").length;
  const decided = wonCount + lostCount;
  const winRate = decided > 0 ? Math.round((wonCount / decided) * 100) : 0;

  // Velocidad del Lote de Prospección
  const preContacted = preList.filter((x) => x.status === "contactado" || x.status === "en_crm").length;
  const preToCrm = preList.filter((x) => x.status === "en_crm").length;
  const preContactPct = preList.length > 0 ? Math.round((preContacted / preList.length) * 100) : 0;
  const preConvPct = preContacted > 0 ? Math.round((preToCrm / preContacted) * 100) : 0;

  // Canales de captación y motivos de pérdida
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

  const lostReasonMap = {};
  lostItems.forEach((p) => {
    const r = String(p.lostReason || "Sin motivo especificado");
    lostReasonMap[r] = (lostReasonMap[r] || 0) + 1;
  });
  const lostReasons = Object.entries(lostReasonMap).sort((a, b) => b[1] - a[1]).slice(0, 4);

  // SVG Donut Cobranza del Mes (ECR)
  const circ = 2 * Math.PI * 44;
  const strokeDash = `${(ecrPct / 100) * circ} ${circ}`;

  mount.innerHTML = `
    <div class="bi-kpi-strip">
      <div class="kpi-card">
        <span class="kpi-lbl">MRR Activo (Igualas)</span>
        <strong class="kpi-val">${mxn(mrr)}</strong>
        <small>Ticket prom (ARPC): ${mxn(arpc)} · ARR: ${mxn(arr)}</small>
      </div>
      <div class="kpi-card ${ecrTone}">
        <span class="kpi-lbl">Cobranza del Mes (ECR)</span>
        <strong class="kpi-val">${ecrPct}%</strong>
        <small>${mxn(collectedMrr)} cobrado · ${mxn(pendingMrr)} pend. (Ref. ≥95%)</small>
      </div>
      <div class="kpi-card ${clients.length === 0 ? "" : ok32dPct === 100 ? "kpi-sage" : "kpi-warn"}">
        <span class="kpi-lbl">Salud Fiscal 32-D</span>
        <strong class="kpi-val">${ok32dPct}%</strong>
        <small>${ok32dCount}/${clients.length} Positiva · ${satAlertsCount} alerta(s) SAT</small>
      </div>
      <div class="kpi-card ${clients.length === 0 ? "" : d10Pct >= 90 ? "kpi-sage" : "kpi-brass"}">
        <span class="kpi-lbl">Pre-Cierre Día 10</span>
        <strong class="kpi-val">${d10Pct}%</strong>
        <small>SAT Día 15: ${sat15Pct}% · ${blockedClientCount} bloqueado(s)</small>
      </div>
      <div class="kpi-card ${globalEhr === null ? "" : globalEhr >= 800 ? "kpi-sage" : globalEhr >= 450 ? "kpi-brass" : "kpi-warn"}">
        <span class="kpi-lbl">Tarifa Efectiva (EHR)</span>
        <strong class="kpi-val">${globalEhr !== null ? `${mxn(globalEhr)}/h` : "—"}</strong>
        <small>${totalClientHrs.toFixed(1)}h reg. · Prom ${avgHrsPerCli.toFixed(1)}h/RFC</small>
      </div>
      <div class="kpi-card ${retentionPct >= 90 ? "kpi-sage" : "kpi-warn"}">
        <span class="kpi-lbl">Retención y Pipeline</span>
        <strong class="kpi-val">${retentionPct}%</strong>
        <small>Pond: ${mxn(weightedPipeline)}/m · Cierre ${winRate}%</small>
      </div>
    </div>

    <div class="bi-grid">
      <!-- Panel 1: Cobranza del Mes (ECR) y Salud de Cartera -->
      <section class="bi-card bi-goal-card">
        <div class="bi-head">
          <div><span class="eyebrow">Flujo y Concentración</span><h3>Cobranza del Mes (ECR)</h3></div>
          <span class="mono-num" style="color:var(--gold);font-size:0.74rem;">${esc(state.currentMonth || "Ciclo actual")}</span>
        </div>
        <div class="bi-goal-body">
          <svg class="bi-donut" viewBox="0 0 110 110" aria-label="Efectividad de cobranza mensual">
            <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(250,247,242,0.14)" stroke-width="11"/>
            <circle cx="55" cy="55" r="44" fill="none" stroke="#E5C675" stroke-width="11" stroke-linecap="round" stroke-dasharray="${strokeDash}" transform="rotate(-90 55 55)"/>
            <text x="55" y="53" text-anchor="middle" fill="#FFFDF9" font-family="Cormorant Garamond, serif" font-size="24" font-weight="600">${ecrPct}%</text>
            <text x="55" y="69" text-anchor="middle" fill="#E5C675" font-family="IBM Plex Mono, monospace" font-size="7.5">COBRADO</text>
          </svg>
          <div class="bi-goal-stats">
            <div><span>Cobrado / Pendiente</span><strong>${mxn(collectedMrr)} / ${mxn(pendingMrr)}</strong></div>
            <div><span>Retención de cartera</span><strong>${retentionPct}% (${clients.length} act. · ${inactiveClients} inact.)</strong></div>
            <div><span>Concentración top cliente</span><strong>${topClient ? `${topClientPct}% (${esc(topClient.empresa.slice(0, 16))})` : "0%"}</strong></div>
            <div class="bi-gap-note">
              ${clients.length === 0
                ? "Da de alta tu primer cliente para monitorear cobranza ECR, retención y riesgo de concentración."
                : topClientPct > 25 && clients.length > 1
                  ? `⚠ Riesgo de concentración: un solo cliente representa <b>${topClientPct}%</b> del MRR (ref. &lt; 25%).`
                  : ecrPct >= 95
                    ? "Excelente flujo: cobranza mensual en nivel élite (≥ 95%)."
                    : `Pendiente por cobrar este mes: <b>${mxn(pendingMrr)}</b>. Marca <b>Cobro → Listo ✓</b> en la Matriz al recibir pago.`}
            </div>
          </div>
        </div>
        <div class="bi-split-row">
          <span class="bi-split-chip">Etapa 01 · ${stageMix.e1}</span>
          <span class="bi-split-chip">Etapa 02 · ${stageMix.e2}</span>
          <span class="bi-split-chip">Etapa 03 · ${stageMix.e3}</span>
        </div>
      </section>

      <!-- Panel 2: Semáforo de Cumplimiento Fiscal (SAT) -->
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Riesgo y Compliance México</span><h3>Semáforo de Cumplimiento SAT</h3></div>
          <span class="t-count">${satAlertsCount} alerta(s)</span>
        </div>
        <div class="bi-bars">
          ${[
            { label: "Opinión 32-D Positiva", val: ok32dCount, tot: clients.length, pct: ok32dPct, ref: "Meta 100%", tone: ok32dPct === 100 ? "bi-sage" : "bi-terra" },
            { label: "Buzón Tributario al corriente", val: buzonOkCount, tot: clients.length, pct: buzonOkPct, ref: "Meta 100%", tone: buzonOkPct === 100 ? "bi-sage" : "bi-brass" },
            { label: "e.firma y CSD vigentes (> 60 días)", val: certOkCount, tot: clients.length, pct: certOkPct, ref: "Prevención", tone: certOkPct === 100 ? "bi-sage" : "bi-terra" },
            { label: "Pre-Cierre Día 10 entregado", val: d10Done, tot: clients.length, pct: d10Pct, ref: "Promesa", tone: d10Pct >= 90 ? "bi-sage" : "bi-brass" },
            { label: "Declaraciones SAT / Acuses Día 15", val: sat15Done, tot: clients.length, pct: sat15Pct, ref: "Meta 100%", tone: sat15Pct === 100 ? "bi-sage" : "bi-tone-1" }
          ].map((row) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl"><strong>${esc(row.label)}</strong><small>${row.val}/${row.tot} · ${row.pct}% (${esc(row.ref)})</small></div>
              <div class="bi-track"><div class="bi-fill ${row.tone}" style="width:${clients.length ? Math.max(row.val ? 8 : 0, row.pct) : 0}%"></div></div>
            </div>
          `).join("")}
        </div>
      </section>

      <!-- Panel 3: Rentabilidad Real por Hora (EHR) y Cuentas Subvaluadas -->
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Control de Igualas · CAS</span><h3>Rentabilidad por Hora (EHR)</h3></div>
          <span class="t-count">${undervaluedCount > 0 ? `⚠ ${undervaluedCount} subvaluada(s)` : "Iguala ÷ Horas"}</span>
        </div>
        <div class="bi-bars">
          ${profRows.length ? profRows.map((r) => {
            const pct = r.rate ? Math.min(100, Math.round((r.rate / maxRate) * 100)) : 4;
            const tone = r.rate === null ? "bi-muted" : r.rate >= 800 ? "bi-sage" : r.rate >= 450 ? "bi-brass" : "bi-terra";
            return `
              <div class="bi-bar-row">
                <div class="bi-bar-lbl">
                  <strong>${esc(r.empresa)}${r.undervalued ? `<span class="bi-pill-warn">⚠ Revisar iguala</span>` : ""}</strong>
                  <small>${mxn(r.iguala)} ÷ ${fmtHoursShort(r.sec)} = <b>${r.rate !== null ? `${mxn(r.rate)}/h` : "Sin horas"}</b></small>
                </div>
                <div class="bi-track"><div class="bi-fill ${tone}" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join("") : `<div class="triage-empty">Registra tiempo con el cronómetro en <b>Tareas</b> vinculadas a clientes para detectar cuentas subvaluadas (&lt; $450/h).</div>`}
        </div>
        <div class="bi-mini-grid">
          <div class="bi-mini-box"><span>Tarifa prom.</span><strong>${globalEhr !== null ? `${mxn(globalEhr)}/h` : "—"}</strong><small>Ref. ≥ $450/h</small></div>
          <div class="bi-mini-box"><span>TPC prom. / RFC</span><strong>${avgHrsPerCli.toFixed(1)} h</strong><small>Horas al mes</small></div>
          <div class="bi-mini-box"><span>Subvaluadas</span><strong>${undervaluedCount}</strong><small>&lt; $450/h</small></div>
        </div>
      </section>

      <!-- Panel 4: Eficiencia Operativa y Cuellos de Botella -->
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Matriz de Cierre Mensual</span><h3>Cuellos de Botella y Carga</h3></div>
          <span class="t-count">${blockedClientCount} bloq. · ${revLMCount} Rev. LM</span>
        </div>
        <div class="bi-bars">
          ${stepStats.map((st, idx) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl">
                <strong>${esc(st.label)} <span style="color:var(--muted);font-weight:400;">(${esc(st.due)})</span></strong>
                <small>${st.listo}/${clients.length} (${st.pct}%)${st.cliente ? ` · ${st.cliente} cli` : ""}${st.rev ? ` · ${st.rev} LM` : ""}</small>
              </div>
              <div class="bi-track"><div class="bi-fill bi-tone-${idx % 5}" style="width:${clients.length ? Math.max(st.listo ? 8 : 0, st.pct) : 0}%"></div></div>
            </div>
          `).join("")}
        </div>
        <div class="bi-mini-grid">
          ${teamLoad.map((m) => `
            <div class="bi-mini-box">
              <span>${esc(m.name)}</span>
              <strong>${m.open} tarea(s)</strong>
              <small>${m.overdue ? `⚠ ${m.overdue} vencida(s)` : "Al día ✓"}</small>
            </div>
          `).join("")}
        </div>
      </section>

      <!-- Panel 5: Embudo Comercial CRM y Prospección -->
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Conversión · Pipeline Ponderado</span><h3>Embudo CRM y Prospección</h3></div>
          <span class="t-count">${activeProsCount} activos · Cierre ${winRate}%</span>
        </div>
        <div class="bi-bars">
          ${funnelRows.map((r, i) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl"><strong>${esc(r.label)} <span style="color:var(--muted);font-weight:400;">(${Math.round(r.prob * 100)}%)</span></strong><small>${r.count} · ${mxn(r.val)}</small></div>
              <div class="bi-track"><div class="bi-fill bi-tone-${i % 5}" style="width:${Math.max(r.count ? 10 : 0, Math.round((r.count / maxFunnel) * 100))}%"></div></div>
            </div>
          `).join("")}
        </div>
        <div class="bi-mini-grid">
          <div class="bi-mini-box"><span>Pipeline pond.</span><strong>${mxn(weightedPipeline)}</strong><small>Proyección / mes</small></div>
          <div class="bi-mini-box"><span>Lote contactado</span><strong>${preContactPct}%</strong><small>${preContacted} de ${preList.length}</small></div>
          <div class="bi-mini-box"><span>Paso a CRM</span><strong>${preConvPct}%</strong><small>${preToCrm} promovidas</small></div>
        </div>
      </section>

      <!-- Panel 6: Rendimiento por Origen y Motivos de Pérdida -->
      <section class="bi-card">
        <div class="bi-head">
          <div><span class="eyebrow">Canales de Captación</span><h3>Rendimiento por Origen</h3></div>
          <span class="t-count">${originRows.length} canal(es) · ${lostCount} perd.</span>
        </div>
        <div class="bi-bars">
          ${originRows.length ? originRows.map((r) => `
            <div class="bi-bar-row">
              <div class="bi-bar-lbl"><strong>${esc(r.label)}</strong><small>${r.count} lead(s) · ${mxn(r.value)} (${r.won} ganado)</small></div>
              <div class="bi-track"><div class="bi-fill bi-sage" style="width:${Math.max(10, Math.round((r.value / maxOrigin) * 100))}%"></div></div>
            </div>
          `).join("") : `<div class="triage-empty">Agrega prospectos en el CRM para medir qué canal (Web, Instagram, Facebook, Maps o Prospección) trae mejor retorno.</div>`}
        </div>
        ${lostReasons.length ? `
          <div style="border-top:1px dashed var(--rule-strong);padding-top:8px;">
            <span class="eyebrow" style="display:block;margin-bottom:5px;">Principales motivos de pérdida</span>
            <div class="bi-bars" style="gap:5px;">
              ${lostReasons.map(([reason, count]) => `
                <div class="bi-bar-lbl"><strong>${esc(reason)}</strong><small>${count} caso(s)</small></div>
              `).join("")}
            </div>
          </div>
        ` : ""}
      </section>
    </div>
  `;
}
