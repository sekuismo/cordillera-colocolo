// Barreras de brazo de condominios y estacionamientos: poste con su brazo a rayas y, en algunas, caseta de guardia. Dónde hay una
// es dato de OpenStreetMap (barrier=lift_gate); arriba o abajo y la caseta, lo visto en fotos o sorteo fijo con su proporción
// (tools/calles/barreras.py, data/barreras.bin). El brazo no frena a nadie a pie; la caseta sí. roadside.js llama a barreras().
import * as THREE from 'three';
import { choque } from './cierros.js';

const G = 256, VE = 450; // m: lado de cada malla y hasta dónde se arman
let pide = null, celdas = null;
const lee = () => (pide ||= fetch(new URL('../data/barreras.bin', import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then((b) => {
  const m = new Map(); if (b) {
    const v = new DataView(b), n = v.getUint32(4, true);
    for (let k = 0, p = 8; k < n; k++, p += 13) {
      const a = v.getUint16(p + 8, true) / 65536 * 2 * Math.PI, e = { x: v.getUint32(p, true) / 16, z: v.getUint32(p + 4, true) / 16, tx: Math.cos(a), tz: Math.sin(a), hw: v.getUint8(p + 10) / 20, f: v.getUint8(p + 11), c: v.getInt8(p + 12) / 10 };
      const c = Math.floor(e.x / G) * 65536 + Math.floor(e.z / G); let l = m.get(c); if (!l) m.set(c, (l = [])); l.push(e);
    }
  }
  return (celdas = m);
}).catch((e) => { console.warn('[barreras]', e); return (celdas = new Map()); }));

const CARAS = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], [1, 0, 0]], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, 0, 0]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [0, 0, -1]]];
const BLANCO = [0.72, 0.72, 0.70], ROJO = [0.45, 0.04, 0.03], NARANJA = [0.62, 0.17, 0.02], GRIS = [0.24, 0.25, 0.27], MURO = [0.55, 0.53, 0.48], VIDRIO = [0.04, 0.06, 0.08], TECHO = [0.14, 0.14, 0.15];
const suerte = (e, k) => { let h = Math.imul(Math.round(e.x * 4), 374761393) ^ Math.imul(Math.round(e.z * 4), 668265263) ^ k; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Un punto de la barrera: a metros hacia adentro y r a la derecha (entrando).
const en = (e, a, r) => [e.x + e.tx * a - e.tz * r, e.z + e.tz * a + e.tx * r];
export function arma(lista, hf, x0, z0) {
  const pos = [], nrm = [], col = [];
  // caja: centro (a, r, alto), medidas (a lo largo, a lo ancho, alto) y giro del brazo (sube desde el lado s)
  const caja = (e, y0, a, r, y, la, lr, ly, c, sube = 0, desde = 0, s = 0) => {
    const co = Math.cos(sube), si = Math.sin(sube);
    for (const f of CARAS) for (const k of [0, 1, 2, 0, 2, 3]) {
      let da = f[k][0] * la / 2, dr = r + f[k][1] * 0 + f[k][2] * lr / 2, dy = y + f[k][1] * ly / 2, na = f[4][0], nr = f[4][2], ny = f[4][1];
      if (sube) { const u = (desde - dr) * s, v = dy - BRAZO; dr = desde - s * (u * co - v * si); dy = BRAZO + u * si + v * co; const m = nr * -s; nr = -s * (m * co - ny * si); ny = m * si + ny * co; }
      const [X, Z] = en(e, a + da, dr); pos.push(X - x0, y0 + dy, Z - z0); nrm.push(e.tx * na - e.tz * nr, ny, e.tz * na + e.tx * nr); col.push(c[0], c[1], c[2]);
    }
  };
  const BRAZO = 0.98;
  for (const e of lista) {
    const y0 = hf.height(e.x, e.z, true), abajo = e.f & 1, poste = suerte(e, 3) < 0.6 ? NARANJA : GRIS;
    for (const s of e.f & 2 ? [1, -1] : [e.f & 16 ? -1 : 1]) { // s: lado del poste
      const r = s * (e.hw + 0.22), largo = e.f & 2 ? e.hw - 0.06 : 2 * e.hw - 0.1;
      caja(e, y0, 0, r, 0.54, 0.36, 0.36, 1.12, poste);
      const n = Math.max(3, Math.round(largo / 0.5)), t = largo / n;
      for (let i = 0; i < n; i++) caja(e, y0, 0.22, r - s * (0.05 + t * (i + 0.5)), BRAZO, 0.06, t, 0.11, i % 2 ? ROJO : BLANCO, abajo ? 0 : 1.46, r, s);
    }
    if (e.f & 4) { // caseta de guardia, fuera de la vía
      const r = (e.f & 8 ? -1 : 1) * (e.hw + 1.5), muro = suerte(e, 5) < 0.6 ? MURO : BLANCO;
      caja(e, y0, e.c, r, 0.45, 1.6, 1.6, 1.3, muro); caja(e, y0, e.c, r, 1.55, 1.56, 1.56, 0.9, VIDRIO);
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) caja(e, y0, e.c + a * 0.75, r + b * 0.75, 1.55, 0.1, 0.1, 0.9, muro);
      caja(e, y0, e.c, r, 2.18, 1.6, 1.6, 0.36, muro); caja(e, y0, e.c, r, 2.42, 2.0, 2.0, 0.12, TECHO);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a] of [['position', pos], ['normal', nrm], ['color', col]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  return g;
}
// Las paredes de la caseta, como paños de muro para el choque a pie (cierros.js).
const paredes = (e, out) => {
  const r = (e.f & 8 ? -1 : 1) * (e.hw + 1.5);
  for (const [a, b, largoEnA] of [[0, -0.8, 1], [0, 0.8, 1], [-0.8, 0, 0], [0.8, 0, 0]]) {
    const [X, Z] = en(e, e.c + a, r + b), ux = largoEnA ? e.tx : -e.tz, uz = largoEnA ? e.tz : e.tx;
    out.push(X, 0, Z, Math.atan2(-uz, ux), 1.6, 1.5);
  }
};
export const casetas = () => celdas; // para calle_viva.js: celdas de 256 m → entradas
export function barreras(lado, camera) { // lado: Roadside (relieve, material sólido, grupo y props)
  if (!celdas) { lee(); return; }
  const mallas = (lado.barreras ||= new Map()), cx = camera.position.x, cz = camera.position.z, P = lado.props;
  if (P && !P.chocaCaseta) {
    const choca = P.chocaCierro; P.chocaCaseta = true;
    P.chocaCierro = function (x, z, y) {
      const p = choca.call(this, x, z, y), i = Math.floor(p[0] / G), j = Math.floor(p[1] / G), c = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const e of celdas.get((i + a) * 65536 + j + b) || []) if (e.f & 4 && Math.hypot(e.x - p[0], e.z - p[1]) < 14) paredes(e, c);
      if (c.length) choque(c, p, y, 0.33);
      return p;
    };
  }
  for (const [k, m] of mallas) if (lado.guarda) m.malla.visible = Math.hypot(m.x - cx, m.z - cz) <= VE + 1.5 * G; else if (Math.hypot(m.x - cx, m.z - cz) > VE + 1.5 * G) { lado.group.remove(m.malla); m.malla.geometry.dispose(); mallas.delete(k); }
  for (let i = Math.floor((cx - VE) / G); i <= Math.floor((cx + VE) / G); i++) for (let j = Math.floor((cz - VE) / G); j <= Math.floor((cz + VE) / G); j++) {
    const k = i * 65536 + j, l = celdas.get(k); if (!l || mallas.has(k)) continue;
    const malla = new THREE.Mesh(arma(l, lado.hf, i * G, j * G), lado.mat); malla.position.set(i * G, 0, j * G); lado.group.add(malla);
    mallas.set(k, { malla, x: (i + 0.5) * G, z: (j + 0.5) * G }); return; // una por cuadro
  }
}
