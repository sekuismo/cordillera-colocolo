// El aeropuerto de Santiago, los aeródromos y los helipuertos: pistas, rodajes, losas, terminales, torre, hangares, mangas,
// aviones quietos y uno que despega o aterriza. data/aeropuerto/aero.bin (tools/rieles/arma.mjs, desde OpenStreetMap, ODbL).
// El lugar y el contorno son de OSM; alturas, fachadas, colores, qué avión hay en cada posición y la torre de Santiago son
// supuestos (tools/rieles/INFORME.md). Sin logos ni nombres. ?aeropuerto=0 lo apaga. Dos órdenes de dibujo (via_obra.js).
import * as THREE from 'three';
import { Obra, Molde, PISTA, RODAJE, LOSA, TIERRA, PINTURA, HELI, HORMIGON, SOLIDO, VIDRIO, COCHE } from './via_obra.js';
import { escribe } from './servicentros.js';

const CUADRO = 384, ZONA = 4096;
const ALCANCES = [[380, 1700, 6500], [220, 900, 4000]], TOPES = [[240000, 230000], [110000, 100000]];
const BLANCO = [0.68, 0.69, 0.69], GRIS = [0.19, 0.2, 0.21], METAL = [0.42, 0.44, 0.45], OSCURO = [0.02, 0.022, 0.026], CRISTAL = [0.02, 0.05, 0.07], HORM = [0.34, 0.33, 0.3], AMAR = [0.72, 0.47, 0.01], ROJO = [0.55, 0.03, 0.012], NARANJO = [0.75, 0.16, 0.01];
const COLAS = [[0.008, 0.035, 0.2], [0.45, 0.018, 0.015], [0.012, 0.17, 0.07], [0.13, 0.025, 0.24]]; // azul, rojo, verde, violeta

const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 2), 374761393) ^ Math.imul(Math.round(z * 2), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const aTramo = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - ax - ex * t, z - az - ez * t); };
const pts = (d) => { const p = []; for (let i = 0; i < d.length; i += 2) p.push([d[i] / 10, d[i + 1] / 10]); return p; };

// ---------- aviones ----------
// En coordenadas del avión: x hacia la nariz, y sobre el suelo, z hacia la derecha. tipo: 0 pasillo único, 1 ancho, 2 avioneta.
export function moldeAvion(tipo, color, clase = SOLIDO, a0 = 0, simple = false) {
  const M = new Molde(), cola = COLAS[color % 4];
  const Q = (a, b, c, d, col, luz = 0) => M.quad(a, b, c, d, col, luz, clase, a0);
  // losa de cuatro esquinas en planta [x, z] a la altura y (puede variar por esquina), con grosor g
  const ala = (p, y, g, col) => {
    const A = p.map(([x, z], i) => [x, y[i] + g / 2, z]), B = p.map(([x, z], i) => [x, y[i] - g / 2, z]);
    Q(A[0], A[1], A[2], A[3], col); Q(B[3], B[2], B[1], B[0], col);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Q(A[i], B[i], B[j], A[j], col); }
  };
  if (tipo === 2) { // avioneta de ala alta
    const fus = [[4, 1.25, 0.18], [3.2, 1.3, 0.55], [1, 1.45, 0.68], [-0.8, 1.4, 0.55], [-4, 1.5, 0.12]];
    tubo(M, fus, simple ? 6 : 8, () => BLANCO, clase, a0);
    ala([[1.3, -5.5], [1.3, 5.5], [-0.1, 5.5], [-0.1, -5.5]], [2.25, 2.25, 2.25, 2.25], 0.12, BLANCO);
    ala([[-3.1, -1.8], [-3.1, 1.8], [-4, 1.8], [-4, -1.8]], [1.55, 1.55, 1.55, 1.55], 0.08, BLANCO);
    Q([-2.8, 1.5, 0.04], [-3.7, 2.9, 0.04], [-4.2, 2.9, 0.04], [-4.1, 1.5, 0.04], cola);
    Q([-4.1, 1.5, -0.04], [-4.2, 2.9, -0.04], [-3.7, 2.9, -0.04], [-2.8, 1.5, -0.04], cola);
    if (!simple) {
      Q([2.2, 1.65, 0.68], [0.6, 1.65, 0.69], [0.6, 2.08, 0.5], [1.7, 2.05, 0.45], CRISTAL); Q([1.7, 2.05, -0.45], [0.6, 2.08, -0.5], [0.6, 1.65, -0.69], [2.2, 1.65, -0.68], CRISTAL);
      for (const [x, z] of [[2.9, 0], [0.2, -1.1], [0.2, 1.1]]) { M.palo([x, 1, z * 0.4], [x, 0.3, z], 0.05, 0.05, GRIS); caja(M, x, z, 0.22, 0.09, 0, 0.45, OSCURO, clase, a0); }
      M.palo([4.05, 0.3, 0], [4.05, 2.2, 0], 0.04, 0.04, OSCURO);
      M.palo([0.6, 2.2, 2.6], [0.6, 1.1, 0.6], 0.04, 0.04, BLANCO); M.palo([0.6, 2.2, -2.6], [0.6, 1.1, -0.6], 0.04, 0.04, BLANCO);
      mueve(M, clase, a0);
    }
    return M;
  }
  const k = tipo === 1 ? 1.62 : 1, L = 18.8 * k, r = 1.98 * (tipo === 1 ? 1.45 : 1), yc = tipo === 1 ? 5.2 : 3.6;
  const fus = [[L, yc - r * 0.25, 0.1], [L - r * 0.7, yc - r * 0.12, r * 0.62], [L - r * 2.1, yc, r], [-L + r * 4.4, yc, r], [-L + r * 1.5, yc + r * 0.35, r * 0.55], [-L, yc + r * 0.62, r * 0.14]];
  tubo(M, fus, simple ? 6 : 12, (i, j, n) => (i === 1 && !simple && (j === 1 || j === 2) && n === 12 ? OSCURO : BLANCO), clase, a0);
  if (!simple) for (const s of [-1, 1]) { // ventanillas
    Q([L - r * 3, yc + r * 0.22, s * r * 0.985], [-L + r * 4.8, yc + r * 0.22, s * r * 0.985], [-L + r * 4.8, yc + r * 0.38, s * r * 0.94], [L - r * 3, yc + r * 0.38, s * r * 0.94], OSCURO, 0.7);
  }
  for (const s of [-1, 1]) { // alas en flecha, motores, cola horizontal
    ala([[4.5 * k, s * r * 0.8], [-4.6 * k, s * 17.9 * k], [-6.4 * k, s * 17.9 * k], [-2.4 * k, s * r * 0.8]], [yc - r * 0.55, yc + 0.5 * k, yc + 0.5 * k, yc - r * 0.55], 0.28 * k, METAL);
    ala([[-L + 5.2 * k, s * r * 0.4], [-L + 1.6 * k, s * 6.2 * k], [-L + 0.4 * k, s * 6.2 * k], [-L + 2 * k, s * r * 0.3]], [yc + r * 0.3, yc + r * 0.55, yc + r * 0.55, yc + r * 0.3], 0.14 * k, BLANCO);
    const zm = s * 5.9 * k, rm = 1.05 * k, ym = yc - r * 0.55 - rm * 0.75;
    tubo(M, [[3.7 * k, ym, rm * 0.95], [2.6 * k, ym, rm], [-0.3 * k, ym, rm * 0.6]], simple ? 6 : 10, (i) => (i === 0 ? METAL : BLANCO), clase, a0, zm);
    if (!simple) { // boca del motor
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832; M.tri([3.66 * k, ym, zm], [3.66 * k, ym + Math.sin(a) * rm * 0.82, zm + Math.cos(a) * rm * 0.82], [3.66 * k, ym + Math.sin(b) * rm * 0.82, zm + Math.cos(b) * rm * 0.82], OSCURO, 0, clase, a0); }
      caja(M, 1.4 * k, zm, 1.3 * k, 0.09, ym + rm * 0.7, ym + rm * 1.25, BLANCO, clase, a0);
    }
  }
  // deriva del color de la cola, y la cola del fuselaje del mismo color
  const h = 6.4 * k;
  for (const s of [-1, 1]) Q([-L + 6.4 * k, yc + r * 0.75, s * 0.18], [-L + 2 * k, yc + r + h, s * 0.08], [-L - 0.2 * k, yc + r + h, s * 0.08], [-L + 1.6 * k, yc + r * 0.75, s * 0.18], cola, 0.1);
  Q([-L + 6.4 * k, yc + r * 0.75, -0.18], [-L + 6.4 * k, yc + r * 0.75, 0.18], [-L + 2 * k, yc + r + h, 0.08], [-L + 2 * k, yc + r + h, -0.08], cola);
  // tren de aterrizaje
  for (const [x, z] of [[L - r * 2.4, 0], [-1.2 * k, -3.2 * k], [-1.2 * k, 3.2 * k]]) {
    M.palo([x, yc - r * 0.7, z], [x, 0.45, z], 0.14 * k, 0.11 * k, GRIS);
    if (!simple) for (const d of [-0.28, 0.28]) caja(M, x, z + d * k, 0.45 * k, 0.16 * k, 0, 0.9 * k, OSCURO, clase, a0);
  }
  mueve(M, clase, a0);
  return M;
}
function caja(M, x, z, u, v, y0, y1, col, clase, a0) {
  const P = (p, q, y) => [x + p, y, z + q], E = [[-u, -v], [u, -v], [u, v], [-u, v]];
  for (let i = 0; i < 4; i++) { const [p, q] = E[i], [r, t] = E[(i + 1) % 4]; M.quad(P(p, q, y0), P(r, t, y0), P(r, t, y1), P(p, q, y1), col, 0, clase, a0); }
  M.quad(P(-u, -v, y1), P(u, -v, y1), P(u, v, y1), P(-u, v, y1), col, 0, clase, a0);
}
// palo() no recibe clase: lo que ya está en el molde pasa a la clase del avión
function mueve(M, clase, a0) { if (clase === SOLIDO) return; for (let i = 0; i < M.C.length; i += 15) { M.C[i + 6] = clase; M.C[i + 11] = a0; } }
// tubo a lo largo de x: secciones [x, y del eje, radio]
function tubo(M, sec, n, color, clase, a0, z0 = 0) {
  for (let i = 0; i + 1 < sec.length; i++) {
    const [x0, y0, r0] = sec[i], [x1, y1, r1] = sec[i + 1];
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * 6.2832, b = ((j + 1.5) / n) * 6.2832, P = (x, y, r, t) => [x, y + Math.sin(t) * r, z0 + Math.cos(t) * r];
      M.quad(P(x0, y0, r0, a), P(x1, y1, r1, a), P(x1, y1, r1, b), P(x0, y0, r0, b), color(i, j, n), 0, clase, a0);
    }
  }
}

export class Aeropuerto {
  constructor({ hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; this.env = env; const q = liviano ? 1 : 0; this.R = ALCANCES[q];
    this.obra = new Obra({ nombre: 'aeropuerto', manifest, env: env.uniforms, shadowTex, maxS: TOPES[q][0], maxC: TOPES[q][1], fuente: (x, z) => this._fuente(x, z), arma: (p, lod) => this._arma(p, lod), fijo: () => this._movil(), renueva: 64 });
    this.group = this.obra.group; this.stats = this.obra.stats;
    this.cuadros = new Map(); this.areas = new Map(); this.lineas = new Map(); this.chocan = new Map(); this.datos = null; this.pide = null;
    this.t = 0; this.t0 = null; this.avion = null; this.cajas = [];
    this.indice = fetch(new URL('../data/aeropuerto/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((i) => (this.index = i ? { zonas: new Set(i.zonas), cerca: i.cerca } : { zonas: new Set(), cerca: [] }));
  }
  carga() {
    return (this.pide ||= this.indice.then(async () => {
      const r = await fetch(new URL('../data/aeropuerto/aero.bin', import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      this._suma(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json());
    }).catch((e) => { console.warn('[aeropuerto]', e); this.pide = null; }));
  }
  engancha(zones, props) {
    const poner = zones.onBin;
    zones.onBin = (key, d) => {
      const viva = zones.bins.get(key);
      this.indice.then(() => (this.index.zonas.has(key) ? this.carga() : null)).then(() => { if (zones.bins.get(key) === viva) poner(key, d); });
    };
    (props.vias ||= []).push(this);
  }
  _cuadro(x, z) {
    const i = Math.floor(x / CUADRO), j = Math.floor(z / CUADRO), k = i * 65536 + j;
    let c = this.cuadros.get(k);
    if (!c) this.cuadros.set(k, (c = { ox: (i + 0.5) * CUADRO, oz: (j + 0.5) * CUADRO, cosas: [] }));
    return c;
  }
  _pon(mapa, o, x0, z0, x1, z1) { for (let i = Math.floor(x0 / 64); i <= Math.floor(x1 / 64); i++) for (let j = Math.floor(z0 / 64); j <= Math.floor(z1 / 64); j++) { const k = i * 65536 + j; let l = mapa.get(k); if (!l) mapa.set(k, (l = [])); l.push(o); } }
  _area(p) { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); this._pon(this.areas, p, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); }
  _linea(a, b, m) { this._pon(this.lineas, [a[0], a[1], b[0], b[1], m], Math.min(a[0], b[0]) - m - 4, Math.min(a[1], b[1]) - m - 4, Math.max(a[0], b[0]) + m + 4, Math.max(a[1], b[1]) + m + 4); }
  _choca(ax, az, bx, bz, r, alto) { this._pon(this.chocan, [ax, az, bx, bz, r, alto], Math.min(ax, bx) - r - 1, Math.min(az, bz) - r - 1, Math.max(ax, bx) + r + 1, Math.max(az, bz) + r + 1); }
  _muros(p, alto) { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; this._choca(a[0], a[1], b[0], b[1], 0.15, alto); } }

  _suma(d) {
    this.datos = d;
    const agrega = (x, z, f) => this._cuadro(x, z).cosas.push(f);
    // cintas (pistas y rodajes) en trozos de 40 m, cada uno en su cuadro
    const cinta = (p, w, tipo, L, alto, extra) => {
      let s = 0;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
        this._linea(a, b, w / 2);
        const n = Math.ceil(l / 40);
        for (let k = 0; k < n; k++) {
          const P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const q = P(k / n), r = P((k + 1) / n), m = P((k + 0.5) / n);
          agrega(m[0], m[1], { k: 'cinta', a: q, b: r, s0: s + (l * k) / n, s1: s + (l * (k + 1)) / n, w, tipo, L: L ?? extra, alto, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l, lejos: w > 14 });
        }
        s += l;
      }
    };
    for (const [c, w, tierra, ref] of d.pistas) {
      const p = pts(c), W = w / 10; let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      cinta(p, W, tierra ? TIERRA : PISTA, tierra ? 1 : L, 0.18);
      const m = /^(\d\d)([LRC]?)\/(\d\d)([LRC]?)$/.exec(ref);
      if (m && !tierra && L > 700) {
        for (const [num, letra] of [[m[1], m[2]], [m[3], m[4]]]) {
          const g = (+num * 10 * Math.PI) / 180, dx = Math.sin(g), dz = -Math.cos(g), a = p[0], b = p[p.length - 1];
          const [ini, fin] = (a[0] - b[0]) * dx + (a[1] - b[1]) * dz < 0 ? [a, p[1]] : [b, p[p.length - 2]];
          const l = Math.hypot(fin[0] - ini[0], fin[1] - ini[1]), ux = (fin[0] - ini[0]) / l, uz = (fin[1] - ini[1]) / l;
          agrega(ini[0] + ux * 60, ini[1] + uz * 60, { k: 'numero', x: ini[0], z: ini[1], ux, uz, num, letra, grande: L > 1500 });
        }
      }
    }
    for (const [c, w, tierra] of d.rodajes) { const p = pts(c); cinta(p, w / 10, tierra ? TIERRA : RODAJE, tierra ? 0 : null, 0.155, 0); }
    for (const [c, tierra] of d.losas) {
      const p = pts(c); if (p.length < 3) continue; this._area(p);
      const pila = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []).map((t) => t.map((i) => p[i])), por = new Map();
      for (let v = 0; pila.length && v < 20000; v++) {
        const T = pila.pop(), l = [0, 1, 2].map((i) => Math.hypot(T[(i + 1) % 3][0] - T[i][0], T[(i + 1) % 3][1] - T[i][1])), m = Math.max(...l);
        if (m <= 36) { const c2 = this._cuadro((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3); let o = por.get(c2); if (!o) { por.set(c2, (o = { k: 'losa', T: [], tierra, lejos: true })); c2.cosas.push(o); } o.T.push(T); continue; }
        const i = l.indexOf(m), a = T[i], b = T[(i + 1) % 3], c3 = T[(i + 2) % 3], h = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        pila.push([a, h, c3], [h, b, c3]);
      }
    }
    const centro = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    for (const [c, h] of d.terminales) { const p = pts(c), [x, z] = centro(p); this._area(p); this._muros(p, h); agrega(x, z, { k: 'terminal', p, h, lejos: true }); }
    for (const c of d.hangares) { const p = pts(c), [x, z] = centro(p); this._area(p); this._muros(p, 6); agrega(x, z, { k: 'hangar', p, x, z, lejos: true }); }
    for (const c of d.mangas) {
      const p = pts(c), m = p[Math.floor(p.length / 2)]; agrega(m[0], m[1], { k: 'manga', p });
      const u = p[p.length - 1]; this._choca(u[0], u[1], u[0], u[1], 0.6, 4);
    }
    for (const [x0, z0, g0, tipo, color] of d.aviones) {
      const o = { k: 'avion', x: x0 / 10, z: z0 / 10, g: g0 / 1000, tipo, color, lejos: tipo !== 2 };
      agrega(o.x, o.z, o);
      const h = tipo === 1 ? 28 : tipo === 0 ? 17 : 3.6, co = Math.cos(o.g), si = Math.sin(o.g);
      this._choca(o.x - co * h, o.z - si * h, o.x + co * h, o.z + si * h, tipo === 1 ? 2.9 : tipo === 0 ? 2 : 0.7, 7);
      this._linea([o.x - co * h, o.z - si * h], [o.x + co * h, o.z + si * h], tipo === 2 ? 5 : 3);
    }
    for (const [x, z, r] of d.helipuertos) agrega(x / 10, z / 10, { k: 'heli', x: x / 10, z: z / 10, r: r / 10 });
    for (const [x, z] of d.vientos) { agrega(x / 10, z / 10, { k: 'viento', x: x / 10, z: z / 10 }); this._choca(x / 10, z / 10, x / 10, z / 10, 0.1, 6); }
    for (const [x, z, h] of d.torres) { agrega(x / 10, z / 10, { k: 'torre', x: x / 10, z: z / 10, h, lejos: true }); this._choca(x / 10, z / 10, x / 10, z / 10, h > 30 ? 5 : 2.5, h); }
    // la pista oriente de Santiago, para el avión que se mueve
    const p = d.pistas.find((q) => q[3] === '17L/35R');
    if (p) { const q = pts(p[0]).sort((a, b) => a[1] - b[1]), a = q[0], b = q[q.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.avion = { a, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, L }; }
    this.obra.sucio = true;
    if (this.alLlegar) for (const k of this.index.zonas) { const [i, j] = k.split('_').map(Number); this.alLlegar(i * ZONA, j * ZONA, ZONA); }
  }

  // ---------- qué no puede quedar encima (props.js) ----------
  casa(x, z, rot, L, W) {
    if (!this.datos) return false;
    const co = Math.cos(rot), si = Math.sin(rot);
    const n = Math.max(2, Math.ceil(L / 1.5)), m = Math.max(2, Math.ceil(W / 1.5)); // toda la planta, cada 1,5 m como mucho
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const lx = (i / n - 0.5) * L, lz = (j / m - 0.5) * W;
      if (this.arbol(x + co * lx + si * lz, z - si * lx + co * lz, 2)) return true;
    }
    return false;
  }
  arbol(x, z, m = 3) {
    const k = Math.floor(x / 64) * 65536 + Math.floor(z / 64);
    for (const p of this.areas.get(k) || []) if (dentro(p, x, z)) return true;
    for (const l of this.lineas.get(k) || []) if (aTramo(x, z, l[0], l[1], l[2], l[3]) < l[4] + m) return true;
    return false;
  }
  cierro(x, z, giro, largo) {
    const ax = Math.cos(giro), az = -Math.sin(giro), n = Math.max(1, Math.ceil(largo / 3));
    for (let k = 0; k <= n; k++) { const t = (k / n - 0.5) * largo; if (this.arbol(x + ax * t, z + az * t, 1)) return true; }
    return false;
  }
  piso() { return -Infinity; } // pistas y losas van pegadas al terreno: se camina sobre él
  choca(x, z, y, r = 0.33) {
    const p = this._p || (this._p = [0, 0]); p[0] = x; p[1] = z;
    for (const s of this.chocan.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) || []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], t = Math.max(0, Math.min(1, ((p[0] - s[0]) * ex + (p[1] - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      const dx = p[0] - s[0] - ex * t, dz = p[1] - s[1] - ez * t, d = Math.hypot(dx, dz), lim = r + s[4];
      if (d >= lim || d < 1e-4) continue;
      const g = this.hf.height(s[0] + ex * t, s[1] + ez * t, true);
      if (y > g + s[5] + 0.2 || y < g - 2) continue;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    }
    return p;
  }

  // ---------- cada cuadro ----------
  update(camera, dt = 0) {
    if (!this.index) return;
    const x = camera.position.x, z = camera.position.z;
    if (!this.datos) { if (!this.pide && this.index.cerca.some(([a, b]) => Math.hypot(a - x, b - z) < this.R[2])) this.carga(); return; }
    this._vuela(x, z, dt);
    this.obra.update(camera);
  }
  // Un avión cada tanto: despega o aterriza por la pista 17L/35R. Ciclo de 4 min según la hora del juego.
  _vuela(x, z, dt) {
    const P = this.avion, O = this.obra; if (!P) return;
    this.t += dt; if (this.t0 === null) this.t0 = this.env.hour * 3600;
    const T = this.t0 + this.t, ciclo = Math.floor(T / 240), u = T - ciclo * 240, baja = ciclo % 2;
    let s = null, y = 0, incl = 0;
    if (u < 75) {
      if (!baja) { // parte quieto en la cabecera norte, acelera y sube
        s = 120 + 0.5 * 2.3 * u * u; const v = s - 1900;
        if (v > 0) { y = Math.min(900, v * 0.14 * Math.min(1, v / 250)); incl = Math.min(0.17, v / 2500); }
      } else { // viene bajando desde el norte, toca y frena
        const toca = 40; if (u < toca) { s = 450 - (toca - u) * 75; y = Math.max(0, (450 - s) * 0.052); incl = 0.045; } else { const w = Math.min(32, u - toca); s = 450 + 75 * w - 0.5 * 2.3 * w * w; }
      }
    }
    const k = 0;
    if (s === null || s > 9000 || Math.hypot(P.a[0] + P.ux * s - x, P.a[1] + P.uz * s - z) > 7000) { O.uCoche[k].w = 0; this.cajas = []; return; }
    const px = P.a[0] + P.ux * s, pz = P.a[1] + P.uz * s, g = this.hf.height(P.a[0] + P.ux * Math.max(0, Math.min(P.L, s)), P.a[1] + P.uz * Math.max(0, Math.min(P.L, s)), true);
    O.uCoche[k].set(px - O.ox, g + y + 0.1, pz - O.oz, 1); O.uGiro[k].set(Math.atan2(P.uz, P.ux), incl);
    if (this.color !== (ciclo % 4)) { this.color = ciclo % 4; O.sucio = true; }
  }

  // ---------- piezas ----------
  _fuente(x, z) {
    const [a, b, c] = this.R, out = [];
    for (const p of this.cuadros.values()) {
      const d = Math.max(0, Math.hypot(p.ox - x, p.oz - z) - CUADRO * 0.6);
      if (d < c) out.push({ d, p, lod: d < a ? 0 : d < b ? 1 : 2 });
    }
    return out.sort((p, q) => p.d - q.d);
  }
  *_movil() {
    const M = moldeAvion(0, this.color || 0, COCHE, 0, false);
    return { S: new Float32Array(0), C: Float32Array.from(M.C) };
  }
  *_arma(p, lod) {
    const M = new Molde(), ox = p.ox, oz = p.oz;
    let n = 0;
    for (const o of p.cosas) {
      if (lod === 2 && !o.lejos) continue;
      if (o.k === 'cinta' || o.k === 'losa') yield* this['_' + o.k](M, o, ox, oz, lod); else this['_' + o.k](M, o, ox, oz, lod);
      if (o.k !== 'cinta' || ++n % 4 === 0) yield;
    }
    return M;
  }
  _y(x, z) { return this.hf.height(x, z, true); }
  // Cerca, con vértices cada 12 m como mucho: el terreno tiene relieve fino y con tramos largos asomaba entre medio.
  *_cinta(M, o, ox, oz, lod) {
    const cruz = o.w > 30 ? 4 : o.w > 12 ? 2 : 1, largo = lod ? 1 : Math.max(1, Math.ceil((o.s1 - o.s0) / 12));
    const P = (t, u) => { const x = o.a[0] + (o.b[0] - o.a[0]) * t + o.nx * u, z = o.a[1] + (o.b[1] - o.a[1]) * t + o.nz * u; return [x - ox, this._y(x, z) + o.alto, z - oz, u, o.s0 + (o.s1 - o.s0) * t]; };
    for (let k = 0; k < largo; k++) for (let i = 0; i < cruz; i++) {
      const u0 = o.w * (i / cruz - 0.5), u1 = o.w * ((i + 1) / cruz - 0.5), a = k / largo, b = (k + 1) / largo;
      M.paño(P(a, u0), P(a, u1), P(b, u1), P(b, u0), o.tipo, o.L, o.w);
    }
  }
  *_losa(M, o, ox, oz, lod) {
    const max = lod ? 40 : 12, tipo = o.tierra ? TIERRA : LOSA, alto = new Map();
    const y = (x, z) => { const k = x * 100003 + z; let v = alto.get(k); if (v === undefined) alto.set(k, (v = this._y(x, z) + 0.125)); return v; };
    let n = 0;
    for (const T0 of o.T) {
      const pila = [T0];
      while (pila.length) {
        const T = pila.pop(), l = [0, 1, 2].map((i) => Math.hypot(T[(i + 1) % 3][0] - T[i][0], T[(i + 1) % 3][1] - T[i][1])), m = Math.max(...l);
        if (m <= max) { for (const [x, z] of T) M.sv([x - ox, y(x, z), z - oz], [0, 1, 0], x, z, 0, tipo, 100); if (++n % 40 === 0) yield; continue; }
        const i = l.indexOf(m), a = T[i], b = T[(i + 1) % 3], c = T[(i + 2) % 3], h = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        pila.push([a, h, c], [h, b, c]);
      }
    }
  }
  _numero(M, o, ox, oz, lod) {
    if (lod > 1) return;
    const alto = o.grande ? 14 : 8, rx = -o.uz, rz = o.ux, letras = [];
    const pinta = (t, ade) => escribe(letras, t, alto, (u, v) => { const x = o.x + o.ux * (ade + v) + rx * u, z = o.z + o.uz * (ade + v) + rz * u; return [x, this._y(x, z) + 0.2, z]; }, BLANCO, 0, alto * 1.6);
    pinta(o.num, o.grande ? 66 : 30); if (o.letra) pinta(o.letra, o.grande ? 45 : 17);
    for (let i = 0; i < letras.length; i += 10) M.sv([letras[i] - ox, letras[i + 1], letras[i + 2] - oz], [0, 1, 0], 0, 0, 0, PINTURA);
  }
  _heli(M, o, ox, oz) {
    const P = (u, v) => { const x = o.x + u, z = o.z + v; return [x - ox, this._y(x, z) + 0.19, z - oz, u, v]; }, r = o.r;
    M.paño(P(-r, -r), P(r, -r), P(r, r), P(-r, r), HELI, 0, r);
  }
  _terminal(M, o, ox, oz, lod) {
    let base = -1e9; for (const [x, z] of o.p) base = Math.max(base, this._y(x, z));
    const h = o.h, p = o.p, P = (q, y) => [q[0] - ox, y, q[1] - oz];
    let area = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) area += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    const giro = Math.sign(area) || 1;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
      const g0 = this._y(...a) - 0.3, g1 = this._y(...b) - 0.3, z = base + (h > 8 ? 3.6 : 1.2), t = base + h - 1.4;
      M.quad(P(a, g0), P(b, g1), P(b, z), P(a, z), HORM);
      M.quad(P(a, z), P(b, z), P(b, t), P(a, t), CRISTAL, 0.5, VIDRIO);
      M.quad(P(a, t), P(b, t), P(b, base + h), P(a, base + h), METAL);
      if (lod === 0) {
        const nx = ((b[1] - a[1]) / l) * giro * 0.12, nz = (-(b[0] - a[0]) / l) * giro * 0.12, n = Math.floor(l / 4.5);
        for (let k = 0; k <= n; k++) { const s = n ? k / n : 0, x = a[0] + (b[0] - a[0]) * s + nx, y = a[1] + (b[1] - a[1]) * s + nz; M.palo([x - ox, z, y - oz], [x - ox, t, y - oz], 0.07, 0.07, METAL, 3); }
        for (const v of [z + (t - z) * 0.5]) M.quad(P([a[0] + nx, a[1] + nz], v - 0.15), P([b[0] + nx, b[1] + nz], v - 0.15), P([b[0] + nx, b[1] + nz], v + 0.15), P([a[0] + nx, a[1] + nz], v + 0.15), METAL);
      }
    }
    for (const t of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) M.tri(P(p[t[0]], base + h), P(p[t[1]], base + h), P(p[t[2]], base + h), [0.45, 0.47, 0.48]);
    if (lod === 0) for (let k = 0; k < p.length; k += 3) { // equipos en el techo
      const a = p[k], cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, x = a[0] + (cx - a[0]) * 0.3, z = a[1] + (cz - a[1]) * 0.3;
      if (dentro(p, x, z)) M.caja(x - ox, z - oz, k, 2.2, 1.4, base + h, base + h + 1.3, GRIS);
    }
  }
  _torre(M, o, ox, oz, lod) {
    const x = o.x - ox, z = o.z - oz, y = this._y(o.x, o.z), H = o.h, r = H > 30 ? 4.2 : 2.2, n = lod ? 8 : 12;
    const anillo = (y0, r0, y1, r1, col, clase = SOLIDO) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t, rr, yy) => [x + Math.cos(t) * rr, yy, z + Math.sin(t) * rr]; M.quad(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), col, 0.4, clase); } };
    anillo(y - 0.5, r * 1.15, y + H - 9, r * 0.82, HORM);
    anillo(y + H - 9, r * 0.82, y + H - 6.5, r * 1.6, BLANCO);
    anillo(y + H - 6.5, r * 1.6, y + H - 5.8, r * 1.75, GRIS);
    anillo(y + H - 5.8, r * 1.55, y + H - 2.2, r * 1.85, CRISTAL, VIDRIO);
    anillo(y + H - 2.2, r * 2, y + H - 1.6, r * 1.9, BLANCO);
    anillo(y + H - 1.6, r * 1.9, y + H, 0.05, METAL);
    M.palo([x, y + H, z], [x, y + H + 7, z], 0.14, 0.05, ROJO);
    if (H > 30) M.caja(x, z, 0, 9, 7, y - 0.4, y + 6, [0.5, 0.5, 0.47]);
  }
  _hangar(M, o, ox, oz, lod) {
    const p = o.p; let lm = 0, dx = 1, dz = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > lm) { lm = l; dx = (b[0] - a[0]) / l; dz = (b[1] - a[1]) / l; } }
    const U = p.map(([x, z]) => (x - o.x) * dx + (z - o.z) * dz), V = p.map(([x, z]) => -(x - o.x) * dz + (z - o.z) * dx), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), w = (v1 - v0) / 2, vm = (v0 + v1) / 2;
    const y = this._y(o.x, o.z), muro = Math.max(3.2, Math.min(9, w * 0.5)), flecha = Math.max(1.2, Math.min(5, w * 0.35)), n = lod ? 4 : 10;
    const P = (u, v, h) => [o.x + dx * u - dz * v - ox, y + h, o.z + dz * u + dx * v - oz];
    const tono = [[0.5, 0.52, 0.53], [0.3, 0.33, 0.36], [0.55, 0.54, 0.5], [0.12, 0.2, 0.28]][Math.floor(azar(o.x, o.z, 3) * 4)];
    for (const v of [v0, v1]) M.quad(P(u0, v, -0.3), P(u1, v, -0.3), P(u1, v, muro), P(u0, v, muro), tono);
    const arco = (k) => { const t = (k / n) * 2 - 1; return [vm + t * w, muro + flecha * (1 - t * t)]; };
    for (let k = 0; k < n; k++) {
      const [va, ha] = arco(k), [vb, hb] = arco(k + 1);
      M.quad(P(u0, va, ha), P(u1, va, ha), P(u1, vb, hb), P(u0, vb, hb), [0.46, 0.48, 0.49]);
      for (const u of [u0, u1]) M.quad(P(u, va, muro), P(u, vb, muro), P(u, vb, hb), P(u, va, ha), tono);
    }
    for (const [u, s] of [[u0, -1], [u1, 1]]) {
      M.quad(P(u, v0, -0.3), P(u, v1, -0.3), P(u, v1, muro), P(u, v0, muro), tono);
      if (lod === 0 && s > 0) { const a = w * 0.75; M.quad(P(u + 0.06, vm - a, 0), P(u + 0.06, vm + a, 0), P(u + 0.06, vm + a, muro * 0.92), P(u + 0.06, vm - a, muro * 0.92), GRIS); for (let v = -a; v <= a; v += a / 3) M.quad(P(u + 0.09, vm + v - 0.06, 0), P(u + 0.09, vm + v + 0.06, 0), P(u + 0.09, vm + v + 0.06, muro * 0.92), P(u + 0.09, vm + v - 0.06, muro * 0.92), OSCURO); }
    }
  }
  _manga(M, o, ox, oz, lod) {
    const p = o.p;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue;
      const g = Math.atan2(b[1] - a[1], b[0] - a[0]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, y = this._y(x, z);
      M.caja(x - ox, z - oz, g, l / 2 + 0.6, 1.45, y + 3.4, y + 6, METAL, 0, SOLIDO, 0, true);
      if (lod === 0) for (const s of [-1.47, 1.47]) { const P = (u, h) => [x - ox + Math.cos(g) * u - Math.sin(g) * s, y + h, z - oz + Math.sin(g) * u + Math.cos(g) * s]; M.quad(P(-l / 2, 4.4), P(l / 2, 4.4), P(l / 2, 5.3), P(-l / 2, 5.3), CRISTAL, 0.8, VIDRIO); }
      if (i === p.length - 1) { for (const s of [-1, 1]) M.palo([b[0] - ox - Math.sin(g) * s, y - 0.2, b[1] - oz + Math.cos(g) * s], [b[0] - ox - Math.sin(g) * s, y + 3.4, b[1] - oz + Math.cos(g) * s], 0.18, 0.18, GRIS); M.caja(b[0] - ox, b[1] - oz, g, 0.5, 1.6, y - 0.1, y + 0.7, OSCURO); M.caja(b[0] - ox, b[1] - oz, g, 1.5, 1.8, y + 3.2, y + 6.2, GRIS, 0, SOLIDO, 0, true); }
    }
  }
  _avion(M, o, ox, oz, lod) {
    const m = moldeAvion(o.tipo, o.color, SOLIDO, 0, lod > 0), y = this._y(o.x, o.z) + 0.06, co = Math.cos(o.g), si = Math.sin(o.g), C = m.C;
    for (let i = 0; i < C.length; i += 15) {
      const u = C[i], v = C[i + 2], nx = C[i + 3], nz = C[i + 5];
      C[i] = o.x + u * co - v * si - ox; C[i + 1] += y; C[i + 2] = o.z + u * si + v * co - oz; C[i + 3] = nx * co - nz * si; C[i + 5] = nx * si + nz * co;
      for (let k = 0; k < 15; k++) M.C.push(C[i + k]);
    }
    if (lod || o.tipo === 2) return;
    // carritos, escalera y camión de equipaje junto al avión
    const h = o.tipo === 1 ? 1.6 : 1, pone = (u, v) => [o.x + u * co - v * si, o.z + u * si + v * co];
    const carro = (u, v, g, largo, ancho, alto, col) => { const [x, z] = pone(u, v), yy = this._y(x, z); M.caja(x - ox, z - oz, o.g + g, largo, ancho, yy + 0.35, yy + alto, col, 0, SOLIDO, 0, true); M.caja(x - ox, z - oz, o.g + g, largo * 0.8, ancho * 1.05, yy, yy + 0.4, OSCURO); };
    if (azar(o.x, o.z, 5) < 0.75) { carro(11 * h, 6.5 * h, 0, 2.2, 1.1, 2.1, AMAR); for (let k = 0; k < 3; k++) carro(5 * h - k * 2.8, 8.5 * h, 0, 1.2, 0.9, 1.5, k % 2 ? GRIS : METAL); }
    if (azar(o.x, o.z, 6) < 0.5) carro(9 * h, -6 * h, 1.5708, 2.8, 1.2, 2.6, BLANCO);
    if (azar(o.x, o.z, 7) < 0.6) carro(-8 * h, 9 * h, 0.3, 1.4, 0.8, 1.2, AMAR);
    for (const [u, v] of [[20 * h, 0], [-4 * h, 19 * h], [-4 * h, -19 * h]]) { const [x, z] = pone(u, v), yy = this._y(x, z); M.caja(x - ox, z - oz, 0, 0.14, 0.14, yy, yy + 0.55, NARANJO); }
  }
  _viento(M, o, ox, oz) {
    const x = o.x - ox, z = o.z - oz, y = this._y(o.x, o.z), H = 6;
    M.palo([x, y - 0.2, z], [x, y + H, z], 0.07, 0.05, METAL);
    for (let k = 0; k < 5; k++) M.palo([x + k * 0.55, y + H - 0.15 - k * 0.11, z + k * 0.18], [x + (k + 1) * 0.55, y + H - 0.15 - (k + 1) * 0.11, z + (k + 1) * 0.18], 0.45 - k * 0.055, 0.45 - (k + 1) * 0.055, k % 2 ? BLANCO : NARANJO, 8);
  }
}
