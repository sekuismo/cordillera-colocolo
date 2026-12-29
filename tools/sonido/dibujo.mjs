// Órdenes de dibujo y triángulos en 12 vistas, con y sin ?sonido=0 (sin gente ni autos, que cambian solos), y lo que
// cuesta al hilo principal la carga inicial del sonido.   node tools/sonido/dibujo.mjs salida.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { PUNTOS } from './puntos.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const PUERTO = +process.env.PUERTO || 8144, servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
async function mide(extra) {
  const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
  await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0&dia=3&vida=0${extra}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 500 });
  const carga = await pag.evaluate(async () => {
    const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false;
    window.__anda = async (ms) => { const fin = Date.now() + ms; while (Date.now() < fin) { J.scene.visible = false; J.frame(); J.scene.visible = true; await new Promise((r) => setTimeout(r, 33)); } };
    await window.__anda(5000);
    const ms = [...(J.ambiente?.stats.ms || [])].sort((a, b) => a - b);
    return ms.length ? { cuadros: ms.length, max: +ms[ms.length - 1].toFixed(2), p99: +ms[Math.floor(ms.length * 0.99)].toFixed(2) } : null;
  });
  const vistas = [];
  for (const P of PUNTOS.slice(0, 12)) vistas.push(await pag.evaluate(async (P) => {
    const J = window.__juego, yaw = ((180 - P.rumbo) * Math.PI) / 180;
    J.env.setHour(P.hora); J.player.teleport(P.x, P.z, yaw); J.player.camYaw = yaw;
    let antes = '', iguales = 0; // se espera a que termine de armarse
    for (let i = 0; i < 60 && iguales < 6; i++) {
      await window.__anda(700);
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count + (o.geometry.drawRange.count < 1e9 ? o.geometry.drawRange.count : 0) + (o.geometry.instanceCount < 1e9 ? o.geometry.instanceCount : 0); } });
      const firma = n + '/' + v; iguales = firma === antes ? iguales + 1 : 0; antes = firma;
    }
    const r = J.renderer; r.info.autoReset = false; J.frame(); r.info.reset(); J.frame(); const o = { ordenes: r.info.render.calls, triangulos: r.info.render.triangles }; r.info.autoReset = true;
    return o;
  }, P));
  await pag.close();
  return { carga, vistas };
}
const [con, sin] = await Promise.all([mide(''), mide('&sonido=0')]); // a la vez
const R = { carga: con.carga, vistas: con.vistas.map((v, i) => ({ vista: PUNTOS[i].nombre, con: v, sin: sin.vistas[i] })) };
for (const v of R.vistas) console.log(v.vista, JSON.stringify(v.con), JSON.stringify(v.sin));
console.log('carga', JSON.stringify(R.carga));
fs.writeFileSync(process.argv[2] || 'dibujo.json', JSON.stringify(R, null, 1));
await nav.close(); servidor.close();
