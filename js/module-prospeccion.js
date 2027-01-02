/* ==========================================================================
   SOLFICAD OS v3.2 — Módulo de Prospección Ética y Bases Públicas
   (Importador CSV DENUE INEGI / SIEM / Google Maps · Pre-Prospección ·
    Guardia Anti-Spam Meta / WhatsApp · Lista No Contactar)
   ========================================================================== */

import { PRE_PROSPECT_STATUSES, PROSPECT_SCRIPTS } from "./store.js?v=321";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mxn = (n) => (Number(n) || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const normDigits = (p) => String(p || "").replace(/\D/g, "").slice(-10);
const hasValidPhone = (p) => normDigits(p).length >= 7;
const hasValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "").trim());
const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9áéíóúñ]/g, "");
const fmtLocalIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => fmtLocalIso(new Date());

function detectDelimiter(headerLine) {
  const counts = [
    { d: ",", c: (headerLine.match(/,/g) || []).length },
    { d: ";", c: (headerLine.match(/;/g) || []).length },
    { d: "\t", c: (headerLine.match(/\t/g) || []).length }
  ].sort((a, b) => b.c - a.c);
  return counts[0].c > 0 ? counts[0].d : ",";
}

// Parser RFC-4180 que respeta comillas y comas internas
function splitCsvLines(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') { cell += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

function suggestPlanByEstrato(estrato) {
  const e = String(estrato || "").toLowerCase();
  if (/11|15|20|30|31|50|51|100|101|250/.test(e)) {
    return { suggestedStage: "Etapa 03 · Dirección", suggestedIguala: 8500 };
  }
  if (/6\s*a\s*10|6-10|6|7|8|9|10/.test(e)) {
    return { suggestedStage: "Etapa 02 · Orden Integral", suggestedIguala: 5000 };
  }
  return { suggestedStage: "Etapa 01–02 · PyME", suggestedIguala: 2800 };
}

function findCol(headers, candidates) {
  for (const c of candidates) {
    const idx = headers.findIndex((h) => h === c || h.includes(c));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parsePublicCsv(rawText, sourceLabel = "DENUE INEGI") {
  const clean = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!clean) return [];
  const firstLine = clean.split(/\r?\n/)[0] || "";
  const delimiter = detectDelimiter(firstLine);
  const rows = splitCsvLines(clean, delimiter);
  if (!rows.length) return [];

  const headerNorm = rows[0].map((h) =>
    h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_]/g, "")
  );

  // Detectar si la primera fila trae encabezados tipo DENUE INEGI o genéricos
  const knownTokens = ["nom_estab", "raz_social", "nombre_act", "per_ocu", "empresa", "nombre", "giro", "telefono", "tel", "correoelec", "correo", "email", "municipio", "nomb_asent", "colonia"];
  const hasHeader = headerNorm.some((h) => knownTokens.some((t) => h.includes(t)));

  const startRow = hasHeader ? 1 : 0;
  const idxEmpresa = hasHeader ? findCol(headerNorm, ["nom_estab", "raz_social", "empresa", "nombre", "negocio"]) : 0;
  const idxGiro    = hasHeader ? findCol(headerNorm, ["nombre_act", "giro", "actividad", "sector"]) : 1;
  const idxEstrato = hasHeader ? findCol(headerNorm, ["per_ocu", "estrato", "empleados", "personal", "tamano"]) : -1;
  const idxMuni    = hasHeader ? findCol(headerNorm, ["municipio", "ciudad", "alcaldia"]) : -1;
  const idxCol     = hasHeader ? findCol(headerNorm, ["nomb_asent", "colonia", "asentamiento"]) : -1;
  const idxTel     = hasHeader ? findCol(headerNorm, ["telefono", "tel", "whatsapp", "celular"]) : 2;
  const idxCorreo  = hasHeader ? findCol(headerNorm, ["correoelec", "correo", "email"]) : 3;
  const idxWeb     = hasHeader ? findCol(headerNorm, ["www", "sitio", "web", "pagina"]) : -1;

  const out = [];
  for (let i = startRow; i < rows.length; i++) {
    const r = rows[i];
    const empresa = (idxEmpresa >= 0 ? r[idxEmpresa] : r[0]) || "";
    if (!empresa) continue;
    const giro = idxGiro >= 0 ? (r[idxGiro] || "") : "";
    const estrato = idxEstrato >= 0 ? (r[idxEstrato] || "") : "";
    const municipio = idxMuni >= 0 ? (r[idxMuni] || "Guadalajara") : "Guadalajara";
    const colonia = idxCol >= 0 ? (r[idxCol] || "") : "";
    const telefono = idxTel >= 0 ? (r[idxTel] || "") : "";
    const correo = idxCorreo >= 0 ? (r[idxCorreo] || "") : "";
    const web = idxWeb >= 0 ? (r[idxWeb] || "") : "";
    const plan = suggestPlanByEstrato(estrato);

    out.push({
      empresa: empresa.slice(0, 100),
      giro: giro.slice(0, 90),
      estrato: (estrato || "Por confirmar").slice(0, 30),
      municipio: (municipio || "Guadalajara").slice(0, 45),
      colonia: colonia.slice(0, 60),
      telefono: telefono.slice(0, 40),
      correo: correo.slice(0, 90),
      web: web.slice(0, 120),
      fuente: String(sourceLabel || "").slice(0, 40),
      status: "sin_revisar",
      suggestedStage: plan.suggestedStage,
      suggestedIguala: plan.suggestedIguala,
      notes: ""
    });
  }
  return out;
}

// Lector inteligente: soporta UTF-8 y fallback ISO-8859-1 (típico de descargas oficiales INEGI DENUE)
export function readCsvFileSmart(file) {
  return new Promise((resolve, reject) => {
    const r1 = new FileReader();
    r1.onerror = reject;
    r1.onload = () => {
      const text = String(r1.result || "");
      if (text.includes("\uFFFD")) {
        const r2 = new FileReader();
        r2.onerror = reject;
        r2.onload = () => resolve(String(r2.result || ""));
        r2.readAsText(file, "ISO-8859-1");
      } else {
        resolve(text);
      }
    };
    r1.readAsText(file, "UTF-8");
  });
}

function getSafetyToday(state) {
  const key = todayIso();
  const raw = (state.dailySafetyLog && state.dailySafetyLog[key]) || {};
  return {
    waCold: Number(raw.waCold) || 0,
    calls: Number(raw.calls) || 0,
    dms: Number(raw.dms) || 0,
    lastWaAt: Number(raw.lastWaAt) || 0
  };
}

function isOptedOut(state, item) {
  const phone = normDigits(item.telefono);
  const name = normName(item.empresa);
  return (state.doNotContact || []).some((d) =>
    (phone && normDigits(d.telefono) === phone) || (name && normName(d.empresa) === name)
  );
}

function isUncontactablePre(state, x) {
  return x.status !== "en_crm" && (
    x.status === "no_contactar" ||
    isOptedOut(state, x) ||
    (!hasValidPhone(x.telefono) && !hasValidEmail(x.correo))
  );
}

function sampleDenueCsv() {
  return [
    "nom_estab,nombre_act,per_ocu,municipio,nomb_asent,telefono,correoelec,www",
    '"Autopartes Tapatía S.A. de C.V.","Comercio al por mayor de partes y refacciones",11 a 30 personas,Guadalajara,Zona Industrial,3312349988,ventas@ejemplo-autopartes.mx,',
    '"Clínica Veterinaria Vallarta","Servicios veterinarios para mascotas",6 a 10 personas,Zapopan,Vallarta Universidad,3398765432,contacto@ejemplo-vet.mx,https://ejemplo-vet.mx'
  ].join("\n");
}

const MAX_LOCAL_PRE_PROSPECTS = 3500;

function importPreProspectsBatch(ctx, parsedRows, opts = {}) {
  const { state, store, persist, pushFeed, toast } = ctx;
  const onlyWithContact = Boolean(opts.onlyWithContact);
  state.preProspects = state.preProspects || [];
  let added = 0;
  let skippedDup = 0;
  let skippedOptOut = 0;
  let skippedNoContact = 0;
  let capped = 0;

  const hist = Array.isArray(state.contactedHistory) ? state.contactedHistory : [];
  const histPhones = hist.filter((k) => String(k).startsWith("p:")).map((k) => k.slice(2));
  const histNames = hist.filter((k) => String(k).startsWith("n:")).map((k) => k.slice(2));

  const existingPhones = new Set([
    ...state.preProspects.map((x) => normDigits(x.telefono)),
    ...state.prospects.map((x) => normDigits(x.telefono)),
    ...histPhones
  ].filter(Boolean));
  const existingNames = new Set([
    ...state.preProspects.map((x) => normName(x.empresa)),
    ...state.prospects.map((x) => normName(x.empresa)),
    ...histNames
  ].filter(Boolean));

  parsedRows.forEach((row) => {
    if (isOptedOut(state, row)) { skippedOptOut++; return; }
    if (onlyWithContact && !hasValidPhone(row.telefono) && !hasValidEmail(row.correo)) {
      skippedNoContact++;
      return;
    }
    const pKey = normDigits(row.telefono);
    const nKey = normName(row.empresa);
    if ((pKey && existingPhones.has(pKey)) || (nKey && existingNames.has(nKey))) {
      skippedDup++;
      return;
    }
    if (state.preProspects.length >= MAX_LOCAL_PRE_PROSPECTS) {
      capped++;
      return;
    }
    state.preProspects.unshift({
      id: store.uid("pre"),
      isExample: false,
      ...row
    });
    if (pKey) existingPhones.add(pKey);
    if (nKey) existingNames.add(nKey);
    added++;
  });

  if (added > 0) {
    const ncNote = skippedNoContact ? `, ${skippedNoContact} sin contacto` : "";
    const capNote = capped ? `, ${capped} omitidas por límite local (${MAX_LOCAL_PRE_PROSPECTS})` : "";
    pushFeed("crm", "📥 Base pública importada", `${added} empresa(s) agregadas a Pre-Prospección (${skippedDup} duplicadas, ${skippedOptOut} en No Contactar${ncNote}${capNote}).`, "");
    persist();
  }
  const extraMsg = state.preProspects.length > 900
    ? " · Todas guardadas en esta PC (la nube sincroniza el subconjunto contactable)."
    : "";
  toast(`Importadas: ${added} · Duplicadas omitidas: ${skippedDup}${skippedNoContact ? ` · Sin contacto: ${skippedNoContact}` : ""}${capped ? ` · Tope: ${capped}` : ""}${skippedOptOut ? ` · Bloqueadas: ${skippedOptOut}` : ""}${extraMsg}`);
  return { added, skippedDup, skippedOptOut, skippedNoContact, capped };
}

export function renderProspeccionView(ctx, uiState) {
  const { state, store, persist, toast, pushFeed, openSafeWaModal, openSafeMailModal, promotePreToCrm } = ctx;
  const safetyEl = document.getElementById("prospSafetyStrip");
  const mount = document.getElementById("prospeccionMount");
  if (!mount || !safetyEl) return;

  const limits = state.settings?.safetyLimits || { maxWaColdPerDay: 12, maxCallsPerDay: 15, maxDmPerDay: 10, cooldownSeconds: 90 };
  const sToday = getSafetyToday(state);
  const optOutCount = (state.doNotContact || []).length;
  const elapsedSec = sToday.lastWaAt ? Math.floor((Date.now() - sToday.lastWaAt) / 1000) : 9999;
  const waitLeft = Math.max(0, (Number(limits.cooldownSeconds) || 90) - elapsedSec);
  const waTone = sToday.waCold >= limits.maxWaColdPerDay ? "safety-limit" : sToday.waCold >= Math.floor(limits.maxWaColdPerDay * 0.75) ? "safety-warn" : "";

  safetyEl.innerHTML = `
    <div class="safety-card ${waTone}">
      <span>WA Frío hoy</span>
      <strong>${sToday.waCold} / ${limits.maxWaColdPerDay}</strong>
      <small>${waitLeft > 0 ? `Pausa sugerida: ${waitLeft}s` : "Ritmo seguro ✓"}</small>
    </div>
    <div class="safety-card">
      <span>Llamadas hoy</span>
      <strong>${sToday.calls} / ${limits.maxCallsPerDay}</strong>
      <small>Canal de menor riesgo</small>
    </div>
    <div class="safety-card">
      <span>DM Redes hoy</span>
      <strong>${sToday.dms} / ${limits.maxDmPerDay}</strong>
      <small>Manual 1 a 1 en IG / FB</small>
    </div>
    <div class="safety-card">
      <span>Lista No Contactar</span>
      <strong>${optOutCount}</strong>
      <small>Bloqueo permanente LFPDPPP</small>
    </div>
    <p class="safety-note">🛡️ <strong>Guardia Anti-Spam Meta:</strong> Contacto estrictamente manual 1 a 1, con mensajes variados y personalizados. Nunca se envían ráfagas automáticas ni se escribe a números bloqueados.</p>
  `;

  // Sub-tabs active state + mínimo privilegio para gestión de lotes/CSV
  const canManageBatches = ctx.canManagePreBatches !== false;
  const fuentesTabBtn = document.querySelector('[data-prosp-tab="fuentes"]');
  if (fuentesTabBtn) fuentesTabBtn.classList.toggle("is-hidden", !canManageBatches);
  if (!canManageBatches && uiState.tab === "fuentes") {
    uiState.tab = "pre";
  }
  document.querySelectorAll("[data-prosp-tab]").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-prosp-tab") === uiState.tab);
  });

  const preList = state.preProspects || [];

  if (uiState.tab === "fuentes") {
    mount.innerHTML = `
      <div class="source-grid">
        <article class="source-card" style="border-top-color:var(--agave);">
          <span class="status-live">OFICIAL · GRATUITO</span>
          <h3>DENUE — INEGI</h3>
          <p>Directorio oficial de empresas en México con nombre, giro, rango de empleados, colonia, teléfono y correo.</p>
          <ol class="source-steps">
            <li>Filtra <strong>Jalisco → Guadalajara / Zapopan</strong>.</li>
            <li>Elige tamaño <strong>6 a 10</strong> o <strong>11 a 30 personas</strong> (PyMEs con nómina).</li>
            <li>Pulsa <strong>Descargar → CSV</strong> y súbelo aquí abajo.</li>
          </ol>
          <a class="btn btn-sage btn-sm" href="https://www.inegi.org.mx/app/mapa/denue/" target="_blank" rel="noopener">Abrir DENUE INEGI ↗</a>
        </article>

        <article class="source-card" style="border-top-color:var(--ink);">
          <span class="status-live">CÁMARAS · JALISCO</span>
          <h3>SIEM — Secretaría de Economía</h3>
          <p>Empresas formales inscritas en cámaras empresariales (CANACO, CANACINTRA, etc.) en Jalisco.</p>
          <ol class="source-steps">
            <li>Filtra por estado <strong>Jalisco</strong> y sector de tu interés (transporte, comercio, servicios).</li>
            <li>Copia o exporta las empresas que cumplan perfil.</li>
            <li>Pégalas en el cuadro rápido para filtrar antes del CRM.</li>
          </ol>
          <a class="btn btn-ink btn-sm" href="https://siem.economia.gob.mx/" target="_blank" rel="noopener">Abrir SIEM ↗</a>
        </article>

        <article class="source-card" style="border-top-color:var(--brass);">
          <span class="status-fase2">COMPLEMENTO LOCAL</span>
          <h3>Google Maps GDL y Zapopan</h3>
          <p>Ideal para detectar negocios activos cerca de Zona Industrial, Av. Patria, Chapalita o Providencia.</p>
          <ol class="source-steps">
            <li>Busca <em>"refaccionaria Zapopan"</em> o <em>"agencia de carga Guadalajara"</em>.</li>
            <li>Verifica que tengan teléfono y reseñas recientes.</li>
            <li>Pega cada línea como <code>Empresa, Giro, Teléfono, Correo</code>.</li>
          </ol>
          <a class="btn btn-outline btn-sm" href="https://www.google.com/maps/search/empresas+Guadalajara+Jalisco" target="_blank" rel="noopener">Abrir Google Maps ↗</a>
        </article>
      </div>

      <div class="settings-grid">
        <div class="set-card">
          <h3>Importar Archivo CSV (DENUE / Excel)</h3>
          <p>Detecta automáticamente columnas oficiales de INEGI (<code>nom_estab</code>, <code>nombre_act</code>, <code>per_ocu</code>, <code>telefono</code>, <code>correoelec</code>) y corrige acentos <code>ISO-8859-1</code>. Omite duplicados y números en No Contactar.</p>
          <label class="vobo-check" style="font-size:0.76rem;"><input type="checkbox" id="prospOnlyWithContact" checked /><span>Omitir automáticamente empresas sin teléfono ni correo válido</span></label>
          <div class="btn-pair">
            <label class="btn btn-terra file-btn">Subir CSV / DENUE<input type="file" id="prospCsvInput" accept=".csv,.tsv,.txt" hidden /></label>
            <button type="button" class="btn btn-outline" id="prospDownloadSampleBtn">Descargar CSV Ejemplo</button>
          </div>
          <p class="toast-inline" id="prospImportFeedback"></p>
        </div>

        <div class="set-card">
          <h3>Pegado Rápido a Pre-Prospección</h3>
          <p>Pega filas CSV (con o sin encabezado) o una empresa por línea: <code>Empresa, Giro, Teléfono, Correo</code></p>
          <textarea id="prospQuickPaste" rows="5" placeholder="nom_estab,nombre_act,per_ocu,municipio,nomb_asent,telefono,correoelec&#10;Transportes Alfa,Autotransporte de carga,11 a 30 personas,Guadalajara,Zona Industrial,3311223344,admin@ejemplo.mx"></textarea>
          <button type="button" class="btn btn-ink" id="prospPasteImportBtn">Importar a Pre-Prospección</button>
        </div>
      </div>
    `;

    document.getElementById("prospDownloadSampleBtn").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\uFEFF" + sampleDenueCsv()], { type: "text/csv;charset=utf-8;" }));
      a.download = "Ejemplo_DENUE_Guadalajara_SOLFICAD.csv";
      a.click();
      toast("CSV de ejemplo descargado.");
    };

    document.getElementById("prospCsvInput").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await readCsvFileSmart(file);
        const rows = parsePublicCsv(text, file.name.toLowerCase().includes("siem") ? "SIEM Jalisco" : "DENUE INEGI");
        if (!rows.length) { toast("No se detectaron empresas en el archivo."); return; }
        const onlyWithContact = Boolean(document.getElementById("prospOnlyWithContact")?.checked);
        const res = importPreProspectsBatch(ctx, rows, { onlyWithContact });
        document.getElementById("prospImportFeedback").textContent = `✓ ${res.added} agregadas · ${res.skippedDup} duplicadas omitidas${res.skippedNoContact ? ` · ${res.skippedNoContact} sin contacto` : ""}.`;
        uiState.tab = "pre";
        renderProspeccionView(ctx, uiState);
      } catch {
        toast("Error al leer el archivo CSV.");
      } finally {
        e.target.value = "";
      }
    };

    document.getElementById("prospPasteImportBtn").onclick = () => {
      const raw = document.getElementById("prospQuickPaste").value.trim();
      if (!raw) { toast("Pega al menos una línea."); return; }
      const rows = parsePublicCsv(raw, raw.toLowerCase().includes("nom_estab") ? "DENUE INEGI" : "Base Pública");
      if (!rows.length) { toast("No se detectaron filas válidas."); return; }
      const onlyWithContact = Boolean(document.getElementById("prospOnlyWithContact")?.checked);
      importPreProspectsBatch(ctx, rows, { onlyWithContact });
      uiState.tab = "pre";
      renderProspeccionView(ctx, uiState);
    };
    return;
  }

  if (uiState.tab === "optout") {
    const list = state.doNotContact || [];
    mount.innerHTML = `
      <div class="set-card" style="margin-bottom:14px;">
        <h3>Agregar número o empresa a Lista No Contactar</h3>
        <p>Bloquea permanentemente cualquier empresa o teléfono que te pida no recibir mensajes (cumplimiento básico de privacidad).</p>
        <div class="form-row">
          <input type="text" id="optOutEmpresa" placeholder="Nombre de la empresa" />
          <input type="text" id="optOutTel" placeholder="Teléfono (10 dígitos)" />
        </div>
        <button type="button" class="btn btn-ghost-danger btn-sm" id="addOptOutBtn" style="width:fit-content;">🚫 Agregar a Lista Negra</button>
      </div>
      <div class="list-wrap">
        <table class="data-table">
          <thead><tr><th>Empresa</th><th>Teléfono</th><th>Fecha de bloqueo</th><th></th></tr></thead>
          <tbody>
            ${list.length ? list.map((d) => `
              <tr>
                <td><strong>${esc(d.empresa || "—")}</strong></td>
                <td class="mono-num">${esc(d.telefono || "—")}</td>
                <td class="mono-num">${esc(d.at || "")}</td>
                <td><button type="button" class="btn btn-outline btn-sm" data-rm-optout="${esc(d.id)}">Quitar</button></td>
              </tr>
            `).join("") : `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:24px;">Lista No Contactar vacía.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById("addOptOutBtn").onclick = () => {
      const emp = document.getElementById("optOutEmpresa").value.trim();
      const tel = document.getElementById("optOutTel").value.trim();
      if (!emp && !tel) { toast("Ingresa empresa o teléfono."); return; }
      state.doNotContact = state.doNotContact || [];
      state.doNotContact.unshift({ id: store.uid("dnc"), empresa: emp || "Sin nombre", telefono: tel, at: todayIso() });
      persist();
      renderProspeccionView(ctx, uiState);
      toast("Agregado a Lista No Contactar.");
    };
    mount.querySelectorAll("[data-rm-optout]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute("data-rm-optout");
        state.doNotContact = state.doNotContact.filter((x) => x.id !== id);
        persist();
        renderProspeccionView(ctx, uiState);
        toast("Registro retirado de la lista.");
      };
    });
    return;
  }

  // Tab principal: PRE-PROSPECCIÓN
  const uncontactableCount = preList.filter((x) => isUncontactablePre(state, x)).length;
  const municipios = ["Todos", ...Array.from(new Set(preList.map((x) => x.municipio).filter(Boolean)))];
  const q = (uiState.search || "").trim().toLowerCase();
  const filtered = preList.filter((x) => {
    const mM = uiState.municipio === "Todos" || x.municipio === uiState.municipio;
    const mS = uiState.status === "Todos" || x.status === uiState.status;
    const mQ = !q || [x.empresa, x.giro, x.colonia, x.telefono, x.correo, x.fuente].some((v) => String(v || "").toLowerCase().includes(q));
    return mM && mS && mQ;
  });
  const limit = Number(uiState.limit) || 100;
  const visible = filtered.slice(0, limit);
  const cloudBanner = state._cloudPreTrimmed
    ? `<div class="inbox-notice" style="margin-bottom:10px;"><span class="sync-dot sync-amber"></span><div><strong>Base grande guardada en esta PC (${preList.length} empresas)</strong><span>Por el límite de 1 MB de Firebase, la nube sincroniza las <strong>${state._cloudPreSynced || 0}</strong> más relevantes/contactables para evitar que se borren. Todo lo que pases a <strong>CRM Ventas</strong> se sincroniza al 100%. Usa <strong>🧹 Borrar sin contacto</strong> para compactar tu lista.</span></div></div>`
    : "";

  mount.innerHTML = `
    ${cloudBanner}
    <div class="filter-bar">
      <input type="search" id="preSearch" value="${esc(uiState.search || "")}" placeholder="Buscar empresa, giro, colonia o teléfono..." />
      <select id="preMuniFilter">
        ${municipios.map((m) => `<option ${uiState.municipio === m ? "selected" : ""}>${esc(m)}</option>`).join("")}
      </select>
      <select id="preStatusFilter">
        <option value="Todos">Todos los estados</option>
        ${PRE_PROSPECT_STATUSES.map((s) => `<option value="${s.id}" ${uiState.status === s.id ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
      </select>
      ${canManageBatches && uncontactableCount > 0 ? `<button type="button" class="btn btn-ghost-danger btn-sm" id="prePurgeNoContactBtn" title="Elimina empresas sin teléfono ni correo válido y bloqueadas en No Contactar">🧹 Borrar sin contacto (${uncontactableCount})</button>` : ""}
      ${canManageBatches && preList.length > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="preClearBatchBtn" style="color:#991B1B;border-color:rgba(153,27,27,0.35);" title="Vacía la lista actual de Pre-Prospección para cargar tu siguiente lote de 300 sin tocar tu CRM ni Lista Negra">🗑 Vaciar lote (${preList.length})</button>` : ""}
      ${canManageBatches ? `<button type="button" class="btn btn-outline btn-sm" id="preGoImportBtn">+ Importar CSV</button>` : ""}
    </div>

    <div class="list-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Empresa / Ubicación</th>
            <th>Giro / Fuente</th>
            <th>Tamaño &amp; Etapa sug.</th>
            <th>Contacto</th>
            <th>Estado</th>
            <th>Acciones seguras (1 a 1)</th>
          </tr>
        </thead>
        <tbody>
          ${visible.length ? visible.map((x) => {
            const stMeta = PRE_PROSPECT_STATUSES.find((s) => s.id === x.status) || PRE_PROSPECT_STATUSES[0];
            const blocked = x.status === "no_contactar" || isOptedOut(state, x);
            const telDigits = normDigits(x.telefono);
            return `
              <tr class="${blocked ? "row-done" : ""}">
                <td>
                  <strong>${esc(x.empresa)}</strong>
                  <br/><small style="color:var(--muted)">${esc([x.colonia, x.municipio].filter(Boolean).join(", ") || "ZMG")}</small>
                </td>
                <td>
                  <span>${esc(x.giro || "Por confirmar")}</span>
                  <br/><span class="orig-tag">${esc(x.fuente || "Pública")}</span>
                </td>
                <td>
                  <strong>${esc(x.estrato || "—")}</strong>
                  <br/><small style="color:var(--brass)">${esc(x.suggestedStage || "Etapa 02")} (${mxn(x.suggestedIguala || 5000)})</small>
                </td>
                <td style="font-size:0.74rem;">
                  <span class="mono-num">${esc(x.telefono || "Sin tel.")}</span>
                  ${x.correo ? `<br/><small style="color:var(--muted)">${esc(x.correo)}</small>` : ""}
                </td>
                <td><span class="exp-pill st-pre-${esc(blocked ? "no_contactar" : x.status)}">${esc(blocked ? "No contactar" : stMeta.label)}</span></td>
                <td>
                  <div class="prosp-acts">
                    ${!blocked && telDigits ? `<button type="button" class="btn btn-outline btn-sm" data-pre-call="${esc(x.id)}" title="Llamar">📞</button>` : ""}
                    ${!blocked && telDigits ? `<button type="button" class="btn btn-wa btn-sm" data-pre-wa="${esc(x.id)}" title="Enviar WhatsApp 1 a 1 con guardia">WA</button>` : ""}
                    ${!blocked && hasValidEmail(x.correo) ? `<button type="button" class="btn btn-outline btn-sm" data-pre-mail="${esc(x.id)}" title="Correo personalizado">✉</button>` : ""}
                    ${!blocked && x.status !== "en_crm" ? `<button type="button" class="btn btn-ink btn-sm" data-pre-crm="${esc(x.id)}" title="Subir a CRM Ventas">→ CRM</button>` : ""}
                    ${!blocked ? `<button type="button" class="btn btn-ghost-danger btn-sm" data-pre-block="${esc(x.id)}" title="Bloquear en Lista No Contactar">🚫</button>` : `<small style="color:var(--muted)">Bloqueado</small>`}
                  </div>
                </td>
              </tr>
            `;
          }).join("") : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:26px;">No hay empresas con ese filtro. Importa una base pública en la pestaña <strong>Bases Públicas &amp; CSV</strong>.</td></tr>`}
        </tbody>
      </table>
      ${filtered.length > visible.length ? `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:11px 14px;border-top:1px solid var(--rule);background:var(--sand);font-size:0.78rem;">
          <span>Mostrando <strong>${visible.length}</strong> de <strong>${filtered.length}</strong> empresas</span>
          <button type="button" class="btn btn-outline btn-sm" id="preLoadMoreBtn">Mostrar 100 más</button>
        </div>
      ` : ""}
    </div>
  `;

  document.getElementById("preSearch").oninput = (e) => { uiState.search = e.target.value; uiState.limit = 100; renderProspeccionView(ctx, uiState); };
  document.getElementById("preMuniFilter").onchange = (e) => { uiState.municipio = e.target.value; uiState.limit = 100; renderProspeccionView(ctx, uiState); };
  document.getElementById("preStatusFilter").onchange = (e) => { uiState.status = e.target.value; uiState.limit = 100; renderProspeccionView(ctx, uiState); };
  const loadMoreBtn = document.getElementById("preLoadMoreBtn");
  if (loadMoreBtn) {
    loadMoreBtn.onclick = () => {
      uiState.limit = (Number(uiState.limit) || 100) + 100;
      renderProspeccionView(ctx, uiState);
    };
  }
  const goImportBtn = document.getElementById("preGoImportBtn");
  if (goImportBtn) goImportBtn.onclick = () => { uiState.tab = "fuentes"; renderProspeccionView(ctx, uiState); };
  const clearBatchBtn = document.getElementById("preClearBatchBtn");
  if (clearBatchBtn) {
    clearBatchBtn.onclick = async () => {
      const current = state.preProspects || [];
      if (!current.length) return;
      if (!confirm(`¿Vaciar las ${current.length} empresas actuales de Pre-Prospección para subir tu siguiente lote?\n\n• CRM Ventas, Clientes 360°, Cotizaciones, Robots y Lista No Contactar quedan intactos.\n• Las empresas ya marcadas como Contactado, En CRM, Descartado o No Contactar se guardan en el historial anti-duplicados para no repetirlas en lotes futuros.`)) return;

      const archiveSet = new Set(Array.isArray(state.contactedHistory) ? state.contactedHistory : []);
      const keepStatuses = new Set(["contactado", "en_crm", "descartado", "no_contactar"]);
      let archived = 0;
      current.forEach((x) => {
        if (!keepStatuses.has(x.status)) return;
        let touched = false;
        if (hasValidPhone(x.telefono)) { archiveSet.add(`p:${normDigits(x.telefono)}`); touched = true; }
        const n = normName(x.empresa);
        if (n) { archiveSet.add(`n:${n}`); touched = true; }
        if (touched) archived++;
      });
      state.contactedHistory = Array.from(archiveSet).slice(-3000);
      state.preProspects = [];
      state._cloudPreTrimmed = false;
      state._cloudPreSynced = 0;
      state._cloudPreTotal = 0;
      uiState.search = "";
      uiState.municipio = "Todos";
      uiState.status = "Todos";
      uiState.limit = 100;

      pushFeed("system", "🗑 Lote de Pre-Prospección vaciado", `${current.length} registros retirados (${archived} guardados en historial anti-duplicados).`, "");
      persist();
      if (typeof ctx.flushCloud === "function") await ctx.flushCloud();
      renderProspeccionView(ctx, uiState);
      toast("Lote vaciado. Listo para subir tu siguiente archivo de 300 empresas.");
    };
  }
  const purgeBtn = document.getElementById("prePurgeNoContactBtn");
  if (purgeBtn) {
    purgeBtn.onclick = () => {
      const count = (state.preProspects || []).filter((x) => isUncontactablePre(state, x)).length;
      if (!count) return;
      if (!confirm(`¿Eliminar ${count} empresa(s) de Pre-Prospección que no tienen teléfono ni correo válido o están bloqueadas?\n\nTus prospectos ya pasados al CRM y tu Lista No Contactar permanente se conservan intactos.`)) return;
      state.preProspects = (state.preProspects || []).filter((x) => !isUncontactablePre(state, x));
      pushFeed("system", "🧹 Pre-Prospección depurada", `Se eliminaron ${count} empresa(s) sin datos de contacto o bloqueadas.`, "");
      persist();
      renderProspeccionView(ctx, uiState);
      toast(`${count} empresa(s) sin contacto eliminadas.`);
    };
  }

  mount.querySelectorAll("[data-pre-call]").forEach((btn) => {
    btn.onclick = () => {
      const item = preList.find((x) => x.id === btn.getAttribute("data-pre-call"));
      if (!item) return;
      const key = todayIso();
      state.dailySafetyLog = state.dailySafetyLog || {};
      state.dailySafetyLog[key] = { ...getSafetyToday(state), calls: getSafetyToday(state).calls + 1 };
      if (item.status !== "en_crm") item.status = "contactado";
      pushFeed("crm", "📞 Llamada de prospección", `${item.empresa} (${item.telefono})`, "");
      persist();
      window.open(`tel:+52${normDigits(item.telefono)}`, "_self");
      renderProspeccionView(ctx, uiState);
      toast(`Llamada registrada (${state.dailySafetyLog[key].calls}/${limits.maxCallsPerDay} hoy).`);
    };
  });

  mount.querySelectorAll("[data-pre-wa]").forEach((btn) => {
    btn.onclick = () => {
      const item = preList.find((x) => x.id === btn.getAttribute("data-pre-wa"));
      if (!item) return;
      openSafeWaModal(item);
    };
  });

  mount.querySelectorAll("[data-pre-mail]").forEach((btn) => {
    btn.onclick = () => {
      const item = preList.find((x) => x.id === btn.getAttribute("data-pre-mail"));
      if (!item || !hasValidEmail(item.correo)) return;
      if (typeof openSafeMailModal === "function") {
        openSafeMailModal(item);
        return;
      }
      const subj = `Pre-Cierre Fiscal Día 10 para ${item.empresa} — SOLFICAD`;
      const body = PROSPECT_SCRIPTS[0].build(item);
      if (item.status !== "en_crm") item.status = "contactado";
      persist();
      window.location.href = `mailto:${encodeURIComponent(item.correo)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
      renderProspeccionView(ctx, uiState);
    };
  });

  mount.querySelectorAll("[data-pre-crm]").forEach((btn) => {
    btn.onclick = () => {
      const item = preList.find((x) => x.id === btn.getAttribute("data-pre-crm"));
      if (!item) return;
      promotePreToCrm(item);
      renderProspeccionView(ctx, uiState);
    };
  });

  mount.querySelectorAll("[data-pre-block]").forEach((btn) => {
    btn.onclick = () => {
      const item = preList.find((x) => x.id === btn.getAttribute("data-pre-block"));
      if (!item || !confirm(`¿Bloquear permanentemente a "${item.empresa}" en Lista No Contactar?`)) return;
      item.status = "no_contactar";
      state.doNotContact = state.doNotContact || [];
      state.doNotContact.unshift({ id: store.uid("dnc"), empresa: item.empresa, telefono: item.telefono || "", at: todayIso() });
      pushFeed("system", "🚫 Bloqueo No Contactar", `${item.empresa} agregada a lista permanente.`, "");
      persist();
      renderProspeccionView(ctx, uiState);
      toast(`${item.empresa} bloqueada permanentemente.`);
    };
  });
}
