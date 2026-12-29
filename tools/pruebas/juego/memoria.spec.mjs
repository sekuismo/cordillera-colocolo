// Ir y volver cinco veces entre dos lugares: lo que se suelta, se suelta de verdad.
import { expect, test } from './comun.mjs';

test('la memoria no crece al ir y volver 5 veces', async ({ juego }) => {
  const { page } = juego;
  await juego.abre(); await juego.parte();
  const cdp = await page.context().newCDPSession(page);
  const mide = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage');
    return { ...(await page.evaluate(() => { const m = window.__juego.renderer.info.memory; return { geometrias: m.geometries, texturas: m.textures }; })), MB: Math.round((usedSize + backingStorageSize) / 1e6) };
  };
  const centro = await juego.xz(-33.4405, -70.65091), maipu = await juego.xz(-33.5103, -70.7573), vueltas = [];
  for (let i = 1; i <= 5; i++) {
    await juego.viaja(...maipu); await juego.viaja(...centro);
    vueltas.push(await mide());
  }
  console.log(vueltas.map((v, i) => `vuelta ${i + 1}: ${v.geometrias} geometrías, ${v.texturas} texturas, ${v.MB} MB`).join('\n'));
  for (const k of ['geometrias', 'texturas', 'MB']) expect.soft(vueltas[4][k], `${k}: ${vueltas.map((v) => v[k]).join(', ')}`).toBeLessThanOrEqual(vueltas[0][k] * 1.1);
});
