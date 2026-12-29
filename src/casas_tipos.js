// Seis tipos de casa de uno y dos pisos, definidos mirando fotos libres de Ñuñoa, Providencia, La Florida y Puente Alto
// (lista en data/casas_tipos_creditos.csv). Todo se resuelve en el sombreador de las casas (props.js, TYPE 5): sin geometría
// ni llamadas de dibujo nuevas. El reparto es por comuna, tamaño y si la casa está pegada a otra: no es un dato de cada casa.
//   1 fachada continua antigua · 2 pareada de población · 3 de villa con antejardín · 4 chalet · 5 bungalow · 6 ampliada
// Fuera de las cuatro comunas (tipo 0) las casas se ven como antes.
import { COMUNAS } from './fachadas_datos.js';

// 0 Providencia · 1 Ñuñoa · 2 La Florida · 3 Puente Alto (límites de OSM) · -1 otra
const DE_GRUPO = [0, 1, -1, -1, 2, 3]; // los grupos de fachadas_datos.js
// Los lados de cada polígono, repartidos en franjas de 128 m de z: se pregunta por cada casa y solo cuentan los lados que cruzan su z.
const FRANJAS = COMUNAS.map(([, o]) => {
  const g = new Map();
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const ax = o[i][0], az = o[i][1], bx = o[j][0], bz = o[j][1];
    for (let k = Math.floor(Math.min(az, bz) / 128); k <= Math.floor(Math.max(az, bz) / 128); k++) { const l = g.get(k); if (l) l.push(ax, az, bx, bz); else g.set(k, [ax, az, bx, bz]); }
  }
  return g;
});
export function comunaDe(x, z) {
  const k = Math.floor(z / 128);
  for (let n = 0; n < FRANJAS.length; n++) {
    const l = FRANJAS[n].get(k); if (!l) continue;
    let c = false; for (let i = 0; i < l.length; i += 4) { const ax = l[i], az = l[i + 1], bx = l[i + 2], bz = l[i + 3]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; }
    if (c) return DE_GRUPO[COMUNAS[n][0]] ?? -1;
  }
  return -1;
}

// Peso de cada tipo (1 a 6), por comuna: [pegada, suelta]
const PESOS = [
  [[35, 0, 10, 50, 5, 0], [0, 0, 25, 55, 20, 0]],
  [[30, 10, 15, 30, 0, 15], [0, 0, 25, 35, 35, 5]],
  [[5, 45, 15, 0, 0, 35], [0, 0, 60, 5, 10, 25]],
  [[15, 45, 5, 0, 0, 35], [5, 15, 40, 0, 5, 35]],
];

// Casas pegadas: otra huella a menos de 0,8 m de alguna de las cuatro caras. B: edificios de la zona, de a 6 (x, z, largo, ancho, giro, pisos).
// Es un generador: armar la rejilla de una zona densa (45.000 huellas) no cabe en un cuadro. Al terminar entrega pegada(n).
export function* pegadas(B) {
  // Por huella, una sola vez: seno y coseno del giro, medio largo y medio ancho (con 0,2 m) y el cuadrado del radio que los
  // encierra. Cada una se anota en las celdas de 16 m que alcanza su radio: así cada pregunta mira unas pocas vecinas.
  // La rejilla son dos arreglos (dónde parte cada celda y sus huellas): armarla no crea listas ni deja basura.
  const C = 16, N = B.length / 6, F = new Float64Array(N * 5), caja = new Int32Array(N * 4);
  let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
  for (let n = 0, q = 0, c = 0; n < B.length; n += 6, q += 5, c += 4) {
    if (q % 20480 === 0) yield;
    const hx = B[n + 2] / 2 + 0.2, hz = B[n + 3] / 2 + 0.2; F[q] = Math.cos(-B[n + 4]); F[q + 1] = Math.sin(-B[n + 4]); F[q + 2] = hx; F[q + 3] = hz; F[q + 4] = (hx * hx + hz * hz) * 1.000001;
    const r = Math.sqrt(F[q + 4]) + 1e-6, x = B[n], z = B[n + 1];
    const a = caja[c] = Math.floor((x - r) / C), b = caja[c + 1] = Math.floor((x + r) / C), d = caja[c + 2] = Math.floor((z - r) / C), e = caja[c + 3] = Math.floor((z + r) / C);
    if (a < i0) i0 = a; if (b > i1) i1 = b; if (d < j0) j0 = d; if (e > j1) j1 = e;
  }
  yield;
  const ancho = N ? i1 - i0 + 1 : 0, alto = N ? j1 - j0 + 1 : 0, parte = new Int32Array(ancho * alto + 1);
  for (let c = 0; c < N * 4; c += 4) { if (c % 32768 === 0) yield; for (let i = caja[c] - i0; i <= caja[c + 1] - i0; i++) for (let j = caja[c + 2] - j0; j <= caja[c + 3] - j0; j++) parte[i * alto + j]++; }
  for (let k = 1; k <= ancho * alto; k++) parte[k] += parte[k - 1];
  yield;
  const huellas = new Int32Array(parte[ancho * alto]);
  for (let c = 0; c < N * 4; c += 4, c % 32768 === 0 && (yield)) for (let i = caja[c] - i0; i <= caja[c + 1] - i0; i++) for (let j = caja[c + 2] - j0; j <= caja[c + 3] - j0; j++) huellas[--parte[i * alto + j]] = (c / 4) * 6;
  const toca = (x, z, yo) => {
    const i = Math.floor(x / C) - i0, j = Math.floor(z / C) - j0; if (!(i >= 0 && j >= 0 && i < ancho && j < alto)) return false;
    for (let k = parte[i * alto + j], fin = parte[i * alto + j + 1]; k < fin; k++) {
      const n = huellas[k]; if (n === yo) continue;
      const dx = x - B[n], dz = z - B[n + 1], q = (n / 6) * 5; if (dx * dx + dz * dz > F[q + 4]) continue; // más lejos que su diagonal: no puede tocar
      const co = F[q], si = F[q + 1];
      // (y solo las de las nueve celdas de 40 m alrededor, como siempre)
      if (Math.abs(co * dx - si * dz) < F[q + 2] && Math.abs(si * dx + co * dz) < F[q + 3] && Math.abs(Math.floor(B[n] / 40) - Math.floor(x / 40)) <= 1 && Math.abs(Math.floor(B[n + 1] / 40) - Math.floor(z / 40)) <= 1) return true;
    }
    return false;
  };
  return (n) => {
    const co = Math.cos(-B[n + 4]), si = Math.sin(-B[n + 4]), hx = B[n + 2] / 2 + 0.6, hz = B[n + 3] / 2 + 0.6;
    return toca(B[n] + co * hx, B[n + 1] - si * hx, n) || toca(B[n] - co * hx, B[n + 1] + si * hx, n) || toca(B[n] + si * hz, B[n + 1] + co * hz, n) || toca(B[n] - si * hz, B[n + 1] - co * hz, n);
  };
}

// Tipo (0: como antes) y pisos. u, w: dos sorteos en [0, 1). sinDato: los pisos son estimados y el tipo puede fijarlos.
export function casaDe(x, z, { area, pisos, pegada, sinDato, u, w }) {
  const com = comunaDe(x, z); if (com < 0 || pisos > 2 || area > 420 || area < 16) return { tipo: 0, pisos };
  const p = PESOS[com][pegada ? 0 : 1].slice();
  if (area < 65) { p[1] += p[3] + p[4]; p[3] = p[4] = 0; if (com >= 2) p[5] *= 1.4; }
  if (area > 170) { p[1] *= 0.6; p[3] *= 1.3; p[4] *= 1.5; } // huella grande en población: varias pareadas fundidas
  if (pisos > 1) p[4] = 0;
  let s = u * p.reduce((m, e) => m + e, 0), t = 0; while (t < 5 && s >= p[t]) s -= p[t++];
  const tipo = t + 1;
  if (sinDato) { if (tipo === 6 || (tipo === 4 && w < 0.65) || (tipo === 3 && w < 0.3) || (tipo === 1 && w < 0.25)) pisos = 2; else if (tipo === 5) pisos = 1; }
  return { tipo, pisos };
}

// Pendiente del techo de cada tipo (multiplica el prisma de la casa) para el vertex shader.
export const TECHO_GLSL = /* glsl */ `
float techoTipo(int t, float Wd, float antes) {
  if (t == 0) return antes;
  float k = t == 1 ? 0.18 : t == 2 ? 0.42 : t == 3 ? 0.78 : t == 4 ? 1.35 : t == 5 ? 0.55 : 0.28;
  return min(1.3, Wd / 5.4) * k;
}`;

// Fachada. a: metros a lo largo del muro; up: pisos sobre la base (0..fl); tw: alto 0..1; aw: metros por píxel; visto: el muro
// trae un tono visto en foto (base) y manda sobre los del tipo. Devuelve el color del muro y deja en roof el del techo.
export const CASAS_GLSL = /* glsl */ `
float tramo(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
float azarC(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Clases 6, 7 y 9 de epoca.js: un muro por casa mirada en fotos (Mapillary, CC BY-SA 4.0), así la proporción de colores es la vista.
// Cada tono se midió en recortes al sol (investigacion/sectores/epoca_3).
const vec3 EP_M6[21] = vec3[21](vec3(0.753, 0.701, 0.665), vec3(0.509, 0.296, 0.162), vec3(0.753, 0.701, 0.665), vec3(0.319, 0.527, 0.644), vec3(0.509, 0.296, 0.162), vec3(0.509, 0.209, 0.178), vec3(0.509, 0.434, 0.300), vec3(0.509, 0.434, 0.300), vec3(0.392, 0.456, 0.328), vec3(0.509, 0.434, 0.300), vec3(0.509, 0.209, 0.178), vec3(0.753, 0.701, 0.665), vec3(0.753, 0.701, 0.665), vec3(0.130, 0.080, 0.050), vec3(0.392, 0.205, 0.144), vec3(0.509, 0.392, 0.262), vec3(0.509, 0.434, 0.300), vec3(0.509, 0.209, 0.178), vec3(0.753, 0.701, 0.665), vec3(0.753, 0.701, 0.665), vec3(0.753, 0.701, 0.665));
const vec3 EP_M7[27] = vec3[27](vec3(0.509, 0.392, 0.262), vec3(0.509, 0.434, 0.300), vec3(0.753, 0.701, 0.665), vec3(0.198, 0.072, 0.065), vec3(0.753, 0.701, 0.665), vec3(0.515, 0.485, 0.397), vec3(0.753, 0.701, 0.665), vec3(0.130, 0.080, 0.050), vec3(0.509, 0.209, 0.178), vec3(0.753, 0.701, 0.665), vec3(0.753, 0.701, 0.665), vec3(0.515, 0.485, 0.397), vec3(0.509, 0.209, 0.178), vec3(0.753, 0.701, 0.665), vec3(0.515, 0.485, 0.397), vec3(0.509, 0.209, 0.178), vec3(0.753, 0.701, 0.665), vec3(0.509, 0.434, 0.300), vec3(0.319, 0.527, 0.644), vec3(0.198, 0.072, 0.065), vec3(0.198, 0.072, 0.065), vec3(0.753, 0.701, 0.665), vec3(0.509, 0.392, 0.262), vec3(0.753, 0.701, 0.665), vec3(0.198, 0.072, 0.065), vec3(0.119, 0.238, 0.381), vec3(0.753, 0.701, 0.665));
const vec3 EP_M9[15] = vec3[15](vec3(0.509, 0.434, 0.300), vec3(0.753, 0.701, 0.665), vec3(0.509, 0.392, 0.262), vec3(0.198, 0.072, 0.065), vec3(0.509, 0.392, 0.262), vec3(0.753, 0.701, 0.665), vec3(0.515, 0.485, 0.397), vec3(0.753, 0.701, 0.665), vec3(0.061, 0.059, 0.054), vec3(0.509, 0.434, 0.300), vec3(0.753, 0.701, 0.665), vec3(0.198, 0.072, 0.065), vec3(0.753, 0.701, 0.665), vec3(0.392, 0.456, 0.328), vec3(0.509, 0.209, 0.178));
const vec3 EP_TC[15] = vec3[15](vec3(0.318, 0.249, 0.196), vec3(0.439, 0.216, 0.167), vec3(0.363, 0.246, 0.098), vec3(0.205, 0.153, 0.156), vec3(0.153, 0.050, 0.038), vec3(0.258, 0.205, 0.156), vec3(0.125, 0.058, 0.040), vec3(0.300, 0.205, 0.168), vec3(0.191, 0.102, 0.091), vec3(0.227, 0.261, 0.346), vec3(0.362, 0.236, 0.196), vec3(0.235, 0.089, 0.065), vec3(0.125, 0.091, 0.065), vec3(0.165, 0.133, 0.086), vec3(0.328, 0.216, 0.168));
vec3 gMuro; // el muro liso de la casa, para su hastial
vec3 casaTipo(int t, float a, float up, float tw, float fl, float v, float aw, float speck, bool visto, bool conTecho, vec3 base, inout vec3 roof, bool ep, int cl) { // cl: 1, 2 y 4 son las clases 6, 7 y 9 de epoca.js; 0 el resto
  float P = ep && t == 1 ? 3.9 : 3.0; // m por piso; el adobe de fachada continua (clase 5 de epoca.js) tiene el piso más alto
  float y = up * P, piso = floor(min(up, fl - 0.001)), yy = y - piso * P, ay = fwidth(y) * 0.8 + 1e-3, ax = aw * 0.8;
  float s = fract(v * 17.31), s2 = fract(v * 29.77), s3 = fract(v * 53.13), cerca = 1.0 - smoothstep(0.03, 0.12, aw);
  float unidad = t == 2 ? 5.4 : t == 1 ? 7.2 : 60.0, au = a + v * 11.0, iu = floor(au / unidad), ru = azarC(iu + floor(v * 61.0)); // casas en tira: cada una con su pintura
  if ((t == 1 || t == 2) && !(ep && t == 2)) { s = fract(s + ru); s2 = fract(s2 + ru * 3.7); } // ep: un color por casa, también en costados y medianeras
  vec3 muro, marco = vec3(0.66, 0.65, 0.61), puerta = vec3(0.15, 0.095, 0.06), pie, fierro = vec3(0.02, 0.022, 0.022);
  if (t == 1) muro = s < 0.2 ? vec3(0.47, 0.33, 0.13) : s < 0.38 ? vec3(0.36, 0.14, 0.085) : s < 0.54 ? vec3(0.27, 0.40, 0.47) : s < 0.72 ? vec3(0.53, 0.49, 0.38) : s < 0.86 ? vec3(0.27, 0.36, 0.24) : vec3(0.62, 0.61, 0.57);
  else if (t == 2) muro = s < 0.24 ? vec3(0.56, 0.47, 0.22) : s < 0.44 ? vec3(0.62, 0.61, 0.56) : s < 0.6 ? vec3(0.30, 0.43, 0.52) : s < 0.74 ? vec3(0.54, 0.30, 0.22) : s < 0.88 ? vec3(0.38, 0.47, 0.34) : vec3(0.40, 0.39, 0.37);
  else if (t == 3) muro = s < 0.35 ? vec3(0.62, 0.58, 0.49) : s < 0.55 ? vec3(0.52, 0.43, 0.29) : s < 0.7 ? vec3(0.66, 0.65, 0.61) : s < 0.85 ? vec3(0.45, 0.24, 0.15) : vec3(0.40, 0.40, 0.38);
  else if (t == 4) muro = s < 0.45 ? vec3(0.68, 0.66, 0.60) : s < 0.7 ? vec3(0.56, 0.49, 0.34) : s < 0.82 ? vec3(0.36, 0.44, 0.49) : s < 0.92 ? vec3(0.46, 0.22, 0.14) : vec3(0.40, 0.40, 0.38);
  else if (t == 5) muro = s < 0.35 ? vec3(0.58, 0.51, 0.34) : s < 0.6 ? vec3(0.64, 0.61, 0.53) : s < 0.8 ? vec3(0.34, 0.15, 0.09) : vec3(0.46, 0.44, 0.39);
  else muro = s < 0.25 ? vec3(0.60, 0.58, 0.52) : s < 0.45 ? vec3(0.50, 0.40, 0.19) : s < 0.62 ? vec3(0.32, 0.42, 0.50) : s < 0.78 ? vec3(0.48, 0.28, 0.22) : vec3(0.40, 0.39, 0.36);
  if (visto) muro = base;
  bool vista = false; // ep: clase 1 de epoca.js, con la paleta gastada y la hilada de casas_puente_alto (data/conjuntos)
  if (ep && t == 2) {
    vista = s < 0.18;
    muro = vista ? vec3(0.195, 0.054, 0.034) : s < 0.34 ? vec3(0.515, 0.181, 0.114) : s < 0.42 ? vec3(0.305, 0.065, 0.045) : s < 0.56 ? vec3(0.565, 0.205, 0.133)
      : s < 0.66 ? vec3(0.181, 0.045, 0.045) : s < 0.76 ? vec3(0.503, 0.305, 0.107) : s < 0.86 ? vec3(0.604, 0.515, 0.352) : s < 0.92 ? vec3(0.456, 0.216, 0.181)
      : s < 0.97 ? vec3(0.617, 0.591, 0.527) : vec3(0.332, 0.296, 0.254);
    float n = azarC(floor(a / 1.3) + floor(y / 0.9) * 17.0 + v * 31.0) * 0.4 + speck * 0.6, lum = dot(muro, vec3(0.3, 0.59, 0.11));
    muro = mix(muro, vec3(lum), 0.05 + 0.12 * n) * (0.9 + 0.17 * n); // gastado por el sol
    gMuro = muro; // sin las hiladas: en el hastial la altura no corre y saldrían rayas verticales
    float fy = y / 0.095, fila = floor(fy), uu = a / 0.29 + 0.5 * mod(fila, 2.0);
    float j = max(1.0 - smoothstep(0.0, 0.07 + ay / 0.095, min(fract(fy), 1.0 - fract(fy))), 1.0 - smoothstep(0.0, 0.035 + ax / 0.29, min(fract(uu), 1.0 - fract(uu)))) * cerca;
    if (vista) muro = mix(muro * mix(1.0, 0.86 + 0.28 * azarC(floor(uu) + fila * 31.0), cerca), vec3(0.3, 0.29, 0.26), j * 0.75); // hilada de ladrillo
    else muro *= 1.0 - 0.08 * j; // la hilada se adivina bajo la pintura
    if (!conTecho) roof = s2 < 0.35 ? vec3(0.195, 0.195, 0.188) : s2 < 0.6 ? vec3(0.098, 0.1, 0.098) : s2 < 0.88 ? vec3(0.162, 0.051, 0.032) : vec3(0.305, 0.305, 0.287);
  }
  if (ep && t == 1) // adobe de fachada continua (fotos 87, 92, 101 y 104 de fotos_epocas): estuco crema, blanco, celeste, amarillo o rojo oscuro, cada vecina distinta
    muro = s < 0.28 ? vec3(0.617, 0.591, 0.527) : s < 0.54 ? vec3(0.604, 0.515, 0.352) : s < 0.68 ? vec3(0.27, 0.40, 0.47) : s < 0.82 ? vec3(0.604, 0.434, 0.162) : s < 0.94 ? vec3(0.36, 0.14, 0.085) : vec3(0.456, 0.216, 0.181);
  if (!conTecho && !(ep && t == 2)) roof = t == 4 ? (s2 < 0.6 ? vec3(0.23, 0.085, 0.052) : vec3(0.12, 0.09, 0.075)) : t == 3 || t == 5 ? (s2 < 0.6 ? vec3(0.27, 0.11, 0.065) : vec3(0.12, 0.12, 0.13)) : t == 6 ? (s2 < 0.6 ? vec3(0.34, 0.35, 0.36) : vec3(0.22, 0.12, 0.075)) : (s2 < 0.7 ? vec3(0.27, 0.28, 0.28) : vec3(0.23, 0.11, 0.08));
  if (cl > 0) {
    muro = cl == 1 ? EP_M6[int(s * 21.0)] : cl == 2 ? EP_M7[int(s * 27.0)] : EP_M9[int(s * 15.0)];
    if (!conTecho) roof = EP_TC[int(s2 * 15.0)];
  }
  pie = muro * 0.62;
  if (ep && t == 1) pie = s2 < 0.35 ? vec3(0.25, 0.07, 0.05) : s2 < 0.6 ? vec3(0.24, 0.23, 0.21) : muro * 0.55; // zócalo de otro color

  // Vanos: módulo (m), medio ancho de la ventana, antepecho y dintel (m sobre el piso), dónde va la puerta
  float mod_ = 3.4, hw = 0.6, y0 = 1.3, y1 = 2.45, cada = 3.0, dhw = 0.45, dy = 2.6, rejas = 0.4, hojas = 2.0;
  if (t == 1) { mod_ = 2.4; hw = 0.45; y0 = 1.05; y1 = 2.75; cada = 3.0; dhw = 0.55; dy = 2.85; rejas = 0.6; if (ep) { hw = 0.42; y0 = 1.3; y1 = 3.3; dy = 3.2; rejas = 1.0; } } // adobe: ventana alta y angosta con protección, puerta alta
  else if (t == 2) { mod_ = 2.7; hw = piso > 0.5 ? 0.5 : 0.65; y0 = 1.4; y1 = 2.4; cada = 2.0; dhw = 0.42; rejas = 0.92; marco = s3 < 0.5 ? marco : muro * 0.55; puerta = s3 < 0.33 ? vec3(0.16, 0.08, 0.05) : s3 < 0.66 ? vec3(0.04, 0.045, 0.05) : vec3(0.06, 0.11, 0.17); }
  else if (t == 3) { mod_ = 3.5; hw = piso > 0.5 ? 0.7 : 1.05; y0 = 1.25; y1 = 2.45; hojas = 3.0; rejas = 0.35; }
  else if (t == 4) { mod_ = 3.0; hw = 0.5; y0 = 1.2; y1 = 2.5; rejas = 0.25; marco = s3 < 0.6 ? vec3(0.68, 0.67, 0.63) : vec3(0.08, 0.05, 0.035); puerta = s3 < 0.4 ? vec3(0.05, 0.10, 0.065) : puerta; }
  else if (t == 5) { mod_ = 4.3; hw = 1.3; y0 = 1.25; y1 = 2.4; hojas = 3.0; rejas = 0.3; dhw = 0.5; }
  else { mod_ = 2.9; hw = 0.55; y0 = 1.4; y1 = 2.35; cada = 3.0; rejas = 0.85; puerta = vec3(0.05, 0.055, 0.06); }

  if (cl > 0) { hw = t == 3 && piso > 0.5 ? 0.65 : 0.8; hojas = 2.0; rejas = 0.7; } // ventanas más chicas y casi siempre con protección
  if (cl == 4) { hw = 0.5; y0 = 1.1; y1 = 2.65; } // ventanas altas de las casas antiguas

  float m = a / mod_ + v * 3.0, im = floor(m), x = (fract(m) - 0.5) * mod_, h = azarC(im * 3.1 + piso * 7.7 + v * 78.233);
  float esPuerta = piso < 0.5 && mod(im + floor(s3 * 7.0), cada) < 0.5 ? 1.0 : 0.0;
  bool arriba = t == 6 && piso > 0.5; // lo ampliado: otro material y ventanas chicas puestas donde cupieron
  if (arriba) {
    mod_ = 2.3; m = a / mod_ + v * 5.0; im = floor(m); h = azarC(im * 5.3 + v * 41.0);
    x = (fract(m) - 0.5) * mod_ - (h - 0.5) * 0.7; hw = h < 0.2 ? 0.0 : 0.3 + 0.25 * fract(h * 7.0); y0 = 1.0 + 0.3 * fract(h * 13.0); y1 = y0 + 0.75; rejas = 0.3;
    if (s2 < 0.4) muro = vec3(0.20, 0.11, 0.06) * (0.85 + 0.3 * speck) * (1.0 - 0.3 * cerca * step(fract(y / 0.2), 0.12)); // tablas
    else if (s2 < 0.75) muro = vec3(0.34, 0.36, 0.37) * (1.0 - 0.22 * cerca * step(fract(a / 0.25), 0.35));             // calamina parada
    else muro = vec3(0.42, 0.41, 0.38) * (1.0 - 0.3 * cerca * step(fract(a / 1.2), 0.012));                              // fibrocemento sin pintar
    marco = muro * 0.55;
  }
  // La villa de dos pisos a menudo lleva el primero de ladrillo y el segundo pintado
  if (t == 3 && cl == 0 && !visto && fl > 1.5 && s2 > 0.55 && piso < 0.5) muro = vec3(0.36, 0.16, 0.09) * (1.0 - 0.25 * cerca * step(fract(y / 0.09), 0.16));

  if (!(ep && t == 2)) gMuro = muro;
  vec3 wc = muro * (0.88 + 0.12 * tw) * (0.94 + 0.12 * speck);
  if (t == 1) { // zócalo alto pintado, cornisa y antetecho liso
    float zh = ep ? 0.9 : 1.25; wc = mix(wc, pie, 1.0 - smoothstep(zh - ay, zh + ay, y));
    float alto = fl * P;
    wc = mix(wc, muro * 0.9, smoothstep(alto - 0.3 - ay, alto - 0.3 + ay, y));
    wc = mix(wc, vec3(0.62, 0.60, 0.55), tramo(alto - 0.42, alto - 0.24, y, ay));
    wc *= 1.0 - 0.35 * tramo(alto - 0.52, alto - 0.42, y, ay);
  } else {
    wc *= 1.0 - 0.28 * (1.0 - smoothstep(0.75, 0.9, y));
    wc *= 1.0 - (t == 5 ? 0.45 : 0.22) * smoothstep(fl * P - (t == 5 ? 0.55 : 0.25), fl * P - 0.05, y); // sombra del alero; el bungalow lo tiene ancho
  }
  if (t == 4 && piso < 0.5) { // zócalo de piedra o ladrillo
    vec3 lad = s2 < 0.5 ? vec3(0.22, 0.20, 0.17) : vec3(0.30, 0.13, 0.08);
    wc = mix(wc, lad * (1.0 + cerca * 0.5 * (azarC(floor(a / 0.4) + floor(y / 0.2) * 9.0) - 0.5)), 1.0 - smoothstep(1.0 - ay, 1.0 + ay, y));
  }
  // Ventana
  float hay = 1.0 - (esPuerta > 0.5 ? 1.0 : 0.0);
  float tope = y1; if (t == 4 && piso < 0.5 && s3 > 0.45) tope = y1 + 0.28 * sqrt(max(0.0, 1.0 - x * x / (hw * hw + 1e-3))); // de medio punto
  float win = tramo(-hw, hw, x, ax) * tramo(y0, tope, yy, ay) * hay;
  float cerco = tramo(-hw - 0.09, hw + 0.09, x, ax) * tramo(y0 - 0.1, tope + 0.1, yy, ay) * hay;
  wc = mix(wc, marco, clamp(cerco - win, 0.0, 1.0));
  if (t == 4 && s2 < 0.7) { // postigos de madera a los lados
    float postigo = tramo(hw + 0.09, hw + 0.52, abs(x), ax) * tramo(y0, y1, yy, ay) * hay;
    wc = mix(wc, (s3 < 0.5 ? vec3(0.045, 0.11, 0.07) : vec3(0.13, 0.07, 0.04)) * (1.0 - 0.3 * cerca * step(fract(yy / 0.11), 0.3)), postigo);
  }
  vec3 vidrio = mix(vec3(0.03, 0.04, 0.05), vec3(0.15, 0.19, 0.24), smoothstep(y0, y1, yy) * 0.8);
  vidrio = mix(vidrio, t == 2 || t == 6 ? vec3(0.42, 0.35, 0.28) : vec3(0.40, 0.39, 0.34), step(0.6, fract(h * 9.7)) * 0.65); // cortinas
  float ancho = 2.0 * hw / hojas, div = 1.0 - smoothstep(0.02, 0.035 + ax, abs(fract((x + hw) / ancho + 0.5) - 0.5) * ancho);
  if (t == 1 || t == 4) div = max(div, 1.0 - smoothstep(0.015, 0.03 + ay, abs(yy - y1 + 0.42))); // montante
  vidrio = mix(vidrio, marco, div * cerca);
  wc = mix(wc, vidrio, win * 0.95);
  if (fract(h * 3.3 + s3) < rejas && piso < 1.5) { // protecciones de fierro, algo más anchas que el vano
    float caja = tramo(-hw - 0.06, hw + 0.06, x, ax) * tramo(y0 - 0.05, y1 + 0.05, yy, ay) * hay;
    float raya = max(step(fract(x / 0.14), 0.16), step(abs(yy - (y0 + y1) * 0.5), 0.025));
    wc = mix(wc, s2 < 0.25 && t == 2 ? vec3(0.55, 0.54, 0.50) : fierro, caja * mix(0.28, raya, cerca) * 0.9);
  }
  // Puerta, con su alero en las casas de villa
  if (esPuerta > 0.5 && !arriba) {
    float d = tramo(-dhw, dhw, x, ax) * (1.0 - smoothstep(dy - ay, dy + ay, y));
    float dm = tramo(-dhw - 0.1, dhw + 0.1, x, ax) * (1.0 - smoothstep(dy + 0.1 - ay, dy + 0.1 + ay, y));
    wc = mix(wc, t == 1 || t == 4 ? marco : muro * 0.6, clamp(dm - d, 0.0, 1.0));
    wc = mix(wc, puerta * (0.85 + 0.3 * azarC(floor(x / 0.18))), d);
    if (t == 1) wc = mix(wc, vidrio, tramo(-dhw + 0.1, dhw - 0.1, x, ax) * tramo(dy - 0.55, dy - 0.12, y, ay)); // sobreluz
    if (t == 3 || t == 4) { wc = mix(wc, roof * 0.9, tramo(-dhw - 0.45, dhw + 0.45, x, ax) * tramo(dy + 0.14, dy + 0.36, y, ay)); wc *= 1.0 - 0.3 * tramo(-dhw - 0.4, dhw + 0.4, x, ax) * tramo(dy - 0.2, dy + 0.14, y, ay); }
  }
  if (t == 5 && !ep && cl == 0) { // clase 3 de epoca.js (fotos 14, 18, 20 y 21): sin corredor, que no sale en las fotos. Corredor con dos pilares en un tramo de cada tres
    if (mod(im + floor(s2 * 5.0), 3.0) < 0.5) {
      float hueco = tramo(-1.75, 1.75, x, ax) * (1.0 - smoothstep(2.6 - ay, 2.6 + ay, y));
      wc = mix(wc, wc * 0.42, hueco);
      wc = mix(wc, vec3(0.66, 0.64, 0.58), hueco * tramo(1.45, 1.65, abs(x), ax));
    }
  }
  // Raya entre casa y casa de una tira
  if (t == 1 || t == 2) wc *= 1.0 - 0.35 * (1.0 - smoothstep(0.03, 0.06 + aw, min(fract(au / unidad), 1.0 - fract(au / unidad)) * unidad));
  if (t == 6 && fl > 1.5) wc *= 1.0 - 0.4 * tramo(P - 0.05, P + 0.1, y, ay); // la junta de la ampliación
  return wc;
}`;
