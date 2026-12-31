"use strict";

// ─── FIREBASE ───────────────────────────────────────────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, addDoc, serverTimestamp,
  query, where, onSnapshot, doc, updateDoc, setDoc, limit, getDocs, runTransaction, deleteField, writeBatch, getDoc,
  getDocsFromServer, Timestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut,
  setPersistence, browserLocalPersistence,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile,
  sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCoWvjIFFQOevNue6Aw8qDOhesL_QCcazw",
  authDomain: "tucadi.firebaseapp.com",
  projectId: "tucadi",
  storageBucket: "tucadi.firebasestorage.app",
  messagingSenderId: "557772719164",
  appId: "1:557772719164:web:ba42f7edc961f55205af39",
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();

// Guarda la sesión en el almacenamiento local del dispositivo para que, al
// cambiar de pestaña/app o reabrir el navegador, la persona siga con la
// sesión iniciada en lugar de tener que volver a autenticarse cada vez.
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.error("No se pudo establecer la persistencia de sesión:", err);
});

// ─── ADMINISTRADORES ────────────────────────────────────────────────────────────
// Estas cuentas ven la pestaña "Admin" y pueden aprobar/rechazar técnicos.
const ADMIN_EMAILS = ["ricardo.cruxx@gmail.com", "angelcastillongg@gmail.com"];
const isAdmin = (user) => !!user && ADMIN_EMAILS.includes((user.email || "").toLowerCase());

// ─── FASE ACTUAL: VALIDACIÓN, SIN COSTO ────────────────────────────────────────
const fmt = (n) => `$${Number(n).toLocaleString("es-MX")} MXN`;
// Escapa también las comillas: el resultado se usa dentro de atributos HTML (value="...", data-*="...").
const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => (s == null ? "" : String(s)).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
// Deja solo los 10 dígitos nacionales para wa.me (quita guiones, espacios y el prefijo 52 / 521).
const waPhone = (p) => String(p == null ? "" : p).replace(/\D/g, "").replace(/^521?(?=\d{10}$)/, "");

// Lo que el navegador no revisa solo: devuelve el mensaje de error, o "" si todo está bien.
function techFormError({ phone, services }) {
  if (phone !== undefined && !(/^[0-9+() .-]+$/.test(phone) && waPhone(phone).length === 10)) return "Escribe un teléfono de 10 dígitos, por ejemplo 662 123 4567.";
  if (services && services.length === 0) return "Selecciona al menos un servicio.";
  return "";
}

// Errores en palabras claras: nunca se muestra el texto técnico de Firebase.
const ERROR_REASONS = {
  "permission-denied": "Tu cuenta no tiene permiso para hacer esto. Cierra sesión, vuelve a entrar e intenta de nuevo.",
  "unavailable": "Parece que no hay conexión. Revisa tu internet e intenta de nuevo.",
  "not-found": "Ese registro ya no existe en TUCADI.",
  "resource-exhausted": "Hay mucha actividad en este momento. Intenta más tarde.",
};
const plainError = (what, err) => `${what} ${ERROR_REASONS[err?.code] || "Intenta de nuevo en un momento."}`;

// ─── CATEGORY ICONS ─────────────────────────────────────────────────────────────
const ICON_AC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="7" rx="2"/><path d="M6 13v2M10 13v3M14 13v2M18 13v3"/><circle cx="18.5" cy="9.5" r="1"/></svg>`;
const ICON_WRENCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.8 2.8-2.6-2.6 2.8-2.8z"/></svg>`;
const ICON_BOLT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/></svg>`;
const ICON_SPARK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.8 5.8l2.6 2.6M15.6 15.6l2.6 2.6M18.2 5.8l-2.6 2.6M8.4 15.6l-2.6 2.6"/></svg>`;
const ICON_KEY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M17 17l2-2M14 14l2-2"/></svg>`;
const ICON_ROLLER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="11" height="6" rx="1.5"/><path d="M8.5 11v4M6.5 15h4v5h-4z"/></svg>`;
const ICON_PIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
const ICON_CHAT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4.1A8 8 0 1 1 20 11.5z"/></svg>`;
const ICON_STAR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.5 9.7l5.9-.8z"/></svg>`;

const CATEGORIES = [
  { icon: ICON_AC, label: "Aire acondicionado", active: true },
  { icon: ICON_WRENCH, label: "Plomería" },
  { icon: ICON_BOLT, label: "Electricidad" },
  { icon: ICON_SPARK, label: "Limpieza" },
  { icon: ICON_KEY, label: "Cerrajería" },
  { icon: ICON_ROLLER, label: "Pintura" },
];

const SERVICE_OPTS = ["Instalación", "Reparación", "Mantenimiento"];
const ZONE_OPTS = [
  { key: "centro-pitic", label: "Centro / Pitic", sub: "Centro, Pitic, Constitución, Modelo, San Benito" },
  { key: "norte-bugambilias", label: "Norte / Bugambilias / Lomas de Hermosillo", sub: "Bugambilias, Lomas de Hermosillo, Las Minitas, Fuentes del Mezquital" },
  { key: "poniente-kino", label: "Poniente / Kino / Las Quintas", sub: "Kino, Las Quintas, Los Arcos, Valle Verde" },
  { key: "sur-villaseris", label: "Sur / Villa de Seris / Los Olivos", sub: "Villa de Seris, Los Olivos, Las Palmas del Sur, Altares" },
  { key: "oriente-villadelreal", label: "Oriente / Villa del Real / Perisur", sub: "Villa del Real, Perisur, Las Colonitas, El Sahuaro" },
  { key: "sureste-realdelsol", label: "Sureste / Real del Sol / Los Encinos", sub: "Real del Sol, Los Encinos, Real de Bugambilias, Balderrama" },
  { key: "norponiente-solidaridad", label: "Norponiente / Solidaridad / Palo Verde", sub: "Solidaridad, Palo Verde, Puerta Real, Fuentes de Anza" },
  { key: "noreste-countryclub", label: "Noreste / Country Club / Las Palmas", sub: "Country Club, Las Palmas, Nuevo Hermosillo, San Ángel" },
  { key: "universidad-cincodemayo", label: "Universidad / Cinco de Mayo / Reforma", sub: "Cinco de Mayo, Reforma, Centenario, Las Águilas" },
  { key: "periferico", label: "Periférico / colonias periféricas", sub: "Fraccionamientos y ejidos de reciente crecimiento en los márgenes de la ciudad" },
];
const EXP_OPTS = ["1 año", "2–3 años", "4–6 años", "7–10 años", "Más de 10 años"];

const AVATAR_PALETTE = ["#1e3a5f", "#2d6a4f", "#7b3f00", "#4a1942", "#0f2540", "#8a3324"];
function colorForName(name) {
  let hash = 0;
  for (let i = 0; i < (name || "").length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

// Convierte un documento real de Firestore (técnico aprobado) al formato que
// usan las vistas públicas (tarjeta, perfil, solicitar). Los técnicos reales
// no tienen aún calificación ni trabajos con precio fijo — se muestran como
// "Nuevo en TUCADI" y permiten solicitar cotización directa.
function mapFirestoreTechToDisplayTech(id, d) {
  const reviewCount = d.reviewCount || 0;
  return {
    id,
    name: d.name || "Técnico",
    business: d.business || "",
    rating: reviewCount > 0 ? Math.round((d.ratingAvg || 0) * 10) / 10 : null,
    reviewCount,
    experienceYears: null,
    experienceLabel: d.experience || "",
    services: d.services || [],
    zone: (d.zones && d.zones[0]) || "",
    zones: d.zones || [],
    description: d.description || "",
    phone: d.phone || "", // solo en fichas que aún no pasan por "Abrir directorio"
    avatar: initialsOf(d.name),
    avatarColor: colorForName(d.name || ""),
    jobs: [],
    isReal: true,
    isPublic: d.publico === true,
  };
}

function allTechnicians() {
  return [...S.activeTechs];
}

const WA_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>`;
const GOOGLE_SVG = `<svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84c-.21 1.13-.84 2.09-1.79 2.73v2.27h2.9c1.7-1.56 2.68-3.87 2.68-6.64z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.27c-.81.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.96v2.34C2.44 15.98 5.48 18 9 18z"/><path fill="#FBBC05" d="M3.95 10.69A5.4 5.4 0 013.68 9c0-.59.1-1.16.27-1.69V4.97H.96A9 9 0 000 9c0 1.45.35 2.83.96 4.03l2.99-2.34z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.97l2.99 2.34C4.66 5.17 6.65 3.58 9 3.58z"/></svg>`;
const BELL_SVG = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
const MENU_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`;
const CLOSE_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const PENCIL_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>`;
const KEBAB_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>`;

// Motivos fijos y predeterminados para reportar a un técnico. No se permite
// texto libre a propósito, para mantener los reportes simples de revisar.
const REPORT_REASONS = [
  "Comportamiento inadecuado",
  "Respuesta grosera o falta de respeto",
  "Lenguaje subido de tono",
  "No se presentó a la cita acordada",
  "Cobró de más o no cumplió lo acordado",
  "Información falsa en su perfil",
  "Otro motivo",
];

function buildWaLink(tech, phone, job, description) {
  const lines = [`Hola ${tech.name.split(" ")[0]}, te contacto desde TUCADI.`];
  if (job) lines.push(`Me interesa: ${job.name} (referencia ${fmt(job.price)}).`);
  if (description && description.trim()) lines.push(`Lo que está pasando: ${description.trim()}`);
  lines.push("¿Podrías darme más información y una cotización?");
  const text = encodeURIComponent(lines.join(" "));
  return `https://wa.me/52${waPhone(phone)}?text=${text}`;
}

// ─── GLOBAL STATE ────────────────────────────────────────────────────────────────
const S = {
  page: "home",
  eid: null,
  list: { search: "", svc: "", zone: "", rating: "", open: false },
  directory: { loading: true, error: false },
  request: { selectedJob: null, description: "" },
  // Teléfono del técnico al que se le está solicitando; solo se lee con cuenta.
  contact: { techId: null, phone: "", loading: false, error: false },
  profile: { selJob: null },
  signup: { done: false, tab: "editar" },
  auth: { user: null, loading: true, signingIn: false, error: "", menuOpen: false, mode: "signin", emailBusy: false, reason: "", returnTo: null, backTo: null, draft: {} },
  admin: { tab: "solicitudes", requests: [], rejectingId: null, deletingId: null, reports: [], contacts: {}, privateReviews: [], publishing: false, error: false, backup: { busy: false, missing: null, message: "" } },
  myTech: { doc: null, loading: true, error: false, contactPhone: null, notifications: [], saving: false, saved: false, editSection: null, confirmingDelete: false },
  activeTechs: [],
  profileReviews: { techId: null, list: [], loading: false, error: false },
  reviewForm: { openRequestId: null, submitting: false, rating: 0, comment: "" },
  shown: {}, // cuántos elementos se ven en cada lista larga
  // Id de la solicitud que llega en el enlace "?resena=..." que manda el técnico.
  reviewLink: new URLSearchParams(location.search).get("resena"),
  finish: { confirmingId: null, busy: false },
  myRequests: { list: [], loading: true, error: false },
  report: { open: false, techId: null, techName: null, selectedReasons: [], submitting: false, menuOpenForId: null },
  ui: { mobileMenuOpen: false },
};

let unsubAdminRequests = null;
let unsubAdminReports = null;
let unsubAdminContacts = null;
let unsubMyTech = null;
let unsubMyContact = null;
let unsubMyNotifications = null;
let unsubMyNotificationsByPhone = null;
let unsubActiveTechs = null;
let unsubMyRequests = null;

function clearRealtimeListeners() {
  if (unsubAdminRequests) { unsubAdminRequests(); unsubAdminRequests = null; }
  if (unsubAdminReports) { unsubAdminReports(); unsubAdminReports = null; }
  if (unsubAdminContacts) { unsubAdminContacts(); unsubAdminContacts = null; }
  if (unsubMyTech) { unsubMyTech(); unsubMyTech = null; }
  if (unsubMyContact) { unsubMyContact(); unsubMyContact = null; }
  if (unsubMyNotifications) { unsubMyNotifications(); unsubMyNotifications = null; }
  if (unsubMyNotificationsByPhone) { unsubMyNotificationsByPhone(); unsubMyNotificationsByPhone = null; }
  if (unsubActiveTechs) { unsubActiveTechs(); unsubActiveTechs = null; }
  if (unsubMyRequests) { unsubMyRequests(); unsubMyRequests = null; }
  S.admin.requests = [];
  S.admin.reports = [];
  S.admin.contacts = {};
  S.admin.privateReviews = [];
  S.admin.error = false;
  S.admin.backup = { busy: false, missing: null, message: "" };
  S.contact = { techId: null, phone: "", loading: false, error: false };
  S.finish = { confirmingId: null, busy: false };
  S.myTech = { doc: null, loading: true, error: false, contactPhone: null, notifications: [], saving: false, saved: false, editSection: null, confirmingDelete: false };
  S.myRequests = { list: [], loading: true, error: false };
  S.report = { open: false, techId: null, techName: null, selectedReasons: [], submitting: false, menuOpenForId: null };
}

// Ver técnicos, perfiles y reseñas no pide cuenta; estas páginas sí.
const LOGIN_REASONS = {
  signup: "Inicia sesión o crea tu cuenta para registrarte como técnico.",
  myservices: "Inicia sesión para ver tus servicios y dejar reseñas.",
  admin: "Inicia sesión con tu cuenta de administrador.",
};

function askLogin(reason, returnTo) {
  S.auth.reason = reason;
  S.auth.returnTo = returnTo;
  S.auth.backTo = S.page === "login" ? S.auth.backTo : S.page;
  S.auth.error = "";
  S.auth.signingIn = false;
  S.auth.emailBusy = false;
  S.report.menuOpenForId = null;
  S.ui.mobileMenuOpen = false;
  S.page = "login";
  renderApp();
  window.scrollTo({ top: 0 });
}

function nav(target, id) {
  if (!S.auth.user && LOGIN_REASONS[target]) {
    askLogin(LOGIN_REASONS[target], target);
    return;
  }
  if (id !== undefined && id !== null) S.eid = id;
  if (target === "eval") {
    S.request = { selectedJob: null, description: "" };
    loadContact(S.eid);
  }
  if (target === "profile") {
    S.profile.selJob = null;
    if (id) fetchProfileReviews(id);
  }
  if (target === "signup") { S.signup.tab = "editar"; S.myTech.saved = false; S.myTech.editSection = null; }
  if (target === "myservices") { openReviewForm(null); S.finish.confirmingId = null; }
  if (target === "admin") S.admin.rejectingId = null;
  S.report.menuOpenForId = null;
  S.ui.mobileMenuOpen = false;
  S.shown = {};
  S.page = target;
  renderApp();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ─── CONTACTO DEL TÉCNICO ────────────────────────────────────────────────────────
// El teléfono vive en "contactos_tecnicos", aparte de la ficha pública, y las reglas
// solo lo entregan a quien inició sesión. Se carga al abrir la solicitud para que el
// toque en el botón pueda abrir WhatsApp de inmediato (Safari bloquea si se espera).
async function loadContact(techId) {
  if (!S.auth.user || !techId) return;
  S.contact = { techId, phone: "", loading: true, error: false };
  let phone = "";
  try {
    const snap = await getDoc(doc(db, "contactos_tecnicos", techId));
    if (snap.exists()) phone = snap.data().phone || "";
  } catch (err) {
    console.error("Error leyendo contacto del técnico:", err);
  }
  if (S.contact.techId !== techId) return;
  if (!phone) phone = allTechnicians().find(t => t.id === techId)?.phone || "";
  S.contact = { techId, phone, loading: false, error: !phone };
  renderData();
}

// ─── RESEÑAS ─────────────────────────────────────────────────────────────────────
// Las reseñas las ve cualquiera: solo se publica el primer nombre y una inicial.
function publicName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Cliente";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

// Abre el servicio del enlace "?resena=..." cuando ya se cargaron las solicitudes:
// primero la confirmación del cliente, si falta, y luego la reseña.
function openReviewLink() {
  const r = S.myRequests.list.find(x => x.id === S.reviewLink);
  if (r && r.status === "completado" && !r.reviewed) openReviewForm(r.id);
  else if (r && r.status !== "completado" && !r.clientDoneAt) S.finish.confirmingId = r.id;
  if (r) clearReviewLink();
}

function openReviewForm(requestId) {
  S.reviewForm = { openRequestId: requestId, submitting: false, rating: 0, comment: "" };
}

function clearReviewLink() {
  if (!S.reviewLink) return;
  S.reviewLink = null;
  history.replaceState(null, "", location.pathname);
}

function buildReviewLink(n) {
  const first = (n.clientName || "").trim().split(/\s+/)[0];
  const ask = n.status === "completado" ? "¿Me ayudas con una reseña de mi trabajo en TUCADI?" : "¿Me ayudas a confirmar en TUCADI que el trabajo quedó terminado y a dejar tu reseña?";
  const text = `Hola${first ? " " + first : ""}, gracias por tu confianza. ${ask} Entra aquí con la misma cuenta con la que me contactaste: ${location.origin}/?resena=${n.id}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

async function fetchProfileReviews(techId) {
  S.profileReviews = { techId, list: [], loading: true, error: false };
  renderApp();
  try {
    const filters = [where("technicianId", "==", techId)];
    if (!S.auth.user) filters.push(where("publico", "==", true));
    const snap = await getDocs(query(collection(db, "resenas"), ...filters));
    const list = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => jsDateMillis(b.createdAt) - jsDateMillis(a.createdAt));
    if (S.profileReviews.techId === techId) {
      S.profileReviews = { techId, list, loading: false, error: false };
      renderApp();
    }
  } catch (err) {
    console.error("Error leyendo reseñas:", err);
    if (S.profileReviews.techId !== techId) return;
    S.profileReviews = { techId, list: [], loading: false, error: true };
    renderApp();
  }
}

// El trabajo queda terminado solo cuando técnico y cliente lo confirman. "mine" es
// el campo de quien confirma; la segunda confirmación cambia el estado. Va en una
// transacción por si los dos confirman al mismo tiempo.
async function finishService(requestId, mine) {
  const other = mine === "clientDoneAt" ? "techDoneAt" : "clientDoneAt";
  S.finish.busy = true;
  renderApp();
  try {
    const ref = doc(db, "solicitudes_clientes", requestId);
    const finished = await runTransaction(db, async (tx) => {
      const data = (await tx.get(ref)).data();
      const both = !!data[other];
      tx.update(ref, {
        [mine]: serverTimestamp(),
        ...(both ? { status: "completado", completedAt: serverTimestamp() } : {}),
      });
      return both;
    });
    if (finished && mine === "clientDoneAt") openReviewForm(requestId);
  } catch (err) {
    console.error("Error marcando servicio como terminado:", err);
    alert(plainError("No se pudo marcar como terminado.", err));
  }
  S.finish = { confirmingId: null, busy: false };
  renderApp();
}

async function submitReview(techId, requestId, rating, comment) {
  const user = auth.currentUser;
  if (!user) return;
  Object.assign(S.reviewForm, { submitting: true, rating, comment }); // si falla, no se pierde lo escrito
  renderApp();
  try {
    // Todo o nada: la reseña, la marca en la solicitud y el promedio del técnico
    // se guardan juntos. La reseña usa el id de la solicitud, así que solo puede
    // existir una por servicio, y las reglas de Firestore lo verifican.
    const reviewRef = doc(db, "resenas", requestId);
    const requestRef = doc(db, "solicitudes_clientes", requestId);
    const techRef = doc(db, "tecnicos", techId);
    await runTransaction(db, async (tx) => {
      const techSnap = await tx.get(techRef);
      if (!techSnap.exists()) throw Object.assign(new Error("técnico eliminado"), { code: "not-found" });
      const prevCount = techSnap.data().reviewCount || 0;
      const prevAvg = techSnap.data().ratingAvg || 0;
      const newCount = prevCount + 1;
      tx.set(reviewRef, {
        technicianId: techId,
        requestId,
        rating,
        comment: comment || "",
        clientName: publicName(user.displayName),
        clientUid: user.uid,
        publico: true,
        createdAt: serverTimestamp(),
      });
      tx.update(requestRef, { reviewed: true });
      tx.update(techRef, {
        reviewCount: newCount,
        ratingAvg: (prevAvg * prevCount + rating) / newCount,
        lastReviewId: requestId,
      });
    });
    openReviewForm(null);
    renderApp();
  } catch (err) {
    console.error("Error guardando reseña:", err);
    alert(plainError("No se pudo guardar tu reseña.", err));
    S.reviewForm.submitting = false;
    renderApp();
  }
}

// ─── AUTH ────────────────────────────────────────────────────────────────────────
async function doGoogleSignIn() {
  S.auth.signingIn = true;
  S.auth.error = "";
  renderApp();
  try {
    await signInWithPopup(auth, googleProvider);
    // onAuthStateChanged se encarga de actualizar S.auth.user y re-renderizar
  } catch (err) {
    console.error("Error de inicio de sesión con Google:", err);
    S.auth.signingIn = false;
    // Cerrar la ventana de Google no es un error.
    const closed = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(err.code);
    S.auth.error = closed ? "" : translateAuthError(err.code);
    renderApp();
  }
}

async function doSignOut() {
  await signOut(auth);
}

function translateAuthError(code) {
  const map = {
    "auth/email-already-in-use": "Ese correo ya tiene una cuenta. Intenta iniciar sesión.",
    "auth/invalid-email": "El correo no es válido.",
    "auth/missing-password": "Escribe una contraseña.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/wrong-password": "Contraseña incorrecta.",
    "auth/invalid-credential": "Correo o contraseña incorrectos.",
    "auth/user-not-found": "No encontramos una cuenta con ese correo.",
    "auth/network-request-failed": "Parece que no hay conexión. Revisa tu internet e intenta de nuevo.",
    "auth/popup-blocked": "Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes o entra con tu correo.",
    "auth/too-many-requests": "Demasiados intentos. Espera un momento e intenta de nuevo.",
  };
  return map[code] || "No se pudo completar la acción. Intenta de nuevo.";
}

async function doEmailAuthSubmit(mode, { name, email, password }) {
  S.auth.emailBusy = true;
  S.auth.error = "";
  renderApp();
  try {
    if (mode === "signup") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(cred.user, { displayName: name });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    // onAuthStateChanged se encarga de actualizar S.auth.user y re-renderizar
  } catch (err) {
    console.error("Error de autenticación con correo:", err);
    S.auth.emailBusy = false;
    S.auth.error = translateAuthError(err.code);
    renderApp();
  }
}

async function doPasswordReset(email) {
  if (!email) {
    S.auth.error = "Escribe tu correo arriba para poder enviarte el enlace de recuperación.";
    renderApp();
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    S.auth.error = "";
    alert("Te enviamos un correo para restablecer tu contraseña.");
  } catch (err) {
    console.error("Error enviando correo de recuperación:", err);
    S.auth.error = translateAuthError(err.code);
    renderApp();
  }
}

// ─── REPORTAR TÉCNICO ────────────────────────────────────────────────────────────
function closeReportModal() {
  S.report = { open: false, techId: null, techName: null, selectedReasons: [], submitting: false, menuOpenForId: null };
  renderApp();
}

async function submitReport() {
  if (!S.report.techId || S.report.selectedReasons.length === 0) return;
  const user = auth.currentUser;
  if (!user) { closeReportModal(); askLogin("Inicia sesión para enviar tu reporte.", "profile"); return; }
  S.report.submitting = true;
  renderApp();
  try {
    // Un reporte por persona y técnico: el segundo lo rechazan las reglas.
    await setDoc(doc(db, "reportes_tecnicos", `${user.uid}_${S.report.techId}`), {
      technicianId: S.report.techId,
      technicianName: S.report.techName || "",
      reasons: [...S.report.selectedReasons],
      reporterUid: user.uid,
      reporterEmail: user.email || "",
      reporterName: user.displayName || "",
      status: "pendiente",
      createdAt: serverTimestamp(),
    });
    closeReportModal();
    alert("Gracias, recibimos tu reporte. El equipo de TUCADI lo revisará.");
  } catch (err) {
    console.error("Error enviando reporte:", err);
    S.report.submitting = false;
    renderApp();
    alert(err.code === "permission-denied" ? "No se pudo enviar. Si ya habías reportado a este técnico, tu primer reporte sigue en revisión." : plainError("No se pudo enviar el reporte.", err));
  }
}

// ─── ABRIR DIRECTORIO (solo administradores) ─────────────────────────────────────
// Las fichas y reseñas anteriores guardan teléfonos, correos y nombres completos.
// Quien no tiene cuenta solo recibe documentos con "publico: true"; esto pasa el
// teléfono a "contactos_tecnicos", borra lo privado y marca cada documento.
function publishTech(batch, id, phone, extra) {
  if (phone) batch.set(doc(db, "contactos_tecnicos", id), { phone });
  batch.update(doc(db, "tecnicos", id), {
    ...extra,
    publico: true,
    phone: deleteField(),
    submittedByEmail: deleteField(),
  });
}

async function loadPrivateReviews() {
  try {
    const snap = await getDocs(collection(db, "resenas"));
    S.admin.privateReviews = snap.docs
      .filter(d => d.data().publico !== true)
      .map(d => ({ id: d.id, clientName: d.data().clientName }));
    renderApp();
  } catch (err) {
    console.error("Error buscando reseñas sin publicar:", err);
  }
}

async function openDirectory() {
  if (S.admin.publishing) return;
  S.admin.publishing = true;
  renderApp();
  try {
    await Promise.all([
      ...S.activeTechs.filter(t => !t.isPublic).map(t => {
        const batch = writeBatch(db);
        publishTech(batch, t.id, t.phone);
        return batch.commit();
      }),
      ...S.admin.privateReviews.map(r => updateDoc(doc(db, "resenas", r.id), {
        publico: true,
        clientName: publicName(r.clientName),
        clientEmail: deleteField(),
      })),
    ]);
  } catch (err) {
    console.error("Error abriendo el directorio:", err);
    alert(plainError("No se pudo abrir todo el directorio.", err));
  }
  S.admin.publishing = false;
  await loadPrivateReviews();
  renderApp();
}

// Borra la ficha y, si ya está separado, también su teléfono.
function deleteTech(id, hasContact) {
  const batch = writeBatch(db);
  if (hasContact) batch.delete(doc(db, "contactos_tecnicos", id));
  batch.delete(doc(db, "tecnicos", id));
  return batch.commit();
}

// ─── RESPALDO (solo administradores) ─────────────────────────────────────────────
const BACKUP_NAMES = {
  tecnicos: "técnicos", contactos_tecnicos: "teléfonos", solicitudes_clientes: "solicitudes",
  resenas: "reseñas", reportes_tecnicos: "reportes",
};

// Directo del servidor: sin conexión debe fallar, no guardar una copia incompleta.
async function readAllData() {
  const names = Object.keys(BACKUP_NAMES);
  const snaps = await Promise.all(names.map(n => getDocsFromServer(collection(db, n))));
  return Object.fromEntries(names.map((n, i) => [n, Object.fromEntries(snaps[i].docs.map(d => [d.id, d.data()]))]));
}

function backupSummary(items) {
  return Object.entries(BACKUP_NAMES)
    .map(([name, label]) => [items.filter(x => x.name === name).length, label])
    .filter(([count]) => count > 0).map(([count, label]) => `${label} ${count}`).join(", ");
}

// Corre una tarea de respaldo y deja su resultado, o un error claro, en pantalla.
async function runBackupTask(task, failText) {
  S.admin.backup = { ...S.admin.backup, busy: true, message: "" };
  renderApp();
  let result;
  try {
    result = await task();
  } catch (err) {
    console.error("Error en el respaldo:", err);
    result = { message: plainError(failText, err) };
  }
  S.admin.backup = { ...S.admin.backup, busy: false, ...result };
  renderApp();
}

function downloadBackup() {
  return runBackupTask(async () => {
    const data = await readAllData();
    const total = Object.values(data).reduce((sum, docs) => sum + Object.keys(docs).length, 0);
    const now = new Date();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ app: "tucadi", date: now.toISOString(), data })], { type: "application/json" }));
    link.download = `respaldo-tucadi-${now.toLocaleDateString("sv")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    return { message: `Copia lista con ${total} registros. Búscala en tus descargas.` };
  }, "No se pudo hacer la copia.");
}

function readBackupFile(file) {
  if (!file) return;
  return runBackupTask(async () => {
    let backup = null;
    try {
      // Las fechas de Firestore se guardan como { seconds, nanoseconds }.
      backup = JSON.parse(await file.text(), (key, v) => v && typeof v === "object" && Object.keys(v).length === 2
        && "seconds" in v && "nanoseconds" in v ? new Timestamp(v.seconds, v.nanoseconds) : v);
    } catch { /* se avisa abajo */ }
    if (backup?.app !== "tucadi" || !backup.data) return { message: "Ese archivo no es una copia de TUCADI." };
    const current = await readAllData();
    const missing = Object.keys(BACKUP_NAMES).flatMap(name => Object.entries(backup.data[name] || {})
      .filter(([id]) => !(id in current[name])).map(([id, data]) => ({ name, id, data })));
    return missing.length > 0 ? { missing } : { message: "No falta nada: todo lo de esa copia sigue en la app." };
  }, "No se pudo revisar la copia.");
}

function restoreMissing() {
  const missing = S.admin.backup.missing;
  return runBackupTask(async () => {
    for (let i = 0; i < missing.length; i += 400) {
      const batch = writeBatch(db);
      missing.slice(i, i + 400).forEach(x => batch.set(doc(db, x.name, x.id), x.data));
      await batch.commit();
    }
    return { missing: null, message: `Listo, se recuperaron ${missing.length} registros.` };
  }, "No se pudo recuperar todo.");
}

// ─── DIRECTORIO ──────────────────────────────────────────────────────────────────
function listenDirectory(user) {
  if (unsubActiveTechs) unsubActiveTechs();
  S.directory = { loading: true, error: false };
  // Las reglas exigen que la consulta sin cuenta pida solo fichas públicas.
  const activeQ = query(collection(db, "tecnicos"), user ? where("status", "==", "activo") : where("publico", "==", true));
  unsubActiveTechs = onSnapshot(activeQ, (snap) => {
    S.activeTechs = snap.docs.map(d => mapFirestoreTechToDisplayTech(d.id, d.data()));
    S.directory = { loading: false, error: false };
    renderData();
  }, (err) => {
    console.error("Error leyendo directorio de técnicos:", err);
    S.activeTechs = [];
    S.directory = { loading: false, error: true };
    renderData();
  });
}

function DirectoryEmptyHTML(emptyText) {
  if (S.directory.loading) return `<p>Cargando técnicos…</p>`;
  if (S.directory.error) {
    return S.auth.user
      ? `<p>No pudimos cargar a los técnicos. Revisa tu conexión y vuelve a abrir la página.</p>`
      : `<p style="margin-bottom:16px">No pudimos mostrar a los técnicos sin cuenta. Inicia sesión para verlos.</p><button class="btn btn-navy" data-login>Iniciar sesión</button>`;
  }
  return `<p>${emptyText}</p>`;
}

onAuthStateChanged(auth, (user) => {
  clearRealtimeListeners();
  S.auth.user = user;
  S.auth.loading = false;
  S.auth.signingIn = false;
  S.auth.emailBusy = false;
  S.auth.draft = {};
  listenDirectory(user);

  if (!user) {
    if (S.reviewLink) askLogin("Inicia sesión con la cuenta que usaste para contactar al técnico y deja tu reseña.", "myservices");
    else if (LOGIN_REASONS[S.page]) nav("home");
    else renderApp();
    return;
  }

  if (S.reviewLink) {
    S.page = "myservices";
  } else if (S.page === "login") {
    // Vuelve a donde estaba, sin perder lo que ya escribió en la solicitud.
    S.page = S.auth.returnTo || "home";
  }
  if (S.page === "eval") loadContact(S.eid);
  renderApp();

  // Perfil de técnico propio (si ya se registró alguna vez).
  const myQ = query(collection(db, "tecnicos"), where("submittedBy", "==", user.uid), limit(1));
  unsubMyTech = onSnapshot(myQ, (snap) => {
    S.myTech.doc = snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
    S.myTech.loading = false;
    S.myTech.error = false;
    renderData();

    if (unsubMyContact) { unsubMyContact(); unsubMyContact = null; }
    if (S.myTech.doc && S.myTech.doc.publico) {
      unsubMyContact = onSnapshot(doc(db, "contactos_tecnicos", S.myTech.doc.id), (snap) => {
        S.myTech.contactPhone = snap.exists() ? snap.data().phone : null;
        renderData();
      }, (err) => console.error("Error leyendo tu teléfono:", err));
    }

    // Si el técnico está activo, escucha sus notificaciones de clientes.
    // Se combinan dos consultas (por technicianId y por teléfono) para no perder
    // solicitudes antiguas creadas antes de guardar technicianId.
    if (unsubMyNotifications) { unsubMyNotifications(); unsubMyNotifications = null; }
    if (unsubMyNotificationsByPhone) { unsubMyNotificationsByPhone(); unsubMyNotificationsByPhone = null; }
    if (S.myTech.doc && S.myTech.doc.status === "activo") {
      const byId = new Map();
      const byPhone = new Map();
      const mergeNotifs = () => {
        const merged = new Map([...byPhone, ...byId]);
        S.myTech.notifications = Array.from(merged.values())
          .sort((a, b) => jsDateMillis(b.createdAt) - jsDateMillis(a.createdAt));
        renderData();
      };
      const notifByIdQ = query(collection(db, "solicitudes_clientes"), where("technicianId", "==", S.myTech.doc.id));
      unsubMyNotifications = onSnapshot(notifByIdQ, (snap) => {
        byId.clear();
        snap.docs.forEach(d => byId.set(d.id, { id: d.id, ...d.data() }));
        mergeNotifs();
      }, (err) => console.error("Error leyendo notificaciones (por id):", err));

      if (S.myTech.doc.phone) {
        const notifByPhoneQ = query(collection(db, "solicitudes_clientes"), where("technicianPhone", "==", S.myTech.doc.phone));
        unsubMyNotificationsByPhone = onSnapshot(notifByPhoneQ, (snap) => {
          byPhone.clear();
          snap.docs.forEach(d => byPhone.set(d.id, { id: d.id, ...d.data() }));
          mergeNotifs();
        }, (err) => console.error("Error leyendo notificaciones (por teléfono):", err));
      }
    } else {
      S.myTech.notifications = [];
    }
  }, (err) => { console.error("Error leyendo perfil de técnico:", err); S.myTech.loading = false; S.myTech.error = true; renderData(); });

  // Panel de administrador: solicitudes pendientes.
  if (isAdmin(user)) {
    const adminQ = query(collection(db, "tecnicos"), where("status", "==", "pendiente"));
    unsubAdminRequests = onSnapshot(adminQ, (snap) => {
      S.admin.requests = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => jsDateMillis(b.createdAt) - jsDateMillis(a.createdAt));
      renderData();
    }, (err) => { console.error("Error leyendo solicitudes de técnicos:", err); S.admin.error = true; renderData(); });

    const reportsQ = query(collection(db, "reportes_tecnicos"));
    unsubAdminReports = onSnapshot(reportsQ, (snap) => {
      S.admin.reports = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => jsDateMillis(b.createdAt) - jsDateMillis(a.createdAt));
      renderData();
    }, (err) => { console.error("Error leyendo reportes de técnicos:", err); S.admin.error = true; renderData(); });
  }

  if (isAdmin(user)) {
    loadPrivateReviews();
    unsubAdminContacts = onSnapshot(collection(db, "contactos_tecnicos"), (snap) => {
      S.admin.contacts = Object.fromEntries(snap.docs.map(d => [d.id, d.data().phone]));
      renderData();
    }, (err) => { console.error("Error leyendo teléfonos de técnicos:", err); S.admin.error = true; renderData(); });
  }

  // Mis servicios: solicitudes que ESTE usuario ha hecho como cliente.
  const myReqQ = query(collection(db, "solicitudes_clientes"), where("clientUid", "==", user.uid));
  unsubMyRequests = onSnapshot(myReqQ, (snap) => {
    S.myRequests = {
      list: snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => jsDateMillis(b.createdAt) - jsDateMillis(a.createdAt)),
      loading: false,
      error: false,
    };
    if (S.reviewLink) openReviewLink();
    renderData();
  }, (err) => { console.error("Error leyendo mis servicios:", err); S.myRequests = { list: [], loading: false, error: true }; renderData(); });
});

function LoginGateHTML() {
  const mode = S.auth.mode === "signup" ? "signup" : "signin";
  return `
  <main class="login-gate">
    <div class="login-card glass">
      <h1 class="login-logo">TUCA<span>DI</span></h1>
      <p style="font-size:var(--t-sm);color:var(--muted);margin-bottom:24px">Técnicos locales de confianza · Hermosillo</p>
      ${S.auth.reason ? `<p style="font-size:var(--t-sm);color:var(--mid);margin-bottom:16px;line-height:1.6">${esc(S.auth.reason)}</p>` : ""}

      <div class="auth-toggle">
        <button type="button" class="auth-toggle-btn ${mode === "signin" ? "active" : ""}" data-auth-mode="signin">Iniciar sesión</button>
        <button type="button" class="auth-toggle-btn ${mode === "signup" ? "active" : ""}" data-auth-mode="signup">Crear cuenta</button>
      </div>

      ${S.auth.error ? `<div class="alert al-warn" style="margin:16px 0">${esc(S.auth.error)}</div>` : ""}

      <form id="emailAuthForm" style="text-align:left;margin-top:16px">
        ${mode === "signup" ? `<label class="field" style="margin-bottom:12px"><span class="lbl">Nombre completo</span><input class="inp" name="name" autocomplete="name" maxlength="100" placeholder="Tu nombre" value="${esc(S.auth.draft.name)}" required></label>` : ""}
        <label class="field" style="margin-bottom:12px"><span class="lbl">Correo electrónico</span><input class="inp" name="email" type="email" autocomplete="email" maxlength="254" placeholder="tucorreo@ejemplo.com" value="${esc(S.auth.draft.email)}" required></label>
        <label class="field" style="margin-bottom:8px"><span class="lbl">Contraseña</span><input class="inp" name="password" type="password" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" placeholder="Mínimo 6 caracteres" minlength="6" required></label>
        ${mode === "signin" ? `<button type="button" class="btn btn-ghost" style="padding:0;font-size:var(--t-xs);margin-bottom:16px" id="forgotPasswordBtn">¿Olvidaste tu contraseña?</button>` : `<div style="margin-bottom:16px"></div>`}
        <button type="submit" class="btn btn-navy full" style="padding:12px" aria-disabled="${S.auth.emailBusy}">${S.auth.emailBusy ? "Un momento..." : (mode === "signin" ? "Iniciar sesión" : "Crear cuenta")}</button>
      </form>

      <div class="auth-divider"><span>o</span></div>

      <button class="btn-google" id="googleSignInBtn" aria-disabled="${S.auth.signingIn}">
        ${GOOGLE_SVG} ${S.auth.signingIn ? "Conectando..." : "Continuar con Google"}
      </button>
      <p style="font-size:var(--t-xs);color:var(--muted);margin-top:16px">Al continuar aceptas usar tu cuenta solo para identificarte en TUCADI.</p>
      <button type="button" class="btn btn-ghost" style="margin-top:8px;font-size:var(--t-sm)" data-login-back>← Volver sin iniciar sesión</button>
    </div>
  </main>`;
}

// Cinco estrellas con relleno proporcional: 4.8 pinta el 96 %, no 4 estrellas.
function starsHTML(rating, size) {
  const value = Math.min(5, Math.max(0, Number(rating) || 0));
  return `<span class="stars" role="img" aria-label="${value} de 5 estrellas" style="font-size:${size}px">★★★★★<span class="stars-on" style="width:${value * 20}%">★★★★★</span></span>`;
}

// ─── SHARED PIECES ───────────────────────────────────────────────────────────────
function NavHTML() {
  const user = S.auth.user;
  const userBlock = user ? `
    <div style="position:relative">
      <button class="user-chip" id="userMenuBtn" aria-label="Tu cuenta" aria-expanded="${S.auth.menuOpen}">
        <span class="user-av">${esc(initialsOf(user.displayName || user.email))}${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" data-hide-on-error>` : ""}</span>
        <span class="hide-mobile" style="font-size:var(--t-sm);font-weight:600;color:var(--navy)">${esc((user.displayName || "").split(" ")[0] || "Cuenta")}</span>
      </button>
      ${S.auth.menuOpen ? `
        <div class="user-menu">
          <div style="padding:8px 16px;border-bottom:1px solid var(--border)">
            <div style="font-size:var(--t-sm);font-weight:600;color:var(--navy)">${esc(user.displayName || "")}</div>
            <div style="font-size:var(--t-xs);color:var(--muted)">${esc(user.email || "")}</div>
          </div>
          <button id="signOutBtn">Cerrar sesión</button>
        </div>` : ""}
    </div>` : S.auth.loading ? `<span class="nlink nlogin" style="visibility:hidden" aria-hidden="true">Entrar</span>` : `<button class="nlink nlogin" data-login>Entrar</button>`;

  const profileLabel = S.myTech.doc ? "Mi perfil" : "Soy técnico";
  const isActiveTech = S.myTech.doc && S.myTech.doc.status === "activo";
  const techNewNotifCount = isActiveTech ? S.myTech.notifications.filter(needsTech).length : 0;
  const clientPendingReviewCount = (S.myRequests.list || []).filter(needsClient).length;
  const totalBellCount = techNewNotifCount + clientPendingReviewCount;
  const bellBtn = (isActiveTech || clientPendingReviewCount > 0) ? `
    <button class="bell-btn" data-open-notifications title="Notificaciones" aria-label="Notificaciones">
      ${BELL_SVG}
      ${totalBellCount > 0 ? `<span class="bell-badge">${totalBellCount > 9 ? "9+" : totalBellCount}</span>` : ""}
    </button>` : "";

  return `
  <nav class="nav glass ${S.page === "home" ? "nav-over" : ""}">
    <div class="nav-in">
      <button class="logo" data-nav="home">TUCA<span>DI</span></button>
      <div class="nl" style="align-items:center">
        <button class="nlink" data-nav="list">Técnicos</button>
        <button class="nlink" data-nav="how">¿Cómo funciona?</button>
        <button class="nlink" data-nav="myservices">Mis servicios</button>
        ${isAdmin(user) ? `<button class="nlink" data-nav="admin">Admin</button>` : ""}
        <button class="hamburger-btn" data-toggle-mobile-menu title="Menú" aria-label="Menú" aria-expanded="${S.ui.mobileMenuOpen}">${S.ui.mobileMenuOpen ? CLOSE_SVG : MENU_SVG}</button>
        <button class="ncta" data-nav="signup">${profileLabel}</button>
        ${bellBtn}
        ${userBlock}
      </div>
    </div>
    <div class="mobile-menu ${S.ui.mobileMenuOpen ? "open" : ""}">
      <button class="nlink" data-nav="list">Técnicos</button>
      <button class="nlink" data-nav="how">¿Cómo funciona?</button>
      <button class="nlink" data-nav="myservices">Mis servicios</button>
      ${isAdmin(user) ? `<button class="nlink" data-nav="admin">Admin</button>` : ""}
    </div>
  </nav>`;
}

function FooterHTML() {
  const links = [["Inicio", "home"], ["Técnicos", "list"], ["¿Cómo funciona?", "how"], ["Registrarme", "signup"]];
  return `
  <footer class="foot"><div class="foot-in">
    <div>
      <div class="flogo">TUCA<span>DI</span></div>
      <p style="font-size:var(--t-sm);margin-top:8px">Técnicos locales de confianza · Hermosillo, Sonora</p>
    </div>
    <div style="display:flex;gap:4px;flex-wrap:wrap">
      ${links.map(([l, p]) => `<button class="btn btn-ghost" style="color:rgba(255,255,255,.7);font-size:var(--t-sm)" data-nav="${p}">${l}</button>`).join("")}
    </div>
    <p style="font-size:var(--t-xs);width:100%;text-align:center;border-top:1px solid rgba(255,255,255,.1);padding-top:16px;margin-top:4px">
      © 2026 TUCADI · Hermosillo, Sonora, México · Fase de validación, sin costo
    </p>
  </div></footer>`;
}

function TechCardHTML(tech, h = "h3") {
  const expBadge = tech.experienceYears ? `${tech.experienceYears} años` : tech.experienceLabel;
  const ratingBlock = tech.rating != null
    ? `<strong>${tech.rating}</strong> ${starsHTML(tech.rating, 16)} <span>(${tech.reviewCount})</span>`
    : `<span class="badge b-green">Nuevo en TUCADI</span>`;
  return `
  <div class="card tech-card">
    <div class="tech-top">
      <div class="av" style="background:${tech.avatarColor}">${esc(tech.avatar)}</div>
      <div class="tech-id">
        <${h}>${esc(tech.name)}</${h}>
        <div class="tech-rating">${ratingBlock}</div>
      </div>
    </div>
    <p class="tech-meta">${esc([tech.zone, expBadge && `${expBadge} de experiencia`].filter(Boolean).join(" · "))}</p>
    <div class="tech-tags">
      ${tech.services.map(s => `<span class="stag">${esc(s)}</span>`).join("")}
    </div>
    <div class="tech-actions">
      <button class="btn btn-amber" data-nav="eval" data-id="${tech.id}">Solicitar</button>
      <button class="btn btn-outline" data-nav="profile" data-id="${tech.id}">Perfil</button>
    </div>
  </div>`;
}

// ─── CATEGORIES ROW ──────────────────────────────────────────────────────────────
function CategoriesHTML() {
  return `
  <section class="sec-sm" style="padding-bottom:8px">
    <div class="con">
      <h2 style="font-family:var(--fd);font-size:var(--t-2xl);font-weight:700;color:var(--navy);margin-bottom:16px">Explora por servicio</h2>
      <div class="cat-scroll">
        ${CATEGORIES.map(c => `
          <button class="cat-card" ${c.active ? `data-nav="list"` : "disabled"}>
            <div class="cat-icon" style="background:${c.active ? "rgba(212,134,11,.12)" : "var(--bg-warm)"};color:${c.active ? "var(--amber)" : "var(--muted)"}">${c.icon}</div>
            <span class="cat-name" style="color:${c.active ? "var(--navy)" : "var(--mid)"}">${c.label}</span>
            <span class="cat-tag" style="color:${c.active ? "var(--green)" : "var(--muted)"}">${c.active ? "Disponible" : "Próximamente"}</span>
          </button>`).join("")}
      </div>
    </div>
  </section>`;
}

// ─── HOME PAGE ────────────────────────────────────────────────────────────────────
function HomeHTML() {
  const bullets = [
    { i: ICON_PIN, t: "Técnicos locales", d: "Todos en Hermosillo. Sin intermediarios." },
    { i: ICON_CHAT, t: "Contacto directo por WhatsApp", d: "Le escribes al técnico y coordinan precio y fecha entre ustedes." },
    { i: ICON_STAR, t: "Reseñas reales", d: "De personas que ya contrataron el servicio." },
  ];
  return `
  <div>
    <section class="hero">
      <div class="con hero-in">
        <h1>Tu aire, en manos <em>confiables</em></h1>
        <p class="hero-sub">Encuentra técnicos de aire acondicionado en Hermosillo, revisa reseñas reales y solicita una evaluación por WhatsApp.</p>
        <div class="hero-actions">
          <button class="btn btn-amber btn-lg" data-nav="list">Ver técnicos disponibles</button>
          <button class="btn btn-glass btn-lg" data-nav="how">¿Cómo funciona TUCADI?</button>
        </div>
      </div>
    </section>

    ${CategoriesHTML()}

    <section class="sec-sm">
      <div class="con">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px">
          ${bullets.map(b => `
            <div style="display:flex;gap:16px;align-items:flex-start">
              <div class="bullet-icon">${b.i}</div>
              <div>
                <div style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:4px">${b.t}</div>
                <div style="font-size:var(--t-sm);color:var(--mid);line-height:1.6">${b.d}</div>
              </div>
            </div>`).join("")}
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="con">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:24px;flex-wrap:wrap;gap:12px">
          <div>
            <h2 style="font-family:var(--fd);font-size:var(--t-2xl);font-weight:700;color:var(--navy)">Técnicos destacados</h2>
          </div>
          <button class="btn btn-outline" data-nav="list">Ver todos →</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">
          ${S.activeTechs.length > 0
            ? S.activeTechs.slice(0, 3).map(t => TechCardHTML(t)).join("")
            : S.directory.loading ? TechSkeletonsHTML(1)
            : `<div class="card-flat" style="padding:32px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm);grid-column:1/-1">${DirectoryEmptyHTML("Todavía no hay técnicos activos en la plataforma. ¡Sé el primero en registrarte!")}</div>`
          }
        </div>
      </div>
    </section>

    <section class="sec-sm">
      <div class="con" style="display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap">
        <div>
          <h2 style="font-family:var(--fd);font-size:var(--t-2xl);font-weight:600;color:var(--navy);margin-bottom:8px">Estamos en fase de prueba</h2>
          <p style="font-size:var(--t-sm);color:var(--mid);max-width:460px;line-height:1.7">TUCADI no cobra nada todavía. Estamos validando si este modelo ayuda a clientes y técnicos antes de construir pagos y comisiones.</p>
        </div>
        <button class="btn btn-navy" style="flex-shrink:0" data-nav="how">Ver cómo funciona</button>
      </div>
    </section>

    <section class="sec cta-scene">
      <div class="con" style="display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap">
        <div>
          <h2 style="font-family:var(--fd);font-size:var(--t-2xl);font-weight:600;color:white;margin-bottom:8px">Hoy: aire acondicionado.<br>Mañana: todos los servicios locales.</h2>
          <p style="font-size:var(--t-sm);color:rgba(255,255,255,.65);max-width:400px;line-height:1.7">TUCADI comienza en Hermosillo con técnicos de minisplit. Pronto más categorías. La plataforma local de confianza para tu hogar.</p>
        </div>
        <button class="btn btn-amber" style="flex-shrink:0" data-nav="signup">Únete como técnico</button>
      </div>
    </section>
  </div>`;
}

// ─── HOW IT WORKS ─────────────────────────────────────────────────────────────────
function HowHTML() {
  const steps = [
    { n: "01", t: "Busca y elige un técnico", b: "Explora perfiles, lee reseñas reales y compara lo que ofrece cada técnico." },
    { n: "02", t: "Solicita una evaluación", b: "Cuéntale qué está pasando y crea tu cuenta al enviarla. TUCADI arma un mensaje con el resumen y lo abre directo en WhatsApp." },
    { n: "03", t: "Recibe tu cotización", b: "El técnico te contacta, evalúa el problema y te dice el precio. Tú decides si aceptar." },
    { n: "04", t: "Se realiza el trabajo", b: "Coordinan la fecha, forma de pago y detalles directo entre ustedes — por ahora fuera de la app." },
    { n: "05", t: "Deja tu reseña", b: "Cuando termine el trabajo, tú y el técnico lo marcan como terminado y tú cuentas cómo te fue. Así otros clientes eligen mejor." },
  ];
  const techBullets = [
    "Tú defines tus precios y tiempos, siempre.",
    "Recibes solicitudes de clientes reales de tu zona directo en tu WhatsApp.",
    "No hay comisión ni fee mientras estemos en fase de validación.",
    "Tu perfil y reseñas se construyen desde ahora, aunque el trato se cierre por fuera.",
  ];
  return `
  <div>
    <div class="page-head">
      <div class="con" style="max-width:700px">
        <h1>¿Cómo funciona TUCADI?</h1>
        <p>Un proceso claro para clientes y técnicos, en su versión más simple.</p>
      </div>
    </div>

    <div class="sec" style="padding-top:32px">
      <div class="con" style="max-width:700px">

        <div class="alert al-info" style="margin-bottom:32px">💡 Fase de validación: TUCADI no cobra nada todavía — ni fee de plataforma ni comisión. Estamos probando si el modelo funciona antes de construir esa parte.</div>

        <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:700;color:var(--navy);margin-bottom:24px">Para clientes</h2>

        ${steps.map((s, i) => `
          <div style="display:flex;gap:16px;margin-bottom:24px">
            <div style="display:flex;flex-direction:column;align-items:center">
              <div style="width:34px;height:34px;border-radius:50%;background:var(--navy);color:white;display:flex;align-items:center;justify-content:center;font-family:var(--fd);font-weight:700;font-size:var(--t-sm);flex-shrink:0">${s.n}</div>
              ${i < steps.length - 1 ? `<div style="width:2px;flex:1;min-height:20px;background:var(--border);margin-top:8px"></div>` : ""}
            </div>
            <div style="flex:1;padding-bottom:8px">
              <h3 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:4px">${s.t}</h3>
              <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.7">${s.b}</p>
            </div>
          </div>`).join("")}

        <div class="divider" style="margin:32px 0"></div>

        <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:700;color:var(--navy);margin-bottom:16px">Para técnicos</h2>
        <div class="card-flat" style="padding:24px 24px;margin-bottom:32px">
          ${techBullets.map(t => `
            <div style="display:flex;gap:8px;font-size:var(--t-sm);color:var(--mid);margin-bottom:8px">
              <span style="color:var(--green);font-weight:700">✓</span><span>${t}</span>
            </div>`).join("")}
        </div>

        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button class="btn btn-navy" data-nav="list">Buscar técnico</button>
          <button class="btn btn-outline" data-nav="signup">Unirme como técnico</button>
        </div>
      </div>
    </div>
  </div>`;
}

// ─── LIST PAGE ──────────────────────────────────────────────────────────────────
function filteredTechnicians() {
  const { search, svc, zone, rating } = S.list;
  return allTechnicians().filter(t => {
    if (search && !t.name.toLowerCase().includes(search.toLowerCase()) && !t.description.toLowerCase().includes(search.toLowerCase())) return false;
    if (svc && !t.services.includes(svc)) return false;
    if (zone && t.zone !== zone && !(t.zones || []).includes(zone)) return false;
    if (rating && (t.rating == null || t.rating < parseFloat(rating))) return false;
    return true;
  });
}

// Mismo tamaño que una tarjeta, para que nada brinque cuando llegan los técnicos.
function TechSkeletonsHTML(count) {
  return `
  <div role="status" aria-label="Cargando técnicos" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;grid-column:1/-1">
    ${`<div class="card tech-card skeleton" aria-hidden="true">
      <div class="tech-top"><div class="av"></div><div class="tech-id"><h3><i style="width:70%"></i></h3><div class="tech-rating"><i style="width:45%"></i></div></div></div>
      <p class="tech-meta"><i style="width:80%"></i></p>
      <div class="tech-tags"><i style="width:60%;height:28px"></i></div>
      <div class="tech-actions"><i style="width:100%;height:48px"></i></div>
    </div>`.repeat(count)}
  </div>`;
}

function TechResultsHTML() {
  if (S.directory.loading && allTechnicians().length === 0) return `<p class="results-count">&nbsp;</p>${TechSkeletonsHTML(3)}`;
  const list = filteredTechnicians();
  if (list.length === 0) {
    const noneAtAll = allTechnicians().length === 0;
    return `
      <div style="text-align:center;padding:64px 0;color:var(--muted)">
        <div style="font-size:var(--t-2xl);margin-bottom:12px">🔍</div>
        ${noneAtAll ? DirectoryEmptyHTML("Todavía no hay técnicos registrados en TUCADI. Si eres técnico, puedes ser el primero.") : "<p>No se encontraron técnicos con esos filtros.</p>"}
        ${noneAtAll ? (S.directory.error ? "" : `<button class="btn btn-outline" style="margin-top:16px" data-nav="signup">Registrarme como técnico</button>`) : `<button class="btn btn-outline" style="margin-top:16px" data-filter-clear>Limpiar filtros</button>`}
      </div>`;
  }
  const page = paginate("list", list, 12);
  return `
    <p class="results-count">${list.length} técnico${list.length !== 1 ? "s" : ""} encontrado${list.length !== 1 ? "s" : ""}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">
      ${page.items.map(t => TechCardHTML(t, "h2")).join("")}
    </div>${page.more}`;
}

function ListHTML() {
  const all = allTechnicians();
  const zones = [...new Set(all.flatMap(t => (t.zones && t.zones.length ? t.zones : [t.zone]).filter(Boolean)))];
  const active = [S.list.svc, S.list.zone, S.list.rating].filter(Boolean).length;
  return `
  <div>
    <div class="page-head">
      <div class="con">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
          <span class="badge b-navy">Aire acondicionado</span>
          <span style="font-size:var(--t-sm)">· Hermosillo</span>
        </div>
        <h1>Técnicos disponibles</h1>
        <p>${all.length > 0 ? `${all.length} técnico${all.length !== 1 ? "s" : ""}` : "&nbsp;"}</p>
      </div>
    </div>

    <div class="filter-bar glass">
      <div class="con" style="padding:12px 16px">
        <div style="display:flex;gap:8px;align-items:center">
          <input class="inp" placeholder="🔍  Buscar técnico..." data-list-search aria-label="Buscar técnico" value="${esc(S.list.search)}" style="flex:1">
          <button class="btn btn-outline" style="flex-shrink:0;padding:12px 16px;position:relative;gap:8px" data-filter-toggle>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>
            Filtros
            ${active > 0 ? `<span style="position:absolute;top:-6px;right:-6px;background:var(--amber);color:var(--navy);border-radius:50%;width:18px;height:18px;font-size:var(--t-xs);font-weight:700;display:flex;align-items:center;justify-content:center">${active}</span>` : ""}
          </button>
        </div>
        ${S.list.open ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
            <select class="sel" data-list-svc aria-label="Servicio">
              <option value="">Todos los servicios</option>
              ${["Instalación", "Reparación", "Mantenimiento"].map(o => `<option ${S.list.svc === o ? "selected" : ""}>${o}</option>`).join("")}
            </select>
            <select class="sel" data-list-zone aria-label="Zona">
              <option value="">Todas las zonas</option>
              ${zones.map(z => `<option ${S.list.zone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}
            </select>
            <select class="sel" data-list-rating aria-label="Calificación mínima">
              <option value="">Cualquier calificación</option>
              <option value="4.8" ${S.list.rating === "4.8" ? "selected" : ""}>4.8+ ⭐</option>
              <option value="4.5" ${S.list.rating === "4.5" ? "selected" : ""}>4.5+ ⭐</option>
              <option value="4.0" ${S.list.rating === "4.0" ? "selected" : ""}>4.0+ ⭐</option>
            </select>
            ${active > 0 ? `<button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-filter-clear>✕ Limpiar</button>` : ""}
          </div>` : ""}
      </div>
    </div>

    <div style="padding:24px 16px 56px">
      <div class="con" id="techResults">
        ${TechResultsHTML()}
      </div>
    </div>
  </div>`;
}

function TechMissingHTML() {
  return `
  <div style="padding:64px 16px;text-align:center;color:var(--muted)">
    ${DirectoryEmptyHTML("Este técnico ya no está disponible.")}
    ${S.directory.loading ? "" : `<button class="btn btn-outline" style="margin-top:16px" data-nav="list">Ver técnicos</button>`}
  </div>`;
}

// ─── BOTÓN DE ENVÍO ───────────────────────────────────────────────────────────
function SendBoxHTML(tech) {
  const contactReady = S.contact.techId === tech.id && !!S.contact.phone;
  const contactFailed = S.contact.techId === tech.id && S.contact.error;
  return !S.auth.user ? `
        <button class="btn btn-wa-lg" data-login-to-request>${WA_SVG} Enviar por WhatsApp</button>
        <p style="font-size:var(--t-xs);color:var(--mid);text-align:center;margin-top:12px">Para enviarla te pediremos iniciar sesión o crear tu cuenta. Lo que escribiste no se pierde.</p>`
    : contactFailed ? `
        <div class="alert al-warn" style="margin-bottom:12px">No pudimos cargar el WhatsApp de este técnico.</div>
        <button class="btn btn-outline full" data-retry-contact="${tech.id}">Intentar de nuevo</button>` : `
        <button class="btn btn-wa-lg" aria-disabled="${!contactReady}" ${contactReady ? "" : "disabled"} data-wa-contact="${tech.id}">${WA_SVG} ${contactReady ? "Contactar por WhatsApp" : "Cargando contacto…"}</button>`;
}

// ─── SOLICITAR ────────────────────────────────────────────────────────────────
function RequestHTML() {
  const tech = allTechnicians().find(t => t.id === S.eid);
  if (!tech) return TechMissingHTML();
  return `
  <div>
    <div class="back-bar">
      <div class="con"><button class="btn btn-ghost" style="padding:0;gap:4px;color:var(--mid);font-size:var(--t-sm)" data-nav="profile" data-id="${tech.id}">← Volver al perfil</button></div>
    </div>

    <div style="padding:24px 16px 56px">
      <div class="con" style="max-width:540px">

        <div style="display:flex;gap:16px;align-items:center;margin-bottom:24px;background:var(--bg-warm);border-radius:var(--rs);padding:16px 16px;border:1px solid var(--border)">
          <div class="av" style="background:${tech.avatarColor}">${esc(tech.avatar)}</div>
          <div>
            <div style="font-family:var(--fd);font-weight:600;color:var(--navy);font-size:var(--t-md)">${esc(tech.name)}</div>
            <div style="font-size:var(--t-sm);color:var(--muted)">${tech.rating != null ? "⭐ " + tech.rating + " · " : ""}${esc(tech.zone)}</div>
          </div>
        </div>

        <h1 style="font-family:var(--fd);font-size:var(--t-xl);font-weight:700;color:var(--navy);margin-bottom:8px">Cuéntanos qué necesitas</h1>
        <p style="font-size:var(--t-sm);color:var(--mid);margin-bottom:24px;line-height:1.6">Arma tu solicitud y te conectamos directo por WhatsApp con ${esc(tech.name.split(" ")[0])}.</p>

        ${tech.jobs && tech.jobs.length > 0 ? `
        <label class="lbl">¿Qué tipo de servicio necesitas? (opcional)</label>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:24px">
          ${tech.jobs.map(j => {
            const sel = S.request.selectedJob === j.id;
            return `
            <div class="job-row ${sel ? "selected" : ""}" data-toggle-request-job="${j.id}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div style="flex:1">
                  <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(j.name)}</div>
                  <div style="font-size:var(--t-sm);color:var(--mid);margin-top:4px">${esc(j.desc)}</div>
                </div>
                <div style="font-family:var(--fd);font-weight:800;font-size:var(--t-md);color:var(--navy);flex-shrink:0">${fmt(j.price)}</div>
              </div>
            </div>`;
          }).join("")}
        </div>
        <p style="font-size:var(--t-xs);color:var(--muted);margin-top:-12px;margin-bottom:24px">Precio de referencia del técnico. Lo confirman entre ustedes por WhatsApp.</p>` : ""}

        <label class="lbl" for="reqDesc">Describe el problema (opcional, pero ayuda)</label>
        <textarea class="inp" id="reqDesc" maxlength="2000" placeholder="Ej. El aire enciende pero no enfría" style="margin-bottom:24px">${esc(S.request.description)}</textarea>

        <div id="sendBox">${SendBoxHTML(tech)}</div>
        <p style="font-size:var(--t-xs);color:var(--muted);text-align:center;margin-top:12px">Fase de prueba: por ahora TUCADI no cobra nada. Coordinas el trabajo directo con el técnico, que verá tu nombre, tu correo y lo que escribas aquí.</p>
      </div>
    </div>
  </div>`;
}

// ─── PROFILE PAGE ────────────────────────────────────────────────────────────────
function ProfileHTML() {
  const tech = allTechnicians().find(t => t.id === S.eid);
  if (!tech) return TechMissingHTML();
  const reviews = [];
  const selJob = S.profile.selJob;
  const expLabel = tech.experienceYears ? `${tech.experienceYears} años exp.` : (tech.experienceLabel || "Nuevo en TUCADI");

  const ratingHeaderBlock = tech.rating != null ? `
    ${starsHTML(tech.rating, 14)}
    <span style="font-weight:700;font-size:var(--t-lg)">${tech.rating}</span>
    <span style="font-size:var(--t-sm)">(${tech.reviewCount} reseñas)</span>` : `
    <span class="badge b-green">Nuevo en TUCADI</span>`;

  const jobsBlock = (tech.jobs && tech.jobs.length > 0) ? `
    <div class="card-flat" style="padding:16px 24px;margin-bottom:16px">
      <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:600;color:var(--navy);margin-bottom:4px">Trabajos y precios de referencia</h2>
      <p style="font-size:var(--t-xs);color:var(--muted);margin-bottom:16px">Precios definidos por el técnico. Se confirman directo con él por WhatsApp.</p>
      <div style="display:flex;flex-direction:column;gap:12px">
        ${tech.jobs.map(j => {
          const sel = selJob === j.id;
          return `
          <div class="job-row ${sel ? "selected" : ""}" data-toggle-job="${j.id}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div style="flex:1">
                <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(j.name)}</div>
                <div style="font-size:var(--t-sm);color:var(--mid);margin-top:4px;line-height:1.5">${esc(j.desc)}</div>
              </div>
              <div style="font-family:var(--fd);font-weight:800;font-size:var(--t-md);color:var(--navy);flex-shrink:0">${fmt(j.price)}</div>
            </div>
            ${sel ? `
              <div style="margin-top:12px">
                <button class="btn btn-amber full" style="font-size:var(--t-sm);padding:12px" data-nav="eval" data-id="${tech.id}">Solicitar este servicio →</button>
              </div>` : ""}
          </div>`;
        }).join("")}
      </div>
    </div>` : `
    <div class="card-flat" style="padding:16px 24px;margin-bottom:16px">
      <h2 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:8px">Trabajos y precios</h2>
      <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.6">Este técnico aún no ha definido precios de referencia. Solicita una cotización directa y él te la envía por WhatsApp.</p>
    </div>`;

  const statsBlock = tech.rating != null ? `
    <div class="card-flat" style="padding:16px 24px;margin-bottom:16px">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;text-align:center">
        ${[["⭐ " + tech.rating, "Calificación"], [tech.reviewCount, "Reseñas"], [(tech.experienceYears ? tech.experienceYears + " años" : (tech.experienceLabel || "—")), "Experiencia"]].map(([v, l]) => `
          <div><div style="font-family:var(--fd);font-size:var(--t-md);font-weight:700;color:var(--navy)">${v}</div><div style="font-size:var(--t-xs);color:var(--muted);margin-top:2px">${l}</div></div>`).join("")}
      </div>
    </div>` : "";

  const reviewsData = (S.profileReviews.techId === tech.id) ? S.profileReviews : { list: [], loading: true };
  const reviewsPage = paginate("reviews", reviewsData.list, 5);

  const reviewsListBlock = reviewsData.loading ? `
    <div class="card-flat" style="padding:24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">Cargando reseñas…</div>`
    : reviewsData.error ? `
    <div class="card-flat" style="padding:24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">
      <p style="margin-bottom:16px">No pudimos cargar las reseñas. Revisa tu internet e intenta de nuevo.</p>
      <button class="btn btn-outline" data-retry-reviews="${tech.id}">Intentar de nuevo</button>
    </div>`
    : reviewsData.list.length === 0 ? `
    <div class="card-flat" style="padding:24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">Este técnico todavía no tiene reseñas.</div>`
    : `
    <div style="display:flex;flex-direction:column;gap:12px">
      ${reviewsPage.items.map(r => `
        <div class="card-flat" style="padding:16px 16px">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px">
            <span style="font-weight:600;font-size:var(--t-sm);color:var(--navy)">${esc(r.clientName || "Cliente")}</span>
            ${starsHTML(r.rating, 13)}
          </div>
          ${r.comment ? `<p style="font-size:var(--t-sm);color:var(--mid);line-height:1.7">${esc(r.comment)}</p>` : ""}
        </div>`).join("")}
    </div>${reviewsPage.more}`;

  const reviewsBlock = `
    <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:600;color:var(--navy);margin-bottom:16px">Reseñas ${tech.reviewCount > 0 ? `(${tech.reviewCount})` : ""}</h2>
    <p style="font-size:var(--t-xs);color:var(--muted);margin-bottom:16px">Solo dejan reseña clientes que contactaron a este técnico por TUCADI, cuando los dos confirman que el trabajo terminó.</p>
    ${reviewsListBlock}`;

  return `
  <div class="has-wafloat">
    <div class="back-bar">
      <div class="con"><button class="btn btn-ghost" style="padding:0;font-size:var(--t-sm);color:var(--mid);gap:4px" data-nav="list">← Volver a técnicos</button></div>
    </div>

    <div class="page-head">
      <div class="con">
        <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
          <div class="av av-lg" style="background:${tech.avatarColor}">${esc(tech.avatar)}</div>
          <div style="flex:1;min-width:200px">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
              <h1>${esc(tech.name)}</h1>
              <div style="position:relative;flex-shrink:0">
                <button class="kebab-btn" data-toggle-report-menu="${tech.id}" title="Más opciones" aria-label="Más opciones">${KEBAB_SVG}</button>
                ${S.report.menuOpenForId === tech.id ? `
                  <div class="report-menu">
                    <button type="button" data-open-report="${tech.id}|${esc(tech.name)}">🚩 Reportar técnico</button>
                  </div>` : ""}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              ${ratingHeaderBlock}
              <span class="badge b-amber">${esc(expLabel)}</span>
            </div>
            <p>${esc(tech.zone)}</p>
          </div>
        </div>
      </div>
    </div>

    <div style="padding:24px 16px 56px">
      <div class="con">
        <div id="profileGrid">
          <div>
            ${jobsBlock}

            <div class="card-flat" style="padding:16px 24px;margin-bottom:16px">
              <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:600;color:var(--navy);margin-bottom:8px">Sobre ${esc(tech.name.split(" ")[0])}</h2>
              <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.8">${esc(tech.description || "Este técnico aún no ha agregado una descripción.")}</p>
            </div>

            ${statsBlock}
            ${reviewsBlock}
          </div>

          <div id="techSidebar">
            <div class="card" style="padding:24px">
              <div class="hide-mobile">
                <h3 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:8px">¿Listo para empezar?</h3>
                <p style="font-size:var(--t-sm);color:var(--muted);margin-bottom:16px;line-height:1.6">Arma tu solicitud y contacta directo al técnico. Sin costo por ahora.</p>
                <button class="btn btn-wa-lg" data-nav="eval" data-id="${tech.id}">${WA_SVG} Solicitar por WhatsApp</button>
                <div class="divider"></div>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${[["Servicios", (tech.services || []).join(", ") || "—"]].map(([l, v]) => `
                  <div style="display:flex;justify-content:space-between;font-size:var(--t-sm);gap:8px">
                    <span style="color:var(--muted)">${l}</span>
                    <span style="font-weight:600;color:var(--navy);text-align:right;max-width:160px">${esc(v)}</span>
                  </div>`).join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="wafloat glass">
      <button class="btn btn-wa-lg" data-nav="eval" data-id="${tech.id}">${WA_SVG} Solicitar por WhatsApp</button>
    </div>
  </div>`;
}

// ─── SIGNUP / MI PERFIL PAGE ─────────────────────────────────────────────────────
function jsDate(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  return new Date(v);
}
function jsDateMillis(v) {
  const d = jsDate(v);
  return d ? d.getTime() : 0;
}

function RegistrationFormHTML(existing) {
  const d = existing || {};
  const selServices = new Set(d.services || []);
  const knownServiceLabels = new Set(SERVICE_OPTS);
  const otherService = (d.services || []).find(s => !knownServiceLabels.has(s)) || "";
  const selZones = new Set(d.zones || []);

  return `
  <form class="card-flat" style="padding:24px 16px" id="signupForm">
    <div style="display:flex;flex-direction:column;gap:16px">
      <label class="field"><span class="lbl">Nombre completo *</span><input class="inp" placeholder="Ej. Carlos Mendoza" required maxlength="100" autocomplete="name" name="name" value="${esc(d.name || "")}"></label>
      <label class="field"><span class="lbl">Nombre del negocio</span><input class="inp" placeholder="Opcional" maxlength="100" autocomplete="organization" name="business" value="${esc(d.business || "")}"></label>
      <label class="field"><span class="lbl">WhatsApp / Teléfono *</span><input class="inp" placeholder="662-XXX-XXXX" required type="tel" autocomplete="tel" maxlength="25" name="phone" value="${esc(d.phone || "")}"></label>
      <label class="field">
        <span class="lbl">Años de experiencia *</span>
        <select class="sel" required name="experience">
          <option value="">Selecciona...</option>
          ${EXP_OPTS.map(o => `<option ${d.experience === o ? "selected" : ""}>${o}</option>`).join("")}
        </select>
      </label>

      <div>
        <label class="lbl">Categoría de servicio *</label>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:8px">
          ${CATEGORIES.map(c => `
            <button type="button" class="cat-card" style="width:auto;padding:12px 8px" ${c.active ? `data-category-select="${c.label}"` : "disabled"}>
              <div class="cat-icon" style="width:38px;height:38px;background:${c.active ? "rgba(212,134,11,.12)" : "var(--bg-warm)"};color:${c.active ? "var(--amber)" : "var(--muted)"}">${c.icon}</div>
              <span class="cat-name" style="font-size:var(--t-xs)">${c.label}</span>
              ${c.active ? `<span class="cat-tag" style="color:var(--green)">Seleccionado</span>` : `<span class="cat-tag">Próximamente</span>`}
            </button>`).join("")}
        </div>
        <input type="hidden" name="category" value="Aire acondicionado">
      </div>

      <div>
        <label class="lbl">Servicios que ofreces *</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          ${SERVICE_OPTS.map(s => `<button type="button" class="svc-btn ${selServices.has(s) ? "selected" : ""}" data-service-toggle="${esc(s)}">${esc(s)}</button>`).join("")}
          <button type="button" class="svc-btn ${otherService ? "selected" : ""}" id="svcOtherToggle" data-service-toggle="Otro">Otro</button>
        </div>
        <input class="inp" id="svcOtherInput" maxlength="100" aria-label="Otro servicio que ofreces" placeholder="Describe el servicio adicional que ofreces" style="margin-top:8px;display:${otherService ? "block" : "none"}" name="serviceOther" value="${esc(otherService)}">
      </div>

      <div>
        <label class="lbl">Zona(s) de cobertura * <span style="font-weight:400;color:var(--muted)">(elige una o varias)</span></label>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
          ${ZONE_OPTS.map(z => `
            <label class="card-flat" style="display:flex;gap:8px;align-items:flex-start;padding:12px 16px;cursor:pointer">
              <input type="checkbox" name="zone" value="${esc(z.label)}" ${selZones.has(z.label) ? "checked" : ""} style="margin-top:4px;flex-shrink:0">
              <span>
                <span style="display:block;font-weight:600;font-size:var(--t-sm);color:var(--navy)">${esc(z.label)}</span>
                <span style="display:block;font-size:var(--t-xs);color:var(--muted);margin-top:2px">${esc(z.sub)}</span>
              </span>
            </label>`).join("")}
        </div>
      </div>

      <label class="field"><span class="lbl">Cuéntanos sobre tu trabajo</span><textarea class="inp" placeholder="Marcas que manejas, tus especialidades, garantías que ofreces..." maxlength="2000" name="description">${esc(d.description || "")}</textarea></label>
      <button type="submit" class="btn btn-navy full" style="padding:16px;font-size:var(--t-md)">${d.status === "activo" ? "Guardar cambios" : d.status === "rechazado" ? "Reenviar solicitud →" : "Enviar solicitud →"}</button>
      ${d.status !== "activo" ? `<p style="font-size:var(--t-xs);color:var(--muted);text-align:center">Registro gratuito. Te contactamos para activar tu perfil. Cualquiera podrá ver tu perfil y tus reseñas; tu teléfono, solo quien tenga cuenta.</p>` : ""}
      ${S.myTech.saved ? `<p style="font-size:var(--t-sm);color:var(--green);text-align:center;font-weight:600">✓ Cambios guardados</p>` : ""}
    </div>
  </form>`;
}

// Solicitudes que esperan algo del técnico: es nueva o falta su confirmación.
function needsTech(n) {
  if (n.status === "completado" || n.techDoneAt) return false;
  return n.status === "nueva" || n.status === undefined || !!n.clientDoneAt;
}

// Servicios que esperan algo del cliente: su confirmación o su reseña.
function needsClient(r) {
  return r.status === "completado" ? !r.reviewed : !!r.techDoneAt && !r.clientDoneAt;
}

function notifStatusLabel(status) {
  if (status === "completado") return { label: "Completado", cls: "sp-activo" };
  if (status === "en_proceso") return { label: "En proceso", cls: "sp-pendiente" };
  if (status === "atendida") return { label: "Atendida", cls: "sp-activo" }; // valor antiguo, por compatibilidad
  return { label: "Nueva", cls: "sp-pendiente" };
}

function NotificationsHTML() {
  const notifs = S.myTech.notifications || [];
  if (notifs.length === 0) {
    return `
    <div class="card-flat" style="padding:24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">
      Aún no tienes notificaciones de clientes. Aparecerán aquí cuando alguien te contacte desde TUCADI.
    </div>`;
  }
  const page = paginate("notifs", notifs, 10);
  return `
  <div>
    ${page.items.map(n => {
      const st = notifStatusLabel(n.status);
      const isOpen = n.status === "nueva" || n.status === undefined;
      const isDone = n.status === "completado";
      const waitsClient = !isDone && !!n.techDoneAt;
      const waitsTech = !isDone && !n.techDoneAt;
      return `
      <div class="notif-card ${needsTech(n) ? "nueva" : ""}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px">
          <div>
            <div style="font-weight:600;font-size:var(--t-sm);color:var(--navy)">${esc(n.clientName || "Cliente")}</div>
            <div style="font-size:var(--t-xs);color:var(--muted)">${esc(n.jobName || "Consulta general")}${n.jobPrice ? " · " + fmt(n.jobPrice) : ""}</div>
          </div>
          <span class="status-pill ${st.cls}">${st.label}</span>
        </div>
        ${n.description ? `<p style="font-size:var(--t-sm);color:var(--mid);line-height:1.6;margin-bottom:8px">${esc(n.description)}</p>` : ""}
        ${waitsTech && n.clientDoneAt ? `<p style="font-size:var(--t-xs);color:var(--mid);line-height:1.6;margin-bottom:8px">El cliente ya marcó el trabajo como terminado. Confírmalo para que pueda dejarte su reseña.</p>` : ""}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${isOpen && waitsTech && !n.clientDoneAt ? `<button class="btn btn-outline" style="font-size:var(--t-xs);padding:8px 12px" data-set-notif-status="${n.id}|en_proceso">Marcar en proceso</button>` : ""}
          ${waitsTech ? `<button class="btn btn-navy" style="font-size:var(--t-xs);padding:8px 12px" ${S.finish.busy ? "disabled" : ""} data-tech-finish="${n.id}">✓ ${n.clientDoneAt ? "Confirmar que terminó" : "Marcar como terminado"}</button>` : ""}
        </div>
        ${isDone && n.reviewed ? `<p style="font-size:var(--t-xs);color:var(--green);font-weight:600">✓ Servicio terminado. El cliente ya dejó su reseña.</p>` : ""}
        ${(isDone && !n.reviewed) || waitsClient ? `
          <p style="font-size:var(--t-xs);color:var(--mid);line-height:1.6;margin-bottom:8px">✓ ${waitsClient ? "Ya lo marcaste como terminado. Falta que el cliente lo confirme para poder dejar su reseña." : "Servicio terminado. Pídele su reseña: ayuda a que más clientes te elijan."}</p>
          <a class="btn btn-wa" style="font-size:var(--t-sm);padding:8px 16px" href="${esc(buildReviewLink(n))}" target="_blank" rel="noopener">${WA_SVG} ${waitsClient ? "Pedir confirmación y reseña" : "Pedir reseña por WhatsApp"}</a>
          <p style="font-size:var(--t-xs);color:var(--muted);margin-top:8px">WhatsApp te pedirá elegir el chat de ${esc(n.clientName || "tu cliente")}.</p>` : ""}
      </div>`;
    }).join("")}
    ${page.more}
  </div>`;
}

// Números reales del técnico, con lo que ya está cargado.
function TechSummaryHTML(tech) {
  const n = S.myTech.notifications;
  const done = n.filter(x => x.status === "completado").length;
  const stats = [
    [n.length, "Solicitudes recibidas"],
    [n.filter(needsTech).length, "Esperan tu respuesta"],
    [done, "Trabajos terminados"],
    [tech.reviewCount || 0, "Reseñas"],
  ];
  return `
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px">
    ${stats.map(([v, l]) => `
      <div class="card-flat" style="padding:16px;text-align:center">
        <div style="font-family:var(--fd);font-size:var(--t-2xl);font-weight:700;color:var(--navy)">${v}</div>
        <div style="font-size:var(--t-xs);color:var(--muted)">${l}</div>
      </div>`).join("")}
  </div>
  <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.7">${tech.reviewCount ? `Tu calificación es de ${Math.round((tech.ratingAvg || 0) * 10) / 10} de 5.` : "Tu calificación aparecerá con tu primera reseña. Pídela desde Notificaciones cuando termines un trabajo."}</p>`;
}

function serviceStatusInfo(status) {
  if (status === "completado") return { label: "Terminado", cls: "sp-activo" };
  if (status === "en_proceso") return { label: "En proceso", cls: "sp-pendiente" };
  if (status === "atendida") return { label: "Atendida", cls: "sp-activo" };
  return { label: "Solicitado", cls: "sp-pendiente" };
}

function MyServiceCardHTML(r) {
  const st = serviceStatusInfo(r.status);
  const canReview = r.status === "completado" && !r.reviewed;
  const isReviewing = S.reviewForm.openRequestId === r.id;

  const reviewSection = r.reviewed ? `
    <p style="font-size:var(--t-xs);color:var(--green);font-weight:600;margin-top:8px">✓ Ya dejaste tu reseña</p>`
    : canReview ? (isReviewing ? `
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border)">
        <label class="lbl">Tu calificación *</label>
        <div id="reviewStars" data-rating="${S.reviewForm.rating}" style="display:flex;gap:8px;margin:8px 0 16px">
          ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star-btn ${n <= S.reviewForm.rating ? "selected" : ""}" data-star="${n}" aria-label="${n} de 5 estrellas" style="background:none;border:none;cursor:pointer;font-size:var(--t-xl);color:var(--border);line-height:1">★</button>`).join("")}
        </div>
        <textarea class="inp" id="reviewComment" maxlength="2000" aria-label="Tu comentario" placeholder="Cuéntale a otros cómo te fue con este técnico" style="margin-bottom:16px;min-height:70px">${esc(S.reviewForm.comment)}</textarea>
        <div style="display:flex;gap:8px">
          <button class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px" ${S.reviewForm.submitting ? "disabled" : ""} data-submit-review="${r.id}|${r.technicianId}">${S.reviewForm.submitting ? "Enviando..." : "Enviar reseña"}</button>
          <button type="button" class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-review>Cancelar</button>
        </div>
      </div>` : `
      <button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px;margin-top:12px" data-toggle-review-form="${r.id}">✎ Dejar una reseña</button>`)
    : (r.status !== "completado" ? (r.clientDoneAt ? `
      <p style="font-size:var(--t-xs);color:var(--mid);margin-top:8px">✓ Ya lo marcaste como terminado. Podrás dejar tu reseña cuando el técnico también lo confirme.</p>` : `
      ${r.techDoneAt ? `<p style="font-size:var(--t-sm);color:var(--navy);margin-top:8px">El técnico marcó el trabajo como terminado. Confírmalo para dejar tu reseña.</p>` : ""}
      ${S.finish.confirmingId === r.id ? `
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border)">
        <p style="font-size:var(--t-sm);color:var(--navy);font-weight:600;margin-bottom:8px">¿El trabajo ya quedó terminado? No podrás deshacerlo.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px" ${S.finish.busy ? "disabled" : ""} data-confirm-finish="${r.id}">${S.finish.busy ? "Guardando..." : "Sí, ya terminó"}</button>
          <button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-finish>Todavía no</button>
        </div>
      </div>` : `
      <div><button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px;margin-top:12px" data-ask-finish="${r.id}">✓ El trabajo ya terminó</button></div>
      ${r.techDoneAt ? "" : `<p style="font-size:var(--t-xs);color:var(--muted);margin-top:8px">Podrás dejar tu reseña cuando tú y el técnico lo confirmen.</p>`}`}`) : "");

  return `
  <div class="req-card">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px">
      <div>
        <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(r.technicianName || "Técnico")}</div>
        <div style="font-size:var(--t-xs);color:var(--muted)">${esc(r.jobName || "Consulta general")}${r.jobPrice ? " · " + fmt(r.jobPrice) : ""}</div>
      </div>
      <span class="status-pill ${st.cls}">${st.label}</span>
    </div>
    ${r.description ? `<p style="font-size:var(--t-sm);color:var(--mid);line-height:1.6">${esc(r.description)}</p>` : ""}
    ${r.technicianId ? `<button class="btn btn-ghost" style="padding:0;font-size:var(--t-xs);color:var(--blue);margin-top:8px" data-nav="profile" data-id="${r.technicianId}">Ver perfil del técnico →</button>` : ""}
    ${reviewSection}
  </div>`;
}

function MyServicesHTML() {
  const list = S.myRequests.list || [];
  const page = paginate("myRequests", list, 10);
  return `
  <div>
    <div class="page-head">
      <div class="con">
        <h1>Mis servicios</h1>
        <p>Solicitudes que has hecho a técnicos en TUCADI</p>
      </div>
    </div>
    <div style="padding:24px 16px 56px">
      <div class="con" style="max-width:640px">
        ${S.reviewLink && !S.myRequests.loading ? `<div class="alert al-warn" style="margin-bottom:16px">No encontramos ese servicio en esta cuenta. Cierra sesión y entra con la cuenta que usaste para contactar al técnico.</div>` : ""}
        ${S.myRequests.loading ? `<div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">Cargando…</div>`
          : S.myRequests.error ? LoadErrorHTML("No pudimos cargar tus servicios.")
          : list.length === 0 ? `<div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)"><p style="margin-bottom:16px">Aún no has solicitado ningún servicio.</p><button class="btn btn-navy" data-nav="list">Ver técnicos</button></div>`
          : page.items.map(r => MyServiceCardHTML(r)).join("") + page.more
        }
      </div>
    </div>
  </div>`;
}

// ─── MI PERFIL (vista tipo perfil público, con edición por sección) ──────────────
function initialsOf(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
}

function MyProfileViewHTML(tech) {
  const editing = S.myTech.editSection;
  const initials = initialsOf(tech.name);
  const phone = tech.phone || S.myTech.contactPhone || "";

  // ── Encabezado: nombre / negocio / teléfono / experiencia ──
  const infoBlock = editing === "info" ? `
    <form class="card-flat profile-edit-card" id="editInfoForm">
      <div style="display:flex;flex-direction:column;gap:16px">
        <label class="field"><span class="lbl">Nombre completo *</span><input class="inp" required maxlength="100" autocomplete="name" name="name" value="${esc(tech.name || "")}"></label>
        <label class="field"><span class="lbl">Nombre del negocio</span><input class="inp" maxlength="100" autocomplete="organization" name="business" value="${esc(tech.business || "")}"></label>
        <label class="field"><span class="lbl">WhatsApp / Teléfono *</span><input class="inp" required type="tel" autocomplete="tel" maxlength="25" name="phone" value="${esc(phone)}"></label>
        <label class="field">
          <span class="lbl">Años de experiencia *</span>
          <select class="sel" required name="experience">
            ${EXP_OPTS.map(o => `<option ${tech.experience === o ? "selected" : ""}>${o}</option>`).join("")}
          </select>
        </label>
        <div style="display:flex;gap:8px">
          <button type="submit" class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px">Guardar</button>
          <button type="button" class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-edit-section>Cancelar</button>
        </div>
      </div>
    </form>` : `
    <div class="card-flat profile-edit-card">
      <button type="button" class="edit-pencil" data-toggle-edit-section="info" title="Editar información básica">${PENCIL_SVG}</button>
      <div style="display:flex;gap:16px;align-items:center">
        <div class="av av-lg" style="background:var(--navy)">${esc(initials)}</div>
        <div>
          <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:700;color:var(--navy)">${esc(tech.name)}</h2>
          ${tech.business ? `<div style="font-size:var(--t-sm);color:var(--mid)">${esc(tech.business)}</div>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <span class="badge b-amber">${esc(tech.experience || "—")}</span>
            <span class="badge b-navy">${esc(tech.category || "Aire acondicionado")}</span>
          </div>
        </div>
      </div>
      <div style="margin-top:12px;font-size:var(--t-sm);color:var(--mid)">📞 ${esc(phone || "—")} <span style="color:var(--muted)">· solo lo ve quien tiene cuenta</span></div>
    </div>`;

  // ── Servicios ──
  const knownServices = new Set(SERVICE_OPTS);
  const otherService = (tech.services || []).find(s => !knownServices.has(s)) || "";
  const servicesBlock = editing === "services" ? `
    <form class="card-flat profile-edit-card" id="editServicesForm">
      <label class="lbl">Servicios que ofreces *</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px">
        ${SERVICE_OPTS.map(s => `<button type="button" class="svc-btn ${(tech.services || []).includes(s) ? "selected" : ""}" data-service-toggle="${esc(s)}">${esc(s)}</button>`).join("")}
        <button type="button" class="svc-btn ${otherService ? "selected" : ""}" id="svcOtherToggle" data-service-toggle="Otro">Otro</button>
      </div>
      <input class="inp" id="svcOtherInput" maxlength="100" aria-label="Otro servicio que ofreces" placeholder="Describe el servicio adicional" style="margin-bottom:16px;display:${otherService ? "block" : "none"}" value="${esc(otherService)}">
      <div style="display:flex;gap:8px">
        <button type="submit" class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px">Guardar</button>
        <button type="button" class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-edit-section>Cancelar</button>
      </div>
    </form>` : `
    <div class="card-flat profile-edit-card">
      <button type="button" class="edit-pencil" data-toggle-edit-section="services" title="Editar servicios">${PENCIL_SVG}</button>
      <h3 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:8px">Servicios que ofrezco</h3>
      <div>${(tech.services || []).map(s => `<span class="stag">${esc(s)}</span>`).join(" ") || `<span style="font-size:var(--t-sm);color:var(--muted)">Sin servicios definidos</span>`}</div>
    </div>`;

  // ── Zonas ──
  const selZones = new Set(tech.zones || []);
  const zonesBlock = editing === "zones" ? `
    <form class="card-flat profile-edit-card" id="editZonesForm">
      <label class="lbl">Zona(s) de cobertura *</label>
      <div style="display:flex;flex-direction:column;gap:8px;margin:8px 0 16px">
        ${ZONE_OPTS.map(z => `
          <label class="card-flat" style="display:flex;gap:8px;align-items:flex-start;padding:12px 16px;cursor:pointer">
            <input type="checkbox" name="zone" value="${esc(z.label)}" ${selZones.has(z.label) ? "checked" : ""} style="margin-top:4px;flex-shrink:0">
            <span>
              <span style="display:block;font-weight:600;font-size:var(--t-sm);color:var(--navy)">${esc(z.label)}</span>
              <span style="display:block;font-size:var(--t-xs);color:var(--muted);margin-top:2px">${esc(z.sub)}</span>
            </span>
          </label>`).join("")}
      </div>
      <div style="display:flex;gap:8px">
        <button type="submit" class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px">Guardar</button>
        <button type="button" class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-edit-section>Cancelar</button>
      </div>
    </form>` : `
    <div class="card-flat profile-edit-card">
      <button type="button" class="edit-pencil" data-toggle-edit-section="zones" title="Editar zonas">${PENCIL_SVG}</button>
      <h3 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:8px">Zonas de cobertura</h3>
      <div>${(tech.zones || []).map(z => `<span class="zone-chip">${esc(z)}</span>`).join("") || `<span style="font-size:var(--t-sm);color:var(--muted)">Sin zonas definidas</span>`}</div>
    </div>`;

  // ── Descripción ──
  const descBlock = editing === "description" ? `
    <form class="card-flat profile-edit-card" id="editDescriptionForm">
      <label class="lbl" for="editDescription">Sobre tu trabajo</label>
      <textarea class="inp" id="editDescription" maxlength="2000" name="description" style="margin:8px 0 16px;min-height:100px" placeholder="Marcas que manejas, tus especialidades, garantías que ofreces...">${esc(tech.description || "")}</textarea>
      <div style="display:flex;gap:8px">
        <button type="submit" class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px">Guardar</button>
        <button type="button" class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-edit-section>Cancelar</button>
      </div>
    </form>` : `
    <div class="card-flat profile-edit-card">
      <button type="button" class="edit-pencil" data-toggle-edit-section="description" title="Editar descripción">${PENCIL_SVG}</button>
      <h3 style="font-family:var(--fd);font-size:var(--t-md);font-weight:600;color:var(--navy);margin-bottom:8px">Sobre mi trabajo</h3>
      <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.7">${esc(tech.description || "Aún no has agregado una descripción.")}</p>
    </div>`;

  return `
  <div>
    ${S.myTech.saved ? `<div class="alert al-green" style="margin-bottom:16px">✓ Cambios guardados</div>` : ""}
    <p style="font-size:var(--t-xs);color:var(--muted);margin-bottom:16px">Así es como los clientes ven tu perfil. Usa el ícono de lápiz para editar cada sección.</p>
    ${infoBlock}
    ${servicesBlock}
    ${zonesBlock}
    ${descBlock}

    <div class="danger-zone">
      ${S.myTech.confirmingDelete ? `
        <p style="font-size:var(--t-sm);color:#b91c1c;font-weight:600;margin-bottom:4px">¿Eliminar tu cuenta de técnico?</p>
        <p style="font-size:var(--t-xs);color:#7f1d1d;margin-bottom:12px">Se borrará tu perfil de TUCADI de forma permanente. Podrás volver a registrarte después si quieres.</p>
        <div style="display:flex;gap:8px">
          <button class="btn btn-danger" data-confirm-delete-account>Sí, eliminar mi cuenta</button>
          <button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-delete-account>Cancelar</button>
        </div>
      ` : `
        <p style="font-size:var(--t-sm);font-weight:600;color:var(--navy);margin-bottom:4px">Eliminar cuenta de técnico</p>
        <p style="font-size:var(--t-xs);color:var(--muted);margin-bottom:12px">Esto borra tu perfil de la plataforma de forma permanente.</p>
        <button class="btn-danger" style="border-radius:8px;cursor:pointer;font-family:var(--fb);font-weight:600" data-toggle-delete-account>Eliminar mi cuenta</button>
      `}
    </div>
  </div>`;
}

function SignupHTML() {
  const user = S.auth.user;

  if (S.myTech.loading) {
    return `<div style="padding:64px 16px;text-align:center;color:var(--muted)">Cargando tu perfil…</div>`;
  }
  // Sin esto, un técnico ya registrado vería el formulario de alta si falla la conexión.
  if (S.myTech.error) return `<div style="padding:40px 16px"><div class="con" style="max-width:520px">${LoadErrorHTML("No pudimos cargar tu perfil.")}</div></div>`;

  const tech = S.myTech.doc;

  // Sin registro previo → formulario de alta.
  if (!tech) {
    return `
    <div>
      <div class="page-head">
        <div class="con" style="max-width:580px">
          <span class="badge b-green" style="margin-bottom:12px">✓ Registro gratuito</span>
          <h1>Únete a TUCADI como técnico</h1>
          <p>Tú defines los precios. TUCADI te trae clientes reales que buscan a alguien de confianza.</p>
        </div>
      </div>
      <div style="padding:24px 16px 56px">
        <div class="con" style="max-width:580px">
          <div class="alert al-info" style="margin-bottom:24px">💡 Estamos en fase de prueba: registro gratis, sin comisión. Solo queremos validar si el modelo te sirve antes de construir esa parte.</div>
          ${RegistrationFormHTML(null)}
        </div>
      </div>
    </div>`;
  }

  // Solicitud enviada, esperando revisión.
  if (tech.status === "pendiente") {
    return `
    <div style="min-height:60vh;display:flex;align-items:center;justify-content:center;padding:24px">
      <div class="card-flat" style="text-align:center;max-width:420px;padding:32px 32px">
        <div style="font-size:var(--t-2xl);margin-bottom:16px">⏳</div>
        <h2 style="font-family:var(--fd);font-size:var(--t-xl);font-weight:700;color:var(--navy);margin-bottom:8px">Tu solicitud está en revisión</h2>
        <p style="font-size:var(--t-sm);color:var(--mid);line-height:1.7">Estamos revisando tu registro como técnico de ${esc(tech.category || "Aire acondicionado")}. Te avisaremos en cuanto sea aprobado.</p>
      </div>
    </div>`;
  }

  // Rechazado: revisa el periodo de espera.
  if (tech.status === "rechazado") {
    const nextDate = jsDate(tech.nextEligibleDate);
    const canReapply = !nextDate || nextDate.getTime() <= Date.now();
    return `
    <div style="padding:40px 16px 56px">
      <div class="con" style="max-width:520px">
        <div class="card-flat" style="padding:32px 24px;margin-bottom:24px">
          <div style="font-size:var(--t-2xl);margin-bottom:8px">✕</div>
          <h2 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:700;color:var(--navy);margin-bottom:8px">Tu solicitud no fue aprobada</h2>
          <p style="font-size:var(--t-sm);color:var(--mid);margin-bottom:4px"><strong>Motivo:</strong> ${esc(tech.rejectionReason || "No especificado")}</p>
          ${!canReapply ? `<p style="font-size:var(--t-sm);color:var(--muted);margin-top:8px">Podrás volver a enviar tu solicitud a partir del ${nextDate.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}.</p>` : `<p style="font-size:var(--t-sm);color:var(--green);margin-top:8px;font-weight:600">Ya puedes volver a enviar tu solicitud.</p>`}
        </div>
        ${canReapply ? RegistrationFormHTML(tech) : ""}
      </div>
    </div>`;
  }

  // Activo → editor de perfil + notificaciones de clientes.
  return `
  <div>
    <div class="page-head">
      <div class="con" style="max-width:640px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
        <div>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
            <h1>Mi perfil</h1>
            <span class="status-pill sp-activo">Activo</span>
          </div>
          <p>${esc(tech.name)} · ${esc(tech.category || "Aire acondicionado")}</p>
        </div>
        ${user && user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" style="width:44px;height:44px;border-radius:50%">` : ""}
      </div>
    </div>

    <div style="padding:24px 16px 56px">
      <div class="con" style="max-width:640px">
        <div class="tab-row" style="margin-bottom:24px">
          <button class="tab-btn ${S.signup.tab === "editar" ? "active" : ""}" data-signup-tab="editar">Editar información</button>
          <button class="tab-btn ${S.signup.tab === "notificaciones" ? "active" : ""}" data-signup-tab="notificaciones">
            Notificaciones ${S.myTech.notifications.filter(needsTech).length > 0 ? `<span class="badge b-amber" style="margin-left:4px">${S.myTech.notifications.filter(needsTech).length}</span>` : ""}
          </button>
          <button class="tab-btn ${S.signup.tab === "dashboard" ? "active" : ""}" data-signup-tab="dashboard">Resumen</button>
        </div>
        ${S.signup.tab === "notificaciones" ? NotificationsHTML()
          : S.signup.tab === "dashboard" ? TechSummaryHTML(tech)
          : MyProfileViewHTML(tech)}
      </div>
    </div>
  </div>`;
}

// ─── ADMIN PAGE ───────────────────────────────────────────────────────────────────
function AdminRequestCardHTML(r) {
  const isRejecting = S.admin.rejectingId === r.id;
  return `
  <div class="req-card">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px">
      <div>
        <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(r.name || "Sin nombre")}</div>
        <div style="font-size:var(--t-xs);color:var(--muted)">${esc(r.business || "")}</div>
      </div>
      <span class="status-pill sp-pendiente">Pendiente</span>
    </div>
    <div style="font-size:var(--t-sm);color:var(--mid);margin-bottom:8px">
      📞 ${esc(r.phone || "—")} · ${esc(r.experience || "—")} · ${esc(r.category || "Aire acondicionado")}
    </div>
    <div style="margin-bottom:8px">
      ${(r.services || []).map(s => `<span class="stag">${esc(s)}</span>`).join(" ")}
    </div>
    <div style="margin-bottom:8px">
      ${(r.zones || []).map(z => `<span class="zone-chip">${esc(z)}</span>`).join("")}
    </div>
    ${r.description ? `<p style="font-size:var(--t-sm);color:var(--mid);line-height:1.6;margin-bottom:8px">${esc(r.description)}</p>` : ""}
    <div style="font-size:var(--t-xs);color:var(--muted);margin-bottom:12px">Correo del solicitante: ${esc(r.submittedByEmail || "desconocido")}</div>

    <div style="display:flex;gap:8px">
      <button class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px" data-approve-request="${r.id}">✓ Aprobar</button>
      <button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-toggle-reject="${r.id}">${isRejecting ? "Cancelar" : "✕ Rechazar"}</button>
    </div>

    ${isRejecting ? `
      <div class="reject-form">
        <label class="lbl">Motivo del rechazo *</label>
        <textarea class="inp" id="rejectReason-${r.id}" placeholder="Ej. Faltan datos de contacto, zona fuera de cobertura..." style="margin-bottom:8px;min-height:64px"></textarea>
        <label class="lbl">Días de espera para volver a solicitar *</label>
        <input class="inp" type="number" min="1" id="rejectDays-${r.id}" value="14" style="margin-bottom:12px;max-width:140px">
        <button class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px" data-confirm-reject="${r.id}">Confirmar rechazo</button>
      </div>` : ""}
  </div>`;
}

function AdminActiveTechCardHTML(t) {
  const isDeleting = S.admin.deletingId === t.id;
  return `
  <div class="req-card">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px">
      <div style="display:flex;gap:12px;align-items:center">
        <div class="av" style="background:${t.avatarColor};width:40px;height:40px;font-size:var(--t-sm)">${esc(t.avatar)}</div>
        <div>
          <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(t.name)}</div>
          <div style="font-size:var(--t-xs);color:var(--muted)">${esc(t.business || "")}</div>
        </div>
      </div>
      <span class="status-pill sp-activo">Activo</span>
    </div>
    <div style="font-size:var(--t-sm);color:var(--mid);margin-bottom:8px">📞 ${esc(S.admin.contacts[t.id] || t.phone || "—")} · ${esc(t.experienceLabel || "—")}</div>
    <div style="margin-bottom:8px">${(t.services || []).map(s => `<span class="stag">${esc(s)}</span>`).join(" ")}</div>
    <div style="margin-bottom:12px">${(t.zones || []).map(z => `<span class="zone-chip">${esc(z)}</span>`).join("")}</div>

    ${isDeleting ? `
      <div class="reject-form" style="background:#fef2f2;border-color:#fecaca">
        <p style="font-size:var(--t-sm);color:#b91c1c;font-weight:600;margin-bottom:8px">¿Eliminar a ${esc(t.name)}? Esta acción no se puede deshacer.</p>
        <div style="display:flex;gap:8px">
          <button class="btn btn-danger" data-confirm-delete-tech="${t.id}">Sí, eliminar</button>
          <button class="btn btn-outline" style="font-size:var(--t-sm);padding:8px 16px" data-cancel-delete-tech>Cancelar</button>
        </div>
      </div>` : `
      <button class="btn btn-danger" style="font-size:var(--t-sm);padding:8px 16px" data-toggle-delete-tech="${t.id}">Eliminar técnico</button>`}
  </div>`;
}

function AdminReportCardHTML(r) {
  const resolved = r.status === "revisado";
  return `
  <div class="req-card">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px">
      <div>
        <div style="font-weight:700;font-size:var(--t-md);color:var(--navy)">${esc(r.technicianName || "Técnico")}</div>
        <div style="font-size:var(--t-xs);color:var(--muted)">Reportado por ${esc(r.reporterName || r.reporterEmail || "usuario anónimo")}</div>
      </div>
      <span class="status-pill ${resolved ? "sp-activo" : "sp-pendiente"}">${resolved ? "Revisado" : "Pendiente"}</span>
    </div>
    <div style="margin-bottom:8px">${(r.reasons || []).map(x => `<span class="stag">${esc(x)}</span>`).join(" ")}</div>
    ${r.technicianId ? `<button class="btn btn-ghost" style="padding:0;font-size:var(--t-xs);color:var(--blue);margin-bottom:8px" data-nav="profile" data-id="${r.technicianId}">Ver perfil del técnico →</button>` : ""}
    ${!resolved ? `<button class="btn btn-outline" style="font-size:var(--t-xs);padding:8px 12px" data-resolve-report="${r.id}">Marcar como revisado</button>` : ""}
  </div>`;
}

function ReportModalHTML() {
  if (!S.report.open) return "";
  return `
  <div class="report-modal-backdrop" data-report-backdrop>
    <div class="report-modal">
      <h3 style="font-family:var(--fd);font-size:var(--t-lg);font-weight:700;color:var(--navy);margin-bottom:4px">Reportar a ${esc(S.report.techName || "este técnico")}</h3>
      <p style="font-size:var(--t-xs);color:var(--muted);margin-bottom:16px">Selecciona lo que ocurrió. Tu reporte lo revisa el equipo de TUCADI.</p>
      <div>
        ${REPORT_REASONS.map(r => `
          <label class="report-reason-row ${S.report.selectedReasons.includes(r) ? "selected" : ""}" data-report-reason="${esc(r)}">
            <input type="checkbox" ${S.report.selectedReasons.includes(r) ? "checked" : ""}>
            <span style="font-size:var(--t-sm);color:var(--navy)">${esc(r)}</span>
          </label>`).join("")}
      </div>
      <div style="display:flex;gap:8px;margin-top:16px">
        <button class="btn btn-danger" style="flex:1;justify-content:center" ${S.report.submitting || S.report.selectedReasons.length === 0 ? "disabled" : ""} data-submit-report>${S.report.submitting ? "Enviando..." : "Enviar reporte"}</button>
        <button class="btn btn-outline" data-cancel-report>Cancelar</button>
      </div>
    </div>
  </div>`;
}

function pagedCards(key, list, card) {
  const page = paginate(key, list, 10);
  return page.items.map(card).join("") + page.more;
}

function BackupHTML() {
  const { busy, missing, message } = S.admin.backup;
  return `
  <div class="req-card">
    <h2 style="font-family:var(--fd);font-size:var(--t-lg);color:var(--navy);margin-bottom:8px">Guardar una copia</h2>
    <p style="font-size:var(--t-sm);color:var(--mid);margin-bottom:16px">Descarga técnicos, solicitudes, reseñas y reportes en un archivo. Lleva teléfonos y correos: guárdalo en un lugar privado y no lo compartas. Haz una copia cada semana.</p>
    <button class="btn btn-navy" ${busy ? "disabled" : ""} data-download-backup>${busy ? "Un momento..." : "Descargar copia"}</button>
  </div>
  <div class="req-card">
    <h2 style="font-family:var(--fd);font-size:var(--t-lg);color:var(--navy);margin-bottom:8px">Recuperar desde una copia</h2>
    <p style="font-size:var(--t-sm);color:var(--mid);margin-bottom:16px">Regresa solo lo que se borró. Lo que hoy existe se queda como está.</p>
    ${missing && missing.length > 0 ? `
      <div class="reject-form" style="margin:0">
        <p style="font-size:var(--t-sm);color:var(--navy);margin-bottom:12px">Se van a recuperar ${missing.length} registro${missing.length !== 1 ? "s" : ""}: ${esc(backupSummary(missing))}. Si alguien eliminó su cuenta a propósito después de esta copia, también regresará.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-navy" ${busy ? "disabled" : ""} data-confirm-restore>${busy ? "Recuperando..." : "Sí, recuperar"}</button>
          <button class="btn btn-outline" ${busy ? "disabled" : ""} data-cancel-restore>Cancelar</button>
        </div>
      </div>` : `
      <label class="field"><span class="lbl">Archivo de la copia</span><input class="inp" type="file" id="restoreFile" accept=".json,application/json" ${busy ? "disabled" : ""}></label>`}
  </div>
  ${message ? `<div class="alert al-info" role="status">${esc(message)}</div>` : ""}`;
}

function AdminHTML() {
  const reqs = S.admin.requests;
  const activeTechs = S.activeTechs;
  const unpublished = activeTechs.filter(t => !t.isPublic).length + S.admin.privateReviews.length;
  return `
  <div>
    <div class="page-head">
      <div class="con">
        <h1>Panel de administrador</h1>
        <p>Gestión de técnicos de TUCADI</p>
      </div>
    </div>

    <div style="padding:24px 16px 56px">
      <div class="con" style="max-width:760px">
        ${S.admin.error ? `<div class="alert al-warn" style="margin-bottom:24px">No se pudo leer parte de la información, así que puede faltar algo aquí. Revisa tu internet y que las reglas de Firebase sean las más recientes.</div>` : ""}
        ${unpublished > 0 ? `
        <div class="alert al-warn" style="margin-bottom:24px">
          <p style="margin-bottom:8px">Faltan ${unpublished} ficha${unpublished !== 1 ? "s" : ""} o reseña${unpublished !== 1 ? "s" : ""} por abrir a quien no tiene cuenta. Al abrirlas se borran los correos, los teléfonos quedan solo para personas con cuenta y los clientes aparecen con su nombre y una inicial.</p>
          <button class="btn btn-navy" style="font-size:var(--t-sm);padding:8px 16px" ${S.admin.publishing ? "disabled" : ""} data-open-directory>${S.admin.publishing ? "Abriendo..." : "Abrir directorio"}</button>
        </div>` : ""}
        <div class="tab-row" style="margin-bottom:24px">
          <button class="tab-btn ${S.admin.tab === "solicitudes" ? "active" : ""}" data-admin-tab="solicitudes">
            Solicitudes ${reqs.length > 0 ? `<span class="badge b-amber" style="margin-left:4px">${reqs.length}</span>` : ""}
          </button>
          <button class="tab-btn ${S.admin.tab === "activos" ? "active" : ""}" data-admin-tab="activos">
            Técnicos activos ${activeTechs.length > 0 ? `<span class="badge b-green" style="margin-left:4px">${activeTechs.length}</span>` : ""}
          </button>
          <button class="tab-btn ${S.admin.tab === "reportes" ? "active" : ""}" data-admin-tab="reportes">
            Reportes ${S.admin.reports.filter(r => r.status !== "revisado").length > 0 ? `<span class="badge b-amber" style="margin-left:4px">${S.admin.reports.filter(r => r.status !== "revisado").length}</span>` : ""}
          </button>
          <button class="tab-btn ${S.admin.tab === "respaldo" ? "active" : ""}" data-admin-tab="respaldo">Respaldo</button>
        </div>

        ${S.admin.tab === "respaldo" ? BackupHTML()
          : S.admin.tab === "activos"
          ? (activeTechs.length === 0
              ? `<div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">Aún no hay técnicos activos.</div>`
              : pagedCards("activos", activeTechs, t => AdminActiveTechCardHTML(t)))
          : S.admin.tab === "reportes"
          ? (S.admin.reports.length === 0
              ? `<div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">No hay reportes de técnicos.</div>`
              : pagedCards("reportes", S.admin.reports, r => AdminReportCardHTML(r)))
          : (reqs.length === 0
              ? `<div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">No hay solicitudes pendientes por revisar.</div>`
              : pagedCards("solicitudes", reqs, r => AdminRequestCardHTML(r)))
        }
      </div>
    </div>
  </div>`;
}

// ─── APP RENDER ──────────────────────────────────────────────────────────────────
function pageHTML() {
  switch (S.page) {
    case "home": return HomeHTML();
    case "how": return HowHTML();
    case "list": return ListHTML();
    case "profile": return ProfileHTML();
    case "eval": return RequestHTML();
    case "signup": return SignupHTML();
    case "admin": return isAdmin(S.auth.user) ? AdminHTML() : HomeHTML();
    case "myservices": return MyServicesHTML();
    default: return HomeHTML();
  }
}

const PAGE_TITLES = {
  list: "Técnicos disponibles", how: "¿Cómo funciona?", eval: "Solicitar servicio", signup: "Soy técnico",
  admin: "Administración", myservices: "Mis servicios", login: "Iniciar sesión",
};
const HOME_TITLE = document.title;

function renderApp() {
  const root = document.getElementById("root");
  const pageName = S.page === "profile" ? allTechnicians().find(t => t.id === S.eid)?.name : PAGE_TITLES[S.page];
  document.title = pageName ? `${pageName} · TUCADI` : HOME_TITLE;

  // La portada no espera a saber si hay sesión; el enlace de reseña sí.
  if (S.auth.loading && S.reviewLink) {
    root.innerHTML = `<div class="login-gate"><div style="color:white;font-family:var(--fd);font-size:var(--t-md)">Cargando…</div></div>`;
    return;
  }

  if (S.page === "login") {
    root.innerHTML = LoginGateHTML();
    const btn = document.getElementById("googleSignInBtn");
    if (btn) btn.addEventListener("click", doGoogleSignIn);
    const emailForm = document.getElementById("emailAuthForm");
    if (emailForm) {
      emailForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(emailForm);
        doEmailAuthSubmit(S.auth.mode === "signup" ? "signup" : "signin", {
          name: (fd.get("name") || "").toString().trim(),
          email: (fd.get("email") || "").toString().trim(),
          password: (fd.get("password") || "").toString(),
        });
      });
    }
    const forgotBtn = document.getElementById("forgotPasswordBtn");
    if (forgotBtn) {
      forgotBtn.addEventListener("click", () => {
        const emailInput = emailForm ? emailForm.querySelector('[name="email"]') : null;
        doPasswordReset(emailInput ? emailInput.value.trim() : "");
      });
    }
    return;
  }

  root.innerHTML = `${NavHTML()}<main>${pageHTML()}</main>${FooterHTML()}${ReportModalHTML()}`;

  const menuBtn = document.getElementById("userMenuBtn");
  if (menuBtn) menuBtn.addEventListener("click", (e) => { e.stopPropagation(); S.auth.menuOpen = !S.auth.menuOpen; renderApp(); });
  const signOutBtn = document.getElementById("signOutBtn");
  if (signOutBtn) signOutBtn.addEventListener("click", doSignOut);
}

// ─── PARTIAL UPDATES ─────────────────────────────────────────────────────────────
// Cuando llegan datos nuevos de la base. Repintar borra lo que la persona está
// escribiendo, así que con un formulario abierto se espera a su siguiente acción.
function renderData() {
  if (document.activeElement?.matches("[data-list-search]")) { updateTechResults(); return; }
  const tech = document.getElementById("reqDesc") && allTechnicians().find(t => t.id === S.eid);
  if (tech) { document.getElementById("sendBox").innerHTML = SendBoxHTML(tech); return; }
  if (document.querySelector("#root form, #reviewComment, .reject-form textarea")) return;
  renderApp();
}

// Listas largas por partes: devuelve lo visible y el botón "Ver más".
function paginate(key, list, size) {
  const shown = S.shown[key] || size;
  const more = list.length > shown
    ? `<div style="text-align:center;margin-top:24px"><button class="btn btn-outline" data-more="${key}|${shown + size}">Ver más (${list.length - shown})</button></div>`
    : "";
  return { items: list.slice(0, shown), more };
}

function LoadErrorHTML(text) {
  return `
  <div class="card-flat" style="padding:40px 24px;text-align:center;color:var(--muted);font-size:var(--t-sm)">
    <p style="margin-bottom:16px">${text} Revisa tu internet e intenta de nuevo.</p>
    <button class="btn btn-outline" data-reload>Volver a cargar</button>
  </div>`;
}

function updateTechResults() {
  const el = document.getElementById("techResults");
  if (el) el.innerHTML = TechResultsHTML();
}

// ─── EVENT DELEGATION ────────────────────────────────────────────────────────────
document.addEventListener("click", (e) => {
  if (S.auth.menuOpen && !e.target.closest("#userMenuBtn") && !e.target.closest(".user-menu")) {
    S.auth.menuOpen = false;
    renderApp();
  }

  if (S.report.menuOpenForId && !e.target.closest("[data-toggle-report-menu]") && !e.target.closest(".report-menu")) {
    S.report.menuOpenForId = null;
    renderApp();
  }

  const authModeEl = e.target.closest("[data-auth-mode]");
  if (authModeEl) {
    S.auth.mode = authModeEl.getAttribute("data-auth-mode") === "signup" ? "signup" : "signin";
    S.auth.error = "";
    renderApp();
    return;
  }

  if (e.target.closest("[data-reload]")) {
    location.reload();
    return;
  }

  const moreEl = e.target.closest("[data-more]");
  if (moreEl) {
    const [key, count] = moreEl.getAttribute("data-more").split("|");
    S.shown[key] = Number(count);
    if (key === "list") updateTechResults();
    else renderApp();
    return;
  }

  const retryReviewsEl = e.target.closest("[data-retry-reviews]");
  if (retryReviewsEl) {
    fetchProfileReviews(retryReviewsEl.getAttribute("data-retry-reviews"));
    return;
  }

  if (e.target.closest("[data-login]")) {
    askLogin("", S.page);
    return;
  }

  if (e.target.closest("[data-login-back]")) {
    clearReviewLink();
    S.page = S.auth.backTo || "home";
    renderApp();
    window.scrollTo({ top: 0 });
    return;
  }

  if (e.target.closest("[data-login-to-request]")) {
    askLogin("Inicia sesión o crea tu cuenta para enviar tu solicitud. Ya guardamos lo que escribiste.", "eval");
    return;
  }

  const retryContactEl = e.target.closest("[data-retry-contact]");
  if (retryContactEl) {
    loadContact(retryContactEl.getAttribute("data-retry-contact"));
    renderApp();
    return;
  }

  const askFinishEl = e.target.closest("[data-ask-finish]");
  if (askFinishEl) {
    S.finish.confirmingId = askFinishEl.getAttribute("data-ask-finish");
    renderApp();
    return;
  }

  if (e.target.closest("[data-cancel-finish]")) {
    S.finish.confirmingId = null;
    renderApp();
    return;
  }

  const confirmFinishEl = e.target.closest("[data-confirm-finish]");
  if (confirmFinishEl) {
    finishService(confirmFinishEl.getAttribute("data-confirm-finish"), "clientDoneAt");
    return;
  }

  const techFinishEl = e.target.closest("[data-tech-finish]");
  if (techFinishEl) {
    finishService(techFinishEl.getAttribute("data-tech-finish"), "techDoneAt");
    return;
  }

  const navEl = e.target.closest("[data-nav]");
  if (navEl) {
    clearReviewLink();
    const target = navEl.getAttribute("data-nav");
    const idAttr = navEl.getAttribute("data-id");
    nav(target, idAttr || null);
    return;
  }

  const hamburgerEl = e.target.closest("[data-toggle-mobile-menu]");
  if (hamburgerEl) {
    S.ui.mobileMenuOpen = !S.ui.mobileMenuOpen;
    renderApp();
    return;
  }

  const bellEl = e.target.closest("[data-open-notifications]");
  if (bellEl) {
    const isActiveTech = S.myTech.doc && S.myTech.doc.status === "activo";
    const techNewNotifCount = isActiveTech ? S.myTech.notifications.filter(needsTech).length : 0;
    if (techNewNotifCount > 0) {
      S.signup.tab = "notificaciones";
      S.page = "signup";
    } else {
      S.page = "myservices";
    }
    renderApp();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  const reqJobEl = e.target.closest("[data-toggle-request-job]");
  if (reqJobEl) {
    const jobId = reqJobEl.getAttribute("data-toggle-request-job");
    S.request.selectedJob = S.request.selectedJob === jobId ? null : jobId;
    renderApp();
    return;
  }

  const toggleJobEl = e.target.closest("[data-toggle-job]");
  if (toggleJobEl) {
    const jobId = toggleJobEl.getAttribute("data-toggle-job");
    S.profile.selJob = S.profile.selJob === jobId ? null : jobId;
    renderApp();
    return;
  }

  const waContactEl = e.target.closest("[data-wa-contact]");
  if (waContactEl) {
    const techId = waContactEl.getAttribute("data-wa-contact");
    const tech = allTechnicians().find(t => t.id === techId);
    const phone = S.contact.techId === techId ? S.contact.phone : "";
    if (!tech || !phone) return;
    const job = tech.jobs.find(j => j.id === S.request.selectedJob) || null;
    const desc = document.getElementById("reqDesc")?.value || "";
    window.open(buildWaLink(tech, phone, job, desc), "_blank", "noopener");

    // Registra la solicitud para que el técnico la vea en "Mi perfil → Notificaciones"
    // y el cliente en "Mis servicios", con estatus que se actualiza conforme avanza.
    // Volver a tocar el botón abre WhatsApp otra vez, pero no repite la solicitud.
    const clientUser = auth.currentUser;
    const repeated = S.myRequests.list.some(r => r.technicianId === tech.id && r.status !== "completado"
      && r.description === desc && r.jobName === (job ? job.name : null)
      && (!r.createdAt || Date.now() - jsDateMillis(r.createdAt) < 24 * 60 * 60 * 1000));
    if (repeated) return;
    addDoc(collection(db, "solicitudes_clientes"), {
      technicianId: tech.id,
      technicianPhone: phone,
      technicianName: tech.name,
      jobName: job ? job.name : null,
      jobPrice: job ? job.price : null,
      description: desc || "",
      clientName: clientUser ? (clientUser.displayName || "") : "",
      clientEmail: clientUser ? (clientUser.email || "") : "",
      clientUid: clientUser ? clientUser.uid : null,
      status: "nueva",
      reviewed: false,
      createdAt: serverTimestamp(),
    }).catch(err => {
      console.error("Error guardando notificación de cliente:", err);
      alert("Puedes seguir por WhatsApp, pero tu solicitud no quedó guardada en Mis servicios. Toca el botón otra vez para guardarla.");
    });
    return;
  }

  const signupTabEl = e.target.closest("[data-signup-tab]");
  if (signupTabEl) {
    S.signup.tab = signupTabEl.getAttribute("data-signup-tab");
    renderApp();
    return;
  }

  const adminTabEl = e.target.closest("[data-admin-tab]");
  if (adminTabEl) {
    S.admin.tab = adminTabEl.getAttribute("data-admin-tab");
    S.admin.rejectingId = null;
    S.admin.deletingId = null;
    renderApp();
    return;
  }

  if (e.target.closest("[data-download-backup]")) {
    downloadBackup();
    return;
  }

  if (e.target.closest("[data-confirm-restore]")) {
    restoreMissing();
    return;
  }

  if (e.target.closest("[data-cancel-restore]")) {
    S.admin.backup.missing = null;
    renderApp();
    return;
  }

  if (e.target.closest("[data-open-directory]")) {
    openDirectory();
    return;
  }

  const approveEl = e.target.closest("[data-approve-request]");
  if (approveEl) {
    const id = approveEl.getAttribute("data-approve-request");
    approveEl.disabled = true;
    const batch = writeBatch(db);
    publishTech(batch, id, S.admin.requests.find(r => r.id === id)?.phone, {
      status: "activo",
      approvedAt: serverTimestamp(),
      rejectionReason: null,
      nextEligibleDate: null,
    });
    batch.commit().then(renderApp).catch(err => { console.error("Error aprobando técnico:", err); alert(plainError("No se pudo aprobar.", err)); approveEl.disabled = false; });
    return;
  }

  const toggleRejectEl = e.target.closest("[data-toggle-reject]");
  if (toggleRejectEl) {
    const id = toggleRejectEl.getAttribute("data-toggle-reject");
    S.admin.rejectingId = S.admin.rejectingId === id ? null : id;
    renderApp();
    return;
  }

  const confirmRejectEl = e.target.closest("[data-confirm-reject]");
  if (confirmRejectEl) {
    const id = confirmRejectEl.getAttribute("data-confirm-reject");
    const reasonEl = document.getElementById(`rejectReason-${id}`);
    const daysEl = document.getElementById(`rejectDays-${id}`);
    const reason = reasonEl ? reasonEl.value.trim() : "";
    const days = daysEl ? parseInt(daysEl.value, 10) : 14;
    if (!reason) { alert("Escribe un motivo de rechazo."); return; }
    if (!days || days < 1) { alert("Indica un número válido de días."); return; }
    confirmRejectEl.disabled = true;
    const nextEligibleDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    updateDoc(doc(db, "tecnicos", id), {
      status: "rechazado",
      rejectionReason: reason,
      nextEligibleDate,
      rejectedAt: serverTimestamp(),
    }).then(() => { S.admin.rejectingId = null; renderApp(); }).catch(err => { console.error("Error rechazando técnico:", err); alert(plainError("No se pudo rechazar.", err)); confirmRejectEl.disabled = false; });
    return;
  }

  const setNotifStatusEl = e.target.closest("[data-set-notif-status]");
  if (setNotifStatusEl) {
    const [id, newStatus] = setNotifStatusEl.getAttribute("data-set-notif-status").split("|");
    setNotifStatusEl.disabled = true;
    updateDoc(doc(db, "solicitudes_clientes", id), { status: newStatus })
      .catch(err => { console.error("Error actualizando notificación:", err); setNotifStatusEl.disabled = false; alert(plainError("No se pudo cambiar el estado.", err)); });
    return;
  }

  const toggleDeleteTechEl = e.target.closest("[data-toggle-delete-tech]");
  if (toggleDeleteTechEl) {
    S.admin.deletingId = toggleDeleteTechEl.getAttribute("data-toggle-delete-tech");
    renderApp();
    return;
  }

  const cancelDeleteTechEl = e.target.closest("[data-cancel-delete-tech]");
  if (cancelDeleteTechEl) {
    S.admin.deletingId = null;
    renderApp();
    return;
  }

  const confirmDeleteTechEl = e.target.closest("[data-confirm-delete-tech]");
  if (confirmDeleteTechEl) {
    const id = confirmDeleteTechEl.getAttribute("data-confirm-delete-tech");
    confirmDeleteTechEl.disabled = true;
    deleteTech(id, S.activeTechs.some(t => t.id === id && t.isPublic))
      .then(() => { S.admin.deletingId = null; })
      .catch(err => {
        console.error("Error eliminando técnico:", err);
        alert(plainError("No se pudo eliminar.", err));
        confirmDeleteTechEl.disabled = false;
      });
    return;
  }

  const toggleReportMenuEl = e.target.closest("[data-toggle-report-menu]");
  if (toggleReportMenuEl) {
    const id = toggleReportMenuEl.getAttribute("data-toggle-report-menu");
    S.report.menuOpenForId = S.report.menuOpenForId === id ? null : id;
    renderApp();
    return;
  }

  const openReportEl = e.target.closest("[data-open-report]");
  if (openReportEl) {
    if (!S.auth.user) {
      askLogin("Inicia sesión para reportar a este técnico.", "profile");
      return;
    }
    const [id, name] = openReportEl.getAttribute("data-open-report").split("|");
    S.report = { open: true, techId: id, techName: name, selectedReasons: [], submitting: false, menuOpenForId: null };
    renderApp();
    return;
  }

  const reportReasonEl = e.target.closest("[data-report-reason]");
  if (reportReasonEl) {
    const reason = reportReasonEl.getAttribute("data-report-reason");
    const idx = S.report.selectedReasons.indexOf(reason);
    if (idx >= 0) S.report.selectedReasons.splice(idx, 1);
    else S.report.selectedReasons.push(reason);
    renderApp();
    return;
  }

  const submitReportEl = e.target.closest("[data-submit-report]");
  if (submitReportEl) {
    submitReport();
    return;
  }

  const cancelReportEl = e.target.closest("[data-cancel-report]");
  if (cancelReportEl) {
    closeReportModal();
    return;
  }

  const reportBackdropEl = e.target.closest("[data-report-backdrop]");
  if (reportBackdropEl && e.target === reportBackdropEl) {
    closeReportModal();
    return;
  }

  const resolveReportEl = e.target.closest("[data-resolve-report]");
  if (resolveReportEl) {
    const id = resolveReportEl.getAttribute("data-resolve-report");
    resolveReportEl.disabled = true;
    updateDoc(doc(db, "reportes_tecnicos", id), { status: "revisado", resolvedAt: serverTimestamp() })
      .catch(err => { console.error("Error actualizando reporte:", err); resolveReportEl.disabled = false; alert(plainError("No se pudo marcar como revisado.", err)); });
    return;
  }

  const toggleReviewFormEl = e.target.closest("[data-toggle-review-form]");
  if (toggleReviewFormEl) {
    openReviewForm(toggleReviewFormEl.getAttribute("data-toggle-review-form"));
    renderApp();
    return;
  }

  const cancelReviewEl = e.target.closest("[data-cancel-review]");
  if (cancelReviewEl) {
    openReviewForm(null);
    renderApp();
    return;
  }

  const starBtnEl = e.target.closest("[data-star]");
  if (starBtnEl) {
    const n = parseInt(starBtnEl.getAttribute("data-star"), 10);
    const container = document.getElementById("reviewStars");
    if (container) {
      container.dataset.rating = String(n);
      container.querySelectorAll("[data-star]").forEach(btn => {
        const v = parseInt(btn.getAttribute("data-star"), 10);
        btn.classList.toggle("selected", v <= n);
      });
    }
    return;
  }

  const submitReviewEl = e.target.closest("[data-submit-review]");
  if (submitReviewEl) {
    const [requestId, techId] = submitReviewEl.getAttribute("data-submit-review").split("|");
    const container = document.getElementById("reviewStars");
    const rating = container ? parseInt(container.dataset.rating, 10) : 0;
    const comment = document.getElementById("reviewComment")?.value.trim() || "";
    if (!rating || rating < 1) { alert("Selecciona una calificación de 1 a 5 estrellas."); return; }
    submitReview(techId, requestId, rating, comment);
    return;
  }

  const toggleEditSectionEl = e.target.closest("[data-toggle-edit-section]");
  if (toggleEditSectionEl) {
    S.myTech.editSection = toggleEditSectionEl.getAttribute("data-toggle-edit-section");
    S.myTech.saved = false;
    renderApp();
    return;
  }

  const cancelEditSectionEl = e.target.closest("[data-cancel-edit-section]");
  if (cancelEditSectionEl) {
    S.myTech.editSection = null;
    renderApp();
    return;
  }

  const toggleDeleteAccountEl = e.target.closest("[data-toggle-delete-account]");
  if (toggleDeleteAccountEl) {
    S.myTech.confirmingDelete = true;
    renderApp();
    return;
  }

  const cancelDeleteAccountEl = e.target.closest("[data-cancel-delete-account]");
  if (cancelDeleteAccountEl) {
    S.myTech.confirmingDelete = false;
    renderApp();
    return;
  }

  const confirmDeleteAccountEl = e.target.closest("[data-confirm-delete-account]");
  if (confirmDeleteAccountEl) {
    if (!S.myTech.doc) return;
    confirmDeleteAccountEl.disabled = true;
    deleteTech(S.myTech.doc.id, S.myTech.doc.publico === true)
      .then(() => {
        S.myTech.confirmingDelete = false;
        nav("home");
      })
      .catch(err => {
        console.error("Error eliminando cuenta de técnico:", err);
        alert(plainError("No se pudo eliminar tu cuenta.", err));
        confirmDeleteAccountEl.disabled = false;
      });
    return;
  }

  const filterToggleEl = e.target.closest("[data-filter-toggle]");
  if (filterToggleEl) {
    S.list.open = !S.list.open;
    renderApp();
    return;
  }

  const filterClearEl = e.target.closest("[data-filter-clear]");
  if (filterClearEl) {
    S.list.search = "";
    S.list.svc = "";
    S.list.zone = "";
    S.list.rating = "";
    delete S.shown.list;
    renderApp();
    return;
  }

  const svcToggleEl = e.target.closest("[data-service-toggle]");
  if (svcToggleEl) {
    svcToggleEl.classList.toggle("selected");
    if (svcToggleEl.id === "svcOtherToggle") {
      const otherInput = document.getElementById("svcOtherInput");
      if (otherInput) {
        const show = svcToggleEl.classList.contains("selected");
        otherInput.style.display = show ? "block" : "none";
        if (show) otherInput.focus();
        else otherInput.value = "";
      }
    }
    return;
  }

  const catSelectEl = e.target.closest("[data-category-select]");
  if (catSelectEl) {
    // Solo hay una categoría activa por ahora (Aire acondicionado); no hace falta alternar.
    return;
  }
});

// "error" no burbujea, por eso se escucha en la fase de captura.
document.addEventListener("error", (e) => {
  if (e.target instanceof HTMLImageElement && e.target.hasAttribute("data-hide-on-error")) e.target.remove();
}, true);

let searchTimer = null;
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-list-search]")) {
    S.list.search = e.target.value;
    delete S.shown.list;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(updateTechResults, 250); // espera a que termine de escribir
  }
  if (e.target.id === "reqDesc") S.request.description = e.target.value;
  if (e.target.closest("#emailAuthForm") && e.target.name !== "password") S.auth.draft[e.target.name] = e.target.value;
});

document.addEventListener("change", (e) => {
  if (e.target.matches("[data-list-svc], [data-list-zone], [data-list-rating]")) delete S.shown.list;
  if (e.target.id === "restoreFile") { readBackupFile(e.target.files[0]); return; }
  if (e.target.matches("[data-list-svc]")) { S.list.svc = e.target.value; renderApp(); }
  if (e.target.matches("[data-list-zone]")) { S.list.zone = e.target.value; renderApp(); }
  if (e.target.matches("[data-list-rating]")) { S.list.rating = e.target.value; renderApp(); }
});

document.addEventListener("submit", async (e) => {
  // ── Mini-formas de edición por sección en "Mi perfil" ──
  if (["editInfoForm", "editServicesForm", "editZonesForm", "editDescriptionForm"].includes(e.target.id)) {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const techId = S.myTech.doc ? S.myTech.doc.id : null;
    if (!techId) return;

    let payload = {};
    if (form.id === "editInfoForm") {
      payload = {
        name: form.name.value.trim(),
        business: form.business.value.trim(),
        phone: form.phone.value.trim(),
        experience: form.experience.value,
      };
      if (!payload.name || !payload.phone) { alert("Nombre y teléfono son obligatorios."); return; }
    } else if (form.id === "editServicesForm") {
      let services = Array.from(form.querySelectorAll("[data-service-toggle].selected"))
        .map(b => b.getAttribute("data-service-toggle"));
      const otherInput = document.getElementById("svcOtherInput");
      const otherText = otherInput ? otherInput.value.trim() : "";
      if (services.includes("Otro")) {
        services = services.filter(s => s !== "Otro");
        if (otherText) services.push(otherText);
      }
      payload = { services };
    } else if (form.id === "editZonesForm") {
      const zones = Array.from(form.querySelectorAll('input[name="zone"]:checked')).map(cb => cb.value);
      if (zones.length === 0) { alert("Selecciona al menos una zona."); return; }
      payload = { zones };
    } else if (form.id === "editDescriptionForm") {
      payload = { description: form.description.value.trim() };
    }

    const formError = techFormError(payload);
    if (formError) { alert(formError); return; }

    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Guardando..."; }
    try {
      // En una ficha pública el teléfono se guarda aparte, en contactos_tecnicos.
      const batch = writeBatch(db);
      if (S.myTech.doc.publico && payload.phone) {
        batch.set(doc(db, "contactos_tecnicos", techId), { phone: payload.phone });
        delete payload.phone;
      }
      batch.update(doc(db, "tecnicos", techId), payload);
      await batch.commit();
      S.myTech.editSection = null;
      S.myTech.saved = true;
      renderApp();
    } catch (err) {
      console.error("Error guardando sección de perfil:", err);
      alert(plainError("No se pudo guardar.", err));
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Guardar"; }
    }
    return;
  }

  if (e.target.id !== "signupForm") return;
  e.preventDefault();

  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');
  let selectedServices = Array.from(form.querySelectorAll("[data-service-toggle].selected"))
    .map(b => b.getAttribute("data-service-toggle"));
  const otherText = form.serviceOther ? form.serviceOther.value.trim() : "";
  if (selectedServices.includes("Otro")) {
    selectedServices = selectedServices.filter(s => s !== "Otro");
    if (otherText) selectedServices.push(otherText);
  }
  const selectedZones = Array.from(form.querySelectorAll('input[name="zone"]:checked')).map(cb => cb.value);

  const formError = techFormError({ phone: form.phone.value.trim(), services: selectedServices });
  if (formError) { alert(formError); return; }
  if (selectedZones.length === 0) {
    alert("Selecciona al menos una zona de cobertura.");
    return;
  }

  const existingTech = S.myTech.doc;
  const isEditingActive = existingTech && existingTech.status === "activo";
  const isReapplying = existingTech && existingTech.status === "rechazado";
  const originalLabel = submitBtn ? submitBtn.textContent : "";

  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = isEditingActive ? "Guardando..." : "Enviando..."; }

  const payload = {
    name: form.name.value.trim(),
    business: form.business.value.trim(),
    phone: form.phone.value.trim(),
    experience: form.experience.value,
    category: form.category.value,
    services: selectedServices,
    zones: selectedZones,
    description: form.description.value.trim(),
  };

  try {
    if (isEditingActive) {
      // Técnico activo editando su propia información.
      await updateDoc(doc(db, "tecnicos", existingTech.id), payload);
      S.myTech.saved = true;
    } else if (isReapplying) {
      // Reenvío tras un rechazo: vuelve a quedar pendiente de revisión.
      await updateDoc(doc(db, "tecnicos", existingTech.id), {
        ...payload,
        status: "pendiente",
        rejectionReason: null,
        nextEligibleDate: null,
        resubmittedAt: serverTimestamp(),
      });
    } else {
      // Alta nueva. El id es la cuenta: las reglas permiten un solo registro por persona.
      await setDoc(doc(db, "tecnicos", auth.currentUser.uid), {
        ...payload,
        status: "pendiente",
        createdAt: serverTimestamp(),
        submittedBy: auth.currentUser.uid,
        submittedByEmail: auth.currentUser.email,
      });
    }
    renderApp();
  } catch (err) {
    console.error("Error guardando registro en Firestore:", err);
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalLabel; }
    alert(plainError("No se pudo guardar tu información.", err));
  }
});

// ─── AVISO DE COOKIES ────────────────────────────────────────────────────────────
// Solo se guarda la sesión (Firebase) y que ya se leyó este aviso; no hay nada que rechazar.
const cookieNote = document.getElementById("cookieNote");
try {
  cookieNote.hidden = localStorage.getItem("aviso-cookies") === "visto";
} catch { cookieNote.hidden = false; }
document.getElementById("cookieOk").addEventListener("click", () => {
  cookieNote.hidden = true;
  try { localStorage.setItem("aviso-cookies", "visto"); } catch { /* navegación privada: se vuelve a mostrar */ }
});

// ─── INIT ────────────────────────────────────────────────────────────────────────
renderApp();
