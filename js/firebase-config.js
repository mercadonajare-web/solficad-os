/* ==========================================================================
   SOLFICAD OS — Configuración de Firebase (Nube Real PC ↔ Celular)
   Pega tu firebaseConfig desde Ajustes o incrusta EMBEDDED_FIREBASE_CONFIG aquí.
   ========================================================================== */

export const EMBEDDED_FIREBASE_CONFIG = {
  apiKey: "AIzaSyDNWr2agnM34wW-6PXqvXM5xUURfytgY80",
  authDomain: "solficad-os.firebaseapp.com",
  projectId: "solficad-os",
  storageBucket: "solficad-os.firebasestorage.app",
  messagingSenderId: "795255332175",
  appId: "1:795255332175:web:520cd988124059ac02b93a"
};

const CUSTOM_CFG_KEY = "solficad_os_firebase_config";

export function parseFirebaseSnippet(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) return null;

  // Intentar JSON directo primero
  try {
    const parsed = JSON.parse(txt);
    if (isValidConfig(parsed)) return pickKeys(parsed);
  } catch {}

  // Extraer claves desde el snippet JS oficial de Firebase Console
  const keys = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
  const cfg = {};
  for (const k of keys) {
    const re = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`);
    const m = txt.match(re);
    if (m && m[1]) cfg[k] = m[1].trim();
  }
  return isValidConfig(cfg) ? cfg : null;
}

function isValidConfig(obj) {
  return Boolean(
    obj &&
    typeof obj === "object" &&
    obj.apiKey &&
    obj.authDomain &&
    obj.projectId &&
    obj.appId
  );
}

function pickKeys(obj) {
  return {
    apiKey: String(obj.apiKey).trim(),
    authDomain: String(obj.authDomain).trim(),
    projectId: String(obj.projectId).trim(),
    storageBucket: obj.storageBucket ? String(obj.storageBucket).trim() : "",
    messagingSenderId: obj.messagingSenderId ? String(obj.messagingSenderId).trim() : "",
    appId: String(obj.appId).trim()
  };
}

export function getActiveFirebaseConfig() {
  if (isValidConfig(EMBEDDED_FIREBASE_CONFIG)) {
    return pickKeys(EMBEDDED_FIREBASE_CONFIG);
  }
  try {
    const raw = localStorage.getItem(CUSTOM_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidConfig(parsed)) return pickKeys(parsed);
    }
  } catch {}
  return null;
}

export function saveCustomFirebaseConfig(cfg) {
  if (!isValidConfig(cfg)) throw new Error("Configuración Firebase incompleta.");
  localStorage.setItem(CUSTOM_CFG_KEY, JSON.stringify(pickKeys(cfg)));
}

export function clearCustomFirebaseConfig() {
  localStorage.removeItem(CUSTOM_CFG_KEY);
}
