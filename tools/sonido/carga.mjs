// Cuánto le cuesta al hilo principal cada uno de los primeros cuadros con sonido.   node tools/sonido/carga.mjs
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PUERTO = +process.env.PUERTO || 8145, servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 500 });
console.log(await pag.evaluate(async () => {
  const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.();
  const fin = Date.now() + 8000; while (Date.now() < fin) { J.scene.visible = false; J.frame(); J.scene.visible = true; await new Promise((r) => setTimeout(r, 33)); }
  const ms = J.ambiente.stats.ms, o = [...ms].sort((a, b) => a - b);
  return JSON.stringify({ cuadros: ms.length, max: +o[o.length - 1].toFixed(2), p99: +o[Math.floor(o.length * 0.99)].toFixed(2), sobre2: ms.map((v, i) => [i, +v.toFixed(1)]).filter((v) => v[1] > 2), sonidos: J.ambiente.motor.buffers.size });
}));
await nav.close(); servidor.close();
