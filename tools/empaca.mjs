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
const cuadras = fs.readdirSync(dato('cuadras')).filter((f) => /\.(bin|glb)$/.test(f)).map((f) => 'cuadras/' + f);
// [archivo, formato, ancho, salto, paso]. Los parámetros del filtro se eligieron probando todas las combinaciones.
export const LISTA = [
  ['core_hi.dem', 'dem'], ['core_lo.dem', 'dem'], ['ctx.dem', 'dem'],
  ['lines.bin', 'lineas'], ['streets_res.bin', 'lineas'],
  ['cerros.bin', 'filtro', 2, 1, 1], ['cerros_verde.bin', 'filtro', 2, 1, 2], ['cruces.bin', 'filtro', 1, 12, 12],
  ...cuadras.map((f) => (f.endsWith('.bin') ? [f, 'filtro', 4, 5, 1] : [f, 'filtro', 0, 0, 0])), // 0: se prueban varios
];
const MINIMO = 100e3; // solo se empaqueta lo que ahorra más que esto frente a lo que hoy pesa el archivo

const gz = (b) => zlib.gzipSync(b, { level: 9 });
function filtro(raw, ancho, salto, paso) {
  let a = Uint8Array.from(raw);
  if (salto) { const T = ancho === 4 ? Uint32Array : ancho === 2 ? Uint16Array : Uint8Array, v = new T(a.buffer, 0, Math.floor(a.length / ancho)); for (let i = v.length - 1; i >= salto; i--) v[i] -= v[i - salto]; }
  if (paso > 1) { const o = a.slice(), n = Math.floor(a.length / paso); for (let k = 0, p = 0; k < paso; k++) for (let i = 0; i < n; i++) o[p++] = a[i * paso + k]; a = o; }
  const cab = Buffer.alloc(12); cab.write('PQF1', 'latin1'); cab[4] = ancho; cab[5] = paso; cab.writeUInt16LE(salto, 6); cab.writeUInt32LE(raw.length, 8);
  return Buffer.concat([cab, gz(a)]);
}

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

const menor = (l) => l.reduce((a, b) => (b.length < a.length ? b : a));
function empaqueta(raw, formato, ancho, salto, paso) {
  if (formato === 'dem') return encodeDem2(Uint16Array.from({ length: (raw.readUInt32LE(4) * raw.readUInt32LE(8)) }, decodificaDem1(raw)), raw.readUInt32LE(4), raw.readUInt32LE(8), raw.readFloatLE(12));
  if (formato === 'lineas') return menor([lineas(raw, 0), lineas(raw, 1)]);
  if (ancho) return filtro(raw, ancho, salto, paso);
  return menor([[1, 0, 1], [1, 1, 1], [4, 3, 12], [1, 12, 12], [2, 1, 2], [4, 1, 4], [4, 3, 4]].map((p) => filtro(raw, ...p)));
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
for (const [f, ...formato] of LISTA) {
  const orig = dato(f), paq = orig + '.p';
  if (!fs.existsSync(orig)) {
    if (restaura && fs.existsSync(paq)) { const raw = await lee(paq); fs.writeFileSync(orig, /\.(glb)$|^(cerros|cruces)\.bin$|^cuadras\//.test(f) ? raw : gz(raw)); console.log('restaurado', f); }
    if (anotados[f]) nuevos[f] = anotados[f];
    continue;
  }
  const raw = await lee(orig), hay = fs.existsSync(paq) ? fs.readFileSync(paq) : null;
  const sirve = hay && (await abre(hay).then((b) => b.equals(raw), () => false));
  if (comprueba) { if ((hay || anotados[f]) && (!sirve || anotados[f] !== hay.length)) { console.error('atrasado:', f); mal++; } continue; }
  if (sirve) { nuevos[f] = hay.length; continue; }
  const p = empaqueta(raw, ...formato);
  if (fs.statSync(orig).size - p.length <= MINIMO) { fs.rmSync(paq, { force: true }); continue; }
  if (!(await abre(p)).equals(raw)) throw new Error(f + ': el paquete no devuelve los mismos bytes');
  fs.writeFileSync(paq, p); nuevos[f] = p.length;
  console.log(f, fs.statSync(orig).size, '→', p.length);
}
if (comprueba) { console.log(mal ? `${mal} paquetes atrasados: corre node tools/empaca.mjs` : 'paquetes al día'); process.exit(mal ? 1 : 0); }
fs.writeFileSync(js, texto.replace(/export const PAQUETES = \{[\s\S]*?\};/, 'export const PAQUETES = {' + Object.entries(nuevos).map(([f, n]) => `\n  '${f}': ${n},`).join('') + '\n};'));
