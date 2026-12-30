// Qué lleva cada edificio (altura_viva.js): techos, balcones y ventanas, y el primer piso. Todo son cuadritos con un dibujo del
// atlas o un color liso. Qué le toca a cada uno es sorteo fijo por su posición: no es un dato de ese edificio.
import { conMural } from './muro_color.js';
import { S, cifra } from './altura_viva_atlas.js';

export const LEJOS = 250; // las piezas que se ven desde más lejos que esto van en la malla de lejos

export function dado(x, z, rama) {
  let h = (Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663) ^ Math.imul(rama, 83492791)) >>> 0;
  const r = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 3266489917) >>> 0; return h / 4294967296; }; r(); r(); return r;
}

// Junta los vértices de un pedazo. lejos: se queda con las piezas que se ven de lejos; si no, con las de cerca.
export class Pluma {
  // desde: lo más cerca que está el cuadro; las piezas que no se ven desde ahí se saltan.
  constructor(lejos, ax, az, desde = 0) { this.desde = desde; this.lejos = lejos; this.ax = ax; this.az = az; this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.suelo = []; }
  get n() { return this.pos.length / 3; }
  vale(lim) { return this.lejos === lim > LEJOS && lim > this.desde; }
  // a, b abajo y c, d arriba (a y d a la izquierda de quien mira de frente). s: casilla del atlas; rec: [u0, v0, u1, v1] dentro de ella.
  quad(a, b, c, d, s, color, lim, brillo = 0, rec = null) {
    if (!this.vale(lim)) return;
    const [col, fila, w, h] = s, m = 0.6 / 512;
    let u0 = col / 8 + m, u1 = (col + w) / 8 - m, v0 = 1 - (fila + h) / 8 + m, v1 = 1 - fila / 8 - m;
    if (rec) { const du = u1 - u0, dv = v1 - v0; u1 = u0 + du * rec[2]; u0 += du * rec[0]; v1 = v0 + dv * rec[3]; v0 += dv * rec[1]; }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const P = [a, b, c, a, c, d], U = [u0, u1, u1, u0, u1, u0], V = [v0, v0, v1, v0, v1, v1];
    const r = Math.min(255, color[0] * 255) | 0, g = Math.min(255, color[1] * 255) | 0, bl = Math.min(255, color[2] * 255) | 0, l = Math.min(255, Math.ceil(lim / 8));
    for (let i = 0; i < 6; i++) { this.pos.push(P[i][0] - this.ax, P[i][1], P[i][2] - this.az); this.nrm.push(nx * 127, ny * 127, nz * 127, brillo + (this.pegado ? 8 : 0)); this.col.push(r, g, bl, l); this.uv.push(U[i] * 65535, V[i] * 65535); }
  }
  // Caja apoyada en y: centro (x, z), w a lo largo de (co, si), d al través. Sin cara de abajo. tapa: dibujo de arriba.
  caja(x, y, z, w, d, h, co, si, color, lim, tapa = null, brillo = 0) {
    if (!this.vale(lim)) return;
    const P = (i, k, j) => [x + (co * i * w - si * k * d) / 2, y + j * h, z + (si * i * w + co * k * d) / 2];
    const E = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let k = 0; k < 4; k++) { const [a, b] = E[k], [e, f] = E[(k + 1) % 4]; this.quad(P(a, b, 0), P(e, f, 0), P(e, f, 1), P(a, b, 1), S.liso, color, lim, brillo); }
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1), tapa || S.liso, tapa ? [0.9, 0.9, 0.9] : color, lim, brillo);
  }
  // Cilindro de seis caras (estanques, extractores).
  tambor(x, y, z, r, h, color, lim, punta = 0) {
    if (!this.vale(lim)) return;
    const p = (i, yy) => [x + Math.cos((i * Math.PI) / 3) * r, yy, z - Math.sin((i * Math.PI) / 3) * r];
    for (let i = 0; i < 6; i++) this.quad(p(i, y), p(i + 1, y), p(i + 1, y + h), p(i, y + h), S.liso, color, lim);
    const t = [x, y + h + punta, z];
    for (let i = 0; i < 6; i += 2) this.quad(p(i, y + h), p(i + 1, y + h), p(i + 2, y + h), t, S.liso, color, lim);
  }
}

// ---------------- techos ----------------
// membrana asfáltica, gravilla, pintura roja y blanca; null: queda el gris del juego
const MEMBRANAS = [null, null, [0.09, 0.09, 0.095], [0.13, 0.125, 0.12], [0.3, 0.27, 0.22], [0.24, 0.09, 0.06], [0.55, 0.55, 0.53], [0.17, 0.2, 0.19]];
function enPoli(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
export function marcoDe(r) { // la caja del techo según su lado más largo
  let L = 0, co = 1, si = 0;
  for (let i = 0; i < r.techo.length; i++) { const [ax, az] = r.techo[i], [bx, bz] = r.techo[(i + 1) % r.techo.length], l = Math.hypot(bx - ax, bz - az); if (l > L + 0.01) { L = l; co = (bx - ax) / l; si = (bz - az) / l; } }
  let t0 = 1e9, t1 = -1e9, s0 = 1e9, s1 = -1e9;
  for (const [x, z] of r.techo) { const t = (x - r.x) * co + (z - r.z) * si, s = -(x - r.x) * si + (z - r.z) * co; t0 = Math.min(t0, t); t1 = Math.max(t1, t); s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
  const tm = (t0 + t1) / 2, sm = (s0 + s1) / 2;
  return { x: r.x + co * tm - si * sm, z: r.z + si * tm + co * sm, co, si, w: t1 - t0, d: s1 - s0 };
}

export function techo(P, r) {
  P.pegado = false;
  if (r.plano === false) return; // cubiertas con forma del centro: no se toca
  const M = marcoDe(r); if (Math.min(M.w, M.d) < 4) return;
  const R = dado(r.x, r.z, 1), Y = r.alt || (() => r.y), usado = r.ocupado.slice(), area = M.w * M.d;
  const a = (t, s) => [M.x + M.co * t - M.si * s, M.z + M.si * t + M.co * s];
  // un sitio libre de w × d dentro del techo, a 50 cm del borde
  const sitio = (w, d, margen = 0.5) => {
    for (let k = 0; k < 9; k++) {
      const lt = M.w / 2 - w / 2 - margen, ls = M.d / 2 - d / 2 - margen; if (lt < 0 || ls < 0) return null;
      const t = (R() * 2 - 1) * lt, s = (R() * 2 - 1) * ls, [x, z] = a(t, s), q = Math.hypot(w, d) / 2;
      if (usado.some(([ux, uz, ur]) => Math.hypot(ux - x, uz - z) < ur + q * 0.85)) continue;
      if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => enPoli(...a(t + (i * (w + margen)) / 2, s + (j * (d + margen)) / 2), r.techo))) continue;
      usado.push([x, z, q]); return [x, z, t, s];
    }
    return null;
  };
  const gris = (v) => [v, v, v * 0.96];
  const caja = (w, d, h, color, lim, tapa, alza = 0) => { const q = sitio(w, d); if (q) P.caja(q[0], Y(q[0], q[1]) + alza, q[1], w, d, h, M.co, M.si, color, lim, tapa); return q; };
  const clima = (n, lim) => { for (let i = 0; i < n; i++) caja(1.4 + R() * 1.2, 0.9 + R() * 0.5, 0.7 + R() * 0.5, gris(0.42 + R() * 0.15), lim, S.rejilla); };
  const eolico = (x, z, y) => { P.tambor(x, y - 0.1, z, 0.18, 0.4, gris(0.35), 450); P.tambor(x, y + 0.3, z, 0.36, 0.22, gris(0.55), 450, 0.22); };
  const estanque = (lim) => {
    const q = sitio(2.2, 2.2); if (!q) return; const [x, z] = q, y = Y(x, z), c = [[0.5, 0.5, 0.47], [0.12, 0.2, 0.33], [0.1, 0.1, 0.11], [0.45, 0.4, 0.3]][(R() * 4) | 0];
    P.caja(x, y, z, 1.9, 1.9, 0.35, M.co, M.si, gris(0.25), Math.min(lim, 250)); P.tambor(x, y + 0.35, z, 0.95 + R() * 0.2, 1.3 + R() * 0.6, c, lim, 0.2);
  };
  const antenita = () => { const q = sitio(0.6, 0.6); if (!q) return; const [x, z] = q, y = Y(x, z); P.caja(x, y, z, 0.06, 0.06, 1.9, M.co, M.si, gris(0.3), 200); for (let k = 0; k < 3; k++) P.caja(x, y + 1.3 + k * 0.22, z, 0.8 - k * 0.15, 0.04, 0.04, M.co, M.si, gris(0.55), 200); };
  const paneles = (lim) => {
    const nt = 2 + ((R() * 3) | 0), q = sitio(nt * 1.15, 4.2); if (!q) return; const [x, z] = q, y = Y(x, z);
    for (let j = 0; j < 2; j++) for (let i = 0; i < nt; i++) { // miran al norte
      const cx = x + (i - (nt - 1) / 2) * 1.12, cz = z + (j - 0.5) * 2.1;
      P.quad([cx + 0.5, y + 0.3, cz - 0.8], [cx - 0.5, y + 0.3, cz - 0.8], [cx - 0.5, y + 1.0, cz + 0.6], [cx + 0.5, y + 1.0, cz + 0.6], S.solar, [1, 1, 1], lim);
    }
  };

  if (r.clase === 'galpon') {
    const eje = (t) => a(t, 0), n = R() < 0.55 ? 1 + ((M.w / 9) | 0) : 0;
    for (let i = 0; i < Math.min(n, 8); i++) { const [x, z] = eje(-M.w / 2 + ((i + 0.5) * M.w) / Math.min(n, 8)); eolico(x, z, Y(x, z)); usado.push([x, z, 0.6]); }
    if (R() < 0.45) for (let i = 0, k = Math.min(10, (M.w / 7) | 0); i < k; i++) for (const sg of [-1, 1]) { // planchas traslúcidas, sobre la pendiente
      const t = -M.w / 2 + ((i + 0.5) * M.w) / k, p = (dt, s) => { const [x, z] = a(t + dt, s); return [x, Y(x, z) + 0.06, z]; }, s0 = sg * M.d * 0.12, s1 = sg * M.d * 0.38;
      P.quad(p(-0.6, s1), p(0.6, s1), p(0.6, s0), p(-0.6, s0), S.lucarna, [0.85, 0.9, 0.92], i % 2 ? 250 : 900);
    }
    if (R() < 0.5) clima(1 + ((R() * 3) | 0), 700);
    return;
  }
  if (r.clase === 'mall') {
    clima(Math.min(26, 4 + ((area / 260) | 0)), 1100);
    for (let i = 0, n = Math.min(10, (area / 500) | 0); i < n; i++) caja(3, 2, 0.45, gris(0.5), 900, S.lucarna);
    for (let i = 0, n = Math.min(14, 3 + ((area / 400) | 0)); i < n; i++) { const q = sitio(0.8, 0.8); if (q) eolico(q[0], q[1], Y(q[0], q[1])); }
    return;
  }

  // Desde los cerros, lo que más distingue un techo de otro es su color: el paño de membrana de las torres (el juego lo trae
  // gris parejo). Las casas y el centro ya toman el color de la foto y no se tocan.
  if (r.clase === 'torre' && !r.villa && r.techo.length === 4) {
    const c = MEMBRANAS[(R() * MEMBRANAS.length) | 0], w = M.w / 2 - 0.9, d = M.d / 2 - 0.9;
    // (hay plantas de cuatro lados que no son rectángulos: las cuatro esquinas tienen que caer dentro)
    if (c && w > 1 && d > 1 && [[-w, -d], [w, -d], [w, d], [-w, d]].every(([t, s]) => enPoli(...a(t, s), r.techo))) { const p = (t, s) => { const [x, z] = a(t, s); return [x, r.y + 0.06, z]; }; P.quad(p(-w, d), p(w, d), p(w, -d), p(-w, -d), S.liso, c, 1500); }
    if (r.pisos >= 5) for (let i = 0, n = 1 + ((R() * 2) | 0); i < n; i++) { const q = sitio(2.6, 1.8); if (q) P.caja(q[0], r.y, q[1], 2.4, 1.6, 1.1, M.co, M.si, gris(R() < 0.5 ? 0.62 : 0.14), 900); }
  }
  const y = r.y, torre = r.clase === 'torre' && r.pisos >= 8, oficina = r.t === 4 || (r.clase === 'centro' && r.urbano > 6), nueva = torre && (r.t === 0 || r.t === 2 || r.t === 6) && !r.villa;
  const viejo = r.clase === 'block' || r.t === 5 || r.t === 8;
  // antepecho: el borde del techo, donde el juego no lo trae
  if (!r.parapeto && !r.villa) {
    const h = r.clase === 'block' ? 0.35 : 0.95, c = r.color ? [r.color[0] * 0.9, r.color[1] * 0.9, r.color[2] * 0.9] : gris(0.38);
    for (let i = 0; i < r.techo.length; i++) {
      const [ax, az] = r.techo[i], [bx, bz] = r.techo[(i + 1) % r.techo.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      P.caja((ax + bx) / 2, y - 0.02, (az + bz) / 2, L, 0.22, h, (bx - ax) / L, (bz - az) / L, c, 250);
    }
  }
  if (!r.sala && r.pisos >= 5 && r.clase !== 'centro') { // caja de escala y ascensor
    const q = sitio(Math.min(5, M.w * 0.4), Math.min(3.6, M.d * 0.55), 0.3);
    if (q) { const c = r.color ? r.color.map((v) => v * 0.8) : gris(0.3); P.caja(q[0], y, q[1], Math.min(5, M.w * 0.4), Math.min(3.6, M.d * 0.55), 2.6, M.co, M.si, c, 1500); P.caja(q[0], y + 2.6, q[1], Math.min(5.2, M.w * 0.42), Math.min(3.8, M.d * 0.57), 0.15, M.co, M.si, gris(0.22), 250); }
  }
  // sobre la sala de máquinas que ya había: estanque y antena
  const S0 = r.salaBox;
  if (S0 && R() < 0.7) P.tambor(S0.x + M.co * S0.l * 0.2, S0.y, S0.z + M.si * S0.l * 0.2, Math.min(1.1, S0.w * 0.3), 1.2, gris(0.48), 800, 0.2);

  if (nueva && r.pisos >= 12 && area > 230 && R() < 0.25) { // azotea de torre nueva: piscina y quincho
    const q = sitio(6.6, 3.8);
    if (q) { const [x, z] = q; P.caja(x, y, z, 6.2, 3.4, 0.42, M.co, M.si, gris(0.62), 1200);
      const p = (i, j) => [x + M.co * i * 2.8 - M.si * j * 1.4, y + 0.44, z + M.si * i * 2.8 + M.co * j * 1.4]; P.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), S.liso, [0.04, 0.36, 0.5], 1200, 3); }
    const k = sitio(4, 3);
    if (k) { const [x, z] = k; for (const i of [-1, 1]) for (const j of [-1, 1]) P.caja(x + M.co * i * 1.7 - M.si * j * 1.2, y, z + M.si * i * 1.7 + M.co * j * 1.2, 0.12, 0.12, 2.3, M.co, M.si, [0.2, 0.13, 0.07], 600);
      for (let i = -3; i <= 3; i++) P.caja(x + M.co * i * 0.58, y + 2.3, z + M.si * i * 0.58, 0.16, 2.8, 0.12, M.co, M.si, [0.24, 0.15, 0.08], 600);
      P.caja(x - M.si * -0.9, y, z + M.co * -0.9, 1.4, 0.6, 0.95, M.co, M.si, [0.24, 0.09, 0.06], 250); }
  }
  if (torre && r.pisos >= 12 && !r.villa && R() < 0.16) { // antena de celular
    const q = sitio(1.6, 1.6);
    if (q) { const [x, z] = q; P.caja(x, y, z, 0.22, 0.22, 4.6, M.co, M.si, gris(0.3), 1100);
      for (let k = 0; k < 3; k++) { const g = (k * 2 * Math.PI) / 3 + R(), cx = Math.cos(g), sz = Math.sin(g); P.caja(x + cx * 0.55, y + 3.1, z + sz * 0.55, 0.12, 0.34, 1.7, cx, sz, gris(0.72), 1100); P.caja(x + cx * 0.28, y + 3.8, z + sz * 0.28, 0.55, 0.06, 0.06, cx, sz, gris(0.3), 250); } }
  }
  if (r.pisos >= 18) for (const sg of [-1, 1]) { const [x, z] = a(sg * (M.w / 2 - 0.7), sg * (M.d / 2 - 0.7)); if (enPoli(x, z, r.techo)) { P.caja(x, y, z, 0.12, 0.12, 1.5, M.co, M.si, gris(0.3), 250); P.caja(x, y + 1.5, z, 0.45, 0.45, 0.4, M.co, M.si, [0.5, 0.03, 0.02], 1800, null, 2); } } // baliza

  if (oficina) {
    clima(Math.min(14, 2 + ((area / 45) | 0)), 900);
    for (let i = 0; i < 2; i++) caja(3 + R() * Math.min(8, M.w * 0.3), 0.5, 0.45, gris(0.55), 250, null, 0.15);
    if (R() < 0.15) paneles(700);
  } else if (viejo) {
    if (R() < 0.55) estanque(900);
    if (R() < 0.25 && M.w > 9) for (let i = 0; i < 2; i++) { // tendedero
      const q = sitio(4.6, 1.2); if (!q) break; const [x, z] = q, p = (i2, h) => [x + M.co * i2 * 2.1, y + h, z + M.si * i2 * 2.1];
      for (const sg of [-1, 1]) P.caja(x + M.co * sg * 2.15, y, z + M.si * sg * 2.15, 0.08, 0.08, 1.9, M.co, M.si, gris(0.3), 250);
      P.quad(p(-1, 0.75), p(1, 0.75), p(1, 1.9), p(-1, 1.9), S['ropa' + (1 + ((R() * 3) | 0))], [0.9, 0.9, 0.9], 250);
    }
    for (let i = 0, n = (R() * (r.popular ? 4 : 2)) | 0; i < n; i++) antenita();
    for (let i = 0, n = (R() * 3) | 0; i < n; i++) caja(0.55, 0.55, 0.5, gris(0.3), 250); // ductos
  } else {
    if (R() < (torre ? 0.8 : 0.45)) estanque(torre ? 900 : 700);
    if (torre && R() < 0.35) estanque(900);
    for (let i = 0, n = 1 + ((R() * (torre ? 4 : 2)) | 0); i < n; i++) caja(0.6 + R() * 0.3, 0.6 + R() * 0.3, 0.55 + R() * 0.4, gris(0.33 + R() * 0.2), 350, S.rejilla); // extractores
    if (R() < 0.5) caja(Math.min(5, M.w * 0.35), 0.4, 0.4, gris(0.5), 250, null, 0.1); // ducto
    if (R() < 0.45) clima(1 + ((R() * 2) | 0), 700);
    if (R() < 0.1) paneles(700);
    if (r.pisos < 8 && R() < 0.35) antenita();
  }
}

// ---------------- balcones y ventanas ----------------
const CORTINAS = [[0.5, 0.48, 0.43], [0.5, 0.48, 0.43], [0.38, 0.36, 0.32], [0.3, 0.23, 0.15], [0.2, 0.2, 0.21], [0.34, 0.29, 0.2], [0.2, 0.06, 0.05], [0.07, 0.11, 0.2]];
const TOLDOS = [[0.05, 0.22, 0.12], [0.45, 0.06, 0.05], [0.06, 0.12, 0.32], [0.55, 0.45, 0.22], [0.5, 0.5, 0.5]];
const BLANCO = [0.95, 0.95, 0.93];

// Un cuadro sobre el muro del lado c: de t0 a t1, de y0 a y1, sale metros hacia afuera. Se lee bien desde la calle.
export function pano(P, c, t0, t1, y0, y1, sale, s, color, lim, brillo = 0, rec = null) {
  const L = c.L || 1, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L;
  const p = (t, y) => [c.ax + ux * t + c.nx * sale, y, c.az + uz * t + c.nz * sale];
  if (ux * c.nz - uz * c.nx < 0) [t0, t1] = [t1, t0]; // que la izquierda del dibujo quede a la izquierda de quien mira
  P.quad(p(t0, y0), p(t1, y0), p(t1, y1), p(t0, y1), s, color, lim, brillo, rec);
}
// El costado de un cierre: del muro (o) al frente (f), en el extremo t.
function costado(P, c, t, y0, y1, o, f, color, lim) {
  const L = c.L || 1, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L, p = (s, y) => [c.ax + ux * t + c.nx * s, y, c.az + uz * t + c.nz * s];
  P.quad(p(f - o, y0), p(f, y0), p(f, y1), p(f - o, y1), S.marco, color, lim);
}
// Algo con cuerpo pegado al muro (equipo de aire, maceta).
function bulto(P, c, t, y, w, h, fondo, color, lim, frente, sale = 0) {
  const L = c.L || 1, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L, x = c.ax + ux * t + c.nx * (sale + fondo / 2), z = c.az + uz * t + c.nz * (sale + fondo / 2);
  P.caja(x, y, z, w, fondo, h, ux, uz, color, lim);
  if (frente) pano(P, c, t - w / 2, t + w / 2, y, y + h, sale + fondo + 0.01, frente, BLANCO, lim);
}

export function fachadas(P, r, ctx) {
  P.pegado = true;
  const R = dado(r.x, r.z, 2), lim = ctx.balcon, pop = r.popular, nuevo = r.clase === 'torre' && !r.villa, ofi = r.t === 4;
  if (ofi) return;
  const social = pop && (r.t === 5 || r.t === 8);
  const pMalla = r.clase === 'torre' && !pop ? 0.16 : 0.07, pCierro = pop ? 0.22 : nuevo ? 0.12 : 0.15, pRopa = social ? 0.45 : pop ? 0.34 : 0.09;
  for (const c of r.caras()) {
    for (const [t0, t1, y0, y1, o, bar, k, pasillo] of c.vanos) {
      const w = t1 - t0, alto = y1 - y0, u = R(), v = R(), q = R(), col = CORTINAS[(R() * CORTINAS.length) | 0];
      if (bar < 0) { pano(P, c, t0, t1, y0, y1, 0.04, S.reja, [0.06, 0.06, 0.065], lim); continue; } // reja del paño de la escala
      if (bar > 0) { // balcón
        const by = y0 + bar, f = o + 0.05;
        if (!pasillo && u < pCierro && alto - bar > 0.8 && w < 5.5) { // cerrado por el dueño
          const oscuro = v < 0.4 ? [0.16, 0.15, 0.14] : BLANCO, n = Math.max(1, Math.round(w / 1.6));
          for (let i = 0; i < n; i++) pano(P, c, t0 + (i * w) / n, t0 + ((i + 1) * w) / n, by, Math.min(y1, by + 1.55), f, S.marco, oscuro, lim);
          if (o > 0.3) for (const t of [t0, t1]) costado(P, c, t, by, Math.min(y1, by + 1.55), o, f, oscuro, lim); // balcón que sobresale: también los lados
        } else {
          if (u < pCierro + pMalla && alto - bar > 0.8) { for (let i = 0, n = Math.max(1, Math.round(w / 0.9)); i < n; i++) for (let j = 0; j < 2; j++) pano(P, c, t0 + (i * w) / n, t0 + ((i + 1) * w) / n, by + (j * (y1 - by)) / 2, by + ((j + 1) * (y1 - by)) / 2, f + 0.03, S.malla, [0.75, 0.76, 0.74], lim); }
          if (v < pRopa) { const a = t0 + R() * Math.max(0, w - 1.6), ancho = Math.min(w, 1.2 + R() * 1.1), cuelga = R() < 0.55; pano(P, c, a, a + ancho, cuelga ? by - 0.62 : by + 0.05, cuelga ? by + 0.04 : by + 0.72, f + 0.02, S['ropa' + (1 + ((R() * 3) | 0))], BLANCO, lim); }
        }
        if (q < 0.26) for (let i = 0, n = 1 + ((R() * 2.4) | 0); i < n; i++) { const a = t0 + 0.05 + R() * Math.max(0, w - 0.65), s = 0.42 + R() * 0.25; pano(P, c, a, a + s, by - 0.12, by - 0.12 + s, f + 0.035, R() < 0.5 ? S.planta1 : S.planta2, BLANCO, lim); }
        else if (q < 0.33 && w > 1.5) { const a = t0 + R() * (w - 1.3); pano(P, c, a, a + 1.2, by - 0.02, by + 0.36, f + 0.01, S.bici, BLANCO, lim, 0, [0, 0.4, 1, 1]); } // de la bicicleta asoma lo de arriba
        else if (q < (pop ? 0.45 : 0.38)) { const a = R() < 0.5 ? t0 + 0.05 : t1 - 0.65; pano(P, c, a, a + 0.6, by - 0.05, by + 0.55, f + 0.04, S.plato, BLANCO, lim); }
        else if (!pasillo && q < (pop ? 0.49 : 0.46) && alto > 1.7) { // toldo
          const L = c.L, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L, p = (t, y, s) => [c.ax + ux * t + c.nx * s, y, c.az + uz * t + c.nz * s], tc = TOLDOS[(R() * TOLDOS.length) | 0];
          P.quad(p(t0, y1 - 0.55, o + 0.75), p(t1, y1 - 0.55, o + 0.75), p(t1, y1 - 0.05, o + 0.02), p(t0, y1 - 0.05, o + 0.02), S.toldo, tc, lim);
        }
        const z = R();
        if (z < 0.014 && w > 1.3) pano(P, c, t0 + w / 2 - 0.65, t0 + w / 2 + 0.65, by - 0.7, by - 0.05, f + 0.06, R() < 0.5 ? S.vende : S.arrienda, BLANCO, lim);
        else if (z < (ctx.septiembre ? 0.2 : 0.022) && w > 1.1) pano(P, c, t0 + 0.1, t0 + 1.2, by - 0.62, by + 0.08, f + 0.07, S.bandera, BLANCO, lim);
        else if (z > 0.93 && w > 1.6) bulto(P, c, t1 - 0.5, by + 0.85, 0.8, 0.52, 0.26, [0.7, 0.7, 0.67], lim, S.clima, o);
      } else { // ventana
        if (u < 0.24) { const izq = v < 0.5, a = w * (0.3 + 0.3 * R()); pano(P, c, izq ? t0 + 0.04 : t1 - 0.04 - a, izq ? t0 + 0.04 + a : t1 - 0.04, y0 + 0.04, y1 - 0.04, o + 0.012, S.cortina, col, lim); }
        else if (u < 0.33 && !pop) pano(P, c, t0, t1, y1 - 0.45 - 0.5 * v, y1, o + 0.02, S.lona, col, lim); // persiana o toldito
        if (q < (pop ? 0.035 : 0.07) && y0 - 0.62 > 0) bulto(P, c, t0 + w * (0.3 + 0.4 * v), y0 - 0.62, 0.8, 0.52, 0.27, [0.72, 0.72, 0.69], lim, S.clima, Math.max(0, o - 0.02));
        else if (q < (pop ? 0.115 : 0.095)) pano(P, c, t1 + 0.02, t1 + 0.6, y0 + 0.3, y0 + 0.88, 0.09, S.plato, BLANCO, lim);
        else if (q < (social ? 0.3 : pop ? 0.24 : 0.105) && w > 0.8) { // ropa colgada bajo la ventana
          pano(P, c, t0, t1, y0 - 0.72, y0 + 0.03, o + 0.14, S['ropa' + (1 + ((R() * 3) | 0))], BLANCO, lim);
          for (const t of [t0 + 0.02, t1 - 0.06]) bulto(P, c, t, y0 - 0.01, 0.04, 0.04, 0.18, [0.1, 0.1, 0.1], lim, null, o);
        } else if (pop && k <= 1 && q < 0.6) pano(P, c, t0 - 0.03, t1 + 0.03, y0 - 0.03, y1 + 0.03, o + 0.07, S.reja, R() < 0.6 ? [0.05, 0.05, 0.055] : [0.7, 0.7, 0.68], lim);
        if (R() < 0.007 && w > 1) pano(P, c, t0 + w / 2 - 0.55, t0 + w / 2 + 0.55, y0 + 0.1, y0 + 0.66, o + 0.09, R() < 0.5 ? S.vende : S.arrienda, BLANCO, lim);
        else if (ctx.septiembre && R() < 0.07) pano(P, c, t0 + 0.05, t0 + 0.95, y0 - 0.5, y0 + 0.08, o + 0.1, S.bandera, BLANCO, lim);
      }
    }
  }
}

// ---------------- primer piso ----------------
const PAREDES = [[0.6, 0.45, 0.2], [0.55, 0.3, 0.18], [0.3, 0.42, 0.5], [0.6, 0.58, 0.5], [0.28, 0.4, 0.25], [0.62, 0.25, 0.2], [0.65, 0.62, 0.55]];
const CALLE = 2.6; // m desde el borde de la calzada que se dejan libres: la vereda

export function primerPiso(P, r, ctx) {
  P.pegado = true;
  if (r.clase === 'galpon' || r.clase === 'mall' || r.clase === 'centro' || r.placa) return;
  const R = dado(r.x, r.z, 3), lim = 220, caras = r.caras().filter((c) => c.L > 5);
  if (!caras.length) return;
  const suelo = (x, z) => ctx.hf.height(x, z, true);
  const punto = (c, t, sale) => [c.ax + ((c.bx - c.ax) / c.L) * t + c.nx * sale, c.az + ((c.bz - c.az) / c.L) * t + c.nz * sale];
  // ¿Se puede ocupar el suelo de t0 a t1, hasta `fondo` metros del muro? Deja anotadas las huellas para el programa que revisa.
  const libre = (c, t0, t1, fondo) => {
    const n = Math.max(1, Math.ceil((t1 - t0) / 1.2)), l = [];
    for (let i = 0; i <= n; i++) for (const s of [0.25, fondo / 2 + 0.12, fondo]) { const [x, z] = punto(c, t0 + ((t1 - t0) * i) / n, s); if (!ctx.libre(x, z, CALLE, r)) return false; l.push(x, z); }
    let lo = 1e9, hi = -1e9; for (const t of [t0, (t0 + t1) / 2, t1]) { const h = suelo(...punto(c, t, fondo)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 0.7 || lo > r.base + 0.9 || hi < r.base - 1.2) return false; // en pendiente fuerte quedaría colgando o enterrado
    P.suelo.push(...l); return true;
  };
  const piso = (c, t, fondo = 0.3) => Math.min(suelo(...punto(c, t, fondo)), suelo(...punto(c, t, 0.05)));
  const poste = (c, t, sale, y, h, lado_, color) => { const [x, z] = punto(c, t, sale); P.caja(x, y - 0.1, z, lado_, lado_, h + 0.1, 1, 0, color, lim); };

  if (r.clase === 'torre' && !r.villa) {
    if (r.t === 4) return;
    // el frente: el lado cuya calle queda más cerca
    let frente = null, mejor = 30;
    for (const c of caras) { const [x, z] = punto(c, c.L / 2, 2), s = ctx.calle(x, z); if (s < mejor) { mejor = s; frente = c; } }
    if (!frente) return;
    const c = frente, m = c.L * (0.35 + 0.3 * R()), g = Math.max(piso(c, m - 1.6), piso(c, m + 1.6), r.base - 0.4);
    if (libre(c, m - 1.9, m + 1.9, 1.3)) {
      pano(P, c, m - 1.35, m + 1.35, g - 0.05, g + 2.55, 0.14, S.acceso, BLANCO, lim, 4);
      if (!r.zocalo) { bulto(P, c, m, g + 2.75, 3.4, 0.16, 1.25, [0.18, 0.18, 0.19], lim, null, 0.02); for (const sg of [-1.6, 1.6]) poste(c, m + sg, 1.2, piso(c, m + sg, 1.2), g + 2.75 - piso(c, m + sg, 1.2), 0.09, [0.2, 0.2, 0.21]); }
      // número grande: el de la dirección real más cercana a la entrada (numeros.js); si no hay, va sin número
      R(); const [nx_, nz_] = punto(c, m, 0), digs = ctx.numero?.(nx_, nz_, c.nx, c.nz) || '';
      if (digs) pano(P, c, m + 1.45, m + 1.55 + digs.length * 0.34, g + 1.75, g + 2.3, 0.15, S.liso, [0.06, 0.06, 0.07], lim);
      const L = c.L, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L, al = ux * c.nz - uz * c.nx < 0; // para que se lea de izquierda a derecha
      for (let i = 0; i < digs.length; i++) { const k = al ? digs.length - 1 - i : i; pano(P, c, m + 1.5 + k * 0.34, m + 1.5 + k * 0.34 + 0.33, g + 1.8, g + 2.26, 0.17, cifra(+digs[i]), BLANCO, lim, 1); }
      // jardineras a los lados
      for (const [a, b] of [[m - 4.6, m - 2], [m + 2.9, m + 5.4]]) if (a > 0.3 && b < c.L - 0.3 && libre(c, a, b, 0.75)) {
        const y = piso(c, (a + b) / 2, 0.6); bulto(P, c, (a + b) / 2, y - 0.15, b - a, 0.6, 0.55, [0.3, 0.27, 0.23], lim, null, 0.12);
        for (let t = a; t < b - 0.4; t += 0.55) pano(P, c, t, t + 0.65, y + 0.38, y + 1.03, 0.45, R() < 0.5 ? S.planta1 : S.planta2, BLANCO, lim);
      }
    }
    // portón del estacionamiento subterráneo, hacia una punta
    if (r.pisos >= 7) for (const t of [2.1, c.L - 2.1]) if (Math.abs(t - m) > 7 && libre(c, t - 1.7, t + 1.7, 0.5)) { const y = Math.max(piso(c, t - 1.5), piso(c, t + 1.5)); pano(P, c, t - 1.6, t + 1.6, y - 0.25, y + 2.3, 0.13, S.porton, BLANCO, lim); break; }
    return;
  }

  // blocks: ampliaciones, cierros, escalera exterior, medidores y paños pintados
  const mural = conMural(r.x, r.z), social = mural || (r.popular && (r.t === 5 || r.t === 8 || r.villa));
  for (const c of caras) {
    if (c.testero || (r.villa ? false : c.L < 9)) {
      if (!social) continue;
      const q = R(), y = r.base + 0.3;
      if (mural || (!r.villa && q < 0.3)) pano(P, c, c.L * 0.12, c.L * 0.88, y + 0.4, y + 2.9 * (r.pisos - 1) - 0.2, 0.05, R() < 0.5 ? S.mural1 : S.mural2, BLANCO, lim);
      else if (!r.villa && q < 0.7) pano(P, c, 0.15, c.L - 0.15, y - 0.3, y + 2.9 * (1 + ((R() * (r.pisos - 1)) | 0)), 0.04, S.lona, PAREDES[(R() * PAREDES.length) | 0], lim);
      if (!r.villa && R() < 0.3 && c.L > 6 && libre(c, c.L / 2 - 2.8, c.L / 2 + 2.8, 1.25)) escalera(P, c, c.L / 2, piso(c, c.L / 2, 1), r.pisos, punto, lim);
      continue;
    }
    if (!social) continue;
    const t = 0.4 + R() * 0.8; // medidores en una punta
    if (R() < 0.7) pano(P, c, t, t + 1.4, piso(c, t) + 0.6, piso(c, t) + 1.45, 0.07, S.medidores, BLANCO, lim);
    if (r.villa) continue;
    for (let a = 2.4; a + 3.4 < c.L - 0.6; a += 3.7) {
      const q = R();
      if (q < 0.38) { // ampliación del primer piso
        const fondo = 1.2 + R() * 0.7, w = 2.4 + R(); if (!libre(c, a, a + w, fondo)) continue;
        const y = piso(c, a + w / 2, fondo), col = PAREDES[(R() * PAREDES.length) | 0];
        bulto(P, c, a + w / 2, y - 0.2, w, 2.55, fondo, col, lim);
        bulto(P, c, a + w / 2, y + 2.35, w + 0.25, 0.09, fondo + 0.22, [0.33, 0.34, 0.35], lim);
        pano(P, c, a + 0.4, a + w - 0.9, y + 0.95, y + 1.95, fondo + 0.015, S.marco, [0.08, 0.1, 0.13], lim);
        pano(P, c, a + 0.4, a + w - 0.9, y + 0.95, y + 1.95, fondo + 0.03, S.reja, [0.6, 0.6, 0.58], lim);
        pano(P, c, a + w - 0.75, a + w - 0.1, y - 0.05, y + 2.0, fondo + 0.02, S.lona, [0.2, 0.13, 0.08], lim);
      } else if (q < 0.68) { // cierro de antejardín
        const fondo = 1.7, w = 3.4; if (!libre(c, a, a + w, fondo)) continue;
        const y = piso(c, a + w / 2, fondo), fierro = R() < 0.5 ? [0.05, 0.05, 0.06] : [0.06, 0.16, 0.1];
        for (let i = 0; i < 3; i++) pano(P, c, a + (i * w) / 3, a + ((i + 1) * w) / 3, y - 0.05, y + 1.5, fondo, S.reja, fierro, lim);
        poste(c, a, fondo, y, 1.55, 0.09, fierro); poste(c, a + w, fondo, y, 1.55, 0.09, fierro);
        if (R() < 0.5) pano(P, c, a + 0.4, a + 1.1, y - 0.05, y + 0.65, 0.5, S.planta1, BLANCO, lim);
      }
    }
  }
}
// Escalera exterior apoyada en el muro: tramos que van y vuelven, con descanso en cada piso y baranda.
function escalera(P, c, m, y0, pisos, punto, lim) {
  const col = [0.42, 0.4, 0.37], fierro = [0.06, 0.06, 0.07], hp = 2.9, L = c.L, ux = (c.bx - c.ax) / L, uz = (c.bz - c.az) / L;
  const p = (t, y, s) => { const [x, z] = punto(c, t, s); return [x, y, z]; };
  for (let k = 0; k < pisos - 1; k++) {
    const sg = k % 2 ? -1 : 1, ta = m - sg * 1.7, tb = m + sg * 1.7, ya = y0 + k * hp, yb = ya + hp;
    P.quad(p(ta, ya - 0.22, 1.15), p(tb, yb - 0.22, 1.15), p(tb, yb, 1.15), p(ta, ya, 1.15), S.liso, col, lim);
    P.quad(p(ta, ya, 1.15), p(tb, yb, 1.15), p(tb, yb, 0.05), p(ta, ya, 0.05), S.liso, col, lim);
    P.quad(p(ta, ya, 1.16), p(tb, yb, 1.16), p(tb, yb + 0.95, 1.16), p(ta, ya + 0.95, 1.16), S.reja, fierro, lim);
    const [x, z] = punto(c, tb + sg * 0.5, 0.62);
    P.caja(x, yb - 0.18, z, 1.1, 1.2, 0.18, ux, uz, col, lim);
    pano(P, c, tb + sg * 0.5 - 0.55, tb + sg * 0.5 + 0.55, yb, yb + 0.95, 1.2, S.reja, fierro, lim);
    if (k % 2 === 0) { const [px, pz] = punto(c, tb + sg * 0.95, 1.15); P.caja(px, y0 - 0.2, pz, 0.14, 0.14, yb - y0 + 0.2, ux, uz, fierro, lim); }
  }
}
