/* ==========================================================================
   SOLFICAD OS v3.13 — Modo "Llamada de 15 min + Objeciones"
   Guía de diagnóstico consultivo, antídotos probados y recomendación de etapa
   sin bajar precios (Tabulador GDL 2026 · Luis Manuel 70% / Emmanuel 30%)
   ========================================================================== */

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const mxn = (n) =>
  (Number(n) || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

const PAIN_OPTIONS = [
  "Me avisan tarde cuánto pagar (día 16–17)",
  "Dudas con Opinión 32-D / Buzón",
  "CFDI 4.0 / bancos desordenados",
  "Nómina, IMSS o ISN Jalisco",
  "No entiendo mis números / costos",
  "REPSE / licencias / trámites"
];

export const OBJECTION_SCRIPTS = [
  {
    id: "ya_tengo",
    title: "“Ya tengo contador”",
    reply: (p) =>
      `Qué bueno, ${p?.contacto || "perfecto"} — no se trata de cambiar por cambiar. Solo te hago una pregunta rápida: ¿hoy te entregan una hoja de Pre-Cierre el Día 10 para saber cuánto vas a pagar antes del 17, y te explican cómo vas cada mes? Si ya lo tienes resuelto, me da gusto. Si no, en 15 minutos te mostramos cómo lo hacemos en SOLFICAD sin comprometerte a nada.`
  },
  {
    id: "esta_caro",
    title: "“Está caro / mi contador cobra $1,500”",
    reply: () =>
      `Totalmente válido comparar. Un contador de $1,500 suele limitarse a subir la declaración el día 16 y avisarte cuánto debes. En SOLFICAD incluimos contabilidad en CONTPAQi Multi RFC, Pre-Cierre Día 10, monitoreo de 32-D y Buzón, orden administrativo y el criterio de Luis Manuel con 38 años en Jalisco. Una sola multa o carta invitación evitada paga meses completos de acompañamiento.`
  },
  {
    id: "solo_precio",
    title: "“Solo pásame el precio por WhatsApp”",
    reply: (p) =>
      `Con gusto te paso una propuesta formal por PDF hoy mismo. Para no darte una cifra equivocada ni de más ni de menos, solo confírmame 3 datos: 1) ¿estás en Persona Moral, PFAE o RESICO?, 2) ¿cuántos empleados en nómina? y 3) ¿estás al corriente ante el SAT? Con eso en 5 minutos te mando tu cotización clara para ${p?.empresa || "tu empresa"}.`
  },
  {
    id: "dejame_pensar",
    title: "“Déjame pensarlo / luego te aviso”",
    reply: (p) =>
      `Claro, tómate tu tiempo — es una decisión importante para ${p?.empresa || "tu negocio"}. Para no dejarte pendiente en el aire, ¿qué punto en particular es el que te gustaría revisar o consultar antes de decidir (alcance, transición o inversión)? Te escribo el próximo martes solo para confirmar si te conviene agendar los 15 minutos con Luis Manuel.`
  },
  {
    id: "dificil_cambio",
    title: "“Es muy difícil cambiarse de contador”",
    reply: () =>
      `Es el miedo más común, y por eso nosotros nos encargamos de la transición completa: descargamos y validamos tus XML históricos desde el SAT, revisamos declaraciones previas y Opinión 32-D, y damos de alta tu RFC en nuestro CONTPAQi Multi RFC sin frenar ni un solo día tu facturación.`
  },
  {
    id: "descuento",
    title: "“¿Me pueden hacer un descuento?”",
    reply: () =>
      `Manejamos honorarios justos y sin letras chiquitas para poder dedicarle tiempo real a tu empresa y entregarte siempre antes del Día 10. Lo que sí podemos hacer es ajustar el alcance por etapas — empezar cubriendo únicamente los frentes que más te urgen hoy — para que la inversión te haga total sentido desde el primer mes.`
  }
];

export function recommendStageFromDiscovery(d = {}) {
  const regimen = String(d.regimen || "Persona Moral");
  const empleados = String(d.empleados || "1 a 5");
  const cfdi = String(d.cfdi || "50 a 200");
  const atrasos = String(d.atrasos || "No, al corriente");
  const pains = Array.isArray(d.pains) ? d.pains : [];

  const needsRegularizacion = atrasos.includes("Sí") || atrasos.includes("carta");
  const isEtapa3 =
    empleados === "6 a 15" ||
    empleados === "Más de 15" ||
    cfdi === "Más de 400" ||
    pains.some((x) => x.includes("REPSE"));

  const isEtapa1 =
    regimen === "RESICO" &&
    empleados === "0" &&
    cfdi === "Menos de 50" &&
    !needsRegularizacion &&
    !isEtapa3;

  if (isEtapa3) {
    return {
      tpl: needsRegularizacion ? "regularizacion" : "etapa3",
      stageName: "Etapa 03 · Dirección / Especial",
      iguala: 8500,
      needsRegularizacion,
      note: needsRegularizacion
        ? "Recomendar Etapa 03 ($8,500/mes) + trámite único de Regularización SAT (50% anticipo). Solicitar VoBo de Luis Manuel."
        : "Operación consolidada: justifica acompañamiento integral y visitas presenciales en GDL/Zapopan."
    };
  }
  if (isEtapa1) {
    return {
      tpl: "etapa1",
      stageName: "Etapa 01 · RESICO",
      iguala: 2200,
      needsRegularizacion: false,
      note: "Perfil ligero sin nómina. Ideal para arrancar con orden y crecer juntos a Etapa 02."
    };
  }
  return {
    tpl: needsRegularizacion ? "regularizacion" : "etapa2",
    stageName: "Etapa 02 · Orden Integral",
    iguala: 5000,
    needsRegularizacion,
    note: needsRegularizacion
      ? "Recomendar Etapa 02 ($5,000/mes) + Regularización SAT previa (50% anticipo). Pedir VoBo de Luis Manuel antes de cotizar."
      : "Etapa principal de SOLFICAD: Pre-Cierre Día 10, CONTPAQi Multi RFC, IMSS/ISN y control administrativo."
  };
}

function inferRegimenShort(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("resico")) return "RESICO";
  if (s.includes("empresarial") || s.includes("pfae") || s.includes("física") || s.includes("fisica")) return "PFAE";
  return "Persona Moral";
}

function inferEmpleadosBucket(raw) {
  const n = parseInt(String(raw || ""), 10);
  if (String(raw || "") === "0" || String(raw || "").toLowerCase().includes("sin")) return "0";
  if (Number.isFinite(n)) {
    if (n <= 0) return "0";
    if (n <= 5) return "1 a 5";
    if (n <= 15) return "6 a 15";
    return "Más de 15";
  }
  if (String(raw || "").includes("6 a 20") || String(raw || "").includes("11")) return "6 a 15";
  if (String(raw || "").includes("más de 20")) return "Más de 15";
  return "1 a 5";
}

export function openCallCoachModal(ctx, prospect = null) {
  const {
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
    refreshDrawer
  } = ctx;

  const modalTitle = document.getElementById("modalTitle");
  const modalForm = document.getElementById("modalForm");
  const modalBackdrop = document.getElementById("modalBackdrop");
  if (!modalTitle || !modalForm || !modalBackdrop) return;

  const saved = prospect?.callDiscovery || {};
  const initRegimen = saved.regimen || inferRegimenShort(prospect?.regimen);
  const initEmp = saved.empleados || inferEmpleadosBucket(prospect?.empleados);
  const initCfdi = saved.cfdi || "50 a 200";
  const initAtrasos = saved.atrasos || "No, al corriente";
  const initPains = Array.isArray(saved.pains) ? saved.pains : [];
  const initNotes = saved.notes || "";

  const papaPct = Number(state?.settings?.papaShare ?? 70);
  const emmPct = Number(state?.settings?.emmanuelShare ?? 30);

  modalTitle.textContent = prospect
    ? `Llamada 15 min · ${prospect.empresa}`
    : "Guión de Llamada 15 min + Objeciones";

  const hasPhone = Boolean(String(prospect?.telefono || "").replace(/\D/g, "").length >= 7);

  modalForm.innerHTML = `
    <div class="coach-tabs" role="tablist">
      <button type="button" class="coach-tab active" data-coach-tab="script">1. Guión 15 min</button>
      <button type="button" class="coach-tab" data-coach-tab="obj">2. Objeciones en vivo (6)</button>
    </div>

    <div id="coachScriptPane" class="coach-pane">
      <div class="coach-opener">
        <span class="q-sec-lbl">Apertura serena (0–2 min)</span>
        <p>“Hola ${esc(prospect?.contacto || "[nombre]")}, gracias por los 15 minutos. Soy Emmanuel Mercado de SOLFICAD. La idea no es venderte nada hoy, sino entender cómo llevan hoy sus cierres en ${esc(prospect?.empresa || "tu empresa")} y ver si realmente te sirve nuestro Pre-Cierre Día 10.”</p>
      </div>

      <div class="form-row">
        <label>Régimen fiscal
          <select id="ccRegimen">
            ${["Persona Moral", "PFAE", "RESICO"].map((r) => `<option ${initRegimen === r ? "selected" : ""}>${r}</option>`).join("")}
          </select>
        </label>
        <label>Empleados en nómina
          <select id="ccEmpleados">
            ${["0", "1 a 5", "6 a 15", "Más de 15"].map((e) => `<option ${initEmp === e ? "selected" : ""}>${e}</option>`).join("")}
          </select>
        </label>
      </div>

      <div class="form-row">
        <label>CFDI al mes (aprox.)
          <select id="ccCfdi">
            ${["Menos de 50", "50 a 200", "200 a 400", "Más de 400"].map((c) => `<option ${initCfdi === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </label>
        <label>¿Atrasos o cartas SAT?
          <select id="ccAtrasos">
            ${["No, al corriente", "Tengo dudas / revisar 32-D", "Sí, atrasos o carta invitación"].map((a) => `<option ${initAtrasos === a ? "selected" : ""}>${a}</option>`).join("")}
          </select>
        </label>
      </div>

      <div>
        <span class="q-sec-lbl">Dolores detectados en la plática</span>
        <div class="coach-pains">
          ${PAIN_OPTIONS.map((pText, i) => `
            <label class="vobo-check"><input type="checkbox" data-cc-pain="${i}" value="${esc(pText)}" ${initPains.includes(pText) ? "checked" : ""} /><span>${esc(pText)}</span></label>
          `).join("")}
        </div>
      </div>

      <label>Notas rápidas de la llamada
        <textarea id="ccNotes" rows="2" placeholder="Ej. Hoy le avisan el día 16, quiere propuesta antes del lunes...">${esc(initNotes)}</textarea>
      </label>

      <div class="coach-rec-box" id="ccRecBox"></div>

      <div class="modal-actions" style="flex-wrap:wrap;">
        <button type="button" class="btn btn-outline" id="mCancelBtn">Cerrar</button>
        ${prospect
          ? `<button type="button" class="btn btn-ink" id="ccSaveBtn">Guardar Diagnóstico</button>
             <button type="submit" class="btn btn-terra">Guardar y Cotizar PDF →</button>`
          : `<button type="submit" class="btn btn-terra">Abrir Cotizador PDF →</button>`}
      </div>
    </div>

    <div id="coachObjPane" class="coach-pane is-hidden">
      <p style="margin:0;font-size:0.77rem;color:var(--muted);">Respuestas serenas, sin atacar a otros contadores y sin bajar honorarios. Toca cualquiera para copiar o enviar.</p>
      <div class="coach-obj-list">
        ${OBJECTION_SCRIPTS.map((o, idx) => `
          <details class="coach-obj-item" ${idx === 0 ? "open" : ""}>
            <summary>${esc(o.title)}</summary>
            <p>${esc(o.reply(prospect))}</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" data-cc-copy-obj="${esc(o.id)}">Copiar respuesta</button>
              ${hasPhone ? `<button type="button" class="btn btn-wa btn-sm" data-cc-wa-obj="${esc(o.id)}">↗ Enviar WA</button>` : ""}
            </div>
          </details>
        `).join("")}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" id="ccObjCloseBtn">Cerrar</button>
      </div>
    </div>
  `;

  modalBackdrop.classList.remove("is-hidden");

  const readForm = () => {
    const pains = Array.from(modalForm.querySelectorAll("[data-cc-pain]:checked")).map((cb) => cb.value);
    return {
      regimen: document.getElementById("ccRegimen").value,
      empleados: document.getElementById("ccEmpleados").value,
      cfdi: document.getElementById("ccCfdi").value,
      atrasos: document.getElementById("ccAtrasos").value,
      pains,
      notes: document.getElementById("ccNotes").value.trim()
    };
  };

  const renderRec = () => {
    const d = readForm();
    const rec = recommendStageFromDiscovery(d);
    const lmAmt = Math.round(rec.iguala * (papaPct / 100));
    const emAmt = rec.iguala - lmAmt;
    document.getElementById("ccRecBox").innerHTML = `
      <div class="coach-rec-top">
        <strong>${esc(rec.stageName)}</strong>
        <span class="mono-num">${mxn(rec.iguala)} + IVA / mes</span>
      </div>
      <small>${esc(rec.note)}</small>
      <small style="color:var(--agave);font-weight:600;">Reparto ${papaPct}/${emmPct}: LM ${mxn(lmAmt)} · EM ${mxn(emAmt)}${rec.needsRegularizacion ? " · + Regularización SAT (50% anticipo)" : ""}</small>
    `;
    return { d, rec };
  };

  renderRec();
  modalForm.querySelectorAll("#ccRegimen,#ccEmpleados,#ccCfdi,#ccAtrasos,[data-cc-pain]").forEach((el) => {
    el.addEventListener("change", renderRec);
  });

  // Pestañas
  modalForm.querySelectorAll("[data-coach-tab]").forEach((tab) => {
    tab.onclick = () => {
      const target = tab.getAttribute("data-coach-tab");
      modalForm.querySelectorAll("[data-coach-tab]").forEach((b) => b.classList.toggle("active", b === tab));
      document.getElementById("coachScriptPane").classList.toggle("is-hidden", target !== "script");
      document.getElementById("coachObjPane").classList.toggle("is-hidden", target !== "obj");
    };
  });

  document.getElementById("mCancelBtn").onclick = closeModal;
  document.getElementById("ccObjCloseBtn").onclick = closeModal;

  modalForm.querySelectorAll("[data-cc-copy-obj]").forEach((btn) => {
    btn.onclick = async () => {
      const obj = OBJECTION_SCRIPTS.find((x) => x.id === btn.getAttribute("data-cc-copy-obj"));
      if (!obj) return;
      try { await navigator.clipboard.writeText(obj.reply(prospect)); } catch {}
      toast("Respuesta copiada al portapapeles.");
    };
  });

  modalForm.querySelectorAll("[data-cc-wa-obj]").forEach((btn) => {
    btn.onclick = () => {
      const obj = OBJECTION_SCRIPTS.find((x) => x.id === btn.getAttribute("data-cc-wa-obj"));
      if (!obj || !prospect) return;
      openWa(prospect.telefono, obj.reply(prospect));
    };
  });

  const saveDiscoveryToProspect = () => {
    const { d, rec } = renderRec();
    if (!prospect) return rec;
    prospect.callDiscovery = d;
    prospect.regimen = d.regimen === "Persona Moral"
      ? "Persona Moral (S.A. / S. de R.L. / S.A.S.)"
      : d.regimen === "RESICO"
        ? "RESICO"
        : "Persona Física con Actividad Empresarial";
    prospect.empleados = d.empleados === "0" ? "Sin empleados" : `${d.empleados} empleados`;
    prospect.igualaEst = rec.iguala;

    const noteLine = `[Llamada 15 min] ${rec.stageName} (${mxn(rec.iguala)} + IVA) · CFDI: ${d.cfdi} · SAT: ${d.atrasos}${d.pains.length ? ` · Dolores: ${d.pains.join(", ")}` : ""}${d.notes ? ` · Nota: ${d.notes}` : ""}`;
    prospect.notes = prospect.notes || [];
    prospect.notes.unshift({ text: noteLine, at: store.timestamp() });

    if (["Nuevo", "Contactado", "Calificado"].includes(prospect.etapa)) {
      moveProspectStage(prospect.id, "Diagnóstico");
    } else {
      pushFeed("crm", "📞 Diagnóstico 15 min guardado", `${prospect.empresa} → ${rec.stageName}`, `prospect:${prospect.id}`);
      persist();
    }
    return rec;
  };

  document.getElementById("ccSaveBtn")?.addEventListener("click", () => {
    saveDiscoveryToProspect();
    closeModal();
    if (typeof refreshDrawer === "function" && prospect) refreshDrawer(prospect.id);
    toast("Diagnóstico de llamada guardado en la ficha.");
  });

  modalForm.onsubmit = (e) => {
    e.preventDefault();
    const rec = saveDiscoveryToProspect();
    closeModal();
    if (prospect && typeof loadProspectIntoQuote === "function") {
      loadProspectIntoQuote(prospect, rec.tpl);
    }
    switchView("cotizador");
    toast(`Cotizador listo con ${rec.stageName}.`);
  };
}
