/* ==========================================================================
   SOLFICAD OS v3.0 — Esquema de Datos Nivel Bitrix24
   (TaxDome, Karbon, Financial Cents, Canopy, Kommo + Tareas, Calendario,
    Robots de Automatización, Feed en Vivo y Analítica BI · GDL / Jalisco)
   ========================================================================== */

const DB_KEY = "solficad_os_v3";
const V2_KEY = "solficad_os_v2";
const LEGACY_KEY = "solficad_os_v1";

export const TASK_STATUSES = [
  { id: "pendiente",   label: "Pendiente" },
  { id: "en_progreso", label: "En progreso" },
  { id: "revision",    label: "Revisión LM" },
  { id: "completada",  label: "Completada" }
];

export const TASK_PRIORITIES = [
  { id: "alta",  label: "Alta" },
  { id: "media", label: "Media" },
  { id: "baja",  label: "Baja" }
];

export const ROBOT_TRIGGERS = [
  { key: "crm:Contactado",    label: "CRM → Prospecto pasa a Contactado",       scope: "crm" },
  { key: "crm:Calificado",    label: "CRM → Prospecto pasa a Calificado",       scope: "crm" },
  { key: "crm:Diagnóstico",   label: "CRM → Prospecto pasa a Diagnóstico",      scope: "crm" },
  { key: "crm:Cotizado",      label: "CRM → Propuesta enviada (Cotizado)",      scope: "crm" },
  { key: "crm:Cerrado",       label: "CRM → Prospecto ganado (Cerrado)",        scope: "crm" },
  { key: "matrix:precierre",  label: "Matriz → Pre-Cierre Día 10 en Listo ✓",   scope: "matrix" },
  { key: "matrix:cobro",      label: "Matriz → Cobro de iguala en Listo ✓",     scope: "matrix" }
];

export const ROBOT_ACTIONS = [
  { key: "create_task",   label: "Crear tarea automática" },
  { key: "create_event",  label: "Agendar cita / recordatorio en Calendario" },
  { key: "log_feed",      label: "Publicar alerta en Feed de Actividad" },
  { key: "set_followup",  label: "Programar seguimiento CRM (+3 días)" }
];

export const MATRIX_COLS = [
  { key: "insumos",    label: "Insumos",    due: "Día 05" },
  { key: "cfdi",       label: "CFDI 4.0",   due: "Día 07" },
  { key: "bancos",     label: "Bancos",     due: "Día 08" },
  { key: "precierre",  label: "Pre-Cierre", due: "Día 10" },
  { key: "isn_imss",   label: "ISN / IMSS", due: "Día 12" },
  { key: "sat_acuses", label: "SAT / 32-D", due: "Día 15" },
  { key: "cobro",      label: "Cobro",      due: "Mensual" }
];

export const CELL_STATES = [
  { id: "pendiente", label: "Pendiente",         short: "Pendiente" },
  { id: "cliente",   label: "Esperando Cliente", short: "Cliente" },
  { id: "revision",  label: "Revisión LM",       short: "Rev. LM" },
  { id: "listo",     label: "Listo ✓",           short: "Listo ✓" }
];

export const DOC_REQUEST_CATALOG = [
  "Estados de cuenta bancarios del mes (PDF)",
  "Incidencias de nómina (faltas, bonos, horas extra)",
  "Facturas emitidas / complementos de pago (REP)",
  "Comprobantes de gastos (proveedores, diésel, casetas)",
  "Movimientos IMSS (altas, bajas o modificaciones)"
];

export const BASE_DOSSIER_DOCS = [
  "Constancia de Situación Fiscal (CSF) actualizada",
  "INE vigente del representante legal / titular",
  "Acta Constitutiva y Poder (si es Persona Moral)",
  "Comprobante de domicilio fiscal reciente",
  "Carta de Servicios SOLFICAD firmada",
  "Alta / respaldo configurado en CONTPAQi Multi RFC",
  "Registro Patronal IMSS / Padrón ISN Jalisco"
];

export const STAGES = [
  { id: "Nuevo",       label: "Nuevo",       hint: "Captado en redes / frío",  prob: 0.10 },
  { id: "Contactado",  label: "Contactado",  hint: "1er toque enviado",        prob: 0.20 },
  { id: "Calificado",  label: "Calificado",  hint: "3 datos confirmados",      prob: 0.40 },
  { id: "Diagnóstico", label: "Diagnóstico", hint: "Cita 15 min + VoBo LM",    prob: 0.60 },
  { id: "Cotizado",    label: "Cotizado",    hint: "PDF enviado · D3/7/14",    prob: 0.75 },
  { id: "Cerrado",     label: "Ganado",      hint: "Cliente listo para alta",  prob: 1.00 }
];

export const LOST_REASONS = [
  "Precio / presupuesto",
  "No respondió tras cadencia",
  "Se quedó con su contador",
  "Fuera de zona / régimen",
  "Aplazó para después"
];

export const TEMPERATURES = [
  { id: "caliente", label: "Caliente", icon: "🔥" },
  { id: "tibio",    label: "Tibio",    icon: "🌤" },
  { id: "frio",     label: "Frío",     icon: "❄️" }
];

export const CADENCE_STEPS = [
  { step: 1, label: "Día 1 · Primer contacto",        nextDays: 2 },
  { step: 2, label: "Día 3 · Filtro / Propuesta",     nextDays: 4 },
  { step: 3, label: "Día 7 · Valor + VoBo LM",        nextDays: 7 },
  { step: 4, label: "Día 14 · Último toque / Archivo", nextDays: 7 }
];

export const PRE_PROSPECT_STATUSES = [
  { id: "sin_revisar",  label: "Sin revisar" },
  { id: "validado",     label: "Validado" },
  { id: "contactado",   label: "Contactado" },
  { id: "en_crm",       label: "En CRM ✓" },
  { id: "descartado",   label: "Descartado" },
  { id: "no_contactar", label: "No contactar" }
];

function senderIntro(sender, variant = "soy") {
  const role = String(sender?.role || "").toLowerCase();
  const name = String(sender?.name || "").trim();
  const fullName = String(sender?.fullName || "").trim();
  if (!sender || role === "owner" || name === "Emmanuel") {
    return variant === "escribe"
      ? "Te escribe Emmanuel Mercado de SOLFICAD"
      : "Soy Emmanuel Mercado de SOLFICAD";
  }
  if (role === "partner" || name === "Luis Manuel") {
    return variant === "escribe"
      ? "Te escribe Luis Manuel Mercado de SOLFICAD"
      : "Soy Luis Manuel Mercado de SOLFICAD";
  }
  if (name === "Mayra" || fullName.includes("Mayra")) {
    return variant === "escribe"
      ? "Te escribe Mayra Mercado del equipo de SOLFICAD"
      : "Soy Mayra Mercado del equipo de SOLFICAD";
  }
  if (name) {
    return variant === "escribe"
      ? `Te escribe ${name} del equipo de SOLFICAD`
      : `Soy ${name} del equipo de SOLFICAD`;
  }
  return "Te escribimos del equipo de SOLFICAD";
}

export const PROSPECT_SCRIPTS = [
  {
    id: "enfoque_dia10",
    label: "Enfoque Pre-Cierre Día 10",
    build: (x, sender) => `Hola, buen día. ${senderIntro(sender, "soy")} (despacho contable en Guadalajara y Zapopan desde 1988). Vi el perfil de ${x.empresa} (${x.giro || "su giro"} en ${x.municipio || "GDL/Zapopan"}) y quería presentarte un punto breve: entregamos una hoja de Pre-Cierre el Día 10 para que nunca les sorprendan los impuestos el 17. Si les sirve conocer cómo trabajamos, con gusto lo vemos en 10 minutos; si no es momento, solo avísame y no te vuelvo a molestar.`
  },
  {
    id: "enfoque_orden",
    label: "Enfoque Orden Integral",
    build: (x, sender) => `Hola, buen día. ${senderIntro(sender, "escribe")}. Apoyamos a PyMEs de ${x.municipio || "Guadalajara y Zapopan"} como ${x.empresa} a integrar SAT, contabilidad en CONTPAQi Multi RFC, nómina y control administrativo con un solo equipo y trato directo. ¿Actualmente cuentan con despacho fijo o les haría sentido comparar en una llamada breve? Si prefieres no recibir mensajes, indícamelo con confianza.`
  },
  {
    id: "enfoque_nomina",
    label: "Enfoque Nómina e ISN Jalisco",
    build: (x, sender) => `Hola, buen día. ${senderIntro(sender, "soy")}. Para empresas del tamaño de ${x.empresa}${x.estrato ? ` (${x.estrato})` : ""}, el cierre de nómina, IMSS e ISN Jalisco del día 12 suele consumir mucho tiempo administrativo. Nosotros nos encargamos del ciclo completo con pre-cierre el día 10. ¿Con quién podría compartirles una ficha de una página sin compromiso?`
  }
];

export const QUICK_REPLIES = [
  {
    key: "/frio_gdl",
    label: "Prospección GDL",
    build: (p, sender) => `Hola ${p?.contacto || ""}, mucho gusto. ${senderIntro(sender, "soy").replace("SOLFICAD", "*SOLFICAD*")} (despacho contable y fiscal en Guadalajara y Zapopan desde 1988). Vi el perfil de *${p?.empresa || "tu negocio"}* y quería compartirte una idea rápida: entregamos *Pre-Cierre el Día 10* para que nunca te sorprendan los impuestos el 17. ¿Te haría sentido que lo revisemos en 5 min?`
  },
  {
    key: "/hola",
    label: "Bienvenida",
    build: (p, sender) => {
      const role = String(sender?.role || "").toLowerCase();
      const name = String(sender?.name || "").trim();
      const fullName = String(sender?.fullName || "").trim();
      const isOwner = !sender || role === "owner" || name === "Emmanuel";
      const intro = isOwner
        ? "Soy Emmanuel Mercado, socio operativo del despacho."
        : role === "partner" || name === "Luis Manuel"
          ? "Soy Luis Manuel Mercado, de la dirección contable y fiscal."
          : name === "Mayra" || fullName.includes("Mayra")
            ? "Soy Mayra Mercado, del equipo comercial de SOLFICAD."
            : name
              ? `Soy ${name} del equipo de SOLFICAD.`
              : "Te atendemos del equipo de SOLFICAD.";
      return `Hola ${p?.contacto || ""}, gracias por escribir a SOLFICAD. ${intro} Con gusto te apoyo; cuéntame brevemente en qué etapa está ${p?.empresa || "tu empresa"} para orientarte bien.`;
    }
  },
  {
    key: "/filtro",
    label: "Filtro 3 datos",
    build: () => `Para no hacerte perder tiempo y prepararte algo real, confírmame 3 puntos rápidos:\n1. ¿Están como Persona Física/RESICO o Persona Moral?\n2. ¿Aproximadamente cuántos empleados tienen en nómina?\n3. ¿Qué te urge más hoy: orden mensual, nómina/IMSS o regularización SAT?`
  },
  {
    key: "/agenda",
    label: "Agendar 15 min",
    build: () => `Perfecto, con eso ya tenemos el panorama. ¿Te funciona mejor una llamada o videollamada breve de 15 minutos mañana por la mañana o por la tarde?`
  },
  {
    key: "/visita",
    label: "Visita GDL/Zap",
    build: () => `Con gusto nos damos una vuelta a tus oficinas en Guadalajara o Zapopan, o lo vemos en línea si prefieres ahorrar traslados. ¿Qué día y hora te queda más cómodo?`
  },
  {
    key: "/seg3",
    label: "Seg. Día 3",
    build: (p) => `Hola ${p?.contacto || ""}, ¿pudiste revisar la propuesta PDF${p?.folio ? ` (folio ${p.folio})` : ""}? Si hay algún alcance que convenga ajustar al tamaño actual de ${p?.empresa || "tu operación"}, lo afinamos sin compromiso.`
  },
  {
    key: "/seg7",
    label: "Seg. Día 7",
    build: (p) => `Hola ${p?.contacto || ""}, solo paso a saludarte. Si tienes alguna duda técnica sobre impuestos, CONTPAQi o nómina antes de decidir, con gusto coordinamos 10 min con Luis Manuel Mercado para resolverla.`
  },
  {
    key: "/seg14",
    label: "Cierre Día 14",
    build: (p) => `Hola ${p?.contacto || ""}, te dejo este último mensaje para no ser insistente. Si este mes no es el momento para cambiar o reforzar la contabilidad de ${p?.empresa || "tu negocio"}, aquí guardo tu contacto y cuando gustes retomamos antes del próximo cierre.`
  }
];

export const QUOTE_TEMPLATES = {
  etapa1: {
    stageName: "Etapa 01 · Cimientos (RESICO)",
    iguala: 2200,
    regimen: "RESICO",
    empleados: "Sin empleados",
    operacion: "Hasta 30 CFDI/mes",
    scopes: ["sat_mensual", "precierre", "contpaqi", "admin_cobranza"],
    unicoConcepto: "",
    unicoMonto: 0,
    nota: "Incluye transición ordenada y acompañamiento directo de Luis Manuel y Emmanuel desde el primer mes. Piso mínimo de tabulador: $1,500 MXN + IVA."
  },
  etapa2: {
    stageName: "Etapa 02 · Orden Integral PyME",
    iguala: 5000,
    regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
    empleados: "1 a 5 empleados",
    operacion: "Hasta 80 CFDI/mes · Conciliación bancaria",
    scopes: ["sat_mensual", "precierre", "contpaqi", "conciliacion", "admin_cobranza", "nomina_imss"],
    unicoConcepto: "",
    unicoMonto: 0,
    nota: "Quedamos a sus órdenes para revisar esta propuesta en una breve reunión en sus oficinas o por videollamada. Sin plazos forzosos: trabajamos con base en orden y resultados cada mes."
  },
  etapa3: {
    stageName: "Etapa 03 · Dirección / Especial",
    iguala: 8500,
    regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
    empleados: "6 a 20 empleados",
    operacion: "Más de 150 CFDI/mes · Multi-cuenta bancaria",
    scopes: ["sat_mensual", "precierre", "contpaqi", "conciliacion", "admin_cobranza", "costos_flujo", "nomina_imss", "repse_lic"],
    unicoConcepto: "",
    unicoMonto: 0,
    nota: "Seguimiento operativo directo con Emmanuel Mercado y respaldo fiscal senior de Luis Manuel Mercado en cada cierre mensual (incluye operaciones especiales como Carta Porte o REPSE)."
  },
  regularizacion: {
    stageName: "Plan Especial · Regularización SAT",
    iguala: 4500,
    regimen: "Persona Física con Actividad Empresarial",
    empleados: "Por confirmar",
    operacion: "Diagnóstico y puesta al corriente SAT",
    scopes: ["reg_atrasos", "sat_mensual", "precierre", "contpaqi", "conciliacion"],
    unicoConcepto: "Diagnóstico y regularización de meses atrasados",
    unicoMonto: 6500,
    nota: "Primero revisamos su situación real ante el SAT y confirmamos el calendario exacto para recuperar su Opinión 32-D. Los trabajos únicos inician con 50% de anticipo."
  }
};

export const SCOPE_CATALOG = [
  { id: "sat_mensual",    group: "I. Fiscal y SAT",           label: "Declaraciones mensuales (ISR, IVA y retenciones)." },
  { id: "precierre",      group: "I. Fiscal y SAT",           label: "Hoja de pre-cierre Día 10 y monitoreo de Opinión 32-D y buzón." },
  { id: "reg_atrasos",    group: "I. Fiscal y SAT",           label: "Regularización de meses o ejercicios atrasados ante el SAT." },
  { id: "contpaqi",       group: "II. Contable (CONTPAQi)",   label: "Contabilidad electrónica en CONTPAQi Multi RFC y validación CFDI 4.0." },
  { id: "conciliacion",   group: "II. Contable (CONTPAQi)",   label: "Conciliación bancaria mensual y estados financieros legibles." },
  { id: "admin_cobranza", group: "III. Administrativo",       label: "Orden de facturación emitida, complementos y control de cobranza." },
  { id: "costos_flujo",   group: "III. Administrativo",       label: "Control de costos, presupuestos y flujo de efectivo mensual." },
  { id: "nomina_imss",    group: "IV. Nómina y Trámites",     label: "Timbrado de nómina, aguinaldos, IMSS, INFONAVIT, SUA/IDSE e ISN Jalisco." },
  { id: "altas_tramites", group: "IV. Nómina y Trámites",     label: "Altas ante SAT, IMSS y padrón estatal de Jalisco." },
  { id: "repse_lic",      group: "IV. Nómina y Trámites",     label: "Gestión de registro REPSE y licencias municipales." }
];

/* Regla oficial SAT México: días hábiles adicionales después del día 17
   según el 6° dígito numérico del RFC */
export function satDeadlineHint(rfc) {
  const clean = String(rfc || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const digits = clean.replace(/[^0-9]/g, "");
  if (digits.length < 6) return "Día 17 (estándar SAT)";
  const d = Number(digits[5]);
  const extra = d === 1 || d === 2 ? 1 : d === 3 || d === 4 ? 2 : d === 5 || d === 6 ? 3 : d === 7 || d === 8 ? 4 : 5;
  return `Día 17 + ${extra} día${extra > 1 ? "s" : ""} hábil${extra > 1 ? "es" : ""} (6° dígito: ${d})`;
}

export function freshMatrix() {
  return {
    insumos: "pendiente",
    cfdi: "pendiente",
    bancos: "pendiente",
    precierre: "pendiente",
    isn_imss: "pendiente",
    sat_acuses: "pendiente",
    cobro: "pendiente"
  };
}

export function freshClientTasks() {
  return DOC_REQUEST_CATALOG.map((text, i) => ({
    id: `t-${i + 1}`,
    text,
    done: false
  }));
}

export function freshDossier() {
  return BASE_DOSSIER_DOCS.map((text, i) => ({
    id: `d-${i + 1}`,
    text,
    done: false
  }));
}

function fmtLocalIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isoOffsetDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return fmtLocalIso(d);
}

function nowTimeStr() {
  const d = new Date();
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short" }) + " " +
    d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

export function getSeedData() {
  const today = isoOffsetDays(0);
  const minus3 = isoOffsetDays(-3);
  const monthLabel = new Date().toLocaleDateString("es-MX", { month: "long", year: "numeric" });

  return {
    version: 3,
    nextSeq: 2,
    currentMonth: monthLabel,
    settings: {
      papaShare: 70,
      emmanuelShare: 30,
      emmanuelGoal: 6000,
      dailyNewGoal: 10,
      dailyTouchGoal: 5,
      safetyLimits: {
        maxWaColdPerDay: 12,
        maxCallsPerDay: 15,
        maxDmPerDay: 10,
        cooldownSeconds: 90
      },
      social: {
        igUrl: "https://www.instagram.com/solficad/",
        fbUrl: "https://www.facebook.com/solficad/",
        metaInboxUrl: "https://business.facebook.com/latest/inbox/all",
        siteUrl: "https://mercadonajare-web.github.io/solficad/",
        webhookUrl: ""
      }
    },
    dailySafetyLog: {},
    doNotContact: [],
    preProspects: [
      {
        id: "pre-demo-1",
        isExample: true,
        empresa: "[Ejemplo DENUE] Logística y Fletes de Occidente S.A.",
        giro: "Autotransporte foráneo de carga general",
        estrato: "11 a 30 personas",
        municipio: "Guadalajara",
        colonia: "Zona Industrial",
        telefono: "33 1020 3040",
        correo: "administracion@ejemplo-logistica.mx",
        web: "",
        fuente: "DENUE INEGI",
        status: "sin_revisar",
        suggestedStage: "Etapa 03 · Dirección",
        suggestedIguala: 8500,
        notes: "Candidato ideal para Carta Porte y retención de 4% IVA."
      },
      {
        id: "pre-demo-2",
        isExample: true,
        empresa: "[Ejemplo DENUE] Distribuidora Ferretera Zapopan",
        giro: "Comercio al por mayor de ferretería",
        estrato: "6 a 10 personas",
        municipio: "Zapopan",
        colonia: "Ciudad Granja",
        telefono: "33 2030 4050",
        correo: "contacto@ejemplo-ferretera.mx",
        web: "https://ejemplo-ferretera.mx",
        fuente: "DENUE INEGI",
        status: "validado",
        suggestedStage: "Etapa 02 · Orden Integral",
        suggestedIguala: 5000,
        notes: "PyME con nómina activa e inventario; buen ajuste para Pre-Cierre Día 10."
      },
      {
        id: "pre-demo-3",
        isExample: true,
        empresa: "[Ejemplo DENUE] Laboratorio Dental Chapalita",
        giro: "Laboratorios dentales y prótesis",
        estrato: "6 a 10 personas",
        municipio: "Zapopan",
        colonia: "Chapalita",
        telefono: "33 3040 5060",
        correo: "",
        web: "",
        fuente: "DENUE INEGI",
        status: "sin_revisar",
        suggestedStage: "Etapa 02 · Orden Integral",
        suggestedIguala: 5000,
        notes: "Verificar si requieren facturación CFDI 4.0 y control de IMSS/ISN."
      },
      {
        id: "pre-demo-4",
        isExample: true,
        empresa: "[Ejemplo DENUE] Comercializadora Eléctrica del Centro",
        giro: "Comercio al por mayor de equipo eléctrico",
        estrato: "11 a 30 personas",
        municipio: "Guadalajara",
        colonia: "Moderna",
        telefono: "33 4050 6070",
        correo: "compras@ejemplo-electrica.mx",
        web: "",
        fuente: "SIEM Jalisco",
        status: "sin_revisar",
        suggestedStage: "Etapa 03 · Dirección",
        suggestedIguala: 8500,
        notes: "Empresa formal en cámara comercial; validar interés en CONTPAQi Multi RFC."
      }
    ],
    clients: [
      {
        id: "c-demo-1",
        isExample: true,
        empresa: "[Ejemplo] Autotransportes Jalisco",
        contacto: "Ing. Javier Morales",
        telefono: "33 1234 5678",
        rfc: "AJA190315KL2", // 6° dígito numérico = 5 → +3 días hábiles
        regimen: "Persona Moral",
        giro: "Transporte de carga pesada / Carta Porte",
        etapa: "Etapa 03 · Dirección",
        assignee: "Luis Manuel",
        iguala: 8500,
        empleados: 9,
        opinion32d: "Positiva",
        buzonStatus: "Al día",
        efirmaExp: isoOffsetDays(21),
        csdExp: isoOffsetDays(210),
        matrix: {
          insumos: "cliente",
          cfdi: "listo",
          bancos: "cliente",
          precierre: "pendiente",
          isn_imss: "pendiente",
          sat_acuses: "pendiente",
          cobro: "pendiente"
        },
        clientTasks: [
          { id: "t-1", text: DOC_REQUEST_CATALOG[0], done: false },
          { id: "t-2", text: DOC_REQUEST_CATALOG[1], done: true },
          { id: "t-3", text: DOC_REQUEST_CATALOG[2], done: true },
          { id: "t-4", text: DOC_REQUEST_CATALOG[3], done: false },
          { id: "t-5", text: DOC_REQUEST_CATALOG[4], done: true }
        ],
        dossier: BASE_DOSSIER_DOCS.map((text, i) => ({ id: `d-${i + 1}`, text, done: i < 6 })),
        precierre: {
          periodo: monthLabel,
          ingresos: 428000,
          gastos: 312500,
          isr: 14200,
          iva: 18480,
          retenciones: 4100,
          isnImss: 12300,
          notas: "Incluye retención de 4% IVA en fletes del periodo. Confirmar pago de ISN Jalisco antes del día 12."
        },
        payments: []
      },
      {
        id: "c-demo-2",
        isExample: true,
        empresa: "[Ejemplo] TechStore Guadalajara",
        contacto: "Lic. Diego Navarro",
        telefono: "33 4455 6677",
        rfc: "TGU210722MN8", // 6° dígito numérico = 2 → +1 día hábil
        regimen: "Persona Moral",
        giro: "Venta de tecnología y equipo de cómputo",
        etapa: "Etapa 02 · Orden Integral",
        assignee: "Emmanuel",
        iguala: 5000,
        empleados: 4,
        opinion32d: "Por revisar",
        buzonStatus: "Revisar mensaje",
        efirmaExp: isoOffsetDays(180),
        csdExp: isoOffsetDays(320),
        matrix: {
          insumos: "listo",
          cfdi: "listo",
          bancos: "listo",
          precierre: "revision",
          isn_imss: "pendiente",
          sat_acuses: "pendiente",
          cobro: "listo"
        },
        clientTasks: DOC_REQUEST_CATALOG.map((text, i) => ({ id: `t-${i + 1}`, text, done: true })),
        dossier: BASE_DOSSIER_DOCS.map((text, i) => ({ id: `d-${i + 1}`, text, done: true })),
        precierre: {
          periodo: monthLabel,
          ingresos: 215000,
          gastos: 148000,
          isr: 8250,
          iva: 10720,
          retenciones: 1200,
          isnImss: 6450,
          notas: "Listo para visto bueno de Luis Manuel previo al envío de Pre-Cierre Día 10."
        },
        payments: [
          { id: "pay-1", periodo: monthLabel, monto: 5000, fecha: isoOffsetDays(-2), nota: "Transferencia SPEI" }
        ]
      },
      {
        id: "c-demo-3",
        isExample: true,
        empresa: "[Ejemplo] Viajes Horizonte GDL",
        contacto: "Sra. Mariana Ruiz",
        telefono: "33 5566 7788",
        rfc: "VHG180909PQ4", // 6° dígito numérico = 9 → +5 días hábiles
        regimen: "PFAE",
        giro: "Agencia de viajes y reservaciones",
        etapa: "Etapa 02 · Orden Integral",
        assignee: "Emmanuel",
        iguala: 4500,
        empleados: 2,
        opinion32d: "Positiva",
        buzonStatus: "Al día",
        efirmaExp: isoOffsetDays(420),
        csdExp: isoOffsetDays(290),
        matrix: {
          insumos: "listo",
          cfdi: "listo",
          bancos: "listo",
          precierre: "listo",
          isn_imss: "listo",
          sat_acuses: "listo",
          cobro: "listo"
        },
        clientTasks: DOC_REQUEST_CATALOG.map((text, i) => ({ id: `t-${i + 1}`, text, done: true })),
        dossier: BASE_DOSSIER_DOCS.map((text, i) => ({ id: `d-${i + 1}`, text, done: true })),
        precierre: {
          periodo: monthLabel,
          ingresos: 168000,
          gastos: 121000,
          isr: 4900,
          iva: 7520,
          retenciones: 0,
          isnImss: 3200,
          notas: "Cierre completo y acuses archivados en carpeta digital."
        },
        payments: [
          { id: "pay-2", periodo: monthLabel, monto: 4500, fecha: isoOffsetDays(-4), nota: "Pago puntual" }
        ]
      }
    ],
    prospects: [
      {
        id: "p-demo-1",
        isExample: true,
        empresa: "[Ejemplo] Refaccionaria Patria",
        contacto: "Ing. Carlos Ramírez",
        telefono: "33 2345 6789",
        igHandle: "",
        fbHandle: "",
        giro: "Refacciones · Av. Patria, Zapopan",
        temp: "caliente",
        touchStep: 2,
        lostReason: "",
        origen: "Red Papá",
        canal: "WhatsApp",
        regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
        empleados: "5 empleados",
        etapa: "Cotizado",
        igualaEst: 5500,
        folio: "SOL-2026-001",
        nextFollowUp: minus3,
        followUpLabel: "Seg. Día 3",
        voboLuis: true,
        voboNota: "Maneja refacciones de carga pesada. Aplica Etapa 02 alta.",
        createdAt: minus3,
        messages: [
          { from: "cliente", channel: "WhatsApp", text: "Buenas tardes Emmanuel, me pasó tu número don Luis Manuel. Buscamos orden mensual con Pre-Cierre Día 10.", at: "Hace 3 días" },
          { from: "emmanuel", channel: "WhatsApp", text: "Hola Carlos, ya te envié la propuesta PDF (Folio SOL-2026-001).", at: "Hace 3 días" }
        ],
        notes: [
          { text: "Propuesta Etapa 02 ($5,500 + IVA) ligada al folio SOL-2026-001.", at: "Hace 3 días" }
        ]
      },
      {
        id: "p-demo-2",
        isExample: true,
        empresa: "[Ejemplo] Clínica Dental Zapopan",
        contacto: "Dra. Laura Gómez",
        telefono: "33 3456 7890",
        igHandle: "clinicadentalzapopan",
        fbHandle: "",
        giro: "Salud / Odontología · Providencia",
        temp: "caliente",
        touchStep: 2,
        lostReason: "",
        origen: "Instagram",
        canal: "Instagram",
        regimen: "Persona Física con Actividad Empresarial",
        empleados: "2 empleados",
        etapa: "Diagnóstico",
        igualaEst: 4500,
        folio: "",
        nextFollowUp: today,
        followUpLabel: "Confirmar llamada 15 min",
        voboLuis: false,
        voboNota: "",
        createdAt: isoOffsetDays(-1),
        messages: [
          { from: "cliente", channel: "Instagram", text: "PRECIERRE — Vi su Reel del Día 10, mi contador actual siempre me avisa el 16.", at: "Ayer 11:20" }
        ],
        notes: [
          { text: "Interesada en orden mensual + nómina de 2 asistentes.", at: "Ayer" }
        ]
      },
      {
        id: "p-demo-3",
        isExample: true,
        empresa: "[Ejemplo] Consultorio Arquitecto Soto",
        contacto: "Arq. Miguel Soto",
        telefono: "33 6789 0123",
        igHandle: "",
        fbHandle: "ArqSotoGDL",
        giro: "Arquitectura · Guadalajara",
        temp: "tibio",
        touchStep: 1,
        lostReason: "",
        origen: "Facebook",
        canal: "Facebook",
        regimen: "RESICO",
        empleados: "Sin empleados",
        etapa: "Nuevo",
        igualaEst: 2200,
        folio: "",
        nextFollowUp: isoOffsetDays(1),
        followUpLabel: "Enviar /filtro",
        voboLuis: false,
        voboNota: "",
        createdAt: today,
        messages: [
          { from: "cliente", channel: "Facebook", text: "Hola, busco contador para RESICO en Guadalajara.", at: "Hoy 09:15" }
        ],
        notes: []
      },
      {
        id: "p-demo-4",
        isExample: true,
        empresa: "[Ejemplo] Transportes El Salto",
        contacto: "Lic. Fernando Ortiz",
        telefono: "33 7890 1234",
        igHandle: "",
        fbHandle: "",
        giro: "Autotransporte de carga · El Salto / GDL",
        temp: "tibio",
        touchStep: 1,
        lostReason: "",
        origen: "Prospección",
        canal: "WhatsApp",
        regimen: "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
        empleados: "11 empleados",
        etapa: "Contactado",
        igualaEst: 8500,
        folio: "",
        nextFollowUp: isoOffsetDays(2),
        followUpLabel: "Seg. Día 3",
        voboLuis: false,
        voboNota: "",
        createdAt: isoOffsetDays(-1),
        messages: [
          { from: "emmanuel", channel: "WhatsApp", text: "Hola Fernando, te escribo de SOLFICAD. Apoyamos a flotillas en GDL con Carta Porte y Pre-Cierre Día 10.", at: "Ayer 15:10" }
        ],
        notes: [
          { text: "1er toque enviado en frío tras ubicar flotilla en Google Maps.", at: "Ayer" }
        ]
      }
    ],
    quotes: [
      {
        id: "q-demo-1",
        isExample: true,
        prospectId: "p-demo-1",
        folio: "SOL-2026-001",
        empresa: "[Ejemplo] Refaccionaria Patria",
        atencion: "Ing. Carlos Ramírez",
        iguala: 5500,
        iva: "+ IVA",
        fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
      }
    ],
    tasks: [
      {
        id: "tsk-demo-1",
        isExample: true,
        title: "Solicitar estados de cuenta y gastos del mes",
        description: "Confirmar recepción de PDF bancario y comprobantes de diésel/casetas antes del Pre-Cierre Día 10.",
        status: "en_progreso",
        priority: "alta",
        assignee: "Emmanuel",
        dueDate: isoOffsetDays(0),
        linkedType: "client",
        linkedId: "c-demo-1",
        linkedLabel: "[Ejemplo] Autotransportes Jalisco",
        secondsLogged: 5400, // 1.5h
        subtasks: [
          { id: "st-1", text: "Pedir estados de cuenta BBVA", done: true },
          { id: "st-2", text: "Confirmar comprobantes Carta Porte", done: false }
        ]
      },
      {
        id: "tsk-demo-2",
        isExample: true,
        title: "Revisión técnica de Pre-Cierre Día 10 (ISR/IVA)",
        description: "Validar cálculo preliminar en CONTPAQi Multi RFC antes de liberar la hoja PDF al cliente.",
        status: "revision",
        priority: "alta",
        assignee: "Luis Manuel",
        dueDate: isoOffsetDays(1),
        linkedType: "client",
        linkedId: "c-demo-2",
        linkedLabel: "[Ejemplo] TechStore Guadalajara",
        secondsLogged: 7200, // 2.0h
        subtasks: [
          { id: "st-3", text: "Cruzar CFDI 4.0 emitidos vs recibidos", done: true },
          { id: "st-4", text: "VoBo final de Luis Manuel", done: false }
        ]
      },
      {
        id: "tsk-demo-3",
        isExample: true,
        title: "Renovación preventiva de e.firma (21 días)",
        description: "Agendar cita en módulo SAT o trámite en línea según vigencia.",
        status: "pendiente",
        priority: "alta",
        assignee: "Emmanuel",
        dueDate: isoOffsetDays(-1),
        linkedType: "client",
        linkedId: "c-demo-1",
        linkedLabel: "[Ejemplo] Autotransportes Jalisco",
        secondsLogged: 3600, // 1.0h
        subtasks: []
      },
      {
        id: "tsk-demo-4",
        isExample: true,
        title: "Archivar acuses SAT y Opinión 32-D del periodo",
        description: "Subir acuses PDF a carpeta digital del cliente y cerrar ciclo mensual.",
        status: "completada",
        priority: "baja",
        assignee: "Emmanuel",
        dueDate: isoOffsetDays(-2),
        linkedType: "client",
        linkedId: "c-demo-3",
        linkedLabel: "[Ejemplo] Viajes Horizonte GDL",
        secondsLogged: 5400, // 1.5h
        subtasks: []
      },
      {
        id: "tsk-demo-5",
        isExample: true,
        title: "Seguimiento Día 3 a propuesta SOL-2026-001",
        description: "Confirmar recepción del PDF y ofrecer llamada breve de 10 min con Luis Manuel si hay dudas técnicas.",
        status: "pendiente",
        priority: "media",
        assignee: "Emmanuel",
        dueDate: isoOffsetDays(0),
        linkedType: "prospect",
        linkedId: "p-demo-1",
        linkedLabel: "[Ejemplo] Refaccionaria Patria",
        secondsLogged: 900, // 0.25h
        subtasks: []
      }
    ],
    events: [
      {
        id: "evt-demo-1",
        isExample: true,
        title: "Llamada diagnóstico 15 min — Clínica Dental Zapopan",
        date: isoOffsetDays(0),
        time: "17:00",
        type: "cita",
        assignee: "Emmanuel",
        linkedLabel: "[Ejemplo] Clínica Dental Zapopan",
        notes: "Revisar régimen PFAE y nómina de 2 asistentes."
      },
      {
        id: "evt-demo-2",
        isExample: true,
        title: "Revisión interna 70/30 y cartera con Luis Manuel",
        date: isoOffsetDays(2),
        time: "10:30",
        type: "interna",
        assignee: "Luis Manuel",
        linkedLabel: "SOLFICAD",
        notes: "Validar prospectos en Diagnóstico y cierres del mes."
      }
    ],
    robots: [
      {
        id: "rob-1",
        enabled: true,
        name: "Calificación confirmada",
        trigger: "crm:Calificado",
        action: "create_task",
        payloadTitle: "Coordinar llamada de 15 min con {empresa}",
        payloadNote: "Confirmar régimen, empleados y urgencia principal antes del diagnóstico.",
        assignee: "Emmanuel",
        dueOffsetDays: 1,
        priority: "media",
        runs: 2,
        lastRunAt: "Ayer 16:40"
      },
      {
        id: "rob-2",
        enabled: true,
        name: "Preparar Diagnóstico para Luis Manuel",
        trigger: "crm:Diagnóstico",
        action: "create_task",
        payloadTitle: "Revisión técnica y VoBo LM para {empresa}",
        payloadNote: "Definir Etapa (01, 02 o 03) antes de emitir propuesta PDF.",
        assignee: "Luis Manuel",
        dueOffsetDays: 1,
        priority: "alta",
        runs: 1,
        lastRunAt: "Ayer 11:25"
      },
      {
        id: "rob-3",
        enabled: true,
        name: "Seguimiento automático Día 3",
        trigger: "crm:Cotizado",
        action: "create_task",
        payloadTitle: "Enviar seguimiento Día 3 a {empresa}",
        payloadNote: "Usar atajo /seg3 en WhatsApp o Bandeja para resolver dudas de la propuesta.",
        assignee: "Emmanuel",
        dueOffsetDays: 3,
        priority: "alta",
        runs: 1,
        lastRunAt: "Hace 3 días"
      },
      {
        id: "rob-4",
        enabled: true,
        name: "Checklist de Alta (Onboarding)",
        trigger: "crm:Cerrado",
        action: "create_task",
        payloadTitle: "Alta en CONTPAQi Multi RFC y Expediente: {empresa}",
        payloadNote: "Recopilar CSF, INE, Acta/Poder y Carta de Servicios firmada.",
        assignee: "Emmanuel",
        dueOffsetDays: 1,
        priority: "alta",
        runs: 0,
        lastRunAt: ""
      },
      {
        id: "rob-5",
        enabled: true,
        name: "Envío de Pre-Cierre Día 10",
        trigger: "matrix:precierre",
        action: "create_event",
        payloadTitle: "Enviar Pre-Cierre PDF Día 10 a {empresa}",
        payloadNote: "Confirmar recepción antes del vencimiento ISN Jalisco (día 12).",
        assignee: "Emmanuel",
        dueOffsetDays: 0,
        eventTime: "11:00",
        runs: 1,
        lastRunAt: "Hoy 09:30"
      },
      {
        id: "rob-6",
        enabled: true,
        name: "Registro de pago recibido",
        trigger: "matrix:cobro",
        action: "log_feed",
        payloadTitle: "Pago mensual confirmado de {empresa}",
        payloadNote: "Iguala registrada en Matriz Mensual (reparto 70/30 actualizado).",
        assignee: "Emmanuel",
        dueOffsetDays: 0,
        runs: 2,
        lastRunAt: "Hoy 08:50"
      }
    ],
    activityFeed: [
      {
        id: "fd-1",
        type: "system",
        title: "🚀 SOLFICAD OS activo",
        body: "Prospección DENUE/SIEM con Guardia Anti-Spam, CRM de 6 etapas, Tareas con cronómetro, Calendario fiscal, Robots y Analítica BI listos.",
        at: nowTimeStr(),
        ref: ""
      },
      {
        id: "fd-2",
        type: "robot",
        title: "🤖 Robot: Seguimiento automático Día 3",
        body: "Tarea creada para [Ejemplo] Refaccionaria Patria (Folio SOL-2026-001).",
        at: "Hoy 09:10",
        ref: "prospect:p-demo-1"
      },
      {
        id: "fd-3",
        type: "task",
        title: "✓ Tarea completada",
        body: "Archivar acuses SAT y Opinión 32-D · [Ejemplo] Viajes Horizonte GDL.",
        at: "Ayer 17:45",
        ref: "client:c-demo-3"
      },
      {
        id: "fd-4",
        type: "robot",
        title: "🤖 Robot: Registro de pago recibido",
        body: "Pago mensual confirmado de [Ejemplo] TechStore Guadalajara ($5,000 + IVA).",
        at: "Ayer 14:12",
        ref: "client:c-demo-2"
      }
    ]
  };
}

export function hydrateV3(parsed) {
  const seed = getSeedData();
  const baseSettings = {
    ...seed.settings,
    dailyNewGoal: 10,
    dailyTouchGoal: 5,
    safetyLimits: {
      maxWaColdPerDay: 12,
      maxCallsPerDay: 15,
      maxDmPerDay: 10,
      cooldownSeconds: 90
    },
    social: {
      igUrl: "https://www.instagram.com/solficad/",
      fbUrl: "https://www.facebook.com/solficad/",
      metaInboxUrl: "https://business.facebook.com/latest/inbox/all",
      siteUrl: "https://mercadonajare-web.github.io/solficad/",
      webhookUrl: ""
    }
  };
  const mergedSocial = { ...baseSettings.social, ...(parsed.settings?.social || {}) };
  if (!mergedSocial.igUrl || mergedSocial.igUrl === "https://instagram.com/") {
    mergedSocial.igUrl = "https://www.instagram.com/solficad/";
  }
  if (!mergedSocial.fbUrl || mergedSocial.fbUrl === "https://facebook.com/") {
    mergedSocial.fbUrl = "https://www.facebook.com/solficad/";
  }
  const mergedSettings = {
    ...baseSettings,
    ...(parsed.settings || {}),
    safetyLimits: { ...baseSettings.safetyLimits, ...(parsed.settings?.safetyLimits || {}) },
    social: mergedSocial
  };

  // Migración suave de etapa legacy "Filtrado" -> "Calificado"
  const rawProspects = Array.isArray(parsed.prospects) ? parsed.prospects : seed.prospects;
  const migratedProspects = rawProspects.map((p) => ({
    igHandle: "",
    fbHandle: "",
    giro: "",
    temp: "tibio",
    touchStep: 1,
    lostReason: "",
    ...p,
    etapa: p.etapa === "Filtrado" ? "Calificado" : p.etapa
  }));

  const rawRobots = Array.isArray(parsed.robots) ? parsed.robots : seed.robots;
  const migratedRobots = rawRobots.map((r) => ({
    ...r,
    trigger: r.trigger === "crm:Filtrado" ? "crm:Calificado" : r.trigger
  }));

  return {
    ...seed,
    ...parsed,
    version: 3.3,
    settings: mergedSettings,
    prospectingLog: parsed.prospectingLog && typeof parsed.prospectingLog === "object" ? parsed.prospectingLog : {},
    dailySafetyLog: parsed.dailySafetyLog && typeof parsed.dailySafetyLog === "object" ? parsed.dailySafetyLog : {},
    doNotContact: Array.isArray(parsed.doNotContact) ? parsed.doNotContact : [],
    processedLeadIds: Array.isArray(parsed.processedLeadIds) ? parsed.processedLeadIds : [],
    preProspects: Array.isArray(parsed.preProspects) ? parsed.preProspects : seed.preProspects,
    clients: Array.isArray(parsed.clients) ? parsed.clients : seed.clients,
    prospects: migratedProspects,
    quotes: Array.isArray(parsed.quotes) ? parsed.quotes : seed.quotes,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks,
    events: Array.isArray(parsed.events) ? parsed.events : seed.events,
    robots: migratedRobots,
    activityFeed: Array.isArray(parsed.activityFeed) ? parsed.activityFeed : seed.activityFeed
  };
}

export function getCleanEmptyState() {
  const seed = getSeedData();
  return {
    version: 3.3,
    nextSeq: 1,
    currentMonth: seed.currentMonth,
    settings: seed.settings,
    dailySafetyLog: {},
    prospectingLog: {},
    doNotContact: [],
    processedLeadIds: [],
    clients: [],
    prospects: [],
    preProspects: [],
    quotes: [],
    tasks: [],
    events: [],
    robots: (seed.robots || []).map((r) => ({ ...r, runs: 0, lastRunAt: "" })),
    activityFeed: [
      {
        id: "fd-clean",
        type: "system",
        title: "🚀 SOLFICAD OS listo para nueva cartera",
        body: "Base limpia en cero. Tus 6 Robots, acuerdo 70/30 y Guardia Anti-Spam están activos.",
        at: nowTimeStr(),
        ref: ""
      }
    ]
  };
}

class LocalStoreAdapter {
  constructor() {
    this.diskConnected = false;
    this.diskTimer = null;
  }

  load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.clients) && Array.isArray(parsed.prospects)) {
          return hydrateV3(parsed);
        }
      }
      // Migración automática desde v2.0 preservando todos los clientes, prospectos y ajustes
      const v2Raw = localStorage.getItem(V2_KEY);
      if (v2Raw) {
        const v2 = JSON.parse(v2Raw);
        const migrated = hydrateV3(v2);
        this.save(migrated);
        return migrated;
      }
      // Si hay datos de v1, migrar prospectos reales preservando estructura v3
      const leg = localStorage.getItem(LEGACY_KEY);
      if (leg) {
        const seed = getSeedData();
        const old = JSON.parse(leg);
        const realPros = (old.prospects || []).filter((p) => !p.isExample);
        if (realPros.length) {
          seed.prospects = [...realPros, ...seed.prospects];
          seed.nextSeq = Math.max(seed.nextSeq, old.nextSeq || 2);
        }
        this.save(seed);
        return seed;
      }
    } catch {}
    const empty = getCleanEmptyState();
    this.save(empty);
    return empty;
  }

  save(state) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(state)); } catch {}
    if (this.diskConnected) {
      this.scheduleDiskSave(state);
    }
    return state;
  }

  scheduleDiskSave(state) {
    clearTimeout(this.diskTimer);
    this.diskTimer = setTimeout(() => {
      this.saveToDiskNow(state);
    }, 180);
  }

  async saveToDiskNow(state) {
    try {
      const res = await fetch("/api/state", {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "X-Solficad-Local": "1"
        },
        body: JSON.stringify(state)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async initDiskSync(onLoaded) {
    if (!["127.0.0.1", "localhost"].includes(location.hostname)) return false;
    try {
      const infoRes = await fetch("/api/info", {
        cache: "no-store",
        headers: { "X-Solficad-Local": "1" }
      });
      if (!infoRes.ok) return false;
      const info = await infoRes.json();
      if (!info || info.app !== "solficad-os") return false;
      this.diskConnected = true;

      const stRes = await fetch("/api/state", {
        cache: "no-store",
        headers: { "X-Solficad-Local": "1" }
      });
      if (stRes.status === 200) {
        const parsed = await stRes.json();
        if (parsed && Array.isArray(parsed.clients) && Array.isArray(parsed.prospects)) {
          const hydrated = hydrateV3(parsed);
          try { localStorage.setItem(DB_KEY, JSON.stringify(hydrated)); } catch {}
          if (typeof onLoaded === "function") onLoaded(hydrated, true);
          return true;
        }
      }

      // Primera vez en disco: guardar inmediatamente el estado actual
      let initial = this.load();
      await this.saveToDiskNow(initial);
      if (typeof onLoaded === "function") onLoaded(null, true);
      return true;
    } catch {
      return false;
    }
  }

  clearLocalCache() {
    try {
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem(V2_KEY);
      localStorage.removeItem(LEGACY_KEY);
    } catch {}
  }

  hydrate(parsed) {
    return hydrateV3(parsed || {});
  }

  resetToSeed() {
    const seed = getSeedData();
    this.save(seed);
    return seed;
  }

  formatFolio(seq) {
    return `SOL-${new Date().getFullYear()}-${String(seq).padStart(3, "0")}`;
  }

  uid(prefix = "id") {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  timestamp() {
    return nowTimeStr();
  }
}

export const store = new LocalStoreAdapter();
