// Trenes: el molde de cada coche y por dónde va. Sin sorteos: la posición sale de la hora del juego al entrar más los segundos
// jugados, así dos sesiones a la misma hora ven lo mismo. Sin logos ni nombres. Recorridos: data/rieles/rutas.bin (cadenas de
// vía principal de OpenStreetMap, tools/rieles/arma.mjs). Horarios, largo y colores de cada tren son supuestos.
import { Molde, VIDRIO, COCHES, NC, SOLIDO } from './via_obra.js';

// tipos de coche
export const CONTENEDOR = 0, TOLVA = 1, PLANO = 2, CUBIERTO = 3, LOCOMOTORA = 4, PUNTA = 5, MEDIO = 6;
export const LARGO = [15, 14, 15, 14.5, 17.5, 23, 22.5];

const BLANCO = [0.66, 0.67, 0.66], AZUL = [0.008, 0.05, 0.27], ROJO = [0.48, 0.02, 0.012], GRIS = [0.19, 0.2, 0.21], OSCURO = [0.02, 0.022, 0.025], CRISTAL = [0.018, 0.028, 0.038], OXIDO = [0.12, 0.052, 0.025], AMARILLO = [0.72, 0.45, 0.01];
const CONTENEDORES = [[0.32, 0.045, 0.02], [0.012, 0.07, 0.22], [0.035, 0.15, 0.08], [0.45, 0.46, 0.46], [0.42, 0.17, 0.012], [0.11, 0.11, 0.12]];
const LOCOS = [[0.62, 0.21, 0.008], [0.74, 0.47, 0.01], [0.012, 0.075, 0.28]];

// Caja en coordenadas del coche: x a lo largo, y sobre el riel, z a lo ancho. a: [clase, aux0].
function caja(M, x0, x1, y0, y1, w, col, luz = 0, clase = SOLIDO, a0 = 0) {
  const P = (x, y, z) => [x, y, z];
  const q = (a, b, c, d) => M.quad(a, b, c, d, col, luz, clase, a0);
  q(P(x0, y0, w), P(x1, y0, w), P(x1, y1, w), P(x0, y1, w));
  q(P(x1, y0, -w), P(x0, y0, -w), P(x0, y1, -w), P(x1, y1, -w));
  q(P(x1, y0, w), P(x1, y0, -w), P(x1, y1, -w), P(x1, y1, w));
  q(P(x0, y0, -w), P(x0, y0, w), P(x0, y1, w), P(x0, y1, -w));
  q(P(x0, y1, w), P(x1, y1, w), P(x1, y1, -w), P(x0, y1, -w));
}
function bogies(M, L, clase, a0) {
  for (const s of [-1, 1]) {
    const c = s * (L / 2 - 3);
    caja(M, c - 1.3, c + 1.3, 0.42, 0.72, 1.05, OSCURO, 0, clase, a0);
    for (const dx of [-0.85, 0.85]) caja(M, c + dx - 0.36, c + dx + 0.36, 0.0, 0.72, 0.93, OSCURO, 0, clase, a0);
  }
}
// El molde de un coche de tipo t y color c. clase COCHE y a0 = lugar (slot) si se mueve; SOLIDO si está detenido.
export function moldeCoche(t, c, clase = SOLIDO, a0 = 0, simple = false) {
  const M = new Molde(), L = LARGO[t], h = L / 2 - 0.35;
  const K = (x0, x1, y0, y1, w, col, luz) => caja(M, x0, x1, y0, y1, w, col, luz, clase, a0);
  if (!simple) bogies(M, L, clase, a0); else K(-h + 1, h - 1, 0.1, 0.8, 0.9, OSCURO);
  if (t === PUNTA || t === MEDIO) {
    const punta = t === PUNTA ? 1 : 0;
    K(-h, h - punta * 1.6, 0.75, 1.15, 1.5, GRIS);
    K(-h, h - punta * 1.6, 1.15, 1.75, 1.52, AZUL);
    K(-h, h - punta * 1.6, 1.75, 1.98, 1.515, ROJO);
    K(-h, h - punta * 1.6, 1.98, 3.95, 1.5, BLANCO, 0.15);
    K(-h + 0.4, h - 0.4 - punta * 1.9, 3.95, 4.15, 1.2, GRIS);
    // ventanas y puertas a los dos lados
    for (const z of [-1.51, 1.51]) {
      const lado = (x0, x1, y0, y1, col, luz, cl, sale = 0) => { const w = z * (1 + sale), a = [x0, y0, w], b = [x1, y0, w], d = [x1, y1, w], e = [x0, y1, w]; M.quad(a, b, d, e, col, luz, cl === VIDRIO && clase === SOLIDO ? VIDRIO : clase, a0); };
      lado(-h + 0.7, h - 0.7 - punta * 1.6, 2.35, 3.35, CRISTAL, 0.9);
      if (!simple) for (const x of [-h * 0.55, h * 0.4]) { lado(x - 0.75, x + 0.75, 1.15, 3.45, BLANCO, 0, 0, 0.012); lado(x - 0.65, x - 0.05, 2.2, 3.35, CRISTAL, 0.7, 0, 0.022); lado(x + 0.05, x + 0.65, 2.2, 3.35, CRISTAL, 0.7, 0, 0.022); }
    }
    if (punta) { // frente inclinado con parabrisas y focos
      const x = h - 1.6, z = 1.5, T = (a, b, c2, d, col, luz) => M.quad(a, b, c2, d, col, luz, clase, a0);
      T([x, 2.2, z], [x + 1.6, 2.2, z * 0.8], [x + 0.7, 3.95, z * 0.75], [x, 3.95, z], BLANCO, 0.15);
      T([x + 0.7, 3.95, -z * 0.75], [x + 1.6, 2.2, -z * 0.8], [x, 2.2, -z], [x, 3.95, -z], BLANCO, 0.15);
      T([x + 1.6, 2.2, z * 0.8], [x + 1.6, 2.2, -z * 0.8], [x + 0.7, 3.95, -z * 0.75], [x + 0.7, 3.95, z * 0.75], CRISTAL, 0.2);
      T([x, 3.95, z], [x + 0.7, 3.95, z * 0.75], [x + 0.7, 3.95, -z * 0.75], [x, 3.95, -z], BLANCO, 0);
      T([x, 0.75, z], [x + 1.6, 0.75, z * 0.8], [x + 1.6, 2.2, z * 0.8], [x, 2.2, z], AZUL, 0);
      T([x + 1.6, 0.75, -z * 0.8], [x, 0.75, -z], [x, 2.2, -z], [x + 1.6, 2.2, -z * 0.8], AZUL, 0);
      T([x + 1.6, 0.75, z * 0.8], [x + 1.6, 0.75, -z * 0.8], [x + 1.6, 2.2, -z * 0.8], [x + 1.6, 2.2, z * 0.8], ROJO, 0);
      for (const s of [-0.75, 0.75]) T([x + 1.62, 1.35, s - 0.18], [x + 1.62, 1.35, s + 0.18], [x + 1.62, 1.6, s + 0.18], [x + 1.62, 1.6, s - 0.18], [0.95, 0.93, 0.8], 2);
    } else if (!simple) { // pantógrafo (el hilo va a 5,5 m)
      M.palo([-1, 4.15, 0], [0.2, 4.85, 0], 0.05, 0.05, OSCURO); M.palo([0.2, 4.85, 0], [-0.4, 5.42, 0], 0.04, 0.04, OSCURO);
      for (let i = M.C.length - 48 * NC; i < M.C.length; i += NC) { M.C[i + 6] = clase; M.C[i + 11] = a0; }
      K(-0.55, -0.25, 5.4, 5.46, 0.8, OSCURO);
    }
  } else if (t === LOCOMOTORA) {
    const col = LOCOS[c % 3];
    K(-h, h, 0.8, 1.35, 1.5, GRIS);
    K(-h + 1.2, h - 4.2, 1.35, 3.75, 1.05, col);                 // capó largo
    K(h - 4.2, h - 1.6, 1.35, 4.25, 1.48, col);                  // cabina
    K(h - 1.6, h - 0.3, 1.35, 2.55, 1.0, col);                   // capó corto
    K(h - 4.22, h - 1.58, 3.1, 3.8, 1.5, CRISTAL, 0.2);
    K(-h + 1.2, h - 4.2, 2.05, 2.3, 1.07, AMARILLO);
    for (const x of [-h + 2.5, -h + 5, -h + 7.5]) K(x, x + 1.4, 3.75, 3.95, 0.8, OSCURO);
    for (const z of [-1.45, 1.45]) M.quad([-h, 2.3, z], [h, 2.3, z], [h, 2.36, z], [-h, 2.36, z], OSCURO, 0, clase, a0); // barandas
    for (const z of [-0.7, 0.7]) M.quad([h - 0.28, 2.1, z - 0.15], [h - 0.28, 2.1, z + 0.15], [h - 0.28, 2.35, z + 0.15], [h - 0.28, 2.35, z - 0.15], [0.95, 0.93, 0.8], 2, clase, a0);
  } else if (t === CONTENEDOR) {
    K(-h, h, 0.82, 1.12, 1.25, OSCURO);
    const col = CONTENEDORES[c % 6], col2 = CONTENEDORES[(c * 5 + 2) % 6];
    if (c % 3 === 0) K(-6.1, 6.1, 1.12, 3.72, 1.22, col);
    else { K(-h + 0.3, -0.12, 1.12, 3.72, 1.22, col); if (c % 3 === 1) K(0.12, h - 0.3, 1.12, 3.72, 1.22, col2); }
  } else if (t === TOLVA) {
    const col = c % 2 ? OXIDO : GRIS;
    K(-h, h, 0.82, 1.05, 1.2, OSCURO);
    K(-h + 0.3, h - 0.3, 1.9, 3.3, 1.45, col);
    K(-h + 2, -0.3, 1.05, 1.9, 1.0, col); K(0.3, h - 2, 1.05, 1.9, 1.0, col);
    K(-h + 0.6, h - 0.6, 3.3, 3.34, 1.25, OSCURO);
  } else if (t === PLANO) {
    K(-h, h, 0.85, 1.2, 1.4, c % 2 ? OXIDO : GRIS);
    for (let x = -h + 0.3; x < h; x += 3.2) for (const z of [-1.3, 1.3]) M.palo([x, 1.2, z], [x, 2.2, z], 0.05, 0.05, OSCURO);
    for (let i = 0; i < M.C.length; i += NC) { M.C[i + 6] = clase; M.C[i + 11] = a0; }
  } else {
    K(-h, h, 0.82, 1.05, 1.2, OSCURO);
    K(-h + 0.2, h - 0.2, 1.05, 3.6, 1.45, c % 2 ? OXIDO : [0.08, 0.1, 0.08]);
    K(-h + 0.3, h - 0.3, 3.6, 3.8, 1.1, GRIS);
    K(-1.2, 1.2, 1.1, 3.4, 1.48, [0.14, 0.09, 0.06]);
  }
  return M;
}

// ---------- recorridos ----------
const azar = (a, b) => { let h = Math.imul(a + 7, 374761393) ^ Math.imul(b + 3, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export class Trenes {
  constructor(hora) {
    this.rutas = []; this.t0 = hora * 3600; this.t = 0; this.activos = []; this.firma = ''; this.cajas = [];
    this.lugares = []; // por slot: { tipo, color } o null
  }
  carga(rutas) {
    this.rutas = rutas.map(([elec, d], i) => {
      const n = d.length / 2, p = new Float64Array(n * 2), s = new Float64Array(n);
      for (let k = 0, x = 0, z = 0; k < n; k++) { x += d[k * 2]; z += d[k * 2 + 1]; p[k * 2] = x / 10; p[k * 2 + 1] = z / 10; if (k) s[k] = s[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]); }
      const celdas = new Map();
      for (let k = 0; k < n - 1; k++) for (let q = 0, m = Math.ceil((s[k + 1] - s[k]) / 200) || 1; q <= m; q++) {
        const c = Math.floor((p[k * 2] + ((p[k * 2 + 2] - p[k * 2]) * q) / m) / 256) * 65536 + Math.floor((p[k * 2 + 1] + ((p[k * 2 + 3] - p[k * 2 + 1]) * q) / m) / 256);
        let l = celdas.get(c); if (!l) celdas.set(c, (l = new Set())); l.add(k);
      }
      // pasajeros eléctricos 6 a 8 min; carga, cada 18 a 30 min; sentido alternado
      return { p, s, n, L: s[n - 1], elec, celdas, sentido: i % 2 ? -1 : 1, v: elec ? 17 + 3 * azar(i, 1) : 11.5 + 3 * azar(i, 2), cada: elec ? 380 + 120 * azar(i, 3) : 1100 + 700 * azar(i, 4), fase: azar(i, 5) * 3000, i };
    });
  }
  // [x, z, tx, tz] a s metros por el recorrido
  en(r, s) {
    let a = 0, b = r.n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (r.s[m] <= s) a = m; else b = m; }
    const l = r.s[b] - r.s[a] || 1, t = Math.max(0, Math.min(1, (s - r.s[a]) / l)), ax = r.p[a * 2], az = r.p[a * 2 + 1], dx = r.p[b * 2] - ax, dz = r.p[b * 2 + 1] - az, d = Math.hypot(dx, dz) || 1;
    return [ax + dx * t, az + dz * t, dx / d, dz / d];
  }
  // metros de recorrido más cercanos a (x, z) a menos de R, o null
  cerca(r, x, z, R) {
    let m = R, s = null;
    for (let i = Math.floor((x - R) / 256); i <= Math.floor((x + R) / 256); i++) for (let j = Math.floor((z - R) / 256); j <= Math.floor((z + R) / 256); j++) {
      for (const k of r.celdas.get(i * 65536 + j) || []) {
        const ax = r.p[k * 2], az = r.p[k * 2 + 1], ex = r.p[k * 2 + 2] - ax, ez = r.p[k * 2 + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
        if (d < m) { m = d; s = r.s[k] + (r.s[k + 1] - r.s[k]) * t; }
      }
    }
    return s;
  }
  // Los trenes que andan a menos de 1,6 km: [{ r, n, frente (m en el recorrido), coches: [[tipo, color]] }]
  _buscar(x, z) {
    const out = [];
    for (const r of this.rutas) {
      const s0 = this.cerca(r, x, z, 1500); if (s0 === null) continue;
      const paso = r.cada * r.v, anda = (this.t0 + this.t) * r.v + r.fase; // tren número q: va en anda + q · paso
      // en el sentido de la marcha: u crece; s = u (ida) o L − u (vuelta)
      const u0 = r.sentido > 0 ? s0 : r.L - s0, k = Math.round((u0 - anda) / paso);
      for (const q of [k - 1, k, k + 1]) {
        const u = anda + q * paso;
        if (u < 0 || u > r.L + 200 || Math.abs(u - u0) > 1700) continue;
        // el número del tren no cambia mientras avanza: es el mismo en todas las sesiones a la misma hora
        const n = q; // fijo mientras avanza
        const h = (j) => azar(r.i * 131 + n, j);
        const coches = [];
        if (r.elec) { const c = 4 + Math.floor(h(1) * 3); for (let i = 0; i < c; i++) coches.push([i === 0 || i === c - 1 ? PUNTA : MEDIO, 0]); }
        else { coches.push([LOCOMOTORA, Math.floor(h(2) * 3)]); const c = 7 + Math.floor(h(3) * 5), base = Math.floor(h(4) * 4); for (let i = 0; i < c; i++) coches.push([h(10 + i) < 0.75 ? [CONTENEDOR, TOLVA, PLANO, CUBIERTO][base] : [CONTENEDOR, TOLVA, PLANO, CUBIERTO][Math.floor(h(30 + i) * 4)], Math.floor(h(50 + i) * 6)]); }
        out.push({ r, clave: r.i + ':' + n, u, coches, d: Math.abs(u - u0) });
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // Avanza y deja en uCoche/uGiro la posición de cada coche (relativa a ox, oz). Devuelve true si cambió quién va en cada lugar.
  mueve(dt, x, z, altura, ox, oz, uCoche, uGiro) {
    this.t += dt;
    if (!this.lista || this.t - this.visto > 0.7 || Math.hypot(x - this.vx, z - this.vz) > 100) { this.lista = this._buscar(x, z); this.visto = this.t; this.vx = x; this.vz = z; this.en_t = this.t; }
    const lugares = [], claves = [];
    this.activos = []; this.cajas = [];
    for (const tren of this.lista) {
      if (lugares.length + tren.coches.length > COCHES) break;
      claves.push(tren.clave);
      const r = tren.r, u = tren.u + (this.t - this.en_t) * r.v;
      let atras = 0;
      this.activos.push({ r, u, largo: tren.coches.reduce((a, [t]) => a + LARGO[t], 0) });
      for (let i = 0; i < tren.coches.length; i++) {
        const [t, color] = tren.coches[i], L = LARGO[t], k = lugares.length;
        const centro = u - atras - L / 2; atras += L;
        // el último coche de pasajeros va dado vuelta: su punta mira hacia atrás
        const vuelta = t === PUNTA && i > 0 ? Math.PI : 0;
        lugares.push([t, color]);
        const su = r.sentido > 0 ? centro : r.L - centro;
        if (centro < L / 2 || centro > r.L - L / 2) { uCoche[k].set(0, 0, 0, 0); continue; }
        const a = this.en(r, su - L * 0.33 * r.sentido), b = this.en(r, su + L * 0.33 * r.sentido);
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ya = altura(a[0], a[1]), yb = altura(b[0], b[1]);
        const oculto = ya === null || yb === null;
        const giro = Math.atan2(b[1] - a[1], b[0] - a[0]) + vuelta, incl = Math.atan2((yb ?? 0) - (ya ?? 0), Math.hypot(b[0] - a[0], b[1] - a[1])) * (vuelta ? -1 : 1);
        const y = ((ya ?? 0) + (yb ?? 0)) / 2;
        uCoche[k].set(mx - ox, y, mz - oz, oculto ? 0 : 1); uGiro[k].set(giro, incl);
        if (!oculto) this.cajas.push([mx, mz, giro, L / 2 - 0.3, 1.55, y]);
      }
    }
    for (let k = lugares.length; k < COCHES; k++) uCoche[k].w = 0;
    const firma = claves.join('|');
    if (firma === this.firma) return false;
    this.firma = firma; this.lugares = lugares; return true;
  }
  // ¿Viene o está pasando un tren por (x, z)? (para bajar la barrera: desde 260 m antes hasta que sale)
  viene(x, z) {
    for (const a of this.activos) {
      const s = this.cerca(a.r, x, z, 12); if (s === null) continue;
      const u = a.r.sentido > 0 ? s : a.r.L - s, d = u - a.u;
      if (d < 260 && d > -a.largo - 14) return true;
    }
    return false;
  }
}