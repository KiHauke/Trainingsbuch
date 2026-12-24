/* Trainingsbuch – Übungen in 3D: Figur, Gerätebauteile, 12 Übungen und die Ansicht dazu.
   Wird erst geladen, wenn eine 3D-Übung geöffnet wird (siehe anim.js). Braucht three.min.js und koerper.js.
   Längen in Metern, die Figur schaut nach +z, links am Körper ist +x. */
'use strict';
(() => {
/* 3D-Figur: setzt das Körpermodell aus koerper.js über Gelenkwinkel und Zielpunkte in Pose.
   Einheiten: Meter. Die Figur schaut nach +z, links am Körper ist +x, oben ist +y. */
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const QU = () => new THREE.Quaternion();
const axisQ = (x, y, z, grad) => QU().setFromAxisAngle(V3(x, y, z).normalize(), grad * Math.PI / 180);
const mixN = (a, b, t) => a + (b - a) * t;
const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (6 * t - 15) + 10); };

// Drehung, die ein Glied (Richtung u, Scharnierachse n) aus der Grundstellung in die Zielstellung bringt
function rahmen(u, n) {
  const a = u.clone().normalize(), c = n.clone().addScaledVector(a, -n.dot(a)).normalize(), b = c.clone().cross(a);
  return new THREE.Matrix4().makeBasis(a, b, c);
}
const drehung = (u0, n0, u1, n1) => QU().setFromRotationMatrix(rahmen(u1, n1).multiply(rahmen(u0, n0).transpose()));

const ELTERN = { spine05: 'pelvis', spine04: 'spine05', spine03: 'spine04', spine02: 'spine03', spine01: 'spine02', neck: 'spine01', head: 'neck',
  clavicle: 'spine01', shoulder01: 'clavicle', upperarm01: 'shoulder01', upperleg01: 'pelvis' };

class Figur {
  constructor(K, farben) {
    const roh = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
    const g = this.geo = new THREE.BufferGeometry();
    const p = Float32Array.from(roh(K.pos, Int16Array), (v) => v / 10000);
    const idx = roh(K.idx, Uint16Array), si = roh(K.si, Uint8Array), sw = roh(K.sw, Uint8Array);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    this.masken = roh(K.mask, Uint8Array); this.maskenNamen = K.masks;
    g.setAttribute('muskel', new THREE.BufferAttribute(new Uint8Array(p.length / 3 * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // Füße stecken in Schuhen: diese Dreiecke weglassen
    const fuss = K.bones.map((b) => b.startsWith('foot'));
    const imSchuh = (v) => fuss[si[v * 4]] && p[v * 3 + 1] < -0.728;
    g.setIndex(Array.from({ length: idx.length / 3 }, (_, i) => [idx[i * 3], idx[i * 3 + 1], idx[i * 3 + 2]]).filter((t) => !t.every(imSchuh)).flat());

    this.namen = K.bones; this.saum = { value: -0.2 }; this.winkel = {};
    this.ruhe = {}; K.bones.forEach((b, i) => { this.ruhe[b] = V3(...K.head[i]); });
    this.griff = {}; for (const s in K.grip) { const [w, fd, ac, pn, c] = K.grip[s].map((v) => V3(...v)); this.griff[s] = { w, fd, ac, pn, c }; }
    this.pose = {}; K.bones.forEach((b) => { this.pose[b] = { q: QU(), p: this.ruhe[b].clone() }; });
    this.knochen = K.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.mesh = new THREE.SkinnedMesh(g, this.material(farben));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.bind(new THREE.Skeleton(this.knochen, K.head.map((h) => new THREE.Matrix4().makeTranslation(-h[0], -h[1], -h[2]))), new THREE.Matrix4());
    this.gruppe = new THREE.Group(); this.gruppe.add(this.mesh);
    this.schuhe = ['.L', '.R'].map((s) => { const m = schuh(farben, s === '.L' ? 1 : -1); this.gruppe.add(m); return [s, m]; });
  }
  // Haupt- und Hilfsmuskeln einer Übung einfärben; saum = Höhe des Hosenbeins
  zeigeMuskeln(haupt, neben, saum = -0.2, nurLinks = false) {
    const n = this.maskenNamen, k = n.length, M = this.masken, a = this.geo.attributes.muskel, wahl = [haupt, neben].map((l) => l.map((m) => { const i = n.indexOf(m); if (i < 0) throw new Error('Muskel ' + m); return i; }));
    for (let v = 0; v < a.count; v++) for (let c = 0; c < 2; c++) { let w = 0; if (!nurLinks || this.geo.attributes.position.getX(v) > 0) for (const i of wahl[c]) w = Math.max(w, M[v * k + i]); a.array[v * 2 + c] = w; }
    a.needsUpdate = true; this.saum.value = saum;
  }
  // Hose und Muskeln werden pro Bildpunkt eingefärbt, damit die Kanten sauber sind
  material(f) {
    const m = new THREE.MeshStandardMaterial({ color: f.haut, roughness: 0.62, metalness: 0 });
    m.onBeforeCompile = (s) => {
      this.uniforms = s.uniforms;
      s.uniforms.hose = { value: new THREE.Color(f.hose) };
      s.uniforms.haupt = { value: new THREE.Color(f.haupt) };
      s.uniforms.neben = { value: new THREE.Color(f.neben) };
      s.uniforms.saum = this.saum;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 muskel; varying vec2 vMuskel; varying vec3 vRuhe; uniform float saum;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuskel = muskel; vRuhe = position; float h = smoothstep(saum - 0.015, saum + 0.01, position.y) * (1.0 - smoothstep(0.135, 0.165, position.y)) * step(abs(position.x), 0.26); transformed += normal * 0.008 * h;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 hose, haupt, neben; uniform float saum; varying vec2 vMuskel; varying vec3 vRuhe;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float inHose = step(saum, vRuhe.y) * step(vRuhe.y, 0.150) * step(abs(vRuhe.x), 0.26);
          diffuseColor.rgb = mix(diffuseColor.rgb, hose, inHose);
          vec2 mk = smoothstep(vec2(-0.0025), vec2(0.0025), (vMuskel - 0.502) * 0.102);   // Abstand zum Muskelrand in m
          diffuseColor.rgb = mix(diffuseColor.rgb, neben, mk.y * 0.92);
          diffuseColor.rgb = mix(diffuseColor.rgb, haupt, mk.x * 0.92);`);
    };
    return m;
  }
  R(b) { return this.pose[b].q; }
  P(b) { return this.pose[b].p; }
  setze(b, q, p) { this.pose[b].q.copy(q); this.pose[b].p.copy(p); }
  // Kopf eines Knochens aus dem übergeordneten Knochen
  an(b, eltern) { return this.ruhe[b].clone().sub(this.ruhe[eltern]).applyQuaternion(this.R(eltern)).add(this.P(eltern)); }
  haenge(b, q) {
    const s = /\.[LR]$/.test(b) ? b.slice(-2) : '', n = s ? b.slice(0, -2) : b, e = ELTERN[n], E = e + (this.ruhe[e] ? '' : s);
    this.setze(b, q, this.an(b, E));
  }
  // Rumpf: Hüftmitte in Weltkoordinaten, Neigung nach hinten in Grad
  rumpf(huefte, zurueck, kopf = 0) {
    const q = axisQ(1, 0, 0, -zurueck), m = this.ruhe['upperleg01.L'].clone().setX(0);
    this.setze('pelvis', q, this.ruhe.pelvis.clone().sub(m).applyQuaternion(q).add(huefte));
    ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((b) => this.haenge(b, q));
    this.haenge('neck', axisQ(1, 0, 0, -zurueck - kopf * 0.5)); this.haenge('head', axisQ(1, 0, 0, -zurueck - kopf));
  }
  // Schultergürtel: heben = Schlüsselbein nach oben, zurueck = Schulterblätter zusammen, dreh = Schulterblatt nach außen oben (Grad)
  schulter(s, heben, zurueck, dreh) {
    const x = s === '.L' ? 1 : -1, r = this.R('spine01');
    const c = r.clone().multiply(axisQ(0, 0, 1, x * heben)).multiply(axisQ(0, 1, 0, x * zurueck));
    this.haenge('clavicle' + s, c);
    this.haenge('shoulder01' + s, c.clone().multiply(axisQ(0, 0, 1, x * dreh)));
    this.haenge('upperarm01' + s, QU());
    return this.P('upperarm01' + s);
  }
  // Zwei-Glieder-Kette von a nach b, mittleres Gelenk zeigt Richtung pol
  static kette(a, b, l1, l2, pol) {
    const d = b.clone().sub(a), L = Math.min(d.length(), (l1 + l2) * 0.9995); d.normalize();
    const w = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))));
    const p = pol.clone().addScaledVector(d, -pol.dot(d)).normalize();
    return a.clone().addScaledVector(d, l1 * Math.cos(w)).addScaledVector(p, l1 * Math.sin(w));
  }
  // Arm mit fester Griffmitte: Ellbogen wird gesucht und zeigt Richtung pol
  arm(s, mitte, handQ, pol) {
    const r = this.ruhe, G = this.griff[s], S = this.P('upperarm01' + s).clone();
    const l1 = r['lowerarm01' + s].distanceTo(r['upperarm01' + s]), l2 = r['hand' + s].distanceTo(r['lowerarm01' + s]);
    const W = mitte.clone().sub(G.c.clone().sub(G.w).applyQuaternion(handQ)), d = W.clone().sub(S).normalize();
    const E = Figur.kette(S, W, l1, l2, pol), p = pol.clone().addScaledVector(d, -pol.dot(d));
    this.armZu(s, E, W, handQ, p.cross(d));
  }
  // Arm mit fester Richtung von Ober- und Unterarm; achse = Scharnierachse des Ellbogens. Gibt die Griffmitte zurück.
  armFrei(s, u, f, achse, handQ) {
    const r = this.ruhe, G = this.griff[s], S = this.P('upperarm01' + s).clone();
    const E = S.clone().addScaledVector(u.clone().normalize(), r['lowerarm01' + s].distanceTo(r['upperarm01' + s]));
    const W = E.clone().addScaledVector(f.clone().normalize(), r['hand' + s].distanceTo(r['lowerarm01' + s]));
    this.armZu(s, E, W, handQ, achse);
    return G.c.clone().sub(G.w).applyQuaternion(handQ).add(W);
  }
  armZu(s, E, W, handQ, n1) {
    const r = this.ruhe, S = this.P('upperarm01' + s).clone(), E0 = r['lowerarm01' + s], S0 = r['upperarm01' + s], W0 = r['hand' + s];
    const u0 = E0.clone().sub(S0), f0 = W0.clone().sub(E0), n0 = u0.clone().cross(f0), u1 = E.clone().sub(S), f1 = W.clone().sub(E), l = u0.length() + f0.length();
    const qo = drehung(u0, n0, u1, n1), qu = drehung(f0, n0, f1, n1);
    const rs = this.R('shoulder01' + s), schwung = QU().setFromUnitVectors(u0.clone().applyQuaternion(rs).normalize(), u1.clone().normalize()).multiply(rs);
    this.setze('upperarm01' + s, schwung.clone().slerp(qo, 0.5), S);
    this.setze('upperarm02' + s, qo, r['upperarm02' + s].clone().sub(E0).applyQuaternion(qo).add(E));
    const dreh = QU().setFromUnitVectors(this.griff[s].fd.clone().applyQuaternion(handQ).normalize(), f1.clone().normalize()).multiply(handQ);
    this.setze('lowerarm01' + s, qu.clone().slerp(dreh, 0.2), E);
    this.setze('lowerarm02' + s, qu.clone().slerp(dreh, 0.7), r['lowerarm02' + s].clone().sub(E0).applyQuaternion(qu).add(E));
    this.setze('hand' + s, handQ, W);
    const D = 180 / Math.PI, fd = this.griff[s].fd.clone().applyQuaternion(handQ);
    this.winkel[s] = { schulter: S, ellbogen: E, hand: W, streckung: S.distanceTo(W) / l, beugung: u1.angleTo(f1) * D, gelenk: fd.angleTo(f1) * D, drehung: 2 * Math.acos(Math.min(1, Math.abs(qu.dot(dreh)))) * D };
  }
  // Hand über Fingerrichtung und Richtung, in die die Handfläche zeigt
  handP(s, finger, flaeche) { const G = this.griff[s]; return drehung(G.fd, G.pn, finger, flaeche); }
  // Drehung der Hand: Fingerrichtung (Handgelenk zu Knöchel) und Richtung Kleinfinger zu Zeigefinger
  hand(s, finger, zeige) { const G = this.griff[s]; return drehung(G.fd, G.ac, finger, zeige); }
  // Bein zum Knöchelpunkt, Knie zeigt Richtung pol. fuss: feste Drehung (Quaternion) oder Winkel zum Unterschenkel in Grad (+ = Fußspitze gestreckt)
  bein(s, knoechel, pol, fuss) {
    const r = this.ruhe, x = V3(1, 0, 0);
    this.haenge('upperleg01' + s, QU());
    const H = this.P('upperleg01' + s).clone(), H0 = r['upperleg01' + s], K0 = r['lowerleg01' + s], A0 = r['foot' + s];
    const u0 = K0.clone().sub(H0), f0 = A0.clone().sub(K0), l1 = u0.length(), l2 = f0.length(), d = knoechel.clone().sub(H).normalize();
    const K = Figur.kette(H, knoechel, l1, l2, pol), n = pol.clone().addScaledVector(d, -pol.dot(d)).cross(d);
    const u1 = K.clone().sub(H), f1 = knoechel.clone().sub(K), qo = drehung(u0, x, u1, n), qu = drehung(f0, x, f1, n);
    const becken = this.R('pelvis');
    this.setze('upperleg01' + s, qo, H);
    this.setze('upperleg02' + s, qo, r['upperleg02' + s].clone().sub(H0).applyQuaternion(qo).add(H));
    this.setze('lowerleg01' + s, qu, K);
    this.setze('lowerleg02' + s, qu, r['lowerleg02' + s].clone().sub(K0).applyQuaternion(qu).add(K));
    this.setze('foot' + s, typeof fuss === 'number' ? qu.clone().multiply(axisQ(1, 0, 0, fuss)) : fuss, knoechel);
    this.winkel['bein' + s] = { huefte: H, knie: K, knoechel: knoechel.clone(), streckung: H.distanceTo(knoechel) / (l1 + l2), beugung: u1.angleTo(f1) * 180 / Math.PI };
  }
  // Bein mit fester Richtung von Ober- und Unterschenkel
  beinFrei(s, u, f, pol, fuss) {
    this.haenge('upperleg01' + s, QU());
    const r = this.ruhe, K = this.P('upperleg01' + s).clone().addScaledVector(u.clone().normalize(), r['lowerleg01' + s].distanceTo(r['upperleg01' + s]));
    this.bein(s, K.addScaledVector(f.clone().normalize(), r['foot' + s].distanceTo(r['lowerleg01' + s])), pol, fuss);
    return this.winkel['bein' + s];
  }
  fertig() {
    this.namen.forEach((b, i) => { const p = this.pose[b]; this.knochen[i].matrixWorld.compose(p.p, p.q, V3(1, 1, 1)); });
    this.schuhe.forEach(([s, m]) => { m.position.copy(this.P('foot' + s)); m.quaternion.copy(this.R('foot' + s)); });
  }
}

// Turnschuh: Seitenprofil, abgerundet aufgezogen
function schuh(f, x) {
  const g = new THREE.Group(), form = (pts) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p))); s.closePath(); return s; };
  const bau = (shape, breite, rund, mat) => { const e = new THREE.ExtrudeGeometry(shape, { depth: breite - 2 * rund, bevelEnabled: true, bevelThickness: rund, bevelSize: rund * 0.8, bevelSegments: 5, curveSegments: 20 }); e.translate(0, 0, -(breite - 2 * rund) / 2); e.rotateY(-Math.PI / 2);
    // vorne und an der Ferse schmaler
    const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = 1 - 0.32 * stufe(0.12, 0.215, z) - 0.2 * stufe(-0.02, -0.075, z) - 0.25 * stufe(-0.03, 0.03, p.getY(i)); p.setX(i, p.getX(i) * k); } e.computeVertexNormals(); const m = new THREE.Mesh(e, mat); m.castShadow = true; return m; };
  g.add(bau(form([[-0.055, -0.052], [-0.062, -0.01], [-0.048, 0.03], [0.0, 0.028], [0.045, 0.012], [0.10, -0.012], [0.165, -0.026], [0.198, -0.042], [0.2, -0.052], [0.07, -0.054]]), 0.098, 0.024, new THREE.MeshStandardMaterial({ color: f.schuh, roughness: 0.7 })));
  g.add(bau(form([[-0.066, -0.066], [-0.068, -0.052], [0.05, -0.05], [0.205, -0.048], [0.205, -0.062], [0.06, -0.067]]), 0.104, 0.007, new THREE.MeshStandardMaterial({ color: f.sohle, roughness: 0.8 })));
  g.position.x = 0; g.userData.x = x;
  const aussen = new THREE.Group(); g.rotation.y = x * 0.06; g.position.set(x * 0.004, 0, 0); aussen.add(g); return aussen;
}

/* Bauteile für die Geräte: Polster, Rohre, Hebel, Seile, Gewichtsblöcke. Einheiten in Metern. */
const UEBUNGEN = {};
const Y = V3(0, 1, 0);
class Bau {
  constructor(farbe) {
    const std = (c, r, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    this.gruppe = new THREE.Group(); this.turm = new THREE.Group(); this.gruppe.add(this.turm);   // turm wird durchsichtig, wenn er vor der Figur steht
    this.m = { rahmen: std(farbe.rahmen, 0.45, 0.1), polster: std(farbe.polster, 0.75), stahl: std(farbe.stahl, 0.3, 0.6), block: std(farbe.block, 0.6), seil: std(farbe.seil, 0.5), griff: std(farbe.griff, 0.7) };
  }
  add(geo, mat, x, y, z, ziel = this.gruppe) { const m = new THREE.Mesh(geo, this.m[mat]); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; ziel.add(m); return m; }
  static kasten(w, h, d, r = 0.012) {
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r, P = Math.PI;
    s.absarc(a, b, r, 0, P / 2); s.absarc(-a, b, r, P / 2, P); s.absarc(-a, -b, r, P, 1.5 * P); s.absarc(a, -b, r, 1.5 * P, 2 * P);
    const f = Math.min(0.01, r), e = new THREE.ExtrudeGeometry(s, { depth: d - 2 * f, bevelEnabled: true, bevelSize: 0, bevelOffset: 0, bevelThickness: f, bevelSegments: 1, curveSegments: 6 });
    return e.translate(0, 0, -(d - 2 * f) / 2);
  }
  kasten(mat, w, h, d, x, y, z, ziel, r) { return this.add(Bau.kasten(w, h, d, r), mat, x, y, z, ziel); }
  // Polster zwischen zwei Punkten in der y-z-Ebene; dicke zeigt nach „hinten“ weg vom Körper
  polster(breite, dicke, a, b, x = 0, ziel) { const m = this.kasten('polster', breite, dicke, a.distanceTo(b), x, 0, 0, ziel, Math.min(0.03, dicke * 0.45)); m.position.copy(a).add(b).multiplyScalar(0.5); m.position.x += x; m.quaternion.setFromUnitVectors(V3(0, 0, 1), b.clone().sub(a).normalize()); return m; }
  // Stab zwischen zwei Punkten, später mit spann() verschiebbar
  stab(mat, r, a, b, ziel) { const m = this.add(new THREE.CylinderGeometry(r, r, 1, 18), mat, 0, 0, 0, ziel); if (a) Bau.spann(m, a, b); return m; }
  static spann(m, a, b) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.y = l; m.quaternion.setFromUnitVectors(Y, d.divideScalar(l)); }
  // Vierkantrohr zwischen zwei Punkten
  balken(a, b, w = 0.055, ziel) { const m = this.kasten('rahmen', w, w, a.distanceTo(b), 0, 0, 0, undefined, 0.008); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); if (ziel) ziel.add(m); return m; }   // erst ausrichten, dann an die bewegte Gruppe hängen
  rolle(mat, r, a, b, ziel) { const m = this.stab(mat, r, a, b, ziel); return m; }
  rad(x, y, z, quer = true, ziel = this.turm, r = 0.045) { const g = new THREE.CylinderGeometry(r, r, 0.026, 28); if (quer) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2); return this.add(g, 'block', x, y, z, ziel); }
  // Gewichtsturm: gibt eine Funktion zurück, die die gezogenen Platten um hub anhebt
  gewichte(x, z, hoehe = 1.5, drehen = 0, ziel = this.turm) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = drehen; ziel.add(g);
    for (const s of [-0.2, 0.2]) { this.kasten('rahmen', 0.055, hoehe, 0.07, s, hoehe / 2, 0, g); this.stab('stahl', 0.009, V3(s * 0.45, 0.04, 0), V3(s * 0.45, hoehe, 0), g); }
    this.kasten('rahmen', 0.455, 0.06, 0.07, 0, hoehe, 0, g); this.kasten('rahmen', 0.455, 0.05, 0.3, 0, 0.025, 0, g);
    const p = new THREE.Group(); g.add(p);
    for (let i = 0; i < 12; i++) this.kasten('block', 0.28, 0.04, 0.12, 0, 0.09 + i * 0.044, 0, i > 6 ? p : g, 0.006);
    const seil = this.stab('seil', 0.004, null, null, g), oben = V3(0, hoehe - 0.03, 0), top = 0.09 + 11 * 0.044 + 0.02;
    return (hub) => { p.position.y = hub; Bau.spann(seil, V3(0, top + hub, 0), oben); };
  }
}
// Kurzformen für beide Seiten
const SEITEN = [['.L', 1], ['.R', -1]];
const rad = (g) => g * Math.PI / 180;
const HUEFT_H = 0.515;                     // Hüftgelenk beim Sitzen, Oberschenkel waagerecht
const fuesseAmBoden = (F, x = 0.17, z = 0.41) => SEITEN.forEach(([s, k]) => F.bein(s, V3(k * x, 0.0723, z), V3(k * 0.12, 1, 0.6), axisQ(0, 1, 0, k * 7)));
// Sitz mit Fuß
const sitz = (B, z = -0.03, y = 0.385, t = 0.36) => { B.kasten('polster', 0.36, 0.065, t, 0, y, z, undefined, 0.03); B.kasten('rahmen', 0.07, y - 0.03, 0.08, 0, (y - 0.03) / 2, z); };
// Rückenlehne passend zu einem Rumpf, der um zurueck Grad geneigt ist
const lehne = (B, huefte, zurueck, von = 0.02, bis = 0.56, breite = 0.32, tiefe = 0.135) => {
  const o = V3(0, Math.cos(rad(zurueck)), -Math.sin(rad(zurueck))), h = V3(0, -Math.sin(rad(zurueck)), -Math.cos(rad(zurueck)));
  const p = (l) => huefte.clone().addScaledVector(o, l).addScaledVector(h, tiefe + 0.03);
  return [B.polster(breite, 0.06, p(von), p(bis)), p(von), p(bis), h];
};

/* Latzug zur oberen Brust, breiter Obergriff.
   Vorgaben aus den Quellen: Rücklage klein und während des Zugs konstant (ACE: höchstens 30 Grad), Griff 1,5-fache Schulterbreite (Andersen 2014),
   Schulterblätter starten den Zug (ACE, NASM), Stange zur oberen Brust (ACE, ExRx), oben Arme gestreckt und Schultern leicht angehoben (ACE). */
const LATZUG = UEBUNGEN['Latzug'] = {
  haupt: ['lat'], neben: ['rueckenmitte', 'hintereSchulter', 'bizeps'],
  sicht: 'Schräg', kamera: { mitte: [0, 1.08, 0.30], hoehe: 2.36, breite: 1.6 },
  ruecklage: 15, griff: 0.60, stangeZ: 0.04, oben: 1.63, unten: 1.02,
  takt: [1400, 500, 2200, 500],
  start: 'Start: Schultern nach unten ziehen',
  phasen: ['Ziehen: Ellbogen nach unten führen', 'Unten: Stange an der oberen Brust', 'Langsam zurück nach oben', 'Oben: Arme lang, Schultern leicht angehoben'],
  // t: 0 = Arme oben gestreckt, 1 = Stange an der oberen Brust
  stelle(F, t) {
    const b = stufe(0, 0.3, t);                    // Schulterblätter führen
    F.rumpf(V3(0, 0.515, -0.02), this.ruecklage, mixN(4, 0, t));
    const y = this.hoehe(t);
    for (const s of ['.L', '.R']) {
      const x = s === '.L' ? 1 : -1;
      F.schulter(s, mixN(16, -2, b), mixN(2, 9, t), mixN(34, -2, stufe(0, 0.95, t)));
      const mitte = V3(x * this.griff / 2, y, this.stangeZ);
      // Handgelenk gerade: Hand folgt dem Unterarm, soweit die Stange es zulässt
      let finger = V3(0, 1, 0.1);
      for (let i = 0; i < 4; i++) {
        F.arm(s, mitte, F.hand(s, V3(0, finger.y, finger.z), V3(-x, 0, 0)), V3(x * mixN(0.12, 0.42, t), -1, mixN(-0.3, 0.05, t)));
        const w = F.winkel[s]; finger = w.hand.clone().sub(w.ellbogen).normalize();
      }
      const fu = V3(x * 0.17, 0.0723, 0.41);
      F.bein(s, fu, V3(x * 0.12, 1, 0.6), axisQ(0, 1, 0, x * 7));
    }
    F.fertig();
    return y;
  },
  hoehe(t) { return mixN(this.oben, this.unten, Math.pow(t, 1.6)); }   // Stange läuft erst langsam an, solange die Schultern führen
};

LATZUG.bau = (B) => {
  const { turm, gruppe } = B, Z = LATZUG.stangeZ, SZ = 0.98, OB = 2.04;
  const hub = B.gewichte(0, SZ, OB);
  B.balken(V3(0, OB + 0.02, SZ), V3(0, OB + 0.02, Z - 0.07), 0.065, turm);
  B.rad(0, OB - 0.075, Z + 0.045); B.rad(0, OB - 0.075, SZ - 0.05);
  B.stab('seil', 0.004, V3(0, OB - 0.028, Z + 0.045), V3(0, OB - 0.028, SZ - 0.05), turm);
  sitz(B);
  B.balken(V3(0, 0.025, -0.1), V3(0, 0.025, SZ), 0.055); B.balken(V3(-0.2, 0.025, -0.1), V3(0.2, 0.025, -0.1), 0.055);
  B.kasten('rahmen', 0.05, 0.6, 0.05, 0, 0.33, 0.33); B.kasten('rahmen', 0.04, 0.04, 0.1, 0, 0.64, 0.3);
  B.stab('stahl', 0.012, V3(-0.25, 0.665, 0.27), V3(0.25, 0.665, 0.27));
  for (const x of [-0.155, 0.155]) B.rolle('polster', 0.05, V3(x - 0.085, 0.665, 0.27), V3(x + 0.085, 0.665, 0.27));
  // Stange mit abgewinkelten Enden
  const st = new THREE.Group(); gruppe.add(st);
  const p = [[-0.6, -0.085], [-0.43, 0], [0.43, 0], [0.6, -0.085]].map((q) => V3(q[0], q[1], 0));
  for (let i = 0; i < 3; i++) B.stab('stahl', 0.0135, p[i], p[i + 1], st);
  for (const i of [1, 2]) B.add(new THREE.SphereGeometry(0.0135, 16, 12), 'stahl', p[i].x, 0, 0, st);
  for (const [i, j] of [[0, 1], [3, 2]]) B.stab('griff', 0.017, p[i], p[i].clone().lerp(p[j], 0.7), st);
  B.stab('stahl', 0.008, V3(0, 0, 0), V3(0, 0.06, 0), st); B.add(new THREE.TorusGeometry(0.017, 0.005, 10, 24), 'stahl', 0, 0.07, 0, st);
  const seil = B.stab('seil', 0.004);
  return (y) => { st.position.set(0, y, Z); Bau.spann(seil, V3(0, y + 0.085, Z), V3(0, OB - 0.075, Z)); hub(LATZUG.oben - y); };
};

/* Oberkörper-Übungen. Jede Übung: Pose für t = 0 (Start) bis 1 (Endstellung), Gerät, beanspruchte Muskeln. */
const ZIEHEN = [1300, 450, 2100, 450];

/* Brustpresse im Liegen (Hebelmaschine mit Scheiben): Griffe unten knapp unter Schulterhöhe über der Brust, Schulterblätter bleiben zusammen auf der Bank
   (Muscle & Strength), Kopf, Schultern, Gesäß und Füße haben Kontakt (ACE). Die Hebel drehen sich hinter dem Kopf, die Griffe laufen auf einem Bogen. */
{
  const H = V3(0, 0.55, 0.12), BANK = H.y - 0.10, EIN = 8, START = 4, HUB = 24, DREH = V3(0.565, 0.98, -0.923), GRIFF = V3(-0.10, -0.22, 0.69);
  const lage = (t, k) => axisQ(0, 1, 0, -k * EIN).multiply(axisQ(1, 0, 0, -START - HUB * t));
  const griff = (t, k) => V3(k * GRIFF.x, GRIFF.y, GRIFF.z).applyQuaternion(lage(t, k)).add(V3(k * DREH.x, DREH.y, DREH.z));
  UEBUNGEN['Brustpresse (Maschine)'] = {
    haupt: ['brust'], neben: ['vordereSchulter', 'trizeps'], sicht: 'Schräg von oben', kamera: { mitte: [0.08, 0.62, -0.25], hoehe: 1.75, breite: 1.95 }, takt: ZIEHEN,
    phasen: ['Drücken: Griffe nach oben', 'Oben: Arme fast gestreckt', 'Langsam senken', 'Unten: Griffe knapp über der Brust'],
    stelle(F, t) {
      F.rumpf(H, 90, 4); fuesseAmBoden(F, 0.2, 0.56);
      SEITEN.forEach(([s, k]) => { F.schulter(s, -2, 8, 0); const e = rad(EIN); F.arm(s, griff(t, k), F.handP(s, V3(0, 1, -0.12), V3(-k * Math.sin(e), 0.12, Math.cos(e))), V3(k * 0.9, -1, 0.45)); });
      return t;
    },
    bau(B) {
      B.kasten('polster', 0.29, 0.065, 1.16, 0, BANK - 0.0325, -0.29, undefined, 0.028);
      B.balken(V3(0, BANK - 0.09, -0.85), V3(0, BANK - 0.09, 0.27), 0.05); B.balken(V3(0, 0.03, 0.2), V3(0, BANK - 0.09, 0.2), 0.06); B.balken(V3(0, 0.03, -0.42), V3(0, BANK - 0.09, -0.42), 0.05); B.balken(V3(0, 0.03, -1.0), V3(0, 0.03, 0.23), 0.055);
      B.balken(V3(-0.13, 0.03, 0.2), V3(0.13, 0.03, 0.2), 0.05);
      const px = 0.66, pz = -1.0;
      for (const y of [0.18, 0.40]) B.balken(V3(-px, y, pz), V3(px, y, pz), 0.05);
      const hebel = SEITEN.map(([, k]) => {
        B.balken(V3(k * px, 0.0, pz), V3(k * px, 0.94, pz), 0.065); B.kasten('block', 0.14, 0.03, 0.14, k * px, 0.015, pz, undefined, 0.008);
        B.balken(V3(k * px, 0.66, pz), V3(k * 0.18, 0.40, pz), 0.045); B.balken(V3(k * px, 0.92, pz), V3(k * (px - 0.01), DREH.y, DREH.z), 0.055); B.stab('stahl', 0.024, V3(k * 0.52, DREH.y, DREH.z), V3(k * 0.70, DREH.y, DREH.z));
        const g = new THREE.Group(); g.position.set(k * DREH.x, DREH.y, DREH.z); B.gruppe.add(g);
        B.balken(V3(0, 0.03, -0.05), V3(0, -0.05, 0.64), 0.06, g).material = B.m.block;
        B.stab('stahl', 0.021, V3(k * 0.02, 0.05, 0.13), V3(k * 0.25, 0.05, 0.13), g);                       // Scheibenaufnahme
        B.stab('polster', 0.19, V3(k * 0.075, 0.05, 0.13), V3(k * 0.115, 0.05, 0.13), g); B.stab('block', 0.055, V3(k * 0.115, 0.05, 0.13), V3(k * 0.121, 0.05, 0.13), g);
        const w = [V3(0, -0.06, 0.61), V3(0, -0.14, 0.655), V3(-k * 0.012, -0.195, 0.683), V3(-k * 0.04, GRIFF.y, GRIFF.z)];   // gebogener Griffbügel
        const bogen = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(w), 24, 0.0145, 12), B.m.stahl); bogen.castShadow = true; g.add(bogen);
        B.stab('griff', 0.0165, V3(-k * 0.035, GRIFF.y, GRIFF.z), V3(-k * 0.17, GRIFF.y, GRIFF.z), g);
        return [k, g];
      });
      return (t) => hebel.forEach(([k, g]) => g.quaternion.copy(lage(t, k)));
    }
  };
}

/* Schrägbankdrücken: Bank 30 Grad (höchste Aktivierung des oberen Brustmuskels, Rodríguez-Ridao 2020), Ellbogen unter den Handgelenken (ACE).
   t = 0 oben, 1 unten: Die Wiederholung beginnt mit gestreckten Armen und langsamem Senken. */
{
  const H = V3(0, 0.50, 0.12), NEIG = 60;
  const griff = (t) => V3(mixN(0.185, 0.36, Math.sin(t * Math.PI / 2)) + 0.035 * Math.sin(Math.PI * t), mixN(1.325, 0.895, t), mixN(-0.36, -0.285, t));
  UEBUNGEN['Schrägbankdrücken (KH)'] = {
    haupt: ['brust'], neben: ['vordereSchulter', 'trizeps'], sicht: 'Schräg vorn', kamera: { mitte: [0, 0.72, -0.05], hoehe: 1.6, breite: 1.55 }, takt: [2100, 350, 1300, 450],
    phasen: ['Langsam zur oberen Brust senken', 'Unten: Ellbogen unter den Handgelenken', 'Kontrolliert nach oben drücken', 'Oben: Arme gestreckt über der Brust'],
    stelle(F, t) {
      F.rumpf(H, NEIG, 20); fuesseAmBoden(F, 0.2, 0.55);
      SEITEN.forEach(([s, k]) => { F.schulter(s, -2, 8, 0); const g = griff(t); g.x *= k; F.arm(s, g, F.handP(s, V3(0, 0.94, -0.34), V3(0, 0.34, 0.94)), V3(k * 0.4, -1, 0.9)); });
      return t;
    },
    bau(B) {
      const [, u, o] = lehne(B, H, NEIG, 0.03, 0.80, 0.28);
      B.polster(0.30, 0.06, V3(0, 0.375, 0.05), V3(0, 0.415, 0.36));
      B.balken(V3(0, 0.03, -0.62), V3(0, 0.03, 0.42)); B.balken(V3(0, 0.03, 0.26), V3(0, 0.36, 0.22)); B.balken(V3(0, 0.03, -0.5), V3(0, o.y - 0.13, o.z + 0.16));
      B.balken(V3(0, 0.34, 0.2), V3(0, u.y - 0.05, u.z), 0.045);
      for (const z of [-0.6, 0.4]) B.balken(V3(-0.25, 0.03, z), V3(0.25, 0.03, z));
      const h = SEITEN.map(([, k]) => { const g = new THREE.Group(); B.gruppe.add(g); B.stab('stahl', 0.015, V3(-0.075, 0, 0), V3(0.075, 0, 0), g);
        for (const x of [-1, 1]) { const m = B.stab('block', 0.062, V3(x * 0.07, 0, 0), V3(x * 0.135, 0, 0), g); m.geometry = new THREE.CylinderGeometry(0.062, 0.062, 1, 6); B.stab('stahl', 0.03, V3(x * 0.135, 0, 0), V3(x * 0.139, 0, 0), g); } return [k, g]; });
      return (t) => h.forEach(([k, g]) => { const p = griff(t); g.position.set(k * p.x, p.y, p.z); });
    }
  };
}

/* Überkopf-Trizepsstrecken: Rücken zum unteren Kabelzug, leicht aus der Hüfte vorgelehnt, Oberarme neben den Ohren, nur der Ellbogen bewegt sich (StrengthLog). */
{
  const NEIG = 20, ROLLE = V3(0, 0.32, -0.95);
  UEBUNGEN['Überkopf-Trizepsstrecken am Kabel'] = {
    haupt: ['trizeps'], neben: [], sicht: 'Schräg vorn', kamera: { mitte: [0, 1.0, -0.2], hoehe: 2.25, breite: 1.7 }, takt: ZIEHEN,
    phasen: ['Arme nach oben strecken', 'Oben: Arme gestreckt', 'Langsam beugen, Oberarme bleiben ruhig', 'Unten: Dehnung im Trizeps'],
    stelle(F, t) {
      F.rumpf(V3(0, 0.885, -0.03), -NEIG, 8);
      F.bein('.L', V3(0.12, 0.0723, 0.22), V3(0.05, 0, 1), axisQ(0, 1, 0, 5));
      const p = rad(24), fz = -0.33;   // hinterer Fuß auf dem Ballen
      F.bein('.R', V3(-0.12, 0.0723 + 0.052, fz), V3(-0.05, 0, 1), axisQ(1, 0, 0, 24));
      const phi = rad(mixN(112, 8, t)), o = V3(0, Math.cos(rad(NEIG)), Math.sin(rad(NEIG))), v = V3(0, -o.z, o.y), g = [];
      SEITEN.forEach(([s, k]) => {
        F.schulter(s, 14, 0, 34);
        const u = o.clone().addScaledVector(v, 0.12).add(V3(-k * 0.06, 0, 0)).normalize();
        const b = v.clone().negate().add(V3(-k * 0.42, 0, 0)); b.addScaledVector(u, -b.dot(u)).normalize();
        const f = u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(b, Math.sin(phi));
        const pn = V3(-k, 0, 0).addScaledVector(f, k * f.x).normalize();
        g.push(F.armFrei(s, u, f, u.clone().cross(b), F.handP(s, f, pn)));
        g.push(f.clone());
      });
      return { l: g[0], r: g[2], fl: g[1], fr: g[3], t };
    },
    bau(B) {
      const hub = B.gewichte(0, -1.2, 1.75); B.balken(V3(0, 0.03, -1.2), V3(0, 0.03, -0.98), 0.055, B.turm);
      B.balken(V3(0, 0.32, -1.2), V3(0, 0.32, -0.99), 0.05, B.turm); B.rad(0, 0.32, -0.95);
      const seil = B.stab('seil', 0.004), tau = [0, 1].map(() => [B.stab('griff', 0.013), B.stab('griff', 0.011), B.add(new THREE.SphereGeometry(0.021, 18, 14), 'griff', 0, 0, 0)]), ring = B.add(new THREE.SphereGeometry(0.014, 14, 10), 'stahl', 0, 0, 0);
      let start = null;
      const setz = (p) => {
        const m = p.l.clone().add(p.r).multiplyScalar(0.5), d = ROLLE.clone().sub(m).normalize(), kn = m.clone().addScaledVector(d, 0.16);
        [p.l, p.r].forEach((g, i) => { const f = i ? p.fr : p.fl, ax = kn.clone().sub(g); ax.addScaledVector(f, -ax.dot(f)).normalize();   // Seil läuft quer durch die Faust
          const e = g.clone().addScaledVector(ax, -0.062), a = g.clone().addScaledVector(ax, 0.055); Bau.spann(tau[i][0], e, a); Bau.spann(tau[i][1], a, kn); tau[i][2].position.copy(e); });
        ring.position.copy(kn); Bau.spann(seil, kn, ROLLE); const l = kn.distanceTo(ROLLE); if (start === null || p.t === 0) start = l; hub(Math.max(0, l - start));
      };
      return setz;
    }
  };
}

/* Rudermaschine mit Scheiben und zwei Hebeln (Iso-Lateral Row): Drehpunkt unten neben den Knien, neutraler Griff, Hände enden auf Höhe der Brustmitte,
   erst die Schultern zurück, dann die Ellbogen; vorn dürfen die Schultern mitgehen (Kathryn Alexander, Fitbod). */
{
  const H = V3(0, HUEFT_H, -0.05), NEIG = 4, DREH = V3(0.36, 0.375, 0.36), R = 0.55, GX = 0.235, KIPP = -14;
  const winkel = (t) => mixN(30, -20, t), griff = (t) => { const a = rad(winkel(t)); return V3(GX, DREH.y + R * Math.cos(a), DREH.z + R * Math.sin(a)); };
  UEBUNGEN['Rudermaschine'] = {
    haupt: ['lat', 'rueckenmitte'], neben: ['hintereSchulter', 'bizeps'], sicht: 'Schräg', kamera: { mitte: [0, 0.72, 0.27], hoehe: 1.65, breite: 1.62 }, takt: ZIEHEN,
    phasen: ['Ziehen: Ellbogen nach hinten führen', 'Hinten: Schulterblätter zusammen', 'Langsam zurück nach vorn', 'Vorn: Arme lang, Schultern gehen mit'], start: 'Start: Schultern zurückziehen',
    stelle(F, t) {
      F.rumpf(H, -NEIG); fuesseAmBoden(F, 0.19, 0.36);
      const b = stufe(0, 0.55, t), n = rad(winkel(t) + KIPP), finger = V3(0, -Math.sin(n), Math.cos(n));
      SEITEN.forEach(([s, k]) => { F.schulter(s, mixN(1, -2, b), mixN(-14, 15, b), 0); const g = griff(t); g.x *= k; F.arm(s, g, F.handP(s, finger, V3(-k, 0, 0)), V3(k * mixN(0.45, 0.4, t), -0.9, mixN(0, -0.3, t))); });
      return t;
    },
    bau(B) {
      const pz = 0.155, dunkel = (m) => { m.material = B.m.block; return m; };
      B.kasten('polster', 0.34, 0.065, 0.34, 0, 0.385, -0.07, undefined, 0.03);
      B.polster(0.24, 0.06, V3(0, 0.74, pz - 0.006), V3(0, 1.03, pz + 0.014));
      B.balken(V3(0, 0.98, pz + 0.055), V3(0, 0.05, pz + 0.02), 0.055); B.balken(V3(0, 0.72, pz + 0.05), V3(0, 0.05, 0.62), 0.05); B.balken(V3(0, 0.335, -0.12), V3(0, 0.30, pz), 0.05);
      const rx = 0.47;
      for (const z of [-0.30, 0.95]) B.balken(V3(-rx, 0.03, z), V3(rx, 0.03, z), 0.055); B.balken(V3(0, 0.03, -0.30), V3(0, 0.03, 0.95), 0.05);
      const hebel = SEITEN.map(([, k]) => {
        B.balken(V3(k * rx, 0.03, -0.30), V3(k * rx, 0.03, 0.95), 0.055);
        for (const z of [0.12, 0.52]) B.balken(V3(k * rx, 0.05, z), V3(k * rx, DREH.y, DREH.z), 0.045);
        B.stab('stahl', 0.026, V3(k * 0.32, DREH.y, DREH.z), V3(k * 0.50, DREH.y, DREH.z));
        const g = new THREE.Group(); g.position.set(k * DREH.x, DREH.y, DREH.z); B.gruppe.add(g);
        const P = (y, z, x = 0) => V3(-k * x, y, z), zug = (pp, w) => pp.slice(1).forEach((q, i) => dunkel(B.balken(pp[i], q, w, g)));
        zug([P(0.03, 0.37), P(0.30, 0.255), P(0.42, 0.17), P(0.50, 0.055)], 0.05);      // vorderer Hebel, unten mit der Scheibe
        zug([P(-0.01, -0.02), P(0.14, 0.05), P(0.42, 0.13)], 0.042); zug([P(0, 0), P(0.09, 0.345)], 0.042);
        B.stab('stahl', 0.021, P(0.085, 0.367, 0.02), P(0.085, 0.367, -0.17), g); B.stab('polster', 0.19, P(0.085, 0.367, -0.045), P(0.085, 0.367, -0.085), g); B.stab('block', 0.055, P(0.085, 0.367, -0.085), P(0.085, 0.367, -0.091), g);
        const rohr = (pp, m) => { const r = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pp, false, 'catmullrom', 0.25), 32, 0.0145, 12), B.m[m]); r.castShadow = true; g.add(r); };
        const c = Math.cos(rad(KIPP)), si = Math.sin(rad(KIPP)), x = DREH.x - GX, e = (l) => P(R + l * c, l * si, x);
        B.stab('griff', 0.0165, e(-0.07), e(0.065), g); rohr([P(0.45, 0.13), P(R - 0.10, 0.07, x * 0.8), e(-0.075), e(-0.05)], 'stahl');                 // neutraler Griff
        rohr([P(0.49, 0.06), P(0.60, 0.125), P(0.635, 0.15, 0.03), P(0.64, 0.155, 0.10)], 'stahl'); B.stab('griff', 0.0165, P(0.64, 0.155, 0.09), P(0.64, 0.155, 0.20), g);   // Obergriff, hier nicht benutzt
        return g;
      });
      return (t) => hebel.forEach((g) => { g.rotation.x = rad(winkel(t)); });
    }
  };
}

/* Preacher Curls: Achseln am oberen Polsterrand, Oberarme bleiben ganz aufliegen, Polster 50 Grad, unten fast gestreckt, Handgelenke gerade (Breaking Muscle, BodySpec). */
{
  const H = V3(0, HUEFT_H, -0.05), NEIG = 10, W = 50;
  const u = V3(0, -Math.sin(rad(W)), Math.cos(rad(W))), b = V3(0, u.z, -u.y);
  const phi = (t) => rad(mixN(14, 122, t));
  let E = V3(0, 0.8, 0.3), L = 0.34;
  UEBUNGEN['Preacher Curls (Maschine)'] = {
    haupt: ['bizeps'], neben: [], sicht: 'Schräg vorn', kamera: { mitte: [0, 0.82, 0.2], hoehe: 1.72, breite: 1.5 }, takt: ZIEHEN,
    phasen: ['Beugen: Griffe Richtung Schultern', 'Oben: kurz halten', 'Langsam strecken', 'Unten: Arme fast gestreckt'],
    stelle(F, t) {
      F.rumpf(H, -NEIG, 6); fuesseAmBoden(F, 0.2, 0.33);
      const p = phi(t), f = u.clone().multiplyScalar(Math.cos(p)).addScaledVector(b, Math.sin(p)), pn = u.clone().multiplyScalar(-Math.sin(p)).addScaledVector(b, Math.cos(p)); let g;
      SEITEN.forEach(([s, k]) => { F.schulter(s, 3, -4, 6); g = F.armFrei(s, u, f, u.clone().cross(b), F.handP(s, f, pn)); });
      const w = F.winkel['.L'], d = g.clone().sub(w.ellbogen);
      return { t, E: w.ellbogen, S: w.schulter, g, f };
    },
    bau(B, F) {
      const p0 = UEBUNGEN['Preacher Curls (Maschine)'].stelle(F, 0); sitz(B, -0.06);
      const n = V3(0, -u.z, u.y), P = (l) => V3(0, p0.S.y, p0.S.z).addScaledVector(u, l).addScaledVector(n, 0.085);
      B.polster(0.56, 0.06, P(0.045), P(0.30)); const m = P(0.18).addScaledVector(n, 0.05);
      B.balken(V3(0, 0.03, m.z + 0.06), V3(0, m.y - 0.02, m.z + 0.04)); B.balken(V3(0, 0.03, -0.12), V3(0, 0.03, 0.8)); B.balken(V3(-0.24, 0.03, 0.55), V3(0.24, 0.03, 0.55));
      const e = p0.E, hub = B.gewichte(0, 0.86, 1.25); 
      B.stab('stahl', 0.018, V3(-0.37, e.y, e.z), V3(-0.30, e.y, e.z)); B.stab('stahl', 0.018, V3(0.30, e.y, e.z), V3(0.37, e.y, e.z));
      for (const k of [-1, 1]) { B.balken(V3(k * 0.37, e.y, e.z), V3(k * 0.37, e.y - 0.26, e.z + 0.05), 0.035); B.balken(V3(k * 0.37, e.y - 0.26, e.z + 0.05), V3(0, e.y - 0.30, e.z + 0.05), 0.035); }
      const hebel = [-1, 1].map((k) => [k, B.stab('rahmen', 0.018)]), quer = B.stab('stahl', 0.0135), gr = [-1, 1].map((k) => [k, B.stab('griff', 0.0165)]);
      return (p) => { hebel.forEach(([k, h]) => Bau.spann(h, V3(k * 0.325, p.E.y, p.E.z), V3(k * 0.325, p.g.y, p.g.z))); Bau.spann(quer, V3(-0.325, p.g.y, p.g.z), V3(0.325, p.g.y, p.g.z));
        const x = Math.abs(p.g.x); gr.forEach(([k, h]) => Bau.spann(h, V3(k * (x - 0.065), p.g.y, p.g.z), V3(k * (x + 0.065), p.g.y, p.g.z))); hub(0.42 * p.t); };
    }
  };
}

/* Seitheben am Kabel: seitlich neben dem unteren Zug, äußerer Arm, bis der Oberarm waagerecht ist (StrengthLog; 0 bis 90 Grad auch in Larsen 2025). */
{
  const VOR = rad(18), ROLLE = V3(-0.78, 0.30, 0.17);
  UEBUNGEN['Seitheben am Kabel'] = {
    haupt: ['seitlicheSchulter'], neben: ['vordereSchulter'], nurLinks: true, sicht: 'Vorn', kamera: { mitte: [-0.05, 0.93, 0], hoehe: 2.0, breite: 1.95 }, takt: ZIEHEN,
    phasen: ['Arm seitlich anheben', 'Oben: Oberarm waagerecht', 'Langsam senken', 'Unten: Kabel bleibt gespannt'],
    stelle(F, t) {
      F.rumpf(V3(0, 0.934, 0), 0);
      SEITEN.forEach(([s, k]) => F.bein(s, V3(k * 0.13, 0.0723, -0.01), V3(k * 0.1, 0, 1), axisQ(0, 1, 0, k * 8)));
      const th = rad(mixN(10, 90, t)), r = V3(Math.cos(VOR), 0, Math.sin(VOR));
      F.schulter('.L', mixN(0, 7, t), 0, mixN(0, 24, t));
      const u = r.clone().multiplyScalar(Math.sin(th)).add(V3(0, -Math.cos(th), 0)), vor = V3(-Math.sin(VOR), 0, Math.cos(VOR));
      const phi = rad(14), f = u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(vor, Math.sin(phi));
      const pn = r.clone().multiplyScalar(-Math.cos(th)).add(V3(0, -Math.sin(th), 0));
      const g = F.armFrei('.L', u, f, u.clone().cross(vor), F.handP('.L', f, pn));
      F.schulter('.R', 0, 0, 4); F.arm('.R', V3(-0.66, 1.12, 0.10), F.handP('.R', V3(-1, -0.15, 0), V3(0, 0, 1)), V3(-0.2, -1, -0.3));
      return { g, pn, ac: pn.clone().cross(f), f, t };
    },
    bau(B) {
      const hub = B.gewichte(-0.98, 0.10, 1.95, Math.PI / 2); B.balken(V3(-0.98, 0.30, 0.17), V3(-0.82, 0.30, 0.17), 0.045, B.turm); B.rad(-0.78, 0.30, 0.17, false);
      B.stab('stahl', 0.0165, V3(-0.66, 0.92, 0.10), V3(-0.66, 1.32, 0.10), B.turm); for (const y of [0.93, 1.31]) B.stab('stahl', 0.0135, V3(-0.66, y, 0.10), V3(-0.96, y, 0.10), B.turm);
      const gr = B.stab('griff', 0.0165), b1 = B.stab('stahl', 0.005), b2 = B.stab('stahl', 0.005), seil = B.stab('seil', 0.004); let l0 = null;
      return (p) => { const z = ROLLE.clone().sub(p.g).normalize(), ax = p.ac.clone(); const a = p.g.clone().addScaledVector(ax, 0.06), c = p.g.clone().addScaledVector(ax, -0.06), k = p.g.clone().addScaledVector(z, 0.13);
        Bau.spann(gr, a, c); Bau.spann(b1, a, k); Bau.spann(b2, c, k); Bau.spann(seil, k, ROLLE); const l = k.distanceTo(ROLLE); if (l0 === null || p.t === 0) l0 = l; hub(Math.max(0, l - l0)); };
    }
  };
}

/* Unterkörper-Übungen. */
const BEINTAKT = [1300, 500, 2100, 400];
const griffeAmSitz = (F, x, y, z) => SEITEN.forEach(([s, k]) => { F.schulter(s, 0, 2, 0); F.arm(s, V3(k * x, y, z), F.handP(s, V3(0, -0.85, 0.53), V3(-k, 0, 0)), V3(k * 0.35, 0.1, -1)); });

/* Fahrradergometer: Knie unten rund 30 Grad gebeugt (25 bis 35 Grad, Holmes-Methode), Knie bei waagerechter Kurbel über der Pedalachse, Rumpf locker vorgeneigt. */
{
  const T = V3(0, 0.33, 0.24), KURBEL = 0.17, PEDALX = 0.125, H = V3(0, 1.085, -0.045), BALLEN = V3(0, -0.068, 0.125);
  const pedal = (a, k) => V3(k * PEDALX, T.y + KURBEL * Math.cos(a), T.z + KURBEL * Math.sin(a));
  UEBUNGEN['Fahrradergometer'] = {
    haupt: ['quadrizeps', 'gesaess'], neben: ['beinbeuger', 'wade'], saum: -0.06, sicht: 'Seite', kamera: { mitte: [0, 0.99, 0.17], hoehe: 2.12, breite: 1.5 }, dauer: 1500,
    phasen: ['Rund und gleichmäßig treten'],
    stelle(F, t) {
      F.rumpf(H, -24, 10); const a = t * 2 * Math.PI;
      SEITEN.forEach(([s, k]) => { const w = a + (k < 0 ? Math.PI : 0), p = pedal(w, k), kipp = 12 - 10 * Math.sin(w + 0.4), q = axisQ(1, 0, 0, kipp);
        F.bein(s, p.clone().sub(BALLEN.clone().applyQuaternion(q)).add(V3(0, 0.012, 0)), V3(k * 0.02, 0.3, 1), q); F.winkel['pedal' + s] = p;
        F.schulter(s, 0, -4, 0); F.arm(s, V3(k * 0.22, 1.24, 0.67), F.handP(s, V3(0, -0.25, 0.97), V3(0, -0.97, -0.25)), V3(k * 0.6, -1, 0)); });
      return a;
    },
    bau(B) {
      const sattel = B.kasten('polster', 0.2, 0.05, 0.16, 0, H.y - 0.125, -0.115, undefined, 0.022); B.kasten('polster', 0.075, 0.045, 0.17, 0, H.y - 0.122, 0.03, undefined, 0.02);
      B.stab('stahl', 0.017, V3(0, 0.55, -0.02), V3(0, H.y - 0.14, -0.10)); B.balken(V3(0, 0.33, 0.06), V3(0, 0.62, -0.03), 0.06);
      B.kasten('rahmen', 0.11, 0.36, 0.62, 0, 0.31, 0.34, undefined, 0.05); B.add(new THREE.CylinderGeometry(0.21, 0.21, 0.09, 40).rotateZ(Math.PI / 2), 'block', 0, 0.33, 0.62);
      B.balken(V3(0, 0.45, 0.58), V3(0, 1.27, 0.71), 0.055); B.kasten('block', 0.2, 0.13, 0.03, 0, 1.38, 0.74, undefined, 0.02).rotation.x = -0.4;
      B.stab('stahl', 0.0135, V3(-0.29, 1.24, 0.67), V3(0.29, 1.24, 0.67)); B.balken(V3(0, 1.23, 0.67), V3(0, 1.23, 0.71), 0.04);
      for (const k of [-1, 1]) B.stab('griff', 0.017, V3(k * 0.15, 1.24, 0.67), V3(k * 0.30, 1.24, 0.67));
      for (const z of [-0.16, 0.78]) { B.balken(V3(-0.25, 0.03, z), V3(0.25, 0.03, z)); } B.balken(V3(0, 0.05, -0.16), V3(0, 0.05, 0.78)); B.balken(V3(0, 0.05, 0.02), V3(0, 0.34, 0.12), 0.05);
      B.stab('stahl', 0.02, V3(-0.075, T.y, T.z), V3(0.075, T.y, T.z));
      const kb = SEITEN.map(([, k]) => [k, B.stab('stahl', 0.013), B.kasten('block', 0.085, 0.02, 0.075, 0, 0, 0, undefined, 0.008)]);
      return (a) => kb.forEach(([k, s, p]) => { const w = a + (k < 0 ? Math.PI : 0), q = pedal(w, k); Bau.spann(s, V3(k * 0.07, T.y, T.z), V3(k * 0.07, q.y, q.z)); p.position.copy(q); p.rotation.x = rad(12 - 10 * Math.sin(w + 0.4)); });
    }
  };
}

/* Adduktoren: Rücken an der Lehne, Polster innen an den Knien, Start mit leichter Dehnung, Polster stoßen in der Mitte nicht zusammen (PureGym, StrengthLog). */
{
  const H = V3(0, 0.56, -0.12), LEHNE = 14, spreiz = (t) => mixN(40, 7, t);
  UEBUNGEN['Adduktoren (Maschine)'] = {
    haupt: ['adduktoren'], neben: [], saum: -0.06, sicht: 'Vorn oben', kamera: { mitte: [0, 0.78, 0.1], hoehe: 1.85, breite: 1.45 }, takt: BEINTAKT,
    phasen: ['Beine zusammendrücken', 'Mitte: kurz halten', 'Langsam öffnen', 'Außen: leichte Dehnung innen am Oberschenkel'],
    stelle(F, t) {
      F.rumpf(H, LEHNE); griffeAmSitz(F, 0.29, 0.60, 0.02); const r = {};
      SEITEN.forEach(([s, k]) => { const b = rad(spreiz(t)), u = V3(k * Math.sin(b), 0.02, Math.cos(b)), f = V3(k * Math.sin(b) * 0.16, -1, Math.cos(b) * 0.16);
        r[s] = F.beinFrei(s, u, f, u.clone().add(V3(0, 1, 0)), axisQ(0, 1, 0, k * spreiz(t)).multiply(axisQ(1, 0, 0, -6))); r[s].u = u.clone().normalize(); });
      r.t = t; return r;
    },
    bau(B) {
      sitz(B, -0.1, 0.43); const [, u, o] = lehne(B, H, LEHNE), Z = -0.62, hub = B.gewichte(0, Z, 1.45); B.balken(V3(0, 0.03, Z), V3(0, 0.03, 0.3)); B.balken(V3(0, 0.36, -0.1), V3(0, 0.36, 0.14), 0.05); B.balken(V3(0, 0.03, 0.12), V3(0, 0.38, 0.12), 0.06);
      for (const p of [u, o]) B.balken(V3(0, p.y, p.z - 0.03), V3(0, p.y, Z), 0.045);
      for (const k of [-1, 1]) { B.stab('stahl', 0.0135, V3(k * 0.29, 0.40, -0.04), V3(k * 0.29, 0.52, -0.03)); B.stab('griff', 0.0165, V3(k * 0.29, 0.52, -0.05), V3(k * 0.29, 0.665, 0.075)); B.stab('stahl', 0.0135, V3(k * 0.29, 0.40, -0.04), V3(k * 0.1, 0.40, -0.04)); }
      const teile = SEITEN.map(([s, k]) => [s, k, B.kasten('polster', 0.05, 0.15, 0.2, 0, 0, 0, undefined, 0.022), B.stab('rahmen', 0.018), B.stab('rahmen', 0.018), B.stab('rahmen', 0.018), B.kasten('block', 0.13, 0.02, 0.26, 0, 0, 0, undefined, 0.008)]);
      return (p) => { teile.forEach(([s, k, pol, a, b, c, pl]) => { const q = p[s], innen = V3(-k * q.u.z, 0, k * q.u.x), m = q.knie.clone().addScaledVector(q.u, -0.05).addScaledVector(innen, 0.088); pol.position.copy(m); pol.rotation.y = Math.atan2(q.u.x, q.u.z);
        const dreh = V3(k * 0.05, 0.34, 0.12), unten = V3(m.x, 0.34, m.z); Bau.spann(a, dreh, unten); Bau.spann(b, unten, V3(m.x, m.y - 0.05, m.z));
        const fu = q.knoechel.clone().add(V3(q.u.x * 0.06, -0.092, q.u.z * 0.06)); pl.position.copy(fu); pl.quaternion.copy(axisQ(0, 1, 0, Math.atan2(q.u.x, q.u.z) * 180 / Math.PI)).multiply(axisQ(1, 0, 0, -6)); Bau.spann(c, unten, fu.clone().add(V3(0, 0, 0))); }); hub(0.3 * p.t); };
    }
  };
}

/* Beinbeuger liegend: Knie auf Höhe der Drehachse und knapp hinter der Polsterkante, Rolle am unteren Unterschenkel über der Ferse, Beugung über 90 Grad, Hüfte bleibt liegen (ACE, NASM). */
{
  const H = V3(0, 0.74, -0.02), phi = (t) => mixN(5, 108, t);
  UEBUNGEN['Beinbeuger'] = {
    haupt: ['beinbeuger'], neben: ['wade'], saum: -0.06, sicht: 'Schräg', kamera: { mitte: [0, 0.62, -0.1], hoehe: 1.35, breite: 1.75 }, takt: BEINTAKT,
    phasen: ['Fersen zum Gesäß beugen', 'Oben: kurz halten', 'Langsam strecken', 'Unten: Beine fast gestreckt'],
    stelle(F, t) {
      F.rumpf(H, -90, -8); let r;
      SEITEN.forEach(([s, k]) => { const p = rad(phi(t)), f = V3(0, Math.sin(p), -Math.cos(p)); r = F.beinFrei(s, V3(k * 0.03, -0.035, -1), f, V3(0, -1, 0), 14); r.f = f; r.hinten = V3(0, Math.cos(p), Math.sin(p));
        F.schulter(s, 8, -6, 8); F.arm(s, V3(k * 0.25, 0.47, 0.80), F.handP(s, V3(0, -0.6, 0.8), V3(-k, 0, 0)), V3(k * 1, -1.6, 0)); });
      return { t, knie: r.knie, f: r.f, hinten: r.hinten };
    },
    bau(B, F) {
      const p0 = UEBUNGEN['Beinbeuger'].stelle(F, 0), K = p0.knie, top = H.y - 0.135;
      B.polster(0.40, 0.07, V3(0, top - 0.035, -0.375), V3(0, top - 0.035, 0.52));
      B.balken(V3(0, 0.03, -0.75), V3(0, 0.03, 1.2)); for (const z of [-0.2, 0.42]) B.balken(V3(0, 0.03, z), V3(0, top - 0.07, z)); B.balken(V3(-0.25, 0.03, -0.72), V3(0.25, 0.03, -0.72));
      const hub = B.gewichte(0, 1.22, 1.3);
      for (const k of [-1, 1]) { B.stab('griff', 0.0165, V3(k * 0.25, 0.525, 0.755), V3(k * 0.25, 0.41, 0.845)); B.stab('stahl', 0.0135, V3(k * 0.25, 0.525, 0.755), V3(k * 0.12, 0.555, 0.46)); }
      B.stab('stahl', 0.02, V3(0.17, K.y, K.z), V3(0.31, K.y, K.z)); B.balken(V3(0.30, K.y, K.z), V3(0.30, 0.5, -0.2), 0.04); B.balken(V3(0.30, 0.5, -0.2), V3(0, 0.5, -0.2), 0.04);
      const heb = B.stab('rahmen', 0.02), ach = B.stab('stahl', 0.012), rol = B.stab('polster', 0.05);
      return (p) => { const m = p.knie.clone().addScaledVector(p.f, 0.355).addScaledVector(p.hinten, 0.098); m.x = 0; const e = (x) => V3(x, m.y, m.z);
        Bau.spann(heb, V3(0.265, K.y, K.z), e(0.265)); Bau.spann(ach, e(0.275), e(-0.22)); Bau.spann(rol, e(0.215), e(-0.215)); hub(0.4 * p.t); };
    }
  };
}

/* Beinstrecker: Knie auf Höhe der Drehachse, Rücken an der Lehne, Rolle vorn am unteren Unterschenkel, Strecken ohne Überstrecken (StrengthLog). */
{
  const H = V3(0, 0.66, -0.16), LEHNE = 12, phi = (t) => mixN(95, 4, t);
  UEBUNGEN['Beinstrecker'] = {
    haupt: ['quadrizeps'], neben: [], saum: -0.06, sicht: 'Schräg vorn', kamera: { mitte: [0, 0.80, 0.12], hoehe: 1.7, breite: 1.65 }, takt: BEINTAKT,
    phasen: ['Beine strecken', 'Oben: kurz halten', 'Langsam senken', 'Unten: Gewicht nicht ablegen'],
    stelle(F, t) {
      F.rumpf(H, LEHNE); griffeAmSitz(F, 0.28, 0.70, -0.02); let r;
      SEITEN.forEach(([s, k]) => { const p = rad(phi(t)), f = V3(0, -Math.sin(p), Math.cos(p)); r = F.beinFrei(s, V3(k * 0.02, 0, 1), f, V3(0, 1, 0), mixN(4, 12, t)); r.f = f; r.vorn = V3(0, Math.cos(p), Math.sin(p)); });
      return { t, knie: r.knie, f: r.f, vorn: r.vorn };
    },
    bau(B, F) {
      const p0 = UEBUNGEN['Beinstrecker'].stelle(F, 0), K = p0.knie;
      B.kasten('polster', 0.40, 0.07, 0.46, 0, H.y - 0.13, 0.0, undefined, 0.03); B.balken(V3(0, 0.03, 0.0), V3(0, H.y - 0.17, 0.0), 0.07);
      const [, u, o] = lehne(B, H, LEHNE), Z = -0.68, hub = B.gewichte(0, Z, 1.5); for (const p of [u, o]) B.balken(V3(0, p.y, p.z - 0.03), V3(0, p.y, Z), 0.045);
      B.balken(V3(0, 0.03, Z), V3(0, 0.03, 0.3)); B.balken(V3(-0.24, 0.03, 0.28), V3(0.24, 0.03, 0.28));
      for (const k of [-1, 1]) { B.stab('griff', 0.0165, V3(k * 0.28, 0.62, -0.075), V3(k * 0.28, 0.76, 0.02)); B.stab('stahl', 0.0135, V3(k * 0.28, 0.62, -0.075), V3(k * 0.1, 0.50, -0.075)); }
      B.stab('stahl', 0.02, V3(0.2, K.y, K.z), V3(0.31, K.y, K.z)); B.balken(V3(0.30, K.y, K.z), V3(0.30, 0.46, 0.1), 0.04); B.balken(V3(0.30, 0.46, 0.1), V3(0, 0.46, 0.0), 0.04);
      const heb = B.stab('rahmen', 0.02), ach = B.stab('stahl', 0.012), rol = B.stab('polster', 0.05);
      return (p) => { const m = p.knie.clone().addScaledVector(p.f, 0.345).addScaledVector(p.vorn, 0.092); m.x = 0; const e = (x) => V3(x, m.y, m.z);
        Bau.spann(heb, V3(0.265, K.y, K.z), e(0.265)); Bau.spann(ach, e(0.275), e(-0.24)); Bau.spann(rol, e(0.235), e(-0.235)); hub(0.38 * p.t); };
    }
  };
}

/* Wadenheben stehend: Fußballen auf der Stufe, Knie gestreckt, Sprunggelenk von 20 Grad angezogen bis 30 Grad gestreckt (Kinoshita 2023). */
{
  const STUFE = 0.17, BALLEN = V3(0, -0.071, 0.125), P = V3(0, STUFE, 0.02), kipp = (t) => mixN(-20, 30, t);
  UEBUNGEN['Wadenheben'] = {
    haupt: ['wade'], neben: [], saum: -0.06, sicht: 'Schräg', kamera: { mitte: [0, 1.06, 0.2], hoehe: 2.3, breite: 1.5 }, takt: [1100, 600, 2100, 500],
    phasen: ['Auf die Fußballen hochdrücken', 'Oben: kurz halten', 'Langsam senken', 'Unten: Fersen unter der Stufe, Wade gedehnt'],
    stelle(F, t) {
      const a = SEITEN.map(([s, k]) => { const q = axisQ(1, 0, 0, kipp(t)); return [s, k, q, P.clone().add(V3(k * 0.115, 0, 0)).sub(BALLEN.clone().applyQuaternion(q))]; });
      const L = 0.8638, z = -0.045, k0 = a[0][3], y = k0.y + Math.sqrt(L * L - (k0.z - z) ** 2 - 0.0001);
      F.rumpf(V3(0, y, z), 1);
      a.forEach(([s, k, q, p]) => { F.bein(s, p, V3(0, 0, 1), q); F.schulter(s, 0, 0, 0); F.arm(s, V3(k * 0.20, y + 0.37, 0.27), F.handP(s, V3(0, 0.45, 0.89), V3(-k, 0, 0)), V3(k * 0.6, -1, -0.1)); });
      return { t, y };
    },
    bau(B) {
      B.kasten('block', 0.5, STUFE - 0.045, 0.22, 0, (STUFE - 0.045) / 2 + 0.04, 0.125, undefined, 0.01); B.balken(V3(0, 0.03, -0.2), V3(0, 0.03, 0.95)); B.balken(V3(-0.25, 0.03, -0.2), V3(0.25, 0.03, -0.2));
      const hub = B.gewichte(0, 0.95, 1.85), D = V3(0, 1.38, 0.80); B.stab('stahl', 0.02, V3(-0.2, D.y, D.z), V3(0.2, D.y, D.z), B.turm); for (const k of [-0.2, 0.2]) B.balken(V3(k, D.y, D.z), V3(k, D.y, 0.95), 0.045, B.turm);
      const t2 = SEITEN.map(([, k]) => [k, B.kasten('polster', 0.115, 0.055, 0.27, 0, 0, 0, undefined, 0.025), B.stab('rahmen', 0.021), B.stab('rahmen', 0.018), B.stab('griff', 0.0165)]); let y0 = null;
      return (p) => { if (y0 === null || p.t === 0) y0 = p.y; const y = p.y + 0.545;
        t2.forEach(([k, pol, a, b, g]) => { pol.position.set(k * 0.15, y + 0.028, 0.005); const v = V3(k * 0.15, y + 0.045, 0.15), h = V3(k * 0.20, p.y + 0.37, 0.27); Bau.spann(a, V3(k * 0.17, D.y, D.z), v); Bau.spann(b, v, V3(k * 0.15, y + 0.04, 0.05)); Bau.spann(g, V3(h.x, h.y - 0.06, h.z - 0.03), V3(h.x, y + 0.04, h.z + 0.07)); });
        hub((p.y - y0) * 1.6 + 0.05); };
    }
  };
}


/* ---------- Ansicht in der App: Licht, Kamera, Ablauf und Bedienung ---------- */
// Es gibt nur eine Bühne. Die App zeichnet ihren Inhalt oft neu, dann zieht die Bühne in den neuen Platzhalter um und läuft weiter.
const BLICK = { 'Schräg': [-142, 12], 'Schräg vorn': [36, 12], 'Schräg von oben': [48, 24], Hinten: [180, 6], Seite: [-90, 4], Vorn: [0, 8], 'Vorn oben': [18, 24] };   // Drehung um die Figur, Höhe (Grad)
class Ansicht {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // wirft einen Fehler, wenn das Gerät kein WebGL kann
    const r = this.renderer, el = this.el = document.createElement('div');
    el.className = 'u3-in';
    el.innerHTML = '<div class="u3-buehne" role="img"><div class="u3-phase" aria-hidden="true"></div></div>' +
      '<div class="u3-leiste"><button type="button" class="u3-spiel">Pause</button><input type="range" min="0" max="100" value="0" aria-label="Stelle der Bewegung"><button type="button" class="u3-tempo" aria-label="Tempo umschalten">1×</button></div>' +
      '<div class="u3-sicht" role="group" aria-label="Blickrichtung"></div>';
    const $ = (q) => el.querySelector(q);
    this.buehne = $('.u3-buehne'); this.text = $('.u3-phase'); this.knopf = $('.u3-spiel'); this.regler = $('input'); this.tempoKnopf = $('.u3-tempo'); this.sichtLeiste = $('.u3-sicht');
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.buehne.prepend(r.domElement);
    this.szene = new THREE.Scene(); this.kamera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
    this.figur = new Figur(KOERPER, { haut: 0xced3db, hose: 0x0b3f8c, haupt: 0xd42a16, neben: 0xf0937c, schuh: 0x2b2f38, sohle: 0xf4f4f6 });
    const sonne = this.sonne = new THREE.DirectionalLight(0xffffff, 2.1); this.gegen = new THREE.DirectionalLight(0xdfe8ff, 0.7);
    sonne.castShadow = true; sonne.shadow.mapSize.set(1024, 1024); sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.02; sonne.shadow.radius = 5;
    Object.assign(sonne.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.4, near: 0.5, far: 8 });
    const boden = new THREE.Mesh(new THREE.CircleGeometry(3, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 })); boden.receiveShadow = true;
    this.szene.add(this.figur.gruppe, new THREE.HemisphereLight(0xffffff, 0xaab0bc, 1.5), sonne, sonne.target, this.gegen, boden);
    this.tempo = 1; this.letzte = 0; this.aktiv = false; this.name = null;
    this.bedienung();
  }
  bedienung() {
    const b = this.buehne; let zug = null;
    this.knopf.onclick = () => { if (!this.laeuft) { const w = this.regler.value / 100; this.uhr = this.U.dauer ? w * this.summe : this.T[0] * Math.acos(1 - 2 * w) / Math.PI; } this.spiel(!this.laeuft); };
    this.regler.oninput = () => { this.spiel(false); const t = this.regler.value / 100; this.stelle(t, t > 0.98 ? 1 : t < 0.02 ? 3 : 0); };
    this.tempoKnopf.onclick = () => { this.tempo = this.tempo === 1 ? 0.5 : 1; this.tempoKnopf.textContent = this.tempo === 1 ? '1×' : '½×'; };
    this.sichtLeiste.onclick = (e) => { const n = e.target.textContent, s = this.sichten[n]; if (!s) return; this.ziel = [s[0] + 360 * Math.round((this.blick[0] - s[0]) / 360), s[1]]; this.markiere(n); };
    b.onpointerdown = (e) => { zug = [e.clientX, e.clientY]; b.setPointerCapture(e.pointerId); };
    b.onpointermove = (e) => { if (!zug) return; this.ziel[0] -= (e.clientX - zug[0]) * 0.55; this.ziel[1] = Math.max(-4, Math.min(50, this.ziel[1] + (e.clientY - zug[1]) * 0.25)); zug = [e.clientX, e.clientY]; this.markiere(''); };
    b.onpointerup = b.onpointercancel = () => { zug = null; };
  }
  markiere(n) { this.sichtLeiste.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === n)); }
  spiel(an) { this.laeuft = an; this.knopf.textContent = an ? 'Pause' : 'Start'; }
  // Übung wechseln: Gerät bauen, Muskeln färben, Ansicht zurücksetzen
  zeige(name) {
    this.name = name; const U = this.U = UEBUNGEN[name];
    this.T = U.takt || [U.dauer]; this.summe = this.T.reduce((a, b) => a + b, 0); this.uhr = 0;
    if (this.bau) { this.szene.remove(this.bau.gruppe); this.bau.gruppe.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    const bau = this.bau = new Bau({ rahmen: 0xaab2be, polster: 0x2d3440, stahl: 0x8b929e, block: 0x3a4250, seil: 0x3a3d44, griff: 0x22262e });
    this.setze = U.bau(bau, this.figur); this.figur.zeigeMuskeln(U.haupt, U.neben, U.saum, U.nurLinks); this.szene.add(bau.gruppe);
    // Die Säule wird durchsichtig, wenn sie vor der Figur steht
    this.turmMat = new Map();
    bau.turm.traverse((o) => { if (o.isMesh) { if (!this.turmMat.has(o.material)) { const m = o.material.clone(); m.transparent = true; this.turmMat.set(o.material, m); } o.material = this.turmMat.get(o.material); } });
    const k = new THREE.Box3().setFromObject(bau.turm).getCenter(V3(0, 0, 0)); this.turmRichtung = Math.atan2(k.x, k.z);
    this.sichten = { 'Schräg': BLICK[U.sicht.startsWith('Schräg') ? U.sicht : 'Schräg vorn'], Hinten: BLICK.Hinten, Seite: BLICK.Seite, Vorn: BLICK[U.sicht === 'Vorn oben' ? 'Vorn oben' : 'Vorn'] };
    this.start = U.sicht.startsWith('Schräg') ? 'Schräg' : U.sicht.startsWith('Vorn') ? 'Vorn' : U.sicht;
    this.sichtLeiste.innerHTML = Object.keys(this.sichten).map((s) => '<button type="button" aria-pressed="false">' + s + '</button>').join('');
    this.blick = this.sichten[this.start].slice(); this.ziel = this.blick.slice(); this.markiere(this.start);
    this.buehne.setAttribute('aria-label', '3D-Animation: ' + name + '. Zum Drehen über das Bild wischen.');
    this.spiel(!matchMedia('(prefers-reduced-motion: reduce)').matches);   // „Bewegung reduzieren“: Standbild der Endstellung, Start von Hand
    const ende = !this.laeuft && !U.dauer; this.regler.value = ende ? 100 : 0; this.stelle(ende ? 1 : 0, ende ? 1 : 3);
  }
  phase(ms) {
    const T = this.T, sanft = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x); let c = ms % this.summe;
    if (this.U.dauer) return [c / this.summe, 0];   // durchgehende Bewegung
    if (c < T[0]) return [sanft(c / T[0]), 0]; c -= T[0];
    if (c < T[1]) return [1, 1]; c -= T[1];
    if (c < T[2]) return [1 - sanft(c / T[2]), 2];
    return [0, 3];
  }
  stelle(t, ph) {
    const U = this.U; this.setze(U.stelle(this.figur, t)); this.figur.fertig();
    const txt = ph === 0 && t < 0.25 && U.start ? U.start : U.phasen[U.dauer ? 0 : ph]; if (this.text.textContent !== txt) this.text.textContent = txt;
  }
  zeichne() {
    const b = this.buehne.clientWidth, h = this.buehne.clientHeight; if (!b || !h) return;
    const r = this.renderer, K = this.U.kamera, g = rad(this.blick[0]), n = rad(this.blick[1]), c = r.domElement, pr = r.getPixelRatio(), kam = this.kamera;
    if (c.width !== Math.floor(b * pr) || c.height !== Math.floor(h * pr)) { r.setSize(b, h, false); kam.aspect = b / h; }
    const a = Math.tan(rad(13)) * 2, weit = Math.max(K.hoehe / a, K.breite / a / kam.aspect) + 0.4, mitte = V3(...K.mitte);
    kam.position.set(Math.sin(g) * Math.cos(n), Math.sin(n), Math.cos(g) * Math.cos(n)).multiplyScalar(weit).add(mitte); kam.lookAt(mitte); kam.updateProjectionMatrix();
    this.sonne.position.set(Math.sin(g + 0.55) * 2.6, 3.8, Math.cos(g + 0.55) * 2.6 + K.mitte[2]); this.sonne.target.position.set(0, 0.9, K.mitte[2]); this.gegen.position.set(Math.sin(g - 1.2) * 3, 1.5, Math.cos(g - 1.2) * 3);
    const vorn = stufe(0.35, 0.8, Math.cos(g - this.turmRichtung));
    this.turmMat.forEach((m) => { m.opacity = 1 - 0.86 * vorn; m.depthWrite = vorn < 0.5; }); this.bau.turm.traverse((o) => { o.castShadow = vorn < 0.5; });
    r.render(this.szene, kam);
  }
  bild(ms) {
    if (!this.el.isConnected) { this.aktiv = false; return; }   // Sheet geschlossen: nicht weiterrechnen
    const dt = Math.max(0, Math.min(60, ms - this.letzte)); this.letzte = ms;
    if (this.laeuft) { this.uhr = (this.uhr + dt * this.tempo) % this.summe; const [t, ph] = this.phase(this.uhr); this.stelle(t, ph); this.regler.value = t * 100; }
    for (const i of [0, 1]) this.blick[i] += (this.ziel[i] - this.blick[i]) * Math.min(1, dt / 110);
    this.zeichne(); requestAnimationFrame((x) => this.bild(x));
  }
  einhaengen(platz, name) {
    const neu = this.name !== name || !this.aktiv;
    platz.replaceChildren(this.el);
    if (neu) this.zeige(name);
    this.zeichne();
    if (!this.aktiv) { this.aktiv = true; requestAnimationFrame((x) => { this.letzte = x; this.bild(x); }); }
  }
}
let ansicht = null;
window.UEB3D = { einhaengen(platz, name) { if (!ansicht) ansicht = new Ansicht(); ansicht.einhaengen(platz, name); }, get ansicht() { return ansicht; } };
})();
