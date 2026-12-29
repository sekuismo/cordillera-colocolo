// Detalles chicos de la calle: dónde va cada uno y su geometría. Sin three ni lienzo, para revisarlo en Node
// (tools/calle/revisa.mjs). Todo sale de lo que el juego ya dibuja: paños de cierro (props.js, tipo 8), muros de las casas
// (tipo 5), veredas (veredas.js), postes (postes.js), palmeras y casetas de barrera. Qué lleva qué es supuesto: sorteo fijo
// según el lugar, con más o menos según el sector (grupo de casas_vivas: 0 alto, 1 medio, 2 popular, 3 pueblo).
import { alto as altoCierro } from './cierros.js';
import { casa } from './casas_vivas.js';

// ---------- el atlas: [columna, fila, ancho, alto] en casillas de 64 px sobre un lienzo de 1024 × 512 ----------
export const ATLAS = { W: 16, H: 8 };
export const SLOT = {
  liso: [0, 0, 1, 1], d0: [1, 0, 1, 1], d1: [2, 0, 1, 1], d2: [3, 0, 1, 1], d3: [4, 0, 1, 1], d4: [5, 0, 1, 1], d5: [6, 0, 1, 1], d6: [7, 0, 1, 1], d7: [8, 0, 1, 1], d8: [9, 0, 1, 1], d9: [10, 0, 1, 1],
  medidor: [11, 0, 1, 1], buzon: [12, 0, 1, 1], timbre: [13, 0, 1, 1], alarma: [14, 0, 1, 1], aire: [15, 0, 1, 1],
  perro: [0, 1, 4, 2], noestac: [4, 1, 4, 2], arrienda: [8, 1, 4, 2], vende: [12, 1, 4, 2],
  gasfiter: [0, 3, 4, 1], fletes: [4, 3, 4, 1], clases: [8, 3, 4, 1], electricista: [12, 3, 4, 1],
  afiche1: [0, 4, 2, 2], afiche2: [2, 4, 2, 2], roto: [4, 4, 2, 2], tapa: [6, 4, 2, 2], tapacua: [8, 4, 2, 2], agua: [10, 4, 2, 2], rejilla: [12, 4, 2, 2], podo: [14, 4, 2, 2],
  hojas: [0, 6, 2, 2], ligustro: [2, 6, 2, 2], malla: [4, 6, 2, 2], calamina: [6, 6, 2, 2], quebrada: [8, 6, 2, 2], carton: [10, 6, 2, 2], ramas: [12, 6, 2, 2],
};
const UV = {}; for (const [k, [c, f, w, h]] of Object.entries(SLOT)) UV[k] = [(c + 0.02) / ATLAS.W, 1 - (f + h - 0.02) / ATLAS.H, (c + w - 0.02) / ATLAS.W, 1 - (f + 0.02) / ATLAS.H];

export const PASO_VERTICE = 12; // x, y, z, normal, u, v, color, distancia hasta la que se ve (negativa: solo de tarde y noche)
const LEJOS = 60, MEDIO = 35;

export const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 7, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- geometría (relativa al origen O de la celda) ----------
export class Malla {
  constructor(ox, oz) { this.v = []; this.ox = ox; this.oz = oz; this.cosas = []; this.choques = []; }
  // Cada cosa se anota antes de dibujarla: así se sabe cuáles vértices y choques son suyos.
  anota(c) { c.v0 = this.v.length; c.c0 = this.choques.length; this.cosas.push(c); }
  // Saca entera toda cosa con algún triángulo donde mala(x, z, cosa) diga que no puede estar.
  depura(mala) {
    const v = [], choques = [], cosas = [], T = 3 * PASO_VERTICE;
    for (let i = 0; i < this.cosas.length; i++) {
      const c = this.cosas[i], sig = this.cosas[i + 1], v1 = sig ? sig.v0 : this.v.length, c1 = sig ? sig.c0 : this.choques.length, V = this.v;
      let ok = true;
      for (let k = c.v0; ok && k < v1; k += T) ok = !mala(this.ox + (V[k] + V[k + 12] + V[k + 24]) / 3, this.oz + (V[k + 2] + V[k + 14] + V[k + 26]) / 3, c);
      if (!ok) continue;
      const n0 = v.length, n1 = choques.length;
      for (let k = c.v0; k < v1; k++) v.push(V[k]);
      for (let k = c.c0; k < c1; k++) choques.push(this.choques[k]);
      c.v0 = n0; c.c0 = n1; cosas.push(c);
    }
    this.v = v; this.choques = choques; this.cosas = cosas;
  }
  _p(p, n, u, v, c, l) { this.v.push(p[0] - this.ox, p[1], p[2] - this.oz, n[0], n[1], n[2], u, v, c[0], c[1], c[2], l); }
  // cuatro esquinas: abajo izquierda, abajo derecha, arriba derecha, arriba izquierda
  quad(a, b, c, d, n, slot, col, l = LEJOS) {
    const [u0, v0, u1, v1] = UV[slot];
    this._p(a, n, u0, v0, col, l); this._p(b, n, u1, v0, col, l); this._p(c, n, u1, v1, col, l);
    this._p(a, n, u0, v0, col, l); this._p(c, n, u1, v1, col, l); this._p(d, n, u0, v1, col, l);
  }
  // Lámina vertical centrada en c, mirando hacia (nx, nz). cae: cuánto se ladea (radianes, en su plano).
  plano(c, nx, nz, w, h, slot, col, l, cae = 0) {
    const rx = nz, rz = -nx, co = Math.cos(cae), si = Math.sin(cae), P = (i, j) => { const u = i * w / 2 * co - j * h / 2 * si, y = i * w / 2 * si + j * h / 2 * co; return [c[0] + rx * u, c[1] + y, c[2] + rz * u]; };
    this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [nx, 0, nz], slot, col, l);
  }
  // Lámina horizontal centrada en c, de w a lo largo de (ux, uz) y d a lo ancho.
  piso(c, ux, uz, w, d, slot, col, l) {
    const P = (i, j) => [c[0] + ux * i * w / 2 - uz * j * d / 2, c[1], c[2] + uz * i * w / 2 + ux * j * d / 2];
    this.quad(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1), [0, 1, 0], slot, col, l);
  }
  // Caja apoyada en c (centro de su base), con la cara de adelante mirando hacia (nx, nz); cara: dibujo de esa cara.
  caja(c, nx, nz, w, h, d, col, l, cara = 'liso', colCara = col) {
    const rx = nz, rz = -nx, P = (i, j, k) => [c[0] + rx * i * w / 2 + nx * k * d / 2, c[1] + j * h, c[2] + rz * i * w / 2 + nz * k * d / 2];
    this.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), [nx, 0, nz], cara, colCara, l);
    this.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), [-nx, 0, -nz], 'liso', col, l);
    this.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), [rx, 0, rz], 'liso', col, l);
    this.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), [-rx, 0, -rz], 'liso', col, l);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [0, 1, 0], 'liso', col, l);
  }
  // Tronco de cono vertical (n lados), con tapa.
  cono(x, y, z, r0, r1, h, col, l, n = 6, tapa = true) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), m = (a + b) / 2;
      this.quad([x + cb * r0, y, z + sb * r0], [x + ca * r0, y, z + sa * r0], [x + ca * r1, y + h, z + sa * r1], [x + cb * r1, y + h, z + sb * r1], [Math.cos(m), 0, Math.sin(m)], 'liso', col, l);
      if (tapa) this.quad([x + cb * r1, y + h, z + sb * r1], [x + ca * r1, y + h, z + sa * r1], [x, y + h, z], [x, y + h, z], [0, 1, 0], 'liso', col, l);
    }
  }
  // Bulto irregular (bolsa, piedra, saco, nido): dos conos de cinco lados con la punta corrida.
  bulto(x, y, z, r, h, col, l, s, slot = 'liso', cima = 0) { // cima: ancho de la boca, para los sacos
    const n = 5, mx = x + (s - 0.5) * r * 0.5, mz = z + (((s * 7.3) % 1) - 0.5) * r * 0.5, E = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + s * 6, k = r * (0.8 + 0.35 * (((s * 13 + i * 0.37) % 1))); E.push([x + Math.cos(a) * k, y + h * 0.4, z + Math.sin(a) * k]); }
    for (let i = 0; i < n; i++) {
      const a = E[i], b = E[(i + 1) % n], mx0 = (a[0] + b[0]) / 2 - x, mz0 = (a[2] + b[2]) / 2 - z, q = Math.hypot(mx0, mz0) || 1, N = [mx0 / q * 0.8, 0.6, mz0 / q * 0.8], B = [mx0 / q * 0.9, -0.4, mz0 / q * 0.9];
      const c = [mx + (a[0] - x) * cima, y + h, mz + (a[2] - z) * cima], d = [mx + (b[0] - x) * cima, y + h, mz + (b[2] - z) * cima];
      this.quad(b, a, c, d, N, slot, col, l);
      if (cima) this.quad(d, c, [mx, y + h + 0.04, mz], [mx, y + h + 0.04, mz], [0, 1, 0], slot, col, l);
      this.quad([x + (b[0] - x) * 0.6, y, z + (b[2] - z) * 0.6], [x + (a[0] - x) * 0.6, y, z + (a[2] - z) * 0.6], a, b, B, slot, col, l);
    }
  }
}

// ---------- colores (lineales) ----------
const BLANCO = [0.72, 0.72, 0.69], CREMA = [0.62, 0.55, 0.38], AZUL = [0.02, 0.06, 0.22], NEGRO = [0.015, 0.015, 0.017], GRIS = [0.24, 0.25, 0.26], GRISC = [0.45, 0.46, 0.46];
const ROJO = [0.40, 0.03, 0.02], VERDE = [0.03, 0.11, 0.035], AMARILLO = [0.72, 0.45, 0.02], NARANJA = [0.75, 0.16, 0.01], CAFE = [0.12, 0.06, 0.03], GREDA = [0.33, 0.11, 0.05], CARTON = [0.30, 0.19, 0.09], PIEDRA = [0.26, 0.23, 0.19], UNO = [1, 1, 1];
const PLACAS = [[BLANCO, NEGRO], [AZUL, BLANCO], [NEGRO, BLANCO], [CREMA, CAFE]];
const de = (l, u) => l[Math.min(l.length - 1, Math.floor(u * l.length))];

// Número de casa (supuesto: en el repo no viene addr:housenumber): crece a lo largo de la calle desde la Plaza de Armas,
// par a un lado e impar al otro, como en Santiago.
export function numero(x, z, nx, nz, PA) { // (nx, nz): de la calle hacia el punto
  let tx = -nz, tz = nx; if (tx < 0 || (tx === 0 && tz < 0)) { tx = -tx; tz = -tz; }
  const lado = tx * nz - tz * nx, u = Math.abs((x - PA[0]) * tx + (z - PA[1]) * tz);
  return Math.min(19999, 2 * Math.round(u / 2 / 2) * 2 + (lado > 0 ? 2 : 1));
}
function placa(M, c, nx, nz, n, s, tam = 1.2) {
  const [fondo, tinta] = de(PLACAS, s), t = String(n), w = (0.07 + 0.075 * t.length) * tam, h = 0.17 * tam, rx = nz, rz = -nx;
  M.plano(c, nx, nz, w, h, 'liso', fondo, LEJOS);
  for (let i = 0; i < t.length; i++) { const u = (i - (t.length - 1) / 2) * 0.075 * tam; M.plano([c[0] + rx * u + nx * 0.006, c[1], c[2] + rz * u + nz * 0.006], nx, nz, 0.082 * tam, 0.13 * tam, 'd' + t[i], tinta, MEDIO); }
}

// ---------- cierros ----------
// p: x, y, z, giro, largo, semilla (como los guarda props.js). Devuelve su cara a la calle, o null si no la mira de frente.
export const FIJO = 32 * Math.PI;
export function cara(p, calle) {
  const k = calle(p[0], p[2]); if (!k) return null;
  const co = Math.cos(p[3]), si = Math.sin(p[3]), punta = si * -k.nx + co * -k.nz; if (Math.abs(punta) < 0.8) return null;
  const s = punta > 0 ? 1 : -1, nx = si * s, nz = co * s;
  return { x: p[0], z: p[2], g: p[1] + 0.15, largo: p[4], v: p[5], tipo: Math.floor(p[5]), H: altoCierro(p[5]), nx, nz, rx: nz, rz: -nx, fijo: p[3] > FIJO / 2, k };
}
// Punto a u metros del centro (hacia la derecha de quien mira), a la altura h y a d metros de la línea hacia la calle.
const en = (f, u, h, d) => [f.x + f.rx * u + f.nx * d, f.g + h, f.z + f.rz * u + f.nz * d];
const CARA = 0.047; // el paño tiene 9 cm de grosor
export function enCierro(M, f, grupo, E) {
  const s = (k) => azar(f.x, f.z, k), { tipo, H, largo, nx, nz } = f, porton = tipo >= 3 && tipo <= 5, medio = largo / 2;
  if (tipo >= 7 || largo < 1.2) return;
  const anota = (t, u, h, d) => { const p = en(f, u, h, d); M.anota({ t, a: 'cierro', x: p[0], y: p[1], z: p[2], d, h, u, f }); return p; };
  if (porton && !f.fijo && largo >= 1.8 && s(1) < (grupo === 2 ? 0.8 : 0.93)) { // número, y al otro lado buzón y timbre
    const lado = s(2) < 0.5 ? -1 : 1, u = lado * (medio - 0.3);
    const n = numero(f.x, f.z, f.k.nx, f.k.nz, E.PA);
    placa(M, anota('numero', u, Math.min(1.55, H - 0.18), CARA + 0.012), nx, nz, n, s(3), grupo === 0 ? 1.45 : 1.2);
    if (s(4) < 0.3) M.caja(anota('buzon', -u, 1.02, CARA + 0.04), nx, nz, 0.3, 0.2, 0.08, de([NEGRO, GRIS, ROJO, VERDE], s(5)), LEJOS, 'buzon');
    if (s(6) < (grupo === 0 ? 0.75 : 0.35)) M.plano(anota('timbre', -u, 1.36, CARA + 0.012), nx, nz, 0.11, 0.17, 'timbre', UNO, MEDIO);
  }
  if ((tipo === 1 || tipo === 6) && !f.fijo && largo >= 1.6 && s(7) < 0.34) // nicho de medidores, en la parte de muro
    M.caja(anota('medidor', (s(8) - 0.5) * (largo - 0.9), 0.3, CARA + 0.04), nx, nz, 0.52, 0.46, 0.08, GRIS, LEJOS, 'medidor', de([UNO, [0.6, 0.62, 0.64], [0.5, 0.4, 0.3]], s(9)));
  // carteles chicos: pocos y uno por paño
  const c = s(10);
  if (!f.fijo && largo >= 1.4) {
    let q = null;
    if (porton && c < 0.11) q = 'noestac';
    else if ((tipo === 0 || porton) && c > 0.91) q = 'perro';
    else if (!porton && c > 0.5 && c < 0.512) q = s(11) < 0.55 ? 'arrienda' : 'vende';
    if (q) M.plano(anota(q, (s(12) - 0.5) * (largo - 0.8) * 0.5, Math.min(H - 0.25, q === 'arrienda' || q === 'vende' ? 1.6 : 1.12), CARA + 0.012), nx, nz, 0.54, 0.27, q, UNO, MEDIO, (s(13) - 0.5) * 0.05);
  }
  // detrás de la reja que deja ver: malla de sombra o una plancha
  if ((tipo === 0 || tipo === 3) && (f.v * 500) % 1 < 0.5 && !f.fijo) {
    const r = s(14), h = Math.min(H - 0.12, 1.75), w = largo - 0.1;
    const malla = r < (grupo === 2 ? 0.16 : grupo === 3 ? 0.1 : 0.04), plancha = !malla && grupo >= 2 && r > 0.93;
    if (malla) M.plano(anota('malla', 0, 0.1 + h / 2, -CARA - 0.008), nx, nz, w, h, 'malla', de([[0.02, 0.09, 0.04], [0.02, 0.022, 0.025], [0.05, 0.12, 0.09]], s(15)), LEJOS);
    if (plancha) M.plano(anota('calamina', 0, 0.06 + h * 0.4, -CARA - 0.008), nx, nz, w * (0.45 + 0.5 * s(16)), h * 0.8, 'calamina', de([[0.35, 0.37, 0.38], [0.24, 0.10, 0.05], [0.16, 0.16, 0.15]], s(17)), LEJOS);
  }
  // ligustrina o enredadera que asoma por encima
  if (!porton && s(18) < (grupo === 0 ? 0.11 : grupo === 1 ? 0.07 : 0.03)) {
    const col = de([[0.035, 0.085, 0.022], [0.05, 0.11, 0.028], [0.028, 0.06, 0.02]], s(19)), w = largo * (0.55 + 0.45 * s(20)), u = (s(21) - 0.5) * (largo - w);
    anota('ligustrina', u, H, -0.06);
    for (const [d, h0, h1, k] of [[-0.06, H - 0.3, H + 0.34, 1], [0.075, H - 0.22, H + 0.16, 0.85], [-0.16, H - 0.35, H + 0.22, 0.8]]) M.plano(en(f, u, (h0 + h1) / 2, d), nx, nz, w, h1 - h0, 'ligustro', [col[0] * k, col[1] * k, col[2] * k], LEJOS);
  }
}

// ---------- muros de las casas ----------
// La cara de la casa que mira hacia (cx, cz): normal, ancho, y el punto a u metros de su centro, a d del muro.
export function frenteCasa(h, cx, cz) {
  let m = null, d = -2;
  for (const [eje, nx, nz] of [[0, h.co, -h.si], [0, -h.co, h.si], [1, h.si, h.co], [1, -h.si, -h.co]]) { const q = nx * cx + nz * cz; if (q > d) { d = q; m = { eje, nx, nz }; } }
  m.ancho = m.eje ? h.L : h.W; m.medio = m.eje ? h.lz : h.lx;
  m.en = (u, y, f) => [h.x + m.nx * (m.medio + f) + m.nz * u, y, h.z + m.nz * (m.medio + f) - m.nx * u];
  return m;
}
export function enCasa(M, h, f, grupo, E) {
  const s = (k) => azar(h.x, h.z, k), { nx, nz, ancho } = f, lado = s(30) < 0.5 ? -1 : 1, punta = lado * (ancho / 2 - 0.14);
  if (ancho < 3.2) return;
  const esq = f.en(punta, 0, 0.25), g = E.alto(esq[0], esq[2]), top = h.y + h.H, alt = top - g;
  if (alt < 2.3 || alt > 7.5 || E.enCasa(esq[0], esq[2], h)) return;
  const pon = (t, u, y, d) => { const p = f.en(u, y, d); M.anota({ t, a: 'casa', x: p[0], y: p[1], z: p[2], d, u, h, f }); return p; };
  if (s(31) < 0.55) M.caja(pon('bajada', punta, g - 0.05, 0.045), nx, nz, 0.085, alt - 0.05, 0.085, de([GRISC, BLANCO, GRIS], s(32)), LEJOS);
  if (s(33) < [0.28, 0.15, 0.06, 0.03][grupo]) M.caja(pon('aire', -lado * Math.max(0, ancho / 2 - 0.75), alt > 4.2 ? g + 2.62 : top - 0.4, 0.12), nx, nz, 0.78, 0.29, 0.24, BLANCO, LEJOS, 'aire');
  if (s(34) < [0.03, 0.08, 0.17, 0.06][grupo]) { // calefont por fuera, con su ducto
    const u = lado * (ancho / 2 - 0.5); M.caja(pon('calefont', u, g + 1.35, 0.09), nx, nz, 0.36, 0.56, 0.18, BLANCO, LEJOS);
    M.caja(f.en(u, g + 1.91, 0.075), nx, nz, 0.1, Math.max(0.15, top - g - 1.95), 0.1, GRIS, LEJOS);
  }
  if (s(35) < 0.24) M.caja(pon('fibra', lado * (ancho / 2 - 0.34), g + Math.min(2.15, alt - 0.35), 0.035), nx, nz, 0.19, 0.25, 0.07, de([GRISC, NEGRO], s(36)), MEDIO);
  if (s(37) < [0.45, 0.28, 0.16, 0.07][grupo]) M.caja(pon('alarma', (s(38) - 0.5) * (ancho - 1.4), top - 0.52, 0.035), nx, nz, 0.25, 0.19, 0.07, BLANCO, LEJOS, 'alarma');
}

// ---------- vereda ----------
// q: tramo de veredas.js (dos cortes [x, z, nx, nz, franja, vereda, resto, marcas]). Cada 3 m se sortea una cosa.
export function corte(q, f) {
  const [a, b] = q, m = (i) => a[i] + (b[i] - a[i]) * f, l = Math.hypot(m(2), m(3)) || 1;
  return { x: m(0), z: m(1), nx: m(2) / l, nz: m(3) / l, franja: m(4), vereda: m(5), total: m(4) + m(5) + m(6) };
}
export function enVereda(M, q, sector, E) {
  const [a, b] = q, largo = Math.hypot(b[0] - a[0], b[1] - a[1]); if (largo < 0.5) return;
  const tx = (b[0] - a[0]) / largo, tz = (b[1] - a[1]) / largo, { grupo, antiguo } = sector;
  const n = Math.max(1, Math.round(largo / 3));
  for (let i = 0; i < n; i++) {
    const c = corte(q, (i + 0.5) / n), s = (k) => azar(c.x, c.z, k);
    if (c.total < 0.9 || c.vereda < 0.5) continue;
    const punto = (d, u = 0) => { const x = c.x + c.nx * d + tx * u, z = c.z + c.nz * d + tz * u; return [x, E.cota(x, z), z]; };
    const vale = (p, r) => p[1] > -1e9 && !E.enCalle(p[0], p[2], Math.max(0, r - 0.05)) && !E.excluido(p[0], p[2]) && !E.enCasa(p[0], p[2], null, r + 0.05);
    const anota = (t, p, d, r = 0, choca = 0) => { M.anota({ t, a: 'vereda', x: p[0], y: p[1], z: p[2], d, r, choca, total: c.total }); if (choca) M.choques.push(p[0], p[1], p[2], r, choca); };
    // tapas y hojas: planas, no estorban
    const t = s(40);
    if (t < 0.13) {
      const cual = t < 0.035 ? 'tapa' : t < 0.065 ? 'tapacua' : 'agua', w = cual === 'agua' ? 0.26 : cual === 'tapa' ? 0.68 : 0.55, d = 0.25 + w / 2 + s(41) * Math.max(0, c.total - w - 0.45), p = punto(d);
      if (vale(p, w / 2)) { p[1] += 0.012; anota(cual, p, d, w / 2); M.piso(p, tx, tz, w, w, cual, UNO, MEDIO); }
    }
    // lo que se para: en la franja, pegado a la solera, y siempre dejando 1,2 m para pasar
    const r = s(42);
    let cosa = null, radio = 0, choca = 0; // choca: hasta qué altura ataja
    if (r < 0.035 && grupo >= 2) { cosa = 'neumatico'; radio = 0.31; choca = 0.55; }
    else if (r >= 0.035 && r < 0.055 && grupo >= 2) { cosa = 'bolones'; radio = 0.4; choca = 0.3; }
    else if (r >= 0.055 && r < 0.12 + (grupo === 2 ? 0.02 : 0)) { cosa = 'bolsas'; radio = 0.34; choca = -0.45; } // choca negativo: solo cuando está afuera, de tarde y noche
    else if (r >= 0.14 && r < 0.165) { cosa = 'contenedor'; radio = 0.36; choca = -1.1; }
    else if (r >= 0.17 && r < 0.18) { cosa = 'carton'; radio = 0.34; choca = 0.3; }
    else if (r >= 0.18 && r < 0.2 && (grupo >= 2 || antiguo)) { cosa = 'sacos'; radio = 0.4; choca = 0.5; }
    else if (r >= 0.2 && r < 0.208) { cosa = 'cono'; radio = 0.2; }
    else if (r >= 0.21 && r < 0.245 && E.comercio(c.x, c.z)) { cosa = 'silla'; radio = 0.28; choca = 0.8; }
    else if (r >= 0.25 && r < 0.262 && antiguo && c.franja >= 0.9) { cosa = 'tocon'; radio = 0.24; choca = 0.4; }
    if (cosa) {
      const d = 0.14 + radio + (s(43) * Math.max(0, Math.min(0.3, c.franja - 2 * radio - 0.14))), p = punto(d);
      if (c.total - d - radio >= 1.2 && vale(p, radio) && !E.estorba(p[0], p[2], radio)) { anota(cosa, p, d, radio, choca); dibuja(M, cosa, p, c, tx, tz, s); }
    }
    // maceteros: atrás, contra el cierro, angostos
    if (s(44) < (grupo === 0 ? 0.14 : 0.08)) {
      const d = c.total - 0.07, p = punto(d, (s(45) - 0.5) * 1.6);
      if (c.total >= 1.55 && vale(p, 0.15) && !E.estorba(p[0], p[2], 0.15)) {
        anota('macetero', p, d, 0.16);
        const g = de([GREDA, GREDA, GRIS, NEGRO], s(46));
        M.cono(p[0], p[1] - 0.02, p[2], 0.1, 0.15, 0.27, g, MEDIO, 6);
        for (const [ex, ez] of [[1, 0], [0.5, 0.87], [-0.5, 0.87]]) M.plano([p[0], p[1] + 0.4, p[2]], ex, ez, 0.36, 0.34, 'ligustro', [0.04, 0.1, 0.025], MEDIO);
      }
    }
  }
}
function dibuja(M, cosa, p, c, tx, tz, s) {
  const [x, y, z] = p, { nx, nz } = c;
  if (cosa === 'neumatico') { // medio enterrado, pintado
    const col = de([BLANCO, AMARILLO, VERDE, ROJO, AZUL], s(50)), N = 10;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI, b = (i + 1) / N * Math.PI, P = (g, r, e) => [x + tx * Math.cos(g) * r + nx * e, y + Math.sin(g) * r - 0.03, z + tz * Math.cos(g) * r + nz * e];
      M.quad(P(a, 0.3, -0.09), P(a, 0.3, 0.09), P(b, 0.3, 0.09), P(b, 0.3, -0.09), [tx * Math.cos(a), Math.sin(a), tz * Math.cos(a)], 'liso', col, LEJOS);
      for (const e of [-0.09, 0.09]) M.quad(P(a, 0.17, e), P(a, 0.3, e), P(b, 0.3, e), P(b, 0.17, e), [nx * Math.sign(e), 0, nz * Math.sign(e)], 'liso', col, LEJOS);
    }
  } else if (cosa === 'bolones') {
    for (let i = 0; i < 3; i++) { const u = (i - 1) * 0.28, r = 0.13 + 0.05 * s(51 + i), k = s(54) < 0.4 ? BLANCO : PIEDRA; M.bulto(x + tx * u, y - 0.03, z + tz * u, r, r * 1.5, k, LEJOS, s(55 + i)); }
  } else if (cosa === 'bolsas') {
    const k = -LEJOS; // solo de tarde y noche
    for (let i = 0, n = 2 + Math.floor(s(56) * 2.4); i < n; i++) { const u = (i % 2 ? 1 : -1) * 0.13 * Math.ceil(i / 2), col = de([NEGRO, NEGRO, [0.02, 0.05, 0.12], [0.05, 0.11, 0.05], [0.5, 0.5, 0.52]], s(57 + i)); M.bulto(x + tx * u + nx * (i === 3 ? 0.1 : 0), y - 0.02 + (i === 3 ? 0.2 : 0), z + tz * u + nz * (i === 3 ? 0.1 : 0), 0.19, 0.34 + 0.1 * s(61 + i), col, k, s(65 + i), 'liso', 0.32); }
  } else if (cosa === 'contenedor') {
    const col = de([[0.022, 0.024, 0.027], [0.016, 0.085, 0.035], [0.02, 0.07, 0.25]], s(58));
    M.caja([x, y + 0.08, z], -nx, -nz, 0.55, 0.85, 0.6, col, -LEJOS); M.caja([x, y + 0.93, z], -nx, -nz, 0.62, 0.09, 0.68, [col[0] * 1.3, col[1] * 1.3, col[2] * 1.3], -LEJOS);
    for (const u of [-0.22, 0.22]) M.caja([x + tx * u + nx * 0.2, y, z + tz * u + nz * 0.2], -nx, -nz, 0.07, 0.16, 0.16, NEGRO, -LEJOS);
  } else if (cosa === 'carton') {
    for (let i = 0; i < 4; i++) { const g = (s(70 + i) - 0.5) * 0.5, co = Math.cos(g), si = Math.sin(g); M.piso([x + (s(74 + i) - 0.5) * 0.14, y + 0.02 + i * 0.035, z], tx * co - tz * si, tz * co + tx * si, 0.6 - i * 0.04, 0.42, 'carton', [CARTON[0] * (1 - 0.1 * (i % 2)), CARTON[1], CARTON[2]], LEJOS); }
    M.plano([x + nx * 0.18, y + 0.25, z + nz * 0.18], -nx, -nz, 0.55, 0.44, 'carton', CARTON, LEJOS, 0.12);
  } else if (cosa === 'sacos') {
    for (let i = 0; i < 3; i++) { const u = (i - 1) * 0.24, col = de([[0.52, 0.52, 0.5], [0.45, 0.4, 0.28], [0.22, 0.3, 0.36]], s(80)); M.bulto(x + tx * u + nx * (i === 1 ? 0.07 : 0), y - 0.02, z + tz * u + nz * (i === 1 ? 0.07 : 0), 0.19, 0.36 + 0.1 * s(81 + i), col, LEJOS, s(84 + i), 'liso', 0.7); }
    for (let i = 0; i < 4; i++) M.bulto(x + tx * (s(90 + i) - 0.5) * 0.6 - nx * 0.12, y - 0.02, z + tz * (s(90 + i) - 0.5) * 0.6 - nz * 0.12, 0.07, 0.08, de([PIEDRA, GREDA], s(94 + i)), MEDIO, s(98 + i));
  } else if (cosa === 'cono') {
    M.caja([x, y, z], nx, nz, 0.34, 0.04, 0.34, NEGRO, LEJOS); M.cono(x, y + 0.04, z, 0.13, 0.08, 0.24, NARANJA, LEJOS, 6, false); M.cono(x, y + 0.28, z, 0.08, 0.06, 0.11, BLANCO, LEJOS, 6, false); M.cono(x, y + 0.39, z, 0.06, 0.03, 0.16, NARANJA, LEJOS, 6, true);
  } else if (cosa === 'silla') { // la del cuidador de autos
    const col = de([BLANCO, [0.02, 0.07, 0.25], ROJO], s(59));
    M.caja([x, y + 0.42, z], -nx, -nz, 0.42, 0.04, 0.42, col, LEJOS);
    for (const [u, w] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) M.caja([x + tx * u + nx * w, y, z + tz * u + nz * w], -nx, -nz, 0.04, 0.42, 0.04, col, LEJOS);
    M.caja([x + nx * 0.19, y + 0.46, z + nz * 0.19], -nx, -nz, 0.42, 0.4, 0.035, col, LEJOS);
  } else if (cosa === 'tocon') {
    M.cono(x, y - 0.03, z, 0.24, 0.2, 0.3 + 0.12 * s(60), CAFE, LEJOS, 7, false);
    M.cono(x, y + 0.27 + 0.12 * s(60), z, 0.2, 0.19, 0.012, [0.32, 0.2, 0.09], LEJOS, 7, true);
  }
}
// La taza de un árbol parado en la vereda: tierra, baldosas quebradas y levantadas por las raíces, y hojas secas.
export function enArbol(M, x, z, sector, E) {
  const s = (k) => azar(x, z, k), y = E.cota(x, z); if (!(y > -1e9) || E.excluido(x, z)) return;
  if (s(100) < (sector.antiguo ? 0.55 : 0.22)) {
    M.anota({ t: 'taza', a: 'vereda', x, y: y + 0.008, z, d: null, r: 0 });
    M.piso([x, y + 0.008, z], 1, 0, 1.25, 1.25, 'quebrada', UNO, MEDIO);
    for (let i = 0; i < 4; i++) {
      const g = s(101 + i) * 6.28, r = 0.36 + 0.2 * s(105 + i), cx = x + Math.cos(g) * r, cz = z + Math.sin(g) * r, w = 0.13, ux = Math.cos(g), uz = Math.sin(g), alza = 0.03 + 0.06 * s(109 + i);
      if (!(E.cota(cx, cz) > -1e9) || E.enCalle(cx, cz, 0.1)) continue;
      const P = (i2, j2) => [cx + ux * i2 * w - uz * j2 * w, y + (i2 < 0 ? alza : 0.012), cz + uz * i2 * w + ux * j2 * w];
      M.quad(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1), [ux * alza * 3, 0.95, uz * alza * 3], 'liso', [0.17, 0.16, 0.14], MEDIO);
      M.quad(P(-1, -1), P(-1, 1), [cx - ux * w - uz * w, y, cz - uz * w + ux * w], [cx - ux * w + uz * w, y, cz - uz * w - ux * w], [-ux, 0, -uz], 'liso', [0.09, 0.08, 0.07], MEDIO);
    }
  }
  if (s(113) < 0.45) {
    const g = s(114) * 6.28, cx = x + Math.cos(g) * 0.6, cz = z + Math.sin(g) * 0.6, cy = E.cota(cx, cz); if (!(cy > -1e9) || E.enCalle(cx, cz, 0.3)) return;
    M.anota({ t: 'hojas', a: 'vereda', x: cx, y: cy + 0.014, z: cz, d: null, r: 0 });
    M.piso([cx, cy + 0.014, cz], Math.cos(g), Math.sin(g), 1.3, 1.0, 'hojas', de([[0.22, 0.12, 0.03], [0.30, 0.19, 0.04], [0.14, 0.09, 0.04]], s(115)), MEDIO);
  }
}
// Esquina: donde el tramo termina y, dos metros más allá, hay otra calzada. Baldosa podotáctil y sumidero en la solera
// (el sumidero es lo único que se asoma a la calzada: 30 cm de rejilla plana).
export function enEsquina(M, q, E) {
  const [a, b] = q, largo = Math.hypot(b[0] - a[0], b[1] - a[1]); if (largo < 0.3) return;
  const tx = (b[0] - a[0]) / largo, tz = (b[1] - a[1]) / largo;
  for (const [f, sg] of [[0, -1], [1, 1]]) {
    const c = corte(q, f), d0 = c.franja + c.vereda / 2;
    if (c.total < 1.2 || !E.enCalle(c.x + c.nx * d0 + tx * sg * 2, c.z + c.nz * d0 + tz * sg * 2, 0) || E.excluido(c.x, c.z)) continue;
    const x = c.x + c.nx * d0 - tx * sg * 0.45, z = c.z + c.nz * d0 - tz * sg * 0.45, y = E.cota(x, z);
    if (y > -1e9 && !E.enCalle(x, z, 0.2) && c.vereda >= 1) { M.anota({ t: 'podotactil', a: 'vereda', x, y: y + 0.01, z, d: d0, r: 0 }); M.piso([x, y + 0.01, z], c.nx, c.nz, Math.min(1.2, c.vereda), 0.6, 'podo', UNO, MEDIO); }
    const u = -sg * 1.6, ex = c.x + tx * u, ez = c.z + tz * u;
    if (largo > 2 && azar(ex, ez, 120) < 0.6) {
      const yc = E.solera(ex, ez); M.anota({ t: 'sumidero', a: 'solera', x: ex, y: yc, z: ez, d: 0, r: 0 });
      M.plano([ex - c.nx * 0.012, yc + 0.06, ez - c.nz * 0.012], -c.nx, -c.nz, 0.6, 0.1, 'liso', NEGRO, MEDIO);
      M.piso([ex - c.nx * 0.17, yc + 0.015, ez - c.nz * 0.17], tx, tz, 0.62, 0.3, 'rejilla', UNO, MEDIO);
    }
  }
}

// ---------- postes ----------
// p: poste de postes.js (x, y, z, ax, az: hacia la calzada; H; brazo; marcas). Sus faroles de fierro no llevan nada.
const RUBROS = ['gasfiter', 'fletes', 'clases', 'electricista'];
export function enPoste(M, p, sector) {
  if (p.marcas & 4) return;
  const s = (k) => azar(p.x, p.z, k), alto = p.H * (p.marcas & 8 ? 1.3 : 1);
  const medio = (h) => { const f = (h / (p.marcas & 8 ? 1.3 : 1) + 0.4) / (p.H + 0.4); return [0.15 - 0.065 * f, 0.19 - 0.085 * f]; }; // a lo largo de la calle y hacia ella
  // cara 0: hacia la casa; 1: hacia la calzada; 2 y 3: a lo largo de la vereda
  const pega = (t, cual, h, w, al, slot, col, cae, l) => {
    const [a, b] = medio(h), nx = cual === 0 ? -p.ax : cual === 1 ? p.ax : cual === 2 ? -p.az : p.az, nz = cual === 0 ? -p.az : cual === 1 ? p.az : cual === 2 ? p.ax : -p.ax;
    const d = (cual < 2 ? b : a) + 0.008, c = [p.x + nx * d, p.y + h, p.z + nz * d];
    M.anota({ t, a: 'poste', x: c[0], y: c[1], z: c[2], d, p });
    M.plano(c, nx, nz, Math.min(w, (cual < 2 ? a : b) * 2.1), al, slot, col, l, cae);
  };
  if (s(130) < (sector.antiguo ? 0.65 : sector.grupo === 0 ? 0.18 : 0.48)) {
    for (let i = 0, n = 1 + Math.floor(s(131) * 3.5); i < n; i++) {
      const cual = Math.floor(s(132 + i) * 4), slot = s(136 + i) < 0.34 ? 'afiche1' : s(136 + i) < 0.67 ? 'afiche2' : 'roto';
      pega('afiche', cual, 1.25 + 0.75 * s(140 + i), 0.3, 0.38, slot, de([UNO, [0.9, 0.85, 0.5], [0.95, 0.6, 0.5], [0.6, 0.8, 0.9]], s(144 + i)), (s(148 + i) - 0.5) * 0.12, MEDIO);
    }
  }
  if (s(152) < (sector.grupo === 0 ? 0.05 : 0.2)) pega('rubro', s(153) < 0.5 ? 1 : 2, 2.35 + 0.3 * s(154), 0.36, 0.14, de(RUBROS, s(155)), UNO, (s(156) - 0.5) * 0.18, LEJOS);
  if (s(157) < 0.22) { // caja de telecomunicaciones, con su bajada
    const [, b] = medio(3.4), c = [p.x - p.ax * (b + 0.07), p.y + 3.2, p.z - p.az * (b + 0.07)];
    M.anota({ t: 'caja', a: 'poste', x: c[0], y: c[1], z: c[2], d: b + 0.07, p });
    M.caja(c, -p.ax, -p.az, 0.24, 0.4, 0.13, de([GRIS, NEGRO, GRISC], s(158)), LEJOS);
    M.caja([p.x - p.ax * (b + 0.02), p.y + 3.6, p.z - p.az * (b + 0.02)], -p.ax, -p.az, 0.03, 1.6, 0.03, NEGRO, LEJOS);
  }
  if (s(159) < 0.007 && alto > 8) { // zapatillas colgando del brazo de la luminaria
    const u = p.brazo * 0.5, x = p.x + p.ax * u, z = p.z + p.az * u, y = p.y + 8.47 * (p.marcas & 8 ? 1.3 : 1) - 0.04, col = de([BLANCO, NEGRO, ROJO, AZUL], s(160));
    M.anota({ t: 'zapatillas', a: 'brazo', x, y, z, p });
    for (const [k, l] of [[-0.11, 0.55], [0.13, 0.75]]) {
      M.plano([x - p.az * k / 2, y - l / 2, z + p.ax * k / 2], p.ax, p.az, 0.015, l, 'liso', BLANCO, LEJOS, k * 0.8);
      M.caja([x - p.az * k, y - l - 0.14, z + p.ax * k], p.ax, p.az, 0.11, 0.15, 0.27, col, LEJOS);
      M.caja([x - p.az * k + p.ax * 0.02, y - l - 0.17, z + p.ax * k + p.az * 0.02], p.ax, p.az, 0.115, 0.035, 0.31, BLANCO, LEJOS);
    }
  }
}
// ---------- nidos de cotorra en las palmeras del oriente y del sur (supuesto) ----------
export function enPalma(M, x, y, z, sc) {
  const s = (k) => azar(x, z, k), h = y + 1.93 * sc; if (s(170) >= 0.1 || sc < 1.5) return;
  M.anota({ t: 'nido', a: 'palma', x, y: h, z, sc, y0: y });
  M.bulto(x, h - 0.3, z, 0.42 + 0.15 * s(171), 0.6, [0.16, 0.12, 0.07], LEJOS, s(172), 'ramas');
}
// ---------- entrada de condominio con caseta (barreras.js) ----------
export function enCaseta(M, e, E) {
  const s = (k) => azar(e.x, e.z, k), lado = e.f & 8 ? -1 : 1, r = lado * (e.hw + 1.5), pt = (a, q) => [e.x + e.tx * a - e.tz * q, E.alto(e.x + e.tx * a - e.tz * q, e.z + e.tz * a + e.tx * q), e.z + e.tz * a + e.tx * q];
  const y0 = E.alto(e.x, e.z), c = pt(e.c - 0.82, r); c[1] = y0 + 0.95;
  M.anota({ t: 'numerocaseta', a: 'caseta', x: c[0], y: c[1], z: c[2], e });
  placa(M, c, -e.tx, -e.tz, 100 + Math.floor(s(180) * 9800), 0.3, 2.4);
  const libre = (p, k) => !E.enCalle(p[0], p[2], k) && !E.enCasa(p[0], p[2], null, k) && !E.excluido(p[0], p[2]);
  const cit = pt(-0.5, -lado * (e.hw + 0.55));
  if (libre(cit, 0.1)) {
    M.anota({ t: 'citofono', a: 'entrada', x: cit[0], y: cit[1], z: cit[2], r: 0.1 }); M.choques.push(cit[0], cit[1], cit[2], 0.09, 1.3);
    M.caja([cit[0], cit[1] - 0.05, cit[2]], -e.tx, -e.tz, 0.07, 1.1, 0.07, GRIS, LEJOS); M.caja([cit[0], cit[1] + 1.05, cit[2]], -e.tx, -e.tz, 0.16, 0.24, 0.1, GRISC, LEJOS, 'timbre', UNO);
  }
  for (const q of [r + lado * 1.35, -lado * (e.hw + 1.15)]) {
    const m = pt(e.c - 0.6, q); if (!libre(m, 0.3)) continue;
    M.anota({ t: 'maceton', a: 'entrada', x: m[0], y: m[1], z: m[2], r: 0.3 }); M.choques.push(m[0], m[1], m[2], 0.3, 0.9);
    M.cono(m[0], m[1] - 0.05, m[2], 0.24, 0.3, 0.55, GRISC, LEJOS, 6);
    M.bulto(m[0], m[1] + 0.45, m[2], 0.28, 0.5, [0.035, 0.09, 0.025], LEJOS, s(181));
  }
}
export { casa };
