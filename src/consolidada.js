// El frente del colegio del modo historia (Escuela Consolidada Dávila) según diez fotos de Mapillary de 2017 y 2024 (CC BY-SA 4.0):
// muro de 2,1 m con pilares cada 5,5 m, grafitis de lado a lado, malla de cancha encima, vereda de adocreto de la solera al muro,
// jardineras largas de hormigón, pimientos y edificios de un piso. Medidas sacadas de las fotos, con un error de unos 20 cm en
// alto y de varios metros a lo largo. Los grafitis llevan letras inventadas: los de verdad son obra de alguien.
import * as THREE from 'three';

const MURO = [12157.2, 50495.9, 12108.0, 50620.0, 12096.9, 50647.9, 12082.9, 50683.2]; // la línea de la reja, de OpenStreetMap
export const esColegio = (x, z) => Math.hypot(x - 12115, z - 50570) < 45;
// Edificios que en las fotos apenas asoman sobre el muro: un piso. El mapa no trae pisos y se les suponían seis metros.
export const unPiso = (x, z) => x > 12092 && Math.hypot(x - 12108, z - 50566) < 46;
// Metros desde (x, z) hasta el muro caminando hacia (nx, nz); 0 si no lo encuentra cerca.
export function hastaMuro(x, z, nx, nz) {
  if (x < 12060 || x > 12190 || z < 50480 || z > 50700) return 0;
  for (let i = 0; i < MURO.length - 2; i += 2) {
    const ex = MURO[i + 2] - MURO[i], ez = MURO[i + 3] - MURO[i + 1], D = nx * ez - nz * ex; if (Math.abs(D) < 1e-6) continue;
    const ax = MURO[i] - x, az = MURO[i + 1] - z, t = (ax * ez - az * ex) / D, s = (ax * nz - az * nx) / D;
    if (t > 0.5 && t < 16 && s >= -0.02 && s <= 1.02) return t;
  }
  return 0;
}
// ¿Árbol de la vereda del colegio? Ahí son pimientos.
export const conPimientos = (x, z) => x > 12080 && x < 12175 && z > 50490 && z < 50690 && hastaMuro(x, z, -0.93, -0.368) > 0;

const PIEDRA = [0.215, 0.165, 0.125], AZUL = [0.115, 0.235, 0.40], TURQUESA = [0.17, 0.33, 0.28], HORM = [0.30, 0.285, 0.255], REMATE = [0.36, 0.27, 0.16], FIERRO = [0.03, 0.032, 0.034], LATA = [0.33, 0.33, 0.325];
const PASO = 5.5, ALTO = 2.1, MALLA = 4.2, REAL = [12138.6, 50542.7]; // REAL: el portón gris que se ve en la foto
export const JARDINERAS = [[12116.3, 50599], [12134.4, 50553.4], [12143.0, 50531.8]];

// h: { pano, bloque, quad, Y, GRAFITI, LISO, MALLA, PANEL, x0, z0 }. Un tramo de muro de a a b (metros desde el inicio de s).
export function muro(M, h, s, a, b) {
  const { pano, bloque, Y, x0, z0 } = h, l = Math.hypot(s[2] - s[0], s[3] - s[1]), dx = (s[2] - s[0]) / l, dz = (s[3] - s[1]) / l, giro = Math.atan2(dz, dx);
  const X = (t) => s[0] - x0 + dx * t, Z = (t) => s[1] - z0 + dz * t, real = (REAL[0] - s[0]) * dx + (REAL[1] - s[1]) * dz, hayReal = Math.abs((REAL[0] - s[0]) * dz - (REAL[1] - s[1]) * dx) < 3;
  const T = [a]; for (let k = Math.floor(a / PASO * 2) + 1; k * PASO / 2 < b; k++) if (k * PASO / 2 - a > 0.3 && b - k * PASO / 2 > 0.3) T.push(k * PASO / 2); T.push(b);
  for (let i = 0; i < T.length; i++) {
    const t = T[i], x = X(t), z = Z(t), y = Y(x, z), azul = z + z0 > 50632, pilar = i === 0 || i === T.length - 1 || Math.abs(t / PASO - Math.round(t / PASO)) < 0.01;
    if (pilar) { bloque(M, x, z, giro, 0.23, 0.23, y - 0.3, y + ALTO + 0.16, azul ? AZUL : PIEDRA, 0.2); bloque(M, x, z, giro, 0.29, 0.29, y + ALTO + 0.16, y + ALTO + 0.27, REMATE, 0.2); }
    bloque(M, x - dz * 0.02, z + dx * 0.02, giro, 0.035, 0.035, y + ALTO, y + MALLA, FIERRO, 0);
    if (i === T.length - 1) break;
    const u = T[i + 1], qx = X(u), qz = Z(u), y1 = Y(qx, qz), base = Math.min(y, y1), alto = Math.max(y, y1), medio = (t + u) / 2, d = hayReal ? Math.abs(medio - real) : 99;
    if (d < 1.6) { pano(M, x, z, qx, qz, base - 0.1, alto + 2.45, LATA, h.PANEL, 7, base); lienzo(M, h, x, z, qx, qz, alto + 2.5); }
    else pano(M, x, z, qx, qz, base - 0.3, alto + ALTO, d < 5 ? TURQUESA : azul ? AZUL : PIEDRA, d < 5 ? h.LISO : h.GRAFITI, 7, base, 0, t);
    if (d >= 1.6) bloque(M, (x + qx) / 2, (z + qz) / 2, giro, (u - t) / 2, 0.14, alto + ALTO - 0.02, alto + ALTO + 0.08, HORM, 0.2);
    pano(M, x, z, qx, qz, alto + ALTO, alto + MALLA, [0.10, 0.105, 0.11], h.MALLA, 7, alto + ALTO, 0, t, MALLA - ALTO);
  }
}
// El cartel sobre el portón: en la foto no se alcanza a leer; quedan sus tres colores, sin letras inventadas.
function lienzo(M, h, ax, az, bx, bz, y) {
  let k = 0; const f = (v) => [ax + (bx - ax) * v, az + (bz - az) * v];
  for (const [a, b, col] of [[0, 0.5, [0.13, 0.055, 0.04]], [0.5, 1.05, [0.17, 0.33, 0.50]], [1.05, 1.5, [0.50, 0.56, 0.60]]]) { const p = f(0.02), q = f(0.98); h.pano(M, p[0], p[1], q[0], q[1], y + a, y + b, col, h.LISO, 7, y, 0.1); k++; }
  return k;
}
export function jardineras(M, h) {
  const dx = -0.3686, dz = 0.9296, nx = 0.9296, nz = 0.3686, giro = Math.atan2(dz, dx);
  for (const [wx, wz] of JARDINERAS) {
    const x = wx + nx * 2.6 - h.x0, z = wz + nz * 2.6 - h.z0, y = h.Y(x, z), P = (u, v) => [x + dx * u + nx * v, z + dz * u + nz * v];
    for (const v of [-0.42, 0.42]) { const [a, b] = P(0, v); h.bloque(M, a, b, giro, 2.75, 0.08, y - 0.3, y + 0.62, HORM, 0.2); }
    for (const u of [-2.67, 2.67]) { const [a, b] = P(u, 0); h.bloque(M, a, b, giro, 0.08, 0.5, y - 0.3, y + 0.62, HORM, 0.2); }
    h.bloque(M, x, z, giro, 2.6, 0.36, y, y + 0.5, [0.12, 0.085, 0.055], 0.1); // la tierra
  }
}

// ---------- los grafitis, dibujados una vez: ocho piezas de 5,5 × 2,1 m ----------
export function pintadas() {
  if (typeof document === 'undefined') return { value: null };
  const W = 512, H = 196, c = document.createElement('canvas'); c.width = W * 4; c.height = H * 2;
  const g = c.getContext('2d'); let s = 90210; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), e = (a, b) => a + (b - a) * r();
  // [letras, relleno, borde, fondo o null, sombra]: los colores son los que se repiten en las fotos
  const P = [['KENOR', '#c9c6bf', '#141317', '#1b1a1e', '#6f6d70'], ['ZUO', '#a9a6a0', '#3a3236', null, '#77695f'], ['BRO', '#17151a', '#b98f98', '#5d4640', '#2b2228'], ['TAVE', '#4f9aa3', '#17333c', null, '#28596a'],
    ['RUMEK', '#3b4a68', '#8f2f2f', '#2a3350', '#141a2c'], ['SEKA', '#2b2524', '#8b8074', '#54483e', '#171313'], ['NUEV', '#b9bcbb', '#59626a', '#7f8d95', '#48535c'], ['AXE', '#e0ddd6', '#141216', '#241c26', '#b4482c']];
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  P.forEach(([t, cara, borde, fondo, sombra], k) => {
    g.save(); g.translate((k % 4) * W, (k >> 2) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    if (fondo) { g.fillStyle = fondo; g.beginPath(); g.moveTo(16, H); for (let i = 0; i <= 12; i++) g.lineTo(16 + i * 40, 14 + e(0, 16)); g.lineTo(W - 16, H); g.fill(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = sombra; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(e(40, W - 40), e(40, H - 30), e(12, 42), e(10, 26), e(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1;
    const paso = (W - 60) / t.length, L = [...t].map((ch, i) => ({ ch, x: 30 + paso * (i + 0.5), y: H * 0.54 + e(-9, 9), a: e(-0.16, 0.16), w: e(0.95, 1.2), q: e(-0.18, 0.18) }));
    const pasa = (f) => { for (const l of L) { g.save(); g.translate(l.x, l.y); g.rotate(l.a); g.transform(1, 0, l.q, 1, 0, 0); g.font = '900 150px "Arial Black", Impact, sans-serif'; g.scale(l.w * paso / g.measureText(l.ch).width * 1.12, 1.12); f(l); g.restore(); } };
    pasa((l) => { g.strokeStyle = g.fillStyle = sombra; g.lineWidth = 24; g.strokeText(l.ch, 9, 9); });
    pasa((l) => { g.strokeStyle = borde; g.lineWidth = 24; g.strokeText(l.ch, 0, 0); });
    pasa((l) => { g.strokeStyle = g.fillStyle = cara; g.lineWidth = 9; g.strokeText(l.ch, 0, 0); g.fillText(l.ch, 0, 0); });
    pasa((l) => { g.strokeStyle = borde; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 3; i++) { const x = e(-40, 40), y = e(-50, 40); g.moveTo(x, y); g.quadraticCurveTo(x + e(-20, 20), y + 18, x + e(-26, 26), y + e(20, 44)); } g.stroke(); });
    g.strokeStyle = borde; g.lineWidth = 3; for (let i = 0; i < 3; i++) { let x = e(20, W - 90), y = e(150, 186); g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 6; q++) g.lineTo((x += e(6, 13)), y + (q % 2 ? 8 : -12) + e(-4, 4)); g.stroke(); } // firmas al pie
    g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.premultiplyAlpha = true; return { value: t };
}
export const PINTADAS_GLSL = /* glsl */ `
      float k = floor(u / 5.5), q = mod(k * 3.0 + floor(k / 8.0), 8.0); vec2 p = vec2(1.0 - fract(u / 5.5), clamp(v / 2.1, 0.004, 0.996));
      vec2 uvp = vec2((mod(q, 4.0) + clamp(p.x, 0.004, 0.996)) / 4.0, (1.0 - floor(q / 4.0) + p.y) / 2.0), es = vec2(-0.25 / 5.5, 0.5 / 2.1);
      vec4 pin = textureGrad(uPintadas, uvp, vec2(dFdx(u), dFdx(v)) * es, vec2(dFdy(u), dFdy(v)) * es);
      col *= 1.0 + cerca * 0.25 * (azar(floor(vec2(u / 0.4 + step(0.5, fract(v / 0.4)) * 0.5, v / 0.2))) - 0.5);
      col = mix(col, vec3(0.20, 0.19, 0.18), 0.45 * step(0.55, azar(vec2(k, 5.0)))); // paños repintados de gris
      col = col * (1.0 - pin.a) + pin.rgb * 0.72; col *= 0.8 + 0.2 * smoothstep(0.0, 0.35, v);`;
