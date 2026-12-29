// Vistas desde los cerros en el juego real, con Chromium por software.
//   node tools/miradores/capturas.mjs carpeta [--sitios a,b] [--az 0,90] [--mes 0.04] [--hora 15] [--q lo] [--url "&miradores=0"] [--fov 62] [--ancho 960]
//   [--vistas cumbre:70,135/lucia:180] [--quieto 1] (sin gente ni autos y con el reloj detenido, para comparar píxeles)
// Azimut: 0 = norte, creciendo hacia el este. Sale carpeta/<sitio>_<az>.png y carpeta/medidas.json.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [salida, ...r] = process.argv.slice(2), op = (k, d) => { const i = r.indexOf('--' + k); return i < 0 ? d : r[i + 1]; };
const todos = JSON.parse(fs.readFileSync(new URL('sitios.json', import.meta.url), 'utf8'));
const vistas = op('vistas') && op('vistas').split('/').map((v) => v.split(':'));
const sitios = vistas ? vistas.map(([id, a]) => ({ ...todos.find((s) => s.id === id), azs: a.split(',').map(Number) }))
  : op('sitios') ? op('sitios').split(',').map((id) => todos.find((s) => s.id === id)) : todos;
const quieto = !!op('quieto');
const azs = op('az', '0,90,180,270').split(',').map(Number), mes = +op('mes', 0.04), hora = +op('hora', 16), ANCHO = +op('ancho', 960), fov = +op('fov', 62), PUERTO = +op('puerto', 8140);
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: ANCHO, height: Math.round(ANCHO * 9 / 16) }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${op('q', 'lo')}&sw=0${op('url', '')}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 1000 });
await pag.evaluate(({ mes, hora, fov, quieto }) => {
  const J = window.__juego; window.__quieto = quieto;
  if (quieto) { const e = J.env.update.bind(J.env); J.env.update = (c) => e(c, 10, 0); J.vida.update = () => {}; J.npcs.update = () => {}; if (J.fauna) J.fauna.update = () => {}; } J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false;
  J.env.setYear(mes); J.env.setHour(hora);
  const sube = J.player.update.bind(J.player); window.__cam = null;
  J.player.update = (dt, now, input, io, cam) => { const v = window.__cam; if (!v) return sube(dt, now, input, io, cam); cam.position.set(...v.p); cam.lookAt(...v.a); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return true; };
}, { mes, hora, fov, quieto });

const medidas = {};
for (const s of sitios) {
  const t0 = Date.now();
  await pag.evaluate((s) => {
    const J = window.__juego; window.__cam = null; J.player.teleport(s.x, s.z, 0);
    window.__ver = (az) => {
      const y = Math.max(J.hf.height(s.x, s.z, true), J.player.deck(s.x, s.z) || -1e9) + s.alto, a = (az * Math.PI) / 180;
      window.__cam = { p: [s.x, y, s.z], a: [s.x + Math.sin(a) * 100, y - 9, s.z - Math.cos(a) * 100] };
    };
    window.__ver(0);
  }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 120 && (iguales < 4 || !/\/0\/0$/.test(antes)); i++) {
    const firma = await pag.evaluate((s) => {
      const J = window.__juego; window.__ver(0); J.scene.visible = false; for (let k = 0; k < 30; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } });
      return n + '/' + v + '/' + (J.zones ? J.zones.loading.size + J.zones.queue.length + J.zones.bins.size : 0) + '/' + J.props.jobs.length + '/' + (J.props.lejos?.cola.length || 0);
    }, s);
    await pag.waitForTimeout(350);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  for (const az of s.azs || (s.rumbo !== undefined && !op('az') ? [s.rumbo] : azs)) {
    const o = await pag.evaluate((az) => {
      const J = window.__juego, R = J.renderer; window.__ver(az);
      for (let k = 0; k < 3; k++) J.frame();
      if (window.__quieto) { for (const g of [J.vida.group, J.npcs.group, J.fauna?.group, J.speedfx.group, J.env.precip, J.cat.root]) if (g) g.visible = false; }
      R.info.autoReset = false; R.info.reset(); J.frame(); const i = { ordenes: R.info.render.calls, tris: R.info.render.triangles }; R.info.autoReset = true;
      return { png: R.domElement.toDataURL('image/png'), ...i };
    }, az);
    fs.writeFileSync(`${salida}/${s.id}_${az}.png`, Buffer.from(o.png.split(',')[1], 'base64'));
    if (op('tiempo')) { // ms por cuadro por software, con y sin miradores en la misma página: solo sirve para comparar
      const t = await pag.evaluate(() => {
        const J = window.__juego, gl = J.renderer.getContext(), M = J.miradores, u = J.env.uniforms, px = new Uint8Array(4), sube = M.update.bind(M), r = { con: [], sin: [] };
        const mide = () => { const a = performance.now(); J.frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
        for (let k = 0; k < 5; k++) for (const modo of ['con', 'sin']) {
          M.update = modo === 'con' ? sube : () => { u.uMirador.value = 0; u.uSmog.value.set(0, 0, 0, 0); };
          M.group.visible = modo === 'con'; mide(); r[modo].push(mide());
        }
        M.update = sube; M.group.visible = true;
        const med = (l) => l.sort((a, b) => a - b)[l.length >> 1]; return { con: med(r.con), sin: med(r.sin) };
      });
      console.log('tiempo', s.id, az, 'sin', t.sin.toFixed(0), 'con', t.con.toFixed(0), 'ms');
    }
    medidas[`${s.id}_${az}`] = { ordenes: o.ordenes, tris: o.tris };
  }
  console.log(s.id, antes, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  fs.writeFileSync(`${salida}/medidas_${sitios[0].id}.json`, JSON.stringify(medidas));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
