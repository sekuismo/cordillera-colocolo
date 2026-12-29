// El juego en Chromium por software, con la cámara puesta a mano (la usan capturas.mjs y mide.mjs).
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

export async function abre(puerto, { q = 'hi', extra = '', ancho = 960, alto = 540 } = {}) {
  const servidor = await servir(puerto, 'HEAD');
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const avisos = [], p = { n: 0 };
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if ((m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) || /\[ferias\]/.test(m.text())) avisos.push(m.text() + ' ' + (m.location()?.url || '')); });
  pag.on('request', () => p.n++); pag.on('requestfinished', () => p.n--); pag.on('requestfailed', () => p.n--);
  await pag.goto(`http://localhost:${puerto}/?q=${q}&sw=0${extra}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
  await pag.evaluate(() => {
    const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.env.setYear(0.02);
    const c = J.camera, real = J.player.update.bind(J.player);
    J.vista = null;
    J.player.update = (dt, t, input, io, cam) => {
      const v = J.vista; if (!v) return real(dt, t, input, io, cam);
      cam.position.set(v[0], v[1], v[2]); cam.lookAt(v[3], v[4], v[5]); cam.updateMatrixWorld(); J.player.camYaw = Math.atan2(v[3] - v[0], v[5] - v[2]); return true;
    };
    J.cuadro = () => { J.frame(); c.updateMatrixWorld(); };
  });
  // Ir a un punto, poner la cámara y esperar a que todo termine de armarse.
  const va = async ({ pies, ojo, mira, hora = 11.5, dia }) => {
    await pag.evaluate(({ pies, ojo, mira, hora, dia }) => {
      const J = window.__juego, hf = J.hf;
      J.player.teleport(pies[0], pies[1], Math.atan2(mira[0] - ojo[0], mira[2] - ojo[2])); J.env.setHour(hora);
      if (J.ferias && dia !== undefined) { J.ferias.dia = dia; J.ferias.cambio = true; }
      const y = (p) => hf.height(p[0], p[2], true) + p[1];
      J.vista = [ojo[0], y(ojo), ojo[2], mira[0], y(mira), mira[2]];
    }, { pies, ojo, mira, hora, dia });
    for (let vuelta = 0; vuelta < 2; vuelta++) {
    if (vuelta) await pag.evaluate(() => { const V = window.__juego.vida; V.gente.length = 0; V.cuadros.clear(); V.ult = null; V.obra = null; V.quieto = ''; V.ax = NaN; }); // la gente, como al llegar de golpe
    let antes = '', iguales = 0;
    for (let i = 0; i < 80 && iguales < 5; i++) {
      const firma = await pag.evaluate(() => {
        const J = window.__juego, hf = J.hf, v = J.vista; J.scene.visible = false; for (let k = 0; k < 6; k++) J.cuadro(); J.scene.visible = true;
        let n = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) n += o.geometry.attributes.position.count; });
        return n + '/' + (J.ferias ? J.ferias.stats.tris + ':' + J.ferias.cola.length : '') + '/' + Math.round(hf.height(v[0], v[2], true) * 10);
      });
      await pag.waitForTimeout(250);
      iguales = p.n <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
    }
    }
    await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 90; k++) J.cuadro(); J.scene.visible = true; });
    // el relieve ya está tallado: la altura de la cámara se vuelve a tomar
    await pag.evaluate(({ ojo, mira }) => { const J = window.__juego, y = (p) => J.hf.height(p[0], p[2], true) + p[1]; J.vista[1] = y(ojo); J.vista[4] = y(mira); }, { ojo, mira });
  };
  const foto = async (archivo) => {
    const d = await pag.evaluate((jpg) => { const J = window.__juego; J.cuadro(); J.cuadro(); return J.renderer.domElement.toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.82); }, /\.jpg$/.test(archivo));
    (await import('node:fs')).writeFileSync(archivo, Buffer.from(d.split(',')[1], 'base64'));
  };
  return { pag, va, foto, avisos, cierra: async () => { await nav.close(); servidor.close(); } };
}
