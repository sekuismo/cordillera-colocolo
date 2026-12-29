// Tallado fino del relieve a lo largo de caminos y ríos.
//
// El DEM tiene 34 m por texel: una ruta de 8 m en una ladera queda inclinada de lado y un río de 16 m no tiene cauce.
// Acá cada camino recibe una plataforma plana (su cota es el DEM suavizado a lo largo del trazado, así sube y baja
// parejo) con taludes de corte y relleno hacia el terreno natural; cada río, un cauce de agua plana que solo baja
// aguas abajo, hundido bajo sus orillas. En los puentes el camino no se talla (el tablero lo pone infra.js) y en sus
// estribos tampoco el río, para que el tablero calce con el suelo.
//
// Es una función pura de (x, z): la evalúan igual la CPU (física del gato, vegetación, puentes) y el worker que arma la
// textura que lee el vertex shader alrededor de la cámara (carve-worker.js y carveAt en shaders.js). Da D, el desnivel
// respecto del DEM base, y w, cuánto manda el tallado: altura = base + detalle·(1 − w) + w·D.
// Solo importa aguas.js: corre también en el worker, que no ve el import map de three.
import { densificarRio, nivelar } from './aguas.js';

export const CARVE_FADE = 40;     // texeles: el tallado se desvanece en el borde de la ventana de la GPU
const BLOCK = 128;                // m: bloques del índice espacial de tramos
const BANK_MAX = 22;              // m: ancho máximo de un talud
const BANK_RIO = 40;              // m: ídem en las gargantas donde el cauce va muy por debajo del DEM
const B_RIO = Math.fround(1.7);   // segBank que marca un tramo del Mapocho (MURO_RIO)
const FINO = 16;                  // m: celdas donde _query anota qué tramos del bloque alcanzan
const HONDO = 512;                // m: celdas de la grilla de profundidad del tallado (Carve.hondura)
const CORE_BLEND = 1500;          // igual que en heightfield.js
const RIVER = 4, CANAL = 5;
export const MURO_RIO = 1.7, BANQUETA = 2.4, ALTO_BANQUETA = 1.1, RETIRO = 1.3; // RETIRO: solo en la malla dibujada, el terreno parte más atrás para que no asome por el muro
// m: vuelo del muro de piedra del Mapocho (casi vertical) y repisa entre el muro y el agua
export const CLASSES = ['pav', 'ter', 'res', 'dirt', 'river', 'canal'];
// Por clase: berma a cada lado de la calzada (m), talud mínimo (m), ancho del talud por metro de desnivel y ventana de
// suavizado y paso de muestreo del perfil longitudinal (m). El talud resulta de ~40° en corte alto, que es lo que se ve en el Cajón.
const PARAM = [
  { shoulder: 1.5, bank: 2.5, k: 1.0, smooth: 45, step: 6 }, // pav: rutas pavimentadas
  { shoulder: 1.0, bank: 2.0, k: 1.0, smooth: 35, step: 8 }, // ter: calles terciarias
  { shoulder: 1.0, bank: 2.0, k: 1.0, smooth: 30, step: 10 }, // res: calles de barrio (casi siempre en plano: solo se emparejan)
  { shoulder: 0.4, bank: 1.5, k: 0.9, smooth: 30, step: 6 }, // dirt: caminos de tierra y huellas
  { shoulder: 0.0, bank: 3.0, k: 1.2, smooth: 40, step: 8 }, // river: el "ancho" es el espejo de agua
  { shoulder: 0.0, bank: 1.2, k: 0.5, smooth: 60, step: 8 }, // canal: cauce entre muros (aguas.json); el "ancho" es el del fondo
];

// --- El camino sigue el terreno también entre vértices de OSM ---
// El perfil da la cota en cada vértice y entre dos va recto: en un tramo largo con una hondonada o un plano en medio, eso era
// un terraplén falso. tools/build_terraplenes.mjs calcula de antemano qué vértices agregar y cuánto baja cada uno bajo esa
// recta (o cuánto sube, en negativo, donde hay casas y la recta pasaba por debajo de una loma), dejando fuera lo que crearía un salto,
// una zanja o una casa en el aire. Aquí solo se aplica.
// rasante_<calidad>.bin (gzip): por clase, cuatro i32 (clase, líneas, vértices, registros) y cuatro columnas de i16: línea (diferencia con la
// anterior), vértice (diferencia, si es la misma línea), t·1e4 (sin signo) y bajada en cm. En memoria quedan registros [línea, vértice, t·1e6, cm].
export function ponerTerraplenes(lines, buf) {
  for (let o = 0; o < buf.byteLength;) {
    const [kind, lineas, vertices, n] = new Int32Array(buf, o, 4), c = lines[CLASSES[kind]]; o += 16;
    // Van por índice: si los binarios de calles cambian, se ignoran.
    if (c && c.types.length === lineas && c.coords.length / 2 === vertices) {
      const col = (k) => new Int16Array(buf, o + k * n * 2, n), A = col(0), V = col(1), T = new Uint16Array(buf, o + n * 4, n), D = col(3), r = (c.terr = new Int32Array(n * 4));
      for (let i = 0, l = 0, j = 0; i < n; i++) { l += A[i]; j = A[i] || !i ? V[i] : j + V[i]; r[i * 4] = l; r[i * 4 + 1] = j; r[i * 4 + 2] = T[i] * 100; r[i * 4 + 3] = D[i]; }
    }
    o += n * 8;
  }
}

// Copia de una clase con los vértices de c.terr insertados; baja[i] = m bajo la recta (NaN: ese vértice no se toca).
function conPuntos(c) {
  const T = c.terr, offsets = new Uint32Array(c.offsets.length), coords = [], nuevo = [], baja = [];
  for (let k = 0, r = 0; k < c.types.length; k++) {
    offsets[k] = nuevo.length;
    for (let i = c.offsets[k]; i < c.offsets[k + 1]; i++) {
      const j = i - c.offsets[k], x = c.coords[i * 2], z = c.coords[i * 2 + 1];
      let b = NaN;
      if (r < T.length && T[r] === k && T[r + 1] === j && T[r + 2] === 0) { b = T[r + 3] / 100; r += 4; }
      coords.push(x, z); nuevo.push(0); baja.push(b);
      for (; r < T.length && T[r] === k && T[r + 1] === j; r += 4) {
        const t = T[r + 2] / 1e6;
        coords.push(x + (c.coords[i * 2 + 2] - x) * t, z + (c.coords[i * 2 + 3] - z) * t); nuevo.push(1); baja.push(T[r + 3] / 100);
      }
    }
  }
  offsets[c.types.length] = nuevo.length;
  return { ...c, offsets, coords: Float32Array.from(coords), nuevo: Uint8Array.from(nuevo), baja: Float32Array.from(baja) };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Media flotante de 16 bits, como la guarda la textura: así la CPU usa exactamente los valores que ve la GPU.
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v; const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? sign : sign | (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13);
  if (e >= 31) return sign | 0x7c00;
  return sign | ((e << 10) + ((m + 0x1000) >> 13));
}
function fromHalf(h) {
  const e = (h >> 10) & 31, m = h & 1023, s = h & 0x8000 ? -1 : 1;
  return e === 0 ? s * m * 2 ** -24 : e === 31 ? s * Infinity : s * (1 + m / 1024) * 2 ** (e - 15);
}
const q16 = (v) => fromHalf(toHalf(v));

// Altura base del DEM (core fundido con el contexto) y su pendiente suave: misma cuenta que Heightfield.base y que
// la normal que el shader reconstruye de la textura de normales (diferencias centrales con filtro bilineal).
export function makeBase(m, core, ctx) {
  const layer = (d, ox, oz, sx, sz) => ({ q: d.q, w: d.w, h: d.h, step: d.step, ox, oz, tx: sx / d.w, tz: sz / d.h });
  const C = layer(core, 0, 0, m.core.sizeX, m.core.sizeZ), X = layer(ctx, m.ctx.originX, m.ctx.originZ, m.ctx.sizeX, m.ctx.sizeZ);
  const bil = (L, x, z) => {
    const { q, w, h } = L;
    let fx = (x - L.ox) / L.tx - 0.5, fz = (z - L.oz) / L.tz - 0.5;
    fx = fx < 0 ? 0 : fx > w - 1 ? w - 1 : fx; fz = fz < 0 ? 0 : fz > h - 1 ? h - 1 : fz;
    const i = Math.min(w - 2, Math.floor(fx)), j = Math.min(h - 2, Math.floor(fz)), u = fx - i, v = fz - j, k = j * w + i;
    return ((q[k] * (1 - u) + q[k + 1] * u) * (1 - v) + (q[k + w] * (1 - u) + q[k + w + 1] * u) * v) * L.step;
  };
  const SX = m.core.sizeX, SZ = m.core.sizeZ;
  const base = (x, z) => {
    const w = smooth(0, CORE_BLEND, Math.min(x, SX - x, z, SZ - z));
    if (w >= 1) return bil(C, x, z);
    const c = bil(X, x, z);
    return w <= 0 ? c : c + (bil(C, x, z) - c) * w;
  };
  const grad = (x, z, out) => { // solo el core: fuera de él no hay tallado
    const { q, w, h } = C, kx = C.step / (2 * C.tx), kz = C.step / (2 * C.tz);
    let fx = x / C.tx - 0.5, fz = z / C.tz - 0.5;
    fx = fx < 0 ? 0 : fx > w - 1 ? w - 1 : fx; fz = fz < 0 ? 0 : fz > h - 1 ? h - 1 : fz;
    const i = Math.min(w - 2, Math.floor(fx)), j = Math.min(h - 2, Math.floor(fz)), u = fx - i, v = fz - j;
    let gx = 0, gz = 0;
    for (let c = 0; c < 4; c++) {
      const ii = i + (c & 1), jj = j + (c >> 1), wt = (c & 1 ? u : 1 - u) * (c >> 1 ? v : 1 - v), r = jj * w;
      gx += wt * (q[r + Math.min(ii + 1, w - 1)] - q[r + Math.max(ii - 1, 0)]) * kx;
      gz += wt * (q[Math.min(jj + 1, h - 1) * w + ii] - q[Math.max(jj - 1, 0) * w + ii]) * kz;
    }
    out[0] = gx; out[1] = gz;
  };
  return { base, grad };
}

// Arreglos de trabajo que se reutilizan (uno por casilla), agrandados cuando hace falta. Traen lo de la vez anterior.
const PRESTADOS = [];
function prestado(i, Tipo, n) { let a = PRESTADOS[i]; if (!a || a.length < n) a = PRESTADOS[i] = new Tipo(Math.max(1024, n * 2)); return a; }

// Índice por bloques en formato CSR: off[b]..off[b+1] son los ítems cuya caja toca el bloque b.
function blockIndex(n, nx, nz, box) {
  const cnt = new Uint32Array(nx * nz + 1), r = [0, 0, 0, 0];
  const range = (i) => {
    box(i, r);
    return [Math.max(0, Math.floor(r[0] / BLOCK)), Math.max(0, Math.floor(r[1] / BLOCK)), Math.min(nx - 1, Math.floor(r[2] / BLOCK)), Math.min(nz - 1, Math.floor(r[3] / BLOCK))];
  };
  for (let i = 0; i < n; i++) { const [a, b, c, d] = range(i); for (let j = b; j <= d; j++) for (let k = a; k <= c; k++) cnt[j * nx + k + 1]++; }
  for (let b = 0; b < nx * nz; b++) cnt[b + 1] += cnt[b];
  const ids = new Uint32Array(cnt[nx * nz]), fill = cnt.slice(0, nx * nz);
  for (let i = 0; i < n; i++) { const [a, b, c, d] = range(i); for (let j = b; j <= d; j++) for (let k = a; k <= c; k++) ids[fill[j * nx + k]++] = i; }
  return { off: cnt, ids };
}

// Centro de San José de Maipo (Comercio y Camino al Volcán, dos cuadras a cada lado de la plaza): la plataforma llega hasta las
// puertas, sin taludes junto a la calzada.
const enPueblo = (P, v) => { const x = P[v * 2] + P[v * 2 + 2], z = P[v * 2 + 1] + P[v * 2 + 3]; return x > 82750 && x < 83080 && z > 130480 && z < 131490; };

export class Carve {
  // d: arreglos ya armados (Carve.build en el hilo principal, o copiados al worker). base: makeBase(...).
  constructor(d, base) {
    Object.assign(this, d); // P, H, segV, segK, segPlat, off, ids, B6, boff, bids, nx, nz
    this.base = base.base; this.grad = base.grad;
    this._o = { D: 0, w: 0 }; this._cache = new Map(); this._finos = new Map(); this._finoK = NaN; this._finoL = null;
  }
  data() {
    const { P, H, segV, segK, segPlat, segBank, hondo, hnx, off, ids, B6, boff, bids, nx, nz, flat, sube } = this;
    return { P, H, segV, segK, segPlat, segBank, hondo, hnx, off, ids, B6, boff, bids, nx, nz, flat, sube };
  }

  static build({ lines, bridges, manifest, base, flat }) {
    const nx = Math.ceil(manifest.core.sizeX / BLOCK), nz = Math.ceil(manifest.core.sizeZ / BLOCK);
    // Puentes: tramos con semiancho y marca de estribo (1: el inicio es un extremo del puente, 2: el final).
    const bl = [];
    for (const [w10, flat] of bridges || []) {
      const hw = w10 < 0 ? 1.5 : w10 / 20, n = flat.length / 2;
      for (let i = 0; i < n - 1; i++) bl.push(flat[i * 2] / 10, flat[i * 2 + 1] / 10, flat[i * 2 + 2] / 10, flat[i * 2 + 3] / 10, hw, (i === 0 ? 1 : 0) | (i === n - 2 ? 2 : 0));
    }
    // Un extremo que comparten dos puentes es una junta del tablero, no un estribo (marca 4 o 8: el cauce entre muros pasa por debajo).
    const junta = new Map(), kj = (x, z) => Math.round(x * 2) * 4194304 + Math.round(z * 2);
    for (let o = 0; o < bl.length; o += 6) for (const [f, x, z] of [[1, bl[o], bl[o + 1]], [2, bl[o + 2], bl[o + 3]]]) if (bl[o + 5] & f) junta.set(kj(x, z), (junta.get(kj(x, z)) || 0) + 1);
    for (let o = 0; o < bl.length; o += 6) bl[o + 5] |= (bl[o + 5] & 1 && junta.get(kj(bl[o], bl[o + 1])) > 1 ? 4 : 0) | (bl[o + 5] & 2 && junta.get(kj(bl[o + 2], bl[o + 3])) > 1 ? 8 : 0);
    const B6 = new Float32Array(bl);
    const bix = blockIndex(B6.length / 6, nx, nz, (i, r) => {
      const o = i * 6, pad = B6[o + 4] + 14;
      r[0] = Math.min(B6[o], B6[o + 2]) - pad; r[1] = Math.min(B6[o + 1], B6[o + 3]) - pad; r[2] = Math.max(B6[o], B6[o + 2]) + pad; r[3] = Math.max(B6[o + 1], B6[o + 3]) + pad;
    });
    const self = new Carve({ B6, boff: bix.off, bids: bix.ids, nx, nz }, base);

    if (lines.river) lines = { ...lines, river: densificarRio(lines.river, base.base) };
    lines = { ...lines };
    CLASSES.forEach((name, kind) => { if (kind < RIVER && lines[name] && lines[name].terr) lines[name] = conPuntos(lines[name]); });

    let nv = 0, ns = 0;
    for (const name of CLASSES) { const c = lines[name]; if (c) { nv += c.coords.length / 2; ns += c.coords.length / 2 - c.types.length; } }
    const P = new Float32Array(nv * 2), H = new Float32Array(nv), segV = new Uint32Array(ns), segK = new Uint8Array(ns), segPlat = new Float32Array(ns);
    let v = 0, s = 0;
    CLASSES.forEach((name, kind) => {
      const c = lines[name]; if (!c) return;
      for (let k = 0, e = 1; k < c.types.length; k = e) {
        // Una vía partida por cambios de ancho se perfila entera: partir el perfil dejaba escalones en el terreno.
        for (e = k + 1; e < c.types.length && c.sigue && c.sigue[e]; e++);
        const cadena = new Float32Array((c.offsets[e] - c.offsets[k] - (e - k - 1)) * 2), desde = [];
        let m = 0;
        for (let j = k; j < e; j++) {
          const i0 = c.offsets[j] + (j > k ? 1 : 0); desde.push(j > k ? m - 1 : 0);
          cadena.set(c.coords.subarray(i0 * 2, c.offsets[j + 1] * 2), m * 2); m += c.offsets[j + 1] - i0;
        }
        const h = self._profile(cadena, m, kind, c.types[k] / 20);
        if (e > k + 1) {
          const q = cadena, sv = new Float64Array(m), corte = new Uint8Array(m);
          for (let i = 1; i < m; i++) sv[i] = sv[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]);
          for (let j = 1; j < desde.length; j++) if (c.sigue[k + j] & 2) corte[desde[j]] = 1;
          for (let i = 1, a = 0; i < m; i++) {
            if (corte[i]) continue;
            for (let t = a + 1; t < i; t++) h[t] = h[a] + (h[i] - h[a]) * ((sv[t] - sv[a]) / (sv[i] - sv[a] || 1));
            a = i;
          }
        }
        for (let j = k; j < e; j++) {
          const a = c.offsets[j], b = c.offsets[j + 1], hw = c.types[j] / 20, n = b - a;
          P.set(c.coords.subarray(a * 2, b * 2), v * 2);
          H.set(h.subarray(desde[j - k], desde[j - k] + n), v);
          for (let i = 0; i < n - 1; i++, s++) { segV[s] = v + i; segK[s] = kind; segPlat[s] = kind === 0 && enPueblo(P, v + i) ? 9 : hw + PARAM[kind].shoulder; }
          v += n;
        }
      }
    });
    let v0 = 0; const sube = (self.sube = new Float32Array(nv)); // m que la recta iba sobre el camino de ahora (conRecta)
    CLASSES.forEach((name, kind) => { const c = lines[name]; if (!c) return; if (c.baja) self._seguir(c, kind, P, H, v0); v0 += c.coords.length / 2; });
    const ix = blockIndex(ns, nx, nz, (i, r) => {
      const o = segV[i] * 2, pad = segPlat[i] + (segK[i] === RIVER ? BANK_RIO : BANK_MAX);
      r[0] = Math.min(P[o], P[o + 2]) - pad; r[1] = Math.min(P[o + 1], P[o + 3]) - pad; r[2] = Math.max(P[o], P[o + 2]) + pad; r[3] = Math.max(P[o + 1], P[o + 3]) + pad;
    });
    // El agua se nivela al final, con toda la red a la vista: solo baja (aguas.js).
    const redes = []; let vAgua = P.length / 2; // ríos y canales son las últimas clases
    for (const name of ['canal', 'river']) if (lines[name]) redes.unshift({ c: lines[name], v0: (vAgua -= lines[name].coords.length / 2) });
    // Cuánto queda el agua bajo sus orillas, según el tamaño del río.
    self.redes = lines; self.red = nivelar(redes, P, H, (hw) => (hw >= 12 ? 2 : hw >= 7 ? 1.5 : hw >= 5 ? 1.2 : 0.5), base.base);
    // Talud de cada tramo de río según su desnivel, y grilla con lo más hondo del tallado (cotas del terreno en heightfield.js).
    const segBank = new Float32Array(ns).fill(BANK_MAX), hnx = Math.ceil(manifest.core.sizeX / HONDO), hondo = new Float32Array(hnx * Math.ceil(manifest.core.sizeZ / HONDO));
    for (let i = 0; i < ns; i++) {
      if (segK[i] < RIVER) continue;
      const a = segV[i], ax = P[a * 2], az = P[a * 2 + 1], ex = P[a * 2 + 2] - ax, ez = P[a * 2 + 3] - az, k = Math.max(1, Math.ceil(Math.hypot(ex, ez) / 30));
      let deep = 0;
      for (let j = 0; j <= k; j++) {
        const x = ax + (ex * j) / k, z = az + (ez * j) / k, d = base.base(x, z) - H[a] - (H[a + 1] - H[a]) * (j / k), c = Math.floor(z / HONDO) * hnx + Math.floor(x / HONDO);
        deep = Math.max(deep, d); if (x >= 0 && x < hnx * HONDO && d > hondo[c]) hondo[c] = d;
      }
      if (segK[i] === RIVER) segBank[i] = Math.min(BANK_RIO, Math.max(BANK_MAX, deep));
    }
    lines.canal && lines.canal.types.forEach((t, k) => { // bajo tierra no se talla: el tramo queda sin alcance. El Mapocho lleva muro casi vertical
      const oculto = lines.canal.tapado && lines.canal.tapado[k], rio = lines.canal.muro && lines.canal.muro[k] === 1; if (oculto || rio) for (let i = lines.canal.offsets[k] - k; i < lines.canal.offsets[k + 1] - k - 1; i++) { const q = ns - lines.canal.coords.length / 2 + lines.canal.types.length + i; if (oculto) segPlat[q] = segBank[q] = 0; else segBank[q] = MURO_RIO; }
    });
    Object.assign(self, { segBank, hondo, hnx, flat: flat && [].concat(flat), P, H, segV, segK, segPlat, off: ix.off, ids: ix.ids });
    return self;
  }

  // Cuánto baja el tallado, como mucho, en el rectángulo: para que el terreno no se descarte antes de tiempo.
  hondura(x0, z0, x1, z1) {
    const n = this.hnx, m = this.hondo.length / n, r = BANK_RIO; let d = 0;
    for (let j = Math.max(0, Math.floor((z0 - r) / HONDO)); j <= Math.min(m - 1, Math.floor((z1 + r) / HONDO)); j++)
      for (let i = Math.max(0, Math.floor((x0 - r) / HONDO)); i <= Math.min(n - 1, Math.floor((x1 + r) / HONDO)); i++) d = Math.max(d, this.hondo[j * n + i]);
    return d;
  }

  // Distancia al borde de la calzada del puente más cercano (negativa sobre el tablero).
  _bridgeGap(x, z) {
    const bi = Math.floor(x / BLOCK), bj = Math.floor(z / BLOCK);
    if (bi < 0 || bj < 0 || bi >= this.nx || bj >= this.nz) return Infinity;
    const b = bj * this.nx + bi, B6 = this.B6;
    let best = Infinity;
    for (let k = this.boff[b]; k < this.boff[b + 1]; k++) {
      const o = this.bids[k] * 6, ax = B6[o], az = B6[o + 1], ex = B6[o + 2] - ax, ez = B6[o + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9)));
      best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t) - B6[o + 4]);
    }
    return best;
  }

  // Baja los vértices listados desde la recta entre las anclas: los vértices de OSM que no marcan solo un cambio de ancho.
  _seguir(c, kind, P, H, v0) {
    for (let k = 0, e = 1; k < c.types.length; k = e) {
      for (e = k + 1; e < c.types.length && c.sigue && c.sigue[e]; e++);
      const idx = [], ancla = [];
      for (let j = k; j < e; j++) {
        if (j > k && c.sigue[j] & 2) ancla[ancla.length - 1] = false;
        for (let i = c.offsets[j] + (j > k ? 1 : 0); i < c.offsets[j + 1]; i++) { idx.push(v0 + i); ancla.push(!c.nuevo[i]); }
        if (j > k) { const i = c.offsets[j]; H[v0 + i] = H[v0 + c.offsets[j] - 1]; } // la junta repetida
      }
      const m = idx.length, s = new Float64Array(m);
      for (let i = 1; i < m; i++) s[i] = s[i - 1] + Math.hypot(P[idx[i] * 2] - P[idx[i - 1] * 2], P[idx[i] * 2 + 1] - P[idx[i - 1] * 2 + 1]);
      for (let a = 0, b = 1; b < m; b++) {
        if (!ancla[b] && b < m - 1) continue;
        const h0 = H[idx[a]], h1 = H[idx[b]], L = s[b] - s[a] || 1;
        for (let i = a + 1; i < b; i++) {
          const d = c.baja[idx[i] - v0];
          if (d === d) { H[idx[i]] = h0 + (h1 - h0) * ((s[i] - s[a]) / L) - d; this.sube[idx[i]] = d; }
        }
        a = b;
      }
      for (let j = k + 1; j < e; j++) { const i = v0 + c.offsets[j]; H[i] = H[i - 1]; this.sube[i] = this.sube[i - 1]; }
    }
  }

  // Evalúa f con los caminos a la cota de la recta entre vértices de OSM (la que tenían antes de seguir el terreno).
  conRecta(f) {
    if (!this.sube) return f();
    const H = this.H; this.H = this.recta || (this.recta = H.map((h, i) => h + this.sube[i]));
    try { return f(); } finally { this.H = H; }
  }

  // Cota objetivo en cada vértice de una línea: el DEM muestreado cada pocos metros y suavizado a lo largo del trazado.
  // Devuelve un arreglo que se reutiliza en la llamada siguiente: son cientos de miles de vías y pedir uno por cada una pesaba.
  _profile(pts, n, kind, hw) {
    const out = prestado(0, Float32Array, n), base = this.base;
    const sv = prestado(1, Float64Array, n); sv[0] = 0;
    for (let i = 1; i < n; i++) sv[i] = sv[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    const L = sv[n - 1], m = Math.max(2, Math.ceil(L / PARAM[kind].step) + 1), ds = L / (m - 1) || 1;
    const hb = prestado(2, Float64Array, m), mark = prestado(3, Uint8Array, m); mark.fill(0, 0, m);
    for (let i = 0, seg = 0; i < m; i++) {
      const s = i * ds;
      while (seg < n - 2 && sv[seg + 1] < s) seg++;
      const t = Math.max(0, Math.min(1, (s - sv[seg]) / (sv[seg + 1] - sv[seg] || 1)));
      const x = pts[seg * 2] + (pts[seg * 2 + 2] - pts[seg * 2]) * t, z = pts[seg * 2 + 1] + (pts[seg * 2 + 3] - pts[seg * 2 + 1]) * t;
      hb[i] = base(x, z);
      if (kind === RIVER) { // el DEM corre a veces el fondo de una quebrada angosta: vale el punto más bajo de la sección, hasta medio metro bajo el eje
        const dx = pts[seg * 2 + 2] - pts[seg * 2], dz = pts[seg * 2 + 3] - pts[seg * 2 + 1], l = Math.hypot(dx, dz) || 1, eje = hb[i];
        for (const o of [-24, -12, 12, 24]) hb[i] = Math.max(eje - 0.5, Math.min(hb[i], base(x - (dz / l) * o, z + (dx / l) * o)));
      }
      if (kind < RIVER) mark[i] = this._bridgeGap(x, z) < 1 ? 1 : 0;           // sobre un puente: el DEM es el fondo de la quebrada
    }
    if (kind < RIVER) { // el tramo sobre un puente se reemplaza por la recta entre sus extremos
      for (let i = 0; i < m; i++) {
        if (!mark[i]) continue;
        let j = i; while (j < m && mark[j]) j++;
        const a = i > 0 ? hb[i - 1] : j < m ? hb[j] : hb[i], b = j < m ? hb[j] : a;
        for (let k = i; k < j; k++) hb[k] = a + ((b - a) * (k - i + 1)) / (j - i + 1);
        i = j;
      }
    }
    // Dos pasadas de media móvil (≈ triangular) con borde fijo.
    const r = Math.max(1, Math.round(PARAM[kind].smooth / (2 * ds)));
    let hs = hb;
    for (let pass = 0; pass < 2; pass++) {
      const acc = prestado(4, Float64Array, m + 1), next = prestado(5 + pass, Float64Array, m); acc[0] = 0;
      for (let i = 0; i < m; i++) acc[i + 1] = acc[i] + hs[i];
      for (let i = 0; i < m; i++) {
        const a = i - r, b = i + r;
        let sum = acc[Math.min(m, b + 1)] - acc[Math.max(0, a)];
        if (a < 0) sum += -a * hs[0];
        if (b >= m) sum += (b - m + 1) * hs[m - 1];
        next[i] = sum / (2 * r + 1);
      }
      hs = next;
    }
    for (let i = 0; i < n; i++) {
      const f = Math.min(m - 1, sv[i] / ds), k = Math.min(m - 2, Math.floor(f)), t = f - k;
      out[i] = hs[k] + (hs[k + 1] - hs[k]) * t;
    }
    return out;
  }

  // Tallado exacto en (x, z). `o` se reutiliza: { D, w, s }; s dice cuánto de eso es suelo sin plantas (calzada, terraza).
  query(x, z, o = this._o) { this._consulta(x, z, o); return this.explanadas ? this._explana(x, z, o) : o; }
  // Suelo parejo bajo cada cuadra modelada (cuadra.js), a la altura de su calle: sin esto el cerro asoma en portales y antejardines.
  _explana(x, z, o) {
    if (this._exDe !== this.explanadas) this._reparte();
    const k64 = Math.floor(x / 64) * 65536 + Math.floor(z / 64); if (k64 !== this._exK) { this._exK = k64; this._exL = this._ex.get(k64); } // los puntos vienen seguidos
    const cerca = this._exL; if (!cerca) return o; // se pregunta miles de veces por cuadro: solo las cuadras de ahí
    for (const e of cerca) {
      const dx = x - e.o[0], dz = z - e.o[1], s = dx * e.u[0] + dz * e.u[1], d = dx * e.u[1] - dz * e.u[0];
      if (s < -2.4 || s > e.largo + 2.4 || d < e.calzada + 0.3 || d > e.hasta + 2.5 || (e.huecos || []).some(([a, b]) => s > a && s < b)) continue;
      const k = smooth(e.calzada + 0.3, e.plana || e.fachada - 0.4, d) * (1 - smooth(e.hasta, e.hasta + 2.5, d)) * smooth(-2.4, -1.4, s) * (1 - smooth(e.largo + 1.4, e.largo + 2.4, s)); if (k <= 0) continue;
      const t = Math.min(e.largo, Math.max(0, s)), c = e.calzada - 0.5, px = e.o[0] + e.u[0] * t + e.u[1] * c, pz = e.o[1] + e.u[1] * t - e.u[0] * c, q = this._consulta(px, pz, (this._e = this._e || { D: 0, w: 0 }));
      const D = this.base(px, pz) + q.w * q.D - 0.04 - this.base(x, z), wD = o.w * o.D * (1 - k) + k * D; o.w += (1 - o.w) * k; o.s += (1 - o.s) * k; o.D = wD / o.w;
    }
    return o;
  }
  _reparte() { // cada cuadra, anotada en los cuadros de 64 m que toca, en el mismo orden
    this._exDe = this.explanadas; this._ex = new Map(); this._exK = NaN;
    for (const e of this.explanadas) {
      const X = [], Z = []; for (const s of [-5, e.largo + 5]) for (const d of [e.calzada - 3, e.hasta + 5]) { X.push(e.o[0] + s * e.u[0] + d * e.u[1]); Z.push(e.o[1] + s * e.u[1] - d * e.u[0]); }
      for (let i = Math.floor(Math.min(...X) / 64); i <= Math.floor(Math.max(...X) / 64); i++) for (let j = Math.floor(Math.min(...Z) / 64); j <= Math.floor(Math.max(...Z) / 64); j++) { const k = i * 65536 + j; if (!this._ex.has(k)) this._ex.set(k, []); this._ex.get(k).push(e); }
    }
  }
  _consulta(x, z, o) {
    o.v = 0; this._calles(x, z, o); o.s = o.v ? 0 : o.w; // v: área verde de una tesela de ciudad, pareja pero con vegetación
    // Relieve fino de los cerros con terrazas y peñones (cerros.js): alturas a 1 m que reemplazan al DEM en su planta.
    if (this.relieves) for (const r of this.relieves) {
      const fx = x - r.x0, fz = z - r.z0; if (fx < 0 || fz < 0 || fx >= r.w - 1 || fz >= r.h - 1) continue;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * r.w + i, q = k + r.w, P = r.p, Y = r.y;
      const p = ((P[k] * (1 - u) + P[k + 1] * u) * (1 - v) + (P[q] * (1 - u) + P[q + 1] * u) * v) / 255; if (p <= 0) continue;
      const y = (Y[k] * (1 - u) + Y[k + 1] * u) * (1 - v) + (Y[q] * (1 - u) + Y[q + 1] * u) * v, w = Math.max(o.w, p);
      o.D = (o.w * o.D * (1 - p) + p * (y - this.base(x, z))) / w; o.w = w;
      if (p > 0.5) o.s = r.o[(v > 0.5 ? q : k) + (u > 0.5 ? 1 : 0)] ? 1 : 0;
    }
    return o;
  }
  _calles(x, z, o) {
    if (this.teselas && this.teselas.size) return this._queryTeselas(x, z, o);
    const F = this.flat; // zonas urbanas (urban.js): el terreno queda liso y un poco hundido, bajo la calle dibujada aparte
    if (!F) return this._query(x, z, o);
    for (const f of F) {
      const e = Math.min(x - f.x0, f.x1 - x, z - f.z0, f.z1 - z);
      if (e >= 0) { o.w = 1; o.D = -f.drop * smooth(0, 3, e); return o; }
    }
    this._query(x, z, o);
    for (const f of F) {
      const e = Math.min(x - f.x0, f.x1 - x, z - f.z0, f.z1 - z);
      if (e > -12) { const k = smooth(-12, 0, e), wD = o.w * o.D * (1 - k); o.w = Math.max(o.w, k); o.D = wD / o.w; }
    }
    return o;
  }
  // Con teselas de ciudad montadas (teselas/teselas.js; clave ti * 4096 + tj, de 512 m): el terreno queda liso y hundido bajo las calles de
  // todas ellas y de las zonas fijas como una sola mancha, así no asoma en la junta de dos vecinas; el desvanecido va solo en el borde de
  // afuera. Cada una trae un mapa de 2 m: 1 río (tallado natural), 2 área verde (a ras de la solera, y crece vegetación), 0 calle.
  ponTesela({ i, j, mapa, drop }) { const T = (this.teselas = this.teselas || new Map()), k = i * 4096 + j; if (mapa) T.set(k, mapa); else T.delete(k); this.dropT = drop; this._cache.clear(); }
  _plano(x, z) { // -1 fuera de la mancha
    const m = this.teselas.get(Math.floor(x / 512) * 4096 + Math.floor(z / 512)); if (m) return m[(Math.floor(z / 2) & 255) * 256 + (Math.floor(x / 2) & 255)];
    for (const f of this.flat || []) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return 0; return -1;
  }
  _queryTeselas(x, z, o) {
    o.v = 0; const c = this._plano(x, z); if (c === 1) return this._query(x, z, o); if (c === 2) { o.w = 1; o.D = 0.1; o.v = 1; return o; }
    if (c === 0) {
      const i = Math.floor(x / 512), j = Math.floor(z / 512), lx = x - i * 512, lz = z - j * 512; let e = 3, m = 0; // m: distancia al borde de su tesela o de su zona
      if (this.teselas.has(i * 4096 + j)) m = Math.min(lx, 512 - lx, lz, 512 - lz); else for (const f of this.flat || []) m = Math.max(m, Math.min(x - f.x0, f.x1 - x, z - f.z0, f.z1 - z));
      if (m <= 3) { const P = (a, b) => this._plano(x + a, z + b) >= 0; e = 0; while (e < 3 && P(e + 1, 0) && P(-e - 1, 0) && P(0, e + 1) && P(0, -e - 1)) e++; }
      o.w = 1; o.D = -this.dropT * smooth(0, 3, e); return o;
    }
    this._query(x, z, o); let k = 0; // distancia a la mancha, hasta 12 m
    const d = (x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), pone = (q) => { if (q < 12) k = Math.max(k, smooth(-12, 0, -q)); };
    for (const f of this.flat || []) pone(d(f.x0, f.z0, f.x1, f.z1));
    for (let i = Math.floor((x - 12) / 512); i <= Math.floor((x + 12) / 512); i++) for (let j = Math.floor((z - 12) / 512); j <= Math.floor((z + 12) / 512); j++) if (this.teselas.has(i * 4096 + j)) pone(d(i * 512, j * 512, i * 512 + 512, j * 512 + 512));
    if (k > 0) { const wD = o.w * o.D * (1 - k); o.w = Math.max(o.w, k); o.D = wD / o.w; }
    return o;
  }
  // Los tramos del bloque que pueden alcanzar algún punto de la celda de FINO metros de (x, z), en el mismo orden. Un bloque
  // trae cientos y casi ninguno llega: la ventana pregunta un millón de puntos.
  _cerca(x, z, blk) {
    const fi = Math.floor(x / FINO), fj = Math.floor(z / FINO), key = fi * 65536 + fj;
    if (key === this._finoK) return this._finoL;
    let l = this._finos.get(key);
    if (!l) {
      const cx = (fi + 0.5) * FINO, cz = (fj + 0.5) * FINO, medio = FINO * Math.SQRT1_2 + RETIRO + 0.1; // media diagonal de la celda y holgura
      const P = this.P, segV = this.segV, segPlat = this.segPlat, segBank = this.segBank, ids = this.ids, van = [];
      for (let k = this.off[blk], a1 = this.off[blk + 1]; k < a1; k++) {
        const s = ids[k], v = segV[s], ax = P[v * 2], az = P[v * 2 + 1], ex = P[v * 2 + 2] - ax, ez = P[v * 2 + 3] - az, r = segPlat[s] + segBank[s] + medio;
        let t = ((cx - ax) * ex + (cz - az) * ez) / (ex * ex + ez * ez || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = cx - ax - ex * t, pz = cz - az - ez * t;
        if (px * px + pz * pz <= r * r) van.push(s);
      }
      if (this._finos.size > 20000) this._finos.clear();
      this._finos.set(key, (l = Uint32Array.from(van)));
    }
    this._finoK = key; this._finoL = l;
    return l;
  }
  _query(x, z, o) {
    o.D = 0; o.w = 0;
    const bi = Math.floor(x / BLOCK), bj = Math.floor(z / BLOCK);
    if (bi < 0 || bj < 0 || bi >= this.nx || bj >= this.nz) return o;
    const blk = bj * this.nx + bi;
    if (this.off[blk] === this.off[blk + 1]) return o;
    // Solo la ventana (puntos seguidos) usa las listas finas; los puntos sueltos del hilo principal recorren el bloque.
    let ids = this.ids, k0 = this.off[blk], k1 = this.off[blk + 1];
    if (this.dibujo) { ids = this._cerca(x, z, blk); k0 = 0; k1 = ids.length; if (!k1) return o; }
    // Máscaras de los puentes: sobre el tablero y cerca de él no se talla el camino; en los estribos, tampoco el río.
    let mRoad = 0, mEnd = 0, mMuro = 0;
    const B6 = this.B6;
    for (let k = this.boff[blk]; k < this.boff[blk + 1]; k++) {
      const b = this.bids[k] * 6, ax = B6[b], az = B6[b + 1], ex = B6[b + 2] - ax, ez = B6[b + 3] - az, hw = B6[b + 4], fl = B6[b + 5];
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9)));
      // Desde el borde exterior del suavizado la máscara vale 0: ahí no se llama a Math.hypot, que deja basura.
      const px = x - ax - ex * t, pz = z - az - ez * t, ux = x - ax, uz = z - az, vx = ux - ex, vz = uz - ez, r12 = (hw + 12) * (hw + 12) * 1.000001, r4 = (hw + 4) * (hw + 4) * 1.000001;
      if (px * px + pz * pz < r12) mRoad = Math.max(mRoad, 1 - smooth(hw + 2, hw + 12, Math.hypot(px, pz)));
      if ((fl & 5) === 1 && ux * ux + uz * uz < r4) mMuro = Math.max(mMuro, 1 - smooth(hw + 1, hw + 4, Math.hypot(ux, uz)));
      if ((fl & 10) === 2 && vx * vx + vz * vz < r4) mMuro = Math.max(mMuro, 1 - smooth(hw + 1, hw + 4, Math.hypot(x - ax - ex, z - az - ez)));
      if (fl & 1 && ux * ux + uz * uz < r12) mEnd = Math.max(mEnd, 1 - smooth(hw + 3, hw + 12, Math.hypot(ux, uz)));
      if (fl & 2 && vx * vx + vz * vz < r12) mEnd = Math.max(mEnd, 1 - smooth(hw + 3, hw + 12, Math.hypot(x - ax - ex, z - az - ez)));
    }
    const P = this.P, H = this.H, segV = this.segV, segK = this.segK, segPlat = this.segPlat;
    let b0 = NaN, S = 0, SD = 0, W = 0;
    for (let k = k0; k < k1; k++) {
      const s = ids[k], v = segV[s], rio = segK[s] === CANAL && this.segBank[s] === B_RIO, plat = segPlat[s] + (rio && this.dibujo ? RETIRO : 0), reach = plat + this.segBank[s];
      const ax = P[v * 2], az = P[v * 2 + 1], ex = P[v * 2 + 2] - ax, ez = P[v * 2 + 3] - az;
      let t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const fx = ax + ex * t, fz = az + ez * t, px = x - fx, pz = z - fz, d2 = px * px + pz * pz;
      if (d2 >= reach * reach) continue;
      const kind = segK[s], mask = kind === CANAL ? (d2 > plat * plat ? mMuro : 0) : kind === RIVER ? mEnd : mRoad;
      if (mask >= 1) continue;
      let h = H[v] + (H[v + 1] - H[v]) * t;
      if (rio && !this.dibujo && d2 > (plat - BANQUETA) ** 2) h += ALTO_BANQUETA * smooth(plat - BANQUETA, plat - BANQUETA + 0.4, Math.sqrt(d2));
      let wi = 1;
      if (d2 > plat * plat) {
        // Talud: del borde de la plataforma al terreno natural, más ancho mientras más desnivel haya en ese borde.
        const d = Math.sqrt(d2), f = plat / d, prm = PARAM[kind];
        const bw = Math.min(this.segBank[s], prm.bank + prm.k * Math.abs(this.base(fx + px * f, fz + pz * f) - h)), e = d - plat;
        if (e >= bw) continue;
        const u = e / bw; wi = 1 - u * u * (3 - 2 * u);
      }
      wi *= 1 - mask;
      // Donde se juntan dos tallados manda el más fuerte (peso a la sexta): un camino junto al río no se ladea hacia él.
      let q = wi * wi * wi; q *= q;
      if (b0 !== b0) b0 = this.base(x, z);
      S += q; SD += q * (h - b0); if (wi > W) W = wi;
    }
    if (S > 0) { o.D = SD / S; o.w = W; }
    return o;
  }

  // Lo mismo que interpola la GPU en la ventana `win` ({ ox, oz, s, N }): bilineal entre los vértices de la grilla, con
  // valores de 16 bits y el desvanecido del borde. Así la física y el terreno dibujado calzan al milímetro.
  sample(x, z, win, o = this._o) {
    o.D = 0; o.w = 0; o.s = 0;
    if (!win) return o;
    const fx = (x - win.ox) / win.s, fz = (z - win.oz) / win.s, n = win.N - 1, e = Math.min(fx, fz, n - fx, n - fz);
    if (e <= 0) return o;
    const i = Math.min(n - 1, Math.floor(fx)), j = Math.min(n - 1, Math.floor(fz)), u = fx - i, v = fz - j;
    const gi = Math.round(win.ox / win.s) + i, gj = Math.round(win.oz / win.s) + j;
    const a = this._corner(gi, gj, win.s), b = this._corner(gi + 1, gj, win.s), c = this._corner(gi, gj + 1, win.s), d = this._corner(gi + 1, gj + 1, win.s);
    o.D = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (c[0] * (1 - u) + d[0] * u) * v;
    o.s = (v > 0.5 ? (u > 0.5 ? d : c) : u > 0.5 ? b : a)[2];
    o.w = ((a[1] * (1 - u) + b[1] * u) * (1 - v) + (c[1] * (1 - u) + d[1] * u) * v) * smooth(0, CARVE_FADE, e);
    return o;
  }
  _corner(gi, gj, s) {
    const key = gi * 1048576 + gj;
    let c = this._cache.get(key);
    if (!c) {
      if (this._cache.size > 8192) this._cache.clear();
      const o = this.query(gi * s, gj * s, {});
      c = [q16(o.D), q16(o.w), o.s]; this._cache.set(key, c);
    }
    return c;
  }

  // Ventana de N×N vértices cada s metros desde (ox, oz), en RGBA de 16 bits: D, w y el cambio que el tallado le hace
  // a la pendiente (para sombrear con la normal correcta sin leer la textura cuatro veces en el fragment shader).
  window(ox, oz, N, s) {
    const n2 = N * N, D = new Float32Array(n2), W = new Float32Array(n2), o = { D: 0, w: 0 }; this.dibujo = true;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { this.query(ox + i * s, oz + j * s, o); D[k] = o.D; W[k] = o.w; }
    this.dibujo = false;
    const out = new Uint16Array(n2 * 4), g = [0, 0], base = this.base;
    const wd = (k) => W[k] * D[k];
    // La cota base de cada vértice de la grilla se calcula una vez: la piden él y sus cuatro vecinos. (Con ox y s enteros,
    // ox + i·s + s es exactamente la del vértice de al lado.)
    const B = Number.isInteger(ox) && Number.isInteger(oz) && Number.isInteger(s) ? new Float64Array((N + 2) * (N + 2)).fill(NaN) : null;
    const cota = B ? (i, j) => { const k = (j + 1) * (N + 2) + i + 1; let b = B[k]; if (b !== b) b = B[k] = base(ox + i * s, oz + j * s); return b; } : (i, j) => base(ox + i * s, oz + j * s);
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const w = W[k];
      // La pendiente del relieve tallado es ∇base + ∇(w·D). El shader ya tiene la pendiente suave del DEM (gS), así
      // que se le pasa la diferencia: ∇(w·D) + w·(∇base − gS), con ∇base por diferencias en la misma grilla.
      let gx = 0, gz = 0;
      if (w > 0 || (i > 0 && W[k - 1] > 0) || (i < N - 1 && W[k + 1] > 0) || (j > 0 && W[k - N] > 0) || (j < N - 1 && W[k + N] > 0)) {
        const il = i > 0 ? k - 1 : k, ir = i < N - 1 ? k + 1 : k, jl = j > 0 ? k - N : k, jr = j < N - 1 ? k + N : k;
        gx = (wd(ir) - wd(il)) / (((ir - il) || 1) * s); gz = (wd(jr) - wd(jl)) / ((((jr - jl) / N) || 1) * s);
        if (w > 0) {
          const x = ox + i * s, z = oz + j * s;
          this.grad(x, z, g);
          gx += w * ((cota(i + 1, j) - cota(i - 1, j)) / (2 * s) - g[0]);
          gz += w * ((cota(i, j + 1) - cota(i, j - 1)) / (2 * s) - g[1]);
        }
      }
      out[k * 4] = toHalf(D[k]); out[k * 4 + 1] = toHalf(w); out[k * 4 + 2] = toHalf(gx); out[k * 4 + 3] = toHalf(gz);
    }
    return out;
  }
}
