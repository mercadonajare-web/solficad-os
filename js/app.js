/* ==========================================================================
   SOLFICAD OS v3.0 — Controlador Completo Nivel Bitrix24
   (Mi Día · Tareas + Cronómetro · Calendario · Matriz · Clientes 360° ·
    CRM · Robots · Cotizador PDF · Bandeja · Analítica BI · Feed en Vivo)
   ========================================================================== */

import {
  store,
  MATRIX_COLS,
  CELL_STATES,
  STAGES,
  LOST_REASONS,
  TEMPERATURES,
  CADENCE_STEPS,
  PRE_PROSPECT_STATUSES,
  PROSPECT_SCRIPTS,
  TASK_STATUSES,
  TASK_PRIORITIES,
  ROBOT_TRIGGERS,
  ROBOT_ACTIONS,
  QUICK_REPLIES,
  QUOTE_TEMPLATES,
  SCOPE_CATALOG,
  satDeadlineHint,
  freshMatrix,
  freshClientTasks,
  freshDossier,
  getCleanEmptyState
} from "./store.js?v=320";

import {
  executeRobots,
  renderTasksView,
  renderCalendarView,
  renderRobotsView,
  renderAnalyticsView,
  fmtDuration
} from "./modules-enterprise.js?v=320";

import { renderProspeccionView } from "./module-prospeccion.js?v=320";
import { initCopilot } from "./module-copilot.js?v=320";
import { DEFAULT_CONTRACT_SCOPES, getContractData, printContractPDF } from "./module-contract.js?v=320";
import { openCallCoachModal } from "./module-call-coach.js?v=320";
import {
  IMSS_ISN_OPTIONS,
  CARPETA_OPTIONS,
  computeExecMetrics,
  buildExecReportSummaryText,
  printExecutiveReportPDF
} from "./module-exec-report.js?v=320";
import {
  EMBEDDED_FIREBASE_CONFIG,
  getActiveFirebaseConfig,
  parseFirebaseSnippet,
  saveCustomFirebaseConfig,
  clearCustomFirebaseConfig
} from "./firebase-config.js?v=320";
import {
  initFirebaseCloud,
  signInPartner,
  signOutPartner,
  scheduleWorkspaceSaveToCloud,
  saveWorkspaceToCloud,
  markLeadProcessed,
  deleteIncomingLead,
  purgeTestIncomingLeads,
  isCloudSignedIn,
  getCloudUserEmail,
  getCloudUserProfile
} from "./cloud-firebase.js?v=320";

let state = store.load();
let activeView = "hoy";
let crmMode = "kanban";
let showLost = false;
let inboxTab = "chats";
let inboxComposeMode = "outbound";
let activeProspectId = null;
let activeClientId = null;
let activeC360Tab = "fiscal";
let activeInboxId = null;
let linkedProspectId = null;
let currentTpl = "etapa2";
let toastTimer = null;

const nowDate = new Date();
const taskUiState = { mode: "lista", search: "", owner: "Todos", status: "Todos" };
const prospUiState = { tab: "pre", search: "", municipio: "Todos", status: "Todos", limit: 100 };
const calState = { year: nowDate.getFullYear(), month: nowDate.getMonth(), selectedDate: `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}` };
const timer = { activeTaskId: null, startedAt: 0, sessionElapsed: 0, intervalId: null };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function safeHttpUrl(raw, fallback = "") {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  try {
    const u = new URL(s);
    if (u.protocol === "https:") return u.href;
    if (u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname)) return u.href;
  } catch {}
  return fallback;
}
function stripDangerousKeys(val) {
  if (Array.isArray(val)) return val.map(stripDangerousKeys);
  if (val && typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      out[k] = stripDangerousKeys(v);
    }
    return out;
  }
  return val;
}
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
let authFailCount = 0;
let authLockUntilMs = 0;
const mxn = (n, d = 0) => (Number(n) || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: d, maximumFractionDigits: d });
const cleanPhone = (p) => {
  const digits = String(p || "").replace(/\D/g, "");
  return !digits ? "" : digits.startsWith("52") ? digits : `52${digits}`;
};
const fmtLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => fmtLocalIso(new Date());
const offsetIso = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return fmtLocalIso(d); };
const daysBetween = (a, b) => !a ? 999 : Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000);
const isActiveClient = (c) => (c?.status || "activo") !== "inactivo";
const ownerChipClass = (name) => (name === "Luis Manuel" ? "owner-LM" : name === "Mayra" ? "owner-MA" : "");
const defaultCurrentAssignee = () => {
  const n = getCloudUserProfile()?.name;
  return ["Emmanuel", "Luis Manuel", "Mayra"].includes(n) ? n : "Emmanuel";
};

/* ==========================================================================
   MÍNIMO PRIVILEGIO POR ROL (Opción A · Interfaz)
   owner (Emmanuel / modo local PC) → Acceso total (Anti-Lockout)
   partner (Luis Manuel) → Dirección Fiscal (sin borrados, Robots ni Ajustes)
   comercial (Mayra) → Prospección, CRM, Bandeja, Calendario y Tareas
   ========================================================================== */
const ROLE_CAPS = {
  owner: {
    views: ["hoy", "tareas", "calendario", "matriz", "clientes", "prospeccion", "crm", "robots", "cotizador", "bandeja", "analitica", "ajustes"],
    defaultView: "hoy",
    canDeleteRecords: true,
    canManageSystem: true,
    canManageClientsAndContracts: true,
    canToggleVobo: true,
    canManagePreBatches: true,
    showGoalCard: true,
    roleBadge: "Admin · Acceso total"
  },
  partner: {
    views: ["hoy", "tareas", "calendario", "matriz", "clientes", "crm", "cotizador", "bandeja", "analitica"],
    defaultView: "hoy",
    canDeleteRecords: false,
    canManageSystem: false,
    canManageClientsAndContracts: true,
    canToggleVobo: true,
    canManagePreBatches: false,
    showGoalCard: true,
    roleBadge: "Dirección Fiscal"
  },
  comercial: {
    views: ["prospeccion", "crm", "bandeja", "calendario", "tareas"],
    defaultView: "prospeccion",
    canDeleteRecords: false,
    canManageSystem: false,
    canManageClientsAndContracts: false,
    canToggleVobo: false,
    canManagePreBatches: false,
    showGoalCard: false,
    roleBadge: "Comercial · Prospección"
  }
};

function getCurrentRole() {
  if (!isCloudSignedIn()) return "owner";
  const r = String(getCloudUserProfile()?.role || "comercial").toLowerCase();
  if (r === "owner") return "owner";
  if (r === "partner") return "partner";
  return "comercial";
}
const getRoleCaps = () => ROLE_CAPS[getCurrentRole()] || ROLE_CAPS.comercial;
const canAccessView = (view) => getRoleCaps().views.includes(view);

function applyRolePermissions() {
  const role = getCurrentRole();
  const caps = getRoleCaps();

  document.querySelectorAll(".side-nav [data-view]").forEach((btn) => {
    btn.classList.toggle("is-hidden", !canAccessView(btn.getAttribute("data-view")));
  });

  // Mostrar/ocultar encabezados de grupo si no tienen botones visibles
  const opViews = ["hoy", "tareas", "calendario", "matriz", "clientes"];
  const comViews = ["prospeccion", "crm", "robots", "cotizador", "bandeja", "analitica", "ajustes"];
  $("navLblOperacion")?.classList.toggle("is-hidden", !opViews.some((v) => canAccessView(v)));
  $("navLblComercial")?.classList.toggle("is-hidden", !comViews.some((v) => canAccessView(v)));

  document.querySelectorAll(".mobile-nav [data-view]").forEach((btn) => {
    const view = btn.getAttribute("data-view");
    const onlyRole = btn.getAttribute("data-mobile-only-role");
    const show = onlyRole ? role === onlyRole && canAccessView(view) : canAccessView(view);
    btn.classList.toggle("is-hidden", !show);
  });

  document.querySelector(".sidebar-goal")?.classList.toggle("is-hidden", !caps.showGoalCard);

  document.querySelectorAll("#quickCreateMenu [data-qc]").forEach((btn) => {
    const kind = btn.getAttribute("data-qc");
    let allow = true;
    if (kind === "client") allow = caps.canManageClientsAndContracts;
    if (kind === "robot") allow = caps.canManageSystem;
    btn.classList.toggle("is-hidden", !allow);
  });

  $("mxNewMonthBtn")?.classList.toggle("is-hidden", !caps.canManageSystem);
  $("mxNewClientBtn")?.classList.toggle("is-hidden", !caps.canManageClientsAndContracts);
  $("hoyGoMatrixBtn")?.classList.toggle("is-hidden", !canAccessView("matriz"));
  $("drDeleteBtn")?.classList.toggle("is-hidden", !caps.canDeleteRecords);
  $("drConvertBtn")?.classList.toggle("is-hidden", !caps.canManageClientsAndContracts);
  $("drContractBox")?.classList.toggle("is-hidden", !caps.canManageClientsAndContracts);
  if ($("drVoboCheck")) $("drVoboCheck").disabled = !caps.canToggleVobo;
  if ($("drVoboNota")) $("drVoboNota").disabled = !caps.canToggleVobo;

  const rolePill = $("syncRolePill");
  if (rolePill) {
    if (isCloudSignedIn()) {
      rolePill.textContent = caps.roleBadge;
      rolePill.classList.remove("is-hidden");
    } else {
      rolePill.classList.add("is-hidden");
    }
  }

  const gs = $("globalSearchInput");
  if (gs) {
    gs.placeholder = role === "comercial"
      ? "Buscar prospecto, empresa, tarea o cita... (Ctrl+K)"
      : "Buscar cliente, RFC, prospecto, tarea o cita... (Ctrl+K)";
  }

  if (!canAccessView(activeView)) {
    switchView(caps.defaultView);
  }
}

function normalizeCrmRegimen(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("moral")) return "Persona Moral (S.A. / S. de R.L. / S.A.S.)";
  if (s.includes("empresarial") || s.includes("pfae") || s.includes("física") || s.includes("fisica")) return "Persona Física con Actividad Empresarial";
  if (s.includes("resico")) return "RESICO";
  return "Alta nueva / Por definir";
}

function toast(msg) {
  const el = $("globalToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("is-hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("is-hidden"), 3000);
}

function persist() {
  store.save(state);
  if (isCloudSignedIn()) scheduleWorkspaceSaveToCloud(state);
  refreshBadgesAndGoal();
}

function pushFeed(type, title, body = "", ref = "") {
  state.activityFeed = state.activityFeed || [];
  state.activityFeed.unshift({
    id: store.uid("fd"),
    type,
    title,
    body,
    at: store.timestamp(),
    ref
  });
  if (state.activityFeed.length > 80) state.activityFeed = state.activityFeed.slice(0, 80);
  const fcb = $("feedCountBadge");
  if (fcb) fcb.textContent = String(state.activityFeed.length);
  if (!$("feedDrawer")?.classList.contains("is-hidden")) renderFeedDrawer();
}

function openEntity(kind, id) {
  if (!kind || !id) return;
  if (kind === "client") {
    if (!canAccessView("clientes")) {
      toast("Clientes 360° está reservado para Dirección y Administración.");
      return;
    }
    openClient360(id, "fiscal");
  } else if (kind === "prospect") {
    openDrawer(id);
  } else if (kind === "task") {
    const t = (state.tasks || []).find((x) => x.id === id);
    if (t) openTaskModal(t);
  }
}

/* ==========================================================================
   CRONÓMETRO GLOBAL EN VIVO (ALIMENTA ANALÍTICA BI)
   ========================================================================== */
function updateTimerUI() {
  const pill = $("liveTimerPill");
  if (!pill) return;
  if (!timer.activeTaskId) {
    pill.classList.add("is-hidden");
    return;
  }
  const t = (state.tasks || []).find((x) => x.id === timer.activeTaskId);
  if (!t) {
    pill.classList.add("is-hidden");
    return;
  }
  const totalSec = (Number(t.secondsLogged) || 0) + timer.sessionElapsed;
  pill.classList.remove("is-hidden");
  $("liveTimerLabel").textContent = t.title;
  $("liveTimerClock").textContent = fmtDuration(totalSec);

  document.querySelectorAll(`[data-task-timer="${t.id}"] .mono-num`).forEach((el) => {
    el.textContent = fmtDuration(totalSec);
  });
}

function startTimer(taskId) {
  if (timer.activeTaskId && timer.activeTaskId !== taskId) stopTimer();
  const t = (state.tasks || []).find((x) => x.id === taskId);
  if (!t) return;
  if (t.status === "pendiente") t.status = "en_progreso";
  timer.activeTaskId = taskId;
  timer.startedAt = Date.now();
  timer.sessionElapsed = 0;
  clearInterval(timer.intervalId);
  timer.intervalId = setInterval(() => {
    timer.sessionElapsed = Math.floor((Date.now() - timer.startedAt) / 1000);
    updateTimerUI();
  }, 1000);
  updateTimerUI();
  pushFeed("task", "⏱ Cronómetro iniciado", `${t.title}${t.linkedLabel ? ` · ${t.linkedLabel}` : ""}`, t.linkedId ? `${t.linkedType}:${t.linkedId}` : "");
  persist();
}

function stopTimer() {
  if (!timer.activeTaskId) return;
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  const elapsed = Math.floor((Date.now() - timer.startedAt) / 1000);
  const t = (state.tasks || []).find((x) => x.id === timer.activeTaskId);
  if (t && elapsed > 0) {
    t.secondsLogged = (Number(t.secondsLogged) || 0) + elapsed;
  }
  timer.activeTaskId = null;
  timer.startedAt = 0;
  timer.sessionElapsed = 0;
  updateTimerUI();
  persist();
}

function getEnterpriseCtx() {
  return {
    state,
    store,
    timer,
    startTimer,
    stopTimer,
    persist,
    toast,
    pushFeed,
    openTaskModal,
    openEventModal,
    openEntity,
    executeSampleRobot: (robot) => {
      const sample = state.prospects[0] || state.clients[0] || { id: "", empresa: "Empresa Demo", contacto: "Dirección" };
      const dummy = { ...robot, enabled: true };
      const tempCtx = getEnterpriseCtx();
      // Ejecutar solo este robot sobre el registro de ejemplo
      const prevEnabled = state.robots.map((r) => [r.id, r.enabled]);
      state.robots.forEach((r) => { r.enabled = r.id === robot.id; });
      executeRobots(tempCtx, dummy.trigger, sample);
      prevEnabled.forEach(([id, en]) => {
        const found = state.robots.find((r) => r.id === id);
        if (found) found.enabled = en;
      });
      persist();
    }
  };
}

function clientProgressPct(c) {
  const mx = c.matrix || {};
  const done = MATRIX_COLS.filter((col) => mx[col.key] === "listo").length;
  return Math.round((done / MATRIX_COLS.length) * 100);
}

function openWa(phone, text, fallbackMsg = "Mensaje copiado (agrega un teléfono válido para abrir WhatsApp).") {
  const rawDigits = String(phone || "").replace(/\D/g, "");
  if (rawDigits.length >= 7) {
    const digits = cleanPhone(phone);
    const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    if (isMobile) {
      window.location.href = waUrl;
    } else {
      const win = window.open(waUrl, "_blank", "noopener");
      if (!win) navigator.clipboard?.writeText(text).catch(() => {});
    }
    toast("Abriendo WhatsApp con mensaje listo.");
  } else {
    navigator.clipboard?.writeText(text).catch(() => {});
    toast(fallbackMsg);
  }
}

/* ==========================================================================
   Navegación principal
   ========================================================================== */
function getProspCtx() {
  return {
    state,
    store,
    persist,
    toast,
    pushFeed,
    openSafeWaModal,
    openSafeMailModal,
    promotePreToCrm,
    canManagePreBatches: getRoleCaps().canManagePreBatches,
    flushCloud: () => (isCloudSignedIn() ? saveWorkspaceToCloud(state) : Promise.resolve(false))
  };
}

function openSafeWaModal(item) {
  const limits = state.settings?.safetyLimits || { maxWaColdPerDay: 12, cooldownSeconds: 90 };
  const key = todayIso();
  const sLog = (state.dailySafetyLog && state.dailySafetyLog[key]) || { waCold: 0, calls: 0, dms: 0, lastWaAt: 0 };
  const atLimit = (Number(sLog.waCold) || 0) >= (Number(limits.maxWaColdPerDay) || 12);
  const elapsed = sLog.lastWaAt ? Math.floor((Date.now() - sLog.lastWaAt) / 1000) : 9999;
  const waitLeft = Math.max(0, (Number(limits.cooldownSeconds) || 90) - elapsed);

  $("modalTitle").textContent = "Envío Seguro WhatsApp (1 a 1)";
  $("modalForm").innerHTML = `
    <div class="${atLimit || waitLeft > 0 ? "sec-rule-note" : "sat-hint-box"}">
      ${atLimit
        ? `<strong>Tope diario alcanzado (${sLog.waCold}/${limits.maxWaColdPerDay}):</strong> Recomendamos esperar a mañana o usar llamada / correo para proteger tu número de WhatsApp.`
        : waitLeft > 0
          ? `<strong>Pausa sugerida:</strong> Espera ${waitLeft}s antes del siguiente mensaje en frío (${sLog.waCold}/${limits.maxWaColdPerDay} hoy).`
          : `<strong>Ritmo seguro:</strong> ${sLog.waCold}/${limits.maxWaColdPerDay} mensajes en frío enviados hoy.`
      }
    </div>
    <p style="margin:0;font-size:0.78rem;color:var(--muted);">Destino: <strong>${esc(item.empresa)}</strong> · <span class="mono-num">${esc(item.telefono)}</span></p>
    <label>Plantilla personalizada (cambia entre envíos para evitar texto idéntico)
      <select id="safeWaTpl">${PROSPECT_SCRIPTS.map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join("")}</select>
    </label>
    <label>Mensaje editable antes de abrir WhatsApp
      <textarea id="safeWaMsg" rows="6">${esc(PROSPECT_SCRIPTS[0].build(item, getCloudUserProfile()))}</textarea>
    </label>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button>
      <button type="submit" class="btn btn-wa">↗ Abrir WhatsApp y Registrar</button>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("safeWaTpl").onchange = () => {
    const sc = PROSPECT_SCRIPTS.find((x) => x.id === $("safeWaTpl").value) || PROSPECT_SCRIPTS[0];
    $("safeWaMsg").value = sc.build(item, getCloudUserProfile());
  };
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const msg = $("safeWaMsg").value.trim();
    if (!msg) return;
    state.dailySafetyLog = state.dailySafetyLog || {};
    state.dailySafetyLog[key] = {
      ...sLog,
      waCold: (Number(sLog.waCold) || 0) + 1,
      lastWaAt: Date.now()
    };
    logProspecting("touch", 1);
    if (item.status !== "en_crm") item.status = "contactado";
    pushFeed("crm", "💬 WA en frío (1 a 1)", `${item.empresa} (${state.dailySafetyLog[key].waCold}/${limits.maxWaColdPerDay} hoy)`, "");
    persist();
    closeModal();
    openWa(item.telefono, msg);
    if (activeView === "prospeccion") renderProspeccionView(getProspCtx(), prospUiState);
  };
}

function openSafeMailModal(item) {
  const to = String(item.correo || "").trim();
  const defaultSubj = `Pre-Cierre Fiscal Día 10 para ${item.empresa} — SOLFICAD`;

  $("modalTitle").textContent = "Enviar Correo (1 a 1)";
  $("modalForm").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:var(--sand);border:1px solid var(--rule);border-radius:7px;padding:8px 10px;">
      <p style="margin:0;font-size:0.78rem;color:var(--ink);">Destino: <strong>${esc(item.empresa)}</strong> · <span class="mono-num">${esc(to)}</span></p>
      <button type="button" class="btn btn-outline btn-sm" id="mCopyEmailOnlyBtn">Copiar correo</button>
    </div>
    <label>Plantilla personalizada
      <select id="safeMailTpl">${PROSPECT_SCRIPTS.map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join("")}</select>
    </label>
    <label>Asunto
      <input type="text" id="safeMailSubj" value="${esc(defaultSubj)}" />
    </label>
    <label>Mensaje editable antes de enviar
      <textarea id="safeMailBody" rows="6">${esc(PROSPECT_SCRIPTS[0].build(item, getCloudUserProfile()))}</textarea>
    </label>
    <div class="modal-actions" style="flex-wrap:wrap;">
      <button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button>
      <button type="button" class="btn btn-outline" id="mCopyMailAllBtn">Copiar texto</button>
      <button type="button" class="btn btn-outline" id="mMailtoFallbackBtn">App de correo</button>
      <button type="submit" class="btn btn-terra">Abrir en Gmail Web ↗</button>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");

  const markMailSent = () => {
    if (item.status !== "en_crm") item.status = "contactado";
    logProspecting("touch", 1);
    pushFeed("crm", "✉ Correo de prospección", `${item.empresa} (${to})`, "");
    persist();
    if (activeView === "prospeccion") renderProspeccionView(getProspCtx(), prospUiState);
  };

  $("mCancelBtn").onclick = closeModal;
  $("mCopyEmailOnlyBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(to); toast("Dirección de correo copiada."); }
    catch { toast(to); }
  };
  $("safeMailTpl").onchange = () => {
    const sc = PROSPECT_SCRIPTS.find((x) => x.id === $("safeMailTpl").value) || PROSPECT_SCRIPTS[0];
    $("safeMailBody").value = sc.build(item, getCloudUserProfile());
  };
  $("mCopyMailAllBtn").onclick = async () => {
    const subj = $("safeMailSubj").value.trim();
    const body = $("safeMailBody").value.trim();
    const full = `Para: ${to}\nAsunto: ${subj}\n\n${body}`;
    try { await navigator.clipboard.writeText(full); } catch {}
    markMailSent();
    closeModal();
    toast("Correo, asunto y texto copiados.");
  };
  $("mMailtoFallbackBtn").onclick = () => {
    const subj = $("safeMailSubj").value.trim();
    const body = $("safeMailBody").value.trim();
    markMailSent();
    closeModal();
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  };
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const subj = $("safeMailSubj").value.trim();
    const body = $("safeMailBody").value.trim();
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    window.open(gmailUrl, "_blank", "noopener");
    markMailSent();
    closeModal();
    toast("Abriendo Gmail con el correo listo.");
  };
}

function promotePreToCrm(item) {
  const newP = {
    id: store.uid("p"),
    isExample: false,
    empresa: item.empresa,
    contacto: "Dirección",
    telefono: item.telefono || "",
    igHandle: "",
    fbHandle: "",
    giro: [item.giro, item.colonia, item.municipio].filter(Boolean).join(" · "),
    temp: item.status === "contactado" ? "tibio" : "frio",
    touchStep: item.status === "contactado" ? 1 : 1,
    lostReason: "",
    origen: "Prospección",
    canal: "WhatsApp",
    regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
    empleados: item.estrato || "",
    etapa: item.status === "contactado" ? "Contactado" : "Nuevo",
    igualaEst: Number(item.suggestedIguala) || 5000,
    folio: "",
    nextFollowUp: item.status === "contactado" ? offsetIso(2) : todayIso(),
    followUpLabel: item.status === "contactado" ? "Seg. Día 3" : "Día 1 · Primer contacto",
    voboLuis: false,
    voboNota: "",
    createdAt: todayIso(),
    messages: [],
    notes: [{ text: `Promovido desde Prospección (${item.fuente || "Base Pública"}). ${item.notes || ""}`.trim(), at: store.timestamp() }]
  };
  state.prospects.unshift(newP);
  item.status = "en_crm";
  logProspecting("new", 1);
  pushFeed("crm", "→ Promovido a CRM Ventas", `${newP.empresa} (${newP.etapa})`, `prospect:${newP.id}`);
  persist();
  toast(`${newP.empresa} enviada al CRM (${newP.etapa}).`);
}

document.querySelectorAll("[data-prosp-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prospUiState.tab = btn.getAttribute("data-prosp-tab");
    renderProspeccionView(getProspCtx(), prospUiState);
  });
});

function setMobileSidebarOpen(open) {
  const sidebar = $("osSidebar");
  const backdrop = $("sidebarBackdrop");
  const menuBtn = $("mobileMenuBtn");
  const moreBtn = $("mobileMoreBtn");
  if (!sidebar) return;
  sidebar.classList.toggle("is-open", open);
  backdrop?.classList.toggle("is-hidden", !open);
  document.body.classList.toggle("sidebar-open", open);
  menuBtn?.setAttribute("aria-expanded", open ? "true" : "false");
  moreBtn?.setAttribute("aria-expanded", open ? "true" : "false");
}
const openMobileSidebar = () => setMobileSidebarOpen(true);
const closeMobileSidebar = () => setMobileSidebarOpen(false);
const toggleMobileSidebar = () => setMobileSidebarOpen(!$("osSidebar")?.classList.contains("is-open"));

function switchView(view) {
  if (!canAccessView(view)) {
    const fallback = getRoleCaps().defaultView;
    toast("Sección reservada para dirección / administración.");
    if (view !== fallback) switchView(fallback);
    return;
  }
  activeView = view;
  closeMobileSidebar();
  $("quickCreateMenu")?.classList.add("is-hidden");
  document.querySelectorAll(".os-view").forEach((s) => s.classList.toggle("active", s.id === `view-${view}`));
  document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-view") === view));

  if (view === "hoy") renderHoy();
  if (view === "tareas") renderTasksView(getEnterpriseCtx(), taskUiState);
  if (view === "calendario") renderCalendarView(getEnterpriseCtx(), calState);
  if (view === "matriz") renderMatrix();
  if (view === "clientes") renderClients360();
  if (view === "prospeccion") renderProspeccionView(getProspCtx(), prospUiState);
  if (view === "crm") renderCRM();
  if (view === "robots") renderRobotsView(getEnterpriseCtx());
  if (view === "cotizador") { renderQuotePreview(); renderQuoteHistory(); }
  if (view === "bandeja") renderInbox();
  if (view === "analitica") renderAnalyticsView(getEnterpriseCtx());
  if (view === "ajustes") loadSettingsUI();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-view]").forEach((b) => {
  b.addEventListener("click", () => switchView(b.getAttribute("data-view")));
});
$("mobileMoreBtn")?.addEventListener("click", toggleMobileSidebar);
$("mobileMenuBtn")?.addEventListener("click", toggleMobileSidebar);
$("sidebarCloseBtn")?.addEventListener("click", closeMobileSidebar);
$("sidebarBackdrop")?.addEventListener("click", closeMobileSidebar);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("osSidebar")?.classList.contains("is-open")) {
    closeMobileSidebar();
  }
});
$("mobileQuickAddBtn")?.addEventListener("click", openProspectModal);
$("liveTimerPill")?.addEventListener("click", () => {
  stopTimer();
  toast("Tiempo guardado en la tarea.");
  if (activeView === "tareas") renderTasksView(getEnterpriseCtx(), taskUiState);
  if (activeView === "analitica") renderAnalyticsView(getEnterpriseCtx());
});
$("hoyGoMatrixBtn")?.addEventListener("click", () => switchView("matriz"));
$("hoyNewProspectBtn")?.addEventListener("click", openProspectModal);

// Quick Create dropdown en topbar
$("quickCreateBtn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  $("quickCreateMenu")?.classList.toggle("is-hidden");
});
document.querySelectorAll("[data-qc]").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("quickCreateMenu")?.classList.add("is-hidden");
    const kind = btn.getAttribute("data-qc");
    if (kind === "prospect") openProspectModal();
    if (kind === "client") openClientModal();
    if (kind === "task") openTaskModal();
    if (kind === "event") openEventModal(calState.selectedDate);
    if (kind === "robot") openRobotModal();
  });
});

// Feed de Actividad drawer
function renderFeedDrawer() {
  const list = state.activityFeed || [];
  const allowClients = canAccessView("clientes");
  $("feedList").innerHTML = list.length ? list.map((it) => {
    const showRef = it.ref && !(String(it.ref).startsWith("client:") && !allowClients);
    return `
    <article class="feed-item feed-${esc(it.type || "system")}">
      <div class="feed-top"><strong>${esc(it.title)}</strong><small>${esc(it.at)}</small></div>
      ${it.body ? `<p>${esc(it.body)}</p>` : ""}
      ${showRef ? `<button type="button" class="task-link-inline" data-feed-ref="${esc(it.ref)}">Abrir ficha →</button>` : ""}
    </article>
  `;
  }).join("") : `<div class="triage-empty">Aún no hay actividad registrada.</div>`;
  $("feedList").querySelectorAll("[data-feed-ref]").forEach((btn) => {
    btn.onclick = () => {
      const [kind, id] = (btn.getAttribute("data-feed-ref") || "").split(":");
      closeFeedDrawer();
      openEntity(kind, id);
    };
  });
}
function openFeedDrawer() {
  renderFeedDrawer();
  $("feedBackdrop").classList.remove("is-hidden");
  $("feedDrawer").classList.remove("is-hidden");
}
function closeFeedDrawer() {
  $("feedBackdrop").classList.add("is-hidden");
  $("feedDrawer").classList.add("is-hidden");
}
$("openFeedBtn")?.addEventListener("click", openFeedDrawer);
$("mobileFeedBtn")?.addEventListener("click", openFeedDrawer);
$("feedCloseBtn")?.addEventListener("click", closeFeedDrawer);
$("feedBackdrop")?.addEventListener("click", closeFeedDrawer);
$("feedPostBtn")?.addEventListener("click", () => {
  const txt = $("feedPostInput").value.trim();
  if (!txt) return;
  pushFeed("note", "📝 Aviso interno", txt, "");
  $("feedPostInput").value = "";
  persist();
  renderFeedDrawer();
  toast("Aviso publicado en el Feed.");
});

// Buscador global instantáneo (Ctrl+K)
function renderGlobalSearch(query) {
  const box = $("globalSearchResults");
  if (!box) return;
  const q = String(query || "").trim().toLowerCase();
  if (!q) { box.classList.add("is-hidden"); return; }

  const hits = [];
  if (canAccessView("clientes")) {
    (state.clients || []).forEach((c) => {
      if ((c.empresa || "").toLowerCase().includes(q) || (c.rfc || "").toLowerCase().includes(q) || (c.contacto || "").toLowerCase().includes(q)) {
        hits.push({ kind: "client", label: "Cliente", id: c.id, title: c.empresa, sub: `${c.rfc || "RFC pendiente"} · ${c.regimen}` });
      }
    });
  }
  (state.prospects || []).forEach((p) => {
    if ((p.empresa || "").toLowerCase().includes(q) || (p.contacto || "").toLowerCase().includes(q) || (p.folio || "").toLowerCase().includes(q)) {
      hits.push({ kind: "prospect", label: "CRM", id: p.id, title: p.empresa, sub: `${p.etapa} · ${p.contacto || ""}` });
    }
  });
  (state.tasks || []).forEach((t) => {
    if ((t.title || "").toLowerCase().includes(q) || (t.linkedLabel || "").toLowerCase().includes(q)) {
      hits.push({ kind: "task", label: "Tarea", id: t.id, title: t.title, sub: `${t.assignee} · ${t.dueDate || "Sin fecha"}` });
    }
  });
  (state.events || []).forEach((ev) => {
    if ((ev.title || "").toLowerCase().includes(q) || (ev.linkedLabel || "").toLowerCase().includes(q)) {
      hits.push({ kind: "event", label: "Cita", id: ev.id, title: ev.title, sub: `${ev.date} ${ev.time || ""}` });
    }
  });
  if (canAccessView("prospeccion")) {
    (state.preProspects || []).forEach((pr) => {
      if ((pr.empresa || "").toLowerCase().includes(q) || (pr.giro || "").toLowerCase().includes(q) || (pr.telefono || "").toLowerCase().includes(q)) {
        hits.push({ kind: "pre", label: "Base Púb.", id: pr.id, title: pr.empresa, sub: `${pr.municipio || ""} · ${pr.fuente || ""}` });
      }
    });
  }

  box.innerHTML = hits.length ? hits.slice(0, 10).map((h) => `
    <button type="button" class="gs-hit" data-gs-kind="${esc(h.kind)}" data-gs-id="${esc(h.id)}">
      <div><strong>${esc(h.title)}</strong><small>${esc(h.sub)}</small></div>
      <span class="gs-kind">${esc(h.label)}</span>
    </button>
  `).join("") : `<div class="gs-empty">Sin resultados para "${esc(query)}".</div>`;
  box.classList.remove("is-hidden");

  box.querySelectorAll(".gs-hit").forEach((btn) => {
    btn.onclick = () => {
      const k = btn.getAttribute("data-gs-kind");
      const id = btn.getAttribute("data-gs-id");
      const prevQuery = $("globalSearchInput").value.trim();
      const pickedPre = k === "pre" ? (state.preProspects || []).find((x) => x.id === id) : null;
      box.classList.add("is-hidden");
      $("globalSearchInput").value = "";
      if (k === "event") {
        const ev = state.events.find((x) => x.id === id);
        if (ev?.date) {
          calState.year = Number(ev.date.slice(0, 4));
          calState.month = Number(ev.date.slice(5, 7)) - 1;
          calState.selectedDate = ev.date;
        }
        switchView("calendario");
      } else if (k === "pre") {
        prospUiState.tab = "pre";
        prospUiState.search = pickedPre?.empresa || prevQuery;
        prospUiState.limit = 100;
        switchView("prospeccion");
      } else {
        openEntity(k, id);
      }
    };
  });
}

$("globalSearchInput")?.addEventListener("input", (e) => renderGlobalSearch(e.target.value));
$("globalSearchInput")?.addEventListener("focus", (e) => { if (e.target.value.trim()) renderGlobalSearch(e.target.value); });
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("globalSearchInput")?.focus();
  }
  if (e.key === "Escape") {
    $("globalSearchResults")?.classList.add("is-hidden");
    $("quickCreateMenu")?.classList.add("is-hidden");
  }
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".global-search-wrap")) $("globalSearchResults")?.classList.add("is-hidden");
  if (!e.target.closest(".quick-create-wrap")) $("quickCreateMenu")?.classList.add("is-hidden");
});

// Controles de vistas v3.0
document.querySelectorAll("[data-task-mode]").forEach((btn) => {
  btn.onclick = () => {
    taskUiState.mode = btn.getAttribute("data-task-mode");
    document.querySelectorAll("[data-task-mode]").forEach((x) => x.classList.toggle("active", x === btn));
    renderTasksView(getEnterpriseCtx(), taskUiState);
  };
});
$("taskSearch")?.addEventListener("input", (e) => { taskUiState.search = e.target.value; renderTasksView(getEnterpriseCtx(), taskUiState); });
$("taskOwnerFilter")?.addEventListener("change", (e) => { taskUiState.owner = e.target.value; renderTasksView(getEnterpriseCtx(), taskUiState); });
$("taskStatusFilter")?.addEventListener("change", (e) => { taskUiState.status = e.target.value; renderTasksView(getEnterpriseCtx(), taskUiState); });
$("newTaskBtn")?.addEventListener("click", () => openTaskModal());

$("calPrevBtn")?.addEventListener("click", () => {
  calState.month -= 1;
  if (calState.month < 0) { calState.month = 11; calState.year -= 1; }
  renderCalendarView(getEnterpriseCtx(), calState);
});
$("calNextBtn")?.addEventListener("click", () => {
  calState.month += 1;
  if (calState.month > 11) { calState.month = 0; calState.year += 1; }
  renderCalendarView(getEnterpriseCtx(), calState);
});
$("calTodayBtn")?.addEventListener("click", () => {
  const n = new Date();
  calState.year = n.getFullYear();
  calState.month = n.getMonth();
  calState.selectedDate = todayIso();
  renderCalendarView(getEnterpriseCtx(), calState);
});
$("newEventBtn")?.addEventListener("click", () => openEventModal(calState.selectedDate));
$("newRobotBtn")?.addEventListener("click", openRobotModal);
$("biRefreshBtn")?.addEventListener("click", () => { renderAnalyticsView(getEnterpriseCtx()); toast("Tablero BI actualizado."); });

/* ==========================================================================
   KPIs y Badges Globales
   ========================================================================== */
function computeUrgencies() {
  const today = todayIso();
  const activeClients = state.clients.filter(isActiveClient);
  const blocked = activeClients.filter((c) => {
    const mx = c.matrix || {};
    const missingDocs = (c.clientTasks || []).some((t) => !t.done);
    return Object.values(mx).includes("cliente") || missingDocs;
  });
  const forLM = [
    ...activeClients.filter((c) => Object.values(c.matrix || {}).includes("revision")).map((c) => ({ kind: "client", item: c })),
    ...state.prospects.filter((p) => !p.voboLuis && ["Diagnóstico", "Calificado"].includes(p.etapa)).map((p) => ({ kind: "prospect", item: p }))
  ];
  const fiscal = activeClients.filter((c) => {
    const ef = daysBetween(c.efirmaExp, today);
    const cs = daysBetween(c.csdExp, today);
    return ef <= 60 || cs <= 60 || c.opinion32d !== "Positiva" || c.buzonStatus !== "Al día";
  });
  const salesDue = state.prospects.filter((p) => p.etapa !== "Cerrado" && p.etapa !== "Perdido" && p.nextFollowUp && p.nextFollowUp <= today);
  const unpaid = activeClients.filter((c) => (c.matrix || {}).cobro !== "listo");
  return { blocked, forLM, fiscal, salesDue, unpaid };
}

function refreshBadgesAndGoal() {
  const u = computeUrgencies();
  const totalUrg = u.blocked.length + u.forLM.length + u.fiscal.length + u.salesDue.length;

  const bh = $("badgeHoy");
  if (bh) { bh.textContent = String(totalUrg); bh.classList.toggle("is-zero", totalUrg === 0); }
  const pendingPre = (state.preProspects || []).filter((x) => x.status === "sin_revisar" || x.status === "validado").length;
  const bp = $("badgeProspeccion");
  if (bp) { bp.textContent = String(pendingPre); bp.classList.toggle("is-zero", pendingPre === 0); }
  const bc = $("badgeCrm");
  if (bc) { bc.textContent = String(u.salesDue.length); bc.classList.toggle("is-zero", u.salesDue.length === 0); }
  const openTasks = (state.tasks || []).filter((t) => t.status !== "completada").length;
  const bt = $("badgeTareas");
  if (bt) { bt.textContent = String(openTasks); bt.classList.toggle("is-zero", openTasks === 0); }
  const activeRobots = (state.robots || []).filter((r) => r.enabled).length;
  const br = $("badgeRobots");
  if (br) { br.textContent = String(activeRobots); br.classList.toggle("is-zero", activeRobots === 0); }
  const bb = $("badgeBandeja");
  if (bb) { bb.textContent = String(state.prospects.length); bb.classList.toggle("is-zero", state.prospects.length === 0); }
  const fcb = $("feedCountBadge");
  if (fcb) fcb.textContent = String((state.activityFeed || []).length);

  const rev = state.clients.filter(isActiveClient).reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const emmPct = Number(state.settings.emmanuelShare ?? 30) / 100;
  const emm = Math.round(rev * emmPct);
  const goal = Number(state.settings.emmanuelGoal || 6000);
  const pct = goal > 0 ? Math.min(100, Math.round((emm / goal) * 100)) : 0;
  if ($("sideGoalPct")) $("sideGoalPct").textContent = `${pct}%`;
  if ($("sideGoalFill")) $("sideGoalFill").style.width = `${pct}%`;
  if ($("sideGoalText")) $("sideGoalText").textContent = `${mxn(emm)} / ${mxn(goal)} MXN`;
}

/* ==========================================================================
   VISTA 1: MI DÍA (Karbon Triage)
   ========================================================================== */
function renderHoy() {
  const today = todayIso();
  $("hoyDateLabel").textContent = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const u = computeUrgencies();
  const activeClients = state.clients.filter(isActiveClient);
  const total = activeClients.length;
  const d10 = activeClients.filter((c) => (c.matrix || {}).precierre === "listo").length;
  const rev = activeClients.reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const papaPct = Number(state.settings.papaShare ?? 70) / 100;
  const emmPct = Number(state.settings.emmanuelShare ?? 30) / 100;

  const hasData = state.clients.length > 0 || state.prospects.length > 0 || (state.preProspects || []).length > 0;
  const lastBk = state.settings?.lastBackupAt || "";
  const needsBackup = hasData && (!lastBk || daysBetween(today, lastBk) >= 7);
  const bkBanner = $("hoyBackupBanner");
  if (bkBanner) {
    bkBanner.innerHTML = needsBackup && getRoleCaps().canManageSystem
      ? `<div class="inbox-notice" style="margin-bottom:12px;"><span class="sync-dot sync-amber"></span><div style="flex:1;"><strong>Respaldo semanal pendiente${lastBk ? ` (último: ${esc(lastBk)})` : ""}</strong><span>El plan Spark gratuito de Firebase no hace copias automáticas. Guarda un JSON en tu PC en 1 clic.</span></div><button type="button" class="btn btn-ink btn-sm" id="hoyQuickBackupBtn">Descargar respaldo JSON</button></div>`
      : "";
    $("hoyQuickBackupBtn")?.addEventListener("click", () => $("exportBackupBtn")?.click());
  }

  $("hKpiUrg").textContent = String(u.blocked.length + u.forLM.length + u.fiscal.length + u.salesDue.length);
  $("hKpiBlocked").textContent = String(u.blocked.length);
  $("hKpiD10").textContent = total ? `${Math.round((d10 / total) * 100)}%` : "0%";
  $("hKpiD10Sub").textContent = `${d10} de ${total} listos (${state.currentMonth})`;
  $("hKpiRev").textContent = mxn(rev);
  $("hKpiSplit").textContent = `LM ${Math.round(papaPct * 100)}%: ${mxn(rev * papaPct)} · EM ${Math.round(emmPct * 100)}%: ${mxn(rev * emmPct)}`;

  // 1. Bloqueados por documentos del cliente
  $("tcBlockedCount").textContent = String(u.blocked.length);
  $("tcBlockedList").innerHTML = u.blocked.length ? u.blocked.map((c) => {
    const missing = (c.clientTasks || []).filter((t) => !t.done).length;
    return `
      <div class="triage-item">
        <div><strong>${esc(c.empresa)}</strong><small>${missing ? `Faltan ${missing} documento(s) del mes` : "Esperando respuesta en matriz"}</small></div>
        <div class="triage-actions">
          <button type="button" class="btn btn-wa btn-sm" data-chase-cli="${esc(c.id)}">Pedir WA</button>
          <button type="button" class="btn btn-outline btn-sm" data-open-360="${esc(c.id)}:solicitudes">Ver</button>
        </div>
      </div>`;
  }).join("") : `<div class="triage-empty">Todos los clientes tienen sus documentos al día.</div>`;

  // 2. Revisión Luis Manuel
  $("tcRevCount").textContent = String(u.forLM.length);
  $("tcRevList").innerHTML = u.forLM.length ? u.forLM.map((r) => {
    if (r.kind === "client") {
      const cols = MATRIX_COLS.filter((col) => (r.item.matrix || {})[col.key] === "revision").map((x) => x.label).join(", ");
      return `
        <div class="triage-item">
          <div><strong>${esc(r.item.empresa)}</strong><small>Revisión LM: ${esc(cols)}</small></div>
          <div class="triage-actions"><button type="button" class="btn btn-ink btn-sm" data-open-360="${esc(r.item.id)}:precierre">Abrir</button></div>
        </div>`;
    }
    return `
      <div class="triage-item">
        <div><strong>${esc(r.item.empresa)}</strong><small>Prospecto en ${esc(r.item.etapa)} · falta VoBo LM</small></div>
        <div class="triage-actions"><button type="button" class="btn btn-outline btn-sm" data-open-prospect="${esc(r.item.id)}">VoBo</button></div>
      </div>`;
  }).join("") : `<div class="triage-empty">Sin pendientes para Luis Manuel.</div>`;

  // 3. Alertas fiscales preventivas
  $("tcFiscalCount").textContent = String(u.fiscal.length);
  $("tcFiscalList").innerHTML = u.fiscal.length ? u.fiscal.map((c) => {
    const warns = [];
    const ef = daysBetween(c.efirmaExp, today);
    const cs = daysBetween(c.csdExp, today);
    if (ef <= 60) warns.push(ef < 0 ? "e.firma vencida" : `e.firma en ${ef}d`);
    if (cs <= 60) warns.push(cs < 0 ? "CSD vencido" : `CSD en ${cs}d`);
    if (c.opinion32d !== "Positiva") warns.push(`32-D: ${c.opinion32d}`);
    if (c.buzonStatus !== "Al día") warns.push(`Buzón: ${c.buzonStatus}`);
    return `
      <div class="triage-item">
        <div><strong>${esc(c.empresa)}</strong><small>${esc(warns.join(" · "))}</small></div>
        <div class="triage-actions"><button type="button" class="btn btn-outline btn-sm" data-open-360="${esc(c.id)}:fiscal">Revisar</button></div>
      </div>`;
  }).join("") : `<div class="triage-empty">Sin alertas de e.firma, CSD, 32-D ni Buzón.</div>`;

  // 4. Seguimientos comerciales y cobranza
  const salesTotal = u.salesDue.length + u.unpaid.length;
  $("tcSalesCount").textContent = String(salesTotal);
  const rows = [
    ...u.salesDue.map((p) => `
      <div class="triage-item">
        <div><strong>${esc(p.empresa)}</strong><small>CRM · ${esc(p.followUpLabel || "Seguimiento")} (${p.nextFollowUp < today ? "vencido" : "hoy"})</small></div>
        <div class="triage-actions"><button type="button" class="btn btn-ink btn-sm" data-open-prospect="${esc(p.id)}">Abrir</button></div>
      </div>`),
    ...u.unpaid.map((c) => {
      const overduePay = new Date().getDate() > 10;
      return `
      <div class="triage-item">
        <div><strong>${esc(c.empresa)}</strong><small>${overduePay ? "⚠ Iguala vencida (pasó día 10): " : "Iguala pendiente: "}${mxn(c.iguala)} + IVA</small></div>
        <div class="triage-actions"><button type="button" class="btn btn-wa btn-sm" data-remind-pay="${esc(c.id)}">Recordar WA</button></div>
      </div>`;
    })
  ];
  $("tcSalesList").innerHTML = rows.length ? rows.join("") : `<div class="triage-empty">Todo el seguimiento y cobranza al corriente.</div>`;

  bindDynamicActions();
  refreshBadgesAndGoal();
}

function bindDynamicActions() {
  document.querySelectorAll("[data-open-360]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      const val = el.getAttribute("data-open-360") || "";
      const [cid, tab] = val.split(":");
      openClient360(cid, tab || "fiscal");
    };
  });
  document.querySelectorAll("[data-open-prospect]").forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); openDrawer(el.dataset.openProspect); };
  });
  document.querySelectorAll("[data-chase-cli]").forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); chaseMissingDocsWA(el.dataset.chaseCli); };
  });
  document.querySelectorAll("[data-remind-pay]").forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); remindPaymentWA(el.dataset.remindPay); };
  });
}

function chaseMissingDocsWA(cid) {
  const c = state.clients.find((x) => x.id === cid);
  if (!c) return;
  const missing = (c.clientTasks || []).filter((t) => !t.done).map((t) => `• ${t.text}`);
  const msg = missing.length
    ? `Hola ${c.contacto || ""}, buen día. Te saluda Emmanuel de *SOLFICAD*. Para entregar a tiempo tu *Pre-Cierre del Día 10* de *${c.empresa}* (${state.currentMonth}), solo nos falta recibir:\n\n${missing.join("\n")}\n\nCuando puedas compártemelos por aquí. ¡Muchas gracias!`
    : `Hola ${c.contacto || ""}, buen día. Confirmamos que ya recibimos toda la documentación de *${c.empresa}* para tu cierre de ${state.currentMonth}. Seguimos avanzando con tu Pre-Cierre Día 10.`;
  openWa(c.telefono, msg);
}

function remindPaymentWA(cid) {
  const c = state.clients.find((x) => x.id === cid);
  if (!c) return;
  const msg = `Hola ${c.contacto || ""}, buen día. Te saluda Emmanuel de *SOLFICAD*. Solo para compartirte un recordatorio amable sobre los honorarios mensuales de *${c.empresa}* (${mxn(c.iguala, 2)} MXN + IVA · ${state.currentMonth}). Si ya realizaste el pago, por favor compártenos tu comprobante. ¡Quedo a tus órdenes!`;
  openWa(c.telefono, msg);
}

/* ==========================================================================
   VISTA 2: MATRIZ MENSUAL (Financial Cents Multi-RFC Grid)
   ========================================================================== */
function renderMatrix() {
  $("mxMonthEyebrow").textContent = `Ciclo Mensual · ${state.currentMonth} · CONTPAQi Multi RFC`;
  const q = ($("mxSearch")?.value || "").trim().toLowerCase();
  const owner = $("mxOwnerFilter")?.value || "Todos";
  const qf = $("mxQuickFilter")?.value || "Todos";

  const list = state.clients.filter((c) => {
    if (!isActiveClient(c)) return false;
    const mx = c.matrix || {};
    const mQ = !q || (c.empresa || "").toLowerCase().includes(q) || (c.rfc || "").toLowerCase().includes(q) || (c.giro || "").toLowerCase().includes(q);
    const mO = owner === "Todos" || c.assignee === owner;
    let mF = true;
    if (qf === "cliente") mF = Object.values(mx).includes("cliente") || (c.clientTasks || []).some((t) => !t.done);
    if (qf === "revision") mF = Object.values(mx).includes("revision");
    if (qf === "sin_precierre") mF = mx.precierre !== "listo";
    if (qf === "sin_cobrar") mF = mx.cobro !== "listo";
    return mQ && mO && mF;
  });

  $("matrixBody").innerHTML = list.length ? list.map((c) => {
    const mx = c.matrix || freshMatrix();
    const pct = clientProgressPct(c);
    return `
      <tr>
        <td class="col-cli">
          <div class="mx-cli-name" data-open-360="${esc(c.id)}:fiscal">${esc(c.empresa)}</div>
          <span class="mx-cli-rfc">${esc(c.rfc || "RFC pendiente")} · ${esc(c.regimen)}</span>
          <span class="mx-cli-sat">${esc(satDeadlineHint(c.rfc))}</span>
        </td>
        <td><span class="owner-chip ${ownerChipClass(c.assignee)}">${esc(c.assignee || "Emmanuel")}</span></td>
        <td class="mx-prog"><strong>${pct}%</strong><div class="mx-bar"><div style="width:${pct}%"></div></div></td>
        ${MATRIX_COLS.map((col) => {
          const st = mx[col.key] || "pendiente";
          const meta = CELL_STATES.find((s) => s.id === st) || CELL_STATES[0];
          return `<td><button type="button" class="cell-pill st-${st}" data-mx-cell="${esc(c.id)}:${col.key}" title="Clic para avanzar estado">${meta.short}</button></td>`;
        }).join("")}
        <td>
          <div class="mx-acts">
            <button type="button" class="btn btn-outline btn-sm" data-open-360="${esc(c.id)}:fiscal">360°</button>
            <button type="button" class="btn btn-ink btn-sm" data-open-360="${esc(c.id)}:precierre">Día 10</button>
          </div>
        </td>
      </tr>
    `;
  }).join("") : `<tr><td colspan="11" style="padding:32px;color:var(--muted);">No hay clientes que coincidan con el filtro.</td></tr>`;

  $("matrixBody").querySelectorAll("[data-mx-cell]").forEach((btn) => {
    btn.onclick = () => {
      const [cid, colKey] = btn.getAttribute("data-mx-cell").split(":");
      const c = state.clients.find((x) => x.id === cid);
      if (!c) return;
      c.matrix = c.matrix || freshMatrix();
      const idx = CELL_STATES.findIndex((s) => s.id === (c.matrix[colKey] || "pendiente"));
      const nextSt = CELL_STATES[(idx + 1) % CELL_STATES.length].id;
      c.matrix[colKey] = nextSt;
      if (nextSt === "listo" && (colKey === "precierre" || colKey === "cobro")) {
        executeRobots(getEnterpriseCtx(), `matrix:${colKey}`, c);
      }
      persist();
      renderMatrix();
    };
  });

  bindDynamicActions();
  refreshBadgesAndGoal();
}

$("mxSearch")?.addEventListener("input", renderMatrix);
$("mxOwnerFilter")?.addEventListener("change", renderMatrix);
$("mxQuickFilter")?.addEventListener("change", renderMatrix);
$("mxNewClientBtn")?.addEventListener("click", openClientModal);
$("mxNewMonthBtn")?.addEventListener("click", () => {
  if (!getRoleCaps().canManageSystem) {
    toast("Solo administración puede iniciar un nuevo ciclo mensual.");
    return;
  }
  if (!confirm("¿Archivar el cierre actual en el historial de cada cliente y reiniciar la Matriz Mensual para el nuevo mes?")) return;
  const prevMonth = state.currentMonth;
  const nextMonth = new Date().toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  state.clients.forEach((c) => {
    if (!isActiveClient(c)) return;
    const pc = c.precierre || {};
    const pcTotal = (Number(pc.isr) || 0) + (Number(pc.iva) || 0) + (Number(pc.retenciones) || 0) + (Number(pc.isnImss) || 0);
    c.monthlyHistory = Array.isArray(c.monthlyHistory) ? c.monthlyHistory : [];
    c.monthlyHistory.unshift({
      periodo: prevMonth,
      closedAt: todayIso(),
      progressPct: clientProgressPct(c),
      cobrado: (c.matrix || {}).cobro === "listo",
      precierreTotal: pcTotal,
      iguala: Number(c.iguala) || 0
    });
    if (c.monthlyHistory.length > 24) c.monthlyHistory = c.monthlyHistory.slice(0, 24);
    c.precierre = {
      periodo: nextMonth,
      ingresos: 0,
      gastos: 0,
      isr: 0,
      iva: 0,
      retenciones: 0,
      isnImss: 0,
      impuestoMesAnterior: pcTotal > 0 ? pcTotal : (Number(pc.impuestoMesAnterior) || 0),
      estatusImssIsn: pc.estatusImssIsn || "Al corriente",
      carpetaEntregada: "En integración (entrega Día 15)",
      notaLuisManuel: "",
      notas: ""
    };
    c.matrix = freshMatrix();
    c.clientTasks = freshClientTasks();
  });
  state.currentMonth = nextMonth;
  pushFeed("system", "📅 Nuevo ciclo mensual iniciado", `Se archivó ${prevMonth} en el historial y se reiniciaron cifras del Día 10.`, "");
  persist();
  renderMatrix();
  toast(`Historial de ${prevMonth} guardado. Nuevo ciclo: ${state.currentMonth}.`);
});

$("mxExportCsvBtn")?.addEventListener("click", () => {
  const headers = ["Empresa", "RFC", "Regimen", "Estatus", "Socio", "Avance%", ...MATRIX_COLS.map((c) => c.label), "Iguala"];
  const rows = state.clients.map((c) => [
    `"${(c.empresa || "").replace(/"/g, '""')}"`,
    c.rfc || "",
    c.regimen || "",
    isActiveClient(c) ? "Activo" : "Inactivo",
    c.assignee || "",
    `${clientProgressPct(c)}%`,
    ...MATRIX_COLS.map((col) => (c.matrix || {})[col.key] || "pendiente"),
    c.iguala || 0
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SOLFICAD_Matriz_Mensual_${todayIso()}.csv`;
  a.click();
  toast("Matriz exportada a CSV.");
});

/* ==========================================================================
   VISTA 3: CLIENTES 360° (TaxDome / Canopy Client Hub)
   ========================================================================== */
function expBadge(label, iso) {
  if (!iso) return `<span class="exp-pill">${label}: s/f</span>`;
  const d = daysBetween(iso, todayIso());
  const cls = d < 0 ? "exp-bad" : d <= 45 ? "exp-warn" : "exp-ok";
  const txt = d < 0 ? `vencida (${Math.abs(d)}d)` : d <= 45 ? `${d}d` : "vigente";
  return `<span class="exp-pill ${cls}">${label}: ${txt}</span>`;
}

function renderClients360() {
  const q = ($("cliSearch")?.value || "").trim().toLowerCase();
  const list = state.clients.filter((c) => !q || (c.empresa || "").toLowerCase().includes(q) || (c.rfc || "").toLowerCase().includes(q));

  $("clientsGrid").innerHTML = list.length ? list.map((c) => {
    const pct = clientProgressPct(c);
    const dosDone = (c.dossier || []).filter((d) => d.done).length;
    const dosTot = (c.dossier || []).length || 1;
    const opCls = c.opinion32d === "Positiva" ? "exp-ok" : c.opinion32d === "Negativa" ? "exp-bad" : "exp-warn";
    return `
      <article class="client-card" ${isActiveClient(c) ? "" : `style="opacity:0.68;"`}>
        <div class="cc-top">
          <div>
            <h3>${esc(c.empresa)}</h3>
            <span class="cc-rfc">${esc(c.rfc || "RFC pendiente")} · ${esc(c.regimen)}</span>
            <span class="cc-giro">${esc(c.giro || c.etapa)}</span>
          </div>
          <div class="cc-price">${mxn(c.iguala || 0)}<small>+ IVA / mes</small></div>
        </div>
        <div class="cc-badges">
          ${isActiveClient(c) ? "" : `<span class="exp-pill exp-warn">Inactivo / Pausado</span>`}
          <span class="exp-pill ${opCls}">32-D: ${esc(c.opinion32d || "Por revisar")}</span>
          ${expBadge("e.firma", c.efirmaExp)}
          ${expBadge("CSD", c.csdExp)}
          <span class="exp-pill">Exp: ${dosDone}/${dosTot}</span>
        </div>
        <div class="cc-prog-row">
          <div><span>Avance mensual (${esc(state.currentMonth)})</span><strong>${pct}%</strong></div>
          <div class="mx-bar"><div style="width:${pct}%"></div></div>
        </div>
        <div class="cc-foot">
          <span class="owner-chip ${ownerChipClass(c.assignee)}">${esc(c.assignee || "Emmanuel")}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" data-open-360="${esc(c.id)}:precierre">Pre-Cierre</button>
            <button type="button" class="btn btn-ink btn-sm" data-open-360="${esc(c.id)}:fiscal">Expediente 360°</button>
          </div>
        </div>
      </article>
    `;
  }).join("") : `<div class="k-empty" style="grid-column:1/-1;padding:38px;">Sin clientes activos todavía. Usa <strong>+ Nuevo Cliente</strong> o convierte un prospecto desde el CRM.</div>`;

  bindDynamicActions();
  refreshBadgesAndGoal();
}

$("cliSearch")?.addEventListener("input", renderClients360);
$("newClientBtn")?.addEventListener("click", openClientModal);

/* ==========================================================================
   DRAWER EXPEDIENTE 360° (5 sub-pestañas + Generador PDF Pre-Cierre Día 10)
   ========================================================================== */
function openClient360(cid, tab = "fiscal") {
  const c = state.clients.find((x) => x.id === cid);
  if (!c) return;
  activeClientId = cid;
  activeC360Tab = tab;

  $("c360RfcBadge").textContent = `${c.rfc || "RFC pendiente"} · ${satDeadlineHint(c.rfc)}`;
  $("c360Title").textContent = c.empresa;
  document.querySelectorAll(".c360-tab").forEach((t) => t.classList.toggle("active", t.dataset.c360Tab === tab));
  renderC360Body(c);
  $("c360Backdrop").classList.remove("is-hidden");
  $("client360Drawer").classList.remove("is-hidden");
}

function closeClient360() {
  activeClientId = null;
  $("c360Backdrop").classList.add("is-hidden");
  $("client360Drawer").classList.add("is-hidden");
}

$("c360CloseBtn")?.addEventListener("click", closeClient360);
$("c360Backdrop")?.addEventListener("click", closeClient360);
document.querySelectorAll(".c360-tab").forEach((t) => {
  t.addEventListener("click", () => {
    const c = state.clients.find((x) => x.id === activeClientId);
    if (!c) return;
    activeC360Tab = t.dataset.c360Tab;
    document.querySelectorAll(".c360-tab").forEach((x) => x.classList.toggle("active", x === t));
    renderC360Body(c);
  });
});

function renderC360Body(c) {
  const body = $("c360Body");
  if (activeC360Tab === "fiscal") {
    body.innerHTML = `
      <div class="sat-hint-box"><strong>Calendario SAT según RFC:</strong> ${esc(satDeadlineHint(c.rfc))}<br/><small>En Jalisco el Impuesto Sobre Nómina (ISN) vence el <strong>día 12</strong> — por eso entregamos Pre-Cierre el <strong>Día 10</strong>.</small></div>
      <div class="drawer-sec">
        <div class="form-row">
          <label>Empresa / Razón Social<input id="f360Empresa" type="text" value="${esc(c.empresa)}" /></label>
          <label>RFC<input id="f360Rfc" type="text" value="${esc(c.rfc || "")}" /></label>
        </div>
        <div class="form-row">
          <label>Contacto<input id="f360Contacto" type="text" value="${esc(c.contacto || "")}" /></label>
          <label>WhatsApp<input id="f360Tel" type="text" value="${esc(c.telefono || "")}" /></label>
        </div>
        <div class="form-row">
          <label>Régimen<select id="f360Reg"><option ${c.regimen === "Persona Moral" ? "selected" : ""}>Persona Moral</option><option ${c.regimen === "PFAE" ? "selected" : ""}>PFAE</option><option ${c.regimen === "RESICO" ? "selected" : ""}>RESICO</option></select></label>
          <label>Socio / Responsable<select id="f360Owner"><option ${c.assignee === "Emmanuel" ? "selected" : ""}>Emmanuel</option><option ${c.assignee === "Luis Manuel" ? "selected" : ""}>Luis Manuel</option><option ${c.assignee === "Mayra" ? "selected" : ""}>Mayra</option></select></label>
        </div>
        <div class="form-row">
          <label>Giro / Particularidad<input id="f360Giro" type="text" value="${esc(c.giro || "")}" /></label>
          <label>Iguala mensual ($ MXN)<input id="f360Iguala" type="number" min="0" step="100" value="${c.iguala || 0}" /></label>
        </div>
        <div class="form-row">
          <label>Opinión 32-D<select id="f360Op"><option ${c.opinion32d === "Positiva" ? "selected" : ""}>Positiva</option><option ${c.opinion32d === "Negativa" ? "selected" : ""}>Negativa</option><option ${c.opinion32d === "Por revisar" ? "selected" : ""}>Por revisar</option></select></label>
          <label>Buzón Tributario<select id="f360Buz"><option ${c.buzonStatus === "Al día" ? "selected" : ""}>Al día</option><option ${c.buzonStatus === "Revisar mensaje" ? "selected" : ""}>Revisar mensaje</option><option ${c.buzonStatus === "Sin habilitar" ? "selected" : ""}>Sin habilitar</option></select></label>
        </div>
        <div class="form-row">
          <label>Vence e.firma<input id="f360Ef" type="date" value="${esc(c.efirmaExp || "")}" /></label>
          <label>Vence CSD<input id="f360Csd" type="date" value="${esc(c.csdExp || "")}" /></label>
        </div>
        <label>Estatus del cliente
          <select id="f360Status">
            <option value="activo" ${isActiveClient(c) ? "selected" : ""}>Activo (suma a Matriz y facturación)</option>
            <option value="inactivo" ${!isActiveClient(c) ? "selected" : ""}>Inactivo / Pausado (conserva expediente e historial)</option>
          </select>
        </label>
        <div style="display:flex;justify-content:space-between;margin-top:6px;">
          ${getRoleCaps().canDeleteRecords ? `<button type="button" class="btn btn-ghost-danger btn-sm" id="f360DelBtn">Eliminar cliente</button>` : `<span></span>`}
          <button type="button" class="btn btn-ink" id="f360SaveBtn">Guardar Perfil Fiscal</button>
        </div>
      </div>
    `;
    $("f360SaveBtn").onclick = () => {
      c.empresa = $("f360Empresa").value.trim() || c.empresa;
      c.rfc = $("f360Rfc").value.trim().toUpperCase();
      c.contacto = $("f360Contacto").value.trim();
      c.telefono = $("f360Tel").value.trim();
      c.regimen = $("f360Reg").value;
      c.assignee = $("f360Owner").value;
      c.giro = $("f360Giro").value.trim();
      c.iguala = Number($("f360Iguala").value) || 0;
      c.opinion32d = $("f360Op").value;
      c.buzonStatus = $("f360Buz").value;
      c.efirmaExp = $("f360Ef").value;
      c.csdExp = $("f360Csd").value;
      c.status = $("f360Status").value || "activo";
      persist();
      $("c360RfcBadge").textContent = `${c.rfc || "RFC pendiente"} · ${satDeadlineHint(c.rfc)}`;
      $("c360Title").textContent = c.empresa;
      if (activeView === "matriz") renderMatrix();
      if (activeView === "clientes") renderClients360();
      if (activeView === "hoy") renderHoy();
      toast("Perfil fiscal guardado.");
    };
    if ($("f360DelBtn")) {
      $("f360DelBtn").onclick = () => {
        if (!getRoleCaps().canDeleteRecords) { toast("Solo administración puede eliminar clientes."); return; }
        if (!confirm(`¿Eliminar "${c.empresa}"?`)) return;
        state.clients = state.clients.filter((x) => x.id !== c.id);
        persist();
        closeClient360();
        switchView(activeView);
        toast("Cliente eliminado.");
      };
    }
  } else if (activeC360Tab === "solicitudes") {
    c.clientTasks = c.clientTasks || freshClientTasks();
    body.innerHTML = `
      <div class="drawer-sec">
        <span class="q-sec-lbl">Documentos mensuales solicitados al cliente (Financial Cents)</span>
        <div class="check-list-card">
          ${c.clientTasks.map((t) => `
            <label class="chk-line ${t.done ? "is-done" : ""}">
              <input type="checkbox" data-ctask="${esc(t.id)}" ${t.done ? "checked" : ""} />
              <span>${esc(t.text)}</span>
            </label>
          `).join("")}
        </div>
        <div class="note-add" style="margin-top:6px;">
          <input type="text" id="newCTaskInput" placeholder="Agregar solicitud personalizada..." />
          <button type="button" class="btn btn-outline btn-sm" id="addCTaskBtn">Agregar</button>
        </div>
        <button type="button" class="btn btn-wa btn-full" id="chaseDocsBtn" style="margin-top:6px;">↗ Pedir solo los faltantes por WhatsApp</button>
      </div>
    `;
    body.querySelectorAll("[data-ctask]").forEach((cb) => {
      cb.onchange = () => {
        const t = c.clientTasks.find((x) => x.id === cb.dataset.ctask);
        if (t) t.done = cb.checked;
        persist();
        renderC360Body(c);
        if (activeView === "hoy") renderHoy();
        if (activeView === "matriz") renderMatrix();
      };
    });
    $("addCTaskBtn").onclick = () => {
      const txt = $("newCTaskInput").value.trim();
      if (!txt) return;
      c.clientTasks.push({ id: store.uid("t"), text: txt, done: false });
      persist();
      renderC360Body(c);
    };
    $("chaseDocsBtn").onclick = () => chaseMissingDocsWA(c.id);
  } else if (activeC360Tab === "precierre") {
    c.precierre = c.precierre || {
      periodo: state.currentMonth,
      ingresos: 0,
      gastos: 0,
      isr: 0,
      iva: 0,
      retenciones: 0,
      isnImss: 0,
      impuestoMesAnterior: Number(c.monthlyHistory?.[0]?.precierreTotal) || 0,
      estatusImssIsn: "Al corriente",
      carpetaEntregada: "En integración (entrega Día 15)",
      notaLuisManuel: "",
      notas: ""
    };
    const pc = c.precierre;
    const prevDefault =
      Number(pc.impuestoMesAnterior) > 0
        ? Number(pc.impuestoMesAnterior)
        : Number(c.monthlyHistory?.[0]?.precierreTotal) || 0;
    const notaVal = pc.notaLuisManuel ?? pc.notas ?? "";
    const imssVal = pc.estatusImssIsn || "Al corriente";
    const carpetaVal = pc.carpetaEntregada || "En integración (entrega Día 15)";
    const initMetrics = computeExecMetrics(c, { ...pc, impuestoMesAnterior: prevDefault }, state.currentMonth, MATRIX_COLS);

    const buildLiveHtml = (m) => {
      const deltaTxt =
        m.deltaImpPct !== null
          ? `${m.deltaImpPct > 0 ? "▲ +" : m.deltaImpPct < 0 ? "▼ " : "• "}${m.deltaImpPct}% vs mes ant.`
          : "Sin comparativo previo";
      const margenTxt = m.margenPct !== null ? `Margen est.: ${m.margenPct}%` : "Captura ingresos";
      const cargaTxt = m.cargaFiscalPct !== null ? `Carga: ${m.cargaFiscalPct}%` : "Día 10";
      return `
        <div class="exec-semaforo-pills">
          ${m.semaforo.map((s) => `<span class="exec-pill exec-pill-${s.tone}">${esc(s.label)}: ${esc(s.value)}</span>`).join("")}
        </div>
        <div class="exec-live-grid">
          <div class="exec-live-card">
            <span>Utilidad operativa est.</span>
            <strong>${mxn(m.utilidadEst, 2)}</strong>
            <small>${esc(margenTxt)}</small>
          </div>
          <div class="exec-live-card exec-live-ink">
            <span>Total impuestos Día 10</span>
            <strong>${mxn(m.totalImpuestos, 2)}</strong>
            <small>${esc(deltaTxt)} · ${esc(cargaTxt)}</small>
          </div>
        </div>
      `;
    };

    body.innerHTML = `
      <div class="drawer-sec">
        <span class="q-sec-lbl">Reporte Ejecutivo Mensual "Nivel Boutique" — Día 10</span>
        <div class="exec-live-box" id="pcLiveSummary">${buildLiveHtml(initMetrics)}</div>
        <label>Periodo fiscal<input id="pcPeriodo" type="text" value="${esc(pc.periodo || state.currentMonth)}" /></label>
        <div class="form-row">
          <label>Ingresos facturados ($)<input id="pcIng" type="number" step="100" value="${pc.ingresos || 0}" /></label>
          <label>Gastos deducibles ($)<input id="pcGas" type="number" step="100" value="${pc.gastos || 0}" /></label>
        </div>
        <div class="form-row">
          <label>ISR provisional est. ($)<input id="pcIsr" type="number" step="10" value="${pc.isr || 0}" /></label>
          <label>IVA a pagar / (favor) ($)<input id="pcIva" type="number" step="10" value="${pc.iva || 0}" /></label>
        </div>
        <div class="form-row">
          <label>Retenciones ISR/IVA ($)<input id="pcRet" type="number" step="10" value="${pc.retenciones || 0}" /></label>
          <label>ISN Jalisco (Día 12) / IMSS ($)<input id="pcIsn" type="number" step="10" value="${pc.isnImss || 0}" /></label>
        </div>
        <div class="form-row">
          <label>Impuestos mes anterior ($)<input id="pcPrevImp" type="number" step="10" value="${prevDefault}" /></label>
          <label>Estatus IMSS / ISN Jalisco
            <select id="pcImssIsn">
              ${IMSS_ISN_OPTIONS.map((opt) => `<option value="${esc(opt)}" ${imssVal === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
            </select>
          </label>
        </div>
        <label>Carpeta de acuses / entregables
          <select id="pcCarpeta">
            ${CARPETA_OPTIONS.map((opt) => `<option value="${esc(opt)}" ${carpetaVal === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
          </select>
        </label>
        <label>Nota personal de Luis Manuel Mercado<textarea id="pcNotas" rows="3" placeholder="Recomendación ejecutiva, alerta de deducibles o mensaje cercano para dirección...">${esc(notaVal)}</textarea></label>
        <div class="btn-pair">
          <button type="button" class="btn btn-outline" id="pcSaveBtn">Guardar Estimado</button>
          <button type="button" class="btn btn-terra" id="pcPrintBtn">🖨 Reporte Ejecutivo PDF</button>
        </div>
        <div class="btn-pair">
          <button type="button" class="btn btn-outline" id="pcCopyBtn">📋 Copiar resumen</button>
          <button type="button" class="btn btn-wa" id="pcWaBtn">↗ Enviar por WhatsApp</button>
        </div>
      </div>
    `;
    const readPcDraft = () => {
      const noteText = $("pcNotas").value.trim();
      return {
        periodo: $("pcPeriodo").value.trim(),
        ingresos: Number($("pcIng").value) || 0,
        gastos: Number($("pcGas").value) || 0,
        isr: Number($("pcIsr").value) || 0,
        iva: Number($("pcIva").value) || 0,
        retenciones: Number($("pcRet").value) || 0,
        isnImss: Number($("pcIsn").value) || 0,
        impuestoMesAnterior: Number($("pcPrevImp").value) || 0,
        estatusImssIsn: $("pcImssIsn").value,
        carpetaEntregada: $("pcCarpeta").value,
        notaLuisManuel: noteText,
        notas: noteText
      };
    };
    const syncLive = () => {
      const liveMetrics = computeExecMetrics(c, readPcDraft(), state.currentMonth, MATRIX_COLS);
      $("pcLiveSummary").innerHTML = buildLiveHtml(liveMetrics);
    };
    ["pcIng", "pcGas", "pcIsr", "pcIva", "pcRet", "pcIsn", "pcPrevImp", "pcImssIsn", "pcCarpeta"].forEach((id) => {
      $(id).addEventListener("input", syncLive);
      $(id).addEventListener("change", syncLive);
    });
    const savePc = () => {
      c.precierre = readPcDraft();
      persist();
    };
    $("pcSaveBtn").onclick = () => { savePc(); toast("Reporte Ejecutivo Día 10 guardado."); };
    $("pcPrintBtn").onclick = () => { savePc(); printPreCierrePDF(c); };
    $("pcCopyBtn").onclick = async () => {
      savePc();
      const text = buildExecReportSummaryText(c, { currentMonth: state.currentMonth, matrixCols: MATRIX_COLS });
      try {
        await navigator.clipboard.writeText(text);
        toast("Resumen ejecutivo copiado al portapapeles.");
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        toast("Resumen ejecutivo copiado.");
      }
    };
    $("pcWaBtn").onclick = () => {
      savePc();
      const msg = buildExecReportSummaryText(c, { currentMonth: state.currentMonth, matrixCols: MATRIX_COLS });
      openWa(c.telefono, msg);
    };
  } else if (activeC360Tab === "expediente") {
    c.dossier = c.dossier || freshDossier();
    const done = c.dossier.filter((d) => d.done).length;
    const isSigned = Boolean(c.contractSigned);
    body.innerHTML = `
      <div class="drawer-sec contract-gate-box ${isSigned ? "is-signed" : ""}">
        <div class="cg-head">
          <span class="q-sec-lbl" style="margin:0;">Carta de Servicios / Contrato Base</span>
          <span class="contract-pill ${isSigned ? "contract-pill-signed" : "contract-pill-pending"}">${isSigned ? "Firmado ✓" : "Pendiente"}</span>
        </div>
        <p style="margin:0;font-size:0.77rem;color:var(--ink);">
          ${isSigned
            ? `Firmada el <strong>${esc(c.contractSignedDate || "—")}</strong>${c.contractRef ? ` · ${esc(c.contractRef)}` : ""}${c.folio ? ` · Folio <span class="mono-num">${esc(c.folio)}</span>` : ""}`
            : "Genera la Carta de Servicios con los datos fiscales de este cliente y marca la firma al recibirla."}
        </p>
        <div class="btn-pair">
          <button type="button" class="btn btn-outline btn-sm" id="c360ContractPdfBtn">📄 Ver / Imprimir Contrato PDF</button>
          ${!isSigned ? `<button type="button" class="btn btn-sage btn-sm" id="c360MarkSignedBtn">✓ Marcar Firmado</button>` : ""}
        </div>
      </div>
      <div class="sec-rule-note"><strong>Resguardo de credenciales:</strong> Nunca anotes contraseñas del SAT, e.firma ni CSD en texto plano aquí ni en hojas de cálculo.</div>
      <div class="drawer-sec">
        <span class="q-sec-lbl">Expediente Base (${done} de ${c.dossier.length} completos)</span>
        <div class="check-list-card">
          ${c.dossier.map((d) => `
            <label class="chk-line ${d.done ? "is-done" : ""}">
              <input type="checkbox" data-dos="${esc(d.id)}" ${d.done ? "checked" : ""} />
              <span>${esc(d.text)}</span>
            </label>
          `).join("")}
        </div>
      </div>
    `;
    $("c360ContractPdfBtn").onclick = () => openContractModal(c, "client");
    $("c360MarkSignedBtn")?.addEventListener("click", () => {
      c.contractSigned = true;
      c.contractSignedDate = todayIso();
      const cartaItem = (c.dossier || []).find((d) => /carta de servicios/i.test(d.text));
      if (cartaItem) cartaItem.done = true;
      pushFeed("system", "✍ Carta de Servicios marcada firmada", `${c.empresa}`, `client:${c.id}`);
      persist();
      renderC360Body(c);
      if (activeView === "clientes") renderClients360();
      toast("Contrato marcado como firmado.");
    });
    body.querySelectorAll("[data-dos]").forEach((cb) => {
      cb.onchange = () => {
        const d = c.dossier.find((x) => x.id === cb.dataset.dos);
        if (d) d.done = cb.checked;
        persist();
        renderC360Body(c);
        if (activeView === "clientes") renderClients360();
      };
    });
  } else if (activeC360Tab === "cobranza") {
    const papaPct = Number(state.settings.papaShare ?? 70) / 100;
    const emmPct = Number(state.settings.emmanuelShare ?? 30) / 100;
    const pays = c.payments || [];
    body.innerHTML = `
      <div class="drawer-sec">
        <span class="q-sec-lbl">Iguala mensual y reparto padre–hijo</span>
        <div class="form-row">
          <div class="kpi-card" style="padding:10px;"><span class="kpi-lbl">Iguala (+ IVA)</span><strong style="font-family:var(--font-mono);font-size:1.25rem;color:var(--ink);">${mxn(c.iguala || 0)}</strong></div>
          <div class="kpi-card kpi-brass" style="padding:10px;"><span class="kpi-lbl">LM ${Math.round(papaPct*100)}% / EM ${Math.round(emmPct*100)}%</span><strong style="font-family:var(--font-mono);font-size:0.9rem;color:var(--ink);">${mxn(c.iguala * papaPct)} / ${mxn(c.iguala * emmPct)}</strong></div>
        </div>
        <div class="btn-pair">
          <button type="button" class="btn btn-sage" id="regPayBtn">✓ Registrar Pago del Mes</button>
          <button type="button" class="btn btn-wa" id="remPayBtn">↗ Recordar por WA</button>
        </div>
      </div>
      <div class="drawer-sec">
        <span class="q-sec-lbl">Historial de pagos registrados</span>
        <ul class="notes-timeline">
          ${pays.length ? pays.map((pay) => `<li><strong>${mxn(pay.monto, 2)} MXN</strong> — ${esc(pay.periodo)}<small>${esc(pay.fecha)} · ${esc(pay.nota || "Pago recibido")}</small></li>`).join("") : `<li style="border-left-color:var(--rule-strong);color:var(--muted);">Sin pagos registrados aún.</li>`}
        </ul>
      </div>
      ${(c.monthlyHistory || []).length ? `
      <div class="drawer-sec">
        <span class="q-sec-lbl">Historial de cierres mensuales (${c.monthlyHistory.length})</span>
        <ul class="notes-timeline">
          ${c.monthlyHistory.map((h) => `<li><strong>${esc(h.periodo)}</strong> — Avance ${h.progressPct}% · ${h.cobrado ? "Cobrado ✓" : "Sin cobrar"}<small>Cerrado: ${esc(h.closedAt)} · Pre-Cierre: ${mxn(h.precierreTotal || 0, 2)}</small></li>`).join("")}
        </ul>
      </div>` : ""}
    `;
    $("regPayBtn").onclick = () => {
      c.payments = c.payments || [];
      c.payments.unshift({ id: store.uid("pay"), periodo: state.currentMonth, monto: Number(c.iguala) || 0, fecha: todayIso(), nota: "Registrado en SOLFICAD OS" });
      c.matrix = c.matrix || freshMatrix();
      c.matrix.cobro = "listo";
      executeRobots(getEnterpriseCtx(), "matrix:cobro", c);
      persist();
      renderC360Body(c);
      if (activeView === "matriz") renderMatrix();
      if (activeView === "hoy") renderHoy();
      toast(`Pago registrado para ${c.empresa}.`);
    };
    $("remPayBtn").onclick = () => remindPaymentWA(c.id);
  }
}

function printPreCierrePDF(c) {
  printExecutiveReportPDF(c, {
    currentMonth: state.currentMonth,
    matrixCols: MATRIX_COLS,
    satDeadlineHint
  });
}

/* ==========================================================================
   VISTA 4: CRM VENTAS (Kanban 5 columnas + Lista + Drawer)
   ========================================================================== */
function dueBadgeHtml(iso) {
  if (!iso) return `<span class="due-ok">Sin fecha</span>`;
  const d = daysBetween(iso, todayIso());
  if (d < 0) return `<span class="due-overdue">Vencido ${Math.abs(d)}d</span>`;
  if (d === 0) return `<span class="due-today">Hoy</span>`;
  return `<span class="due-ok">En ${d}d</span>`;
}

function logProspecting(kind = "touch", count = 1) {
  const key = todayIso();
  state.prospectingLog = state.prospectingLog || {};
  state.prospectingLog[key] = state.prospectingLog[key] || { newLeads: 0, touches: 0 };
  if (kind === "new") state.prospectingLog[key].newLeads += count;
  else state.prospectingLog[key].touches += count;
}

function getTodayLog() {
  const key = todayIso();
  return (state.prospectingLog && state.prospectingLog[key]) || { newLeads: 0, touches: 0 };
}

function tempMeta(id) {
  return TEMPERATURES.find((t) => t.id === id) || TEMPERATURES[1];
}

function buildSocialLinks(p) {
  const soc = state.settings?.social || {};
  const waDigits = cleanPhone(p?.telefono);
  const igClean = String(p?.igHandle || "").trim().replace(/^@/, "");
  const fbClean = String(p?.fbHandle || "").trim();
  const safeIgDefault = safeHttpUrl(soc.igUrl !== "https://instagram.com/" ? soc.igUrl : "", "https://www.instagram.com/solficad/");
  const safeFbDefault = safeHttpUrl(soc.fbUrl !== "https://facebook.com/" ? soc.fbUrl : "", "https://www.facebook.com/solficad/");
  const safeMeta = safeHttpUrl(soc.metaInboxUrl, "https://business.facebook.com/latest/inbox/all");
  return {
    wa: waDigits ? `https://wa.me/${waDigits}` : "",
    ig: igClean ? `https://ig.me/m/${encodeURIComponent(igClean)}` : safeIgDefault,
    fb: fbClean ? `https://m.me/${encodeURIComponent(fbClean)}` : safeFbDefault,
    tel: waDigits ? `tel:+${waDigits}` : "",
    meta: safeMeta
  };
}

function renderCRM() {
  const today = todayIso();
  const activos = state.prospects.filter((p) => p.etapa !== "Cerrado" && p.etapa !== "Perdido");
  const lost = state.prospects.filter((p) => p.etapa === "Perdido");
  const won = state.prospects.filter((p) => p.etapa === "Cerrado");
  const due = activos.filter((p) => p.nextFollowUp && p.nextFollowUp <= today);
  const pipe = activos.reduce((s, p) => s + (Number(p.igualaEst) || 0), 0);
  const weighted = activos.reduce((s, p) => {
    const st = STAGES.find((x) => x.id === p.etapa);
    return s + (Number(p.igualaEst) || 0) * (st?.prob ?? 0.2);
  }, 0);
  const closed = state.clients.filter(isActiveClient).reduce((s, c) => s + (Number(c.iguala) || 0), 0);
  const papaPct = Number(state.settings.papaShare ?? 70) / 100;
  const emmPct = Number(state.settings.emmanuelShare ?? 30) / 100;
  const tLog = getTodayLog();
  const dNewGoal = Number(state.settings.dailyNewGoal ?? 10);
  const dTouchGoal = Number(state.settings.dailyTouchGoal ?? 5);
  const decided = won.length + lost.length;
  const winRate = decided > 0 ? Math.round((won.length / decided) * 100) : 0;

  $("kpiActivos").textContent = String(activos.length);
  $("kpiActivosSub").textContent = `${state.prospects.filter((p) => p.etapa === "Cotizado").length} cotizados · ${lost.length} perdidos`;
  $("kpiWeighted").textContent = mxn(Math.round(weighted));
  $("kpiPipeline").textContent = `Bruto: ${mxn(pipe)} / mes`;
  $("kpiProspToday").textContent = `${tLog.newLeads} / ${dNewGoal}`;
  $("kpiHoy").textContent = `Toques hoy: ${tLog.touches}/${dTouchGoal} · ${due.length} pend.`;
  $("kpiCerradas").textContent = mxn(closed);
  $("kpiSplit").textContent = `LM ${Math.round(papaPct * 100)}%: ${mxn(closed * papaPct)} · EM ${Math.round(emmPct * 100)}%: ${mxn(closed * emmPct)}${decided ? ` · ${winRate}%` : ""}`;
  if ($("toggleLostBtn")) $("toggleLostBtn").textContent = `Perdidos (${lost.length})`;

  const q = ($("crmSearch")?.value || "").trim().toLowerCase();
  const orig = $("crmOriginFilter")?.value || "Todos";
  const tempF = $("crmTempFilter")?.value || "Todos";
  const list = state.prospects.filter((p) => {
    if (p.etapa === "Perdido") return false;
    const mO = orig === "Todos" || p.origen === orig;
    const mT = tempF === "Todos" || (p.temp || "tibio") === tempF;
    const mQ = !q || (p.empresa || "").toLowerCase().includes(q) || (p.contacto || "").toLowerCase().includes(q) || (p.giro || "").toLowerCase().includes(q) || (p.folio || "").toLowerCase().includes(q) || (p.telefono || "").toLowerCase().includes(q);
    return mO && mT && mQ;
  });

  $("kanbanBoard").classList.toggle("is-hidden", crmMode !== "kanban");
  $("crmListWrap").classList.toggle("is-hidden", crmMode !== "lista");
  $("crmLostWrap")?.classList.toggle("is-hidden", !showLost);

  if (crmMode === "kanban") {
    $("kanbanBoard").innerHTML = STAGES.map((st) => {
      const items = list.filter((p) => p.etapa === st.id);
      return `
        <div class="k-col" data-stage="${st.id}">
          <div class="k-col-head"><div><strong>${st.label}</strong><small>${Math.round((st.prob || 0) * 100)}% · ${st.hint}</small></div><span class="k-count">${items.length}</span></div>
          ${items.length ? items.map((p) => {
            const tm = tempMeta(p.temp);
            return `
            <article class="p-card" draggable="true" data-pid="${esc(p.id)}" data-open-prospect="${esc(p.id)}">
              <div class="p-card-top">
                <span class="orig-tag orig-${esc(p.origen)}">${esc(p.origen)}</span>
                <div class="p-card-badges">
                  <span class="temp-chip temp-${tm.id}" title="${tm.label}">${tm.icon}</span>
                  ${p.etapa !== "Cerrado" ? `<span class="touch-pill">T${Math.min(4, Number(p.touchStep) || 1)}/4</span>` : ""}
                </div>
              </div>
              <h4>${esc(p.empresa)}</h4>
              <div class="p-contact">${esc(p.contacto || "")}${p.voboLuis ? ` · <span class="vobo-chip">LM ✓</span>` : ""}</div>
              <div class="p-card-foot"><span class="p-amount">${mxn(p.igualaEst || 0)}</span>${p.etapa === "Cerrado" ? `<span class="due-ok">Ganado</span>` : dueBadgeHtml(p.nextFollowUp)}</div>
            </article>`;
          }).join("") : `<div class="k-empty">Arrastra aquí</div>`}
        </div>
      `;
    }).join("");

    $("kanbanBoard").querySelectorAll(".p-card").forEach((c) => c.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", c.dataset.pid)));
    $("kanbanBoard").querySelectorAll(".k-col").forEach((col) => {
      col.ondragover = (e) => { e.preventDefault(); col.classList.add("drag-over"); };
      col.ondragleave = () => col.classList.remove("drag-over");
      col.ondrop = (e) => { e.preventDefault(); col.classList.remove("drag-over"); moveProspectStage(e.dataTransfer.getData("text/plain"), col.dataset.stage); };
    });
  } else {
    $("crmListBody").innerHTML = list.length ? list.map((p) => {
      const tm = tempMeta(p.temp);
      return `
      <tr data-open-prospect="${esc(p.id)}">
        <td><strong>${esc(p.empresa)}</strong><br/><small style="color:var(--muted)">${esc(p.contacto || "")}${p.giro ? ` · ${esc(p.giro)}` : ""}</small></td>
        <td><span class="orig-tag orig-${esc(p.origen)}">${esc(p.origen)}</span></td>
        <td><span class="temp-chip temp-${tm.id}">${tm.icon} ${tm.label}</span></td>
        <td><strong>${esc(p.etapa)}</strong></td>
        <td><span class="touch-pill">T${Math.min(4, Number(p.touchStep) || 1)}/4</span></td>
        <td class="r" style="font-family:var(--font-mono)">${mxn(p.igualaEst || 0)}</td>
        <td>${dueBadgeHtml(p.nextFollowUp)}</td>
        <td><button type="button" class="btn btn-outline btn-sm">Abrir</button></td>
      </tr>`;
    }).join("") : `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px;">Sin prospectos activos.</td></tr>`;
  }

  if (showLost && $("crmLostBody")) {
    $("crmLostBody").innerHTML = lost.length ? lost.map((p) => `
      <tr>
        <td><strong>${esc(p.empresa)}</strong><br/><small style="color:var(--muted)">${esc(p.contacto || "")}</small></td>
        <td><span class="orig-tag orig-${esc(p.origen)}">${esc(p.origen)}</span></td>
        <td>${esc(p.lostReason || "Sin motivo registrado")}</td>
        <td class="r" style="font-family:var(--font-mono)">${mxn(p.igualaEst || 0)}</td>
        <td><button type="button" class="btn btn-sage btn-sm" data-reactivate="${esc(p.id)}">↺ Reactivar</button></td>
      </tr>
    `).join("") : `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">No hay prospectos perdidos aún.</td></tr>`;
    $("crmLostBody").querySelectorAll("[data-reactivate]").forEach((btn) => {
      btn.onclick = () => reactivateProspect(btn.getAttribute("data-reactivate"));
    });
  }

  bindDynamicActions();
  refreshBadgesAndGoal();
}

function reactivateProspect(pid) {
  const p = state.prospects.find((x) => x.id === pid);
  if (!p) return;
  p.etapa = "Contactado";
  p.lostReason = "";
  p.nextFollowUp = todayIso();
  p.followUpLabel = "Reactivado";
  p.notes = p.notes || [];
  p.notes.unshift({ text: "Reactivado desde archivo de perdidos.", at: store.timestamp() });
  pushFeed("crm", "↺ Prospecto reactivado", `${p.empresa} regresó a Contactado.`, `prospect:${p.id}`);
  persist();
  renderCRM();
  toast(`${p.empresa} reactivado en Contactado.`);
}

function moveProspectStage(pid, st) {
  const p = state.prospects.find((x) => x.id === pid);
  if (!p || p.etapa === st) return;
  const prev = p.etapa;
  p.etapa = st;
  if (st === "Cotizado") { p.nextFollowUp = offsetIso(3); p.followUpLabel = "Seg. Día 3"; }
  pushFeed("crm", `🎯 CRM: ${prev} → ${st}`, `${p.empresa} (${p.contacto || ""})`, `prospect:${p.id}`);
  const ran = executeRobots(getEnterpriseCtx(), `crm:${st}`, p);
  persist();
  renderCRM();
  if (!ran) toast(`${p.empresa} → ${st}`);
}

document.querySelectorAll("[data-crm-mode]").forEach((b) => {
  b.onclick = () => { crmMode = b.dataset.crmMode; document.querySelectorAll("[data-crm-mode]").forEach((x) => x.classList.toggle("active", x === b)); renderCRM(); };
});
$("crmSearch")?.addEventListener("input", renderCRM);
$("crmOriginFilter")?.addEventListener("change", renderCRM);
$("crmTempFilter")?.addEventListener("change", renderCRM);
$("toggleLostBtn")?.addEventListener("click", () => { showLost = !showLost; renderCRM(); });
$("bulkImportBtn")?.addEventListener("click", openBulkImportModal);
$("newProspectBtn")?.addEventListener("click", () => openProspectModal());

function openDrawer(pid) {
  const p = state.prospects.find((x) => x.id === pid);
  if (!p) return;
  activeProspectId = pid;
  $("drFolioBadge").textContent = p.folio || "Sin folio vinculado";
  $("drTitle").textContent = p.empresa;
  $("drEmpresa").value = p.empresa || "";
  $("drContacto").value = p.contacto || "";
  $("drTelefono").value = p.telefono || "";
  $("drOrigen").value = p.origen || "WhatsApp";
  $("drTemp").value = p.temp || "tibio";
  $("drGiro").value = p.giro || "";
  $("drIgHandle").value = p.igHandle || "";
  $("drFbHandle").value = p.fbHandle || "";
  $("drRegimen").value = normalizeCrmRegimen(p.regimen);
  $("drIguala").value = p.igualaEst || 0;
  $("drEmpleados").value = p.empleados || "";
  $("drNextDate").value = p.nextFollowUp || "";
  $("drVoboCheck").checked = Boolean(p.voboLuis);
  $("drVoboNota").value = p.voboNota || "";
  $("drContractSigned").checked = Boolean(p.contractSigned);
  $("drContractDate").value = p.contractSignedDate || "";
  $("drContractRef").value = p.contractRef || "";
  $("drFirstPayCheck").checked = Boolean(p.firstPaymentConfirmed);
  syncDrawerContractUI(p);
  const linkedCli = state.clients.find((c) => c.id === p.convertedClientId) || (p.etapa === "Cerrado" ? state.clients.find((c) => (c.empresa || "").toLowerCase() === (p.empresa || "").toLowerCase()) : null);
  if ($("drConvertBtn")) {
    $("drConvertBtn").textContent = linkedCli ? "Ver en Clientes 360° →" : "Pasar a Cliente →";
  }
  $("drNewNote").value = "";

  $("drStagePills").innerHTML = STAGES.map((st) => `<button type="button" class="st-chip ${p.etapa === st.id ? "active" : ""}" data-dr-stage="${st.id}">${st.label}</button>`).join("");
  $("drStagePills").querySelectorAll("[data-dr-stage]").forEach((b) => b.onclick = () => { moveProspectStage(p.id, b.dataset.drStage); openDrawer(p.id); });

  const stepNum = Math.min(4, Math.max(1, Number(p.touchStep) || 1));
  const stepMeta = CADENCE_STEPS.find((c) => c.step === stepNum) || CADENCE_STEPS[0];
  $("drCadenceBar").innerHTML = `
    <div>
      <strong>Cadencia · Toque ${stepNum} de 4 (${esc(stepMeta.label)})</strong>
      <small>Próximo seguimiento: ${esc(p.nextFollowUp || "Sin fecha")}</small>
    </div>
    <button type="button" class="btn btn-ink btn-sm" id="drAdvanceCadenceBtn">✓ Registrar toque (+sig.)</button>
  `;
  $("drAdvanceCadenceBtn").onclick = () => {
    const nextStep = Math.min(4, (Number(p.touchStep) || 1) + 1);
    const nextMeta = CADENCE_STEPS.find((c) => c.step === nextStep) || CADENCE_STEPS[3];
    p.touchStep = nextStep;
    p.nextFollowUp = offsetIso(nextMeta.nextDays);
    p.followUpLabel = nextMeta.label;
    p.notes = p.notes || [];
    p.notes.unshift({ text: `Toque registrado → siguiente: ${nextMeta.label} (${p.nextFollowUp}).`, at: store.timestamp() });
    logProspecting("touch", 1);
    if (p.etapa === "Nuevo") {
      moveProspectStage(p.id, "Contactado");
    } else {
      pushFeed("crm", "📞 Toque comercial registrado", `${p.empresa} · ${nextMeta.label}`, `prospect:${p.id}`);
      persist();
    }
    if (activeView === "crm") renderCRM();
    openDrawer(p.id);
    toast(`Toque guardado. Próx.: ${p.nextFollowUp}`);
  };

  const links = buildSocialLinks(p);
  $("drSocialQuick").innerHTML = `
    ${links.wa ? `<a class="soc-btn soc-wa" href="${esc(links.wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
    <a class="soc-btn soc-ig" href="${esc(links.ig)}" target="_blank" rel="noopener">Instagram DM</a>
    <a class="soc-btn soc-fb" href="${esc(links.fb)}" target="_blank" rel="noopener">Messenger / FB</a>
    ${links.tel ? `<a class="soc-btn" href="${esc(links.tel)}">Llamar</a>` : ""}
    <a class="soc-btn" href="${esc(links.meta)}" target="_blank" rel="noopener">Meta Inbox</a>
  `;

  $("drWaChips").innerHTML = QUICK_REPLIES.map((qr) => `<button type="button" class="wa-link-btn" data-dr-qr="${qr.key}">↗ ${qr.label}</button>`).join("");
  $("drWaChips").querySelectorAll("[data-dr-qr]").forEach((b) => b.onclick = () => sendQuickReply(p, QUICK_REPLIES.find((q) => q.key === b.dataset.drQr)));

  const list = p.notes || [];
  $("drNotesList").innerHTML = list.length ? list.map((n) => `<li>${esc(n.text)}<small>${esc(n.at)}</small></li>`).join("") : `<li style="color:var(--muted);">Sin notas todavía.</li>`;
  $("drawerBackdrop").classList.remove("is-hidden");
  $("prospectDrawer").classList.remove("is-hidden");
}

function closeDrawer() { activeProspectId = null; $("drawerBackdrop").classList.add("is-hidden"); $("prospectDrawer").classList.add("is-hidden"); }
$("drCloseBtn")?.addEventListener("click", closeDrawer);
$("drawerBackdrop")?.addEventListener("click", closeDrawer);

$("drMarkLostBtn")?.addEventListener("click", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  openLostReasonModal(p);
});

$("drAddNoteBtn")?.addEventListener("click", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  const txt = $("drNewNote").value.trim();
  if (!p || !txt) return;
  p.notes = p.notes || [];
  p.notes.unshift({ text: txt, at: store.timestamp() });
  persist();
  openDrawer(p.id);
});
$("drSaveBtn")?.addEventListener("click", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  p.empresa = $("drEmpresa").value.trim() || p.empresa;
  p.contacto = $("drContacto").value.trim();
  p.telefono = $("drTelefono").value.trim();
  p.origen = $("drOrigen").value;
  p.temp = $("drTemp").value;
  p.giro = $("drGiro").value.trim();
  p.igHandle = $("drIgHandle").value.trim().replace(/^@/, "");
  p.fbHandle = $("drFbHandle").value.trim();
  p.regimen = $("drRegimen").value;
  p.igualaEst = Number($("drIguala").value) || 0;
  p.empleados = $("drEmpleados").value.trim();
  p.nextFollowUp = $("drNextDate").value;
  if (getRoleCaps().canToggleVobo) {
    p.voboLuis = $("drVoboCheck").checked;
    p.voboNota = $("drVoboNota").value.trim();
  }
  if (getRoleCaps().canManageClientsAndContracts) {
    p.contractSigned = $("drContractSigned").checked;
    p.contractSignedDate = $("drContractDate").value;
    p.contractRef = $("drContractRef").value.trim();
    p.firstPaymentConfirmed = $("drFirstPayCheck").checked;
    syncDrawerContractUI(p);
  }
  persist();
  closeDrawer();
  renderCRM();
  if (activeView === "hoy") renderHoy();
  toast("Prospecto guardado.");
});
$("drDeleteBtn")?.addEventListener("click", async () => {
  if (!getRoleCaps().canDeleteRecords) {
    toast("Solo administración puede eliminar registros.");
    return;
  }
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p || !confirm(`¿Eliminar "${p.empresa}"?`)) return;
  if (p.cloudLeadId) {
    state.processedLeadIds = Array.from(new Set([...(state.processedLeadIds || []), p.cloudLeadId])).slice(-200);
    await deleteIncomingLead(p.cloudLeadId);
  }
  state.prospects = state.prospects.filter((x) => x.id !== p.id);
  persist();
  if (isCloudSignedIn()) await saveWorkspaceToCloud(state);
  closeDrawer();
  renderCRM();
  if (activeView === "hoy") renderHoy();
  if (activeView === "bandeja") renderInbox();
  toast("Prospecto eliminado.");
});
$("drQuoteBtn")?.addEventListener("click", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  loadProspectIntoQuote(p);
  closeDrawer();
  switchView("cotizador");
});
function syncDrawerContractUI(p) {
  const pill = $("drContractPill");
  const box = $("drContractBox");
  if (!pill || !box) return;
  const signed = Boolean(p?.contractSigned);
  const generated = Boolean(p?.contractGeneratedAt);
  box.classList.toggle("is-signed", signed);
  if (signed) {
    pill.textContent = "Firmado ✓";
    pill.className = "contract-pill contract-pill-signed";
  } else if (generated) {
    pill.textContent = "Generado · falta firma";
    pill.className = "contract-pill contract-pill-gen";
  } else {
    pill.textContent = "Pendiente";
    pill.className = "contract-pill contract-pill-pending";
  }
}

function openContractModal(entity, kind = "prospect") {
  if (!entity) return;
  const d = getContractData(entity);
  $("modalTitle").textContent = "Carta de Servicios / Contrato Base PDF";
  $("modalForm").innerHTML = `
    <p style="margin:0;font-size:0.78rem;color:var(--muted);">Revisa los datos antes de imprimir las <strong>2 páginas tamaño carta</strong> con las 6 cláusulas oficiales, firmas de Luis Manuel, Emmanuel y el cliente, y sello SOLFICAD.</p>
    <div class="form-row">
      <label>Razón social o nombre *<input name="razonSocial" required value="${esc(d.razonSocial)}" /></label>
      <label>RFC<input name="rfc" value="${esc(d.rfc)}" placeholder="XAXX010101000" /></label>
    </div>
    <div class="form-row">
      <label>Contacto / Rep. legal *<input name="contacto" required value="${esc(d.contacto)}" /></label>
      <label>Folio vinculado<input name="folio" value="${esc(d.folio)}" placeholder="SOL-2026-001" /></label>
    </div>
    <div class="form-row">
      <label>Régimen fiscal
        <select name="regimen">
          ${["Persona Moral (S.A. / S. de R.L. / S.A.S.)", "Persona Física con Actividad Empresarial", "RESICO", "Alta nueva / Por definir"].map((r) => `<option ${d.regimen === r || (d.regimen.includes("Moral") && r.includes("Moral")) || (d.regimen.includes("PFAE") && r.includes("Empresarial")) ? "selected" : ""}>${r}</option>`).join("")}
        </select>
      </label>
      <label>Etapa contratada
        <select name="etapa">
          ${["Etapa 01 · RESICO", "Etapa 02 · Orden Integral", "Etapa 03 · Dirección", "Regularización SAT"].map((et) => `<option ${d.etapa === et ? "selected" : ""}>${et}</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="form-row">
      <label>Iguala mensual ($ MXN + IVA)<input name="iguala" type="number" min="0" step="100" value="${esc(d.iguala)}" /></label>
      <label>Fecha de inicio<input name="fechaInicio" type="date" value="${esc(d.fechaInicio)}" /></label>
    </div>
    <div class="form-row">
      <label>Máx. empleados incluidos<input name="maxEmpleados" type="number" min="0" value="${esc(d.maxEmpleados)}" /></label>
      <label>Máx. CFDI / mes<input name="maxCfdi" type="number" min="0" value="${esc(d.maxCfdi)}" /></label>
    </div>
    <div class="drawer-sec">
      <span class="q-sec-lbl">Cláusula 1 · Frentes incluidos en este contrato</span>
      <div class="ct-scope-checks">
        ${DEFAULT_CONTRACT_SCOPES.map((s) => `<label><input type="checkbox" name="scope_${s.key}" ${d.scopes[s.key] ? "checked" : ""} /><span><strong>${esc(s.title)}</strong></span></label>`).join("")}
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button>
      <button type="submit" class="btn btn-terra">📄 Generar e Imprimir PDF (2 pág.)</button>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const updated = {
      razonSocial: String(fd.get("razonSocial") || "").trim(),
      rfc: String(fd.get("rfc") || "Por capturar").trim().toUpperCase(),
      contacto: String(fd.get("contacto") || "").trim(),
      folio: String(fd.get("folio") || "SOL-2026-___").trim(),
      regimen: String(fd.get("regimen") || ""),
      etapa: String(fd.get("etapa") || "Etapa 02 · Orden Integral"),
      iguala: Number(fd.get("iguala")) || 0,
      fechaInicio: String(fd.get("fechaInicio") || todayIso()),
      maxEmpleados: String(fd.get("maxEmpleados") || "5"),
      maxCfdi: String(fd.get("maxCfdi") || "150"),
      scopes: {
        fiscal: fd.get("scope_fiscal") === "on",
        contable: fd.get("scope_contable") === "on",
        admin: fd.get("scope_admin") === "on",
        nomina: fd.get("scope_nomina") === "on"
      }
    };
    entity.contract = updated;
    entity.contractGeneratedAt = todayIso();
    if (updated.rfc && updated.rfc !== "POR CAPTURAR") entity.rfc = updated.rfc;
    pushFeed("system", "📄 Carta de Servicios generada", `${updated.razonSocial} · ${updated.folio}`, kind === "client" ? `client:${entity.id}` : `prospect:${entity.id}`);
    persist();
    if (kind === "prospect" && activeProspectId === entity.id) syncDrawerContractUI(entity);
    if (kind === "client" && activeClientId === entity.id) renderC360Body(entity);
    closeModal();
    printContractPDF(updated);
    toast("Abriendo vista previa del contrato (2 páginas).");
  };
}

function openConvertValidationModal(p) {
  if (!p) return;
  const isSigned = Boolean(p.contractSigned);
  $("modalTitle").textContent = "Validación Obligatoria · Alta de Cliente";
  $("modalForm").innerHTML = `
    <p style="margin:0;font-size:0.79rem;color:var(--muted);">Antes de pasar <strong>${esc(p.empresa)}</strong> a <strong>Clientes 360°</strong>, confirma que el contrato base ya está firmado por el cliente.</p>

    <div class="contract-val-alert ${isSigned ? "is-ok" : ""}" id="valGateAlert">
      <strong id="valGateHeadline">${isSigned ? "✓ Contrato validado — listo para dar de alta" : "🔒 Alta bloqueada: falta confirmar contrato firmado"}</strong>
      <span id="valGateSub">${isSigned ? "El expediente se creará con la Carta de Servicios marcada como firmada." : "Marca la casilla de abajo para habilitar el botón de alta."}</span>
    </div>

    <div class="drawer-sec">
      <div class="cg-head">
        <span class="q-sec-lbl" style="margin:0;">Paso 1 · Obligatorio</span>
        <button type="button" class="btn btn-outline btn-sm" id="valGenContractBtn">📄 Generar Contrato PDF</button>
      </div>
      <label class="vobo-check"><input type="checkbox" id="valContractSigned" ${isSigned ? "checked" : ""} /><span><strong>Confirmo que el cliente ya firmó la Carta de Servicios / Contrato Base</strong></span></label>
      <div class="form-row">
        <label>Fecha de firma<input type="date" id="valContractDate" value="${esc(p.contractSignedDate || todayIso())}" /></label>
        <label>Referencia / resguardo<input type="text" id="valContractRef" value="${esc(p.contractRef || "")}" placeholder="Ej. Firmado en oficina / PDF WA" /></label>
      </div>
    </div>

    <div class="drawer-sec">
      <span class="q-sec-lbl">Paso 2 · VoBo y Datos iniciales</span>
      <label class="vobo-check"><input type="checkbox" id="valVoboCheck" ${p.voboLuis ? "checked" : ""} /><span>VoBo Técnico de Luis Manuel Mercado (recomendado)</span></label>
      <div class="form-row">
        <label>RFC del cliente<input type="text" id="valRfc" value="${esc(p.rfc || p.contract?.rfc || "")}" placeholder="Opcional si aún falta CSF" /></label>
        <label style="justify-content:center;" class="vobo-check"><input type="checkbox" id="valFirstPay" ${p.firstPaymentConfirmed ? "checked" : ""} /><span>1er mes / anticipo confirmado</span></label>
      </div>
    </div>

    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button>
      <button type="submit" class="btn btn-sage" id="valConfirmConvertBtn" ${isSigned ? "" : "disabled"}>✓ Confirmar Alta en Clientes 360°</button>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;

  $("valGenContractBtn").onclick = () => {
    p.contractSigned = $("valContractSigned").checked;
    p.contractSignedDate = $("valContractDate").value;
    p.contractRef = $("valContractRef").value.trim();
    p.voboLuis = $("valVoboCheck").checked;
    p.firstPaymentConfirmed = $("valFirstPay").checked;
    if ($("valRfc").value.trim()) p.rfc = $("valRfc").value.trim().toUpperCase();
    openContractModal(p, "prospect");
  };

  const syncGate = () => {
    const ok = $("valContractSigned").checked;
    $("valConfirmConvertBtn").disabled = !ok;
    $("valGateAlert").classList.toggle("is-ok", ok);
    $("valGateHeadline").textContent = ok ? "✓ Contrato validado — listo para dar de alta" : "🔒 Alta bloqueada: falta confirmar contrato firmado";
    $("valGateSub").textContent = ok ? "El expediente se creará con la Carta de Servicios marcada como firmada." : "Marca la casilla de abajo para habilitar el botón de alta.";
  };
  $("valContractSigned").addEventListener("change", syncGate);

  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    if (!$("valContractSigned").checked) {
      toast("Debes confirmar el contrato firmado antes de dar de alta al cliente.");
      return;
    }
    p.contractSigned = true;
    p.contractSignedDate = $("valContractDate").value || todayIso();
    p.contractRef = $("valContractRef").value.trim();
    p.voboLuis = $("valVoboCheck").checked;
    p.firstPaymentConfirmed = $("valFirstPay").checked;
    const rfcVal = $("valRfc").value.trim().toUpperCase() || p.rfc || "Por capturar";
    p.rfc = rfcVal;

    const dossier = freshDossier();
    const cartaItem = dossier.find((d) => /carta de servicios/i.test(d.text));
    if (cartaItem) cartaItem.done = true;

    const mx = freshMatrix();
    const pays = [];
    if (p.firstPaymentConfirmed) {
      mx.cobro = "listo";
      pays.unshift({
        id: store.uid("pay"),
        periodo: state.currentMonth,
        monto: Number(p.igualaEst) || 0,
        fecha: todayIso(),
        nota: "1er mes / anticipo confirmado al dar de alta"
      });
    }

    const newCli = {
      id: store.uid("cli"),
      status: "activo",
      empresa: p.empresa,
      contacto: p.contacto,
      telefono: p.telefono,
      rfc: rfcVal,
      regimen: p.regimen.includes("Moral") ? "Persona Moral" : p.regimen.includes("RESICO") ? "RESICO" : "PFAE",
      giro: p.giro || "Nuevo cliente desde CRM",
      etapa: p.igualaEst >= 7500 ? "Etapa 03 · Dirección" : p.igualaEst <= 2800 && p.igualaEst > 0 ? "Etapa 01 · RESICO" : "Etapa 02 · Orden Integral",
      assignee: "Emmanuel",
      iguala: Number(p.igualaEst) || 0,
      empleados: parseInt(p.empleados, 10) || 0,
      folio: p.folio || "",
      contract: p.contract || null,
      contractSigned: true,
      contractSignedDate: p.contractSignedDate,
      contractRef: p.contractRef,
      opinion32d: "Por revisar",
      buzonStatus: "Revisar mensaje",
      efirmaExp: "",
      csdExp: "",
      matrix: mx,
      clientTasks: freshClientTasks(),
      dossier,
      precierre: {
        periodo: state.currentMonth,
        ingresos: 0,
        gastos: 0,
        isr: 0,
        iva: 0,
        retenciones: 0,
        isnImss: 0,
        impuestoMesAnterior: 0,
        estatusImssIsn: "Al corriente",
        carpetaEntregada: "En integración (entrega Día 15)",
        notaLuisManuel: "",
        notas: ""
      },
      payments: pays
    };

    state.clients.unshift(newCli);
    p.convertedClientId = newCli.id;
    p.etapa = "Cerrado";
    pushFeed("crm", "🏆 Cliente dado de alta (contrato firmado ✓)", `${p.empresa}${p.contractRef ? ` · ${p.contractRef}` : ""}`, `client:${newCli.id}`);
    executeRobots(getEnterpriseCtx(), "crm:Cerrado", p);
    persist();
    closeModal();
    closeDrawer();
    switchView("clientes");
    openClient360(newCli.id, "expediente");
    toast(`¡${p.empresa} dado de alta con contrato validado!`);
  };
}

$("drContractBtn")?.addEventListener("click", () => {
  if (!getRoleCaps().canManageClientsAndContracts) {
    toast("Solo Dirección / Administración puede emitir contratos.");
    return;
  }
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  p.empresa = $("drEmpresa").value.trim() || p.empresa;
  p.contacto = $("drContacto").value.trim();
  p.telefono = $("drTelefono").value.trim();
  p.regimen = $("drRegimen").value;
  p.igualaEst = Number($("drIguala").value) || 0;
  p.empleados = $("drEmpleados").value.trim();
  p.contractSigned = $("drContractSigned").checked;
  p.contractSignedDate = $("drContractDate").value;
  p.contractRef = $("drContractRef").value.trim();
  p.firstPaymentConfirmed = $("drFirstPayCheck").checked;
  openContractModal(p, "prospect");
});
function getCallCoachCtx() {
  return {
    state,
    store,
    persist,
    toast,
    pushFeed,
    openWa,
    moveProspectStage,
    loadProspectIntoQuote,
    switchView,
    closeModal,
    refreshDrawer: (id) => {
      if (activeView === "crm") renderCRM();
      if (activeView === "hoy") renderHoy();
      openDrawer(id);
    }
  };
}

$("drCallCoachBtn")?.addEventListener("click", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  openCallCoachModal(getCallCoachCtx(), p);
});

$("drContractSigned")?.addEventListener("change", () => {
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  p.contractSigned = $("drContractSigned").checked;
  if (p.contractSigned && !$("drContractDate").value) {
    $("drContractDate").value = todayIso();
  }
  p.contractSignedDate = $("drContractDate").value;
  syncDrawerContractUI(p);
});

$("drConvertBtn")?.addEventListener("click", () => {
  if (!getRoleCaps().canManageClientsAndContracts) {
    toast("Solo Dirección / Administración puede dar de alta clientes.");
    return;
  }
  const p = state.prospects.find((x) => x.id === activeProspectId);
  if (!p) return;
  const linkedCli = state.clients.find((c) => c.id === p.convertedClientId) || (p.etapa === "Cerrado" ? state.clients.find((c) => (c.empresa || "").toLowerCase() === (p.empresa || "").toLowerCase()) : null);
  if (linkedCli) {
    closeDrawer();
    switchView("clientes");
    openClient360(linkedCli.id, "expediente");
    toast(`${linkedCli.empresa} ya está dada de alta en Clientes 360°.`);
    return;
  }
  p.empresa = $("drEmpresa").value.trim() || p.empresa;
  p.contacto = $("drContacto").value.trim();
  p.telefono = $("drTelefono").value.trim();
  p.regimen = $("drRegimen").value;
  p.igualaEst = Number($("drIguala").value) || 0;
  p.empleados = $("drEmpleados").value.trim();
  p.voboLuis = $("drVoboCheck").checked;
  p.voboNota = $("drVoboNota").value.trim();
  p.contractSigned = $("drContractSigned").checked;
  p.contractSignedDate = $("drContractDate").value;
  p.contractRef = $("drContractRef").value.trim();
  p.firstPaymentConfirmed = $("drFirstPayCheck").checked;
  openConvertValidationModal(p);
});

function sendQuickReply(p, qr) {
  if (!p || !qr) return;
  const msg = qr.build(p, getCloudUserProfile());
  p.messages = p.messages || [];
  p.messages.push({ from: "emmanuel", channel: p.canal || "WhatsApp", text: msg, at: store.timestamp() });
  logProspecting("touch", 1);
  persist();
  openWa(p.telefono, msg);
  if (activeView === "bandeja") renderInbox();
  if (activeView === "crm") renderCRM();
}

/* ==========================================================================
   VISTA 5: COTIZADOR PDF
   ========================================================================== */
function buildQuoteScopeChecks() {
  $("qScopeChecks").innerHTML = SCOPE_CATALOG.map((s) => `<label class="scope-chk"><input type="checkbox" value="${s.id}" data-q-scope /><span>${esc(s.label)}</span></label>`).join("");
  $("qScopeChecks").querySelectorAll("[data-q-scope]").forEach((cb) => cb.addEventListener("change", renderQuotePreview));
}
function applyQuoteTpl(key, keepClient = false) {
  currentTpl = key;
  const tpl = QUOTE_TEMPLATES[key] || QUOTE_TEMPLATES.etapa2;
  document.querySelectorAll(".tpl-btn").forEach((b) => b.classList.toggle("active", b.dataset.tpl === key));
  if (!keepClient) { $("qRegimen").value = tpl.regimen; $("qEmpleados").value = tpl.empleados; $("qOperacion").value = tpl.operacion; }
  const set = new Set(tpl.scopes);
  $("qScopeChecks").querySelectorAll("[data-q-scope]").forEach((c) => { c.checked = set.has(c.value); });
  $("qIguala").value = tpl.iguala;
  $("qUnicoConcepto").value = tpl.unicoConcepto;
  $("qUnicoMonto").value = tpl.unicoMonto || "";
  $("qNota").value = tpl.nota;
  renderQuotePreview();
}
function loadProspectIntoQuote(p, tplOverride = "") {
  linkedProspectId = p.id;
  $("qLinkedPill").textContent = `Vinculada a: ${p.empresa}`;
  $("qLinkedPill").classList.remove("is-hidden");
  $("qFolio").value = p.folio || store.formatFolio(state.nextSeq);
  $("qFecha").value = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  $("qAtencion").value = p.contacto || "";
  $("qEmpresa").value = p.empresa || "";
  $("qRegimen").value = normalizeCrmRegimen(p.regimen);
  $("qEmpleados").value = p.empleados || "";
  const tplKey = tplOverride || (p.igualaEst >= 7500 ? "etapa3" : p.igualaEst >= 3500 ? "etapa2" : "etapa1");
  applyQuoteTpl(tplKey, true);
  if (p.igualaEst) $("qIguala").value = p.igualaEst;
  renderQuotePreview();
}
function renderQuotePreview() {
  const tpl = QUOTE_TEMPLATES[currentTpl] || QUOTE_TEMPLATES.etapa2;
  $("outFolio").textContent = $("qFolio").value.trim() || store.formatFolio(state.nextSeq);
  $("outFecha").textContent = $("qFecha").value.trim();
  $("outAtencion").textContent = $("qAtencion").value.trim() || "Cliente";
  $("outEmpresa").textContent = $("qEmpresa").value.trim() || "Empresa / Giro";
  $("outRegimen").textContent = $("qRegimen").value;
  $("outEmpleados").textContent = $("qEmpleados").value.trim() || "Por definir";
  $("outOperacion").textContent = $("qOperacion").value.trim() || "Operación estándar";
  $("outModalidad").textContent = $("qModalidad").value;
  $("outEtapa").textContent = tpl.stageName;
  const checked = new Set(Array.from($("qScopeChecks").querySelectorAll("[data-q-scope]:checked")).map((c) => c.value));
  const items = [...SCOPE_CATALOG.filter((s) => checked.has(s.id)).map((s) => s.label), ...$("qExtras").value.split("\n").map((l) => l.trim()).filter(Boolean)];
  $("outScopeCount").textContent = `${items.length} entregables`;
  $("outScopeList").innerHTML = items.length ? items.map((t) => `<li>${esc(t)}</li>`).join("") : `<li>Acompañamiento integral personalizado.</li>`;
  $("outIgualaDesc").textContent = `${tpl.stageName} · CONTPAQi Multi RFC y seguimiento directo`;
  $("outIgualaMonto").textContent = `${mxn($("qIguala").value, 2)} MXN ${$("qIva").value}`;
  const un = Number($("qUnicoMonto").value) || 0;
  $("outUnicoRow").classList.toggle("is-hidden", un <= 0);
  if (un > 0) { $("outUnicoConcepto").textContent = $("qUnicoConcepto").value.trim() || "Trámite único"; $("outUnicoMonto").textContent = `${mxn(un, 2)} MXN ${$("qIva").value}`; }
  $("outNota").textContent = $("qNota").value.trim();
}
function loadQuoteIntoEditor(q) {
  if (!q) return;
  linkedProspectId = q.prospectId || null;
  if (linkedProspectId) {
    $("qLinkedPill").textContent = `Vinculada a: ${q.empresa}`;
    $("qLinkedPill").classList.remove("is-hidden");
  } else {
    $("qLinkedPill").classList.add("is-hidden");
  }
  $("qFolio").value = q.folio || store.formatFolio(state.nextSeq);
  $("qFecha").value = q.fecha || new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  $("qAtencion").value = q.atencion || "";
  $("qEmpresa").value = q.empresa || "";
  if (q.regimen) $("qRegimen").value = q.regimen;
  if (q.empleados) $("qEmpleados").value = q.empleados;
  if (q.operacion) $("qOperacion").value = q.operacion;
  if (q.modalidad) $("qModalidad").value = q.modalidad;
  if (q.tpl && QUOTE_TEMPLATES[q.tpl]) applyQuoteTpl(q.tpl, true);
  if (Array.isArray(q.scopes)) {
    const sSet = new Set(q.scopes);
    $("qScopeChecks").querySelectorAll("[data-q-scope]").forEach((cb) => { cb.checked = sSet.has(cb.value); });
  }
  $("qExtras").value = q.extras || "";
  $("qIguala").value = q.iguala ?? 5000;
  $("qIva").value = q.iva || "+ IVA";
  $("qUnicoConcepto").value = q.unicoConcepto || "";
  $("qUnicoMonto").value = q.unicoMonto || "";
  if (q.nota !== undefined) $("qNota").value = q.nota;
  renderQuotePreview();
}

function renderQuoteHistory() {
  const body = $("quoteHistoryBody");
  const countEl = $("qHistCount");
  if (!body) return;
  const list = state.quotes || [];
  if (countEl) countEl.textContent = `${list.length} cotizaci${list.length === 1 ? "ón" : "ones"}`;

  body.innerHTML = list.length ? list.map((q) => {
    const stageLbl = (QUOTE_TEMPLATES[q.tpl]?.stageName) || (Number(q.iguala) >= 7500 ? "Etapa 03" : Number(q.iguala) >= 3500 ? "Etapa 02" : "Etapa 01");
    const stVal = q.status || "Enviada";
    return `
      <tr>
        <td class="mono-num"><strong>${esc(q.folio || "—")}</strong></td>
        <td style="font-size:0.74rem;color:var(--muted);">${esc(q.fecha || "—")}</td>
        <td><strong>${esc(q.empresa || "Sin empresa")}</strong><br/><small style="color:var(--muted)">${esc(q.atencion || "")}</small></td>
        <td style="font-size:0.74rem;">${esc(stageLbl)}</td>
        <td class="r mono-num">${mxn(q.iguala || 0, 2)}<br/><small style="color:var(--muted)">${esc(q.iva || "+ IVA")}</small></td>
        <td>
          <select class="q-status-select" data-q-status="${esc(q.id)}">
            <option value="Enviada" ${stVal === "Enviada" ? "selected" : ""}>Enviada</option>
            <option value="Aceptada" ${stVal === "Aceptada" ? "selected" : ""}>Aceptada</option>
            <option value="Rechazada" ${stVal === "Rechazada" ? "selected" : ""}>Rechazada</option>
          </select>
        </td>
        <td>
          <div style="display:flex;gap:5px;flex-wrap:nowrap;">
            <button type="button" class="btn btn-outline btn-sm" data-q-load="${esc(q.id)}">Cargar</button>
            <button type="button" class="btn btn-ink btn-sm" data-q-pdf="${esc(q.id)}">PDF</button>
            ${getRoleCaps().canDeleteRecords ? `<button type="button" class="btn btn-ghost-danger btn-sm" data-q-del="${esc(q.id)}">Eliminar</button>` : ""}
          </div>
        </td>
      </tr>
    `;
  }).join("") : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px;">Aún no has guardado cotizaciones. Crea la primera arriba y pulsa <strong>Guardar y Vincular al CRM</strong>.</td></tr>`;

  body.querySelectorAll("[data-q-status]").forEach((sel) => {
    sel.onchange = () => {
      const q = (state.quotes || []).find((x) => x.id === sel.getAttribute("data-q-status"));
      if (!q) return;
      q.status = sel.value;
      persist();
      toast(`${q.folio} → ${q.status}`);
    };
  });
  body.querySelectorAll("[data-q-load]").forEach((btn) => {
    btn.onclick = () => {
      const q = (state.quotes || []).find((x) => x.id === btn.getAttribute("data-q-load"));
      if (!q) return;
      loadQuoteIntoEditor(q);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast(`Cotización ${q.folio} cargada.`);
    };
  });
  body.querySelectorAll("[data-q-pdf]").forEach((btn) => {
    btn.onclick = () => {
      const q = (state.quotes || []).find((x) => x.id === btn.getAttribute("data-q-pdf"));
      if (!q) return;
      loadQuoteIntoEditor(q);
      setTimeout(() => $("qPrintBtn")?.click(), 80);
    };
  });
  body.querySelectorAll("[data-q-del]").forEach((btn) => {
    btn.onclick = () => {
      const q = (state.quotes || []).find((x) => x.id === btn.getAttribute("data-q-del"));
      if (!q || !confirm(`¿Eliminar la cotización "${q.folio}" del historial?`)) return;
      state.quotes = (state.quotes || []).filter((x) => x.id !== q.id);
      persist();
      renderQuoteHistory();
      toast(`Cotización ${q.folio} eliminada.`);
    };
  });
}

buildQuoteScopeChecks();
$("qFolio").value = store.formatFolio(state.nextSeq);
$("qFecha").value = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
applyQuoteTpl("etapa2", false);
renderQuoteHistory();
document.querySelectorAll(".tpl-btn").forEach((b) => b.onclick = () => applyQuoteTpl(b.dataset.tpl, Boolean($("qEmpresa").value.trim())));
["qFolio", "qFecha", "qAtencion", "qEmpresa", "qRegimen", "qEmpleados", "qOperacion", "qModalidad", "qExtras", "qIguala", "qIva", "qUnicoConcepto", "qUnicoMonto", "qNota"].forEach((id) => { $(id)?.addEventListener("input", renderQuotePreview); $(id)?.addEventListener("change", renderQuotePreview); });
$("qNewBtn")?.addEventListener("click", () => { linkedProspectId = null; $("qLinkedPill").classList.add("is-hidden"); $("qFolio").value = store.formatFolio(state.nextSeq); $("qAtencion").value = ""; $("qEmpresa").value = ""; $("qExtras").value = ""; applyQuoteTpl("etapa2", false); toast(`Folio nuevo: ${$("qFolio").value}`); });
$("qSaveLinkBtn")?.addEventListener("click", () => {
  const folio = $("qFolio").value.trim() || store.formatFolio(state.nextSeq);
  const fecha = $("qFecha").value.trim() || new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const empresa = $("qEmpresa").value.trim() || "Prospecto";
  const atencion = $("qAtencion").value.trim();
  const iguala = Number($("qIguala").value) || 0;
  const scopes = Array.from($("qScopeChecks").querySelectorAll("[data-q-scope]:checked")).map((c) => c.value);

  let target = linkedProspectId ? state.prospects.find((p) => p.id === linkedProspectId) : null;
  if (!target) {
    target = { id: store.uid("p"), empresa, contacto: atencion, telefono: "", igHandle: "", fbHandle: "", giro: "", temp: "caliente", touchStep: 2, lostReason: "", origen: "Web", canal: "WhatsApp", regimen: $("qRegimen").value, empleados: $("qEmpleados").value.trim(), etapa: "Cotizado", igualaEst: iguala, folio, nextFollowUp: offsetIso(3), followUpLabel: "Seg. Día 3", voboLuis: false, voboNota: "", createdAt: todayIso(), messages: [], notes: [] };
    state.prospects.unshift(target); linkedProspectId = target.id;
    executeRobots(getEnterpriseCtx(), "crm:Cotizado", target);
  } else {
    target.folio = folio; target.igualaEst = iguala;
    if (target.etapa !== "Cerrado" && target.etapa !== "Cotizado") {
      target.etapa = "Cotizado";
      executeRobots(getEnterpriseCtx(), "crm:Cotizado", target);
    }
    target.nextFollowUp = offsetIso(3); target.followUpLabel = "Seg. Día 3";
  }

  state.quotes = state.quotes || [];
  const snap = {
    folio, fecha, empresa, atencion,
    regimen: $("qRegimen").value,
    empleados: $("qEmpleados").value.trim(),
    operacion: $("qOperacion").value.trim(),
    modalidad: $("qModalidad").value,
    tpl: currentTpl, scopes,
    extras: $("qExtras").value,
    iguala,
    iva: $("qIva").value,
    unicoConcepto: $("qUnicoConcepto").value.trim(),
    unicoMonto: Number($("qUnicoMonto").value) || 0,
    nota: $("qNota").value.trim(),
    prospectId: target.id
  };
  const existingIdx = state.quotes.findIndex((q) => q.folio === folio);
  if (existingIdx >= 0) {
    state.quotes[existingIdx] = { ...state.quotes[existingIdx], ...snap };
  } else {
    state.quotes.unshift({ id: store.uid("q"), status: "Enviada", ...snap });
    const matchSeq = folio.match(/(\d+)$/);
    const seqNum = matchSeq ? Number(matchSeq[1]) : state.nextSeq;
    state.nextSeq = Math.max(Number(state.nextSeq) || 1, seqNum + 1);
  }

  pushFeed("crm", "📄 Cotización guardada", `${folio} · ${empresa} (${mxn(iguala)} ${snap.iva})`, `prospect:${target.id}`);
  persist();
  renderQuoteHistory();
  $("qFeedback").textContent = `✓ Guardada en Historial y vinculada (${folio}) en el CRM.`;
  toast(`Folio ${folio} guardado y ligado a ${target.empresa}`);
});
$("qPrintBtn")?.addEventListener("click", () => {
  document.body.classList.remove("printing-precierre", "printing-contract");
  const prev = document.title;
  document.title = `${$("qFolio").value.trim()}_${($("qEmpresa").value.trim() || "SOLFICAD").replace(/\s+/g, "_")}`;
  let restored = false;
  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = prev;
    window.removeEventListener("afterprint", restoreTitle);
  };
  window.addEventListener("afterprint", restoreTitle);
  window.print();
  setTimeout(() => {
    if (!window.matchMedia || !window.matchMedia("print").matches) restoreTitle();
  }, 30000);
});
$("qCopyWaBtn")?.addEventListener("click", async () => {
  const msg = `Hola ${$("qAtencion").value.trim() || ""}, le saludo de *SOLFICAD*.\nLe comparto la propuesta formal para *${$("qEmpresa").value.trim() || "su empresa"}* (Folio *${$("qFolio").value.trim()}*): ${mxn($("qIguala").value, 2)} MXN ${$("qIva").value}.\n— 33 2620 7908`;
  try { await navigator.clipboard.writeText(msg); } catch {}
  $("qFeedback").textContent = "✓ Mensaje copiado para WhatsApp.";
});

/* ==========================================================================
   VISTA 6: BANDEJA OMNICANAL + CONEXIÓN DE REDES & ENLACES
   ========================================================================== */
document.querySelectorAll("[data-inbox-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    inboxTab = btn.getAttribute("data-inbox-tab");
    document.querySelectorAll("[data-inbox-tab]").forEach((x) => x.classList.toggle("active", x === btn));
    renderInbox();
  });
});

function renderSocialConnectPane() {
  const pane = $("inboxConnectPane");
  if (!pane) return;
  const soc = state.settings?.social || {};
  const baseOs = `${location.origin}${location.pathname}`;
  const site = (soc.siteUrl || "https://mercadonajare-web.github.io/solficad/").replace(/\/?$/, "/");

  const trackingLinks = [
    { label: "Bio de Instagram → Sitio Web", url: `${site}?utm_source=instagram&utm_medium=bio` },
    { label: "Captura rápida desde Instagram → CRM", url: `${baseOs}?newlead=1&src=Instagram` },
    { label: "Publicaciones Facebook → Sitio Web", url: `${site}?utm_source=facebook&utm_medium=post` },
    { label: "Captura rápida desde Facebook → CRM", url: `${baseOs}?newlead=1&src=Facebook` },
    { label: "Ficha Google Maps → Sitio Web", url: `${site}?utm_source=google_maps&utm_medium=perfil` },
    { label: "Botón directo WhatsApp SOLFICAD", url: `https://wa.me/523326207908?text=${encodeURIComponent("Hola SOLFICAD, vengo de redes sociales y quiero información sobre sus servicios.")}` }
  ];

  pane.innerHTML = `
    <div class="social-hub-grid">
      <article class="social-card" style="border-top-color:var(--agave);">
        <div class="social-card-top"><h3>WhatsApp Business</h3><span class="status-live">ACTIVO HOY</span></div>
        <p>Puente directo con <strong>33 2620 7908</strong> mediante <code>wa.me</code> y 8 guiones listos (incluye prospección en frío GDL y Día 14). Historial guardado en cada ficha.</p>
        <a class="btn btn-wa btn-sm" href="https://wa.me/523326207908" target="_blank" rel="noopener">Abrir WhatsApp ↗</a>
      </article>
      <article class="social-card" style="border-top-color:#8B2F57;">
        <div class="social-card-top"><h3>Instagram DM</h3><span class="status-fase2">PUENTE · API FASE 3C</span></div>
        <p>Hoy abre el DM directo (<code>ig.me/m/@usuario</code>) y te permite registrar el mensaje entrante en la Bandeja. Para recibir DMs en automático se requiere Webhook HTTPS en Fase 2B/3C.</p>
        <a class="btn btn-outline btn-sm" href="${esc(safeHttpUrl(soc.igUrl !== "https://instagram.com/" ? soc.igUrl : "", "https://www.instagram.com/solficad/"))}" target="_blank" rel="noopener">Abrir Instagram ↗</a>
      </article>
      <article class="social-card" style="border-top-color:#1F4B99;">
        <div class="social-card-top"><h3>Facebook Messenger</h3><span class="status-fase2">PUENTE · API FASE 3C</span></div>
        <p>Conecta directo con Messenger (<code>m.me</code>) y tu bandeja unificada de <strong>Meta Business Suite</strong> (IG + FB juntos sin costo).</p>
        <a class="btn btn-outline btn-sm" href="${esc(safeHttpUrl(soc.metaInboxUrl, "https://business.facebook.com/latest/inbox/all"))}" target="_blank" rel="noopener">Meta Business Suite ↗</a>
      </article>
      <article class="social-card" style="border-top-color:var(--brass);">
        <div class="social-card-top"><h3>Web &amp; Webhook Nube</h3><span class="status-fase2">FASE 2B FIREBASE</span></div>
        <p>Tu página en GitHub Pages ya tiene enlaces hacia WhatsApp. En <strong>Fase 2B</strong> (Firebase Cloud Functions gratuito inicial) activaremos un webhook HTTPS para capturar leads automático desde Meta/Web.</p>
        <a class="btn btn-outline btn-sm" href="${esc(safeHttpUrl(site, "https://mercadonajare-web.github.io/solficad/"))}" target="_blank" rel="noopener">Ver Sitio Web ↗</a>
      </article>
    </div>

    <div class="settings-grid">
      <div class="set-card">
        <h3>Enlaces de Captura por Red</h3>
        <p>Copia estos enlaces en tu bio, posts y Google Maps. Los enlaces <code>?newlead=1</code> abren este CRM con el origen ya seleccionado.</p>
        <div class="utm-grid">
          ${trackingLinks.map((lk, i) => `
            <div class="utm-row">
              <div style="min-width:0;flex:1;"><strong>${esc(lk.label)}</strong><code>${esc(lk.url)}</code></div>
              <button type="button" class="btn btn-outline btn-sm" data-copy-link="${i}">Copiar</button>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="set-card">
        <h3>Perfiles y Webhook</h3>
        <p>Configura las URLs reales de tus cuentas para los botones rápidos del CRM y la Bandeja.</p>
        <label>Instagram URL<input type="text" id="socIgUrl" value="${esc((soc.igUrl && soc.igUrl !== "https://instagram.com/") ? soc.igUrl : "https://www.instagram.com/solficad/")}" placeholder="https://www.instagram.com/solficad/" /></label>
        <label>Facebook URL<input type="text" id="socFbUrl" value="${esc((soc.fbUrl && soc.fbUrl !== "https://facebook.com/") ? soc.fbUrl : "https://www.facebook.com/solficad/")}" placeholder="https://www.facebook.com/solficad/" /></label>
        <label>Meta Business Suite Inbox<input type="text" id="socMetaInboxUrl" value="${esc(soc.metaInboxUrl || "")}" /></label>
        <label>Webhook HTTPS (Fase 2B · opcional)<input type="text" id="socWebhookUrl" value="${esc(soc.webhookUrl || "")}" placeholder="Se llenará al conectar Firebase" /></label>
        <button type="button" class="btn btn-ink" id="saveSocialConfigBtn">Guardar Enlaces de Redes</button>
        <p class="toast-inline" id="socFeedback"></p>
      </div>
    </div>
  `;

  pane.querySelectorAll("[data-copy-link]").forEach((btn) => {
    btn.onclick = async () => {
      const idx = Number(btn.getAttribute("data-copy-link"));
      const url = trackingLinks[idx]?.url || "";
      try { await navigator.clipboard.writeText(url); } catch {}
      toast("Enlace copiado al portapapeles.");
    };
  });
  $("saveSocialConfigBtn").onclick = () => {
    const rawIg = $("socIgUrl").value.trim();
    const rawFb = $("socFbUrl").value.trim();
    const rawMeta = $("socMetaInboxUrl").value.trim();
    const rawHook = $("socWebhookUrl").value.trim();
    const checks = [
      ["Instagram", rawIg],
      ["Facebook", rawFb],
      ["Meta Inbox", rawMeta],
      ["Webhook", rawHook]
    ];
    for (const [label, val] of checks) {
      if (val && !safeHttpUrl(val)) {
        $("socFeedback").textContent = `⚠ URL de ${label} inválida: debe iniciar con https://`;
        toast(`URL de ${label} bloqueada por seguridad.`);
        return;
      }
    }
    state.settings.social = {
      ...(state.settings.social || {}),
      igUrl: safeHttpUrl(rawIg, "https://www.instagram.com/solficad/"),
      fbUrl: safeHttpUrl(rawFb, "https://www.facebook.com/solficad/"),
      metaInboxUrl: safeHttpUrl(rawMeta, "https://business.facebook.com/latest/inbox/all"),
      webhookUrl: rawHook ? safeHttpUrl(rawHook) : ""
    };
    persist();
    $("socFeedback").textContent = "✓ Enlaces guardados.";
    toast("Configuración de redes actualizada.");
  };
}

function renderInbox() {
  $("inboxChatsPane")?.classList.toggle("is-hidden", inboxTab !== "chats");
  $("inboxConnectPane")?.classList.toggle("is-hidden", inboxTab !== "connect");
  if (inboxTab === "connect") {
    renderSocialConnectPane();
    return;
  }

  if (!state.prospects.some((x) => x.id === activeInboxId)) {
    activeInboxId = state.prospects[0]?.id || null;
  }
  $("inboxThreads").innerHTML = state.prospects.length ? state.prospects.map((p) => {
    const last = (p.messages || [])[p.messages.length - 1];
    return `<div class="thread-item ${p.id === activeInboxId ? "active" : ""}" data-thread="${esc(p.id)}"><div class="thread-top"><strong>${esc(p.empresa)}</strong><span class="orig-tag orig-${esc(p.canal || p.origen)}">${esc(p.canal || p.origen)}</span></div><span class="thread-last">${esc(last ? last.text : "Sin mensajes")}</span></div>`;
  }).join("") : `<div style="padding:20px;color:var(--muted);text-align:center;">Sin conversaciones.</div>`;
  $("inboxThreads").querySelectorAll("[data-thread]").forEach((el) => el.onclick = () => { activeInboxId = el.dataset.thread; renderInbox(); });
  const p = state.prospects.find((x) => x.id === activeInboxId);
  if (!p) {
    $("inboxChat").innerHTML = `<div class="chat-empty">Selecciona una conversación o agrega un prospecto en <strong>CRM Ventas</strong>.</div>`;
    return;
  }
  const links = buildSocialLinks(p);
  $("inboxChat").innerHTML = `
    <div class="chat-head" style="flex-wrap:wrap;gap:8px;">
      <div><h3>${esc(p.empresa)}</h3><small>${esc(p.contacto || "")} · ${esc(p.telefono || "Sin teléfono")}</small></div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <a class="soc-btn soc-ig" href="${esc(links.ig)}" target="_blank" rel="noopener">IG DM</a>
        <a class="soc-btn soc-fb" href="${esc(links.fb)}" target="_blank" rel="noopener">Messenger</a>
        <a class="soc-btn" href="${esc(links.meta)}" target="_blank" rel="noopener">Meta Inbox</a>
        ${links.tel ? `<a class="soc-btn" href="${esc(links.tel)}">Llamar</a>` : ""}
        <button type="button" class="btn btn-outline btn-sm" id="inboxOpenCrm">Ver CRM</button>
      </div>
    </div>
    <div class="chat-msgs">${(p.messages || []).map((m) => `<div class="bubble ${esc(m.from)}">${esc(m.text)}<small>${esc(m.channel)} · ${esc(m.at)}</small></div>`).join("") || `<div class="chat-empty">Usa un atajo abajo o registra un mensaje entrante.</div>`}</div>
    <div class="chat-quick">${QUICK_REPLIES.map((qr) => `<button type="button" class="q-chip" data-inb-qr="${qr.key}">${qr.key}</button>`).join("")}</div>
    <div class="chat-mode-bar">
      <button type="button" class="chat-mode-btn ${inboxComposeMode === "outbound" ? "active" : ""}" data-inb-mode="outbound">📤 Enviar por WA (Emmanuel)</button>
      <button type="button" class="chat-mode-btn ${inboxComposeMode === "inbound" ? "active" : ""}" data-inb-mode="inbound">📥 Registrar entrante (Cliente IG/FB/WA)</button>
    </div>
    <div class="chat-compose">
      <input type="text" id="inboxDraft" placeholder="${inboxComposeMode === "inbound" ? "Pega el mensaje que te mandó el cliente..." : "Escribe respuesta para abrir en WhatsApp..."}" />
      <button type="button" class="btn ${inboxComposeMode === "inbound" ? "btn-ink" : "btn-terra"}" id="inboxSend">${inboxComposeMode === "inbound" ? "Guardar Entrante" : "Enviar WA"}</button>
    </div>
  `;
  $("inboxOpenCrm").onclick = () => { switchView("crm"); openDrawer(p.id); };
  $("inboxChat").querySelectorAll("[data-inb-qr]").forEach((b) => b.onclick = () => sendQuickReply(p, QUICK_REPLIES.find((q) => q.key === b.dataset.inbQr)));
  $("inboxChat").querySelectorAll("[data-inb-mode]").forEach((b) => b.onclick = () => { inboxComposeMode = b.getAttribute("data-inb-mode"); renderInbox(); });
  $("inboxSend").onclick = () => {
    const t = $("inboxDraft").value.trim();
    if (!t) return;
    if (inboxComposeMode === "inbound") {
      p.messages = p.messages || [];
      p.messages.push({ from: "cliente", channel: p.canal || p.origen || "Redes", text: t, at: store.timestamp() });
      pushFeed("crm", `📥 Mensaje entrante (${p.canal || p.origen})`, `${p.empresa}: ${t.slice(0, 80)}`, `prospect:${p.id}`);
      persist();
      renderInbox();
      toast("Mensaje entrante guardado en el historial.");
    } else {
      sendQuickReply(p, { key: "manual", build: () => t });
    }
  };
}

/* ==========================================================================
   VISTA 7: AJUSTES & RESPALDOS
   ========================================================================== */
function loadSettingsUI() {
  $("setPapa").value = state.settings.papaShare ?? 70;
  $("setEmmanuel").value = state.settings.emmanuelShare ?? 30;
  $("setGoal").value = state.settings.emmanuelGoal ?? 6000;
  refreshCloudSettingsUI();
}

function refreshCloudSettingsUI() {
  const cfg = getActiveFirebaseConfig();
  const pill = $("cloudStatusPill");
  const discBtn = $("fbDisconnectBtn");
  const outBtn = $("cloudSignOutBtn");
  const setOutBtn = $("settingsSignOutBtn");
  if (isCloudSignedIn()) {
    const email = getCloudUserEmail();
    const profile = getCloudUserProfile();
    const label = profile?.name ? `${profile.name} · ${email}` : email;
    const pillLabel = profile?.fullName || label;
    if (pill) { pill.textContent = `Conectado · ${pillLabel}`; pill.className = "status-live"; }
    if (discBtn) discBtn.classList.toggle("is-hidden", Boolean(EMBEDDED_FIREBASE_CONFIG));
    if (outBtn) outBtn.classList.remove("is-hidden");
    if (setOutBtn) setOutBtn.classList.remove("is-hidden");
    if ($("syncStatusTitle")) $("syncStatusTitle").textContent = "Nube Firebase · En vivo";
    if ($("syncStatusSub")) $("syncStatusSub").textContent = label;
  } else if (cfg) {
    if (pill) { pill.textContent = `Proyecto: ${cfg.projectId} · Sin sesión`; pill.className = "status-fase2"; }
    if (discBtn) discBtn.classList.toggle("is-hidden", Boolean(EMBEDDED_FIREBASE_CONFIG));
    if (outBtn) outBtn.classList.add("is-hidden");
    if (setOutBtn) setOutBtn.classList.add("is-hidden");
  } else {
    if (pill) { pill.textContent = "Modo local · Sin configurar"; pill.className = "status-fase2"; }
    if (discBtn) discBtn.classList.add("is-hidden");
    if (outBtn) outBtn.classList.add("is-hidden");
    if (setOutBtn) setOutBtn.classList.add("is-hidden");
  }
}

$("fbSaveConfigBtn")?.addEventListener("click", async () => {
  const raw = $("fbConfigInput")?.value || "";
  const cfg = parseFirebaseSnippet(raw);
  if (!cfg) {
    $("fbFeedback").textContent = "⚠ Config incompleta: pega el bloque con apiKey, authDomain, projectId y appId.";
    return;
  }
  try {
    saveCustomFirebaseConfig(cfg);
    $("fbFeedback").textContent = `✓ Guardado (${cfg.projectId}). Iniciando acceso privado...`;
    await applyRolePermissions();
bootFirebaseIfConfigured();
    refreshCloudSettingsUI();
  } catch (err) {
    $("fbFeedback").textContent = `⚠ ${err?.message || "No se pudo conectar Firebase."}`;
  }
});

$("fbDisconnectBtn")?.addEventListener("click", async () => {
  if (!confirm("¿Desconectar Firebase de este dispositivo? Tus datos locales se conservan intactos.")) return;
  try { await signOutPartner(); } catch {}
  clearCustomFirebaseConfig();
  $("authGate")?.classList.add("is-hidden");
  $("fbFeedback").textContent = "Desconectado. Regresaste a modo local.";
  refreshCloudSettingsUI();
  if (store.diskConnected) {
    if ($("syncStatusTitle")) $("syncStatusTitle").textContent = "App de Escritorio · Disco PC";
    if ($("syncStatusSub")) $("syncStatusSub").textContent = "Guardado en data/ + respaldo diario";
  }
});

$("fbShowRulesBtn")?.addEventListener("click", async () => {
  let rulesText = "";
  try {
    const res = await fetch("./firestore.rules", { cache: "no-store" });
    rulesText = res.ok ? await res.text() : "No se encontró firestore.rules.";
  } catch {
    rulesText = "No se pudo leer firestore.rules.";
  }
  $("modalTitle").textContent = "Reglas de Seguridad (firestore.rules)";
  $("modalForm").innerHTML = `
    <p style="margin:0;font-size:0.78rem;color:var(--muted);">Pega estas reglas en <strong>Firebase Console → Firestore Database → Reglas</strong> y pulsa <strong>Publicar</strong>. También recuerda crear tu documento en <code>solficad_members/{tu_uid}</code> con <code>active: true</code>.</p>
    <pre class="rules-code-box" id="rulesCodePre">${esc(rulesText)}</pre>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="mCancelBtn">Cerrar</button>
      <button type="button" class="btn btn-terra" id="mCopyRulesBtn">Copiar Reglas</button>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("mCopyRulesBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(rulesText); } catch {}
    toast("Reglas Firestore copiadas al portapapeles.");
  };
  $("modalForm").onsubmit = (e) => e.preventDefault();
});

$("authForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = $("authError");
  const btn = $("authSubmitBtn");
  const now = Date.now();
  if (now < authLockUntilMs) {
    const secs = Math.ceil((authLockUntilMs - now) / 1000);
    errEl.textContent = `Demasiados intentos fallidos. Espera ${secs}s antes de reintentar.`;
    errEl.classList.remove("is-hidden");
    return;
  }
  errEl.classList.add("is-hidden");
  btn.disabled = true;
  btn.textContent = "Entrando...";
  try {
    await signInPartner($("authEmail").value, $("authPassword").value);
    authFailCount = 0;
    authLockUntilMs = 0;
    $("authPassword").value = "";
  } catch (err) {
    authFailCount += 1;
    let extra = "";
    if (authFailCount >= 5) {
      const waitSec = authFailCount === 5 ? 15 : authFailCount === 6 ? 30 : 60;
      authLockUntilMs = Date.now() + waitSec * 1000;
      extra = ` (Pausa de seguridad: ${waitSec}s.)`;
    }
    errEl.textContent = (err?.message || "No se pudo iniciar sesión.") + extra;
    errEl.classList.remove("is-hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar al Despacho";
  }
});

$("authBypassLocalBtn")?.addEventListener("click", () => {
  $("authGate")?.classList.add("is-hidden");
  toast("Trabajando en modo local en esta PC.");
});

async function handleCloudSignOut() {
  closeMobileSidebar();
  await signOutPartner();
  if (!store.diskConnected) {
    store.clearLocalCache();
    state = getCleanEmptyState();
    renderHoy();
    renderQuoteHistory();
    refreshBadgesAndGoal();
    toast("Sesión cerrada y caché local limpiada.");
  } else {
    toast("Sesión cerrada.");
  }
  refreshCloudSettingsUI();
}
$("cloudSignOutBtn")?.addEventListener("click", handleCloudSignOut);
$("settingsSignOutBtn")?.addEventListener("click", handleCloudSignOut);

async function handleIncomingCloudLead(lead) {
  if (!lead || !lead.id) return;
  state.processedLeadIds = Array.isArray(state.processedLeadIds) ? state.processedLeadIds : [];
  if (state.processedLeadIds.includes(lead.id)) {
    markLeadProcessed(lead.id);
    return;
  }
  const exists = (state.prospects || []).some((p) => p.cloudLeadId === lead.id);
  if (exists) {
    state.processedLeadIds = Array.from(new Set([...state.processedLeadIds, lead.id])).slice(-200);
    markLeadProcessed(lead.id);
    return;
  }
  const orig = ["Web", "Instagram", "Facebook", "Google Maps", "WhatsApp"].includes(lead.origen) ? lead.origen : "Web";
  const newP = {
    id: store.uid("p"),
    cloudLeadId: lead.id,
    isExample: false,
    empresa: String(lead.empresa || "Lead Web").trim(),
    contacto: String(lead.contacto || "Dirección").trim(),
    telefono: String(lead.telefono || "").trim(),
    igHandle: "", fbHandle: "", giro: "",
    temp: "caliente", touchStep: 1, lostReason: "",
    origen: orig,
    canal: ["Instagram", "Facebook"].includes(orig) ? orig : "WhatsApp",
    regimen: normalizeCrmRegimen(lead.regimen),
    empleados: String(lead.empleados || ""),
    etapa: "Nuevo",
    igualaEst: 5000,
    folio: "",
    nextFollowUp: todayIso(),
    followUpLabel: "Lead entrante · Responder hoy",
    voboLuis: false, voboNota: "",
    createdAt: todayIso(),
    messages: lead.mensaje ? [{ from: "cliente", channel: orig, text: String(lead.mensaje), at: store.timestamp() }] : [],
    notes: [{ text: `Capturado automáticamente desde ${orig}.`, at: store.timestamp() }]
  };
  state.processedLeadIds = Array.from(new Set([...state.processedLeadIds, lead.id])).slice(-200);
  state.prospects.unshift(newP);
  logProspecting("new", 1);
  pushFeed("crm", `🎯 Nuevo lead automático (${orig})`, `${newP.empresa} · ${newP.contacto}`, `prospect:${newP.id}`);
  persist();
  await markLeadProcessed(lead.id);
  if (activeView === "crm" || activeView === "hoy" || activeView === "bandeja") switchView(activeView);
  toast(`🎯 Nuevo lead desde ${orig}: ${newP.empresa}`);
}

async function bootFirebaseIfConfigured() {
  const cfg = getActiveFirebaseConfig();
  const isLocalHost = ["127.0.0.1", "localhost"].includes(location.hostname);
  $("authBypassLocalBtn")?.classList.toggle("is-hidden", !isLocalHost);
  if (!cfg) {
    refreshCloudSettingsUI();
    return false;
  }
  $("authGate")?.classList.remove("is-hidden");
  try {
    await initFirebaseCloud(cfg, {
      onUser: (user) => {
        if (user) {
          $("authGate")?.classList.add("is-hidden");
          refreshCloudSettingsUI();
          applyRolePermissions();
          copilot?.refreshWelcome?.();
          toast(`Conectado en vivo (${user.email}).`);
        } else {
          $("authGate")?.classList.remove("is-hidden");
          refreshCloudSettingsUI();
          applyRolePermissions();
          copilot?.refreshWelcome?.();
        }
      },
      onProfile: () => {
        refreshCloudSettingsUI();
        applyRolePermissions();
        copilot?.refreshWelcome?.();
      },
      onWorkspaceMissing: () => {
        saveWorkspaceToCloud(state);
      },
      onWorkspaceUpdate: (remoteState, updatedBy) => {
        if (!remoteState || !Array.isArray(remoteState.clients)) return;
        const localPre = Array.isArray(state.preProspects) ? state.preProspects : [];
        const remotePre = Array.isArray(remoteState.preProspects) ? remoteState.preProspects : [];
        if (remoteState._cloudPreTrimmed === true && localPre.length > remotePre.length) {
          const remoteMap = new Map(remotePre.map((x) => [x.id, x]));
          const merged = localPre.map((x) => (remoteMap.has(x.id) ? { ...x, ...remoteMap.get(x.id) } : x));
          const localIds = new Set(localPre.map((x) => x.id));
          remotePre.forEach((x) => { if (!localIds.has(x.id)) merged.push(x); });
          remoteState.preProspects = merged;
        }
        state = store.hydrate(remoteState);
        store.save(state);
        $("qFolio").value = store.formatFolio(state.nextSeq || 1);
        renderQuoteHistory();
        renderQuotePreview();
        refreshBadgesAndGoal();
        switchView(activeView);
        if (updatedBy) toast(`Sincronizado desde ${updatedBy}`);
      },
      onIncomingLead: handleIncomingCloudLead,
      onError: (msg) => {
        toast(msg);
        if ($("fbFeedback")) $("fbFeedback").textContent = `⚠ ${msg}`;
      },
      onSaveError: (msg) => {
        toast(msg);
        if ($("fbFeedback")) $("fbFeedback").textContent = `⚠ ${msg}`;
      }
    });
    return true;
  } catch (err) {
    $("authGate")?.classList.add("is-hidden");
    if ($("fbFeedback")) $("fbFeedback").textContent = `⚠ No se pudo cargar Firebase (${err?.message || "red"}).`;
    return false;
  }
}
$("saveSettingsBtn")?.addEventListener("click", () => {
  const papaRaw = Number($("setPapa").value);
  const emmRaw = Number($("setEmmanuel").value);
  const goalRaw = Number($("setGoal").value);
  const papa = Number.isFinite(papaRaw) ? papaRaw : 70;
  const emm = Number.isFinite(emmRaw) ? emmRaw : 30;
  const goal = Number.isFinite(goalRaw) && goalRaw >= 0 ? goalRaw : 6000;
  if (papa < 0 || emm < 0 || Math.round(papa + emm) !== 100) {
    $("setFeedback").textContent = `⚠ Los porcentajes deben sumar 100% (actual: ${papa + emm}%).`;
    toast("Ajusta los porcentajes para que sumen 100%.");
    return;
  }
  state.settings.papaShare = papa;
  state.settings.emmanuelShare = emm;
  state.settings.emmanuelGoal = goal;
  persist();
  if (activeView === "hoy") renderHoy();
  if (activeView === "analitica") renderAnalyticsView(getEnterpriseCtx());
  $("setFeedback").textContent = `✓ Guardado (${papa}% / ${emm}%).`;
  toast("Configuración actualizada.");
});
$("exportBackupBtn")?.addEventListener("click", () => {
  state.settings.lastBackupAt = todayIso();
  persist();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  a.download = `SOLFICAD_OS_v3_Respaldo_${todayIso()}.json`;
  a.click();
  if (activeView === "hoy") renderHoy();
  toast("Respaldo JSON descargado.");
});
$("importBackupInput")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) {
    e.target.value = "";
    toast("El archivo JSON excede el límite permitido (5 MB).");
    return;
  }
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = stripDangerousKeys(JSON.parse(String(r.result)));
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.clients) || !Array.isArray(parsed.prospects)) {
        throw new Error("schema");
      }
      state = store.hydrate(parsed);
      persist();
      if ($("qFolio")) $("qFolio").value = store.formatFolio(state.nextSeq || 1);
      renderQuoteHistory();
      renderQuotePreview();
      switchView(activeView);
      toast("Respaldo restaurado y validado.");
    } catch {
      toast("Archivo JSON inválido o esquema no compatible.");
    } finally {
      e.target.value = "";
    }
  };
  r.readAsText(file);
});
$("clearExamplesBtn")?.addEventListener("click", async () => {
  if (!confirm("¿Borrar todos los registros [Ejemplo] y [Prueba] (clientes, prospectos, tareas, citas, cotizaciones y base DENUE de muestra) para dejar la nube limpia en cero?")) return;
  const isDemoOrTest = (x) => Boolean(x?.isExample) || /^\[(ejemplo|prueba)/i.test(String(x?.empresa || x?.title || ""));
  const removedPros = (state.prospects || []).filter(isDemoOrTest);
  const cloudDeletes = [];
  removedPros.forEach((p) => {
    if (p.cloudLeadId) {
      state.processedLeadIds = Array.from(new Set([...(state.processedLeadIds || []), p.cloudLeadId])).slice(-200);
      cloudDeletes.push(deleteIncomingLead(p.cloudLeadId));
    }
  });
  let purgedCount = 0;
  if (isCloudSignedIn()) {
    await Promise.all(cloudDeletes);
    purgedCount = await purgeTestIncomingLeads();
  }
  state.clients = (state.clients || []).filter((x) => !isDemoOrTest(x));
  state.prospects = (state.prospects || []).filter((x) => !isDemoOrTest(x));
  state.preProspects = (state.preProspects || []).filter((x) => !isDemoOrTest(x));
  state.quotes = (state.quotes || []).filter((x) => !isDemoOrTest(x));
  state.tasks = (state.tasks || []).filter((x) => !isDemoOrTest(x));
  state.events = (state.events || []).filter((x) => !isDemoOrTest(x) && !String(x.id || "").startsWith("evt-demo-"));
  state.robots = (state.robots || []).map((r) => ({ ...r, runs: 0, lastRunAt: "" }));
  state.dailySafetyLog = {};
  state.prospectingLog = {};
  if (!state.quotes.length) {
    state.nextSeq = 1;
    if ($("qFolio")) $("qFolio").value = store.formatFolio(1);
  }
  state.activityFeed = [
    {
      id: store.uid("fd"),
      type: "system",
      title: "🚀 SOLFICAD OS listo para nueva cartera",
      body: "Ejemplos eliminados. Todos tus 6 Robots de automatización, configuración 70/30 y Guardia Anti-Spam siguen activos.",
      at: store.timestamp(),
      ref: ""
    }
  ];
  persist();
  if (store.diskConnected) store.saveToDiskNow(state);
  if (isCloudSignedIn()) await saveWorkspaceToCloud(state);
  renderQuoteHistory();
  switchView(activeView);
  toast(purgedCount > 0 ? `Base limpia y ${purgedCount} lead(s) de prueba borrados de la nube.` : "Base limpia y sincronizada en la nube.");
});
$("restoreSeedBtn")?.addEventListener("click", () => {
  const check = prompt("⚠ PELIGRO: Esto REEMPLAZARÁ todos tus clientes, prospectos, cotizaciones y Lote 01 con datos de ejemplo.\n\nSi estás seguro (te recomendamos descargar JSON antes), escribe exactamente: RESTAURAR");
  if (String(check || "").trim().toUpperCase() !== "RESTAURAR") {
    toast("Operación cancelada. Tus datos están intactos.");
    return;
  }
  state = store.resetToSeed();
  if (store.diskConnected) store.saveToDiskNow(state);
  if (isCloudSignedIn()) saveWorkspaceToCloud(state);
  switchView(activeView);
  toast("Ejemplos restaurados.");
});

/* ==========================================================================
   MODALES: + Nuevo Prospecto / + Nuevo Cliente
   ========================================================================== */
function openProspectModal(prefill = {}) {
  const safePrefill = prefill && typeof prefill === "object" && !prefill.target ? prefill : {};
  const origVal = safePrefill.origen || "WhatsApp";
  $("modalTitle").textContent = "Nuevo Prospecto";
  $("modalForm").innerHTML = `
    <div class="form-row"><label>Empresa o giro *<input name="empresa" required value="${esc(safePrefill.empresa || "")}" placeholder="Ej. Refaccionaria del Valle" /></label><label>Contacto *<input name="contacto" required value="${esc(safePrefill.contacto || "")}" /></label></div>
    <div class="form-row"><label>WhatsApp / Tel.<input name="telefono" value="${esc(safePrefill.telefono || "")}" placeholder="33 0000 0000" /></label><label>Origen<select name="origen">${["WhatsApp","Instagram","Facebook","Google Maps","Red Papá","Prospección","Web"].map((o) => `<option ${origVal === o ? "selected" : ""}>${o}</option>`).join("")}</select></label></div>
    <div class="form-row"><label>Temperatura<select name="temp"><option value="caliente">🔥 Caliente</option><option value="tibio" selected>🌤 Tibio</option><option value="frio">❄️ Frío</option></select></label><label>Giro / Colonia<input name="giro" placeholder="Ej. Ferretería · Zapopan" /></label></div>
    <div class="form-row"><label>@Instagram<input name="igHandle" placeholder="sin @" /></label><label>Facebook / Página<input name="fbHandle" placeholder="usuario o página" /></label></div>
    <div class="form-row"><label>Régimen<select name="regimen"><option>Persona Moral (S.A. / S. de R.L. / S.A.S.)</option><option>Persona Física con Actividad Empresarial</option><option>RESICO</option></select></label><label>Iguala est. ($)<input name="igualaEst" type="number" step="100" value="5000" /></label></div>
    <div class="form-row"><label>Empleados<input name="empleados" placeholder="Ej. 3 empleados" /></label><label>Próx. seguimiento<input name="nextFollowUp" type="date" value="${todayIso()}" /></label></div>
    <label>Nota inicial<textarea name="nota" rows="2"></textarea></label>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-terra">Guardar Prospecto</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nota = String(fd.get("nota") || "").trim();
    const orig = String(fd.get("origen"));
    const created = {
      id: store.uid("p"),
      empresa: String(fd.get("empresa")).trim(),
      contacto: String(fd.get("contacto")).trim(),
      telefono: String(fd.get("telefono") || "").trim(),
      igHandle: String(fd.get("igHandle") || "").trim().replace(/^@/, ""),
      fbHandle: String(fd.get("fbHandle") || "").trim(),
      giro: String(fd.get("giro") || "").trim(),
      temp: String(fd.get("temp") || "tibio"),
      touchStep: 1,
      lostReason: "",
      origen: orig,
      canal: ["Instagram", "Facebook"].includes(orig) ? orig : "WhatsApp",
      regimen: String(fd.get("regimen")),
      empleados: String(fd.get("empleados") || "").trim(),
      etapa: "Nuevo",
      igualaEst: Number(fd.get("igualaEst")) || 0,
      folio: "",
      nextFollowUp: String(fd.get("nextFollowUp") || todayIso()),
      followUpLabel: "Día 1 · Primer contacto",
      voboLuis: false,
      voboNota: "",
      createdAt: todayIso(),
      messages: nota ? [{ from: "cliente", channel: orig, text: nota, at: store.timestamp() }] : [],
      notes: nota ? [{ text: nota, at: store.timestamp() }] : []
    };
    state.prospects.unshift(created);
    logProspecting("new", 1);
    pushFeed("crm", "🎯 Nuevo prospecto", `${created.empresa} (${orig})`, `prospect:${created.id}`);
    persist(); closeModal(); switchView("crm"); toast("Prospecto agregado.");
  };
}

function openBulkImportModal() {
  $("modalTitle").textContent = "Importar Lista de Prospectos";
  $("modalForm").innerHTML = `
    <p style="margin:0;font-size:0.78rem;color:var(--muted);">Pega una empresa por línea desde Google Maps, Excel o tus notas con formato:<br/><code>Empresa, Contacto, Teléfono, Origen, Iguala</code></p>
    <textarea name="bulk" rows="7" required placeholder="Ferretería Tapatía, Luis Pérez, 3311223344, Google Maps, 4500&#10;Transportes Alfa, María Gómez, 3344556677, Prospección, 8500"></textarea>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-terra">Importar a Nuevo</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const raw = String(new FormData(e.target).get("bulk") || "");
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let added = 0;
    lines.forEach((line) => {
      const parts = line.split(/[,;\t]/).map((x) => x.trim());
      const empresa = parts[0];
      if (!empresa) return;
      const contacto = parts[1] || "Dirección";
      const telefono = parts[2] || "";
      const origen = ["WhatsApp","Instagram","Facebook","Google Maps","Red Papá","Prospección","Web"].includes(parts[3]) ? parts[3] : "Prospección";
      const igualaEst = Number(String(parts[4] || "").replace(/[^\d.]/g, "")) || 5000;
      state.prospects.unshift({
        id: store.uid("p"),
        empresa, contacto, telefono, igHandle: "", fbHandle: "", giro: "", temp: "frio", touchStep: 1, lostReason: "",
        origen, canal: ["Instagram","Facebook"].includes(origen) ? origen : "WhatsApp",
        regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)", empleados: "", etapa: "Nuevo",
        igualaEst, folio: "", nextFollowUp: todayIso(), followUpLabel: "Día 1 · Primer contacto",
        voboLuis: false, voboNota: "", createdAt: todayIso(), messages: [], notes: [{ text: "Importado por lista masiva.", at: store.timestamp() }]
      });
      added += 1;
    });
    if (added > 0) {
      logProspecting("new", added);
      pushFeed("crm", "📋 Importación masiva CRM", `${added} prospecto(s) agregados a Nuevo.`, "");
      persist();
    }
    closeModal();
    renderCRM();
    toast(`${added} prospecto(s) importados.`);
  };
}

function openLostReasonModal(p) {
  $("modalTitle").textContent = "Marcar Prospecto como Perdido";
  $("modalForm").innerHTML = `
    <p style="margin:0;font-size:0.8rem;color:var(--muted);">Empresa: <strong>${esc(p.empresa)}</strong></p>
    <label>Motivo principal<select name="reason">${LOST_REASONS.map((r) => `<option>${esc(r)}</option>`).join("")}</select></label>
    <label>Nota breve (opcional)<textarea name="note" rows="2" placeholder="Ej. Retomar en enero..."></textarea></label>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-ghost-danger">Archivar en Perdidos</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const reason = String(fd.get("reason") || "");
    const note = String(fd.get("note") || "").trim();
    p.etapa = "Perdido";
    p.lostReason = reason;
    p.notes = p.notes || [];
    p.notes.unshift({ text: `Marcado perdido: ${reason}${note ? ` — ${note}` : ""}`, at: store.timestamp() });
    pushFeed("crm", "🗄 Prospecto perdido", `${p.empresa} (${reason})`, "");
    persist();
    closeModal();
    closeDrawer();
    renderCRM();
    toast(`${p.empresa} movido a Perdidos.`);
  };
}

function openClientModal() {
  $("modalTitle").textContent = "Nuevo Cliente Activo (Multi-RFC)";
  $("modalForm").innerHTML = `
    <div class="form-row"><label>Empresa / Nombre *<input name="empresa" required /></label><label>RFC<input name="rfc" placeholder="ABC200101XYZ" /></label></div>
    <div class="form-row"><label>Contacto<input name="contacto" /></label><label>WhatsApp<input name="telefono" placeholder="33 0000 0000" /></label></div>
    <div class="form-row"><label>Régimen<select name="regimen"><option>Persona Moral</option><option>PFAE</option><option>RESICO</option></select></label><label>Responsable<select name="assignee"><option>Emmanuel</option><option>Luis Manuel</option><option>Mayra</option></select></label></div>
    <div class="form-row"><label>Iguala mensual ($)<input name="iguala" type="number" step="100" value="5000" /></label><label>Giro / Notas<input name="giro" placeholder="Ej. Transporte, comercio..." /></label></div>
    <div class="form-row"><label>Vence e.firma<input name="efirmaExp" type="date" /></label><label>Vence CSD<input name="csdExp" type="date" /></label></div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-sage">Agregar Cliente</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const ig = Number(fd.get("iguala")) || 0;
    const newCli = {
      id: store.uid("cli"),
      status: "activo",
      empresa: String(fd.get("empresa")).trim(),
      contacto: String(fd.get("contacto") || "").trim(),
      telefono: String(fd.get("telefono") || "").trim(),
      rfc: String(fd.get("rfc") || "Pendiente").trim().toUpperCase(),
      regimen: String(fd.get("regimen")),
      giro: String(fd.get("giro") || "").trim(),
      etapa: ig >= 7500 ? "Etapa 03 · Dirección" : ig >= 4000 ? "Etapa 02 · Orden Integral" : "Etapa 01 · Cimientos",
      assignee: String(fd.get("assignee")),
      iguala: ig,
      empleados: 0,
      opinion32d: "Por revisar",
      buzonStatus: "Revisar mensaje",
      efirmaExp: String(fd.get("efirmaExp") || ""),
      csdExp: String(fd.get("csdExp") || ""),
      matrix: freshMatrix(),
      clientTasks: freshClientTasks(),
      dossier: freshDossier(),
      precierre: {
        periodo: state.currentMonth,
        ingresos: 0,
        gastos: 0,
        isr: 0,
        iva: 0,
        retenciones: 0,
        isnImss: 0,
        impuestoMesAnterior: 0,
        estatusImssIsn: "Al corriente",
        carpetaEntregada: "En integración (entrega Día 15)",
        notaLuisManuel: "",
        notas: ""
      },
      payments: []
    };
    state.clients.unshift(newCli);
    pushFeed("system", "🏢 Nuevo cliente dado de alta", `${newCli.empresa} (${mxn(ig)} + IVA)`, `client:${newCli.id}`);
    persist();
    closeModal();
    if (activeView === "hoy") renderHoy();
    if (activeView === "matriz") renderMatrix();
    if (activeView === "clientes") renderClients360();
    toast("Cliente agregado.");
  };
}

function openTaskModal(existing = null) {
  const isEdit = Boolean(existing);
  const t = existing || {
    title: "", description: "", status: "pendiente", priority: "media",
    assignee: defaultCurrentAssignee(), dueDate: todayIso(), linkedType: "", linkedId: "", subtasks: []
  };
  const entityOptions = [
    `<option value="">— Sin vincular —</option>`,
    ...state.clients.map((c) => `<option value="client:${esc(c.id)}" ${t.linkedType === "client" && t.linkedId === c.id ? "selected" : ""}>🏢 ${esc(c.empresa)}</option>`),
    ...state.prospects.map((p) => `<option value="prospect:${esc(p.id)}" ${t.linkedType === "prospect" && t.linkedId === p.id ? "selected" : ""}>🎯 ${esc(p.empresa)}</option>`)
  ].join("");

  $("modalTitle").textContent = isEdit ? "Editar Tarea" : "Nueva Tarea";
  $("modalForm").innerHTML = `
    <label>Título de la tarea *<input name="title" required value="${esc(t.title)}" placeholder="Ej. Revisar CFDI 4.0 del mes" /></label>
    <label>Descripción / instrucciones<textarea name="description" rows="2">${esc(t.description || "")}</textarea></label>
    <div class="form-row">
      <label>Estado<select name="status">${TASK_STATUSES.map((s) => `<option value="${s.id}" ${t.status === s.id ? "selected" : ""}>${s.label}</option>`).join("")}</select></label>
      <label>Prioridad<select name="priority">${TASK_PRIORITIES.map((p) => `<option value="${p.id}" ${t.priority === p.id ? "selected" : ""}>${p.label}</option>`).join("")}</select></label>
    </div>
    <div class="form-row">
      <label>Responsable<select name="assignee"><option ${t.assignee === "Emmanuel" ? "selected" : ""}>Emmanuel</option><option ${t.assignee === "Luis Manuel" ? "selected" : ""}>Luis Manuel</option><option ${t.assignee === "Mayra" ? "selected" : ""}>Mayra</option></select></label>
      <label>Fecha límite<input name="dueDate" type="date" value="${esc(t.dueDate || "")}" /></label>
    </div>
    <label>Vincular a Cliente o Prospecto<select name="linked">${entityOptions}</select></label>
    ${isEdit ? `<label>Tiempo registrado (minutos)<input name="minutesLogged" type="number" min="0" value="${Math.round((Number(t.secondsLogged) || 0) / 60)}" /></label>` : ""}
    <div class="modal-actions" style="justify-content:space-between;">
      ${isEdit && getRoleCaps().canDeleteRecords ? `<button type="button" class="btn btn-ghost-danger btn-sm" id="mDelTaskBtn">Eliminar</button>` : `<span></span>`}
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button>
        <button type="submit" class="btn btn-terra">${isEdit ? "Guardar Cambios" : "Crear Tarea"}</button>
      </div>
    </div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  if (isEdit && $("mDelTaskBtn")) {
    $("mDelTaskBtn").onclick = () => {
      if (!confirm(`¿Eliminar la tarea "${t.title}"?`)) return;
      if (timer.activeTaskId === t.id) stopTimer();
      state.tasks = state.tasks.filter((x) => x.id !== t.id);
      persist(); closeModal(); renderTasksView(getEnterpriseCtx(), taskUiState); toast("Tarea eliminada.");
    };
  }
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const linkedVal = String(fd.get("linked") || "");
    const [lType, lId] = linkedVal ? linkedVal.split(":") : ["", ""];
    let lLabel = "";
    if (lType === "client") lLabel = state.clients.find((c) => c.id === lId)?.empresa || "";
    if (lType === "prospect") lLabel = state.prospects.find((p) => p.id === lId)?.empresa || "";

    if (isEdit) {
      t.title = String(fd.get("title")).trim();
      t.description = String(fd.get("description") || "").trim();
      t.status = String(fd.get("status"));
      t.priority = String(fd.get("priority"));
      t.assignee = String(fd.get("assignee"));
      t.dueDate = String(fd.get("dueDate") || "");
      t.linkedType = lType; t.linkedId = lId; t.linkedLabel = lLabel;
      const mins = Number(fd.get("minutesLogged"));
      if (!Number.isNaN(mins) && mins >= 0) t.secondsLogged = Math.round(mins * 60);
      toast("Tarea actualizada.");
    } else {
      state.tasks = state.tasks || [];
      const created = {
        id: store.uid("tsk"),
        title: String(fd.get("title")).trim(),
        description: String(fd.get("description") || "").trim(),
        status: String(fd.get("status")),
        priority: String(fd.get("priority")),
        assignee: String(fd.get("assignee")),
        dueDate: String(fd.get("dueDate") || ""),
        linkedType: lType, linkedId: lId, linkedLabel: lLabel,
        secondsLogged: 0, subtasks: []
      };
      state.tasks.unshift(created);
      pushFeed("task", "+ Nueva tarea", `${created.title}${lLabel ? ` · ${lLabel}` : ""}`, lId ? `${lType}:${lId}` : "");
      toast("Tarea creada.");
    }
    persist(); closeModal();
    if (activeView === "tareas") renderTasksView(getEnterpriseCtx(), taskUiState);
    if (activeView === "calendario") renderCalendarView(getEnterpriseCtx(), calState);
    if (activeView === "analitica") renderAnalyticsView(getEnterpriseCtx());
  };
}

function openEventModal(defaultDate = "") {
  const dateVal = defaultDate || calState.selectedDate || todayIso();
  const defEvOwner = defaultCurrentAssignee();
  $("modalTitle").textContent = "Nueva Cita / Recordatorio";
  $("modalForm").innerHTML = `
    <label>Título de la cita *<input name="title" required placeholder="Ej. Visita en oficina / Llamada 15 min" /></label>
    <div class="form-row">
      <label>Fecha<input name="date" type="date" required value="${esc(dateVal)}" /></label>
      <label>Hora<input name="time" type="text" value="10:00" placeholder="10:00" /></label>
    </div>
    <div class="form-row">
      <label>Responsable<select name="assignee"><option ${defEvOwner === "Emmanuel" ? "selected" : ""}>Emmanuel</option><option ${defEvOwner === "Luis Manuel" ? "selected" : ""}>Luis Manuel</option><option ${defEvOwner === "Mayra" ? "selected" : ""}>Mayra</option></select></label>
      <label>Cliente / Empresa<input name="linkedLabel" placeholder="Opcional" /></label>
    </div>
    <label>Notas<textarea name="notes" rows="2"></textarea></label>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-sage">Agendar Cita</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const ev = {
      id: store.uid("evt"),
      title: String(fd.get("title")).trim(),
      date: String(fd.get("date")),
      time: String(fd.get("time") || "").trim(),
      type: "cita",
      assignee: String(fd.get("assignee")),
      linkedLabel: String(fd.get("linkedLabel") || "").trim(),
      notes: String(fd.get("notes") || "").trim()
    };
    state.events = state.events || [];
    state.events.unshift(ev);
    calState.selectedDate = ev.date;
    pushFeed("system", "📅 Cita agendada", `${ev.title} (${ev.date} ${ev.time})`, "");
    persist(); closeModal();
    if (activeView === "calendario") renderCalendarView(getEnterpriseCtx(), calState);
    toast("Cita agregada al calendario.");
  };
}

function openRobotModal() {
  $("modalTitle").textContent = "Nuevo Robot de Automatización";
  $("modalForm").innerHTML = `
    <label>Nombre de la regla *<input name="name" required placeholder="Ej. Llamar tras cotizar" /></label>
    <label>Cuando ocurra (Disparador)
      <select name="trigger">${ROBOT_TRIGGERS.map((t) => `<option value="${t.key}">${esc(t.label)}</option>`).join("")}</select>
    </label>
    <label>Ejecutar acción
      <select name="action">${ROBOT_ACTIONS.map((a) => `<option value="${a.key}">${esc(a.label)}</option>`).join("")}</select>
    </label>
    <label>Título automático (usa {empresa}) *<input name="payloadTitle" required placeholder="Ej. Confirmar propuesta con {empresa}" /></label>
    <div class="form-row">
      <label>Responsable<select name="assignee"><option>Emmanuel</option><option>Luis Manuel</option><option>Mayra</option></select></label>
      <label>Plazo (+ días)<input name="dueOffsetDays" type="number" min="0" max="60" value="2" /></label>
    </div>
    <div class="modal-actions"><button type="button" class="btn btn-outline" id="mCancelBtn">Cancelar</button><button type="submit" class="btn btn-terra">Activar Robot</button></div>
  `;
  $("modalBackdrop").classList.remove("is-hidden");
  $("mCancelBtn").onclick = closeModal;
  $("modalForm").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.robots = state.robots || [];
    state.robots.unshift({
      id: store.uid("rob"),
      enabled: true,
      name: String(fd.get("name")).trim(),
      trigger: String(fd.get("trigger")),
      action: String(fd.get("action")),
      payloadTitle: String(fd.get("payloadTitle")).trim(),
      payloadNote: "",
      assignee: String(fd.get("assignee")),
      dueOffsetDays: Number(fd.get("dueOffsetDays")) || 0,
      priority: "media",
      runs: 0,
      lastRunAt: ""
    });
    persist(); closeModal();
    switchView("robots");
    toast("Robot creado y activo.");
  };
}

function closeModal() { $("modalBackdrop").classList.add("is-hidden"); }
$("modalCloseBtn")?.addEventListener("click", closeModal);

// Arranque inicial + sincronización automática en disco local (SOLFICAD-OS.exe)
refreshBadgesAndGoal();
renderHoy();
store.initDiskSync((diskState, connected) => {
  if (connected) {
    if ($("syncStatusTitle")) $("syncStatusTitle").textContent = "App de Escritorio · Disco PC";
    if ($("syncStatusSub")) $("syncStatusSub").textContent = "Guardado en data/ + respaldo diario";
  }
  if (diskState) {
    state = diskState;
    $("qFolio").value = store.formatFolio(state.nextSeq || 1);
    renderQuoteHistory();
    renderQuotePreview();
    refreshBadgesAndGoal();
    switchView(activeView);
  }
});
function handleCopilotNavigate(actionKey) {
  const key = String(actionKey || "").trim();
  if (!key) return;
  const views = ["hoy", "tareas", "calendario", "matriz", "clientes", "prospeccion", "crm", "robots", "cotizador", "bandeja", "analitica", "ajustes"];
  if (views.includes(key)) {
    switchView(key);
    return;
  }
  if (key.startsWith("prospeccion:")) {
    prospUiState.tab = key.split(":")[1] || "pre";
    switchView("prospeccion");
    return;
  }
  if (key.startsWith("bandeja:")) {
    inboxTab = key.split(":")[1] || "chats";
    switchView("bandeja");
    return;
  }
  if (key === "modal:prospect") { switchView("crm"); openProspectModal(); return; }
  if (key === "modal:client") { switchView("clientes"); openClientModal(); return; }
  if (key === "modal:task") { switchView("tareas"); openTaskModal(); return; }
  if (key === "modal:event") { switchView("calendario"); openEventModal(); return; }
  if (key === "modal:robot") { switchView("robots"); openRobotModal(); return; }
  if (key === "modal:callcoach") { openCallCoachModal(getCallCoachCtx(), null); return; }
  if (key === "feed") { openFeedDrawer(); return; }
  if (key.startsWith("prospect:")) {
    const id = key.slice("prospect:".length);
    switchView("crm");
    openDrawer(id);
    return;
  }
  if (key.startsWith("client:")) {
    const parts = key.split(":");
    const cid = parts[1];
    const tab = parts[2] || "fiscal";
    switchView("clientes");
    openClient360(cid, tab);
  }
}

const copilot = initCopilot({
  getState: () => state,
  getUserEmail: () => getCloudUserEmail(),
  getUserProfile: () => getCloudUserProfile(),
  navigate: handleCopilotNavigate,
  toast
});

applyRolePermissions();
bootFirebaseIfConfigured();
try {
  const qs = new URLSearchParams(location.search);
  if (qs.get("newlead") === "1") {
    switchView("crm");
    openProspectModal({
      origen: qs.get("src") || "Instagram",
      empresa: qs.get("empresa") || "",
      contacto: qs.get("contacto") || "",
      telefono: qs.get("tel") || ""
    });
  }
} catch {}
