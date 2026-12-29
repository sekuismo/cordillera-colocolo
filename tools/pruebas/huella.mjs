// La huella dorada (huella/dorada.mjs) contra la que está guardada en huella.json, entera o por partes.
//   node tools/pruebas/huella.mjs              compara todas las zonas
//   node tools/pruebas/huella.mjs --parte 2/4  compara la segunda cuarta parte (así corre en GitHub)
//   node tools/pruebas/huella.mjs --guarda     vuelve a guardar la huella (después de un cambio querido)
// Sale con 0 si no cambió nada sin declarar. Lo que un cambio puede mover se declara en declarados.json (formato de compara.mjs).
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(AQUI, '../..');
const GUARDADA = path.join(AQUI, 'huella.json'), DECLARADOS = path.join(AQUI, 'declarados.json');
const guarda = process.argv.includes('--guarda'), i = process.argv.indexOf('--parte');
const [parte, partes] = i < 0 ? [1, 4] : process.argv[i + 1].split('/').map(Number);
if (!(parte >= 1 && parte <= partes) || (guarda && i >= 0)) { console.error('uso: huella.mjs [--guarda | --parte k/n]'); process.exit(2); }

// Cuántos cierros salen en una zona depende un poco de las zonas armadas antes en el mismo proceso. Por eso las 4 partes son
// fijas (por nombre, una zona de cada cuatro), cada una va en un solo proceso y siempre en el mismo orden: así da lo mismo
// en cualquier computador, entera o por partes.
const PARTES = 4;
if (partes !== PARTES && i >= 0) { console.error(`la huella se guarda en ${PARTES} partes`); process.exit(2); }
const dir = path.join(REPO, 'data/zones/bin');
const todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort();
const corren = i < 0 ? [1, 2, 3, 4] : [parte];
const mias = todas.filter((_, n) => corren.includes((n % PARTES) + 1));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'huella-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
const ahora = path.join(temp, 'ahora.json');
const arma = (p) => new Promise((ok) => {
  const lista = path.join(temp, `lista${p}.json`), salida = path.join(temp, `parte${p}.json`), zonas = todas.filter((_, n) => (n % PARTES) + 1 === p);
  fs.writeFileSync(lista, JSON.stringify(zonas));
  // --hijo: el modo de dorada.mjs que arma una lista de zonas, en su orden, en un solo proceso.
  execFile(process.execPath, ['--max-old-space-size=4000', path.join(REPO, 'tools/huella/dorada.mjs'), REPO, salida, '--hijo', lista], { maxBuffer: 1 << 26 }, (e, so, se) => {
    let j = null; try { j = JSON.parse(fs.readFileSync(salida, 'utf8')); } catch { /* el proceso murió */ }
    ok({ j, zonas, error: (se.match(/^\w*Error: .*$/m) || [String(e?.message || '').slice(0, 300)])[0] });
  });
});
const B = { zonas: {}, avisos: [], muertas: [] }, rotas = [];
for (const r of await Promise.all(corren.map(arma))) {
  if (!r.j) { B.muertas.push(...r.zonas); rotas.push(`NO ARRANCA: ${r.error}`); continue; }
  Object.assign(B.zonas, r.j.out); B.ciudad = r.j.ciudad; B.avisos.push(...r.j.avisos);
}
B.avisos = [...new Set([...B.avisos, ...rotas])];
rotas.push(...Object.values(B.zonas).filter((z) => z.error).map((z) => `${z.key}: ${z.error}`));
fs.writeFileSync(ahora, JSON.stringify(B));

if (guarda) {
  if (rotas.length) { console.error('no se guarda una huella con errores:\n' + rotas.slice(0, 10).join('\n')); process.exit(1); }
  const lineas = Object.keys(B.zonas).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(Object.fromEntries(Object.entries(B.zonas[k].sha).map(([t, h]) => [t, t === 'lotes' ? [0, h] : [B.zonas[k].n[t], h]])))}`);
  fs.writeFileSync(GUARDADA, `{"ciudad":${JSON.stringify(B.ciudad)},"avisos":${JSON.stringify(B.avisos)},"zonas":{\n${lineas.join(',\n')}\n}}\n`);
  console.log(`huella guardada: ${lineas.length} zonas`);
  process.exit(0);
}

const A = JSON.parse(fs.readFileSync(GUARDADA, 'utf8')), antes = {};
for (const k of mias) if (A.zonas[k]) antes[k] = { sha: Object.fromEntries(Object.entries(A.zonas[k]).map(([t, v]) => [t, v[1]])), n: Object.fromEntries(Object.entries(A.zonas[k]).map(([t, v]) => [t, v[0]])) };
const previa = path.join(temp, 'antes.json');
fs.writeFileSync(previa, JSON.stringify({ zonas: antes, ciudad: A.ciudad, avisos: A.avisos }));
const c = spawnSync(process.execPath, [path.join(REPO, 'tools/huella/compara.mjs'), previa, ahora, ...(fs.existsSync(DECLARADOS) ? [DECLARADOS] : [])], { encoding: 'utf8' });

const NOMBRE = { casa: 'casa', arbol: 'árbol', alto: 'árbol alto', palma: 'palmera', cierro: 'cierro', conjunto: 'edificio de villa', choque: 'choque de villa' };
const filas = [];
for (const k of mias.slice().sort()) {
  if (!antes[k]) { filas.push([k, 'zona nueva', '—', '—']); continue; }
  for (const [t, h] of Object.entries(antes[k].sha)) if (t !== 'lotes' && B.zonas[k] && B.zonas[k].sha[t] !== h) filas.push([k, NOMBRE[t] || t, antes[k].n[t], B.zonas[k].n[t]]);
}
const sobran = corren.includes(1) ? Object.keys(A.zonas).filter((k) => !fs.existsSync(path.join(dir, k + '.bin'))) : [];
for (const k of sobran) filas.push([k, 'zona borrada', '—', '—']);
const bien = c.status === 0 && !rotas.length && !sobran.length && mias.every((k) => antes[k]);

const titulo = `Huella, ${i < 0 ? 'completa' : `parte ${parte} de ${partes}`}: ${mias.length} zonas, ${filas.length ? `${filas.length} diferencias` : 'sin cambios'}`;
const tabla = filas.length ? ['| zona | qué | antes | ahora |', '|---|---|---|---|', ...filas.slice(0, 200).map((f) => `| ${f.join(' | ')} |`), ...(filas.length > 200 ? [`| … | y ${filas.length - 200} más | | |`] : [])] : [];
const texto = [titulo, '', ...tabla, '', ...rotas.slice(0, 10), c.stdout.trim()].join('\n');
console.log(texto);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${texto}\n`);
process.exit(bien ? 0 : c.status || 1);
