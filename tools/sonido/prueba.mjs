// El sonido dentro del juego real (Chromium por software, sin dibujar la escena): los 16 puntos, voces, tiempos,
// Ajustes, pausa y ?sonido=0.   node tools/sonido/prueba.mjs salida.json [--solo 1,4]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { PUNTOS } from './puntos.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const salida = process.argv[2] || 'prueba.json', i = process.argv.indexOf('--solo'), solo = i > 0 ? process.argv[i + 1].split(',').map(Number) : null;
const PUERTO = +process.env.PUERTO || 8141, servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

async function abre(extra) {
  const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' }), avisos = [], pedidos = [];
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if (m.type() === 'error' || /\[sonido\]|\[audio\]/.test(m.text())) avisos.push(m.text()); });
  pag.on('request', (r) => pedidos.push(r.url().replace(/^https?:\/\/[^/]+\//, '')));
  await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0&dia=3${extra}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 500 });
  const antes = pedidos.filter((u) => u.startsWith('src/sonido/'));
  await pag.evaluate(() => {
    const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false;
    // el juego corre sin dibujar la escena
    window.__anda = async (ms) => { const fin = Date.now() + ms; while (Date.now() < fin) { J.scene.visible = false; J.frame(); J.scene.visible = true; await new Promise((r) => setTimeout(r, 33)); } };
  });
  return { pag, avisos, pedidos, antes };
}

const R = { puntos: [], voces: 0 };
// el medidor va a la salida del sonido nuevo
async function prepara() {
  const q = await abre('');
  await q.pag.evaluate(() => window.__anda(4000));
  await q.pag.evaluate(() => {
    const J = window.__juego, A = J.ambiente, c = J.audio.ctx, n = c.createAnalyser(); n.fftSize = 16384; A.motor.sorda.connect(n); const d = new Float32Array(n.fftSize);
    window.__nivel = () => { n.getFloatTimeDomainData(d); let s = 0, p = 0; for (const v of d) { s += v * v; p = Math.max(p, Math.abs(v)); } return [Math.sqrt(s / d.length), p]; };
  });
  return q;
}
// los puntos se reparten en PAGINAS páginas a la vez, para terminar antes
const PAGINAS = +process.env.PAGINAS || 2, paginas = await Promise.all(Array.from({ length: PAGINAS }, prepara));
const { pag, pedidos, antes } = paginas[0], avisos = paginas.flatMap((q) => q.avisos);
R.pedidosAntesDeJugar = antes;

await Promise.all(paginas.map(async (q, j) => {
  for (const [k, P] of PUNTOS.entries()) {
    if (k % PAGINAS !== j || (solo && !solo.includes(k + 1))) continue;
  const r = await q.pag.evaluate(async (P) => {
    const J = window.__juego, A = J.ambiente;
    const yaw = ((180 - P.rumbo) * Math.PI) / 180;
    J.env.setHour(P.hora); J.player.teleport(P.x, P.z, yaw); J.player.camYaw = yaw;
    await window.__anda(1000);
    if (P.abajo) { J.player.y = J.player.camY = J.hf.height(J.player.x, J.player.z); J.player.onDeck = false; } // el viaje deja encima
    await window.__anda(8000);
    A.stats.ms.length = 0;
    let nivel = 0, pico = 0, voces = 0, activo = false;
    for (let i = 0; i < 12; i++) {
      if (P.camina) { J.input.keys.add('KeyW'); }
      await window.__anda(500);
      const [a, p] = window.__nivel(); nivel = Math.max(nivel, a); pico = Math.max(pico, p); voces = Math.max(voces, A.motor.suenan(J.audio.ctx.currentTime));
    }
    J.input.keys.clear();
    const E = A.mundo.E, peso = {}; for (const a in E.peso) if (E.peso[a] > 0.05) peso[a] = +E.peso[a].toFixed(2);
    const fuentes = ['iglesia', 'pileta', 'barrera', 'tren', 'aire', 'calle', 'via'].filter((f) => E[f].en);
    const autos = E.autos.filter((a) => a.en).length, q = P.espera;
    activo = q === 'autos' ? autos > 0 : q === 'eco' ? E.encierro > 0.5 : q in E.peso ? E.peso[q] > 0.25 : fuentes.includes(q);
    const ms = [...A.stats.ms].sort((a, b) => a - b);
    return {
      activo, peso, fuentes, autos, encierro: +E.encierro.toFixed(2), ciudad: +E.ciudad.toFixed(2), perros: E.perros.length, suelo: A.suelo(), pasos: A.stats.pasos,
      x: Math.round(J.player.x), z: Math.round(J.player.z), voces, rms: +nivel.toFixed(4), pico: +pico.toFixed(3),
      media: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(3), p99: +ms[Math.floor(ms.length * 0.99)].toFixed(2), cuadros: ms.length,
    };
  }, P);
  R.puntos.push({ n: k + 1, nombre: P.nombre, espera: P.espera, ...r });
  console.log(k + 1, P.nombre, JSON.stringify(r));
  }
}));
R.puntos.sort((a, b) => a.n - b.n);

// Ajustes y pausa
R.ajustes = await pag.evaluate(async () => {
  const J = window.__juego, a = J.audio, o = {};
  const espera = () => new Promise((r) => setTimeout(r, 700));
  a.setMuted(true); await espera(); o.silencioMaestro = a.master.gain.value; a.setMuted(false);
  const sfx = a.vol.sfx; a.setVolume({ sfx: 0 }); await espera(); o.efectosCero = a.ambVol.gain.value; a.setVolume({ sfx });
  J.ui.pausa.pausa(); await espera(); o.enPausa = a.ctx.state; J.ui.pausa.sigue(); await espera(); o.alSeguir = a.ctx.state;
  o.maximoVoces = J.ambiente.motor.maximo; o.negadas = J.ambiente.motor.negadas; o.sonidos = J.ambiente.motor.buffers.size; o.pasos = J.ambiente.stats.pasos;
  return o;
});
R.voces = R.ajustes.maximoVoces;
R.pedidosSonido = pedidos.filter((u) => u.startsWith('src/sonido/'));
R.avisos = avisos;
if (!solo) {
  await pag.close();
  const B = await abre('&sonido=0');
  await B.pag.evaluate(() => window.__anda(5000));
  R.sin = { pedidos: B.pedidos.filter((u) => u.startsWith('src/sonido/')), avisos: B.avisos, sinPasos: await B.pag.evaluate(() => !!window.__juego.audio.sinPasos) };
}
console.log(JSON.stringify({ ajustes: R.ajustes, avisos: R.avisos, antes: R.pedidosAntesDeJugar, sin: R.sin }));
fs.writeFileSync(salida, JSON.stringify(R, null, 1));
await nav.close(); servidor.close();
