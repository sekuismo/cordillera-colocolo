// Fotos de la introducción sin verla entera, para encuadrar las tomas y calzar los títulos.
//   node tools/intro/mira.mjs carpeta [toma:parte ...]     p. ej.  revela:0.2 revela:0.8   (sin tomas: el medio de cada una)
// ANCHO, ALTO y CALIDAD (hi o lo) por variable de entorno. Va por software: cada foto tarda varios segundos.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const aqui = path.dirname(fileURLToPath(import.meta.url)), [dir = 'fotos', ...pide] = process.argv.slice(2), PUERTO = process.env.PUERTO || 4190;
const srv = spawn('node', [path.join(aqui, '../pruebas/servidor.mjs')], { env: { ...process.env, PUERTO } });
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'] });
try {
  const page = await nav.newPage({ viewport: { width: +process.env.ANCHO || 960, height: +process.env.ALTO || 540 } });
  page.on('pageerror', (e) => console.log('excepción', e.message)); page.on('console', (m) => { if (m.type() === 'error' || /intro/.test(m.text())) console.log(m.text().slice(0, 300)); });
  await page.waitForTimeout(500); await page.goto(`http://localhost:${PUERTO}/?q=${process.env.CALIDAD || 'hi'}&intro=1`); await page.waitForSelector('#start:not([hidden])', { timeout: 240000 });
  await page.waitForFunction(() => window.__juego.intro, null, { timeout: 60000 }); await page.evaluate(() => { window.__juego.intro._ensaya = function* () {}; }); // sin ensayo: aquí cada foto espera lo suyo
  await page.click('#start'); await page.waitForFunction(() => window.__juego.intro?.activa && window.__juego.intro.parte, null, { timeout: 120000 });
  const lista = pide.length ? pide.map((x) => x.split(':')) : await page.evaluate(() => window.__juego.intro.tomas.map((t) => [t.id, 0.5]));
  for (const [id, k] of lista) {
    await page.evaluate(async ([id, k]) => { // se queda quieta en ese punto hasta que la ciudad esté armada
      const j = window.__juego, n = j.intro, i = n.tomas.findIndex((t) => t.id === id), r = j.renderer, dibuja = (window._dibuja ||= r.render);
      n._reloj = () => {}; const { CORTES } = await import('/src/intro_guion.js'); n.t = CORTES[i] + Math.min(0.999, k) * (CORTES[i + 1] - CORTES[i]) + 1e-3; if (n.i > i) n.i = i - 1;
      r.render = () => {}; const fin = performance.now() + 60000; let quieto = 0;
      await new Promise((ok) => { const f = () => { if (j.props.jobs?.length) j.props._work(150); quieto = !j.zones.loading.size && !j.props.jobs?.some((q) => !q.lotes || q.locales) && !j.props.faltan && !j.carveState.busy ? quieto + 1 : 0; if (quieto > 40 || performance.now() > fin) ok(); else requestAnimationFrame(f); }; f(); });
      r.render = dibuja; await new Promise((ok) => { let q = 0; const f = () => (++q > 5 ? ok() : requestAnimationFrame(f)); f(); });
    }, [id, +k]);
    await page.screenshot({ path: path.join(dir, `${id}_${k}.jpg`), type: 'jpeg', quality: 80, timeout: 120000 }); console.log(id, k);
  }
} finally { await nav.close(); srv.kill(); }
