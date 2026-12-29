// Pruebas de sw.js y archivos.mjs con un juego de mentira y un servidor que imita a GitHub Pages.
//   node --test tools/publica/prueba/pruebas.mjs        (usa Playwright y Chromium ya instalados)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { archivos } from '../archivos.mjs';
import { servidor } from './servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const git = (dir, ...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const SW_ANTERIOR = '11556dd:sw.js'; // el sw.js publicado antes de archivos.json

// El juego de mentira: página, módulos, un worker, datos y una «zona» que solo se pide al visitarla.
const sitio = (v) => ({
  'index.html': `<!doctype html><meta charset="utf-8"><meta name="v" content="${v}"><script type="module" src="./src/main.js"></script>`,
  'src/main.js': `import { a } from './a.js';
import { activaCache } from './cache.js';
const x = await (await fetch(new URL('../data/x.json', import.meta.url))).json();
const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const url = new URL('../data/w.json', import.meta.url).href;
const dw = await new Promise((ok) => { w.onmessage = (e) => ok(e.data); w.postMessage(url); });
window.zona = async () => (await (await fetch(new URL('../data/zona.json', import.meta.url))).json()).v;
window.visto = { pagina: +document.querySelector('meta[name=v]').content, main: 1, a, x: x.v, w: dw };
activaCache([url]);`,
  'src/a.js': `export const a = 1;`,
  'src/worker.js': `onmessage = async (e) => postMessage((await (await fetch(e.data)).json()).v);`,
  'src/carve-worker.js': `// nada`,
  'src/shadow-worker.js': `// nada`,
  'data/x.json': `{"v":1}`,
  'data/w.json': `{"v":1}`,
  'data/zona.json': `{"v":1}`,
});

function arma({ sw } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitio-'));
  const escribe = (f, c) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), c); };
  for (const [f, c] of Object.entries(sitio(1))) escribe(f, c);
  escribe('src/cache.js', fs.readFileSync(path.join(RAIZ, 'src/cache.js')));
  escribe('sw.js', sw ?? fs.readFileSync(path.join(RAIZ, 'sw.js')));
  escribe('version.json', '{"version":"v1"}');
  git(dir, 'init', '-q');
  const lista = () => { const log = console.log; console.log = () => {}; try { archivos({ raiz: dir }); } finally { console.log = log; } };
  lista();
  return { dir, escribe, lista };
}

let navegador;
const abiertos = [];
async function monta(opciones) {
  const juego = arma(opciones), s = await servidor(juego.dir), contexto = await navegador.newContext();
  // Los 15 y 60 s que cache.js espera antes de mandar «guarda», en la prueba son 0,15 y 0,6 s.
  await contexto.addInitScript(() => { const t = window.setTimeout; window.setTimeout = (f, ms, ...a) => t(f, ms >= 15000 ? ms / 100 : ms, ...a); });
  const pagina = await contexto.newPage();
  abiertos.push(() => { s.cierra(); fs.rmSync(juego.dir, { recursive: true, force: true }); });
  let n = 1;
  return {
    ...juego, s, contexto, pagina,
    // Publica la versión siguiente: cambios {ruta: contenido}. conLista=false: se publica sin volver a correr archivos.mjs.
    publica(cambios, { conLista = true, version = `v${++n}` } = {}) {
      for (const [f, c] of Object.entries(cambios)) juego.escribe(f, c);
      juego.escribe('version.json', `{"version":"${version}"}`);
      if (conLista) juego.lista();
      s.publica();
    },
    async abre(p = this.pagina, consulta = '?sw=1') {
      await p.goto(s.url + consulta);
      await p.waitForFunction(() => window.visto, null, { timeout: 10000 });
      return p.evaluate(() => window.visto);
    },
  };
}
const cambio = (v) => ({ 'src/a.js': `export const a = ${v};`, 'data/x.json': `{"v":${v}}`, 'index.html': sitio(v)['index.html'] });

// Lo que hay guardado, con la huella de cada objeto vuelta a calcular.
const guardado = (p) => p.evaluate(async () => {
  const nombres = (await caches.keys()).sort(), objetos = [], malos = [], meta = {};
  const obj = nombres.includes('santiago-obj') ? await caches.open('santiago-obj') : null;
  for (const req of obj ? await obj.keys() : []) {
    const h = req.url.split('/__h__/')[1], buf = await (await obj.match(req)).arrayBuffer();
    const t = new Uint8Array([...new TextEncoder().encode(`blob ${buf.byteLength}\0`), ...new Uint8Array(buf)]);
    const real = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', t)).slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
    objetos.push(h); if (real !== h) malos.push(h);
  }
  if (nombres.includes('santiago-meta')) {
    const c = await caches.open('santiago-meta');
    for (const req of await c.keys()) meta[decodeURIComponent(req.url.split('/__cache__/')[1])] = await (await c.match(req)).json();
  }
  return { nombres, objetos, malos, meta };
});
// Espera a que la versión v quede completa (con lista) y lo demás barrido.
async function asienta(p, v) {
  for (let i = 0; i < 100; i++) {
    const g = await guardado(p).catch(() => null);
    if (g?.meta.buena?.nombre.startsWith(`santiago-lista-${v}|`) && g.meta.buena.nombre === g.meta.actual.nombre) { await p.waitForTimeout(700); return guardado(p); }
    await p.waitForTimeout(100);
  }
  throw new Error(`no se asentó ${v}: ${JSON.stringify(await guardado(p))}`);
}
const bajados = (s, desde) => s.pedidos.slice(desde).filter((p) => p.estado === 200).map((p) => p.ruta).filter((r) => !['sw.js', 'version.json', 'archivos.json'].includes(r)).sort();

before(async () => { navegador = await chromium.launch(); });
after(async () => { await navegador.close(); abiertos.forEach((f) => f()); });

describe('sw.js', { concurrency: 4 }, () => {
  it('1. la versión nueva se ve en la primera recarga y solo baja lo que cambió', async () => {
    const j = await monta();
    assert.equal((await j.abre()).a, 1); await asienta(j.pagina, 'v1');
    for (const v of [2, 3]) {
      const desde = j.s.pedidos.length;
      j.publica(cambio(v));
      assert.deepEqual(await j.abre(), { pagina: v, main: 1, a: v, x: v, w: 1 });
      await asienta(j.pagina, `v${v}`);
      assert.deepEqual(bajados(j.s, desde), ['data/x.json', 'index.html', 'src/a.js']);
    }
    // Publicar sin cambiar la versión (pero con la lista rehecha) también se ve.
    j.publica({ 'data/w.json': '{"v":7}' }, { version: 'v3' });
    assert.equal((await j.abre()).w, 7);
  });

  it('2. un servidor atrasado no mezcla versiones ni ensucia lo guardado', async () => {
    const j = await monta();
    await j.abre(); await asienta(j.pagina, 'v1');
    // Atraso de una sola respuesta en la página, la lista y un módulo: se insiste y sale lo nuevo.
    const vieja = { a: fs.readFileSync(path.join(j.dir, 'src/a.js')), i: fs.readFileSync(path.join(j.dir, 'index.html')), l: fs.readFileSync(path.join(j.dir, 'archivos.json')) };
    j.publica(cambio(2));
    j.s.atrasa('src/a.js', vieja.a, { veces: 1 }); j.s.atrasa('archivos.json', vieja.l, { veces: 1 }); j.s.atrasa('index.html', vieja.i, { veces: 1 });
    assert.deepEqual(await j.abre(), { pagina: 2, main: 1, a: 2, x: 2, w: 1 });
    let g = await asienta(j.pagina, 'v2');
    assert.deepEqual(g.malos, []);
    // Atraso que no cede: el archivo viejo se usa (no hay otro), pero no se guarda; la versión no se da por completa.
    const a2 = fs.readFileSync(path.join(j.dir, 'src/a.js'));
    j.publica({ 'src/a.js': 'export const a = 3;' });
    j.s.atrasa('src/a.js', a2, { conConsulta: true });
    assert.equal((await j.abre()).a, 2);
    await j.pagina.waitForTimeout(1500);
    g = await guardado(j.pagina);
    assert.deepEqual(g.malos, []);
    assert.ok(g.meta.buena.nombre.includes('|v2') || g.meta.buena.nombre.startsWith('santiago-lista-v2|'));
    // Se pone al día: sale lo nuevo sin publicar de nuevo.
    j.s.alDia();
    assert.equal((await j.abre()).a, 3);
    assert.deepEqual((await asienta(j.pagina, 'v3')).malos, []);
  });

  it('2b. una pestaña vieja sigue en su versión mientras otra ya está en la nueva', async () => {
    const j = await monta();
    await j.abre(); await asienta(j.pagina, 'v1');
    await j.abre(); assert.equal(await j.pagina.evaluate(() => window.zona()), 1); // recarga: ya controlada
    j.publica({ ...cambio(2), 'data/zona.json': '{"v":2}' });
    const otra = await j.contexto.newPage();
    assert.equal((await j.abre(otra)).a, 2);
    assert.equal(await otra.evaluate(() => window.zona()), 2);
    await asienta(otra, 'v2');
    assert.equal(await j.pagina.evaluate(() => window.zona()), 1); // la zona de su versión sigue guardada
  });

  for (const [caso, rompe] of [
    ['falta', (j) => fs.rmSync(path.join(j.dir, 'archivos.json'))],
    ['está dañado', (j) => j.escribe('archivos.json', '{"formato":1,"version":"v2","archivos":{"src/a.js":')],
    ['no calza con version.json', () => {}], // se publica sin rehacer la lista
    ['está atrasado aunque la versión calce', (j) => j.escribe('archivos.json', fs.readFileSync(path.join(j.dir, 'archivos.json'), 'utf8').replace('"v1"', '"v2"'))],
  ]) {
    it(`3. si archivos.json ${caso}, el juego funciona como antes`, async () => {
      const j = await monta();
      await j.abre(); await asienta(j.pagina, 'v1');
      j.publica(cambio(2), { conLista: false });
      rompe(j);
      assert.deepEqual(await j.abre(), { pagina: 2, main: 1, a: 2, x: 2, w: 1 });
      await j.pagina.waitForTimeout(1200);
      const g = await guardado(j.pagina);
      assert.ok(g.meta.actual.nombre.startsWith('santiago-pub-v2|'), g.meta.actual.nombre);
      assert.deepEqual(g.malos, []);
      j.s.caido = true;
      assert.equal((await j.abre()).a, 2); // como antes, también sin conexión
      j.s.caido = false;
      // Vuelve la lista buena: se sigue con ella.
      j.publica(cambio(3));
      assert.equal((await j.abre()).a, 3);
      assert.deepEqual((await asienta(j.pagina, 'v3')).nombres, ['santiago-meta', 'santiago-obj']);
    });
  }

  it('4. sin conexión abre con lo guardado, también si la versión nueva quedó a medias', async () => {
    const j = await monta();
    await j.abre(); await asienta(j.pagina, 'v1');
    j.s.caido = true;
    assert.equal((await j.abre()).a, 1);
    j.s.caido = false;
    j.publica(cambio(2));
    j.s.cortadas.add('src/a.js'); // la red falla a mitad de la carga de v2
    await j.pagina.goto(j.s.url + '?sw=1'); await j.pagina.waitForTimeout(800);
    j.s.caido = true;
    assert.deepEqual(await j.abre(), { pagina: 1, main: 1, a: 1, x: 1, w: 1 });
    j.s.caido = false; j.s.cortadas.clear();
    assert.equal((await j.abre()).a, 2); await asienta(j.pagina, 'v2');
    j.s.caido = true;
    assert.deepEqual(await j.abre(), { pagina: 2, main: 1, a: 2, x: 2, w: 1 });
  });

  for (const [caso, apaga] of [
    ['?sw=0', async (j) => { await j.abre(j.pagina, '?sw=0'); }],
    ['"sw": false', async (j) => { j.escribe('version.json', '{"version":"v2","sw":false}'); j.s.publica(); await j.abre(); }],
  ]) {
    it(`5. ${caso} apaga y borra, sin tocar cordillera:* de localStorage`, async () => {
      const j = await monta();
      await j.abre(); await asienta(j.pagina, 'v1');
      await j.pagina.evaluate(() => localStorage.setItem('cordillera:prueba', 'sigue'));
      await apaga(j);
      await j.pagina.waitForTimeout(800);
      assert.deepEqual((await guardado(j.pagina)).nombres, []);
      assert.equal(await j.pagina.evaluate(() => localStorage.getItem('cordillera:prueba')), 'sigue');
    });
  }

  it('7. desde el sw.js anterior se pasa al nuevo sin quedar pegado y sin volver a bajar lo igual', async () => {
    const j = await monta({ sw: git(RAIZ, 'show', SW_ANTERIOR) });
    await j.abre();
    await j.pagina.waitForTimeout(1200);
    assert.ok((await guardado(j.pagina)).nombres.some((n) => n.startsWith('santiago-pub-')));
    j.publica({ ...cambio(2), 'sw.js': fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8') });
    assert.equal((await j.abre()).a, 2); // la atiende el sw anterior
    // Chrome revisa sw.js unos segundos después de la visita: se espera a que el nuevo quede a cargo.
    for (let i = 0; i < 100 && j.s.pedidos.filter((p) => p.ruta === 'sw.js').length < 2; i++) await j.pagina.waitForTimeout(100);
    await j.pagina.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing && !r.waiting && r.active.state === 'activated'; });
    const desde = j.s.pedidos.length;
    j.publica(cambio(3));
    // En otra pestaña: lo que el sw anterior sirvió queda hasta 10 minutos en la memoria de la suya (ver el informe).
    await j.pagina.close();
    j.pagina = await j.contexto.newPage();
    assert.deepEqual(await j.abre(j.pagina), { pagina: 3, main: 1, a: 3, x: 3, w: 1 });
    const g = await asienta(j.pagina, 'v3');
    assert.deepEqual(bajados(j.s, desde), ['data/x.json', 'index.html', 'src/a.js']);
    assert.deepEqual(g.nombres, ['santiago-meta', 'santiago-obj']);
    assert.deepEqual(g.malos, []);
  });

  it('8. no crece: quedan solo los archivos de la versión en uso', async () => {
    const j = await monta();
    await j.abre(); await asienta(j.pagina, 'v1');
    let g;
    for (let v = 2; v <= 6; v++) { j.publica(cambio(v)); await j.abre(); g = await asienta(j.pagina, `v${v}`); }
    await j.abre(); await j.pagina.waitForTimeout(1500); g = await guardado(j.pagina);
    assert.deepEqual(g.nombres, ['santiago-meta', 'santiago-obj']);
    const enUso = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(j.dir, 'archivos.json'))).archivos));
    assert.deepEqual(g.objetos.filter((h) => !enUso.has(h)), []); // nada de las versiones anteriores
    assert.equal(Object.keys(g.meta).filter((k) => k.startsWith('lista:')).length, 1);
  });
});

// Con la lista de verdad (miles de archivos): lo que el propio sw.js tarda en leerla y compararla antes de dejar pasar
// los pedidos. Se carga su código en la página para poder frenar el procesador. Copiar no copia nada: no hay qué medir.
it('6. comparar la versión nueva toma menos de 100 ms con el procesador 4 veces más lento', async () => {
  const s = await servidor(RAIZ), contexto = await navegador.newContext(), p = await contexto.newPage();
  abiertos.push(() => s.cierra());
  await p.goto(s.url + 'version.json');
  await (await contexto.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const { nombre, ms } = await p.evaluate(async () => {
    const codigo = await (await fetch('sw.js')).text();
    const falso = { location: new URL('sw.js', location.href).href, addEventListener() {} };
    const publicada = new Function('self', codigo + '; return publicada;')(falso);
    const pagina = await fetch('index.html'), ms = [];
    let nombre;
    for (let i = 0; i < 7; i++) {
      for (const n of await caches.keys()) await caches.delete(n); // cada vez como versión recién salida
      const t = performance.now();
      nombre = await publicada(pagina.clone());
      ms.push(performance.now() - t);
    }
    return { nombre, ms: ms.sort((a, b) => a - b) };
  });
  assert.ok(nombre?.startsWith('santiago-lista-'), `archivos.json no está al día: ${nombre}`);
  console.log(`# comparar: mediana ${ms[3].toFixed(0)} ms, máximo ${ms[6].toFixed(0)} ms`);
  assert.ok(ms[3] < 100, `${ms[3]} ms`);
});

describe('archivos.mjs', () => {
  const lee = (d) => fs.readFileSync(path.join(d, 'archivos.json'), 'utf8');
  it('da lo mismo cada vez, y la huella es la del contenido que git publica (no la del disco)', () => {
    const j = arma(), antes = lee(j.dir);
    j.lista();
    assert.equal(lee(j.dir), antes);
    git(j.dir, 'config', 'core.autocrlf', 'true');
    j.escribe('src/b.js', 'uno\ndos\n'); j.lista();
    const conLF = lee(j.dir);
    j.escribe('src/b.js', 'uno\r\ndos\r\n'); j.lista();
    assert.equal(lee(j.dir), conLF);
    const blob = git(j.dir, 'hash-object', 'src/b.js').slice(0, 12);
    assert.equal(JSON.parse(conLF).archivos['src/b.js'], blob);
    assert.equal(git(j.dir, 'diff', '--cached', '--name-only'), ''); // no toca el índice de git
    fs.rmSync(j.dir, { recursive: true, force: true });
  });
  it('--comprueba avisa si está atrasado; sin git borra la lista en vez de dejarla vieja', () => {
    const j = arma(), avisos = [console.log, console.warn];
    console.log = console.warn = () => {};
    try {
      assert.equal(archivos({ raiz: j.dir, comprueba: true }), true);
      j.escribe('src/a.js', 'export const a = 9;');
      assert.equal(archivos({ raiz: j.dir, comprueba: true }), false);
      fs.rmSync(path.join(j.dir, '.git'), { recursive: true });
      assert.equal(archivos({ raiz: j.dir }), false);
      assert.equal(fs.existsSync(path.join(j.dir, 'archivos.json')), false);
    } finally { [console.log, console.warn] = avisos; fs.rmSync(j.dir, { recursive: true, force: true }); }
  });
});
