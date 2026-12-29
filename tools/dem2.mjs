// Codificador del relieve DEM2. El lector es decodeDem2 de src/worker.js (el mismo que usa el juego).
// Predicción: combinación lineal de K vecinos, con coeficientes ajustados a cada archivo. Residuo: rANS con una tabla de
// frecuencias por contexto, donde el contexto es el tamaño de los residuos vecinos. Sin pérdida.
export const VECINOS = [[-1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [0, -2], [-2, -1], [2, -1], [-1, -2], [1, -2], [-2, -2], [2, -2], [-3, 0], [0, -3], [-3, -1], [3, -1]];
const CORTES = [1, 2, 3, 4, 5, 7, 9, 12, 15, 19, 24, 31, 40, 52, 70, 95, 135, 200, 350];
const BORDE = 3, Q = 12, PREC = 4096;

function resuelve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  const x = Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

function residuos(q, w, h, off, co) {
  const res = new Int32Array(q.length), n = co.length;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    let p;
    if (j >= BORDE && i >= BORDE && i < w - BORDE) {
      const W = q[k - 1]; let s = 1 << (Q - 1);
      for (let t = 0; t < n; t++) s = (s + Math.imul(co[t], q[k + off[t + 1]] - W)) | 0;
      p = W + (s >> Q);
    } else p = i && j ? q[k - 1] + q[k - w] - q[k - w - 1] : i ? q[k - 1] : j ? q[k - w] : 0;
    res[k] = q[k] - p;
  }
  return res;
}

// Mínimos cuadrados; las pasadas siguientes pesan menos las celdas ásperas, que es lo que de verdad paga el codificador.
export function ajusta(q, w, h, K) {
  const off = VECINOS.slice(0, K).map(([x, y]) => y * w + x), n = K - 1, paso = q.length > 4e6 ? 3 : 1;
  let co = new Array(n).fill(0), res = null;
  for (let it = 0; it < 3 && n; it++) {
    const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0), v = new Array(n);
    for (let j = BORDE; j < h; j += paso) for (let i = BORDE; i < w - BORDE; i++) {
      const k = j * w + i, W = q[k - 1], peso = res ? 1 / (1 + Math.abs(res[k - 1]) + Math.abs(res[k - w])) : 1;
      for (let t = 0; t < n; t++) v[t] = q[k + off[t + 1]] - W;
      for (let r = 0; r < n; r++) { const vr = v[r] * peso; b[r] += vr * (q[k] - W); for (let c = r; c < n; c++) A[r][c] += vr * v[c]; }
    }
    for (let r = 0; r < n; r++) { for (let c = 0; c < r; c++) A[r][c] = A[c][r]; A[r][r] += 0.05; }
    co = resuelve(A, b).map((x) => Math.max(-32767, Math.min(32767, Math.round(x * (1 << Q)))));
    res = residuos(q, w, h, off, co);
  }
  return co;
}

const token = (z) => { if (z < 16) return [z, 0, 0]; const n = 32 - Math.clz32(z); return [16 + (n - 5) * 2 + ((z >> (n - 2)) & 1), n - 2, z & ((1 << (n - 2)) - 1)]; };

function normaliza(cuenta) {
  const total = cuenta.reduce((a, b) => a + b, 0), f = cuenta.map((c) => (c ? Math.max(1, Math.round((c * PREC) / total)) : 0));
  if (!total) { f[0] = PREC; return f; }
  for (let d = PREC - f.reduce((a, b) => a + b, 0); d; d -= Math.sign(d)) {
    let m = 0; for (let s = 1; s < f.length; s++) if (f[s] > f[m]) m = s;
    f[m] += Math.sign(d);
  }
  return f;
}

export function encodeDem2(q, w, h, step, K = 10) {
  const off = VECINOS.slice(0, K).map(([x, y]) => y * w + x), co = ajusta(q, w, h, K), res = residuos(q, w, h, off, co);
  const tabla = new Uint8Array(1024); for (let s = 0, c = 0; s < 1024; s++) { while (c < CORTES.length && s >= CORTES[c]) c++; tabla[s] = c; }
  const nctx = CORTES.length + 1, ctx = new Uint8Array(q.length), tk = new Uint8Array(q.length);
  const e = (i, j) => (i < 0 || j < 0 || i >= w ? 0 : Math.min(4096, Math.abs(res[j * w + i])));
  let nsym = 1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    ctx[k] = tabla[Math.min(1023, 2 * (e(i - 1, j) + e(i, j - 1)) + e(i - 1, j - 1) + e(i + 1, j - 1) + e(i - 2, j) + e(i, j - 2))];
    const r = res[k]; tk[k] = token(r >= 0 ? r * 2 : -r * 2 - 1)[0]; if (tk[k] >= nsym) nsym = tk[k] + 1;
  }
  const cuenta = Array.from({ length: nctx }, () => new Array(nsym).fill(0));
  for (let k = 0; k < q.length; k++) cuenta[ctx[k]][tk[k]]++;
  const F = cuenta.map(normaliza), C = F.map((f) => { let a = 0; return f.map((x) => (a += x) - x); });
  // rANS se codifica de atrás para adelante.
  const pal = new Uint16Array(q.length * 2 + 2); let n = 0, x = 65536;
  for (let k = q.length - 1; k >= 0; k--) {
    const r = res[k], [s, nb, bits] = token(r >= 0 ? r * 2 : -r * 2 - 1);
    if (nb) { if (x >= 2 ** (32 - nb)) { pal[n++] = x % 65536; x = Math.floor(x / 65536); } x = x * 2 ** nb + bits; }
    const f = F[ctx[k]][s]; if (x >= f * 2 ** 20) { pal[n++] = x % 65536; x = Math.floor(x / 65536); }
    x = Math.floor(x / f) * PREC + (x % f) + C[ctx[k]][s];
  }
  const cab = [];
  for (const f of F) for (let v of f) { while (v >= 128) { cab.push((v & 127) | 128); v >>= 7; } cab.push(v); }
  const out = Buffer.alloc(20 + (K - 1) * 2 + CORTES.length * 2 + cab.length + 4 + n * 2);
  out.write('DEM2', 0, 'latin1'); out.writeUInt32LE(w, 4); out.writeUInt32LE(h, 8); out.writeFloatLE(step, 12);
  out[16] = K; out[17] = nctx; out[18] = nsym;
  let o = 20;
  for (const c of co) { out.writeInt16LE(c, o); o += 2; }
  for (const c of CORTES) { out.writeUInt16LE(c, o); o += 2; }
  out.set(cab, o); o += cab.length;
  out.writeUInt32LE(x >>> 0, o); o += 4;
  while (n) { out.writeUInt16LE(pal[--n], o); o += 2; }
  return out;
}
