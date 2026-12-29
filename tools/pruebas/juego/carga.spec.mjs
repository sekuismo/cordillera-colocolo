// El juego carga, parte y dibuja.
import { expect, test } from './comun.mjs';

test('carga y parte', async ({ juego }) => {
  const { page } = juego;
  await juego.abre();
  await expect(page.locator('#intro')).toHaveClass(/ready/);
  await juego.parte();
  await expect(page.locator('#menu')).toBeVisible();
  await juego.asentado();
  const d = await page.evaluate(() => { const j = window.__juego; return { ordenes: j.renderer.info.render.calls, triangulos: j.renderer.info.render.triangles, zonas: j.zones.bins.size, casas: [...j.props.real[5].values()].reduce((s, v) => s + v.length / 5, 0) }; });
  expect(d.ordenes).toBeGreaterThan(20);
  expect(d.triangulos).toBeGreaterThan(50_000);
  expect(d.zonas).toBeGreaterThan(0);
  expect(d.casas).toBeGreaterThan(1000);
  const e = await juego.estado();
  expect(e.enElSuelo).toBe(true);
  expect(Math.abs(e.y - e.suelo)).toBeLessThan(0.3);
  await juego.foto('partida');
});
