// Órdenes de dibujo, triángulos y milisegundos en 12 vistas, en Chromium por software.
//   node tools/estacionamientos/mide.mjs sitios.json salida.json [--q hi|lo] [--base carpeta de un checkout sin este cambio] [--solo-aporte 1]
// El «aporte» es la misma escena ya armada dibujada con y sin la capa: no depende del tránsito ni del orden de carga.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), op = (n, d) => { const i = resto.indexOf('--' + n); return i < 0 ? d : resto[i + 1]; };
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8')).slice(0, 12), q = op('q', 'hi'), base = op('base');
const puerto = 8100 + (process.pid % 500), servidor = await servir(puerto, 'HEAD');
const solo = op('solo-aporte');
const otro = base ? await (await import(pathToFileURL(path.resolve(base, 'tools/pruebas_gpu/servidor.mjs')).href)).servir(puerto + 600, 'HEAD') : null;
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = { q, modos: {} };
for (const modo of solo ? ['estac'] : [...(base ? ['base'] : []), 'estac0', 'estac']) {
  const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
  const pedidos = []; let pendientes = 0;
  pag.on('request', (r) => { pendientes++; if (r.url().includes('data/estacionamientos')) pedidos.push(r.url().split('/').pop()); }); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
  await pag.goto(`http://127.0.0.1:${modo === 'base' ? puerto + 600 : puerto}/?q=${q}&sw=0${modo === 'estac0' ? '&estac=0' : ''}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
  const antesDeJugar = pedidos.slice();
  await pag.evaluate(() => {
    const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.env.storm = 0;
    window.__pose = { x: 0, z: 0, h: 0 };
    J.player.update = (dt, t, input, io, c) => { const P = window.__pose, y = J.hf.height(P.x, P.z, true) + 1.7, a = (P.h * Math.PI) / 180; J.player.x = P.x; J.player.z = P.z; J.player.y = y - 1.7; c.position.set(P.x, y, P.z); c.lookAt(P.x + Math.sin(a) * 10, y - 0.8, P.z - Math.cos(a) * 10); c.updateMatrixWorld(); return true; };
    if (J.estac) { const d = J.estac.dibuja.bind(J.estac); window.__dib = []; J.estac.dibuja = (a, b) => { const t = performance.now(); d(a, b); window.__dib.push(performance.now() - t); }; }
  });
  const vistas = [];
  for (const s of sitios) {
    await pag.evaluate((s) => { const J = window.__juego; Object.assign(window.__pose, s); J.player.teleport(s.x, s.z, 0); J.env.setHour(s.hora ?? 15); J.env.auto = false; }, s);
    let antes = '', iguales = 0;
    for (let i = 0; i < 150 && iguales < 5; i++) {
      const firma = await pag.evaluate(() => {
        const J = window.__juego; J.scene.visible = false; const r = J.renderer.render; J.renderer.render = () => {};
        for (let k = 0; k < 25; k++) J.frame();
        J.scene.visible = true; J.renderer.render = r;
        let v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) v += o.geometry.attributes.position.count; });
        return v + '/' + J.props.jobs.length + '/' + (J.estac ? J.estac.stats.suelo + '/' + J.estac.stats.autos + '/' + J.estac.visibles.filter((c) => !c.listo).length : '');
      });
      await pag.waitForTimeout(250);
      iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
    }
    const m = await pag.evaluate(() => {
      const J = window.__juego, I = J.renderer.info; J.frame(); I.autoReset = false; I.reset(); J.frame(); const out = { calls: I.render.calls, tris: I.render.triangles }; I.autoReset = true;
      if (J.estac) Object.assign(out, { autos: J.estac.stats.autos, cerca: J.estac.stats.cerca, suelo: Math.round(J.estac.stats.suelo) });
      if (J.estac) { // la misma escena, sin la capa
        J.estac.group.visible = false; J.vida.calle.estac = null; J.frame(); I.autoReset = false; I.reset(); J.frame(); out.aporte = { calls: out.calls - I.render.calls, tris: out.tris - I.render.triangles }; I.autoReset = true; J.estac.group.visible = true; J.vida.calle.estac = J.estac;
      }
      return out;
    });
    vistas.push({ nombre: s.nombre, ...m }); console.log(modo, s.nombre, JSON.stringify(m));
  }
  const tiempos = await pag.evaluate(() => { const J = window.__juego; if (!J.estac) return null; const p = (l, f) => { const s = [...l].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * f))].toFixed(2) : 0; }; const a = J.estac.stats.ms, d = window.__dib; return { armado: { n: a.length, mediana: p(a, 0.5), p95: p(a, 0.95), peor: +J.estac.stats.peor.toFixed(2) }, dibuja: { mediana: p(d, 0.5), p95: p(d, 0.95) } }; });
  res.modos[modo] = { vistas, tiempos, antesDeJugar, pedidos: pedidos.length };
  await pag.close();
}
fs.writeFileSync(salida, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res.modos)) console.log(k, JSON.stringify(v.tiempos), 'antes de jugar:', JSON.stringify(v.antesDeJugar), 'pedidos:', v.pedidos);
await nav.close(); servidor.close(); otro?.close();
