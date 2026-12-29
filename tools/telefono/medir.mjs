// Tiempo de JavaScript por cuadro caminando y corriendo, con el procesador frenado y el dibujo anulado.
//   node tools/telefono/medir.mjs salida.json [--raiz carpeta] [--lugares centro,maipu] [--seg 15] [--freno 4] [--perfil] [--basura]
// El dibujo por software no cuenta: las órdenes de dibujo de WebGL se reemplazan por nada (three.js hace todo lo demás igual).
import fs from 'node:fs';
import { REPO, LUGARES, abrir } from './comun.mjs';

const [salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const raiz = op('raiz', REPO), SEG = +op('seg', 15), FRENO = +op('freno', 4), PERFIL = r.includes('--perfil'), BASURA = r.includes('--basura');
const quiero = op('lugares')?.split(',');

const J0 = await abrir(raiz, { busqueda: op('busqueda', ''), dpr: +op('dpr', 1) }), { pag, red } = J0;
const cdp = await pag.context().newCDPSession(pag);
await pag.evaluate(() => {
  const J = window.__juego, gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) gl[n] = function () {};
  J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.env.setHour(15);
  const M = (window.__M = { t: [], graba: false, rumbo: 0 });
  M.corre = () => J.renderer.setAnimationLoop(() => {
    // Piloto: sigue la calle más cercana; sin calle (cerro) va derecho y gira de a poco.
    const p = J.player, c = J.props.streets.nearest(p.x, p.z, 25);
    if (c) { let a = Math.atan2(c.tx, c.tz); if (Math.cos(a - M.rumbo) < 0) a += Math.PI; M.rumbo = a; }
    else M.rumbo += 0.002;
    p.camYaw = M.rumbo;
    const t0 = performance.now(); J.frame(); if (M.graba) M.t.push(performance.now() - t0);
  });
  M.corre();
});

const quieto = async (maxS) => { // espera a que no quede nada por bajar ni armar
  let antes = '', iguales = 0;
  for (let i = 0; i < maxS * 2 && iguales < 6; i++) {
    await pag.waitForTimeout(500);
    const f = await pag.evaluate(() => { const J = window.__juego; let n = 0; J.scene.traverse((o) => { if (o.isMesh && o.visible) n++; }); return [n, J.zones.queue.length + J.zones.loading.size, J.props.jobs.length].join(); });
    iguales = red.n <= 0 && f === antes && f.endsWith(',0,0') ? iguales + 1 : 0; antes = f;
  }
};
const orden = (v) => [...v].sort((a, b) => a - b);
const res = { freno: FRENO, seg: SEG, lugares: {} };
for (const l of LUGARES) {
  if (quiero && !quiero.includes(l[0])) continue;
  const [x, z] = J0.donde(l);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await pag.evaluate(({ x, z }) => { const J = window.__juego; J.player.teleport(x, z, 0.3); window.__M.rumbo = 0.3; }, { x, z });
  await quieto(90);
  const sale = (res.lugares[l[0]] = {});
  for (const modo of ['camina', 'corre']) {
    await pag.keyboard.down('KeyW');
    if (modo === 'corre') await pag.keyboard.down('ShiftLeft');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
    await pag.waitForTimeout(3000);
    if (PERFIL) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    if (BASURA) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await pag.evaluate(() => { window.__M.t = []; window.__M.graba = true; });
    const t0 = Date.now();
    await pag.waitForTimeout(SEG * 1000);
    const t = await pag.evaluate(() => { window.__M.graba = false; return window.__M.t; });
    const seg = (Date.now() - t0) / 1000, o = orden(t), m = (sale[modo] = { cuadros: t.length, mediana: +o[o.length >> 1].toFixed(2), p95: +o[Math.floor(o.length * 0.95)].toFixed(2), media: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2) });
    if (PERFIL) m.perfil = (await cdp.send('Profiler.stop')).profile;
    if (BASURA) {
      const { profile } = await cdp.send('HeapProfiler.stopSampling');
      const por = {}; let total = 0;
      const baja = (n) => { const f = n.callFrame, k = `${f.url.split('/').pop()}:${f.functionName || '(anónima)'}:${f.lineNumber + 1}`; if (n.selfSize) { por[k] = (por[k] || 0) + n.selfSize; total += n.selfSize; } n.children.forEach(baja); };
      baja(profile.head);
      m.basura = { kBporSeg: Math.round(total / 1024 / seg), kBporCuadro: +(total / 1024 / t.length).toFixed(1), por: Object.fromEntries(Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v / 1024)])) };
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await pag.keyboard.up('KeyW'); await pag.keyboard.up('ShiftLeft');
    console.log(l[0], modo, m.cuadros, 'mediana', m.mediana, 'p95', m.p95, BASURA ? m.basura.kBporCuadro + ' kB/cuadro' : '');
    fs.writeFileSync(salida, JSON.stringify(res));
  }
}
res.avisos = J0.avisos.slice(0, 8);
fs.writeFileSync(salida, JSON.stringify(res));
console.log('avisos:', res.avisos);
await J0.cerrar();
