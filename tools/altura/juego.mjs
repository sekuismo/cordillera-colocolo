// Abre el juego en Chromium por software y deja funciones para pararse en un lugar, esperar y sacar la foto.
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

export async function abre({ puerto = 8140, q = 'hi', extra = '', ancho = 960, alto = 540 } = {}) {
  const servidor = await servir(puerto, 'HEAD');
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const avisos = [];
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error' || /altura|shader|WebGL/i.test(m.text())) avisos.push(m.text().slice(0, 600) + ' ' + (m.location().url || '').slice(0, 120)); });
  let pendientes = 0;
  pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
  await pag.goto(`http://localhost:${puerto}/?q=${q}&sw=0${extra}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
  await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

  // Lleva al jugador y corre cuadros (sin dibujar) hasta que no queda nada por llegar ni por armar.
  async function ve(x, z, rumbo = 0, hora = 15, vueltas = 600) {
    await pag.evaluate(({ x, z, rumbo, hora }) => { const J = window.__juego; J.player.teleport(x, z, Math.PI - (rumbo * Math.PI) / 180); J.env.setHour(hora); }, { x, z, rumbo, hora });
    let antes = '', iguales = 0, firma = '';
    for (let i = 0; i < vueltas && iguales < 5; i++) {
      firma = await pag.evaluate(() => {
        const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
        let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position && o.parent?.name !== 'altura') { n++; v += o.geometry.attributes.position.count; } });
        return n + '/' + v + '/' + (J.props.zoneVersion || 0) + '/' + (J.props.jobs?.length || 0);
      });
      await pag.waitForTimeout(250);
      iguales = pendientes <= 0 && firma === antes && firma.endsWith('/0') ? iguales + 1 : 0; antes = firma;
    }
    return firma;
  }
  // Pone la cámara a mano, termina de armar lo que depende de ella y dibuja. Devuelve { png, antes, medidas }.
  async function foto(desde, hacia, { fov = 60, conAntes = false } = {}) {
    return pag.evaluate(async ({ desde, hacia, fov, conAntes }) => {
      const J = window.__juego, c = J.camera, A = J.altura;
      const pon = () => { c.fov = fov; c.updateProjectionMatrix(); c.position.set(...desde); c.lookAt(...hacia); c.updateMatrixWorld(); };
      pon();
      const arma = () => {
        J.city.update(c, J.env.elevation); J.conjuntos?.update(c, J.env.elevation); J.env.update(c, 10, 0); J.urban?.update(c, J.env.elevation);
        for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
        J.terrain.update(c); J.roadside.update(c); J.infra?.update(c); J.props.update(c, 0);
      };
      arma();
      if (A) { A.x = 1e9; for (let i = 0; i < 4000; i++) { A.update(c, J.env); if (i > 3 && !A.pendiente) break; } }
      arma();
      if (J.cat.group) J.cat.group.visible = false;
      if (J.vida) J.vida.group.visible = false;
      const una = () => { J.renderer.info.reset(); J.renderer.render(J.scene, c); return { png: J.renderer.domElement.toDataURL('image/png'), calls: J.renderer.info.render.calls, tris: J.renderer.info.render.triangles }; };
      let antes = null;
      if (conAntes && A) { const v = A.group.visible; A.group.visible = false; antes = una(); A.group.visible = v; }
      const d = una();
      return { png: d.png, antes: antes?.png, medidas: { calls: d.calls, tris: d.tris, callsAntes: antes?.calls, trisAntes: antes?.tris, altura: A ? { cerca: A.cercaP.tris, lejos: A.lejosP.tris, libresC: A.cercaP.libres.length, libresL: A.lejosP.libres.length, edificios: A.stats.edificios, peor: A.stats.peor, enEscena: !!A.group.parent } : null } };
    }, { desde, hacia, fov, conAntes });
  }
  const cierra = async () => { await nav.close(); servidor.close(); };
  return { pag, ve, foto, avisos, cierra };
}
