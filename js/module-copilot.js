/* ==========================================================================
   SOLFICAD OS v3.5 — Mini-Agente "Asistente SOLFICAD"
   100% local y privado · Sin API keys externas · Costo $0 MXN
   Responde dudas, resume datos reales en vivo y te lleva a cada pantalla.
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

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const fmtLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => fmtLocalIso(new Date());

const QUICK_CHIPS = [
  { label: "🧭 Tour para Luis Manuel", query: "Tour para Luis Manuel" },
  { label: "⚡ ¿Qué sigue hoy?", query: "¿Qué sigue hoy?" },
  { label: "📞 Guión 15 min / Objeciones", query: "Guión de llamada 15 min y objeciones" },
  { label: "📄 Cotizar PDF", query: "¿Cómo hago una cotización en PDF?" },
  { label: "🔎 Cargar DENUE", query: "¿Cómo descargo y subo el DENUE INEGI?" },
  { label: "💰 Precios 70/30", query: "Precios y acuerdo 70/30" },
  { label: "📅 Fechas SAT", query: "¿Cuáles son las fechas SAT e ISN Jalisco?" },
  { label: "👥 Agregar a mi papá", query: "¿Cómo agrego a mi papá a la app?" }
];

const PARTNER_QUICK_CHIPS = [
  { label: "🧭 Tour para Luis Manuel", query: "Tour para Luis Manuel" },
  { label: "⚡ ¿Qué sigue hoy?", query: "¿Qué sigue hoy?" },
  { label: "📅 Fechas SAT", query: "¿Cuáles son las fechas SAT e ISN Jalisco?" },
  { label: "💰 Precios 70/30", query: "Precios y acuerdo 70/30" },
  { label: "📄 Cotizar PDF", query: "¿Cómo hago una cotización en PDF?" }
];

const COMMERCIAL_QUICK_CHIPS = [
  { label: "🧭 Tour Prospección", query: "Tour de prospección" },
  { label: "⚡ ¿Qué sigue hoy?", query: "¿Qué sigue hoy?" },
  { label: "📞 Guión 15 min / Objeciones", query: "Guión de llamada 15 min y objeciones" },
  { label: "🔎 Abrir Lote 01", query: "¿Cómo uso Prospección?" },
  { label: "🎯 CRM Ventas", query: "¿Cómo paso un prospecto al CRM?" }
];

const TOUR_STEPS = {
  1: {
    title: "Parada 1 de 4 · Mi Día (Centro de Mando)",
    body: [
      "<strong>Bienvenido, Luis Manuel.</strong> Aquí ves en un solo vistazo lo urgente del despacho sin revisar chats sueltos:",
      "• Clientes <b>bloqueados por documentos</b> que faltan este mes.",
      "• <b>Revisión técnica (VoBo)</b> en cierres y prospectos nuevos.",
      "• Alertas preventivas de <b>e.firma, CSD, Opinión 32-D</b> y seguimiento comercial."
    ].join("<br/>"),
    actions: [
      { label: "Ir a Mi Día", action: "hoy", primary: true },
      { label: "Siguiente parada (2/4) →", action: "tour:2" }
    ]
  },
  2: {
    title: "Parada 2 de 4 · Matriz Mensual y Pre-Cierre Día 10",
    body: [
      "Es el tablero de trabajo de <b>CONTPAQi Multi RFC</b>. Cada fila es una empresa y cada columna un paso del mes:",
      "• <b>Día 05</b> Insumos · <b>Día 07</b> CFDI 4.0 · <b>Día 08</b> Bancos",
      "• <b>Día 10</b> Hoja de <b>Pre-Cierre</b> · <b>Día 12</b> ISN Jalisco / IMSS · <b>Día 15</b> SAT / 32-D · <b>Cobro</b>",
      "Haz clic en cualquier celda para avanzar su estado (<i>Pendiente → Cliente → Rev. LM → Listo ✓</i>)."
    ].join("<br/>"),
    actions: [
      { label: "Ir a Matriz Mensual", action: "matriz", primary: true },
      { label: "Ver Calendario Fiscal", action: "calendario" },
      { label: "Siguiente parada (3/4) →", action: "tour:3" }
    ]
  },
  3: {
    title: "Parada 3 de 4 · Clientes 360° (Expediente Digital)",
    body: [
      "Cada cliente tiene su propio expediente ordenado en 5 pestañas:",
      "• <b>Fiscal / SAT:</b> e.firma, CSD, Opinión 32-D y vencimiento por 6º dígito del RFC.",
      "• <b>Solicitudes del Mes</b> y <b>Expediente Base</b> (Constancia, Acta, etc.).",
      "• <b>Pre-Cierre Día 10:</b> genera una hoja limpia en PDF para mandarle al cliente antes de pagar impuestos."
    ].join("<br/>"),
    actions: [
      { label: "Ir a Clientes 360°", action: "clientes", primary: true },
      { label: "Siguiente parada (4/4) →", action: "tour:4" }
    ]
  },
  4: {
    title: "Parada 4 de 4 · CRM Ventas y Cotizador PDF",
    body: [
      "Aquí Emmanuel lleva la prospección y las ventas sin malbaratar honorarios:",
      "• Cuando un prospecto requiere tu criterio, te aparecerá en el <b>CRM</b> para darle <b>VoBo Técnico</b>.",
      "• El <b>Cotizador PDF</b> emite propuestas formales tamaño carta con sello, firmas de ambos y el tabulador GDL 2026.",
      "• Cualquier cambio en PC o celular se sincroniza solo en la nube. ¡Ya conoces todo SOLFICAD OS!"
    ].join("<br/>"),
    actions: [
      { label: "Ir a CRM Ventas", action: "crm", primary: true },
      { label: "Abrir Cotizador PDF", action: "cotizador" },
      { label: "Ver resumen en vivo", action: "ask:hoy" }
    ]
  }
};

const COMMERCIAL_TOUR_STEPS = {
  1: {
    title: "Parada 1 de 3 · Prospección (Lote 01)",
    body: [
      "Aquí están las empresas listas para contactar:",
      "• Abre <b>Prospección</b> y elige una empresa del <b>Lote 01</b> que tenga teléfono o correo.",
      "• Pulsa <b>WhatsApp</b> o <b>Correo</b> para mandar un mensaje personalizado 1 a 1 (sale firmado con tu nombre).",
      "• En cuanto envíes el mensaje, márcalo como <b>Contactado</b> para que Emmanuel y Luis Manuel lo vean en vivo."
    ].join("<br/>"),
    actions: [
      { label: "🔎 Ir a Prospección", action: "prospeccion", primary: true },
      { label: "Siguiente parada (2/3) →", action: "tour_comercial:2" }
    ]
  },
  2: {
    title: "Parada 2 de 3 · CRM Ventas y Guión de Llamada",
    body: [
      "Cuando una empresa te responda con interés:",
      "• Pásala al <b>CRM Ventas</b> para darle seguimiento y anotar todo lo que te dijeron.",
      "• Usa <b>Call Coach</b> durante la llamada para responder objeciones sin bajar precios.",
      "• El objetivo es agendar una llamada o visita de <b>15 min</b> con <b>Luis Manuel y Emmanuel</b>."
    ].join("<br/>"),
    actions: [
      { label: "🎯 Ir a CRM Ventas", action: "crm", primary: true },
      { label: "Abrir Call Coach", action: "modal:callcoach" },
      { label: "Siguiente parada (3/3) →", action: "tour_comercial:3" }
    ]
  },
  3: {
    title: "Parada 3 de 3 · Bandeja y Calendario en Vivo",
    body: [
      "Para que no se enfríe ningún lead:",
      "• Revisa la <b>Bandeja</b> para atender mensajes entrantes de la web, Instagram o Facebook.",
      "• Agenda cada diagnóstico o recordatorio en el <b>Calendario</b>; todo se sincroniza al instante en la nube.",
      "• En celular puedes abrir el <b>menú lateral completo (☰)</b> arriba a la izquierda o abajo en <b>Menú</b>."
    ].join("<br/>"),
    actions: [
      { label: "💬 Ir a Bandeja", action: "bandeja", primary: true },
      { label: "📅 Ir a Calendario", action: "calendario" },
      { label: "Ver resumen en vivo", action: "ask:hoy" }
    ]
  }
};

function isLuisUser(email, profile) {
  const role = String(profile?.role || "").toLowerCase();
  const normEmail = String(email || "").toLowerCase().trim();
  return role === "partner" || normEmail === "solficad@gmail.com";
}

function isEmmanuelUser(email, profile) {
  const role = String(profile?.role || "").toLowerCase();
  const normEmail = String(email || "").toLowerCase().trim();
  return role === "owner" || !normEmail || normEmail === "mercadonajare@gmail.com";
}

function buildWelcomeHtml(email, profile) {
  if (isLuisUser(email, profile)) {
    return {
      title: "Hola, Luis Manuel 👋",
      html: [
        "Soy el <strong>Asistente de SOLFICAD OS</strong>. Estoy aquí para resolver dudas y llevarte en 1 clic a cualquier pantalla (<b>Mi Día</b>, <b>Matriz Mensual</b>, <b>Clientes 360°</b> o <b>VoBo Técnico</b>).",
        "Si es tu primera vez aquí, pulsa <strong>🧭 Tour para Luis Manuel</strong> y te muestro todo en 1 minuto."
      ].join("<br/><br/>"),
      actions: [
        { label: "🧭 Iniciar Tour (4 pasos)", action: "tour:1", primary: true },
        { label: "Ver Mi Día", action: "hoy" },
        { label: "Ver Matriz Mensual", action: "matriz" }
      ]
    };
  }
  if (isEmmanuelUser(email, profile)) {
    return {
      title: "Hola, Emmanuel 👋",
      html: [
        "Soy el <strong>Asistente de SOLFICAD OS</strong> (100% privado, sin costo). Pregúntame cómo usar cualquier módulo, consulta tu resumen real o pídemelo y te llevo directo.",
        "También puedo guiarte paso a paso para darle acceso a <b>Luis Manuel</b> o hacer un recorrido rápido para cuando él entre."
      ].join("<br/><br/>"),
      actions: [
        { label: "⚡ ¿Qué sigue hoy?", action: "ask:hoy", primary: true },
        { label: "🧭 Tour para Luis Manuel", action: "tour:1" },
        { label: "👥 Agregar a mi papá", action: "ask:papa" }
      ]
    };
  }
  const displayName = String(profile?.name || "").trim();
  return {
    title: displayName ? `Hola, ${displayName} 👋` : "Hola, bienvenida al equipo SOLFICAD 👋",
    html: [
      "Soy el <strong>Asistente de SOLFICAD OS</strong>. Desde aquí puedes contactar prospectos del <b>Lote 01</b> por WhatsApp o correo, pasar interesados al <b>CRM Ventas</b> y agendar llamadas de diagnóstico de 15 min con <b>Luis Manuel y Emmanuel</b>.",
      "Todo se sincroniza en tiempo real. Pulsa el recorrido rápido para empezar."
    ].join("<br/><br/>"),
    actions: [
      { label: "🧭 Tour de Prospección (3 pasos)", action: "tour_comercial:1", primary: true },
      { label: "🔎 Ir a Prospección", action: "prospeccion" },
      { label: "🎯 Ir a CRM Ventas", action: "crm" }
    ]
  };
}

function buildLiveSummary(state, role = "owner") {
  const prospects = state?.prospects || [];
  const preList = state?.preProspects || [];
  const tasks = state?.tasks || [];
  const activePros = prospects.filter((p) => !["Cerrado", "Ganado", "Perdido"].includes(p.etapa));
  const openTasks = tasks.filter((t) => t.status !== "completada");
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < todayIso());

  if (role === "comercial") {
    const contacted = preList.filter((x) => x.status === "contactado").length;
    const pendingPre = preList.filter((x) => x.status === "sin_revisar" || x.status === "validado").length;
    const lines = [
      `<strong>Resumen comercial en vivo:</strong>`,
      `• Empresas en <b>Lote 01 (Prospección)</b>: <b>${preList.length}</b> (${pendingPre} por contactar · ${contacted} contactadas)`,
      `• Prospectos activos en <b>CRM Ventas</b>: <b>${activePros.length}</b>`,
      `• Tareas abiertas: <b>${openTasks.length}</b>${overdueTasks.length ? ` (<b>${overdueTasks.length} vencida(s)</b>)` : ""}`
    ];
    return {
      html: lines.join("<br/>") + "<br/><br/>Prioridad: avanzar contactos del Lote 01, marcar <b>Contactado</b> y agendar llamadas de 15 min en el Calendario.",
      actions: [
        { label: "🔎 Ir a Prospección", action: "prospeccion:pre", primary: true },
        { label: "🎯 Abrir CRM Ventas", action: "crm" },
        { label: "📅 Calendario", action: "calendario" }
      ]
    };
  }

  const clients = (state?.clients || []).filter((c) => (c.status || "activo") !== "inactivo");
  const settings = state?.settings || { papaShare: 70, emmanuelShare: 30, emmanuelGoal: 6000 };
  const papaPct = Number(settings.papaShare ?? 70);
  const emPct = Number(settings.emmanuelShare ?? 30);
  const goal = Number(settings.emmanuelGoal ?? 6000);

  const monthlyRev = clients.reduce((sum, c) => sum + (Number(c.iguala) || 0), 0);
  const emShare = Math.round(monthlyRev * (emPct / 100));
  const lmShare = monthlyRev - emShare;
  const pctGoal = goal > 0 ? Math.min(100, Math.round((emShare / goal) * 100)) : 0;
  const blockedCells = clients.reduce((acc, c) => {
    const vals = Object.values(c.matrix || {});
    return acc + vals.filter((v) => v === "cliente").length;
  }, 0);
  const voboPending = prospects.filter((p) => !["Cerrado", "Ganado", "Perdido"].includes(p.etapa) && !p.voboLuis && ["Diagnóstico", "Cotizado"].includes(p.etapa)).length;

  const lines = [
    `<strong>Resumen en vivo del despacho:</strong>`,
    `• Clientes activos: <b>${clients.length}</b> (${mxn(monthlyRev)}/mes · LM ${papaPct}%: ${mxn(lmShare)} · EM ${emPct}%: ${mxn(emShare)})`,
    `• Meta Emmanuel: <b>${mxn(emShare)} / ${mxn(goal)}</b> (${pctGoal}%)`,
    `• Prospectos activos en CRM: <b>${activePros.length}</b> · En Pre-Prospección: <b>${preList.length}</b>`,
    `• Tareas abiertas: <b>${openTasks.length}</b>${overdueTasks.length ? ` (<b>${overdueTasks.length} vencida(s)</b>)` : ""} · Bloqueos en Matriz: <b>${blockedCells}</b>`
  ];

  if (voboPending > 0) {
    lines.push(`• Prospectos esperando <b>VoBo de Luis Manuel</b>: <b>${voboPending}</b>`);
  }

  let nextTip = "";
  const actions = [];
  if (clients.length === 0 && activePros.length === 0 && preList.length === 0) {
    nextTip = "Tu base está limpia y lista para arrancar. El siguiente paso ideal es descargar un CSV del <b>DENUE INEGI</b> (GDL/Zapopan, 6–30 personas) y subirlo a <b>Prospección</b>.";
    actions.push({ label: "🔎 Ir a Bases Públicas & CSV", action: "prospeccion:fuentes", primary: true });
    actions.push({ label: "+ Nuevo Prospecto", action: "modal:prospect" });
  } else if (overdueTasks.length > 0) {
    nextTip = `Prioridad sugerida: atender las <b>${overdueTasks.length} tarea(s) vencida(s)</b> y revisar <b>Mi Día</b>.`;
    actions.push({ label: "Ir a Mi Día", action: "hoy", primary: true });
    actions.push({ label: "Ver Tareas", action: "tareas" });
  } else if (activePros.length === 0 && preList.length > 0) {
    nextTip = `Tienes <b>${preList.length} empresa(s)</b> en Pre-Prospección listas para filtrar y pasar al CRM.`;
    actions.push({ label: "Ver Pre-Prospección", action: "prospeccion:pre", primary: true });
    actions.push({ label: "Abrir CRM Ventas", action: "crm" });
  } else {
    nextTip = "Mantén el ritmo diario en <b>Mi Día</b> y avanza tus prospectos con la cadencia <b>T1–T4</b>.";
    actions.push({ label: "Ir a Mi Día", action: "hoy", primary: true });
    actions.push({ label: "Abrir CRM Ventas", action: "crm" });
    actions.push({ label: "Abrir Matriz", action: "matriz" });
  }

  return {
    html: `${lines.join("<br/>")}<br/><br/><b>¿Qué sigue?</b> ${nextTip}`,
    actions
  };
}

function searchLiveEntities(state, rawQuery) {
  const q = norm(rawQuery);
  if (q.length < 2) return [];
  const matches = [];

  (state?.clients || []).forEach((c) => {
    const hay = norm(`${c.empresa} ${c.rfc} ${c.giro || ""} ${c.contacto || ""}`);
    if (hay.includes(q)) {
      matches.push({
        label: `🏢 ${c.empresa}${c.rfc ? ` (${c.rfc})` : ""}`,
        action: `client:${c.id}`,
        kind: "Cliente"
      });
    }
  });

  (state?.prospects || []).forEach((p) => {
    const hay = norm(`${p.empresa} ${p.contacto} ${p.giro || ""} ${p.telefono || ""} ${p.folio || ""}`);
    if (hay.includes(q)) {
      matches.push({
        label: `🎯 ${p.empresa} · ${p.etapa}`,
        action: `prospect:${p.id}`,
        kind: "CRM"
      });
    }
  });

  (state?.preProspects || []).forEach((x) => {
    const hay = norm(`${x.empresa} ${x.giro || ""} ${x.municipio || ""} ${x.telefono || ""}`);
    if (hay.includes(q)) {
      matches.push({
        label: `🔎 ${x.empresa} (Pre-Prospección)`,
        action: "prospeccion:pre",
        kind: "DENUE"
      });
    }
  });

  (state?.tasks || []).forEach((t) => {
    const hay = norm(`${t.title} ${t.description || ""}`);
    if (hay.includes(q)) {
      matches.push({
        label: `✓ ${t.title}`,
        action: "tareas",
        kind: "Tarea"
      });
    }
  });

  return matches.slice(0, 5);
}

function resolveReply(rawQuery, state, role = "owner") {
  const q = norm(rawQuery);
  const safety = state?.settings?.safetyLimits || { maxWaColdPerDay: 12, maxCallsPerDay: 15, maxDmPerDay: 10 };
  const activeRobots = (state?.robots || []).filter((r) => r.enabled).length;
  const totalRobots = (state?.robots || []).length;
  const settings = state?.settings || { papaShare: 70, emmanuelShare: 30, emmanuelGoal: 6000 };

  // 0. Tour interactivo según rol
  if (/tour de prospeccion|guia comercial|tour comercial/.test(q) || (role === "comercial" && /tour|recorrido|tutorial|primera vez|ensena|mostrar la app/.test(q))) {
    return COMMERCIAL_TOUR_STEPS[1];
  }
  if (/tour|recorrido|tutorial|primera vez|ensena|mostrar la app|guia para luis/.test(q)) {
    return TOUR_STEPS[1];
  }

  // Guardia de mínimo privilegio en consultas del rol comercial
  if (role === "comercial" && /70.?30|acuerdo|meta|gananci|facturac|ingreso|ajustes|respaldo|robot|matriz|clientes 360|expediente|contrato|e\.?firma|csd|opinion 32|agregar.*papa|firebase|uid|cotiz|precio|tabulador/.test(q)) {
    return {
      html: "Esta sección (<b>finanzas, clientes fiscales, contratos, robots o ajustes</b>) está reservada para <b>Dirección y Administración</b>.<br/><br/>Desde tu perfil puedes contactar el <b>Lote 01</b>, responder la <b>Bandeja</b>, actualizar el <b>CRM</b> y agendar llamadas de 15 min.",
      actions: [
        { label: "🔎 Ir a Prospección", action: "prospeccion:pre", primary: true },
        { label: "🎯 Ir a CRM Ventas", action: "crm" },
        { label: "📅 Calendario", action: "calendario" }
      ]
    };
  }

  // 0B. Guión de llamada 15 min y objeciones
  if (/guion|objecion|llamada 15|ya tengo contador|esta caro|descuento|cerrar venta|solo.*precio/.test(q)) {
    return {
      html: [
        "<strong>Modo Llamada 15 min + Antídotos de Objeciones:</strong>",
        "• <b>“Ya tengo contador”:</b> pregunta si le entregan Pre-Cierre el Día 10 y le explican sus números en español.",
        "• <b>“Está caro”:</b> recuerda que $1,500 solo sube declaraciones el día 16; SOLFICAD incluye 4 frentes + 38 años de criterio.",
        "• <b>“Solo pásame precios”:</b> pide 3 datos (régimen, empleados, atrasos) antes de mandar PDF.",
        "Abre el acordeón completo o úsalo directo dentro de cualquier tarjeta del CRM."
      ].join("<br/>"),
      actions: [
        { label: "📞 Abrir Modo Llamada + Objeciones", action: "modal:callcoach", primary: true },
        { label: "Abrir CRM Ventas", action: "crm" }
      ]
    };
  }

  // 1. Resumen en vivo
  if (/que sigue|hoy|pendiente|resumen|como vamos|urgencia|avance|estatus|estado del despacho/.test(q)) {
    return buildLiveSummary(state, role);
  }

  // 2. Agregar a papá / socio / acceso / Firebase / celular
  if (/papa|luis|socio|agregar usuario|otro usuario|uid|firebase|acceso|contrasena|celular|instalar|pwa|compartir/.test(q)) {
    return {
      html: [
        "<strong>Cómo dar de alta a Luis Manuel (2 min):</strong>",
        "1. Abre <b>Firebase Console</b> → proyecto <code>solficad-os</code> → <b>Authentication → Users → Agregar usuario</b>.",
        "2. Crea su correo (ej. <code>solficad@gmail.com</code>) y una contraseña sencilla. <b>Copia su UID</b>.",
        "3. Ve a <b>Firestore Database → Datos → colección <code>solficad_members</code> → Agregar documento</b>.",
        "4. En <b>ID del documento</b> pega ese UID, y agrega el campo <code>active</code> tipo <b>booleano</b> en <code>true</code>.",
        "5. Mándale <code>mercadonajare-web.github.io/solficad-os</code>. En su celular puede tocar <i>Agregar a pantalla de inicio</i> para instalarla como app."
      ].join("<br/>"),
      actions: [
        { label: "Ir a Ajustes y Nube", action: "ajustes", primary: true },
        { label: "🧭 Ver Tour para él", action: "tour:1" }
      ]
    };
  }

  // 2B. Carta de Servicios / Contrato Base PDF
  if (/contrato|carta de servicio|firma|obligatori|clausula/.test(q)) {
    return {
      html: [
        "<strong>Carta de Servicios / Contrato Base (2 páginas PDF):</strong>",
        "• Ábrela desde la ficha del prospecto en <b>CRM Ventas</b> (botón <i>📄 Generar / Imprimir Contrato PDF</i>) o desde <b>Clientes 360° → Expediente Base</b>.",
        "• El botón <b>Pasar a Cliente →</b> bloquea el alta hasta confirmar que el contrato ya fue firmado por el cliente.",
        "• Al convertir, el contrato y su fecha de firma pasan automáticamente al Expediente Base."
      ].join("<br/>"),
      actions: [
        { label: "Abrir CRM Ventas", action: "crm", primary: true },
        { label: "Ir a Clientes 360°", action: "clientes" }
      ]
    };
  }

  // 3. Cotizador PDF / Tabulador GDL 2026
  if (/cotiz|propuesta|pdf|tabulador|resico|etapa 0?1|etapa 0?2|etapa 0?3|regularizacion|folio|sello/.test(q)) {
    return {
      html: [
        "<strong>Cotizador PDF · Tabulador GDL 2026:</strong>",
        "• <b>Etapa 01 (RESICO):</b> $2,200/mes + IVA",
        "• <b>Etapa 02 (PyME Integral):</b> $5,000/mes + IVA",
        "• <b>Etapa 03 (Especial / Carga):</b> $8,500/mes + IVA",
        "• <b>Regularización / trámite único:</b> importe configurable (50% anticipo).",
        "Al pulsar <b>Guardar y Vincular al CRM</b> queda el folio en el historial y listo para imprimir en PDF tamaño carta con sello y firmas."
      ].join("<br/>"),
      actions: [
        { label: "Abrir Cotizador PDF", action: "cotizador", primary: true },
        { label: "Ver Analítica BI", action: "analitica" }
      ]
    };
  }

  // 4. Prospección / DENUE INEGI / SIEM / Anti-Spam Meta
  if (/denue|inegi|siem|csv|base|publica|prospectar|prospeccion|spam|anti.?spam|limite|whatsapp frio|no contactar|opt.?out/.test(q)) {
    return {
      html: [
        "<strong>Prospección Ética y Bases Públicas (DENUE INEGI):</strong>",
        "1. En <b>Bases Públicas &amp; CSV</b> abre el DENUE oficial (gratuito).",
        "2. Filtra <b>Jalisco → Guadalajara o Zapopan</b>, tamaño <b>6 a 10</b> y <b>11 a 30 personas</b>, y un solo giro (ej. autotransporte, ferreterías, clínicas).",
        "3. Descarga el <b>CSV</b> y súbelo con <b>Subir CSV / DENUE</b>: corrige acentos, quita duplicados y bloquea números en <i>No Contactar</i>.",
        `🛡️ <b>Guardia Anti-Spam hoy:</b> máx. ${safety.maxWaColdPerDay} WA fríos · ${safety.maxCallsPerDay} llamadas · ${safety.maxDmPerDay} DMs manuales al día.`
      ].join("<br/>"),
      actions: [
        { label: "Ir a Bases Públicas & CSV", action: "prospeccion:fuentes", primary: true },
        { label: "Ver Pre-Prospección", action: "prospeccion:pre" },
        { label: "Lista No Contactar", action: "prospeccion:optout" }
      ]
    };
  }

  // 5. CRM Ventas / Embudo / VoBo / Cadencia
  if (/crm|embudo|kanban|cadencia|toque|t1|t2|t3|t4|vobo|perdido|reactivar|prospecto|venta/.test(q)) {
    return {
      html: [
        "<strong>CRM de Ventas (6 etapas ponderadas):</strong>",
        "• <i>Nuevo (10%) → Contactado (20%) → Calificado (40%) → Diagnóstico (60%) → Cotizado (75%) → Ganado (100%).</i>",
        "• Usa la <b>cadencia T1–T4</b> para no perder seguimientos (regla Día 3 / 7 / 14).",
        "• Marca <b>VoBo Técnico de Luis Manuel</b> antes de cotizar casos complejos, y al cerrar pulsa <b>Pasar a Cliente →</b> para crear su expediente 360°."
      ].join("<br/>"),
      actions: [
        { label: "Abrir CRM Ventas", action: "crm", primary: true },
        { label: "+ Nuevo Prospecto", action: "modal:prospect" }
      ]
    };
  }

  // 6. Matriz Mensual / Fechas SAT / ISN Jalisco / CONTPAQi
  if (/matriz|pre.?cierre|dia 10|dia 05|dia 12|dia 15|dia 17|sat|isn|jalisco|imss|rfc|digito|contpaqi|fecha|fiscal|declaracion/.test(q)) {
    return {
      html: [
        "<strong>Calendario Mensual (SAT + ISN Jalisco):</strong>",
        "• <b>Día 05:</b> Insumos (CFDI, bancos, incidencias de nómina).",
        "• <b>Día 07:</b> Revisión CFDI 4.0 · <b>Día 08:</b> Bancos.",
        "• <b>Día 10:</b> <b>Hoja de Pre-Cierre</b> (antes de pagar impuestos).",
        "• <b>Día 12:</b> ISN Jalisco / IMSS · <b>Día 15–17:</b> Declaraciones SAT y Opinión 32-D (+ prórroga por <b>6º dígito del RFC</b>).",
        "Todo pensado para operar con <b>CONTPAQi Multi RFC</b>."
      ].join("<br/>"),
      actions: [
        { label: "Ir a Matriz Mensual", action: "matriz", primary: true },
        { label: "Ver Calendario Fiscal", action: "calendario" }
      ]
    };
  }

  // 7. Clientes 360° / Expediente / e.firma / CSD
  if (/cliente|360|expediente|efirma|e\.firma|csd|32-?d|opinion|constancia|alta de cliente/.test(q)) {
    return {
      html: [
        "<strong>Clientes 360° (Expediente Digital):</strong>",
        "Cada empresa tiene 5 pestañas: <b>Fiscal / SAT</b> (e.firma, CSD, 32-D), <b>Solicitudes del Mes</b>, <b>Reporte Día 10</b> (PDF ejecutivo boutique + resumen WhatsApp), <b>Expediente Base</b> (con Contrato Base) y <b>Cobranza</b>.",
        "Puedes dar de alta un cliente directo o promoverlo desde el CRM con un clic."
      ].join("<br/>"),
      actions: [
        { label: "Ir a Clientes 360°", action: "clientes", primary: true },
        { label: "+ Nuevo Cliente", action: "modal:client" }
      ]
    };
  }

  // 8. Tareas / Cronómetro / Calendario / Citas
  if (/tarea|cronometro|hora|tiempo|calendario|cita|junta|reunion|recordatorio|plazo/.test(q)) {
    return {
      html: [
        "<strong>Tareas, Cronómetro y Calendario:</strong>",
        "• En <b>Tareas</b> alterna entre <i>Lista, Kanban y Plazos</i>. Cada tarea tiene un <b>cronómetro en vivo</b> que suma horas reales para tu Analítica BI.",
        "• En <b>Calendario</b> se juntan hitos SAT/ISN, vencimientos de e.firma/CSD, tareas, seguimientos CRM y citas."
      ].join("<br/>"),
      actions: [
        { label: "Ir a Tareas", action: "tareas", primary: true },
        { label: "Ver Calendario", action: "calendario" },
        { label: "+ Nueva Tarea", action: "modal:task" },
        { label: "+ Nueva Cita", action: "modal:event" }
      ]
    };
  }

  // 9. Robots de Automatización
  if (/robot|automatiz|regla|disparador|flujo/.test(q)) {
    return {
      html: [
        `<strong>Automation Studio (${activeRobots} de ${totalRobots} Robots activos):</strong>`,
        "Los robots crean tareas, avisos en el Feed o recordatorios automáticamente cuando cambia una etapa del CRM o una celda de la Matriz Mensual.",
        "Puedes prenderlos, apagarlos, probarlos o crear uno nuevo en segundos."
      ].join("<br/>"),
      actions: [
        { label: "Ver Robots", action: "robots", primary: true },
        { label: "+ Nuevo Robot", action: "modal:robot" }
      ]
    };
  }

  // 10. Bandeja / Redes / Enlaces UTM
  if (/bandeja|redes|instagram|facebook|google maps|utm|enlace|link|chat|dm|inbox|mensaje/.test(q)) {
    return {
      html: [
        "<strong>Bandeja Omnicanal y Enlaces Rastreados:</strong>",
        "• En <b>Conectar Redes &amp; Enlaces</b> copia los enlaces con <code>?utm_source=</code> para tu bio de Instagram, Facebook y Google Maps.",
        "• Quien llene la carta en tu web entra solo a tu CRM y Bandeja etiquetado con el canal exacto."
      ].join("<br/>"),
      actions: [
        { label: "Conectar Redes & Enlaces", action: "bandeja:connect", primary: true },
        { label: "Abrir Bandeja", action: "bandeja:chats" }
      ]
    };
  }

  // 11. Acuerdo 70/30 / Analítica BI / Precios / Meta
  if (/70|30|reparto|ganancia|meta|6000|6,000|precio|honorario|iguala|analitica|bi|rentabilidad/.test(q)) {
    const goal = Number(settings.emmanuelGoal ?? 6000);
    const needed = Math.ceil((goal / ((Number(settings.emmanuelShare ?? 30)) / 100)) / 5000);
    return {
      html: [
        `<strong>Acuerdo Interno ${settings.papaShare ?? 70} / ${settings.emmanuelShare ?? 30} y Meta:</strong>`,
        `• Luis Manuel: <b>${settings.papaShare ?? 70}%</b> (dirección técnica y fiscal).`,
        `• Emmanuel: <b>${settings.emmanuelShare ?? 30}%</b> (prospección, ventas y operación) · Meta: <b>${mxn(goal)}/mes</b>.`,
        `• Ejemplo rápido: con <b>${needed} cliente(s) Etapa 02 ($5,000/mes)</b> alcanzas ${mxn(needed * 5000)}/mes totales → superas tu meta.`
      ].join("<br/>"),
      actions: [
        { label: "Ver Analítica BI", action: "analitica", primary: true },
        { label: "Ajustar 70/30", action: "ajustes" }
      ]
    };
  }

  // 12. Respaldo JSON / Borrar ejemplos / Limpiar / Ajustes
  if (/respaldo|backup|json|exportar|importar|borrar ejemplo|limpiar|cero|ajustes|config/.test(q)) {
    return {
      html: [
        "<strong>Respaldos y Ajustes del Sistema:</strong>",
        "• En <b>Ajustes</b> puedes descargar o restaurar un respaldo completo en <b>JSON</b> cuando quieras.",
        "• También puedes editar los porcentajes <b>70/30</b>, revisar las <b>Reglas Firestore</b> o limpiar ejemplos."
      ].join("<br/>"),
      actions: [
        { label: "Ir a Ajustes", action: "ajustes", primary: true }
      ]
    };
  }

  // Fallback inteligente: buscar entidades reales en vivo
  const found = searchLiveEntities(state, rawQuery);
  if (found.length > 0) {
    return {
      html: `Encontré <strong>${found.length} coincidencia(s)</strong> en tus datos para <em>"${esc(rawQuery)}"</em>. Toca cualquiera para abrirla directo:`,
      actions: found.map((m, idx) => ({ label: m.label, action: m.action, primary: idx === 0 }))
    };
  }

  // Fallback amigable
  return {
    html: [
      `No encontré una guía exacta para <em>"${esc(rawQuery)}"</em>, pero puedo llevarte rápido a cualquiera de estas áreas o buscar el nombre de un cliente/prospecto:`,
      "Prueba escribir: <b>tour</b>, <b>qué sigue hoy</b>, <b>DENUE</b>, <b>cotizar</b>, <b>fechas SAT</b> o <b>agregar a mi papá</b>."
    ].join("<br/><br/>"),
    actions: [
      { label: "⚡ ¿Qué sigue hoy?", action: "ask:hoy", primary: true },
      { label: "🧭 Tour Luis Manuel", action: "tour:1" },
      { label: "🔎 Cargar DENUE", action: "prospeccion:fuentes" },
      { label: "📄 Cotizar PDF", action: "cotizador" },
      { label: "🏢 Clientes 360°", action: "clientes" }
    ]
  };
}

export function initCopilot(ctx = {}) {
  const fab = document.getElementById("copilotFab");
  const panel = document.getElementById("copilotPanel");
  const msgsEl = document.getElementById("copilotMsgs");
  const chipsEl = document.getElementById("copilotChips");
  const formEl = document.getElementById("copilotForm");
  const inputEl = document.getElementById("copilotInput");
  const closeBtn = document.getElementById("copilotCloseBtn");
  const resetBtn = document.getElementById("copilotResetBtn");
  const titleEl = document.getElementById("copilotTitle");
  const subEl = document.getElementById("copilotSub");

  if (!fab || !panel || !msgsEl || !chipsEl || !formEl || !inputEl) {
    return { refreshWelcome: () => {}, open: () => {}, close: () => {} };
  }

  let hasUserMessages = false;

  const scrollBottom = () => {
    msgsEl.scrollTop = msgsEl.scrollHeight;
  };

  function appendMessage(role, html, actions = []) {
    const bubble = document.createElement("div");
    bubble.className = `cp-msg cp-msg-${role}`;

    const content = document.createElement("div");
    content.className = "cp-msg-body";
    content.innerHTML = html;
    bubble.appendChild(content);

    if (Array.isArray(actions) && actions.length > 0) {
      const actWrap = document.createElement("div");
      actWrap.className = "cp-actions";
      actions.forEach((a) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `cp-act-btn${a.primary ? " is-primary" : ""}`;
        btn.setAttribute("data-cp-action", a.action);
        btn.textContent = a.label;
        actWrap.appendChild(btn);
      });
      bubble.appendChild(actWrap);
    }

    msgsEl.appendChild(bubble);
    scrollBottom();
  }

  function currentRole(email, profile) {
    if (isLuisUser(email, profile)) return "partner";
    if (isEmmanuelUser(email, profile)) return "owner";
    return "comercial";
  }

  function renderWelcome() {
    const email = typeof ctx.getUserEmail === "function" ? ctx.getUserEmail() : "";
    const profile = typeof ctx.getUserProfile === "function" ? ctx.getUserProfile() : null;
    const role = currentRole(email, profile);
    const w = buildWelcomeHtml(email, profile);
    if (titleEl) titleEl.textContent = "Asistente SOLFICAD";
    if (subEl) {
      if (role === "partner") {
        subEl.textContent = "Modo Dirección · Luis Manuel Mercado";
      } else if (role === "owner") {
        subEl.textContent = "Modo Socio Operativo · Emmanuel Mercado";
      } else if (profile?.name === "Mayra") {
        subEl.textContent = "Modo Comercial · Mayra Mercado";
      } else {
        subEl.textContent = profile?.name ? `Modo Comercial · ${profile.name}` : "Modo Comercial · Prospección";
      }
    }
    const chipList = role === "comercial" ? COMMERCIAL_QUICK_CHIPS : role === "partner" ? PARTNER_QUICK_CHIPS : QUICK_CHIPS;
    chipsEl.innerHTML = chipList.map(
      (c) => `<button type="button" class="cp-chip" data-cp-query="${esc(c.query)}">${esc(c.label)}</button>`
    ).join("");
    msgsEl.innerHTML = "";
    appendMessage("bot", `<strong>${esc(w.title)}</strong><br/>${w.html}`, w.actions);
  }

  function handleQuery(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    hasUserMessages = true;
    appendMessage("user", esc(clean));
    const state = typeof ctx.getState === "function" ? ctx.getState() : {};
    const email = typeof ctx.getUserEmail === "function" ? ctx.getUserEmail() : "";
    const profile = typeof ctx.getUserProfile === "function" ? ctx.getUserProfile() : null;
    const reply = resolveReply(clean, state, currentRole(email, profile));
    appendMessage("bot", reply.html, reply.actions || []);
  }

  function open() {
    panel.classList.remove("is-hidden");
    fab.classList.add("is-open");
    fab.setAttribute("aria-expanded", "true");
    setTimeout(() => inputEl.focus(), 60);
    scrollBottom();
  }

  function close() {
    panel.classList.add("is-hidden");
    fab.classList.remove("is-open");
    fab.setAttribute("aria-expanded", "false");
  }

  // Chips rápidos se renderizan dinámicamente por rol en renderWelcome()

  chipsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cp-query]");
    if (!btn) return;
    handleQuery(btn.getAttribute("data-cp-query"));
  });

  // Acciones dentro de respuestas del bot
  msgsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cp-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-cp-action") || "";
    if (!action) return;

    if (action.startsWith("tour_comercial:")) {
      const stepNum = Number(action.split(":")[1]) || 1;
      const step = COMMERCIAL_TOUR_STEPS[stepNum] || COMMERCIAL_TOUR_STEPS[1];
      hasUserMessages = true;
      appendMessage("bot", `<strong>${esc(step.title)}</strong><br/>${step.body}`, step.actions);
      return;
    }

    if (action.startsWith("tour:")) {
      const stepNum = Number(action.split(":")[1]) || 1;
      const step = TOUR_STEPS[stepNum] || TOUR_STEPS[1];
      hasUserMessages = true;
      appendMessage("bot", `<strong>${esc(step.title)}</strong><br/>${step.body}`, step.actions);
      return;
    }

    if (action === "ask:hoy") {
      handleQuery("¿Qué sigue hoy?");
      return;
    }
    if (action === "ask:papa") {
      handleQuery("¿Cómo agrego a mi papá?");
      return;
    }

    if (typeof ctx.navigate === "function") {
      ctx.navigate(action);
      if (typeof ctx.toast === "function") ctx.toast(`Abriendo: ${btn.textContent.trim()}`);
    }
    if (window.innerWidth <= 960) {
      close();
    }
  });

  fab.addEventListener("click", () => {
    if (panel.classList.contains("is-hidden")) open();
    else close();
  });

  closeBtn?.addEventListener("click", close);

  resetBtn?.addEventListener("click", () => {
    hasUserMessages = false;
    renderWelcome();
    inputEl.value = "";
    inputEl.focus();
  });

  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = inputEl.value.trim();
    if (!val) return;
    inputEl.value = "";
    handleQuery(val);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.classList.contains("is-hidden")) {
      close();
    }
  });

  renderWelcome();

  return {
    refreshWelcome: () => {
      if (!hasUserMessages) renderWelcome();
    },
    open,
    close
  };
}
