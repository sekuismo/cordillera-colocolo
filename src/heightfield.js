// Campo de alturas en CPU. Replica exactamente la función de altura del vertex shader (shaders.js → HEIGHT_GLSL)
// para que la física del gato y el terreno dibujado coincidan al centímetro.
import * as THREE from 'three';

export const NOISE_SIZE = 256;
// Octavas de detalle bajo la resolución del DEM: [tamaño de la baldosa en m, amplitud en m, offset uv].
// Las 3 primeras desplazan geometría; las 3 últimas solo aportan relieve y grano en el sombreado.
export const OCTAVES = [
  { tile: 384, amp: 2.6, off: [0.0, 0.0] },
  { tile: 96, amp: 0.75, off: [0.37, 0.11] },
  { tile: 24, amp: 0.2, off: [0.71, 0.53] },
  { tile: 6, amp: 0.055, off: [0.13, 0.83] },
  { tile: 1.5, amp: 0.014, off: [0.59, 0.29] },
  { tile: 0.41, amp: 0.004, off: [0.23, 0.67] },
];
export const CARVE_PON = 300;
export const CORE_BLEND = 1500; // m: banda donde el core se funde con el contexto

// Ruido de gradiente periódico (fBm de 3 octavas) → canales: altura, d/du, d/dv, ruido extra para color.
export function makeNoise(seed = 7) {
  const N = NOISE_SIZE, data = new Float32Array(N * N * 4);
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (period, ch, gain) => {
    const g = new Float32Array(period * period * 2);
    for (let i = 0; i < period * period; i++) { const a = rnd() * Math.PI * 2; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = ((x + 0.5) / N) * period, fy = ((y + 0.5) / N) * period;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const dot = (ix, iy, dx, dy) => { const k = (((iy % period) * period) + (ix % period)) * 2; return g[k] * dx + g[k + 1] * dy; };
      const a = dot(x0, y0, tx, ty), b = dot(x0 + 1, y0, tx - 1, ty), c = dot(x0, y0 + 1, tx, ty - 1), d = dot(x0 + 1, y0 + 1, tx - 1, ty - 1);
      const u = fade(tx), v = fade(ty);
      data[(y * N + x) * 4 + ch] += (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * gain * 1.5;
    }
  };
  layer(8, 0, 1); layer(16, 0, 0.5); layer(32, 0, 0.25);
  layer(8, 3, 1); layer(16, 3, 0.5); layer(32, 3, 0.25); layer(64, 3, 0.2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (ix, iy) => data[((((iy + N) % N) * N) + ((ix + N) % N)) * 4];
    const o = (y * N + x) * 4;
    data[o + 1] = (at(x + 1, y) - at(x - 1, y)) * 0.5 * N; // derivada respecto a u (una baldosa = 1)
    data[o + 2] = (at(x, y + 1) - at(x, y - 1)) * 0.5 * N;
  }
  return data;
}

export function noiseTexture(data) {
  const N = NOISE_SIZE, mipmaps = [];
  let cur = data, size = N;
  for (;;) {
    const half = new Uint16Array(cur.length);
    for (let i = 0; i < cur.length; i++) half[i] = THREE.DataUtils.toHalfFloat(cur[i]);
    mipmaps.push({ data: half, width: size, height: size });
    if (size === 1) break;
    const ns = size >> 1, next = new Float32Array(ns * ns * 4);
    for (let y = 0; y < ns; y++) for (let x = 0; x < ns; x++) for (let c = 0; c < 4; c++)
      next[(y * ns + x) * 4 + c] = (cur[((2 * y) * size + 2 * x) * 4 + c] + cur[((2 * y) * size + 2 * x + 1) * 4 + c] + cur[((2 * y + 1) * size + 2 * x) * 4 + c] + cur[((2 * y + 1) * size + 2 * x + 1) * 4 + c]) / 4;
    cur = next; size = ns;
  }
  const tex = new THREE.DataTexture(mipmaps[0].data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mipmaps = mipmaps;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Cuánto relieve procedural admite un punto según su pendiente: nada en agua/planicies, todo en laderas.
export const roughAmp = (s2) => 0.2 * smooth(0.00008, 0.0008, s2) + 0.8 * smooth(0.002, 0.07, s2);

export class Layer {
  constructor(d, originX, originZ, sizeX, sizeZ) {
    Object.assign(this, d); // q, w, h, step, normals, mins, maxs, dims
    this.ox = originX; this.oz = originZ; this.sx = sizeX; this.sz = sizeZ;
    this.tx = sizeX / d.w; this.tz = sizeZ / d.h;
  }
  bilinear(x, z) {
    const { q, w, h } = this;
    let fx = (x - this.ox) / this.tx - 0.5, fz = (z - this.oz) / this.tz - 0.5;
    fx = fx < 0 ? 0 : fx > w - 1 ? w - 1 : fx; fz = fz < 0 ? 0 : fz > h - 1 ? h - 1 : fz;
    const i = Math.min(w - 2, Math.floor(fx)), j = Math.min(h - 2, Math.floor(fz)), u = fx - i, v = fz - j, k = j * w + i;
    return ((q[k] * (1 - u) + q[k + 1] * u) * (1 - v) + (q[k + w] * (1 - u) + q[k + w + 1] * u) * v) * this.step;
  }
  slope(x, z, out) { // normal bilineal (x, z), igual que textureLod con filtro lineal y clamp
    const { normals: n, w, h } = this;
    let fx = (x - this.ox) / this.tx - 0.5, fz = (z - this.oz) / this.tz - 0.5;
    fx = fx < 0 ? 0 : fx > w - 1 ? w - 1 : fx; fz = fz < 0 ? 0 : fz > h - 1 ? h - 1 : fz;
    const i = Math.min(w - 2, Math.floor(fx)), j = Math.min(h - 2, Math.floor(fz)), u = fx - i, v = fz - j, k = (j * w + i) * 2;
    const m = (c) => ((n[k + c] * (1 - u) + n[k + 2 + c] * u) * (1 - v) + (n[k + w * 2 + c] * (1 - u) + n[k + w * 2 + 2 + c] * u) * v - 128) / 127;
    out[0] = m(0); out[1] = m(1);
  }
  // Cotas conservadoras [min, max] del rectángulo x0..x1, z0..z1 (se une con lo que ya traiga `out`).
  bounds(x0, z0, x1, z1, out) {
    const { w, h } = this;
    let i0 = Math.floor((x0 - this.ox) / this.tx - 0.5) - 1, i1 = Math.ceil((x1 - this.ox) / this.tx - 0.5) + 1;
    let j0 = Math.floor((z0 - this.oz) / this.tz - 0.5) - 1, j1 = Math.ceil((z1 - this.oz) / this.tz - 0.5) + 1;
    i0 = Math.max(0, Math.min(w - 1, i0)); i1 = Math.max(0, Math.min(w - 1, i1));
    j0 = Math.max(0, Math.min(h - 1, j0)); j1 = Math.max(0, Math.min(h - 1, j1));
    let k = 0;
    while (((i1 >> k) - (i0 >> k)) > 2 || ((j1 >> k) - (j0 >> k)) > 2) k++;
    const mn = k ? this.mins[k - 1] : this.q, mx = k ? this.maxs[k - 1] : this.q, pw = k ? this.dims[(k - 1) * 2] : w;
    let lo = out[0], hi = out[1];
    for (let j = j0 >> k; j <= j1 >> k; j++) for (let i = i0 >> k; i <= i1 >> k; i++) {
      const a = mn[j * pw + i] * this.step, b = mx[j * pw + i] * this.step;
      if (a < lo) lo = a; if (b > hi) hi = b;
    }
    out[0] = lo; out[1] = hi;
  }
}

export class Heightfield {
  constructor(manifest, core, ctx, noise) {
    this.m = manifest;
    this.core = new Layer(core, 0, 0, manifest.core.sizeX, manifest.core.sizeZ);
    this.ctx = new Layer(ctx, manifest.ctx.originX, manifest.ctx.originZ, manifest.ctx.sizeX, manifest.ctx.sizeZ);
    this.noise = noise;
    this._s = [0, 0]; this._s2 = [0, 0];
    // El fBm se pasa un poco de ±1; los cortes y cauces tallados (carve.js) bajan o suben hasta ~10 m el DEM.
    this.detailMax = (OCTAVES[0].amp + OCTAVES[1].amp + OCTAVES[2].amp) * 1.5 + 10;
    this.carve = null;  // Carve: plataformas de caminos y cauces de ríos
    this.cwin = null;   // ventana de tallado que tiene cargada la GPU ({ ox, oz, s, N })
    this.urban = null;  // Urban: dentro de su rectángulo, el suelo es la calle o la vereda, sin ruido ni tallado
    this.pon = null;    // Layer del poniente (poniente.js): solo manda en x < 0
    this.lastW = 0;     // cuánto suelo tallado sin plantas había en la última llamada a height()
  }
  coreWeight(x, z) {
    const d = Math.min(x, this.core.sx - x, z, this.core.sz - z);
    return smooth(0, CORE_BLEND, d);
  }
  ponWeight(x, z) {
    const p = this.pon; if (!p || x >= 0) return 0;
    return smooth(0, CORE_BLEND, Math.min(-x, x - p.ox, z - p.oz, p.oz + p.sz - z));
  }
  base(x, z) {
    if (x < 0 && this.pon) { const p = this.ponWeight(x, z); if (p > 0) { const c = this.ctx.bilinear(x, z); return c + (this.pon.bilinear(x, z) - c) * p; } }
    const w = this.coreWeight(x, z);
    if (w >= 1) return this.core.bilinear(x, z);
    const c = this.ctx.bilinear(x, z);
    return w <= 0 ? c : c + (this.core.bilinear(x, z) - c) * w;
  }
  noiseAt(u, v, ch) {
    const N = NOISE_SIZE, d = this.noise;
    const fx = (u - Math.floor(u)) * N - 0.5, fy = (v - Math.floor(v)) * N - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const xa = (x0 + N) % N, xb = (x0 + 1) % N, ya = (y0 + N) % N, yb = (y0 + 1) % N;
    return (d[(ya * N + xa) * 4 + ch] * (1 - tx) + d[(ya * N + xb) * 4 + ch] * tx) * (1 - ty) + (d[(yb * N + xa) * 4 + ch] * (1 - tx) + d[(yb * N + xb) * 4 + ch] * tx) * ty;
  }
  slope2(x, z) {
    const w = this.coreWeight(x, z), s = this._s;
    if (w >= 1) this.core.slope(x, z, s);
    else {
      this.ctx.slope(x, z, s);
      if (w > 0) { const t = this._s2; this.core.slope(x, z, t); s[0] += (t[0] - s[0]) * w; s[1] += (t[1] - s[1]) * w; }
    }
    if (x < 0 && this.pon) { const p = this.ponWeight(x, z); if (p > 0) { const t = this._s2; this.pon.slope(x, z, t); s[0] += (t[0] - s[0]) * p; s[1] += (t[1] - s[1]) * p; } }
    const s2 = s[0] * s[0] + s[1] * s[1];
    return s2 < 1e-4 && this.urban && this.urban.dentro(x, z) ? 1e-4 : s2; // una plaza plana no es un lago
  }
  // Altura completa (DEM + detalle procedural a máximo nivel + tallado), o sea, lo que se ve cerca de la cámara.
  // Por defecto el tallado es el de la ventana que tiene la GPU (calza exacto con lo dibujado); con `final`, el
  // definitivo aunque esa zona todavía no esté cargada: para lo que se coloca una vez y queda (vegetación, puentes).
  height(x, z, final = false) {
    if (this.urban && this.urban.dentro(x, z)) { this.lastW = 0; return this.urban.suelo(x, z); }
    let d = 0;
    for (let i = 0; i < 3; i++) { const o = OCTAVES[i]; d += o.amp * this.noiseAt(x / o.tile + o.off[0], z / o.tile + o.off[1], 0); }
    const h = this.base(x, z), nat = d * roughAmp(this.slope2(x, z));
    if (!this.carve) return h + nat;
    const c = final ? this.carve.query(x, z) : this.carve.sample(x, z, this.cwin);
    this.lastW = c.s;
    // El tallado (carve.js) no existe en x < 0: con la capa del poniente se apaga de a poco en los últimos 300 m, sin escalón.
    const cw = this.pon && x < CARVE_PON ? c.w * smooth(0, CARVE_PON, x) : c.w;
    return h + nat * (1 - cw) + cw * c.D;
  }
  normal(x, z, out, e = 0.6) {
    const hx = this.height(x + e, z) - this.height(x - e, z), hz = this.height(x, z + e) - this.height(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  bounds(x0, z0, size, out) {
    out[0] = Infinity; out[1] = -Infinity;
    const x1 = x0 + size, z1 = z0 + size, c = this.core;
    const insideCore = x0 >= CORE_BLEND && z0 >= CORE_BLEND && x1 <= c.sx - CORE_BLEND && z1 <= c.sz - CORE_BLEND;
    const touchesCore = x1 > 0 && z1 > 0 && x0 < c.sx && z0 < c.sz;
    if (touchesCore) c.bounds(x0, z0, x1, z1, out);
    if (this.carve && this.carve.relieves) for (const r of this.carve.relieves) if (x1 > r.x0 && z1 > r.z0 && x0 < r.x0 + r.w && z0 < r.z0 + r.h) { out[0] = Math.min(out[0], r.lo - 1); out[1] = Math.max(out[1], r.hi + 1); }
    if (!insideCore) this.ctx.bounds(x0, z0, x1, z1, out);
    if (this.pon && x0 < 0 && z1 > this.pon.oz && z0 < this.pon.oz + this.pon.sz && x1 > this.pon.ox) this.pon.bounds(x0, z0, x1, z1, out);
    out[0] -= this.detailMax + (this.carve && size <= 4096 ? this.carve.hondura(x0, z0, x1, z1) : 0); out[1] += this.detailMax;
  }
  // ¿Se ve el punto b desde a? Marcha por el DEM base; sirve para ocultar etiquetas tras los cerros.
  // Las muestras van en progresión geométrica desde la cámara (una loma a 30 m tapa tanto como un macizo a 30 km)
  // y luego parejas hasta el destino.
  visible(ax, ay, az, bx, by, bz) {
    const D = Math.hypot(bx - ax, bz - az);
    if (D < 20) return true;
    if (this.urban && this.urban.tapa(ax, ay, az, bx, by, bz)) return false;
    let d = 12, i = 10; // sin una función nueva en cada llamada
    for (;;) {
      let t; if (d < D * 0.5) { t = d / D; d *= 1.45; } else if (i < 20) t = i++ / 20; else return true;
      if (this.base(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t + 3) return false;
    }
  }
}
