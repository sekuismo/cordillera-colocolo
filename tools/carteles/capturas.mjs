// Láminas antes y después en el juego real, con Chromium por software, a la altura de los ojos.
//   node tools/carteles/capturas.mjs sitios.json carpeta [--desde 0 --hasta 18]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [lista, salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : +r[i + 1]; };
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8')).slice(op('desde', 0), op('hasta', 99)), PUERTO = 8140 + op('desde', 0);
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /carteles/i.test(m.text())) avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=hi&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
const medidas = [];
for (const s of sitios) {
  const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), d = s.d || (s.t === 8 ? 22 : s.t === 6 || s.t === 5 ? Math.max(6, s.w * 2.4) : 7.5), lado = s.t <= 4 ? 1.6 : 0.8;
  const v = { x: s.x + nx * d + nz * lado, z: s.z + nz * d - nx * lado };
  await pag.evaluate(({ s, v }) => { const J = window.__juego; J.player.teleport(v.x, v.z, Math.atan2(s.x - v.x, s.z - v.z)); J.env.setHour(14); }, { s, v });
  let antes = '', iguales = 0;
  for (let i = 0; i < 100 && iguales < 5; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      let n = 0, c = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; c += o.geometry.attributes.position.count + (o.geometry.instanceCount || 0); } }); return n + '/' + c + '/' + J.carteles.cola.length + J.carteles.group.visible;
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const res = await pag.evaluate(({ s, v }) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    for (let k = 0; k < 30; k++) J.frame();
    const y = hf.height(v.x, v.z, true) + 1.65;
    c.position.set(v.x, y, v.z); c.fov = 55; c.updateProjectionMatrix();
    const alto = s.t === 8 ? 3.5 : s.t >= 5 ? s.y : 2.2;
    c.lookAt(s.x, hf.height(s.x, s.z, true) + alto, s.z); c.updateMatrixWorld();
    const pinta = () => {
      J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0);
      for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
      J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0); J.equip?.update(c);
      for (let k = 0; k < 40; k++) J.carteles.update(c);
      J.signs.update(2, v.x, v.z, c); for (let k = 0; k < 200 && J.signs.obra; k++) J.signs.update(0.1, v.x, v.z, c);
      J.cat.root && (J.cat.root.visible = false); J.vida && (J.vida.group.visible = false);
      J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c);
      const i = J.renderer.info.render; return { ordenes: i.calls, tris: i.triangles, png: J.renderer.domElement.toDataURL('image/jpeg', 0.82) };
    };
    pinta();
    J.carteles.group.visible = false;
    const g = J.carteles.group, u = J.carteles.update; J.carteles.update = () => {}; const sin = pinta(); J.carteles.update = u; g.visible = g.children[0].geometry.instanceCount > 0;
    const con = pinta();
    return { sin, con, planchas: J.carteles.stats.planchas, peor: J.carteles.stats.peor };
  }, { s, v });
  for (const k of ['sin', 'con']) fs.writeFileSync(`${salida}/${s.nombre}_${k === 'sin' ? 'antes' : 'despues'}.jpg`, Buffer.from(res[k].png.split(',')[1], 'base64'));
  const m = { nombre: s.nombre, ordenes: [res.sin.ordenes, res.con.ordenes], tris: [res.sin.tris, res.con.tris], planchas: res.planchas };
  medidas.push(m); console.log(JSON.stringify(m));
}
const ms = await pag.evaluate(() => { const t = [...window.__juego.carteles.stats.tiempos].sort((a, b) => a - b); return { n: t.length, p50: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], peor: t[t.length - 1] }; });
console.log('armado ms', JSON.stringify(ms));
fs.writeFileSync(`${salida}/medidas${op('desde', 0)}.json`, JSON.stringify({ medidas, ms, avisos: [...new Set(avisos)] }, null, 1));
console.log('avisos:', [...new Set(avisos)].slice(0, 8));
await nav.close(); servidor.close();
