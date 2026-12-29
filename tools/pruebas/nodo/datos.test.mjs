// Que todo lo de data/ se pueda leer: zonas, comprimidos y JSON; y que los índices apunten a archivos que existen.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import util from 'node:util';
import zlib from 'node:zlib';
import { json, ruta } from '../comun/repo.mjs';

const gunzip = util.promisify(zlib.gunzip);
const todos = fs.readdirSync(ruta('data'), { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
  .map((d) => `${d.parentPath}/${d.name}`.replaceAll('\\', '/'));
async function enParalelo(lista, f) { const cola = [...lista]; await Promise.all(Array.from({ length: os.availableParallelism() * 2 }, async () => { for (let x; (x = cola.pop()) !== undefined;) await f(x); })); }
const corto = (f) => f.slice(f.indexOf('/data/') + 1);

test('los archivos comprimidos se abren enteros', async () => {
  const malos = []; let n = 0;
  await enParalelo(todos, async (f) => {
    const b = await fs.promises.readFile(f);
    if (b[0] !== 31 || b[1] !== 139) { if (/\/zones\/bin\//.test(f)) malos.push(`${corto(f)}: no es gzip`); return; }
    n++;
    try { await gunzip(b); } catch (e) { malos.push(`${corto(f)}: ${e.message}`); }
  });
  assert.deepEqual(malos, []);
  assert.ok(n > 950, `solo ${n} comprimidos`);
});

test('todos los JSON se leen', async () => {
  const malos = [];
  await enParalelo(todos.filter((f) => f.endsWith('.json')), async (f) => {
    const b = await fs.promises.readFile(f);
    try { JSON.parse(b[0] === 31 && b[1] === 139 ? await gunzip(b) : b); } catch (e) { malos.push(`${corto(f)}: ${e.message}`); }
  });
  assert.deepEqual(malos, []);
});

const { decodeZone } = await import(pathToFileURL(ruta('src/zona-formato.js')).href);
test('cada zona (también las del poniente) se decodifica: largo justo y todo dentro de su cuadrado', async () => {
  const M = json('data/manifest.json'), P = json('data/poniente/indice.json'), S = M.zones.size;
  const zonas = [...M.zones.bin.map((k) => [k, `data/zones/bin/${k}.bin`]), ...P.bin.map((k) => [k, `data/poniente/zones/bin/${k}.bin`])];
  const malas = []; let casas = 0;
  await enParalelo(zonas, async ([k, f]) => {
    try {
      const b = await gunzip(await fs.promises.readFile(ruta(f))), nt = b.readUInt32LE(0), nb = b.readUInt32LE(4);
      if (b.length !== 8 + nt * 6 + nb * 8) return malas.push(`${f}: ${b.length} bytes y la cabecera pide ${8 + nt * 6 + nb * 8}`);
      const d = decodeZone(new Uint8Array(b.buffer, b.byteOffset, b.length), k, S); casas += nb;
      for (const [a, paso] of [[d.trees, 4], [d.bld, 6]]) for (let i = 0; i < a.length; i += paso) if (!(a[i] >= d.x0 && a[i] < d.x0 + S && a[i + 1] >= d.z0 && a[i + 1] < d.z0 + S)) return malas.push(`${f}: algo fuera de la zona`);
    } catch (e) { malas.push(`${f}: ${e.message}`); }
  });
  assert.deepEqual(malas, []);
  assert.ok(casas > 1e6, `solo ${casas} casas`);
});

test('lo que nombran manifest.json y el índice del poniente existe', () => {
  const M = json('data/manifest.json'), P = json('data/poniente/indice.json');
  const piden = [M.labels, M.lines, M.map, ...Object.values(M.bytes).length ? Object.keys(M.bytes) : [], M.ctx.dem, M.ctx.img,
    ...Object.values(M.tiers).flatMap((t) => [t.dem, t.img, t.land, t.imgXL?.file]), ...(M.streets || []).map((s) => s.file),
    ...M.zones.bin.map((k) => `zones/bin/${k}.bin`), ...(M.zones.img || []).map((k) => `zones/img/${k}.webp`),
    ...[P.capa, P.calles].map((f) => `poniente/${f}`), ...P.bin.map((k) => `poniente/zones/bin/${k}.bin`), ...P.img.map((k) => `poniente/zones/img/${k}.webp`)];
  assert.deepEqual([...new Set(piden.filter((f) => f && !fs.existsSync(ruta('data', f))))], []);
});

test('archivos.json y sw.js hablan de lo mismo y de archivos que existen', (t) => {
  const lista = json('archivos.json'), sw = fs.readFileSync(ruta('sw.js'), 'utf8');
  assert.equal(lista.formato, 1);
  const estricto = !process.env.GITHUB_REF || process.env.GITHUB_REF === 'refs/heads/main';
  const faltan = Object.keys(lista.archivos).filter((f) => !fs.existsSync(ruta(f)));
  assert.match(sw, /archivos\.json/);
  assert.match(sw, /version\.json/);
  if (faltan.length && !estricto) return t.skip(`archivos.json atrasado: nombra ${faltan.length} que ya no están`);
  assert.deepEqual(faltan, []);
  assert.equal(lista.version, json('version.json').version);
  const VERSION = fs.readFileSync(ruta('src/main.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
  assert.equal(VERSION, lista.version, 'version.json, main.js y archivos.json deben decir la misma versión');
});
