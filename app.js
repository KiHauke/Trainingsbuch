/* Trainingsbuch – Offline-Fitness-App. Alle Daten bleiben im Browser des Geräts. */
'use strict';

const APP_VERSION = '1.0.20';
const STORE_KEY = 'trainingsbuch.v1';
const BACKUP_NAME = 'trainingsbuch-sicherung.json';
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEK = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MIN_KORRELATION = 8;

/* ---------- Speicher ---------- */

let memoryStore = null;
function emptyData() {
  return {
    version: 1,
    plan: null,
    settings: { modus: 'reihenfolge', pauseSek: 120, ton: true, zielGewicht: null, naechstes: null, pauseUebung: {} },
    notes: {},
    sessions: [],
    weights: [],
    active: null,
    lastBackup: null
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(emptyData(), JSON.parse(raw));
  } catch (e) { /* privater Modus oder gesperrt */ }
  return memoryStore ? JSON.parse(memoryStore) : emptyData();
}
let D = load();
D.settings = Object.assign(emptyData().settings, D.settings || {});
function save() {
  const s = JSON.stringify(D);
  memoryStore = s;
  try { localStorage.setItem(STORE_KEY, s); } catch (e) { toast('Speichern im Browser nicht möglich'); }
}
if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(() => {}); }

/* ---------- Hilfen ---------- */

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const fmtKg = (k) => (Math.round(k * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const fmtInt = (n) => Math.round(n).toLocaleString('de-DE');
function fmtClock(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
}
function fmtMin(sec) { const m = Math.round(sec / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
function bigNumStyle(txt) { const n = String(txt).length; return n <= 3 ? '' : ' style="font-size:' + (n === 4 ? 27 : 23) + 'px"'; }
function dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmtDate(ts) { return new Date(ts).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }); }
function parseNum(v) { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; }
// Geschätztes 1RM nach Epley. Über 10 Wiederholungen schätzt die Formel zu hoch: jede weitere zählt nur halb, ab 20 keine mehr.
const e1rm = (kg, reps) => {
  if (!(kg > 0 && reps > 0)) return 0;
  if (reps === 1) return kg;
  const r = Math.min(reps, 20);
  return kg * (1 + Math.min(r, 10) / 30 + Math.max(0, r - 10) / 60);
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let toastTimer = null;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

/* Eigene Rückfrage im iOS-Stil (ersetzt confirm/alert, die in manchen Umgebungen gesperrt sind) */
function ask(msg, ok = 'OK', opt = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'alert-wrap';
    wrap.innerHTML = '<div class="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-msg"><div id="alert-msg" class="alert-msg">' + esc(msg) + '</div><div class="alert-btns' + (opt.info ? ' one' : '') + '">' +
      (opt.info ? '' : '<button class="press" data-r="0">' + esc(opt.cancel || 'Abbrechen') + '</button>') +
      '<button class="press' + (opt.danger ? ' danger' : ' strong') + '" data-r="1">' + esc(ok) + '</button></div></div>';
    document.body.appendChild(wrap);
    const btn = wrap.querySelector('[data-r="1"]'); btn.focus();
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      e.stopPropagation(); wrap.remove(); resolve(b.dataset.r === '1');
    });
  });
}
const info = (msg) => ask(msg, 'OK', { info: true });

const ICON = {
  book: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6M9 11h4"/></svg>',
  dots: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  check: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  gear: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  dumbbell: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2.5 12h2M19.5 12h2M6.5 7.5v9M17.5 7.5v9M9 9.5v5M15 9.5v5M9 12h6"/></svg>',
  chart: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 19V12M10 19V6M15 19v-9M20 19V4"/></svg>',
  scale: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 10a5 5 0 0 1 7 0M12 10.5l1.5-2"/></svg>',
  star: '<svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17.1 6.3 20.2l1.2-6.3L2.8 9.5l6.4-.8z"/></svg>',
  up: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  grip: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  down: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
};

/* ---------- Plan ---------- */

function normalizePlan(p) {
  if (!p || typeof p !== 'object') throw new Error('Die Datei enthält keinen Plan.');
  if (!Array.isArray(p.trainings) || !p.trainings.length) throw new Error('Im Plan fehlt die Liste „trainings“.');
  const plan = {
    name: String(p.name || 'Trainingsplan'),
    modus: p.modus === 'wochentage' ? 'wochentage' : 'reihenfolge',
    pauseSek: Math.max(15, parseInt(p.pauseSekunden, 10) || 120),
    trainings: []
  };
  p.trainings.forEach((t, i) => {
    if (!t || !Array.isArray(t.uebungen) || !t.uebungen.length) throw new Error('Training ' + (i + 1) + ' hat keine Übungen.');
    plan.trainings.push({
      id: String(t.id || String.fromCharCode(65 + i)),
      name: String(t.name || 'Training ' + (i + 1)),
      wochentage: Array.isArray(t.wochentage) ? t.wochentage.filter((d) => WEEK.includes(d)) : [],
      uebungen: t.uebungen.map((u, j) => {
        if (!u || !u.name) throw new Error('Übung ' + (j + 1) + ' in „' + (t.name || t.id) + '“ hat keinen Namen.');
        const min = Math.max(1, parseInt(u.wdhMin, 10) || 8);
        return {
          name: String(u.name).trim(),
          art: u.art === 'koerpergewicht' || u.art === 'cardio' ? u.art : 'gewicht',
          ...(u.art === 'cardio' ? { felder: (Array.isArray(u.felder) ? u.felder.filter((k) => CARDIO_FELDER[k]) : []).concat().sort((a, b) => CARDIO_KEYS.indexOf(a) - CARDIO_KEYS.indexOf(b)), dauer: Math.max(1, parseInt(u.dauer, 10) || 10) } : {}),
          saetze: Math.max(1, parseInt(u.saetze, 10) || 3),
          wdhMin: min,
          wdhMax: Math.max(min, parseInt(u.wdhMax, 10) || min),
          startGewicht: Math.max(0, parseNum(u.startGewicht) || 0),
          steigerung: Math.max(0.25, parseNum(u.steigerung) || 2.5),
          aufwaermsaetze: Math.max(0, parseInt(u.aufwaermsaetze, 10) || 0),
          pause: parseInt(u.pause, 10) > 0 ? parseInt(u.pause, 10) : null,
          notiz: u.notiz ? String(u.notiz) : '',
          ...(GRUPPEN.includes(u.gruppe) ? { gruppe: u.gruppe } : {}),
          ...(u.art === 'cardio' ? { saetze: 1, wdhMin: 1, wdhMax: 1, aufwaermsaetze: 0 } : {})
        };
      })
    });
  });
  return plan;
}
function applyPlan(plan) {
  D.plan = plan;
  D.settings.modus = plan.modus;
  D.settings.pauseSek = plan.pauseSek;
  D.settings.naechstes = null;
  D.settings.vorschau = null; // Anpassungen für das nächste Training gelten nur für den alten Plan
  lib(); // Übungen des Plans landen auch im Übungsspeicher
  save();
}

/* ---------- Übungsspeicher ---------- */

const GRUPPEN = ['Cardio', 'Brust', 'Rücken', 'Schultern', 'Arme', 'Beine', 'Bauch', 'Sonstiges'];
// Cardio: Werte, die man an Geräten üblicherweise einstellt oder abliest
const CARDIO_FELDER = {
  min: { label: 'Minuten', step: 1, mode: 'numeric' },
  stufe: { label: 'Stufe', step: 1, mode: 'numeric' },
  kmh: { label: 'km/h', step: 0.5, mode: 'decimal' },
  steigung: { label: 'Steigung %', step: 0.5, mode: 'decimal' },
  km: { label: 'Distanz km', step: 0.1, mode: 'decimal' }
};
const CARDIO_KEYS = Object.keys(CARDIO_FELDER);
const CARDIO_START = { stufe: 5, kmh: 6, steigung: 1 }; // übliche Startwerte, bis es ein letztes Mal gibt
const CARDIO_STD = [
  ['Fahrradergometer', ['min', 'stufe'], 10], ['Laufband', ['min', 'kmh', 'steigung'], 10], ['Stairmaster', ['min', 'stufe'], 10],
  ['Crosstrainer', ['min', 'stufe'], 10], ['Rudergerät', ['min', 'stufe', 'km'], 10], ['Seilspringen', ['min'], 5]
];
const cardioEntry = ([name, felder, dauer]) => ({ id: uid(), name, gruppe: 'Cardio', art: 'cardio', felder, dauer, saetze: 1, wdhMin: 1, wdhMax: 1, steigerung: 2.5, startGewicht: 0, aufwaermsaetze: 0, pause: null, notiz: '' });
const isCardio = (e) => e && e.art === 'cardio';
function cardioFelder(e) {
  if (e.felder && e.felder.length) return e.felder.filter((k) => CARDIO_FELDER[k]);
  const u = lib().find((x) => x.name.toLowerCase() === String(e.name).toLowerCase() && x.felder);
  if (u) return u.felder;
  const seen = CARDIO_KEYS.filter((k) => (e.sets || e.rows || []).some((x) => x[k] != null));
  return seen.length ? seen : ['min'];
}
function cardioText(x) {
  const p = [];
  if (x.min != null) p.push(fmtKg(x.min) + ' min');
  if (x.stufe != null) p.push('Stufe ' + fmtKg(x.stufe));
  if (x.kmh != null) p.push(fmtKg(x.kmh) + ' km/h');
  if (x.steigung != null) p.push(fmtKg(x.steigung) + ' % Steigung');
  if (x.km != null) p.push(fmtKg(x.km) + ' km');
  return p.join(' · ') || '–';
}
const cardioPick = (x) => { const o = { kg: 0, reps: 0, warm: false }; CARDIO_KEYS.forEach((k) => { if (x[k] != null) o[k] = x[k]; }); return o; };
// Name, Gruppe, Art (g = Gewicht, k = Körpergewicht), Sätze, Wdh. von, bis, Steigerung kg, Pause s (0 = Standard), Aufwärmsätze
const STD_UEBUNGEN = [
  // Brust
  ['Bankdrücken', 'Brust', 'g', 3, 8, 10, 2.5, 150, 1], ['Bankdrücken (KH)', 'Brust', 'g', 3, 8, 12, 2, 0, 1], ['Schrägbankdrücken (LH)', 'Brust', 'g', 3, 8, 10, 2.5, 150, 1],
  ['Schrägbankdrücken (KH)', 'Brust', 'g', 3, 10, 12, 2, 0, 0], ['Negativbankdrücken', 'Brust', 'g', 3, 8, 10, 2.5, 0, 0], ['Bankdrücken (Multipresse)', 'Brust', 'g', 3, 8, 12, 2.5, 0, 1],
  ['Brustpresse (Maschine)', 'Brust', 'g', 3, 10, 12, 5, 0, 0], ['Schrägbank-Brustpresse (Maschine)', 'Brust', 'g', 3, 10, 12, 5, 0, 0], ['Butterfly (Maschine)', 'Brust', 'g', 3, 12, 15, 5, 90, 0],
  ['Fliegende (KH)', 'Brust', 'g', 3, 10, 12, 1, 90, 0], ['Cable Crossover', 'Brust', 'g', 3, 12, 15, 2.5, 60, 0], ['Kabelzug-Fliegende von unten', 'Brust', 'g', 3, 12, 15, 2.5, 60, 0],
  ['Überzüge (KH)', 'Brust', 'g', 3, 10, 12, 2, 90, 0], ['Dips', 'Brust', 'k', 3, 6, 12, 0, 0, 0], ['Liegestütze', 'Brust', 'k', 3, 10, 20, 0, 90, 0],
  // Rücken
  ['Klimmzüge', 'Rücken', 'k', 3, 6, 10, 0, 0, 0], ['Klimmzüge im Untergriff', 'Rücken', 'k', 3, 6, 10, 0, 0, 0], ['Australian Pull-ups', 'Rücken', 'k', 3, 8, 15, 0, 90, 0],
  ['Latzug', 'Rücken', 'g', 3, 10, 12, 5, 0, 0], ['Latzug eng (V-Griff)', 'Rücken', 'g', 3, 10, 12, 5, 0, 0], ['Latzug im Untergriff', 'Rücken', 'g', 3, 10, 12, 5, 0, 0],
  ['Rudern am Kabel', 'Rücken', 'g', 3, 10, 12, 5, 0, 0], ['Rudermaschine', 'Rücken', 'g', 3, 10, 12, 5, 0, 0], ['Langhantelrudern', 'Rücken', 'g', 3, 8, 10, 2.5, 0, 1],
  ['Pendlay-Rudern', 'Rücken', 'g', 3, 6, 8, 2.5, 150, 1], ['Kurzhantelrudern einarmig', 'Rücken', 'g', 3, 8, 12, 2, 0, 0], ['T-Bar-Rudern', 'Rücken', 'g', 3, 8, 10, 2.5, 0, 0],
  ['Brustgestütztes Rudern (KH)', 'Rücken', 'g', 3, 10, 12, 2, 0, 0], ['Überzüge am Kabel', 'Rücken', 'g', 3, 12, 15, 2.5, 60, 0], ['Kreuzheben', 'Rücken', 'g', 3, 5, 6, 5, 180, 2],
  ['Rückenstrecker (Hyperextensions)', 'Rücken', 'k', 3, 12, 15, 0, 60, 0], ['Shrugs (KH)', 'Rücken', 'g', 3, 10, 15, 2, 60, 0], ['Shrugs (LH)', 'Rücken', 'g', 3, 10, 15, 5, 60, 0],
  // Schultern
  ['Schulterdrücken (KH)', 'Schultern', 'g', 3, 8, 12, 2, 0, 0], ['Schulterdrücken (LH, stehend)', 'Schultern', 'g', 3, 6, 8, 2.5, 150, 1], ['Schulterpresse (Maschine)', 'Schultern', 'g', 3, 8, 12, 5, 0, 0],
  ['Arnold Press', 'Schultern', 'g', 3, 8, 12, 2, 0, 0], ['Seitheben (KH)', 'Schultern', 'g', 3, 12, 15, 1, 60, 0], ['Seitheben am Kabel', 'Schultern', 'g', 3, 12, 15, 1.25, 60, 0],
  ['Seitheben (Maschine)', 'Schultern', 'g', 3, 12, 15, 2.5, 60, 0], ['Frontheben (KH)', 'Schultern', 'g', 3, 10, 12, 1, 60, 0], ['Aufrechtes Rudern', 'Schultern', 'g', 3, 10, 12, 2.5, 90, 0],
  ['Face Pulls', 'Schultern', 'g', 3, 12, 15, 2.5, 60, 0], ['Reverse Butterfly (Maschine)', 'Schultern', 'g', 3, 12, 15, 2.5, 60, 0], ['Vorgebeugtes Seitheben (KH)', 'Schultern', 'g', 3, 12, 15, 1, 60, 0],
  ['Außenrotation am Kabel', 'Schultern', 'g', 2, 12, 15, 1.25, 60, 0],
  // Arme: Bizeps, Trizeps, Unterarme
  ['Bizepscurls (KH)', 'Arme', 'g', 2, 10, 12, 1, 90, 0], ['Langhantelcurls', 'Arme', 'g', 3, 8, 12, 2.5, 90, 0], ['SZ-Curls', 'Arme', 'g', 3, 8, 12, 2.5, 90, 0],
  ['Hammercurls (KH)', 'Arme', 'g', 3, 10, 12, 1, 90, 0], ['Preacher Curls (SZ)', 'Arme', 'g', 3, 8, 12, 2.5, 90, 0], ['Preacher Curls (KH)', 'Arme', 'g', 3, 10, 12, 1, 90, 0],
  ['Preacher Curls (Maschine)', 'Arme', 'g', 3, 10, 12, 2.5, 90, 0], ['Konzentrationscurls', 'Arme', 'g', 3, 10, 12, 1, 60, 0], ['Schrägbankcurls (KH)', 'Arme', 'g', 3, 10, 12, 1, 90, 0],
  ['Spider Curls', 'Arme', 'g', 3, 10, 12, 1, 60, 0], ['Kabelcurls', 'Arme', 'g', 3, 10, 15, 2.5, 60, 0], ['Bayesian Curls (Kabel)', 'Arme', 'g', 3, 10, 12, 1.25, 60, 0],
  ['Reverse Curls (SZ)', 'Arme', 'g', 3, 10, 12, 2.5, 60, 0], ['Trizepsdrücken am Kabel', 'Arme', 'g', 3, 10, 12, 2.5, 90, 0], ['Trizepsdrücken am Seil', 'Arme', 'g', 3, 10, 15, 2.5, 90, 0],
  ['Überkopf-Trizepsstrecken am Kabel', 'Arme', 'g', 3, 10, 12, 2.5, 90, 0], ['Überkopf-Trizepsdrücken (KH)', 'Arme', 'g', 3, 10, 12, 2, 90, 0], ['French Press (SZ)', 'Arme', 'g', 3, 8, 12, 2.5, 90, 0],
  ['Enges Bankdrücken', 'Arme', 'g', 3, 6, 10, 2.5, 120, 1], ['Trizeps-Kickbacks (KH)', 'Arme', 'g', 3, 12, 15, 1, 60, 0], ['Trizeps-Dips (Maschine)', 'Arme', 'g', 3, 10, 12, 5, 90, 0],
  ['Bankdips', 'Arme', 'k', 3, 10, 15, 0, 60, 0], ['Handgelenkcurls', 'Arme', 'g', 2, 12, 20, 1, 60, 0], ['Reverse Handgelenkcurls', 'Arme', 'g', 2, 12, 20, 1, 60, 0],
  // Beine und Po
  ['Kniebeugen', 'Beine', 'g', 3, 6, 8, 2.5, 180, 2], ['Frontkniebeugen', 'Beine', 'g', 3, 6, 8, 2.5, 180, 1], ['Kniebeugen (Multipresse)', 'Beine', 'g', 3, 8, 12, 2.5, 120, 1],
  ['Hackenschmidt-Kniebeugen', 'Beine', 'g', 3, 8, 12, 5, 120, 1], ['Goblet Squats', 'Beine', 'g', 3, 10, 12, 2, 90, 0], ['Beinpresse', 'Beine', 'g', 3, 10, 12, 10, 0, 1],
  ['Bulgarian Split Squats (KH)', 'Beine', 'g', 3, 8, 12, 2, 90, 0], ['Ausfallschritte (KH)', 'Beine', 'g', 3, 10, 12, 2, 0, 0], ['Step-ups (KH)', 'Beine', 'g', 3, 10, 12, 2, 90, 0],
  ['Beinstrecker', 'Beine', 'g', 3, 10, 12, 5, 90, 0], ['Beinbeuger', 'Beine', 'g', 3, 10, 12, 5, 90, 0], ['Beinbeuger sitzend', 'Beine', 'g', 3, 10, 12, 5, 90, 0],
  ['Rumänisches Kreuzheben', 'Beine', 'g', 3, 8, 10, 2.5, 0, 0], ['Good Mornings', 'Beine', 'g', 3, 8, 12, 2.5, 90, 0], ['Hip Thrust', 'Beine', 'g', 3, 8, 12, 5, 0, 0],
  ['Glute Bridge', 'Beine', 'k', 3, 12, 20, 0, 60, 0], ['Kickbacks am Kabel (Po)', 'Beine', 'g', 3, 12, 15, 2.5, 60, 0], ['Abduktoren (Maschine)', 'Beine', 'g', 3, 12, 15, 5, 60, 0],
  ['Adduktoren (Maschine)', 'Beine', 'g', 3, 12, 15, 5, 60, 0], ['Wadenheben', 'Beine', 'g', 3, 12, 15, 5, 60, 0], ['Wadenheben sitzend', 'Beine', 'g', 3, 12, 15, 5, 60, 0],
  // Bauch
  ['Crunches', 'Bauch', 'k', 2, 12, 20, 0, 60, 0], ['Sit-ups', 'Bauch', 'k', 3, 12, 20, 0, 60, 0], ['Beinheben liegend', 'Bauch', 'k', 3, 12, 20, 0, 60, 0],
  ['Beinheben hängend', 'Bauch', 'k', 3, 8, 15, 0, 60, 0], ['Russian Twists', 'Bauch', 'k', 3, 16, 30, 0, 60, 0], ['Ab Wheel Rollouts', 'Bauch', 'k', 3, 8, 15, 0, 60, 0],
  ['Cable Crunch', 'Bauch', 'g', 3, 12, 15, 5, 60, 0], ['Bauchmaschine (Crunch)', 'Bauch', 'g', 3, 12, 15, 5, 60, 0], ['Woodchopper am Kabel', 'Bauch', 'g', 3, 12, 15, 2.5, 60, 0],
  ['Pallof Press', 'Bauch', 'g', 3, 10, 12, 2.5, 60, 0],
  // Sonstiges
  ['Kettlebell Swings', 'Sonstiges', 'g', 3, 15, 20, 4, 60, 0]
];
const LIB_VERSION = 3;
const OLD_STD = new Set(['Bankdrücken', 'Schrägbankdrücken (KH)', 'Butterfly (Maschine)', 'Dips', 'Liegestütze', 'Klimmzüge', 'Latzug', 'Rudern am Kabel', 'Langhantelrudern', 'Kreuzheben', 'Schulterdrücken (KH)', 'Seitheben (KH)', 'Face Pulls', 'Bizepscurls (KH)', 'Hammercurls (KH)', 'Trizepsdrücken am Kabel', 'French Press (SZ)', 'Kniebeugen', 'Beinpresse', 'Rumänisches Kreuzheben', 'Ausfallschritte (KH)', 'Beinstrecker', 'Beinbeuger', 'Wadenheben', 'Hip Thrust', 'Crunches', 'Beinheben hängend', 'Cable Crunch']);
const stdEntry = ([name, gruppe, a, saetze, wdhMin, wdhMax, steig, pause, warm]) => ({
  id: uid(), name, gruppe, art: a === 'k' ? 'koerpergewicht' : 'gewicht', saetze, wdhMin, wdhMax,
  steigerung: steig || 2.5, startGewicht: 0, aufwaermsaetze: warm, pause: pause || null, notiz: ''
});
function lib() {
  if (!Array.isArray(D.library)) { D.library = STD_UEBUNGEN.map(stdEntry).concat(CARDIO_STD.map(cardioEntry)); D.libVersion = LIB_VERSION; }
  if ((D.libVersion || 1) < LIB_VERSION) {
    // Neue Standardübungen ergänzen, ohne eigene Änderungen oder gelöschte Übungen anzufassen
    const have = new Set(D.library.map((x) => x.name.toLowerCase()));
    const before = D.libVersion || 1;
    if (before < 2) STD_UEBUNGEN.forEach((u) => { if (!have.has(u[0].toLowerCase()) && !OLD_STD.has(u[0])) D.library.push(stdEntry(u)); });
    if (before < 3) CARDIO_STD.forEach((c) => { if (!have.has(c[0].toLowerCase())) D.library.push(cardioEntry(c)); });
    D.libVersion = LIB_VERSION; save();
  }
  if (D.plan) D.plan.trainings.forEach((t) => t.uebungen.forEach((u) => {
    if (!D.library.some((x) => x.name === u.name)) D.library.push(Object.assign({ id: uid(), gruppe: 'Sonstiges' }, u));
  }));
  return D.library;
}
const exCopy = (u) => Object.assign({ name: u.name, art: u.art, saetze: u.saetze, wdhMin: u.wdhMin, wdhMax: u.wdhMax, startGewicht: u.startGewicht || 0, steigerung: u.steigerung || 2.5, aufwaermsaetze: u.aufwaermsaetze || 0, pause: u.pause || null, notiz: u.notiz || '' }, u.art === 'cardio' ? { felder: (u.felder || ['min']).slice(), dauer: u.dauer || 10 } : {});
const exLine = (u) => u.art === 'cardio' ? 'Cardio · ' + (u.dauer || 10) + ' min' + ((u.felder || []).filter((k) => k !== 'min').length ? ' · ' + u.felder.filter((k) => k !== 'min').map((k) => CARDIO_FELDER[k].label).join(', ') : '') : u.saetze + ' × ' + u.wdhMin + '–' + u.wdhMax + (u.art === 'koerpergewicht' ? ' · Körpergewicht' : u.startGewicht ? ' · ab ' + fmtKg(u.startGewicht) + ' kg' : '');

// Liste mit Suche; die Suche blendet nur Zeilen aus, damit das Tippen nicht unterbrochen wird
function viewExList(act, inTraining) {
  const all = lib();
  let h = '<input id="ex-q" class="field" type="search" placeholder="Übung suchen" autocomplete="off" aria-label="Übung suchen">';
  GRUPPEN.forEach((g) => {
    const list = all.filter((u) => (u.gruppe || 'Sonstiges') === g).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (!list.length) return;
    h += '<div class="ex-group"><div class="section-head" style="padding:0 4px"><span class="caps">' + g + '</span></div><div class="card">' + list.map((u) =>
      '<button class="list-row row-btn press ex-row" data-act="' + act + '" data-id="' + esc(u.id) + '" data-name="' + esc(u.name.toLowerCase()) + '"><div class="grow"><div>' + esc(u.name) + (inTraining && inTraining.has(u.name) ? ' <span class="sub">· schon drin</span>' : '') + '</div><div class="sub num">' + esc(exLine(u)) + '</div></div><span class="chev" aria-hidden="true">›</span></button>').join('') + '</div></div>';
  });
  return h;
}
function filterExList(q) {
  q = q.trim().toLowerCase();
  document.querySelectorAll('.ex-row').forEach((r) => r.classList.toggle('hidden', !!q && !r.dataset.name.includes(q)));
  document.querySelectorAll('.ex-group').forEach((g) => g.classList.toggle('hidden', !g.querySelector('.ex-row:not(.hidden)')));
}

// Formular für eine Übung (im Speicher oder im Plan)
function viewExForm(s) {
  const f = s.form, isLib = s.target.kind !== 'plan';
  const num = (id, label, v, mode = 'numeric') => '<label class="list-row"><span class="grow">' + label + '</span><input id="' + id + '" class="field small num" inputmode="' + mode + '" value="' + esc(v == null ? '' : v) + '"></label>';
  let b = (hasAnim(f.name) ? animSvg(f.name, 'big') : '') + '<label class="sr" for="f-name">Name</label><input id="f-name" class="field" placeholder="Name der Übung" value="' + esc(f.name) + '" autocomplete="off">';
  if (s.target.kind === 'plan' || (s.target.kind === 'lib' && s.target.id)) b += '<div class="sub" style="padding:0 4px">Die Statistik hängt am Namen. Wenn du ihn änderst, beginnt für die Übung ein neuer Verlauf.</div>';
  b += '<div class="seg" role="group" aria-label="Art"><button data-act="f-art" data-v="gewicht" aria-pressed="' + (f.art === 'gewicht' || !f.art) + '">Gewicht</button><button data-act="f-art" data-v="koerpergewicht" aria-pressed="' + (f.art === 'koerpergewicht') + '">Körper</button><button data-act="f-art" data-v="cardio" aria-pressed="' + (f.art === 'cardio') + '">Cardio</button></div>';
  if (isLib) b += '<label class="list-row card"><span class="grow">Muskelgruppe</span><select id="f-gruppe" class="field small" style="width:150px">' + GRUPPEN.map((g) => '<option' + (g === (f.gruppe || 'Sonstiges') ? ' selected' : '') + '>' + g + '</option>').join('') + '</select></label>';
  if (f.art === 'cardio') {
    const fe = f.felder || ['min'];
    b += '<div class="card">' + num('f-dauer', 'Dauer (Minuten)', f.dauer || 10) + '</div><div class="headline" style="padding:0 4px">Was trägst du ein?</div><div class="chips">' +
      CARDIO_KEYS.filter((k) => k !== 'min').map((k) => '<button class="chip press" data-act="f-feld" data-k="' + k + '" aria-pressed="' + fe.includes(k) + '">' + CARDIO_FELDER[k].label + '</button>').join('') + '</div><div class="sub" style="padding:0 4px">Die Minuten sind immer dabei.</div>';
  } else {
  b += '<div class="card">' + num('f-saetze', 'Sätze', f.saetze) + num('f-min', 'Wiederholungen von', f.wdhMin) + num('f-max', 'Wiederholungen bis', f.wdhMax) + num('f-warm', 'Aufwärmsätze', f.aufwaermsaetze);
  if (f.art !== 'koerpergewicht') b += num('f-start', 'Startgewicht (kg)', f.startGewicht ? fmtKg(f.startGewicht) : '', 'decimal') + num('f-steig', 'Steigerung (kg)', fmtKg(f.steigerung || 2.5), 'decimal');
  b += num('f-pause', 'Pause (Sekunden, leer = Standard)', f.pause || '') + '</div>';
  }
  b += '<textarea id="f-notiz" class="field" placeholder="Feste Notiz, z. B. Sitzhöhe" aria-label="Notiz">' + esc(f.notiz || '') + '</textarea>';
  b += '<button class="btn primary press" data-act="ex-save">' + (s.target.kind === 'new' && s.target.addTo != null ? 'Anlegen und hinzufügen' : 'Speichern') + '</button>';
  if (s.target.kind === 'lib' && s.target.id) b += '<button class="btn press danger" style="width:100%" data-act="ex-del">Aus dem Übungsspeicher löschen</button>';
  return b;
}
function readExForm() {
  const s = ui.sheet, f = s.form, v = (id) => { const el = $('#' + id); return el ? el.value : null; };
  if (v('f-name') != null) f.name = v('f-name');
  if (v('f-gruppe') != null) f.gruppe = v('f-gruppe');
  const int = (id, key) => { const x = v(id); if (x != null) f[key] = x === '' ? null : parseInt(x, 10); };
  int('f-saetze', 'saetze'); int('f-min', 'wdhMin'); int('f-max', 'wdhMax'); int('f-warm', 'aufwaermsaetze'); int('f-pause', 'pause');
  if (v('f-start') != null) f.startGewicht = parseNum(v('f-start')) || 0;
  if (v('f-steig') != null) f.steigerung = parseNum(v('f-steig')) || 2.5;
  if (v('f-notiz') != null) f.notiz = v('f-notiz');
  int('f-dauer', 'dauer');
}
function saveExForm() {
  readExForm();
  const s = ui.sheet, f = s.form, name = (f.name || '').trim();
  if (!name) { info('Bitte gib der Übung einen Namen.'); return; }
  if (f.art === 'cardio') { f.saetze = 1; f.wdhMin = 1; f.wdhMax = 1; f.aufwaermsaetze = 0; f.felder = ['min'].concat((f.felder || []).filter((k) => k !== 'min')).sort((a, b) => CARDIO_KEYS.indexOf(a) - CARDIO_KEYS.indexOf(b)); if (!(f.dauer >= 1)) f.dauer = 10; }
  if (!(f.saetze >= 1) || !(f.wdhMin >= 1) || !(f.wdhMax >= f.wdhMin)) { info('Bitte prüfe Sätze und Wiederholungen: mindestens 1 Satz, und „bis“ darf nicht kleiner als „von“ sein.'); return; }
  const def = exCopy(Object.assign({}, f, { name, aufwaermsaetze: f.aufwaermsaetze || 0, pause: f.pause >= 15 ? Math.min(900, f.pause) : null }));
  const t = s.target;
  if (t.kind === 'plan') {
    ui.draft.trainings[t.t].uebungen[t.i] = def; ui.draftDirty = true;
  } else {
    const dupe = lib().find((x) => x.name.toLowerCase() === name.toLowerCase() && x.id !== t.id);
    if (dupe) { info('Eine Übung „' + dupe.name + '“ gibt es schon im Übungsspeicher.'); return; }
    if (t.kind === 'lib' && t.id) Object.assign(lib().find((x) => x.id === t.id), def, { gruppe: f.gruppe || 'Sonstiges' });
    else lib().push(Object.assign({ id: uid(), gruppe: f.gruppe || 'Sonstiges' }, def));
    if (t.addTo != null) { ui.draft.trainings[t.addTo].uebungen.push(def); ui.draftDirty = true; }
    save();
  }
  ui.sheet = t.addTo != null ? { type: 'plan' } : s.back; render();
}

/* ---------- Plan-Editor ---------- */

function newDraft() {
  return { name: 'Mein Plan', modus: D.settings.modus, pauseSek: D.settings.pauseSek || 120, trainings: [{ id: 'A', name: 'Training A', wochentage: [], uebungen: [] }] };
}
function readPlanInputs() {
  if (!ui.draft) return;
  const n = $('#p-name'); if (n) { if (n.value !== ui.draft.name) ui.draftDirty = true; ui.draft.name = n.value; }
  document.querySelectorAll('[data-pt]').forEach((el) => {
    const t = ui.draft.trainings[+el.dataset.t]; if (!t) return;
    if (t[el.dataset.pt] !== el.value) ui.draftDirty = true;
    t[el.dataset.pt] = el.value;
  });
}
function viewPlanEditor() {
  const d = ui.draft;
  let b = '<div class="grab"></div><div class="sheet-head"><button class="btn link press" style="padding:0" data-act="plan-cancel">Abbrechen</button><h2 class="headline">Trainingsplan</h2><button class="btn link press" style="padding:0" data-act="plan-save">Speichern</button></div>';
  b += '<label class="sr" for="p-name">Name des Plans</label><input id="p-name" class="field" value="' + esc(d.name) + '" placeholder="Name des Plans" autocomplete="off">';
  d.trainings.forEach((t, ti) => {
    b += '<div class="card"><div class="list-row" style="gap:8px"><input class="field small" style="width:56px;text-align:center" data-pt="id" data-t="' + ti + '" value="' + esc(t.id) + '" aria-label="Kürzel des Trainings" maxlength="3"><input class="field" style="flex:1" data-pt="name" data-t="' + ti + '" value="' + esc(t.name) + '" aria-label="Name des Trainings">' +
      (d.trainings.length > 1 ? '<button class="icon-btn press danger" style="background:var(--bg)" data-act="pt-del" data-t="' + ti + '" aria-label="Training ' + esc(t.id) + ' löschen">✕</button>' : '') + '</div>';
    b += '<div class="reorder" data-ro="plan-' + ti + '">';
    t.uebungen.forEach((u, i) => {
      b += '<div class="list-row ro-item" style="gap:6px" data-i="' + i + '"><button class="row-btn press" style="flex:1;border:none;padding:0;min-width:0;background:none" data-act="pe-edit" data-t="' + ti + '" data-i="' + i + '"><div>' + esc(u.name) + '</div><div class="sub num">' + esc(exLine(u)) + '</div></button>' +
        '<button class="icon-btn press danger" style="background:var(--bg);width:36px;height:36px" data-nodrag data-act="pe-del" data-t="' + ti + '" data-i="' + i + '" aria-label="' + esc(u.name) + ' entfernen">✕</button>' + GRIP + srMove('plan-' + ti, '', i, t.uebungen.length, u.name) + '</div>';
    });
    b += '</div>';
    if (!t.uebungen.length) b += '<div class="list-row sub">Noch keine Übungen</div>';
    b += '<button class="add-set press" data-act="pe-add" data-t="' + ti + '">+ Übung hinzufügen</button></div>';
  });
  b += '<button class="btn press" style="width:100%" data-act="pt-add">+ Training hinzufügen</button><div class="sub" style="padding:0 4px">Übungen verschiebst du, indem du sie gedrückt hältst und ziehst.</div>';
  return b;
}
function savePlanDraft() {
  readPlanInputs();
  const d = ui.draft, ids = new Set();
  if (!d.name.trim()) { info('Bitte gib dem Plan einen Namen.'); return; }
  for (const t of d.trainings) {
    t.id = t.id.trim(); t.name = t.name.trim();
    if (!t.id || !t.name) { info('Jedes Training braucht ein Kürzel und einen Namen.'); return; }
    if (ids.has(t.id)) { info('Das Kürzel „' + t.id + '“ kommt zweimal vor.'); return; }
    ids.add(t.id);
    if (!t.uebungen.length) { info('„' + t.name + '“ hat noch keine Übungen.'); return; }
  }
  const input = { name: d.name.trim(), modus: D.settings.modus, pauseSekunden: D.settings.pauseSek || 120, trainings: d.trainings };
  applyPlan(normalizePlan(JSON.parse(JSON.stringify(input))));
  ui.draft = null; ui.draftDirty = false; ui.sheet = null; ui.tab = 'training'; render(); window.scrollTo(0, 0); toast('Plan gespeichert');
}
function openPlanEditor(fresh) {
  if (blockedByDemo()) return;
  if (D.active) { info('Während eines laufenden Trainings lässt sich der Plan nicht bearbeiten.'); return; }
  ui.draft = fresh || !D.plan ? newDraft() : JSON.parse(JSON.stringify(D.plan));
  ui.draftDirty = false;
  ui.sheet = { type: 'plan' }; render();
}
function allPlanExercises() {
  const map = new Map();
  (D.plan ? D.plan.trainings : []).forEach((t) => t.uebungen.forEach((u) => { if (!map.has(u.name)) map.set(u.name, u); }));
  return map;
}
// Anpassungen am kommenden Training (getauscht, verschoben) – nur bis es gestartet wird, der Plan bleibt gleich
function previewList(t) { const o = D.settings.vorschau; return o && o.trainingId === t.id ? o.uebungen : t.uebungen; }
function ensureOverride(t) {
  const o = D.settings.vorschau;
  if (!o || o.trainingId !== t.id) D.settings.vorschau = { trainingId: t.id, uebungen: JSON.parse(JSON.stringify(t.uebungen)) };
  return D.settings.vorschau;
}
// Unsichtbare Knöpfe für VoiceOver, weil Ziehen dort nicht geht
const srMove = (ro, tid, i, n, name) => '<button class="sr" data-act="ro-move" data-ro="' + ro + '" data-tid="' + esc(tid || '') + '" data-i="' + i + '" data-d="-1"' + (i ? '' : ' disabled') + '>' + esc(name) + ' nach oben</button><button class="sr" data-act="ro-move" data-ro="' + ro + '" data-tid="' + esc(tid || '') + '" data-i="' + i + '" data-d="1"' + (i < n - 1 ? '' : ' disabled') + '>' + esc(name) + ' nach unten</button>';
const GRIP = '<span class="grip" aria-hidden="true">' + ICON.grip + '</span>';
function reorderList(kind, from, to, tid) {
  if (from === to || from < 0 || to < 0) return;
  const mv = (arr) => { if (to >= arr.length) return; const [x] = arr.splice(from, 1); arr.splice(to, 0, x); };
  if (kind === 'pre') { const t = trainingById(tid); if (!t) return; mv(ensureOverride(t).uebungen); save(); }
  else if (kind === 'order') { const a = A(); if (!a) return; const curId = curEx().id; mv(a.exercises); a.cur = a.exercises.findIndex((e) => e.id === curId); applyWarmups(a.exercises); save(); }
  else if (kind.startsWith('plan-')) { readPlanInputs(); mv(ui.draft.trainings[+kind.slice(5)].uebungen); ui.draftDirty = true; }
  render();
}
function trainingById(id) { return D.plan && D.plan.trainings.find((t) => t.id === id); }
function nextTraining() {
  if (!D.plan) return null;
  const ts = D.plan.trainings;
  if (D.settings.modus === 'wochentage') {
    const today = DAYS[new Date().getDay()];
    return ts.find((t) => t.wochentage.includes(today)) || null;
  }
  if (D.settings.naechstes && trainingById(D.settings.naechstes)) return trainingById(D.settings.naechstes);
  const last = [...D.sessions].reverse().find((s) => trainingById(s.trainingId));
  if (!last) return ts[0];
  const i = ts.findIndex((t) => t.id === last.trainingId);
  return ts[(i + 1) % ts.length];
}

/* ---------- Verlauf und Vorschläge ---------- */

function lastPerformance(name, beforeTs) {
  for (let i = D.sessions.length - 1; i >= 0; i--) {
    const s = D.sessions[i];
    if (beforeTs && s.start >= beforeTs) continue;
    const ex = s.exercises.find((e) => e.name === name && e.sets.some((x) => !x.warm));
    if (ex) return ex;
  }
  return null;
}
const roundTo = (v, step) => Math.round(v / step) * step;
function buildExercise(def) {
  const cfg = Object.assign({ art: 'gewicht', saetze: 3, wdhMin: 8, wdhMax: 12, startGewicht: 0, steigerung: 2.5, aufwaermsaetze: 0, pause: null, notiz: '' }, def);
  const last = lastPerformance(cfg.name);
  if (cfg.art === 'cardio') {
    // Cardio: ein Durchgang mit den Werten vom letzten Mal, sonst nur die geplante Dauer
    cfg.felder = cardioFelder(cfg);
    const p = last ? last.sets[last.sets.length - 1] : null, row = { warm: false, kg: 0, reps: 0, done: false, prev: p ? cardioText(p) : '–' };
    cfg.felder.forEach((k) => { row[k] = p && p[k] != null ? p[k] : k === 'min' ? cfg.dauer || 10 : CARDIO_START[k] != null ? CARDIO_START[k] : null; });
    return { id: uid(), name: cfg.name, art: 'cardio', cfg, hint: p ? 'Letztes Mal: ' + cardioText(p) : 'Erstes Mal: trag Zeit und Einstellung ein.', rows: [row] };
  }
  const lastWork = last ? last.sets.filter((s) => !s.warm) : [];
  const lastWarm = last ? last.sets.filter((s) => s.warm) : [];
  let kg = cfg.startGewicht, reps = [];
  let hint = 'Erstes Mal: ' + cfg.saetze + ' × ' + cfg.wdhMin + '–' + cfg.wdhMax + (cfg.art === 'gewicht' && kg ? ' bei ' + fmtKg(kg) + ' kg' : '');
  if (lastWork.length) {
    const lastKg = Math.max(...lastWork.map((s) => s.kg || 0));
    const allMax = lastWork.length >= cfg.saetze && lastWork.slice(0, cfg.saetze).every((s) => s.reps >= cfg.wdhMax && (s.kg || 0) >= lastKg);
    if (allMax && cfg.art === 'gewicht') {
      kg = lastKg + cfg.steigerung;
      reps = Array(cfg.saetze).fill(cfg.wdhMin);
      hint = 'Letztes Mal überall ' + cfg.wdhMax + ' geschafft: ' + fmtKg(kg) + ' kg, ' + cfg.wdhMin + '–' + cfg.wdhMax + ' Wdh.';
    } else {
      kg = lastKg;
      for (let i = 0; i < cfg.saetze; i++) {
        const prev = (lastWork[i] || lastWork[lastWork.length - 1]).reps;
        // Körpergewicht: einfach weiter steigern. Mit Gewicht: bis zur Obergrenze, danach kommt mehr Gewicht.
        reps.push(cfg.art === 'koerpergewicht' ? Math.max(cfg.wdhMin, prev + 1) : Math.min(cfg.wdhMax, Math.max(cfg.wdhMin, prev + (prev >= cfg.wdhMax ? 0 : 1))));
      }
      hint = cfg.art === 'koerpergewicht'
        ? 'Ziel: je eine Wdh. mehr als letztes Mal'
        : 'Ziel: ' + fmtKg(kg) + ' kg, eine Wdh. mehr in jedem Satz unter ' + cfg.wdhMax + '. Schaffst du überall ' + cfg.wdhMax + ', kommt nächstes Mal mehr Gewicht.';
    }
  } else {
    reps = Array(cfg.saetze).fill(cfg.wdhMin);
  }
  if (cfg.art === 'koerpergewicht') kg = 0;
  const rows = [];
  for (let i = 0; i < cfg.aufwaermsaetze; i++) {
    const f = cfg.aufwaermsaetze === 1 ? 0.5 : 0.4 + 0.3 * (i / (cfg.aufwaermsaetze - 1));
    const p = lastWarm[i];
    rows.push({ warm: true, kg: cfg.art === 'gewicht' ? roundTo(kg * f, 2.5) : 0, reps: i === 0 ? 10 : 6, done: false, prev: p ? prevText(p, cfg.art) : '–' });
  }
  for (let i = 0; i < cfg.saetze; i++) {
    const p = lastWork[i];
    rows.push({ warm: false, kg, reps: reps[i], done: false, prev: p ? prevText(p, cfg.art) : '–' });
  }
  return { id: uid(), name: cfg.name, art: cfg.art, cfg, hint, rows };
}
/* Aufwärmsätze automatisch: 1 pro Übung, 2 bei der ersten Übung jeder Muskelgruppe im Training */
const autoWarm = () => D.settings.autoWarm !== false;
function setWarm(ex, n) {
  const work = ex.rows.filter((r) => !r.warm), w0 = work[0] || { kg: 0, reps: ex.cfg.wdhMin };
  const fresh = buildExercise(Object.assign({}, ex.cfg, { aufwaermsaetze: n })).rows.filter((r) => r.warm);
  fresh.forEach((r, i) => {
    const f = n === 1 ? 0.5 : 0.4 + 0.3 * (i / (n - 1));
    if (ex.art === 'gewicht') r.kg = roundTo(w0.kg * f, 2.5);
    else { r.kg = 0; r.reps = Math.max(2, Math.round(w0.reps * (n === 1 ? 0.5 : i === 0 ? 0.4 : 0.6))); } // Körpergewicht: weniger Wiederholungen
  });
  ex.rows = fresh.concat(work);
}
// Geht die Übungen in ihrer Reihenfolge durch. Übungen mit erledigten Sätzen oder von Hand geänderten Aufwärmsätzen bleiben, wie sie sind.
function applyWarmups(exs) {
  if (!autoWarm()) return;
  const seen = new Set();
  exs.forEach((ex) => {
    if (isCardio(ex)) return; // Cardio hat keine Aufwärmsätze und zählt nicht als Muskelgruppe
    const g = groupOf(ex.name), n = seen.has(g) ? 1 : 2;
    seen.add(g);
    if (ex.warmManual || ex.rows.some((r) => r.done)) return;
    if (ex.rows.filter((r) => r.warm).length !== n || ex.warmAuto !== n) { setWarm(ex, n); ex.warmAuto = n; }
  });
}
/* ---------- Animationen: Strichfigur aus Gelenkwinkeln, zwei Endstellungen ---------- */
// Winkel in Grad, 0 = nach rechts, 90 = nach unten (Bildschirmkoordinaten). Die Figur schaut nach rechts.
const SEG = { shin: 40, thigh: 42, torso: 52, neck: 7, head: 9, upper: 30, fore: 28, foot: 12 };
function pose(p) {
  const R = Math.PI / 180, pt = (o, a, l) => [o[0] + Math.cos(a * R) * l, o[1] + Math.sin(a * R) * l];
  let hip, knee, ankle;
  if (p.root === 'ankle') { ankle = [p.x, p.y]; knee = pt(ankle, p.shin, SEG.shin); hip = pt(knee, p.thigh, SEG.thigh); }
  else { hip = [p.x, p.y]; knee = pt(hip, p.thigh, SEG.thigh); ankle = pt(knee, p.shin, SEG.shin); }
  const sh = pt(hip, p.torso, SEG.torso), nk = pt(sh, p.neck, SEG.neck), head = pt(nk, p.neck, SEG.head);
  const el = pt(sh, p.upper, SEG.upper), hand = pt(el, p.fore, SEG.fore);
  return { hip, knee, ankle, toe: pt(ankle, p.foot || 0, SEG.foot), sh, nk, head, el, hand };
}
const L = (a, b) => 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
const ANIM = {
  'Latzug': {
    view: '0 -26 200 186',
    a: { root: 'hip', x: 86, y: 106, thigh: 0, shin: 95, foot: 0, torso: -96, neck: -92, upper: -82, fore: -84 },
    b: { root: 'hip', x: 86, y: 106, thigh: 0, shin: 95, foot: 0, torso: -110, neck: -98, upper: 100, fore: -60 },
    // Die Ellbogen laufen seitlich in einem Bogen nach unten. Von der Seite sieht man das als Weg senkrecht durch die Schulter,
    // in der Mitte verkürzt; die Stange fährt gerade nach unten zur oberen Brust.
    arms: (J, t) => {
      const S = J.sh, ang = Math.PI * 0.92 * t;
      const el = [S[0] + 4 - 9 * t, S[1] - 30 * Math.cos(ang)];
      const hand = [S[0] + 11 - 1 * t, S[1] - 58 + 66 * t];
      return { el, hand };
    },
    // Gerät: Säule mit Gewichtsblock, Zug über eine Rolle zur Stange, Sitz und Knie-Polster
    gear: (J, t) => {
      const lift = t * 18, pul = [93, -16];
      return '<g class="gear">' +
        '<path d="M172 152V-20H88" class="frame"/><circle cx="93" cy="-16" r="5" class="wheel"/>' +
        '<path d="' + L(pul, J.hand) + 'M172 -20V' + (96 - lift).toFixed(1) + '" class="cable"/>' +
        '<rect x="161" y="' + (96 - lift).toFixed(1) + '" width="22" height="30" rx="3" class="stack"/>' +
        '<rect x="62" y="110" width="44" height="8" rx="3" class="pad"/><path d="M84 118V152" class="frame"/>' +
        '<rect x="110" y="90" width="26" height="9" rx="4" class="pad"/><path d="M123 99V152" class="frame thin"/>' +
        '</g><path d="M' + (J.hand[0] - 22).toFixed(1) + ' ' + (J.hand[1] + 7).toFixed(1) + 'L' + (J.hand[0] - 15).toFixed(1) + ' ' + (J.hand[1] + 1).toFixed(1) + 'H' + (J.hand[0] + 15).toFixed(1) + 'L' + (J.hand[0] + 22).toFixed(1) + ' ' + (J.hand[1] + 7).toFixed(1) + '" class="bar"/>';
    },
    phases: ['Ziehen', 'Kurz halten', 'Langsam zurück', 'Arme lang'],
    cues: ['Oberschenkel fest unter das Polster, Oberkörper leicht nach hinten lehnen.', 'Stange etwas breiter als schulterbreit greifen.',
      'Brust raus, Schultern nach unten ziehen und die Stange zur oberen Brust führen.', 'Langsam zurück, bis die Arme fast gestreckt sind.']
  }
};
const hasAnim = (name) => !!ANIM[name];
function animFrame(A, t, ghost) {
  const lerp = (k) => (typeof A.a[k] === 'number' ? A.a[k] + (A.b[k] - A.a[k]) * t : A.a[k]);
  const p = {}; Object.keys(A.a).forEach((k) => { p[k] = lerp(k); });
  const J = pose(p);
  if (A.arms) Object.assign(J, A.arms(J, t));
  const body = '<path d="' + L(J.hip, J.knee) + L(J.knee, J.ankle) + L(J.ankle, J.toe) + '" class="limb"/>' +
    '<path d="' + L(J.hip, J.sh) + L(J.sh, J.nk) + '" class="torso"/><circle cx="' + J.head[0].toFixed(1) + '" cy="' + J.head[1].toFixed(1) + '" r="' + SEG.head + '" class="head"/>' +
    '<path d="' + L(J.sh, J.el) + L(J.el, J.hand) + '" class="limb arm"/>';
  return ghost ? '<g class="ghost">' + body + '</g>' : '<line x1="0" y1="152" x2="200" y2="152" class="ground"/>' + A.gear(J, t) + body;
}
const animSvg = (name, cls) => '<svg class="anim ' + (cls || '') + '" viewBox="' + ANIM[name].view + '" data-anim="' + esc(name) + '" role="img" aria-label="Animation: ' + esc(name) + '"></svg>';
// Ein gemeinsamer Takt für alle sichtbaren Animationen: ziehen 1,1 s, halten, langsam zurück 1,5 s, halten
const animPhase = (ms) => { const c = ms % 3400; return c < 1100 ? 0 : c < 1500 ? 1 : c < 3000 ? 2 : 3; };
function animT(ms) {
  const c = ms % 3400, e = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  return c < 1100 ? e(c / 1100) : c < 1500 ? 1 : c < 3000 ? 1 - e((c - 1500) / 1500) : 0;
}
let animOn = false;
function animLoop(ms) {
  const els = document.querySelectorAll('svg[data-anim]');
  if (!els.length) { animOn = false; return; }
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  els.forEach((el) => { const A = ANIM[el.dataset.anim]; if (A) el.innerHTML = still ? animFrame(A, 0, true) + animFrame(A, 1) : animFrame(A, animT(ms)); });
  const cap = document.querySelector('[data-anim-cap]');
  if (cap && !still) { const A = ANIM[cap.dataset.animCap], txt = A && A.phases ? A.phases[animPhase(ms)] : ''; if (cap.textContent !== txt) cap.textContent = txt; }
  if (still) { animOn = false; return; }
  requestAnimationFrame(animLoop);
}
function startAnims() { if (!animOn && document.querySelector('svg[data-anim]')) { animOn = true; requestAnimationFrame(animLoop); } }

function prevText(s, art) { return art === 'cardio' ? cardioText(s) : art === 'koerpergewicht' ? s.reps + ' Wdh.' : fmtKg(s.kg) + ' × ' + s.reps; }

/* ---------- Training ---------- */

const ui = { tab: 'training', sheet: null, analyseEx: null, finishing: false, saved: false, stars: 0, newRow: null, pendingCheckin: null };

function startTraining(t, schlaf, energie, tag) {
  D.active = {
    id: uid(), trainingId: t.id, trainingName: t.name, start: Date.now(), schlaf, energie, tag,
    exercises: previewList(t).map(buildExercise), cur: 0, timer: null
  };
  applyWarmups(D.active.exercises);
  D.settings.naechstes = null;
  D.settings.vorschau = null;
  save();
  ui.finishing = false; ui.saved = false; ui.stars = 0; ui.sessNote = '';
  unlockAudio();
  requestWakeLock();
}
const A = () => D.active;
const curEx = () => A().exercises[A().cur];
const curRowIndex = (ex) => ex.rows.findIndex((r) => !r.done);
const exDone = (ex) => ex.rows.length > 0 && ex.rows.every((r) => r.done);
function pauseFor(ex) { return D.settings.pauseUebung[ex.name] || ex.cfg.pause || D.settings.pauseSek || 120; }

function completeSet() {
  const ex = curEx();
  const i = curRowIndex(ex);
  if (i < 0) return;
  const r = ex.rows[i];
  if (ex.art === 'gewicht' && !(r.kg >= 0)) r.kg = 0;
  r.done = true; r.t = Date.now();
  ui.newRow = ex.id + ':' + i;
  if (curRowIndex(ex) >= 0 && !isCardio(ex)) {
    const sec = pauseFor(ex);
    A().timer = { endAt: Date.now() + sec * 1000, total: sec, rang: false };
  } else {
    A().timer = null;
  }
  save();
}
function undoSet(i) {
  const ex = curEx();
  ex.rows[i].done = false;
  save();
}
function nextExercise() {
  const ex = A().exercises;
  let n = ex.findIndex((e, i) => i > A().cur && !exDone(e));
  if (n < 0) n = ex.findIndex((e) => !exDone(e));
  if (n < 0) { ui.finishing = true; return; }
  A().cur = n; A().timer = null; save();
}
function sessionTotals(exercises) {
  let vol = 0, sets = 0;
  exercises.forEach((e) => e.rows.forEach((r) => { if (r.done && !r.warm && !isCardio(e)) { sets++; if (e.art === 'gewicht') vol += r.kg * r.reps; } }));
  return { vol, sets };
}
function finishSession() {
  const a = A();
  const exercises = a.exercises
    .map((e) => Object.assign({ name: e.name, art: e.art, sets: e.rows.filter((r) => r.done).map((r) => (isCardio(e) ? cardioPick(r) : { kg: e.art === 'gewicht' ? r.kg : 0, reps: r.reps, warm: !!r.warm })) }, e.deloaded ? { deload: true } : {}))
    .filter((e) => e.sets.length);
  const s = { id: a.id, trainingId: a.trainingId, trainingName: a.trainingName, start: a.start, end: a.endAt || Date.now(), schlaf: a.schlaf, energie: a.energie, tag: a.tag != null ? a.tag : null, sterne: ui.stars || null, notiz: (ui.sessNote || '').trim() || null, exercises };
  const prs = findPRs(s);
  D.sessions.push(s);
  D.active = null;
  save();
  releaseWakeLock();
  return prs;
}
function findPRs(s) {
  const out = [];
  s.exercises.forEach((e) => {
    const work = e.sets.filter((x) => !x.warm);
    if (!work.length) return;
    let bestBefore = 0, best = 0;
    const metric = (x) => (e.art === 'gewicht' ? e1rm(x.kg, x.reps) : x.reps);
    D.sessions.forEach((o) => o.exercises.forEach((oe) => { if (oe.name === e.name) oe.sets.forEach((x) => { if (!x.warm) bestBefore = Math.max(bestBefore, metric(x)); }); }));
    work.forEach((x) => { best = Math.max(best, metric(x)); });
    if (bestBefore > 0 && best > bestBefore) out.push(e.name);
  });
  return out;
}

/* ---------- Ton und Bildschirm ---------- */

let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const b = audioCtx.createBuffer(1, 1, 22050), s = audioCtx.createBufferSource();
    s.buffer = b; s.connect(audioCtx.destination); s.start(0);
  } catch (e) { /* kein Ton verfügbar */ }
}
function ring() {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if (!D.settings.ton || !audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    [0, 0.28, 0.56].forEach((d, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0 + d); o.stop(t0 + d + 0.25);
    });
  } catch (e) { /* ignorieren */ }
}
let wakeLock = null;
async function requestWakeLock() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { wakeLock = null; }
}
function releaseWakeLock() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* egal */ } wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (D.active) requestWakeLock(); tick(); }
});

/* ---------- Sicherung ---------- */

async function shareFile(name, text, title) {
  const blob = new Blob([text], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Der Plan im selben Format, das „Plan importieren“ liest
function planForExport() {
  const P = D.plan;
  return {
    name: P.name, modus: D.settings.modus, pauseSekunden: D.settings.pauseSek,
    trainings: P.trainings.map((t) => ({
      id: t.id, name: t.name, wochentage: t.wochentage || [],
      uebungen: t.uebungen.map((u) => {
        const o = { name: u.name, art: u.art };
        if (u.art === 'cardio') Object.assign(o, { felder: u.felder || ['min'], dauer: u.dauer || 10 });
        else Object.assign(o, { saetze: u.saetze, wdhMin: u.wdhMin, wdhMax: u.wdhMax, aufwaermsaetze: u.aufwaermsaetze || 0 }, u.art === 'gewicht' ? { startGewicht: u.startGewicht || 0, steigerung: u.steigerung || 2.5 } : {});
        if (u.pause) o.pause = u.pause;
        if (u.notiz) o.notiz = u.notiz;
        const g = u.gruppe || groupOf(u.name); if (g && g !== 'Sonstiges') o.gruppe = g;
        return o;
      })
    }))
  };
}
async function exportPlan() {
  if (!D.plan) return;
  const safe = D.plan.name.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'Plan';
  try { await shareFile('Trainingsplan ' + safe + '.json', JSON.stringify(planForExport(), null, 2), 'Trainingsplan'); toast('Plan exportiert'); }
  catch (e) { toast(e && e.name === 'AbortError' ? 'Export abgebrochen' : 'Export nicht möglich'); }
}
async function exportBackup() {
  const payload = { app: 'trainingsbuch', format: 1, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data: D };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  const file = new File([blob], BACKUP_NAME, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Trainingsbuch-Sicherung' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = BACKUP_NAME;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    D.lastBackup = Date.now(); save(); render();
    toast('Sicherung erstellt');
  } catch (e) {
    if (e && e.name === 'AbortError') toast('Sicherung abgebrochen');
    else toast('Sicherung nicht möglich');
  }
}
function readFile(input) {
  return new Promise((res, rej) => {
    const f = input.files && input.files[0];
    if (!f) return rej(new Error('Keine Datei gewählt.'));
    const r = new FileReader();
    r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Datei nicht lesbar.'));
    r.readAsText(f);
  });
}
async function importBackup(input) {
  try {
    const j = JSON.parse(await readFile(input));
    if (!j || j.app !== 'trainingsbuch' || !j.data) throw new Error('Das ist keine Sicherung dieser App.');
    const n = (j.data.sessions || []).length;
    input.value = '';
    if (!(await ask('Sicherung vom ' + new Date(j.exportedAt).toLocaleString('de-DE') + ' mit ' + n + ' Trainings einspielen? Deine jetzigen Daten werden ersetzt.', 'Einspielen', { danger: true }))) return;
    D = Object.assign(emptyData(), j.data);
    D.settings = Object.assign(emptyData().settings, D.settings || {});
    save(); ui.sheet = null; render(); toast('Sicherung eingespielt');
  } catch (e) { info(e instanceof SyntaxError ? 'Die Datei ist keine gültige Sicherung.' : (e.message || 'Sicherung nicht lesbar.')); }
  input.value = '';
}
async function importPlan(input) {
  try {
    const plan = normalizePlan(JSON.parse(await readFile(input)));
    const n = plan.trainings.reduce((a, t) => a + t.uebungen.length, 0);
    input.value = '';
    if (!(await ask('Plan „' + plan.name + '“ mit ' + plan.trainings.length + ' Trainings und ' + n + ' Übungen übernehmen? Deine bisherigen Trainings bleiben erhalten.', 'Übernehmen'))) return;
    applyPlan(plan); render(); toast('Plan übernommen');
  } catch (e) { info('Plan nicht lesbar: ' + (e instanceof SyntaxError ? 'Die Datei ist kein gültiges JSON.' : e.message)); }
  input.value = '';
}
async function loadSamplePlan() {
  try {
    const r = await fetch('beispielplan.json', { cache: 'no-cache' });
    applyPlan(normalizePlan(await r.json()));
    render(); toast('Beispielplan geladen');
  } catch (e) { info('Beispielplan konnte nicht geladen werden.'); }
}

/* ---------- Beispieldaten ---------- */

// Erzeugt rund 10 Wochen Trainings und Gewichtswerte, markiert mit demo: true, damit sie sich wieder entfernen lassen.
function makeDemo() {
  let seed = 20261217;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const plan = D.plan, sessions = [], weights = [], done = {};
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const startDay = new Date(now.getTime() - 70 * 864e5);
  let ti = 0;
  for (let day = 0; day < 70; day += pick(2, 3)) {
    const t = plan.trainings[ti++ % plan.trainings.length];
    const date = new Date(startDay.getTime() + day * 864e5);
    if (rnd() < 0.3) date.setHours(pick(7, 9), pick(0, 59), 0, 0); else date.setHours(pick(17, 19), pick(0, 59), 0, 0);
    const schlaf = pick(2, 5), energie = Math.max(1, Math.min(5, schlaf + pick(-1, 1)));
    const tag = Math.max(1, Math.min(5, 6 - energie + pick(-1, 1)));
    const exercises = t.uebungen.map((u) => {
      const k = done[u.name] = (done[u.name] || 0) + 1;
      const kg = u.art === 'gewicht' ? (u.startGewicht || 20) + u.steigerung * Math.floor((k - 1) / 3) : 0;
      const sets = [];
      for (let w = 0; w < u.aufwaermsaetze; w++) sets.push({ kg: u.art === 'gewicht' ? roundTo(kg * 0.5, 2.5) : 0, reps: 10, warm: true });
      for (let s = 0; s < u.saetze; s++) {
        const reps = Math.max(u.wdhMin - 1, Math.min(u.wdhMax, u.wdhMin + ((k - 1) % 3) + pick(-1, 1) - s + (energie >= 4 ? 1 : 0)));
        sets.push({ kg, reps: u.art === 'koerpergewicht' ? reps + Math.floor(k / 4) : reps, warm: false });
      }
      return { name: u.name, art: u.art, sets };
    });
    const dauer = (48 + pick(0, 22)) * 60000;
    const sterne = Math.max(1, Math.min(5, Math.round((schlaf + energie) / 2 + (rnd() - 0.5))));
    sessions.push({ id: 'demo-' + day, demo: true, trainingId: t.id, trainingName: t.name, start: date.getTime(), end: date.getTime() + dauer, schlaf, energie, tag, sterne, exercises });
  }
  for (let d = 69; d >= 0; d--) {
    if (rnd() < 0.12) continue;
    const date = new Date(now.getTime() - d * 864e5);
    weights.push({ date: dayKey(date), kg: Math.round((80.2 + d * 0.035 + (rnd() - 0.5) * 1.2) * 10) / 10, demo: true });
  }
  return { sessions, weights };
}
const hasDemo = () => D.sessions.some((s) => s.demo) || D.weights.some((w) => w.demo);
const hasOwnData = () => !!D.active || D.sessions.some((s) => !s.demo) || D.weights.some((w) => !w.demo);
// Schutz: Beispieldaten und eigene Daten werden nie gemischt
function blockedByDemo() { if (!hasDemo()) return false; info('Solange Beispieldaten geladen sind, kannst du nichts Eigenes eintragen. Entferne sie zuerst, auf der Startseite oder in den Einstellungen.'); return true; }
async function loadDemo() {
  if (hasOwnData()) { info('Du hast schon eigene Trainings oder Gewichtswerte. Damit nichts vermischt wird, lassen sich Beispieldaten nur in eine leere App laden.'); return; }
  if (!D.plan) {
    try { const r = await fetch('beispielplan.json', { cache: 'no-cache' }); applyPlan(normalizePlan(await r.json())); } catch (e) { info('Ohne Plan gibt es keine Beispieldaten.'); return; }
  }
  removeDemo(true);
  const demo = makeDemo();
  const realDays = new Set(D.weights.map((w) => w.date));
  D.sessions = D.sessions.concat(demo.sessions).sort((a, b) => a.start - b.start);
  D.weights = D.weights.concat(demo.weights.filter((w) => !realDays.has(w.date))).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!D.settings.zielGewicht) { D.settings.zielGewicht = 79; D.settings.demoZiel = true; }
  D.settings.naechstes = null;
  save(); render(); toast('Beispieldaten geladen');
}
function removeDemo(silent) {
  D.sessions = D.sessions.filter((s) => !s.demo);
  D.weights = D.weights.filter((w) => !w.demo);
  if (D.settings.demoZiel) { D.settings.zielGewicht = null; D.settings.demoZiel = false; }
  save();
  if (!silent) { render(); toast('Beispieldaten entfernt'); }
}
const demoButton = () => hasOwnData()
  ? '<button class="btn soft" style="width:100%" disabled>Beispieldaten laden</button><div class="sub">Nicht möglich, weil schon eigene Daten da sind.</div>'
  : '<button class="btn soft press" style="width:100%" data-act="demo-load">Beispieldaten laden</button>';

/* ---------- Darstellung ---------- */

function render() {
  const app = $('#app');
  let html = '';
  if (ui.tab === 'training') html = D.active || ui.saved ? (ui.finishing || ui.saved ? viewFinish() : viewWorkout()) : viewHome();
  else if (ui.tab === 'tagebuch') html = viewTagebuch();
  else if (ui.tab === 'analyse') html = viewAnalyse();
  else if (ui.tab === 'einstellungen') html = '<div class="screen">' + viewSettings(() => '<h1 class="large-title">Einstellungen</h1>') + '</div>';
  else html = viewGewicht();
  // Ein Sheet fährt nur beim Öffnen hoch. Wird es nur neu gezeichnet, bleibt es stehen und behält seine Scrollposition.
  const oldSheet = app.querySelector('.sheet');
  const scroll = oldSheet ? oldSheet.scrollTop : 0;
  const enter = !!ui.sheet && ui.sheet.type !== ui.shownSheet;
  const pageY = window.scrollY;
  app.style.minHeight = app.offsetHeight + 'px';   // hält die Höhe, damit die Seite beim Neuzeichnen nicht springt
  app.innerHTML = html + viewTabbar() + viewSheet(enter);
  app.style.minHeight = '';
  if (Math.abs(window.scrollY - pageY) > 1) window.scrollTo(0, pageY);
  const newSheet = app.querySelector('.sheet');
  if (newSheet && !enter) newSheet.scrollTop = scroll;
  ui.shownSheet = ui.sheet ? ui.sheet.type : null;
  ui.newRow = null;
  tick();
  startAnims();
}

function viewTabbar() {
  const t = (id, label, icon) => '<button class="tab press" data-act="tab" data-id="' + id + '"' + (ui.tab === id ? ' aria-current="page"' : '') + '>' + icon + label + '</button>';
  return '<nav class="tabbar" aria-label="Bereiche"><div class="tabbar-in">' + t('training', 'Training', ICON.dumbbell) + t('tagebuch', 'Tagebuch', ICON.book) + t('analyse', 'Analyse', ICON.chart) + t('gewicht', 'Gewicht', ICON.scale) + t('einstellungen', 'Einstellungen', ICON.gear) + '</div></nav>';
}

/* ---------- Tagebuch ---------- */

const fmtTime = (ts) => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
function sessionRow(s) {
  const tot = s.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.warm).reduce((b, x) => b + x.kg * x.reps, 0), 0);
  return '<button class="list-row row-btn press" data-act="open-session" data-id="' + esc(s.id) + '"><div class="grow"><div>' + esc(s.trainingId) + ' · ' + esc(s.trainingName) + (s.demo ? ' <span class="sub">· Beispiel</span>' : '') + (s.notiz ? ' <span class="sub">· Notiz</span>' : '') + '</div>' +
    '<div class="sub num">' + esc(fmtDate(s.start)) + ', ' + fmtTime(s.start) + ' · ' + fmtMin((s.end - s.start) / 1000) + '</div></div>' +
    '<div class="sub num" style="text-align:right;white-space:nowrap"><div>' + (tot ? fmtInt(tot) + ' kg' : '') + '</div><div' + (s.sterne ? ' aria-label="' + s.sterne + ' von 5 Sternen"' : '') + '>' + (s.sterne ? '★ ' + s.sterne : '') + '</div></div><span class="chev" aria-hidden="true">›</span></button>';
}
function viewTagebuch() {
  let h = '<div class="screen"><div class="section-head" style="padding:0;align-items:center"><h1 class="large-title">Tagebuch</h1>' + (hasDemo() ? '' : '<button class="btn soft press" style="height:36px;padding:0 14px" data-act="se-new">+ Nachtragen</button>') + '</div>';
  if (!D.sessions.length) return h + '<div class="card pad"><div class="headline">Noch keine Trainings</div><div class="sub">Jedes Training, das du speicherst, landet hier mit allen Sätzen. Ein vergessenes Training kannst du oben nachtragen.</div></div></div>';
  const byMonth = new Map();
  [...D.sessions].reverse().forEach((s) => {
    const k = new Date(s.start).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k).push(s);
  });
  byMonth.forEach((list, month) => {
    h += '<div class="section-head"><span class="caps">' + esc(month) + '</span><span class="sub num">' + list.length + (list.length === 1 ? ' Training' : ' Trainings') + '</span></div><div class="card">' + list.map(sessionRow).join('') + '</div>';
  });
  return h + '</div>';
}
function viewSessionSheet(head, id) {
  const si = D.sessions.findIndex((x) => x.id === id), s = D.sessions[si];
  if (!s) return head('Training') + '<div class="card pad sub">Dieses Training gibt es nicht mehr.</div>';
  const best = {}; // Bestwerte aller früheren Trainings, um Rekorde zu markieren
  D.sessions.slice(0, si).forEach((o) => o.exercises.forEach((e) => e.sets.forEach((x) => { if (!x.warm) best[e.name] = Math.max(best[e.name] || 0, e.art === 'gewicht' ? e1rm(x.kg, x.reps) : x.reps); })));
  let vol = 0, sets = 0;
  s.exercises.forEach((e) => e.sets.forEach((x) => { if (!x.warm) { sets++; vol += x.kg * x.reps; } }));
  const zeit = tageszeitOf(s.start);
  let b = head(s.trainingId + ' · ' + s.trainingName);
  b += '<div class="sub num" style="margin-top:-6px">' + esc(new Date(s.start).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ', ' + fmtTime(s.start) + '–' + fmtTime(s.end) + ' · ' + zeit.label + (s.demo ? ' · Beispiel' : '') + '</div>';
  b += '<div class="card stats num"><div><div class="k">Dauer</div><div class="v">' + fmtMin((s.end - s.start) / 1000) + '</div></div><div><div class="k">Volumen</div><div class="v">' + fmtInt(vol) + ' kg</div></div><div><div class="k">Sätze</div><div class="v">' + sets + '</div></div></div>';
  const lvl = (v) => (v ? v + ' von 5' : '–');
  b += '<div class="card"><div class="list-row"><div class="grow">Bewertung</div><div style="color:#B07A00;letter-spacing:2px" aria-label="' + (s.sterne || 0) + ' von 5 Sternen">' + (s.sterne ? '★'.repeat(s.sterne) + '<span style="color:#C7C7CC">' + '★'.repeat(5 - s.sterne) + '</span>' : '–') + '</div></div><div class="list-row"><div class="grow">Schlaf</div><div class="num">' + lvl(s.schlaf) + '</div></div><div class="list-row"><div class="grow">Energie vorher</div><div class="num">' + lvl(s.energie) + '</div></div><div class="list-row"><div class="grow">Anstrengung des Tages</div><div class="num">' + lvl(s.tag) + '</div></div></div>';
  if (s.notiz) b += '<div class="card pad"><div class="caps" style="margin-bottom:6px">Notiz</div><div style="white-space:pre-wrap">' + esc(s.notiz) + '</div></div>';
  s.exercises.forEach((e) => {
    if (isCardio(e)) { b += '<div class="card sets"><div style="padding:12px 12px 4px"><div class="headline">' + esc(e.name) + '</div></div>' + e.sets.map((x, i) => '<div class="tr cd num"><div class="lbl">' + (i + 1) + '</div><div class="val" style="text-align:left">' + esc(cardioText(x)) + '</div><div></div></div>').join('') + '</div>'; return; }
    const bw = e.art === 'koerpergewicht';
    const work = e.sets.filter((x) => !x.warm);
    const top = work.length ? Math.max(...work.map((x) => (bw ? x.reps : e1rm(x.kg, x.reps)))) : 0;
    const pr = best[e.name] > 0 && top > best[e.name];
    let n = 0;
    const rows = e.sets.map((x) => '<div class="tr' + (bw ? ' bw' : '') + ' num"><div class="lbl' + (x.warm ? ' w' : '') + '">' + (x.warm ? 'W' : ++n) + '</div><div class="prev">' + (!x.warm && !bw && x.reps ? '1RM ' + fmtKg(Math.round(e1rm(x.kg, x.reps) * 10) / 10) : '') + '</div><div class="val">' + (bw ? '' : fmtKg(x.kg)) + '</div><div class="val">' + x.reps + '</div><div></div></div>').join('');
    b += '<div class="card sets"><div style="padding:12px 12px 4px;display:flex;align-items:baseline;gap:8px"><div class="headline" style="flex:1">' + esc(e.name) + '</div>' + (pr ? '<span class="badge">Rekord</span>' : '') + '</div>' +
      '<div class="tr th' + (bw ? ' bw' : '') + '"><div class="caps">Satz</div><div></div><div class="caps">' + (bw ? '' : 'kg') + '</div><div class="caps">Wdh.</div><div></div></div>' + rows + '</div>';
  });
  if (!s.demo) b += '<button class="btn press" style="width:100%" data-act="se-edit" data-id="' + esc(s.id) + '">Training bearbeiten</button>';
  if (!s.demo) b += '<button class="btn press danger" style="width:100%" data-act="del-session" data-id="' + esc(s.id) + '">Training löschen</button>';
  return b;
}

/* ---------- Training bearbeiten oder nachtragen ---------- */

function seDraftFrom(s) {
  return { trainingId: s.trainingId, trainingName: s.trainingName, date: dayKey(s.start), time: fmtTime(s.start), dur: Math.max(1, Math.round((s.end - s.start) / 60000)),
    sterne: s.sterne || null, schlaf: s.schlaf ?? null, energie: s.energie ?? null, tag: s.tag ?? null, notiz: s.notiz || '',
    exercises: JSON.parse(JSON.stringify(s.exercises)) };
}
const seSets = (def) => buildExercise(def).rows.map((r) => (def.art === 'cardio' ? cardioPick(r) : { kg: r.kg, reps: r.reps, warm: !!r.warm }));
function seNewDraft(t) {
  const now = new Date(Date.now() - 3600e3);
  return { trainingId: t ? t.id : 'F', trainingName: t ? t.name : 'Freies Training', date: dayKey(now), time: fmtTime(now), dur: 60,
    sterne: null, schlaf: null, energie: null, tag: null, notiz: '',
    exercises: t ? (() => { const exs = t.uebungen.map(buildExercise); applyWarmups(exs); return exs.map((e) => Object.assign({ name: e.name, art: e.art, sets: e.rows.map((r) => (isCardio(e) ? cardioPick(r) : { kg: r.kg, reps: r.reps, warm: !!r.warm })) }, isCardio(e) ? { felder: cardioFelder(e.cfg) } : {})); })() : [] };
}
function readSE() {
  const d = ui.se && ui.se.draft; if (!d) return;
  const set = (k, v) => { if (v != null && d[k] !== v) { d[k] = v; ui.se.dirty = true; } };
  const val = (id) => { const el = $('#' + id); return el ? el.value : null; };
  set('date', val('se-date')); set('time', val('se-time')); set('notiz', val('se-note'));
  const dur = val('se-dur'); if (dur != null) set('dur', parseInt(dur, 10) || 0);
  document.querySelectorAll('[data-se]').forEach((el) => {
    const x = d.exercises[+el.dataset.e] && d.exercises[+el.dataset.e].sets[+el.dataset.s]; if (!x) return;
    const v = el.dataset.se === 'reps' ? parseInt(el.value, 10) : parseNum(el.value);
    const nv = v == null || !isFinite(v) ? null : Math.max(0, v);
    if (x[el.dataset.se] !== nv) { x[el.dataset.se] = nv; ui.se.dirty = true; }
  });
}
function viewSessionEdit() {
  const d = ui.se.draft;
  let b = '<div class="grab"></div><div class="sheet-head"><button class="btn link press" style="padding:0" data-act="se-cancel">Abbrechen</button><h2 class="headline">' + (ui.se.id ? 'Bearbeiten' : 'Nachtragen') + '</h2><button class="btn link press" style="padding:0" data-act="se-save">Speichern</button></div>';
  b += '<div class="headline" style="padding:0 4px">' + esc(d.trainingId) + ' · ' + esc(d.trainingName) + '</div>';
  b += '<div class="card"><label class="list-row"><span class="grow">Datum</span><input id="se-date" type="date" class="field small" style="width:160px" max="' + dayKey(Date.now()) + '" value="' + esc(d.date) + '"></label>' +
    '<label class="list-row"><span class="grow">Beginn</span><input id="se-time" type="time" class="field small" style="width:132px" value="' + esc(d.time) + '"></label>' +
    '<label class="list-row"><span class="grow">Dauer (Minuten)</span><input id="se-dur" class="field small num" inputmode="numeric" value="' + esc(d.dur) + '"></label></div>';
  const sc = (key, label) => '<div class="headline" style="padding:0 4px">' + label + '</div><div class="scale" role="group" aria-label="' + label + '">' + [1, 2, 3, 4, 5].map((n) => '<button class="press" data-act="se-lvl" data-k="' + key + '" data-n="' + n + '" aria-pressed="' + (d[key] === n) + '">' + n + '</button>').join('') + '</div>';
  b += sc('sterne', 'Bewertung (Sterne)') + sc('schlaf', 'Schlaf') + sc('energie', 'Energie vorher') + sc('tag', 'Anstrengung des Tages');
  b += '<div class="sub" style="padding:0 4px">Nochmal auf die gewählte Zahl tippen entfernt die Angabe.</div>';
  b += '<textarea id="se-note" class="field" style="min-height:80px" placeholder="Notiz zum Training" aria-label="Notiz zum Training">' + esc(d.notiz) + '</textarea>';
  d.exercises.forEach((e, ei) => {
    if (isCardio(e)) {
      const fe = cardioFelder(e);
      b += '<div class="card sets"><div style="padding:12px 12px 4px;display:flex;align-items:center;gap:8px"><div class="headline" style="flex:1">' + esc(e.name) + '</div><button class="btn link press danger" style="height:32px;padding:0" data-act="se-del-ex" data-e="' + ei + '">Entfernen</button></div>' +
        e.sets.map((x, si) => '<div style="padding:6px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-top:0.5px solid var(--line)">' + fe.map((k) => '<label class="sub" style="display:flex;flex-direction:column;gap:2px">' + CARDIO_FELDER[k].label + '<input class="se-in" style="max-width:76px" inputmode="' + CARDIO_FELDER[k].mode + '" data-se="' + k + '" data-e="' + ei + '" data-s="' + si + '" value="' + (x[k] != null ? fmtKg(x[k]) : '') + '"></label>').join('') + '<button class="se-x press" style="margin-left:auto" data-act="se-del-set" data-e="' + ei + '" data-s="' + si + '" aria-label="Durchgang ' + (si + 1) + ' entfernen">✕</button></div>').join('') +
        '<button class="add-set press" data-act="se-add-set" data-e="' + ei + '">+ Durchgang</button></div>';
      return;
    }
    const bw = e.art === 'koerpergewicht'; let n = 0;
    b += '<div class="card sets"><div style="padding:12px 12px 4px;display:flex;align-items:center;gap:8px"><div class="headline" style="flex:1">' + esc(e.name) + '</div><button class="btn link press danger" style="height:32px;padding:0" data-act="se-del-ex" data-e="' + ei + '">Entfernen</button></div>' +
      '<div class="tr th"><div class="caps">Satz</div><div></div><div class="caps">' + (bw ? '' : 'kg') + '</div><div class="caps">Wdh.</div><div></div></div>' +
      e.sets.map((x, si) => '<div class="tr num"><div class="lbl' + (x.warm ? ' w' : '') + '">' + (x.warm ? 'W' : ++n) + '</div><div></div><div>' + (bw ? '' : '<input class="se-in" inputmode="decimal" data-se="kg" data-e="' + ei + '" data-s="' + si + '" value="' + (x.kg != null ? fmtKg(x.kg) : '') + '" aria-label="' + esc(e.name) + ', Satz ' + (si + 1) + ', kg">') + '</div><div><input class="se-in" inputmode="numeric" data-se="reps" data-e="' + ei + '" data-s="' + si + '" value="' + (x.reps != null ? x.reps : '') + '" aria-label="' + esc(e.name) + ', Satz ' + (si + 1) + ', Wiederholungen"></div><div><button class="se-x press" data-act="se-del-set" data-e="' + ei + '" data-s="' + si + '" aria-label="Satz ' + (si + 1) + ' entfernen">✕</button></div></div>').join('') +
      '<button class="add-set press" data-act="se-add-set" data-e="' + ei + '">+ Satz</button></div>';
  });
  b += '<button class="btn press" style="width:100%" data-act="se-add-ex">+ Übung hinzufügen</button>';
  return b;
}
function saveSE() {
  readSE();
  const d = ui.se.draft;
  const start = new Date(d.date + 'T' + (d.time || '00:00')).getTime();
  if (!isFinite(start)) { info('Bitte prüfe Datum und Beginn.'); return; }
  if (start > Date.now() + 60e3) { info('Ein Training in der Zukunft lässt sich nicht nachtragen.'); return; }
  if (!(d.dur >= 1 && d.dur <= 600)) { info('Bitte gib eine Dauer zwischen 1 und 600 Minuten an.'); return; }
  const exercises = d.exercises.map((e) => Object.assign({}, e, { sets: isCardio(e) ? e.sets.filter((x) => CARDIO_KEYS.some((k) => x[k] > 0)).map(cardioPick) : e.sets.filter((x) => x.reps >= 1).map((x) => ({ kg: e.art === 'gewicht' ? x.kg || 0 : 0, reps: x.reps, warm: !!x.warm })) })).filter((e) => e.sets.length);
  if (!exercises.length) { info('Trag mindestens einen Satz mit Wiederholungen oder einen Durchgang mit Zeit ein.'); return; }
  const id = ui.se.id || uid();
  const s = { id, trainingId: d.trainingId, trainingName: d.trainingName, start, end: start + d.dur * 60000, schlaf: d.schlaf, energie: d.energie, tag: d.tag, sterne: d.sterne, notiz: (d.notiz || '').trim() || null, exercises };
  if (ui.se.id) { const old = D.sessions.find((x) => x.id === id); if (old && old.demo) return; D.sessions = D.sessions.filter((x) => x.id !== id); }
  D.sessions.push(s); D.sessions.sort((a, b) => a.start - b.start);
  save(); const wasEdit = !!ui.se.id; ui.se = null; ui.sheet = { type: 'session', id }; render(); toast(wasEdit ? 'Training geändert' : 'Training nachgetragen');
}
function leaveSE() {
  readSE();
  const back = ui.se && ui.se.id ? { type: 'session', id: ui.se.id } : null;
  const go = () => { ui.se = null; ui.sheet = back; render(); };
  if (ui.se && ui.se.dirty) ask('Änderungen verwerfen?', 'Verwerfen', { danger: true }).then((ok) => { if (ok) go(); }); else go();
}

function trainedDays() { const s = new Set(); D.sessions.forEach((x) => s.add(dayKey(x.start))); return s; }
function viewDays30() {
  const set = trainedDays(); let cells = '', n = 0;
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const on = set.has(dayKey(d)); if (on) n++;
    cells += '<span class="' + (on ? 'on' : '') + (i === 0 ? ' today' : '') + '" title="' + esc(fmtDate(d)) + '"></span>';
  }
  return '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="section-head" style="padding:0"><span class="headline">Letzte 30 Tage</span><span class="sub num">' + n + ' von 30 Tagen</span></div><div class="days" role="img" aria-label="' + n + ' von 30 Tagen trainiert">' + cells + '</div></div>';
}

function viewHome() {
  let h = '<div class="screen"><div class="section-head" style="padding:0 0 4px"><h1 class="large-title">Training</h1></div>';
  const realSessions = D.sessions.filter((s) => !s.demo).length;
  if (hasDemo()) {
    h += '<div class="banner" style="background:var(--accent-soft);color:var(--accent-soft-text)"><span style="flex:1">Du siehst Beispieldaten. Eigene Trainings und Werte kannst du erst nach dem Entfernen eintragen.</span><button class="btn press" data-act="demo-remove">Entfernen</button></div>';
  } else if (D.lastBackup == null ? realSessions >= 1 : Date.now() - D.lastBackup > 7 * 864e5 && realSessions) {
    h += '<div class="banner"><span style="flex:1">Deine letzte Sicherung ist über eine Woche her.</span><button class="btn soft press" data-act="backup">Sichern</button></div>';
  }
  if (!D.plan) {
    h += '<div style="flex:1;min-height:calc(100vh - 240px);display:flex;align-items:center"><div class="card" style="width:100%;padding:24px 18px;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center">' +
      '<div style="width:64px;height:64px;border-radius:16px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center">' + ICON.dumbbell + '</div>' +
      '<div class="title">Willkommen</div><div class="sub" style="max-width:300px">Stell dir deinen Trainingsplan aus dem Übungsspeicher zusammen, importiere ihn, oder schau dir die App erst mit Beispieldaten an.</div>' +
      '<button class="btn primary press" style="margin-top:6px" data-act="plan-new">Eigenen Plan erstellen</button>' +
      '<label class="btn grey press" style="width:100%;height:52px;border-radius:12px;font-size:17px">Trainingsplan importieren<input type="file" accept=".json,application/json" data-act="import-plan" class="hidden"></label>' +
      '<button class="btn soft press" style="width:100%;height:52px;border-radius:12px;font-size:17px" data-act="demo-load">Beispieldaten laden</button>' +
      '<button class="btn link press" data-act="sample-plan-empty">Ohne Daten mit dem Beispielplan starten</button></div></div>';
    return h + '</div>';
  }
  const demo = hasDemo();
  const t = nextTraining();
  if (t) {
    const ue = previewList(t), changed = ue !== t.uebungen;
    const line = (u) => '<div class="grow"><div>' + esc(u.name) + '</div><div class="sub num">' + (u.art === 'cardio' ? esc(exLine(u)) : u.saetze + ' × ' + u.wdhMin + '–' + u.wdhMax + (u.art === 'koerpergewicht' ? ' · Körpergewicht' : '')) + '</div></div>';
    const list = demo ? ue.map((u) => '<div class="list-row">' + line(u) + '</div>').join('')
      : '<div class="reorder" data-ro="pre" data-tid="' + esc(t.id) + '">' + ue.map((u, i) => '<div class="list-row ro-item" data-i="' + i + '">' + line(u) + '<button class="btn link press" style="height:32px;padding:0 4px" data-nodrag data-act="pre-swap" data-i="' + i + '" aria-label="' + esc(u.name) + ' tauschen">Tauschen</button>' + GRIP + srMove('pre', t.id, i, ue.length, u.name) + '</div>').join('') + '</div>';
    h += '<div class="section-head"><span class="caps">' + (D.settings.modus === 'wochentage' ? 'Heute' : 'Als Nächstes') + '</span></div>';
    h += '<div class="card"><div style="padding:14px 14px 6px"><div class="title">' + esc(t.id) + ' · ' + esc(t.name) + '</div><div class="sub">' + ue.length + ' Übungen' + (demo ? '' : ' · Zum Verschieben gedrückt halten und ziehen') + '</div>' + (changed ? '<div class="sub" style="display:flex;align-items:center;gap:8px;margin-top:4px"><span style="flex:1">Für dieses Training angepasst, dein Plan bleibt gleich.</span><button class="btn link press" style="height:28px;padding:0" data-act="pre-reset">Zurücksetzen</button></div>' : '') + '</div>' + list + '<div style="padding:12px 14px 14px">' + (demo
      ? '<button class="btn primary" disabled>Training starten</button><div class="sub" style="margin-top:8px">Mit Beispieldaten kannst du kein eigenes Training starten. Entferne sie zuerst.</div>'
      : '<button class="btn primary press" data-act="start" data-id="' + esc(t.id) + '">Training starten</button>') + '</div></div>';
  } else {
    h += '<div class="card pad"><div class="headline">Heute ist kein Training geplant</div><div class="sub">Du kannst trotzdem eins starten.</div></div>';
  }
  const others = D.plan.trainings.filter((x) => !t || x.id !== t.id);
  if (others.length && !demo) {
    h += '<div class="section-head"><span class="caps">Anderes Training</span></div><div class="chips">' + others.map((x) => '<button class="chip press" data-act="start" data-id="' + esc(x.id) + '">' + esc(x.id) + ' · ' + esc(x.name) + '</button>').join('') + '</div>';
  }
  h += viewDays30();
  return h + '</div>';
}

function viewWorkout() {
  const a = A(), ex = curEx(), ci = curRowIndex(ex), bw = ex.art === 'koerpergewicht';
  const tot = sessionTotals(a.exercises);
  const segs = a.exercises.map((e, i) => '<button class="segment press ' + (i === a.cur ? 'cur' : exDone(e) ? 'done' : '') + '" data-act="goto" data-i="' + i + '" aria-label="Übung ' + (i + 1) + ': ' + esc(e.name) + (exDone(e) ? ', erledigt' : '') + '"><span></span></button>').join('');
  const note = D.notes[ex.name] != null ? D.notes[ex.name] : ex.cfg.notiz;
  let h = '<div class="screen">';
  h += '<div style="display:flex;flex-direction:column;gap:4px"><div class="wk-head"><span class="headline">' + esc(a.trainingId) + ' · ' + esc(a.trainingName) + '</span><span class="sub num" style="font-size:15px">Übung ' + (a.cur + 1) + ' / ' + a.exercises.length + '</span></div>';
  h += '<div class="segments" style="grid-template-columns:repeat(' + a.exercises.length + ',minmax(0,1fr))">' + segs + '</div></div>';
  h += '<div class="card stats num"><div><div class="k">Dauer</div><div class="v" id="w-dur">' + fmtDur((Date.now() - a.start) / 1000) + '</div></div><div><div class="k">Volumen</div><div class="v">' + fmtInt(tot.vol) + ' kg</div></div><div><div class="k">Sätze</div><div class="v">' + tot.sets + '</div></div></div>';
  h += '<div class="ex-head"><div class="grow"><h1 class="title">' + esc(ex.name) + '</h1><div class="sub">' + (note ? 'Notiz: ' + esc(note) : '<button class="btn link" style="height:28px;padding:0" data-act="edit-note">Notiz hinzufügen</button>') + '</div></div><button class="icon-btn press" data-act="ex-menu" aria-label="Weitere Aktionen für ' + esc(ex.name) + '">' + ICON.dots + '</button></div>';
  const canSkip = a.exercises.some((e, i) => i > a.cur && !exDone(e));
  h += '<div class="ex-actions"><button class="chip press" data-act="swap-open">Tauschen</button><button class="chip press" data-act="order-open"' + (a.exercises.length > 1 ? '' : ' disabled') + '>Reihenfolge</button><button class="chip press" data-act="skip-ex"' + (canSkip ? '' : ' disabled') + '>Überspringen</button></div>';
  if (hasAnim(ex.name)) h += '<button class="card anim-card press" data-act="anim" data-name="' + esc(ex.name) + '" aria-label="So geht ' + esc(ex.name) + ', Ausführung ansehen">' + animSvg(ex.name, 'small') + '<div class="grow" style="text-align:left"><div class="headline">So geht\u2019s</div><div class="sub">' + esc(ANIM[ex.name].cues[0]) + '</div></div><span class="chev" aria-hidden="true">›</span></button>';
  if (isCardio(ex)) return h + viewCardio(a, ex, ci) + '</div>';
  // Timer
  h += '<div class="card timer idle" id="timer"><div class="timer-top"><div style="display:flex;align-items:baseline"><span class="caps" id="t-label">Pause</span><span class="timer-time num" id="t-time">' + fmtClock(pauseFor(ex)) + '</span></div><span class="sub num" id="t-total"></span></div><div class="bar"><div id="t-bar" style="width:0%"></div></div><div class="grid3"><button class="btn soft press" data-act="t-minus">−15 s</button><button class="btn soft press" data-act="t-plus">+15 s</button><button class="btn grey press" data-act="t-skip" style="font-size:14px">Pause beenden</button></div></div>';
  // Tabelle
  let rows = '<div class="tr th' + (bw ? ' bw' : '') + '"><div class="caps">Satz</div><div class="caps">Vorher</div><div class="caps">' + (bw ? '' : 'kg') + '</div><div class="caps">Wdh.</div><div></div></div>';
  let workNo = 0;
  ex.rows.forEach((r, i) => {
    const label = r.warm ? 'W' : String(++workNo);
    const isCur = i === ci;
    const cls = 'tr' + (bw ? ' bw' : '') + (r.done ? ' done' : '') + (isCur ? ' cur' : '') + (ui.newRow === ex.id + ':' + i ? ' row-in' : '');
    const check = r.done
      ? '<button class="check on press' + (ui.newRow === ex.id + ':' + i ? ' pop' : '') + '" data-act="undo" data-i="' + i + '" aria-label="Satz ' + label + ' erledigt, tippen zum Zurücknehmen">' + ICON.check + '</button>'
      : '<button class="check press" data-act="complete" ' + (isCur ? '' : 'disabled ') + 'aria-label="Satz ' + label + ' abschließen"></button>';
    // Jede Zeile liegt über einem roten Löschen-Knopf; nach links wischen legt ihn frei
    rows += '<div class="swipe"><button class="swipe-del" data-act="del-set" data-i="' + i + '" aria-label="' + (r.warm ? 'Aufwärmsatz' : 'Satz ' + label) + ' löschen">Löschen</button>' +
      '<div class="' + cls + ' num"><div class="lbl' + (r.warm ? ' w' : '') + '">' + label + '</div><div class="prev">' + esc(r.prev) + '</div><div class="val">' + (bw ? '' : fmtKg(r.kg)) + '</div><div class="val">' + r.reps + '</div><div>' + check + '</div></div></div>';
  });
  h += '<div class="card sets">' + rows + '<button class="add-set press" data-act="add-set">+ Satz hinzufügen</button></div>';
  h += '<div class="sub" style="padding:0 4px">' + esc(ex.hint) + '</div>';
  const stall = stallCount(ex.name);
  if (ex.deloaded) h += '<div class="card pad sub">Heute 10 % leichter. Ab dem nächsten Mal steigerst du von hier aus wieder.</div>';
  else if (stall >= 3) h += '<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="headline">Seit ' + stall + ' Trainings kein neuer Bestwert</div><div class="sub">' + (bw ? 'Probier eine schwerere Variante oder tausche die Übung.' : 'Oft hilft es, einmal leichter zu trainieren und dann neu aufzubauen. Oder tausche die Übung.') + '</div>' + (bw ? '' : '<button class="btn soft press" style="width:100%" data-act="deload">Heute 10 % leichter</button>') + '</div>';
  if (ci >= 0) {
    const r = ex.rows[ci];
    const step = ex.cfg.steigerung || 2.5;
    h += '<div class="' + (bw ? '' : 'grid2') + '">';
    if (!bw) h += '<div class="card stepper"><div class="caps">Gewicht kg</div><div class="ctl"><button class="press" data-act="kg" data-d="-' + step + '" aria-label="Gewicht weniger">−</button><input id="in-kg" inputmode="decimal" aria-label="Gewicht in kg" value="' + fmtKg(r.kg) + '"' + bigNumStyle(fmtKg(r.kg)) + '><button class="press" data-act="kg" data-d="' + step + '" aria-label="Gewicht mehr">+</button></div></div>';
    h += '<div class="card stepper"><div class="caps">Wiederholungen</div><div class="ctl"><button class="press" data-act="reps" data-d="-1" aria-label="Wiederholungen weniger">−</button><input id="in-reps" inputmode="numeric" aria-label="Wiederholungen" value="' + r.reps + '"><button class="press" data-act="reps" data-d="1" aria-label="Wiederholungen mehr">+</button></div></div>';
    h += '</div>';
    const lbl = r.warm ? 'Aufwärmsatz abschließen' : 'Satz ' + ex.rows.slice(0, ci + 1).filter((x) => !x.warm).length + ' abschließen';
    h += '<button class="btn primary press" data-act="complete">' + lbl + '</button>';
  } else {
    const rest = a.exercises.filter((e) => !exDone(e));
    if (rest.length) {
      const nx = a.exercises.find((e, i) => i > a.cur && !exDone(e)) || rest[0];
      h += '<button class="btn primary press" data-act="next">Weiter: ' + esc(nx.name) + '</button>';
    } else {
      h += '<button class="btn primary press" data-act="finish">Training beenden</button>';
    }
  }
  return h + '</div>';
}

function viewCardio(a, ex, ci) {
  const fe = cardioFelder(ex.cfg);
  let h = '<div class="card sets">' + ex.rows.map((r, i) => {
    const check = r.done ? '<button class="check on press" data-act="undo" data-i="' + i + '" aria-label="Durchgang ' + (i + 1) + ' erledigt, tippen zum Zurücknehmen">' + ICON.check + '</button>'
      : '<button class="check press" data-act="complete" ' + (i === ci ? '' : 'disabled ') + 'aria-label="Durchgang ' + (i + 1) + ' abschließen"></button>';
    return '<div class="swipe"><button class="swipe-del" data-act="del-set" data-i="' + i + '" aria-label="Durchgang ' + (i + 1) + ' löschen">Löschen</button><div class="tr cd num' + (r.done ? ' done' : '') + (i === ci ? ' cur' : '') + '"><div class="lbl">' + (i + 1) + '</div><div class="val" style="text-align:left">' + esc(cardioText(r)) + '</div><div>' + check + '</div></div></div>';
  }).join('') + '<button class="add-set press" data-act="add-set">+ Durchgang hinzufügen</button></div>';
  h += '<div class="sub" style="padding:0 4px">' + esc(ex.hint) + '</div>';
  if (ci >= 0) {
    const r = ex.rows[ci];
    h += '<div class="grid2">' + fe.map((k) => { const F = CARDIO_FELDER[k], v = r[k] != null ? fmtKg(r[k]) : '';
      return '<div class="card stepper"><div class="caps">' + F.label + '</div><div class="ctl"><button class="press" data-act="cd" data-k="' + k + '" data-d="-' + F.step + '" aria-label="' + F.label + ' weniger">−</button><input id="in-cd-' + k + '" inputmode="' + F.mode + '" aria-label="' + F.label + '" value="' + v + '"' + bigNumStyle(v) + '><button class="press" data-act="cd" data-k="' + k + '" data-d="' + F.step + '" aria-label="' + F.label + ' mehr">+</button></div></div>'; }).join('') + '</div>';
    h += '<button class="btn primary press" data-act="complete">Erledigt</button>';
  } else {
    const rest = a.exercises.filter((e) => !exDone(e));
    if (rest.length) { const nx = a.exercises.find((e, i) => i > a.cur && !exDone(e)) || rest[0]; h += '<button class="btn primary press" data-act="next">Weiter: ' + esc(nx.name) + '</button>'; }
    else h += '<button class="btn primary press" data-act="finish">Training beenden</button>';
  }
  return h;
}

function viewFinish() {
  let h = '<div class="screen">';
  if (ui.saved) {
    const s = D.sessions[D.sessions.length - 1];
    h += '<h1 class="large-title">Gespeichert</h1>';
    if (ui.prs && ui.prs.length) h += '<div class="card pad"><div class="headline">Neue Rekorde</div><div class="sub">' + ui.prs.map(esc).join(', ') + '</div></div>';
    h += '<div class="card pad sub">' + esc(s.trainingId) + ' · ' + esc(s.trainingName) + ' · ' + fmtMin((s.end - s.start) / 1000) + (s.sterne ? ' · ' + '★'.repeat(s.sterne) : '') + '</div>';
    h += '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="headline">Sicherung</div><div class="sub">Speichert alle Daten in eine Datei. Lege sie in „Dateien“ ab und ersetze die alte.</div><button class="btn primary press" data-act="backup">Sichern</button></div>';
    h += '<button class="btn press" style="width:100%" data-act="done">Fertig</button>';
    return h + '</div>';
  }
  const a = A(), tot = sessionTotals(a.exercises);
  h += '<h1 class="large-title">Training beendet</h1>';
  h += '<div class="card stats num"><div><div class="k">Dauer</div><div class="v">' + fmtDur(((a.endAt || Date.now()) - a.start) / 1000) + '</div></div><div><div class="k">Volumen</div><div class="v">' + fmtInt(tot.vol) + ' kg</div></div><div><div class="k">Sätze</div><div class="v">' + tot.sets + '</div></div></div>';
  h += '<div class="card pad" style="display:flex;flex-direction:column;gap:8px;align-items:center"><div class="headline">Wie war das Training?</div><div class="stars" role="group" aria-label="Bewertung">';
  for (let i = 1; i <= 5; i++) h += '<button class="press" data-act="star" data-n="' + i + '" aria-pressed="' + (ui.stars >= i) + '" aria-label="' + i + ' von 5 Sternen">' + ICON.star + '</button>';
  h += '</div></div>';
  h += '<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><label class="headline" for="in-sess-note">Notiz zum Training</label><textarea id="in-sess-note" class="field" style="min-height:96px" placeholder="Wie lief es, was war los, was willst du dir merken?">' + esc(ui.sessNote || '') + '</textarea></div>';
  h += '<button class="btn primary press" data-act="save-session"' + (ui.stars ? '' : ' disabled') + '>Training speichern</button>';
  h += '<button class="btn press" style="width:100%" data-act="back-to-workout">Zurück zum Training</button>';
  return h + '</div>';
}

/* ---------- Analyse ---------- */

function exerciseHistory(name) {
  const out = [];
  D.sessions.forEach((s) => {
    const e = s.exercises.find((x) => x.name === name);
    if (!e) return;
    const work = e.sets.filter((x) => !x.warm);
    if (!work.length) return;
    out.push({
      ts: s.start, art: e.art, deload: !!e.deload,
      maxKg: Math.max(...work.map((x) => x.kg)),
      maxReps: Math.max(...work.map((x) => x.reps)),
      e1rm: Math.max(...work.map((x) => e1rm(x.kg, x.reps))),
      top: work.reduce((a, x) => (e1rm(x.kg, x.reps) > e1rm(a.kg, a.reps) ? x : a), work[0]),
      vol: work.reduce((a, x) => a + x.kg * x.reps, 0),
      reps: work.reduce((a, x) => a + x.reps, 0)
    });
  });
  return out;
}
// Wie viele Trainings seit dem letzten neuen Bestwert vergangen sind. Ein bewusst leichteres Training startet neu.
function stallCount(name) {
  const hist = exerciseHistory(name); if (hist.length < 4 || hist[hist.length - 1].art === 'cardio') return 0;
  const m = (x) => (x.art === 'koerpergewicht' ? x.maxReps : x.e1rm);
  let best = 0, since = 0;
  hist.forEach((x) => { if (x.deload || m(x) > best + 0.01) { best = x.deload ? m(x) : Math.max(best, m(x)); since = 0; } else since++; });
  return since;
}
function pearson(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  if (!sxx || !syy) return null;
  return sxy / Math.sqrt(sxx * syy);
}
// Grobe Prüfung, ob r bei n Trainings schon mehr als Zufall ist (t-Test, etwa 5 %)
function corrSure(r, n) { const df = n - 2; if (df < 1 || Math.abs(r) >= 1) return Math.abs(r) >= 1; return Math.abs(r) * Math.sqrt(df / (1 - r * r)) >= 1.96 + 2.5 / df; }
function corrText(r) {
  const a = Math.abs(r);
  const s = a < 0.2 ? 'kaum ein' : a < 0.4 ? 'ein schwacher' : a < 0.6 ? 'ein mittlerer' : 'ein starker';
  return { word: s + (a < 0.2 ? '' : r > 0 ? ' positiver' : ' negativer') + ' Zusammenhang', a };
}
function weightOn(day) {
  const from = dayKey(new Date(day + 'T12:00').getTime() - 6 * 864e5);
  const ws = D.weights.filter((w) => w.date <= day && w.date >= from);
  return ws.length ? ws.reduce((a, w) => a + w.kg, 0) / ws.length : null;
}

function lineChart(pts, opt = {}) {
  if (pts.length < 2) return '<div class="sub" style="padding:8px 0">Ab zwei Einträgen gibt es hier eine Kurve.</div>';
  const W = 340, H = 150, L = 34, R = 8, T = 10, B = 22;
  const extra = (opt.extra || []).filter((e) => e.pts.length >= 2);
  const xs = pts.map((p) => p.x), allY = pts.map((p) => p.y).concat(opt.goal != null ? [opt.goal] : []).concat((opt.line || []).map((p) => p.y)).concat(...extra.map((e) => e.pts.map((p) => p.y)));
  let y0 = Math.min(...allY), y1 = Math.max(...allY);
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const padY = (y1 - y0) * 0.1; y0 -= padY; y1 += padY;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
  const X = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const path = (arr) => arr.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
  let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.label || 'Verlauf') + '">';
  [y0 + padY, (y0 + y1) / 2, y1 - padY].forEach((v) => { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#E5E5EA"/><text x="' + (L - 4) + '" y="' + (Y(v) + 4).toFixed(1) + '" font-size="10" text-anchor="end" fill="#6C6C70">' + fmtKg(Math.round(v * 10) / 10) + '</text>'; });
  if (opt.goal != null) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(opt.goal).toFixed(1) + '" y2="' + Y(opt.goal).toFixed(1) + '" stroke="#1F7A3A" stroke-dasharray="4 4"/>';
  if (opt.dots) pts.forEach((p) => { s += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="2.5" fill="#AEAEB2"/>'; });
  extra.forEach((e) => { s += '<path d="' + path(e.pts) + '" fill="none" stroke="' + e.color + '" stroke-width="2" stroke-dasharray="' + (e.dash || '') + '" stroke-linejoin="round" stroke-linecap="round"/>'; });
  const main = opt.line || pts;
  s += '<path d="' + path(main) + '" fill="none" stroke="#0B4AA2" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
  if (!opt.dots) main.forEach((p) => { s += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3" fill="#0B4AA2"/>'; });
  const d = (x) => new Date(x).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
  s += '<text x="' + L + '" y="' + (H - 6) + '" font-size="10" fill="#6C6C70">' + d(x0) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" font-size="10" text-anchor="end" fill="#6C6C70">' + d(x1) + '</text>';
  return s + '</svg>';
}

function viewAnalyse() {
  let h = '<div class="screen"><h1 class="large-title">Analyse</h1>';
  const n = D.sessions.length;
  if (!n) return h + '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="headline">Noch keine Trainings</div><div class="sub">Nach deinem ersten Training siehst du hier deine Werte. Zum Ausprobieren kannst du Beispieldaten laden und später wieder entfernen.</div>' + demoButton() + '</div></div>';
  const last30 = D.sessions.filter((s) => s.start > Date.now() - 30 * 864e5).length;
  const rated = D.sessions.filter((s) => s.sterne);
  const avgStars = rated.length ? rated.reduce((a, s) => a + s.sterne, 0) / rated.length : null;
  h += '<div class="kv num"><div class="card"><div class="caps">Trainings</div><div class="v">' + n + '</div></div><div class="card"><div class="caps">Letzte 30 Tage</div><div class="v">' + last30 + '</div></div><div class="card"><div class="caps">Ø Bewertung</div><div class="v">' + (avgStars ? avgStars.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' ★' : '–') + '</div></div><div class="card"><div class="caps">Ø Dauer</div><div class="v">' + fmtMin(D.sessions.reduce((a, s) => a + (s.end - s.start), 0) / n / 1000) + '</div></div></div>';
  h += viewKraft();
  h += viewMuskelgruppen();
  h += viewTageszeit();
  const names = [];
  D.sessions.forEach((s) => s.exercises.forEach((e) => { if (!names.includes(e.name) && e.sets.some((x) => !x.warm)) names.push(e.name); }));
  if (names.length) {
    if (!names.includes(ui.analyseEx)) ui.analyseEx = names[0];
    const hist = exerciseHistory(ui.analyseEx), bw = hist[hist.length - 1].art === 'koerpergewicht';
    h += '<div class="section-head"><span class="caps">Übung</span></div><select class="field" data-act="analyse-ex" aria-label="Übung wählen">' + names.map((x) => '<option' + (x === ui.analyseEx ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>';
    const st = stallCount(ui.analyseEx);
    if (st >= 3) h += '<div class="card pad sub">Seit ' + st + ' Trainings kein neuer Bestwert bei dieser Übung.</div>';
    if (hist[hist.length - 1].art === 'cardio') {
      const list = D.sessions.filter((s) => s.exercises.some((e) => e.name === ui.analyseEx)).slice(-12).reverse();
      const mins = list.map((s) => s.exercises.find((e) => e.name === ui.analyseEx).sets.reduce((a, x) => a + (x.min || 0), 0));
      h += '<div class="kv num"><div class="card"><div class="caps">Einheiten</div><div class="v">' + hist.length + '</div></div><div class="card"><div class="caps">Ø Minuten zuletzt</div><div class="v">' + fmtKg(Math.round(mins.reduce((a, b) => a + b, 0) / mins.length * 10) / 10) + '</div></div></div>';
      h += '<div class="card">' + list.map((s) => '<div class="list-row num"><div class="grow">' + esc(fmtDate(s.start)) + '</div><div class="sub">' + s.exercises.find((e) => e.name === ui.analyseEx).sets.map((x) => esc(cardioText(x))).join(' + ') + '</div></div>').join('') + '</div>';
    } else if (bw) {
      h += '<div class="kv num"><div class="card"><div class="caps">Beste Wdh.</div><div class="v">' + Math.max(...hist.map((x) => x.maxReps)) + '</div></div><div class="card"><div class="caps">Wdh. gesamt zuletzt</div><div class="v">' + hist[hist.length - 1].reps + '</div></div></div>';
      h += '<div class="card pad"><div class="headline">Beste Wiederholungen pro Training</div>' + lineChart(hist.map((x) => ({ x: x.ts, y: x.maxReps })), { label: 'Beste Wiederholungen' }) + '</div>';
    } else {
      h += '<div class="kv num"><div class="card"><div class="caps">Höchstes Gewicht</div><div class="v">' + fmtKg(Math.max(...hist.map((x) => x.maxKg))) + ' kg</div></div><div class="card"><div class="caps">Geschätztes 1RM</div><div class="v">' + fmtKg(Math.round(Math.max(...hist.map((x) => x.e1rm)) * 10) / 10) + ' kg</div></div><div class="card"><div class="caps">Volumen zuletzt</div><div class="v">' + fmtInt(hist[hist.length - 1].vol) + ' kg</div></div><div class="card"><div class="caps">Trainings</div><div class="v">' + hist.length + '</div></div></div>';
      h += '<div class="card pad"><div class="headline">Geschätztes 1RM</div><div class="sub">Maximalgewicht für eine Wiederholung, geschätzt nach Epley. Über 10 Wiederholungen zählt jede weitere nur halb, ab 20 keine mehr, weil die Formel dort zu hoch schätzt.</div>' + lineChart(hist.map((x) => ({ x: x.ts, y: Math.round(x.e1rm * 10) / 10 })), { label: 'Geschätztes 1RM' }) + '</div>';
      h += '<div class="card pad"><div class="headline">Volumen pro Training</div>' + lineChart(hist.map((x) => ({ x: x.ts, y: x.vol })), { label: 'Volumen' }) + '</div>';
    }
    // Rekorde
    let best = 0; const prs = [];
    hist.forEach((x) => { const m = bw ? x.maxReps : x.e1rm; if (m > best) { if (best > 0) prs.push(x); best = m; } });
    h += '<div class="section-head"><span class="caps">Persönliche Rekorde</span></div><div class="card">' + (prs.length ? prs.slice(-6).reverse().map((x) => '<div class="list-row num"><div class="grow">' + esc(fmtDate(x.ts)) + '</div><div>' + (bw ? x.maxReps + ' Wdh.' : fmtKg(x.top.kg) + ' kg × ' + x.top.reps + ' · 1RM ' + fmtKg(Math.round(x.e1rm * 10) / 10)) + '</div></div>').join('') : '<div class="list-row sub">Noch kein neuer Rekord seit dem ersten Training.</div>') + '</div>';
  }
  h += viewCorrelations();
  return h + '</div>';
}

/* ---------- Kraftentwicklung gesamt ---------- */

// Verketteter Wochenindex (Start = 100): Pro Woche zählt, wie sich jede Übung gegenüber der Vorwoche verändert hat.
// Gemessen wird das geschätzte 1RM, bei Körpergewicht die besten Wiederholungen. Neue Übungen verzerren so nichts,
// und Übungen, die eine Woche fehlen, behalten ihren letzten Wert.
const weekStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
function kraftIndex(filter) {
  const perEx = {};
  D.sessions.forEach((s) => s.exercises.forEach((e) => {
    if (filter && !filter(e.name)) return;
    if (e.deload || isCardio(e)) return; // bewusst leichter trainiert: kein Kraftverlust
    const work = e.sets.filter((x) => !x.warm); if (!work.length) return;
    const m = e.art === 'gewicht' ? Math.max(...work.map((x) => e1rm(x.kg, x.reps))) : Math.max(...work.map((x) => x.reps));
    if (!(m > 0)) return;
    const w = weekStart(s.start);
    perEx[e.name] = perEx[e.name] || {};
    perEx[e.name][w] = Math.max(perEx[e.name][w] || 0, m);
  }));
  const names = Object.keys(perEx);
  if (!names.length) return { pts: [], n: 0 };
  const weeks = [...new Set(names.flatMap((n) => Object.keys(perEx[n]).map(Number)))].sort((a, b) => a - b);
  const last = {}; let idx = 100; const pts = [];
  weeks.forEach((w, i) => {
    const cur = {};
    names.forEach((n) => { if (perEx[n][w] != null) cur[n] = perEx[n][w]; else if (last[n] != null) cur[n] = last[n]; });
    if (i > 0) {
      const ch = names.filter((n) => last[n] != null && cur[n] != null).map((n) => cur[n] / last[n]);
      // geometrisches Mittel: +10 % und danach −9,1 % ergeben wieder genau 100, auch über mehrere Übungen
      if (ch.length) idx *= Math.exp(ch.reduce((a, b) => a + Math.log(b), 0) / ch.length);
    }
    Object.assign(last, cur);
    pts.push({ x: w, y: Math.round(idx * 10) / 10 });
  });
  return { pts, n: names.length };
}
function viewKraft() {
  let h = '<div class="section-head"><span class="caps">Kraftentwicklung gesamt</span></div>';
  const all = kraftIndex();
  if (all.pts.length < 2) return h + '<div class="card pad sub">Ab zwei Trainingswochen siehst du hier, wie sich deine Kraft über alle Übungen hinweg entwickelt.</div>';
  const fmtCh = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' %';
  const first = all.pts[0].y, lastY = all.pts[all.pts.length - 1].y;
  const lastX = all.pts[all.pts.length - 1].x;
  const ref4 = ([...all.pts].reverse().find((p) => p.x <= lastX - 27 * 864e5) || all.pts[0]).y;
  h += '<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:baseline;gap:10px"><span class="num" style="font-size:34px;font-weight:700;letter-spacing:-0.02em;color:' + (lastY >= first ? 'var(--accent)' : 'var(--warm)') + '">' + fmtCh(lastY / first * 100 - 100) + '</span><span class="sub">seit ' + esc(new Date(all.pts[0].x).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })) + '</span></div>' +
    '<div class="sub num">Letzte 4 Wochen: ' + fmtCh(lastY / ref4 * 100 - 100) + ' · aus ' + all.n + ' Übungen</div>' +
    (() => {
      // Körpergewicht als Wochenschnitt, ebenfalls ab 100, damit beide Linien vergleichbar sind
      const wpts = [];
      all.pts.forEach((p) => {
        const from = dayKey(p.x), to = dayKey(p.x + 6 * 864e5);
        const ws = D.weights.filter((w) => w.date >= from && w.date <= to);
        if (ws.length) wpts.push({ x: p.x, kg: ws.reduce((a, w) => a + w.kg, 0) / ws.length });
      });
      // Die Linie beginnt auf der Kraftlinie derselben Woche, damit beide ab dort vergleichbar sind
      const kAt = (x) => all.pts.find((p) => p.x === x).y;
      const wIdx = wpts.length >= 2 ? wpts.map((p) => ({ x: p.x, y: Math.round(kAt(wpts[0].x) * p.kg / wpts[0].kg * 10) / 10 })) : [];
      const show = wIdx.length > 0 && D.settings.kraftGewicht !== false;
      let out = lineChart(all.pts, { label: show ? 'Kraftindex und Körpergewicht, beide ab derselben Woche verglichen' : 'Kraftindex über alle Übungen, Start 100', extra: show ? [{ pts: wIdx, color: '#A14800', dash: '5 4' }] : [] });
      out += '<div class="legend"><span><i style="background:#0B4AA2"></i>Kraft</span>' + (show ? '<span><i class="dash"></i>Körpergewicht</span>' : '') + '</div>';
      if (wIdx.length) out += '<label class="list-row" style="padding:4px 0;border:none;min-height:44px"><span class="grow">Körpergewicht anzeigen</span><input type="checkbox" class="toggle" data-act="kraft-gewicht"' + (show ? ' checked' : '') + '></label>';
      if (show) {
        const wCh = (wpts[wpts.length - 1].kg / wpts[0].kg - 1) * 100;
        const kFirst = kAt(wIdx[0].x), kLast = kAt(wIdx[wIdx.length - 1].x);
        const rel = (kLast / kFirst) / (wpts[wpts.length - 1].kg / wpts[0].kg) * 100 - 100;
        out += '<div class="sub num">Kraft seit ' + esc(new Date(wpts[0].x).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })) + ': ' + fmtCh((kLast / kFirst - 1) * 100) + '</div>';
        out += '<div class="sub num">Körpergewicht im selben Zeitraum: ' + fmtCh(wCh) + ' (' + fmtKg(Math.round(wpts[0].kg * 10) / 10) + ' → ' + fmtKg(Math.round(wpts[wpts.length - 1].kg * 10) / 10) + ' kg)</div>';
        out += '<div class="sub num">Kraft pro kg Körpergewicht: <b style="color:' + (rel >= 0 ? 'var(--accent)' : 'var(--warm)') + '">' + fmtCh(rel) + '</b></div>';
      } else if (!wIdx.length) {
        out += '<div class="sub">Trag dein Gewicht unter „Gewicht“ ein, dann erscheint es hier als zweite Linie.</div>';
      }
      return out;
    })() + '</div>';
  // nach Bereichen des Plans
  if (D.plan && D.plan.trainings.length > 1) {
    const rows = D.plan.trainings.map((t) => {
      const set = new Set(t.uebungen.map((u) => u.name));
      const k = kraftIndex((n) => set.has(n));
      if (k.pts.length < 2) return '';
      const ch = k.pts[k.pts.length - 1].y / k.pts[0].y * 100 - 100;
      return '<div class="list-row num"><div class="grow">' + esc(t.name) + '<div class="sub">' + k.n + ' Übungen</div></div><div style="font-weight:600;color:' + (ch >= 0 ? 'var(--accent)' : 'var(--warm)') + '">' + fmtCh(ch) + '</div></div>';
    }).join('');
    if (rows) h += '<div class="card">' + rows + '</div>';
  }
  return h + '<div class="sub" style="padding:0 4px">Start = 100. Pro Woche zählt, wie sich jede Übung gegenüber der Vorwoche verändert hat: das geschätzte 1RM, bei Körpergewicht die besten Wiederholungen. Neu hinzugekommene Übungen verfälschen den Wert so nicht.</div>';
}

/* ---------- Sätze pro Muskelgruppe ---------- */

function groupOf(name) { const u = lib().find((x) => x.name.toLowerCase() === name.toLowerCase()); return u ? u.gruppe || 'Sonstiges' : 'Sonstiges'; }
function viewMuskelgruppen() {
  const W = 7 * 864e5, thisW = weekStart(Date.now()), cnt = {};
  D.sessions.forEach((s) => {
    const k = Math.round((thisW - weekStart(s.start)) / W); if (k < 0 || k > 4) return;
    s.exercises.forEach((e) => { if (isCardio(e)) return; const n = e.sets.filter((x) => !x.warm).length; if (!n) return; const g = groupOf(e.name); (cnt[g] = cnt[g] || [0, 0, 0, 0, 0])[k] += n; });
  });
  const first = D.sessions.length ? weekStart(D.sessions[0].start) : thisW;
  const weeks = Math.min(4, Math.round((thisW - first) / W)); // volle Wochen vor dieser, höchstens 4
  const rows = GRUPPEN.filter((g) => g !== 'Cardio' && cnt[g]).map((g) => {
    const c = cnt[g], avg = weeks ? c.slice(1, 1 + weeks).reduce((a, b) => a + b, 0) / weeks : null;
    return '<div class="list-row num"><div class="grow"><div>' + g + '</div><div class="sub">' + (avg != null ? 'Ø ' + avg.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' pro Woche' : 'Noch keine volle Woche') + '</div></div><div style="text-align:right"><div style="font-weight:600;font-size:20px">' + c[0] + '</div><div class="sub">diese Woche</div></div></div>';
  }).join('');
  let h = '<div class="section-head"><span class="caps">Sätze pro Muskelgruppe</span></div>';
  if (!rows) return h + '<div class="card pad sub">In den letzten Wochen gab es keine Arbeitssätze.</div>';
  return h + '<div class="card">' + rows + '</div><div class="sub" style="padding:0 4px">' + (weeks ? 'Ø ist der Schnitt der letzten ' + (weeks > 1 ? weeks + ' vollen Wochen. ' : 'vollen Woche. ') : '') + 'Gezählt werden Arbeitssätze, ohne Aufwärmsätze. Die Muskelgruppe kommt aus dem Übungsspeicher. Für Muskelaufbau werden oft etwa 10 bis 20 Sätze pro Muskel und Woche genannt. „Arme“ fasst Bizeps, Trizeps und Unterarme zusammen.</div>';
}

/* ---------- Tageszeit ---------- */

const TAGESZEITEN = [
  { id: 'morgens', label: 'Morgens', range: '5–11 Uhr', test: (h) => h >= 5 && h < 11 },
  { id: 'mittags', label: 'Mittags', range: '11–14 Uhr', test: (h) => h >= 11 && h < 14 },
  { id: 'nachmittags', label: 'Nachmittags', range: '14–18 Uhr', test: (h) => h >= 14 && h < 18 },
  { id: 'abends', label: 'Abends', range: 'ab 18 Uhr', test: (h) => h >= 18 || h < 5 }
];
const tageszeitOf = (ts) => TAGESZEITEN.find((z) => z.test(new Date(ts).getHours()));
const MIN_PRO_TAGESZEIT = 3;

// Leistung eines Trainings im Vergleich zu den Trainings davor und danach, pro Übung.
// So zählt der normale Fortschritt über die Wochen nicht als „besser morgens“.
function leistungsIndex() {
  const perEx = {};
  D.sessions.forEach((s, si) => s.exercises.forEach((e) => {
    if (e.deload || isCardio(e)) return;
    const work = e.sets.filter((x) => !x.warm); if (!work.length) return;
    const m = e.art === 'gewicht' ? Math.max(...work.map((x) => e1rm(x.kg, x.reps))) : Math.max(...work.map((x) => x.reps));
    if (m > 0) (perEx[e.name] = perEx[e.name] || []).push({ si, m });
  }));
  const ratios = {};
  Object.values(perEx).forEach((list) => list.forEach((p, i) => {
    const k = Math.min(3, i, list.length - 1 - i);
    if (k < 1) return; // gleich viele Trainings davor und danach, sonst verzerrt der Fortschritt den Vergleich
    const nb = list.slice(i - k, i).concat(list.slice(i + 1, i + 1 + k));
    const base = nb.reduce((a, q) => a + q.m, 0) / nb.length;
    (ratios[p.si] = ratios[p.si] || []).push(p.m / base);
  }));
  const out = {};
  Object.keys(ratios).forEach((si) => { const r = ratios[si]; out[si] = r.reduce((a, b) => a + b, 0) / r.length; });
  return out;
}

function viewTageszeit() {
  const idx = leistungsIndex();
  const groups = TAGESZEITEN.map((z) => ({ z, n: 0, sum: 0, cnt: 0, stars: [] }));
  D.sessions.forEach((s, si) => {
    const g = groups[TAGESZEITEN.indexOf(tageszeitOf(s.start))];
    g.n++;
    if (idx[si] != null) { g.sum += idx[si]; g.cnt++; }
    if (s.sterne) g.stars.push(s.sterne);
  });
  const used = groups.filter((g) => g.n);
  let h = '<div class="section-head"><span class="caps">Tageszeit</span></div><div class="card">';
  const pct = (g) => (g.cnt ? (g.sum / g.cnt - 1) * 100 : null);
  const fmtPct = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' %';
  const maxAbs = Math.max(3, ...used.filter((g) => g.cnt >= MIN_PRO_TAGESZEIT).map((g) => Math.abs(pct(g))));
  h += used.map((g) => {
    const p = pct(g), enough = g.cnt >= MIN_PRO_TAGESZEIT;
    const st = g.stars.length ? ' · Ø ' + (g.stars.reduce((a, b) => a + b, 0) / g.stars.length).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' ★' : '';
    const bar = p != null && enough
      ? '<div style="width:72px;height:6px;border-radius:3px;background:var(--line);position:relative;overflow:hidden" aria-hidden="true"><div style="position:absolute;top:0;height:6px;' + (p >= 0 ? 'left:50%' : 'right:50%') + ';width:' + Math.round(Math.abs(p) / maxAbs * 50) + '%;background:' + (p >= 0 ? '#0B4AA2' : '#A14800') + '"></div></div>'
      : '';
    return '<div class="list-row num"><div class="grow"><div>' + g.z.label + '</div><div class="sub">' + g.z.range + ' · ' + g.n + (g.n === 1 ? ' Training' : ' Trainings') + st + '</div></div>' + bar + '<div style="min-width:64px;text-align:right;font-weight:600">' + (p != null && enough ? fmtPct(p) : '–') + '</div></div>';
  }).join('');
  h += '</div>';
  // Fazit
  const valid = used.filter((g) => g.cnt >= MIN_PRO_TAGESZEIT);
  let fazit;
  if (valid.length < 2) {
    fazit = 'Für einen Vergleich brauchst du an mindestens zwei Tageszeiten je ' + MIN_PRO_TAGESZEIT + ' Trainings. ' + (used.length === 1 ? 'Bisher hast du nur ' + used[0].z.label.toLowerCase() + ' trainiert.' : '');
  } else {
    valid.sort((a, b) => pct(b) - pct(a));
    const best = valid[0], rest = valid.slice(1);
    const restAvg = rest.reduce((a, g) => a + g.sum, 0) / rest.reduce((a, g) => a + g.cnt, 0);
    const diff = (best.sum / best.cnt / restAvg - 1) * 100;
    fazit = diff >= 3
      ? best.z.label + ' bist du bisher stärker: im Schnitt ' + diff.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' % mehr als zu den anderen Zeiten (' + best.cnt + ' Trainings). Mit mehr Trainings wird das verlässlicher.'
      : 'Bisher kein deutlicher Unterschied zwischen den Tageszeiten (unter 3 %).';
  }
  h += '<div class="sub" style="padding:0 4px">' + esc(fazit) + ' Verglichen wird dein geschätztes 1RM (bei Körpergewicht die Wiederholungen) mit deinen Trainings davor und danach, damit der normale Fortschritt nicht mitzählt.</div>';
  return h;
}

function viewCorrelations() {
  const rated = D.sessions.filter((s) => s.sterne);
  let h = '<div class="section-head"><span class="caps">Zusammenhänge</span></div>';
  if (rated.length < MIN_KORRELATION) {
    return h + '<div class="card pad sub">Ab ' + MIN_KORRELATION + ' bewerteten Trainings zeigt die App hier, was mit guten Trainings zusammenhängt. Noch ' + (MIN_KORRELATION - rated.length) + '.</div>';
  }
  const pairs = [];
  const add = (label, fn) => {
    const xs = [], ys = [];
    rated.forEach((s) => { const v = fn(s); if (v != null && isFinite(v)) { xs.push(v); ys.push(s.sterne); } });
    if (xs.length >= MIN_KORRELATION) { const r = pearson(xs, ys); if (r != null) pairs.push({ label, r, n: xs.length }); }
  };
  add('Schlaf', (s) => s.schlaf);
  add('Energie vorher', (s) => s.energie);
  add('Anstrengung des Tages', (s) => s.tag);
  const midnight = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  add('Ruhetage davor', (s) => { const i = D.sessions.indexOf(s); return i > 0 ? Math.max(0, Math.round((midnight(s.start) - midnight(D.sessions[i - 1].start)) / 864e5) - 1) : null; });
  add('Trainingsdauer', (s) => (s.end - s.start) / 60000);
  add('Volumen', (s) => s.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.warm).reduce((b, x) => b + x.kg * x.reps, 0), 0));
  add('Uhrzeit', (s) => new Date(s.start).getHours() + new Date(s.start).getMinutes() / 60);
  add('Körpergewicht', (s) => weightOn(dayKey(s.start)));
  pairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  h += '<div class="card">' + pairs.map((p) => {
    const t = corrText(p.r);
    return '<div class="list-row"><div class="grow"><div>' + esc(p.label) + ' und Bewertung</div><div class="sub">' + t.word + ' (r = ' + p.r.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ', ' + p.n + ' Trainings' + (t.a >= 0.2 && !corrSure(p.r, p.n) ? ', noch unsicher' : '') + ')</div></div><div style="width:60px" class="bar" aria-hidden="true"><div style="width:' + Math.round(t.a * 100) + '%;background:' + (p.r >= 0 ? '#0B4AA2' : '#A14800') + '"></div></div></div>';
  }).join('') + '</div>';
  // Kraft und Körpergewicht
  if (ui.analyseEx) {
    const hist = exerciseHistory(ui.analyseEx).filter((x) => x.art === 'gewicht');
    const xs = [], ys = [];
    hist.forEach((x) => { const w = weightOn(dayKey(x.ts)); if (w != null) { xs.push(w); ys.push(x.e1rm); } });
    if (xs.length >= MIN_KORRELATION) {
      const r = pearson(xs, ys);
      if (r != null) h += '<div class="card pad"><div>Körpergewicht und Kraft bei ' + esc(ui.analyseEx) + '</div><div class="sub">' + corrText(r).word + ' (r = ' + r.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ', ' + xs.length + ' Trainings' + (Math.abs(r) >= 0.2 && !corrSure(r, xs.length) ? ', noch unsicher' : '') + ')</div></div>';
    }
  }
  return h + '<div class="sub" style="padding:0 4px">Ein Zusammenhang zeigt, was oft gemeinsam auftritt. Er beweist nicht, dass das eine das andere verursacht. „Noch unsicher“ heißt: Bei so wenigen Trainings kann das auch Zufall sein.</div>';
}

/* ---------- Gewicht ---------- */

function viewGewicht() {
  const ws = [...D.weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const today = dayKey(Date.now());
  const todayEntry = ws.find((w) => w.date === today);
  const lastKg = ws.length ? ws[ws.length - 1].kg : 75;
  const val = todayEntry ? todayEntry.kg : lastKg;
  const avg7 = weightOn(today);
  const goal = D.settings.zielGewicht;
  const cur = avg7 != null ? avg7 : ws.length ? lastKg : null; // ohne Werte der letzten 7 Tage zählt der letzte Eintrag
  const demo = hasDemo();
  let h = '<div class="screen"><h1 class="large-title">Gewicht</h1>';
  if (demo) h += '<div class="banner" style="background:var(--accent-soft);color:var(--accent-soft-text)"><span style="flex:1">Beispieldaten: Eintragen ist erst möglich, wenn du sie entfernt hast.</span><button class="btn press" data-act="demo-remove">Entfernen</button></div>';
  else h += '<div class="card stepper" style="padding:12px"><div class="caps">' + (todayEntry ? 'Heute eingetragen' : 'Heute') + '</div><div class="ctl"><button class="press" data-act="w-step" data-d="-0.1" aria-label="0,1 kg weniger">−</button><input id="in-weight" inputmode="decimal" aria-label="Körpergewicht in kg" value="' + fmtKg(val) + '"><button class="press" data-act="w-step" data-d="0.1" aria-label="0,1 kg mehr">+</button></div><button class="btn primary press" style="margin-top:8px" data-act="w-save">' + (todayEntry ? 'Wert ändern' : 'Speichern') + '</button></div>';
  h += '<div class="kv num"><div class="card"><div class="caps">7-Tage-Schnitt</div><div class="v">' + (avg7 != null ? fmtKg(Math.round(avg7 * 10) / 10) + ' kg' : '–') + '</div></div><div class="card"><div class="caps">Ziel</div><div class="v">' + (goal ? fmtKg(goal) + ' kg' : '–') + '</div>' + (goal && cur != null ? '<div class="sub">' + (Math.abs(cur - goal) < 0.05 ? 'erreicht' : fmtKg(Math.round(Math.abs(cur - goal) * 10) / 10) + ' kg ' + (cur > goal ? 'über' : 'unter') + ' dem Ziel') + '</div>' : '') + '</div></div>';
  if (!ws.length) h += '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="sub">Noch kein Verlauf. Zum Ausprobieren kannst du Beispieldaten laden und später wieder entfernen.</div>' + demoButton() + '</div>';
  if (ws.length) {
    const recent = ws.filter((w) => w.date >= dayKey(Date.now() - 90 * 864e5));
    const pts = recent.map((w) => ({ x: new Date(w.date + 'T12:00').getTime(), y: w.kg }));
    const line = recent.map((w) => ({ x: new Date(w.date + 'T12:00').getTime(), y: Math.round(weightOn(w.date) * 100) / 100 }));
    h += '<div class="card pad"><div class="headline">Letzte 90 Tage</div><div class="sub">Punkte: Tageswerte · Linie: 7-Tage-Schnitt' + (goal ? ' · gestrichelt: Ziel' : '') + '</div>' + lineChart(pts, { dots: true, line, goal, label: 'Körpergewicht' }) + '</div>';
  }
  if (!demo) h += '<div class="card pad" style="display:flex;gap:8px;align-items:center"><label for="in-goal" class="grow" style="flex:1">Zielgewicht (kg)</label><input id="in-goal" class="field num" style="width:110px;text-align:right" inputmode="decimal" value="' + (goal ? fmtKg(goal) : '') + '" placeholder="z. B. 80"><button class="btn soft press" data-act="goal-save">Setzen</button></div>';
  if (ws.length) {
    h += '<div class="section-head"><span class="caps">Einträge</span></div><div class="card">' + ws.slice(-10).reverse().map((w) => '<div class="list-row num"><div class="grow">' + esc(fmtDate(w.date + 'T12:00')) + '</div><div>' + fmtKg(w.kg) + ' kg</div><button class="btn link danger' + (demo ? ' hidden' : '') + '" data-act="w-del" data-date="' + w.date + '" aria-label="Eintrag vom ' + esc(fmtDate(w.date + 'T12:00')) + ' löschen">Löschen</button></div>').join('') + '</div>';
  }
  return h + '</div>';
}

/* ---------- Sheets ---------- */

function viewSheet(enter) {
  const s = ui.sheet; if (!s) return '';
  let b = '';
  const head = (title) => '<div class="grab"></div><div class="sheet-head"><h2 class="headline" style="font-size:20px">' + esc(title) + '</h2><button class="btn link press" data-act="close">' + (s.back ? 'Zurück' : 'Fertig') + '</button></div>';
  if (s.type === 'plan') {
    b = viewPlanEditor();
  } else if (s.type === 'pick') {
    const t = ui.draft.trainings[s.t];
    b = head('Übung für ' + t.id + ' · ' + t.name) + viewExList('pick', new Set(t.uebungen.map((u) => u.name))) + '<button class="btn press" style="width:100%" data-act="ex-new" data-add="' + s.t + '">Neue Übung anlegen</button>';
  } else if (s.type === 'library') {
    b = head('Übungsspeicher') + '<div class="sub" style="padding:0 4px">Alle Übungen, aus denen du deine Pläne zusammenstellst. Tippe eine an, um sie zu ändern.</div><button class="btn soft press" style="width:100%" data-act="ex-new">+ Neue Übung</button>' + viewExList('lib-edit');
  } else if (s.type === 'ex') {
    b = head(s.target.kind === 'new' ? 'Neue Übung' : s.form.name || 'Übung') + viewExForm(s);
  } else if (s.type === 'checkin') {
    const sc = (key, label, hint) => '<div><div class="headline">' + label + '</div><div class="sub">' + hint + '</div></div><div class="scale" role="group" aria-label="' + label + '">' + [1, 2, 3, 4, 5].map((n) => '<button class="press" data-act="ci" data-k="' + key + '" data-n="' + n + '" aria-pressed="' + (s[key] === n) + '">' + n + '</button>').join('') + '</div>';
    b = head('Vor dem Training') + sc('schlaf', 'Wie hast du geschlafen?', '1 = sehr schlecht, 5 = sehr gut') + sc('energie', 'Wie fit fühlst du dich?', '1 = gar nicht, 5 = sehr fit') + sc('tag', 'Wie anstrengend war dein Tag bisher?', '1 = sehr entspannt, 5 = sehr anstrengend') + '<button class="btn primary press" data-act="ci-start">Training starten</button><button class="btn link press" data-act="ci-skip">Ohne Angaben starten</button>';
  } else if (s.type === 'ex-menu') {
    const ex = curEx();
    b = head(ex.name) + '<div class="card">' +
      '<button class="list-row press" style="width:100%;border:none;background:none;text-align:left" data-act="edit-note">Notiz bearbeiten</button>' +
      '<button class="list-row press" style="width:100%;border:none;background:none;text-align:left;border-top:0.5px solid var(--line)" data-act="pause-open">Pause für diese Übung: ' + fmtClock(pauseFor(ex)) + '</button>' +
      '<button class="list-row press" style="width:100%;border:none;background:none;text-align:left;border-top:0.5px solid var(--line)" data-act="remove-set">Letzten offenen Satz entfernen</button>' +
      '</div><div class="card">' +
      '<button class="list-row press" style="width:100%;border:none;background:none;text-align:left" data-act="finish">Training beenden</button>' +
      '<button class="list-row press" style="width:100%;border:none;background:none;text-align:left;color:var(--danger);border-top:0.5px solid var(--line)" data-act="abort">Training abbrechen</button></div>';
  } else if (s.type === 'swap') {
    const inWorkout = new Set(A().exercises.map((e) => e.name));
    b = head('Übung tauschen') + '<div class="sub" style="padding:0 4px">Gilt nur für dieses Training, dein Trainingsplan bleibt unverändert. Schon erledigte Sätze bleiben gespeichert.</div>' + viewExList('swap', inWorkout).replace(/schon drin/g, 'im Training') +
      '<div class="section-head" style="padding:0 4px"><span class="caps">Neue Übung</span></div><input id="in-custom" class="field" placeholder="Name der Übung" autocomplete="off"><div class="seg" role="group" aria-label="Art"><button data-act="swap-art" data-v="gewicht" aria-pressed="' + (s.art !== 'koerpergewicht') + '">Mit Gewicht</button><button data-act="swap-art" data-v="koerpergewicht" aria-pressed="' + (s.art === 'koerpergewicht') + '">Körpergewicht</button></div><button class="btn primary press" data-act="swap-custom">Anlegen und tauschen</button><div class="sub" style="padding:0 4px">Die neue Übung landet auch im Übungsspeicher.</div>';
  } else if (s.type === 'order') {
    const ex = A().exercises;
    b = head('Reihenfolge') + '<div class="sub" style="padding:0 4px">Zum Verschieben gedrückt halten und ziehen.</div><div class="card reorder" data-ro="order">' + ex.map((e, i) => '<div class="list-row ro-item" data-i="' + i + '"><div class="grow"' + (i === A().cur ? ' style="color:var(--accent);font-weight:600"' : '') + '>' + (i + 1) + '. ' + esc(e.name) + (exDone(e) ? ' <span class="sub">· erledigt</span>' : '') + '</div>' + GRIP + srMove('order', '', i, ex.length, e.name) + '</div>').join('') + '</div>';
  } else if (s.type === 'note') {
    const ex = curEx(); const note = D.notes[ex.name] != null ? D.notes[ex.name] : ex.cfg.notiz;
    b = head('Notiz zu ' + ex.name) + '<div class="sub">Bleibt bei dieser Übung gespeichert, z. B. Sitzhöhe oder Griffbreite.</div><textarea id="in-note" class="field" aria-label="Notiz">' + esc(note || '') + '</textarea><button class="btn primary press" data-act="note-save">Speichern</button>';
  } else if (s.type === 'pause') {
    b = head('Pause für ' + curEx().name) + '<div class="card stepper"><div class="caps">Sekunden</div><div class="ctl"><button class="press" data-act="pause-step" data-d="-15" aria-label="15 Sekunden weniger">−</button><input id="in-pause" inputmode="numeric" aria-label="Pause in Sekunden" value="' + s.sec + '"><button class="press" data-act="pause-step" data-d="15" aria-label="15 Sekunden mehr">+</button></div></div><button class="btn primary press" data-act="pause-save">Für diese Übung speichern</button>';
  } else if (s.type === 'add-set') {
    b = head('Satz hinzufügen') + '<button class="btn primary press" data-act="add" data-warm="0">Arbeitssatz</button><button class="btn press" style="width:100%" data-act="add" data-warm="1">Aufwärmsatz</button>';
  } else if (s.type === 'session') {
    b = viewSessionSheet(head, s.id);
  } else if (s.type === 'anim') {
    b = head(s.name) + '<div class="anim-wrap">' + animSvg(s.name, 'big') + '<div class="anim-cap" data-anim-cap="' + esc(s.name) + '" aria-hidden="true"></div></div><div class="card">' + ANIM[s.name].cues.map((c, i) => '<div class="list-row"><span class="step-num num">' + (i + 1) + '</span><span class="grow">' + esc(c) + '</span></div>').join('') + '</div>';
  } else if (s.type === 'pre-swap') {
    const t = trainingById(s.tid), ue = t ? previewList(t) : [];
    b = head('Übung tauschen') + '<div class="sub" style="padding:0 4px">Statt „' + esc(ue[s.i] ? ue[s.i].name : '') + '“. Gilt nur für das nächste Training, dein Plan bleibt unverändert.</div>' + viewExList('pre-pick', new Set(ue.map((u) => u.name))).replace(/schon drin/g, 'im Training');
  } else if (s.type === 'se-edit') {
    b = viewSessionEdit();
  } else if (s.type === 'se-choose') {
    b = head('Training nachtragen') + '<div class="sub" style="padding:0 4px">Welches Training war es? Die Übungen werden mit Vorschlägen vorausgefüllt, du änderst nur, was anders war.</div><div class="card">' +
      (D.plan ? D.plan.trainings.map((t) => '<button class="list-row row-btn press" data-act="se-from" data-id="' + esc(t.id) + '"><span class="grow">' + esc(t.id) + ' · ' + esc(t.name) + '</span><span class="chev" aria-hidden="true">›</span></button>').join('') : '') +
      '<button class="list-row row-btn press" data-act="se-from" data-id=""><span class="grow">Freies Training ohne Plan</span><span class="chev" aria-hidden="true">›</span></button></div>';
  } else if (s.type === 'se-pick') {
    b = head('Übung hinzufügen') + viewExList('se-pick', new Set(ui.se.draft.exercises.map((e) => e.name)));
  }
  const cls = enter ? ' enter' : '';
  return '<div class="backdrop' + cls + '" data-act="close"></div><div class="sheet' + cls + '" role="dialog" aria-modal="true">' + b + '</div>';
}

function viewSettings(head) {
  const st = D.settings;
  let b = head('Einstellungen');
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Trainingsplan</span></div><div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="headline">' + (D.plan ? esc(D.plan.name) : 'Kein Plan') + '</div>' + (D.plan ? '<div class="sub">' + D.plan.trainings.map((t) => esc(t.id) + ' · ' + esc(t.name)).join(', ') + '</div>' : '') + (hasDemo()
    ? '<div class="sub">Solange Beispieldaten geladen sind, lässt sich kein eigener Plan importieren.</div>'
    : (D.plan ? '<button class="btn soft press" style="width:100%" data-act="export-plan">Plan als Datei exportieren</button>' : '') + '<label class="btn soft press" style="width:100%">Plan importieren (.json)<input type="file" accept=".json,application/json" data-act="import-plan" class="hidden"></label><button class="btn grey press" style="width:100%" data-act="sample-plan">Beispielplan laden</button>') + '</div>';
  if (D.plan) {
    b += '<div class="section-head" style="padding:0 4px"><span class="caps">Ablauf</span></div><div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="seg" role="group" aria-label="Ablauf"><button data-act="modus" data-v="reihenfolge" aria-pressed="' + (st.modus === 'reihenfolge') + '">Reihenfolge</button><button data-act="modus" data-v="wochentage" aria-pressed="' + (st.modus === 'wochentage') + '">Wochentage</button></div>';
    if (st.modus === 'reihenfolge') {
      const nt = nextTraining();
      b += '<div class="sub">Die Trainings kommen nacheinander, egal an welchem Tag.</div><div class="headline">Nächstes Training</div><div class="chips">' + D.plan.trainings.map((t) => '<button class="chip press" data-act="set-next" data-id="' + esc(t.id) + '" aria-pressed="' + (nt && nt.id === t.id) + '">' + esc(t.id) + ' · ' + esc(t.name) + '</button>').join('') + '</div>';
    } else {
      b += '<div class="sub">Lege fest, an welchen Tagen welches Training dran ist.</div>' + D.plan.trainings.map((t, ti) => '<div><div class="headline" style="margin-bottom:6px">' + esc(t.id) + ' · ' + esc(t.name) + '</div><div class="chips week">' + WEEK.map((d) => '<button class="chip press" style="justify-content:center;padding:0" data-act="wday" data-t="' + ti + '" data-d="' + d + '" aria-pressed="' + t.wochentage.includes(d) + '">' + d + '</button>').join('') + '</div></div>').join('');
    }
    b += '</div>';
  }
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Übungen und Plan</span></div><div class="card">' +
    '<button class="list-row row-btn press" data-act="plan-edit"><span class="grow">' + (D.plan ? 'Plan bearbeiten' : 'Eigenen Plan erstellen') + '</span><span class="chev" aria-hidden="true">›</span></button>' +
    (D.plan ? '<button class="list-row row-btn press" data-act="plan-new"><span class="grow">Neuen Plan erstellen</span><span class="chev" aria-hidden="true">›</span></button>' : '') +
    '<button class="list-row row-btn press" data-act="library"><span class="grow">Übungsspeicher</span><span class="sub num">' + lib().length + ' Übungen</span><span class="chev" aria-hidden="true">›</span></button></div>';
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Pause</span></div><div class="card"><div class="list-row"><div class="grow">Standardpause</div><button class="icon-btn press" style="background:var(--bg)" data-act="def-pause" data-d="-15" aria-label="15 Sekunden weniger">−</button><span class="num headline" style="min-width:48px;text-align:center">' + fmtClock(st.pauseSek) + '</span><button class="icon-btn press" style="background:var(--bg)" data-act="def-pause" data-d="15" aria-label="15 Sekunden mehr">+</button></div><label class="list-row"><span class="grow">Ton am Ende der Pause</span><input type="checkbox" class="toggle" data-act="ton"' + (st.ton ? ' checked' : '') + '></label><div class="list-row"><button class="btn link press" style="padding:0" data-act="test-ton">Ton testen</button></div></div>';
  b += '<div class="sub" style="padding:0 4px">Der Ton kommt nur, solange die App offen ist. Während des Trainings bleibt der Bildschirm deshalb an.</div>';
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Aufwärmen</span></div><div class="card"><label class="list-row"><span class="grow">Aufwärmsätze automatisch</span><input type="checkbox" class="toggle" data-act="auto-warm"' + (autoWarm() ? ' checked' : '') + '></label></div><div class="sub" style="padding:0 4px">' + (autoWarm() ? 'Jede Übung bekommt einen Aufwärmsatz, die erste Übung jeder Muskelgruppe im Training zwei. Die Muskelgruppe kommt aus dem Übungsspeicher.' : 'Aus: Jede Übung bekommt so viele Aufwärmsätze, wie im Plan eingestellt sind.') + '</div>';
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Sicherung</span></div><div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="sub">Letzte Sicherung: ' + (D.lastBackup ? esc(new Date(D.lastBackup).toLocaleString('de-DE')) : 'noch keine') + '</div><button class="btn primary press" data-act="backup">Sicherung erstellen</button><label class="btn grey press" style="width:100%">Sicherung einspielen<input type="file" accept=".json,application/json" data-act="import-backup" class="hidden"></label></div>';
  b += '<div class="section-head" style="padding:0 4px"><span class="caps">Beispieldaten</span></div><div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="sub">Rund 10 Wochen Trainings und Gewichtswerte zum Ausprobieren. Beispieldaten und eigene Daten werden nie gemischt: Laden geht nur in eine leere App, Eintragen erst nach dem Entfernen.</div>' + (hasDemo() ? '<button class="btn grey press danger" style="width:100%" data-act="demo-remove">Beispieldaten entfernen</button>' : demoButton()) + '</div>';
  b += '<div class="card"><button class="list-row press" style="width:100%;border:none;background:none;color:var(--danger);text-align:left" data-act="wipe">Alle Daten löschen</button></div><div class="sub" style="text-align:center">Trainingsbuch ' + APP_VERSION + ' · Deine Daten bleiben nur auf diesem Gerät.</div>';
  return b;
}

/* ---------- Timer-Takt ---------- */

function tick() {
  const a = D.active;
  const dur = $('#w-dur');
  if (a && dur) dur.textContent = fmtDur((Date.now() - a.start) / 1000);
  const box = $('#timer');
  if (!a || !box) return;
  const tm = a.timer;
  const time = $('#t-time'), bar = $('#t-bar'), lbl = $('#t-label'), total = $('#t-total');
  if (!tm) {
    box.className = 'card timer idle';
    lbl.textContent = 'Pause';
    time.textContent = fmtClock(pauseFor(curEx()));
    bar.style.width = '0%';
    total.textContent = '';
    return;
  }
  const rem = Math.ceil((tm.endAt - Date.now()) / 1000);
  total.textContent = 'von ' + fmtClock(tm.total);
  if (rem > 0) {
    box.className = 'card timer';
    lbl.textContent = 'Pause';
    time.textContent = fmtClock(rem);
    bar.style.width = Math.min(100, 100 * rem / tm.total).toFixed(1) + '%';
  } else {
    box.className = 'card timer over';
    lbl.textContent = 'Los geht’s';
    time.textContent = '0:00';
    bar.style.width = '0%';
    if (!tm.rang) { tm.rang = true; save(); if (document.visibilityState === 'visible') ring(); }
  }
}
setInterval(tick, 250);

/* ---------- Aktionen ---------- */

function readInputsIntoRow() {
  if (!D.active || ui.tab !== 'training' || ui.finishing) return;
  const ex = curEx(), i = curRowIndex(ex); if (i < 0) return;
  if (isCardio(ex)) { CARDIO_KEYS.forEach((k) => { const el = $('#in-cd-' + k); if (el) { const v = parseNum(el.value); ex.rows[i][k] = v != null && v >= 0 ? v : null; } }); return; }
  const kg = $('#in-kg'), reps = $('#in-reps');
  if (kg) {
    const v = parseNum(kg.value), r = ex.rows[i];
    if (v != null && v >= 0 && v !== r.kg) {
      const before = r.kg;
      r.kg = v;
      // getipptes Gewicht gilt auch für die folgenden offenen Arbeitssätze, die noch den alten Wert hatten
      if (!r.warm) ex.rows.forEach((x, k) => { if (k > i && !x.done && !x.warm && x.kg === before) x.kg = v; });
    }
  }
  if (reps) { const v = parseInt(reps.value, 10); if (v >= 0) ex.rows[i].reps = v; }
}

/* ---------- Wischen zum Löschen (wie in iOS) ---------- */

const SWIPE_W = 88;
let sw = null, swallowClick = false;
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function setOffset(row, x, animate) {
  row.style.transition = animate && !reduceMotion() ? 'transform 380ms cubic-bezier(.2,.9,.25,1)' : 'none';
  row.style.transform = x ? 'translateX(' + x + 'px)' : '';
  row.dataset.off = x;
  // Der rote Knopf ist nur sichtbar, solange die Zeile verschoben ist (sonst blitzt er beim Einblenden einer Zeile durch)
  const box = row.parentElement;
  clearTimeout(box._hide);
  if (x) box.classList.add('open');
  else if (animate && !reduceMotion()) box._hide = setTimeout(() => { if (!+row.dataset.off) box.classList.remove('open'); }, 400);
  else box.classList.remove('open');
}
function closeSwipes(except) {
  document.querySelectorAll('.swipe > .tr[data-off]').forEach((r) => { if (r !== except && +r.dataset.off) setOffset(r, 0, true); });
}
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('.swipe > .tr');
  if (!e.target.closest('.swipe-del')) closeSwipes(row);
  if (!row) return;
  sw = { row, x0: e.clientX, y0: e.clientY, base: +row.dataset.off || 0, dir: null, x: +row.dataset.off || 0, lastX: e.clientX, lastT: performance.now(), v: 0 };
});
document.addEventListener('pointermove', (e) => {
  if (!sw) return;
  const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
  if (!sw.dir) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; sw.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; }
  if (sw.dir !== 'h') return;
  let x = sw.base + dx;
  // weicher Widerstand an den Rändern statt hartem Anschlag
  const band = (o) => (o * 60) / (60 + o);
  if (x > 0) x = band(x);
  if (x < -SWIPE_W) x = -SWIPE_W - band(-SWIPE_W - x);
  const now = performance.now(); sw.v = (e.clientX - sw.lastX) / Math.max(1, now - sw.lastT) * 1000; sw.lastX = e.clientX; sw.lastT = now;
  sw.x = x; setOffset(sw.row, x, false);
});
function endSwipe() {
  if (!sw) return;
  if (sw.dir === 'h') {
    // Schwung mitnehmen, aber erst ab einem echten Wisch, damit ein Zucken nichts öffnet
    const projected = Math.abs(sw.x - sw.base) < 24 ? sw.x : sw.x + (sw.v / 1000) * 0.99 / (1 - 0.99);
    setOffset(sw.row, projected < -SWIPE_W / 2 ? -SWIPE_W : 0, true);
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
  }
  sw = null;
}
document.addEventListener('pointerup', endSwipe);
document.addEventListener('pointercancel', endSwipe);
document.addEventListener('click', (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; } }, true);

/* ---------- Gedrückt halten und ziehen ---------- */

let drag = null;
document.addEventListener('pointerdown', (e) => {
  const item = e.target.closest('.reorder > .ro-item');
  if (!item || e.target.closest('[data-nodrag], input, textarea, select') || (e.pointerType === 'mouse' && e.button !== 0)) return;
  drag = { item, list: item.parentElement, x0: e.clientX, y0: e.clientY, active: false };
  drag.timer = setTimeout(startDrag, 350);
});
function startDrag() {
  if (!drag) return;
  const items = [...drag.list.children].filter((el) => el.classList.contains('ro-item'));
  const from = items.indexOf(drag.item), rects = items.map((el) => el.getBoundingClientRect()), r = rects[from];
  // Die anderen Zeilen rücken um die Höhe der gezogenen Zeile samt Abstand, auch wenn Zeilen unterschiedlich hoch sind
  const step = rects[from + 1] ? rects[from + 1].top - r.top : rects[from - 1] ? r.bottom - rects[from - 1].bottom : r.height;
  Object.assign(drag, { items, from, to: from, rects, step, active: true });
  drag.list.classList.add('is-dragging'); drag.item.classList.add('dragging');
  if (navigator.vibrate) navigator.vibrate(10);
}
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!drag.active) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { clearTimeout(drag.timer); drag = null; } return; }
  e.preventDefault();
  const { rects, from } = drag, r = rects[from];
  const dy = Math.max(rects[0].top - r.top - 8, Math.min(rects[rects.length - 1].bottom - r.bottom + 8, e.clientY - drag.y0));
  drag.item.style.transform = 'translateY(' + dy + 'px)';
  const center = r.top + r.height / 2 + dy;
  let to = 0; rects.forEach((q, j) => { if (j !== from && q.top + q.height / 2 < center) to++; });
  if (to === drag.to) return;
  drag.to = to;
  if (navigator.vibrate) navigator.vibrate(5);
  drag.items.forEach((el, j) => {
    if (j === from) return;
    const off = from < to && j > from && j <= to ? -drag.step : to < from && j >= to && j < from ? drag.step : 0;
    el.style.transform = off ? 'translateY(' + off + 'px)' : '';
  });
}, { passive: false });
// Solange gezogen wird, darf die Seite nicht scrollen
document.addEventListener('touchmove', (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.reorder > .ro-item')) e.preventDefault(); });
function endDrag() {
  if (!drag) return;
  clearTimeout(drag.timer);
  const d = drag; drag = null;
  if (!d.active) return;
  swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
  d.item.classList.remove('dragging'); d.item.classList.add('dropping');
  const R = d.rects, end = d.to > d.from ? R[d.to].bottom - R[d.from].bottom : d.to < d.from ? R[d.to].top - R[d.from].top : 0;
  d.item.style.transform = end ? 'translateY(' + end + 'px)' : '';
  setTimeout(() => { if (d.to !== d.from) reorderList(d.list.dataset.ro, d.from, d.to, d.list.dataset.tid); else { d.list.classList.remove('is-dragging'); d.item.classList.remove('dropping'); } }, 200);
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  if (el.tagName === 'LABEL') return;
  const act = el.dataset.act, d = el.dataset;
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  switch (act) {
    case 'tab': readInputsIntoRow(); ui.tab = d.id; ui.sheet = null; render(); window.scrollTo(0, 0); return;
    case 'open-session': ui.sheet = { type: 'session', id: d.id }; render(); return;
    case 'anim': ui.sheet = { type: 'anim', name: d.name, back: ui.sheet && ui.sheet.type !== 'anim' ? ui.sheet : undefined }; render(); return;
    case 'ro-move': reorderList(d.ro, +d.i, +d.i + +d.d, d.tid); return;
    case 'pre-swap': { if (blockedByDemo()) return; const t = nextTraining(); if (!t) return; ui.sheet = { type: 'pre-swap', tid: t.id, i: +d.i }; render(); return; }
    case 'pre-pick': {
      const u = lib().find((x) => x.id === d.id), t = trainingById(ui.sheet.tid); if (!u || !t) return;
      const o = ensureOverride(t), old = o.uebungen[ui.sheet.i];
      o.uebungen[ui.sheet.i] = JSON.parse(JSON.stringify(allPlanExercises().get(u.name) || exCopy(u)));
      ui.sheet = null; save(); render(); toast((old ? old.name + ' → ' : '') + u.name); return;
    }
    case 'pre-reset': D.settings.vorschau = null; save(); render(); toast('Wie im Plan'); return;
    case 'se-edit': { if (blockedByDemo()) return; const s = D.sessions.find((x) => x.id === d.id); if (!s || s.demo) return; ui.se = { id: s.id, draft: seDraftFrom(s), dirty: false }; ui.sheet = { type: 'se-edit' }; render(); return; }
    case 'se-new': if (blockedByDemo()) return; ui.sheet = { type: 'se-choose' }; render(); return;
    case 'se-from': { const t = d.id ? trainingById(d.id) : null; ui.se = { id: null, draft: seNewDraft(t), dirty: true }; ui.sheet = { type: 'se-edit' }; render(); return; }
    case 'se-lvl': readSE(); { const dr = ui.se.draft; dr[d.k] = dr[d.k] === +d.n ? null : +d.n; ui.se.dirty = true; } render(); return;
    case 'se-del-set': readSE(); ui.se.draft.exercises[+d.e].sets.splice(+d.s, 1); ui.se.dirty = true; render(); return;
    case 'se-add-set': { readSE(); const e = ui.se.draft.exercises[+d.e]; const last = e.sets.filter((x) => !x.warm).pop() || e.sets[e.sets.length - 1]; e.sets.push(isCardio(e) ? cardioPick(last || { min: 10 }) : { kg: last ? last.kg : 0, reps: last ? last.reps : 8, warm: false }); ui.se.dirty = true; render(); return; }
    case 'se-del-ex': readSE(); ui.se.draft.exercises.splice(+d.e, 1); ui.se.dirty = true; render(); return;
    case 'se-add-ex': readSE(); ui.sheet = { type: 'se-pick', back: { type: 'se-edit' } }; render(); return;
    case 'se-pick': { const u = lib().find((x) => x.id === d.id); if (!u) return; const def = allPlanExercises().get(u.name) || exCopy(u); ui.se.draft.exercises.push(Object.assign({ name: u.name, art: u.art, sets: seSets(def) }, u.art === 'cardio' ? { felder: cardioFelder(u) } : {})); ui.se.dirty = true; ui.sheet = { type: 'se-edit' }; render(); return; }
    case 'se-save': saveSE(); return;
    case 'se-cancel': leaveSE(); return;
    case 'del-session':
      ask('Dieses Training endgültig löschen? Es verschwindet auch aus der Analyse.', 'Löschen', { danger: true }).then((ok) => {
        if (!ok) return;
        D.sessions = D.sessions.filter((x) => x.id !== d.id || x.demo);
        ui.sheet = null; save(); render(); toast('Training gelöscht');
      });
      return;
    case 'close':
      if (ui.sheet && ui.sheet.type === 'se-edit') { leaveSE(); return; }
      if (ui.sheet && ui.sheet.type === 'plan') { readPlanInputs(); if (ui.draftDirty) { ask('Änderungen am Plan verwerfen?', 'Verwerfen', { danger: true }).then((ok) => { if (ok) { ui.draft = null; ui.sheet = null; render(); } }); return; } ui.draft = null; }
      ui.sheet = ui.sheet && ui.sheet.back ? ui.sheet.back : null; render(); return;
    case 'plan-new': if (D.plan && ui.tab === 'einstellungen') { ask('Einen neuen, leeren Plan erstellen? Dein jetziger Plan wird beim Speichern ersetzt, deine Trainings bleiben.', 'Neuer Plan').then((ok) => { if (ok) openPlanEditor(true); }); return; } openPlanEditor(true); return;
    case 'plan-edit': openPlanEditor(false); return;
    case 'plan-cancel': readPlanInputs(); if (ui.draftDirty) { ask('Änderungen am Plan verwerfen?', 'Verwerfen', { danger: true }).then((ok) => { if (ok) { ui.draft = null; ui.sheet = null; render(); } }); return; } ui.draft = null; ui.sheet = null; render(); return;
    case 'plan-save': savePlanDraft(); return;
    case 'pt-add': { readPlanInputs(); const used = new Set(ui.draft.trainings.map((t) => t.id)); let c = 65; while (used.has(String.fromCharCode(c))) c++; const id = String.fromCharCode(c); ui.draft.trainings.push({ id, name: 'Training ' + id, wochentage: [], uebungen: [] }); ui.draftDirty = true; render(); return; }
    case 'pt-del': { readPlanInputs(); const t = ui.draft.trainings[+d.t]; ask('Training „' + t.id + ' · ' + t.name + '“ aus dem Plan entfernen?', 'Entfernen', { danger: true }).then((ok) => { if (ok) { ui.draft.trainings.splice(+d.t, 1); ui.draftDirty = true; render(); } }); return; }
    case 'pe-add': readPlanInputs(); ui.sheet = { type: 'pick', t: +d.t, back: { type: 'plan' } }; render(); return;
    case 'pe-edit': { readPlanInputs(); const u = ui.draft.trainings[+d.t].uebungen[+d.i]; ui.sheet = { type: 'ex', target: { kind: 'plan', t: +d.t, i: +d.i }, form: Object.assign({}, u), back: { type: 'plan' } }; render(); return; }
    case 'pe-move': { readPlanInputs(); const list = ui.draft.trainings[+d.t].uebungen, i = +d.i, j = i + +d.d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; ui.draftDirty = true; render(); return; }
    case 'pe-del': readPlanInputs(); ui.draft.trainings[+d.t].uebungen.splice(+d.i, 1); ui.draftDirty = true; render(); return;
    case 'pick': { const u = lib().find((x) => x.id === d.id); if (!u) return; ui.draft.trainings[ui.sheet.t].uebungen.push(exCopy(u)); ui.draftDirty = true; ui.sheet = { type: 'plan' }; render(); toast(u.name + ' hinzugefügt'); return; }
    case 'library': ui.sheet = { type: 'library' }; render(); return;
    case 'lib-edit': { const u = lib().find((x) => x.id === d.id); if (!u) return; ui.sheet = { type: 'ex', target: { kind: 'lib', id: u.id }, form: Object.assign({}, u), back: ui.sheet }; render(); return; }
    case 'ex-new': ui.sheet = { type: 'ex', target: { kind: 'new', addTo: d.add != null ? +d.add : null }, form: { name: '', art: 'gewicht', gruppe: 'Sonstiges', saetze: 3, wdhMin: 8, wdhMax: 12, aufwaermsaetze: 0, startGewicht: 0, steigerung: 2.5, pause: null, notiz: '' }, back: ui.sheet }; render(); return;
    case 'f-art': readExForm(); ui.sheet.form.art = d.v; if (d.v === 'cardio') { if (!ui.sheet.form.felder) ui.sheet.form.felder = ['min', 'stufe']; if (!ui.sheet.form.dauer) ui.sheet.form.dauer = 10; if (!ui.sheet.form.gruppe || ui.sheet.form.gruppe === 'Sonstiges') ui.sheet.form.gruppe = 'Cardio'; } render(); return;
    case 'f-feld': { readExForm(); const f = ui.sheet.form, fe = (f.felder || ['min']).filter((k) => k !== d.k); if (fe.length === (f.felder || ['min']).length) fe.push(d.k); f.felder = fe; render(); return; }
    case 'ex-save': saveExForm(); return;
    case 'ex-del': { const id = ui.sheet.target.id; ask('Diese Übung aus dem Übungsspeicher löschen? Pläne und vergangene Trainings bleiben unverändert.', 'Löschen', { danger: true }).then((ok) => { if (ok) { D.library = lib().filter((x) => x.id !== id); save(); ui.sheet = ui.sheet.back; render(); } }); return; }
    case 'open-settings': ui.tab = 'einstellungen'; ui.sheet = null; render(); window.scrollTo(0, 0); return;
    case 'sample-plan-empty': ui.sheet = null; loadSamplePlan(); return;
    case 'sample-plan':
      if (blockedByDemo()) return;
      (D.plan ? ask('Beispielplan laden? Dein jetziger Plan wird ersetzt, deine Trainings bleiben.', 'Laden') : Promise.resolve(true))
        .then((ok) => { if (ok) { ui.sheet = null; loadSamplePlan(); } });
      return;
    case 'start': {
      if (blockedByDemo()) return;
      const t = trainingById(d.id); if (!t) return;
      unlockAudio();
      ui.sheet = { type: 'checkin', trainingId: t.id, schlaf: null, energie: null, tag: null }; render(); return;
    }
    case 'ci': ui.sheet[d.k] = +d.n; render(); return;
    case 'ci-start': case 'ci-skip': {
      const s = ui.sheet, t = trainingById(s.trainingId);
      startTraining(t, act === 'ci-start' ? s.schlaf : null, act === 'ci-start' ? s.energie : null, act === 'ci-start' ? s.tag : null);
      ui.sheet = null; render(); window.scrollTo(0, 0); return;
    }
    case 'goto': readInputsIntoRow(); A().cur = +d.i; save(); render(); return;
    case 'kg': case 'reps': {
      const ex = curEx(), i = curRowIndex(ex); if (i < 0) return;
      readInputsIntoRow();
      const r = ex.rows[i];
      if (act === 'kg') {
        const before = r.kg;
        r.kg = Math.max(0, Math.round((r.kg + parseFloat(d.d)) * 100) / 100);
        // offene Arbeitssätze danach mit gleichem Gewicht ziehen mit
        if (!r.warm) ex.rows.forEach((x, k) => { if (k > i && !x.done && !x.warm && x.kg === before) x.kg = r.kg; });
      } else r.reps = Math.max(0, r.reps + parseInt(d.d, 10));
      save(); render(); return;
    }
    case 'complete': readInputsIntoRow(); completeSet(); render(); return;
    case 'deload': {
      readInputsIntoRow();
      const ex = curEx(), step = ex.cfg.steigerung || 2.5;
      ex.rows.forEach((r) => { if (!r.done) r.kg = Math.max(0, roundTo(r.kg * 0.9, step)); });
      ex.deloaded = true; save(); render(); toast('Gewicht um 10 % gesenkt'); return;
    }
    case 'del-set': {
      readInputsIntoRow();
      const ex = curEx(), i = +d.i, r = ex.rows[i]; if (!r) return;
      ex.rows.splice(i, 1);
      if (r.warm) ex.warmManual = true;
      if (curRowIndex(ex) < 0) A().timer = null; // nichts mehr offen: keine Pause nötig
      save(); render(); toast(r.warm ? 'Aufwärmsatz entfernt' : 'Satz entfernt'); return;
    }
    case 'undo': ask('Diesen Satz wieder öffnen?', 'Öffnen').then((ok) => { if (ok) { undoSet(+d.i); render(); } }); return;
    case 'next': readInputsIntoRow(); nextExercise(); render(); window.scrollTo(0, 0); return;
    case 'add-set': {
      if (isCardio(curEx())) { readInputsIntoRow(); const ex = curEx(), ref = ex.rows[ex.rows.length - 1] || {}; ex.rows.push(Object.assign({}, ref, { done: false, prev: '–', t: undefined })); save(); render(); return; }
      ui.sheet = { type: 'add-set' }; render(); return;
    }
    case 'cd': {
      readInputsIntoRow();
      const ex = curEx(), r = ex.rows[curRowIndex(ex)]; if (!r) return;
      r[d.k] = Math.max(0, Math.round(((r[d.k] || 0) + parseFloat(d.d)) * 10) / 10);
      save(); render(); return;
    }
    case 'add': {
      const ex = curEx(), warm = d.warm === '1';
      const ref = [...ex.rows].reverse().find((r) => r.warm === warm) || ex.rows[ex.rows.length - 1] || { kg: ex.cfg.startGewicht, reps: ex.cfg.wdhMin };
      const row = { warm, kg: ref.kg, reps: ref.reps, done: false, prev: '–' };
      if (warm) { ex.warmManual = true; const firstWork = ex.rows.findIndex((r) => !r.warm); ex.rows.splice(firstWork < 0 ? ex.rows.length : firstWork, 0, row); } else ex.rows.push(row);
      ui.sheet = null; save(); render(); return;
    }
    case 't-minus': if (A().timer) { A().timer.endAt -= 15000; save(); tick(); } return;
    case 't-plus':
      if (A().timer) { const tm = A().timer; const rem = Math.max(0, tm.endAt - Date.now()); tm.endAt = Date.now() + rem + 15000; tm.total = Math.max(tm.total, Math.ceil((rem + 15000) / 1000)); tm.rang = false; }
      else { A().timer = { endAt: Date.now() + 15000, total: 15, rang: false }; }
      save(); tick(); return;
    case 't-skip': A().timer = null; save(); tick(); return;
    case 'ex-menu': readInputsIntoRow(); save(); ui.sheet = { type: 'ex-menu' }; render(); return;
    case 'swap-open': readInputsIntoRow(); save(); ui.sheet = { type: 'swap', art: 'gewicht' }; render(); return;
    case 'swap-art': ui.sheet.art = d.v; { const v = $('#in-custom') ? $('#in-custom').value : ''; render(); if ($('#in-custom')) $('#in-custom').value = v; } return;
    case 'swap': case 'swap-custom': {
      let def;
      if (act === 'swap') {
        // Steht die Übung im Plan, gelten dessen Sätze und Wiederholungen, sonst die aus dem Speicher
        const u = lib().find((x) => x.id === d.id);
        if (u) def = allPlanExercises().get(u.name) || exCopy(u);
      }
      else {
        const name = ($('#in-custom').value || '').trim();
        if (!name) { toast('Bitte einen Namen eingeben'); return; }
        const last = lastPerformance(name);
        const known = lib().find((x) => x.name.toLowerCase() === name.toLowerCase());
        def = known ? exCopy(known) : { name, art: last ? last.art : ui.sheet.art, saetze: 3, wdhMin: 8, wdhMax: 12, steigerung: 2.5, startGewicht: 0, aufwaermsaetze: 0, pause: null, notiz: '' };
        if (!known) { lib().push(Object.assign({ id: uid(), gruppe: 'Sonstiges' }, exCopy(def))); }
      }
      if (!def) return;
      const a = A(), old = curEx(), neu = buildExercise(def);
      if (old.rows.some((r) => r.done)) { old.rows = old.rows.filter((r) => r.done); a.exercises.splice(a.cur + 1, 0, neu); a.cur++; }
      else a.exercises[a.cur] = neu;
      applyWarmups(a.exercises);
      a.timer = null; ui.sheet = null; save(); render(); toast('Getauscht: ' + neu.name); return;
    }
    case 'order-open': readInputsIntoRow(); save(); ui.sheet = { type: 'order' }; render(); return;
    case 'move': {
      const a = A(), i = +d.i, j = i + +d.d; if (j < 0 || j >= a.exercises.length) return;
      const curId = curEx().id;
      [a.exercises[i], a.exercises[j]] = [a.exercises[j], a.exercises[i]];
      a.cur = a.exercises.findIndex((e) => e.id === curId);
      save(); render(); return;
    }
    case 'edit-note': ui.sheet = { type: 'note' }; render(); return;
    case 'note-save': D.notes[curEx().name] = $('#in-note').value.trim(); ui.sheet = null; save(); render(); return;
    case 'pause-open': ui.sheet = { type: 'pause', sec: pauseFor(curEx()) }; render(); return;
    case 'pause-step': { const v = parseInt($('#in-pause').value, 10) || ui.sheet.sec; ui.sheet.sec = Math.max(15, Math.min(900, v + parseInt(d.d, 10))); render(); return; }
    case 'pause-save': { const v = parseInt($('#in-pause').value, 10); if (v >= 15) D.settings.pauseUebung[curEx().name] = Math.min(900, v); ui.sheet = null; save(); render(); toast('Pause gespeichert'); return; }
    case 'remove-set': {
      const ex = curEx(); let k = -1;
      for (let i = ex.rows.length - 1; i >= 0; i--) if (!ex.rows[i].done) { k = i; break; }
      if (k < 0) { toast('Kein offener Satz'); return; }
      ex.rows.splice(k, 1); ui.sheet = null; save(); render(); return;
    }
    case 'skip-ex': {
      readInputsIntoRow();
      const a = A(); const n = a.exercises.findIndex((e, i) => i > a.cur && !exDone(e));
      ui.sheet = null;
      if (n < 0) { toast('Das ist die letzte offene Übung'); render(); return; }
      a.cur = n; a.timer = null; save(); render(); return;
    }
    case 'finish': readInputsIntoRow(); if (!A().endAt) A().endAt = Date.now(); ui.sheet = null; ui.finishing = true; ui.stars = 0; save(); render(); window.scrollTo(0, 0); return;
    case 'back-to-workout': delete A().endAt; save(); ui.finishing = false; render(); return;
    case 'abort':
      ask('Training abbrechen? Die Sätze dieses Trainings werden nicht gespeichert.', 'Abbrechen', { danger: true, cancel: 'Weiter trainieren' })
        .then((ok) => { if (ok) { D.active = null; ui.sheet = null; save(); releaseWakeLock(); render(); } });
      return;
    case 'star': ui.stars = +d.n; render(); return;
    case 'save-session': {
      if (!ui.stars) return;
      const doSave = () => { ui.prs = finishSession(); ui.saved = true; ui.finishing = false; render(); };
      if (!A().exercises.some((e) => e.rows.some((r) => r.done))) ask('Du hast noch keinen Satz abgeschlossen. Trotzdem speichern?', 'Speichern').then((ok) => { if (ok) doSave(); });
      else doSave();
      return;
    }
    case 'done': ui.saved = false; ui.prs = null; render(); window.scrollTo(0, 0); return;
    case 'backup': exportBackup(); return;
    case 'export-plan': exportPlan(); return;
    case 'demo-load': loadDemo(); return;
    case 'demo-remove': ask('Beispieldaten entfernen? Der Beispielplan bleibt, damit du direkt loslegen kannst. Du kannst aber auch deinen eigenen Plan importieren.', 'Entfernen', { danger: true }).then((ok) => { if (ok) removeDemo(); }); return;
    case 'analyse-ex': return;
    case 'w-step': { const inp = $('#in-weight'); const v = parseNum(inp.value) ?? 75; inp.value = fmtKg(Math.max(0, Math.round((v + parseFloat(d.d)) * 10) / 10)); return; }
    case 'w-save': {
      if (blockedByDemo()) return;
      const v = parseNum($('#in-weight').value);
      if (v == null || v < 20 || v > 400) { toast('Bitte ein gültiges Gewicht eingeben'); return; }
      const today = dayKey(Date.now()); D.weights = D.weights.filter((w) => w.date !== today);
      D.weights.push({ date: today, kg: Math.round(v * 10) / 10 }); D.weights.sort((a, b) => (a.date < b.date ? -1 : 1));
      save(); render(); toast('Gewicht gespeichert'); return;
    }
    case 'w-del': if (blockedByDemo()) return; ask('Eintrag löschen?', 'Löschen', { danger: true }).then((ok) => { if (ok) { D.weights = D.weights.filter((w) => w.date !== d.date); save(); render(); } }); return;
    case 'goal-save': { if (blockedByDemo()) return; const v =parseNum($('#in-goal').value); D.settings.zielGewicht = v && v > 20 ? v : null; save(); render(); toast(v ? 'Ziel gespeichert' : 'Ziel entfernt'); return; }
    case 'modus': D.settings.modus = d.v; save(); render(); return;
    case 'set-next': D.settings.naechstes = d.id; save(); render(); return;
    case 'wday': { const t = D.plan.trainings[+d.t]; const i = t.wochentage.indexOf(d.d); if (i >= 0) t.wochentage.splice(i, 1); else t.wochentage.push(d.d); save(); render(); return; }
    case 'def-pause': D.settings.pauseSek = Math.max(15, Math.min(900, D.settings.pauseSek + parseInt(d.d, 10))); save(); render(); return;
    case 'test-ton': { unlockAudio(); const was = D.settings.ton; D.settings.ton = true; setTimeout(() => { ring(); D.settings.ton = was; }, 50); return; }
    case 'wipe':
      ask('Wirklich alle Daten löschen? Trainings, Gewicht und Plan sind danach weg. Erstelle vorher eine Sicherung.', 'Weiter', { danger: true })
        .then((ok) => ok && ask('Letzte Rückfrage: Alles löschen?', 'Alles löschen', { danger: true }))
        .then((ok) => { if (ok) { D = emptyData(); save(); ui.sheet = null; ui.saved = false; ui.finishing = false; ui.tab = 'training'; render(); window.scrollTo(0, 0); toast('Alle Daten gelöscht'); } });
      return;
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target, act = el.dataset && el.dataset.act;
  if (act === 'import-plan') { if (hasDemo()) { el.value = ''; blockedByDemo(); return; } ui.sheet = null; importPlan(el); }
  else if (act === 'import-backup') importBackup(el);
  else if (act === 'analyse-ex') { ui.analyseEx = el.value; render(); }
  else if (act === 'ton') { D.settings.ton = el.checked; save(); }
  else if (act === 'auto-warm') { D.settings.autoWarm = el.checked; save(); render(); }
  else if (act === 'kraft-gewicht') { D.settings.kraftGewicht = el.checked; save(); render(); }
  else if (el.id === 'in-kg' || el.id === 'in-reps') { readInputsIntoRow(); save(); render(); }
});
document.addEventListener('input', (ev) => { if (ev.target.id === 'ex-q') filterExList(ev.target.value); else if (ev.target.id === 'in-sess-note') ui.sessNote = ev.target.value; });
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && (ev.target.id === 'in-kg' || ev.target.id === 'in-reps')) ev.target.blur();
  if (ev.key === 'Escape' && ui.sheet) { if (ui.sheet.type === 'se-edit') { leaveSE(); return; } ui.sheet = ui.sheet.back || null; render(); }
});

/* ---------- Start ---------- */

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // Neue Version: sobald der neue Service Worker übernimmt, einmal neu laden, damit sie gleich sichtbar ist
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    if (!D.active || confirmSafeReload()) location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((reg) => { reg.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); }); })
    .catch(() => {});
}
// Während eines Trainings ist alles gespeichert, ein Neuladen verliert nichts. Nur offene Eingabefelder übernehmen.
function confirmSafeReload() { readInputsIntoRow(); save(); return true; }
(async function init() {
  // Kein automatisches Laden: eine leere App zeigt die Auswahl „Plan importieren“ oder „Beispieldaten laden“
  if (D.active) requestWakeLock();
  render();
})();
