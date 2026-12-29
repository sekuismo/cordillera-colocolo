// Capturas y cuentas en el juego real (Chromium por software), a la altura de los ojos.
//   python3 tools/serve.py 8123 &   node tools/hitos/juego.mjs salida [--sin] [--solo id,id]     (--sin: con ?hitos=0)
// Por punto: la imagen, las órdenes de dibujo, los triángulos y lo que cuesta armar (cuentas.json).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [salida, ...r] = process.argv.slice(2), SIN = r.includes('--sin'), solo = r.includes('--solo') ? r[r.indexOf('--solo') + 1].split(',') : null;
const PUNTOS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'puntos.json')));
fs.mkdirSync(salida, { recursive: true });
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
const avisos = []; let pendientes = 0;
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /\[hitos\]/.test(m.text())) avisos.push(m.text().slice(0, 400)); });
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${process.env.PUERTO || 8123}/?q=lo&sw=0${SIN ? '&hitos=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
const cuentas = {};
for (const s of PUNTOS) {
  if (solo && !solo.includes(s.id)) continue;
  const a = (s.hacia * Math.PI) / 180, ux = Math.sin(a), uz = -Math.cos(a);
  await pag.evaluate(([s, ux, uz]) => { const J = window.__juego; J.player.teleport(s.x, s.z, Math.atan2(ux, uz)); J.env.setHour(s.hora || 15); }, [s, ux, uz]);
  let antes = '', iguales = 0;
  for (let i = 0; i < 90 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 8; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.drawRange.count === Infinity ? o.geometry.attributes.position.count : o.geometry.drawRange.count; } }); return n + '/' + v;
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const res = await pag.evaluate(([s, ux, uz]) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    for (let k = 0; k < 2; k++) J.frame();
    const y = hf.height(s.x, s.z, true) + (s.alto || 1.7);
    c.position.set(s.x, y, s.z); c.lookAt(s.x + ux * 100, y + (s.sube || 0), s.z + uz * 100); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0); J.urban?.update(c, J.env.elevation);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.props.update(c, 0);
    if (J.cat?.group) J.cat.group.visible = false; if (J.cat?.root) J.cat.root.visible = false;
    if (J.vida) J.vida.group.visible = false;
    J.renderer.info.reset(); J.renderer.render(J.scene, c);
    const E = J.emblemas;
    const png = J.renderer.domElement.toDataURL('image/jpeg', 0.82), ordenes = J.renderer.info.render.calls, triangulos = J.renderer.info.render.triangles;
    // lo que suma hitos.js en esta misma vista: se dibuja otra vez sin sus dos mallas
    let suma = null;
    if (E) { E.group.visible = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); suma = [ordenes - J.renderer.info.render.calls, triangulos - J.renderer.info.render.triangles]; E.group.visible = true; }
    return { png, ordenes, triangulos, suma, hitos: E ? { ...E.stats } : null };
  }, [s, ux, uz]);
  fs.writeFileSync(`${salida}/${s.id}.jpg`, Buffer.from(res.png.split(',')[1], 'base64'));
  delete res.png; cuentas[s.id] = res;
  console.log(s.id, JSON.stringify(res));
}
if (!SIN) console.log('nombres y choques:', JSON.stringify(await pag.evaluate(() => {
  const J = window.__juego, E = J.emblemas, nombres = J.labels.items.filter((i) => E.lugares.some((l) => l.ficha && l.ficha.n === i.name)).length;
  // un punto dentro de un muro cercano tiene que salir empujado por la cadena de choques del jugador
  const l = E.lugares.find((q) => q.obra && q.obra.solidos.some((s) => s.p)); if (!l) return { nombres };
  const s = l.obra.solidos.find((q) => q.p), p = s.p, cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length, x = l.x0 + cx, z = l.z0 + cz, c = J.player.collide(x, z, l.obra.cota);
  return { nombres, lugar: l.id, empujado: +Math.hypot(c[0] - x, c[1] - z).toFixed(2) };
})));
fs.writeFileSync(`${salida}/cuentas.json`, JSON.stringify({ cuentas, avisos: [...new Set(avisos)] }, null, 1));
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close();
