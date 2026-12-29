// Hace data/<archivo>.p (ver src/paquete.js y src/worker.js) y anota la lista en src/paquete.js. No necesita instalar nada.
//   node tools/empaca.mjs                 empaqueta lo que falte o haya cambiado
//   node tools/empaca.mjs --comprueba     no escribe; sale con 1 si algún .p no da los mismos bytes que su original
//   node tools/empaca.mjs --restaura      rehace los originales que falten a partir de sus .p
// Hay que correrlo después de cambiar cualquiera de los archivos de la lista: si no, el juego sigue leyendo el .p viejo.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { lee, abre } from './lector.mjs';
import { encodeDem2 } from './dem2.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dato = (f) => path.join(raiz, 'data', f);
// Las cuadras (.glb, .bin) y los cerros no van: el servidor ya los manda en gzip y el ahorro es chico.
export const LISTA = [
  ['core_hi.dem', 'dem'], ['core_lo.dem', 'dem'], ['ctx.dem', 'dem'],
  ['lines.bin', 'lineas'], ['streets_res.bin', 'lineas'],
  ['land_hi.bin', 'suelo'], ['land_lo.bin', 'suelo'], ['cerros.bin', 'cerros'], ['cruces.bin', 'cruces'], ['cerros_verde.bin', 'arboles'],
];
const ALTO_ANCHO = { 'land_hi.bin': 'hi', 'land_lo.bin': 'lo' };
const MINIMO = 100e3; // solo se empaqueta lo que ahorra más que esto frente a lo que hoy pesa el archivo

const gz = (b) => zlib.gzipSync(b, { level: 9 });
function lineas(raw, orden2) {
  const hl = raw.readUInt32LE(0), H = JSON.parse(raw.subarray(4, 4 + hl));
  let o = 4 + hl;
  const u = () => { let v = 0, m = 1, b; do { b = raw[o++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const s = () => { const z = u(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  const C = [[], [], [], [], [], []]; // tipos, largos, primer x, primer z, dx, dz
  const eu = (a, v) => { while (v >= 128) { a.push((v % 128) | 128); v = Math.floor(v / 128); } a.push(v); };
  const es = (a, v) => eu(a, v >= 0 ? v * 2 : -v * 2 - 1);
  let ax = 0, az = 0; // el primer punto de cada línea va contra el último de la anterior
  for (const c of H.classes) for (let k = 0; k < c.count; k++) {
    eu(C[0], u()); const n = u(); eu(C[1], n);
    if (!n) continue;
    let x = s(), z = s(), vx = 0, vz = 0;
    es(C[2], x - ax); es(C[3], z - az);
    for (let j = 1; j < n; j++) { const dx = s(), dz = s(); es(C[4], orden2 ? dx - vx : dx); es(C[5], orden2 ? dz - vz : dz); vx = dx; vz = dz; x += dx; z += dz; }
    ax = x; az = z;
  }
  return Buffer.concat([Buffer.from('PQL1'), Buffer.from([orden2]), gz(Buffer.concat([raw.subarray(0, 4 + hl), ...C.map((a) => Buffer.from(a))]))]);
}

// El codificador aritmético que deshace decodeSuelo() de src/worker.js.
function suelo(raw, w, h) {
  const igualW = new Uint16Array(4096).fill(2048), igualN = new Uint16Array(4096).fill(2048), arbol = new Uint16Array(4096).fill(2048), sal = [];
  let bajo = 0, rango = 0xffffffff, cache = 0, pendientes = 1;
  const corre = () => {
    if (bajo < 0xff000000 || bajo >= 0x100000000) {
      const lleva = bajo >= 0x100000000 ? 1 : 0;
      let b = cache; do { sal.push((b + lleva) & 255); b = 255; } while (--pendientes);
      cache = Math.floor(bajo / 0x1000000) & 255;
    }
    pendientes++; bajo = (bajo % 0x1000000) * 256;
  };
  const bit = (P, i, b) => {
    const p = P[i], corte = (rango >>> 12) * p;
    if (b) { rango = corte; P[i] = p + ((4096 - p) >> 4); } else { bajo += corte; rango -= corte; P[i] = p - (p >> 4); }
    while (rango < 0x1000000) { rango *= 256; corre(); }
  };
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const W = i ? raw[k - 1] : j ? raw[k - w] : 0, N = j ? raw[k - w] : W, v = raw[k];
    if (v > 15) throw new Error('clase de suelo mayor que 15');
    const par = W * 16 + N, c = par * 16 + ((j && i && raw[k - w - 1] === N ? 1 : 0) | (j && i + 1 < w && raw[k - w + 1] === N ? 2 : 0) | (i > 1 && raw[k - 2] === W ? 4 : 0) | (j > 1 && raw[k - 2 * w] === N ? 8 : 0));
    bit(igualW, c, v === W);
    if (v === W) continue;
    if (N !== W) { bit(igualN, c, v === N); if (v === N) continue; }
    for (let n = 1, q = 3; q >= 0; q--) { const b = (v >> q) & 1; bit(arbol, W * 16 + n, b); n = n * 2 + b; }
  }
  for (let i = 0; i < 5; i++) corre();
  const cab = Buffer.alloc(12); cab.write('PQS1'); cab.writeUInt32LE(w, 4); cab.writeUInt32LE(h, 8);
  return Buffer.concat([cab, Buffer.from(sal)]);
}

// Columnas de diferencias de src/desempaca.js.
function cerros(raw) {
  const cajas = Object.values(JSON.parse(fs.readFileSync(dato('cerros.json'), 'utf8'))).map((c) => c.caja.slice(2)), cuerpo = Buffer.alloc(raw.length);
  let o = 0;
  for (const [w, h] of cajas) {
    const m = w * h, y = (k) => raw.readUInt16LE(o + 2 * k);
    for (let k = 0; k < m; k++) {
      const i = k % w, r = ((y(k) - (i ? y(k - 1) : 0) - (k >= w ? y(k - w) : 0) + (i && k >= w ? y(k - w - 1) : 0)) << 16) >> 16, z = ((r << 1) ^ (r >> 31)) & 0xffff;
      cuerpo[o + k] = z & 255; cuerpo[o + m + k] = z >> 8;
    }
    raw.copy(cuerpo, o + 2 * m, o + 2 * m, o + 4 * m); o += 4 * m;
  }
  const cab = Buffer.alloc(8 + cajas.length * 8); cab.write('PQV1'); cab.writeUInt32LE(cajas.length, 4);
  cajas.forEach(([w, h], i) => { cab.writeUInt32LE(w, 8 + i * 8); cab.writeUInt32LE(h, 12 + i * 8); });
  return Buffer.concat([cab, gz(cuerpo)]);
}
function cruces(raw) {
  const n = raw.length / 12, c = Buffer.alloc(raw.length);
  const pon = (o, k, bytes, v) => { for (let b = 0; b < bytes; b++) c[o + b * n + k] = (v >>> (8 * b)) & 255; };
  for (let k = 0; k < n; k++) {
    const q = k * 12, p = q - 12;
    pon(0, k, 4, (raw.readInt32LE(q) - (k ? raw.readInt32LE(p) : 0)) | 0); pon(4 * n, k, 4, (raw.readInt32LE(q + 4) - (k ? raw.readInt32LE(p + 4) : 0)) | 0);
    pon(8 * n, k, 2, raw.readUInt16LE(q + 8) - (k ? raw.readUInt16LE(p + 8) : 0)); c[10 * n + k] = raw[q + 10]; c[11 * n + k] = raw[q + 11];
  }
  return Buffer.concat([Buffer.from('PQC1'), gz(c)]);
}
function arboles(raw) {
  const n = raw.readUInt32LE(0), c = Buffer.from(raw);
  let o = 4 + n;
  for (const [, , m] of JSON.parse(raw.subarray(4, o)).zonas) {
    for (let col = 0; col < 2; col++, o += 2 * m) for (let k = 0; k < m; k++) { const d = (raw.readUInt16LE(o + 2 * k) - (k ? raw.readUInt16LE(o + 2 * k - 2) : 0)) & 0xffff; c[o + k] = d & 255; c[o + m + k] = d >> 8; }
    o += m;
  }
  return Buffer.concat([Buffer.from('PQA1'), gz(c)]);
}

const menor = (l) => l.reduce((a, b) => (b.length < a.length ? b : a));
function empaqueta(raw, formato, f) {
  if (formato === 'suelo') { const t = JSON.parse(fs.readFileSync(dato('manifest.json'), 'utf8')).tiers[ALTO_ANCHO[f]]; return suelo(raw, t.w, t.h); }
  if (formato === 'cerros') return cerros(raw);
  if (formato === 'cruces') return cruces(raw);
  if (formato === 'arboles') return arboles(raw);
  if (formato === 'dem') return encodeDem2(Uint16Array.from({ length: (raw.readUInt32LE(4) * raw.readUInt32LE(8)) }, decodificaDem1(raw)), raw.readUInt32LE(4), raw.readUInt32LE(8), raw.readFloatLE(12));
  return menor([lineas(raw, 0), lineas(raw, 1)]);
}
function decodificaDem1(raw) { // celdas en orden, para Uint16Array.from
  const w = raw.readUInt32LE(4), q = new Uint16Array(w * raw.readUInt32LE(8));
  let o = 16;
  for (let k = 0; k < q.length; k++) {
    let z = raw[o++];
    if (z === 254) { z = raw.readUInt16LE(o); o += 2; } else if (z === 255) { z = raw.readUIntLE(o, 3); o += 3; }
    const i = k % w, j = k >= w, r = z & 1 ? -((z + 1) >> 1) : z >> 1;
    q[k] = (i && j ? q[k - 1] + q[k - w] - q[k - w - 1] : i ? q[k - 1] : j ? q[k - w] : 0) + r;
  }
  return (_, k) => q[k];
}

const comprueba = process.argv.includes('--comprueba'), restaura = process.argv.includes('--restaura');
const js = path.join(raiz, 'src/paquete.js'), texto = fs.readFileSync(js, 'utf8');
const anotados = JSON.parse((texto.match(/export const PAQUETES = (\{[\s\S]*?\});/) || [0, '{}'])[1].replace(/'/g, '"').replace(/,\s*\}/, '}'));
const nuevos = {}; let mal = 0;
for (const [f, formato] of LISTA) {
  const orig = dato(f), paq = orig + '.p';
  if (!fs.existsSync(orig)) {
    if (restaura && fs.existsSync(paq)) { const raw = await lee(paq); fs.writeFileSync(orig, gz(raw)); console.log('restaurado', f); }
    if (anotados[f]) nuevos[f] = anotados[f];
    continue;
  }
  const raw = await lee(orig), hay = fs.existsSync(paq) ? fs.readFileSync(paq) : null;
  const sirve = hay && (await abre(hay).then((b) => b.equals(raw), () => false));
  if (comprueba) { if ((hay || anotados[f]) && (!sirve || anotados[f] !== hay.length)) { console.error('atrasado:', f); mal++; } continue; }
  if (sirve) { nuevos[f] = hay.length; continue; }
  const p = empaqueta(raw, formato, f);
  if (fs.statSync(orig).size - p.length <= MINIMO) { fs.rmSync(paq, { force: true }); continue; }
  if (!(await abre(p)).equals(raw)) throw new Error(f + ': el paquete no devuelve los mismos bytes');
  fs.writeFileSync(paq, p); nuevos[f] = p.length;
  console.log(f, fs.statSync(orig).size, '→', p.length);
}
if (comprueba) { console.log(mal ? `${mal} paquetes atrasados: corre node tools/empaca.mjs` : 'paquetes al día'); process.exit(mal ? 1 : 0); }
fs.writeFileSync(js, texto.replace(/export const PAQUETES = \{[\s\S]*?\};/, 'export const PAQUETES = {' + Object.entries(nuevos).map(([f, n]) => `\n  '${f}': ${n},`).join('') + '\n};'));
