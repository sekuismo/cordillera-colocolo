// Sintaxis de todos los módulos del sitio y que cada import relativo apunte a un archivo que existe.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { REPO, ruta } from '../comun/repo.mjs';

const lista = (dir) => fs.readdirSync(ruta(dir), { recursive: true }).map((f) => `${dir}/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js'));
// Estos se cargan como guion clásico (sin import): new Worker sin type:'module' y el service worker.
const CLASICOS = new Set(['sw.js', 'src/worker.js', 'src/shadow-worker.js']);
const archivos = [...lista('src'), 'sw.js'];

const revisaModulo = (f) => new Promise((ok) => {
  const h = execFile(process.execPath, ['--input-type=module', '--check'], (e, _, err) => ok(e ? `${f}: ${err.split('\n').slice(0, 5).join(' | ')}` : null));
  h.stdin.end(fs.readFileSync(ruta(f)));
});

test(`sintaxis de ${archivos.length} módulos`, async () => {
  const malos = [], cola = [...archivos];
  await Promise.all(Array.from({ length: os.availableParallelism() }, async () => {
    for (let f; (f = cola.pop());) {
      if (CLASICOS.has(f)) { try { new vm.Script(fs.readFileSync(ruta(f), 'utf8'), { filename: f }); } catch (e) { malos.push(`${f}: ${e.message}`); } }
      else { const m = await revisaModulo(f); if (m) malos.push(m); }
    }
  }));
  assert.deepEqual(malos, []);
});

test('los import relativos apuntan a archivos que existen', () => {
  const faltan = [];
  for (const f of archivos) {
    const texto = fs.readFileSync(ruta(f), 'utf8');
    for (const m of texto.matchAll(/^\s*(?:import|export)\s+(?:[^'"();]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)) {
      if (!fs.existsSync(path.resolve(REPO, path.dirname(f), m[1]))) faltan.push(`${f} -> ${m[1]}`);
    }
  }
  assert.deepEqual(faltan, []);
});
