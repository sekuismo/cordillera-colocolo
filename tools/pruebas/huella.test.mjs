// La huella como prueba de node --test. PARTE=2/4 corre solo esa parte.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const parte = process.env.PARTE;
test(`huella de casas, cierros y árboles${parte ? `, parte ${parte}` : ''}`, () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./huella.mjs', import.meta.url)), ...(parte ? ['--parte', parte] : [])], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, `\n${r.stdout}${r.stderr}`);
});
