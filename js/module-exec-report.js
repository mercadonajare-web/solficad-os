/* ==========================================================================
   SOLFICAD OS v3.14 — Reporte Ejecutivo Mensual "Nivel Boutique" (Día 10)
   1 página Carta imprimible/PDF + Resumen ejecutivo para WhatsApp / copiar
   Fiel a la identidad editorial tapatía de SOLFICAD (Desde 1988)
   ========================================================================== */

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const mxn = (n, d = 2) =>
  (Number(n) || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: d,
    maximumFractionDigits: d
  });

const fmtLocalIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const todayIso = () => fmtLocalIso(new Date());

const daysUntil = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return null;
  const target = new Date(`${iso}T00:00:00`);
  const now = new Date(`${todayIso()}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - now) / 86400000);
};

export const IMSS_ISN_OPTIONS = [
  "Al corriente",
  "Por pagar día 12",
  "En regularización",
  "No aplica"
];

export const CARPETA_OPTIONS = [
  "En integración (entrega Día 15)",
  "Completa · acuses en orden",
  "Pendiente de CFDI / bancos"
];

export function computeExecMetrics(c, pcOverride = null, currentMonth = "", matrixCols = []) {
  const client = c || {};
  const pc = pcOverride || client.precierre || {};

  const periodo = String(pc.periodo || currentMonth || "Mes en curso").trim();
  const ingresos = Number(pc.ingresos) || 0;
  const gastos = Number(pc.gastos) || 0;
  const isr = Number(pc.isr) || 0;
  const iva = Number(pc.iva) || 0;
  const retenciones = Number(pc.retenciones) || 0;
  const isnImss = Number(pc.isnImss) || 0;

  const historyPrev = Number(client.monthlyHistory?.[0]?.precierreTotal) || 0;
  const rawPrev = Number(pc.impuestoMesAnterior);
  const impuestoMesAnterior = Number.isFinite(rawPrev) && rawPrev > 0 ? rawPrev : historyPrev;

  const utilidadEst = ingresos - gastos;
  const margenPct = ingresos > 0 ? Math.round((utilidadEst / ingresos) * 100) : null;
  const totalImpuestos = isr + iva + retenciones + isnImss;
  const cargaFiscalPct = ingresos > 0 ? ((totalImpuestos / ingresos) * 100).toFixed(1) : null;
  const deltaImp = impuestoMesAnterior > 0 ? totalImpuestos - impuestoMesAnterior : null;
  const deltaImpPct =
    impuestoMesAnterior > 0 ? Math.round(((totalImpuestos - impuestoMesAnterior) / impuestoMesAnterior) * 100) : null;

  // Semáforo fiscal (4 pilares)
  const op32d = client.opinion32d || "Positiva";
  const opTone = op32d === "Positiva" ? "ok" : op32d === "Negativa" ? "bad" : "warn";

  const buzon = client.buzonStatus || "Al día";
  const buzonTone = buzon === "Al día" ? "ok" : buzon === "Sin habilitar" ? "bad" : "warn";

  const efDays = daysUntil(client.efirmaExp);
  const csdDays = daysUntil(client.csdExp);
  const certDays = [efDays, csdDays].filter((v) => v !== null);
  let certValue = "Sin fecha";
  let certTone = "neutral";
  if (certDays.length > 0) {
    const minDays = Math.min(...certDays);
    if (minDays < 0) {
      certValue = "Vencido";
      certTone = "bad";
    } else if (minDays <= 60) {
      certValue = `Renovar (${minDays}d)`;
      certTone = "warn";
    } else {
      certValue = `Vigentes (${minDays}d)`;
      certTone = "ok";
    }
  }

  const estatusImssIsn = pc.estatusImssIsn || "Al corriente";
  const imssTone =
    estatusImssIsn === "Al corriente"
      ? "ok"
      : estatusImssIsn === "Por pagar día 12"
      ? "warn"
      : estatusImssIsn === "En regularización"
      ? "bad"
      : "neutral";

  const semaforo = [
    { label: "Opinión 32-D", value: op32d, tone: opTone },
    { label: "Buzón Tributario", value: buzon, tone: buzonTone },
    { label: "e.firma / CSD", value: certValue, tone: certTone },
    { label: "IMSS / ISN Jal.", value: estatusImssIsn, tone: imssTone }
  ];

  // Avance operativo
  const cols = Array.isArray(matrixCols) && matrixCols.length ? matrixCols : [];
  const matrixTotal = cols.length || 7;
  const matrixObj = client.matrix || {};
  const matrixDone = cols.length
    ? cols.filter((col) => matrixObj[col.key] === "listo").length
    : Object.values(matrixObj).filter((v) => v === "listo").length;
  const matrixPct = Math.min(100, Math.round((matrixDone / matrixTotal) * 100));

  const dossierArr = Array.isArray(client.dossier) ? client.dossier : [];
  const dossierTotal = dossierArr.length || 7;
  const dossierDone = dossierArr.filter((d) => d.done).length;
  const dossierPct = Math.min(100, Math.round((dossierDone / dossierTotal) * 100));

  const carpetaStatus = pc.carpetaEntregada || "En integración (entrega Día 15)";
  const notaLM = String(pc.notaLuisManuel ?? pc.notas ?? "").trim();

  return {
    periodo,
    ingresos,
    gastos,
    isr,
    iva,
    retenciones,
    isnImss,
    impuestoMesAnterior,
    utilidadEst,
    margenPct,
    totalImpuestos,
    cargaFiscalPct,
    deltaImp,
    deltaImpPct,
    semaforo,
    estatusImssIsn,
    carpetaStatus,
    matrixDone,
    matrixTotal,
    matrixPct,
    dossierDone,
    dossierTotal,
    dossierPct,
    notaLM
  };
}

export function buildExecReportSummaryText(c, { currentMonth = "", matrixCols = [] } = {}) {
  const client = c || {};
  const m = computeExecMetrics(client, null, currentMonth, matrixCols);

  const deltaTxt =
    m.deltaImpPct !== null
      ? ` (${m.deltaImpPct > 0 ? "+" : ""}${m.deltaImpPct}% vs mes ant.)`
      : "";
  const margenTxt = m.margenPct !== null ? ` (${m.margenPct}% margen)` : "";
  const cargaTxt = m.cargaFiscalPct !== null ? ` · Carga fiscal ${m.cargaFiscalPct}%` : "";

  const semaforoLines = m.semaforo.map((s) => `• ${s.label}: ${s.value}`).join("\n");
  const notaFinal =
    m.notaLM || "Operación fiscal en seguimiento normal rumbo al cierre y entrega de acuses del Día 15.";

  return [
    `Hola ${client.contacto ? `${client.contacto}, ` : ""}te comparto tu *Reporte Ejecutivo Mensual · Día 10 — SOLFICAD*`,
    `*Empresa:* ${client.empresa || "Cliente"}`,
    `*Periodo:* ${m.periodo} · *RFC:* ${client.rfc || "—"}`,
    "",
    `*Semáforo Fiscal:*`,
    semaforoLines,
    "",
    `*Pulso Financiero (MXN):*`,
    `• Ingresos facturados: ${mxn(m.ingresos)}`,
    `• Gastos deducibles CFDI 4.0: ${mxn(m.gastos)}`,
    `• Utilidad operativa est.: ${mxn(m.utilidadEst)}${margenTxt}`,
    `• *Total impuestos a prever Día 10:* ${mxn(m.totalImpuestos)}${deltaTxt}${cargaTxt}`,
    "",
    `*Desglose estimado:*`,
    `• ISR Provisional: ${mxn(m.isr)}`,
    `• IVA Estimado: ${mxn(m.iva)}`,
    `• Retenciones ISR/IVA: ${mxn(m.retenciones)}`,
    `• ISN Jalisco (Día 12) / IMSS: ${mxn(m.isnImss)}`,
    "",
    `*Avance del despacho:* Ciclo mensual ${m.matrixDone}/${m.matrixTotal} · Expediente ${m.dossierDone}/${m.dossierTotal}`,
    `*Carpeta de acuses:* ${m.carpetaStatus}`,
    "",
    `*Nota de Luis Manuel Mercado:*`,
    `"${notaFinal}"`,
    "",
    `Las líneas de captura definitivas y acuses oficiales se entregan el Día 15. Te envío el Reporte Ejecutivo en PDF. — SOLFICAD (Desde 1988)`
  ].join("\n");
}

export function renderExecutiveReportHTML(c, { currentMonth = "", matrixCols = [], satDeadlineHint } = {}) {
  const client = c || {};
  const m = computeExecMetrics(client, null, currentMonth, matrixCols);
  const satHint =
    typeof satDeadlineHint === "function"
      ? satDeadlineHint(client.rfc)
      : "Día 17 del mes siguiente (ISN Jal. día 12)";

  const deltaLabel =
    m.deltaImpPct !== null
      ? `${m.deltaImpPct > 0 ? "▲ +" : m.deltaImpPct < 0 ? "▼ " : "• "}${m.deltaImpPct}% vs mes ant.`
      : "Sin base de mes anterior";

  const margenLabel =
    m.margenPct !== null
      ? `Margen operativo est.: ${m.margenPct}%`
      : "Sin ingresos capturados";

  const cargaLabel =
    m.cargaFiscalPct !== null ? `Carga fiscal: ${m.cargaFiscalPct}% s/ing.` : "Estimado preventivo";

  const notaDisplay =
    m.notaLM ||
    "Sin incidencias extraordinarias detectadas al corte del Día 10. Continuamos con la conciliación y preparación de líneas de captura definitivas para su entrega el Día 15.";

  const healthIcon = (tone) => (tone === "ok" ? "●" : tone === "warn" ? "▲" : tone === "bad" ? "■" : "○");

  return `
    <svg class="sheet-watermark" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="M60 8L106 26.5V58.5C106 86 86.2 105.5 60 113C33.8 105.5 14 86 14 58.5V26.5L60 8Z" stroke="#102132" stroke-width="2.4"/>
      <path d="M60 17L97 31.8V57.8C97 80.5 80.8 96.4 60 103.5C39.2 96.4 23 80.5 23 57.8V31.8L60 17Z" stroke="#A68034" stroke-width="1.3"/>
      <path d="M74 42C74 36.2 68 32.5 59.5 32.5C50.8 32.5 45 36.8 45 42.5C45 48.4 50.6 51 60.5 53.6C70.6 56.2 76 59.5 76 67.2C76 74.8 69.2 80 59.2 80C50.2 80 43.8 75.8 43.2 69.5" stroke="#102132" stroke-width="3.6" stroke-linecap="round"/>
    </svg>

    <header class="sheet-top sheet-layer exec-top">
      <div class="sheet-brand">
        <svg class="sheet-crest" viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M18 2.5L31 7.8V17.6C31 25.5 25.4 31 18 33.4C10.6 31 5 25.5 5 17.6V7.8L18 2.5Z" fill="#102132"/>
          <path d="M18 5.2L28.5 9.5V17.4C28.5 23.9 23.9 28.5 18 30.6C12.1 28.5 7.5 23.9 7.5 17.4V9.5L18 5.2Z" stroke="#C59B43" stroke-width="0.95"/>
          <path d="M21.8 12.6C21.8 11 20.1 9.9 17.8 9.9C15.4 9.9 13.9 11.1 13.9 12.7C13.9 14.3 15.4 15 18.1 15.7C20.8 16.4 22.3 17.3 22.3 19.4C22.3 21.5 20.4 22.9 17.7 22.9C15.3 22.9 13.5 21.8 13.4 20.1" stroke="#E5C675" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
        <div>
          <div class="sheet-word">SOLFICAD</div>
          <div class="sheet-full">Soluciones Fiscales, Administrativas y Contables</div>
          <div class="sheet-orig">Desde 1988 · Guadalajara y Zapopan, Jalisco</div>
        </div>
      </div>
      <div class="sheet-folio-box">
        <span class="folio-k">Reporte Ejecutivo · Día 10</span>
        <div><span>Periodo</span><strong>${esc(m.periodo)}</strong></div>
        <div><span>Emisión</span><strong>${todayIso()}</strong></div>
        <div><span>Ciclo mensual</span><strong>${m.matrixDone}/${m.matrixTotal} listo</strong></div>
      </div>
    </header>

    <section class="sheet-meta sheet-layer exec-meta">
      <div><span>Empresa / Cliente</span><strong>${esc(client.empresa || "—")}</strong><small>${esc(client.contacto || "Dirección")}</small></div>
      <div><span>RFC</span><strong>${esc(client.rfc || "—")}</strong><small>${esc(satHint)}</small></div>
      <div><span>Régimen Fiscal</span><strong>${esc(client.regimen || "Por definir")}</strong><small>${esc(client.giro || "PyME")}</small></div>
      <div><span>Responsable</span><strong>${esc(client.assignee || "Emmanuel")}</strong><small>${esc(m.carpetaStatus)}</small></div>
    </section>

    <section class="sheet-sec sheet-layer exec-sec">
      <div class="exec-sec-label">Semáforo Fiscal y Salud del Mes</div>
      <div class="exec-health-strip">
        ${m.semaforo
          .map(
            (s) => `
          <div class="exec-health-card is-${s.tone}">
            <span>${esc(s.label)}</span>
            <strong><em>${healthIcon(s.tone)}</em> ${esc(s.value)}</strong>
          </div>`
          )
          .join("")}
      </div>
    </section>

    <section class="sheet-sec sheet-layer exec-sec">
      <div class="exec-sec-label">Pulso Financiero y Previsión de Flujo (MXN)</div>
      <div class="exec-kpi-row">
        <div class="exec-kpi-box">
          <span>Ingresos del Mes</span>
          <strong>${mxn(m.ingresos, 2)}</strong>
          <small>Gastos deducibles: ${mxn(m.gastos, 2)}</small>
        </div>
        <div class="exec-kpi-box is-sage">
          <span>Utilidad Operativa Est.</span>
          <strong>${mxn(m.utilidadEst, 2)}</strong>
          <small>${esc(margenLabel)}</small>
        </div>
        <div class="exec-kpi-box is-ink">
          <span>Total a Prever · Día 10</span>
          <strong>${mxn(m.totalImpuestos, 2)}</strong>
          <small>${esc(deltaLabel)} · ${esc(cargaLabel)}</small>
        </div>
      </div>
    </section>

    <section class="sheet-sec sheet-layer exec-sec">
      <div class="s-bar"><span>Desglose Preventivo de Contribuciones</span><small>PRELIMINAR DÍA 10 · MXN</small></div>
      <table class="p-table exec-table">
        <thead>
          <tr><th>Contribución</th><th>Referencia / Vencimiento</th><th class="r">Importe Estimado</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>ISR Provisional</strong><small>Impuesto sobre la renta del periodo</small></td>
            <td>Federal (SAT)</td>
            <td class="r">${mxn(m.isr, 2)} MXN</td>
          </tr>
          <tr>
            <td><strong>IVA Estimado</strong><small>Trasladado cobrado menos acreditable</small></td>
            <td>Federal (SAT)</td>
            <td class="r">${mxn(m.iva, 2)} MXN</td>
          </tr>
          <tr>
            <td><strong>Retenciones ISR / IVA</strong><small>Sueldos, honorarios, arrendamiento o fletes</small></td>
            <td>Federal (SAT)</td>
            <td class="r">${mxn(m.retenciones, 2)} MXN</td>
          </tr>
          <tr>
            <td><strong>ISN Jalisco / Cuotas IMSS</strong><small>Estatus reportado: ${esc(m.estatusImssIsn)}</small></td>
            <td>Estatal Jalisco (día 12) / IMSS</td>
            <td class="r">${mxn(m.isnImss, 2)} MXN</td>
          </tr>
          <tr class="exec-total-row">
            <td><strong>TOTAL ESTIMADO A PREVER</strong>${m.impuestoMesAnterior > 0 ? `<small>Mes anterior de referencia: ${mxn(m.impuestoMesAnterior, 2)} MXN</small>` : `<small>Cifra preventiva para planeación de caja</small>`}</td>
            <td><strong>Antes del Día 12 / 17</strong></td>
            <td class="r exec-total-num">${mxn(m.totalImpuestos, 2)} MXN</td>
          </tr>
        </tbody>
      </table>
      <p class="p-terms">Documento preventivo al corte del Día 10 para anticipar flujo de efectivo. Las líneas de captura definitivas y acuses oficiales se entregan el Día 15.</p>
    </section>

    <section class="exec-progress-row sheet-layer">
      <div class="exec-prog-item">
        <div class="exec-prog-head"><span>Avance del Ciclo Mensual SOLFICAD</span><strong>${m.matrixDone}/${m.matrixTotal} (${m.matrixPct}%)</strong></div>
        <div class="exec-bar-track"><div class="exec-bar-fill is-sage" style="width:${m.matrixPct}%;"></div></div>
      </div>
      <div class="exec-prog-item">
        <div class="exec-prog-head"><span>Expediente Base Digital</span><strong>${m.dossierDone}/${m.dossierTotal} (${m.dossierPct}%)</strong></div>
        <div class="exec-bar-track"><div class="exec-bar-fill is-brass" style="width:${m.dossierPct}%;"></div></div>
      </div>
      <div class="exec-prog-meta">
        <span>Carpeta de Acuses</span>
        <strong>${esc(m.carpetaStatus)}</strong>
      </div>
    </section>

    <div class="sheet-note exec-lm-note sheet-layer">
      <span>Nota personal de Luis Manuel Mercado — Dirección Contable y Fiscal:</span>
      <p>${esc(notaDisplay)}</p>
    </div>

    <footer class="sheet-ftr sheet-layer exec-ftr">
      <div class="s-sigs">
        <div><div class="sh">Luis Manuel Mercado</div><div class="sl"></div><strong>Luis Manuel Mercado</strong><small>Dirección Contable y Fiscal</small></div>
        <div><div class="sh">Emmanuel Mercado</div><div class="sl"></div><strong>Emmanuel Mercado</strong><small>Socio Operativo</small></div>
      </div>
      <div class="s-stamp">
        <svg viewBox="0 0 110 110" aria-hidden="true">
          <defs><path id="pcStP" d="M 55, 55 m -40, 0 a 40,40 0 1,1 80,0 a 40,40 0 1,1 -80,0"/></defs>
          <circle cx="55" cy="55" r="51" fill="none" stroke="#102132" stroke-width="1.6"/>
          <circle cx="55" cy="55" r="47.5" fill="none" stroke="#102132" stroke-width="0.7" stroke-dasharray="2.5 2"/>
          <circle cx="55" cy="55" r="30" fill="none" stroke="#A68034" stroke-width="0.9"/>
          <text font-size="6.85" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" fill="#102132" letter-spacing="1.45"><textPath href="#pcStP">SOLFICAD • DESDE 1988 • GDL Y ZAPOPAN •</textPath></text>
          <text x="55" y="57" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-weight="600" font-size="25" fill="#102132">S</text>
          <text x="55" y="70" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-weight="500" font-size="6.2" fill="#A68034" letter-spacing="0.8">38 AÑOS</text>
        </svg>
      </div>
      <div class="s-contact">
        <span><b>WhatsApp</b> 33 2620 7908</span>
        <span><b>Correo</b> solficad@gmail.com</span>
        <span>mercadonajare-web.github.io/solficad</span>
      </div>
    </footer>
  `;
}

export function printExecutiveReportPDF(c, opts = {}) {
  const sheet = document.getElementById("precierrePrintSheet");
  if (!sheet) return;
  sheet.className = "precierre-print-sheet pc-sheet exec-sheet";
  sheet.innerHTML = renderExecutiveReportHTML(c, opts);
  const prevTitle = document.title;
  const safeName = String(c?.empresa || "SOLFICAD")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  document.body.classList.remove("printing-contract");
  document.title = `Reporte_Ejecutivo_Dia10_${safeName || "SOLFICAD"}`;
  document.body.classList.add("printing-precierre");
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove("printing-precierre");
    document.title = prevTitle;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      if (!window.matchMedia || !window.matchMedia("print").matches) cleanup();
    }, 30000);
  }, 80);
}
