// Mide con el juego de verdad, contra el servidor que imita a GitHub Pages, el sw.js anterior y el actual.
//   node tools/publica/prueba/medir.mjs bytes    MB bajados al publicar un cambio de 5 archivos (las calidades en paralelo)
//   node tools/publica/prueba/medir.mjs tiempo [veces]   segundos hasta el botón de jugar, con el procesador 4 veces más lento (tarda)
// Corre archivos.mjs antes, para que archivos.json esté al día. Necesita Playwright, Chromium y git.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { servidor } from './servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SW = { antes: execFileSync('git', ['show', '11556dd:sw.js'], { cwd: RAIZ }), ahora: fs.readFileSync(path.join(RAIZ, 'sw.js')) };
const CAMBIAN = ['index.html', 'css/style.css', 'src/main.js', 'src/ui.js', 'data/labels.json'];
const huella = (b) => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex').slice(0, 12);

// Publica un cambio en los 5 archivos (una línea en blanco más), con su lista y su versión.
function publica(s, n, extra = {}) {
  const cambios = { ...extra }, lista = JSON.parse(s.lee('archivos.json'));
  for (const f of CAMBIAN) cambios[f] = Buffer.concat([s.lee(f), Buffer.from('\n')]);
  lista.version = `medida-${n}`;
  for (const f of CAMBIAN) lista.archivos[f] = huella(cambios[f]);
  s.publica({ ...cambios, 'archivos.json': JSON.stringify(lista), 'version.json': `{"version":"medida-${n}"}` });
}

async function monta(sw) {
  const s = await servidor(RAIZ);
  s.publica({ 'sw.js': SW[sw] });
  const navegador = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const contexto = await navegador.newContext({ viewport: { width: 640, height: 400 } });
  // La «guarda» que cache.js manda a los 15 y 60 s se adelanta.
  await contexto.addInitScript(() => { const t = window.setTimeout; window.setTimeout = (f, ms, ...a) => t(f, f?.name === 'guarda' ? ms / 30 : ms, ...a); });
  return { s, contexto, cierra: async () => { await navegador.close(); s.cierra(); } };
}
async function quieto(s, p) { // hasta 4 s sin pedidos
  for (let n = -1; n !== s.pedidos.length;) { n = s.pedidos.length; await p.waitForTimeout(4000); }
}
// Una visita en una pestaña nueva. Devuelve los MB que salieron del servidor hasta que todo quedó quieto.
async function visita({ s, contexto }, q) {
  const desde = s.pedidos.length, p = await contexto.newPage();
  await p.goto(`${s.url}?sw=1&q=${q}`);
  await p.waitForSelector('#start:not([hidden])', { timeout: 180000 });
  await p.waitForTimeout(3000); // la segunda «guarda»
  await quieto(s, p);
  await p.close();
  return +(s.bytes(desde) / 1e6).toFixed(2);
}

async function bytes() {
  const escenario = async (sw, q) => {
    const j = await monta(sw);
    const primera = await visita(j, q), sinCambios = await visita(j, q);
    publica(j.s, 1); const cambio = await visita(j, q);
    publica(j.s, 2); const otro = await visita(j, q);
    await j.cierra();
    return { sw, calidad: q, primera, sinCambios, cambio, otro };
  };
  const transicion = async (q) => { // parte con el sw.js anterior y en la publicación siguiente llega el nuevo
    const j = await monta('antes');
    await visita(j, q);
    publica(j.s, 1, { 'sw.js': SW.ahora }); const llega = await visita(j, q);
    publica(j.s, 2); const sigue = await visita(j, q);
    publica(j.s, 3); const despues = await visita(j, q);
    await j.cierra();
    return { sw: 'de antes a ahora', calidad: q, llega, sigue, despues };
  };
  console.table(await Promise.all([escenario('antes', 'lo'), escenario('ahora', 'lo'), escenario('antes', 'hi'), escenario('ahora', 'hi')]));
  console.table([await transicion('lo')]);
}

async function tiempo() {
  const VECES = Number(process.argv[3]) || 5, t = {};
  const juegos = { antes: await monta('antes'), ahora: await monta('ahora') };
  const boton = async (j) => {
    const p = await j.contexto.newPage();
    await (await j.contexto.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await p.goto(j.s.url + '?sw=1&q=lo');
    await p.waitForSelector('#start:not([hidden])', { timeout: 180000 });
    const s = (Date.now() - t0) / 1000;
    await p.waitForTimeout(4000); await quieto(j.s, p); await p.close();
    return s;
  };
  for (const sw of ['antes', 'ahora']) await boton(juegos[sw]);
  let n = 0;
  for (let i = 0; i < VECES; i++) {
    for (const caso of ['sin cambios', 'cambio de 5 archivos']) {
      if (caso !== 'sin cambios') { n++; for (const sw of ['antes', 'ahora']) publica(juegos[sw].s, n); }
      for (const sw of i % 2 ? ['ahora', 'antes'] : ['antes', 'ahora']) { const s = await boton(juegos[sw]); (t[`${caso} · ${sw}`] ||= []).push(s); console.log(caso, sw, s.toFixed(1), 's'); }
    }
  }
  const fila = (v) => { const o = [...v].sort((a, b) => a - b); return { mediana: o[o.length >> 1], minimo: o[0], maximo: o.at(-1) }; };
  console.table(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, fila(v)])));

  // Lo que sw.js hace de más al haber versión nueva (leer y revisar la lista, dos huellas y anotarla), medido solo.
  const p = await juegos.ahora.contexto.newPage(), cdp = await juegos.ahora.contexto.newCDPSession(p);
  await p.goto(juegos.ahora.s.url + 'version.json');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await p.evaluate(async () => {
    const texto = await (await fetch('archivos.json')).text(), pagina = await (await fetch('index.html')).arrayBuffer(), v = [];
    const sha = (b) => crypto.subtle.digest('SHA-1', b);
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now(), l = JSON.parse(texto);
      if (!Object.values(l.archivos).every((h) => /^[0-9a-f]{12}$/.test(h))) throw new Error('lista mala');
      await sha(pagina); await sha(new TextEncoder().encode(texto));
      await (await caches.open('medida')).put('/lista', new Response(JSON.stringify(l.archivos)));
      v.push(performance.now() - t0);
    }
    return v.sort((a, b) => a - b);
  });
  console.log(`comparar la lista, procesador frenado 4 veces: mediana ${ms[4].toFixed(0)} ms, máximo ${ms[8].toFixed(0)} ms`);
  for (const j of Object.values(juegos)) await j.cierra();
}

await (process.argv[2] === 'tiempo' ? tiempo() : bytes());
