// Mide en un computador con gráfica real lo que cuesta algo que se apaga por la dirección (?carteles=0, ?miradores=0).
// Alterna sin y con, en la misma versión, y anota el ancho real de la imagen: el juego baja solo la nitidez para sostener
// 60 cuadros, así que una versión pesada se nota ahí y no en los cuadros por segundo.
//   node tools/mide_real.mjs --apaga miradores=0 --lugares "15540,41625,70;8246,37780,135" [--vueltas 2] [--segundos 20] [--espera 25] [--salida medida.json]
// Lugares: x,z,rumbo (0 = norte, 90 = oriente). Necesita Google Chrome y playwright. No usar el computador mientras corre.
// Meta: ancho con ≥ 90 % del ancho sin, 59 cuadros o más y ningún tirón sobre 150 ms.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from './pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const op = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const apaga = op('apaga'), lugares = op('lugares', '').split(';').filter(Boolean).map((l) => l.split(',').map(Number));
if (!apaga || !lugares.length) { console.error('faltan --apaga y --lugares'); process.exit(1); }
const vueltas = +op('vueltas', 2), segundos = +op('segundos', 20), espera = +op('espera', 25), prueba = process.argv.includes('--software');
const servidor = await servir(8123, 'HEAD'), tomas = []; // 8123: la clave de la foto aérea está hecha para ese puerto
let grafica = '';
try {
  for (let v = 0; v < vueltas; v++) for (const modo of v % 2 ? ['con', 'sin'] : ['sin', 'con']) {
    const nav = await chromium.launch(prueba ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : { channel: 'chrome', headless: false });
    const pag = await nav.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' }), errores = [];
    pag.on('pageerror', (e) => errores.push(e.message));
    await pag.goto(`http://localhost:8123/?q=hi&sw=0${modo === 'sin' ? '&' + apaga : ''}`);
    await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 500 });
    grafica = await pag.evaluate(() => { const J = window.__juego, g = J.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.env.setHour(16); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
    for (const [i, [x, z, rumbo]] of lugares.entries()) {
      await pag.evaluate(([x, z, r]) => window.__juego.player.teleport(x, z, Math.PI - (r * Math.PI) / 180), [x, z, rumbo]);
      await pag.waitForTimeout(espera * 1000);
      const r = await pag.evaluate((ms) => new Promise((ok) => { // ancho de cada cuadro y tiempo entre cuadros
        const c = window.__juego.renderer.domElement, d = [], a = []; let t0 = performance.now(), antes = t0;
        const paso = (t) => { d.push(t - antes); antes = t; a.push(c.width); if (performance.now() - t0 < ms) requestAnimationFrame(paso); else { d.shift(); a.sort((p, q) => p - q); ok({ cuadros: d.length ? 1000 * d.length / d.reduce((p, q) => p + q, 0) : 0, peor: Math.max(0, ...d), ancho: a[a.length >> 1] }); } };
        requestAnimationFrame((t) => { antes = t; requestAnimationFrame(paso); });
      }), segundos * 1000);
      tomas.push({ lugar: i, modo, vuelta: v, ...r, errores: errores.length });
      console.log(`lugar ${i + 1} ${modo} vuelta ${v + 1}: ancho ${r.ancho} px, ${r.cuadros.toFixed(1)} cuadros/s, peor ${r.peor.toFixed(0)} ms${errores.length ? ', ERRORES ' + errores[0] : ''}`);
    }
    await nav.close();
  }
} finally { servidor.close(); }
console.log('gráfica:', grafica);
const med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
for (let i = 0; i < lugares.length; i++) {
  const de = (m, k) => tomas.filter((t) => t.lugar === i && t.modo === m).map((t) => t[k]);
  const p = (100 * med(de('con', 'ancho'))) / med(de('sin', 'ancho')), c = Math.min(...de('con', 'cuadros')), peor = Math.max(...de('con', 'peor'));
  console.log(`lugar ${i + 1}: ancho ${p.toFixed(0)} % del que tiene sin esto, mínimo ${c.toFixed(1)} cuadros/s, peor ${peor.toFixed(0)} ms: ${p >= 90 && c >= 59 && peor <= 150 ? 'CUMPLE' : 'NO CUMPLE'}`);
}
if (op('salida')) fs.writeFileSync(op('salida'), JSON.stringify({ apaga, grafica, tomas }, null, 1));
