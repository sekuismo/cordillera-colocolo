// Worker: descarga, descomprime y decodifica los binarios fuera del hilo principal.
// Los codificadores equivalentes están en tools/codec.mjs.

async function fetchGunzip(url, id) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  let loaded = 0;
  const counter = new TransformStream({
    transform(chunk, ctl) { loaded += chunk.byteLength; postMessage({ id, progress: loaded }); ctl.enqueue(chunk); },
  });
  const stream = res.body.pipeThrough(counter), bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return bytes[0] === 31 && bytes[1] === 139 ? gunzip(bytes) : bytes; // los .p del relieve no van en gzip
}
const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

function decodeDem(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'DEM1') throw new Error('DEM inválido');
  const w = dv.getUint32(4, true), h = dv.getUint32(8, true), step = dv.getFloat32(12, true);
  const q = new Uint16Array(w * h);
  let o = 16;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let z = buf[o++];
      if (z === 254) { z = buf[o] | (buf[o + 1] << 8); o += 2; }
      else if (z === 255) { z = buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16); o += 3; }
      const r = z & 1 ? -((z + 1) >> 1) : z >> 1;
      const k = j * w + i;
      const a = i ? q[k - 1] : 0, b = j ? q[k - w] : 0, c = i && j ? q[k - w - 1] : 0;
      q[k] = (i && j ? a + b - c : i ? a : b) + r;
    }
  }
  return { q, w, h, step };
}

// DEM2 (tools/dem2.mjs): predicción lineal con 10 vecinos (W, N, NO, NE, WW, NN, NOO, NEE, NNO, NNE) y residuo en rANS con contexto. Devuelve lo mismo que decodeDem.
function decodeDem2(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'DEM2') throw new Error('DEM inválido');
  const w = dv.getUint32(4, true), h = dv.getUint32(8, true), step = dv.getFloat32(12, true), K = buf[16], nctx = buf[17], nsym = buf[18];
  let o = 20;
  if (K !== 10) throw new Error('DEM2 con otro predictor');
  const [c0, c1, c2, c3, c4, c5, c6, c7, c8] = Array.from({ length: 9 }, (_, t) => dv.getInt16(o + t * 2, true));
  o += 18;
  const tabla = new Uint16Array(1024); let c = 0;
  for (let s = 0; s < 1024; s++) { while (c < nctx - 1 && s >= dv.getUint16(o + c * 2, true)) c++; tabla[s] = c; }
  o += (nctx - 1) * 2;
  // Una entrada por casillero: símbolo | (frecuencia − 1) << 8 | (casillero − inicio) << 20
  const lut = new Uint32Array(nctx * 4096);
  for (let x = 0; x < nctx; x++) for (let s = 0, a = x * 4096; s < nsym; s++) {
    let f = 0, m = 0, b; do { b = buf[o++]; f |= (b & 127) << m; m += 7; } while (b & 128);
    for (let k = 0; k < f; k++) lut[a++] = s | ((f - 1) << 8) | (k << 20);
  }
  let x = dv.getUint32(o, true); o += 4;
  const q = new Uint16Array(w * h);
  let antes2 = new Int32Array(w + 4), antes = new Int32Array(w + 4), fila = new Int32Array(w + 4);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      let p;
      if (j >= 3 && i >= 3 && i < w - 3) {
        const W = q[k - 1];
        let s = (2048 + Math.imul(c0, q[k - w] - W) + Math.imul(c1, q[k - w - 1] - W) + Math.imul(c2, q[k - w + 1] - W) + Math.imul(c3, q[k - 2] - W)) | 0;
        s = (s + Math.imul(c4, q[k - 2 * w] - W) + Math.imul(c5, q[k - w - 2] - W) + Math.imul(c6, q[k - w + 2] - W) + Math.imul(c7, q[k - 2 * w - 1] - W) + Math.imul(c8, q[k - 2 * w + 1] - W)) | 0;
        p = W + (s >> 12);
      } else p = i && j ? q[k - 1] + q[k - w] - q[k - w - 1] : i ? q[k - 1] : j ? q[k - w] : 0;
      let cx = 2 * (fila[i + 1] + antes[i + 2]) + antes[i + 1] + antes[i + 3] + fila[i] + antes2[i + 2];
      const e = lut[(tabla[cx < 1023 ? cx : 1023] << 12) | (x & 4095)];
      x = (((e >>> 8) & 4095) + 1) * (x >>> 12) + (e >>> 20);
      if (x < 65536) { x = x * 65536 + (buf[o] | (buf[o + 1] << 8)); o += 2; }
      let z = e & 255;
      if (z >= 16) {
        const nb = ((z - 16) >> 1) + 3, alto = 2 | (z & 1), bits = x & ((1 << nb) - 1);
        x >>>= nb;
        if (x < 65536) { x = x * 65536 + (buf[o] | (buf[o + 1] << 8)); o += 2; }
        z = (alto << nb) | bits;
      }
      const r = (z >>> 1) ^ -(z & 1), a = r < 0 ? -r : r;
      fila[i + 2] = a < 4096 ? a : 4096;
      q[k] = p + r;
    }
    const t = antes2; antes2 = antes; antes = fila; fila = t; fila.fill(0);
  }
  return { q, w, h, step };
}

// El mismo lector en WebAssembly (tools/wasm/dem2.rs), cerca de 1,5 veces más rápido. Si algo falla queda el de arriba.
let modulo = null;
const cargaWasm = () => (modulo ||= (async () => {
  try {
    const r = await fetch(new URL('dem2.wasm', self.location.href));
    return r.ok ? await WebAssembly.compile(await r.arrayBuffer()) : null;
  } catch { return null; }
})());

async function leeDem2(buf) {
  const m = await cargaWasm();
  if (m && buf[16] === 10) {
    try {
      const ex = (await WebAssembly.instantiate(m)).exports;
      const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), w = dv.getUint32(4, true), h = dv.getUint32(8, true), step = dv.getFloat32(12, true);
      const alinea = (x) => (x + 15) & ~15, inp = ex.__heap_base.value, q = alinea(inp + buf.length), lut = alinea(q + w * h * 2), tabla = lut + buf[17] * 16384, filas = alinea(tabla + 1024), fin = filas + 12 * (w + 4);
      if (fin > ex.memory.buffer.byteLength) ex.memory.grow(Math.ceil((fin - ex.memory.buffer.byteLength) / 65536));
      new Uint8Array(ex.memory.buffer).set(buf, inp);
      ex.decodifica(inp, q, lut, tabla, filas);
      return { q: new Uint16Array(ex.memory.buffer, q, w * h).slice(), w, h, step };
    } catch (e) { console.warn('[dem2] sin WebAssembly:', e); }
  }
  return decodeDem2(buf);
}

// 'PQL1' (tools/empaca.mjs): las líneas guardadas por columnas. Devuelve los bytes de siempre, los que lee decodeLines.
async function rearmaLineas(paq) {
  const orden2 = paq[4], a = await gunzip(paq.subarray(5)), hl = new DataView(a.buffer).getUint32(0, true);
  const cab = a.subarray(0, 4 + hl), n = JSON.parse(new TextDecoder().decode(cab.subarray(4))).classes.reduce((s, c) => s + c.count, 0);
  let o = 4 + hl;
  const u = () => { let v = 0, m = 1, b; do { b = a[o++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const s = () => { const z = u(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  const columna = (cuantos, lee) => { const v = new Int32Array(cuantos); for (let i = 0; i < cuantos; i++) v[i] = lee(); return v; };
  const tipos = columna(n, u), largos = columna(n, u);
  let llenas = 0, pasos = 0; for (const l of largos) if (l) { llenas++; pasos += l - 1; }
  const px = columna(llenas, s), pz = columna(llenas, s), dx = columna(pasos, s), dz = columna(pasos, s);
  let out = new Uint8Array(a.length * 2), p = 0;
  out.set(cab); p = cab.length;
  const eu = (v) => { while (v >= 128) { out[p++] = (v % 128) | 128; v = Math.floor(v / 128); } out[p++] = v; };
  const es = (v) => eu(v >= 0 ? v * 2 : -v * 2 - 1);
  let ax = 0, az = 0;
  for (let k = 0, f = 0, d = 0; k < n; k++) {
    if (p + 16 + largos[k] * 12 > out.length) { const g = new Uint8Array(out.length * 2 + largos[k] * 12); g.set(out); out = g; }
    eu(tipos[k]); eu(largos[k]);
    if (!largos[k]) continue;
    let x = ax + px[f], z = az + pz[f], vx = 0, vz = 0; f++;
    es(x); es(z); // en el formato de siempre el primer punto va contra (0, 0)
    for (let j = 1; j < largos[k]; j++, d++) {
      vx = orden2 ? vx + dx[d] : dx[d]; vz = orden2 ? vz + dz[d] : dz[d];
      es(vx); es(vz); x += vx; z += vz;
    }
    ax = x; az = z;
  }
  return out.subarray(0, p);
}

// Suelo corregido de las zonas urbanas (tools/build_centro.py): el DEM satelital mide techos; aquí se reemplaza por la cota de
// la calle, con un peso que se desvanece en el borde. Entra antes de normales y cotas, así lo heredan dibujo, física y sombras.
function parcheSuelo(q, w, h, step, tx, tz, p) {
  for (let j = Math.floor(p.z / tz); j <= (p.z + p.dz * p.nz) / tz; j++) for (let i = Math.floor(p.x / tx); i <= (p.x + p.dx * p.nx) / tx; i++) {
    const fx = ((i + 0.5) * tx - p.x) / p.dx, fz = ((j + 0.5) * tz - p.z) / p.dz; if (fx < 0 || fz < 0 || fx > p.nx - 1 || fz > p.nz - 1) continue;
    const a = Math.min(p.nx - 2, Math.floor(fx)), b = Math.min(p.nz - 2, Math.floor(fz)), u = fx - a, v = fz - b, k = b * p.nx + a;
    const bil = (g) => (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + p.nx] * (1 - u) + g[k + p.nx + 1] * u) * v, o = j * w + i, m = bil(p.peso);
    q[o] = Math.round(q[o] * (1 - m) + (bil(p.cota) / step) * m);
  }
}

// Normales del DEM empaquetadas en 2 bytes (x, z); la y se reconstruye en el shader.
function buildNormals(q, w, h, step, texelX, texelZ) {
  const n = new Uint8Array(w * h * 2);
  const kx = step / (2 * texelX), kz = step / (2 * texelZ);
  for (let j = 0; j < h; j++) {
    const jm = j ? j - 1 : j, jp = j < h - 1 ? j + 1 : j;
    for (let i = 0; i < w; i++) {
      const im = i ? i - 1 : i, ip = i < w - 1 ? i + 1 : i;
      const dx = (q[j * w + ip] - q[j * w + im]) * kx, dz = (q[jp * w + i] - q[jm * w + i]) * kz;
      const inv = 1 / Math.sqrt(dx * dx + dz * dz + 1), o = (j * w + i) * 2;
      n[o] = Math.round(-dx * inv * 127) + 128;
      n[o + 1] = Math.round(-dz * inv * 127) + 128;
    }
  }
  return n;
}

// Pirámide min/max: da cotas de altura por nodo del quadtree para el culling y la selección de LOD.
function buildMinMax(q, w, h) {
  const mins = [], maxs = [], dims = [];
  let pw = w, ph = h, pmin = q, pmax = q;
  while (pw > 1 || ph > 1) {
    const nw = (pw + 1) >> 1, nh = (ph + 1) >> 1;
    const mn = new Uint16Array(nw * nh), mx = new Uint16Array(nw * nh);
    for (let j = 0; j < nh; j++) {
      const j0 = j * 2, j1 = Math.min(ph - 1, j0 + 1);
      for (let i = 0; i < nw; i++) {
        const i0 = i * 2, i1 = Math.min(pw - 1, i0 + 1);
        const a = j0 * pw + i0, b = j0 * pw + i1, c = j1 * pw + i0, d = j1 * pw + i1;
        mn[j * nw + i] = Math.min(pmin[a], pmin[b], pmin[c], pmin[d]);
        mx[j * nw + i] = Math.max(pmax[a], pmax[b], pmax[c], pmax[d]);
      }
    }
    mins.push(mn); maxs.push(mx); dims.push(nw, nh);
    pw = nw; ph = nh; pmin = mn; pmax = mx;
  }
  return { mins, maxs, dims };
}

function decodeLines(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const hl = dv.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl)));
  let o = 4 + hl;
  const u = () => { let v = 0, m = 1, b; do { b = buf[o++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const s = () => { const z = u(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  const classes = {};
  for (const c of header.classes) {
    const types = new Uint16Array(c.count), sigue = new Uint8Array(c.count), offsets = new Uint32Array(c.count + 1);
    // Trozos de una misma vía partida por cambios de ancho (cabecera, opcional): 1 = continúa la anterior; 3 = en un vértice nuevo.
    let j = 0; for (const v of c.sigue || []) { j += v >> 2; sigue[j] = v & 3; }
    const chunks = [];
    let total = 0;
    for (let k = 0; k < c.count; k++) {
      types[k] = u();
      const n = u(), pts = new Float32Array(n * 2);
      let x = 0, z = 0;
      for (let i = 0; i < n; i++) { x += s(); z += s(); pts[i * 2] = x * header.unit; pts[i * 2 + 1] = z * header.unit; }
      chunks.push(pts); offsets[k] = total; total += n;
    }
    offsets[c.count] = total;
    const coords = new Float32Array(total * 2);
    let p = 0; for (const ch of chunks) { coords.set(ch, p); p += ch.length; }
    classes[c.name] = { types, offsets, coords, sigue };
  }
  return classes;
}

// 'PQS1' (tools/empaca.mjs): la cobertura de suelo (un byte de 0 a 15 por texel) con un codificador aritmético que mira los
// vecinos: ¿igual al de la izquierda?, ¿igual al de arriba?, y si no, sus 4 bits. Pesa la mitad que con gzip y da los mismos bytes.
function decodeSuelo(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), w = dv.getUint32(4, true), h = dv.getUint32(8, true);
  const out = new Uint8Array(w * h), igualW = new Uint16Array(4096).fill(2048), igualN = new Uint16Array(4096).fill(2048), arbol = new Uint16Array(4096).fill(2048);
  let o = 13, rango = 0xffffffff, codigo = dv.getUint32(o, false); o += 4;
  const bit = (P, i) => {
    const p = P[i], corte = (rango >>> 12) * p;
    let b;
    if (codigo >>> 0 < corte >>> 0) { rango = corte; P[i] = p + ((4096 - p) >> 4); b = 1; }
    else { codigo = (codigo - corte) >>> 0; rango = (rango - corte) >>> 0; P[i] = p - (p >> 4); b = 0; }
    while (rango >>> 0 < 0x1000000) { rango = (rango << 8) >>> 0; codigo = ((codigo << 8) | buf[o++]) >>> 0; }
    return b;
  };
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const W = i ? out[k - 1] : j ? out[k - w] : 0, N = j ? out[k - w] : W;
    const par = W * 16 + N, c = par * 16 + ((j && i && out[k - w - 1] === N ? 1 : 0) | (j && i + 1 < w && out[k - w + 1] === N ? 2 : 0) | (i > 1 && out[k - 2] === W ? 4 : 0) | (j > 1 && out[k - 2 * w] === N ? 8 : 0));
    if (bit(igualW, c)) out[k] = W;
    else if (N !== W && bit(igualN, c)) out[k] = N;
    else { let n = 1; while (n < 16) n = n * 2 + bit(arbol, W * 16 + n); out[k] = n - 16; }
  }
  return out;
}

self.onmessage = async (e) => {
  const { id, type, url } = e.data;
  try {
    if (type === 'dem' && url.endsWith('.p')) cargaWasm();
    let buf = await fetchGunzip(url, id);
    if (type === 'dem') {
      const d = buf[3] === 50 ? await leeDem2(buf) : decodeDem(buf), { q, w, h } = d; let step = d.step; // 'DEM2' o 'DEM1'
      // Pasos de 12,5 cm en vez de 50: en una ciudad casi plana, los escalones del DEM se notarían. Caben: 65.535 / 8 = 8.191 m.
      if (step === 0.5) { step = 0.125; for (let k = 0; k < q.length; k++) q[k] *= 4; }
      for (const p of [].concat(e.data.suelo)) if (p) parcheSuelo(q, w, h, step, e.data.texelX, e.data.texelZ, p); // una o varias zonas; la que no trae suelo se omite
      const normals = buildNormals(q, w, h, step, e.data.texelX, e.data.texelZ);
      const mm = buildMinMax(q, w, h);
      postMessage({ id, result: { q, w, h, step, normals, ...mm } },
        [q.buffer, normals.buffer, ...mm.mins.map((a) => a.buffer), ...mm.maxs.map((a) => a.buffer)]);
    } else if (type === 'suelo') {
      const suelo = String.fromCharCode(...buf.subarray(0, 4)) === 'PQS1' ? decodeSuelo(buf) : buf;
      postMessage({ id, result: suelo.buffer }, [suelo.buffer]);
    } else if (type === 'lines') {
      if (String.fromCharCode(...buf.subarray(0, 4)) === 'PQL1') buf = await rearmaLineas(buf);
      const classes = decodeLines(buf);
      postMessage({ id, result: classes }, Object.values(classes).flatMap((c) => [c.types.buffer, c.offsets.buffer, c.coords.buffer]));
    }
  } catch (err) {
    postMessage({ id, error: String(err && err.message || err) });
  }
};
