// Vistas del juego real a la altura de los ojos, con Chromium por software.
//   node tools/rieles/vistas.mjs sitios.json carpeta [--sin] [--solo nombre,nombre] [--q lo|hi]
// sitios.json: [{ n, x, z, mira (grados: 0 norte, 90 este), alto (m sobre el piso, 1,7), inclina (grados hacia abajo), hora }]
// Deja carpeta/<n>.jpg y carpeta/medidas.json (órdenes, triángulos y consola).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...r] = process.argv.slice(2), op = (n) => { const i = r.indexOf('--' + n); return i < 0 ? null : r[i + 1]; };
const SIN = r.includes('--sin'), solo = op('solo'), q = op('q') || 'lo', PUERTO = +(op('puerto') || (SIN ? 8141 : 8142));
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8')).filter((s) => !solo || solo.split(',').some((p) => s.n.startsWith(p)));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /rieles|aero|THREE|shader/i.test(m.text()))) avisos.push(m.text().slice(0, 600)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${q}&sw=0${SIN ? '&rieles=0&aeropuerto=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

const medidas = {};
for (const s of sitios) {
  const t0 = Date.now();
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, Math.PI - (s.mira * Math.PI) / 180); J.env.setHour(s.hora ?? 15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 90 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 12; k++) J.frame(); J.scene.visible = true;
      let v = 0; J.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.attributes.position) v += o.geometry.drawRange.count < 1e12 ? o.geometry.drawRange.count : o.geometry.attributes.position.count; });
      const ocupado = [J.rieles, J.aeropuerto].some((m) => m && m.obra && (m.obra.obra || m.obra.sucio));
      return v + '/' + J.props.jobs.length + '/' + J.zones.loading.size + '/' + (ocupado ? Math.random() : 0);
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const res = await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    const piso = Math.max(hf.height(s.x, s.z, true), J.rieles ? J.rieles.piso(s.x, s.z) : -1e9, J.aeropuerto ? J.aeropuerto.piso(s.x, s.z) : -1e9);
    const a = (s.mira * Math.PI) / 180, y = piso + (s.alto ?? 1.7);
    c.position.set(s.x, y, s.z); c.lookAt(s.x + Math.sin(a) * 100, y - Math.tan(((s.inclina ?? 4) * Math.PI) / 180) * 100, s.z - Math.cos(a) * 100); c.updateMatrixWorld();
    for (let k = 0; k < 400; k++) {
      J.props.update(c, 0);
      for (const m of [J.rieles, J.aeropuerto]) if (m) m.update(c, 0.001);
      J.servicentros?.update(c); J.canchas?.update(c);
      if (k > 60 && ![J.rieles, J.aeropuerto].some((m) => m && m.obra.obra)) break;
    }
    J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0); J.urban?.update(c, J.env.elevation);
    for (let k = 0; k < 4; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.defensas?.update(c);
    for (const m of [J.rieles, J.aeropuerto]) if (m) m.update(c, 0.001);
    if (s.baja && J.rieles?.trenes) { // adelanta el reloj de los trenes hasta que uno venga por el cruce más cercano
      const R = J.rieles, T = R.trenes; let ok = false;
      for (let i = 0; i < 900 && !ok; i++) {
        T.t += 4; T.lista = null; R.turno = 0; R.update(c, 0.001);
        ok = R.cerca.some((q) => q.baja && Math.hypot(q.x - s.x, q.z - s.z) < 45);
      }
      for (let i = 0; i < (s.espera ?? 7); i++) { R.turno = 0; R.update(c, 1); }
      for (let i = 0; i < 300; i++) { R.update(c, 0.0001); if (!R.obra.obra && !R.obra.sucio) break; }
      R.update(c, 0.0001);
    }
    if (s.vuelo !== undefined && J.aeropuerto?.datos) { // fija el segundo del ciclo del avión que se mueve
      const P = J.aeropuerto; P.t0 = 225 * 240; P.t = s.vuelo;
      for (let i = 0; i < 300; i++) { P.update(c, 0); if (!P.obra.obra && !P.obra.sucio) break; }
      P.update(c, 0);
    }
    J.cat.root.visible = false;
    J.renderer.info.autoReset = false; J.renderer.info.reset();
    J.renderer.render(J.scene, c);
    const inf = { calls: J.renderer.info.render.calls, tris: J.renderer.info.render.triangles };
    for (const [k, m] of [['mas_rieles', J.rieles], ['mas_aero', J.aeropuerto]]) if (m) { // cuántas órdenes agrega cada parte en esta vista
      m.group.visible = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); inf[k] = [inf.calls - J.renderer.info.render.calls, inf.tris - J.renderer.info.render.triangles]; m.group.visible = true;
    }
    J.renderer.render(J.scene, c);
    J.renderer.info.autoReset = true;
    for (const [k, m] of [['rieles', J.rieles], ['aero', J.aeropuerto]]) if (m) inf[k] = { s: Math.round(m.obra.stats.s), c: Math.round(m.obra.stats.c), peor: +m.obra.stats.peor.toFixed(1) };
    inf.img = J.renderer.domElement.toDataURL('image/jpeg', 0.8);
    return inf;
  }, s);
  fs.writeFileSync(`${salida}/${s.n}.jpg`, Buffer.from(res.img.split(',')[1], 'base64'));
  delete res.img; medidas[s.n] = res;
  console.log(s.n, JSON.stringify(res), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
medidas.consola = [...new Set(avisos)];
fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify(medidas, null, 1));
console.log('consola:', medidas.consola.slice(0, 10));
await nav.close(); servidor.close();
