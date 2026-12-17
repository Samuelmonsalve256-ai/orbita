/* ════════════════════════════════════════════════════════════════════════════
   CRONOVA · aplicación
   ════════════════════════════════════════════════════════════════════════════ */
(function () {
"use strict";

/* ───────────────────────── Utilidades ───────────────────────── */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const evStart = e => { const d = parseYmd(e.date); const [h, mi] = String(e.time || "00:00").split(":").map(Number); d.setHours(h || 0, mi || 0, 0, 0); return d; };
const evEnd = e => { if (!e.time) { const d = parseYmd(e.date); d.setHours(23, 59, 59, 0); return d; } return new Date(evStart(e).getTime() + (Number(e.duration) || 60) * 6e4); };   // "todo el día" dura hasta la noche
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const MONTHS = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DOWS = ["lun","mar","mié","jue","vie","sáb","dom"];
const fmtDay = d => d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
const fmtDayY = d => d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtShort = d => d.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
const fmtTime = t => { if (!t) return "Todo el día"; const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + ":" + pad(m) + (h === 12 && !m ? " m." : h >= 12 ? " p. m." : " a. m."); };
const finDe = (t, min) => { const [h, m] = String(t || "0:0").split(":").map(Number); const x = ((h * 60 + m + (Number(min) || 60)) % 1440 + 1440) % 1440; return fmtTime(pad(Math.floor(x / 60)) + ":" + pad(x % 60)); };
const horaCorta = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + pad(m) : "") + (h === 12 && !m ? " m." : h >= 12 ? " p. m." : " a. m."); };
const horaBloque = t => { if (!t) return "—"; const [h, m] = t.split(":").map(Number); return `${(h % 12) || 12}:${pad(m)}<small class="ap">${h >= 12 ? "p. m." : "a. m."}</small>`; };
const fmtClock = d => { const h = d.getHours(); return ((h % 12) || 12) + ":" + pad(d.getMinutes()); };
const fmtDur = min => { min = Math.round(min); if (min < 60) return min + " min"; const h = Math.floor(min / 60), m = min % 60; return h + " h" + (m ? " " + m + " min" : ""); };
const fmtKm = km => !km ? "0 km" : km < 10 ? km.toFixed(1).replace(".", ",") + " km" : Math.round(km).toLocaleString("es-CO") + " km";
const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
function hav(a, b) { const R = 6371, r = x => x * Math.PI / 180; const dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const ico = (id, cls) => `<svg class="ico${cls ? " " + cls : ""}"><use href="#i-${id}"/></svg>`;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches || PREFS.anim === "reducidas";

/* ───────────────────────── Fechas con lógica ─────────────────────────
   Solo se agenda de hoy en adelante, hasta el 31 de diciembre del año siguiente. */
const NOW = () => new Date();
const TODAY = () => ymd(NOW());
const MAXDATE = () => (NOW().getFullYear() + 1) + "-12-31";
const isPastDay = ds => ds < TODAY();
const daysLeftYear = () => { const n = NOW(); const end = new Date(n.getFullYear(), 11, 31); return Math.round((end - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };
const dayOfYear = () => { const n = NOW(); return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(n.getFullYear(), 0, 1)) / 864e5) + 1; };
const daysInYear = y => (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365);
const monthStart = d => new Date(d.getFullYear(), d.getMonth(), 1);
const minMonth = () => monthStart(NOW());
const maxMonth = () => new Date(NOW().getFullYear() + 1, 11, 1);
function relDay(ds) { const t = TODAY(); if (ds === t) return "Hoy"; const d1 = parseYmd(t); d1.setDate(d1.getDate() + 1); if (ds === ymd(d1)) return "Mañana"; return null; }

/* ───────────────────────── Festivos de Colombia ─────────────────────────
   Se calculan aquí mismo (sin internet), para cualquier año:
   · Fijos: 1 ene, 1 may, 20 jul, 7 ago, 8 dic, 25 dic.
   · Ley Emiliani (se corren al lunes siguiente): Reyes, San José, San Pedro, Asunción, Raza, Todos los Santos, Cartagena.
   · Según la Pascua: Jueves y Viernes Santo; Ascensión, Corpus Christi y Sagrado Corazón (en lunes). */
const FEST_CACHE = {};
function pascua(y) {   // algoritmo de Meeus/Jones/Butcher
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mes - 1, dia);
}
function festivosDe(y) {
  if (FEST_CACHE[y]) return FEST_CACHE[y];
  const out = {}, add = (d, n, corto) => { out[ymd(d)] = { n, corto: corto || n }; };
  const lunes = d => { const x = new Date(d); const w = x.getDay(); if (w !== 1) x.setDate(x.getDate() + ((8 - w) % 7)); return x; };
  const fijo = (m, d, n, c) => add(new Date(y, m - 1, d), n, c), movil = (m, d, n, c) => add(lunes(new Date(y, m - 1, d)), n, c);
  const P = pascua(y), mas = n => { const x = new Date(P); x.setDate(x.getDate() + n); return x; };
  fijo(1, 1, "Año Nuevo"); movil(1, 6, "Día de los Reyes Magos", "Reyes Magos"); movil(3, 19, "Día de San José", "San José");
  add(mas(-3), "Jueves Santo"); add(mas(-2), "Viernes Santo");
  fijo(5, 1, "Día del Trabajo"); add(lunes(mas(39)), "Ascensión del Señor", "Ascensión"); add(lunes(mas(60)), "Corpus Christi"); add(lunes(mas(68)), "Sagrado Corazón");
  movil(6, 29, "San Pedro y San Pablo", "San Pedro"); fijo(7, 20, "Día de la Independencia", "Independencia"); fijo(8, 7, "Batalla de Boyacá");
  movil(8, 15, "La Asunción de la Virgen", "Asunción"); movil(10, 12, "Día de la Diversidad Étnica y Cultural", "Día de la Raza"); movil(11, 1, "Día de Todos los Santos", "Todos los Santos");
  movil(11, 11, "Independencia de Cartagena", "Cartagena"); fijo(12, 8, "Inmaculada Concepción", "Inmaculada"); fijo(12, 25, "Navidad");
  return FEST_CACHE[y] = out;
}
const festivo = ds => (PREFS.festivos === false || !ds) ? null : festivosDe(+ds.slice(0, 4))[ds] || null;
/* Puentes: fines de semana largos (sábado a lunes festivo, o jueves y viernes santo) */
function puentesProximos(dias) {
  const out = [], t = parseYmd(TODAY());
  for (let i = 0; i <= dias; i++) { const d = new Date(t); d.setDate(t.getDate() + i); const ds = ymd(d), f = festivo(ds); if (!f) continue;
    if (d.getDay() === 1) { const s = new Date(d); s.setDate(d.getDate() - 2); out.push({ desde: s, hasta: d, f, ds, tipo: "puente" }); }
    else if (d.getDay() === 4) { const nx = new Date(d); nx.setDate(d.getDate() + 1); if (festivo(ymd(nx))) { const dom = new Date(d); dom.setDate(d.getDate() + 3); out.push({ desde: d, hasta: dom, f: { n: "Semana Santa", corto: "Semana Santa" }, ds, tipo: "santa" }); i += 1; } }
  }
  return out;
}
const fCorto = d => `${DOWS[(d.getDay() + 6) % 7].toLowerCase()} ${d.getDate()}`;
const fBadge = f => f ? `<span class="fest-b">${ico("bandera")}${esc(f.n)}</span>` : "";

/* ───────────────────────── Tipos de evento ───────────────────────── */
const TYPES = { cita: "Cita", compromiso: "Compromiso", viaje: "Viaje", llamada: "Llamada", personal: "Personal" };

/* ───────────────────────── Preferencias ───────────────────────── */
const DOR = { n: "Doradal", d: "05", lat: 5.899, lon: -74.716, sub: "Puerto Triunfo" };
const DEF_PREFS = { nombre: "Samuel Rich", home: { name: "Bogotá D.C.", dept: "11", lat: 4.711, lon: -74.072 }, color: "indigo", fuente: "jakarta", lugares: [DOR],
  texto: "normal", sonido: true, volumen: 0.6, anim: "completas", aviso60: true, aviso15: true, avisoVivo: true, avisoSistema: false, horaResumen: "10:00", pushDiario: true, pushAntes: true, avisoAntes: 30 };
let PREFS = Object.assign({}, DEF_PREFS, lsGet("cronova.prefs", {}));
if (!PREFS.v21) { delete PREFS.tema; if (PREFS.fuente === "moderna" || PREFS.fuente === "clasica") PREFS.fuente = "jakarta"; PREFS.color = PREFS.color || "indigo";
  if (!(PREFS.lugares || []).some(p => p.n === "Doradal")) PREFS.lugares = [DOR].concat(PREFS.lugares || []); PREFS.v21 = true; lsSet("cronova.prefs", PREFS); }
if (!PREFS.v22) { if (!PREFS.horaResumen || PREFS.horaResumen === "06:30") PREFS.horaResumen = "10:00"; PREFS.v22 = true; lsSet("cronova.prefs", PREFS); }
/* Apariencia: automática (como el iPhone), clara u oscura */
const darkMQ = matchMedia("(prefers-color-scheme: dark)");
const temaActual = () => (PREFS.apariencia || "auto") === "auto" ? (darkMQ.matches ? "dark" : "light") : PREFS.apariencia === "oscuro" ? "dark" : "light";
darkMQ.addEventListener && darkMQ.addEventListener("change", () => { if ((PREFS.apariencia || "auto") === "auto") applyPrefs(); });
function applyPrefs() {
  const h = document.documentElement;
  const tema = temaActual(), dark = tema === "dark";
  if (h.dataset.theme && h.dataset.theme !== tema) { h.classList.add("theme-fade"); setTimeout(() => h.classList.remove("theme-fade"), 450); }
  h.dataset.theme = tema;
  const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = dark ? "#000000" : "#f2f2f7";
  h.style.removeProperty("--acc"); h.style.removeProperty("--acc-2"); delete h.dataset.fuente;
  const tb = $("#temaBtn"); if (tb) { tb.querySelector("use").setAttribute("href", dark ? "#i-sol" : "#i-luna"); tb.title = dark ? "Modo claro" : "Modo oscuro"; tb.setAttribute("aria-label", dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"); }
  h.dataset.texto = PREFS.texto; h.dataset.anim = PREFS.anim;
  $("#greetName").textContent = PREFS.nombre || "Samuel Rich";
  $("#userName").textContent = PREFS.nombre || "Samuel Rich";
  $("#avatar").textContent = (PREFS.nombre || "SR").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  if (MAP) MAP.setTheme();
}
let prefsTimer = 0;
function savePrefs(patch, quiet) {
  Object.assign(PREFS, patch); lsSet("cronova.prefs", PREFS); applyPrefs();
  clearTimeout(prefsTimer); prefsTimer = setTimeout(pushPrefs, 600);
  if (!quiet) renderAll();
}

/* ───────────────────────── Sonidos ─────────────────────────
   Sintetizados en el momento (sin archivos). Se activan tras el primer toque. */
const Sfx = (() => {
  let ctx = null;
  function c() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === "suspended") ctx.resume(); return ctx; }
  function tone(f, t0, dur, type, vol, f2) {
    const a = c(); if (!a) return; const o = a.createOscillator(), g = a.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, a.currentTime + t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + dur);
    const v = (vol || .08) * (PREFS.volumen ?? .6);
    g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(Math.max(v, .0002), a.currentTime + t0 + .012);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + .02);
  }
  function noise(t0, dur, f1, f2, vol) {
    const a = c(); if (!a) return; const n = a.sampleRate * dur, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(f1, a.currentTime + t0); bp.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + dur);
    const g = a.createGain(); const v = (vol || .05) * (PREFS.volumen ?? .6);
    g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(v, a.currentTime + t0 + dur * .3); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    s.connect(bp).connect(g).connect(a.destination); s.start(a.currentTime + t0); s.stop(a.currentTime + t0 + dur + .02);
  }
  const S = {
    abrir: () => tone(540, 0, .07, "sine", .045, 760),
    guardar: () => { tone(660, 0, .1, "triangle", .07); tone(990, .08, .2, "triangle", .07); },
    completar: () => { tone(880, 0, .14, "sine", .07); tone(1320, .07, .34, "sine", .06); },
    borrar: () => tone(420, 0, .2, "triangle", .07, 200),
    error: () => { tone(190, 0, .11, "square", .025); tone(160, .13, .13, "square", .025); },
    enviar: () => noise(0, .26, 900, 3200, .05),
    respuesta: () => { tone(740, 0, .1, "sine", .05); tone(988, .07, .16, "sine", .045); },
    alerta: () => { tone(988, 0, 1.1, "sine", .08); tone(1480, 0, .8, "sine", .03); tone(988, .35, 1, "sine", .05); },
    toque: () => tone(1250, 0, .03, "sine", .03),
    casa: () => { tone(523, 0, .12, "triangle", .06); tone(784, .1, .26, "triangle", .06); }
  };
  return { play(n) { if (!PREFS.sonido || !S[n]) return; try { S[n](); } catch (e) {} }, unlock() { try { c(); } catch (e) {} } };
})();
document.addEventListener("pointerdown", () => Sfx.unlock(), { once: true });

/* ───────────────────────── Vibración ─────────────────────────
   En iPhone (iOS 18 o más) usa el toque del interruptor nativo; en Android, la vibración. */
const Haptic = (() => {
  let lbl = null;
  function tick() {
    if (PREFS.vibrar === false) return;
    try {
      if (navigator.vibrate && !/iPhone|iPad/.test(navigator.userAgent)) { navigator.vibrate(10); return; }
      if (!lbl) { const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); i.id = "hpt"; i.hidden = true;
        lbl = document.createElement("label"); lbl.htmlFor = "hpt"; lbl.hidden = true; document.body.append(i, lbl); }
      lbl.click();
    } catch (e) {}
  }
  return { tap: tick, success() { tick(); if (navigator.vibrate && !/iPhone|iPad/.test(navigator.userAgent) && PREFS.vibrar !== false) navigator.vibrate([10, 60, 18]); else setTimeout(tick, 110); },
    error() { tick(); setTimeout(tick, 90); setTimeout(tick, 180); } };
})();

/* ───────────────────────── Avisos y hojas ───────────────────────── */
function toast(msg, kind, sound, action) {
  const box = $("#toasts");
  const icon = sound === "borrar" ? "trash" : kind === "ok" ? "check" : kind === "bad" ? "alerta" : kind === "warn" ? "campana" : "info";
  const eyebrow = sound === "borrar" ? "Eliminado" : kind === "ok" ? "Listo" : kind === "bad" ? "Algo salió mal" : kind === "warn" ? "Atención" : "CRONOVA";
  const dur = action ? 6500 : kind === "bad" || kind === "warn" ? 5500 : 3600;
  const t = document.createElement("div"); t.className = "toast " + (kind || "") + (sound === "borrar" ? " del" : ""); t.setAttribute("role", kind === "bad" ? "alert" : "status");
  t.style.setProperty("--dur", dur + "ms");
  t.innerHTML = `<span class="ti">${ico(icon)}</span><div class="tx"><small>${eyebrow}</small><span>${esc(msg)}</span></div>${action ? `<button type="button" class="t-act">${ico("deshacer")}${esc(action.label)}</button>` : ""}
    <button type="button" class="t-x" aria-label="Cerrar aviso">${ico("x")}</button><i class="t-bar"></i>`;
  [...box.children].filter(x => !x.classList.contains("out")).slice(0, -2).forEach(x => x.remove());
  box.appendChild(t); stackToasts();
  if (sound) Sfx.play(sound);
  if (kind === "bad") Haptic.error(); else if (kind === "ok") Haptic.tap();
  let left = dur, t0 = performance.now(), timer = setTimeout(() => close(), dur);
  const pause = () => { if (!timer) return; clearTimeout(timer); timer = 0; left -= performance.now() - t0; t.classList.add("paused"); };
  const resume = () => { if (timer || !t.isConnected) return; t0 = performance.now(); timer = setTimeout(() => close(), Math.max(800, left)); t.classList.remove("paused"); };
  function close(dir) { if (!t.isConnected || t.classList.contains("out")) return; clearTimeout(timer); if (dir) t.style.setProperty("--ox", dir + "px"); t.classList.add("out"); setTimeout(() => { t.remove(); stackToasts(); }, 260); stackToasts(); }
  t.addEventListener("pointerenter", pause); t.addEventListener("pointerleave", resume);
  if (action) t.querySelector(".t-act").addEventListener("click", () => { action.fn(); close(); Sfx.play("toque"); Haptic.tap(); });
  t.querySelector(".t-x").addEventListener("click", () => close());
  // Deslizar para cerrar
  let x0 = null, dx = 0;
  t.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; x0 = e.clientX; dx = 0; pause(); t.setPointerCapture(e.pointerId); t.style.transition = "none"; });
  t.addEventListener("pointermove", e => { if (x0 == null) return; dx = e.clientX - x0; t.style.transform = `translateX(${dx}px)`; t.style.opacity = String(Math.max(.2, 1 - Math.abs(dx) / 240)); });
  const end = () => { if (x0 == null) return; x0 = null; t.style.transition = ""; if (Math.abs(dx) > 80) close(dx > 0 ? 420 : -420); else { t.style.transform = ""; t.style.opacity = ""; resume(); } };
  t.addEventListener("pointerup", end); t.addEventListener("pointercancel", end);
  return close;
}
function stackToasts() { const live = [...$("#toasts").children].filter(x => !x.classList.contains("out")); live.reverse().forEach((x, k) => x.dataset.k = k); }
let sheetClose = null;
function openSheet(html, opts = {}) {
  closeSheet(true);
  const ov = document.createElement("div"); ov.className = "sheet-ov";
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(opts.label || "Ventana")}"><div class="grab"></div>${html}</div>`;
  $("#sheetRoot").appendChild(ov); document.body.classList.add("noscroll"); Sfx.play("abrir");
  const sh = ov.querySelector(".sheet");
  ov.addEventListener("pointerdown", e => { if (e.target === ov) closeSheet(); });
  const onKey = e => { if (e.key === "Escape") closeSheet(); };
  document.addEventListener("keydown", onKey);
  sheetClose = () => { document.removeEventListener("keydown", onKey); opts.onClose && opts.onClose(); };
  sh.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeSheet()));
  sheetDrag(sh, ov);
  setTimeout(() => { const f = sh.querySelector("[autofocus]"); if (f && matchMedia("(min-width:981px)").matches) f.focus(); }, 60);
  return sh;
}
function closeSheet(instant) {
  const ov = $("#sheetRoot .sheet-ov"); if (!ov) return; document.body.classList.remove("noscroll");
  if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
  if (instant) { ov.remove(); return; }
  ov.classList.add("out"); setTimeout(() => ov.remove(), 170);
}

/* ───────────────────────── Lugares: municipios + pueblos guardados ─────────────────────────
   1.122 municipios del DANE, más los pueblos, corregimientos y veredas que guardes
   (Doradal viene incluido). Lo que no esté, se busca en OpenStreetMap. */
let MUN = [], DEPT = {}, MAPDATA = null;
const ALIAS = { "bogota": "bogota d.c.", "santa fe de bogota": "bogota d.c.", "cartagena": "cartagena de indias", "cucuta": "san jose de cucuta",
  "tumaco": "san andres de tumaco", "mompox": "mompos" };
async function loadGeo() {
  if (MAPDATA) return;
  try {
    const r = await fetch("data/colombia.json"); MAPDATA = await r.json();
    MAPDATA.depts.forEach(d => DEPT[d.c] = d.n);
    MUN = MAPDATA.mun.map(m => ({ n: m[0], d: m[1], lat: m[2], lon: m[3], cap: !!m[4], k: norm(m[0]), raw: m }));
  } catch (e) { console.warn(e); toast("No pude cargar la lista de municipios. Revisa tu conexión.", "bad"); }
}
const placesSaved = () => (PREFS.lugares || []).map(p => Object.assign({ k: norm(p.n), custom: true }, p));
const allPlaces = () => placesSaved().concat(MUN);
const placeSub = p => [p.sub, DEPT[p.d]].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ") + (p.cap ? " · capital" : "");
function searchMuni(q, limit) {
  q = norm(q); if (!q) return [];
  const a = ALIAS[q] ? norm(ALIAS[q]) : q;
  const res = [];
  allPlaces().forEach(m => { let s = -1; if (m.k === a) s = 0; else if (m.k.startsWith(a)) s = 1; else if (m.k.includes(" " + a)) s = 2; else if (m.k.includes(a)) s = 3;
    else if (norm(DEPT[m.d]).startsWith(a) || norm(m.sub).startsWith(a)) s = 4; if (s >= 0) res.push([s - (m.cap ? .5 : 0) - (m.custom ? .6 : 0), m]); });
  return res.sort((x, y) => x[0] - y[0] || x[1].n.localeCompare(y[1].n, "es")).slice(0, limit || 8).map(r => r[1]);
}
function findMuni(name, dept) {
  if (!name) return null; const q = norm(name); const a = ALIAS[q] ? norm(ALIAS[q]) : q;
  const ex = allPlaces().filter(m => m.k === a); if (ex.length) return ex.find(m => m.d === dept) || ex.find(m => m.custom) || ex.find(m => m.cap) || ex[0];
  return searchMuni(name, 1)[0] || null;
}
const muniLabel = m => m ? m.n + (m.sub ? " (" + m.sub + ")" : "") + (DEPT[m.d] && m.d !== "11" ? ", " + DEPT[m.d] : "") : "";
function evLoc(e) {
  if (!e) return null;
  if (e.lat != null && e.lon != null) return { name: e.city, dept: e.dept, lat: Number(e.lat), lon: Number(e.lon), sub: e.sub || "" };
  if (e.city) { const m = findMuni(e.city, e.dept); if (m) return { name: m.n, dept: m.d, lat: m.lat, lon: m.lon, sub: m.sub || "" }; }
  return null;
}
const locLabel = l => l ? l.name + (l.sub ? " (" + l.sub + ")" : "") + (l.dept && DEPT[l.dept] && l.dept !== "11" ? ", " + DEPT[l.dept] : "") : "";
const locOf = p => p ? { city: p.n, dept: p.d, lat: p.lat, lon: p.lon, sub: p.sub || "" } : { city: "", dept: "", lat: null, lon: null, sub: "" };
const homeLoc = () => PREFS.home && PREFS.home.lat != null ? PREFS.home : DEF_PREFS.home;
const sameLoc = (a, b) => a && b && hav(a, b) < 3;
function savePlace(p) {
  const list = (PREFS.lugares || []).slice();
  if (!list.some(x => norm(x.n) === norm(p.n) && Math.abs(x.lat - p.lat) < .02 && Math.abs(x.lon - p.lon) < .02)) {
    list.unshift({ n: p.n, d: p.d || "", lat: +(+p.lat).toFixed(4), lon: +(+p.lon).toFixed(4), sub: p.sub || "" }); savePrefs({ lugares: list.slice(0, 60) }, true);
  }
}
/* Búsqueda en OpenStreetMap para pueblos, corregimientos y veredas */
async function osmSearch(q) {
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&countrycodes=co&accept-language=es&q=" + encodeURIComponent(q);
  const r = await fetch(url, { headers: { "Accept": "application/json" } }); const j = await r.json();
  const deptOf = st => { const s = norm(st).replace(/^departamento de(l)? /, ""); if (s.includes("bogota")) return "11"; return Object.keys(DEPT).find(c => norm(DEPT[c]) === s || s.includes(norm(DEPT[c]))) || ""; };
  return (j || []).filter(x => x.lat && x.lon).map(x => { const a = x.address || {};
    const n = x.name || a.village || a.hamlet || a.town || a.city || q;
    const sub = a.municipality || a.county || a.city || a.town || "";
    return { n, d: deptOf(a.state || ""), lat: +x.lat, lon: +x.lon, sub: norm(sub) === norm(n) ? "" : sub, k: norm(n), osm: true }; })
    .filter((v, i, arr) => arr.findIndex(w => w.k === v.k && Math.abs(w.lat - v.lat) < .01) === i);
}

/* Buscador reutilizable */
function makeCombo(box, input, onPick) {
  let list = null, items = [], act = -1, tok = 0;
  function close() { if (list) { list.remove(); list = null; } act = -1; }
  function draw(html) { close(); list = document.createElement("div"); list.className = "combo-list"; list.setAttribute("role", "listbox"); list.innerHTML = html; box.appendChild(list);
    list.addEventListener("pointerdown", e => { const b = e.target.closest("button"); if (!b) return; e.preventDefault();
      if (b.dataset.osm != null) return osm(); pick(items[+b.dataset.i]); }); }
  const row = (m, i) => `<button type="button" role="option" data-i="${i}"><span>${esc(m.n)}${m.custom ? ' <span class="badge" style="--c:var(--acc);padding:0 6px;font-size:.66rem">guardado</span>' : ""}</span><span class="d">${esc(placeSub(m))}</span></button>`;
  function render() {
    const q = input.value.trim(); if (!q) return close();
    items = searchMuni(q, 7);
    draw((items.length ? items.map(row).join("") : `<div class="empty">No está en la lista de municipios.</div>`) +
      `<button type="button" class="more" data-osm>${ico("buscar")}Buscar "${esc(q)}" en pueblos y veredas</button>`);
  }
  async function osm() {
    const q = input.value.trim(); if (!q) return; const my = ++tok;
    draw(`<div class="empty">Buscando "${esc(q)}" en OpenStreetMap…</div>`);
    try { const r = await osmSearch(q); if (my !== tok) return; items = r;
      draw(r.length ? r.map(row).join("") : `<div class="empty">No encontré "${esc(q)}". Prueba con otro nombre o usa tu ubicación.</div>`); }
    catch (e) { if (my === tok) draw(`<div class="empty">No pude buscar en internet ahora. Intenta de nuevo.</div>`); }
  }
  function pick(m) { if (!m) return; if (m.osm) { savePlace(m); toast("Guardé " + m.n + " en tus lugares.", "ok", "toque"); } input.value = muniLabel(m); input.dataset.picked = "1"; close(); onPick(m); }
  input.addEventListener("input", () => { input.dataset.picked = ""; tok++; render(); });
  input.addEventListener("focus", () => { if (input.value && !input.dataset.picked) render(); });
  input.addEventListener("blur", () => setTimeout(close, 150));
  input.addEventListener("keydown", e => {
    if (!list) return; const bs = [...list.querySelectorAll("button")];
    if (e.key === "ArrowDown") { e.preventDefault(); act = Math.min(bs.length - 1, act + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, act - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const b = bs[act < 0 ? 0 : act]; if (!b) return; if (b.dataset.osm != null) osm(); else pick(items[+b.dataset.i]); return; }
    else if (e.key === "Escape") { close(); return; } else return;
    bs.forEach((b, i) => b.classList.toggle("act", i === act)); bs[act] && bs[act].scrollIntoView({ block: "nearest" });
  });
  return { set(m) { input.value = m ? muniLabel(m) : ""; input.dataset.picked = m ? "1" : ""; }, close };
}

/* ───────────────────────── Rutas (carretera) ─────────────────────────
   Distancia y tiempo por carretera con OSRM (datos de OpenStreetMap).
   Si no responde, se estima. Islas y lugares sin vía: vuelo. */
const RCACHE = lsGet("cronova.rutas", {});
let rQueue = Promise.resolve();
function rKey(a, b) { return [a.lat, a.lon, b.lat, b.lon].map(x => Number(x).toFixed(3)).join(","); }
function flightEst(km) { return { km, min: 90 + km / 700 * 60 + 60, src: "vuelo", geom: null }; }
function routeInfo(a, b) {
  if (!a || !b) return Promise.resolve(null);
  const straight = hav(a, b);
  if (straight < 1.5) return Promise.resolve({ km: 0, min: 0, src: "local", geom: null });
  const k = rKey(a, b); if (RCACHE[k]) return Promise.resolve(RCACHE[k]);
  if (a.dept === "88" || b.dept === "88" || straight > 1100) { const r = flightEst(straight); RCACHE[k] = r; return Promise.resolve(r); }
  const job = rQueue.then(async () => {
    if (RCACHE[k]) return RCACHE[k];
    let res = null;
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=simplified&geometries=geojson`, { signal: ctl.signal });
      clearTimeout(to);
      const j = await r.json();
      if (j.code === "Ok" && j.routes && j.routes[0]) {
        const km = j.routes[0].distance / 1000, min = j.routes[0].duration / 60 * 1.2;
        if (km > straight * 3.2 && straight > 150) res = flightEst(straight);
        else { let g = j.routes[0].geometry.coordinates; if (g.length > 300) { const st = Math.ceil(g.length / 300); g = g.filter((_, i) => i % st === 0).concat([g[g.length - 1]]); }
          res = { km, min, src: "osrm", geom: g.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]) }; }
      } else if (j.code === "NoRoute") res = flightEst(straight);
    } catch (e) { /* sin conexión o servidor ocupado */ }
    if (!res) return { km: straight * 1.35, min: straight * 1.35 / 50 * 60, src: "aprox", geom: null };
    RCACHE[k] = res; const keys = Object.keys(RCACHE); if (keys.length > 120) delete RCACHE[keys[0]]; lsSet("cronova.rutas", RCACHE);
    await new Promise(r => setTimeout(r, 350));
    return res;
  });
  rQueue = job.catch(() => {});
  return job;
}
const wazeUrl = l => `https://www.waze.com/ul?ll=${l.lat}%2C${l.lon}&navigate=yes`;
const tripText = r => !r ? "" : r.src === "local" ? "Mismo lugar" : r.src === "vuelo" ? `Vuelo · ${fmtKm(r.km)} · ~${fmtDur(r.min)} con aeropuerto` : `${fmtKm(r.km)} · ${r.src === "aprox" ? "≈" : "~"}${fmtDur(r.min)}`;

/* ───────────────────────── Nube (Supabase) ───────────────────────── */
const SUPA_URL = "https://llyovzgwdqoeunvyczcy.supabase.co";
const SUPA_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxseW92emd3ZHFvZXVudnljemN5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA0MzUzNjcsImV4cCI6MjEwNjAxMTM2N30.g1DgUdTGPHDz8HEI1Kgv4SOJ13zyOwOfcAp8Ak2BRGQ";
const S = { events: [], mode: "local", prefsNube: null };
const COLLS = ["events"];
let supa = null, session = null, channel = null;
const LKEY = "orbita.cache.v1", QKEY = "orbita.pendientes.v1";   // mismas llaves que la versión anterior: no se pierde nada
function loadLocal() { const j = lsGet(LKEY, null); if (j) COLLS.forEach(c => S[c] = j[c] || []); }
function saveLocal() { lsSet(LKEY, { events: S.events }); }
let queue = lsGet(QKEY, {});
function saveQueue() { lsSet(QKEY, queue); }
let flushing = false;
const UNDO_MS = 6000;
async function flush() {
  if (!supa || !session || flushing) return;
  const all = Object.values(queue); if (!all.length) return;
  flushing = true;
  try {
    const rows = all.filter(r => !r.op);
    if (rows.length) {
      const { error } = await supa.from("orb_items").upsert(rows, { onConflict: "user_id,coleccion,id" });
      if (!error) { rows.forEach(r => { const k = r.coleccion + "/" + r.id; if (queue[k] === r) delete queue[k]; }); } else console.warn(error);
    }
    // Borrado de verdad (después de los segundos para deshacer)
    for (const d of all.filter(r => r.op === "del" && Date.now() - r.at >= UNDO_MS)) {
      const k = d.coleccion + "/" + d.id;
      const { data, error } = await supa.from("orb_items").delete().eq("coleccion", d.coleccion).eq("id", d.id).select("id");
      if (error || !data || !data.length) {
        // Sin permiso de borrar todavía (falta 04_cronova_borrar.sql): se oculta en la nube para que no vuelva a aparecer
        await supa.from("orb_items").upsert([{ coleccion: d.coleccion, id: d.id, data: d.data || {}, deleted_at: new Date().toISOString() }], { onConflict: "user_id,coleccion,id" });
      }
      if (queue[k] === d) delete queue[k];
    }
    saveQueue();
  } catch (e) { console.warn(e); }
  flushing = false; setSync();
}
window.addEventListener("online", flush); setInterval(flush, 60000);
async function push(row) { queue[row.coleccion + "/" + row.id] = row; saveQueue(); setSync(); await flush(); }
function rowFor(coll, item, deleted) { const { id, ...data } = item; return { coleccion: coll, id, data, deleted_at: deleted ? new Date().toISOString() : null }; }
function invalidateMonths(coll) { if (coll === "events") { monthKm = {}; monthWarn = {}; } }
async function addDoc(coll, data) { invalidateMonths(coll); const id = uid(); const item = { id, ...data, createdAt: Date.now() }; S[coll].push(item); saveLocal(); renderAll(); await push(rowFor(coll, item)); return id; }
async function updDoc(coll, id, patch, quiet) { if (!quiet) invalidateMonths(coll); const it = S[coll].find(x => x.id === id); if (!it) return; Object.assign(it, patch); saveLocal(); if (!quiet) renderAll(); await push(rowFor(coll, it)); }
async function addMany(coll, items) {
  invalidateMonths(coll);
  items.forEach(d => { const id = uid(); const it = { id, ...d, createdAt: Date.now() }; S[coll].push(it); queue[coll + "/" + id] = rowFor(coll, it); });
  saveLocal(); saveQueue(); setSync(); renderAll(); await flush();
}
async function updMany(coll, pairs) {
  invalidateMonths(coll);
  pairs.forEach(([id, patch]) => { const it = S[coll].find(x => x.id === id); if (!it) return; Object.assign(it, patch); queue[coll + "/" + id] = rowFor(coll, it); });
  saveLocal(); saveQueue(); setSync(); renderAll(); await flush();
}
async function delDoc(coll, id) { return delMany(coll, [id]); }
async function delMany(coll, ids) {
  invalidateMonths(coll); const items = S[coll].filter(x => ids.includes(x.id)); if (!items.length) return;
  S[coll] = S[coll].filter(x => !ids.includes(x.id)); saveLocal();
  const ops = items.map(it => { const { id, ...data } = it; const op = { op: "del", coleccion: coll, id, at: Date.now(), data }; queue[coll + "/" + id] = op; return op; });
  saveQueue(); setSync(); renderAll();
  toast(items.length === 1 ? "Cita eliminada: " + items[0].title : items.length + " citas eliminadas", "", "borrar", { label: "Deshacer", fn: () => {
    ops.forEach((op, i) => { const k = coll + "/" + op.id; if (queue[k] === op) delete queue[k]; S[coll].push(items[i]); queue[k] = rowFor(coll, items[i]); });
    saveLocal(); saveQueue(); renderAll(); flush();
  } });
  setTimeout(flush, UNDO_MS + 300);
}
function applyRow(r) {
  if (r.coleccion === "config") { if (r.id === "prefs" && r.data && !r.deleted_at) { PREFS = Object.assign({}, DEF_PREFS, PREFS, r.data); lsSet("cronova.prefs", PREFS); applyPrefs(); } return; }
  const c = r.coleccion; if (!S[c] || queue[c + "/" + r.id]) return;
  if (r.__borrado) { const j = S[c].findIndex(x => x.id === r.id); if (j >= 0) S[c].splice(j, 1); return; }
  const i = S[c].findIndex(x => x.id === r.id);
  if (r.deleted_at) { if (i >= 0) S[c].splice(i, 1); return; }
  const it = { id: r.id, ...r.data }; if (i >= 0) S[c][i] = it; else S[c].push(it);
}
async function pushPrefs() {
  if (!supa || !session || S.prefsNube === false) return;
  const { error } = await supa.from("orb_items").upsert([{ coleccion: "config", id: "prefs", data: PREFS, deleted_at: null }], { onConflict: "user_id,coleccion,id" });
  if (error) { if (String(error.code) === "23514") S.prefsNube = false; console.warn(error); } else S.prefsNube = true;
  if (current === "ajustes") renderSettings();
}
function setSync() {
  const n = Object.keys(queue).length; const online = S.mode === "db";
  const p = $("#syncPill"); p.dataset.estado = online ? (n ? "pend" : "ok") : "off";
  $("#syncTxt").textContent = online ? (n ? n + " por subir" : "Guardado en la nube") : "Sin conexión";
  $("#userEmail").textContent = session && session.user ? session.user.email : "";
}
let gotPrefs = false;
async function loadAll() {
  const out = { events: [] }; let from = 0;
  for (;;) {
    const { data, error } = await supa.from("orb_items").select("coleccion,id,data,deleted_at").is("deleted_at", null).range(from, from + 999);
    if (error) throw error;
    data.forEach(r => { if (out[r.coleccion]) out[r.coleccion].push({ id: r.id, ...r.data }); else if (r.coleccion === "config") { gotPrefs = true; applyRow(r); } });
    if (data.length < 1000) break; from += 1000;
  }
  COLLS.forEach(c => S[c] = out[c]);
  Object.values(queue).forEach(r => { const c = r.coleccion; if (!S[c]) return; const i = S[c].findIndex(x => x.id === r.id);
    if (r.op === "del" || r.deleted_at) { if (i >= 0) S[c].splice(i, 1); return; } const it = { id: r.id, ...r.data }; if (i >= 0) S[c][i] = it; else S[c].push(it); });
}
async function onLogin(s) {
  session = s; $("#login").hidden = true;
  try { await flush(); await loadAll(); S.mode = "db"; saveLocal(); if (!gotPrefs) pushPrefs(); }
  catch (e) { console.warn(e); S.mode = "local"; toast("No pude leer la nube. Te muestro la copia guardada en este equipo.", "bad"); }
  renderAll(); setTimeout(fillTravel, 2500);
  if (channel) supa.removeChannel(channel);
  channel = supa.channel("cronova-" + s.user.id)
    .on("postgres_changes", { event: "*", schema: "public", table: "orb_items", filter: "user_id=eq." + s.user.id }, p => { if (p.eventType === "DELETE" && p.old && p.old.id) { applyRow({ ...p.old, coleccion: p.old.coleccion || "events", __borrado: true }); saveLocal(); renderAll(); return; }
      if (p.new && p.new.coleccion) { applyRow(p.new); saveLocal(); renderAll(); } })
    .subscribe();
}
function showLogin() { session = null; S.mode = "local"; $("#login").hidden = false; setSync(); }
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("#lErr").textContent = ""; $("#lBtn").disabled = true;
  const { data, error } = await supa.auth.signInWithPassword({ email: $("#lEmail").value.trim(), password: $("#lPass").value });
  $("#lBtn").disabled = false;
  if (error) { $("#lErr").textContent = "Correo o contraseña incorrectos."; Sfx.play("error"); return; }
  Sfx.play("guardar"); onLogin(data.session);
});
async function initStore() {
  loadLocal(); renderAll();
  if (!window.supabase) { toast("No se pudo cargar la conexión a la nube.", "bad"); return; }
  supa = window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  supa.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_OUT") { COLLS.forEach(c => S[c] = []); saveLocal(); showLogin(); renderAll(); } else if (s) session = s; });
  const { data } = await supa.auth.getSession();
  if (data && data.session) await onLogin(data.session); else showLogin();
}

/* ───────────────────────── Movimiento ─────────────────────────
   Todo dura entre 150 y 450 ms, con curvas suaves; si el sistema pide menos movimiento
   o eliges "Reducidas" en Ajustes, todo aparece al instante. */
const Motion = {
  // Entrada de una sección: dirección según su orden y tarjetas escalonadas
  enter(el, dir) {
    if (!el) return;
    el.style.setProperty("--dx", (dir || 0) * 18 + "px");
    const kids = [...el.children].filter(k => !k.hidden).slice(0, 10);
    kids.forEach((k, i) => { k.style.setProperty("--i", i); k.classList.remove("rise"); });
    void el.offsetWidth; kids.forEach(k => k.classList.add("rise"));
    setTimeout(() => kids.forEach(k => k.classList.remove("rise")), 900);
    this.counters(el);
  },
  // Números que cuentan hasta su valor
  counters(root) {
    if (reduceMotion()) return;
    root.querySelectorAll(".rep-big, .rep-k b, .mc-stats b, .mc-pct b, .mh-t b, .cel-stats b, .rs-n").forEach(b => {
      const m = b.textContent.trim().match(/^(\d{1,5})(%?)$/); if (!m || b.children.length) return;
      const to = +m[1], suf = m[2]; if (to < 2) return; const t0 = performance.now(), D = 650 + Math.min(to, 60) * 4;
      const step = t => { const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3); b.textContent = Math.round(to * e) + suf; if (p < 1) requestAnimationFrame(step); };
      b.textContent = "0" + suf; requestAnimationFrame(step);
    });
  },
  // Indicador que se desliza en la barra de abajo y en el menú lateral
  indicator() {
    const tabs = $(".tabs"), a = tabs && tabs.querySelector('[aria-current="page"]');
    if (tabs) { let ind = tabs.querySelector(".tab-ind"); if (!ind) { ind = document.createElement("i"); ind.className = "tab-ind"; tabs.append(ind); }
      if (a && a.offsetWidth) { ind.style.opacity = 1; ind.style.width = a.offsetWidth + "px"; ind.style.transform = `translateX(${a.offsetLeft}px)`; } else ind.style.opacity = 0; }
    const nav = $(".nav"), n = nav && nav.querySelector('a[aria-current="page"]');
    if (nav) { let ind = nav.querySelector(".nav-ind"); if (!ind) { ind = document.createElement("i"); ind.className = "nav-ind"; nav.append(ind); }
      if (n && n.offsetHeight) { ind.style.opacity = 1; ind.style.transform = `translateY(${n.offsetTop}px)`; ind.style.height = n.offsetHeight + "px"; } else ind.style.opacity = 0; }
  },
  // Cambio de contenido en el mismo lugar (mes, día, lista)
  swap(el, cls) { if (!el || reduceMotion()) return; el.classList.remove("sw-l", "sw-r", "sw-up"); void el.offsetWidth; el.classList.add(cls || "sw-up"); }
};
let calDir = 0;
window.addEventListener("resize", () => Motion.indicator());

/* Hojas que se cierran arrastrando hacia abajo (celular) */
function sheetDrag(sh, ov) {
  let y0 = null, dy = 0, t0 = 0, dragging = false;
  const can = e => matchMedia("(max-width:860px)").matches && (e.target.closest(".grab, .sheet-h") || sh.scrollTop <= 0) && !e.target.closest("input, textarea, select, button, a, .ef-days, .seg, .switch, label");
  sh.addEventListener("touchstart", e => { if (!can(e)) return; y0 = e.touches[0].clientY; dy = 0; t0 = performance.now(); dragging = false; }, { passive: true });
  sh.addEventListener("touchmove", e => {
    if (y0 == null) return; dy = e.touches[0].clientY - y0;
    if (!dragging && (dy < 6 || sh.scrollTop > 0)) { if (dy < -4) y0 = null; return; }
    dragging = true; e.preventDefault();
    const d = Math.max(0, dy); sh.style.transition = "none"; sh.style.transform = `translateY(${d}px)`; ov.style.background = `rgba(15,23,42,${.38 * Math.max(0, 1 - d / 500)})`;
  }, { passive: false });
  sh.addEventListener("touchend", () => {
    if (y0 == null) return; y0 = null; if (!dragging) return;
    const v = dy / Math.max(1, performance.now() - t0);
    sh.style.transition = "transform .34s cubic-bezier(.32,.72,0,1)";
    if (dy > 110 || v > .6) { sh.style.transform = "translateY(105%)"; ov.style.transition = "background .3s"; ov.style.background = "rgba(15,23,42,0)"; Haptic.tap(); setTimeout(() => closeSheet(true), 300); }
    else { sh.style.transform = ""; ov.style.background = ""; setTimeout(() => { sh.style.transition = ""; }, 340); }
  });
}

let swiped = false;

/* Encabezado: sombra suave al hacer scroll */
let hdrRaf = 0;
window.addEventListener("scroll", () => { if (hdrRaf) return; hdrRaf = requestAnimationFrame(() => { hdrRaf = 0; const h = $(".hdr"); if (h) h.classList.toggle("scrolled", scrollY > 6); }); }, { passive: true });

/* ───────────────────────── Navegación y barra superior ───────────────────────── */
const VIEWS = ["inicio", "agenda", "reportes", "mapa", "asistente", "ajustes"];
let current = "inicio";
function route() {
  const parts = (location.hash || "").slice(1).split("/"), h = parts[0]; const prev = current;
  current = VIEWS.includes(h) ? h : "inicio";
  setCat = current === "ajustes" && SETCATS[parts[1]] ? parts[1] : null;
  const dir = Math.sign(VIEWS.indexOf(current) - VIEWS.indexOf(prev));
  VIEWS.forEach(v => { const el = $("#v-" + v); el.hidden = v !== current; if (v === current && v !== prev) { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); } });
  $$("[data-v]").forEach(a => a.setAttribute("aria-current", a.dataset.v === current ? "page" : "false"));
  if (current === "mapa") startMap(); else if (MAP) MAP.stop();
  closeSheet(true); renderAll(); Motion.indicator();
  if (prev !== current) Motion.enter($("#v-" + current), dir);
  if (prev !== current || current === "ajustes") window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
function greetWord(d) { const h = d.getHours(); return h >= 5 && h < 12 ? "Buenos días" : h >= 12 && h < 19 ? "Buenas tardes" : "Buenas noches"; }
let lastDay = TODAY();
function tickClock() {
  const n = NOW();
  $("#greetWord").textContent = greetWord(n);
  const ck = fmtClock(n) + `<small>${n.getHours() === 12 && !n.getMinutes() ? "m." : n.getHours() >= 12 ? "p. m." : "a. m."}</small>`; if ($("#clock").innerHTML !== ck) $("#clock").innerHTML = ck;
  const dl = fmtDayY(n); $("#todayLine").innerHTML = esc(dl[0].toUpperCase() + dl.slice(1)) + `<span class="left"> · quedan ${daysLeftYear()} días del año</span>`;
  if (current === "inicio") updateCountdown();
  if (TODAY() !== lastDay) { lastDay = TODAY(); if (calM < minMonth()) calM = minMonth(); if (isPastDay(selDay)) selDay = TODAY(); renderAll(); }
}
setInterval(tickClock, 1000);
$("#newBtnTop").addEventListener("click", () => openEventSheet());

/* ───────────────────────── Selectores ───────────────────────── */
const sorted = () => [...S.events].sort((a, b) => evStart(a) - evStart(b));
const onDay = ds => sorted().filter(e => e.date === ds);
const typeC = t => "c-" + (TYPES[t] ? t : "cita");
function findClash(d, skipId) {
  if (!d.time || !d.date) return null; const s = evStart(d), e = new Date(s.getTime() + (Number(d.duration) || 60) * 6e4);
  return S.events.find(x => x.id !== skipId && x.date === d.date && x.time && evStart(x) < e && evEnd(x) > s) || null;
}
function prevLocated(d, skipId) {   // lugar desde donde llegas a esta cita: la cita anterior del mismo día con lugar, o tu casa
  const s = evStart(d);
  const prev = sorted().filter(x => x.id !== skipId && x.date === d.date && x.time && evStart(x) < s && evLoc(x)).pop();
  return prev ? { loc: evLoc(prev), ev: prev } : { loc: homeLoc(), ev: null };
}

/* ───────────────────────── Estado de cada cita ─────────────────────────
   ok: cumplida · no: no asistió · pend: ya pasó y no la has confirmado · fut: por venir */
const stOf = e => e.done ? "ok" : e.missed ? "no" : evEnd(e) < NOW() ? "pend" : "fut";
const ST_LABEL = { ok: "Cumplida", no: "No asististe", pend: "Sin confirmar" };
const ST_COLOR = { ok: "var(--ok)", no: "var(--bad)", pend: "var(--bad)" };
const stBadge = e => { const s = stOf(e); return ST_LABEL[s] ? `<span class="badge st-${s}" style="--c:${ST_COLOR[s]}"><i></i>${ST_LABEL[s]}</span>` : ""; };
const pendientes = () => sorted().filter(e => stOf(e) === "pend" && NOW() - evStart(e) < 21 * 864e5);
function monthStats(y, m) {
  const ev = S.events.filter(e => { const d = parseYmd(e.date); return d.getFullYear() === y && d.getMonth() === m; });
  const c = { total: ev.length, ok: 0, no: 0, pend: 0, fut: 0 }; ev.forEach(e => c[stOf(e)]++); return c;
}
function markDone(id) {
  const e = S.events.find(x => x.id === id); if (!e || e.done) return; Haptic.success();
  updDoc("events", id, { done: true, missed: false }); celebrate(e);
}
function markMissed(id) {
  const e = S.events.find(x => x.id === id); if (!e || e.missed) return; Haptic.error();
  updDoc("events", id, { done: false, missed: true }); noCumplida(e);
}
/* Aviso al no cumplir: sin regaños, con la opción de reagendar */
function noCumplida(e) {
  const old = $(".celebrate"); if (old) old.remove();
  const n = NOW(), st = monthStats(n.getFullYear(), n.getMonth());
  const closed = st.ok + st.no, pct = closed ? Math.round(st.ok / closed * 100) : 0;
  const nom = (PREFS.nombre || "").split(" ")[0];
  const frases = ["Mañana es otra oportunidad.", "Lo importante es retomarla.", "Un tropiezo no cambia tu racha de esfuerzo.", "Reagéndala y sigue adelante."];
  const el = document.createElement("div"); el.className = "celebrate miss"; el.setAttribute("role", "status");
  el.innerHTML = `<div class="cel-card">
    <svg class="cel-check miss-x" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" pathLength="100"/><path d="M23 23l18 18M41 23L23 41" pathLength="100"/></svg>
    <div class="cel-t">No pasa nada${nom ? ", " + esc(nom) : ""}</div>
    <div class="cel-ev">${esc(e.title)} quedó como <b style="color:var(--bad)">no asistida</b>.</div>
    <div class="miss-f">${frases[Math.floor(Math.random() * frases.length)]}</div>
    <div class="cel-stats"><div class="mix cel-mix"><i style="--c:var(--ok);flex-grow:${st.ok || 0.001}"></i><i style="--c:var(--bad);flex-grow:${st.no || 0.001}"></i><i style="--c:var(--border2);flex-grow:${st.pend + st.fut || 0.001}"></i></div>
      <span>Este mes: <b>${st.ok}</b> ${st.ok === 1 ? "cumplida" : "cumplidas"} · <b>${st.no}</b> ${st.no === 1 ? "no asistida" : "no asistidas"}${closed ? ` · <b>${pct}%</b> de asistencia` : ""}</span></div>
    <div class="miss-btns"><button class="btn primary" type="button" data-m="re">${ico("agenda")}Reagendar</button><button class="btn" type="button" data-m="ok">Entendido</button></div>
    <button class="btn ghost sm" type="button" data-m="undo">Deshacer</button></div>`;
  document.body.appendChild(el); Sfx.play("toque");
  let t = 0; const close = () => { clearTimeout(t); if (!el.isConnected) return; el.classList.add("out"); setTimeout(() => el.remove(), 220); };
  el.addEventListener("click", ev => {
    const b = ev.target.closest("[data-m]"); if (!b && ev.target !== el) return;
    close(); const m = b && b.dataset.m;
    if (m === "undo") { updDoc("events", e.id, { missed: false }); Haptic.tap(); }
    else if (m === "re") setTimeout(() => { const L = evLoc(e); const pr = { title: e.title, type: e.type, place: e.place || "", contact: e.contact || "", notes: e.notes || "", duration: e.duration || 60, time: e.time || "09:00" };
      if (L) pr.muni = { n: L.name, d: L.dept, lat: L.lat, lon: L.lon, sub: L.sub || "" }; openEventSheet(null, pr); }, 240);
  });
  el.querySelector(".cel-card").addEventListener("pointerenter", () => clearTimeout(t));
  t = setTimeout(close, 9000);
}
function markPending(id) { updDoc("events", id, { done: false, missed: false }); Haptic.tap(); Sfx.play("toque"); }

/* Felicitación al cumplir */
function celebrate(e) {
  const old = $(".celebrate"); if (old) old.remove();
  const n = NOW(), st = monthStats(n.getFullYear(), n.getMonth());
  const closed = st.ok + st.no, pct = closed ? Math.round(st.ok / closed * 100) : 100;
  const el = document.createElement("div"); el.className = "celebrate"; el.setAttribute("role", "status");
  el.innerHTML = `<div class="cel-card"><div class="cel-burst">${reduceMotion() ? "" : Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * (360 / 14)}deg;--d:${60 + (i % 3) * 18}px;--k:${i % 4}"></i>`).join("")}</div>
    <svg class="cel-check" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" pathLength="100"/><path d="M20 33l8 8 16-17" pathLength="100"/></svg>
    <div class="cel-t">¡Cumpliste, ${esc((PREFS.nombre || "").split(" ")[0] || "bien hecho")}!</div>
    <div class="cel-ev">${esc(e.title)}</div>
    <div class="cel-stats"><div class="mix cel-mix"><i style="--c:var(--ok);flex-grow:${st.ok || 0.001}"></i><i style="--c:var(--bad);flex-grow:${st.no || 0.001}"></i><i style="--c:var(--border2);flex-grow:${st.pend + st.fut || 0.001}"></i></div>
      <span>Este mes llevas <b>${st.ok}</b> ${st.ok === 1 ? "compromiso cumplido" : "compromisos cumplidos"}${closed ? ` · <b>${pct}%</b> de asistencia` : ""}</span></div>
    <button class="btn primary block" type="button">Seguir</button></div>`;
  document.body.appendChild(el); Sfx.play("completar");
  const close = () => { if (!el.isConnected) return; el.classList.add("out"); setTimeout(() => el.remove(), 220); };
  el.addEventListener("click", close); setTimeout(close, 4200);
}

/* Ilustraciones de línea fina para los estados vacíos (mismo trazo que el logo) */
function illus(k) {
  const base = `<circle cx="60" cy="44" r="38" class="il-bg"/>`;
  const sp = (x, y, r) => `<path class="il-sp" d="M${x} ${y - r}v${r * 2}M${x - r} ${y}h${r * 2}"/>`;
  const art = {
    sol: `<rect x="36" y="24" width="48" height="44" rx="9" class="il-l"/><path class="il-l" d="M36 36h48M48 18v10M72 18v10"/><circle cx="60" cy="53" r="7" class="il-a"/><path class="il-l il-r" d="M60 41v-2M60 67v-2M48 53h-2M74 53h-2M51.5 44.5l-1.4-1.4M69.9 62.9l-1.4-1.4M51.5 61.5l-1.4 1.4M69.9 43.1l-1.4 1.4"/>${sp(92, 22, 4)}${sp(26, 60, 3)}`,
    reloj: `<circle cx="60" cy="46" r="22" class="il-l"/><path class="il-l" d="M60 34v12l8 6"/><circle cx="60" cy="46" r="2.5" class="il-a"/>${sp(90, 24, 4)}`,
    buscar: `<rect x="30" y="24" width="44" height="44" rx="9" class="il-l"/><path class="il-l il-f" d="M40 38h24M40 47h18M40 56h12"/><circle cx="76" cy="56" r="11" class="il-l il-w"/><path class="il-l" d="M84 64l8 8"/>${sp(92, 22, 3)}`,
    barras: `<path class="il-l il-f" d="M30 68h60"/><rect x="38" y="46" width="9" height="22" rx="3" class="il-l"/><rect x="55" y="34" width="9" height="34" rx="3" class="il-a"/><rect x="72" y="52" width="9" height="16" rx="3" class="il-l"/>${sp(90, 24, 4)}${sp(28, 32, 3)}`,
    ruta: `<path class="il-l il-f" d="M36 62c10-2 8-16 20-18s12-14 26-16"/><circle cx="36" cy="62" r="5" class="il-l il-w"/><path class="il-a" d="M82 20c-5 0-9 4-9 9 0 6 9 15 9 15s9-9 9-15c0-5-4-9-9-9z"/><circle cx="82" cy="29" r="3" fill="var(--surface)"/>${sp(28, 28, 3)}`
  };
  return `<svg class="illus" viewBox="0 0 120 88" aria-hidden="true">${base}${art[k] || art.sol}</svg>`;
}

/* Anillo de porcentaje reutilizable */
function ringSVG(pct, cls) {
  const C = 2 * Math.PI * 40, v = pct == null ? 0 : pct;
  const col = pct == null ? "var(--border2)" : v >= 80 ? "var(--ok)" : v >= 50 ? "#f59e0b" : "var(--bad)";
  return `<svg class="ring ${cls || ""}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" class="r-bg"/><circle cx="50" cy="50" r="40" class="r-fg" style="--c0:${C.toFixed(1)};stroke:${col}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - v / 100)).toFixed(1)}"/></svg>`;
}
const fraseMes = (pct, closed) => !closed ? "Aún no cierras citas este mes" : pct >= 90 ? "Excelente mes: casi no fallas" : pct >= 75 ? "Vas bien, sigue así" : pct >= 50 ? "Puedes mejorar: cumple y confirma tus citas" : "Mes difícil. Cada cita cuenta";
function mesCard(now, ms) {
  const closed = ms.ok + ms.no, pct = closed ? Math.round(ms.ok / closed * 100) : null;
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), dia = now.getDate();
  return `<a class="mes-card card" href="#reportes" aria-label="Tu mes: ver reportes">
    <div class="mc-top"><div class="mc-ring">${ringSVG(pct)}<div class="mc-pct"><b>${pct == null ? "—" : pct}</b>${pct == null ? "" : "<small>%</small>"}</div></div>
      <div class="mc-txt"><span class="mc-k">${cap1(MONTHS[now.getMonth()])} · asistencia</span><b>${fraseMes(pct, closed)}</b>
        <span class="mc-prog"><i style="width:${Math.round(dia / dim * 100)}%"></i></span><small>Día ${dia} de ${dim} · quedan ${dim - dia} ${dim - dia === 1 ? "día" : "días"}</small></div></div>
    <div class="mc-line"><span class="ok"><i></i><b>${ms.ok}</b> ${ms.ok === 1 ? "cumplida" : "cumplidas"}</span><span class="no"><i></i><b>${ms.no}</b> no ${ms.no === 1 ? "asistida" : "asistidas"}</span><span class="pe"><i></i><b>${ms.fut + ms.pend}</b> ${ms.fut + ms.pend === 1 ? "pendiente" : "pendientes"}</span></div>
    <span class="mc-go">Ver reportes ${ico("der")}</span></a>`;
}
/* El tono del día: una frase cálida según el día, los festivos y cómo vas */
function vibeDia(now, tdy, rest) {
  const h = now.getHours(), dw = now.getDay();
  const fHoy = festivo(TODAY()), fMan = festivo(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)));
  const pu = puentesProximos(7)[0];
  const fecha = cap1(fmtDay(now));
  const okHoy = tdy.length && tdy.every(e => e.done);
  if (fHoy) return { i: "bandera", c: "var(--fest)", tag: "Festivo · " + fHoy.n, t: tdy.length ? "Festivo, pero con agenda" : "Disfruta el festivo" };
  if (okHoy) return { i: "check", c: "var(--ok)", tag: fecha, t: "Día cumplido. Lo lograste" };
  if (fMan) return { i: "bandera", c: "var(--fest)", tag: "Mañana es festivo", t: !tdy.length ? "Día libre y mañana festivo" : h >= 19 ? "Cierra el día: mañana descansas" : "Hoy a cumplir, mañana a descansar" };
  const tag = pu ? "Puente a la vista" : fecha, i = pu ? "bandera" : h < 12 ? "sol" : h < 19 ? "reloj" : "luna", c = pu ? "var(--fest)" : "var(--acc)";
  if (!tdy.length) return { i, c, tag, t: dw === 0 || dw === 6 ? "Fin de semana libre" : "Día libre, aprovéchalo" };
  if (!rest.length && h >= 19) return { i: "luna", c, tag, t: "Cierra el día tranquilo" };
  if (dw === 5) return { i, c, tag, t: "Viernes: cierra la semana con todo" };
  if (dw === 1 && h < 14) return { i, c, tag, t: "Arranca la semana con calma" };
  if (dw === 0 || dw === 6) return { i, c, tag, t: "Fin de semana a tu ritmo" };
  return { i, c, tag, t: h < 12 ? "Vamos por un buen día" : h < 19 ? "Sigue a tu ritmo" : "Cierra el día tranquilo" };
}
/* Tu día en una línea: franja de horas con tus citas como bloques y la marca de "ahora" */
const hNum = t => { const [h, m] = t.split(":").map(Number); return h + m / 60; };
const hCorta = h => h === 12 ? "12 m." : `${(h % 12) || 12} ${h < 12 || h === 24 ? "a. m." : "p. m."}`;
function dayLine(tdy, now) {
  const timed = tdy.filter(e => e.time).sort((x, y) => x.time.localeCompare(y.time)), allDay = tdy.filter(e => !e.time);
  let a = 6, b = 22;
  timed.forEach(e => { const s0 = hNum(e.time), f = s0 + (Number(e.duration) || 60) / 60; a = Math.min(a, Math.floor(s0)); b = Math.max(b, Math.ceil(f)); });
  a = Math.max(0, a); b = Math.min(24, b);
  const P = v => Math.max(0, Math.min(100, (v - a) / (b - a) * 100));
  const lanes = []; const blocks = timed.map(e => { const s0 = hNum(e.time), f = s0 + (Number(e.duration) || 60) / 60;
    let ln = lanes.findIndex(end => end <= s0); if (ln < 0) { ln = lanes.length; lanes.push(0); } lanes[ln] = f; ln = Math.min(ln, 2);
    const st = stOf(e), c = st === "no" || st === "pend" ? "var(--bad)" : tColor(e.type);
    return `<button type="button" class="dl-b st-${st}" data-open="${esc(e.id)}" style="--l:${P(s0).toFixed(2)}%;--w:${Math.max(P(f) - P(s0), 2.5).toFixed(2)}%;--c:${c};--ln:${ln}" aria-label="${esc(fmtTime(e.time) + " · " + e.title)}"><span>${esc(e.title)}</span></button>`; }).join("");
  const nl = Math.min(lanes.length, 3) || 1;
  let ticks = ""; for (let h = Math.ceil(a / 3) * 3; h <= b; h += 3) ticks += `<span style="--l:${P(h).toFixed(2)}%">${hCorta(h)}</span>`;
  const nh = now.getHours() + now.getMinutes() / 60, inR = nh >= a && nh <= b;
  return `<div class="dl" id="dayLine" data-a="${a}" data-b="${b}" style="--nl:${nl}">
    <div class="dl-h"><span class="dl-k">Tu día</span>${allDay.length ? `<span class="dl-all">${ico("sol")}Todo el día: ${allDay.map(e => `<button type="button" data-open="${esc(e.id)}">${esc(e.title)}</button>`).join(", ")}</span>` : ""}${!tdy.length ? `<span class="dl-free">Sin citas hoy</span>` : ""}</div>
    <div class="dl-track"><span class="dl-past" style="width:${inR ? P(nh).toFixed(2) : nh > b ? 100 : 0}%"></span>${blocks}${inR ? `<i class="dl-now" style="--l:${P(nh).toFixed(2)}%"></i>` : ""}</div>
    <div class="dl-ticks">${ticks}</div></div>`;
}
function moveDayLine() {
  const dl = $("#dayLine"); if (!dl) return; const a = +dl.dataset.a, b = +dl.dataset.b, n = NOW(), nh = n.getHours() + n.getMinutes() / 60;
  const P = Math.max(0, Math.min(100, (nh - a) / (b - a) * 100)); const past = dl.querySelector(".dl-past"), mk = dl.querySelector(".dl-now");
  if (past) past.style.width = P.toFixed(2) + "%"; if (mk) mk.style.setProperty("--l", P.toFixed(2) + "%");
}
/* Cierre del día: desde las 7 p. m., confirma lo de hoy de una vez */
function cierreDia(now, tdy) {
  if (now.getHours() < 19) return "";
  const hechas = tdy.filter(e => evEnd(e) <= now); if (!hechas.length) return "";
  const sinC = hechas.filter(e => stOf(e) === "pend"), ok = hechas.filter(e => e.done).length, no = hechas.filter(e => e.missed).length;
  const nom = (PREFS.nombre || "").split(" ")[0];
  if (!sinC.length) return `<div class="cierre card done"><span class="ci-ico">${ico("luna")}</span><div class="ci-tx"><b>Día cerrado${ok === hechas.length ? ", todo cumplido" : ""}</b><span>${ok} de ${hechas.length} ${hechas.length === 1 ? "cita cumplida" : "citas cumplidas"}${no ? ` · ${no} no ${no === 1 ? "asistida" : "asistidas"}` : ""}. Descansa${nom ? ", " + esc(nom) : ""}.</span></div>
    <div class="mix ci-mix"><i style="--c:var(--ok);flex-grow:${ok || .001}"></i><i style="--c:var(--bad);flex-grow:${no || .001}"></i></div></div>`;
  return `<div class="cierre card"><div class="ci-h"><span class="ci-ico">${ico("luna")}</span><div class="ci-tx"><b>¿Cómo te fue hoy?</b><span>Marca tus citas de hoy y deja tu registro al día.</span></div>
      ${sinC.length > 1 ? `<button type="button" class="btn sm ok" id="ciTodo">${ico("check")}Todo cumplido</button>` : ""}</div>
    <div class="ci-list">${hechas.map(e => { const st = stOf(e); return `<div class="ci-row st-${st}" style="--c:${tColor(e.type)}"><span class="ci-t" data-open="${esc(e.id)}"><b>${esc(e.title)}</b><small>${e.time ? fmtTime(e.time) : "Todo el día"} · ${esc(TYPES[e.type] || "Cita")}</small></span>
      <span class="ci-btns"><button type="button" class="ci-b ok ${st === "ok" ? "on" : ""}" ${st === "ok" ? `data-undo="${esc(e.id)}"` : `data-done="${esc(e.id)}"`} aria-label="Cumplida" aria-pressed="${st === "ok"}">${ico("check")}<em>Sí</em></button>
      <button type="button" class="ci-b no ${st === "no" ? "on" : ""}" ${st === "no" ? `data-undo="${esc(e.id)}"` : `data-missed="${esc(e.id)}"`} aria-label="No asistí" aria-pressed="${st === "no"}">${ico("x")}<em>No</em></button></span></div>`; }).join("")}</div></div>`;
}
/* ───────────────────────── INICIO ───────────────────────── */
let nextEv = null, nextTrip = null, nextTripFor = "";
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
function renderInicio() {
  const now = NOW(); const all = sorted(); const y = now.getFullYear(), mo = now.getMonth(); const t = TODAY();
  const tdy = onDay(t); const up = all.filter(e => !e.done && !e.missed && evEnd(e) >= now);
  nextEv = up[0] || null;
  // Encabezado: el día y una frase con lo importante
  const restantes = tdy.filter(e => !e.done && !e.missed && evEnd(e) >= now);
  const sinConf = tdy.filter(e => stOf(e) === "pend").length;
  const frase = !tdy.length ? "Hoy no tienes compromisos." : !restantes.length ? (sinConf ? `Tu agenda de hoy ya pasó. Te ${sinConf === 1 ? "falta confirmar 1 cita" : "faltan confirmar " + sinConf + " citas"}.` : `Terminaste tu agenda de hoy: ${tdy.filter(e => e.done).length} de ${tdy.length} cumplidos.`)
    : `Te ${restantes.length === 1 ? "queda" : "quedan"} <b>${restantes.length}</b> ${restantes.length === 1 ? "compromiso" : "compromisos"} hoy. El próximo: <b>${esc(restantes[0].title)}</b>${restantes[0].time ? " a las " + fmtTime(restantes[0].time) : "."}`;
  const ms = monthStats(y, mo); const closed = ms.ok + ms.no;
  const vb = vibeDia(now, tdy, restantes);
  $("#hero").innerHTML = `<div class="hero-l"><span class="hero-tag" style="--c:${vb.c}">${ico(vb.i)}${esc(vb.tag)}</span><h1>Hoy</h1><p><b class="vibe">${esc(vb.t)}.</b> ${frase}</p></div>
    ${mesCard(now, ms)}`;
  // Cierre del día (desde las 7 p. m.)
  const ci = cierreDia(now, tdy);
  $("#cierreBox").innerHTML = ci;
  if ($("#ciTodo")) $("#ciTodo").addEventListener("click", async ev => {
    const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true;
    const ids = tdy.filter(e => evEnd(e) <= NOW() && stOf(e) === "pend").map(e => e.id);
    try { await updMany("events", ids.map(id => [id, { done: true, missed: false }])); Haptic.success(); Sfx.play("completar");
      toast(`Día cerrado: ${ids.length} ${ids.length === 1 ? "cita cumplida" : "citas cumplidas"}. ¡Bien hecho!`, "ok"); renderAll();
    } catch (err) { btn.disabled = false; toast("No se pudo guardar. Revisa la conexión.", "bad", "error"); } });
  // Citas sin confirmar (en rojo)
  const pend = pendientes().filter(e => !(ci && e.date === t));
  $("#confirmBox").innerHTML = pend.length ? `<div class="confirm card"><div class="cf-h">${ico("alerta")}<div><b>${pend.length === 1 ? "1 cita sin confirmar" : pend.length + " citas sin confirmar"}</b><span>Ya pasaron. Dime si asististe para llevar tu registro al día.</span></div></div>
    ${pend.slice(0, 4).map(e => `<div class="cf-row"><div class="cf-ev" data-open="${esc(e.id)}"><b>${esc(e.title)}</b><span>${esc(cap1(relDayPast(e.date)))} · ${fmtTime(e.time)}</span></div><div class="cf-act"><button class="btn sm ok" data-done="${esc(e.id)}">${ico("check")}Sí asistí</button><button class="btn sm danger" data-missed="${esc(e.id)}">${ico("x")}No asistí</button></div></div>`).join("")}
    ${pend.length > 4 ? `<a class="btn sm ghost" href="#agenda">Ver las ${pend.length - 4} restantes</a>` : ""}</div>` : "";
  // Avisos de ruta (solo si hay)
  const pu = puentesProximos(14)[0];
  $("#banners").innerHTML = (pu ? `<button type="button" class="banner fest-ban" data-goday="${pu.ds}"><span class="fb-ico">${ico("bandera")}</span><div class="x"><b>${pu.tipo === "santa" ? "Semana Santa" : "Puente festivo"}</b> · ${esc(cap1(fCorto(pu.desde)))} a ${esc(fCorto(pu.hasta))}${pu.tipo === "puente" ? " · " + esc(pu.f.n) : ""}<span>${(() => { const n = sorted().filter(e => e.date >= ymd(pu.desde) && e.date <= ymd(pu.hasta)).length; return n ? n + (n === 1 ? " cita agendada en esos días" : " citas agendadas en esos días") : "Días libres para descansar o viajar"; })()}</span></div>${ico("der")}</button>` : "")
    + (monthWarn[y + "-" + mo] || []).slice(0, 2).map(w => `<div class="banner red">${ico("carro")}<div class="x">${esc(w)}</div></div>`).join("");
  // Próximo compromiso
  const nc = $("#nextCard");
  if (!nextEv) {
    nc.style.removeProperty("--c");
    nc.innerHTML = `<div class="eyebrow">Próximo compromiso</div><div class="next-title">Nada pendiente</div><p class="muted" style="margin:0">Tu agenda está libre. Agenda tu próximo compromiso.</p>
      <div class="actions"><button class="btn primary" data-new>${ico("plus")}Nueva cita</button></div>`;
  } else {
    const L = evLoc(nextEv); nc.style.setProperty("--c", tColor(nextEv.type));
    nc.innerHTML = `<div class="nx-top"><span class="eyebrow">Próximo compromiso</span><span class="badge ${typeC(nextEv.type)}"><i></i>${TYPES[nextEv.type] || "Cita"}</span></div>
      <div class="next-title" data-open="${esc(nextEv.id)}">${esc(nextEv.title)}</div>
      <div class="meta-row"><span>${ico("agenda")}${esc(cap1(relDay(nextEv.date) || fmtDay(evStart(nextEv))))}</span><span>${ico("reloj")}${fmtTime(nextEv.time)}</span>${L ? `<span>${ico("pin")}${esc(locLabel(L))}${nextEv.place ? " · " + esc(nextEv.place) : ""}</span>` : ""}</div>
      <div class="count2" id="countdown" role="timer"></div>
      <div id="nextTrip"></div>
      <div class="actions">${comoLlegar(nextEv, L, "btn sm")}<button class="btn sm ok" data-done="${esc(nextEv.id)}">${ico("check")}Cumplida</button><button class="btn sm ghost" data-edit="${esc(nextEv.id)}">${ico("edit")}Editar</button></div>`;
    updateCountdown();
    if (L && !sameLoc(L, homeLoc())) {
      const key = nextEv.id + rKey(homeLoc(), L);
      const paint = r => { const box = $("#nextTrip"); if (!box || !r) return;
        const leave = new Date(evStart(nextEv).getTime() - (r.min + 15) * 6e4);
        box.innerHTML = `<div class="trip">${ico(r.src === "vuelo" ? "avion" : "carro")}<span>Desde tu casa: <b>${tripText(r)}</b></span>${r.src !== "vuelo" && nextEv.time ? `<span>· ${salirTxt()} <b>${fmtClock(leave)} ${leave.getHours() >= 12 ? "p. m." : "a. m."}</b>${ymd(leave) !== nextEv.date ? " (" + fmtShort(leave) + ")" : ""}</span>` : ""}</div>`; };
      if (nextTripFor === key && nextTrip) paint(nextTrip);
      else { $("#nextTrip").innerHTML = `<div class="trip">${ico("carro")}<span class="skel" style="display:inline-block;width:220px;height:14px;vertical-align:middle"></span></div>`;
        routeInfo(homeLoc(), L).then(r => { nextTrip = r; nextTripFor = key; paint(r); }); }
    }
  }
  // Hoy y próximos días
  $("#todayCount").textContent = tdy.length ? tdy.filter(e => e.done).length + " de " + tdy.length + " cumplidos" : "";
  $("#hoyLine").innerHTML = dayLine(tdy, now);
  $("#todayTl").innerHTML = tdy.length ? tdy.map(e => tlItem(e)).join("") : `<div class="empty">${illus("sol")}Hoy no tienes nada agendado.<button class="btn sm" data-new>${ico("plus")}Agregar algo para hoy</button></div>`;
  const wEnd = new Date(y, mo, now.getDate() + 8);
  const wk = all.filter(e => e.date > t && evStart(e) < wEnd);
  const grp = {}; wk.slice(0, 6).forEach(e => (grp[e.date] = grp[e.date] || []).push(e));
  $("#weekTl").innerHTML = wk.length ? Object.entries(grp).map(([ds, list]) => { const dd = parseYmd(ds), fe = festivo(ds), tot = onDay(ds).length;
      return `<div class="wd-g"><button type="button" class="wd-tile ${fe ? "fest" : ""}" data-goday="${ds}" aria-label="Ver ${esc(fmtDay(dd))} en la agenda"><small>${DOWS[(dd.getDay() + 6) % 7]}</small><b>${dd.getDate()}</b></button>
        <div class="wd-items"><div class="wd-lbl"><b>${esc(cap1(relDay(ds) || fmtDay(dd).split(",")[0]))}</b><span>${dd.getDate()} de ${MONTHS[dd.getMonth()]} · ${tot} ${tot === 1 ? "cita" : "citas"}</span>${fe ? `<span class="wd-fest">${ico("bandera")}${esc(fe.n)}</span>` : ""}</div>${list.map(e => tlItem(e)).join("")}</div></div>`; }).join("")
      + (wk.length > 6 ? `<a class="btn sm ghost wd-more" href="#agenda">Ver ${wk.length - 6} más en la agenda</a>` : "") : `<div class="empty">${ico("reloj")}Semana despejada.</div>`;
  const wkKey = y + "-" + mo;
  if (monthKm[wkKey] == null && MUN.length && !monthBusy[wkKey]) { monthBusy[wkKey] = 1; computeMonth(y, mo).then(() => { delete monthBusy[wkKey]; if (current === "inicio" && (monthWarn[wkKey] || []).length) renderInicio(); }); }
}
function relDayPast(ds) { const t = parseYmd(TODAY()), d = parseYmd(ds); const n = Math.round((t - d) / 864e5); return n === 0 ? "hoy" : n === 1 ? "ayer" : "hace " + n + " días"; }
const dotColor = e => { const s = stOf(e); return s === "no" || s === "pend" ? "var(--bad)" : s === "ok" ? "var(--ok)" : tColor(e.type); };
/* Cuenta regresiva tranquila: "Faltan 2 h 10 min" con barra, sin segundos */
function cuenta(e) {
  const n = NOW(), st = evStart(e), en = evEnd(e), ms = st - n;
  let k, big, sub, pct, cls = "";
  if (ms <= 0) { pct = Math.min(100, (n - st) / Math.max(1, en - st) * 100); k = "Ahora"; big = "En curso"; sub = e.time ? "termina a las " + fmtTime(pad(en.getHours()) + ":" + pad(en.getMinutes())) : "todo el día"; cls = "live"; }
  else { const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    k = "Faltan"; big = d ? `${d} ${d === 1 ? "día" : "días"}${h ? ` y ${h} h` : ""}` : h ? `${h} h ${m} min` : m ? `${m} min` : "menos de 1 min";
    sub = d ? "para este compromiso" : ms < 36e5 ? "ya casi: alístate" : "para que empiece";
    pct = Math.max(3, 100 - ms / 864e5 * 100); cls = ms < 36e5 ? "soon" : ""; }
  return { cls, html: `<div class="c2-t"><span>${k}</span><b>${big}</b><em>${sub}</em></div><div class="c2-bar" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></div>` };
}
function pintaCuenta(box, e) { if (!box || !e) return; const c = cuenta(e); box.className = "count2 " + c.cls; if (box.dataset.h !== c.html) { box.dataset.h = c.html; box.innerHTML = c.html; } }
/* "Cómo llegar": Waze si es otro municipio; si solo hay dirección, Google Maps */
function comoLlegar(e, L, cls) {
  if (L && !sameLoc(L, homeLoc())) return `<a class="${cls} waze" href="${wazeUrl(L)}" target="_blank" rel="noopener">${ico("nav")}Cómo llegar</a>`;
  if (e.place) return `<a class="${cls}" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.place + (L ? ", " + L.name : ""))}" target="_blank" rel="noopener">${ico("nav")}Cómo llegar</a>`;
  return "";
}
const salirTxt = () => PREFS.pushSalir !== false && "Notification" in window && Notification.permission === "granted" ? "te aviso para salir a las" : "sal a las";
function updateCountdown() {
  moveDayLine();
  if (nextEv) pintaCuenta($("#countdown"), nextEv);
  const dc = $("#dCount"); if (dc) { const e = S.events.find(x => x.id === dc.dataset.id); if (e) pintaCuenta(dc, e); }
}
function tlItem(e, withDate) {
  const L = evLoc(e); const st = stOf(e);
  return `<div class="tl-item st-${st}" style="--c:${st === "no" || st === "pend" ? "var(--bad)" : tColor(e.type)}"><div class="tl-time">${horaBloque(e.time)}${withDate ? `<small>${esc(fmtShort(evStart(e)))}</small>` : ""}</div>
    <div class="tl-body" data-open="${esc(e.id)}"><div class="t">${esc(e.title)}</div><div class="s">${esc(TYPES[e.type] || "")}${L ? " · " + esc(L.name) : ""}${e.place ? " · " + esc(e.place) : ""}</div>${ST_LABEL[st] ? stBadge(e) : ""}</div>
    ${st === "ok" ? `<button class="icon-btn on-ok" data-undo="${esc(e.id)}" aria-label="Marcar pendiente" title="Cumplida · toca para deshacer">${ico("check")}</button>`
      : st === "no" ? `<button class="icon-btn on-no" data-undo="${esc(e.id)}" aria-label="Quitar no asistida" title="No asististe · toca para deshacer">${ico("x")}</button>`
      : `<button class="icon-btn" data-done="${esc(e.id)}" aria-label="Marcar cumplida" title="Marcar cumplida">${ico("check")}</button>`}</div>`;
}

/* Acciones comunes con delegación */
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-done],[data-missed],[data-undo],[data-edit],[data-del],[data-day],[data-goday],[data-new],[data-sec]");
  if (!t) return; if (swiped && t.dataset.day) return;
  if (t.dataset.done) markDone(t.dataset.done);
  else if (t.dataset.missed) markMissed(t.dataset.missed);
  else if (t.dataset.undo) markPending(t.dataset.undo);
  else if (t.dataset.edit) { const e = S.events.find(x => x.id === t.dataset.edit); if (e) openEventSheet(e); }
  else if (t.dataset.del) confirmDelete(t.dataset.del);
  else if (t.dataset.day) { const desdeMes = agView === "mes"; selDay = t.dataset.day; calM = monthStart(parseYmd(selDay)); agView = "semana"; renderAgenda(); Sfx.play("toque"); Haptic.tap(); if (desdeMes) { Motion.swap($("#weekWrap"), "sw-up"); window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" }); } }
  else if (t.dataset.goday) { selDay = t.dataset.goday; calM = monthStart(parseYmd(selDay)); agView = "semana"; location.hash = "#agenda"; }
  else if (t.hasAttribute("data-new")) openEventSheet(null, t.dataset.newdate ? { date: t.dataset.newdate } : null);
  else if (t.dataset.sec) { ev.preventDefault(); const el = document.getElementById(t.dataset.sec); if (el) el.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); }
});
/* Pregunta tipo iOS encima de todo (incluso de una hoja abierta). Devuelve el value del botón o null */
function askConfirm(o) {
  return new Promise(res => {
    const ov = document.createElement("div"); ov.className = "cf-ov";
    ov.innerHTML = `<div class="cf" role="alertdialog" aria-modal="true" aria-labelledby="cfT" aria-describedby="cfP"><div class="cf-i" style="--c:${o.color || "var(--warn)"}">${ico(o.icon || "alerta")}</div>
      <h3 id="cfT">${esc(o.title)}</h3><p id="cfP">${o.html}</p><div class="cf-b">${o.buttons.map((b, i) => `<button type="button" class="${b.kind || ""}" data-v="${i}">${b.icon ? ico(b.icon) : ""}${esc(b.label)}</button>`).join("")}</div></div>`;
    document.body.appendChild(ov); Sfx.play("alerta"); Haptic.tap();
    const onK = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); } };
    function done(v) { if (ov.classList.contains("out")) return; ov.classList.add("out"); document.removeEventListener("keydown", onK, true); setTimeout(() => ov.remove(), 240); res(v); }
    ov.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) { Haptic.tap(); done(o.buttons[+b.dataset.v].value); } else if (e.target === ov) done(null); });
    document.addEventListener("keydown", onK, true);
    setTimeout(() => { const f = ov.querySelector("[data-v]"); if (f) f.focus({ preventScroll: true }); }, 60);
  });
}
const ahoraTxt = () => { const n = NOW(); return fmtTime(pad(n.getHours()) + ":" + pad(n.getMinutes())); };
function confirmDelete(id) {
  const e = S.events.find(x => x.id === id); if (!e) return;
  const sig = e.serie ? serieOf(e).filter(x => x.date >= e.date) : [];
  openSheet(`<div class="sheet-h"><div><div class="eyebrow" style="color:var(--bad)">Eliminar</div><h2>¿Eliminar esta cita?</h2></div><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <div class="del-ev" style="--c:${tColor(e.type)}">${tIco(e.type)}<div><b>${esc(e.title)}</b><span>${esc(cap1(fmtDay(evStart(e))))} · ${fmtTime(e.time)}${e.serie ? " · se repite" : ""}</span></div></div>
    <p class="muted" style="margin:0">Se borra por completo de CRONOVA y de la nube, en todos tus dispositivos. Tendrás unos segundos para deshacerlo.</p>
    <div class="sheet-f">${sig.length > 1 ? `<button class="btn danger" id="delAll">${ico("trash")}Esta y las siguientes (${sig.length})</button>` : `<button class="btn ghost" data-close>Cancelar</button>`}<button class="btn danger-solid" id="delOk">${ico("trash")}${sig.length > 1 ? "Solo esta" : "Eliminar"}</button></div>`, { label: "Eliminar cita" });
  $("#delOk").addEventListener("click", () => { closeSheet(); Haptic.tap(); delDoc("events", id); });
  if ($("#delAll")) $("#delAll").addEventListener("click", () => { closeSheet(); Haptic.tap(); delMany("events", sig.map(x => x.id)); });
}

/* ───────────────────────── AGENDA ───────────────────────── */
const TICO = { cita: "cita", compromiso: "maletin", viaje: "avion", llamada: "llamada", personal: "corazon" };
const tColor = t => `var(--t-${TYPES[t] ? t : "cita"})`;
const tIco = t => `<span class="t-ico" style="--c:${tColor(t)}">${ico(TICO[t] || "cita")}</span>`;
let calM = minMonth(), selDay = TODAY(), agView = "semana", feedType = "todos", feedQ = "";
function relLong(ds) { const r = relDay(ds); if (r) return r; const dl = Math.round((parseYmd(ds) - parseYmd(TODAY())) / 864e5); return dl > 0 ? "En " + dl + " días" : "Hace " + (-dl) + " días"; }
/* ── Agenda: la semana como recorrido (B) y el mes como mapa de calor (C) ── */
const weekOf = ds => { const d = parseYmd(ds); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const lastDayAllowed = () => ymd(new Date(maxMonth().getFullYear(), maxMonth().getMonth() + 1, 0));
function navSwipe(el, prev, next) {
  if (!el || el.dataset.sw) return; el.dataset.sw = 1; let x0 = null, y0 = 0;
  el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchend", e => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const btn = $(dx < 0 ? next : prev); if (!btn || btn.disabled) return;
    swiped = true; setTimeout(() => swiped = false, 350); Haptic.tap(); btn.click();
  });
}
function monthInfo(y, m) {
  const mEv = sorted().filter(e => { const d = parseYmd(e.date); return d.getFullYear() === y && d.getMonth() === m; });
  const dim = new Date(y, m + 1, 0).getDate();
  const firstDay = (y === NOW().getFullYear() && m === NOW().getMonth()) ? NOW().getDate() : 1;
  let free = 0; for (let d = firstDay; d <= dim; d++) { const ds = y + "-" + pad(m + 1) + "-" + pad(d); if (!mEv.some(e => e.date === ds)) free++; }
  const away = new Set(mEv.filter(e => { const l = evLoc(e); return l && !sameLoc(l, homeLoc()); }).map(e => e.date)).size;
  const fMes = PREFS.festivos === false ? 0 : Object.keys(festivosDe(y)).filter(k => +k.slice(5, 7) === m + 1).length;
  return { mEv, dim, free, away, fMes, ok: mEv.filter(e => e.done).length, mal: mEv.filter(e => stOf(e) === "no" || stOf(e) === "pend").length, fut: mEv.filter(e => stOf(e) === "fut").length };
}
/* Mapa de calor del mes: más lima = día más lleno */
function heatGrid(y, m, mini) {
  const t = TODAY(), dim = new Date(y, m + 1, 0).getDate(), off = (new Date(y, m, 1).getDay() + 6) % 7;
  let h = DOWS.map(d => `<span class="hw">${d[0].toUpperCase()}</span>`).join("") + "<i></i>".repeat(off);
  for (let d = 1; d <= dim; d++) {
    const ds = y + "-" + pad(m + 1) + "-" + pad(d), evs = onDay(ds), n = evs.length, fe = festivo(ds), past = isPastDay(ds);
    const lv = n >= 3 ? 3 : n, alerta = evs.some(e => stOf(e) === "pend" || stOf(e) === "no");
    h += `<button type="button" class="hday l${lv} ${past ? "past" : ""} ${ds === t ? "today" : ""} ${ds === selDay ? "sel" : ""} ${fe ? "fest" : ""} ${alerta ? "alerta" : ""}" data-day="${ds}" aria-label="${esc(cap1(fmtDay(parseYmd(ds))))}${fe ? ", festivo: " + esc(fe.n) : ""}, ${n} ${n === 1 ? "cita" : "citas"}">${d}${!mini && n ? `<small>${n}</small>` : ""}</button>`;
  }
  return `<div class="heat ${mini ? "mini" : ""}">${h}</div><div class="heat-leg">Menos<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i>Más</div>`;
}
function renderAgenda() {
  if (calM < minMonth()) calM = minMonth(); if (calM > maxMonth()) calM = maxMonth();
  $("#agSub").textContent = agView === "semana" ? "Tu semana, día por día." : agView === "mes" ? "Toca un día para verlo." : "Todo lo que viene, en orden.";
  [["vwSem", "semana"], ["vwMes", "mes"], ["vwLista", "lista"]].forEach(([id, v]) => $("#" + id).setAttribute("aria-pressed", agView === v));
  $("#weekWrap").hidden = agView !== "semana"; $("#monthWrap").hidden = agView !== "mes"; $("#listWrap").hidden = agView !== "lista";
  if (agView === "lista") return renderFeed();
  if (agView === "mes") return renderMes();
  renderSemana();
}
function renderSemana() {
  const t = TODAY(); if (selDay > lastDayAllowed()) selDay = lastDayAllowed();
  const mon = weekOf(selDay), minW = weekOf(t), sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  const [wl, range] = weekLabel(mon), esta = ymd(mon) === ymd(minW);
  $("#wkBar").innerHTML = `<button class="arw" id="wkPrev" aria-label="Semana anterior" ${mon <= minW ? "disabled" : ""}>${ico("izq")}</button>
    <div class="wk-t"><b>${esc(wl)}</b><span>${esc(range)}</span></div>
    <button class="arw" id="wkNext" aria-label="Semana siguiente" ${ymd(sun) >= lastDayAllowed() ? "disabled" : ""}>${ico("der")}</button>
    ${esta ? "" : `<button class="btn sm" id="wkHoy">Hoy</button>`}`;
  const go = dd => { const d = parseYmd(selDay); d.setDate(d.getDate() + dd); let ds = ymd(d); if (ds < ymd(minW)) ds = t; selDay = ds; calM = monthStart(parseYmd(ds)); calDir = Math.sign(dd); renderAgenda(); };
  $("#wkPrev").onclick = () => go(-7); $("#wkNext").onclick = () => go(7);
  if ($("#wkHoy")) $("#wkHoy").onclick = () => { calDir = -1; selDay = t; calM = minMonth(); renderAgenda(); };
  let strip = "";
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon); d.setDate(mon.getDate() + i); const ds = ymd(d), evs = onDay(ds), fe = festivo(ds);
    strip += `<button type="button" class="wd ${ds === selDay ? "on" : ""} ${ds === t ? "today" : ""} ${isPastDay(ds) ? "past" : ""} ${fe ? "fest" : ""}" data-day="${ds}" aria-pressed="${ds === selDay}" aria-label="${esc(cap1(fmtDay(d)))}, ${evs.length} ${evs.length === 1 ? "cita" : "citas"}">
      <small>${DOWS[i]}</small><b>${d.getDate()}</b><span class="dots">${evs.slice(0, 3).map(e => `<i style="--c:${dotColor(e)}"></i>`).join("")}${evs.length > 3 ? "<em>+</em>" : ""}</span></button>`;
  }
  $("#wstrip").innerHTML = strip; navSwipe($("#wstrip"), "#wkPrev", "#wkNext");
  if (calDir) { Motion.swap($("#wstrip"), calDir > 0 ? "sw-l" : "sw-r"); calDir = 0; }
  // El día elegido como recorrido
  const sd = parseYmd(selDay), past = isPastDay(selDay), list = onDay(selDay), fe = festivo(selDay);
  const nOk = list.filter(e => e.done).length;
  $("#flowHead").innerHTML = `<div class="fh-t"><b>${esc(cap1(sd.toLocaleDateString("es-CO", { weekday: "long" })))} ${sd.getDate()}</b>
      <span>${esc(relLong(selDay))}${list.length ? ` · ${list.length} ${list.length === 1 ? "cita" : "citas"}${nOk ? ` · ${nOk} ${nOk === 1 ? "cumplida" : "cumplidas"}` : ""}` : ""}</span></div>
    ${past ? "" : `<button class="btn sm primary" data-new data-newdate="${selDay}">${ico("plus")}Agregar</button>`}`;
  const now = NOW(), nx = sorted().find(e => !e.done && !e.missed && evEnd(e) >= now);
  const timed = list.filter(e => e.time), untimed = list.filter(e => !e.time);
  let h = fe ? `<div class="fest-band">${ico("bandera")}<div><b>Festivo</b><span>${esc(fe.n)}</span></div></div>` : "";
  if (!list.length) h += `<div class="free">${illus(past ? "reloj" : "sol")}<b>${past ? "Este día ya pasó" : "Día libre"}</b><span>${past ? "No tuviste citas este día." : "No tienes nada agendado. Toca Agregar para planear algo."}</span></div>`;
  untimed.forEach(e => h += flowItem(e, nx));
  const esHoy = selDay === t; let puesto = !esHoy, prevEnd = null;
  timed.forEach(e => {
    if (!puesto && evStart(e) > now) { h += ahoraMarca(now); puesto = true; }
    else if (prevEnd) { const g = Math.round((evStart(e) - prevEnd) / 6e4); if (g >= 60) h += `<div class="gap-free">${ico("sol")}Libre ${fmtDur(g)}</div>`; }
    h += flowItem(e, nx); prevEnd = prevEnd && prevEnd > evEnd(e) ? prevEnd : evEnd(e);
  });
  if (!puesto && timed.length) h += ahoraMarca(now);
  $("#dayFlow").innerHTML = h;
  if (lastFlowDay && lastFlowDay !== selDay) Motion.swap($("#dayFlow"), "sw-up"); lastFlowDay = selDay;
  // Al lado (computador): el mes como mapa de calor
  const sy = sd.getFullYear(), sm = sd.getMonth(), mi = monthInfo(sy, sm);
  $("#agSide").innerHTML = `<div class="as-h"><b>${cap1(MONTHS[sm])} <span>${sy}</span></b><button class="btn sm ghost" id="asMes">Ver mes${ico("der")}</button></div>
    ${heatGrid(sy, sm, true)}
    <div class="as-k"><span><b>${mi.mEv.length}</b> citas</span><span><b>${mi.ok}</b> cumplidas</span><span><b>${mi.free}</b> días libres</span></div>`;
  $("#asMes").onclick = () => { calM = monthStart(sd); agView = "mes"; renderAgenda(); Motion.swap($("#monthWrap"), "sw-up"); };
}
let lastFlowDay = null;
const ahoraMarca = n => `<div class="now-mark"><i></i><b>Ahora · ${fmtTime(pad(n.getHours()) + ":" + pad(n.getMinutes()))}</b></div>`;
function flowItem(e, nx) {
  const L = evLoc(e), st = stOf(e), isNx = nx && nx.id === e.id;
  const soon = isNx && e.date === TODAY() && e.time ? Math.round((evStart(e) - NOW()) / 6e4) : null;
  return `<div class="fi st-${st} ${isNx ? "nx" : ""}" style="--c:${dotColor(e)}"><div class="fi-tm">${e.time ? horaBloque(e.time) : "Todo<small class='ap'>el día</small>"}</div><span class="fi-nd"></span>
    <div class="fi-c"><div class="fi-t" data-open="${esc(e.id)}"><b>${esc(e.title)}</b><span>${esc(TYPES[e.type] || "Cita")}${L ? " · " + esc(locLabel(L)) : ""}${e.time ? " · " + fmtDur(Number(e.duration) || 60) : ""}</span>
      ${ST_LABEL[st] && st !== "ok" ? stBadge(e) : soon != null && soon > 0 && soon < 240 ? `<span class="fi-tag">${ico("reloj")}En ${fmtDur(soon)}</span>` : isNx ? `<span class="fi-tag">${ico("estrella")}Lo próximo</span>` : ""}</div>
    ${st === "ok" ? `<button class="chk on" data-undo="${esc(e.id)}" aria-label="Cumplida · toca para deshacer">${ico("check")}</button>`
      : st === "no" ? `<button class="chk no" data-undo="${esc(e.id)}" aria-label="No asististe · toca para deshacer">${ico("x")}</button>`
      : `<button class="chk" data-done="${esc(e.id)}" aria-label="Marcar cumplida"></button>`}</div></div>`;
}
function renderMes() {
  const y = calM.getFullYear(), m = calM.getMonth(), t = TODAY(), mi = monthInfo(y, m);
  const esHoyMes = y === NOW().getFullYear() && m === NOW().getMonth();
  $("#monthHero").innerHTML = `<div class="mh-head"><button class="arw" id="calPrev" aria-label="Mes anterior" ${calM <= minMonth() ? "disabled" : ""}>${ico("izq")}</button>
      <div class="mh-name"><b>${cap1(MONTHS[m])}</b><span>${y}${esHoyMes ? " · este mes" : ""}</span></div>
      <button class="arw" id="calNext" aria-label="Mes siguiente" ${calM >= maxMonth() ? "disabled" : ""}>${ico("der")}</button>
      ${esHoyMes ? "" : `<button class="btn sm" id="calToday">Hoy</button>`}</div>
    <div class="mh-tiles"><div><b>${mi.mEv.length}</b><span>${mi.mEv.length === 1 ? "cita" : "citas"}</span></div><div class="ok"><b>${mi.ok}</b><span>${mi.ok === 1 ? "cumplida" : "cumplidas"}</span></div><div><b>${mi.free}</b><span>${mi.free === 1 ? "día libre" : "días libres"}</span></div></div>
    ${mi.fut || mi.mal || mi.away || mi.fMes ? `<div class="mh-line">${mi.fut ? `<span><b>${mi.fut}</b> por venir</span>` : ""}${mi.mal ? `<span class="bad"><b>${mi.mal}</b> sin asistir o confirmar</span>` : ""}${mi.away ? `<span><b>${mi.away}</b> ${mi.away === 1 ? "día fuera de casa" : "días fuera de casa"}</span>` : ""}${mi.fMes ? `<span class="fest"><b>${mi.fMes}</b> ${mi.fMes === 1 ? "festivo" : "festivos"}</span>` : ""}</div>` : ""}`;
  $("#calPrev").onclick = () => { calM = new Date(y, m - 1, 1); calDir = -1; renderAgenda(); };
  $("#calNext").onclick = () => { calM = new Date(y, m + 1, 1); calDir = 1; renderAgenda(); };
  if ($("#calToday")) $("#calToday").onclick = () => { calDir = -1; calM = minMonth(); selDay = t; renderAgenda(); };
  $("#cal").innerHTML = heatGrid(y, m, false); navSwipe($("#cal"), "#calPrev", "#calNext");
  if (calDir) { Motion.swap($("#cal"), calDir > 0 ? "sw-l" : "sw-r"); Motion.swap($(".mh-name"), calDir > 0 ? "sw-l" : "sw-r"); calDir = 0; }
  const desde = esHoyMes ? NOW() : new Date(y, m, 1);
  const vienen = mi.mEv.filter(e => !e.done && !e.missed && evEnd(e) >= desde).slice(0, 4);
  $("#monthNext").innerHTML = `<div class="h2">Lo que viene<span>${cap1(MONTHS[m])}</span></div>` + (vienen.length
    ? `<div class="tickets">${vienen.map(e => { const L = evLoc(e), d = evStart(e); return `<button type="button" class="tk" data-open="${esc(e.id)}" style="--c:${tColor(e.type)}"><small>${esc((relDay(e.date) || cap1(fmtShort(d))).toUpperCase())}${e.time ? " · " + fmtTime(e.time) : ""}</small><b>${esc(e.title)}</b><span>${esc(TYPES[e.type] || "Cita")}${L ? " · " + esc(locLabel(L)) : ""}</span></button>`; }).join("")}</div>`
    : `<div class="card free">${illus("sol")}<b>Nada por venir este mes</b><span>Toca un día para planear algo.</span></div>`);
}
function evCard(e) { return feedEvent(e); }
/* Detalle de una cita (toque en cualquier cita) */
function openEventDetail(e) {
  const L = evLoc(e); const st = stOf(e);
  const acts = st === "fut" ? `<button class="btn ok" id="dDone">${ico("check")}Marcar cumplida</button>`
    : st === "pend" ? `<button class="btn ok" id="dDone">${ico("check")}Sí asistí</button><button class="btn danger" id="dMiss">${ico("x")}No asistí</button>`
    : st === "ok" ? `<button class="btn" id="dUndo">${ico("recargar")}Marcar pendiente</button>`
    : `<button class="btn ok" id="dDone">${ico("check")}Sí asistí</button><button class="btn" id="dUndo">${ico("recargar")}Quitar "no asistí"</button>`;
  openSheet(`<div class="sheet-h"><span class="eyebrow">${esc(TYPES[e.type] || "Cita")}</span><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <div class="ev-detail"><div class="hd">${tIco(e.type)}<div style="min-width:0"><h2>${esc(e.title)}</h2><div class="muted">${esc(cap1(fmtDay(evStart(e))))} · ${fmtTime(e.time)} · ${fmtDur(Number(e.duration) || 60)}</div></div></div>
      ${st === "no" ? `<div class="st-banner no">${ico("alerta")}<div><b>No asististe a esta cita</b><span>Quedó registrada como no asistida.</span></div></div>`
        : st === "pend" ? `<div class="st-banner no">${ico("alerta")}<div><b>Esta cita ya pasó y no la has confirmado</b><span>¿Asististe?</span></div></div>`
        : st === "ok" ? `<div class="st-banner ok">${ico("check")}<div><b>Cumplida</b><span>¡Bien hecho!</span></div></div>` : `<div class="count2" id="dCount" data-id="${esc(e.id)}" role="timer"></div>`}
      <div class="kv-list">${L ? `<div>${ico("pin")}<span>${esc(locLabel(L))}${e.place ? "<br><span class='muted'>" + esc(e.place) + "</span>" : ""}</span></div>` : ""}
        ${e.serie ? `<div>${ico("recargar")}<span>${esc(REP[e.rep] || "Se repite")} · ${serieOf(e).length} citas en la serie</span></div>` : ""}
        ${e.contact ? `<div>${ico("perfil")}<span>${esc(e.contact)}</span></div>` : ""}${e.notes ? `<div>${ico("edit")}<span>${esc(e.notes)}</span></div>` : ""}
        ${L && !sameLoc(L, homeLoc()) && st === "fut" ? `<div>${ico("carro")}<span id="dTrip">Calculando desde tu casa…</span></div>` : ""}
        ${!L && !e.contact && !e.notes ? `<div>${ico("info")}<span class="muted">Sin lugar ni notas.</span></div>` : ""}</div>
    </div>
    <div class="sheet-f det-f">${acts}${st === "fut" ? comoLlegar(e, L, "btn") : ""}<span class="sp"></span><button class="icon-btn" id="dEdit" aria-label="Editar" title="Editar">${ico("edit")}</button><button class="icon-btn danger-i" id="dDel" aria-label="Eliminar" title="Eliminar">${ico("trash")}</button></div>`, { label: "Detalle de la cita" });
  pintaCuenta($("#dCount"), e);
  if ($("#dTrip")) routeInfo(homeLoc(), L).then(r => { const x = $("#dTrip"); if (!x || !r) return; const leave = new Date(evStart(e).getTime() - (r.min + 15) * 6e4);
    x.innerHTML = `Desde tu casa: <b>${tripText(r)}</b>${r.src !== "vuelo" && e.time ? `<br><span class="muted">${cap1(salirTxt())} ${fmtClock(leave)} ${leave.getHours() >= 12 ? "p. m." : "a. m."}</span>` : ""}`; });
  if ($("#dDone")) $("#dDone").onclick = () => { closeSheet(true); markDone(e.id); };
  if ($("#dMiss")) $("#dMiss").onclick = () => { closeSheet(); markMissed(e.id); };
  if ($("#dUndo")) $("#dUndo").onclick = () => { closeSheet(); markPending(e.id); };
  $("#dEdit").onclick = () => openEventSheet(e);
  $("#dDel").onclick = () => { closeSheet(true); confirmDelete(e.id); };
}
document.addEventListener("click", ev => { const b = ev.target.closest("[data-open]"); if (!b) return; const e = S.events.find(x => x.id === b.dataset.open); if (e) openEventDetail(e); });

/* Lista tipo línea de tiempo */
function feedEvent(e) {
  const L = evLoc(e); const away = L && !sameLoc(L, homeLoc());
  const dl = Math.round((parseYmd(e.date) - parseYmd(TODAY())) / 864e5);
  const soon = !e.done && e.date === TODAY() && e.time ? Math.round((evStart(e) - NOW()) / 6e4) : null;
  const st = stOf(e);
  return `<button type="button" class="fev st-${st}" data-open="${esc(e.id)}" style="--c:${dotColor(e)}">
    <div class="tm"><b>${horaBloque(e.time)}</b><span>${e.time ? fmtDur(Number(e.duration) || 60) : "todo el día"}</span></div>
    <div class="mid">${tIco(e.type)}<div style="min-width:0"><div class="ttl">${esc(e.title)}</div><div class="sub">${esc(TYPES[e.type] || "Cita")}${L ? " · " + esc(locLabel(L)) : ""}${e.place ? " · " + esc(e.place) : ""}</div></div></div>
    <div class="chips">${ST_LABEL[st] ? stBadge(e) : soon != null && soon > 0 && soon < 180 ? `<span class="badge" style="--c:var(--bad)"><i></i>en ${fmtDur(soon)}</span>` : dl > 1 ? `<span class="badge"><i></i>en ${dl} días</span>` : ""}${away ? `<span class="badge" style="--c:var(--t-viaje)">${ico("carro")}Fuera de casa</span>` : ""}</div></button>`;
}
/* En el día de hoy, una línea "Ahora" entre lo que ya pasó y lo que viene */
function conAhora(evs) {
  const n = NOW(); let out = "", puesto = false;
  evs.forEach(e => { if (!puesto && e.time && evStart(e) > n) { out += `<div class="now-line"><span>Ahora · ${fmtTime(pad(n.getHours()) + ":" + pad(n.getMinutes()))}</span></div>`; puesto = true; } out += feedEvent(e); });
  return out;
}
function weekLabel(monday) {
  const t = parseYmd(TODAY()); const tm = new Date(t); tm.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  const diff = Math.round((monday - tm) / (7 * 864e5)); const sun = new Date(monday); sun.setDate(monday.getDate() + 6);
  const range = `${monday.getDate()} ${MONTHS[monday.getMonth()].slice(0, 3)} – ${sun.getDate()} ${MONTHS[sun.getMonth()].slice(0, 3)}`;
  return [diff === 0 ? "Esta semana" : diff === 1 ? "Próxima semana" : "Semana del " + monday.getDate() + " de " + MONTHS[monday.getMonth()], range];
}
function renderFeed() {
  const filt = $("#feedFilters");
  filt.innerHTML = `<button type="button" data-ft="todos" aria-pressed="${feedType === "todos"}">Todo</button>` + Object.entries(TYPES).map(([k, v]) => `<button type="button" class="c-${k}" data-ft="${k}" aria-pressed="${feedType === k}">${ico(TICO[k])}${v}</button>`).join("");
  filt.querySelectorAll("[data-ft]").forEach(b => b.onclick = () => { feedType = b.dataset.ft; Sfx.play("toque"); renderFeed(); });
  const t = TODAY(); const q = norm(feedQ);
  const evs = sorted().filter(e => e.date >= t && (feedType === "todos" || (TYPES[e.type] ? e.type : "cita") === feedType) && (!q || norm(e.title + " " + (e.city || "") + " " + (e.place || "") + " " + (e.contact || "")).includes(q)));
  if (!evs.length) { $("#upList").innerHTML = `<div class="free">${illus(q || feedType !== "todos" ? "buscar" : "sol")}<b>${q || feedType !== "todos" ? "Nada con ese filtro" : "Agenda despejada"}</b><span>${q || feedType !== "todos" ? "Prueba con otro tipo o búsqueda." : "No tienes compromisos de hoy en adelante."}</span><button class="btn sm primary" data-new>${ico("plus")}Agendar algo</button></div>`; return; }
  const weeks = []; evs.forEach(e => { const d = parseYmd(e.date); const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const k = ymd(mon);
    let w = weeks.find(x => x.k === k); if (!w) { w = { k, mon, days: [] }; weeks.push(w); } let dd = w.days.find(x => x.ds === e.date); if (!dd) { dd = { ds: e.date, evs: [] }; w.days.push(dd); } dd.evs.push(e); });
  let prev = null;
  $("#upList").innerHTML = weeks.map(w => { const [wl, range] = weekLabel(w.mon); const n = w.days.reduce((s, d) => s + d.evs.length, 0);
    return `<div class="wk"><div class="wk-h">${wl}<span class="range">${range}</span><span class="badge" style="--c:var(--acc)">${n} ${n === 1 ? "evento" : "eventos"}</span></div>${w.days.map(d => {
      const dt = parseYmd(d.ds); let gap = "";
      if (prev) { const g = Math.round((dt - parseYmd(prev)) / 864e5) - 1; if (g >= 1) { const fs = []; for (let k = 1; k <= g; k++) { const x = new Date(parseYmd(prev)); x.setDate(x.getDate() + k); const f = festivo(ymd(x)); if (f) fs.push(f.corto + " (" + fCorto(x) + ")"); }
        gap = `<div class="gap">${g === 1 ? "1 día libre" : g + " días libres"}${fs.length ? ` <span class="gap-f">${ico("bandera")}${esc(fs.join(" · "))}</span>` : ""}</div>`; } }
      prev = d.ds; const rel = relDay(d.ds);
      return gap + `<div class="fday ${d.ds === t ? "is-today" : ""}"><div class="ftile ${d.ds === t ? "today" : ""} ${festivo(d.ds) ? "fest" : ""}"><b>${dt.getDate()}</b><span>${DOWS[(dt.getDay() + 6) % 7]}</span></div>
        <div class="fday-body"><div class="fday-h">${rel ? `<span class="rel">${rel}</span>·` : ""}<span>${esc(cap1(fmtDay(dt)))}</span>${fBadge(festivo(d.ds))}</div>${d.ds === t ? conAhora(d.evs) : d.evs.map(feedEvent).join("")}</div></div>`; }).join("")}</div>`; }).join("");
}
const setAgView = (v, cls) => { if (agView === v) return; agView = v; Sfx.play("toque"); renderAgenda(); Motion.swap($(v === "semana" ? "#weekWrap" : v === "mes" ? "#monthWrap" : "#listWrap"), cls); };
$("#vwSem").addEventListener("click", () => setAgView("semana", "sw-r"));
$("#vwMes").addEventListener("click", () => setAgView("mes", agView === "lista" ? "sw-r" : "sw-l"));
$("#vwLista").addEventListener("click", () => setAgView("lista", "sw-l"));
$("#feedQ").addEventListener("input", e => { feedQ = e.target.value; renderFeed(); });
addClear($("#feedQ"));

/* ───────────────────────── REPORTES ───────────────────────── */
let repPer = "6m";
const PER = { mes: ["Este mes", 1], "3m": ["3 meses", 3], "6m": ["6 meses", 6], año: ["Este año", 0] };
function renderReportes() {
  $("#repPer").innerHTML = Object.entries(PER).map(([k, v]) => `<button type="button" data-per="${k}" aria-pressed="${repPer === k}">${v[0]}</button>`).join("");
  $$("#repPer [data-per]").forEach(b => b.onclick = () => { repPer = b.dataset.per; Haptic.tap(); renderReportes(); Motion.enter($("#repBody")); });
  const n = NOW(); const nm = repPer === "año" ? n.getMonth() + 1 : PER[repPer][1];
  const meses = Array.from({ length: nm }, (_, i) => new Date(n.getFullYear(), n.getMonth() - (nm - 1 - i), 1));
  const desde = ymd(meses[0]), hasta = ymd(new Date(n.getFullYear(), n.getMonth() + 1, 0));
  const pasadas = sorted().filter(e => evStart(e) <= n);                                 // solo lo que ya pasó
  const evs = pasadas.filter(e => e.date >= desde && e.date <= hasta);
  const cuenta = list => { const o = { ok: 0, no: 0, pend: 0 }; list.forEach(e => { const s = stOf(e); if (o[s] != null) o[s]++; }); o.t = o.ok + o.no + o.pend; o.c = o.ok + o.no; o.p = o.c ? Math.round(o.ok / o.c * 100) : null; return o; };
  const c = cuenta(evs), pct = c.p;
  // Periodo anterior de la misma longitud (para la tendencia)
  const pIni = repPer === "año" ? new Date(n.getFullYear() - 1, 0, 1) : new Date(meses[0].getFullYear(), meses[0].getMonth() - nm, 1);
  const pFin = repPer === "año" ? new Date(n.getFullYear() - 1, n.getMonth() + 1, 0) : new Date(meses[0].getFullYear(), meses[0].getMonth(), 0);
  const prev = cuenta(pasadas.filter(e => e.date >= ymd(pIni) && e.date <= ymd(pFin)));
  const delta = pct != null && prev.p != null ? pct - prev.p : null;
  const antes = repPer === "año" ? "el año pasado" : repPer === "mes" ? "el mes pasado" : `los ${nm} meses anteriores`;
  // racha: cumplidas seguidas hasta hoy (las sin confirmar no la rompen)
  let racha = 0; for (const e of [...pasadas].reverse()) { const s = stOf(e); if (s === "ok") racha++; else if (s === "no") break; }
  if (!evs.length) { $("#repBody").innerHTML = `<div class="free">${illus("barras")}<b>Aún no hay datos para este periodo</b><span>Cuando tus citas vayan pasando y las marques como cumplidas o no asistidas, aquí verás cómo te va.</span></div>`; return; }

  // ── Columnas: meses del periodo, o semanas si es "Este mes"
  let cols;
  if (nm > 1) cols = meses.map(m => { const ev = evs.filter(e => { const d = parseYmd(e.date); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); });
    return { ...cuenta(ev), lbl: MONTHS[m.getMonth()].slice(0, 3), full: cap1(MONTHS[m.getMonth()]) + " " + m.getFullYear(), now: m.getMonth() === n.getMonth() && m.getFullYear() === n.getFullYear() }; });
  else { const y = n.getFullYear(), mo = n.getMonth(), off = (new Date(y, mo, 1).getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate(), nw = Math.ceil((dim + off) / 7);
    const hoyW = Math.floor((n.getDate() - 1 + off) / 7);
    cols = Array.from({ length: nw }, (_, w) => { const a = Math.max(1, w * 7 - off + 1), b = Math.min(dim, w * 7 - off + 7);
      const ev = evs.filter(e => { const d = parseYmd(e.date).getDate(); return d >= a && d <= b; });
      return { ...cuenta(ev), lbl: "Sem " + (w + 1), full: `Semana ${w + 1} · ${a === b ? a : a + " al " + b} de ${MONTHS[mo]}`, now: w === hoyW, fut: w > hoyW }; }); }
  const cmax = Math.max(1, ...cols.map(x => x.t)), escala = cmax <= 4 ? cmax : Math.ceil(cmax / 2) * 2;
  const tono = p => p == null ? "" : p >= 80 ? "ok" : p >= 50 ? "mid" : "bad";
  const colH = cols.map((x, i) => `<button type="button" class="rc-col ${x.now ? "now" : ""} ${x.fut ? "fut" : ""}" data-col="${i}" aria-label="${esc(x.full)}: ${x.t} ${x.t === 1 ? "cita" : "citas"}" style="--i:${i}">
      <span class="rc-v">${x.t || ""}</span>
      <span class="rc-bar" style="--h:${(x.t / escala * 100).toFixed(1)}%">${[["ok", x.ok], ["no", x.no], ["pe", x.pend]].filter(v => v[1]).map(([k, v]) => `<i class="${k}" style="flex:${v}"></i>`).join("")}</span>
      <span class="rc-l">${x.lbl}</span><span class="rc-p ${tono(x.p)}">${x.p == null ? "·" : x.p + "%"}</span></button>`).join("");
  const sel0 = Math.max(0, cols.findIndex(x => x.now));
  const chart = `<div class="card rep-chart-card"><div class="card-h"><div><div class="sec-t">${nm > 1 ? "Mes a mes" : "Semana a semana"}</div><div class="rep-hint">Toca una barra para ver el detalle</div></div>
      <div class="rep-leg"><span><i class="ok"></i>Cumplidas</span><span><i class="no"></i>No asistidas</span><span><i class="pe"></i>Sin confirmar</span></div></div>
    <div class="rc" style="--n:${cols.length}"><div class="rc-grid"><span data-v="${escala}"></span><span data-v="${Math.round(escala / 2) === escala / 2 ? escala / 2 : ""}"></span><span data-v="0"></span></div><div class="rc-cols">${colH}</div></div>
    <div class="rc-det" id="rcDet" aria-live="polite"></div></div>`;

  // ── Días de la semana y franjas del día
  const dias = [0, 0, 0, 0, 0, 0, 0]; evs.forEach(e => dias[(parseYmd(e.date).getDay() + 6) % 7]++); const dmax = Math.max(1, ...dias), dTop = dias.indexOf(Math.max(...dias));
  const DIAS_L = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábados", "domingos"];
  const fr = { m: 0, t: 0, n: 0 }; evs.forEach(e => { if (!e.time) return; const h = +e.time.slice(0, 2); fr[h < 12 ? "m" : h < 18 ? "t" : "n"]++; });
  const frT = fr.m + fr.t + fr.n, frP = k => frT ? Math.round(fr[k] / frT * 100) : 0;
  const FR = [["m", "Mañana", "sol", "antes de las 12"], ["t", "Tarde", "reloj", "12 a 6 p. m."], ["n", "Noche", "luna", "después de las 6"]];
  const frTop = frT ? FR.reduce((a, b) => fr[b[0]] > fr[a[0]] ? b : a) : null;
  const sem = `<div class="card"><div class="card-h"><div><div class="sec-t">Tu ritmo</div><div class="rep-hint">${dias[dTop] ? `Los <b>${DIAS_L[dTop]}</b> concentran el ${Math.round(dias[dTop] / evs.length * 100)}% de tus citas` : ""}</div></div></div>
    <div class="rep-week">${dias.map((v, i) => `<div class="${i === dTop && v ? "top" : ""}"><b>${v}</b><span class="rw-bar"><i style="--i:${i};height:${Math.round(v / dmax * 100)}%"></i></span><small>${DOWS[i]}</small></div>`).join("")}</div>
    ${frT ? `<div class="rep-franjas"><div class="rf-bar">${FR.map(([k]) => fr[k] ? `<i class="${k}" style="flex:${fr[k]}"></i>` : "").join("")}</div>
      <div class="rf-leg">${FR.map(([k, l, ic, h]) => `<span class="${k} ${frTop && frTop[0] === k ? "top" : ""}">${ico(ic)}<b>${frP(k)}%</b><em>${l}</em><small>${h}</small></span>`).join("")}</div></div>` : ""}</div>`;

  // ── Por tipo
  const tipos = Object.keys(TYPES).map(k => { const ev = evs.filter(e => (TYPES[e.type] ? e.type : "cita") === k); return { k, ...cuenta(ev) }; }).filter(x => x.t).sort((a, b) => b.t - a.t);
  const porTipo = `<div class="card"><div class="card-h"><div><div class="sec-t">Por tipo</div><div class="rep-hint">Qué tanto cumples en cada clase de compromiso</div></div></div><div class="rep-rows">${tipos.map(x => `<div class="rep-row">${tIco(x.k)}<div class="rr-t"><b>${TYPES[x.k]}</b><span>${x.t} ${x.t === 1 ? "cita" : "citas"}${x.no ? ` · <em>${x.no} no ${x.no === 1 ? "asistida" : "asistidas"}</em>` : ""}</span></div><div class="rr-bar"><i style="width:${x.p || 0}%" class="${tono(x.p)}"></i></div><b class="rr-p ${tono(x.p)}">${x.p == null ? "—" : x.p + "%"}</b></div>`).join("")}</div></div>`;

  // ── Lugares
  const lugares = {}; evs.forEach(e => { const L = evLoc(e); if (L && !sameLoc(L, homeLoc())) lugares[L.name] = (lugares[L.name] || 0) + 1; });
  const top5 = Object.entries(lugares).sort((a, b) => b[1] - a[1]).slice(0, 5); const kmT = evs.reduce((s, e) => s + (Number(e.viajeKm) || 0) * 2, 0);
  const nLug = Object.keys(lugares).length, salidas = Object.values(lugares).reduce((a, b) => a + b, 0);
  const lug = `<div class="card"><div class="card-h"><div><div class="sec-t">Fuera de casa</div><div class="rep-hint">${nLug ? `${salidas} ${salidas === 1 ? "salida" : "salidas"} a ${nLug} ${nLug === 1 ? "municipio" : "municipios"}${kmT ? " · ~" + fmtKm(kmT) + " recorridos" : ""}` : "Dónde fueron tus compromisos"}</div></div></div>
    ${top5.length ? `<div class="rep-rows">${top5.map(([n2, v], i) => `<div class="rep-row"><span class="rr-n">${i + 1}</span><div class="rr-t"><b>${esc(n2)}</b><span>${v} ${v === 1 ? "visita" : "visitas"}</span></div><div class="rr-bar"><i style="width:${Math.round(v / top5[0][1] * 100)}%" class="acc"></i></div></div>`).join("")}</div>` : `<div class="rep-none">${ico("casa")}<span>Todas tus citas fueron en tu municipio.</span></div>`}</div>`;

  // ── En pocas palabras: lo que dicen tus números
  const tit = pct == null ? "Aún no has cerrado citas" : pct >= 90 ? "Vas excelente" : pct >= 75 ? "Vas muy bien" : pct >= 50 ? "Vas a medio camino" : "Toca retomar el ritmo";
  const ins = [];
  if (delta != null) ins.push(delta > 2 ? ["up", "Mejoraste", `${delta} puntos más que ${antes}`] : delta < -2 ? ["down", "Bajaste", `${-delta} puntos menos que ${antes}`] : ["flat", "Estable", `igual que ${antes} (${prev.p}%)`]);
  if (nm > 1) { const best = cols.filter(x => x.c >= 2).sort((a, b) => b.p - a.p || b.c - a.c)[0]; if (best) ins.push(["star", "Mejor mes", `${best.full.split(" ")[0]} con ${best.p}%`]); }
  if (racha >= 3) ins.push(["fire", "Racha", `${racha} cumplidas seguidas`]);
  if (c.pend) ins.push(["pend", "Por confirmar", `${c.pend} ${c.pend === 1 ? "cita" : "citas"} sin respuesta`]);
  else if (frTop) ins.push(["time", "Tu franja", `${frTop[1].toLowerCase()}, ${frP(frTop[0])}% de tus citas`]);
  const IC = { up: "sube", down: "sube", flat: "menos", star: "estrella", fire: "llama", pend: "alerta", time: "reloj" };
  const story = `<div class="card rep-story">
    <div class="rs-ring">${ringSVG(pct, "big")}<div class="rs-pct"><b class="rs-n">${pct == null ? "—" : pct}</b>${pct == null ? "" : "<small>%</small>"}<span>asistencia</span></div></div>
    <div class="rs-body"><span class="rs-k">${PER[repPer][0]} · en pocas palabras</span><h2>${tit}</h2>
      <p>${c.c ? `Cumpliste <b>${c.ok}</b> de <b>${c.c}</b> ${c.c === 1 ? "cita cerrada" : "citas cerradas"}` : `Tienes ${c.t} ${c.t === 1 ? "cita pasada" : "citas pasadas"}`}${c.no ? ` y faltaste a <b class="bad">${c.no}</b>` : ""}.${c.pend ? ` ${c.pend === 1 ? "Falta" : "Faltan"} confirmar ${c.pend}.` : ""}</p>
</div>
    ${ins.length ? `<div class="rs-ins">${ins.slice(0, 3).map(([k, a, b]) => `<span class="ri ${k}">${ico(IC[k])}<span><b>${a}</b><em>${b}</em></span></span>`).join("")}</div>` : ""}
    <div class="rs-kpis">
      <span class="rk ok">${ico("check")}<b class="rs-n">${c.ok}</b><em>${c.ok === 1 ? "Cumplida" : "Cumplidas"}</em></span>
      <span class="rk no">${ico("x")}<b class="rs-n">${c.no}</b><em>${c.no === 1 ? "No asistida" : "No asistidas"}</em></span>
      <span class="rk pe">${ico("reloj")}<b class="rs-n">${c.pend}</b><em>Sin confirmar</em></span>
      <span class="rk fi">${ico("llama")}<b class="rs-n">${racha}</b><em>Racha actual</em></span></div></div>`;

  $("#repBody").innerHTML = story + chart + `<div class="grid g2">${porTipo}${lug}</div>` + sem;

  // Detalle de la columna elegida (toque o paso del mouse)
  const det = $("#rcDet");
  const pick = i => { const x = cols[i]; $$(".rc-col").forEach((b, j) => b.classList.toggle("sel", j === i));
    det.innerHTML = `<b class="rd-t">${esc(x.full)}${x.now ? ` <span class="rd-now">${nm > 1 ? "este mes" : "esta semana"}</span>` : ""}</b>
      ${x.t ? `<span class="rd-s"><i class="ok"></i>${x.ok} ${x.ok === 1 ? "cumplida" : "cumplidas"}</span><span class="rd-s"><i class="no"></i>${x.no} no ${x.no === 1 ? "asistida" : "asistidas"}</span>${x.pend ? `<span class="rd-s"><i class="pe"></i>${x.pend} sin confirmar</span>` : ""}
      <span class="rd-p ${tono(x.p)}">${x.p == null ? "Sin cerrar" : x.p + "% asistencia"}</span>` : `<span class="rd-s dim">${x.fut ? "Aún no llega" : "Sin citas"}</span>`}`;
    Motion.swap(det, "sw-up"); };
  $$(".rc-col").forEach(b => { const i = +b.dataset.col;
    b.addEventListener("click", () => { Haptic.tap(); pick(i); });
    b.addEventListener("pointerenter", ev => { if (ev.pointerType === "mouse") pick(i); }); });
  pick(sel0);
}

/* ───────────────────────── Hoja de cita (formulario) ─────────────────────────
   Título, tipo, cuándo (días rápidos), hora y duración, repetir, dónde (con trayecto)
   y detalles. Abajo, fijo, el resumen de lo que vas a agendar. */
const REP = { no: "No se repite", semana: "Cada semana", "2semanas": "Cada 2 semanas", mes: "Cada mes", habiles: "Lunes a viernes" };
const HASTA = { "1m": ["1 mes", 1], "3m": ["3 meses", 3], "6m": ["6 meses", 6], fin: ["Fin de año", 0] };
function serieDates(start, rep, hasta) {
  if (!rep || rep === "no") return [start];
  const s = parseYmd(start); let end;
  if (hasta === "fin") end = new Date(s.getFullYear(), 11, 31); else { end = new Date(s); end.setMonth(end.getMonth() + (HASTA[hasta] || HASTA["3m"])[1]); }
  const max = parseYmd(MAXDATE()); if (end > max) end = max;
  const out = []; let i = 0;
  while (out.length < 160) {
    let d;
    if (rep === "semana") d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * i);
    else if (rep === "2semanas") d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 14 * i);
    else if (rep === "mes") { const last = new Date(s.getFullYear(), s.getMonth() + i + 1, 0).getDate(); d = new Date(s.getFullYear(), s.getMonth() + i, Math.min(s.getDate(), last)); }
    else { d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i); if (d.getDay() === 0 || d.getDay() === 6) { i++; if (d > end) break; continue; } }
    if (d > end) break; out.push(ymd(d)); i++;
  }
  return out;
}
const serieOf = e => e && e.serie ? sorted().filter(x => x.serie === e.serie) : [];
function openEventSheet(e, preset) {
  const editing = !!e; const d = Object.assign({ title: "", type: "cita", date: TODAY(), time: "09:00", duration: 60, place: "", contact: "", notes: "" }, preset || {}, e || {});
  if (!editing && isPastDay(d.date)) d.date = TODAY();
  if (!editing && !(preset && preset.time) && d.date === TODAY()) { const h = NOW().getHours() + 1; if (h <= 23) d.time = pad(h) + ":00"; else { const x = parseYmd(TODAY()); x.setDate(x.getDate() + 1); d.date = ymd(x); d.time = "09:00"; } }
  let muni = e ? (() => { const l = evLoc(e); return l ? { n: l.name, d: l.dept, lat: l.lat, lon: l.lon, sub: l.sub || "" } : null; })() : (preset && preset.muni) || null;
  const minD = editing && d.date < TODAY() ? d.date : TODAY();
  const serie = editing ? serieOf(e) : [];
  let type = TYPES[d.type] ? d.type : "cita", dur = Number(d.duration) || 60, rep = "no", hasta = "3m", scope = "una", sinHora = editing && !d.time;
  // Una cita nueva (o movida) a una hora de hoy que ya terminó no se deja "sin confirmar": se avisa y se registra como cumplida
  const pasada = () => { const v = $("#fDate").value, t = sinHora ? "" : $("#fTime").value; if (!v || !t || v !== TODAY()) return false;
    if (editing && v === e.date && t === (e.time || "")) return false; return evEnd({ date: v, time: t, duration: dur }) <= NOW(); };
  const subLbl = () => { const b = sh.querySelector("#evForm button[type=submit]"); if (!b) return; const pz = pasada();
    b.innerHTML = ico("check") + (pz && rep === "no" ? "Guardar cumplida" : editing ? "Guardar" : "Agendar"); b.classList.toggle("ok", pz && rep === "no"); };
  const days = Array.from({ length: 14 }, (_, i) => { const x = parseYmd(TODAY()); x.setDate(x.getDate() + i); return x; });
  const dayChip = (x, i) => `<button type="button" class="ef-day ${festivo(ymd(x)) ? "fest" : ""}" data-qd="${ymd(x)}" ${festivo(ymd(x)) ? `title="Festivo: ${esc(festivo(ymd(x)).n)}"` : ""}><span>${i === 0 ? "Hoy" : i === 1 ? "Mañana" : DOWS[(x.getDay() + 6) % 7]}</span><b>${x.getDate()}</b><small>${MONTHS[x.getMonth()].slice(0, 3)}</small></button>`;
  const sh = openSheet(`<div class="sheet-h"><div class="ef-head"><span class="ef-badge" id="efBadge" style="--c:${tColor(type)}">${ico(TICO[type])}</span><div><div class="eyebrow">${editing ? "Editar" : "Nueva cita"}</div><h2>${editing ? "Editar cita" : "¿Qué vas a agendar?"}</h2></div></div><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <form id="evForm" class="ef" autocomplete="off" novalidate>
      <input class="ef-title" id="fTitle" required maxlength="80" placeholder="Ej: Control médico, reunión con Andrea…" value="${esc(d.title)}" autofocus aria-label="Título" aria-describedby="efErr">
      <div class="ef-err" id="efErr" hidden>${ico("alerta")}Ponle un nombre a tu cita para poder agendarla</div>
      <div class="ef-types" role="group" aria-label="Tipo">${Object.entries(TYPES).map(([k, v]) => `<button type="button" class="ef-type" data-type="${k}" style="--c:${tColor(k)}" aria-pressed="${type === k}"><span>${ico(TICO[k])}</span>${v}</button>`).join("")}</div>
      <section class="ef-sec"><div class="ef-lbl">${ico("agenda")}Cuándo</div>
        <div class="ef-days" id="efDays">${days.map(dayChip).join("")}<label class="ef-day ef-other" id="efOther"><span>Otra</span><b>${ico("agenda")}</b><small>fecha</small><input type="date" id="fDate" min="${minD}" max="${MAXDATE()}" value="${esc(d.date)}" aria-label="Elegir otra fecha"></label></div>
        <div class="ef-fest" id="efFest" hidden></div>
        <div class="ef-row"><div class="ef-col"><span class="ef-mini">Hora</span><label class="ef-time" id="efTimeBox">${ico("reloj")}<input type="time" id="fTime" value="${esc(d.time || "09:00")}" aria-label="Hora"></label></div>
          <div class="ef-col ef-colw"><span class="ef-mini">Dura <i id="efEnd"></i></span><div class="seg ef-dur" role="group" aria-label="Cuánto dura">${[30, 60, 120, 240].map(m => `<button type="button" data-dur="${m}" aria-pressed="${dur === m}">${fmtDur(m)}</button>`).join("")}</div></div></div>
        <div id="efPasada"></div>
        <label class="ef-check"><span class="switch"><input type="checkbox" id="fAllDay" ${sinHora ? "checked" : ""}><span></span></span>Todo el día (sin hora)</label>
      </section>
      ${editing ? (serie.length > 1 ? `<section class="ef-sec"><div class="ef-lbl">${ico("recargar")}Se repite · ${serie.length} citas</div>
        <div class="seg" role="group" aria-label="Aplicar cambios a"><button type="button" data-scope="una" aria-pressed="true">Solo esta</button><button type="button" data-scope="sig" aria-pressed="false">Esta y las siguientes</button></div></section>` : "") :
      `<section class="ef-sec"><div class="ef-lbl">${ico("recargar")}Repetir</div>
        <div class="seg" role="group" aria-label="Repetir">${Object.entries(REP).map(([k, v]) => `<button type="button" data-rep="${k}" aria-pressed="${k === rep}">${v}</button>`).join("")}</div>
        <div class="ef-until" id="efUntil" hidden><span>Hasta</span><div class="seg" role="group" aria-label="Hasta">${Object.entries(HASTA).map(([k, v]) => `<button type="button" data-hasta="${k}" aria-pressed="${k === hasta}">${v[0]}</button>`).join("")}</div><em id="efCount"></em></div>
      </section>`}
      <section class="ef-sec"><div class="ef-lbl">${ico("pin")}Dónde</div>
        <div class="combo ef-where" id="fMuniBox">${ico("buscar")}<input class="in" id="fMuni" placeholder="Municipio, pueblo o vereda" autocomplete="off" aria-label="Municipio"></div>
        <div id="fTrip"></div>
        <input class="in" id="fPlace" placeholder="Dirección o lugar (opcional)" value="${esc(d.place)}" aria-label="Dirección">
      </section>
      <details class="ef-more" ${d.contact || d.notes ? "open" : ""}><summary>${ico("plus")}Con quién y notas</summary>
        <div class="ef-more-in"><input class="in" id="fContact" placeholder="Con quién: nombre o teléfono" value="${esc(d.contact)}" aria-label="Con quién"><textarea class="in" id="fNotes" placeholder="Qué llevar, qué preparar…" aria-label="Notas">${esc(d.notes)}</textarea></div></details>
      <div class="sheet-f ef-foot"><div class="ef-sum" id="efSum"></div>
        <div class="ef-btns">${editing ? `<button type="button" class="icon-btn danger-i" id="fDel" aria-label="Eliminar">${ico("trash")}</button>` : ""}<button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn primary">${ico("check")}${editing ? "Guardar" : "Agendar"}</button></div></div>
    </form>`, { label: editing ? "Editar cita" : "Nueva cita" });
  const combo = makeCombo($("#fMuniBox"), $("#fMuni"), m => { muni = m; Haptic.tap(); Sfx.play("toque"); preview(); });
  combo.set(muni);
  const press = (sel, el) => sh.querySelectorAll(sel).forEach(x => x.setAttribute("aria-pressed", x === el));
  sh.querySelectorAll("[data-type]").forEach(b => b.addEventListener("click", () => { type = b.dataset.type; press("[data-type]", b); Haptic.tap();
    const bd = $("#efBadge"); bd.style.setProperty("--c", tColor(type)); bd.innerHTML = ico(TICO[type]); bd.classList.remove("ef-pop"); void bd.offsetWidth; bd.classList.add("ef-pop"); summary(); }));
  sh.querySelectorAll("[data-dur]").forEach(b => b.addEventListener("click", () => { dur = +b.dataset.dur; press("[data-dur]", b); Haptic.tap(); preview(); }));
  sh.querySelectorAll("[data-qd]").forEach(b => b.addEventListener("click", () => { $("#fDate").value = b.dataset.qd; Haptic.tap(); syncDays(); preview(); }));
  sh.querySelectorAll("[data-rep]").forEach(b => b.addEventListener("click", () => { rep = b.dataset.rep; press("[data-rep]", b); $("#efUntil").hidden = rep === "no"; Haptic.tap(); summary(); }));
  sh.querySelectorAll("[data-hasta]").forEach(b => b.addEventListener("click", () => { hasta = b.dataset.hasta; press("[data-hasta]", b); Haptic.tap(); summary(); }));
  sh.querySelectorAll("[data-scope]").forEach(b => b.addEventListener("click", () => { scope = b.dataset.scope; press("[data-scope]", b); summary(); }));
  $("#fDate").addEventListener("change", () => { syncDays(); preview(); });
  $("#fTime").addEventListener("change", preview);
  $("#fAllDay").addEventListener("change", ev => { sinHora = ev.target.checked; $("#efTimeBox").classList.toggle("off", sinHora); $("#fTime").disabled = sinHora; preview(); });
  $("#efTimeBox").classList.toggle("off", sinHora); $("#fTime").disabled = sinHora;
  $("#fTitle").addEventListener("input", () => { if ($("#fTitle").value.trim()) $("#efErr").hidden = true; summary(); });
  function syncDays() {
    const v = $("#fDate").value; let hit = false;
    sh.querySelectorAll("[data-qd]").forEach(b => { const on = b.dataset.qd === v; b.setAttribute("aria-pressed", on); if (on) hit = true; });
    const o = $("#efOther"); o.setAttribute("aria-pressed", !hit && !!v);
    if (!hit && v) { const x = parseYmd(v); o.querySelector("span").textContent = DOWS[(x.getDay() + 6) % 7]; o.querySelector("b").textContent = x.getDate(); o.querySelector("small").textContent = MONTHS[x.getMonth()].slice(0, 3); }
    const sel = sh.querySelector('.ef-day[aria-pressed="true"]'); if (sel) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function summary() {
    const v = $("#fDate").value; const box = $("#efSum"); if (!box || !v) return;
    const n = !editing && rep !== "no" ? serieDates(v, rep, hasta).length : 0;
    const fv = festivo(v), fb = $("#efFest");
    if (fb) { fb.hidden = !fv; if (fv) fb.innerHTML = `${ico("bandera")}<span>${esc(cap1(relDay(v) || fCorto(parseYmd(v))))} es festivo: <b>${esc(fv.n)}</b></span>`; }
    const fSerie = n ? serieDates(v, rep, hasta).filter(x => festivo(x)).length : 0;
    if ($("#efCount")) $("#efCount").textContent = n ? `Se crearán ${n} citas${fSerie ? ` · ${fSerie} ${fSerie === 1 ? "cae en festivo" : "caen en festivo"}` : ""}` : "";
    if ($("#efEnd")) $("#efEnd").textContent = sinHora || !$("#fTime").value ? "" : "· termina " + finDe($("#fTime").value, dur);
    const tt = $("#fTitle").value.trim(); subLbl();
    box.style.setProperty("--c", tColor(type));
    box.innerHTML = `<span class="ef-sum-i">${ico(TICO[type])}</span><span class="ef-sum-t"><b class="${tt ? "" : "dim"}">${tt ? esc(tt) : "Sin nombre todavía"}</b>
      <span><em>${esc(cap1(relDay(v) || fmtShort(parseYmd(v))))}</em>${sinHora ? " · todo el día" : " · " + fmtTime($("#fTime").value) + " a " + finDe($("#fTime").value, dur)}${muni ? " · " + esc(muni.n) : ""}${n ? ` · <span class="ef-rep">${ico("recargar")}${n} citas</span>` : ""}${scope === "sig" ? ` · <span class="ef-rep">${ico("recargar")}esta y siguientes</span>` : ""}</span></span>`;
  }
  let pv = 0;
  function preview() {
    summary();
    const box = $("#fTrip"); if (!box) return; const tok = ++pv;
    const draft = { date: $("#fDate").value, time: sinHora ? "" : $("#fTime").value, duration: dur };
    const parts = [];
    const clash = findClash(draft, e && e.id);
    if (clash) parts.push(`<div class="info warn">${ico("alerta")}<div>Se cruza con <b>${esc(clash.title)}</b> a las ${fmtTime(clash.time)}.</div></div>`);
    if (draft.date && draft.date < TODAY()) parts.push(`<div class="info warn">${ico("alerta")}<div>Esa fecha ya pasó. Elige hoy o un día futuro.</div></div>`);
    const pzBox = $("#efPasada"); if (pzBox) pzBox.innerHTML = "";
    if (pasada() && pzBox) { const ahora = ahoraTxt();
      pzBox.innerHTML = (`<div class="info warn ef-pasada">${ico("reloj")}<div><b>Esa hora ya pasó</b> (son las ${ahora}).<br><span class="muted">${rep === "no" ? "Si ya la hiciste, al guardar te pido confirmar y queda como cumplida. Si era para mañana, muévela." : "La de hoy quedará registrada como cumplida; las demás, por venir."}</span>
        <div class="ef-pasada-a"><button type="button" class="btn sm" data-manana>${ico("agenda")}Pasar a mañana</button></div></div></div>`); }
    box.innerHTML = parts.join("") + (muni ? `<div class="info">${ico("carro")}<div class="muted" style="flex:1"><span class="skel" style="display:block;height:12px;width:70%;margin:3px 0 6px"></span><span class="skel" style="display:block;height:10px;width:45%"></span></div></div>` : "");
    if (!muni) return;
    const from = draft.date && draft.time ? prevLocated(draft, e && e.id) : { loc: homeLoc(), ev: null };
    const to = { name: muni.n, dept: muni.d, lat: muni.lat, lon: muni.lon, sub: muni.sub };
    routeInfo(from.loc, to).then(r => {
      if (tok !== pv || !r) return;
      let warn = "", salir = "";
      if (from.ev && draft.time && r.min) { const gap = (evStart(draft) - evEnd(from.ev)) / 6e4; if (gap < r.min) warn = `<div class="info warn">${ico("alerta")}<div>No alcanzas a llegar: necesitas ~${fmtDur(r.min)} desde <b>${esc(from.ev.title)}</b> y solo tienes ${fmtDur(Math.max(0, gap))}.</div></div>`; }
      if (r.min && draft.time && r.src !== "local") { const lv = new Date(evStart(draft).getTime() - (r.min + 15) * 6e4); salir = `<br><span class="muted">Te aviso para salir a las <b>${fmtClock(lv)} ${lv.getHours() >= 12 ? "p. m." : "a. m."}</b></span>`; }
      const src = from.ev ? "Desde " + esc(from.ev.title) : "Desde tu casa";
      box.innerHTML = parts.join("") + `<div class="info">${ico(r.src === "vuelo" ? "avion" : "carro")}<div><b>${r.src === "local" ? "Queda en tu mismo municipio" : tripText(r)}</b> <span class="muted">· ${src}</span>${r.src === "local" ? "" : salir}</div></div>` + warn;
    });
  }
  $("#efPasada").addEventListener("click", ev => {
    if (ev.target.closest("[data-manana]")) { aManana(); Haptic.tap(); Sfx.play("toque"); }
  });
  function aManana() { const x = parseYmd(TODAY()); x.setDate(x.getDate() + 1); $("#fDate").value = ymd(x); syncDays(); preview(); }
  syncDays(); preview();
  if (editing) $("#fDel").addEventListener("click", () => { closeSheet(true); confirmDelete(e.id); });
  $("#evForm").addEventListener("submit", async ev => {
    ev.preventDefault();
    const data = { title: $("#fTitle").value.trim(), type, date: $("#fDate").value, time: sinHora ? "" : $("#fTime").value, duration: dur, ...locOf(muni),
      place: $("#fPlace").value.trim(), contact: $("#fContact").value.trim(), notes: $("#fNotes").value.trim() };
    if (!data.title) { $("#efErr").hidden = false; $("#fTitle").focus(); $("#fTitle").classList.add("shake"); setTimeout(() => $("#fTitle").classList.remove("shake"), 500); Haptic.error(); Sfx.play("error"); return; }
    if (!data.date || (data.date < TODAY() && !(editing && data.date === e.date)) || data.date > MAXDATE()) { toast("Elige una fecha desde hoy hasta el 31 de diciembre de " + (NOW().getFullYear() + 1) + ".", "warn", "error"); return; }
    if (!editing && S.events.some(x => norm(x.title) === norm(data.title) && x.date === data.date && (x.time || "") === (data.time || ""))) { toast("Ya tienes esa misma cita ese día a esa hora.", "warn", "error"); return; }
    const btn = ev.submitter || $("#evForm button[type=submit]"); if (btn) { if (btn.disabled) return; btn.disabled = true; }
    if (pasada()) {   // ¿Seguro? La hora ya pasó: se registra como cumplida o se mueve a mañana
      const v = await askConfirm({ icon: "reloj", title: "Esa hora ya pasó",
        html: `${editing ? "Vas a mover" : "Vas a crear"} <b>${esc(data.title)}</b> para hoy a las <b class="nw">${fmtTime(data.time)}</b> y ya son las <span class="nw">${ahoraTxt()}</span><br>¿Estás seguro? ${rep === "no" ? "Quedará registrada como <b>cumplida</b>." : "La de hoy quedará como cumplida y las demás por venir."}`,
        buttons: [{ label: rep === "no" ? "Sí, ya la hice" : "Sí, guardar", kind: "pri", icon: "check", value: "ok" }, { label: "Mejor para mañana", icon: "agenda", value: "manana" }, { label: "Revisar", kind: "cancel", value: null }] });
      if (btn) btn.disabled = false;
      if (v === "manana") { aManana(); $("#evForm").requestSubmit(); return; }
      if (v !== "ok") return;
      if (btn) btn.disabled = true;
    }
    const clash = findClash(data, e && e.id); const yaPaso = pasada();
    if (yaPaso && rep === "no") Object.assign(data, { done: true, missed: false });
    try {
      if (editing) {
        if (scope === "sig" && e.serie) {
          const { date, ...común } = data; const sig = serieOf(e).filter(x => x.date >= e.date);
          await updMany("events", sig.map(x => [x.id, x.id === e.id ? data : común]));
          toast(`Cambios guardados en ${sig.length} citas.`, "ok", "guardar");
        } else { await updDoc("events", e.id, data); toast("Cambios guardados.", "ok", "guardar"); }
      } else if (rep !== "no") {
        const fechas = serieDates(data.date, rep, hasta); const sid = uid();
        await addMany("events", fechas.map((f, k) => ({ ...data, date: f, done: yaPaso && k === 0, missed: false, serie: sid, rep, repHasta: hasta })));
        toast(`Agendado: ${data.title} · ${REP[rep].toLowerCase()} (${fechas.length} citas)`, "ok", "guardar");
      } else {
        await addDoc("events", { done: false, ...data });
        if (data.done) { Sfx.play("completar"); toast("Registrada como cumplida: " + data.title + " · hoy " + fmtTime(data.time), "ok", "check"); } else
        toast("Agendado: " + data.title + " · " + fmtShort(parseYmd(data.date)) + (data.time ? " · " + fmtTime(data.time) : ""), "ok", "guardar");
      }
      Haptic.success();
      if (clash) setTimeout(() => toast("Ojo: se cruza con " + clash.title + ".", "warn"), 400);
      selDay = data.date; calM = monthStart(parseYmd(data.date)); closeSheet(); renderAll();
      setTimeout(fillTravel, 800);
    } catch (err) { if (btn) btn.disabled = false; toast("No se pudo guardar. Revisa la conexión e intenta de nuevo.", "bad", "error"); }
  });
}

/* Tiempo de viaje guardado en cada cita fuera de casa (para el aviso "Sal ya") */
let filling = false;
async function fillTravel() {
  if (filling || !MUN.length) return; filling = true;
  try {
    const now = NOW(), lim = new Date(now.getTime() + 21 * 864e5);
    const evs = sorted().filter(e => e.time && !e.done && !e.missed && evStart(e) > now && evStart(e) < lim && evLoc(e));
    for (const e of evs) {
      const L = evLoc(e); const from = prevLocated(e, e.id);
      const key = rKey(from.loc, L) + "|" + e.date + e.time;
      if (e.viajeKey === key) continue;
      if (sameLoc(L, from.loc)) { if (e.viajeMin) await updDoc("events", e.id, { viajeMin: 0, viajeKm: 0, viajeKey: key }, true); else if (e.viajeKey !== key) await updDoc("events", e.id, { viajeKey: key }, true); continue; }
      const r = await routeInfo(from.loc, L); if (!r || r.src === "local") continue;
      await updDoc("events", e.id, { viajeMin: Math.round(r.min), viajeKm: Math.round(r.km), viajeModo: r.src === "vuelo" ? "vuelo" : "carro", viajeDesde: from.ev ? from.ev.title : "tu casa", viajeKey: key }, true);
    }
  } catch (err) { console.warn(err); }
  filling = false;
}

/* ───────────────────────── MAPA (globo) ───────────────────────── */
const monthBusy = {};
let MAP = null, mapFailed = false, mapM = minMonth(), pendingFly = null, monthKm = {}, monthWarn = {}, mapTok = 0, WORLD = null, lastStops = [];
function monthStops(y, m) {
  const evs = sorted().filter(e => { const d = parseYmd(e.date); return d.getFullYear() === y && d.getMonth() === m && evLoc(e); });
  const H = homeLoc(); const stops = [{ home: true, loc: H, events: [] }];
  evs.forEach(e => { const L = evLoc(e), last = stops[stops.length - 1];
    if (sameLoc(last.loc, L)) { last.events.push(e); return; } stops.push({ loc: L, events: [e] }); });
  if (stops.length > 1 && !sameLoc(stops[stops.length - 1].loc, H)) stops.push({ home: true, ret: true, loc: H, events: [] });
  return stops.length > 1 ? stops : [];
}
async function computeMonth(y, m) {
  const stops = monthStops(y, m); const legs = [];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i]; const r = await routeInfo(a.loc, b.loc);
    let warn = "";
    const prevEnd = a.events.length ? evEnd(a.events[a.events.length - 1]) : null;
    if (prevEnd && b.events.length && r && r.min) { const gap = (evStart(b.events[0]) - prevEnd) / 6e4; if (gap < r.min) warn = `No alcanzas de ${a.loc.name} a ${b.loc.name}: necesitas ~${fmtDur(r.min)} y tienes ${fmtDur(Math.max(0, gap))}.`; }
    legs.push({ a, b, r, warn });
  }
  monthKm[y + "-" + m] = legs.reduce((s, l) => s + (l.r && l.r.src !== "vuelo" ? l.r.km : 0), 0);
  monthWarn[y + "-" + m] = legs.filter(l => l.warn).map(l => l.warn);
  return { stops, legs };
}
async function startMap() {
  if (mapFailed) return renderMapPanel();
  if (!MAP) {
    if (!MAPDATA) await loadGeo();
    if (!WORLD) { try { WORLD = await (await fetch("data/colombia-hex.json")).json(); } catch (e) { WORLD = { hex: [] }; } }
    if (MAP || current !== "mapa") return;
    try { MAP = window.CronovaMapa.create($("#mapCanvas"), $("#mapOver"), MAPDATA, WORLD); }
    catch (e) { console.warn(e); mapFailed = true; $("#mapBox").insertAdjacentHTML("beforeend", `<div class="map-fallback">Tu dispositivo no pudo abrir el globo 3D. El recorrido de la derecha sigue funcionando.</div>`); return renderMapPanel(); }
    MAP.onPick = (ll, at) => { if (!ll) return closeTip(); const near = nearestPlace(ll); if (!near || near.d > 30) return closeTip(); showTip(near.p, at); };
    MAP.onPin = s => { if (s.home) { const h = homeLoc(); const at = MAP.screenOf(h.lat, h.lon); showTip({ n: h.name, d: h.dept, lat: h.lat, lon: h.lon }, at, true); return; }
      const st = lastStops.find(x => !x.home && x.loc.lat === s.lat && x.loc.lon === s.lon); const at = MAP.screenOf(s.lat, s.lon);
      showTip({ n: s.label, d: st ? st.loc.dept : "", lat: s.lat, lon: s.lon }, at, false, st ? st.events : []); };
    MAP.setHome(homeLoc());
    $("#mzIn").onclick = () => MAP.zoom(.6); $("#mzOut").onclick = () => MAP.zoom(1.6);
    $("#mvAll").onclick = () => { MAP.view(); closeTip(); };
    $("#mapBox").insertAdjacentHTML("beforeend", `<div class="legend-reg" aria-label="Regiones">${MAP.regions().map(r => `<span><i style="--c:${r.c || "var(--map-land)"}"></i>${r.n}</span>`).join("")}</div>`);
    $("#mHome").onclick = () => { const h = homeLoc(); MAP.flyTo(h.lat, h.lon, 1.5); };
    $("#mFit").onclick = () => fitMonth();
    makeCombo($("#mapSearchBox"), $("#mapSearch"), p => { MAP.flyTo(p.lat, p.lon, 1.4); syncMapClear(); setTimeout(() => showTip(p, MAP.screenOf(p.lat, p.lon)), reduceMotion() ? 30 : 950); });
    const syncMapClear = addClear($("#mapSearch"), () => closeTip());
    // Si mueves el globo, la ficha del lugar se cierra (ya no apunta al sitio)
    let dn = null; $("#mapCanvas").addEventListener("pointerdown", e => { dn = { x: e.clientX, y: e.clientY }; });
    $("#mapCanvas").addEventListener("pointermove", e => { if (dn && tipEl && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 8) closeTip(); });
    window.addEventListener("pointerup", () => { dn = null; });
    MAP.start(); renderMapPanel(true); return;
  }
  MAP.start(); renderMapPanel();
}
function nearestPlace(ll) { let best = null, bd = Infinity; allPlaces().forEach(p => { const d = hav(ll, p); if (d < bd) { bd = d; best = p; } }); return best ? { p: best, d: bd } : null; }
function fitMonth() { const st = monthStops(mapM.getFullYear(), mapM.getMonth()); if (st.length) MAP.fit(st.map(s => s.loc)); else MAP.view("colombia"); }
let lastFitKey = "";
function renderMapPanel(first) {
  if (mapM < minMonth()) mapM = minMonth(); if (mapM > maxMonth()) mapM = maxMonth();
  $("#mapMonth").textContent = MONTHS[mapM.getMonth()] + " " + mapM.getFullYear();
  $("#mapPrev").disabled = mapM <= minMonth(); $("#mapNext").disabled = mapM >= maxMonth();
  const H = homeLoc();
  $("#homeRow").innerHTML = `${ico("casa")}<div class="x"><b>Tu casa</b> · <span class="muted">${esc(locLabel(H))}</span></div><button class="btn sm" id="homeChange">Cambiar</button>`;
  $("#homeChange").onclick = openHomeSheet;
  const y = mapM.getFullYear(), m = mapM.getMonth(), tok = ++mapTok;
  const stops = monthStops(y, m); lastStops = stops;
  if (!stops.length) {
    $("#routeTotal").innerHTML = ""; $("#legs").innerHTML = `<div class="empty">${illus("ruta")}No tienes salidas fuera de casa en ${MONTHS[m]}.<span style="font-size:.84rem">Cuando agendes una cita en otro municipio, aparece aquí.</span></div>`;
    if (MAP) { MAP.setRoute([], []); if (pendingFly) { MAP.flyTo(pendingFly.lat, pendingFly.lon, 1.6); pendingFly = null; } }
    return;
  }
  $("#routeTotal").innerHTML = `<span>Calculando…</span>`;
  computeMonth(y, m).then(({ legs }) => {
    if (tok !== mapTok) return;
    const km = legs.reduce((s, l) => s + (l.r ? l.r.km : 0), 0), min = legs.reduce((s, l) => s + (l.r ? l.r.min : 0), 0), n = stops.filter(s => !s.home).length;
    $("#routeTotal").innerHTML = `<b>${fmtKm(km)}</b><span>${fmtDur(min)} en camino · ${n} ${n === 1 ? "parada" : "paradas"}</span>`;
    let k = 0;
    $("#legs").innerHTML = stops.map((s, i) => {
      if (i === 0) return "";
      const lg = legs[i - 1]; const label = s.home ? "Regreso a casa" : s.loc.name;
      const when = s.events.length ? esc(fmtShort(evStart(s.events[0]))) + (s.events[0].time ? " · " + fmtTime(s.events[0].time) : "") : esc(locLabel(s.loc));
      return `<div class="leg"><span class="n ${s.home ? "h" : ""}">${s.home ? "⌂" : ++k}</span><div style="min-width:0"><div class="c">${esc(label)}</div><div class="m">${when}<br>${esc(tripText(lg.r))}${lg.r && lg.r.src === "aprox" ? " (estimado)" : ""}</div>${lg.warn ? `<div class="w">${esc(lg.warn)}</div>` : ""}</div><a class="wz" href="${wazeUrl(s.loc)}" target="_blank" rel="noopener">${ico("nav")}Waze</a></div>`;
    }).join("");
    if (MAP) {
      let j = 0;
      MAP.setRoute(stops.map(s => ({ lat: s.loc.lat, lon: s.loc.lon, label: s.loc.name, home: s.home, num: s.home ? "" : ++j })), legs.map(l => ({ a: l.a.loc, b: l.b.loc })));
      const fk = y + "-" + m;
      if (pendingFly) { MAP.flyTo(pendingFly.lat, pendingFly.lon, 1.6); pendingFly = null; }
      else if (first || lastFitKey !== fk) fitMonth();
      lastFitKey = fk;
    }
  });
}
$("#mapPrev").addEventListener("click", () => { mapM = new Date(mapM.getFullYear(), mapM.getMonth() - 1, 1); renderMapPanel(); });
$("#mapNext").addEventListener("click", () => { mapM = new Date(mapM.getFullYear(), mapM.getMonth() + 1, 1); renderMapPanel(); });
let tipEl = null;
function closeTip() { if (!tipEl) return; const t = tipEl; tipEl = null; t.classList.add("out"); setTimeout(() => t.remove(), 180); }
document.addEventListener("keydown", e => { if (e.key !== "Escape") return; if (tipEl) closeTip(); });
/* Botón para borrar una búsqueda */
function addClear(input, onClear) {
  const b = document.createElement("button"); b.type = "button"; b.className = "in-clear"; b.setAttribute("aria-label", "Borrar búsqueda"); b.innerHTML = ico("x"); b.hidden = !input.value;
  input.insertAdjacentElement("afterend", b);
  input.addEventListener("input", () => { b.hidden = !input.value; });
  b.addEventListener("pointerdown", e => e.preventDefault());
  b.addEventListener("click", () => { input.value = ""; b.hidden = true; input.dispatchEvent(new Event("input", { bubbles: true })); onClear && onClear(); Haptic.tap(); });
  return () => { b.hidden = !input.value; };
}
function showTip(p, at, isHomePin, events) {
  closeTip(); if (!p || !at) return;
  const H = homeLoc(); const L = { name: p.n, dept: p.d, lat: p.lat, lon: p.lon, sub: p.sub };
  const box = $("#mapBox"); const bw = box.clientWidth, bh = box.clientHeight;
  tipEl = document.createElement("div"); tipEl.className = "map-tip"; tipEl.setAttribute("role", "dialog"); tipEl.setAttribute("aria-label", p.n);
  tipEl.style.left = Math.max(12, Math.min(bw - 252, at.x - 120)) + "px"; tipEl.style.top = Math.max(60, Math.min(bh - 190, at.y - 175)) + "px";
  const isHome = isHomePin || sameLoc(L, H);
  tipEl.innerHTML = `<button type="button" class="tip-x" aria-label="Cerrar">${ico("x")}</button><div class="t">${esc(p.n)}</div><div class="s">${esc(placeSub(p))}${events && events.length ? "<br>" + events.map(e => esc(fmtShort(evStart(e)) + " · " + e.title)).join("<br>") : ""}<br><span id="tipTrip">${isHome ? "Aquí está tu casa" : "Calculando desde tu casa…"}</span></div>
    <div class="acts"><button class="btn sm primary" id="tipNew">${ico("plus")}Cita aquí</button>${isHome ? "" : `<button class="btn sm" id="tipHome">${ico("casa")}Es mi casa</button>`}<a class="btn sm waze" href="${wazeUrl(L)}" target="_blank" rel="noopener">${ico("nav")}Waze</a></div>`;
  box.appendChild(tipEl); Haptic.tap();
  tipEl.querySelector(".tip-x").onclick = () => closeTip();
  $("#tipNew").onclick = () => openEventSheet(null, { muni: p });
  if (!isHome) { $("#tipHome").onclick = () => { setHome(L); closeTip(); }; routeInfo(H, L).then(r => { const t = $("#tipTrip"); if (t && r) t.textContent = "Desde tu casa: " + tripText(r); }); }
}
function setHome(L, exact) {
  savePrefs({ home: { name: L.name, dept: L.dept, lat: L.lat, lon: L.lon, sub: L.sub || "", exacta: !!exact } }, true);
  if (MAP) MAP.setHome(homeLoc());
  nextTripFor = ""; monthKm = {}; monthWarn = {}; renderAll(); toast("Tu casa ahora es " + locLabel(homeLoc()) + ".", "ok", "casa");
}
function openHomeSheet() {
  openSheet(`<div class="sheet-h"><div><div class="eyebrow">Tu casa</div><h2>¿Dónde vives?</h2></div><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <p class="muted" style="margin:0">Desde aquí calculo tus recorridos, los kilómetros y a qué hora salir.</p>
    <div class="combo" id="hBox"><input class="in" id="hIn" placeholder="Municipio, pueblo, corregimiento o vereda" autocomplete="off" autofocus></div>
    <button class="btn" id="hGps">${ico("gps")}Usar mi ubicación actual</button>
    <div id="hMsg" class="muted" style="font-size:.86rem"></div>`, { label: "Elegir casa" });
  makeCombo($("#hBox"), $("#hIn"), p => { closeSheet(); setHome({ name: p.n, dept: p.d, lat: p.lat, lon: p.lon, sub: p.sub }); if (MAP) MAP.flyTo(p.lat, p.lon, 1.4); });
  $("#hGps").onclick = () => {
    if (!navigator.geolocation) { $("#hMsg").textContent = "Este navegador no permite leer la ubicación."; return; }
    $("#hMsg").textContent = "Buscando tu ubicación…";
    navigator.geolocation.getCurrentPosition(pos => {
      const ll = { lat: pos.coords.latitude, lon: pos.coords.longitude }; const near = nearestPlace(ll);
      if (!near || near.d > 80) { $("#hMsg").textContent = "Parece que no estás en Colombia. Busca tu lugar arriba."; return; }
      closeSheet(); setHome({ name: near.p.n, dept: near.p.d, lat: ll.lat, lon: ll.lon, sub: near.p.sub }, true); if (MAP) MAP.flyTo(ll.lat, ll.lon, 1.4);
    }, () => { $("#hMsg").textContent = "No diste permiso de ubicación. Busca tu lugar arriba."; Sfx.play("error"); }, { enableHighAccuracy: true, timeout: 12000 });
  };
}

/* ───────────────────────── IA ───────────────────────── */
const AI_URL = SUPA_URL + "/functions/v1/orbita-ia";
const AI = { get ok() { return !!session; } };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canSpeak = "speechSynthesis" in window;
async function claudeCall(body, signal) {
  const { data } = await supa.auth.getSession(); const tok = data && data.session ? data.session.access_token : (session && session.access_token);
  const r = await fetch(AI_URL, { method: "POST", signal, headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok, "apikey": SUPA_KEY }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error((j && j.error) || ("HTTP " + r.status)); e.code = r.status === 404 ? "not_deployed" : r.status === 429 ? "rate_limited" : r.status === 401 ? "auth" : (j && j.code) || "error"; throw e; }
  return j;
}
const textOf = c => (c || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
async function ask(prompt, signal) { const j = await claudeCall({ messages: [{ role: "user", content: prompt }] }, signal); return textOf(j.content); }
async function askJSON(prompt) { const t = await ask(prompt); const m = t.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; }
function aiErr(e) {
  if (e && e.name === "AbortError") return "Detenido.";
  const c = e && e.code;
  if (c === "not_deployed" || (e instanceof TypeError)) return "La IA todavía no está activada. Ve a Ajustes → Inteligencia artificial para ver cómo activarla.";
  if (c === "auth") return "Tu sesión venció. Cierra sesión y vuelve a entrar.";
  if (c === "rate_limited") return "Demasiadas solicitudes seguidas. Espera un minuto e intenta de nuevo.";
  if (c === "no_key") return "Falta guardar la clave de Anthropic en Supabase (Ajustes → Inteligencia artificial).";
  return "La IA no respondió. Intenta de nuevo en un momento.";
}
function eventsDigest(fromD, toD) {
  return sorted().filter(e => { const d = evStart(e); return d >= fromD && d <= toD; }).map(e => { const L = evLoc(e);
    return { id: e.id, title: e.title, type: e.type, date: e.date, time: e.time, duration: e.duration, municipio: L ? locLabel(L) : "", place: e.place, contact: e.contact, notes: e.notes, done: !!e.done }; });
}
function freeSlots(ds, durMin) {
  const evs = onDay(ds).filter(e => e.time); const out = []; const now = NOW();
  for (let m = 7 * 60; m + durMin <= 20 * 60; m += 30) { const s = new Date(parseYmd(ds).getTime() + m * 6e4), e = new Date(s.getTime() + durMin * 6e4);
    if (s < now) continue; if (!evs.some(x => evStart(x) < e && evEnd(x) > s)) out.push(pad(Math.floor(m / 60)) + ":" + pad(m % 60)); }
  return out;
}
function rules() {
  const n = NOW(); const H = homeLoc();
  return `Eres CRONOVA, el asistente personal de agenda de ${PREFS.nombre}. Llámalo "${PREFS.nombre}". Responde siempre en español de Colombia, claro, cálido y breve.
Fecha y hora actual: ${fmtDayY(n)}, ${fmtClock(n)} ${n.getHours() >= 12 ? "p. m." : "a. m."} (ISO ${TODAY()}). Semana de lunes a domingo.
Su casa queda en ${locLabel(H)}. Lugares que usa seguido (además de los 1.122 municipios): ${(PREFS.lugares || []).map(p => p.n + (p.sub ? " (" + p.sub + ")" : "")).join(", ") || "ninguno"}.
Puedes leer, crear, editar y borrar eventos, buscar huecos libres y calcular trayectos entre municipios.
Reglas:
- Solo se puede agendar desde hoy (${TODAY()}) hasta el ${MAXDATE()}. Nunca agendes en fechas pasadas: si lo piden, dilo y propone una fecha válida.
- Si piden agendar hoy a una hora que ya pasó, NO la crees de una vez: pregunta si era para mañana a la misma hora o si ya la hizo. Si ya la hizo, créala con done: true (queda como cumplida).
- Antes de crear un evento, revisa la agenda de ese día para detectar cruces; si hay cruce, avisa y propone otra hora.
- Convierte fechas relativas ("el jueves", "mañana", "en 15 días") a fechas exactas YYYY-MM-DD y horas HH:MM de 24 h.
- Tipos válidos: cita, compromiso, viaje, llamada, personal.
- Para el lugar usa el nombre del municipio o pueblo colombiano (incluye corregimientos guardados como Doradal). Si es fuera de su casa, calcula el trayecto con route_info y dile a qué hora salir.
- Después de usar herramientas, confirma en 1 a 3 frases qué hiciste, con fecha y hora legibles.`;
}
const TOOLS = [
  { name: "list_events", description: "Lista los eventos entre dos fechas (YYYY-MM-DD, inclusive). Devuelve id, título, tipo, fecha, hora, municipio y estado.",
    inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"] },
    execute(i) { const a = parseYmd(String(i.from)); const b = parseYmd(String(i.to)); b.setHours(23, 59, 59); return eventsDigest(a, b); } },
  { name: "create_event", description: "Crea un evento. Fecha entre hoy y el 31 de diciembre del año siguiente. Devuelve el id y un aviso si se cruza con otro evento.",
    inputSchema: { type: "object", properties: { title: { type: "string" }, type: { type: "string", enum: ["cita", "compromiso", "viaje", "llamada", "personal"] }, date: { type: "string", description: "YYYY-MM-DD" }, time: { type: "string", description: "HH:MM 24h" }, duration: { type: "number", description: "minutos" }, municipio: { type: "string", description: "Municipio o pueblo de Colombia" }, departamento: { type: "string" }, place: { type: "string" }, contact: { type: "string" }, notes: { type: "string" }, done: { type: "boolean", description: "true solo si ya la hizo (hora de hoy que ya pasó)" } }, required: ["title", "date"] },
    async execute(i) {
      const date = String(i.date); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Fecha inválida, usa YYYY-MM-DD");
      if (date < TODAY()) throw new Error("Esa fecha ya pasó. Solo se agenda desde " + TODAY());
      if (date > MAXDATE()) throw new Error("Solo se agenda hasta " + MAXDATE());
      const hecha = i.done === true;
      if (date === TODAY() && i.time && !hecha && evEnd({ date, time: String(i.time), duration: Number(i.duration) || 60 }) <= NOW())
        throw new Error("Esa hora de hoy ya pasó (son las " + fmtClock(NOW()) + "). Pregúntale si la pasa a mañana a la misma hora o si ya la hizo; en ese caso créala con done: true.");
      let m = null; if (i.municipio) { const dc = i.departamento ? Object.keys(DEPT).find(c => norm(DEPT[c]) === norm(i.departamento)) : null; m = findMuni(String(i.municipio), dc); if (!m) throw new Error("No encontré el municipio " + i.municipio); }
      const d = { title: String(i.title), type: TYPES[i.type] ? String(i.type) : "cita", date, time: i.time ? String(i.time) : "", duration: Number(i.duration) || 60,
        ...locOf(m), place: String(i.place || ""), contact: String(i.contact || ""), notes: String(i.notes || ""), done: hecha && date === TODAY(), missed: false };
      const clash = findClash(d); const id = await addDoc("events", d); Sfx.play("guardar");
      toolNote("Agendé: " + d.title + " · " + fmtShort(parseYmd(d.date)) + (d.time ? " " + d.time : "") + (m ? " · " + m.n : ""));
      return { id, municipio: m ? muniLabel(m) : "", clash: clash ? { title: clash.title, time: clash.time } : null };
    } },
  { name: "update_event", description: "Modifica un evento por id (cambiar fecha, hora, municipio o marcar done=true). Devuelve ok.",
    inputSchema: { type: "object", properties: { id: { type: "string" }, title: { type: "string" }, type: { type: "string" }, date: { type: "string" }, time: { type: "string" }, duration: { type: "number" }, municipio: { type: "string" }, place: { type: "string" }, contact: { type: "string" }, notes: { type: "string" }, done: { type: "boolean" } }, required: ["id"] },
    async execute(i) { const id = String(i.id); if (!S.events.find(e => e.id === id)) throw new Error("No existe ese id");
      const p = {}; ["title", "type", "date", "time", "place", "contact", "notes"].forEach(k => { if (i[k] != null) p[k] = String(i[k]); });
      if (p.date && (p.date < TODAY() || p.date > MAXDATE())) throw new Error("Fecha fuera del rango permitido");
      if (i.duration != null) p.duration = Number(i.duration); if (i.done != null) p.done = !!i.done;
      if (i.municipio) { const m = findMuni(String(i.municipio)); if (!m) throw new Error("No encontré ese municipio"); Object.assign(p, locOf(m)); }
      await updDoc("events", id, p); toolNote("Actualicé un evento"); return "ok"; } },
  { name: "delete_event", description: "Elimina un evento por id. Úsalo solo cuando el usuario lo pida explícitamente. Devuelve ok.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    async execute(i) { const e = S.events.find(x => x.id === String(i.id)); if (!e) throw new Error("No existe ese id"); await delDoc("events", e.id); Sfx.play("borrar"); toolNote("Eliminé: " + e.title); return "ok"; } },
  { name: "find_free_slots", description: "Busca huecos libres de cierta duración (minutos) en un día YYYY-MM-DD entre 07:00 y 20:00. Devuelve horas de inicio HH:MM.",
    inputSchema: { type: "object", properties: { date: { type: "string" }, duration: { type: "number" } }, required: ["date"] },
    execute(i) { if (String(i.date) < TODAY()) return []; return freeSlots(String(i.date), Number(i.duration) || 60); } },
  { name: "route_info", description: "Calcula distancia (km) y tiempo por carretera entre dos municipios de Colombia. Si 'desde' se omite, sale de la casa del usuario.",
    inputSchema: { type: "object", properties: { desde: { type: "string" }, hasta: { type: "string" } }, required: ["hasta"] },
    async execute(i) { const a = i.desde ? findMuni(String(i.desde)) : null; const b = findMuni(String(i.hasta)); if (!b) throw new Error("No encontré " + i.hasta);
      const A = a ? { name: a.n, dept: a.d, lat: a.lat, lon: a.lon } : homeLoc(); const r = await routeInfo(A, { name: b.n, dept: b.d, lat: b.lat, lon: b.lon });
      return { desde: locLabel(A), hasta: muniLabel(b), km: Math.round(r.km), minutos: Math.round(r.min), modo: r.src === "vuelo" ? "vuelo" : "carretera", estimado: r.src === "aprox" }; } }
];
async function agent(system, msgs, signal) {
  const tools = TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  for (let i = 0; i < 8; i++) {
    const j = await claudeCall({ system, messages: msgs, tools }, signal);
    msgs.push({ role: "assistant", content: j.content });
    const uses = (j.content || []).filter(b => b.type === "tool_use");
    if (j.stop_reason !== "tool_use" || !uses.length) return textOf(j.content) || "Listo.";
    const results = await Promise.all(uses.map(async u => { const tool = TOOLS.find(t => t.name === u.name);
      try { if (!tool) throw new Error("Herramienta desconocida"); const out = await tool.execute(u.input || {}); return { type: "tool_result", tool_use_id: u.id, content: typeof out === "string" ? out : JSON.stringify(out) }; }
      catch (e) { return { type: "tool_result", tool_use_id: u.id, content: "Error: " + e.message, is_error: true }; } }));
    msgs.push({ role: "user", content: results });
  }
  return "Hice varios pasos. Revisa el calendario.";
}

/* Chat */
let turns = [], busy = false, ctl = null, chatLog = [];
const SUGS = ["¿Qué tengo esta semana?", "Agéndame almuerzo con Laura el viernes a la 1 pm", "¿Cuánto me demoro de mi casa a Doradal?", "¿Qué días tengo libres este mes?"];
function renderChat() {
  const box = $("#msgs");
  if (!chatLog.length) {
    box.innerHTML = `<div class="ai-hello"><span class="tile"><svg viewBox="0 0 64 64"><use href="#logo-w"/></svg></span><h2>${greetWord(NOW())}, ${esc(PREFS.nombre)}</h2>
      <p class="muted" style="margin:0">Dime en tus palabras qué necesitas: agendar, mover o cancelar citas, o saber cuánto te demoras a un municipio.</p>
      <div class="sugs">${SUGS.map(s => `<button class="sug" type="button">${esc(s)}</button>`).join("")}</div></div>`;
  } else box.innerHTML = chatLog.map(m => `<div class="msg ${m.k}">${esc(m.t)}</div>`).join("");
  box.scrollTop = box.scrollHeight;
}
function toolNote(t) { chatLog.push({ k: "tool", t: "⚙ " + t }); if (current === "asistente") renderChat(); }
$("#msgs").addEventListener("click", e => { const b = e.target.closest(".sug"); if (b) { $("#chatIn").value = b.textContent; send(); } });
$("#chatSend").addEventListener("click", send);
$("#chatIn").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
$("#chatIn").addEventListener("input", e => { const t = e.target; t.style.height = "auto"; t.style.height = Math.min(150, t.scrollHeight) + "px"; });
$("#chatStop").addEventListener("click", () => ctl && ctl.abort());
$("#chatClear").addEventListener("click", () => { turns = []; chatLog = []; renderChat(); Sfx.play("toque"); });
function trimTurns(t) { if (t.length <= 30) return t; for (let i = t.length - 30; i < t.length; i++) if (t[i].role === "user" && typeof t[i].content === "string") return t.slice(i); return t.slice(-1); }
async function send() {
  const txt = $("#chatIn").value.trim(); if (!txt || busy) return;
  if (!AI.ok) { toast("Entra con tu cuenta para usar la IA.", "warn", "error"); return; }
  $("#chatIn").value = ""; $("#chatIn").style.height = ""; busy = true; $("#chatSend").hidden = true; $("#chatStop").hidden = false;
  chatLog.push({ k: "me", t: txt }); Sfx.play("enviar");
  const bubble = { k: "ai thinking", t: "Pensando" }; chatLog.push(bubble); renderChat();
  ctl = new AbortController();
  const work = trimTurns(turns).concat([{ role: "user", content: txt }]);
  try { const ans = await agent(rules(), work, ctl.signal); bubble.k = "ai"; bubble.t = ans; turns = work; Sfx.play("respuesta"); }
  catch (e) { bubble.k = "ai"; bubble.t = aiErr(e); Sfx.play("error"); }
  busy = false; $("#chatSend").hidden = false; $("#chatStop").hidden = true; renderChat();
}
function setupDictation() {
  if (!SR) return; const mic = $("#mic"); mic.hidden = false; let rec = null, base = "";
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = "es-CO"; rec.interimResults = true; rec.continuous = false;
    base = $("#chatIn").value ? $("#chatIn").value + " " : "";
    rec.onresult = ev => { let t = ""; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; $("#chatIn").value = base + t; };
    rec.onend = () => { rec = null; mic.classList.remove("on"); };
    rec.onerror = ev => { if (ev.error === "not-allowed") { mic.hidden = true; toast("Permite el micrófono en los ajustes del navegador para dictar.", "warn"); } };
    mic.classList.add("on"); Sfx.play("toque"); rec.start();
  };
}

/* ───────────────────────── Notificaciones al celular (Web Push) ─────────────────────────
   Igual que en Mis Deudores: la función "cronova-avisos" de Supabase revisa cada 5 minutos
   y envía el resumen del día y el aviso antes de cada cita, aunque la app esté cerrada. */
const PUSH_FN = SUPA_URL + "/functions/v1/cronova-avisos";
const pushSoportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pushEstado = "?";
async function pushCall(accion) {
  const { data } = await supa.auth.getSession(); const tok = data && data.session ? data.session.access_token : "";
  const r = await fetch(PUSH_FN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, apikey: SUPA_KEY }, body: JSON.stringify({ accion }) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j.error || "HTTP " + r.status); e.status = r.status; throw e; }
  return j;
}
function b64ToBytes(b64) { const s = (b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); }
async function pushSub() { if (!pushSoportado()) return null; const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
function pushError(e) {
  if (e && e.status === 404) return "Falta crear la función cronova-avisos en Supabase (paso 6 del LEEME).";
  if (e && /03_cronova_avisos|orb_push/.test(e.message || "")) return "Falta ejecutar supabase/03_cronova_avisos.sql en Supabase.";
  if (e instanceof TypeError) return "No pude conectar con el servicio de avisos. Revisa que la función cronova-avisos esté creada.";
  return "No se pudieron activar los avisos: " + ((e && e.message) || "error desconocido");
}
async function activarPush() {
  if (!pushSoportado()) { toast(esIOS() && !instalada() ? "En el iPhone primero agrega CRONOVA a la pantalla de inicio y ábrela desde el ícono." : "Este navegador no permite notificaciones.", "warn", "error"); return; }
  if (!session) { toast("Entra con tu cuenta para activar los avisos.", "warn", "error"); return; }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { toast("No diste permiso de notificaciones. Actívalo en los ajustes del celular para CRONOVA.", "warn", "error"); return; }
  try {
    const r = await pushCall("clave");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(r.publica) });
    const j = sub.toJSON();
    const { error } = await supa.from("orb_push_suscripciones").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, dispositivo: esIOS() ? "iPhone" : (navigator.platform || "Computador") }, { onConflict: "endpoint" });
    if (error) throw new Error(error.message);
    await pushPrefs();
    pushEstado = "on"; toast("Notificaciones activadas en este dispositivo.", "ok", "completar");
    pushCall("prueba").catch(() => {});
  } catch (e) { console.warn(e); pushEstado = "off"; toast(pushError(e), "bad", "error"); }
  if (current === "ajustes") renderSettings();
}
async function desactivarPush() {
  try { const sub = await pushSub(); if (sub) { await supa.from("orb_push_suscripciones").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); } } catch (e) { console.warn(e); }
  pushEstado = "off"; toast("Notificaciones desactivadas en este dispositivo.", "", "borrar"); if (current === "ajustes") renderSettings();
}
async function revisarPush() { try { const sub = await pushSub(); pushEstado = sub && Notification.permission === "granted" ? "on" : "off"; } catch (e) { pushEstado = "off"; } if (current === "ajustes") renderSettings(); }

/* ───────────────────────── Respaldos (carpeta privada en la nube) ───────────────────────── */
const RB = "cronova-respaldos";
let backups = null;
function backupLabel(name) { const m = name.match(/(\d{4})-(\d{2})-(\d{2})(?:T(\d{2})(\d{2}))?/); if (!m) return name; const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return cap1(d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })) + (m[4] ? " · " + fmtTime(m[4] + ":" + m[5]) : ""); }
function bErr(error) { return /not found|Bucket/i.test(error && error.message || "") ? "Falta crear la carpeta de respaldos en Supabase (ejecuta supabase/05_cronova_respaldos.sql)." : "No pude leer los respaldos: " + ((error && error.message) || "error"); }
async function listBackups() {
  if (!supa || !session) return;
  const { data, error } = await supa.storage.from(RB).list(session.user.id, { limit: 50, sortBy: { column: "name", order: "desc" } });
  backups = error ? { error: bErr(error) } : (data || []).filter(f => f.name.endsWith(".json"));
  if (current === "ajustes") renderSettings();
}
async function backupNow() {
  if (!session) { toast("Entra con tu cuenta para hacer respaldos.", "warn", "error"); return; }
  const n = NOW(); const name = session.user.id + "/CRONOVA-respaldo-" + TODAY() + "T" + pad(n.getHours()) + pad(n.getMinutes()) + ".json";
  const body = JSON.stringify({ app: "CRONOVA", tipo: "respaldo manual", creado: n.toISOString(), total: S.events.length, eventos: S.events, ajustes: PREFS }, null, 2);
  const { error } = await supa.storage.from(RB).upload(name, new Blob([body], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) { toast(bErr(error), "bad", "error"); return; }
  Haptic.success(); toast(`Respaldo guardado: ${S.events.length} citas.`, "ok", "guardar"); listBackups();
}
async function fetchBackup(name) { const { data, error } = await supa.storage.from(RB).download(session.user.id + "/" + name); if (error) throw error; return data; }
async function downloadBackup(name) {
  try { const blob = await fetchBackup(name); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Respaldo descargado.", "ok", "toque"); }
  catch (e) { toast(bErr(e), "bad", "error"); }
}
async function restoreBackup(name) {
  let datos; try { datos = JSON.parse(await (await fetchBackup(name)).text()); } catch (e) { toast("No pude abrir ese respaldo.", "bad", "error"); return; }
  const faltan = (datos.eventos || []).filter(x => x && x.id && x.title && !S.events.some(e => e.id === x.id));
  openSheet(`<div class="sheet-h"><div><div class="eyebrow">Restaurar</div><h2>${esc(backupLabel(name))}</h2></div><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <p class="muted" style="margin:0">Este respaldo tiene <b style="color:var(--text)">${(datos.eventos || []).length}</b> citas. ${faltan.length ? `<b style="color:var(--text)">${faltan.length}</b> no están en tu agenda actual y se van a recuperar.` : "Todas ya están en tu agenda: no hay nada que recuperar."}</p>
    <p class="dim" style="margin:0;font-size:.84rem">No se borra ni se cambia nada de lo que tienes ahora.</p>
    <div class="sheet-f"><button class="btn ghost" data-close>Cancelar</button>${faltan.length ? `<button class="btn primary" id="rsOk">${ico("recargar")}Recuperar ${faltan.length}</button>` : ""}</div>`, { label: "Restaurar respaldo" });
  if ($("#rsOk")) $("#rsOk").onclick = async () => {
    closeSheet(); invalidateMonths("events");
    faltan.forEach(x => { S.events.push(x); queue["events/" + x.id] = rowFor("events", x); }); saveLocal(); saveQueue(); renderAll(); await flush();
    Haptic.success(); toast(`Recuperadas ${faltan.length} citas.`, "ok", "guardar");
  };
}

/* ───────────────────────── Seguridad: Face ID / huella y PIN ─────────────────────────
   Se guarda solo en este dispositivo (cada iPhone o Mac se configura por separado).
   Face ID / huella usa la llave del propio dispositivo (WebAuthn); el PIN es el respaldo. */
const LOCKK = "cronova.bloqueo";
let LOCK = lsGet(LOCKK, null);        // { cred, pin, salt, after }
let locked = false, hiddenAt = 0;
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function hashPin(pin, salt) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin)); return b64u(d); }
async function bioDisponible() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; } }
const bioNombre = () => /iPhone|iPad/.test(navigator.userAgent) ? "Face ID" : /Mac/.test(navigator.userAgent) ? "Touch ID" : "huella";
async function bioRegistrar() {
  const cred = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: "CRONOVA" },
    user: { id: rnd(16), name: (session && session.user && session.user.email) || "cronova", displayName: PREFS.nombre || "CRONOVA" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000 } });
  return b64u(cred.rawId);
}
async function bioVerificar() {
  await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: ub64(LOCK.cred), transports: ["internal"] }], userVerification: "required", timeout: 60000 } });
}
/* Teclado del PIN (4 dígitos) */
function pinPad(box, onDone, opts = {}) {
  let v = "", busy = false;
  box.innerHTML = `<div class="pin-dots" role="status" aria-live="polite" aria-label="PIN de 4 números">${"<i><b></b></i>".repeat(4)}</div><div class="pin-msg" aria-live="assertive"></div>
    <div class="pin-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "⌫"].map(k => k === "" ? "<span></span>" : `<button type="button" class="${k === "⌫" ? "pk-del" : ""}" data-k="${k}" aria-label="${k === "⌫" ? "Borrar" : k}">${k === "⌫" ? '<svg class="ico" viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="M13 9.5l5 5M18 9.5l-5 5"/></svg>' : k}</button>`).join("")}</div>
    ${opts.hint === false ? "" : `<div class="pin-hint">${matchMedia("(hover:hover)").matches ? "También puedes escribirlo con el teclado" : ""}</div>`}`;
  const dotsEl = box.querySelector(".pin-dots"), msg = box.querySelector(".pin-msg");
  const dots = () => dotsEl.querySelectorAll("i").forEach((d, i) => d.classList.toggle("on", i < v.length));
  const press = k => {
    if (busy) return; Haptic.tap();
    const b = box.querySelector(`[data-k="${k}"]`); if (b) { b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit"); }
    if (k === "⌫") v = v.slice(0, -1); else if (v.length < 4) v += k;
    msg.textContent = ""; dots();
    if (v.length === 4) { busy = true; const p = v; setTimeout(() => { onDone(p); }, 160); }
  };
  box.querySelectorAll("[data-k]").forEach(b => {
    b.addEventListener("pointerdown", e => { e.preventDefault(); press(b.dataset.k); });     // responde al tocar, no al soltar
    b.addEventListener("click", e => { if (e.detail === 0) press(b.dataset.k); });           // Enter o espacio con el teclado
  });
  const onKey = e => {
    if (!box.isConnected) return document.removeEventListener("keydown", onKey);
    if (box.offsetParent === null) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
    else if (e.key === "Backspace") { e.preventDefault(); press("⌫"); }
    else if (e.key === "Escape") { v = ""; dots(); }
  };
  document.addEventListener("keydown", onKey);
  return {
    error(t) { dotsEl.classList.add("shake", "bad"); Haptic.error(); msg.textContent = t || "PIN incorrecto"; setTimeout(() => { dotsEl.classList.remove("shake", "bad"); v = ""; dots(); busy = false; }, 520); },
    ok() { dotsEl.classList.add("good"); },
    reset() { v = ""; dots(); busy = false; },
    wait(sec) { busy = true; box.classList.add("locked-out"); let n = sec; const tick = () => { msg.textContent = `Demasiados intentos. Espera ${n} s`; if (n-- <= 0) { box.classList.remove("locked-out"); msg.textContent = ""; v = ""; dots(); busy = false; return; } setTimeout(tick, 1000); }; tick(); }
  };
}
/* Pantalla de bloqueo estilo iPhone: fecha, reloj grande, un widget que no revela tus citas,
   Face ID abajo y código con teclas redondas. Nunca deja ver la app detrás. */
let lkTimer = 0, fallos = 0, bioBusy = false;
const LK_PADLOCK = `<svg viewBox="0 0 24 30" aria-hidden="true"><path class="sh" d="M6.5 13V9a5.5 5.5 0 0 1 11 0v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="3" y="13" width="18" height="15" rx="4" fill="currentColor"/></svg>`;
const privado = on => document.documentElement.classList.toggle("lk-pre", !!on);
async function bioAuto() {
  if (!locked || !LOCK || !LOCK.cred || bioBusy || document.hidden) return;
  const b = $("#lkBio"); bioBusy = true; if (b) b.classList.add("scan");
  try { await bioVerificar(); unlock(); } catch (e) { if (b) b.classList.remove("scan"); } finally { bioBusy = false; }
}
function lockNow(opts = {}) {
  if (!LOCK || locked) return; locked = true; privado(true);
  const el = $("#lock"); el.hidden = false; el.classList.remove("out", "opening");
  const n = NOW(), hoy = onDay(TODAY()).filter(e => !e.done && !e.missed && evEnd(e) >= n), fe = festivo(TODAY());
  const nom = PREFS.nombre ? PREFS.nombre.split(" ")[0] : "";
  const linea = hoy.length ? `Hoy te ${hoy.length === 1 ? "queda 1 compromiso" : "quedan " + hoy.length + " compromisos"}` : fe ? "Hoy es festivo: " + esc(fe.n) : "Hoy tienes el día libre";
  el.innerHTML = `<div class="lk-wall" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="lk-in">
      <div class="lk-top">
        <div class="lk-pad" id="lkPad">${LK_PADLOCK}</div>
        <div class="lk-date">${esc(cap1(fmtDay(n)))}</div>
        <div class="lk-clock" id="lkClock"></div>
        <div class="lk-wid"><span class="lk-app"><svg viewBox="0 0 64 64"><use href="#logo-w"/></svg></span><div class="lk-wt"><small><span>CRONOVA</span><em>ahora</em></small><b>${esc(greetWord(n))}${nom ? ", " + esc(nom) : ""}</b><span>${linea}</span></div></div>
      </div>
      <div class="lk-auth">
        <div class="lk-pt" id="lkPt">Introduce tu código</div>
        ${LOCK.cred ? `<button type="button" class="lk-bio" id="lkBio" aria-label="Desbloquear con ${bioNombre()}"><span class="lk-face">${ico("faceid")}</span><span class="lk-bt">Toca para usar ${bioNombre()}</span></button>` : ""}
        <div class="lk-pin" id="lkPin" ${LOCK.cred ? "hidden" : ""}></div>
        <div class="lk-foot">${LOCK.cred && LOCK.pin ? `<button type="button" class="lk-alt" id="lkUsePin">Usar código</button>` : ""}${LOCK.cred && LOCK.pin ? `<button type="button" class="lk-alt" id="lkUseBio" hidden>Usar ${bioNombre()}</button>` : ""}</div>
      </div></div>`;
  const clk = () => { const c = $("#lkClock"); if (!c) return clearInterval(lkTimer); const d = NOW(); c.innerHTML = `${fmtClock(d)}<small>${d.getHours() >= 12 ? "p. m." : "a. m."}</small>`; };
  clk(); clearInterval(lkTimer); lkTimer = setInterval(clk, 1000);
  const pad = LOCK.pin ? pinPad($("#lkPin"), async p => {
    if (await hashPin(p, LOCK.salt) === LOCK.pin) { fallos = 0; pad.ok(); setTimeout(unlock, 160); }
    else { fallos++; if (fallos >= 5) { pad.error("Código incorrecto"); setTimeout(() => pad.wait(30), 560); fallos = 0; } else pad.error(fallos >= 3 ? `Código incorrecto · ${5 - fallos} ${5 - fallos === 1 ? "intento" : "intentos"} más` : "Código incorrecto"); }
  }, { hint: false }) : null;
  const showPin = () => { $("#lkPin").hidden = false; if ($("#lkUsePin")) $("#lkUsePin").hidden = true; if ($("#lkUseBio")) $("#lkUseBio").hidden = false; el.classList.add("pin-on"); };
  const showBio = () => { $("#lkPin").hidden = true; if ($("#lkUsePin")) $("#lkUsePin").hidden = false; if ($("#lkUseBio")) $("#lkUseBio").hidden = true; el.classList.remove("pin-on"); if (pad) pad.reset(); bioAuto(); };
  if (!LOCK.cred) el.classList.add("pin-on"); else el.classList.remove("pin-on");
  if ($("#lkUsePin")) $("#lkUsePin").onclick = () => { Haptic.tap(); showPin(); };
  if ($("#lkUseBio")) $("#lkUseBio").onclick = () => { Haptic.tap(); showBio(); };
  if ($("#lkBio")) { $("#lkBio").onclick = async () => { if (bioBusy) return; await bioAuto(); if (locked && LOCK.pin && !bioBusy) { Haptic.error(); showPin(); } };
    if (!opts.silencioso) setTimeout(bioAuto, 350); }   // intento automático al aparecer
}
function unlock() {
  if (!locked) return; locked = false; Haptic.success(); Sfx.play("toque");
  const el = $("#lock"); el.classList.add("opening"); clearInterval(lkTimer);
  setTimeout(() => { privado(false); el.classList.add("out"); }, 260);                       // el candado se abre y luego sube
  setTimeout(() => { el.hidden = true; el.innerHTML = ""; el.classList.remove("pin-on", "out", "opening"); tickReminders(); rmdNext(); }, 880);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    if (LOCK && !locked) { if (!(Number(LOCK.after) > 0)) lockNow({ silencioso: true }); else privado(true); }   // la vista previa del sistema no muestra tus citas
    return;
  }
  if (!LOCK) return;
  if (locked) { bioAuto(); return; }
  if (hiddenAt && Date.now() - hiddenAt >= (Number(LOCK.after) || 0) * 60000) lockNow(); else privado(false);
});
async function activarBloqueo() {
  const bio = await bioDisponible();
  openSheet(`<div class="sheet-h"><div><div class="eyebrow">Seguridad</div><h2>Bloquear CRONOVA</h2></div><button class="icon-btn" data-close aria-label="Cerrar">${ico("x")}</button></div>
    <p class="muted" style="margin:0">${bio ? `Primero activa <b style="color:var(--text)">${bioNombre()}</b>. Luego crea un PIN de 4 números por si ${bioNombre()} no funciona.` : "Este dispositivo no tiene Face ID ni huella disponibles para la web. Crea un PIN de 4 números para bloquear la app."}</p>
    ${bio ? `<button class="btn primary block" id="bkBio">${ico("perfil")}Activar ${bioNombre()}</button>` : ""}
    <div id="bkPinBox" ${bio ? "hidden" : ""}><div class="pin-lbl" id="bkPinLbl">Crea tu PIN</div><div class="lk-pin" id="bkPin"></div></div>`, { label: "Activar bloqueo" });
  let cred = null, first = null;
  const startPin = () => { $("#bkPinBox").hidden = false; const pad = pinPad($("#bkPin"), async p => {
    if (!first) { first = p; $("#bkPinLbl").textContent = "Escríbelo otra vez para confirmar"; pad.reset(); return; }
    if (p !== first) { first = null; $("#bkPinLbl").textContent = "Crea tu PIN"; pad.error("No coinciden. Empieza de nuevo"); return; }
    const salt = b64u(rnd(12)); LOCK = { cred, pin: await hashPin(p, salt), salt, after: 0 }; lsSet(LOCKK, LOCK);
    closeSheet(); Haptic.success(); toast(cred ? `Listo: CRONOVA se abre con ${bioNombre()} o tu PIN.` : "Listo: CRONOVA se abre con tu PIN.", "ok", "guardar"); renderSettings(); }); };
  if ($("#bkBio")) $("#bkBio").onclick = async () => { try { cred = await bioRegistrar(); $("#bkBio").disabled = true; $("#bkBio").innerHTML = `${ico("check")}${bioNombre()} activado`; Haptic.success(); startPin(); }
    catch (e) { toast(`No se activó ${bioNombre()}. Puedes usar solo el PIN.`, "warn", "error"); startPin(); } };
  if (!bio) startPin();
}

/* ───────────────────────── Pantalla de inicio (al abrir) ───────────────────────── */
const splashT0 = performance.now();
function hideSplash() {
  const el = $("#splash"); if (!el || el.classList.contains("out")) return;
  const wait = Math.max(0, (reduceMotion() ? 300 : 1500) - (performance.now() - splashT0));
  setTimeout(() => { if (LOCK) lockNow(); el.classList.add("out"); setTimeout(() => { el.remove(); if (!LOCK) setTimeout(tickReminders, 900); }, 520); }, wait);
}
setTimeout(hideSplash, 3200);   // por si algo tarda

/* ───────────────────────── AJUSTES ───────────────────────── */
$("#temaBtn").addEventListener("click", () => { savePrefs({ apariencia: temaActual() === "dark" ? "claro" : "oscuro" }); Sfx.play("toque"); if (location.hash.startsWith("#ajustes")) renderSettings(); });
/* Ajustes por categorías: una lista corta; cada una abre su pantalla */
const SETCATS = {
  perfil: ["Perfil y lugares", "perfil", ["s-perfil"]],
  apariencia: ["Apariencia", "paleta", ["s-apariencia"]],
  sonido: ["Sonido y movimiento", "sonido", ["s-sonido"]],
  seguridad: ["Seguridad", "candado", ["s-seg"]],
  avisos: ["Notificaciones", "campana", ["s-avisos"]],
  nube: ["Nube y respaldos", "nube", ["s-nube", "s-resp"]],
  sistema: ["Asistente y sistema", "info", ["s-ia", "s-sistema"]]
};
let setCat = null;
const SETCOL = { perfil: "#5e5ce6", apariencia: "#0a84ff", sonido: "#ff2d55", seguridad: "#34c759", avisos: "#ff3b30", nube: "#32ade6", sistema: "#8e8e93" };
const setDesk = matchMedia("(min-width:861px)");
setDesk.addEventListener("change", () => { if (current === "ajustes") renderSettings(); });
function setResumen(k) {
  const H = homeLoc();
  return {
    perfil: `${PREFS.nombre || "Sin nombre"} · ${H.name}`,
    apariencia: `${{ auto: "Automático", claro: "Claro", oscuro: "Oscuro" }[PREFS.apariencia || "auto"] || "Automático"} · Texto ${PREFS.texto === "grande" ? "grande" : "normal"}`,
    sonido: `Sonidos ${PREFS.sonido !== false ? "activados" : "apagados"} · vibración ${PREFS.vibrar !== false ? "activada" : "apagada"}`,
    seguridad: LOCK ? `Bloqueo activado${LOCK.cred ? " con " + bioNombre() : " con PIN"}` : "Sin bloqueo",
    avisos: pushEstado === "on" ? "Activadas en este dispositivo" : "Desactivadas en este dispositivo",
    nube: `${session ? "Conectada" : "Sin conexión"} · respaldo semanal ${PREFS.respaldoSemanal !== false ? "activo" : "apagado"}`,
    sistema: "Asistente, versión y mantenimiento"
  }[k];
}
function renderSetNav(cat) {
  $(".set-nav").innerHTML = Object.entries(SETCATS).map(([k, [t, ic]]) => `<a href="#ajustes/${k}" class="set-cat" style="--sc:${SETCOL[k]}" aria-current="${cat === k ? "page" : "false"}"><span class="sc-i">${ico(ic)}</span><span class="sc-t"><b>${t}</b><small>${esc(setResumen(k))}</small></span>${ico("der")}</a>`).join("");
}
function aplicarSetCat() {
  const cat = setCat || (setDesk.matches ? "perfil" : null), wrap = $(".set-wrap");
  wrap.classList.toggle("is-list", !cat); wrap.classList.toggle("is-detail", !!cat);
  wrap.classList.toggle("solo", !!cat && SETCATS[cat][2].length === 1);
  renderSetNav(cat);
  const ids = cat ? SETCATS[cat][2] : [];
  $$("#settings .set-sec").forEach(sec => { sec.hidden = !ids.includes(sec.id); });
  const bk = $("#setBack"); if (bk) bk.remove();
  if (cat) $("#settings").insertAdjacentHTML("afterbegin", `<div class="set-back" id="setBack"><a href="#ajustes" aria-label="Volver a Ajustes">${ico("izq")}Ajustes</a><h2>${SETCATS[cat][0]}</h2></div>`);
  if (cat && !setCat) $("#setBack").classList.add("desk-only");
}
function renderSettings() {
  const H = homeLoc(); const em = session && session.user ? session.user.email : "";
  const sw = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span></span></label>`;
  const lug = PREFS.lugares || [];
  $("#settings").innerHTML = `
  <div class="card set-sec" id="s-perfil"><div class="card-h"><div class="sec-t">Perfil y lugares</div></div>
    <div class="set-row"><div class="l"><b>¿Cómo te llamo?</b><span>Aparece en el saludo y la IA te llama así.</span></div><div class="r"><input class="in" id="pName" value="${esc(PREFS.nombre)}" style="width:230px" maxlength="40"></div></div>
    <div class="set-row"><div class="l"><b>Tu casa</b><span>${esc(locLabel(H))}${H.exacta ? " · ubicación exacta" : ""}</span></div><div class="r"><button class="btn sm" id="pHome">${ico("casa")}Cambiar casa</button></div></div>
    <div class="set-row" style="align-items:flex-start"><div class="l"><b>Lugares guardados</b><span>Pueblos, corregimientos y veredas que usas seguido.</span>
      <div class="places" style="margin-top:10px">${lug.length ? lug.map((p, i) => `<span class="place">${esc(p.n)}${p.sub ? ` <span class="dim">· ${esc(p.sub)}</span>` : ""}<button type="button" data-rmplace="${i}" aria-label="Quitar ${esc(p.n)}">${ico("x")}</button></span>`).join("") : '<span class="dim">Aún no tienes lugares guardados.</span>'}</div></div>
      <div class="r" style="width:min(300px,100%)"><div class="combo" id="pPlaceBox" style="width:100%"><input class="in" id="pPlace" placeholder="Agregar un lugar…" autocomplete="off"></div></div></div>
  </div>
  <div class="card set-sec" id="s-apariencia"><div class="card-h"><div class="sec-t">Apariencia</div></div>
    <div class="ap-pick">${[["auto", "Automático", "a"], ["claro", "Claro", "l"], ["oscuro", "Oscuro", "d"]].map(([k, n, c]) => `<button type="button" class="ap-opt" data-apar="${k}" aria-pressed="${(PREFS.apariencia || "auto") === k}"><span class="ap-prev ${c}"><i></i><i></i><i></i></span>${n}</button>`).join("")}</div>
    <p class="dim" style="font-size:.84rem;margin:10px 0 14px">Automático sigue al iPhone o al Mac: claro de día, oscuro de noche si así lo tienes configurado.</p>
    <div class="set-row"><div class="l"><b>Tamaño del texto</b><span>Más grande se lee mejor en el iPhone.</span></div><div class="r"><div class="seg"><button type="button" data-texto="normal" aria-pressed="${PREFS.texto === "normal"}">Normal</button><button type="button" data-texto="grande" aria-pressed="${PREFS.texto === "grande"}">Grande</button></div></div></div>
  </div>
  <div class="card set-sec" id="s-sonido"><div class="card-h"><div class="sec-t">Sonidos y animación</div></div>
    <div class="set-row"><div class="l"><b>Sonidos de acciones</b><span>Al guardar, completar, borrar, recibir respuestas y alertas.</span></div><div class="r">${sw("pSnd", PREFS.sonido)}</div></div>
    <div class="set-row"><div class="l"><b>Volumen</b></div><div class="r" style="min-width:230px"><input type="range" id="pVol" min="0" max="1" step="0.05" value="${PREFS.volumen}"><button class="btn sm" id="pTest">${ico("sonido")}Probar</button></div></div>
    <div class="set-row"><div class="l"><b>Festivos de Colombia</b><span>Se marcan en el calendario, en tu semana y te aviso de los puentes.</span></div><div class="r">${sw("pFest", PREFS.festivos !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Vibración</b><span>Un toque suave al cumplir, borrar y elegir. En iPhone necesita iOS 18 o más.</span></div><div class="r">${sw("pVib", PREFS.vibrar !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Animaciones</b><span>Reducidas: todo aparece al instante.</span></div><div class="r"><div class="seg"><button type="button" data-anim="completas" aria-pressed="${PREFS.anim === "completas"}">Completas</button><button type="button" data-anim="reducidas" aria-pressed="${PREFS.anim === "reducidas"}">Reducidas</button></div></div></div>
  </div>
  <div class="card set-sec" id="s-seg"><div class="card-h"><div class="sec-t">Seguridad</div>${LOCK ? `<span class="badge" style="--c:var(--ok)"><i></i>Bloqueo activo</span>` : ""}</div>
    <div class="set-row"><div class="l"><b>Bloquear con ${bioNombre()} o PIN</b><span>Al abrir CRONOVA en este dispositivo te pide ${bioNombre()}${LOCK && !LOCK.cred ? "" : " (o tu PIN si falla)"}.</span></div><div class="r">${sw("pLock", !!LOCK)}</div></div>
    ${LOCK ? `<div class="set-row"><div class="l"><b>Bloquear de nuevo</b><span>Cuando vuelvas a la app después de un rato.</span></div><div class="r"><div class="seg">${[[0, "Siempre"], [1, "1 min"], [5, "5 min"], [15, "15 min"]].map(([m, t]) => `<button type="button" data-after="${m}" aria-pressed="${Number(LOCK.after || 0) === m}">${t}</button>`).join("")}</div></div></div>
    <div class="set-row"><div class="l"><b>Probar el bloqueo</b></div><div class="r"><button class="btn sm" id="pLockNow">${ico("perfil")}Bloquear ahora</button></div></div>` : ""}
  </div>
  <div class="card set-sec" id="s-avisos"><div class="card-h"><div class="sec-t">Notificaciones y recordatorios</div><span class="badge" style="--c:${pushEstado === "on" ? "var(--ok)" : "var(--text3)"}"><i></i>${pushEstado === "on" ? "Activas en este dispositivo" : "Desactivadas aquí"}</span></div>
    <div class="set-row"><div class="l"><b>Notificaciones en el celular</b><span>Te llegan aunque CRONOVA esté cerrada. Actívalas en cada dispositivo (iPhone y Mac).${esIOS() && !instalada() ? "<br><b style='color:var(--warn)'>En el iPhone primero agrega CRONOVA a la pantalla de inicio y ábrela desde el ícono.</b>" : ""}</span></div>
      <div class="r">${pushEstado === "on" ? `<button class="btn sm" id="pPushTest">${ico("campana")}Enviar prueba</button><button class="btn sm ghost" id="pPushOff">Desactivar</button>` : `<button class="btn sm primary" id="pPushOn">${ico("campana")}Activar notificaciones</button>`}</div></div>
    <div class="set-row"><div class="l"><b>Resumen de tus citas del día</b><span>Todas tus citas de hoy en una sola notificación.</span></div><div class="r"><input class="in" type="time" id="pBrief" value="${esc(PREFS.horaResumen)}" style="width:130px">${sw("pPushDia", PREFS.pushDiario)}</div></div>
    <div class="set-row"><div class="l"><b>Aviso antes de cada cita</b><span>Con la cita a la que tienes que ir.</span></div><div class="r"><select class="in" id="pAntes" style="width:150px">${[15, 30, 45, 60, 90].map(m => `<option value="${m}" ${Number(PREFS.avisoAntes) === m ? "selected" : ""}>${fmtDur(m)} antes</option>`).join("")}</select>${sw("pPushAntes", PREFS.pushAntes)}</div></div>
    <div class="set-row"><div class="l"><b>Hora de salir</b><span>En citas fuera de tu municipio, te aviso cuándo salir según el tiempo de viaje.</span></div><div class="r">${sw("pPushSalir", PREFS.pushSalir !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Resumen de la semana</b><span>Los domingos a las 7:00 p. m., tu semana que empieza.</span></div><div class="r">${sw("pPushSem", PREFS.pushSemanal !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Preguntar si asististe</b><span>Una hora después de cada cita, si no la marcaste.</span></div><div class="r">${sw("pPushConf", PREFS.pushConfirmar !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Avisos dentro de la app</b><span>Una tarjeta con sonido 1 hora y 15 minutos antes, mientras CRONOVA está abierta.</span></div><div class="r"><span class="sw-l">1 h</span>${sw("pA60", PREFS.aviso60)}<span class="sw-l">15 min</span>${sw("pA15", PREFS.aviso15)}</div></div>
    <div class="set-row"><div class="l"><b>Al empezar y al terminar</b><span>Te avisa cuando empieza la cita y, al terminar, te pregunta si la cumpliste.</span></div><div class="r">${sw("pAVivo", PREFS.avisoVivo !== false)}</div></div>
  </div>
  <div class="card set-sec" id="s-nube"><div class="card-h"><div class="sec-t">Nube</div><span class="badge" style="--c:${S.mode === "db" ? "var(--ok)" : "var(--warn)"}"><i></i>${S.mode === "db" ? "Conectada" : "Sin conexión"}</span></div>
    <dl class="kv"><dt>Cuenta</dt><dd>${esc(em || "—")}</dd><dt>Eventos</dt><dd>${S.events.length}</dd><dt>Por subir</dt><dd>${Object.keys(queue).length}</dd>
      <dt>Ajustes en la nube</dt><dd>${S.prefsNube === false ? "falta ejecutar supabase/02_cronova.sql" : S.prefsNube ? "sincronizados" : "—"}</dd></dl>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn sm" id="pSync">${ico("recargar")}Sincronizar ahora</button><button class="btn sm" id="pExport">${ico("descarga")}Descargar respaldo</button><button class="btn sm danger" id="pOut">${ico("salir")}Cerrar sesión</button></div>
  </div>
  <div class="card set-sec" id="s-resp"><div class="card-h"><div class="sec-t">Respaldos</div>${backups && backups.length ? `<span class="badge" style="--c:var(--ok)"><i></i>${backups.length} guardados</span>` : ""}</div>
    <div class="set-row"><div class="l"><b>Respaldo semanal automático</b><span>Cada domingo a las 11:00 p. m. se guarda una copia de todas tus citas en tu carpeta privada de CRONOVA en la nube («cronova-respaldos»). Se conservan los últimos 12.</span></div><div class="r">${sw("pResp", PREFS.respaldoSemanal !== false)}</div></div>
    <div class="set-row"><div class="l"><b>Respaldo ahora</b><span>Guarda una copia en este momento.</span></div><div class="r"><button class="btn sm primary" id="pRespNow">${ico("nube")}Hacer respaldo</button></div></div>
    <div class="resp-list">${!session ? `<div class="dim" style="font-size:.86rem">Entra con tu cuenta para ver tus respaldos.</div>` : backups === null ? `<div class="skel skel-row"></div><div class="skel skel-row" style="width:80%"></div>` : backups.error ? `<div class="info warn">${ico("alerta")}<div>${esc(backups.error)}</div></div>` : !backups.length ? `<div class="dim" style="font-size:.86rem">Aún no hay respaldos. El primero se guarda este domingo, o toca <b>Hacer respaldo</b>.</div>` :
      backups.map(b => `<div class="resp"><span class="resp-ico">${ico("descarga")}</span><div class="resp-t"><b>${esc(backupLabel(b.name))}</b><span>${b.metadata && b.metadata.size ? Math.max(1, Math.round(b.metadata.size / 1024)) + " KB · " : ""}${/manual/.test(b.name) || /T\d{4}/.test(b.name) ? "manual" : "automático"}</span></div><div class="resp-a"><button class="btn sm" data-bdl="${esc(b.name)}">Descargar</button><button class="btn sm ghost" data-brs="${esc(b.name)}">Restaurar</button></div></div>`).join("")}</div>
    <p class="dim" style="font-size:.8rem;margin:10px 0 0">Al descargar en el iPhone, toca <b>Guardar en Archivos</b> y elige tu carpeta CRONOVA para tenerlos también en el celular.</p>
  </div>
  <div class="card set-sec" id="s-ia"><div class="card-h"><div class="sec-t">Inteligencia artificial</div><span class="badge" id="aiChip"><i></i>Sin probar</span></div>
    <div class="set-row"><div class="l"><b>Asistente</b><span>Revisa si el asistente está listo para responderte.</span></div><div class="r"><button class="btn sm" id="pAiTest">${ico("ia")}Probar</button></div></div>
  </div>
  <div class="card set-sec" id="s-sistema"><div class="card-h"><div class="sec-t">Sistema</div></div>
    <dl class="kv"><dt>Versión</dt><dd>CRONOVA 2.1</dd><dt>Hoy</dt><dd>${esc(cap1(fmtDayY(NOW())))}</dd><dt>Agenda permitida</dt><dd>${esc(TODAY())} → ${esc(MAXDATE())}</dd><dt>Lugares</dt><dd>${MUN.length.toLocaleString("es-CO")} municipios (DANE) + ${lug.length} guardados</dd></dl>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn sm" id="pReload">${ico("recargar")}Recargar la app</button><button class="btn sm ghost" id="pRoutes">${ico("ruta")}Borrar rutas guardadas</button></div>
  </div>`;
  const nameIn = $("#pName"); let nt = 0;
  nameIn.addEventListener("input", () => { clearTimeout(nt); nt = setTimeout(() => { const v = nameIn.value.trim(); if (v) savePrefs({ nombre: v }, true); }, 350); });
  nameIn.addEventListener("change", () => { if (nameIn.value.trim()) toast("Listo, te llamaré " + nameIn.value.trim() + ".", "ok", "guardar"); });
  $("#pHome").onclick = openHomeSheet;
  makeCombo($("#pPlaceBox"), $("#pPlace"), p => { savePlace(p); renderSettings(); toast(p.n + " quedó en tus lugares.", "ok", "guardar"); });
  $$("#settings [data-rmplace]").forEach(b => b.onclick = () => { const l = (PREFS.lugares || []).slice(); l.splice(+b.dataset.rmplace, 1); savePrefs({ lugares: l }); Sfx.play("borrar"); });
  $$("#settings [data-texto]").forEach(b => b.onclick = () => { savePrefs({ texto: b.dataset.texto }); Sfx.play("toque"); });
  $$("#settings [data-anim]").forEach(b => b.onclick = () => { savePrefs({ anim: b.dataset.anim }); Sfx.play("toque"); });
  $("#pSnd").onchange = e => { savePrefs({ sonido: e.target.checked }, true); if (e.target.checked) Sfx.play("completar"); };
  $("#pVol").oninput = e => savePrefs({ volumen: +e.target.value }, true);
  $("#pVol").onchange = () => Sfx.play("toque");
  $("#pTest").onclick = () => ["guardar", "completar", "alerta"].forEach((s, i) => setTimeout(() => Sfx.play(s), i * 700));
  $("#pA60").onchange = e => savePrefs({ aviso60: e.target.checked }, true);
  $("#pA15").onchange = e => savePrefs({ aviso15: e.target.checked }, true);
  $("#pAVivo").onchange = e => savePrefs({ avisoVivo: e.target.checked }, true);
  if ($("#pPushOn")) $("#pPushOn").onclick = activarPush;
  if ($("#pPushOff")) $("#pPushOff").onclick = desactivarPush;
  if ($("#pPushTest")) $("#pPushTest").onclick = async () => { try { const r = await pushCall("prueba"); toast(r.enviadas ? "Notificación de prueba enviada." : "No hay dispositivos con avisos activos.", r.enviadas ? "ok" : "warn", "toque"); } catch (e) { toast(pushError(e), "bad", "error"); } };
  $("#pBrief").onchange = e => { savePrefs({ horaResumen: e.target.value || "10:00" }, true); toast("El resumen llegará a las " + fmtTime(e.target.value || "10:00") + ".", "ok", "toque"); };
  $("#pPushDia").onchange = e => savePrefs({ pushDiario: e.target.checked }, true);
  $("#pAntes").onchange = e => { savePrefs({ avisoAntes: +e.target.value }, true); toast("Te avisaré " + fmtDur(+e.target.value) + " antes de cada cita.", "ok", "toque"); };
  $("#pPushAntes").onchange = e => savePrefs({ pushAntes: e.target.checked }, true);
  $("#pPushConf").onchange = e => savePrefs({ pushConfirmar: e.target.checked }, true);
  $("#pLock").onchange = e => { if (e.target.checked) { e.target.checked = false; activarBloqueo(); } else { LOCK = null; try { localStorage.removeItem(LOCKK); } catch (x) {} toast("Bloqueo desactivado en este dispositivo.", "", "toque"); renderSettings(); } };
  $$("#settings [data-after]").forEach(b => b.onclick = () => { LOCK.after = +b.dataset.after; lsSet(LOCKK, LOCK); Haptic.tap(); renderSettings(); });
  if ($("#pLockNow")) $("#pLockNow").onclick = lockNow;
  document.querySelectorAll("#settings [data-apar]").forEach(b => b.onclick = () => { savePrefs({ apariencia: b.dataset.apar }); Haptic.tap(); Sfx.play("toque"); });
  $("#pFest").onchange = e => { savePrefs({ festivos: e.target.checked }); Haptic.tap(); };
  $("#pVib").onchange = e => { savePrefs({ vibrar: e.target.checked }, true); if (e.target.checked) Haptic.success(); };
  $("#pPushSalir").onchange = e => savePrefs({ pushSalir: e.target.checked }, true);
  $("#pPushSem").onchange = e => savePrefs({ pushSemanal: e.target.checked }, true);
  $("#pResp").onchange = e => savePrefs({ respaldoSemanal: e.target.checked }, true);
  $("#pRespNow").onclick = backupNow;
  $$("#settings [data-bdl]").forEach(b => b.onclick = () => downloadBackup(b.dataset.bdl));
  $$("#settings [data-brs]").forEach(b => b.onclick = () => restoreBackup(b.dataset.brs));
  if (backups === null && session) listBackups();
  $("#pSync").onclick = syncNow;
  $("#pExport").onclick = () => { const blob = new Blob([JSON.stringify({ exportado: new Date().toISOString(), eventos: S.events, ajustes: PREFS }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cronova-respaldo-" + TODAY() + ".json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast("Respaldo descargado.", "ok", "guardar"); };
  $("#pOut").onclick = async () => { if (supa) await supa.auth.signOut(); };
  $("#pAiTest").onclick = async () => { const chip = $("#aiChip"); chip.style.setProperty("--c", "var(--acc)"); chip.innerHTML = "<i></i>Probando…";
    try { const t = await ask("Responde solo con la palabra: listo"); chip.style.setProperty("--c", "var(--ok)"); chip.innerHTML = "<i></i>Activa"; toast("La IA responde: " + t.slice(0, 40), "ok", "respuesta"); }
    catch (e) { chip.style.setProperty("--c", "var(--bad)"); chip.innerHTML = "<i></i>No activa"; toast(aiErr(e), "bad", "error"); } };
  $("#pReload").onclick = () => location.reload();
  $("#pRoutes").onclick = () => { Object.keys(RCACHE).forEach(k => delete RCACHE[k]); lsSet("cronova.rutas", {}); monthKm = {}; toast("Rutas borradas. Se recalculan solas.", "ok", "borrar"); };
  aplicarSetCat();
}
async function syncNow() { await flush(); if (session) { try { await loadAll(); saveLocal(); renderAll(); toast("Sincronizado.", "ok", "guardar"); } catch (e) { toast("No se pudo sincronizar.", "bad", "error"); } } else toast("Entra con tu cuenta para sincronizar.", "warn"); }
$("#syncPill").addEventListener("click", syncNow);

/* ───────────────────────── Recordatorios ─────────────────────────
   Mientras CRONOVA está abierta: una tarjeta flotante tipo notificación 1 h y 15 min antes,
   cuando empieza y cuando termina (para confirmar si la cumpliste). */
const warned = new Set(lsGet("cronova.avisados", []));
const RMD = { q: [], cur: null, tick: 0 };
function etapaDe(e, now) {
  if (e.done || e.missed || !e.time) return null;
  const m = (evStart(e) - now) / 6e4, mf = (evEnd(e) - now) / 6e4, vivo = PREFS.avisoVivo !== false;
  if (m > 15 && m <= 60) return PREFS.aviso60 ? "60" : null;
  if (m > 0 && m <= 15) return PREFS.aviso15 ? "15" : null;
  if (m <= 0 && m > -10 && mf > 0) return vivo ? "ahora" : null;
  if (mf <= 0 && mf > -180) return vivo ? "fin" : null;
  return null;
}
function tickReminders() {
  const now = NOW();
  S.events.forEach(e => {
    const st = etapaDe(e, now); if (!st) return;
    const k = e.id + ":" + st + ":" + e.date + e.time; if (warned.has(k)) return;
    warned.add(k); lsSet("cronova.avisados", [...warned].slice(-300));
    rmdPush(e.id, st);
    if ((st === "60" || st === "15") && PREFS.avisoSistema && "Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
      const L = evLoc(e); try { new Notification("CRONOVA", { body: `En ${Math.max(1, Math.round((evStart(e) - now) / 6e4))} min: ${e.title}${L ? " · " + L.name : ""}`, icon: "icono-180.png" }); } catch (_) {} }
  });
}
function rmdPush(id, st) { if (!RMD.q.some(x => x.id === id && x.st === st) && !(RMD.cur && RMD.cur.id === id && RMD.cur.st === st)) RMD.q.push({ id, st }); if (!RMD.cur) rmdNext(); }
function rmdRoot() { let r = $("#rmdRoot"); if (!r) { r = document.createElement("div"); r.id = "rmdRoot"; r.className = "rmd-root"; document.body.appendChild(r); } return r; }
function rmdNext() {
  if (locked || document.hidden) { RMD.cur = null; return; }
  const it = RMD.q.shift(); if (!it) { RMD.cur = null; return; }
  const e = S.events.find(x => x.id === it.id); if (!e || e.done || e.missed) return rmdNext();
  // si ya cambió de etapa (p. ej. estaba en cola y ya empezó), muestra la etapa actual
  const st = it.st;
  RMD.cur = { id: e.id, st };
  const L = evLoc(e), fin = finDe(e.time, Number(e.duration) || 60);
  const sub = [L ? L.name : "", e.place, e.contact].filter(Boolean).map(esc).join(" · ");
  const acts = st === "fin"
    ? `<button type="button" class="rmd-b ok" data-r="ok">${ico("check")}La cumplí</button><button type="button" class="rmd-b" data-r="no">No asistí</button>`
    : `<button type="button" class="rmd-b" data-r="ver">${ico("info")}Ver detalles</button><button type="button" class="rmd-b" data-r="x">Entendido</button>`;
  const el = document.createElement("div"); el.className = "rmd s-" + st; el.style.setProperty("--c", tColor(e.type));
  el.setAttribute("role", st === "fin" ? "alertdialog" : "status"); el.setAttribute("aria-live", "assertive");
  el.innerHTML = `<div class="rmd-h"><span class="rmd-app"><svg viewBox="0 0 64 64"><use href="#logo-w"/></svg></span><span class="rmd-src">CRONOVA</span><span class="rmd-when" data-when></span><button type="button" class="rmd-x" data-r="x" aria-label="Cerrar aviso">${ico("x")}</button></div>
    <div class="rmd-m"><div class="rmd-ring"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="fg" cx="24" cy="24" r="21" pathLength="100"/></svg><span>${ico(TICO[e.type] || "cita")}</span></div>
      <div class="rmd-tx"><b class="rmd-k" data-k></b><strong>${esc(e.title)}</strong><span>${fmtTime(e.time)} a ${fin}${sub ? " · " + sub : ""}</span></div></div>
    <div class="rmd-a">${acts}</div><i class="rmd-bar"></i>`;
  rmdRoot().appendChild(el);
  const upd = () => {
    const now = NOW(), m = Math.round((evStart(e) - now) / 6e4), mf = Math.round((evEnd(e) - now) / 6e4);
    const k = el.querySelector("[data-k]"), w = el.querySelector("[data-when]"), fg = el.querySelector(".fg");
    if (st === "fin") { k.textContent = "¿Cómo te fue?"; w.textContent = "terminó " + (mf > -1 ? "ahora" : "hace " + fmtDur(-mf)); fg.style.strokeDashoffset = 0; }
    else if (st === "ahora" || m <= 0) { k.textContent = "Es ahora"; w.textContent = "ahora"; fg.style.strokeDashoffset = 0; el.classList.add("live"); }
    else { k.textContent = "En " + fmtDur(Math.max(1, m)); w.textContent = "en " + fmtDur(Math.max(1, m)); fg.style.strokeDashoffset = Math.min(100, Math.max(0, m / 60 * 100)); }
  };
  upd(); const iv = setInterval(upd, 15000);
  const life = st === "fin" ? 0 : st === "ahora" ? 30000 : 14000;
  if (life) el.style.setProperty("--life", life + "ms"); else el.classList.add("stay");
  Sfx.play(st === "fin" ? "toque" : "alerta"); if (st === "ahora") Haptic.success(); else Haptic.tap();
  if (st !== "fin" && current === "inicio" && nextEv && nextEv.id === e.id) { const nc = $("#nextCard"); if (nc) { nc.classList.remove("ping"); void nc.offsetWidth; nc.classList.add("ping"); } }
  let timer = life ? setTimeout(() => close(), life) : 0;
  function close(dy) { if (el.classList.contains("out")) return; clearTimeout(timer); clearInterval(iv); if (dy) el.style.setProperty("--oy", dy + "px"); el.classList.add("out"); setTimeout(() => { el.remove(); RMD.cur = null; rmdNext(); }, 320); }
  el.addEventListener("click", ev => { const b = ev.target.closest("[data-r]"); if (!b) return; const r = b.dataset.r; Haptic.tap();
    if (r === "ok") markDone(e.id); else if (r === "no") markMissed(e.id); else if (r === "ver") { openEventDetail(e); } close(); });
  // deslizar hacia arriba para cerrar
  let y0 = null, dy = 0;
  el.addEventListener("pointerdown", ev => { if (ev.target.closest("button")) return; y0 = ev.clientY; dy = 0; clearTimeout(timer); el.classList.add("drag"); el.setPointerCapture(ev.pointerId); });
  el.addEventListener("pointermove", ev => { if (y0 == null) return; dy = Math.min(24, ev.clientY - y0); el.style.transform = `translateY(${dy < 0 ? dy : dy * .3}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; el.classList.remove("drag"); if (dy < -40) close(-160); else { el.style.transform = ""; if (life) timer = setTimeout(() => close(), 5000); } };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}
setInterval(tickReminders, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !locked) setTimeout(() => { tickReminders(); if (!RMD.cur) rmdNext(); }, 600); });

/* ───────────────────────── Render global ───────────────────────── */
function renderAll() {
  setSync();
  if (current === "inicio") renderInicio();
  if (current === "agenda") renderAgenda();
  if (current === "reportes") renderReportes();
  if (current === "mapa" && (MAP || mapFailed)) renderMapPanel();
  if (current === "asistente") renderChat();
  if (current === "ajustes") renderSettings();
}

/* ───────────────────────── Arranque ───────────────────────── */
["gesturestart", "gesturechange"].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
let lastTouchEnd = 0;
document.addEventListener("touchend", e => { const n = Date.now(); if (n - lastTouchEnd < 320 && !e.target.closest("input,textarea,select,#mapCanvas")) e.preventDefault(); lastTouchEnd = n; }, { passive: false });
applyPrefs();
tickClock();
setupDictation();
loadGeo().then(() => { route(); renderAll(); });
route();
initStore().then(() => { hideSplash(); setTimeout(tickReminders, 1500); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(() => revisarPush()).catch(() => {});
window.matchMedia("(prefers-color-scheme: dark)");
})();
