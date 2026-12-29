// Abre el juego en Chromium por software, listo para probar la gente.
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

export async function abre({ puerto, q = 'q=hi', w = 960, h = 540 }) {
  const srv = await servir(puerto, 'HEAD');
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const avisos = []; let pend = 0;
  // fuera quedan los avisos de la red cerrada de la máquina de pruebas y de la tarjeta por software
  const ruido = /ERR_TUNNEL|parallel_shader|status of 404/;
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if ((m.type() === 'error' || /THREE\.|gente/.test(m.text())) && !ruido.test(m.text())) avisos.push(m.text().slice(0, 600)); });
  pag.on('request', () => pend++); pag.on('requestfinished', () => pend--); pag.on('requestfailed', () => pend--);
  await pag.goto(`http://localhost:${puerto}/?sw=0&${q}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 1000 });
  await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
  return { pag, nav, srv, avisos, pend: () => pend, cierra: async () => { await nav.close(); srv.close(); } };
}
