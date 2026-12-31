/* ==========================================================================
   SOLFICAD OS — Sincronización en Tiempo Real con Firebase Auth + Firestore
   (Carga dinámica del SDK v11.6.1 solo cuando existe firebaseConfig válido,
    para que la app de escritorio funcione 100% offline sin depender de CDN.)
   ========================================================================== */

const FIREBASE_VERSION = "11.6.1";
const SESSION_CLIENT_ID = `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let sdkPromise = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let unsubWorkspace = null;
let unsubLeads = null;
let unsubAuth = null;
let activeUser = null;
let cloudSaveTimer = null;

async function loadFirebaseSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
    ]).then(([appMod, authMod, fsMod]) => ({ appMod, authMod, fsMod }));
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

export async function initFirebaseCloud(config, callbacks = {}) {
  const { onUser, onWorkspaceUpdate, onWorkspaceMissing, onIncomingLead, onError } = callbacks;
  if (!config) return false;

  const { appMod, authMod, fsMod } = await loadFirebaseSdk();
  if (!appInstance) {
    appInstance = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(config);
  }
  authInstance = authMod.getAuth(appInstance);
  dbInstance = fsMod.getFirestore(appInstance);

  if (unsubAuth) { unsubAuth(); unsubAuth = null; }

  unsubAuth = authMod.onAuthStateChanged(authInstance, (user) => {
    detachListeners();
    activeUser = user || null;
    if (typeof onUser === "function") onUser(activeUser);
    if (!user) return;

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
        // Evitar eco de nuestras propias escrituras en esta pestaña
        if (data.clientId !== SESSION_CLIENT_ID && data.state && typeof onWorkspaceUpdate === "function") {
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

export async function saveWorkspaceToCloud(state) {
  if (!isCloudSignedIn()) return false;
  clearTimeout(cloudSaveTimer);
  try {
    const { fsMod } = await loadFirebaseSdk();
    const wsRef = fsMod.doc(dbInstance, "solficad_workspaces", "main");
    await fsMod.setDoc(
      wsRef,
      {
        state: JSON.parse(JSON.stringify(state)),
        clientId: SESSION_CLIENT_ID,
        updatedBy: activeUser?.email || "",
        updatedAt: fsMod.serverTimestamp()
      },
      { merge: true }
    );
    return true;
  } catch {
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
