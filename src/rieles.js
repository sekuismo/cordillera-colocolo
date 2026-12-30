// El tren: vías, cables, cierros de la faja, cruces a nivel, andenes, carros detenidos y trenes que pasan.
// data/rieles/ por zona (tools/rieles/arma.mjs, desde OpenStreetMap, ODbL). La posición en planta es la de OSM; las alturas,
// postes, cierros, estaciones por dentro y trenes son supuestos (tools/rieles/INFORME.md). ?rieles=0 lo apaga todo.
// Dos órdenes de dibujo (via_obra.js): el suelo (ripio, durmientes y paños) y lo con volumen (rieles, postes, trenes).
import * as THREE from 'three';
import { Obra, Molde, RIPIO, PANO, ANDEN, AMARILLO, HORMIGON, SOLIDO, BRAZO, LUZ_ROJA, REJA, PANDERETA, BARRERAS, COCHE } from './via_obra.js';
import { Trenes, moldeCoche, LARGO, LOCOMOTORA, CONTENEDOR } from './trenes.js';
import { escribe } from './servicentros.js';

// Cierros de la faja que se vieron en foto (Mapillary) junto a dos estaciones: mandan sobre los del mapa y los sorteados. Tipo 2: murete
// rayado con reja clara (Pedro Aguirre Cerda poniente, Lo Espejo oriente); 3: malla con pilares naranjos (Lo Espejo poniente); 4: la reja alta entre las
// caleteras y la Autopista Central frente al colegio de la historia, que no es del tren pero se dibuja igual.
const VISTOS = [
  [2, [[10947.8, 49001.2], [10943.9, 49064.3], [10938.9, 49158]]],
  [2, [[10603.5, 51437], [10589.4, 51515], [10578.7, 51574]]],
  [4, [[12224.5, 50378.4], [12116.5, 50655.4]]],
  [4, [[12267.5, 50355.6], [12156.5, 50637.6]]],
  [3, [[10583.6, 51400], [10560.9, 51527], [10544.6, 51620]]],
];
const cercaDeVisto = (x, z) => VISTOS.some(([, p]) => p.some((a, k) => { if (!k) return false; const b = p[k - 1], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < 4; }));
const ZONA = 4096, CUADRO = 256, TROCHA = 0.87; // m; TROCHA: del eje de la vía al centro de cada riel (1.676 mm por dentro)
const ELEC = 1, MADERA = 2, PATIO = 4, PUENTE = 8, AJENO = 16;
export const ALTO_RIEL = 0.43, RIPIO_ALTO = 0.28; // m sobre la rasante
const RELLENO = 0.43; // el riel sobre el terreno en plena vía
// hasta dónde: con todo, con postes y cierros, solo la cinta. Calidad alta y liviana.
const ALCANCES = [[190, 520, 1600], [110, 320, 900]];
const TOPES = [[190000, 230000], [90000, 100000]];

const ACERO = [0.27, 0.27, 0.275], OXIDO = [0.055, 0.03, 0.019], GALV = [0.22, 0.235, 0.245], BLANCO = [0.68, 0.68, 0.66], ROJO = [0.55, 0.02, 0.012], NEGRO = [0.018, 0.02, 0.022];
const HORM = [0.27, 0.26, 0.235], HORM_OSC = [0.17, 0.165, 0.15], VERDE = [0.012, 0.11, 0.05], AMAR = [0.75, 0.5, 0.01], TECHO = [0.16, 0.2, 0.24], HILO = [0.035, 0.035, 0.038];

const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 2), 374761393) ^ Math.imul(Math.round(z * 2), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const suave = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
// ¿el segmento toca la caja [-a, a] × [-b, b]? (coordenadas ya de la caja)
function cruzaCaja(x0, z0, x1, z1, a, b) {
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[x0 - x1, x0 + a], [x1 - x0, a - x0], [z0 - z1, z0 + b], [z1 - z0, b - z0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
const puntos = (d, ox, oz) => { const p = []; for (let i = 0, x = 0, z = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; p.push([ox + x / 10, oz + z / 10]); } return p; };
class Hash {
  constructor(lado) { this.lado = lado; this.c = new Map(); }
  pon(o, x0, z0, x1, z1) { const L = this.lado; for (let i = Math.floor(x0 / L); i <= Math.floor(x1 / L); i++) for (let j = Math.floor(z0 / L); j <= Math.floor(z1 / L); j++) { const k = i * 65536 + j; let l = this.c.get(k); if (!l) this.c.set(k, (l = [])); l.push(o); } }
  en(x, z) { return this.c.get(Math.floor(x / this.lado) * 65536 + Math.floor(z / this.lado)); }
}

export class Rieles {
  constructor({ hf, manifest, env, shadowTex, calles, liviano }) {
    this.hf = hf; this.calles = calles; this.env = env; const q = liviano ? 1 : 0; this.liviano = !!liviano;
    this.R = ALCANCES[q];
    this.obra = new Obra({ nombre: 'rieles', manifest, env: env.uniforms, shadowTex, maxS: TOPES[q][0], maxC: TOPES[q][1], fuente: (x, z) => this._fuente(x, z), arma: (p, lod) => this._arma(p, lod), fijo: () => this._moviles(), renueva: 32 });
    this.group = this.obra.group;
    this.zonas = new Map(); this.cuadros = new Map(); this.tramos = new Hash(64); this.planos = new Hash(64); this.cruces = new Hash(64); this.chocan = new Hash(16);
    this.medias = new Map(); // promedio del terreno cada 8 m
    this.trenes = null; this.listaCruces = []; this.cerca = []; this.zx = this.zz = 1e9;
    this.indice = fetch(new URL('../data/rieles/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => (this.hay = new Set(l))).catch(() => (this.hay = new Set()));
    this.stats = this.obra.stats;
  }

  // ---------- datos ----------
  zona(key) {
    let p = this.zonas.get(key); if (p) return p;
    p = this.indice.then(async () => {
      if (!this.hay.has(key)) return null;
      const r = await fetch(new URL(`../data/rieles/${key}.bin`, import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      this._suma(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(), key);
    }).catch((e) => { console.warn('[rieles]', key, e); this.zonas.delete(key); });
    this.zonas.set(key, p); return p;
  }
  _cuadro(x, z) {
    const i = Math.floor(x / CUADRO), j = Math.floor(z / CUADRO), k = i * 65536 + j;
    let c = this.cuadros.get(k);
    if (!c) this.cuadros.set(k, (c = { ox: (i + 0.5) * CUADRO, oz: (j + 0.5) * CUADRO, vias: [], postes: [], cierros: [], cruces: [], andenes: [], letreros: [], carros: [], topes: [] }));
    c.m0 = c.m1 = c.m2 = null;
    return c;
  }
  _suma(d, key) {
    const [i, j] = key.split('_').map(Number), ox = i * ZONA, oz = j * ZONA;
    const G = (v) => v / 10;
    for (const [f, s0, dd] of d.v) {
      const p = puntos(dd, ox, oz), largo = [0];
      for (let k = 1; k < p.length; k++) largo.push(largo[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
      const via = { f, s0, p, largo, L: largo[p.length - 1], puente: null };
      for (let k = 1; k < p.length; k++) {
        const a = p[k - 1], b = p[k], l = largo[k] - largo[k - 1]; if (l < 0.05) continue;
        const seg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], ex: (b[0] - a[0]) / l, ez: (b[1] - a[1]) / l, l, s: largo[k - 1], via };
        this.tramos.pon(seg, Math.min(a[0], b[0]) - 8, Math.min(a[1], b[1]) - 8, Math.max(a[0], b[0]) + 8, Math.max(a[1], b[1]) + 8);
        if (f & AJENO) continue; // lo dibuja la zona vecina
        for (let q = 0, n = Math.ceil(l / 48); q < n; q++) { const t0 = (l * q) / n, t1 = (l * (q + 1)) / n, m = (t0 + t1) / 2; this._cuadro(a[0] + seg.ex * m, a[1] + seg.ez * m).vias.push([seg, t0, t1]); }
      }
    }
    for (const [x, z, a, l0, l1] of d.m) { const o = { x: ox + G(x), z: oz + G(z), a: a / 1000, l0: G(l0), l1: G(l1) }; this._cuadro(o.x, o.z).postes.push(o); for (const t of o.l1 - o.l0 > 2 ? [o.l0 - 3, o.l1 + 3] : [this._ladoPoste(o) > 0 ? o.l1 + 3 : o.l0 - 3]) { const px = o.x - Math.sin(o.a) * t, pz = o.z + Math.cos(o.a) * t; this._choca(px, pz, px, pz, 0.2, 7); } }
    for (const [tipo, p] of VISTOS) for (let k = 1, s = 0; k < p.length; k++) {
      const [ax, az] = p[k - 1], [bx, bz] = p[k], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 25), q = (i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n];
      for (let i = 0; i < n; i++, s += l / n) { const a = q(i), b = q(i + 1), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (mx < ox || mx >= ox + ZONA || mz < oz || mz >= oz + ZONA) continue; this._cuadro(mx, mz).cierros.push({ tipo, ax: a[0], az: a[1], bx: b[0], bz: b[1], s }); this._choca(...a, ...b, 0.1, 2.2); }
    }
    for (const [tipo, dd] of d.f) {
      const p = puntos(dd, ox, oz);
      let s = 0;
      for (let k = 1; k < p.length; k++) {
        const [ax, az] = p[k - 1], [bx, bz] = p[k], l = Math.hypot(bx - ax, bz - az); if (l < 0.2) continue;
        if (cercaDeVisto((ax + bx) / 2, (az + bz) / 2)) continue;
        this._cuadro((ax + bx) / 2, (az + bz) / 2).cierros.push({ tipo, ax, az, bx, bz, s });
        this._choca(ax, az, bx, bz, 0.1, 2.2); s += l;
      }
    }
    for (const [x, z, au, ar, hw, a, b, peaton, barrera] of d.c) {
      const c = { x: ox + G(x), z: oz + G(z), ux: Math.cos(au / 1000), uz: Math.sin(au / 1000), rx: Math.cos(ar / 1000), rz: Math.sin(ar / 1000), hw: G(hw), a: G(a), b: G(b), peaton, barrera, angulo: 1.45 };
      this.listaCruces.push(c); this.cruces.pon(c, c.x - 40, c.z - 40, c.x + 40, c.z + 40); this._cuadro(c.x, c.z).cruces.push(c);
      for (const m of this._muebles(c)) for (const s of m.solido) this._choca(...s);
    }
    for (const dd of d.e) {
      const p = puntos(dd, ox, oz), cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, o = { p, cx, cz };
      const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
      this.planos.pon(o, Math.min(...xs) - 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.max(...zs) + 3); this._cuadro(cx, cz).andenes.push(o);
    }
    for (const dd of d.n || []) {
      const p = puntos(dd, ox, oz), o = { p, cx: p.reduce((s, q) => s + q[0], 0) / p.length, cz: p.reduce((s, q) => s + q[1], 0) / p.length, nave: true };
      const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
      this.planos.pon(o, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); this._cuadro(o.cx, o.cz).andenes.push(o);
    }
    for (const [x, z, a, alto, n] of d.g) this._cuadro(ox + G(x), oz + G(z)).letreros.push({ x: ox + G(x), z: oz + G(z), a: a / 1000, alto, n });
    for (const [x, z, a, tipo, color] of d.w) {
      const o = { x: ox + G(x), z: oz + G(z), a: a / 1000, tipo: tipo === 4 ? LOCOMOTORA : CONTENEDOR + tipo, color };
      this._cuadro(o.x, o.z).carros.push(o);
      const h = LARGO[o.tipo] / 2 - 0.3, co = Math.cos(o.a), si = Math.sin(o.a), P = (u, v) => [o.x + u * co - v * si, o.z + u * si + v * co];
      for (const [u, v] of [[[-h, -1.5], [h, -1.5]], [[h, -1.5], [h, 1.5]], [[h, 1.5], [-h, 1.5]], [[-h, 1.5], [-h, -1.5]]]) this._choca(...P(...u), ...P(...v), 0.05, 4);
    }
    for (const [x, z, a] of d.b) this._cuadro(ox + G(x), oz + G(z)).topes.push({ x: ox + G(x), z: oz + G(z), a: a / 1000 });
    this.obra.sucio = true;
    if (this.alLlegar) this.alLlegar(ox, oz, ZONA);
  }
  _choca(ax, az, bx, bz, r, alto) { const s = { ax, az, bx, bz, r, alto }; this.chocan.pon(s, Math.min(ax, bx) - 1, Math.min(az, bz) - 1, Math.max(ax, bx) + 1, Math.max(az, bz) + 1); }
  // Las casas de una zona se reparten recién cuando se sabe por dónde pasa la vía.
  engancha(zones, props) {
    const poner = zones.onBin;
    zones.onBin = (key, d) => { const viva = zones.bins.get(key); this.zona(key).then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); };
    (props.vias ||= []).push(this);
  }

  // ---------- qué no puede quedar encima (props.js) ----------
  // ¿La casa (centro, giro como en props, largo y ancho) toca el ripio o un andén?
  casa(x, z, rot, L, W) {
    const co = Math.cos(rot), si = Math.sin(rot), a = L / 2 + 2.55, b = W / 2 + 2.55, R = Math.hypot(a, b);
    const local = (px, pz) => [co * (px - x) - si * (pz - z), si * (px - x) + co * (pz - z)];
    for (let i = Math.floor((x - R) / 64); i <= Math.floor((x + R) / 64); i++) for (let j = Math.floor((z - R) / 64); j <= Math.floor((z + R) / 64); j++) {
      for (const s of this.tramos.c.get(i * 65536 + j) || []) { const [u0, v0] = local(s.ax, s.az), [u1, v1] = local(s.bx, s.bz); if (cruzaCaja(u0, v0, u1, v1, a, b)) return true; }
      for (const o of this.planos.c.get(i * 65536 + j) || []) {
        if (dentro(o.p, x, z)) return true;
        const q = o.p.map(([px, pz]) => local(px, pz));
        for (let k = 0, m = q.length - 1; k < q.length; m = k++) if (cruzaCaja(q[m][0], q[m][1], q[k][0], q[k][1], L / 2, W / 2)) return true;
      }
    }
    return false;
  }
  // Distancia al eje de la vía más cercana (hasta 4 m) y el tramo.
  _via(x, z, R = 4) {
    let m = R, seg = null, mt = 0;
    for (const s of this.tramos.en(x, z) || []) {
      const t = Math.max(0, Math.min(s.l, (x - s.ax) * s.ex + (z - s.az) * s.ez)), d = Math.hypot(x - s.ax - s.ex * t, z - s.az - s.ez * t);
      if (d < m) { m = d; seg = s; mt = t; }
    }
    return seg ? { d: m, s: seg, t: mt } : null;
  }
  // árboles, matas, postes y letreros
  arbol(x, z) {
    if (this._via(x, z, 3.2)) return true;
    for (const o of this.planos.en(x, z) || []) if (dentro(o.p, x, z)) return true;
    for (const c of this.cruces.en(x, z) || []) { const u = (x - c.x) * c.ux + (z - c.z) * c.uz, v = -(x - c.x) * c.uz + (z - c.z) * c.ux; if (u > c.a - 6 && u < c.b + 6 && Math.abs(v) < c.hw + 1.8) return true; }
    return false;
  }
  cierro(x, z, giro, largo) {
    if (cercaDeVisto(x, z)) return true;
    const ax = Math.cos(giro), az = -Math.sin(giro), n = Math.max(1, Math.ceil(largo / 1.5));
    for (let k = 0; k <= n; k++) { const t = (k / n - 0.5) * largo; if (this._via(x + ax * t, z + az * t, 2.6)) return true; }
    for (const o of this.planos.en(x, z) || []) if (dentro(o.p, x, z)) return true;
    return false;
  }

  // ---------- alturas ----------
  _media(i, j) { // promedio del terreno en 30 m alrededor del nodo (i, j) de 8 m
    const k = i * 100000 + j; let v = this.medias.get(k);
    if (v === undefined) {
      const x = i * 8, z = j * 8, H = (a, b) => this.hf.height(a, b, true);
      let s = H(x, z);
      for (let q = 0; q < 8; q++) { const g = q * 0.7854; s += H(x + Math.cos(g) * 30, z + Math.sin(g) * 30) + H(x + Math.cos(g + 0.39) * 14, z + Math.sin(g + 0.39) * 14); }
      if (this.medias.size > 60000) this.medias.clear();
      this.medias.set(k, (v = s / 17));
    }
    return v;
  }
  // 0 donde la vía va a ras de una calle o un cruce; 1 en plena vía
  _suelta(x, z) {
    let f = 1;
    const st = this.calles && this.calles.nearest(x, z, 28);
    if (st) { // una calle que corre al lado no baja la vía: solo la que la cruza o la que la lleva encima
      const q = st.d > st.hw * 0.6 && this._via(x, z, 3);
      if (!q || Math.abs(st.tx * q.s.ex + st.tz * q.s.ez) < 0.8) f = suave((st.d - st.hw - 0.4) / 13);
    }
    for (const c of this.cruces.en(x, z) || []) {
      const u = (x - c.x) * c.ux + (z - c.z) * c.uz, v = Math.abs(-(x - c.x) * c.uz + (z - c.z) * c.ux);
      f = Math.min(f, suave(Math.max(Math.max(c.a - 1.6 - u, u - c.b - 1.6), v - c.hw - 0.6) / 13));
    }
    return f;
  }
  // La rasante en (x, z): depende solo del lugar, así las vías vecinas y los trozos de distintas zonas calzan solos.
  // entera: sin bajar en las calles (para los andenes).
  rasante(x, z, entera = false) {
    const h = (a, b) => this.hf.height(a, b, true), g = h(x, z);
    const f = entera ? 1 : this._suelta(x, z), ras = g + 0.03 - ALTO_RIEL;
    if (f <= 0) return { y: ras, g, f };
    const i = Math.floor(x / 8), j = Math.floor(z / 8), u = x / 8 - i, v = z / 8 - j;
    const media = (this._media(i, j) * (1 - u) + this._media(i + 1, j) * u) * (1 - v) + (this._media(i, j + 1) * (1 - u) + this._media(i + 1, j + 1) * u) * v;
    const alto = Math.max(media, g, h(x + 1.2, z), h(x - 1.2, z), h(x, z + 1.2), h(x, z - 1.2)) + RELLENO - ALTO_RIEL;
    return { y: ras + (alto - ras) * f, g, f };
  }
  // cota de la rasante a t metros del comienzo del tramo (en los puentes, recta entre sus puntas)
  _cota(s, t) {
    const x = s.ax + s.ex * t, z = s.az + s.ez * t;
    if (!(s.via.f & PUENTE)) return this.rasante(x, z);
    const v = s.via;
    if (!v.puente) { const a = v.p[0], b = v.p[v.p.length - 1]; v.puente = [this.rasante(a[0], a[1]).y, this.rasante(b[0], b[1]).y]; }
    const g = this.hf.height(x, z, true), k = (s.s + t) / (v.L || 1);
    return { y: Math.max(v.puente[0] + (v.puente[1] - v.puente[0]) * k, g - 0.1), g, f: 1, puente: true };
  }
  // Cota de la cabeza del riel cerca de (x, z), para los trenes.
  alto(x, z) {
    const q = this._via(x, z, 6);
    return (q ? this._cota(q.s, q.t).y : this.rasante(x, z).y) + ALTO_RIEL;
  }
  // Dónde se pisa: ripio, andén o paño. -Infinity si no hay nada que pisar.
  piso(x, z) {
    let y = -Infinity;
    for (const o of this.planos.en(x, z) || []) {
      if (o.nave) continue;
      if (dentro(o.p, x, z)) y = Math.max(y, this._altoAnden(o, x, z));
      else for (const G of this._eje(o).gradas) { // por las gradas se sube desde el suelo
        const u = (x - G.x) * G.dx + (z - G.z) * G.dz, v = -(x - G.x) * G.dz + (z - G.z) * G.dx;
        if (u < -0.3 || u > 2.7 || Math.abs(v) > G.medio) continue;
        const g = this.hf.height(x, z, true); y = Math.max(y, g + (this._altoAnden(o, G.x, G.z) - g) * Math.max(0, Math.min(1, 1 - (u - 0.2) / 2.4)));
      }
    }
    const q = this._via(x, z, 4.5);
    if (q) {
      const c = this._cota(q.s, q.t);
      if (c.puente || c.f > 0.05) {
        const alto = c.y + RIPIO_ALTO + 0.02, g = this.hf.height(x, z, true), k = c.puente ? (q.d < 2.2 ? 1 : 0) : suave(1 - (q.d - 1.75) / Math.max(0.6, 1.5 * (alto - g)));
        if (k > 0 && (c.puente || alto > g)) y = Math.max(y, g + (alto - g) * k);
      }
    }
    return y;
  }
  _altoAnden(o, x, z) {
    return this.rasante(x, z, true).y + ALTO_RIEL + 1.05;
  }

  // ---------- choques ----------
  choca(x, z, y, r = 0.33) {
    const p = this._p || (this._p = [0, 0]); p[0] = x; p[1] = z;
    for (const s of this.chocan.en(x, z) || []) {
      const ex = s.bx - s.ax, ez = s.bz - s.az, t = Math.max(0, Math.min(1, ((p[0] - s.ax) * ex + (p[1] - s.az) * ez) / (ex * ex + ez * ez || 1)));
      const dx = p[0] - s.ax - ex * t, dz = p[1] - s.az - ez * t, d = Math.hypot(dx, dz), lim = r + s.r;
      if (d >= lim || d < 1e-4) continue;
      const g = this.hf.height(s.ax + ex * t, s.az + ez * t, true);
      if (y > g + s.alto + 0.2 || y < g - 1.5) continue;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    }
    if (this.trenes) for (const [cx, cz, a, h, w, alto] of this.trenes.cajas) { // los trenes que pasan
      const co = Math.cos(a), si = Math.sin(a), u = co * (p[0] - cx) + si * (p[1] - cz), v = -si * (p[0] - cx) + co * (p[1] - cz), hu = h + r, hv = w + r;
      if (Math.abs(u) >= hu || Math.abs(v) >= hv || y > alto + 4.2 || y < alto - 2) continue;
      let nu = u, nv = v;
      if (hu - Math.abs(u) < hv - Math.abs(v)) nu = u < 0 ? -hu : hu; else nv = v < 0 ? -hv : hv;
      p[0] = cx + co * nu - si * nv; p[1] = cz + si * nu + co * nv;
    }
    return p;
  }

  // ---------- cada cuadro ----------
  update(camera, dt = 0) {
    if (!this.hay) return;
    const x = camera.position.x, z = camera.position.z, R = this.R[2];
    if (Math.hypot(x - this.zx, z - this.zz) > 200) {
      this.zx = x; this.zz = z;
      for (let i = Math.floor((x - R) / ZONA); i <= Math.floor((x + R) / ZONA); i++) for (let j = Math.floor((z - R) / ZONA); j <= Math.floor((z + R) / ZONA); j++) if (this.hay.has(i + '_' + j)) this.zona(i + '_' + j);
    }
    if (this.cuadros.size) this._trenes(x, z, dt);
    this.obra.update(camera);
  }
  _trenes(x, z, dt) {
    if (!this.trenes) {
      this.trenes = new Trenes(this.env.hour);
      fetch(new URL('../data/rieles/rutas.bin', import.meta.url)).then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).then((r) => this.trenes.carga(r)).catch((e) => console.warn('[rieles] rutas', e));
    }
    const O = this.obra;
    // los coches van relativos al origen de la malla que se está viendo
    if (this.trenes.mueve(dt, x, z, (a, b) => this.alto(a, b), O.ox, O.oz, O.uCoche, O.uGiro)) O.sucio = true;
    // barreras: bajan si viene un tren
    this.turno = (this.turno || 0) - dt;
    if (this.turno <= 0) {
      this.turno = 0.3;
      this.cerca = this.listaCruces.filter((c) => !c.peaton && Math.hypot(c.x - x, c.z - z) < 500);
      for (const c of this.cerca) c.baja = c.barrera && this.trenes.viene(c.x, c.z);
    }
    for (const c of this.cerca) {
      const meta = c.baja ? 0 : 1.45; c.angulo += Math.max(-0.45 * dt, Math.min(0.45 * dt, meta - c.angulo));
      O.uBarrera[this._lugar(c)] = c.angulo;
    }
  }
  _lugar(c) { return Math.floor(azar(c.x, c.z, 41) * BARRERAS); }

  // ---------- piezas ----------
  _fuente(x, z) {
    const [a, b, c] = this.R, out = [];
    for (let i = Math.floor((x - c) / CUADRO); i <= Math.floor((x + c) / CUADRO); i++) for (let j = Math.floor((z - c) / CUADRO); j <= Math.floor((z + c) / CUADRO); j++) {
      const p = this.cuadros.get(i * 65536 + j); if (!p) continue;
      const d = Math.max(0, Math.hypot(p.ox - x, p.oz - z) - CUADRO * 0.6);
      if (d < c) out.push({ d, p, lod: d < a ? 0 : d < b ? 1 : 2 });
    }
    return out.sort((p, q) => p.d - q.d);
  }
  *_moviles() {
    const M = new Molde(), T = this.trenes;
    if (T) for (let i = 0; i < T.lugares.length; i++) { const m = moldeCoche(T.lugares[i][0], T.lugares[i][1], COCHE, i); for (const v of m.C) M.C.push(v); yield; }
    return { S: Float32Array.from(M.S), C: Float32Array.from(M.C) };
  }
  *_arma(p, lod) {
    const M = new Molde(), ox = p.ox, oz = p.oz;
    for (const [s, t0, t1] of p.vias) yield* this._tramo(M, s, t0, t1, lod, ox, oz);
    if (lod < 2) {
      for (const o of p.postes) { this._poste(M, o, ox, oz); yield; }
      for (const o of p.cierros) this._cierro(M, o, ox, oz);
      yield;
      for (const o of p.andenes) { if (o.nave) this._nave(M, o, ox, oz, lod); else yield* this._anden(M, o, ox, oz, lod); yield; }
      for (const c of p.cruces) { this._cruce(M, c, ox, oz, lod); yield; }
      for (const o of p.carros) {
        const y = this.alto(o.x, o.z), m = moldeCoche(o.tipo, o.color, SOLIDO, 0, lod > 0), co = Math.cos(o.a), si = Math.sin(o.a);
        for (let i = 0; i < m.C.length; i += 15) {
          const u = m.C[i], v = m.C[i + 2], nx = m.C[i + 3], nz = m.C[i + 5];
          m.C[i] = o.x + u * co - v * si - ox; m.C[i + 1] += y; m.C[i + 2] = o.z + u * si + v * co - oz; m.C[i + 3] = nx * co - nz * si; m.C[i + 5] = nx * si + nz * co;
          for (let k = 0; k < 15; k++) M.C.push(m.C[i + k]);
        }
        yield;
      }
    }
    if (lod === 0) {
      for (const o of p.letreros) { this._letrero(M, o, ox, oz); yield; }
      for (const o of p.topes) this._tope(M, o, ox, oz);
    }
    return M;
  }

  // Ripio, rieles y catenaria entre t0 y t1 de un tramo.
  *_tramo(M, s, t0, t1, lod, ox, oz) {
    const f = s.via.f, madera = f & MADERA ? 1 : 0, L = madera + (f & PATIO ? 2 : 0);
    const paso = lod === 2 ? 24 : lod === 1 ? 12 : 6;
    let n = Math.max(1, Math.ceil((t1 - t0) / paso));
    // cerca de calles y cruces, al detalle
    const enMedio = this._suelta(s.ax + s.ex * (t0 + t1) / 2, s.az + s.ez * (t0 + t1) / 2);
    if (lod < 2 && (enMedio < 1 || this._suelta(s.ax + s.ex * t0, s.az + s.ez * t0) < 1 || this._suelta(s.ax + s.ex * t1, s.az + s.ez * t1) < 1)) n = Math.max(n, Math.ceil((t1 - t0) / (lod ? 4 : 1.6)));
    const nx = -s.ez, nz = s.ex, hf = this.hf;
    const fase = (s.via.s0 + s.s) % 1200;
    const estacion = (k) => {
      const t = t0 + ((t1 - t0) * k) / n, c = this._cota(s, t), x = s.ax + s.ex * t, z = s.az + s.ez * t, arriba = c.y + RIPIO_ALTO;
      const P = (u, y) => [x + nx * u - ox, y, z + nz * u - oz, u, fase + t];
      const pie = (lado) => {
        const h = arriba - hf.height(x + nx * lado * 1.75, z + nz * lado * 1.75, true), u = lado * (1.75 + Math.max(0.3, Math.min(9, 1.5 * h)));
        return P(u, Math.min(arriba, hf.height(x + nx * u, z + nz * u, true) - 0.03));
      };
      const e = { t, x, z, y: c.y, g: c.g, f: c.f, puente: c.puente && arriba - c.g > 0.9, P };
      e.A = e.puente ? P(-1.9, arriba) : pie(-1); e.B = P(-1.7, arriba); e.C = P(1.7, arriba); e.D = e.puente ? P(1.9, arriba) : pie(1);
      return e;
    };
    let a = estacion(0);
    const sube = f & AJENO ? 0 : (azar(s.ax, s.az, 7) - 0.5) * 0.012; // en los desvíos dos cintas se montan: que no parpadeen
    for (let k = 1; k <= n; k++) {
      const b = estacion(k);
      for (const q of [a, b]) for (const v of [q.B, q.C]) v[1] = (q.puente ? q.y + RIPIO_ALTO : Math.max(q.y + RIPIO_ALTO, hf.height(v[0] + ox, v[2] + oz, true) + 0.025)) + sube;
      if (a.f <= 0.02 && b.f <= 0.02) { // paño de la calle
        const P = (e, u) => e.P(u, hf.height(e.x + nx * u, e.z + nz * u, true) + 0.035);
        M.paño(P(a, -1.45), P(a, 1.45), P(b, 1.45), P(b, -1.45), PANO);
      } else {
        M.paño(a.B, a.C, b.C, b.B, RIPIO, L);
        M.paño(a.A, a.B, b.B, b.A, RIPIO, L);
        M.paño(a.C, a.D, b.D, b.C, RIPIO, L);
      }
      if (lod === 0) {
        for (const lado of [-1, 1]) { // los dos rieles: cabeza y costados
          const P = (e, du, dy) => { const u = lado * TROCHA + du; return [e.x + nx * u - ox, Math.max(e.y + ALTO_RIEL + sube, e.B[1] + 0.07, e.C[1] + 0.07) + dy, e.z + nz * u - oz]; };
          M.quad(P(a, -0.036, 0), P(a, 0.036, 0), P(b, 0.036, 0), P(b, -0.036, 0), ACERO);
          M.quad(P(a, -0.036, 0), P(b, -0.036, 0), P(b, -0.065, -0.15), P(a, -0.065, -0.15), OXIDO);
          M.quad(P(a, 0.036, 0), P(b, 0.036, 0), P(b, 0.065, -0.15), P(a, 0.065, -0.15), OXIDO);
        }
      }
      if (a.puente || b.puente) { // puente: vigas de acero a los lados, fondo y cepas
        const V = (e, u, dy) => [e.x + nx * u - ox, e.y + RIPIO_ALTO + dy, e.z + nz * u - oz];
        for (const u of [-1.92, 1.92]) M.quad(V(a, u, -1.1), V(b, u, -1.1), V(b, u, 0.06), V(a, u, 0.06), OXIDO);
        M.quad(V(a, -1.92, -0.7), V(a, 1.92, -0.7), V(b, 1.92, -0.7), V(b, -1.92, -0.7), HORM_OSC);
        const sa = (s.s + a.t) / 16, sb = (s.s + b.t) / 16;
        if (lod < 2 && Math.floor(sa) !== Math.floor(sb) && b.y - b.g > 2.2) M.caja(b.x - ox, b.z - oz, Math.atan2(s.ez, s.ex), 0.6, 1.6, b.g - 1.5, b.y + RIPIO_ALTO - 1.05, HORM);
      }
      if (lod === 0 && f & ELEC && !(f & PATIO && f & MADERA && azar(s.ax, s.az, 8) < 0.35)) { // hilo de contacto a 5,5 m y el sustentador
        const W = (e, dy) => [e.x - ox, e.y + ALTO_RIEL + dy, e.z - oz];
        const comba = (e) => { const t = (((s.via.s0 + s.s + e.t - 27.5) % 55) + 55) % 55 / 55; return 6.85 - 4.6 * t * (1 - t); };
        M.cable(W(a, 5.5), W(b, 5.5), 0.012, HILO); M.cable(W(a, comba(a)), W(b, comba(b)), 0.012, HILO);
        if (k % 2 === 0) M.cable(W(b, 5.5), W(b, comba(b)), 0.006, HILO);
      }
      a = b;
      yield;
    }
    yield;
  }

  _ladoPoste(o) { return azar(o.x, o.z, 5) < 0.5 ? -1 : 1; }
  _poste(M, o, ox, oz) {
    const nx = -Math.sin(o.a), nz = Math.cos(o.a), c = this.rasante(o.x, o.z), y = c.y + ALTO_RIEL;
    const P = (u, h) => [o.x + nx * u - ox, h, o.z + nz * u - oz];
    const mastil = (u, hasta) => { const g = this.hf.height(o.x + nx * u, o.z + nz * u, true); M.palo(P(u, g - 0.3), P(u, hasta), 0.14, 0.11, GALV, 5); M.caja(o.x + nx * u - ox, o.z + nz * u - oz, o.a, 0.3, 0.3, g - 0.2, g + 0.25, HORM); };
    if (o.l1 - o.l0 > 2) { // pórtico sobre varias vías
      const u0 = o.l0 - 3, u1 = o.l1 + 3;
      mastil(u0, y + 7.4); mastil(u1, y + 7.4);
      for (const h of [6.75, 7.2]) M.palo(P(u0, y + h), P(u1, y + h), 0.05, 0.05, GALV, 3);
      for (let u = u0, k = 0; u < u1 - 0.3; u += 1.4, k++) M.palo(P(u, y + (k % 2 ? 7.2 : 6.75)), P(Math.min(u1, u + 1.4), y + (k % 2 ? 6.75 : 7.2)), 0.025, 0.025, GALV, 3);
    } else {
      const lado = this._ladoPoste(o), u = lado > 0 ? o.l1 + 3 : o.l0 - 3;
      mastil(u, y + 7.4);
      M.palo(P(u, y + 6.9), P(0, y + 6.85), 0.04, 0.04, GALV, 4);      // ménsula
      M.palo(P(u, y + 5.55), P(lado * 0.15, y + 5.55), 0.03, 0.03, GALV, 4);
      M.palo(P(u, y + 5.55), P(lado * 1.6, y + 6.85), 0.025, 0.025, GALV, 3);
      for (const h of [5.55, 6.9]) M.caja(o.x + nx * (u - lado * 0.35) - ox, o.z + nz * (u - lado * 0.35) - oz, o.a + 1.5708, 0.14, 0.05, y + h - 0.05, y + h + 0.07, [0.18, 0.07, 0.035]);
    }
  }
  _cierro(M, o, ox, oz) {
    // 0 pandereta, 1 reja verde, 2 murete rayado con reja encima (hacia la calle)
    const l = Math.hypot(o.bx - o.ax, o.bz - o.az), n = Math.max(1, Math.ceil(l / 5)), semilla = azar(o.ax, o.az, 2) * 50, gris = azar(o.ax, o.az, 5) < 0.6 || cercaDeVisto(o.ax, o.az);
    const caras = o.tipo === 4 ? [[0, 2.5, REJA, GALV]] : o.tipo === 3 ? [[0.1, 1.95, REJA, OXIDO]] : o.tipo === 2 ? [[-0.1, 0.95, PANDERETA, HORM], [0.95, 2.55, REJA, gris ? GALV : OXIDO]] : o.tipo ? [[-0.1, 2.05, REJA, VERDE]] : [[-0.1, 2.2, PANDERETA, HORM]];
    for (let k = 0; k < n; k++) {
      const P = (j) => { const t = (k + j) / n, x = o.ax + (o.bx - o.ax) * t, z = o.az + (o.bz - o.az) * t; return { x: x - ox, z: z - oz, y: this.hf.height(x, z, true), s: o.s + l * t }; };
      const a = P(0), b = P(1); if (o.tipo === 3) M.palo([a.x, a.y - 0.2, a.z], [a.x, a.y + 2.5, a.z], 0.06, 0.06, [0.60, 0.13, 0.02]);
      const nl = [-(b.z - a.z), 0, b.x - a.x], m = Math.hypot(nl[0], nl[2]) || 1, N = [nl[0] / m, 0, nl[2] / m];
      for (const [h0, h1, mat, col] of caras) {
        const v = (p, h) => M.cv([p.x, p.y + h, p.z], N, mat, col, 0, p.s, h - (o.tipo === 2 && mat === REJA ? 0.5 : 0), semilla);
        v(a, h0); v(b, h0); v(b, h1); v(a, h0); v(b, h1); v(a, h1);
      }
    }
  }

  // Andén: losa a 1,05 m sobre el riel, borde amarillo del lado de la vía, techo liviano al medio, baranda atrás y gradas.
  *_anden(M, o, ox, oz, lod) {
    const P = [];
    for (let i = 0; i < o.p.length; i++) { const a = o.p[i], b = o.p[(i + 1) % o.p.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (lod ? 24 : 8))); for (let k = 0; k < n; k++) P.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    const y = [], g = [];
    for (const [x, z] of P) { y.push(this._altoAnden(o, x, z)); g.push(this.hf.height(x, z, true)); if (y.length % 12 === 0) yield; }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const i of [a, b, c]) M.sv([P[i][0] - ox, y[i], P[i][1] - oz], [0, 1, 0], P[i][0], P[i][1], 0, ANDEN);
    let area = 0; for (let i = 0, j = o.p.length - 1; i < o.p.length; j = i++) area += o.p[j][0] * o.p[i][1] - o.p[i][0] * o.p[j][1];
    const giro = Math.sign(area) || 1;
    for (let i = 0; i < P.length; i++) {
      const j = (i + 1) % P.length, a = P[i], b = P[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
      const nx = ((b[1] - a[1]) / l) * giro, nz = (-(b[0] - a[0]) / l) * giro; // hacia afuera
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, alaVia = !!this._via(mx + nx * 1.3, mz + nz * 1.3, 1.8) || !!this._via(mx, mz, 2.4);
      M.quad([a[0] - ox, g[i] - 0.3, a[1] - oz], [b[0] - ox, g[j] - 0.3, b[1] - oz], [b[0] - ox, y[j], b[1] - oz], [a[0] - ox, y[i], a[1] - oz], alaVia ? HORM_OSC : HORM);
      if (alaVia) {
        const F = (p, h, d) => [p[0] - nx * d - ox, h + 0.012, p[1] - nz * d - oz, d, 0];
        M.paño(F(a, y[i], 0.45), F(b, y[j], 0.45), F(b, y[j], 0.85), F(a, y[i], 0.85), AMARILLO, 0, 0, [0, 1, 0]);
        M.quad([a[0] + nx * 0.04 - ox, y[i] - 0.14, a[1] + nz * 0.04 - oz], [b[0] + nx * 0.04 - ox, y[j] - 0.14, b[1] + nz * 0.04 - oz], [b[0] + nx * 0.04 - ox, y[j] + 0.02, b[1] + nz * 0.04 - oz], [a[0] + nx * 0.04 - ox, y[i] + 0.02, a[1] + nz * 0.04 - oz], BLANCO);
      } else if (l > 2.5 && lod === 0) { // baranda atrás
        const v = (p, yy, h, s) => M.cv([p[0] - ox, yy + h, p[1] - oz], [nx, 0, nz], REJA, GALV, 0, s, h < 1 ? h + 0.1 : 1.85);
        v(a, y[i], 0, 0); v(b, y[j], 0, l); v(b, y[j], 1.1, l); v(a, y[i], 0, 0); v(b, y[j], 1.1, l); v(a, y[i], 1.1, 0);
      }
    }
    const cafe = VISTOS.some(([, p]) => Math.hypot(p[1][0] - o.cx, p[1][1] - o.cz) < 90); // en las dos estaciones miradas en foto el techo es café
    // techo liviano sobre el tramo central
    const { dx, dz, u0, u1, largo, ancho, vm, en, gradas } = this._eje(o), rumbo = Math.atan2(dz, dx);
    if (largo > 24 && ancho > 2.2 && dentro(o.p, ...en(0, vm))) {
      const half = Math.min(2.2, ancho / 2 - 0.3), a = u0 + largo * 0.25, b = u1 - largo * 0.25, tramos = Math.max(1, Math.round((b - a) / 7));
      for (let k = 0; k <= tramos; k++) {
        const u = a + ((b - a) * k) / tramos, [x, z] = en(u, vm), h = this._altoAnden(o, x, z);
        M.caja(x - ox, z - oz, rumbo, 0.09, 0.09, h, h + 3.05, GALV);
        if (lod === 0) M.caja(x - ox, z - oz, rumbo, 0.06, half, h + 2.92, h + 3.05, GALV);
      }
      for (let k = 0; k < tramos; k++) {
        const ua = a + ((b - a) * k) / tramos - (k ? 0 : 1.2), ub = a + ((b - a) * (k + 1)) / tramos + (k === tramos - 1 ? 1.2 : 0), [x, z] = en((ua + ub) / 2, vm), h = this._altoAnden(o, x, z);
        M.caja(x - ox, z - oz, rumbo, (ub - ua) / 2, half + 0.25, h + 3.05, h + 3.2, cafe ? [0.075, 0.05, 0.038] : TECHO, 0, SOLIDO, 0, true);
        if (lod === 0) M.caja(x - ox, z - oz, rumbo, (ub - ua) / 2, 0.05, h + 3.02, h + 3.035, [0.8, 0.8, 0.74], 1);
      }
      if (lod === 0) for (let u = a + 3.5; u < b; u += 9) { const [x, z] = en(u, vm + (half - 0.6) * 0.4), h = this._altoAnden(o, x, z); M.caja(x - ox, z - oz, rumbo, 0.9, 0.22, h + 0.4, h + 0.48, [0.14, 0.07, 0.03]); for (const s of [-0.75, 0.75]) M.caja(x - ox + dx * s, z - oz + dz * s, rumbo, 0.05, 0.18, h, h + 0.4, GALV); }
    }
    for (const G of gradas) { // gradas en las puntas, hacia fuera del andén
      const h = this._altoAnden(o, G.x, G.z), h0 = this.hf.height(G.x + G.dx * 2.6, G.z + G.dz * 2.6, true), pasos = 6;
      for (let k = 0; k < pasos; k++) M.caja(G.x + G.dx * (0.2 + k * 0.4) - ox, G.z + G.dz * (0.2 + k * 0.4) - oz, rumbo, 0.2, G.medio, h0 - 0.2, h - ((k + 1) * (h - h0)) / (pasos + 1), HORM);
    }
  }
  // Eje del andén (su lado más largo), medidas y las gradas que caben en las puntas sin pisar la vía.
  _eje(o) {
    if (o.eje) return o.eje;
    let dx = 1, dz = 0, lm = 0, area = 0;
    for (let i = 0, j = o.p.length - 1; i < o.p.length; j = i++) {
      const a = o.p[j], b = o.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > lm) { lm = l; dx = (b[0] - a[0]) / l; dz = (b[1] - a[1]) / l; }
      area += a[0] * b[1] - b[0] * a[1];
    }
    const U = o.p.map(([x, z]) => (x - o.cx) * dx + (z - o.cz) * dz), V = o.p.map(([x, z]) => -(x - o.cx) * dz + (z - o.cz) * dx);
    const u0 = Math.min(...U), u1 = Math.max(...U), largo = u1 - u0, ancho = Math.abs(area / 2) / Math.max(1, largo), vm = (Math.min(...V) + Math.max(...V)) / 2;
    const en = (u, v) => [o.cx + dx * u - dz * v, o.cz + dz * u + dx * v], gradas = [];
    const medio = Math.min(1.1, ancho / 2 - 0.2);
    if (largo > 10 && medio >= 0.4) for (const [u, s] of [[u0, -1], [u1, 1]]) {
      const [x, z] = en(u - s * 0.3, vm);
      if (!this._via(x + dx * s * 2, z + dz * s * 2, 1.6 + medio * 0.5)) gradas.push({ x, z, dx: dx * s, dz: dz * s, medio });
    }
    return (o.eje = { dx, dz, u0, u1, largo, ancho, vm, en, gradas });
  }

  // Nave de estación: techo curvo de metal sobre columnas, abierto a los lados y a las puntas. Alto y arcos supuestos.
  _nave(M, o, ox, oz, lod) {
    let lm = 0, dx = 1, dz = 0;
    for (let i = 0; i < o.p.length; i++) { const a = o.p[i], b = o.p[(i + 1) % o.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > lm) { lm = l; dx = (b[0] - a[0]) / l; dz = (b[1] - a[1]) / l; } }
    const U = o.p.map(([x, z]) => (x - o.cx) * dx + (z - o.cz) * dz), V = o.p.map(([x, z]) => -(x - o.cx) * dz + (z - o.cz) * dx);
    const u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), vm = (v0 + v1) / 2, w = (v1 - v0) / 2;
    const y = this.hf.height(o.cx, o.cz, true), HOMBRO = 11, FLECHA = Math.min(9, w * 0.3), n = lod ? 6 : 12, m = Math.max(2, Math.round((u1 - u0) / 12));
    const P = (u, v, h) => [o.cx + dx * u - dz * v - ox, y + h, o.cz + dz * u + dx * v - oz];
    const arco = (k) => { const t = (k / n) * 2 - 1; return [vm + t * w, HOMBRO + FLECHA * (1 - t * t)]; };
    for (let k = 0; k < n; k++) {
      const [va, ha] = arco(k), [vb, hb] = arco(k + 1), claro = k >= n / 2 - 1 && k <= n / 2;
      M.quad(P(u0, va, ha), P(u1, va, ha), P(u1, vb, hb), P(u0, vb, hb), claro ? [0.42, 0.48, 0.52] : [0.23, 0.24, 0.245], claro ? 0.6 : 0.1);
    }
    for (let i = 0; i <= m; i++) {
      const u = u0 + ((u1 - u0) * i) / m;
      for (const v of [v0 + 0.3, v1 - 0.3]) M.caja(P(u, v, 0)[0], P(u, v, 0)[2], Math.atan2(dz, dx), 0.22, 0.22, y - 0.3, y + HOMBRO, [0.09, 0.11, 0.12]);
      if (lod < 2) for (let k = 0; k < n; k++) { const [va, ha] = arco(k), [vb, hb] = arco(k + 1); M.palo(P(u, va, ha - 0.25), P(u, vb, hb - 0.25), 0.16, 0.16, [0.09, 0.11, 0.12], 3); }
      if (lod === 0 && (i === 0 || i === m)) { M.palo(P(u, v0, HOMBRO), P(u, v1, HOMBRO), 0.12, 0.12, [0.09, 0.11, 0.12], 3); for (let k = 1; k < n; k++) { const [v, h] = arco(k); M.palo(P(u, v, HOMBRO), P(u, v, h), 0.07, 0.07, [0.09, 0.11, 0.12], 3); } }
    }
    if (lod === 0) for (const v of [v0 + 0.3, v1 - 0.3]) M.palo(P(u0, v, HOMBRO), P(u1, v, HOMBRO), 0.18, 0.18, [0.09, 0.11, 0.12]);
  }

  // Lo que va en cada entrada del cruce: brazo, semáforo con cruz de San Andrés, o laberinto peatonal.
  _muebles(c) {
    const out = [];
    for (const sig of [1, -1]) { // sentido en que se llega
      const dx = c.ux * sig, dz = c.uz * sig, rx = -dz, rz = dx; // derecha de quien llega
      const u = sig > 0 ? c.a - (c.peaton ? 2.7 : 4.4) : c.b + (c.peaton ? 2.7 : 4.4);
      const x = c.x + c.ux * u, z = c.z + c.uz * u;
      const m = { x, z, dx, dz, rx, rz, sig, solido: [] };
      if (c.peaton) {
        const P = (lat, ade) => [x + rx * lat + dx * ade, z + rz * lat + dz * ade], w = c.hw + 0.5;
        m.rejas = [[P(-w, -1.1), P(w * 0.25, -1.1)], [P(-w * 0.25, 0.4), P(w, 0.4)], [P(-w, -1.1), P(-w, 0.4)], [P(w, -1.1), P(w, 0.4)]];
        for (const [a, b] of m.rejas) m.solido.push([a[0], a[1], b[0], b[1], 0.07, 1.1]);
      } else {
        const px = x + rx * (c.hw + 0.7), pz = z + rz * (c.hw + 0.7), sx = x + rx * (c.hw + 1.25) - dx * 0.9, sz = z + rz * (c.hw + 1.25) - dz * 0.9;
        Object.assign(m, { px, pz, sx, sz });
        m.solido.push([px, pz, px, pz, 0.22, 1.2], [sx, sz, sx, sz, 0.12, 3.6]);
      }
      out.push(m);
    }
    return out;
  }
  _cruce(M, c, ox, oz, lod) {
    const lugar = this._lugar(c);
    for (const m of this._muebles(c)) {
      const H = (x, z) => this.hf.height(x, z, true);
      if (c.peaton) {
        for (const [a, b] of m.rejas) {
          const ya = H(...a), yb = H(...b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.2));
          for (let k = 0; k <= n; k++) { const t = k / n; M.palo([a[0] + (b[0] - a[0]) * t - ox, ya + (yb - ya) * t, a[1] + (b[1] - a[1]) * t - oz], [a[0] + (b[0] - a[0]) * t - ox, ya + (yb - ya) * t + 1.1, a[1] + (b[1] - a[1]) * t - oz], 0.035, 0.035, AMAR); }
          for (const h of [0.6, 1.08]) M.palo([a[0] - ox, ya + h, a[1] - oz], [b[0] - ox, yb + h, b[1] - oz], 0.035, 0.035, AMAR, 3);
        }
        continue;
      }
      const y = H(m.px, m.pz), ys = H(m.sx, m.sz), rumbo = Math.atan2(m.dz, m.dx);
      M.caja(m.px - ox, m.pz - oz, rumbo, 0.17, 0.17, y - 0.1, y + 1.15, c.barrera ? AMAR : BLANCO);
      if (c.barrera) { // brazo a rayas rojas y blancas, hacia la izquierda de quien llega
        const largo = c.hw + 0.55, ax = -m.rx, az = -m.rz, n = Math.max(4, Math.round(largo / 0.7));
        for (let k = 0; k < n; k++) {
          const u0 = (largo * k) / n, u1 = (largo * (k + 1)) / n, col = k % 2 ? BLANCO : ROJO;
          const P = (u, v, h) => [m.px + ax * u + m.dx * v - ox, y + 1.02 + h, m.pz + az * u + m.dz * v - oz];
          const q = (a, b, d, e) => { const ini = M.C.length; M.quad(P(...a), P(...b), P(...d), P(...e), col, 0.15, BRAZO, lugar, ax, az, 0); let i = ini; for (const uu of [a, b, d, a, d, e]) { M.C[i + 14] = uu[0]; i += 15; } };
          q([u0, -0.04, -0.05], [u1, -0.04, -0.05], [u1, -0.04, 0.05], [u0, -0.04, 0.05]);
          q([u0, 0.04, -0.05], [u1, 0.04, -0.05], [u1, 0.04, 0.05], [u0, 0.04, 0.05]);
          q([u0, -0.04, 0.05], [u1, -0.04, 0.05], [u1, 0.04, 0.05], [u0, 0.04, 0.05]);
        }
        M.caja(m.px - ax * 0.45 - ox, m.pz - az * 0.45 - oz, Math.atan2(az, ax), 0.28, 0.12, y + 0.85, y + 1.15, NEGRO);
      }
      // poste con la cruz de San Andrés y las dos luces, mirando a quien llega
      M.palo([m.sx - ox, ys - 0.2, m.sz - oz], [m.sx - ox, ys + 3.5, m.sz - oz], 0.06, 0.06, GALV, 5);
      const F = (u, v, d) => [m.sx + m.rx * u - m.dx * d - ox, ys + v, m.sz + m.rz * u - m.dz * d - oz];
      for (const g of [0.55, -0.55]) {
        const co = Math.cos(g), si = Math.sin(g), Q = (a, b, d) => F(a * co - b * si, 3.1 + a * si + b * co, d), d = g > 0 ? 0.075 : 0.085;
        M.quad(Q(-0.65, -0.1, d), Q(0.65, -0.1, d), Q(0.65, 0.1, d), Q(-0.65, 0.1, d), ROJO, 0.25);
        M.quad(Q(-0.62, -0.07, d + 0.006), Q(0.62, -0.07, d + 0.006), Q(0.62, 0.07, d + 0.006), Q(-0.62, 0.07, d + 0.006), BLANCO, 0.35);
      }
      M.quad(F(-0.62, 2.12, 0.07), F(0.62, 2.12, 0.07), F(0.62, 2.52, 0.07), F(-0.62, 2.52, 0.07), NEGRO);
      for (const [u, k] of [[-0.36, 0], [0.36, 1]]) {
        const disco = (r, d, col, clase, a0, a1) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; M.tri(F(u, 2.32, d), F(u + Math.cos(a) * r, 2.32 + Math.sin(a) * r, d), F(u + Math.cos(b) * r, 2.32 + Math.sin(b) * r, d), col, 0, clase, a0, a1); } };
        disco(0.17, 0.08, NEGRO, SOLIDO, 0, 0); disco(0.12, 0.095, [0.16, 0.012, 0.008], LUZ_ROJA, lugar, k);
      }
    }
  }
  _letrero(M, o, ox, oz) {
    const c = Math.cos(o.a), s = Math.sin(o.a), base = o.alto ? this.alto(o.x, o.z) + 1.05 : this.hf.height(o.x, o.z, true), y = base + 2.05, texto = o.n.replace(/^Estaci[oó]n\s+/i, '');
    const w = Math.max(1.2, Math.min(3.2, texto.length * 0.13 + 0.3));
    for (const u of [-w, w]) M.palo([o.x + c * u - ox, base - 0.1, o.z + s * u - oz], [o.x + c * u - ox, y + 0.55, o.z + s * u - oz], 0.05, 0.05, GALV);
    for (const lado of [1, -1]) {
      const P = (u, v) => [o.x + c * u * lado - s * 0.05 * lado - ox, y + v, o.z + s * u * lado + c * 0.05 * lado - oz];
      M.quad(P(-w, 0), P(w, 0), P(w, 0.55), P(-w, 0.55), [0.008, 0.035, 0.16], 0.3);
      const letras = [];
      escribe(letras, texto, 0.3, (u, v) => P(u, v + 0.12).map((q, i) => (i === 0 ? q - s * 0.012 * lado : i === 2 ? q + c * 0.012 * lado : q)), BLANCO, 0.5, w * 1.85);
      for (let i = 0; i < letras.length; i += 10) M.cv([letras[i], letras[i + 1], letras[i + 2]], [letras[i + 3], letras[i + 4], letras[i + 5]], SOLIDO, BLANCO, 0.5);
    }
  }
  _tope(M, o, ox, oz) {
    const y = this.alto(o.x, o.z), c = Math.cos(o.a), s = Math.sin(o.a);
    for (const v of [-TROCHA, TROCHA]) M.caja(o.x - s * v - ox, o.z + c * v - oz, o.a, 0.35, 0.07, y - 0.4, y + 1.0, OXIDO);
    M.caja(o.x - ox, o.z - oz, o.a, 0.1, 1.35, y + 0.75, y + 1.05, ROJO);
  }
}
