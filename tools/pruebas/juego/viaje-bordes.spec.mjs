import { expect, test } from './comun.mjs';
import { viajaA } from './viaje.mjs';

test('viaja a la cordillera y a los cuatro bordes y queda firme y libre', async ({ juego }, info) => {
  const { page } = juego;
  await juego.abre(); await juego.parte();
  // Los bordes: se pide un punto de más afuera y el juego tiene que dejarlo en el límite.
  const L = await page.evaluate(() => { const p = window.__juego.player; return { max: p.max, pon: p.poniente }; });
  expect(L.pon, 'la capa del poniente cargó').toBeTruthy();
  const cordillera = await juego.xz(-33.35, -70.3);
  for (const [nombre, x, z] of [['cordillera', ...cordillera], ['borde norte', 40000, 0], ['borde sur', 40000, 1e6], ['borde oriente', 1e6, 47000], ['borde poniente', L.pon.x0, (L.pon.z0 + L.pon.z1) / 2]]) {
    await test.step(nombre, async () => {
      await viajaA(juego, info, nombre, x, z);
      const e = await juego.estado();
      expect.soft(e.x >= L.pon.x0 - 1 && e.x <= L.max.x + 1 && e.z >= 1699 && e.z <= L.max.z + 1, `${nombre}: dentro del borde (${e.x.toFixed(0)}, ${e.z.toFixed(0)})`).toBe(true);
    });
  }
});
