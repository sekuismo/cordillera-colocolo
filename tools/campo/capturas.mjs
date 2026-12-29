// Láminas y medidas en el juego real, con Chromium por software.
//   node tools/campo/capturas.mjs sitios.json carpeta [--sin] [--lo]      (--sin: con ?campo=0)
// sitios.json: [{ nombre, x, z, tx, tz, alto, sube }]: desde (x, z) a la altura de los ojos (+sube) mirando (tx, tz) a `alto` m.
// Por sitio sale carpeta/<nombre>.png, y carpeta/medidas.json con órdenes, triángulos y ms de campo.update.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), SIN = resto.includes('--sin'), PUERTO = SIN ? 8141 : 8142, Q = resto.includes('--lo') ? 'lo' : 'hi';
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8'));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
pag.setDefaultTimeout(900000);
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /\[campo\]|Shader|WebGL/.test(m.text())) avisos.push(m.text().slice(0, 600)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${Q}&sw=0${SIN ? '&campo=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; for (const g of [J.vida?.group, J.npcs?.group]) g && (g.visible = false); J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.renderer.info.autoReset = false; });

// Para { auto: { d } } y un objetivo (tx, tz): busca desde dónde mirarlo sin nada tapando, ojalá desde la calle.
async function elige(s) {
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.tx + s.auto.d, s.tz, 0); J.env.setHour(15); }, s);
  for (let i = 0; i < 40; i++) { // espera las casas y lo nuestro
    const listo = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 3; k++) J.frame(); J.scene.visible = true; for (let k = 0; k < 30; k++) J.campo?.update(J.camera); return J.zones.loading.size + J.props.jobs.length; });
    await pag.waitForTimeout(250); if (i > 4 && !listo && pendientes <= 0) break;
  }
  Object.assign(s, await pag.evaluate((s) => {
    const J = window.__juego, hf = J.hf; let mejor = null;
    for (const fd of [1, 0.75, 1.35, 0.55]) for (let i = 0; i < 32; i++) {
      const a = (i / 32) * 6.2832, d = s.auto.d * fd, x = s.tx + Math.cos(a) * d, z = s.tz + Math.sin(a) * d, y0 = hf.height(x, z, true) + 1.7, y1 = hf.height(s.tx, s.tz, true) + (s.alto ?? 2);
      let tapa = 0;
      for (let t = 0; t < 1 - (s.auto.libre ?? 6) / d; t += 0.6 / d) {
        const px = x + (s.tx - x) * t, pz = z + (s.tz - z) * t, y = y0 + (y1 - y0) * t, g = hf.height(px, pz, true);
        if (g > y - 0.2) tapa += 3;
        const q = J.props.collide(px, pz, g + 1); if (Math.hypot(q[0] - px, q[1] - pz) > 0.05 && y < g + 5) tapa += t < 0.15 ? 4 : 1;
        const c = J.campo?.choca(px, pz, g + 1); if (c && Math.hypot(c[0] - px, c[1] - pz) > 0.05 && t < 0.5) tapa += t < 0.15 ? 4 : 1;
      }
      const k = J.props.streets.nearest(x, z, 24), puntos = tapa * 3 + (k && k.d < k.hw + 2 ? 0 : 6) + Math.abs(1 - fd) * 4;
      if (!mejor || puntos < mejor.puntos) mejor = { puntos, x, z };
    }
    return { x: mejor.x, z: mejor.z };
  }, s));
}

const medidas = [];
for (const s of sitios) {
  const t0 = Date.now();
  if (s.auto && s.x === undefined) await elige(s);
  if (s.aparta) { // dentro de un cementerio: corre la cámara a un punto sin nada encima y con la vista despejada
    await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, 0); }, s);
    for (let i = 0; i < 30; i++) { const n = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 3; k++) J.frame(); J.scene.visible = true; for (let k = 0; k < 40; k++) J.campo?.update(J.camera); return J.zones.loading.size + (J.campo ? J.campo.cola.length : 0); }); await pag.waitForTimeout(200); if (i > 4 && !n && pendientes <= 0) break; }
    Object.assign(s, await pag.evaluate((s) => {
      const J = window.__juego, L = Math.hypot(s.tx - s.x, s.tz - s.z), ux = (s.tx - s.x) / L, uz = (s.tz - s.z) / L;
      const libre = (x, z, r) => { const y = J.hf.height(x, z, true) + 0.5, h = J.props.collide(x, z, y); if (Math.hypot(h[0] - x, h[1] - z) > 0.02) return false; const c = J.campo ? J.campo.choca(x, z, y, r) : [x, z]; return Math.hypot(c[0] - x, c[1] - z) < 0.02; };
      for (let R = 0; R < 25; R += 1.5) for (let i = 0; i < 24; i++) {
        const x = s.x + Math.cos(i * 0.2618) * R, z = s.z + Math.sin(i * 0.2618) * R;
        let ok = libre(x, z, 2.5); for (let t = 2; t < 16 && ok; t += 0.7) ok = libre(x + ux * t, z + uz * t, 1);
        if (ok) return { x, z, tx: x + ux * 30, tz: z + uz * 30, aparta: false };
      }
      return { aparta: false };
    }, s));
  }
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, Math.atan2(s.tx - s.x, s.tz - s.z)); J.env.setHour(s.hora ?? 15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 90 && iguales < 3; i++) {
    const firma = await pag.evaluate((s) => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 3; k++) J.frame(); J.scene.visible = true;
      const c = J.camera; c.position.set(s.x, J.hf.height(s.x, s.z, true) + 1.7 + (s.sube || 0), s.z); c.lookAt(s.tx, J.hf.height(s.tx, s.tz, true) + (s.alto ?? 2), s.tz); c.updateMatrixWorld();
      for (let k = 0; k < 40; k++) { J.campo?.update(c); J.canchas?.update(c); J.servicentros?.update(c); J.props.update(c, 0); }
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.drawRange.count < Infinity ? o.geometry.drawRange.count : o.geometry.attributes.position.count; } });
      return n + '/' + v + '/' + (J.campo ? J.campo.cola.length + (J.campo.obra ? 1 : 0) : 0) + '/' + J.zones.loading.size + '/' + J.props.jobs.length;
    }, s);
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    const pon = () => { c.position.set(s.x, hf.height(s.x, s.z, true) + 1.7 + (s.sube || 0), s.z); c.lookAt(s.tx, hf.height(s.tx, s.tz, true) + (s.alto ?? 2), s.tz); c.updateMatrixWorld(); };
    pon();
    J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 4; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0); J.props.lejos?.update(c); J.campo?.update(c); J.canchas?.update(c); J.servicentros?.update(c); J.conjuntos?.update(c, J.env.elevation);
    J.cat.root && (J.cat.root.visible = false);
    J.renderer.info.reset();
    J.renderer.render(J.scene, c);
    const info = { ordenes: J.renderer.info.render.calls, tris: J.renderer.info.render.triangles, campo: J.campo ? { vertices: J.campo.cerca.tope, objetos: J.campo.hechos.size, peor: J.campo.stats.peor, sinLugar: J.campo.stats.sinLugar } : null };
    const png = J.renderer.domElement.toDataURL('image/png');
    if (J.campo) { // lo que cuesta solo lo nuevo: la misma imagen con su malla apagada
      J.campo.group.visible = false; J.renderer.info.reset(); J.renderer.render(J.scene, c);
      info.propias = { ordenes: info.ordenes - J.renderer.info.render.calls, tris: info.tris - J.renderer.info.render.triangles }; J.campo.group.visible = true;
    }
    return { info, png };
  }, s);
  fs.writeFileSync(`${salida}/${s.nombre}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  medidas.push({ nombre: s.nombre, ...r.info });
  console.log(s.nombre, JSON.stringify(r.info), ((Date.now() - t0) / 1000).toFixed(0) + ' s', antes);
  fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify({ medidas, avisos: [...new Set(avisos)].slice(0, 20) }, null, 1));
  fs.writeFileSync(lista, JSON.stringify(sitios));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 12));
await nav.close(); servidor.close();
