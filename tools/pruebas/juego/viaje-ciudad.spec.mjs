import { test } from './comun.mjs';
import { viajaA } from './viaje.mjs';

test('viaja a cinco puntos de la ciudad y queda firme y libre', async ({ juego }, info) => {
  await juego.abre(); await juego.parte();
  for (const [nombre, lat, lon] of [['centro', -33.4405, -70.65091], ['Maipu', -33.5103, -70.7573], ['Puente Alto', -33.6095, -70.5757], ['La Florida', -33.5195, -70.5995], ['San Jose de Maipo', -33.64038, -70.3529]]) {
    await test.step(nombre, async () => viajaA(juego, info, nombre, ...(await juego.xz(lat, lon))));
  }
});
