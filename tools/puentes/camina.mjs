// Prueba en el juego real: el animal sube caminando por un paso sobre nivel y lo cruza, con player.update y todos los choques.
//   node tools/puentes/camina.mjs sitios.jsonl        (usa el índice `i` de cada puente; Chromium por software)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const sitios = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const servidor = await servir(8133, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 480, height: 270 }, serviceWorkers: 'block' });
pag.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
await pag.goto('http://localhost:8133/?q=lo&sw=0' + (process.argv.includes('--sin') ? '&puentes=0' : ''));
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.scene.visible = false; J.vida.choca = (x, z) => [x, z]; /* el tráfico no se mueve en la prueba: fuera */ });
for (const s of sitios) {
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, 0); }, s);
  for (let i = 0; i < 12; i++) { await pag.evaluate(() => { for (let k = 0; k < 4; k++) window.__juego.frame(); }); await pag.waitForTimeout(250); }
  for (const vuelta of [false, true]) {
    const r = await pag.evaluate(({ s, vuelta }) => {
      const J = window.__juego, P = J.player, perfil = J.infra._profile(J.infra.bridges[s.i]), st = vuelta ? perfil.slice().reverse() : perfil, a = st[0];
      const aire = a.y - J.hf.height(a.x, a.z); // parte en el aire: la punta sigue en otro puente
      P.teleport(a.x, a.z, 0); P.y = aire > 1 ? a.y : J.hf.height(a.x, a.z); P.onDeck = aire > 1;
      const input = { move: { x: 0, y: 1 }, boost: false, lastLook: -10, pointers: new Map(), jumpHeld: false, descend: false }, io = { lookX: 0, lookY: 0, zoom: 0, jump: false };
      let k = 1, alto = 0, salto = 0, t = 0;
      for (let n = 0; n < 20000 && k < st.length; n++) {
        const q = st[k], dx = q.x - P.x, dz = q.z - P.z;
        if (Math.hypot(dx, dz) < 0.8) { k++; continue; }
        P.camYaw = Math.atan2(dx, dz); const y0 = P.y; t += 1 / 60;
        P.update(1 / 60, t, input, io, J.camera);
        salto = Math.max(salto, Math.abs(P.y - y0)); alto = Math.max(alto, P.y - J.hf.height(P.x, P.z));
      }
      const fin = st[st.length - 1];
      let traba;
      if (k < st.length) { // quién no deja pasar: se pregunta a cada uno en el paso siguiente
        const q = st[k], d = Math.hypot(q.x - P.x, q.z - P.z) || 1, x = P.x + ((q.x - P.x) / d) * 0.4, z = P.z + ((q.z - P.z) / d) * 0.4, mueve = (r) => r && Math.hypot(r[0] - x, r[1] - z) > 0.02;
        const h = J.infra.choque(x, z, P.y, P.x, P.z), por = [h && 'puente', mueve(J.props.collide(x, z)) && 'casas o árboles', mueve(J.vida.choca(x, z, P.y, 0.2)) && 'gente o autos', mueve(J.hitos?.choca(x, z, P.y)) && 'hitos', J.paisaje?.choque(x, z, P.y) && 'metro', mueve(J.props.chocaCierro(x, z, P.y)) && 'cierro'].filter(Boolean);
        const c = P.collide(x, z, P.y), dk = [0.4, 1.5, 3].map((m) => { const X = P.x + ((q.x - P.x) / d) * m, Z = P.z + ((q.z - P.z) / d) * m; return [+P.deck(X, Z).toFixed(1), +J.hf.height(X, Z).toFixed(1)]; });
        traba = { x: +P.x.toFixed(1), z: +P.z.toFixed(1), y: +P.y.toFixed(1), eje: +q.y.toFixed(1), por, todo: +Math.hypot(c[0] - x, c[1] - z).toFixed(2), piso: dk, onDeck: P.onDeck, v: +P.speed.toFixed(1) };
      }
      return { traba, llego: k >= st.length, parte_en_el_aire_m: +Math.max(0, aire).toFixed(1), avance: `${k}/${st.length}`, falta_m: +Math.hypot(fin.x - P.x, fin.z - P.z).toFixed(1), alto_max: +alto.toFixed(1), salto_max: +salto.toFixed(2) };
    }, { s, vuelta });
    console.log(s.nombre, vuelta ? 'vuelta' : 'ida   ', JSON.stringify(r));
  }
}
await nav.close(); servidor.close();
