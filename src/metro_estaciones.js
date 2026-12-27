// Estaciones elevadas de Metro, un modelo por línea repetido con el largo, los colores y el orden de cada una. Se miraron y midieron
// a ojo en fotos libres de la calle (Mapillary, CC BY-SA 4.0: ariellopez, kaart_360 y Transporte_DSS, 2024 a 2026) y contra las
// plantas de OSM. Medidas ±1 m y puntas ±10 m: no son las del proyecto. Lo que no se ve desde la calle (andenes, cierre del
// techo) es supuesto. El rótulo lleva el nombre público, con diseño genérico y sin el logotipo.
import * as THREE from 'three';
import { Mesher } from './infra.js';
import { cara } from './metro.js';

// Dibujo de cada cara en el material de paisaje.js: 1 persiana, 2 revestimiento, 3 tubo con costillas, 4 paneles azules.
const LISO = 0, PERSIANA = 1, REVESTIDO = 2, COSTILLA = 3, AZUL = 4;
const METAL = [84, 86, 83], PANZA = [34, 32, 29], ARO = [120, 121, 117], BLANCO = [150, 149, 144], NEGRO = [13, 13, 13], BRAZO = [44, 42, 38], LONA = [172, 169, 160], PISO = [70, 69, 66], ZOCALO = [112, 108, 99];
// Todo en metros sobre el eje de data/paisaje.json. a, b: puntas del andén cubierto. c: centro del cuerpo de color. muro: zócalo hasta
// el suelo [desde, hasta, ancho a la izquierda, a la derecha]; el ancho cede donde la calzada del juego pasa más cerca.
const L4 = [
  { n: 'Protectora de la Infancia', a: 596, b: 738, c: 667, color: [17, 30, 23], mural: 1 },
  { n: 'Hospital Sótero del Río', a: 2032, b: 2170, c: 2088, color: [118, 78, 18], mural: 1 },
  { n: 'Elisa Correa', a: 2874, b: 3015, c: 2945, color: [116, 44, 20], mural: 1 },
  { n: 'Los Quillayes', a: 3796, b: 3933, c: 3864, color: [50, 90, 36], izq: 4 },
  { n: 'San José de la Estrella', a: 4648, b: 4788, c: 4683, color: [52, 15, 19] },
  { n: 'Trinidad', a: 5481, b: 5621, c: 5524, color: [80, 69, 24], izq: 4.4, der: 5 },
  { n: 'Rojas Magallanes', a: 6654, b: 6794, c: 6734, color: [84, 27, 21], izq: 3.6 },
];
const L5 = [ // lona: tramo con techo de lona; torre: cuerpo oscuro de persianas; reja: persiana oscura bajo el andén, sobre un muro bajo
  { n: 'Rodrigo de Araya', a: 1005, b: 1140, c: 1096, lona: [1005, 1040], torre: [1130, 1140], reja: [1111, 1130], color: [104, 103, 99], tubo: [126, 112, 105], muro: [58, 52, 44], der: 4.6 },
  { n: 'Carlos Valdovinos', a: 2038, b: 2188, c: 2136, lona: [2038, 2080], torre: [2151, 2156], color: [112, 48, 32], tubo: [122, 112, 78], muro: [84, 38, 28] },
  { n: 'Camino Agrícola', a: 2667, b: 2812, c: 2764, lona: [2667, 2700], torre: [2802, 2812], reja: [2779, 2802], color: [100, 70, 41], tubo: [96, 84, 47], muro: [62, 54, 43] },
  { n: 'San Joaquín', a: 3500, b: 3658, c: 3571, lona: [3600, 3658], torre: [3500, 3507], reja: [3507, 3556], color: [150, 108, 26], tubo: [132, 120, 112], muro: [66, 56, 40] },
  { n: 'Pedrero', a: 4545, b: 4688, c: 4620, lona: [4545, 4602], torre: [4602, 4606], color: [112, 62, 40], tubo: [96, 93, 86], muro: [44, 15, 13] },
  { n: 'Mirador', a: 5412, b: 5555, c: 5482, lona: [5522, 5555], torre: [5497, 5502], color: [150, 122, 60], tubo: [130, 129, 122], muro: [84, 74, 56], der: 2.6 },
];
const L5P = [{ n: 'Monte Tabor', a: 205, b: 345, c: 275 }, { n: 'Las Parcelas', a: 1100, b: 1236, c: 1168 }, { n: 'Laguna Sur', a: 2636, b: 2778, c: 2707 }];
export const estacionesDe = (nombre) => ({ l4: L4, l5: L5, l5p: L5P })[nombre];
const FILAS = [...L4, ...L5];

// Medio perfil de afuera, de arriba abajo: [distancia al eje, altura sobre el tablero].
const TUBO4 = [[3, 6.3], [5.4, 6], [7.2, 5], [8.2, 3.4], [8.4, 1.4], [7.9, -0.3], [6.9, -1.5], [5.2, -2.45], [3, -2.72], [0, -2.76]];
const CUERPO4 = [[0, 7.7], [4.5, 7.7], [7.8, 7.4], [9.1, 6], [9.8, 3.8], [10, 1.5], [9.7, -0.8], [9, -2.5]];
const TUBO5 = [[0, 6.1], [2.8, 6], [5.4, 5.6], [7.2, 4.8], [8, 3.6], [8.5, 2], [8.4, 0.5], [7.6, -1], [6.2, -1.85], [4.8, -2]];
const LONA5 = [[0, 6.6], [3.2, 6.5], [6, 5.9], [8, 4.6], [8.9, 2.6], [8.7, 0.6], [7.6, -1.2], [5.6, -2]];
const BAJO5P = [[8.3, 4.6], [8.6, 2.9], [8.5, 1.2], [7.9, -0.3], [6.8, -1.25], [4.5, -1.82], [0, -1.9]];
export const SEMIANCHO = 8.4; // canto de las estaciones, para los choques en vuelo

const sitio = (P, en, s) => { const q = en(P, Math.max(0, Math.min(P.L, s))); return { ...q, s }; };
const punto = (q, w, y) => [q.x - q.tz * w, q.y + y, q.z + q.tx * w];
const cota = (q, w, y) => [q.x - q.tz * w, y, q.z + q.tx * w]; // altura absoluta
function normalesDe(C) {
  const L = C.slice(1).map((q, i) => { const dx = q[0] - C[i][0], dy = q[1] - C[i][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  return C.map((_, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
}
// Lleva un medio perfil a los dos lados entre a y b. pinta(i): [color, dibujo] del paño i; forma(s): perfil que cambia con el avance.
function barrido(M, P, en, a, b, paso, C, pinta, forma = null) {
  const n = Math.max(1, Math.ceil((b - a) / paso)), S = Array.from({ length: n + 1 }, (_, i) => sitio(P, en, a + ((b - a) * i) / n));
  const F = S.map((q) => (forma ? forma(q.s) : C)), N = F.map(normalesDe);
  for (let j = 0; j < n; j++) for (const k of [1, -1]) {
    const q = S[j], r = S[j + 1]; let v = 0;
    for (let i = 0; i < C.length - 1; i++) {
      const [color, dibujo = LISO] = pinta(i, (q.s + r.s) / 2) || []; const p0 = F[j][i], p1 = F[j][i + 1], o0 = F[j + 1][i], o1 = F[j + 1][i + 1], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (color) { const w = (e, m) => [-e.tz * m[0] * k, m[1], e.tx * m[0] * k]; cara(M, punto(q, k * p0[0], p0[1]), punto(r, k * o0[0], o0[1]), punto(r, k * o1[0], o1[1]), punto(q, k * p1[0], p1[1]), color, w(q, N[j][i]), w(r, N[j + 1][i]), w(r, N[j + 1][i + 1]), w(q, N[j][i + 1]), null, [dibujo, q.s, r.s, v, v + l]); }
      v += l;
    }
  }
}
// Aro que cierra el grueso de una punta: del perfil hacia adentro.
function aro(M, P, en, s, C, sg, color, dentro = 0.88) {
  const q = sitio(P, en, s), n = [q.tx * sg, 0, q.tz * sg], h = (p) => [p[0] * dentro, 1.8 + (p[1] - 1.8) * dentro];
  for (const k of [1, -1]) for (let i = 0; i < C.length - 1; i++) { const a = C[i], b = C[i + 1], c = h(a), d = h(b); cara(M, punto(q, k * a[0], a[1]), punto(q, k * b[0], b[1]), punto(q, k * d[0], d[1]), punto(q, k * c[0], c[1]), color, n); }
}
function andenes(M, P, en, a, b) {
  const n = Math.ceil((b - a) / 12);
  for (let i = 0; i < n; i++) { const q = sitio(P, en, a + ((b - a) * i) / n), r = sitio(P, en, a + ((b - a) * (i + 1)) / n); for (const k of [1, -1]) { cara(M, punto(q, k * 4.5, 1.05), punto(r, k * 4.5, 1.05), punto(r, k * 8, 1.05), punto(q, k * 8, 1.05), PISO, [0, 1, 0]); cara(M, punto(q, k * 4.5, 0), punto(r, k * 4.5, 0), punto(r, k * 4.5, 1.05), punto(q, k * 4.5, 1.05), PISO, [q.tz * k, 0, -q.tx * k]); } }
}
// Muro recto entre w0 y w1 (metros a cada lado del eje) y entre dos cotas; capas: [cota, color, dibujo] de abajo arriba.
function muro(M, P, en, a, b, w0, w1, capas, techo) {
  const n = Math.max(1, Math.ceil((b - a) / 12)), S = Array.from({ length: n + 1 }, (_, i) => sitio(P, en, a + ((b - a) * i) / n));
  capas.forEach(([y0, color, dibujo = LISO], i) => {
    const y1 = i + 1 < capas.length ? capas[i + 1][0] : techo;
    for (let j = 0; j < n; j++) for (const [w, k] of [[w1, 1], [-w0, -1]]) { const q = S[j], r = S[j + 1]; cara(M, cota(q, w, y0), cota(r, w, y0), cota(r, w, y1), cota(q, w, y1), color, [-q.tz * k, 0, q.tx * k], undefined, undefined, undefined, null, [dibujo, q.s, r.s, y0, y1]); }
    for (const [q, sg] of [[S[0], -1], [S[n], 1]]) cara(M, cota(q, -w0, y0), cota(q, w1, y0), cota(q, w1, y1), cota(q, -w0, y1), color, [q.tx * sg, 0, q.tz * sg], undefined, undefined, undefined, null, [dibujo, 0, w0 + w1, y0, y1]);
  });
  for (let j = 0; j < n; j++) cara(M, cota(S[j], -w0, techo), cota(S[j + 1], -w0, techo), cota(S[j + 1], w1, techo), cota(S[j], w1, techo), capas[capas.length - 1][1], [0, 1, 0]);
}
// Zócalos que llegan al suelo: se dibujan y también chocan. Devuelve [desde, hasta, izquierda, derecha, techo].
export function zocalos(tipo, e, suelo, rasante) {
  const izq = e.izq || 5.2, der = e.der || 5.2;
  if (tipo === 'l4') return [[e.c - 21.5, e.c + 21.5, izq, der, suelo(e.c) + 4.3]];
  if (tipo !== 'l5') return [];
  const Z = [[e.c - 15, e.c + 15, izq, der, rasante(e.c) - 2]];
  for (const r of [e.reja, e.torre]) if (r) Z.push([r[0], r[1], izq, der, rasante((r[0] + r[1]) / 2) - 2]);
  return Z;
}

export function estacion(M, P, tipo, e, en, suelo) {
  const y = (s) => en(P, s).y;
  andenes(M, P, en, e.a + 1, e.b - 1);
  if (tipo === 'l5p') { // óvalo de paneles azules, panza acanalada y techo de lona en ondas
    barrido(M, P, en, e.a, e.b, 12, BAJO5P, (i) => (i < 3 ? [[60, 90, 130], AZUL] : [PANZA, PERSIANA]));
    const onda = (s) => Math.abs(Math.sin((Math.PI * (s - e.a)) / 15.5)), F = (s) => { const o = onda(s); return [[0, 7.3 + o * 0.7], [4, 7 + o * 0.7], [7.2, 6 + o * 0.6], [8.9, 4.6 + o * 0.4], [9, 1.5 + o * 2.8]]; };
    barrido(M, P, en, e.a - 2, e.b + 2, 2.6, F(e.a), () => [LONA], F);
    for (const [s, sg] of [[e.a, -1], [e.b, 1]]) aro(M, P, en, s, BAJO5P, sg, PISO);
    return;
  }
  const [z] = zocalos(tipo, e, suelo, y), [, , izq, der, techo] = z;
  if (tipo === 'l4') {
    barrido(M, P, en, e.a, e.b, 12, TUBO4, (i, s) => (Math.abs(s - e.c) < 11 ? null : i < 5 ? [METAL, COSTILLA] : [PANZA, PERSIANA]));
    for (const [s, sg] of [[e.a, -1], [e.b, 1]]) aro(M, P, en, s, TUBO4, sg, ARO, 0.95);
    for (let s = e.a + 3; s < e.b; s += 9) { const q = sitio(P, en, s), r = sitio(P, en, s + 0.35); cara(M, punto(q, -3, 6.3), punto(r, -3, 6.3), punto(r, 3, 6.3), punto(q, 3, 6.3), ARO, [0, 1, 0]); } // arcos del techo abierto
    barrido(M, P, en, e.c - 17, e.c + 17, 11.4, CUERPO4, (i) => (i < 2 ? [METAL] : [e.color, PERSIANA]));
    for (const sg of [-1, 1]) aro(M, P, en, e.c + 17 * sg, CUERPO4, sg, e.color.map((x) => x * 0.8), 0.8);
    barrido(M, P, en, e.c - 17, e.c + 17, 17, [[9, -2.5], [0, -2.8]], () => [NEGRO]);
    const g = suelo(e.c), panza = y(e.c) - 2.6;
    muro(M, P, en, z[0], z[1], izq, der, e.mural ? [[g - 2, [92, 66, 34]], [g + 1.2, [44, 60, 104]], [g + 2.4, [70, 122, 122]]] : [[g - 2, BLANCO]], techo);
    muro(M, P, en, e.c - 17, e.c + 17, izq - 0.5, der - 0.5, [[techo, NEGRO, PERSIANA]], panza); // boletería tras los brazos
    for (const [s0, s1] of [[e.c - 21.5, e.c - 17], [e.c + 17, e.c + 21.5]]) muro(M, P, en, s0, s1, izq, der, [[techo, METAL, PERSIANA]], panza);
    for (const [k, w] of [[1, der], [-1, izq]]) {
      const brazo = (s0, s1, w0, w1, y0, y1, gr) => { // viga de cuatro caras de (s0, w0, y0) a (s1, w1, y1)
        const A = [[-gr, -gr], [gr, -gr], [gr, gr], [-gr, gr]].map(([u, h]) => [cota(sitio(P, en, s0 + u), k * w0, y0 + h * 0.4), cota(sitio(P, en, s1 + u), k * w1, y1 + h), u, h]), q = sitio(P, en, s0);
        A.forEach((p, i) => { const r = A[(i + 1) % 4], u = p[2] + r[2], h = p[3] + r[3], l = Math.hypot(u, h) || 1; cara(M, p[0], p[1], r[1], r[0], BRAZO, [(q.tx * u) / l, h / l, (q.tz * u) / l]); });
      };
      for (let i = 0; i < 6; i++) { const s = e.c - 14.25 + i * 5.7, q = sitio(P, en, s); M.box(...cota(q, k * (w + 0.15), techo - 1.6), q.tx, q.tz, 0.4, 0.3, 2, BRAZO); for (const d of [-1.9, 1.9]) brazo(s, s + d, w, 8.7, techo + 0.3, panza, 0.32); }
      const p = sitio(P, en, e.c - 8.5 * k), r = sitio(P, en, e.c - 1.5 * k); // escalera a la vista, con barras del color de la estación
      if (panza - techo > 1) for (const t of [0, 0.7, 1.4]) cara(M, cota(p, k * (w + 0.5 + t), techo), cota(p, k * (w + 0.75 + t), techo), cota(r, k * (w + 0.75 + t), panza), cota(r, k * (w + 0.5 + t), panza), e.color, [0, -1, 0]);
    }
  } else {
    const B0 = e.c - 15, B1 = e.c + 15, enLona = (s) => s > e.lona[0] && s < e.lona[1], cortes = [[e.a, B0], [B1, e.b]];
    for (const [a, b] of cortes) { // tubo revestido con ventana corrida, y lona en su tramo
      const T = e.torre, L = e.lona, tubo = []; let x = a; for (const [p, r] of [T, L].filter((t) => t[1] > a && t[0] < b).sort((m, n) => m[0] - n[0])) { if (p - x > 1) tubo.push([x, p]); x = Math.max(x, r); } if (b - x > 1) tubo.push([x, b]);
      for (const [p, r] of tubo) barrido(M, P, en, p, r, 12, TUBO5, (i) => (i === 4 ? [NEGRO, PERSIANA] : [e.tubo, REVESTIDO]));
    }
    const onda = (s) => { const o = Math.abs(Math.sin((Math.PI * (s - e.lona[0])) / 6)) * 0.45; return LONA5.map(([w, h]) => [w + (o * w) / 9, h + (o * (h - 2)) / 5]); };
    barrido(M, P, en, e.lona[0], e.lona[1], 1.5, LONA5, () => [LONA], onda);
    for (const [s, sg] of [[e.a, -1], [e.b, 1]]) if (!(e.torre[0] <= s && e.torre[1] >= s)) aro(M, P, en, s, enLona(s + (sg < 0 ? 2 : -2)) ? LONA5 : TUBO5, sg, enLona(s - sg * 2) ? LONA : [70, 40, 30], 0.95);
    // Cuerpo de color colgado sobre el muro, con la panza en trapecio y una franja de celosías
    const panza = (u) => (Math.abs(u) > 12 ? -0.4 : Math.abs(u) < 4 ? -4 : -0.4 - (3.6 * (12 - Math.abs(u))) / 8), U = [-15, -12, -4, 4, 12, 15], oscuro = e.color.map((x) => x * 0.35);
    for (let i = 0; i < 5; i++) { const q = sitio(P, en, e.c + U[i]), r = sitio(P, en, e.c + U[i + 1]), y0 = panza(U[i]), y1 = panza(U[i + 1]); cara(M, punto(q, -9, 6.9), punto(r, -9, 6.9), punto(r, 9, 6.9), punto(q, 9, 6.9), PISO, [0, 1, 0]);
      for (const [k, w] of [[1, der], [-1, izq]]) { cara(M, punto(q, k * 9, y0), punto(r, k * 9, y1), punto(r, k * 9, 6.9), punto(q, k * 9, 6.9), e.color, [-q.tz * k, 0, q.tx * k]); cara(M, punto(q, k * 9, y0), punto(r, k * 9, y1), punto(r, k * w, y1), punto(q, k * w, y0), oscuro, [0, -1, 0]); } }
    for (const sg of [-1, 1]) { const q = sitio(P, en, e.c + 15 * sg), n = [q.tx * sg, 0, q.tz * sg]; for (const k of [1, -1]) cara(M, punto(q, k * 9, -0.4), punto(q, k * 7, -0.4), punto(q, k * 7, 6.9), punto(q, k * 9, 6.9), e.color, n); cara(M, punto(q, -7, 5.6), punto(q, 7, 5.6), punto(q, 7, 6.9), punto(q, -7, 6.9), e.color, n); }
    const f0 = sitio(P, en, e.c - 0.8), f1 = sitio(P, en, e.c + 0.8); for (const k of [1, -1]) cara(M, punto(f0, k * 9.04, -3.4), punto(f1, k * 9.04, -3.4), punto(f1, k * 9.04, 6.9), punto(f0, k * 9.04, 6.9), ZOCALO, [-f0.tz * k, 0, f0.tx * k], undefined, undefined, undefined, null, [PERSIANA, 0, 1.6, 0, 10]);
    for (const [i, [a, b, w0, w1, t]] of zocalos(tipo, e, suelo, y).entries()) { const g = suelo((a + b) / 2); muro(M, P, en, a, b, w0, w1, [[g - 2, ZOCALO], [g + 1.8, i ? NEGRO : e.muro, i ? PERSIANA : LISO]], t); }
    const [t0, t1] = e.torre, yt = y((t0 + t1) / 2); muro(M, P, en, t0, t1, 8.7, 8.7, [[yt - 4.4, NEGRO, PERSIANA]], yt - 0.1); muro(M, P, en, t0, t1, 8.7, -4.9, [[yt - 0.1, NEGRO, PERSIANA]], yt + 7.3); muro(M, P, en, t0, t1, -4.9, 8.7, [[yt - 0.1, NEGRO, PERSIANA]], yt + 7.3); muro(M, P, en, t0, t1, 8.7, 8.7, [[yt + 6, NEGRO, PERSIANA]], yt + 7.3);
  }
  // Puertas en las dos puntas del zócalo
  for (const [s, sg] of [[z[0], -1], [z[1], 1]]) { const q = sitio(P, en, s + 0.05 * sg), g = suelo(s), m = (der - izq) / 2; cara(M, cota(q, m - 1.8, g), cota(q, m + 1.8, g), cota(q, m + 1.8, g + 2.6), cota(q, m - 1.8, g + 2.6), NEGRO, [q.tx * sg, 0, q.tz * sg]); }
}

// Rótulos con el nombre: una sola lámina para todas, y una malla por estación que se ve a menos de 260 m.
export class RotulosMetro {
  constructor(paisaje, frag) { this.p = paisaje; this.frag = frag; this.L = []; for (const v of paisaje.viaductos) for (const e of v.estaciones) if (e.color) this.L.push({ v, e, malla: null, x: 0, z: 0 }); }
  _material() {
    if (this.mat) return this.mat;
    const W = 1024, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H * FILAS.length; const g = c.getContext('2d');
    g.fillStyle = '#23272b'; g.fillRect(0, 0, W, c.height); g.fillStyle = '#f2f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 42px Arial, sans-serif'; FILAS.forEach((e, i) => g.fillText(e.n, W / 2, H * (i + 0.53), W - 40));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (this.mat = new THREE.ShaderMaterial({ uniforms: { ...this.p.mat.uniforms, tMap: { value: t } }, vertexShader: this.p.mat.vertexShader, fragmentShader: this.frag, defines: { ROTULO: 1 }, side: THREE.DoubleSide }));
  }
  _arma(o) {
    const { v, e } = o, P = v.perfil, en = (a, s) => this.p._en(a, s), suelo = (s) => { const q = en(P, s); return this.p._y(q.x, q.z); }, [z] = zocalos(v.nombre, e, suelo, (s) => en(P, s).y), q0 = en(P, e.c), M = new Mesher(q0.x, q0.z), i = FILAS.indexOf(e), n = FILAS.length, g = suelo(e.c);
    const pone = (a, b, c, d, nr) => cara(M, a, b, c, d, BLANCO, nr, undefined, undefined, undefined, null, [0, 0, 1, 1 - (i + 0.98) / n, 1 - (i + 0.02) / n]);
    for (const [k, w] of [[1, z[3]], [-1, z[2]]]) { const a = en(P, z[0] + 1), b = en(P, z[0] + 9), [p, r] = k > 0 ? [a, b] : [b, a], y = g + 3; pone(cota(p, k * (w + 0.06), y), cota(r, k * (w + 0.06), y), cota(r, k * (w + 0.06), y + 0.6), cota(p, k * (w + 0.06), y + 0.6), [-a.tz * k, 0, a.tx * k]); }
    for (const [s, sg] of [[z[0], -1], [z[1], 1]]) { const q = en(P, s), x = q.x + q.tx * 0.08 * sg, zz = q.z + q.tz * 0.08 * sg, m = (z[3] - z[2]) / 2, r = { ...q, x, z: zz }, h = suelo(s) + 2.8; pone(cota(r, m + 3.4 * sg, h), cota(r, m - 3.4 * sg, h), cota(r, m - 3.4 * sg, h + 0.52), cota(r, m + 3.4 * sg, h + 0.52), [q.tx * sg, 0, q.tz * sg]); }
    const c = this.p._place(M, q0.x, q0.z), m = c.objects[0]; m.material = this._material(); o.malla = m;
  }
  update(cam) {
    for (const o of this.L) {
      if (!o.x) { const s = o.v.st0.find((q) => q.s >= o.e.c); o.x = s.x; o.z = s.z; }
      const cerca = Math.hypot(cam.x - o.x, cam.z - o.z) < 260;
      if (cerca && !o.malla && o.v.perfil) { this._arma(o); return; }
      if (o.malla) o.malla.visible = cerca;
    }
  }
}
