// Forma de los viaductos de Metro por tramo. Los trazados son de OSM; sección, collares, capiteles, pilares, colores y altura se
// miraron y midieron a ojo en fotos libres de la calle (Mapillary, CC BY-SA 4.0: ariellopez, Transporte_DSS y kaart_360, 2024 a 2026).
// Medidas en metros, ±10 % en la sección y ±1 m en la altura: no son las del proyecto. Todo se repite; de lejos queda solo la viga
// con sus pilares y a menos de CERCA se agregan collares, juntas y barandas.
import { Mesher } from './infra.js';

const LADO = 256, CERCA = 700, SUELTA = 1000;
const MURAL = [[10, 23, 15], [30, 12, 13], [15, 21, 44], [42, 62, 58]], HIEDRA = [11, 17, 8], JUNTA = [10, 10, 9];
// canto: medio perfil de arriba abajo [distancia al eje, altura sobre el tablero], para un semiancho de 4,8 m; termina en el fondo plano.
export const TIPOS = {
  // Línea 4, Vicuña Mackenna y Concha y Toro: cajón de cantos redondeados, collar en cada pilar, columna redonda
  l4: {
    T: 2.1, alto: [[0, 7.6], [700, 8.4], [1200, 9], [3300, 10.2], [5100, 10.2], [5700, 9.4], [6900, 8.6]], suave: true,
    canto: [[4.3, 0], [4.8, 0.2], [4.8, -0.15], [4.66, -0.2], [4.6, -0.95], [4.38, -1.52], [3.95, -1.92], [3.3, -2.1]], desde: 3,
    color: [52, 48, 41], fondo: [27, 25, 21], pilar: [76, 75, 71], capitel: { l: 1.35, w: 2.3, canto: 0.5, alto: 0.95, wPie: 1.9, lPie: 1.1 }, r: [1.08, 0.95], poste: 2, mural: 2750,
  },
  // Línea 5, Vicuña Mackenna: cajón recto con la cara hundida entre dos cornisas, capitel de lado a lado, columna facetada oscura
  l5: {
    T: 2.05, alto: [[0, 10.2], [1500, 9.7], [3500, 9.7], [5200, 10.3]],
    canto: [[4.4, 0], [4.8, 0.2], [4.8, -0.3], [4.55, -0.4], [4.55, -1.62], [4.76, -1.7], [4.76, -2.05]], placa: [2, 5], nichos: true,
    color: [43, 42, 39], fondo: [18, 18, 16], pilar: [22, 21, 19], capitel: { l: 1.5, w: 4.7, canto: 0.8, alto: 1.5, wPie: 1.4, lPie: 1.15 }, r: [1.12, 1.12], poste: 4,
  },
  // Línea 5 a Maipú: viga más baja, de hormigón claro, con antepecho alto; varias columnas cubiertas de hiedra
  l5p: {
    T: 1.7, alto: [[0, 8.6]],
    canto: [[4.5, 0], [4.8, 0.2], [4.8, -0.8], [4.6, -0.88], [4.6, -1.1], [4.76, -1.16], [4.76, -1.32], [3.2, -1.7]], placa: [2, 5], huecos: true,
    color: [110, 107, 99], fondo: [66, 61, 52], pilar: [78, 74, 66], capitel: { l: 1.3, w: 4.4, canto: 0.6, alto: 1.3, wPie: 1.3, lPie: 1.05 }, r: [1.05, 1.05], poste: 3, hiedra: 0.65,
  },
};
export const tipoDe = (pts) => { const [x, z] = pts[pts.length >> 1]; return x < 8000 ? 'l5p' : x > 18500 && z > 53000 ? 'l4' : 'l5'; };
export function altoEn(t, s) {
  const A = t.alto; let i = 0; while (i < A.length - 2 && A[i + 1][0] < s) i++;
  if (!A[i + 1]) return A[i][1];
  const u = Math.max(0, Math.min(1, (s - A[i][0]) / (A[i + 1][0] - A[i][0]))); return A[i][1] + (A[i + 1][1] - A[i][1]) * u;
}
const azar = (s) => { const v = Math.sin(s * 12.9898) * 43758.5453; return v - Math.floor(v); };

// Cuadrilátero con la cara hacia `na` y, si se dan, normales distintas en cada punta (cantos curvos sin facetas).
export function cara(M, a, b, c, d, color, na, nb = na, nc = nb, nd = na, tonos = null, info = null) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let volteada = false;
  if ((uy * vz - uz * vy) * na[0] + (uz * vx - ux * vz) * na[1] + (ux * vy - uy * vx) * na[2] < 0) { [b, d] = [d, b]; [nb, nd] = [nd, nb]; volteada = true; tonos = tonos && [tonos[0], tonos[3], tonos[2], tonos[1]]; }
  M.quad(a, b, c, d, color); const n = M.nrm, k = n.length - 18;
  [na, nb, nc, na, nc, nd].forEach((v, i) => { n[k + i * 3] = v[0]; n[k + i * 3 + 1] = v[1]; n[k + i * 3 + 2] = v[2]; });
  if (tonos) [0, 1, 2, 0, 2, 3].forEach((q, i) => { for (let j = 0; j < 3; j++) M.col[M.col.length - 18 + i * 3 + j] = tonos[q][j]; });
  if (info) { // dibujo de la cara: a (u0, v0), b (u1, v0), c (u1, v1), d (u0, v1)
    const [dib, u0, u1, v0, v1] = info, U = [[u0, v0], volteada ? [u0, v1] : [u1, v0], [u1, v1], volteada ? [u1, v0] : [u0, v1]];
    [0, 1, 2, 0, 2, 3].forEach((q, i) => { const h = M.info.length - 24 + i * 4; M.info[h] = U[q][0]; M.info[h + 1] = U[q][1]; M.info[h + 2] = dib; });
  }
}
// Normal hacia afuera de cada lado del medio perfil, y de cada punta (promedio en la parte curva).
function normales(t) {
  if (t.nl) return t; const C = t.canto;
  t.nl = C.slice(1).map((q, i) => { const p = C[i], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; });
  t.np = C.map((_, i) => { const a = t.nl[Math.max(0, i - 1)], b = i === C.length - 1 ? [0, -1] : t.nl[i], l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; });
  return t;
}
const punto = (q, o, y) => [q.x - q.tz * o, q.y + y, q.z + q.tx * o];

// Viga entre los puntos a y c del eje: antepecho, cara, canto y fondo.
const mezcla = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
export function viga(M, t, a, c) {
  normales(t); if (!t.tono) t.tono = t.canto.map((_, i) => (t.suave && i > t.desde ? mezcla(t.color, t.fondo, [0.15, 0.5, 0.85, 1][i - t.desde - 1]) : t.color)); const C = t.canto, n = C.length - 1, ea = a.hw / 4.8, ec = c.hw / 4.8;
  for (const k of [1, -1]) for (let i = 0; i < n; i++) {
    const p = C[i], q = C[i + 1], curva = t.suave && i >= t.desde, N = (m, e) => [-e.tz * m[0] * k, m[1], e.tx * m[0] * k], n0 = curva ? t.np[i] : t.nl[i], n1 = curva ? t.np[i + 1] : t.nl[i];
    cara(M, punto(a, k * p[0] * ea, p[1]), punto(c, k * p[0] * ec, p[1]), punto(c, k * q[0] * ec, q[1]), punto(a, k * q[0] * ea, q[1]), t.color, N(n0, a), N(n0, c), N(n1, c), N(n1, a), curva ? [t.tono[i], t.tono[i], t.tono[i + 1], t.tono[i + 1]] : null);
  }
  const f = C[n]; cara(M, punto(a, f[0] * ea, f[1]), punto(c, f[0] * ec, f[1]), punto(c, -f[0] * ec, f[1]), punto(a, -f[0] * ea, f[1]), t.fondo, [0, -1, 0]);
  for (const k of [1, -1]) M.line(punto(a, k * 4.8 * ea, 1.25), punto(c, k * 4.8 * ec, 1.25), 1500);
}

// Pilar: columna de ocho caras y capitel centrado bajo la viga (la columna puede ir corrida para no pisar la calzada).
export function pilar(M, t, p) {
  const K = t.capitel, e = p.a / 2, rp = Math.min(1, p.a / 2), en = (u, w, y) => [p.x + p.tx * u - p.tz * w, y, p.z + p.tz * u + p.tx * w], dir = (u, w, y = 0) => [p.tx * u - p.tz * w, y, p.tz * u + p.tx * w];
  const yc = p.top - Math.min(K.alto, (p.top - p.y0) * 0.35), ym = p.top - (p.top - yc) * (K.canto / K.alto), suelo = p.y0 + 1, azul = azar(p.s);
  let cortes = [[p.y0, t.pilar], [yc, t.pilar]], gordo = 0;
  if (t.mural && p.s < t.mural) { const h = yc - suelo, i = azul > 0.5 ? 0 : 1; cortes = [[p.y0, MURAL[i]], [suelo + h * 0.3, MURAL[2 + (azul * 10 & 1)]], [suelo + h * 0.55, MURAL[3 - (azul * 10 & 1)]], [suelo + h * 0.85, t.pilar], [yc, t.pilar]]; }
  if (t.hiedra && azul < t.hiedra) { cortes = [[p.y0, HIEDRA], [yc, HIEDRA]]; gordo = 0.22; }
  const R = (y) => (t.r[0] + (t.r[1] - t.r[0]) * ((y - p.y0) / (yc - p.y0))) * rp + gordo;
  for (let j = 0; j < cortes.length - 1; j++) for (let k = 0; k < 8; k++) {
    const [y0, col] = cortes[j], y1 = cortes[j + 1][0], a = ((k + 0.5) * Math.PI) / 4, b = a + Math.PI / 4, m = a + Math.PI / 8, r0 = R(y0), r1 = R(y1), P = (g, r, y) => en(r * Math.cos(g), r * Math.sin(g), y), N = (g) => dir(Math.cos(g), Math.sin(g));
    cara(M, P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), col, t.suave ? N(a) : N(m), t.suave ? N(b) : N(m), t.suave ? N(b) : N(m), t.suave ? N(a) : N(m));
  }
  const esc = p.hw / 4.8, w0 = Math.min(-p.off - K.w * esc, -e - 0.15), w1 = Math.max(-p.off + K.w * esc, e + 0.15), v0 = Math.max(w0, Math.min(-K.wPie * rp, -p.off)), v1 = Math.min(w1, Math.max(K.wPie * rp, -p.off));
  const L = K.l * rp, l = K.lPie * rp, anillo = [[-1, 0], [1, 0], [1, 1], [-1, 1]], A = ([u, w], y) => en(u * L, w ? w1 : w0, y), B = ([u, w], y) => en(u * l, w ? v1 : v0, y);
  anillo.forEach((q, i) => { const s = anillo[(i + 1) % 4], n = [dir(0, -1), dir(1, 0), dir(0, 1), dir(-1, 0)][i], m = [dir(0, -1, -1), dir(1, 0, -1), dir(0, 1, -1), dir(-1, 0, -1)][i];
    cara(M, A(q, ym), A(s, ym), A(s, p.top), A(q, p.top), t.color, n); cara(M, A(q, ym), A(s, ym), B(s, yc), B(q, yc), t.fondo, m.map((x) => x * 0.7071)); });
  cara(M, B(anillo[0], yc), B(anillo[1], yc), B(anillo[2], yc), B(anillo[3], yc), t.fondo, [0, -1, 0]);
}

// Collar o placa de la viga sobre cada pilar, con la junta entre dos vigas.
function junta(M, t, P, s, en) {
  normales(t); const C = t.canto, medio = t.suave ? 1.1 : 1.35, g = 0.07, E = (u) => en(P, Math.max(0, Math.min(P.L, s + u)));
  if (t.suave) {
    const F = 0.16, claro = t.color.map((x) => Math.round(x * 1.1)), i0 = t.desde, y0 = -0.32, B = C.slice(i0).map((p, i) => [p[0] + t.np[i0 + i][0] * F, (i ? p[1] : y0) + t.np[i0 + i][1] * (i ? F : 0), t.np[i0 + i]]); B.push([0, C[C.length - 1][1] - F, [0, -1]]);
    for (const [u0, u1] of [[-medio, -g], [g, medio]]) for (const k of [1, -1]) {
      const a = E(u0), c = E(u1), ea = a.hw / 4.8, N = (m) => [-a.tz * m[0] * k, m[1], a.tx * m[0] * k], fin = u0 < -g ? a : c, sg = u0 < -g ? -1 : 1;
      for (let i = 0; i < B.length - 1; i++) {
        const p = B[i], q = B[i + 1]; cara(M, punto(a, k * p[0] * ea, p[1]), punto(c, k * p[0] * ea, p[1]), punto(c, k * q[0] * ea, q[1]), punto(a, k * q[0] * ea, q[1]), i > 2 ? t.fondo.map((x) => x * 1.25) : claro, N(p[2]), N(p[2]), N(q[2]), N(q[2]));
        const d = (m) => [m[0] - m[2][0] * F, m[1] - m[2][1] * F], pi = d(p), qi = d(q); cara(M, punto(fin, k * p[0] * ea, p[1]), punto(fin, k * q[0] * ea, q[1]), punto(fin, k * qi[0] * ea, qi[1]), punto(fin, k * pi[0] * ea, pi[1]), t.fondo, [a.tx * sg, 0, a.tz * sg]);
      }
      if (u0 > 0) for (let i = 0; i < B.length - 1; i++) { const p = B[i], q = B[i + 1], z = E(-g), y = E(g), h = (m) => [m[0] - m[2][0] * 0.12, m[1] - m[2][1] * 0.12], p2 = h(p), q2 = h(q); cara(M, punto(z, k * p2[0] * ea, p2[1]), punto(y, k * p2[0] * ea, p2[1]), punto(y, k * q2[0] * ea, q2[1]), punto(z, k * q2[0] * ea, q2[1]), JUNTA, N(p[2])); }
    }
    return;
  }
  const a = E(-medio), c = E(medio), e = a.hw / 4.8, [i0, i1] = t.placa, o = 4.82, y0 = C[i0][1] + 0.02, y1 = C[i1][1] - 0.05;
  for (const k of [1, -1]) {
    const n = [-a.tz * k, 0, a.tx * k], rect = (u0, u1, ya, yb, of, col) => { const p = E(u0), q = E(u1); cara(M, punto(p, k * of * e, ya), punto(q, k * of * e, ya), punto(q, k * of * e, yb), punto(p, k * of * e, yb), col, n); };
    rect(-medio, medio, y0, y1, o, t.color); rect(-g, g, 0.2, C[C.length - (t.huecos ? 2 : 1)][1], o + 0.02, JUNTA);
    for (const [q, sg] of [[a, -1], [c, 1]]) cara(M, punto(q, k * o * e, y0), punto(q, k * 4.55 * e, y0), punto(q, k * 4.55 * e, y1), punto(q, k * o * e, y1), t.color, [q.tx * sg, 0, q.tz * sg]);
    if (t.huecos) for (const u of [-0.75, 0.75]) rect(u - 0.17, u + 0.17, -0.8, -1.12, o + 0.01, JUNTA);
  }
}

// Detalle cercano por celdas de 256 m; una se arma por cuadro como máximo.
export class DetalleMetro {
  constructor(paisaje) {
    this.p = paisaje; this.celdas = new Map(); this.puestas = new Map(); this.tris = 0;
    for (const v of paisaje.viaductos) v.st0.forEach((q, i) => { if (i === v.st0.length - 1) return; const k = Math.floor(q.x / LADO) * 8192 + Math.floor(q.z / LADO); let f = this.celdas.get(k); if (!f) this.celdas.set(k, (f = new Map())); if (!f.has(v)) f.set(v, []); f.get(v).push(i); });
  }
  _arma(k) {
    const kx = Math.floor(k / 8192), kz = k - kx * 8192, ax = (kx + 0.5) * LADO, az = (kz + 0.5) * LADO, M = new Mesher(ax, az), p = this.p, en = (P, s) => p._en(P, s);
    for (const [v, tramos] of this.celdas.get(k)) {
      const P = v.perfil, t = v.tipo;
      for (const i of tramos) {
        const a = P.st[i], c = P.st[i + 1], d = c.s - a.s, n = Math.max(1, Math.round(d / t.poste)), q = (u) => ({ x: a.x + (c.x - a.x) * u, y: a.y + (c.y - a.y) * u, z: a.z + (c.z - a.z) * u, tx: a.tx, tz: a.tz, hw: a.hw + (c.hw - a.hw) * u });
        for (const l of [1, -1]) {
          for (const y of [0.5, 0.75, 1]) M.line(punto(a, l * a.hw, y), punto(c, l * c.hw, y), 260);
          for (let j = 0; j < n; j++) { const m = q((j + 0.5) / n); M.line(punto(m, l * (m.hw - 0.12), 0.2), punto(m, l * m.hw, 1.25), 420); }
          if (t.nichos) for (let j = 0; j < 3; j++) { const m = q((j + 0.4) / 3), w = q((j + 0.4) / 3 + 0.5 / d), o = (l * 4.775 * m.hw) / 4.8; cara(M, punto(m, o, -1.78), punto(w, o, -1.78), punto(w, o, -1.92), punto(m, o, -1.92), JUNTA, [-a.tz * l, 0, a.tx * l]); }
        }
        for (const b of P.pilas) if (!b.base && b.s >= a.s && b.s < c.s) junta(M, t, P, b.s, en);
      }
    }
    return p._place(M, ax, az);
  }
  update(cam) {
    const cx = Math.floor(cam.x / LADO), cz = Math.floor(cam.z / LADO), lejos = (k) => { const kx = Math.floor(k / 8192), kz = k - kx * 8192; return Math.hypot(Math.max(0, Math.abs(cam.x - (kx + 0.5) * LADO) - LADO / 2), Math.max(0, Math.abs(cam.z - (kz + 0.5) * LADO) - LADO / 2)); };
    for (const [k, c] of this.puestas) if (lejos(k) > SUELTA) { for (const o of c.objects) { this.p.group.remove(o); o.geometry.dispose(); } this.tris -= c.tris; this.puestas.delete(k); }
    let mejor = null, bd = CERCA;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const k = (cx + i) * 8192 + cz + j; if (this.puestas.has(k) || !this.celdas.has(k)) continue; const d = lejos(k); if (d < bd && [...this.celdas.get(k).keys()].every((v) => v.perfil)) { bd = d; mejor = k; } }
    if (mejor !== null) { const c = this._arma(mejor); this.puestas.set(mejor, c); this.tris += c.tris; }
  }
}
