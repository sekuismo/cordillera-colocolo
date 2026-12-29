// Hornea en data/core_{hi,lo}.dem la rebaja de tools/build_suelo.py, sin necesitar los GeoTIFF.
// Siempre parte de los originales guardados, así que repetirlo no acumula rebajas.
//   node tools/hornear_suelo.mjs [--delta raw/suelo_delta.i16] [--originales raw/dem_original] [--root .] [--restaurar]
// Toca: data/core_hi.dem, data/core_lo.dem, data/senderos.json (cotas), data/manifest.json (bytes) y
// data/suelo_horneado.json (huellas para saber qué está horneado). El contexto (ctx.dem) no se toca: la rebaja llega
// hasta el borde oeste del core, pero medido en esa franja (CORE_BLEND) hornear ctx da las mismas pendientes.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORE, CORE_HI, CORE_LO, HEIGHT_STEP, sizeMeters } from './config.mjs';
import { encodeDem, decodeDem } from './codec.mjs';
import { sha, leer, escribir, estado, original } from './suelo_original.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : path.resolve(args[i + 1]); };
const ROOT = opt('root', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const DATA = path.join(ROOT, 'data');
const ORIG = opt('originales', path.join(ROOT, 'raw', 'dem_original'));
const DELTA = opt('delta', path.join(ROOT, 'raw', 'suelo_delta.i16'));
const FILES = ['core_hi.dem', 'core_lo.dem', 'senderos.json'];
const marcaFile = path.join(DATA, 'suelo_horneado.json');
// Los .p que lee el juego se rehacen solo si se horneó en el propio repositorio (tools/empaca.mjs).
const empaca = async () => { if (ROOT === path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) await import('./empaca.mjs'); };

// --- originales: se resuelven todos antes de escribir nada
await fs.mkdir(ORIG, { recursive: true });
for (const d of [DATA, ORIG]) for (const n of await fs.readdir(d)) if (/\.tmp-\d+$/.test(n)) await fs.rm(path.join(d, n)); // restos de un corte
const est = await estado(DATA, ORIG);
const res = {};
for (const f of FILES) res[f] = await original(DATA, ORIG, f, est);
const s = res['senderos.json'];
if (res['core_hi.dem'].horneado && !s.horneado && est.marca.files['senderos.json']?.original !== s.sha && !(await leer(path.join(ORIG, `senderos.json.${s.sha}`))))
  throw new Error('senderos.json cambió estando el DEM horneado (¿build_senderos?): ajustarlo otra vez duplicaría la corrección. Guarda una copia aparte, recupera el original con git y vuelve a correr.');
const orig = {};
for (const f of FILES) {
  orig[f] = res[f].buf;
  const copia = path.join(ORIG, `${f}.${res[f].sha}`), previa = await leer(copia);
  if (!previa || sha(previa) !== res[f].sha) await escribir(copia, orig[f]);
}
if (args.includes('--restaurar')) {
  for (const f of FILES) await escribir(path.join(DATA, f), orig[f]);
  await actualizarBytes(orig);
  await fs.rm(marcaFile, { force: true }); // al final: mientras exista, un corte se sigue reconociendo
  console.log('originales restaurados');
  await empaca();
  process.exit(0);
}

const hiO = decodeDem(orig['core_hi.dem']), loO = decodeDem(orig['core_lo.dem']);
const { w: W, h: H } = CORE_HI;
for (const [d, t] of [[hiO, CORE_HI], [loO, CORE_LO]]) if (d.w !== t.w || d.h !== t.h || d.step !== HEIGHT_STEP) throw new Error('DEM con tamaño o paso inesperado');
const bytes = await fs.readFile(DELTA);
const ficha = JSON.parse((await leer(DELTA + '.json')) || 'null');
if (!ficha || ficha.delta !== sha(bytes)) throw new Error(`${DELTA}: falta ${path.basename(DELTA)}.json o no corresponde. Vuelve a correr build_suelo.py.`);
if (ficha.dsm !== res['core_hi.dem'].sha) throw new Error(`${DELTA} se calculó sobre otro DSM (${ficha.dsm.slice(0, 12)}; el actual es ${res['core_hi.dem'].sha.slice(0, 12)}). Vuelve a correr build_suelo.py.`);
if (bytes.length !== W * H * 2) throw new Error(`${DELTA}: tamaño inesperado`);
const delta = new Int16Array(W * H);
for (let k = 0; k < delta.length; k++) if ((delta[k] = bytes.readInt16LE(2 * k)) < 0) throw new Error(`${DELTA}: sube la celda ${k}; la rebaja solo puede bajar`);

const size = sizeMeters(CORE);

// --- hi
const hi = Uint16Array.from(hiO.q);
for (let k = 0; k < hi.length; k++) if (delta[k]) hi[k] = Math.max(0, hi[k] - delta[k]);

// --- lo: la misma rebaja promediada sobre sus 4 texeles. Los que tocan el rectángulo de una zona urbana quedan como
// estaban, porque parcheSuelo mezcla ahí el texel con la cota de la zona.
const fijos = new Set();
for (const f of (await fs.readdir(path.join(DATA, 'urban'))).filter((n) => n.endsWith('.json')).sort()) {
  const u = JSON.parse(await fs.readFile(path.join(DATA, 'urban', f), 'utf8'));
  if (!u.rect || !u.suelo) continue;
  const lx = size.w / CORE_LO.w, lz = size.h / CORE_LO.h, [x0, z0, x1, z1] = u.rect;
  for (let j = Math.floor(z0 / lz - 0.5); j <= Math.floor(z1 / lz - 0.5) + 1; j++) for (let i = Math.floor(x0 / lx - 0.5); i <= Math.floor(x1 / lx - 0.5) + 1; i++) fijos.add(j * CORE_LO.w + i);
}
const lo = Uint16Array.from(loO.q);
for (let j = 0; j < CORE_LO.h; j++) for (let i = 0; i < CORE_LO.w; i++) {
  const o = j * CORE_LO.w + i, k = 2 * j * W + 2 * i, s = delta[k] + delta[k + 1] + delta[k + W] + delta[k + W + 1];
  if (s && !fijos.has(o)) lo[o] = Math.max(0, lo[o] - Math.floor(s / 4 + 0.5));
}

// --- senderos.json guarda cotas medidas sobre el DEM: se les suma la diferencia a lo largo de su propio trazado
const cota = (q, x, z) => {
  const u = Math.min(W - 1.001, Math.max(0, (x / size.w) * W - 0.5)), v = Math.min(H - 1.001, Math.max(0, (z / size.h) * H - 0.5));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return ((q[j * W + i] * (1 - a) + q[j * W + i + 1] * a) * (1 - b) + (q[(j + 1) * W + i] * (1 - a) + q[(j + 1) * W + i + 1] * a) * b) * HEIGHT_STEP;
};
const perfil = (q, p) => { // igual que tools/build_senderos.mjs: cada ~25 m, suavizado
  const h = [];
  for (let i = 2; i < p.length; i += 2) {
    const n = Math.max(1, Math.round(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 25));
    for (let s = i === 2 ? 0 : 1; s <= n; s++) h.push(cota(q, p[i - 2] + (p[i] - p[i - 2]) * s / n, p[i - 1] + (p[i + 1] - p[i - 1]) * s / n));
  }
  const sm = h.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 3); k <= Math.min(h.length - 1, i + 3); k++) { s += h[k]; c++; } return s / c; });
  let up = 0, ref = sm[0]; for (const v of sm) { if (v > ref + 4) { up += v - ref; ref = v; } else if (v < ref - 4) ref = v; }
  return { up, lo: sm[0], hi: sm[sm.length - 1], top: Math.max(...sm) };
};
const senderos = JSON.parse(orig['senderos.json']);
let cambiados = 0, peor = 0;
for (const it of senderos.items) {
  const a = perfil(hiO.q, it[6]), b = perfil(hi, it[6]);
  const d = [b.up - a.up, b.lo - a.lo, b.hi - a.hi, b.top - a.top].map(Math.round);
  if (!d.some(Boolean)) continue;
  cambiados++; peor = Math.max(peor, ...d.map(Math.abs));
  it[2] = Math.max(0, it[2] + d[0]); it[3] += d[1]; it[4] += d[2]; it[5] += d[3];
}

// --- escribir
const nuevo = {
  'core_hi.dem': encodeDem(hi, W, H, HEIGHT_STEP), 'core_lo.dem': encodeDem(lo, CORE_LO.w, CORE_LO.h, HEIGHT_STEP),
  'senderos.json': cambiados ? Buffer.from(JSON.stringify(senderos)) : orig['senderos.json'],
};
for (const [f, q] of [['core_hi.dem', hi], ['core_lo.dem', lo]]) { const v = decodeDem(nuevo[f]).q; if (q.some((x, k) => v[k] !== x)) throw new Error(`${f}: la codificación no es reversible`); }
// Primero se anota qué se va a escribir (registro y marca), después los datos. Cortado en cualquier punto, cada archivo de
// data/ es el original, el horneado anterior o el nuevo, y los tres quedan reconocidos.
const anteriores = {};
for (const f of FILES) {
  const mapa = est.horneados(f), n = sha(nuevo[f]);
  if (n !== res[f].sha) mapa[n] = res[f].sha;
  est.registro[f] = mapa;
  anteriores[f] = Object.keys(mapa).filter((h) => mapa[h] === res[f].sha && h !== n);
}
const marcar = (previos) => escribir(marcaFile, Buffer.from(JSON.stringify({ delta: sha(bytes), files: Object.fromEntries(FILES.map((f) =>
  [f, { original: res[f].sha, horneado: sha(nuevo[f]), ...(previos && anteriores[f].length && { anteriores: anteriores[f] }) }])) }, null, 1)));
await escribir(path.join(ORIG, 'registro.json'), Buffer.from(JSON.stringify(est.registro, null, 1)));
await marcar(true);
for (const f of FILES) await escribir(path.join(DATA, f), nuevo[f]);
await actualizarBytes(nuevo);
await marcar(false);
for (const f of FILES) console.log(`${f}: ${orig[f].length} → ${nuevo[f].length} bytes, sha256 ${sha(nuevo[f]).slice(0, 12)}`);
console.log(`senderos con cotas ajustadas: ${cambiados} de ${senderos.items.length}, ajuste máximo ${peor} m`);

async function actualizarBytes(files) { // solo sirve a la barra de carga
  const file = path.join(DATA, 'manifest.json');
  let t = await fs.readFile(file, 'utf8');
  for (const f of ['core_hi.dem', 'core_lo.dem']) t = t.replace(new RegExp(`("${f.replace('.', '\\.')}":\\s*)\\d+`), `$1${files[f].length}`);
  await escribir(file, Buffer.from(t));
}
await empaca();
