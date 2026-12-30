// Memoria de JavaScript tras 5 minutos caminando y corriendo desde Ñuñoa (se junta la basura antes de cada lectura).
//   node tools/telefono/memoria.mjs <carpeta del juego> [minutos]
import path from 'node:path';
import { LUGARES, abrir } from './comun.mjs';
const [raiz, min = 5] = process.argv.slice(2);
const A = await abrir(path.resolve(raiz), { dpr: 1 }), { pag } = A, cdp = await pag.context().newCDPSession(pag);
await pag.evaluate(() => {
  const J = window.__juego, gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) gl[n] = function () {};
  J.start(); J.ui.closeCard?.();
  let rumbo = 0.3;
  J.renderer.setAnimationLoop(() => {
    const p = J.player, c = J.props.streets.nearest(p.x, p.z, 25);
    if (c) { let a = Math.atan2(c.tx, c.tz); if (Math.cos(a - rumbo) < 0) a += Math.PI; rumbo = a; } else rumbo += 0.002;
    p.camYaw = rumbo; J.frame();
  });
});
const [x, z] = A.donde(LUGARES[1]);
await pag.evaluate(({ x, z }) => window.__juego.player.teleport(x, z, 0.3), { x, z });
await pag.waitForTimeout(30000);
const lee = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return +((h.usedSize + (h.backingStorageSize || 0)) / 1048576).toFixed(1); };
const serie = [await lee()];
await pag.keyboard.down('KeyW');
for (let m = 1; m <= +min; m++) {
  if (m % 2 === 0) await pag.keyboard.down('ShiftLeft'); else await pag.keyboard.up('ShiftLeft');
  await pag.waitForTimeout(60000); serie.push(await lee());
}
console.log('MB por minuto', serie.join(' '), '| crece', (serie.at(-1) - serie[0]).toFixed(1));
await A.cerrar();
