/* ==========================================================================
   SOLFICAD OS v3.11 — Carta de Servicios / Contrato Base PDF (2 páginas)
   Fiel a 05-cimientos-del-negocio/02-Carta-de-Servicios-Contrato-Base.pdf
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
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const fmtLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => fmtLocalIso(new Date());

export const DEFAULT_CONTRACT_SCOPES = [
  {
    key: "fiscal",
    title: "I. Frente Fiscal y SAT",
    desc: "Determinación y presentación de declaraciones mensuales (ISR, IVA y retenciones), Hoja de Pre-Cierre Día 10, monitoreo de Buzón Tributario y Opinión de Cumplimiento 32-D."
  },
  {
    key: "contable",
    title: "II. Frente Contable (CONTPAQi)",
    desc: "Contabilidad electrónica en CONTPAQi Multi RFC, validación de CFDI 4.0 emitidos y recibidos, conciliación bancaria mensual y estados financieros legibles para dirección."
  },
  {
    key: "admin",
    title: "III. Control Administrativo",
    desc: "Apoyo en orden de facturación emitida, complementos de pago, control de cobranza, flujo de efectivo y resguardo en carpeta digital mensual de acuses."
  },
  {
    key: "nomina",
    title: "IV. Nómina, IMSS y Trámites",
    desc: "Timbrado de nómina, aguinaldos, cuotas IMSS/INFONAVIT, SUA/IDSE e ISN Jalisco. Trámites especiales (altas, REPSE, licencias) sujetos a cotización específica."
  }
];

function inferEtapaLabel(entity) {
  if (entity?.contract?.etapa) return entity.contract.etapa;
  if (entity?.etapa && entity.etapa.includes("Etapa")) return entity.etapa;
  const eq = Number(entity?.igualaEst ?? entity?.iguala) || 0;
  if (eq >= 7500) return "Etapa 03 · Dirección";
  if (eq <= 2800 && eq > 0) return "Etapa 01 · RESICO";
  return "Etapa 02 · Orden Integral";
}

function formatLongEsDate(iso) {
  const safe = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayIso();
  const [y, m, d] = safe.split("-").map(Number);
  const months = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
  ];
  return `${d} de ${months[(m - 1) || 0]} de ${y}`;
}

export function getContractData(entity = {}) {
  const saved = entity.contract || {};
  const empNum = parseInt(String(entity.empleados || ""), 10);
  const defaultScopes = { fiscal: true, contable: true, admin: true, nomina: true };
  return {
    razonSocial: saved.razonSocial || entity.empresa || "",
    rfc: saved.rfc || entity.rfc || "Por capturar",
    regimen: saved.regimen || entity.regimen || "Persona Moral (S.A. / S. de R.L. / S.A.S.)",
    folio: saved.folio || entity.folio || "SOL-2026-___",
    contacto: saved.contacto || entity.contacto || "",
    etapa: inferEtapaLabel(entity),
    iguala: saved.iguala !== undefined ? Number(saved.iguala) : (Number(entity.igualaEst ?? entity.iguala) || 5000),
    fechaInicio: saved.fechaInicio || entity.contractSignedDate || todayIso(),
    maxEmpleados: saved.maxEmpleados || (Number.isFinite(empNum) && empNum > 0 ? String(empNum) : "5"),
    maxCfdi: saved.maxCfdi || "150",
    scopes: { ...defaultScopes, ...(saved.scopes || {}) }
  };
}

export function printContractPDF(data) {
  const sheet = document.getElementById("contractPrintSheet");
  if (!sheet) return;
  const d = getContractData({ contract: data });
  const fechaTexto = formatLongEsDate(d.fechaInicio);

  const scopesHtml = DEFAULT_CONTRACT_SCOPES.map((s) => {
    const checked = Boolean(d.scopes?.[s.key]);
    return `
      <div class="ct-scope-item ${checked ? "is-checked" : ""}">
        <span class="ct-check-box">${checked ? "✓" : ""}</span>
        <div>
          <strong>${esc(s.title)}</strong>
          <p>${esc(s.desc)}</p>
        </div>
      </div>
    `;
  }).join("");

  sheet.innerHTML = `
    <section class="ct-page">
      <header class="sheet-top ct-head">
        <div class="sheet-brand">
          <svg class="sheet-crest" viewBox="0 0 36 36" fill="none">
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
          <span class="folio-k">Documento Oficial</span>
          <div><span>Folio</span><strong>${esc(d.folio)}</strong></div>
          <div><span>Inicio</span><strong>${esc(d.fechaInicio)}</strong></div>
          <div><span>Versión</span><strong>Carta Base</strong></div>
        </div>
      </header>

      <h1 class="ct-title">Carta de Servicios y Prestación Profesional</h1>

      <div class="ct-meta-grid">
        <div><span>Razón social o nombre completo</span><strong>${esc(d.razonSocial || "—")}</strong></div>
        <div><span>RFC</span><strong class="mono-num">${esc(d.rfc || "Por capturar")}</strong></div>
        <div><span>Régimen fiscal</span><strong>${esc(d.regimen)}</strong></div>
        <div><span>Folio de cotización vinculada</span><strong class="mono-num">${esc(d.folio)}</strong></div>
        <div><span>Representante legal / Contacto directo</span><strong>${esc(d.contacto || "—")}</strong></div>
        <div><span>Etapa contratada</span><strong>${esc(d.etapa)}</strong></div>
        <div><span>Iguala mensual acordada</span><strong class="mono-num">${mxn(d.iguala)} MXN + IVA</strong></div>
        <div><span>Fecha de inicio de servicios</span><strong>${esc(fechaTexto)}</strong></div>
      </div>

      <p class="ct-intro">La presente Carta de Servicios formaliza los términos de acompañamiento profesional entre <strong>SOLFICAD</strong> (representada por Luis Manuel Mercado en Dirección Contable y Fiscal, y Emmanuel Mercado como Socio Operativo) y <strong>El Cliente</strong> arriba identificado, con el propósito de brindar certidumbre técnica, orden administrativo y trato directo en Guadalajara y Zapopan, Jalisco.</p>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 1. Objeto y Alcance Integral Contratado</span><small>FRENTES INCLUIDOS</small></div>
        <div class="ct-scopes-grid">${scopesHtml}</div>
        <p class="ct-params">Parámetros base de la iguala: Hasta <strong>${esc(d.maxEmpleados)}</strong> empleados en nómina y hasta <strong>${esc(d.maxCfdi)}</strong> CFDI/mes. Cualquier empleado adicional o incremento sostenido de operaciones se ajustará conforme al acuerdo previo entre ambas partes.</p>
      </div>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 2. Compromiso de Ritmo Mensual (Día 05 · 10 · 15)</span><small>OBLIGACIONES MUTUAS</small></div>
        <p class="ct-p">Para garantizar el cumplimiento oportuno —considerando que el ISN Jalisco vence el día 12 y las declaraciones federales vencen a partir del día 17—, ambas partes acuerdan operar bajo el siguiente calendario mensual:</p>
        <div class="rh-cols ct-rhythm">
          <div><em>Día 05</em><strong>Entrega de insumos</strong><p>El Cliente entrega estados de cuenta bancarios, incidencias de nómina y comprobantes pendientes del mes anterior.</p></div>
          <div><em>Día 10</em><strong>Pre-Cierre SOLFICAD</strong><p>SOLFICAD entrega la hoja de pre-cierre con estimado fiscal anticipado para cuidar su flujo de efectivo antes de pagar.</p></div>
          <div><em>Día 15</em><strong>Acuses y carpeta</strong><p>SOLFICAD presenta declaraciones y líneas de captura, entregando la carpeta digital mensual de acuses al corriente.</p></div>
        </div>
        <p class="ct-p ct-note-small">Cuando El Cliente entregue documentación después del Día 05, los plazos de Pre-Cierre y presentación podrán recorrerse proporcionalmente sin responsabilidad de recargos para SOLFICAD.</p>
      </div>

      <footer class="ct-page-ftr">
        <span>SOLFICAD · Carta de Servicios y Prestación Profesional · Página 1 de 2</span>
        <span>WhatsApp 33 2620 7908 · solficad@gmail.com</span>
      </footer>
    </section>

    <section class="ct-page ct-page-last">
      <div class="ct-p2-head">
        <div>
          <strong>SOLFICAD · Continuación de Carta de Servicios</strong>
          <small>Condiciones económicas, confidencialidad y firmas de conformidad</small>
        </div>
        <span class="mono-num">Folio vinculado: <strong>${esc(d.folio)}</strong></span>
      </div>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 3. Honorarios, Facturación CFDI 4.0 y Pagos</span><small>ECONÓMICAS</small></div>
        <ul class="ct-ul">
          <li><strong>Facturación mensual:</strong> SOLFICAD emitirá la factura CFDI 4.0 deducible correspondiente a los honorarios mensuales dentro de los primeros 5 días naturales de cada mes.</li>
          <li><strong>Plazo de pago:</strong> El Cliente cubrirá los honorarios dentro de los 5 días hábiles posteriores a la recepción del CFDI mediante transferencia bancaria.</li>
          <li><strong>Declaración Anual:</strong> El cierre y presentación de la Declaración Anual (marzo para Personas Morales / abril para Personas Físicas) equivale a 1 mensualidad adicional, liquidada 50% al iniciar la revisión y 50% contra entrega de acuse.</li>
          <li><strong>Servicios extraordinarios y regularizaciones:</strong> Meses o ejercicios atrasados, atención de auditorías o cartas invitación previas a este contrato, registro REPSE, altas patronales/estatales y licencias municipales se cotizan por separado con 50% de anticipo.</li>
          <li><strong>Impuestos y derechos oficiales:</strong> Todo impuesto federal, estatal o municipal, cuotas IMSS/INFONAVIT, derechos, multas o recargos serán cubiertos directamente por El Cliente mediante las líneas de captura oficiales generadas.</li>
        </ul>
      </div>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 4. Exclusiones y Responsabilidad Técnica</span><small>ALCANCE</small></div>
        <ul class="ct-ul">
          <li>Multas, recargos o actualizaciones derivados de información entregada de forma incompleta, inexacta o posterior al Día 05 de cada mes, ni de pagos de líneas de captura efectuados fuera de fecha por El Cliente.</li>
          <li>Operaciones fiscales, contables o patronales anteriores a la fecha de inicio aquí establecida, salvo contratación expresa de un plan de regularización.</li>
          <li>Operaciones carentes de soporte documental real o comprobantes fiscales válidos conforme a la normatividad del SAT.</li>
        </ul>
      </div>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 5. Confidencialidad y Secreto Profesional</span><small>PRIVACIDAD</small></div>
        <p class="ct-p">SOLFICAD se obliga a guardar estricta confidencialidad y secreto profesional sobre la información financiera, fiscal, contable, bancaria, laboral y comercial de El Cliente, utilizándola única y exclusivamente para el cumplimiento de los servicios contratados y sin divulgarla a terceros salvo obligación legal o autorización expresa por escrito.</p>
        <p class="ct-p">Las credenciales de acceso fiscal (e.firma, CSD o contraseñas) proporcionadas para el cumplimiento operativo permanecerán bajo resguardo restringido y solo serán operadas por la dirección y equipo autorizado del despacho.</p>
      </div>

      <div class="ct-clause">
        <div class="s-bar"><span>Cláusula 6. Vigencia sin Plazos Forzosos y Entrega Ordenada</span><small>CIERRE</small></div>
        <p class="ct-p">El presente acuerdo tiene vigencia indefinida sin plazos forzosos. Cualquiera de las partes podrá darlo por terminado mediante aviso por escrito (correo electrónico o WhatsApp oficial) con al menos 15 días naturales de anticipación al cierre del mes en curso.</p>
        <p class="ct-p">Al concluir la relación profesional —y una vez liquidados los honorarios devengados hasta el último periodo trabajado—, SOLFICAD entregará de manera ordenada la carpeta digital de acuses, declaraciones presentadas y respaldos contables correspondientes al periodo administrado.</p>
      </div>

      <div class="ct-sign-intro">
        <p>Leída y comprendida la presente Carta de Servicios, ambas partes manifiestan su conformidad con los alcances, honorarios y compromisos aquí establecidos.</p>
        <div class="ct-place-row">
          <span><strong>Lugar:</strong> Guadalajara / Zapopan, Jalisco</span>
          <span><strong>Fecha:</strong> ${esc(fechaTexto)}</span>
        </div>
      </div>

      <div class="ct-sigs-3">
        <div class="ct-sig-box">
          <div class="ct-sig-space"></div>
          <div class="sl"></div>
          <strong>${esc(d.contacto || d.razonSocial || "EL CLIENTE")}</strong>
          <small>El Cliente / Representante Legal · Firma de aceptación</small>
        </div>
        <div class="ct-sig-box">
          <div class="sh">Luis Manuel Mercado</div>
          <div class="sl"></div>
          <strong>Luis Manuel Mercado</strong>
          <small>Dirección Contable y Fiscal · SOLFICAD</small>
        </div>
        <div class="ct-sig-box">
          <div class="sh">Emmanuel Mercado</div>
          <div class="sl"></div>
          <strong>Emmanuel Mercado</strong>
          <small>Socio Operativo · SOLFICAD</small>
        </div>
      </div>

      <div class="ct-stamp-row">
        <p class="ct-disclaimer">Nota: Esta Carta de Servicios es una plantilla operativa base pensada para PyMEs en Guadalajara y Zapopan. Para contratos corporativos de alto monto, licitaciones o cláusulas especiales de penalización/jurisdicción, se recomienda una revisión puntual con abogado mercantil.</p>
        <div class="s-stamp">
          <svg viewBox="0 0 110 110">
            <defs><path id="ctStampP" d="M 55, 55 m -40, 0 a 40,40 0 1,1 80,0 a 40,40 0 1,1 -80,0"/></defs>
            <circle cx="55" cy="55" r="51" fill="none" stroke="#102132" stroke-width="1.6"/>
            <circle cx="55" cy="55" r="47.5" fill="none" stroke="#102132" stroke-width="0.7" stroke-dasharray="2.5 2"/>
            <circle cx="55" cy="55" r="30" fill="none" stroke="#A68034" stroke-width="0.9"/>
            <text font-size="6.85" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" fill="#102132" letter-spacing="1.45"><textPath href="#ctStampP">SOLFICAD • DESDE 1988 • GDL Y ZAPOPAN •</textPath></text>
            <text x="55" y="57" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-weight="600" font-size="25" fill="#102132">S</text>
            <text x="55" y="70" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-weight="500" font-size="6.2" fill="#A68034" letter-spacing="0.8">38 AÑOS</text>
          </svg>
        </div>
      </div>

      <footer class="ct-page-ftr">
        <span>SOLFICAD · mercadonajare-web.github.io/solficad/</span>
        <span>Página 2 de 2 · 33 2620 7908 · solficad@gmail.com</span>
      </footer>
    </section>
  `;

  document.body.classList.remove("printing-precierre");
  const prevTitle = document.title;
  const safeName = String(d.razonSocial || "SOLFICAD")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  document.title = `Carta_Servicios_${safeName || "SOLFICAD"}`;
  document.body.classList.add("printing-contract");
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove("printing-contract");
    document.title = prevTitle;
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      if (!window.matchMedia || !window.matchMedia("print").matches) cleanup();
    }, 30000);
  }, 120);
}
