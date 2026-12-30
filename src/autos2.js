// Vehículos con siluetas de hoy: city car, hatchback, sedán, SUV, camioneta, furgones, camión 3/4, taxi, colectivo y micros.
// Sin archivos ni marcas: cada modelo es un perfil lateral (alto, cintura, ancho) que se cruza en anillos de 6 puntos.
// Todos los modelos tienen la misma cantidad de vértices y van guardados en una textura, así que la flota entera (andando y
// estacionada) se dibuja en dos llamadas: la de cerca y la de lejos. ?autos2=0 vuelve a lo anterior.
import { RUTAS_GLSL } from './recorridos.js';
import * as THREE from 'three';

export const AUTOS2 = typeof location === 'undefined' || new URLSearchParams(location.search).get('autos2') !== '0';
const CERCA = 55;                    // m: desde ahí, la versión de pocos triángulos
const NS = 22, NL = 8;               // anillos a lo largo, cerca y lejos
const MAXC = 420, MAXL = 1700;       // vehículos a la vez, cerca y lejos

// ---------- modelos ----------
// z hacia adelante, en metros. top: perfil de arriba de atrás a adelante (a lo más 8 puntos). cint: alto donde parten los vidrios.
// an: medio ancho. lat / par / luneta: tramos con vidrio lateral, parabrisas y vidrio trasero. ejes: z de cada eje.
// clase: 0 auto, 1 con pasarruedas negros (SUV y camioneta), 2 furgón, 3 camión, 4 micro, 5 micro articulada.
const M = {
  city: { top: [[-1.85, 0.93], [-1.79, 1.14], [-1.55, 1.49], [-0.45, 1.56], [0.2, 1.50], [1.05, 1.01], [1.66, 0.85], [1.85, 0.62]], cint: [[-1.85, 0.92], [-1.4, 1.04], [1.05, 0.95], [1.85, 0.62]], an: [[-1.85, 0.70], [-1.55, 0.82], [1.25, 0.83], [1.85, 0.66]], yb: 0.20, R: 0.30, ejes: [1.24, -1.24], lat: [-1.42, 0.92], par: [0.2, 1.05], luneta: [-1.79, -1.55], pilar: -0.18, pilar2: -1.12, faro: 0.66, tras: 0.98, cola: 0, clase: 0 },
  hatch: { top: [[-2.07, 0.92], [-1.98, 1.13], [-1.50, 1.45], [-0.55, 1.51], [0.15, 1.45], [1.13, 0.99], [1.86, 0.82], [2.08, 0.60]], cint: [[-2.07, 0.91], [-1.6, 1.04], [1.13, 0.93], [2.08, 0.60]], an: [[-2.07, 0.74], [-1.7, 0.86], [1.4, 0.87], [2.08, 0.68]], yb: 0.20, R: 0.32, ejes: [1.36, -1.31], lat: [-1.45, 1.0], par: [0.15, 1.13], luneta: [-1.98, -1.50], pilar: -0.22, pilar2: -1.20, faro: 0.66, tras: 0.96, cola: 0, clase: 0 },
  sedan: { top: [[-2.22, 0.96], [-1.72, 1.06], [-1.12, 1.42], [-0.40, 1.48], [0.20, 1.43], [1.18, 0.97], [2.02, 0.79], [2.22, 0.58]], cint: [[-2.22, 0.93], [-1.7, 1.02], [1.18, 0.91], [2.22, 0.58]], an: [[-2.22, 0.73], [-1.85, 0.86], [1.5, 0.87], [2.22, 0.67]], yb: 0.20, R: 0.32, ejes: [1.45, -1.34], lat: [-1.30, 1.02], par: [0.20, 1.18], luneta: [-1.72, -1.12], pilar: -0.18, pilar2: -1.05, faro: 0.64, tras: 0.87, cola: 1, clase: 0 },
  suvc: { top: [[-2.12, 1.05], [-2.07, 1.30], [-1.80, 1.66], [-0.55, 1.71], [0.18, 1.64], [1.06, 1.14], [1.90, 0.98], [2.12, 0.70]], cint: [[-2.12, 1.06], [-1.6, 1.18], [1.06, 1.08], [2.12, 0.70]], an: [[-2.12, 0.78], [-1.8, 0.91], [1.45, 0.91], [2.12, 0.72]], yb: 0.27, R: 0.36, ejes: [1.35, -1.32], lat: [-1.62, 0.92], par: [0.18, 1.06], luneta: [-2.07, -1.80], pilar: -0.20, pilar2: -1.22, faro: 0.79, tras: 1.10, cola: 0, clase: 1 },
  suv: { top: [[-2.34, 1.10], [-2.30, 1.38], [-2.04, 1.75], [-0.60, 1.80], [0.25, 1.72], [1.14, 1.20], [2.12, 1.04], [2.34, 0.72]], cint: [[-2.34, 1.12], [-1.8, 1.24], [1.14, 1.13], [2.34, 0.72]], an: [[-2.34, 0.82], [-2.0, 0.95], [1.6, 0.95], [2.34, 0.76]], yb: 0.28, R: 0.38, ejes: [1.50, -1.44], lat: [-1.88, 1.0], par: [0.25, 1.14], luneta: [-2.30, -2.04], pilar: -0.20, pilar2: -1.33, faro: 0.83, tras: 1.18, cola: 0, clase: 1 },
  camioneta: { top: [[-2.66, 1.17], [-0.90, 1.17], [-0.80, 1.77], [0.42, 1.83], [1.30, 1.27], [2.42, 1.11], [2.66, 0.80]], cint: [[-2.66, 1.14], [-0.9, 1.14], [1.3, 1.20], [2.66, 0.80]], an: [[-2.66, 0.90], [-2.4, 0.94], [2.0, 0.94], [2.66, 0.78]], yb: 0.36, R: 0.40, ejes: [1.74, -1.55], lat: [-0.70, 1.14], par: [0.42, 1.30], luneta: [-0.90, -0.80], caja: [-2.66, -0.90], pilar: 0.12, pilar2: -9, faro: 0.91, tras: 0.94, cola: 0, clase: 1 },
  furgon: { top: [[-2.18, 1.72], [-2.08, 1.87], [-0.20, 1.91], [0.55, 1.83], [1.42, 1.20], [2.00, 1.00], [2.18, 0.64]], cint: [[-2.18, 1.14], [1.42, 1.12], [2.18, 0.64]], an: [[-2.18, 0.82], [-1.9, 0.90], [1.5, 0.90], [2.18, 0.70]], yb: 0.24, R: 0.32, ejes: [1.45, -1.36], lat: [0.0, 1.28], par: [0.55, 1.42], pilar: 0.05, pilar2: -9, faro: 0.74, tras: 1.05, cola: 0, clase: 2 },
  furgonc: { top: [[-2.05, 1.80], [-1.95, 1.94], [0.80, 1.95], [1.15, 1.84], [1.75, 1.17], [1.98, 0.99], [2.05, 0.62]], cint: [[-2.05, 1.12], [1.75, 1.10], [2.05, 0.62]], an: [[-2.05, 0.76], [-1.85, 0.81], [1.6, 0.81], [2.05, 0.68]], yb: 0.27, R: 0.31, ejes: [1.48, -1.20], lat: [0.25, 1.62], par: [1.15, 1.75], pilar: 0.30, pilar2: -9, faro: 0.74, tras: 1.0, cola: 0, clase: 2 },
  camion: { top: [[1.22, 2.20], [1.34, 2.30], [2.46, 2.28], [2.84, 1.45], [2.92, 0.95]], cint: [[1.22, 1.45], [2.84, 1.40], [2.92, 0.95]], an: [[1.22, 1.0], [2.6, 1.02], [2.92, 0.94]], yb: 0.52, R: 0.42, ejes: [2.12, -1.55], lat: [1.62, 2.62], par: [2.46, 2.84], pilar: 1.58, pilar2: -9, faro: 0.86, tras: 0.80, cola: 0, clase: 3,
    cajaA: [-1.10, 1.02, -2.92, 1.10, 3.02, 1.12, 6] },
  micro: { top: [[-6.0, 2.70], [-5.82, 3.05], [5.55, 3.05], [5.88, 2.97], [6.02, 2.70]], cint: [[-6.02, 1.22], [6.02, 1.14]], an: [[-6.02, 1.19], [-5.75, 1.275], [5.7, 1.275], [6.02, 1.19]], yb: 0.30, R: 0.50, ejes: [3.45, -2.90], lat: [-5.0, 5.9], pilar: -9, pilar2: -9, faro: 0.70, tras: 1.15, cola: 2, clase: 4, techo: 0.90, crown: 0.20, cajaA: [-0.95, 3.02, -2.2, 0.95, 3.24, 0.6, 6] },
};
M.microe = { ...M.micro, cajaA: [-1.0, 3.02, -4.6, 1.0, 3.36, 3.4, 6] }; // eléctrica: baterías sobre el techo
M.articulada = { ...M.micro, top: [[-9.0, 2.70], [-8.82, 3.05], [8.55, 3.05], [8.88, 2.97], [9.02, 2.70]], cint: [[-9.02, 1.22], [9.02, 1.14]], an: [[-9.02, 1.19], [-8.75, 1.275], [8.7, 1.275], [9.02, 1.19]], ejes: [6.45, 0.30, -6.3], lat: [-8.0, 8.9], clase: 5, cajaA: [-0.95, 3.02, 2.4, 0.95, 3.24, 5.2, 6] };
M.taxi = { ...M.sedan, cajaA: [-0.24, 1.46, -0.42, 0.24, 1.66, -0.26, 7] };
M.colectivo = { ...M.sedan, cajaA: [-0.50, 1.46, -0.40, 0.50, 1.70, -0.24, 7] };
export const MODELOS = Object.keys(M);
const ID = Object.fromEntries(MODELOS.map((k, i) => [k, i]));
// Medio largo, medio ancho y alto de cada modelo: choques, sombras y distancia entre vehículos.
export const FICHA = MODELOS.map((k) => { const m = M[k], zs = [...m.top.map((p) => p[0]), ...(m.cajaA ? [m.cajaA[2]] : [])]; return { nombre: k, l: (Math.max(...zs) - Math.min(...zs)) / 2, a: Math.max(...m.an.map((p) => p[1])), h: Math.max(...m.top.map((p) => p[1]), m.cajaA ? m.cajaA[4] : 0), micro: m.clase >= 4 }; });

// ---------- qué sale y de qué color ----------
// Parte de cada modelo, de la cuenta de 134 vehículos en 96 fotos al azar (SUV 27 %, sedán 16, hatch 16, furgón 14, camión 11,
// camioneta 8, taxi y colectivo 2). Hay menos camiones estacionados en la calle que andando. SUPUESTO: el reparto dentro de cada tipo.
const MEZCLA = {
  quieto: [['city', 8], ['hatch', 8.5], ['sedan', 18], ['suvc', 16], ['suv', 13], ['camioneta', 9], ['furgon', 10], ['furgonc', 6.5], ['camion', 7]],
  mueve: [['city', 7], ['hatch', 7.5], ['sedan', 15], ['suvc', 14], ['suv', 11.5], ['camioneta', 8], ['furgon', 9], ['furgonc', 6], ['camion', 11], ['taxi', 6], ['colectivo', 1.5]],
  centro: [['city', 8], ['hatch', 9], ['sedan', 18], ['suvc', 16], ['suv', 11], ['camioneta', 6], ['furgon', 9], ['furgonc', 4], ['camion', 5], ['taxi', 13], ['colectivo', 1]],
};
const sortea = (lista, x) => { let s = 0; for (const [, p] of lista) s += p; let v = x * s; for (const [k, p] of lista) if ((v -= p) <= 0) return ID[k]; return ID[lista[0][0]]; };
// Colores: blanco y plata o gris mandan, después negro, rojo y azul.
const AUTO = [['EDEDEA', 34], ['C4C7CA', 16], ['75797E', 14], ['17181B', 12], ['2B2E33', 5], ['99201F', 11], ['24466E', 6], ['8A7F6C', 2]];
const CARGA = [['EDEDEA', 76], ['B9BDC0', 10], ['99201F', 7], ['24466E', 4], ['2B2E33', 3]];
const CAJAS = [['E6E6E2', 66], ['D9A514', 12], ['A3231F', 12], ['2A4E86', 10]];
const de = (l, x) => { let s = 0; for (const [, p] of l) s += p; let v = x * s; for (const [c, p] of l) if ((v -= p) <= 0) return c; return l[0][0]; };
export function elige(donde, x) { return sortea(MEZCLA[donde], x); }
export function eligeMicro(x) { return x < 0.46 ? ID.micro : x < 0.72 ? ID.microe : x < 0.86 ? ID.articulada : ID.micro; }
// [color de la carrocería, color del techo o de la caja]. color: la función de vida.js. x, y: dos sorteos entre 0 y 1.
export function pinta(mod, x, y, color) {
  const k = MODELOS[mod];
  if (k === 'taxi') return [color('141517'), color('F0BC12')];
  if (k === 'colectivo') return [color('17181B'), color('17181B')];
  if (M[k].clase >= 4) { // RED: rojo con blanco; quedan algunas de colores anteriores (turquesa, verde, naranja)
    if (k === 'micro' && x > 0.86) return [color(['1E9AA6', '3F8F4A', 'D8701F'][Math.floor(y * 3) % 3]), color('E8E8E4')];
    return [color('C4161C'), color('EDEDEA')];
  }
  if (k === 'camion') return [color(de(CARGA, x)), color(de(CAJAS, y))];
  const c = color(de(M[k].clase === 2 ? CARGA : AUTO, x)); return [c, c];
}

// ---------- geometría ----------
// Materiales: 0 pintura, 1 vidrio, 2 pintura del techo, 3 banda de rodado, 4 plástico negro, 5 cara de la rueda, 6 caja de carga,
// 7 letrero de taxi, 8 pick-up abierto, 9 chasis.
const lin = (l, z) => { if (z <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (z <= l[i][0]) return l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * (z - l[i - 1][0])) / (l[i][0] - l[i - 1][0]); return l[l.length - 1][1]; };
const lerp = (a, b, t) => a + (b - a) * t, tope = (v) => Math.max(0, Math.min(1, v));
function arma(m, cerca) {
  const F = []; // caras de cuatro vértices: { p, uv, mat, g (grupo de suavizado), fuera (punto desde el que se mira hacia afuera) }
  const cara = (p, mat, g, dentro, uv) => F.push({ p, mat, g, dentro, uv: uv || [[0, 0], [0, 0], [0, 0], [0, 0]] });
  const z0 = m.top[0][0], z1 = m.top[m.top.length - 1][0], N = cerca ? NS : NL, Ra = m.R + 0.07;
  let zs = m.top.map((p) => p[0]);
  if (cerca) { zs.push(...(m.lat || [])); for (const e of m.ejes) for (const k of [-1, -0.7, 0, 0.7, 1]) zs.push(e + Ra * k); }
  zs = zs.filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 0.015);
  while (zs.length > N) { let k = 1, d = 1e9; for (let i = 1; i + 1 < zs.length; i++) { const e = zs[i + 1] - zs[i - 1]; if (e < d && !m.top.some((p) => Math.abs(p[0] - zs[i]) < 0.02)) { d = e; k = i; } } zs.splice(k, 1); }
  while (zs.length < N) zs.push(zs[zs.length - 1]);
  const bus = m.clase >= 4, techo = m.techo || 0.74, crown = m.crown || 0.07;
  const anillo = (z) => {
    const top = lin(m.top, z), cint = Math.min(lin(m.cint, z), top - 0.035), w = lin(m.an, z);
    let yb = m.yb + 0.10 * tope((Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + 0.25) / 0.25); // las puntas suben un poco
    if (cerca) for (const e of m.ejes) { const d = Math.abs(z - e); if (d < Ra - 0.001) yb = Math.max(yb, Math.min(m.R + Math.sqrt(Ra * Ra - d * d), cint - 0.08)); else if (d <= Ra + 0.001) yb = Math.max(yb, m.R); }
    const ym = Math.min(Math.max(yb + 0.14, yb + (cint - yb) * 0.55), cint - 0.02), y1 = Math.min(yb + (m.clase === 1 ? 0.13 : 0.07), ym - 0.02);
    const g = tope((top - cint - 0.06) / 0.35), wr = lerp(w * 0.82, w * techo, g), y4 = Math.max(cint + 0.01, top - lerp(0.02, crown, g));
    return [[w * 0.90, yb], [w * 0.975, y1], [w, ym], [w * 0.955, cint], [wr, y4], [0, top]];
  };
  const R = zs.map(anillo), entre = (t, z) => t && z > t[0] && z < t[1];
  const segs = cerca ? [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] : [[0, 3], [3, 4], [4, 5]];
  for (let j = 0; j + 1 < N; j++) {
    const zm = (zs[j] + zs[j + 1]) / 2, A = R[j], B = R[j + 1], alto = lin(m.top, zm) - lin(m.cint, zm);
    for (const [a, b] of segs) {
      let mat = a === 0 && cerca && !bus && (m.clase === 1 || !m.ejes.some((e) => Math.abs(zm - e) < Ra)) ? 4 : 0; // en los autos el pasarruedas va pintado
      if (a === 3) mat = entre(m.lat, zm) && alto > 0.1 ? 1 : 0;
      if (a === 4) mat = entre(m.par, zm) || entre(m.luneta, zm) ? 1 : entre(m.caja, zm) ? 8 : alto > 0.25 ? 2 : 0;
      for (const s of [1, -1]) cara([[s * A[a][0], A[a][1], zs[j]], [s * A[b][0], A[b][1], zs[j]], [s * B[b][0], B[b][1], zs[j + 1]], [s * B[a][0], B[a][1], zs[j + 1]]], mat, 1, [0, (A[0][1] + A[5][1]) / 2, zm], [[0, 0], [1, 0], [1, 0], [0, 0]]);
    }
  }
  for (const [j, s] of [[0, -1], [N - 1, 1]]) for (const [a, b] of segs) { // tapas: adelante y atrás
    const A = R[j], z = zs[j], mat = bus && a === 3 ? 1 : a === 0 && cerca && !bus ? 4 : 0;
    cara([[A[a][0], A[a][1], z], [A[b][0], A[b][1], z], [-A[b][0], A[b][1], z], [-A[a][0], A[a][1], z]], mat, 1, [0, (A[a][1] + A[b][1]) / 2, z - s], [[0, 0], [1, 0], [1, 0], [0, 0]]);
  }
  // Ruedas: seis puestos (los autos dejan dos vacíos).
  const K = cerca ? 10 : 6, ancho = bus ? 0.30 : m.clase === 3 ? 0.28 : 0.21;
  for (let e = 0; e < 3; e++) for (const s of [1, -1]) {
    const hay = e < m.ejes.length, z = hay ? m.ejes[e] : 0, r = hay ? m.R : 0, xf = hay ? lin(m.an, Math.max(z0, Math.min(z1, z))) + 0.008 : 0, xd = xf - (hay ? ancho : 0);
    const P = (k, x) => { const t = (k / K) * 6.283185; return [s * x, r + Math.sin(t) * r, z + Math.cos(t) * r]; };
    if (cerca) for (let k = 0; k < K; k++) cara([P(k, xf), P(k, xd), P(k + 1, xd), P(k + 1, xf)], 3, 2 + e * 2 + (s > 0 ? 1 : 0), [s * (xf - ancho / 2), r, z]);
    for (let k = 1; k + 2 < K; k += 2) { const q = [0, k, k + 1, k + 2], uv = q.map((i) => { const t = (i / K) * 6.283185; return [Math.cos(t) * s, Math.sin(t)]; }); cara(q.map((i) => P(i, xf)), 5, 0, [0, r, z], uv); }
  }
  const bloque = (c, abajo) => { // c: [x0, y0, z0, x1, y1, z1, material] o null
    const [x0, y0, a, x1, y1, b, mat] = c || [0, 0, 0, 0, 0, 0, 0], o = [(x0 + x1) / 2, (y0 + y1) / 2, (a + b) / 2];
    const v = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? b : a];
    const L = [[v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)], [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)], [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)], [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)], [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)]];
    if (abajo) L.push([v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)]);
    for (const q of L) cara(q, mat, 0, o);
  };
  bloque(m.cajaA, cerca);
  const e = m.ejes;
  // Chasis: el del camión, o el hueco oscuro entre las ruedas (para que no se vea a través del pasarruedas).
  bloque(m.clase === 3 ? [-0.92, 0.55, -2.92, 0.92, 1.02, 1.22, 9] : [-(lin(m.an, 0) - 0.26), Math.max(0.16, m.yb - 0.05), e[e.length - 1] - Ra, lin(m.an, 0) - 0.26, m.R + Ra - 0.06, e[0] + Ra, 9], false);
  if (cerca) { // espejos
    const zc = m.par ? m.par[1] - 0.16 : z1 - 0.12, y = lin(m.cint, zc) + (bus ? 1.0 : 0.02), w = lin(m.an, zc), g = bus || m.clase === 3 ? 1.6 : 1;
    for (const s of [1, -1]) { const x0 = s * (w * 0.78), x1 = s * (w + 0.17 * g); bloque([Math.min(x0, x1), y, zc - 0.07, Math.max(x0, x1), y + 0.13 * g, zc + 0.05, m.clase === 0 || m.clase === 1 ? 0 : 4], false); }
  }
  // Normales: suaves dentro de la carrocería mientras el quiebre sea chico.
  const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cruz = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const punto = new Map(), clave = (f, p) => f.g + ':' + p.map((v) => Math.round(v * 500)).join(',');
  for (const f of F) {
    let n = cruz(resta(f.p[2], f.p[0]), resta(f.p[3], f.p[1])); // diagonales: sirve aunque dos vértices coincidan
    const c = [0, 1, 2].map((i) => (f.p[0][i] + f.p[1][i] + f.p[2][i] + f.p[3][i]) / 4 - f.dentro[i]);
    if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0) { n = n.map((v) => -v); f.p = [f.p[0], f.p[3], f.p[2], f.p[1]]; f.uv = [f.uv[0], f.uv[3], f.uv[2], f.uv[1]]; }
    f.n = n; const l = Math.hypot(...n); f.u = l > 1e-9 ? n.map((v) => v / l) : [0, 1, 0];
    if (f.g && l > 1e-9) for (const p of new Set(f.p.map((p) => clave(f, p)))) { if (!punto.has(p)) punto.set(p, []); punto.get(p).push(f); }
  }
  const P = [], Nn = [], U = [];
  for (const f of F) for (let i = 0; i < 4; i++) {
    let n = f.u;
    if (f.g) { const s = [0, 0, 0]; for (const o of punto.get(clave(f, f.p[i])) || []) if (o.u[0] * f.u[0] + o.u[1] * f.u[1] + o.u[2] * f.u[2] > 0.72) for (let k = 0; k < 3; k++) s[k] += o.n[k]; const l = Math.hypot(...s); if (l > 1e-9) n = s.map((v) => v / l); }
    P.push(...f.p[i], f.mat); Nn.push(...n, f.uv[i][0]); U.push(f.uv[i][1], 0, 0, 0);
  }
  return { P, N: Nn, U, caras: F.length };
}

// Una textura con todos los modelos: tres filas por modelo (posición y material, normal y u, v), y al final sus medidas.
function mallas(cerca) {
  const L = MODELOS.map((k) => arma(M[k], cerca)), nv = L[0].P.length / 4, W = nv + 4;
  if (L.some((q) => q.P.length / 4 !== nv)) throw new Error('autos2: modelos con distinta cantidad de vértices: ' + L.map((q) => q.caras));
  const D = new Float32Array(W * 3 * MODELOS.length * 4);
  MODELOS.forEach((k, i) => {
    const m = M[k], q = L[i]; D.set(q.P, i * 3 * W * 4); D.set(q.N, (i * 3 + 1) * W * 4); D.set(q.U, (i * 3 + 2) * W * 4);
    D.set([FICHA[i].l, -FICHA[i].l, m.faro, m.tras, FICHA[i].a, m.cola, m.pilar, m.pilar2, m.clase, m.R, m.ejes[0], m.ejes[m.ejes.length - 1], m.cajaA ? m.cajaA[1] : 0, m.yb, FICHA[i].h, m.ejes.length > 2 ? m.ejes[1] : -99], (i * 3 * W + nv) * 4);
  });
  const tex = new THREE.DataTexture(D, W, 3 * MODELOS.length, THREE.RGBAFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const g = new THREE.InstancedBufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3));
  for (let o = 0; o < nv; o += 4) idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  g.setIndex(idx);
  return { g, tex, nv, triangulos: nv / 2 };
}

const vert = (comun) => /* glsl */ `
${comun}
uniform highp sampler2D uMod;
uniform int uNV;
attribute vec4 iP; // centro relativo a la cámara (en el suelo) y rumbo
attribute vec4 iV; // inclinación, presencia, sol, freno (-1: estacionado, luces apagadas)
attribute vec4 iC; // color, color del techo, escala de largo, escala de alto
attribute vec2 iM; // modelo y metros andados
varying float vRuta; varying vec3 vRel, vN, vL, vNL, vA, vB; varying vec2 vUv; varying vec4 vE, vP0, vP1, vP2, vP3; varying float vM, vZ, vGiro;
void main() {
  int f = int(mod(iM.x + 0.5, 64.0)) * 3; vRuta = floor((iM.x + 0.5) / 64.0); // sobre 64, la casilla de su letrero (recorridos.js)
  vec4 a = texelFetch(uMod, ivec2(gl_VertexID, f), 0), b = texelFetch(uMod, ivec2(gl_VertexID, f + 1), 0);
  vec3 p = a.xyz, n = b.xyz; vM = a.w; vL = p; vNL = n; vUv = vec2(b.w, texelFetch(uMod, ivec2(gl_VertexID, f + 2), 0).x);
  vP0 = texelFetch(uMod, ivec2(uNV, f), 0); vP1 = texelFetch(uMod, ivec2(uNV + 1, f), 0); vP2 = texelFetch(uMod, ivec2(uNV + 2, f), 0); vP3 = texelFetch(uMod, ivec2(uNV + 3, f), 0);
  vGiro = mod(iM.y / max(0.1, vP2.y), 6.2831853);
  if (vM != 3.0 && vM != 5.0) p.y *= iC.w; p.z *= iC.z;
  float cp = cos(iV.x), sp = sin(iV.x), co = cos(iP.w), si = sin(iP.w);
  p = vec3(p.x, cp * p.y + sp * p.z, cp * p.z - sp * p.y); n = vec3(n.x, cp * n.y + sp * n.z, cp * n.z - sp * n.y);
  vRel = iP.xyz + vec3(co * p.x + si * p.z, p.y, co * p.z - si * p.x); vN = vec3(co * n.x + si * n.z, n.y, co * n.z - si * n.x);
  vA = tinta(iC.x); vB = tinta(iC.y); vE = iV;
  if (iV.w < -1.5 && (vM == 3.0 || vM == 5.0)) vRel = iP.xyz; // sin ruedas: los de la desarmaduría (estacionamientos.js)
  gl_Position = iV.y <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : hondo(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0), 0.997); vZ = 1.0 + gl_Position.w * 0.997; gl_Position.z = 0.0;
}`;

const frag = (atmos, luz, trama) => /* glsl */ `
${atmos}
${luz}
${trama}
uniform float uNoche, uLogF;
${RUTAS_GLSL}
varying float vRuta; varying vec3 vRel, vN, vL, vNL, vA, vB; varying vec2 vUv; varying vec4 vE, vP0, vP1, vP2, vP3; varying float vM, vZ, vGiro;
float en(float x, float a, float b) { float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  trama(vE.y);
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5;
  float d = length(vRel), y = vL.y, z = vL.z, ax = abs(vL.x), vidrio = 0.0, brillo = 1.0;
  vec3 N = normalize(vN), V = vRel / d, col = vA, luz = vec3(0.0);
  float zf = vP0.x, zr = vP0.y, faro = vP0.z, tras = vP0.w, w = vP1.x, cola = vP1.y, clase = floor(vP2.x + 0.5), R = vP2.y;
  float enc = step(0.0, vE.w), freno = max(vE.w, 0.0), noche = uNoche * enc; // los estacionados no llevan luces prendidas
  float lado = step(0.6, abs(vNL.x)), m = floor(vM + 0.5);
  const vec3 NEGRO = vec3(0.011, 0.011, 0.013), VIDRIO = vec3(0.016, 0.022, 0.028), PLATA = vec3(0.34, 0.35, 0.36);
  if (m == 2.0) col = vB;
  if (m == 1.0) {
    col = VIDRIO; vidrio = 1.0; float marco = 0.0;
    if (lado > 0.5 || abs(vNL.x) > 0.35) { // ventanas del costado: pilares y riel del techo
      marco = max(step(abs(z - vP1.z), 0.045), 1.0 - en(vUv.x, 0.07, 9.0));
      if (clase < 3.5) { if (vUv.x > 0.87) { col = vA; vidrio = 0.0; } if (abs(z - vP1.w) < 0.07) { col = vA; vidrio = 0.0; } }
      else marco = max(marco, step(abs(fract(z / 1.38) - 0.5), 0.035));
    } else if (clase < 3.5) marco = step(vUv.x, 0.09);
    if (clase == 1.0 && zf > 2.5 && vNL.z < -0.5 && (y < 1.32 || ax > w - 0.30)) { col = vA; vidrio = 0.0; marco = 0.0; } // ventana chica tras la cabina doble
    if (marco > 0.5) { col = NEGRO; vidrio = 0.25; }
  }
  if (m == 4.0) { col = vec3(0.020, 0.021, 0.022); brillo = 0.3; }
  if (m == 9.0) { col = NEGRO; brillo = 0.2; }
  if (m == 8.0) { col = vec3(0.016); brillo = 0.2; if (ax > w - 0.17 || z < zr + 0.12) col = vA; } // el pick-up abierto
  if (m == 6.0) { col = vB; brillo = 0.5; if (abs(vNL.z) > 0.6 && z < 0.0) col *= 1.0 - 0.6 * en(ax, -1.0, 0.012) - 0.35 * en(ax, w - 0.09, w); else col *= 1.0 - 0.25 * step(abs(fract(z / 0.9) - 0.5), 0.02); }
  if (m == 7.0) { float t = en(y, vP3.x + 0.04, vP3.x + 0.18); col = mix(vec3(0.02), vec3(0.55, 0.50, 0.24), t); luz += vec3(1.0, 0.82, 0.35) * t * noche * 0.8; brillo = 0.3; }
  if (m < 0.5 || m == 2.0 || m == 1.0 || m == 4.0) {
    float esRed = step(0.25, vA.r) * step(vA.g, 0.08);
    if (clase > 3.5) { // micro: faldón claro, franja negra de ventanas, puertas, letrero de recorrido y luces
      if (m != 1.0) {
        col = y < 0.88 ? vB : vA; if (m == 2.0) col = vA;
        if (vNL.y > 0.8) col = vB * 0.8;
      }
      if (vL.x < 0.0 && lado > 0.5) { // puertas, por el lado de la vereda
        float p = max(en(z, zf - 1.75, zf - 0.45), en(z, -0.55, 0.75)); if (clase > 4.5) p = max(p, en(z, -5.0, -3.7));
        p *= en(y, 0.36, 2.55); float junta = max(en(abs(z - (zf - 1.1)), -1.0, 0.025), en(abs(z - 0.1), -1.0, 0.025));
        col = mix(col, VIDRIO, p); vidrio = mix(vidrio, 1.0 - junta, p); col = mix(col, NEGRO, p * junta);
      }
      float arco = step(min(min(length(vec2(z - vP2.z, y - R)), length(vec2(z - vP2.w, y - R))), length(vec2(z - vP3.w, y - R))), R + 0.11) * lado;
      col = mix(col, NEGRO, arco); vidrio *= 1.0 - arco;
      if (clase > 4.5 && z > -2.55 && z < -1.35) { col = vec3(0.028) * (0.55 + 0.9 * step(0.5, fract(z / 0.13))); vidrio = 0.0; brillo = 0.2; } // fuelle
      if (vNL.z > 0.5) {
        float pant = en(y, 2.44, 2.74) * en(ax, -1.0, 0.88);
        col = mix(col, NEGRO, max(pant, en(y, 1.14, 2.80) * en(ax, -1.0, w - 0.09)));
        float punto = 0.35 + 0.65 * step(0.42, fract(sin(floor(vL.x * 10.0) * 12.9 + floor(y * 15.0) * 78.2) * 437.5));
        if (vRuta > 0.5) { // número y destino en ámbar; de cerca se notan los puntos
          float fino = 1.0 - smoothstep(6.0, 16.0, d), pto = mix(1.0, 0.45 + 0.75 * step(length(fract(vec2(vL.x, y) * 62.0) - 0.5), 0.42), fino);
          luz += vec3(1.0, 0.40, 0.02) * letrero(vRuta, (vL.x + 0.86) / 1.72, (y - 2.45) / 0.28) * pant * pto * 0.95;
        } else luz += vec3(0.85, 0.36, 0.02) * pant * en(ax, -1.0, 0.80) * en(y, 2.50, 2.68) * punto * 0.75;
        vidrio *= 1.0 - pant;
        if (esRed > 0.5) col = mix(col, vec3(0.80), letrero(0.0, (vL.x + 0.93) / 0.42 * 0.24, (y - 0.90) / 0.22) * en(vL.x, -0.93, -0.51) * en(y, 0.90, 1.12)); // bajo el parabrisas
        col = mix(col, NEGRO, en(y, faro - 0.07, faro + 0.19) * en(ax, w - 0.50, w - 0.07));
        float f = en(y, faro - 0.01, faro + 0.13) * en(ax, w - 0.43, w - 0.13); col = mix(col, vec3(0.45), f); luz += vec3(1.0, 0.92, 0.75) * f * (0.12 + 1.6 * noche);
        col = mix(col, vec3(0.50), en(ax, -1.0, 0.20) * en(y, 0.50, 0.63));
      }
      if (vNL.z < -0.5) {
        col = mix(col, NEGRO, en(y, 1.85, 2.75) * en(ax, -1.0, w - 0.14));
        float f = en(y, tras - 0.25, tras + 0.30) * en(ax, w - 0.24, w - 0.08); col = mix(col, vec3(0.20, 0.008, 0.006), f); luz += vec3(0.9, 0.03, 0.02) * f * (0.6 * freno + 0.5 * noche);
        col = mix(col, vec3(0.50), en(ax, -1.0, 0.20) * en(y, 0.92, 1.05));
        col = mix(col, NEGRO, en(y, 0.45, 0.85) * en(ax, 0.55, 0.95) * step(0.4, fract(y * 12.0)));
      }
      if (esRed > 0.5 && lado > 0.5) { // el nombre sobre la primera ventana, por los dos costados
        float u = vL.x > 0.0 ? (zf - 0.75 - z) / 1.45 : (z - zf + 3.55) / 1.45, t = letrero(0.0, u * 0.60, (y - 2.38) / 0.30) * en(u, 0.0, 1.0) * en(y, 2.38, 2.68);
        col = mix(col, vec3(0.75), t); vidrio *= 1.0 - t;
      }
      luz += vec3(1.0, 0.86, 0.62) * vidrio * noche * (0.016 + 0.05 * smoothstep(1.2, 2.7, y)) * lado; // luz interior
    } else {
      if (m != 1.0 && lado > 0.5) { // puertas: juntas y manillas
        float alto = en(y, vP3.y + 0.13, tras + 0.30), j = max(max(step(abs(z - vP1.z), 0.011), step(abs(z - vP1.z - 1.05), 0.011)), step(abs(z - vP1.z + 0.95), 0.011) * step(clase, 1.5));
        if (clase < 2.5) { col *= 1.0 - 0.55 * j * alto * (1.0 - smoothstep(25.0, 45.0, d)); float man = step(abs(z - vP1.z - 0.16), 0.075) * en(y, faro + 0.18, faro + 0.215); col *= 1.0 - 0.5 * man; }
      }
      if (clase == 1.0 || clase == 3.0) { float a = min(length(vec2(z - vP2.z, y - R)), length(vec2(z - vP2.w, y - R))); float f = step(a, R + 0.15) * step(0.35, abs(vNL.x)) * step(y, R * 2.4); col = mix(col, vec3(0.020), f); brillo *= 1.0 - 0.7 * f; vidrio *= 1.0 - f; }
      if (m != 1.0) {
        float hz = z - zf, tz = z - zr;
        if (hz > -0.34) { // adelante: focos rasgados, parrilla, toma baja y patente
          float yc = faro + (ax / w - 0.72) * 0.11;
          float f = en(ax, w * 0.48, w * 1.2) * en(y, yc - 0.055, yc + 0.065) * step(-0.30, hz);
          col = mix(col, vec3(0.42, 0.44, 0.47), f); vidrio = max(vidrio, f * 0.6); luz += vec3(1.0, 0.93, 0.78) * f * (0.04 + 1.7 * noche);
          if (vNL.z > 0.3) {
            float g = en(ax, -1.0, w * 0.46) * en(y, faro - 0.09, faro + 0.035); col = mix(col, NEGRO * (1.0 + 2.0 * step(0.6, fract(y * 28.0))), g);
            float b = en(ax, -1.0, w * 0.52) * en(y, vP3.y + 0.07, faro - 0.23); col = mix(col, NEGRO, b); brillo *= 1.0 - 0.7 * max(g, b);
            float pl = en(ax, -1.0, 0.19) * en(y, faro - 0.21, faro - 0.09); col = mix(col, vec3(0.55), pl);
          }
        }
        if (tz < 0.34) { // atrás: verticales que doblan la esquina, u horizontales en el sedán
          float pk = step(0.5, clase) * step(clase, 1.5) * step(2.5, zf); // la camioneta
          float f = cola < 0.5 ? en(ax, w * (0.70 + 0.13 * pk), w * 1.2) * en(y, tras - 0.17, tras + 0.19) * step(tz, 0.22) : en(ax, w * 0.42, w * 1.2) * en(y, tras - 0.055, tras + 0.075) * step(tz, 0.24);
          col = mix(col, vec3(0.23, 0.008, 0.008), f); vidrio = max(vidrio, f * 0.35); luz += vec3(0.95, 0.03, 0.02) * f * (0.75 * freno + 0.55 * noche);
          if (vNL.z < -0.3) {
            col = mix(col, vec3(0.55), en(ax, -1.0, 0.19) * en(y, tras - 0.27, tras - 0.14));
            float b = en(y, vP3.y, tras - (clase < 0.5 ? 0.50 : 0.38)); col = mix(col, vec3(0.022), b * step(clase, 1.5)); brillo *= 1.0 - 0.6 * b;
            if (clase == 2.0) col = mix(col, NEGRO, en(ax, -1.0, 0.009) * en(y, vP3.y + 0.2, tras + 0.7));
            if (pk > 0.5) { // portalón y parachoques
              float corte = max(en(abs(ax - w * 0.78), -1.0, 0.009) * en(y, tras - 0.22, tras + 0.20), en(y, tras - 0.235, tras - 0.215) * en(ax, -1.0, w * 0.78));
              col *= 1.0 - 0.75 * corte; col = mix(col, NEGRO, en(y, tras + 0.04, tras + 0.085) * en(ax, -1.0, 0.12));
              col = mix(col, PLATA * 0.7, en(y, vP3.y + 0.04, vP3.y + 0.20) * en(ax, -1.0, w * 0.86));
            }
          }
        }
      }
    }
  }
  if (m == 9.0 && vNL.z < -0.5) { float f = en(ax, 0.55, 0.85) * en(y, tras - 0.10, tras + 0.04); col = mix(col, vec3(0.23, 0.008, 0.008), f); luz += vec3(0.9, 0.03, 0.02) * f * (0.7 * freno + 0.5 * noche); col = mix(col, vec3(0.55), en(ax, -1.0, 0.19) * en(y, tras - 0.16, tras - 0.03)); }
  if (m == 3.0) { col = vec3(0.013); brillo = 0.2; }
  if (m == 5.0) { // neumático, llanta clara y rayos que giran
    float r = length(vUv), a = atan(vUv.y, vUv.x) + vGiro, fino = 1.0 - smoothstep(18.0, 40.0, d);
    col = vec3(0.013); brillo = 0.2;
    float llanta = 1.0 - smoothstep(0.62, 0.66, r);
    float hueco = en(r, 0.20, 0.55) * step(0.55, fract(a * 0.79577)) * fino;
    vec3 metal = clase > 2.5 ? vec3(0.22) : PLATA;
    col = mix(col, mix(mix(metal, metal * 0.62, 1.0 - fino), vec3(0.035), hueco), llanta); vidrio = llanta * (1.0 - hueco) * 0.3;
    col = mix(col, vec3(0.06), 1.0 - smoothstep(0.10, 0.14, r));
  }
  vec3 c = alumbra(col, N, vE.z * sombraDe(vRel + N * 0.2)) + vec3(1.0, 0.70, 0.38) * col * uNoche * 0.35;
  float fr = pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 4.0); vec3 Rf = reflect(V, N);
  vec3 cielo = mix(uAmbient * 0.22, skyColor(Rf), smoothstep(-0.05, 0.35, Rf.y)) * (0.35 + 0.65 * vE.z);
  c += cielo * (vidrio * (0.11 + 0.6 * fr) + (1.0 - vidrio) * brillo * (0.030 + 0.24 * fr)) + luz;
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// La flota: la llenan el tránsito y los estacionados en cada cuadro.
export class Flota {
  constructor({ env, uNoche, Tanda, comun, atmos, luz, trama, recorridos = null }) {
    this.recorridos = recorridos; const uRutas = { value: recorridos && recorridos.tex };
    const campos = [['iP', 4], ['iV', 4], ['iC', 4], ['iM', 2]], v = vert(comun), f = frag(atmos, luz, trama);
    const hace = (cerca, max) => { const q = mallas(cerca); return new Tanda(q.g, new THREE.ShaderMaterial({ uniforms: { ...env, uNoche, uRutas, uMod: { value: q.tex }, uNV: { value: q.nv } }, vertexShader: v, fragmentShader: f }), max, campos); };
    this.cerca = hace(true, MAXC); this.lejos = hace(false, MAXL); this.tandas = [this.cerca, this.lejos];
    this.meshes = this.tandas.map((t) => t.mesh);
  }
  empieza() { for (const t of this.tandas) t.n = 0; }
  // x, y, z relativos a la cámara; d: distancia.
  pon(mod, x, y, z, giro, inc, pres, sol, freno, c0, c1, largo, alto, andado, d, ruta = null) {
    let t = d < CERCA ? this.cerca : this.lejos; if (t === this.cerca && t.n >= MAXC) t = this.lejos; if (t === this.lejos && t.n >= MAXL) return;
    const a = t.a; let i = t.n++ * 14;
    a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = giro; a[i++] = inc; a[i++] = pres; a[i++] = sol; a[i++] = freno; a[i++] = c0; a[i++] = c1; a[i++] = largo; a[i++] = alto; a[i++] = mod + (ruta && this.recorridos ? 64 * this.recorridos.casilla(ruta) : 0); a[i] = andado;
  }
  cierra() { for (const t of this.tandas) t.cierra(); }
}
