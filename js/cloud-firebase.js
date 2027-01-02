/* ==========================================================================
   SOLFICAD OS — Sincronización en Tiempo Real con Firebase Auth + Firestore
   (Carga dinámica del SDK v11.6.1 solo cuando existe firebaseConfig válido,
    para que la app de escritorio funcione 100% offline sin depender de CDN.)
   ========================================================================== */

const FIREBASE_VERSION = "11.6.1";
const APP_CHECK_SITE_KEY = "6LdwuVYuAAAAAKJxx4IWJuoQ4oF3lITK-5xm3SCD";
const SESSION_CLIENT_ID = `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const MAX_CLOUD_JSON_BYTES = 480000;

let sdkPromise = null;
let appInstance = null;
let appCheckInstance = null;
let authInstance = null;
let dbInstance = null;
let unsubWorkspace = null;
let unsubLeads = null;
let unsubAuth = null;
let activeUser = null;
let activeMemberProfile = null;
let cloudSaveTimer = null;
let saveErrorHandler = null;
let lastLocalSavedAtMs = 0;

function resolveDefaultProfile(email) {
  const norm = String(email || "").toLowerCase().trim();
  if (norm === "solficad@gmail.com") {
    return {
      email: norm,
      name: "Luis Manuel",
      fullName: "Luis Manuel Mercado Alcalá",
      role: "partner",
      title: "Dirección Contable y Fiscal"
    };
  }
  if (norm === "mercadonajare@gmail.com") {
    return {
      email: norm,
      name: "Emmanuel",
      fullName: "Emmanuel Mercado Najar",
      role: "owner",
      title: "Socio Operativo"
    };
  }
  if (norm === "solficad.gdl@gmail.com") {
    return {
      email: norm,
      name: "Mayra",
      fullName: "Mayra Alejandra Mercado Najar",
      role: "comercial",
      title: "Prospección y Atención Comercial"
    };
  }
  return { email: norm, name: "", fullName: "", role: "comercial", title: "Equipo SOLFICAD" };
}

async function loadFirebaseSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-check.js`).catch(() => null)
    ]).then(([appMod, authMod, fsMod, appCheckMod]) => ({ appMod, authMod, fsMod, appCheckMod }));
  }
  return sdkPromise;
}

function translateAuthError(err) {
  const code = String(err?.code || "");
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
    return "Correo o contraseña incorrectos.";
  }
  if (code.includes("unauthorized-domain")) {
    return "Dominio no autorizado en Firebase Authentication (agrega este dominio en Authorized domains).";
  }
  if (code.includes("network-request-failed")) {
    return "Sin conexión a internet. Puedes continuar en modo local.";
  }
  if (code.includes("too-many-requests")) {
    return "Demasiados intentos. Espera un minuto y vuelve a intentar.";
  }
  return `No se pudo iniciar sesión (${code || "error desconocido"}).`;
}

function detachListeners() {
  if (unsubWorkspace) { unsubWorkspace(); unsubWorkspace = null; }
  if (unsubLeads) { unsubLeads(); unsubLeads = null; }
}

export function isCloudSignedIn() {
  return Boolean(activeUser && dbInstance);
}

export function getCloudUserEmail() {
  return activeUser?.email || "";
}

export function getCloudUserProfile() {
  return activeMemberProfile;
}

export async function initFirebaseCloud(config, callbacks = {}) {
  const { onUser, onProfile, onWorkspaceUpdate, onWorkspaceMissing, onIncomingLead, onError, onSaveError } = callbacks;
  if (!config) return false;
  saveErrorHandler = typeof onSaveError === "function" ? onSaveError : null;

  const { appMod, authMod, fsMod, appCheckMod } = await loadFirebaseSdk();
  if (!appInstance) {
    appInstance = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(config);
  }
  if (
    !appCheckInstance &&
    appCheckMod &&
    APP_CHECK_SITE_KEY &&
    (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))
  ) {
    try {
      appCheckInstance = appCheckMod.initializeAppCheck(appInstance, {
        provider: new appCheckMod.ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      });
    } catch {}
  }
  authInstance = authMod.getAuth(appInstance);
  dbInstance = fsMod.getFirestore(appInstance);

  if (unsubAuth) { unsubAuth(); unsubAuth = null; }

  unsubAuth = authMod.onAuthStateChanged(authInstance, (user) => {
    detachListeners();
    activeUser = user || null;
    if (!user) {
      activeMemberProfile = null;
      if (typeof onProfile === "function") onProfile(null);
      if (typeof onUser === "function") onUser(null);
      return;
    }
    activeMemberProfile = resolveDefaultProfile(user.email || "");
    if (typeof onUser === "function") onUser(activeUser);

    // Leer nombre y rol reales desde solficad_members/{uid} sin bloquear el arranque
    fsMod.getDoc(fsMod.doc(dbInstance, "solficad_members", user.uid))
      .then((snap) => {
        if (!activeUser || activeUser.uid !== user.uid) return;
        if (snap.exists()) {
          const d = snap.data() || {};
          if (typeof d.name === "string" && d.name.trim()) {
            activeMemberProfile.name = d.name.trim().slice(0, 80);
          }
          if (typeof d.fullName === "string" && d.fullName.trim()) {
            activeMemberProfile.fullName = d.fullName.trim().slice(0, 120);
          }
          if (typeof d.role === "string" && d.role.trim()) {
            activeMemberProfile.role = d.role.trim().toLowerCase().slice(0, 40);
          }
        }
        if (typeof onProfile === "function") onProfile(activeMemberProfile);
      })
      .catch(() => {});

    // 1. Suscripción en vivo al workspace compartido "main"
    // La cola incoming_leads se inicia DESPUÉS del primer snapshot de workspace
    // para que state.processedLeadIds ya esté hidratado antes de evaluar leads.
    const wsRef = fsMod.doc(dbInstance, "solficad_workspaces", "main");
    let handledMissing = false;
    const startLeadsListener = () => {
      if (unsubLeads || !activeUser) return;
      const leadsQ = fsMod.query(
        fsMod.collection(dbInstance, "incoming_leads"),
        fsMod.where("processed", "==", false)
      );
      unsubLeads = fsMod.onSnapshot(
        leadsQ,
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type === "added" && typeof onIncomingLead === "function") {
              onIncomingLead({ id: change.doc.id, ...change.doc.data() });
            }
          });
        },
        () => {
          // Permisos reportados en listener principal
        }
      );
    };

    unsubWorkspace = fsMod.onSnapshot(
      wsRef,
      (snap) => {
        if (!snap.exists()) {
          if (!handledMissing && typeof onWorkspaceMissing === "function") {
            handledMissing = true;
            onWorkspaceMissing();
          }
          startLeadsListener();
          return;
        }
        const data = snap.data() || {};
        // Evitar eco propio o sobrescribir con un snapshot más antiguo (concurrencia)
        const remoteSavedAt = Number(data.state?._savedAtMs || 0);
        const isStale = Boolean(remoteSavedAt && lastLocalSavedAtMs && remoteSavedAt < lastLocalSavedAtMs);
        if (!isStale && data.clientId !== SESSION_CLIENT_ID && data.state && typeof onWorkspaceUpdate === "function") {
          onWorkspaceUpdate(data.state, data.updatedBy || "");
        }
        startLeadsListener();
      },
      (err) => {
        if (typeof onError === "function") {
          const msg = String(err?.code || "").includes("permission-denied")
            ? "Tu usuario aún no está autorizado en Firestore (falta crear el documento en solficad_members/{uid} con active: true)."
            : `Error de sincronización: ${err?.message || err}`;
          onError(msg, err);
        }
      }
    );
  });

  return true;
}

export async function signInPartner(email, password) {
  if (!authInstance) throw new Error("Firebase no está inicializado.");
  const { authMod } = await loadFirebaseSdk();
  try {
    const cred = await authMod.signInWithEmailAndPassword(authInstance, String(email).trim(), String(password));
    return cred.user;
  } catch (err) {
    throw new Error(translateAuthError(err));
  }
}

export async function signOutPartner() {
  detachListeners();
  activeUser = null;
  activeMemberProfile = null;
  if (!authInstance) return;
  const { authMod } = await loadFirebaseSdk();
  await authMod.signOut(authInstance);
}

export function scheduleWorkspaceSaveToCloud(state) {
  if (!isCloudSignedIn()) return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => {
    saveWorkspaceToCloud(state);
  }, 350);
}

function compactPreProspect(x) {
  const item = {
    id: x.id,
    empresa: String(x.empresa || "").slice(0, 100),
    giro: String(x.giro || "").slice(0, 90),
    estrato: String(x.estrato || "").slice(0, 30),
    municipio: String(x.municipio || "").slice(0, 45),
    status: x.status || "sin_revisar",
    suggestedStage: x.suggestedStage || "Etapa 02 · Orden Integral",
    suggestedIguala: Number(x.suggestedIguala) || 5000
  };
  const col = String(x.colonia || "").slice(0, 60);
  const tel = String(x.telefono || "").slice(0, 40);
  const mail = String(x.correo || "").slice(0, 90);
  const web = String(x.web || "").slice(0, 120);
  const fuente = String(x.fuente || "").slice(0, 40);
  const notes = String(x.notes || "").slice(0, 120);
  if (col) item.colonia = col;
  if (tel) item.telefono = tel;
  if (mail) item.correo = mail;
  if (web) item.web = web;
  if (fuente) item.fuente = fuente;
  if (notes) item.notes = notes;
  if (x.isExample) item.isExample = true;
  return item;
}

function prePriorityScore(x) {
  let score = 0;
  const telOk = String(x?.telefono || "").replace(/\D/g, "").slice(-10).length >= 7;
  const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x?.correo || "").trim());
  if (x?.status === "contactado" || x?.status === "validado") score += 4;
  if (x?.status === "en_crm") score += 3;
  if (telOk) score += 2;
  if (mailOk) score += 1;
  return score;
}

function utf8ByteLen(str) {
  return new TextEncoder().encode(str).length;
}

function prepareCloudState(rawState) {
  const clone = JSON.parse(JSON.stringify(rawState || {}));
  const nowMs = Date.now();
  const rawPre = Array.isArray(clone.preProspects) ? clone.preProspects : [];
  const totalCount = rawPre.length;
  const compacted = rawPre.map(compactPreProspect);
  clone.preProspects = compacted;
  clone._cloudPreTrimmed = false;
  clone._cloudPreSynced = compacted.length;
  clone._cloudPreTotal = totalCount;
  clone._savedAtMs = nowMs;

  if (utf8ByteLen(JSON.stringify(clone)) <= MAX_CLOUD_JSON_BYTES) {
    return { payload: clone, trimmed: false, syncedCount: compacted.length, totalCount, savedAtMs: nowMs };
  }

  // Ordenar priorizando empresas contactables / avanzadas antes de recortar para la nube
  const prioritized = [...compacted].sort((a, b) => prePriorityScore(b) - prePriorityScore(a));
  let lo = 0;
  let hi = prioritized.length;
  let best = 0;
  clone._cloudPreTrimmed = true;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    clone.preProspects = prioritized.slice(0, mid);
    clone._cloudPreSynced = mid;
    if (utf8ByteLen(JSON.stringify(clone)) <= MAX_CLOUD_JSON_BYTES) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  clone.preProspects = prioritized.slice(0, best);
  clone._cloudPreSynced = best;
  clone._cloudPreTotal = totalCount;
  clone._savedAtMs = nowMs;
  return { payload: clone, trimmed: true, syncedCount: best, totalCount, savedAtMs: nowMs };
}

export async function saveWorkspaceToCloud(state) {
  if (!isCloudSignedIn()) return false;
  clearTimeout(cloudSaveTimer);
  try {
    const { fsMod } = await loadFirebaseSdk();
    const { payload, trimmed, syncedCount, totalCount, savedAtMs } = prepareCloudState(state);
    lastLocalSavedAtMs = savedAtMs;
    const wsRef = fsMod.doc(dbInstance, "solficad_workspaces", "main");
    await fsMod.setDoc(
      wsRef,
      {
        state: payload,
        clientId: SESSION_CLIENT_ID,
        updatedBy: activeUser?.email || "",
        updatedAt: fsMod.serverTimestamp()
      },
      { merge: true }
    );
    state._cloudPreTrimmed = trimmed;
    state._cloudPreSynced = syncedCount;
    state._cloudPreTotal = totalCount;
    state._savedAtMs = savedAtMs;
    return true;
  } catch (err) {
    if (typeof saveErrorHandler === "function") {
      const msg = String(err?.message || "").includes("exceeds the maximum allowed size")
        ? "Tu base es muy grande para Firebase (límite 1 MB). Borra registros sin contacto o usa una lista más corta."
        : `No se pudo guardar en la nube (${err?.code || "error de red"}).`;
      saveErrorHandler(msg, err);
    }
    return false;
  }
}

export async function markLeadProcessed(leadId) {
  if (!isCloudSignedIn() || !leadId) return false;
  try {
    const { fsMod } = await loadFirebaseSdk();
    const leadRef = fsMod.doc(dbInstance, "incoming_leads", leadId);
    await fsMod.updateDoc(leadRef, {
      processed: true,
      processedAt: fsMod.serverTimestamp()
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteIncomingLead(leadId) {
  if (!isCloudSignedIn() || !leadId) return false;
  try {
    const { fsMod } = await loadFirebaseSdk();
    const leadRef = fsMod.doc(dbInstance, "incoming_leads", leadId);
    await fsMod.deleteDoc(leadRef);
    return true;
  } catch {
    return false;
  }
}

export async function purgeTestIncomingLeads() {
  if (!isCloudSignedIn()) return 0;
  try {
    const { fsMod } = await loadFirebaseSdk();
    const snap = await fsMod.getDocs(fsMod.collection(dbInstance, "incoming_leads"));
    const demoRegex = /^\[(ejemplo|prueba)/i;
    const targets = snap.docs.filter((d) => demoRegex.test(String(d.data()?.empresa || "")));
    await Promise.all(targets.map((d) => fsMod.deleteDoc(d.ref)));
    return targets.length;
  } catch {
    return 0;
  }
}
