// Lo que hoy se revisa a mano antes de publicar: paquetes .p, precargas y archivos.json.
// archivos.json y las precargas los escribe quien publica: en una rama de trabajo quedan atrasados sin ser un error,
// así que en GitHub solo se exigen en main (en el computador, siempre).
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { ruta } from '../comun/repo.mjs';

const estricto = !process.env.GITHUB_REF || process.env.GITHUB_REF === 'refs/heads/main';
const corre = (...a) => new Promise((ok) => execFile(process.execPath, a, (e, so, se) => ok({ codigo: e ? e.code : 0, texto: (so + se).trim() })));

test('paquetes data/*.p al día (empaca.mjs --comprueba)', async () => {
  const r = await corre(ruta('tools/empaca.mjs'), '--comprueba');
  assert.equal(r.codigo, 0, r.texto);
});

test('precargas de index.html y archivos.json al día (precarga.mjs --comprueba)', async (t) => {
  const r = await corre(ruta('tools/publica/precarga.mjs'), '--comprueba');
  if (r.codigo && !estricto) return t.skip(`atrasado, se exige recién en main: ${r.texto.replaceAll('\n', ' | ')}`);
  assert.equal(r.codigo, 0, r.texto);
});
