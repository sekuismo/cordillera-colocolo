// 12 vistas con hora, reloj y semilla fijos: guarda el PNG, las órdenes de dibujo y los triángulos, y la consola.
//   node tools/telefono/imagenes.mjs <carpeta del juego> <carpeta de salida>
//   node tools/telefono/imagenes.mjs compara <salida antes> <salida después>
// Los autos, la gente y el viento dependen del reloj: aquí el reloj lo pone la prueba y avanza igual en las dos versiones.
import fs from 'node:fs';
import path from 'node:path';
import { LUGARES, abrir } from './comun.mjs';

const [a, b, c] = process.argv.slice(2);
if (a === 'compara') {
  const { createRequire } = await import('node:module'), { chromium } = createRequire(import.meta.url)('playwright');
  const nav = await chromium.launch(), pag = await nav.newPage(), R = JSON.parse(fs.readFileSync(path.join(b, 'vistas.json'))), S = JSON.parse(fs.readFileSync(path.join(c, 'vistas.json')));
  for (const n of Object.keys(R.vistas)) {
    const url = (d) => 'data:image/png;base64,' + fs.readFileSync(path.join(d, n + '.png')).toString('base64');
    const dif = await pag.evaluate(async ([x, y]) => {
      const lee = async (u) => { const i = new Image(); i.src = u; await i.decode(); const k = new OffscreenCanvas(i.width, i.height).getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height).data; };
      const p = await lee(x), q = await lee(y); let m = p.length === q.length ? 0 : -1;
      for (let i = 0; m >= 0 && i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) m++;
      return m;
    }, [url(b), url(c)]);
    console.log(n.padEnd(20), 'píxeles distintos', dif, '| órdenes', R.vistas[n].ordenes, S.vistas[n].ordenes, '| triángulos', R.vistas[n].tri, S.vistas[n].tri);
  }
  console.log('consola antes:', R.avisos, '\nconsola después:', S.avisos);
  await nav.close(); process.exit(0);
}
fs.mkdirSync(b, { recursive: true });
const A = await abrir(path.resolve(a), { dpr: 1, inicio: () => {
  const real = performance.now.bind(performance); window.__v = null; performance.now = () => (window.__v === null ? real() : window.__v);
  let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
} }), { pag, red } = A;
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.renderer.espera = null; J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; window.__v = 1e6; });
const vistas = {};
for (const l of LUGARES.slice(0, +c || 6)) for (const [i, rumbo] of [[0, 0.3], [1, 3.4]]) {
  const [x, z] = A.donde(l), nombre = `${l[0]}_${i}`;
  // La cámara no sale del jugador (su historia cambia de una pasada a otra): queda fija, a la altura de los ojos.
  await pag.evaluate(({ x, z, rumbo }) => {
    const J = window.__juego; J.env.setHour(15); J.player.teleport(x, z, rumbo);
    const y = J.hf.height(x, z, true) + 2.2;
    J.player.update = (dt, now, input, io, cam) => { cam.fov = 70; cam.updateProjectionMatrix(); cam.position.set(x, y, z); cam.lookAt(x + Math.sin(rumbo) * 20, y - 1.5, z + Math.cos(rumbo) * 20); cam.updateMatrixWorld(); return true; };
  }, { x, z, rumbo });
  let antes = '', iguales = 0;
  for (let k = 0; k < 240 && iguales < 8; k++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let q = 0; q < 8; q++) { window.__v += 4; J.frame(); } J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.attributes.position) { n++; v += o.geometry.instanceCount ?? o.geometry.drawRange.count; } });
      return [n, J.zones.queue.length + J.zones.loading.size + J.props.jobs.length].join();
    });
    await pag.waitForTimeout(250);
    iguales = red.n <= 0 && firma === antes && firma.endsWith(',0') ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate(() => {
    const J = window.__juego, R = J.renderer, E = J.env.update;
    window.__v = 5e6; J.env.setHour(15);
    J.env.update = function (cam) { E.call(this, cam, 1000, 0); }; // viento, nubes y agua en el mismo instante
    // Autos, gente, animales y trenes quedan fuera: dónde están depende de todo lo que pasó antes.
    const fuera = [J.vida?.group, J.vida?.flota?.group, J.npcs?.group, J.fauna?.group, J.speedfx?.group].filter(Boolean);
    for (const g of fuera) g.visible = false;
    for (let q = 0; q < 6; q++) J.frame();
    for (const g of fuera) g.visible = false;
    R.info.autoReset = false; R.info.reset(); R.render(J.scene, J.camera); const i = { ordenes: R.info.render.calls, tri: R.info.render.triangles }; R.info.autoReset = true;
    i.lista = []; J.scene.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isLine) { const g = o.geometry, n = g.isInstancedBufferGeometry ? g.instanceCount : (g.drawRange.count === Infinity ? g.attributes.position?.count : g.drawRange.count); let p = o, ruta = []; while (p.parent) { ruta.unshift(p.parent.children.indexOf(p)); p = p.parent; } i.lista.push(`${ruta.join('.')} ${o.material.type} ${Object.keys(o.material.uniforms || {}).slice(-3)} n=${n} ${o.frustumCulled ? '' : 'sin-recorte'}`); } });
    i.png = R.domElement.toDataURL('image/png'); J.env.update = E; window.__v += 1; return i;
  });
  fs.writeFileSync(path.join(b, nombre + '.png'), Buffer.from(r.png.split(',')[1], 'base64')); delete r.png;
  vistas[nombre] = r; console.log(nombre, r.ordenes, r.tri, antes);
  fs.writeFileSync(path.join(b, 'vistas.json'), JSON.stringify({ vistas, avisos: [...new Set(A.avisos)] }));
}
await A.cerrar();
