/* Trainingsbuch – Übungs-Animationen
   12 Übungen laufen als 3D-Animation (siehe „3D-Übungen“ unten), alle anderen als Strichfigur.
   Strichfigur aus Gelenkpunkten. Jede Übung beschreibt ihre Bewegung als Funktion f(t) für t von 0 (Start) bis 1 (Endstellung).
   Seitenansicht: die Figur schaut nach rechts. Vorderansicht: für Bewegungen zur Seite (Seitheben, Abduktoren …).
   Winkel in Grad, 0 = nach rechts, 90 = nach unten (Bildschirmkoordinaten). Boden bei y = 150. */
'use strict';

const LEN = { T: 50, U: 29, F: 27, TH: 42, SH: 40, FT: 13, NK: 6, HR: 9 };
const RAD = Math.PI / 180;
const pol = (o, a, l) => [o[0] + Math.cos(a * RAD) * l, o[1] + Math.sin(a * RAD) * l];
const mix = (a, b, t) => a + (b - a) * t;
const mixP = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
// Zwei Glieder zwischen a und b; bend wählt die Seite des mittleren Gelenks (+1 / −1)
function ik(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dir = Math.atan2(dy, dx);
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy)));
  const off = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return [a[0] + Math.cos(dir + bend * off) * l1, a[1] + Math.sin(dir + bend * off) * l1];
}
const f1 = (n) => n.toFixed(1);
const M = (p) => 'M' + f1(p[0]) + ' ' + f1(p[1]);
const Lp = (p) => 'L' + f1(p[0]) + ' ' + f1(p[1]);
const seg = (...pts) => pts.map((p, i) => (i ? Lp(p) : M(p))).join('');

/* ---------- Geräte ---------- */
const G = {
  ground: () => '<path d="M0 150H200" class="ground"/>',
  plate: (p, r = 13) => '<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="' + r + '" class="plate"/><circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="2.5" class="hub"/>',
  db: (p) => '<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="7" class="plate"/><circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="2" class="hub"/>',
  dbV: (p, a = 90) => { const e1 = pol(p, a, 10), e2 = pol(p, a + 180, 10); return '<path d="' + seg(e1, e2) + '" class="dbbar"/><path d="' + seg(pol(e1, a, 2), pol(e1, a + 180, 3)) + seg(pol(e2, a, 3), pol(e2, a + 180, 2)) + '" class="dbend"/>'; },
  kb: (p) => '<path d="' + M([p[0] - 5, p[1] + 3]) + 'Q' + f1(p[0]) + ' ' + f1(p[1] - 7) + ' ' + f1(p[0] + 5) + ' ' + f1(p[1] + 3) + '" class="kbh"/><circle cx="' + f1(p[0]) + '" cy="' + f1(p[1] + 10) + '" r="8" class="plate"/>',
  pad: (a, b, w = 8) => '<path d="' + seg(a, b) + '" class="pad" style="stroke-width:' + w + '"/>',
  frame: (...pts) => '<path d="' + seg(...pts) + '" class="frame"/>',
  thin: (...pts) => '<path d="' + seg(...pts) + '" class="frame thin"/>',
  cable: (a, b) => '<path d="' + seg(a, b) + '" class="cable"/>',
  wheel: (p) => '<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="4.5" class="wheel"/>',
  stack: (x, y, lift) => '<rect x="' + f1(x - 10) + '" y="' + f1(y - lift) + '" width="20" height="26" rx="3" class="stack"/>',
  handle: (p, a = 90, l = 7) => '<path d="' + seg(pol(p, a, l), pol(p, a + 180, l)) + '" class="grip"/>',
  bar: (p, a = 0, l = 22) => '<path d="' + seg(pol(p, a, l), pol(p, a + 180, l)) + '" class="grip"/>',
  rope: (p) => '<path d="' + seg([p[0] - 4, p[1] + 6], p, [p[0] + 4, p[1] + 6]) + '" class="grip"/>',
  box: (x, y, w, h) => '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '" rx="3" class="boxg"/>',
  rail: (x, y1, y2) => '<path d="M' + f1(x) + ' ' + f1(y1) + 'V' + f1(y2) + '" class="frame thin"/>'
};
// Bank: Polster als Linie, Füße zum Boden
const bench = (a, b, legs) => G.pad(a, b) + (legs || []).map((x) => { const t = (x - a[0]) / (b[0] - a[0]); const y = mix(a[1], b[1], t) + 4; return G.thin([x, y], [x, 150]); }).join('');
// Kabelzug-Säule rechts oder links mit Rolle
const tower = (x, top) => G.frame([x, 150], [x, top]);

/* ---------- Figur, Seitenansicht ---------- */
// Beine über die Fußposition (Knie nach vorn), Arme über die Handposition
function legTo(hip, ankle, kneeFwd = true, toeA = 8) {
  const k = ik(hip, ankle, LEN.TH, LEN.SH, kneeFwd ? (ankle[1] > hip[1] ? -1 : 1) : (ankle[1] > hip[1] ? 1 : -1));
  return { k, a: ankle, toe: pol(ankle, toeA, LEN.FT) };
}
const legL = (hip, ankle) => legTo(hip, ankle, false, 172); // Figur schaut nach links
const legAng = (hip, th, sh, ft = 8) => { const k = pol(hip, th, LEN.TH), a = pol(k, sh, LEN.SH); return { k, a, toe: pol(a, ft, LEN.FT) }; };
const armTo = (sh, hand, bend) => ({ e: ik(sh, hand, LEN.U, LEN.F, bend), h: hand });
const armAng = (sh, ua, fa) => { const e = pol(sh, ua, LEN.U); return { e, h: pol(e, fa, LEN.F) }; };
const body = (hip, ta) => ({ hip, sh: pol(hip, ta, LEN.T), hd: ta });

/* ---------- Figur, Vorderansicht ---------- */
// Becken p, Oberkörper aufrecht; Arme und Beine je Seite (r = rechts im Bild, l = links)
function frontBody(p, lean = 0, tw = 1) {
  const neck = [p[0] + lean, p[1] - LEN.T];
  return { p, neck, shR: [neck[0] + 17 * tw, neck[1] + 3], shL: [neck[0] - 17 * tw, neck[1] + 3], hR: [p[0] + 9, p[1]], hL: [p[0] - 9, p[1]] };
}
const armF = (sh, hand, outward) => ({ e: ik(sh, hand, LEN.U, LEN.F, outward), h: hand });

/* ---------- Zeichnen ---------- */
function drawSide(R) {
  const lim = (L, cls) => (L ? '<path d="' + seg(R.hip, L.k, L.a, L.toe) + '" class="' + cls + '"/>' : '');
  const arm = (A, cls) => (A ? '<path d="' + seg(R.sh, A.e, A.h) + '" class="' + cls + '"/>' : '');
  const nk = pol(R.sh, R.hd, LEN.NK), head = pol(nk, R.hd, LEN.HR);
  return (R.fA || []).map((A) => arm(A, 'limb far')).join('') + (R.fL || []).map((L) => lim(L, 'limb far')).join('') + (R.back || '') +
    (R.L || []).map((L) => lim(L, 'limb')).join('') +
    '<path d="' + seg(R.hip, R.sh, nk) + '" class="torso"/><circle cx="' + f1(head[0]) + '" cy="' + f1(head[1]) + '" r="' + LEN.HR + '" class="head"/>' +
    (R.mid || '') + (R.A || []).map((A) => arm(A, 'limb arm')).join('') + (R.front || '');
}
function drawFront(R) {
  const B = R.B, legs = (R.legs || []).map((L) => '<path d="' + seg(L.hip, L.k, L.a, L.toe) + '" class="limb"/>').join('');
  const arms = (R.arms || []).map((A) => '<path d="' + seg(A.s, A.e, A.h) + '" class="limb arm"/>').join('');
  const head = [B.neck[0], B.neck[1] - LEN.NK - LEN.HR];
  return (R.back || '') + legs + '<path d="' + seg(B.hL, B.hR) + '" class="hips"/><path d="' + seg(B.p, B.neck) + '" class="torso"/><path d="' + seg(B.shL, B.shR) + '" class="shoulders"/>' +
    '<circle cx="' + f1(head[0]) + '" cy="' + f1(head[1]) + '" r="' + LEN.HR + '" class="head"/>' + (R.mid || '') + arms + (R.front || '');
}
const STAND_A = [96, 145]; // Knöchel beim Stehen

/* ---------- Bausteine für ähnliche Übungen ---------- */
// Stehend, aufrecht, Hände bewegen sich (Curls, Drücken über Kopf, Frontheben …)
function standArms(hA, hB, bend, gear, opt = {}) {
  return (t) => {
    const hip = opt.hip ? mixP(opt.hip[0], opt.hip[1], t) : [96, 63];
    const R = body(hip, opt.torso ? mix(opt.torso[0], opt.torso[1], t) : -90);
    R.L = [legTo(R.hip, STAND_A)];
    const h = mixP(hA, hB, t);
    R.A = [armTo(R.sh, h, bend)];
    const g = gear ? gear(R, t, h) : {};
    return Object.assign(R, g);
  };
}
// Liegend auf der Bank, Kopf links. angle: 0 flach, >0 Schrägbank, <0 Negativ
function benchLie(angle, hA, hB, bend, gearFn) {
  return (t) => {
    const ta = 180 + angle, hip = angle > 0 ? [108, 106] : angle < 0 ? [118, 88] : [110, 95];
    const R = body(hip, ta);
    R.hd = ta;
    R.L = angle < 0 ? [legTo(hip, [150, 112], false, 70)] : [legTo(hip, [150, 145], true, 8)];
    const h = mixP(hA, hB, t);
    R.A = [armTo(R.sh, h, bend)];
    const n = pol([0, 0], ta + 90, 1);
    const a = add(R.hip, [n[0] * 8, n[1] * 8]), b = add(pol(R.sh, ta, 18), [n[0] * 8, n[1] * 8]);
    R.back = (angle > 0 ? G.pad([hip[0] + 4, hip[1] + 8], [hip[0] + 26, hip[1] + 8]) : '') + G.pad(angle > 0 ? [a[0] + 4, a[1]] : a, b) +
      G.thin([mix(a[0], b[0], 0.2), mix(a[1], b[1], 0.2) + 4], [mix(a[0], b[0], 0.2), 150]) + G.thin([mix(a[0], b[0], 0.85), mix(a[1], b[1], 0.85) + 4], [mix(a[0], b[0], 0.85), 150]) +
      (angle < 0 ? G.frame([150, 104], [150, 150]) + '<circle cx="150" cy="110" r="5" class="pad2"/>' : '');
    Object.assign(R, gearFn ? gearFn(R, t, h) : {});
    return R;
  };
}
// Sitzend aufrecht (Bank oder Maschine), Füße am Boden
function seated(ta, armsFn, gearFn, opt = {}) {
  return (t) => {
    const hip = opt.hip || [82, 108];
    const R = body(hip, typeof ta === 'function' ? ta(t) : ta);
    R.L = [legTo(hip, opt.ankle || [124, 145])];
    Object.assign(R, armsFn(R, t));
    R.back = (opt.seat === false ? '' : G.pad([hip[0] - 18, hip[1] + 7], [hip[0] + 16, hip[1] + 7]) + G.thin([hip[0] - 2, hip[1] + 11], [hip[0] - 2, 150])) + (opt.backrest ? opt.backrest(R) : '') + (R.back || '');
    Object.assign(R, gearFn ? gearFn(R, t) : {}, { back: R.back + (gearFn ? gearFn(R, t).back || '' : '') });
    return R;
  };
}
// Hüftbeuge im Stand: Hüfte nach hinten, Oberkörper nach vorn, Knie leicht gebeugt
function hinge(hipA, hipB, taA, taB, handFn, gear, opt = {}) {
  return (t) => {
    const R = body(mixP(hipA, hipB, t), mix(taA, taB, t));
    R.hd = mix(taA, taB, t) + (opt.headUp || 0) * t;
    R.L = [legTo(R.hip, opt.ankle || STAND_A)];
    const arms = handFn(R, t);
    Object.assign(R, arms);
    Object.assign(R, gear ? gear(R, t) : {});
    return R;
  };
}

/* ---------- Die Übungen ---------- */
const Q = {}; // Name → { view, f, tm, phases, cues }
const P_PUSH = ['Drücken', 'Kurz halten', 'Langsam ablassen', 'Unten'];
const P_PULL = ['Ziehen', 'Kurz halten', 'Langsam zurück', 'Arme lang'];
const P_DOWN = ['Langsam runter', 'Unten', 'Hochdrücken', 'Oben'];
const P_LIFT = ['Anheben', 'Kurz halten', 'Langsam senken', 'Unten'];
const P_CURL = ['Beugen', 'Kurz halten', 'Langsam strecken', 'Arm lang'];
const TM_ECC = [1500, 300, 1100, 400]; // erst langsam nachgeben, dann kraftvoll zurück
const V_STAND = '0 -30 200 186', V_HIGH = '0 -60 200 216', V_LOW = '0 20 200 140';

/* Brust */
const barF = (R, t, h) => ({ front: G.plate(h) });
const dbF = (R, t, h) => ({ front: G.db(h) });
Q['Bankdrücken'] = { view: V_LOW, f: benchLie(0, [66, 42], [76, 84], 1, barF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Augen etwa unter der Stange, Füße fest am Boden, Gesäß bleibt auf der Bank.', 'Stange etwas breiter als schulterbreit greifen, Schulterblätter zusammen und nach unten ziehen.', 'Stange kontrolliert zur unteren Brust senken, die Ellbogen zeigen schräg nach unten, nicht zur Seite.', 'Nach oben drücken, bis die Arme gestreckt sind, ohne die Ellbogen hart durchzudrücken.'] };
Q['Bankdrücken (KH)'] = { view: V_LOW, f: benchLie(0, [64, 42], [72, 86], 1, dbF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Mit den Kurzhanteln auf den Oberschenkeln hinsetzen und gemeinsam nach hinten ablegen.', 'Schulterblätter zusammen, Füße fest am Boden.', 'Hanteln seitlich der Brust senken, Unterarme bleiben senkrecht.', 'Nach oben drücken, oben kommen die Hanteln etwas zusammen, ohne aneinanderzuschlagen.'] };
Q['Schrägbankdrücken (LH)'] = { view: '0 0 200 160', f: benchLie(35, [70, 20], [76, 70], 1, barF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Bank auf etwa 30 bis 45 Grad stellen, steiler verlagert die Arbeit auf die vorderen Schultern.', 'Schulterblätter zurück, Rücken bleibt an der Lehne, Füße fest am Boden.', 'Stange kontrolliert zur oberen Brust senken.', 'Senkrecht nach oben drücken, ohne die Ellbogen durchzudrücken.'] };
Q['Schrägbankdrücken (KH)'] = { view: '0 0 200 160', f: benchLie(35, [68, 20], [72, 72], 1, dbF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Bank auf etwa 30 Grad stellen, Füße fest auf den Boden.', 'Schulterblätter zusammenziehen und auf der Bank lassen.', 'Hanteln langsam seitlich neben die obere Brust senken. Ellbogen bleiben unter den Handgelenken.', 'Nach oben drücken, bis die Arme gestreckt über der Brust stehen.'] };
Q['Negativbankdrücken'] = { view: V_LOW, f: benchLie(-15, [62, 34], [74, 82], 1, barF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Beine sicher unter den Polstern einhaken, erst dann zurücklegen.', 'Nur mit Sicherung oder Helfer trainieren, weil der Kopf tiefer liegt.', 'Stange zur unteren Brust senken.', 'Kontrolliert nach oben drücken.'] };
Q['Bankdrücken (Multipresse)'] = { view: V_LOW, f: (t) => { const R = benchLie(0, [70, 42], [76, 84], 1)(t); R.back = G.rail(66, 20, 150) + G.rail(86, 20, 150) + R.back; R.front = G.plate(R.A[0].h); return R; }, phases: P_DOWN, tm: TM_ECC,
  cues: ['Bank so stellen, dass die Stange über der unteren Brust läuft.', 'Sicherheitsstopps knapp unter Brusthöhe einstellen.', 'Stange kontrolliert zur Brust senken, Schulterblätter bleiben zurück.', 'Nach oben drücken, ohne die Ellbogen durchzudrücken.'] };
const pressMachine = (hA, hB, ta, lever) => seated(ta, (R, t) => { const h = mixP(hA, hB, t); return { A: [armTo(R.sh, h, 1)], front: G.handle(h) }; },
  (R, t) => ({ back: G.pad([R.hip[0] - 14, R.hip[1] - 4], pol([R.hip[0] - 12, R.hip[1] - 4], ta - 2, 50)) + G.frame([170, 150], [170, 30]) + G.thin(lever, R.A[0].h) + G.stack(170, 120, t * 16) }));
Q['Brustpresse (Maschine)'] = { view: '0 0 200 160', f: pressMachine([88, 66], [128, 64], -95, [160, 30]), phases: P_PUSH,
  cues: ['Flach auf die Bank legen, sodass die Griffe knapp unterhalb der Schulterhöhe über der Brust sind.', 'Kopf, Schultern und Gesäß liegen auf, die Füße stehen fest auf dem Boden.', 'Schulterblätter nach hinten und unten ziehen und so auf der Bank lassen.', 'Griffe nach oben drücken, bis die Arme fast gestreckt sind. Handgelenke gerade halten.', 'Langsam senken, bis die Griffe knapp über der Brust sind.'] };
Q['Schrägbank-Brustpresse (Maschine)'] = { view: '0 -10 200 170', f: pressMachine([86, 58], [120, 26], -100, [165, 0]), phases: P_PUSH,
  cues: ['Sitz so einstellen, dass die Griffe etwa auf Höhe der oberen Brust sind.', 'Rücken an der Lehne, Schulterblätter zurück.', 'Schräg nach oben drücken, bis die Arme fast gestreckt sind.', 'Langsam zurückführen, nicht ablegen.'] };
// Butterfly: von vorn gesehen. Oberarme etwa waagerecht, Unterarme an den Polstern, die Arme kommen vor der Brust zusammen
const seatFront = (B) => [{ hip: B.hR, k: [B.hR[0] + 6, 112], a: [B.hR[0] + 8, 146], toe: [B.hR[0] + 16, 148] }, { hip: B.hL, k: [B.hL[0] - 6, 112], a: [B.hL[0] - 8, 146], toe: [B.hL[0] - 16, 148] }];
Q['Butterfly (Maschine)'] = { view: '0 -10 200 166', f: (t) => {
  const B = frontBody([100, 100]), k = ease(t), R = { fv: true, B, legs: seatFront(B) };
  const eR = [B.shR[0] + mix(27, 6, k), B.shR[1] + 3], eL = [B.shL[0] - mix(27, 6, k), B.shL[1] + 3];
  const hR = [mix(eR[0], 106, k), eR[1] - 24], hL = [mix(eL[0], 94, k), eL[1] - 24];
  R.arms = [{ s: B.shR, e: eR, h: hR }, { s: B.shL, e: eL, h: hL }];
  R.back = G.pad([80, 106], [120, 106]) + G.thin([100, 110], [100, 150]) + G.frame([28, 150], [28, 10], [172, 10], [172, 150]);
  R.front = [[eR, hR], [eL, hL]].map(([e, h]) => '<path d="' + seg(e, h) + '" class="pad" style="stroke-width:5;opacity:.55"/>').join('');
  return R;
}, phases: ['Zusammenführen', 'Kurz halten', 'Langsam öffnen', 'Offen'],
  cues: ['Sitz so einstellen, dass die Oberarme etwa waagerecht sind.', 'Rücken an der Lehne, Schultern bleiben unten.', 'Die Arme vor der Brust zusammenführen, die Ellbogen leicht gebeugt.', 'Langsam öffnen, nur so weit, wie es sich in der Brust angenehm dehnt.'] };
// Fliegende: Arme gehen von oben nach außen. Von der Seite: Hand sinkt neben der Schulter ab.
Q['Fliegende (KH)'] = { view: V_LOW, f: benchLie(0, [64, 44], [62, 86], 1, (R, t, h) => ({ front: G.db(h) })), phases: ['Langsam öffnen', 'Unten', 'Zusammenführen', 'Oben'], tm: TM_ECC,
  cues: ['Ellbogen leicht gebeugt lassen und diesen Winkel die ganze Zeit halten.', 'Hanteln in einem Bogen seitlich nach unten führen, bis die Oberarme etwa auf Höhe der Brust sind.', 'Nicht tiefer gehen, als es sich in der Schulter angenehm anfühlt.', 'Im selben Bogen wieder über der Brust zusammenführen.'] };
// Vorderansicht: Kabelzug über Kreuz
function frontStand(armsFn, backFn, opt = {}) {
  return (t) => {
    const B = frontBody(opt.p || [100, 68], 0, 1);
    const legs = [{ hip: B.hR, k: [B.hR[0] + 2, 107], a: [B.hR[0] + 4, 146], toe: [B.hR[0] + 12, 148] }, { hip: B.hL, k: [B.hL[0] - 2, 107], a: [B.hL[0] - 4, 146], toe: [B.hL[0] - 12, 148] }];
    const R = { fv: true, B, legs };
    Object.assign(R, armsFn(B, t));
    R.back = (backFn ? backFn(B, t, R) : '') + (R.back || '');
    return R;
  };
}
Q['Cable Crossover'] = { view: '0 -40 200 196', f: frontStand((B, t) => {
  const k = ease(t), hR = [mix(162, 106, k), mix(24, 58, k)], hL = [mix(38, 94, k), mix(24, 58, k)];
  return { arms: [{ s: B.shR, ...armF(B.shR, hR, -1) }, { s: B.shL, ...armF(B.shL, hL, 1) }], front: G.handle(hR, 90, 4) + G.handle(hL, 90, 4) };
}, (B, t, R) => tower(190, -34) + tower(10, -34) + G.wheel([186, -30]) + G.wheel([14, -30]) + G.cable([186, -30], R.arms[0].h) + G.cable([14, -30], R.arms[1].h)), phases: ['Zusammenführen', 'Kurz halten', 'Langsam öffnen', 'Offen'],
  cues: ['Rollen oben einstellen, ein Schritt nach vorn, leichte Schrittstellung, Oberkörper leicht vorgeneigt.', 'Ellbogen leicht gebeugt und den Winkel halten.', 'Griffe in einem Bogen nach vorn unten vor dem Körper zusammenführen.', 'Langsam öffnen, bis die Arme etwa auf Schulterlinie sind.'] };
Q['Kabelzug-Fliegende von unten'] = { view: '0 -30 200 186', f: frontStand((B, t) => {
  const k = ease(t), hR = [mix(152, 106, k), mix(84, 36, k)], hL = [mix(48, 94, k), mix(84, 36, k)];
  return { arms: [{ s: B.shR, ...armF(B.shR, hR, -1) }, { s: B.shL, ...armF(B.shL, hL, 1) }], front: G.handle(hR, 90, 4) + G.handle(hL, 90, 4) };
}, (B, t, R) => tower(190, 100) + tower(10, 100) + G.wheel([186, 138]) + G.wheel([14, 138]) + G.cable([186, 138], R.arms[0].h) + G.cable([14, 138], R.arms[1].h)), phases: ['Nach oben führen', 'Kurz halten', 'Langsam zurück', 'Unten'],
  cues: ['Rollen unten einstellen, mittig stehen, Brust aufrecht.', 'Ellbogen leicht gebeugt und den Winkel halten.', 'Griffe in einem Bogen nach vorn oben bis etwa auf Brusthöhe führen.', 'Langsam zurück, Schultern bleiben unten.'] };
Q['Überzüge (KH)'] = { view: '-20 20 220 140', f: benchLie(0, [66, 42], [10, 86], -1, (R, t, h) => ({ front: G.dbV(h, 0) })), phases: ['Langsam nach hinten', 'Dehnen', 'Zurückziehen', 'Über der Brust'], tm: TM_ECC,
  cues: ['Kurzhantel mit beiden Händen am oberen Ende fassen, Arme leicht gebeugt.', 'Hantel in einem Bogen hinter den Kopf senken, bis du eine Dehnung in Brust und Rücken spürst.', 'Rücken bleibt flach auf der Bank, kein Hohlkreuz.', 'Im selben Bogen zurück über die Brust führen.'] };
Q['Dips'] = { view: '0 -40 200 196', f: (t) => {
  const k = ease(t), hip = mixP([94, 46], [76, 76], k), R = body(hip, mix(-88, -70, k));
  R.L = [legAng(hip, mix(96, 104, k), mix(168, 172, k), 260)];
  const hand = [100, 50];
  R.A = [armTo(R.sh, hand, 1)];
  R.back = G.frame([132, 150], [132, 50], [80, 50]);
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Am Barren abstützen, Arme gestreckt, Schultern weg von den Ohren.', 'Oberkörper leicht nach vorn neigen, so arbeitet die Brust mehr.', 'Langsam absenken, bis die Oberarme etwa waagerecht sind; tiefer nur, wenn die Schultern es schmerzfrei zulassen.', 'Kontrolliert wieder hochdrücken.'] };
Q['Liegestütze'] = { view: '0 40 200 120', f: (t) => {
  const k = t, toe = [168, 147], hand = [72, 146];
  const sh = [mix(74, 76, k), mix(98, 126, k)], hip = [mix(124, 126, k), mix(112, 131, k)];
  const R = { hip, sh, hd: 190 - 5 * k };
  const a = [toe[0] - 6, 144];
  R.L = [{ k: mixP(hip, a, 0.5), a, toe }];
  R.A = [armTo(sh, hand, -1)];
  R.hd = Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) / RAD;
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Hände etwas breiter als schulterbreit, unter den Schultern.', 'Körper bildet eine gerade Linie von Kopf bis Fuß, Bauch und Gesäß fest.', 'Senken, bis die Brust knapp über dem Boden ist, Ellbogen zeigen schräg nach hinten.', 'Hochdrücken, ohne dass die Hüfte durchhängt.'] };

/* Rücken */
const hangBar = (B) => G.frame([20, -48], [160, -48]);
Q['Klimmzüge'] = { view: '0 -60 200 220', f: (t) => {
  const k = t, hand = [100, -46], hip = [mix(96, 90, k), mix(56, 12, k)];
  const R = body(hip, mix(-92, -98, k));
  R.L = [legAng(hip, 100, 112, 30)];
  R.A = [{ e: [R.sh[0] + 2 - 8 * k, R.sh[1] - 28 * Math.cos(Math.PI * 0.92 * k)], h: hand }];
  R.back = hangBar() + G.thin([20, -48], [20, 150]) + G.thin([160, -48], [160, 150]);
  return R;
}, phases: ['Hochziehen', 'Kurz halten', 'Langsam ablassen', 'Hängen'],
  cues: ['Stange etwas breiter als schulterbreit im Obergriff fassen.', 'Zuerst die Schultern nach unten ziehen, dann die Ellbogen nach unten zum Körper ziehen.', 'Hochziehen, bis das Kinn über der Stange ist, ohne Schwung aus den Beinen.', 'Kontrolliert ablassen, bis die Arme fast gestreckt sind.'] };
Q['Klimmzüge im Untergriff'] = { view: '0 -60 200 220', f: (t) => {
  const k = t, hand = [104, -46], hip = [mix(98, 92, k), mix(56, 12, k)];
  const R = body(hip, mix(-92, -96, k));
  R.L = [legAng(hip, 100, 112, 30)];
  R.A = [armTo(R.sh, hand, -1)];
  R.back = hangBar() + G.thin([20, -48], [20, 150]) + G.thin([160, -48], [160, 150]);
  return R;
}, phases: ['Hochziehen', 'Kurz halten', 'Langsam ablassen', 'Hängen'],
  cues: ['Stange etwa schulterbreit im Untergriff fassen, Handflächen zu dir.', 'Schultern nach unten ziehen, Ellbogen vor dem Körper nach unten führen.', 'Hochziehen, bis das Kinn über der Stange ist, ohne Schwung.', 'Kontrolliert ablassen, bis die Arme fast gestreckt sind.'] };
Q['Australian Pull-ups'] = { view: '0 20 200 140', f: (t) => {
  const k = t, heel = [168, 146], bar = [78, 70];
  const sh = [mix(70, 74, k), mix(118, 84, k)], hip = [mix(119, 122, k), mix(131, 112, k)];
  const R = { hip, sh };
  R.hd = Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) / RAD;
  R.L = [{ k: mixP(hip, heel, 0.5), a: heel, toe: [heel[0] + 3, heel[1] - 10] }];
  R.A = [armTo(sh, bar, -1)];
  R.back = G.frame([60, 150], [60, 70], [96, 70]);
  return R;
}, phases: ['Hochziehen', 'Kurz halten', 'Langsam ablassen', 'Arme lang'],
  cues: ['Unter eine hüfthohe Stange legen, Stange etwas breiter als schulterbreit greifen.', 'Körper gerade halten wie bei einem umgedrehten Liegestütz.', 'Brust zur Stange ziehen, Schulterblätter zusammen.', 'Kontrolliert ablassen, bis die Arme gestreckt sind.'] };
// Latzug: Stange gerade nach unten, Ellbogen seitlich im Bogen (von der Seite: senkrecht durch die Schulter)
function latMachine(handFn, gripFn) {
  return (t) => {
    const hip = [86, 106], R = body(hip, mix(-96, -108, t));
    R.L = [legAng(hip, 0, 95, 0)];
    Object.assign(R, handFn(R, t));
    const lift = t * 18, pul = [93, -16];
    R.back = G.frame([172, 152], [172, -20], [88, -20]) + G.wheel(pul) + G.cable(pul, R.A[0].h) + G.cable([172, -20], [172, 96 - lift]) + G.stack(172, 110, lift) +
      G.pad([62, 114], [106, 114]) + G.frame([84, 118], [84, 152]) + G.pad([112, 94], [134, 94], 9) + G.thin([123, 99], [123, 152]) + gripFn(R.A[0].h);
    return R;
  };
}
const latBar = (h) => '<path d="' + M([h[0] - 22, h[1] + 7]) + Lp([h[0] - 15, h[1] + 1]) + Lp([h[0] + 15, h[1] + 1]) + Lp([h[0] + 22, h[1] + 7]) + '" class="grip"/>';
Q['Latzug'] = { view: '0 -26 200 186', f: latMachine((R, t) => {
  const S = R.sh, ang = Math.PI * 0.92 * t;
  return { A: [{ e: [S[0] + 4 - 9 * t, S[1] - 30 * Math.cos(ang)], h: [S[0] + 11 - t, S[1] - 58 + 66 * t] }] };
}, latBar), phases: P_PULL,
  cues: ['Knierolle fest auf die Oberschenkel stellen, Füße flach auf den Boden.', 'Stange im Obergriff fassen, etwa anderthalbmal so breit wie die Schultern.', 'Leicht zurücklehnen und so bleiben. Nicht mit dem Oberkörper Schwung holen.', 'Zuerst die Schultern nach unten ziehen, dann die Ellbogen nach unten führen, bis die Stange kurz vor der oberen Brust ist.', 'Langsam zurück, bis die Arme gestreckt sind und die Schultern leicht mit nach oben gehen.'] };
Q['Latzug eng (V-Griff)'] = { view: '0 -26 200 186', f: latMachine((R, t) => { const h = mixP([R.sh[0] + 10, R.sh[1] - 56], [R.sh[0] + 14, R.sh[1] + 8], ease(t)); return { A: [armTo(R.sh, h, 1)] }; }, (h) => G.handle(h, 90, 5)), phases: P_PULL,
  cues: ['Oberschenkel fest unter das Polster, V-Griff mit beiden Händen fassen.', 'Oberkörper leicht nach hinten lehnen, Brust raus.', 'Griff zur oberen Brust ziehen, Ellbogen dicht am Körper nach unten.', 'Langsam zurück, bis die Arme fast gestreckt sind.'] };
Q['Latzug im Untergriff'] = { view: '0 -26 200 186', f: latMachine((R, t) => { const h = mixP([R.sh[0] + 10, R.sh[1] - 56], [R.sh[0] + 14, R.sh[1] + 8], ease(t)); return { A: [armTo(R.sh, h, 1)] }; }, (h) => G.bar(h, 0, 14)), phases: P_PULL,
  cues: ['Stange etwa schulterbreit im Untergriff fassen, Handflächen zu dir.', 'Oberschenkel fest unter das Polster, Oberkörper leicht zurück.', 'Stange zur oberen Brust ziehen, Ellbogen nach unten am Körper vorbei.', 'Langsam zurück, bis die Arme fast gestreckt sind.'] };
Q['Rudern am Kabel'] = { view: '0 30 200 130', f: (t) => {
  const hip = [70, 130], R = body(hip, mix(-80, -92, t));
  R.L = [legTo(hip, [140, 134], true, -80)];
  const h = mixP([R.sh[0] + 56, R.sh[1] + 16], [R.sh[0] + 14, R.sh[1] + 30], ease(t));
  R.A = [armTo(R.sh, h, 1)];
  R.back = G.pad([48, 138], [96, 138]) + G.thin([50, 142], [50, 150]) + G.thin([94, 142], [94, 150]) + G.frame([150, 150], [150, 100]) + G.pad([146, 124], [146, 148], 6) + G.wheel([150, 108]) + G.cable([150, 108], h) + G.handle(h, 90, 5);
  return R;
}, phases: P_PULL,
  cues: ['Aufrecht sitzen, Füße auf den Stützen, Knie leicht gebeugt.', 'Rücken gerade, nicht nach hinten schaukeln.', 'Griff zum Bauch ziehen, Ellbogen dicht am Körper, Schulterblätter zusammen.', 'Langsam zurück, bis die Arme gestreckt sind.'] };
Q['Rudermaschine'] = { view: '0 0 200 160', f: seated(-90, (R, t) => { const h = mixP([R.sh[0] + 54, R.sh[1] + 8], [R.sh[0] + 10, R.sh[1] + 22], ease(t)); return { A: [armTo(R.sh, h, 1)], front: G.handle(h) }; },
  (R) => ({ back: G.pad([R.sh[0] + 12, R.sh[1] + 2], [R.sh[0] + 12, R.sh[1] + 36], 9) + G.frame([R.sh[0] + 16, R.sh[1] + 20], [160, R.sh[1] + 20], [160, 150]) })), phases: P_PULL,
  cues: ['Sitz so einstellen, dass die Hände am Ende auf Höhe der Brustmitte sind.', 'Aufrecht ans Polster setzen, Füße fest auf den Boden.', 'Zuerst die Schultern zurückziehen, dann die Ellbogen nah am Körper nach hinten führen.', 'Hinten kurz halten, die Brust ist offen.', 'Langsam die Arme strecken und die Schultern vorn etwas mitgehen lassen.'] };
const rowHinge = (barFn, taA = -30, taB = -30, grip = 'bar') => hinge([82, 74], [82, 74], 180 + taA, 180 + taB, (R, t) => {
  const h = barFn(R, t);
  return { A: [armTo(R.sh, h, 1)] };
}, (R, t) => ({ front: grip === 'bar' ? G.plate(R.A[0].h) : grip === 'db' ? G.db(R.A[0].h) : '' }), { ankle: [100, 145] });
Q['Langhantelrudern'] = { view: '0 0 200 160', f: (t) => {
  const R = body([104, 76], -150), k = ease(t); R.hd = -165;
  R.L = [legL(R.hip, [86, 145])];
  const h = mixP([R.sh[0] + 12, R.sh[1] + 54], [R.sh[0] + 28, R.sh[1] + 30], k);
  R.A = [armTo(R.sh, h, 1)];
  R.front = G.plate(h);
  return R;
}, phases: P_PULL,
  cues: ['Etwa schulterbreit stehen, Knie leicht gebeugt, aus der Hüfte nach vorn neigen.', 'Rücken gerade halten, nicht runden.', 'Stange zum Bauchnabel ziehen, Ellbogen nach hinten, Schulterblätter zusammen.', 'Langsam ablassen, der Oberkörper bleibt ruhig.'] };
Q['Pendlay-Rudern'] = { view: '0 30 200 130', f: (t) => {
  const R = body([132, 82], -176), k = ease(t); R.hd = -175;
  R.L = [legL(R.hip, [100, 145])];
  const h = mixP([R.sh[0] + 10, 136], [R.sh[0] + 16, R.sh[1] + 8], k);
  R.A = [armTo(R.sh, h, 1)];
  R.front = G.plate(h);
  return R;
}, phases: ['Explosiv ziehen', 'Oben', 'Kontrolliert ablegen', 'Am Boden'], tm: [700, 300, 1100, 700],
  cues: ['Oberkörper etwa waagerecht, Stange liegt vor den Schienbeinen am Boden.', 'Rücken gerade, Bauch fest.', 'Stange kraftvoll zur unteren Brust ziehen, ohne den Oberkörper aufzurichten.', 'Jede Wiederholung kontrolliert am Boden ablegen.'] };
Q['Kurzhantelrudern einarmig'] = { view: '0 30 200 130', f: (t) => {
  const R = body([112, 90], 180), k = ease(t); R.hd = 182;
  R.L = [legL(R.hip, [160, 145])];
  R.fL = [{ k: [110, 112], a: [136, 112], toe: [146, 112] }];
  R.fA = [{ e: [R.sh[0] + 2, R.sh[1] + 12], h: [R.sh[0] + 2, 112] }];
  const h = mixP([R.sh[0] + 2, R.sh[1] + 50], [R.sh[0] + 26, R.sh[1] + 10], k);
  R.A = [armTo(R.sh, h, 1)];
  R.back = G.pad([52, 116], [142, 116]) + G.thin([60, 120], [60, 150]) + G.thin([134, 120], [134, 150]);
  R.front = G.db(h);
  return R;
}, phases: P_PULL,
  cues: ['Knie und Hand derselben Seite auf die Bank, der Rücken ist etwa waagerecht und gerade.', 'Hantel mit langem Arm hängen lassen.', 'Ellbogen nah am Körper nach oben und hinten ziehen, bis die Hantel an der Hüfte ist.', 'Langsam ablassen, ohne den Oberkörper zu drehen.'] };
Q['T-Bar-Rudern'] = { view: '0 0 200 160', f: (t) => {
  const R = body([108, 76], -145), k = ease(t); R.hd = -160;
  R.L = [legL(R.hip, [88, 145])];
  const h = mixP([R.sh[0] + 12, R.sh[1] + 52], [R.sh[0] + 26, R.sh[1] + 32], k);
  R.A = [armTo(R.sh, h, 1)];
  const dl = Math.hypot(h[0] - 176, h[1] - 146), end = [h[0] + (h[0] - 176) / dl * 12, h[1] + (h[1] - 146) / dl * 12];
  R.back = G.frame([176, 146], end) + '<circle cx="176" cy="146" r="4" class="wheel"/>';
  R.front = G.plate(end, 11) + G.handle(h, 90, 5);
  return R;
}, phases: P_PULL,
  cues: ['Über der Stange stehen, Knie leicht gebeugt, aus der Hüfte nach vorn neigen.', 'Rücken gerade, Brust raus.', 'Griff zur Brust ziehen, Ellbogen nah am Körper.', 'Langsam ablassen, der Oberkörper bleibt ruhig.'] };
Q['Brustgestütztes Rudern (KH)'] = { view: '0 0 200 160', f: (t) => {
  const R = body([110, 90], -150), k = ease(t); R.hd = -140;
  R.L = [legL(R.hip, [156, 145])];
  const h = mixP([R.sh[0] + 4, R.sh[1] + 52], [R.sh[0] + 26, R.sh[1] + 22], k);
  R.A = [armTo(R.sh, h, 1)];
  const n = pol([0, 0], -150 - 90, 9);
  R.back = G.pad(add(R.hip, [n[0] + 6, n[1]]), add(R.sh, n)) + G.thin([120, 104], [120, 150]) + G.thin([78, 76], [78, 150]);
  R.front = G.db(h);
  return R;
}, phases: P_PULL,
  cues: ['Schrägbank auf etwa 30 bis 45 Grad, mit der Brust auf das Polster legen.', 'Die Brust bleibt am Polster, nicht abheben.', 'Hanteln zur Hüfte ziehen, Ellbogen nach hinten, Schulterblätter zusammen.', 'Langsam ablassen, bis die Arme lang sind.'] };
Q['Überzüge am Kabel'] = { view: '0 -40 200 196', f: (t) => {
  const R = body([90, 66], -80), k = ease(t);
  R.L = [legTo(R.hip, [100, 145])];
  const h = [R.sh[0] + 55 * Math.cos((-40 + 105 * k) * RAD), R.sh[1] + 55 * Math.sin((-40 + 105 * k) * RAD)];
  R.A = [armTo(R.sh, h, -1)];
  R.back = G.frame([178, 150], [178, -34]) + G.wheel([174, -30]) + G.cable([174, -30], h) + G.bar(h, 90, 7);
  return R;
}, phases: ['Nach unten ziehen', 'Kurz halten', 'Langsam zurück', 'Oben'],
  cues: ['Vor den hohen Kabelzug stellen, leicht aus der Hüfte vorneigen.', 'Arme fast gestreckt, Ellbogen leicht gebeugt und fest.', 'Stange in einem Bogen bis zu den Oberschenkeln ziehen.', 'Langsam zurück, bis die Arme etwa auf Kopfhöhe sind.'] };
Q['Kreuzheben'] = { view: '0 0 200 160', f: (t) => {
  const k = ease(t), hip = mixP([116, 106], [96, 63], k), R = body(hip, mix(-150, -90, k));
  R.hd = mix(-165, -90, k);
  R.L = [legL(hip, [96, 145])];
  const bx = 88, dx = bx - R.sh[0], h = [bx, Math.min(137, R.sh[1] + Math.sqrt(Math.max(0, 55 * 55 - dx * dx)))];
  R.A = [armTo(R.sh, h, 1)];
  R.front = G.plate(h);
  return R;
}, phases: ['Anheben', 'Oben', 'Kontrolliert absetzen', 'Unten'], tm: [1200, 400, 1400, 500],
  cues: ['Füße etwa hüftbreit, die Stange über der Fußmitte, Schienbeine fast an der Stange.', 'Stange schulterbreit greifen, Rücken gerade, Brust raus, Bauch fest.', 'Mit den Beinen vom Boden drücken und die Hüfte nach vorn bringen, die Stange bleibt nah am Körper.', 'In derselben Bahn kontrolliert absetzen, Rücken bleibt gerade.'] };
Q['Rückenstrecker (Hyperextensions)'] = { view: '0 0 200 160', f: (t) => {
  const k = ease(t), hip = [96, 84], R = body(hip, mix(-235, -213, 0) + 0);
  const ta = mix(118, 213, k) + 0; // vom Hängen nach unten bis in eine gerade Linie
  R.sh = pol(hip, 180 + (ta - 180), LEN.T);
  R.sh = pol(hip, mix(125, 213, k), LEN.T); R.hd = mix(125, 213, k);
  R.L = [{ k: pol(hip, 33, LEN.TH), a: pol(pol(hip, 33, LEN.TH), 33, LEN.SH), toe: pol(pol(pol(hip, 33, LEN.TH), 33, LEN.SH), -57, LEN.FT) }];
  R.A = [armTo(R.sh, add(R.sh, pol([0, 0], R.hd + 20, 18)), 1)];
  R.back = G.pad([104, 92], [124, 104], 10) + G.pad([158, 128], [164, 132], 9) + G.frame([110, 100], [150, 150]) + G.frame([162, 132], [162, 150]);
  return R;
}, phases: ['Aufrichten', 'Gerade Linie', 'Langsam senken', 'Unten'],
  cues: ['Polster knapp unter der Hüfte einstellen, sodass du dich in der Hüfte beugen kannst.', 'Arme vor der Brust kreuzen, Rücken gerade.', 'Aus der Hüfte aufrichten, bis der Körper eine gerade Linie bildet.', 'Nicht ins Hohlkreuz überstrecken, langsam wieder senken.'] };
const shrug = (gear) => (t) => {
  const R = body([96, 63], -90), k = ease(t);
  R.sh = [R.sh[0], R.sh[1] - 6 * k];
  R.L = [legTo(R.hip, STAND_A)];
  const h = [104, 100 - 6 * k];
  R.A = [armTo(R.sh, h, 1)];
  R.front = gear(h);
  return R;
};
Q['Shrugs (KH)'] = { view: V_STAND, f: shrug(G.dbV), phases: ['Hochziehen', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Aufrecht stehen, Hanteln seitlich mit langen Armen.', 'Schultern gerade nach oben zu den Ohren ziehen.', 'Oben kurz halten, die Schultern nicht kreisen lassen.', 'Langsam wieder senken, die Arme bleiben gestreckt.'] };
Q['Shrugs (LH)'] = { view: V_STAND, f: shrug((h) => G.plate([h[0], h[1]])), phases: ['Hochziehen', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Stange schulterbreit vor den Oberschenkeln halten.', 'Schultern gerade nach oben zu den Ohren ziehen.', 'Oben kurz halten, nicht kreisen.', 'Langsam senken, Arme bleiben gestreckt.'] };

/* Schultern */
const pressOver = (seatedPose, gearFn) => (t) => {
  const k = ease(t);
  const R = seatedPose ? body([82, 108], -92) : body([96, 63], -90);
  R.L = [seatedPose ? legTo(R.hip, [124, 145]) : legTo(R.hip, STAND_A)];
  const h = mixP([R.sh[0] + 6, R.sh[1] + 2], [R.sh[0] + 4, R.sh[1] - 54], k);
  R.A = [armTo(R.sh, h, 1)];
  R.back = seatedPose ? G.pad([64, 115], [98, 115]) + G.thin([80, 119], [80, 150]) + G.pad([70, 110], [70, 54]) : '';
  R.front = gearFn(h);
  return R;
};
Q['Schulterdrücken (KH)'] = { view: '0 -30 200 186', f: pressOver(true, G.db), phases: P_PUSH,
  cues: ['Aufrecht sitzen, Rücken an der Lehne, Hanteln auf Schulterhöhe.', 'Bauch fest, kein Hohlkreuz.', 'Hanteln nach oben drücken, bis die Arme fast gestreckt sind.', 'Langsam bis etwa auf Schulterhöhe senken.'] };
Q['Schulterdrücken (LH, stehend)'] = { view: V_HIGH, f: pressOver(false, G.plate), phases: P_PUSH,
  cues: ['Stange etwas breiter als schulterbreit vor den Schultern halten, Füße hüftbreit.', 'Gesäß und Bauch fest, nicht ins Hohlkreuz lehnen.', 'Stange gerade nach oben drücken, den Kopf kurz nach hinten nehmen und oben wieder unter die Stange.', 'Kontrolliert zurück vor die Schultern senken.'] };
Q['Schulterpresse (Maschine)'] = { view: '0 -30 200 186', f: (t) => { const R = pressOver(true, (h) => G.handle(h))(t); R.back += G.frame([150, 150], [150, -20]) + G.thin([150, -10], R.A[0].h); return R; }, phases: P_PUSH,
  cues: ['Sitz so einstellen, dass die Griffe etwa auf Schulterhöhe sind.', 'Rücken an der Lehne, Bauch fest.', 'Griffe nach oben drücken, bis die Arme fast gestreckt sind.', 'Langsam zurück, ohne das Gewicht abzulegen.'] };
Q['Arnold Press'] = { view: '0 -30 200 186', f: (t) => {
  const k = ease(t), R = body([82, 108], -92);
  R.L = [legTo(R.hip, [124, 145])];
  // Start: Ellbogen vor dem Körper, Handflächen zu dir; beim Drücken drehen die Arme nach außen
  const e = [R.sh[0] + mix(18, 2, Math.min(1, k * 1.6)), R.sh[1] + mix(18, 2, Math.min(1, k * 1.6)) - 26 * Math.max(0, k - 0.35) / 0.65];
  const h = mixP([R.sh[0] + 22, R.sh[1] - 6], [R.sh[0] + 4, R.sh[1] - 54], k);
  R.A = [{ e, h }];
  R.back = G.pad([64, 115], [98, 115]) + G.thin([80, 119], [80, 150]) + G.pad([70, 110], [70, 54]);
  R.front = G.db(h);
  return R;
}, phases: ['Drehen und drücken', 'Oben', 'Zurückdrehen', 'Vor der Brust'],
  cues: ['Aufrecht sitzen, Hanteln vor der Brust, Handflächen zeigen zu dir.', 'Beim Hochdrücken die Arme nach außen öffnen und die Hände nach vorn drehen.', 'Oben sind die Arme fast gestreckt, die Handflächen zeigen nach vorn.', 'Auf demselben Weg langsam zurückdrehen.'] };
const sideRaise = (B, t, both = true) => {
  const k = ease(t), hR = [mix(124, 168, k), mix(76, 28, k)], hL = [mix(76, 32, k), mix(76, 28, k)];
  const arms = [{ s: B.shR, ...armF(B.shR, hR, -1) }];
  if (both) arms.push({ s: B.shL, ...armF(B.shL, hL, 1) }); else arms.push({ s: B.shL, e: [B.shL[0] - 3, B.shL[1] + 28], h: [B.shL[0] - 4, B.shL[1] + 54] });
  return arms;
};
Q['Seitheben (KH)'] = { view: '0 -40 200 196', f: frontStand((B, t) => { const arms = sideRaise(B, t); return { arms, front: G.dbV(arms[0].h, 0) + G.dbV(arms[1].h, 0) }; }), phases: P_LIFT,
  cues: ['Aufrecht stehen, Hanteln seitlich, Ellbogen leicht gebeugt.', 'Schultern unten lassen, Bauch fest.', 'Arme seitlich bis etwa auf Schulterhöhe heben, nicht höher.', 'Langsam senken, ohne Schwung zu holen.'] };
Q['Seitheben am Kabel'] = { view: '0 -40 200 196', f: frontStand((B, t) => { const arms = sideRaise(B, t, false); return { arms, front: G.handle(arms[0].h, 90, 4) }; }, (B, t, R) => tower(14, 120) + G.wheel([18, 138]) + G.cable([18, 138], R.arms[0].h)), phases: P_LIFT,
  cues: ['Seitlich neben den unteren Zug stellen und den Griff mit der äußeren Hand nehmen.', 'Aufrecht stehen, mit der anderen Hand am Gerät festhalten.', 'Arm mit leicht gebeugtem Ellbogen seitlich heben, bis der Oberarm waagerecht ist.', 'Langsam senken. Danach die Seite wechseln.'] };
Q['Seitheben (Maschine)'] = { view: '0 -20 200 176', f: (t) => {
  const B = frontBody([100, 100]), k = ease(t);
  const eR = [mix(124, 144, k), mix(76, 56, k)], eL = [mix(76, 56, k), mix(76, 56, k)];
  const R = { fv: true, B, legs: [{ hip: B.hR, k: [B.hR[0] + 6, 112], a: [B.hR[0] + 8, 146], toe: [B.hR[0] + 16, 148] }, { hip: B.hL, k: [B.hL[0] - 6, 112], a: [B.hL[0] - 8, 146], toe: [B.hL[0] - 16, 148] }] };
  R.arms = [{ s: B.shR, e: mixP(eR, [146, 56], k), h: [mix(124, 146, k) + 6, mix(60, 40, k)] }, { s: B.shL, e: mixP(eL, [54, 56], k), h: [mix(76, 54, k) - 6, mix(60, 40, k)] }];
  R.arms = [{ s: B.shR, e: [B.shR[0] + 24 * Math.sin(mix(10, 85, k) * RAD), B.shR[1] + 24 * Math.cos(mix(10, 85, k) * RAD)], h: [B.shR[0] + 24 * Math.sin(mix(10, 85, k) * RAD) + 4, B.shR[1] + 24 * Math.cos(mix(10, 85, k) * RAD) - 22] },
    { s: B.shL, e: [B.shL[0] - 24 * Math.sin(mix(10, 85, k) * RAD), B.shL[1] + 24 * Math.cos(mix(10, 85, k) * RAD)], h: [B.shL[0] - 24 * Math.sin(mix(10, 85, k) * RAD) - 4, B.shL[1] + 24 * Math.cos(mix(10, 85, k) * RAD) - 22] }];
  R.back = G.pad([80, 106], [120, 106]) + G.thin([100, 110], [100, 150]);
  R.front = R.arms.map((A) => '<circle cx="' + f1(A.e[0]) + '" cy="' + f1(A.e[1]) + '" r="6" class="pad3"/>').join('');
  return R;
}, phases: P_LIFT,
  cues: ['Sitz so einstellen, dass die Schultern auf Höhe der Drehpunkte sind.', 'Polster liegen außen an den Oberarmen, Rücken aufrecht.', 'Arme seitlich bis etwa auf Schulterhöhe heben.', 'Langsam senken, ohne Schwung.'] };
Q['Frontheben (KH)'] = { view: '0 -40 200 196', f: (t) => {
  const R = body([96, 63], -90), k = ease(t);
  R.L = [legTo(R.hip, STAND_A)];
  const a = mix(80, -2, k), h = pol(R.sh, a, 54);
  R.A = [armTo(R.sh, h, -1)];
  R.front = G.dbV(h, 0);
  return R;
}, phases: P_LIFT,
  cues: ['Aufrecht stehen, Hanteln vor den Oberschenkeln, Ellbogen leicht gebeugt.', 'Bauch fest, nicht nach hinten lehnen.', 'Arme vor dem Körper bis etwa auf Schulterhöhe heben.', 'Langsam senken, ohne Schwung.'] };
Q['Aufrechtes Rudern'] = { view: V_STAND, f: (t) => {
  const R = body([96, 63], -90), k = ease(t);
  R.L = [legTo(R.hip, STAND_A)];
  const h = mixP([104, 100], [106, R.sh[1] + 22], k);
  R.A = [{ e: [mix(100, 92, k), mix(R.sh[1] + 30, R.sh[1] + 4, k)], h }];
  R.A[0].e = ik(R.sh, h, LEN.U * mix(1, 0.55, k), LEN.F, 1);
  R.front = G.plate(h);
  return R;
}, phases: ['Hochziehen', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Stange oder Hanteln etwas breiter als schulterbreit vor den Oberschenkeln halten.', 'Gewicht nah am Körper nach oben ziehen, die Ellbogen führen.', 'Nur bis etwa zur unteren Brust ziehen, die Ellbogen nicht über Schulterhöhe.', 'Langsam senken. Spürst du Schmerzen in der Schulter, lass die Übung weg.'] };
Q['Face Pulls'] = { view: '0 -30 200 186', f: (t) => {
  const R = body([90, 63], -92), k = ease(t);
  R.L = [legTo(R.hip, [96, 145])];
  const h = mixP([R.sh[0] + 52, R.sh[1] - 12], [R.sh[0] + 12, R.sh[1] - 18], k);
  R.A = [{ e: ik(R.sh, h, LEN.U * mix(1, 0.6, k), LEN.F, -1), h }];
  R.back = G.frame([176, 150], [176, -20]) + G.wheel([172, -8]) + G.cable([172, -8], h) + G.rope(h);
  return R;
}, phases: P_PULL,
  cues: ['Seil am Kabelzug etwa auf Gesichtshöhe, Enden mit den Daumen nach hinten greifen.', 'Aufrecht stehen, Bauch fest.', 'Seil zum Gesicht ziehen, die Hände gehen auseinander, die Ellbogen bleiben hoch.', 'Langsam zurück, bis die Arme gestreckt sind.'] };
Q['Reverse Butterfly (Maschine)'] = { view: '0 -10 200 166', f: (t) => {
  const B = frontBody([100, 100]), k = ease(t), R = { fv: true, B, legs: seatFront(B) };
  const hR = [mix(106, 170, k), B.shR[1] + 4], hL = [mix(94, 30, k), B.shL[1] + 4];
  R.arms = [{ s: B.shR, ...armF(B.shR, hR, -1) }, { s: B.shL, ...armF(B.shL, hL, 1) }];
  R.back = G.pad([80, 106], [120, 106]) + G.thin([100, 110], [100, 150]);
  R.front = G.handle(hR, 90, 5) + G.handle(hL, 90, 5);
  return R;
}, phases: ['Öffnen', 'Kurz halten', 'Langsam zurück', 'Vorn'],
  cues: ['Mit der Brust zum Polster setzen, Griffe auf Schulterhöhe.', 'Arme fast gestreckt, Ellbogen leicht gebeugt.', 'Arme in einem Bogen nach hinten öffnen, bis sie etwa auf Schulterlinie sind.', 'Langsam zurückführen, Schultern bleiben unten.'] };
Q['Vorgebeugtes Seitheben (KH)'] = { view: '0 0 200 160', f: (t) => {
  const R = body([108, 76], -160), k = ease(t); R.hd = -170;
  R.L = [legL(R.hip, [88, 145])];
  const h = [R.sh[0] + 4, mix(R.sh[1] + 52, R.sh[1] + 2, k)];
  R.A = [{ e: [R.sh[0] + 3, mix(R.sh[1] + 27, R.sh[1] + 1, k)], h }];
  R.front = G.dbV(h, 0);
  return R;
}, phases: P_LIFT,
  cues: ['Aus der Hüfte nach vorn neigen, Rücken gerade, Knie leicht gebeugt.', 'Hanteln hängen unter der Brust, Ellbogen leicht gebeugt.', 'Arme seitlich anheben, bis sie etwa auf Höhe des Rückens sind.', 'Langsam senken, ohne den Oberkörper aufzurichten.'] };
Q['Außenrotation am Kabel'] = { view: '0 -30 200 186', f: frontStand((B, t) => {
  const k = ease(t), e = [B.shR[0] + 2, B.shR[1] + 28], phi = mix(-70, 60, k), h = [e[0] + 27 * Math.sin(phi * RAD), e[1] + 2];
  return { arms: [{ s: B.shR, e, h }, { s: B.shL, e: [B.shL[0] - 3, B.shL[1] + 28], h: [B.shL[0] - 4, B.shL[1] + 54] }], front: G.handle(h, 90, 4) + '<circle cx="' + f1(e[0] + 3) + '" cy="' + f1(e[1] - 3) + '" r="4" class="pad3"/>' };
}, (B, t, R) => tower(14, 20) + G.wheel([18, R.arms[0].e[1] + 2]) + G.cable([18, R.arms[0].e[1] + 2], R.arms[0].h)), phases: ['Nach außen drehen', 'Kurz halten', 'Langsam zurück', 'Vor dem Bauch'],
  cues: ['Seitlich zum Kabelzug stellen, Rolle auf Ellbogenhöhe.', 'Ellbogen am Körper, 90 Grad gebeugt; ein kleines Handtuch zwischen Ellbogen und Körper hilft.', 'Unterarm nach außen drehen, der Ellbogen bleibt am Körper.', 'Langsam zurück, mit leichtem Gewicht arbeiten.'] };

/* Arme */
const curlStand = (gear, opt = {}) => (t) => {
  const R = body([96, 63], -90), k = ease(t);
  R.L = [legTo(R.hip, STAND_A)];
  const e = [R.sh[0] + 2, R.sh[1] + 29], fa = mix(88, opt.top || -62, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.front = gear(R.A[0].h, fa);
  if (opt.cable) R.back = G.frame([170, 150], [170, 128]) + G.wheel([166, 138]) + G.cable([166, 138], R.A[0].h);
  return R;
};
const curlCues = (grip, extra) => ['Aufrecht stehen, ' + grip + ', Ellbogen seitlich am Körper.', extra || 'Die Oberarme bleiben ruhig, nur die Unterarme bewegen sich.', 'Gewicht hochbeugen, ohne mit dem Oberkörper Schwung zu holen.', 'Langsam ablassen, bis die Arme fast gestreckt sind.'];
Q['Bizepscurls (KH)'] = { view: V_STAND, f: curlStand(G.db), phases: P_CURL, cues: curlCues('Hanteln mit den Handflächen nach vorn') };
Q['Langhantelcurls'] = { view: V_STAND, f: curlStand((h) => G.plate(h)), phases: P_CURL, cues: curlCues('Stange schulterbreit im Untergriff') };
Q['SZ-Curls'] = { view: V_STAND, f: curlStand((h) => G.plate(h)), phases: P_CURL, cues: curlCues('SZ-Stange schulterbreit im Untergriff am Knick') };
Q['Hammercurls (KH)'] = { view: V_STAND, f: curlStand((h, a) => G.dbV(h, a + 90)), phases: P_CURL, cues: curlCues('Hanteln mit den Handflächen zueinander', 'Daumen zeigen die ganze Zeit nach oben, die Oberarme bleiben ruhig.') };
Q['Reverse Curls (SZ)'] = { view: V_STAND, f: curlStand((h) => G.plate(h)), phases: P_CURL, cues: curlCues('Stange schulterbreit im Obergriff, Handrücken nach vorn', 'Handgelenke gerade halten, die Oberarme bleiben ruhig.') };
Q['Kabelcurls'] = { view: V_STAND, f: curlStand((h) => G.bar(h, 0, 9), { cable: true }), phases: P_CURL, cues: curlCues('vor dem unteren Kabelzug, Stange im Untergriff', 'Das Kabel bleibt gespannt, die Oberarme bleiben ruhig.') };
Q['Bayesian Curls (Kabel)'] = { view: V_STAND, f: (t) => {
  const R = body([96, 63], -86), k = ease(t);
  R.L = [legTo(R.hip, [100, 145])];
  const e = [R.sh[0] - 12, R.sh[1] + 25], fa = mix(110, -20, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.frame([22, 150], [22, 120]) + G.wheel([26, 132]) + G.cable([26, 132], R.A[0].h);
  R.front = G.handle(R.A[0].h, 90, 4);
  return R;
}, phases: P_CURL,
  cues: ['Mit dem Rücken zum unteren Kabelzug stellen, ein Schritt nach vorn.', 'Der Arm hängt leicht hinter dem Körper, der Ellbogen bleibt hinten.', 'Unterarm hochbeugen, der Oberarm bewegt sich nicht nach vorn.', 'Langsam ablassen, bis der Arm fast gestreckt ist.'] };
const preacher = (gear, machine) => (t) => {
  const R = body([84, 108], -88), k = ease(t);
  R.L = [legTo(R.hip, [124, 145])];
  const e = [R.sh[0] + 26, R.sh[1] + 14], fa = mix(60, -70, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  const ua = Math.atan2(e[1] - R.sh[1], e[0] - R.sh[0]) / RAD, n = pol([0, 0], ua + 90, 8), pe = add(pol(e, ua, 4), n);
  R.back = G.pad(add(pol(R.sh, ua, 6), n), pe, 9) + G.thin([pe[0] - 2, pe[1] + 4], [pe[0] - 2, 150]) + G.pad([66, 115], [100, 115]) + G.thin([82, 119], [82, 150]);
  R.front = machine ? G.handle(R.A[0].h, fa + 90, 5) : gear(R.A[0].h);
  return R;
};
const preacherCues = ['Sitz so einstellen, dass die Achseln am oberen Rand des Pults liegen.', 'Die Oberarme liegen ganz auf dem Polster und bleiben dort.', 'Gewicht hochbeugen, ohne die Schultern nach vorn zu ziehen.', 'Langsam ablassen, bis der Arm fast gestreckt ist; unten nicht durchdrücken und nicht abfedern.'];
Q['Preacher Curls (SZ)'] = { view: '0 0 200 160', f: preacher(G.plate), phases: P_CURL, cues: preacherCues };
Q['Preacher Curls (KH)'] = { view: '0 0 200 160', f: preacher(G.db), phases: P_CURL, cues: preacherCues };
Q['Preacher Curls (Maschine)'] = { view: '0 0 200 160', f: preacher(null, true), phases: P_CURL, cues: ['Sitz so einstellen, dass die Achseln am oberen Rand des Polsters liegen.', 'Oberarme ganz auflegen und liegen lassen.', 'Griffe nach oben beugen, Handgelenke gerade halten.', 'Langsam senken, bis die Arme fast gestreckt sind.'] };
Q['Konzentrationscurls'] = { view: '0 0 200 160', f: (t) => {
  const R = body([80, 110], -62), k = ease(t); R.hd = -48;
  R.L = [legTo(R.hip, [124, 145])];
  const e = pol(R.sh, 82, LEN.U), fa = mix(95, -80, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.pad([62, 117], [98, 117]) + G.thin([80, 121], [80, 150]);
  R.front = G.db(R.A[0].h);
  return R;
}, phases: P_CURL,
  cues: ['Auf eine Bank setzen, Beine gespreizt, leicht nach vorn beugen.', 'Den Ellbogen an die Innenseite des Oberschenkels legen.', 'Hantel zur Schulter beugen, der Oberarm bleibt am Bein.', 'Langsam ablassen, bis der Arm fast gestreckt ist.'] };
Q['Schrägbankcurls (KH)'] = { view: '0 0 200 160', f: (t) => {
  const R = body([102, 106], -125), k = ease(t);
  R.L = [legTo(R.hip, [140, 145])];
  const e = [R.sh[0] - 6, R.sh[1] + 28], fa = mix(95, -30, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  const n = pol([0, 0], -125 - 90, 8);
  R.back = G.pad(add(R.hip, n), add(pol(R.hip, -125, 58), n)) + G.pad([90, 114], [118, 114]) + G.thin([104, 118], [104, 150]) + G.thin([60, 70], [60, 150]);
  R.front = G.db(R.A[0].h);
  return R;
}, phases: P_CURL,
  cues: ['Schrägbank auf etwa 45 bis 60 Grad, mit dem Rücken anlehnen.', 'Die Arme hängen senkrecht nach unten, etwas hinter dem Körper.', 'Hanteln hochbeugen, die Oberarme bleiben senkrecht.', 'Langsam ablassen, bis die Arme fast gestreckt sind.'] };
Q['Spider Curls'] = { view: '0 0 200 160', f: (t) => {
  const R = body([112, 92], -140), k = ease(t); R.hd = -135;
  R.L = [legL(R.hip, [144, 145])];
  const e = [R.sh[0] + 4, R.sh[1] + 28], fa = mix(90, -50, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  const n = pol([0, 0], -140 - 90, 9);
  R.back = G.pad(add(R.hip, [n[0] + 4, n[1]]), add(R.sh, n)) + G.thin([118, 106], [118, 150]) + G.thin([80, 80], [80, 150]);
  R.front = G.db(R.A[0].h);
  return R;
}, phases: P_CURL,
  cues: ['Bauchlings auf eine Schrägbank legen, die Arme hängen senkrecht nach unten.', 'Die Oberarme bleiben senkrecht und ruhig.', 'Hanteln hochbeugen und oben kurz anspannen.', 'Langsam ablassen, bis die Arme fast gestreckt sind.'] };
const pushdown = (rope) => (t) => {
  const R = body([94, 63], -86), k = ease(t);
  R.L = [legTo(R.hip, [98, 145])];
  const e = [R.sh[0] + 2, R.sh[1] + 29], fa = mix(-40, 84, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.frame([156, 150], [156, -20]) + G.wheel([152, -14]) + G.cable([152, -14], R.A[0].h);
  R.front = rope ? G.rope(R.A[0].h) : G.bar(R.A[0].h, 0, 9);
  return R;
};
Q['Trizepsdrücken am Kabel'] = { view: '0 -30 200 186', f: pushdown(false), phases: ['Nach unten drücken', 'Kurz halten', 'Langsam zurück', 'Oben'],
  cues: ['Vor den hohen Kabelzug stellen, Stange schulterbreit im Obergriff.', 'Ellbogen seitlich am Körper, sie bleiben an ihrem Platz.', 'Stange nach unten drücken, bis die Arme gestreckt sind.', 'Langsam zurück, bis die Unterarme etwa waagerecht sind.'] };
Q['Trizepsdrücken am Seil'] = { view: '0 -30 200 186', f: pushdown(true), phases: ['Nach unten drücken', 'Kurz halten', 'Langsam zurück', 'Oben'],
  cues: ['Vor den hohen Kabelzug stellen, Seilenden mit neutralem Griff fassen.', 'Ellbogen seitlich am Körper, sie bleiben an ihrem Platz.', 'Seil nach unten drücken und unten die Enden etwas auseinanderziehen.', 'Langsam zurück, bis die Unterarme etwa waagerecht sind.'] };
Q['Überkopf-Trizepsstrecken am Kabel'] = { view: '0 -40 200 196', f: (t) => {
  const R = body([92, 66], -70), k = ease(t); R.hd = -78;
  R.L = [legTo(R.hip, [104, 145])];
  R.fL = [legTo(R.hip, [66, 145])];
  const e = pol(R.sh, -60, LEN.U), fa = mix(150, -42, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.frame([14, 150], [14, 70]) + G.wheel([18, 80]) + G.cable([18, 80], R.A[0].h);
  R.front = G.rope(R.A[0].h);
  return R;
}, phases: ['Strecken', 'Kurz halten', 'Langsam beugen', 'Hinter dem Kopf'],
  cues: ['Seil am unteren Zug einhängen und mit dem Rücken zum Gerät stellen.', 'Schrittstellung, Oberkörper leicht nach vorn, Bauch fest.', 'Oberarme neben den Ohren halten. Nur die Unterarme bewegen sich.', 'Arme nach oben strecken, dann langsam beugen, bis der Trizeps gedehnt ist.'] };
Q['Überkopf-Trizepsdrücken (KH)'] = { view: '0 -50 200 206', f: (t) => {
  const R = body([82, 108], -92), k = ease(t);
  R.L = [legTo(R.hip, [124, 145])];
  const e = pol(R.sh, -98, LEN.U), fa = mix(120, -86, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.pad([64, 115], [98, 115]) + G.thin([80, 119], [80, 150]) + G.pad([70, 110], [70, 54]);
  R.front = G.dbV(R.A[0].h, fa + 90);
  return R;
}, phases: ['Strecken', 'Kurz halten', 'Langsam beugen', 'Hinter dem Kopf'],
  cues: ['Aufrecht sitzen, Hantel mit beiden Händen über dem Kopf.', 'Die Oberarme bleiben nah am Kopf und zeigen nach oben.', 'Hantel hinter dem Kopf langsam absenken, dann wieder nach oben strecken.', 'Rücken bleibt an der Lehne, kein Hohlkreuz.'] };
Q['French Press (SZ)'] = { view: V_LOW, f: (t) => {
  const R = benchLie(0, [66, 42], [66, 42], 1)(0), k = ease(t);
  const e = pol(R.sh, -80, LEN.U), fa = mix(-150, -80, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.front = G.plate(R.A[0].h);
  return R;
}, phases: ['Strecken', 'Kurz halten', 'Langsam beugen', 'Über der Stirn'],
  cues: ['Auf die Bank legen, SZ-Stange mit gestreckten Armen über der Brust halten.', 'Die Oberarme zeigen nach oben, leicht zum Kopf geneigt, und bleiben ruhig.', 'Stange langsam Richtung Stirn oder knapp hinter den Kopf senken.', 'Arme wieder strecken, ohne die Ellbogen nach außen fallen zu lassen.'] };
Q['Enges Bankdrücken'] = { view: V_LOW, f: benchLie(0, [68, 42], [80, 86], 1, barF), phases: P_DOWN, tm: TM_ECC,
  cues: ['Stange etwa schulterbreit greifen, nicht ganz eng.', 'Schulterblätter zurück, Füße fest am Boden.', 'Stange zur unteren Brust senken, die Ellbogen bleiben nah am Körper.', 'Nach oben drücken, ohne die Ellbogen durchzudrücken.'] };
Q['Trizeps-Kickbacks (KH)'] = { view: '0 30 200 130', f: (t) => {
  const R = body([112, 90], 180), k = ease(t); R.hd = 182;
  R.L = [legL(R.hip, [160, 145])];
  R.fL = [{ k: [110, 112], a: [136, 112], toe: [146, 112] }];
  R.fA = [{ e: [R.sh[0] + 2, R.sh[1] + 12], h: [R.sh[0] + 2, 112] }];
  const e = [R.sh[0] + 28, R.sh[1] + 4], fa = mix(95, 5, k);
  R.A = [{ e, h: pol(e, fa, LEN.F) }];
  R.back = G.pad([52, 116], [142, 116]) + G.thin([60, 120], [60, 150]) + G.thin([134, 120], [134, 150]);
  R.front = G.db(R.A[0].h);
  return R;
}, phases: ['Strecken', 'Kurz halten', 'Langsam beugen', 'Unten'],
  cues: ['Knie und Hand auf die Bank, Rücken gerade.', 'Oberarm parallel zum Körper anlegen, er bleibt ruhig.', 'Unterarm nach hinten strecken, bis der Arm gerade ist.', 'Langsam zurück, bis der Unterarm etwa senkrecht hängt.'] };
Q['Trizeps-Dips (Maschine)'] = { view: '0 0 200 160', f: seated(-90, (R, t) => {
  const e = [R.sh[0] - 10, R.sh[1] + 26], fa = mix(-10, 84, ease(t)), h = pol(e, fa, LEN.F);
  return { A: [{ e, h }], front: G.handle(h, 0, 5) };
}, (R) => ({ back: G.pad([R.hip[0] - 14, R.hip[1] - 4], [R.hip[0] - 16, R.hip[1] - 54]) + G.frame([150, 150], [150, 40]) })), phases: ['Nach unten drücken', 'Kurz halten', 'Langsam zurück', 'Oben'],
  cues: ['Sitz so einstellen, dass die Griffe etwa auf Brusthöhe neben dem Körper sind.', 'Aufrecht sitzen, Schultern unten.', 'Griffe nach unten drücken, bis die Arme gestreckt sind.', 'Langsam zurück, bis die Ellbogen etwa 90 Grad gebeugt sind.'] };
Q['Bankdips'] = { view: '0 20 200 140', f: (t) => {
  const k = t, hand = [58, 96], hip = [mix(64, 64, k), mix(100, 126, k)];
  const R = body(hip, mix(-96, -92, k));
  R.L = [legTo(hip, [150, 145], false, 0)];
  R.L[0].k = ik(hip, [150, 145], LEN.TH, LEN.SH + 20, -1);
  R.L = [{ k: mixP(hip, [146, 140], 0.5), a: [146, 140], toe: [149, 128] }];
  R.A = [armTo(R.sh, hand, 1)];
  R.back = G.pad([30, 100], [64, 100]) + G.thin([34, 104], [34, 150]) + G.thin([60, 104], [60, 150]);
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Hände schulterbreit hinter dir auf die Bankkante, Finger nach vorn.', 'Gesäß nah an der Bank, Beine gestreckt oder angewinkelt.', 'Langsam absenken, bis die Ellbogen etwa 90 Grad gebeugt sind, nicht tiefer.', 'Wieder hochdrücken, die Schultern bleiben unten.'] };
const wrist = (up) => (t) => {
  const R = body([80, 108], -42), k = ease(t); R.hd = -30;
  R.L = [legTo(R.hip, [124, 145])];
  const e = [104, 100], h = [129, 102];
  R.A = [{ e, h }];
  const a = up ? mix(40, -40, k) : mix(-40, 30, k);
  R.front = '<path d="' + seg(h, pol(h, a, 8)) + '" class="limb arm" style="stroke-width:7"/>' + G.plate(pol(h, a, 10), 6);
  R.back = G.pad([62, 115], [98, 115]) + G.thin([80, 119], [80, 150]);
  return R;
};
Q['Handgelenkcurls'] = { view: '0 30 200 130', f: wrist(true), phases: ['Hochbeugen', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Sitzen, Unterarme auf den Oberschenkeln, die Handgelenke ragen über die Knie.', 'Stange oder Hanteln im Untergriff, Handflächen nach oben.', 'Nur die Handgelenke bewegen und das Gewicht hochbeugen.', 'Langsam wieder senken, die Unterarme bleiben liegen.'] };
Q['Reverse Handgelenkcurls'] = { view: '0 30 200 130', f: wrist(false), phases: ['Hochstrecken', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Sitzen, Unterarme auf den Oberschenkeln, Handflächen nach unten.', 'Nur die Handgelenke bewegen.', 'Handrücken nach oben ziehen.', 'Langsam senken, mit leichtem Gewicht arbeiten.'] };

/* Beine */
const squat = (taB, hipB, armsFn, gear, opt = {}) => (t) => {
  const k = ease(t), hip = mixP([96, 63], hipB, k), R = body(hip, mix(-90, taB, k));
  R.hd = mix(-90, taB, k) + (opt.headLift || 0) * k;
  R.L = [legTo(hip, opt.ankle || STAND_A)];
  Object.assign(R, armsFn(R, k));
  Object.assign(R, gear ? gear(R, k) : {});
  return R;
};
const backBar = (R) => add(R.sh, pol([0, 0], Math.atan2(R.sh[1] - R.hip[1], R.sh[0] - R.hip[0]) / RAD - 90, 7));
const holdBack = (R) => { const ta = Math.atan2(R.sh[1] - R.hip[1], R.sh[0] - R.hip[0]) / RAD; return { A: [{ e: pol(R.sh, ta - 150, 24), h: backBar(R) }] }; };
Q['Kniebeugen'] = { view: V_STAND, f: squat(-55, [72, 108], holdBack, (R) => ({ front: G.plate(backBar(R)) }), { headLift: 25 }), phases: P_DOWN, tm: TM_ECC,
  cues: ['Stange auf dem oberen Rücken ablegen, nicht auf dem Nacken; Füße etwas breiter als schulterbreit, Zehen leicht nach außen.', 'Brust raus, Rücken gerade, Bauch fest.', 'Hüfte nach hinten und unten bringen, die Knie zeigen in Richtung der Zehen, die Fersen bleiben am Boden.', 'Mindestens bis die Oberschenkel etwa waagerecht sind, dann aus den Füßen nach oben drücken.'] };
Q['Frontkniebeugen'] = { view: V_STAND, f: squat(-72, [78, 110], (R) => { const ta = Math.atan2(R.sh[1] - R.hip[1], R.sh[0] - R.hip[0]) / RAD; return { A: [{ e: pol(R.sh, ta + 100, 24), h: pol(R.sh, ta + 80, 9) }] }; }, (R) => { const ta = Math.atan2(R.sh[1] - R.hip[1], R.sh[0] - R.hip[0]) / RAD; return { front: G.plate(pol(R.sh, ta + 80, 9)) }; }, { headLift: 15 }), phases: P_DOWN, tm: TM_ECC,
  cues: ['Stange vorn auf den Schultern ablegen, Ellbogen hoch nach vorn.', 'Oberkörper möglichst aufrecht, Brust raus.', 'Gerade nach unten beugen, die Knie gehen nach vorn über die Zehen, die Fersen bleiben am Boden.', 'Aus den Füßen nach oben drücken, die Ellbogen bleiben oben.'] };
Q['Kniebeugen (Multipresse)'] = { view: V_STAND, f: squat(-62, [78, 108], (R) => { const ta = Math.atan2(R.sh[1] - R.hip[1], R.sh[0] - R.hip[0]) / RAD; return { A: [{ e: pol(R.sh, ta - 150, 24), h: [R.sh[0] - 7, R.sh[1] - 2] }] }; }, (R) => ({ back: G.rail(R.sh[0] - 17, -26, 150) + G.rail(R.sh[0] + 3, -26, 150), front: G.plate([R.sh[0] - 7, R.sh[1] - 2]) }), { ankle: [104, 145], headLift: 20 }), phases: P_DOWN, tm: TM_ECC,
  cues: ['Stange auf dem oberen Rücken, Füße etwas vor der Stange.', 'Sicherheitsstopps knapp unter der tiefsten Position einstellen.', 'Hüfte nach hinten und unten, Knie in Richtung der Zehen.', 'Aus den Füßen nach oben drücken, ohne die Knie durchzudrücken.'] };
Q['Hackenschmidt-Kniebeugen'] = { view: V_STAND, f: (t) => {
  const k = ease(t), hip = mixP([90, 64], [64, 104], k), R = body(hip, -70);
  R.L = [legTo(hip, [110, 134])];
  R.A = [armTo(R.sh, add(R.sh, [10, -6]), 1)];
  const n = pol([0, 0], -70 - 90, 9);
  R.back = G.frame([40, 150], [160, -20]) + G.pad(add(hip, n), add(R.sh, n), 10) + G.pad([100, 138], [134, 124], 7);
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Rücken ganz an das Polster, Schultern unter die Polster, Füße schulterbreit auf der Platte.', 'Rücken und Gesäß bleiben am Polster.', 'Langsam beugen, bis die Oberschenkel etwa waagerecht sind, Knie in Richtung der Zehen.', 'Aus den Füßen nach oben drücken, ohne die Knie durchzudrücken.'] };
Q['Goblet Squats'] = { view: V_STAND, f: squat(-70, [76, 110], (R) => { const h = add(R.sh, pol([0, 0], R.hd + 90, 14)); h[1] += 8; return { A: [armTo(R.sh, h, 1)] }; }, (R) => ({ front: G.dbV(add(add(R.sh, pol([0, 0], R.hd + 90, 14)), [0, 14]), 90) }), { headLift: 15 }), phases: P_DOWN, tm: TM_ECC,
  cues: ['Kurzhantel oder Kettlebell senkrecht vor der Brust halten.', 'Füße etwas breiter als schulterbreit, Zehen leicht nach außen.', 'Tief in die Hocke gehen, Oberkörper aufrecht, die Ellbogen gehen zwischen die Knie.', 'Aus den Füßen nach oben drücken.'] };
Q['Beinpresse'] = { view: '0 -10 200 170', f: (t) => {
  const k = ease(t), hip = [70, 120], R = body(hip, -150); R.hd = -140;
  const plate = mixP([142, 58], [112, 86], k);
  R.L = [legTo(hip, plate, true, -60)];
  R.L[0].k = ik(hip, plate, LEN.TH, LEN.SH, 1);
  R.L[0].toe = pol(plate, -50, LEN.FT);
  R.A = [armTo(R.sh, [hip[0] + 6, hip[1] - 6], 1)];
  R.back = G.pad([38, 100], [76, 128], 10) + G.pad([76, 128], [96, 128]) + G.frame([90, 132], [90, 150]) + G.frame([60, 150], [190, 20]) +
    '<path d="' + seg(pol(plate, -50, -4), pol(pol(plate, -50, -4), 40, 34), pol(pol(plate, -50, -4), 40, -14)) + '" class="pad" style="stroke-width:6"/>';
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Rücken und Gesäß ganz an das Polster, Füße hüftbreit mittig auf der Platte.', 'Sicherungen lösen und die Platte kontrolliert senken.', 'Nur so tief gehen, wie Gesäß und unterer Rücken am Polster bleiben; die Knie zeigen in Richtung der Zehen.', 'Hochdrücken, ohne die Knie ganz durchzudrücken.'] };
Q['Bulgarian Split Squats (KH)'] = { view: V_STAND, f: (t) => {
  const k = ease(t), hip = mixP([80, 66], [74, 96], k), R = body(hip, mix(-86, -80, k));
  R.L = [legTo(hip, [112, 145])];
  const rearFoot = [36, 110];
  R.fL = [{ k: ik(hip, rearFoot, LEN.TH, LEN.SH, -1), a: rearFoot, toe: [26, 104] }];
  R.A = [armTo(R.sh, [R.sh[0] + 4, R.sh[1] + 54], 1)];
  R.back = G.pad([14, 116], [48, 116]) + G.thin([20, 120], [20, 150]) + G.thin([42, 120], [42, 150]);
  R.front = G.dbV(R.A[0].h, 90);
  return R;
}, phases: P_DOWN, tm: TM_ECC,
  cues: ['Hinteren Fuß mit dem Spann auf eine Bank legen, vorderen Fuß weit genug vorn aufsetzen.', 'Oberkörper aufrecht oder leicht nach vorn geneigt, Bauch fest.', 'Gerade nach unten senken, bis der vordere Oberschenkel etwa waagerecht ist; das Knie zeigt in Richtung der Zehen.', 'Über die vordere Ferse wieder hochdrücken.'] };
Q['Ausfallschritte (KH)'] = { view: V_STAND, f: (t) => {
  const k = ease(t), hip = mixP([88, 63], [84, 96], k), R = body(hip, -90);
  const front = mixP([92, 145], [124, 145], Math.min(1, t * 1.4));
  R.L = [legTo(hip, front)];
  const back = [mix(88, 52, Math.min(1, t * 1.4)), 145];
  const backFoot = { a: [back[0], mix(145, 140, k)], toe: [back[0] + 12, 147] };
  R.fL = [{ k: ik(hip, backFoot.a, LEN.TH, LEN.SH, -1), a: backFoot.a, toe: backFoot.toe }];
  R.A = [armTo(R.sh, [R.sh[0] + 4, R.sh[1] + 54], 1)];
  R.front = G.dbV(R.A[0].h, 90);
  return R;
}, phases: ['Schritt und runter', 'Unten', 'Zurückdrücken', 'Stehen'], tm: [1300, 300, 1100, 500],
  cues: ['Aufrecht stehen, Hanteln seitlich.', 'Einen großen Schritt nach vorn machen.', 'Senken, bis beide Knie etwa 90 Grad gebeugt sind; das vordere Knie zeigt in Richtung der Zehen, das hintere Knie berührt den Boden nicht.', 'Über die vordere Ferse kraftvoll zurück in den Stand drücken.'] };
Q['Step-ups (KH)'] = { view: V_STAND, f: (t) => {
  const k = ease(t), hip = mixP([86, 70], [112, 36], k), R = body(hip, mix(-80, -90, k));
  const top = [118, 108];
  R.L = [legTo(hip, top)];
  const bf = mixP([92, 145], [114, 108], Math.max(0, (k - 0.6) / 0.4));
  R.fL = [{ k: ik(hip, bf, LEN.TH, LEN.SH, -1), a: bf, toe: [bf[0] + 12, bf[1] + 2] }];
  R.A = [armTo(R.sh, [R.sh[0] + 4, R.sh[1] + 54], 1)];
  R.back = G.box(98, 112, 52, 38);
  R.front = G.dbV(R.A[0].h, 90);
  return R;
}, phases: ['Hochsteigen', 'Oben', 'Kontrolliert zurück', 'Unten'],
  cues: ['Vor eine stabile Box oder Bank stellen, etwa kniehoch.', 'Den ganzen Fuß auf die Box setzen.', 'Über das obere Bein hochdrücken, nicht mit dem unteren Bein abspringen.', 'Kontrolliert wieder heruntersteigen.'] };
Q['Beinstrecker'] = { view: '0 20 200 140', f: seated(-96, (R, t) => {
  const k = ease(t), kn = pol(R.hip, 0, LEN.TH), a = pol(kn, mix(95, 2, k), LEN.SH);
  return { L: [{ k: kn, a, toe: pol(a, mix(5, -85, k), LEN.FT) }], A: [armTo(R.sh, [R.hip[0] + 8, R.hip[1] + 4], 1)], front: '<circle cx="' + f1(a[0] - 3) + '" cy="' + f1(a[1] + 4) + '" r="5" class="pad3"/>' };
}, (R) => ({ back: G.pad([R.hip[0] - 12, R.hip[1] - 4], [R.hip[0] - 16, R.hip[1] - 54]) + G.frame([R.hip[0] + 42, R.hip[1] + 4], [R.hip[0] + 42, 150]) })), phases: ['Strecken', 'Kurz halten', 'Langsam senken', 'Unten'],
  cues: ['Lehne so einstellen, dass die Knie auf Höhe der Drehachse sind.', 'Rücken an die Lehne, an den Griffen festhalten.', 'Beine strecken, ohne die Knie zu überstrecken, und kurz halten.', 'Langsam senken und das Gewicht nicht ablegen.'] };
Q['Beinbeuger'] = { view: '0 40 200 120', f: (t) => {
  const k = ease(t), hip = [100, 112], R = body(hip, 180); R.hd = 185;
  const kn = pol(hip, 0, LEN.TH), a = pol(kn, mix(-2, -110, k), LEN.SH);
  R.L = [{ k: kn, a, toe: pol(a, mix(90, -20, k), LEN.FT) }];
  R.A = [armTo(R.sh, [R.sh[0] - 22, R.sh[1] + 8], 1)];
  R.back = G.pad([36, 120], [150, 120]) + G.thin([50, 124], [50, 150]) + G.thin([140, 124], [140, 150]);
  R.front = '<circle cx="' + f1(a[0] + 2) + '" cy="' + f1(a[1] - 4) + '" r="5" class="pad3"/>';
  return R;
}, phases: ['Beugen', 'Kurz halten', 'Langsam strecken', 'Gestreckt'],
  cues: ['Knie knapp hinter der Polsterkante, auf Höhe der Drehachse.', 'Rolle liegt über der Ferse am unteren Unterschenkel.', 'Fersen Richtung Gesäß beugen. Die Hüfte bleibt auf dem Polster.', 'Langsam strecken, bis die Beine fast gerade sind.'] };
Q['Beinbeuger sitzend'] = { view: '0 20 200 140', f: seated(-96, (R, t) => {
  const k = ease(t), kn = pol(R.hip, 0, LEN.TH), a = pol(kn, mix(5, 115, k), LEN.SH);
  return { L: [{ k: kn, a, toe: pol(a, mix(-85, 10, k), LEN.FT) }], A: [armTo(R.sh, [R.hip[0] + 8, R.hip[1] + 4], 1)], front: '<circle cx="' + f1(a[0]) + '" cy="' + f1(a[1] + 5) + '" r="5" class="pad3"/><rect x="' + f1(kn[0] - 22) + '" y="' + f1(kn[1] - 13) + '" width="24" height="7" rx="3" class="pad3"/>' };
}, (R) => ({ back: G.pad([R.hip[0] - 12, R.hip[1] - 4], [R.hip[0] - 16, R.hip[1] - 54]) + G.frame([R.hip[0] + 42, R.hip[1] - 4], [R.hip[0] + 42, 150]) })), phases: ['Beugen', 'Kurz halten', 'Langsam strecken', 'Gestreckt'],
  cues: ['Sitz so einstellen, dass das Knie auf Höhe des Drehpunkts ist; das Oberschenkelpolster fest einstellen.', 'Das Unterschenkelpolster liegt hinten über der Ferse.', 'Fersen nach unten und hinten beugen.', 'Langsam zurück, bis die Beine fast gestreckt sind.'] };
Q['Rumänisches Kreuzheben'] = { view: '0 0 200 160', f: (t) => {
  const k = ease(t), hip = mixP([96, 63], [120, 70], k), R = body(hip, mix(-90, -160, k));
  R.hd = mix(-90, -152, k);
  R.L = [legL(hip, [96, 145])];
  const bx = mix(94, 86, k), dx = bx - R.sh[0], h = [bx, R.sh[1] + Math.sqrt(Math.max(0, 55 * 55 - dx * dx))];
  R.A = [armTo(R.sh, h, 1)];
  R.front = G.plate(h);
  return R;
}, phases: ['Hüfte nach hinten', 'Dehnung', 'Hüfte nach vorn', 'Stehen'], tm: TM_ECC,
  cues: ['Aufrecht stehen, Stange schulterbreit vor den Oberschenkeln, Knie leicht gebeugt.', 'Hüfte nach hinten schieben, die Stange gleitet nah an den Beinen nach unten.', 'Rücken bleibt gerade, nur so tief, wie du eine Dehnung hinten im Oberschenkel spürst, etwa bis unter die Knie.', 'Hüfte nach vorn bringen und aufrichten, Gesäß anspannen.'] };
Q['Good Mornings'] = { view: '0 -10 200 170', f: (t) => {
  const k = ease(t), hip = mixP([96, 63], [118, 68], k), ta = mix(-90, -168, k), R = body(hip, ta);
  R.hd = mix(-90, -160, k);
  R.L = [legL(hip, [96, 145])];
  const bar = add(R.sh, pol([0, 0], ta + 90, 7));
  R.A = [{ e: pol(R.sh, ta + 150, 24), h: bar }];
  R.front = G.plate(bar);
  return R;
}, phases: ['Vorbeugen', 'Unten', 'Aufrichten', 'Stehen'], tm: TM_ECC,
  cues: ['Leichte Stange auf dem oberen Rücken, Füße hüftbreit, Knie leicht gebeugt.', 'Hüfte nach hinten schieben, der Rücken bleibt gerade.', 'Nur so weit vorbeugen, wie der Rücken gerade bleibt, höchstens bis etwa waagerecht.', 'Hüfte nach vorn bringen und aufrichten, mit leichtem Gewicht beginnen.'] };
Q['Hip Thrust'] = { view: '0 30 200 130', f: (t) => {
  const k = ease(t), sh = [56, 104], hip = mixP([82, 138], [104, 104], k);
  const R = { hip, sh, hd: Math.atan2(sh[1] - hip[1], sh[0] - hip[0]) / RAD - 20 * k };
  R.L = [legTo(hip, [134, 145])];
  R.A = [armTo(sh, [sh[0] + 6, sh[1] + 2], 1)];
  R.back = G.pad([30, 112], [60, 112], 10) + G.thin([34, 116], [34, 150]) + G.thin([56, 116], [56, 150]);
  R.front = G.plate([hip[0], hip[1] - 9]);
  return R;
}, phases: ['Hüfte hoch', 'Oben anspannen', 'Langsam senken', 'Unten'],
  cues: ['Oberer Rücken knapp unter den Schulterblättern an der Bank, Stange gepolstert über der Hüfte.', 'Füße hüftbreit so aufstellen, dass oben die Schienbeine senkrecht sind.', 'Hüfte nach oben drücken, bis Schultern, Hüfte und Knie eine Linie bilden; Kinn leicht zur Brust, Rippen unten.', 'Oben das Gesäß anspannen, nicht ins Hohlkreuz drücken, dann langsam senken.'] };
Q['Glute Bridge'] = { view: '0 60 200 100', f: (t) => {
  const k = ease(t), sh = [48, 144], hip = mixP([94, 144], [96, 120], k);
  const R = { hip, sh, hd: 180 };
  R.L = [legTo(hip, [130, 145])];
  R.A = [{ e: [sh[0] + 26, 146], h: [sh[0] + 50, 146] }];
  return R;
}, phases: ['Hüfte hoch', 'Oben anspannen', 'Langsam senken', 'Unten'],
  cues: ['Auf den Rücken legen, Knie gebeugt, Füße hüftbreit flach am Boden.', 'Bauch fest, Arme neben dem Körper.', 'Gesäß anspannen und die Hüfte heben, bis Schultern, Hüfte und Knie eine Linie bilden.', 'Kurz halten und langsam wieder senken.'] };
Q['Kickbacks am Kabel (Po)'] = { view: '0 -10 200 170', f: (t) => {
  const k = ease(t), R = body([108, 66], -80);
  R.L = [legTo(R.hip, [112, 145])];
  const a = pol(R.hip, mix(100, 140, k) - 0, LEN.TH + LEN.SH);
  const kick = pol(R.hip, mix(95, 155, k), LEN.TH + LEN.SH - 4);
  R.fL = [];
  R.L.push({ k: ik(R.hip, kick, LEN.TH, LEN.SH, 1), a: kick, toe: pol(kick, mix(10, -20, k), LEN.FT) });
  R.A = [armTo(R.sh, [R.sh[0] + 46, R.sh[1] + 6], 1)];
  R.back = G.frame([170, 150], [170, 20]) + G.wheel([166, 140]) + G.cable([166, 140], kick);
  return R;
}, phases: ['Nach hinten', 'Kurz halten', 'Langsam zurück', 'Unten'],
  cues: ['Manschette am Knöchel befestigen, vor dem Kabelzug festhalten.', 'Oberkörper leicht vorgeneigt, Bauch fest, Rücken gerade.', 'Bein gestreckt nach hinten führen, bis das Gesäß anspannt; nicht ins Hohlkreuz gehen.', 'Langsam zurück, ohne Schwung.'] };
const adduct = (out) => (t) => {
  const k = ease(t), B = frontBody([100, 100]), d = out ? mix(10, 30, k) : mix(30, 10, k);
  const R = { fv: true, B };
  R.legs = [{ hip: B.hR, k: [B.hR[0] + d, 110], a: [B.hR[0] + d + 2, 140], toe: [B.hR[0] + d + 8, 142] }, { hip: B.hL, k: [B.hL[0] - d, 110], a: [B.hL[0] - d - 2, 140], toe: [B.hL[0] - d - 8, 142] }];
  R.arms = [{ s: B.shR, e: [B.shR[0] + 6, B.shR[1] + 26], h: [B.shR[0] + 10, 98] }, { s: B.shL, e: [B.shL[0] - 6, B.shL[1] + 26], h: [B.shL[0] - 10, 98] }];
  const side = out ? 1 : -1;
  R.back = G.pad([76, 104], [124, 104], 10);
  R.front = '<rect x="' + f1(B.hR[0] + d + (out ? 4 : -10)) + '" y="104" width="6" height="22" rx="3" class="pad3"/><rect x="' + f1(B.hL[0] - d - (out ? 10 : -4)) + '" y="104" width="6" height="22" rx="3" class="pad3"/>';
  return R;
};
Q['Abduktoren (Maschine)'] = { view: '0 30 200 130', f: adduct(true), phases: ['Auseinander', 'Kurz halten', 'Langsam zurück', 'Zusammen'],
  cues: ['Aufrecht sitzen, Rücken an der Lehne, Polster liegen außen an den Knien.', 'Griffe festhalten, Bauch fest.', 'Beine nach außen drücken und kurz halten.', 'Langsam zurück, die Gewichte nicht aufschlagen lassen.'] };
Q['Adduktoren (Maschine)'] = { view: '0 30 200 130', f: adduct(false), phases: ['Zusammendrücken', 'Kurz halten', 'Langsam öffnen', 'Offen'],
  cues: ['Rücken und Gesäß an die Lehne, Polster innen an die Knie.', 'Startweite so wählen, dass du nur eine leichte Dehnung spürst.', 'Beine gleichmäßig zusammendrücken und kurz halten.', 'Langsam öffnen. Das Gewicht nicht fallen lassen.'] };
const calf = (seatedPose) => (t) => {
  const k = ease(t);
  if (seatedPose) {
    const R = body([80, 108], -92), toe = [140, 138], heelLift = mix(4, -10, k);
    const a = [toe[0] - 13, toe[1] + heelLift + 0];
    const kn = [a[0] + 2, a[1] - LEN.SH];
    R.hip = [kn[0] - LEN.TH, kn[1] + 2]; R.sh = pol(R.hip, -92, LEN.T); R.hd = -92;
    R.L = [{ k: kn, a, toe }];
    R.A = [armTo(R.sh, [kn[0] - 4, kn[1] - 6], 1)];
    R.back = G.pad([R.hip[0] - 14, R.hip[1] + 7], [R.hip[0] + 18, R.hip[1] + 7]) + G.thin([R.hip[0], R.hip[1] + 11], [R.hip[0], 150]) + G.box(128, 140, 22, 10) + G.pad([kn[0] - 16, kn[1] - 5], [kn[0] + 8, kn[1] - 5], 8);
    return R;
  }
  const toe = [110, 132], a = [toe[0] - 12, mix(136, 122, k)];
  const R = body([a[0] - 2, a[1] - 82], -90);
  R.L = [{ k: [a[0] - 1, a[1] - 40], a, toe }];
  R.A = [armTo(R.sh, [R.sh[0] + 6, R.sh[1] + 54], 1)];
  R.back = G.box(96, 136, 32, 14);
  R.front = G.dbV(R.A[0].h, 90);
  return R;
};
Q['Wadenheben'] = { view: '0 -20 200 176', f: calf(false), phases: ['Hochdrücken', 'Oben halten', 'Langsam senken', 'Dehnung'],
  cues: ['Fußballen auf die Stufe, Fersen frei. Schultern unter die Polster.', 'Knie fast gestreckt lassen.', 'So hoch wie möglich auf die Fußballen drücken und kurz halten.', 'Langsam senken, bis die Fersen unter der Stufe sind und die Wade gedehnt ist.'] };
Q['Wadenheben sitzend'] = { view: '0 30 200 130', f: calf(true), phases: ['Hochdrücken', 'Oben halten', 'Langsam senken', 'Dehnung'],
  cues: ['Sitzen, Fußballen auf der Stufe, das Polster liegt auf den Oberschenkeln über den Knien.', 'Fersen frei, Knie etwa 90 Grad gebeugt.', 'Fersen so hoch wie möglich drücken und kurz halten.', 'Langsam senken, bis die Wade gedehnt ist.'] };

/* Bauch */
Q['Crunches'] = { view: '0 60 200 100', f: (t) => {
  const k = ease(t), hip = [100, 142], R = { hip, hd: mix(180, 210, k) };
  R.sh = pol(hip, mix(180, 208, k), LEN.T);
  R.L = [legTo(hip, [140, 145])];
  R.A = [armTo(R.sh, add(R.sh, pol([0, 0], R.hd + 30, 10)), -1)];
  return R;
}, phases: ['Einrollen', 'Kurz halten', 'Langsam ablegen', 'Liegen'],
  cues: ['Auf den Rücken legen, Knie gebeugt, Füße am Boden.', 'Hände an die Schläfen oder vor der Brust kreuzen, nicht am Kopf ziehen.', 'Schultern vom Boden einrollen, der untere Rücken bleibt am Boden.', 'Langsam wieder ablegen.'] };
Q['Sit-ups'] = { view: '0 30 200 130', f: (t) => {
  const k = ease(t), hip = [100, 142], ta = mix(182, 285, k), R = { hip, hd: ta };
  R.sh = pol(hip, ta, LEN.T);
  R.L = [legTo(hip, [140, 145])];
  R.A = [armTo(R.sh, add(R.sh, pol([0, 0], ta + 40, 10)), -1)];
  R.back = '<rect x="132" y="140" width="22" height="6" rx="3" class="pad3"/>';
  return R;
}, phases: ['Aufrichten', 'Oben', 'Langsam ablegen', 'Liegen'],
  cues: ['Auf den Rücken legen, Knie gebeugt, Füße fixiert oder am Boden.', 'Arme vor der Brust kreuzen.', 'Oberkörper kontrolliert aufrichten, ohne Schwung.', 'Langsam Wirbel für Wirbel ablegen.'] };
Q['Beinheben liegend'] = { view: '0 30 200 130', f: (t) => {
  const k = ease(t), hip = [100, 142], R = { hip, sh: [50, 142], hd: 180 };
  const th = mix(-4, -80, k);
  const kn = pol(hip, th, LEN.TH);
  const a = pol(kn, th, LEN.SH);
  R.L = [{ k: kn, a, toe: pol(a, th + 90, LEN.FT) }];
  R.A = [{ e: [76, 146], h: [100, 146] }];
  return R;
}, phases: ['Beine heben', 'Oben', 'Langsam senken', 'Knapp über dem Boden'],
  cues: ['Auf den Rücken legen, Hände neben dem Gesäß, Beine gestreckt.', 'Den unteren Rücken in den Boden drücken.', 'Beine gestreckt bis etwa senkrecht heben.', 'Langsam senken, nur so tief, wie der untere Rücken am Boden bleibt.'] };
Q['Beinheben hängend'] = { view: '0 -60 200 220', f: (t) => {
  const k = ease(t), hand = [96, -46], hip = [96, 56], R = body(hip, -90);
  R.A = [armTo(R.sh, hand, 1)];
  const th = mix(92, 2, k), kn = pol(hip, th, LEN.TH), a = pol(kn, mix(92, 80, k), LEN.SH);
  R.L = [{ k: kn, a, toe: pol(a, mix(20, -10, k), LEN.FT) }];
  R.back = hangBar() + G.thin([20, -48], [20, 150]) + G.thin([160, -48], [160, 150]);
  return R;
}, phases: ['Beine heben', 'Oben', 'Langsam senken', 'Hängen'],
  cues: ['An der Stange hängen, Schultern aktiv nach unten ziehen.', 'Ohne Schwung arbeiten, der Oberkörper bleibt ruhig.', 'Knie oder gestreckte Beine mindestens bis auf Hüfthöhe heben, dabei das Becken leicht einrollen.', 'Langsam senken, nicht pendeln.'] };
Q['Russian Twists'] = { view: '0 40 200 120', f: (t) => {
  // Vorderansicht: sitzend, Oberkörper zurückgelehnt, Hände wandern von Seite zu Seite
  const s = Math.sin(t * Math.PI * 2), B = frontBody([100, 136], s * 8, 1 - 0.35 * Math.abs(s));
  B.neck = [100 + s * 10, 96]; B.shR = [B.neck[0] + 17 * (1 - 0.4 * Math.abs(s)), 99]; B.shL = [B.neck[0] - 17 * (1 - 0.4 * Math.abs(s)), 99];
  const h = [100 + s * 34, 120];
  const R = { fv: true, B };
  R.legs = [{ hip: B.hR, k: [114, 118], a: [116, 132], toe: [122, 134] }, { hip: B.hL, k: [86, 118], a: [84, 132], toe: [78, 134] }];
  R.arms = [{ s: B.shR, ...armF(B.shR, h, -1) }, { s: B.shL, ...armF(B.shL, h, 1) }];
  R.front = G.plate(h, 7);
  return R;
}, loop: 2600, phases: null,
  cues: ['Auf den Boden setzen, Knie gebeugt, Oberkörper leicht zurücklehnen, Rücken gerade.', 'Füße am Boden lassen oder für mehr Schwierigkeit anheben.', 'Den Oberkörper von Seite zu Seite drehen, die Hände folgen.', 'Ruhig und kontrolliert drehen, nicht reißen.'] };
Q['Ab Wheel Rollouts'] = { view: '0 40 200 120', f: (t) => {
  const k = ease(t), knee = [140, 144], hip = mixP([126, 104], [100, 128], k);
  const R = body(hip, 0);
  R.sh = mixP([96, 108], [64, 128], k);
  R.hd = Math.atan2(R.sh[1] - hip[1], R.sh[0] - hip[0]) / RAD;
  R.L = [{ k: knee, a: [knee[0] + 38, 146], toe: [knee[0] + 46, 144] }];
  R.L[0].k = ik(hip, [knee[0] + 0, 146], LEN.TH, 2, 1);
  R.L = [{ k: [knee[0], 146], a: [knee[0] + 38, 146], toe: [knee[0] + 46, 142] }];
  const wheel = [mix(98, 30, k), 141];
  R.A = [armTo(R.sh, [wheel[0], wheel[1] - 2], 1)];
  R.front = '<circle cx="' + f1(wheel[0]) + '" cy="' + f1(wheel[1]) + '" r="8" class="plate"/>';
  return R;
}, phases: ['Langsam ausrollen', 'Strecken', 'Zurückrollen', 'Unter den Schultern'], tm: TM_ECC,
  cues: ['Auf die Knie, das Rad unter den Schultern.', 'Bauch fest, Gesäß angespannt, kein Hohlkreuz.', 'Langsam nach vorn rollen, nur so weit, wie der Rücken gerade bleibt.', 'Mit dem Bauch zurückziehen, nicht mit der Hüfte nach hinten schieben.'] };
Q['Cable Crunch'] = { view: '0 20 200 140', f: (t) => {
  const k = ease(t), knee = [80, 146], hip = [82, 104], R = body(hip, mix(-75, -15, k));
  R.hd = mix(-60, 20, k);
  R.L = [{ k: knee, a: [knee[0] - 38, 146], toe: [knee[0] - 44, 142] }];
  R.L[0] = { k: [knee[0], 146], a: [knee[0] - 38, 146], toe: [knee[0] - 46, 142] };
  const h = add(R.sh, pol([0, 0], R.hd + 30, 10));
  R.A = [armTo(R.sh, h, -1)];
  R.back = G.frame([170, 150], [170, 20]) + G.wheel([166, 30]) + G.cable([166, 30], h);
  R.front = G.rope(h);
  return R;
}, phases: ['Einrollen', 'Kurz halten', 'Langsam zurück', 'Aufrecht'],
  cues: ['Vor dem hohen Kabelzug knien, Seil neben dem Kopf halten.', 'Die Hüfte bleibt an ihrem Platz.', 'Den Oberkörper einrollen, Ellbogen Richtung Knie, mit dem Bauch ziehen, nicht mit den Armen.', 'Langsam zurück, bis der Bauch gedehnt ist.'] };
Q['Bauchmaschine (Crunch)'] = { view: '0 0 200 160', f: seated((t) => mix(-92, -55, ease(t)), (R, t) => {
  const h = add(R.sh, pol([0, 0], R.hd + 80, 12));
  return { hd: R.hd + 20 * ease(t), A: [armTo(R.sh, h, -1)], front: '<circle cx="' + f1(h[0] + 3) + '" cy="' + f1(h[1]) + '" r="6" class="pad3"/>' };
}, (R) => ({ back: G.pad([R.hip[0] - 14, R.hip[1] - 4], [R.hip[0] - 18, R.hip[1] - 50]) })), phases: ['Einrollen', 'Kurz halten', 'Langsam zurück', 'Aufrecht'],
  cues: ['Sitz so einstellen, dass die Polster oben an der Brust liegen.', 'Füße fixieren, Griffe locker halten.', 'Oberkörper mit dem Bauch nach vorn einrollen, nicht mit den Armen drücken.', 'Langsam zurück, das Gewicht nicht ablegen.'] };
Q['Woodchopper am Kabel'] = { view: '0 -40 200 196', f: (t) => {
  const k = ease(t), B = frontBody([100, 70], mix(6, -6, k), 1 - 0.3 * Math.sin(k * Math.PI));
  const h = mixP([164, 8], [52, 96], k);
  const R = { fv: true, B };
  R.legs = [{ hip: B.hR, k: [B.hR[0] + 6, 107], a: [B.hR[0] + 10, 146], toe: [B.hR[0] + 18, 148] }, { hip: B.hL, k: [B.hL[0] - 6, 107], a: [B.hL[0] - 10, 146], toe: [B.hL[0] - 18, 148] }];
  R.arms = [{ s: B.shR, ...armF(B.shR, h, -1) }, { s: B.shL, ...armF(B.shL, h, 1) }];
  R.back = tower(192, -30) + G.wheel([188, -18]) + G.cable([188, -18], h);
  R.front = G.handle(h, 45, 5);
  return R;
}, phases: ['Diagonal ziehen', 'Unten', 'Langsam zurück', 'Oben'],
  cues: ['Seitlich zum hohen Kabelzug stellen, Füße etwas breiter als schulterbreit.', 'Griff mit beiden Händen, Arme fast gestreckt.', 'Diagonal von oben nach unten zur gegenüberliegenden Hüfte ziehen, der Oberkörper dreht mit, die Hüfte dreht leicht mit.', 'Langsam zurück, Rücken gerade.'] };
Q['Pallof Press'] = { view: '0 -30 200 186', f: (t) => {
  const R = body([96, 63], -90), k = ease(t);
  R.L = [legTo(R.hip, STAND_A)];
  const h = mixP([R.sh[0] + 8, R.sh[1] + 30], [R.sh[0] + 52, R.sh[1] + 20], k);
  R.A = [armTo(R.sh, h, 1)];
  R.back = G.frame([30, 150], [30, 20]) + G.wheel([34, R.sh[1] + 26]) + '<path d="' + seg([34, R.sh[1] + 26], h) + '" class="cable" style="stroke-dasharray:3 3"/>';
  R.front = G.handle(h, 90, 5);
  return R;
}, phases: ['Nach vorn drücken', 'Halten', 'Zurück zur Brust', 'An der Brust'], tm: [1000, 1500, 1000, 400],
  cues: ['Seitlich zum Kabelzug stellen, Rolle auf Brusthöhe, Griff mit beiden Händen an der Brust.', 'Füße hüftbreit, Knie leicht gebeugt, Bauch fest.', 'Griff gerade nach vorn drücken und halten, ohne dass der Körper zum Kabel dreht.', 'Kontrolliert zur Brust zurückführen.'] };

/* Sonstiges */
Q['Kettlebell Swings'] = { view: '0 -10 200 170', f: (t) => {
  // t: 0 = unten zwischen den Beinen, 1 = oben auf Brusthöhe
  const k = ease(t), hip = mixP([76, 74], [96, 63], k), R = body(hip, mix(-30, -90, k));
  R.hd = mix(-20, -90, k);
  R.L = [legTo(hip, [96, 145])];
  const ang = mix(108, -5, k), h = pol(R.sh, ang, 55);
  R.A = [armTo(R.sh, h, -1)];
  R.front = G.kb(h);
  return R;
}, tm: [550, 250, 650, 150], phases: ['Hüfte nach vorn', 'Schwebt', 'Zurückschwingen', 'Hüfte hinten'],
  cues: ['Füße etwas breiter als hüftbreit, die Kettlebell etwas vor dir.', 'Aus der Hüfte beugen, nicht in die Hocke gehen; die Knie nur leicht beugen, der Rücken bleibt gerade.', 'Die Hüfte kraftvoll nach vorn strecken, die Arme schwingen nur mit, etwa bis Brust- oder Schulterhöhe.', 'Die Kettlebell zwischen die Beine zurückschwingen lassen und dabei wieder aus der Hüfte beugen.'] };

/* Cardio: durchgehende Bewegung (t läuft im Kreis) */
Q['Fahrradergometer'] = { view: '0 0 200 160', loop: 1600, f: (t) => {
  const hip = [84, 86], R = body(hip, -70); R.hd = -65;
  const c = [112, 128], r = 17, a = t * 360, p1 = pol(c, a, r), p2 = pol(c, a + 180, r);
  R.L = [{ k: ik(hip, p1, LEN.TH, LEN.SH, -1), a: p1, toe: pol(p1, 0, LEN.FT - 2) }];
  R.fL = [{ k: ik(hip, p2, LEN.TH, LEN.SH, -1), a: p2, toe: pol(p2, 0, LEN.FT - 2) }];
  R.A = [armTo(R.sh, [R.sh[0] + 44, R.sh[1] + 16], 1)];
  R.back = G.pad([72, 92], [94, 92], 7) + G.frame([84, 96], [112, 128], [150, 50], [140, 54]) + G.frame([112, 128], [80, 150], [150, 150]) + '<circle cx="112" cy="128" r="17" class="wheelo"/>';
  return R;
}, phases: null,
  cues: ['Sattel so hoch stellen, dass das Knie unten noch leicht gebeugt ist, etwa 30 Grad.', 'Fußballen auf die Pedalachse stellen.', 'Oberkörper leicht nach vorn, Schultern und Arme locker.', 'Rund und gleichmäßig treten.'] };
Q['Laufband'] = { view: '0 -30 200 186', loop: 900, f: (t) => {
  const a = t * Math.PI * 2, hip = [92, 63 + 2 * Math.abs(Math.sin(a))], R = body(hip, -84); R.hd = -84;
  const foot = (ph) => { const s = Math.sin(ph), c = Math.cos(ph); return [92 + 26 * c, 143 - Math.max(0, s) * 18]; };
  const f1p = foot(a), f2p = foot(a + Math.PI);
  R.L = [{ k: ik(hip, f1p, LEN.TH, LEN.SH, -1), a: f1p, toe: pol(f1p, 5, LEN.FT) }];
  R.fL = [{ k: ik(hip, f2p, LEN.TH, LEN.SH, -1), a: f2p, toe: pol(f2p, 5, LEN.FT) }];
  const sw = Math.cos(a);
  R.A = [armAng(R.sh, 90 - 30 * sw, -10 - 30 * sw)];
  R.fA = [armAng(R.sh, 90 + 30 * sw, -10 + 30 * sw)];
  R.back = '<path d="M30 148H170" class="pad" style="stroke-width:6"/>' + G.frame([160, 146], [170, 40], [150, 40]);
  return R;
}, phases: null,
  cues: ['Am Rand aufsteigen und erst bei langsamem Band loslaufen; Sicherheitsclip anstecken.', 'Aufrecht laufen, nach vorn schauen.', 'Haltegriffe nur zum Gleichgewicht, nicht daran festhalten oder abstützen.', 'Geschwindigkeit und Steigung schrittweise erhöhen.'] };
Q['Stairmaster'] = { view: '0 -30 200 186', loop: 1300, f: (t) => {
  const s = Math.sin(t * Math.PI * 2), hip = [90, 60 + 6 * s], R = body(hip, -84);
  const p1 = [108, 120 + 14 * s], p2 = [96, 120 - 14 * s];
  R.L = [{ k: ik(hip, p1, LEN.TH, LEN.SH, -1), a: p1, toe: pol(p1, 5, LEN.FT) }];
  R.fL = [{ k: ik(hip, p2, LEN.TH, LEN.SH, -1), a: p2, toe: pol(p2, 5, LEN.FT) }];
  R.A = [armTo(R.sh, [R.sh[0] + 30, R.sh[1] + 34], 1)];
  R.back = G.frame([60, 150], [80, 140], [150, 140], [150, 30], [130, 40]) + G.pad([84, 128], [130, 112], 5) + G.pad([80, 112], [126, 96], 5);
  return R;
}, phases: null,
  cues: ['Aufrecht stehen, nach vorn schauen.', 'Ganzen Fuß auf die Stufe setzen.', 'Haltegriffe nur leicht zum Gleichgewicht nutzen, nicht darauf abstützen und nicht vornüberlehnen.', 'Tempo wählen, bei dem du gleichmäßig steigen kannst.'] };
Q['Crosstrainer'] = { view: '0 -30 200 186', loop: 1400, f: (t) => {
  const a = t * Math.PI * 2, hip = [90, 60 + 2 * Math.sin(a * 2)], R = body(hip, -86);
  const pedal = (ph) => [96 + 20 * Math.cos(ph), 132 + 7 * Math.sin(ph)];
  const p1 = pedal(a), p2 = pedal(a + Math.PI);
  R.L = [{ k: ik(hip, p1, LEN.TH, LEN.SH, -1), a: p1, toe: pol(p1, 3, LEN.FT) }];
  R.fL = [{ k: ik(hip, p2, LEN.TH, LEN.SH, -1), a: p2, toe: pol(p2, 3, LEN.FT) }];
  const h1 = [118 - 12 * Math.cos(a), 38], h2 = [118 + 12 * Math.cos(a), 38];
  R.A = [armTo(R.sh, h1, 1)];
  R.fA = [armTo(R.sh, h2, 1)];
  R.back = G.frame([40, 150], [170, 150], [150, 60]) + G.thin(h1, [126, 120]) + G.thin(h2, [126, 120]) + G.pad([p1[0] - 8, p1[1] + 5], [p1[0] + 12, p1[1] + 5], 5) + G.pad([p2[0] - 8, p2[1] + 5], [p2[0] + 12, p2[1] + 5], 5);
  return R;
}, phases: null,
  cues: ['Aufrecht stehen, die ganzen Füße bleiben auf den Pedalen.', 'Arme ziehen und schieben mit, die Beine leisten die Hauptarbeit.', 'Bauch leicht fest, nicht nach vorn lehnen.', 'Gleichmäßiges Tempo, die Stufe so wählen, dass die Bewegung rund bleibt.'] };
Q['Rudergerät'] = { view: '0 30 200 130', loop: 2400, f: (t) => {
  // Zug: Beine – Oberkörper – Arme; Rückweg: Arme – Oberkörper – Beine
  const ph = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  let legs, lean, arms;
  if (t < 0.4) { legs = ease(ph(t, 0, 0.25)); lean = ease(ph(t, 0.15, 0.32)); arms = ease(ph(t, 0.26, 0.4)); }
  else { arms = 1 - ease(ph(t, 0.4, 0.55)); lean = 1 - ease(ph(t, 0.5, 0.68)); legs = 1 - ease(ph(t, 0.62, 1)); }
  const hip = [mix(108, 70, legs), 132], R = body(hip, mix(-60, -105, lean)); R.hd = mix(-60, -100, lean);
  const foot = [156, 134];
  R.L = [{ k: ik(hip, foot, LEN.TH, LEN.SH, -1), a: foot, toe: pol(foot, -70, LEN.FT) }];
  const reach = add(R.sh, [52, 18]), pull = add(R.sh, [14, 28]);
  const h = mixP(reach, pull, arms);
  R.A = [armTo(R.sh, h, 1)];
  R.back = G.frame([20, 146], [180, 146]) + G.pad([hip[0] - 12, 138], [hip[0] + 10, 138], 6) + G.pad([150, 120], [160, 140], 6) + '<circle cx="182" cy="122" r="12" class="wheelo"/>' + G.cable([176, 120], h) + G.handle(h, 90, 5);
  return R;
}, phases: null,
  cues: ['Füße fest in die Schlaufen, Griff locker mit gestreckten Armen.', 'Ziehen in dieser Reihenfolge: Beine strecken, dann den Oberkörper leicht zurücklehnen, dann die Arme zum unteren Brustkorb ziehen.', 'Zurück in umgekehrter Reihenfolge: Arme, Oberkörper, zuletzt die Beine beugen.', 'Der Rücken bleibt gerade; die meiste Kraft kommt aus den Beinen.'] };
Q['Seilspringen'] = { view: '0 -40 200 196', loop: 600, f: (t) => {
  const a = t * Math.PI * 2, jump = Math.max(0, Math.sin(a)) * 8, hip = [96, 63 - jump], R = body(hip, -90);
  const foot = [96, 145 - jump];
  R.L = [{ k: ik(hip, [foot[0], foot[1]], LEN.TH, LEN.SH, -1), a: foot, toe: pol(foot, 30, LEN.FT) }];
  const h = [R.sh[0] + 14, R.sh[1] + 50];
  R.A = [armTo(R.sh, h, 1)];
  const rope = [96 + 46 * Math.cos(a + Math.PI / 2) * 0.35, 50 + 92 * Math.sin(a + Math.PI / 2) * -1];
  const rp = (t * 360 + 90) % 360, ry = 54 - 96 * Math.cos(rp * RAD);
  R.back = '<path d="' + M(h) + 'Q' + f1(96 - 50 * Math.sin(rp * RAD)) + ' ' + f1(ry) + ' ' + f1(h[0]) + ' ' + f1(h[1]) + '" class="cable"/>';
  return R;
}, phases: null,
  cues: ['Seillänge so wählen, dass die Griffe etwa bis unter die Achseln reichen, wenn du mittig auf dem Seil stehst.', 'Ellbogen nah am Körper, das Seil aus den Handgelenken drehen.', 'Nur knapp abspringen und auf den Fußballen landen.', 'Aufrecht bleiben, locker in den Knien.'] };

/* ---------- 3D-Übungen ---------- */
// Diese Übungen zeigt die App als drehbare 3D-Animation (Ordner uebungen3d). Der Wert ist der Dateiname des Vorschaubilds.
// Die Strichfigur oben bleibt als Ersatz, falls ein Gerät kein WebGL kann oder das Laden scheitert.
const UEB3D_BILD = {
  'Brustpresse (Maschine)': 'brustpresse',
  'Latzug': 'latzug',
  'Schrägbankdrücken (KH)': 'schraegbank',
  'Überkopf-Trizepsstrecken am Kabel': 'trizeps',
  'Rudermaschine': 'rudern',
  'Preacher Curls (Maschine)': 'preacher',
  'Seitheben am Kabel': 'seitheben',
  'Fahrradergometer': 'fahrrad',
  'Adduktoren (Maschine)': 'adduktoren',
  'Beinbeuger': 'beinbeuger',
  'Beinstrecker': 'beinstrecker',
  'Wadenheben': 'wadenheben',
};
const UEB3D_DATEIEN = ['uebungen3d/three.min.js', 'uebungen3d/koerper.js', 'uebungen3d/uebungen3d.js'];
let ueb3dLaden = null, ueb3dAus = false;
const ladeSkript = (src) => new Promise((ok, fehler) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); fehler(new Error(src)); }; document.head.append(s); });
function startUeb3d() {
  const platz = document.querySelector('[data-ueb3d]');
  if (!platz) return;
  if (!ueb3dLaden) ueb3dLaden = UEB3D_DATEIEN.reduce((p, f) => p.then(() => ladeSkript(f)), Promise.resolve());
  const zeige = () => { const p = document.querySelector('[data-ueb3d]'); if (p) window.UEB3D.einhaengen(p, p.dataset.ueb3d); };
  const ersatz = () => { ueb3dAus = true; document.querySelectorAll('[data-ueb3d]').forEach((p) => { p.outerHTML = strichSvg(p.dataset.ueb3d, 'big'); }); startAnims(); };
  if (window.UEB3D) { try { zeige(); } catch (e) { ersatz(); } return; }
  ueb3dLaden.then(zeige).catch(() => { ueb3dLaden = null; ersatz(); });
}

/* ---------- Ausgabe ---------- */
const ANIM = Q;
const hasAnim = (name) => !!Q[name];
function animFrame(A, t, ghost) {
  const R = A.f(t);
  const body = R.fv ? drawFront(R) : drawSide(R);
  return ghost ? '<g class="ghost">' + body + '</g>' : G.ground() + body;
}
// Takt: Standard ziehen/drücken 1,1 s, halten 0,4 s, langsam zurück 1,5 s, Pause 0,4 s. Cardio läuft durchgehend.
function animClock(A, ms) {
  if (A.loop) return { t: (ms % A.loop) / A.loop, ph: -1 };
  const tm = A.tm || [1100, 400, 1500, 400], tot = tm[0] + tm[1] + tm[2] + tm[3], c = ms % tot;
  if (c < tm[0]) return { t: c / tm[0], ph: 0 };
  if (c < tm[0] + tm[1]) return { t: 1, ph: 1 };
  if (c < tm[0] + tm[1] + tm[2]) return { t: 1 - (c - tm[0] - tm[1]) / tm[2], ph: 2 };
  return { t: 0, ph: 3 };
}
// Die Übungen bewegen sich mit ease innerhalb der Bausteine; hier läuft t linear
const strichSvg = (name, cls) => '<svg class="anim ' + (cls || '') + '" viewBox="' + Q[name].view + '" data-anim="' + name.replace(/"/g, '&quot;') + '" role="img" aria-label="Animation: ' + name.replace(/"/g, '&quot;') + '"></svg>';
function animSvg(name, cls) {
  const bild = UEB3D_BILD[name];
  if (!bild || ueb3dAus) return strichSvg(name, cls);
  const src = 'uebungen3d/' + bild + '.webp';
  return cls === 'small' ? '<img class="anim small" src="' + src + '" alt="">' : '<div class="u3" data-ueb3d="' + name + '"><div class="u3-warten"><img src="' + src + '" alt=""><span>3D-Ansicht lädt …</span></div></div>';
}
let animOn = false;
function animLoop(ms) {
  const els = document.querySelectorAll('svg[data-anim]');
  if (!els.length) { animOn = false; return; }
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  els.forEach((el) => {
    const A = Q[el.dataset.anim]; if (!A) return;
    if (still) { el.innerHTML = A.loop ? animFrame(A, 0) : animFrame(A, 0, true) + animFrame(A, 1); return; }
    el.innerHTML = animFrame(A, animClock(A, ms).t);
  });
  const cap = document.querySelector('[data-anim-cap]');
  if (cap) {
    const A = Q[cap.dataset.animCap], c = A ? animClock(A, ms) : null;
    const txt = still || !A || !A.phases || !c || c.ph < 0 ? '' : A.phases[c.ph];
    if (cap.textContent !== txt) cap.textContent = txt;
  }
  if (still) { animOn = false; return; }
  requestAnimationFrame(animLoop);
}
function startAnims() { startUeb3d(); if (!animOn && document.querySelector('svg[data-anim]')) { animOn = true; requestAnimationFrame(animLoop); } }
