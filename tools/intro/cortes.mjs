// ¿Aparece algo de golpe después de un corte? Ensaya la introducción completa y en cada toma compara el segundo cuadro tras el corte con el
// mismo punto ya asentado (ssim de ffmpeg: 1 = idénticos). Autos y peatones se mueven: bajo 0,93 conviene mirar las dos fotos.
//   node tools/intro/cortes.mjs carpeta [toma ...]
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const aqui = path.dirname(fileURLToPath(import.meta.url)), [dir = 'fotos', ...pide] = process.argv.slice(2), PUERTO = process.env.PUERTO || 4195;
const srv = spawn('node', [path.join(aqui, '../pruebas/servidor.mjs')], { env: { ...process.env, PUERTO } });
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'] });
try {
  const page = await nav.newPage({ viewport: { width: 640, height: 360 } }); page.on('pageerror', (e) => console.log('excepción', e.message));
  await page.waitForTimeout(500); await page.goto(`http://localhost:${PUERTO}/?q=${process.env.CALIDAD || 'hi'}&intro=1`); await page.waitForSelector('#start:not([hidden])', { timeout: 240000 }); await page.waitForFunction(() => window.__juego.intro);
  await page.evaluate(() => { const j = window.__juego; j.intro.tope = 1e9; j.intro._reloj = () => {}; window._dibuja = j.renderer.render; j.renderer.render = () => {}; }); // el ensayo, sin dibujar: por software cada cuadro tarda
  const t0 = Date.now(); await page.click('#start'); await page.waitForFunction(() => window.__juego.intro.parte, null, { timeout: 900000 }); console.log('ensayo', ((Date.now() - t0) / 1000).toFixed(1), 's; montón', await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576)), 'MB');
  const ids = await page.evaluate(() => window.__juego.intro.tomas.map((t) => t.id));
  for (const [i, id] of ids.entries()) {
    if (pide.length && !pide.includes(id)) continue;
    const ms = await page.evaluate(async (i) => { // un corte como en la función: se ve la toma anterior y se salta a esta
      const j = window.__juego, n = j.intro, r = j.renderer, cuadros = (q) => new Promise((ok) => { const f = () => (q-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
      r.render = () => {}; if (i) { n.i = i - 1; n._entra(i - 1); n.t = n.tomas[i - 1].fin - 0.05; await cuadros(3); }
      n.t = n.tomas[i].ini + 0.05; if (n.i > i) n.i = i - 1; await cuadros(1); const ms = n.tardo; r.render = window._dibuja; await cuadros(2); window._para = j.props.update; return ms;
    }, i);
    const a = path.join(dir, `${id}_a.png`), b = path.join(dir, `${id}_b.png`); await page.screenshot({ path: a, timeout: 120000 });
    await page.evaluate(async () => { const j = window.__juego; j.renderer.render = () => {}; await new Promise((ok) => setTimeout(ok, 2500)); j.renderer.render = window._dibuja; await new Promise((ok) => { let q = 0; const f = () => (++q > 2 ? ok() : requestAnimationFrame(f)); f(); }); });
    await page.screenshot({ path: b, timeout: 120000 });
    const s = /All:([\d.]+)/.exec(spawnSync('ffmpeg', ['-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-']).stderr.toString())?.[1]; console.log(id, s, `puesta ${ms.toFixed(0)} ms`, s < 0.93 ? '<<<' : '');
  }
} finally { await nav.close(); srv.kill(); }
