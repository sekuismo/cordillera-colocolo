// Modo historia: se entra desde el menú, la primera misión se puede terminar y perder, y al salir el modo libre queda como estaba.
// Los tramos largos se acortan moviendo al personaje; sin dibujar, para que por software el mundo avance a paso normal.
import { expect, test } from './comun.mjs';

test('juega la primera misión, pierde, reintenta y vuelve al modo libre', async ({ juego }) => {
  const { page } = juego;
  await juego.abre();
  await page.evaluate(() => { const j = window.__juego; j.renderer.render = () => {}; j.speedfx.post = () => {}; j.sat?.setEnabled(false); });
  const libre = () => page.evaluate(() => { const { player: p, env, labels } = window.__juego; return [p.animal.id, p.level, p.free, p.tope, env.hour, env.auto, Math.round(p.x), Math.round(p.z), { ...labels.enabled }]; });
  const espera = (f, n) => expect.poll(() => page.evaluate(f), { timeout: 90_000, message: n }).toBeTruthy();
  const va = (k) => page.evaluate((k) => { const h = window.__juego.historia; h.pon(h.datos[k], h.player.heading); }, k);
  const calla = () => page.evaluate(() => { const h = window.__juego.historia; while (h.lineas) h.pasaDialogo(); });
  const habla = () => window.__juego.historia?.lineas, accion = () => window.__juego.historia.llamada && !document.querySelector('#h-accion').hidden;
  const antes = await libre();

  await page.locator('#historia').click();
  await espera(habla, 'parte la escena inicial'); await espera(() => window.__juego.historia.chelo?.listo && window.__juego.historia.yo.propio, 'llega el cuerpo de Juan Chelo'); await calla();
  await espera(accion, 'la bici'); await page.locator('#h-accion').click();
  const pedalea = () => window.__juego.historia.montado && window.__juego.historia.queda > 100; // se sube y parte el reloj en el cuadro siguiente al clic
  await espera(pedalea, 'parte el reloj');
  await test.step('sin tiempo se pierde y se reintenta', async () => {
    await page.evaluate(() => { window.__juego.historia.queda = 0.2; });
    await expect(page.locator('#h-fin')).toBeVisible(); await page.locator('#h-fin [data-h="otra"]').click(); await expect(page.locator('#h-fin')).toBeHidden();
  });
  await espera(accion, 'la bici otra vez'); await page.locator('#h-accion').click();
  await espera(pedalea, 'parte el reloj otra vez');
  await page.keyboard.press('KeyT'); expect(await page.evaluate(() => window.__juego.player.animal.id), 'en la historia no se cambia de animal').toBe('enbici');
  await va('tranza'); await espera(habla, 'el encargo'); await calla();
  await va('casa'); await espera(accion, 'dejar la bici'); await page.locator('#h-accion').click();
  await va('sube'); await espera(() => !!window.__juego.historia.bus, 'viene la micro'); await calla();
  await espera(accion, 'subirse a la micro'); await page.locator('#h-accion').click();
  await page.locator('#h-salta').click(); await espera(() => window.__juego.historia.fueViaje && !window.__juego.historia.viaje, 'llega la micro');
  await va('colegio'); await espera(() => window.__juego.historia.quieto && window.__juego.historia.lineas, 'la entrada del colegio'); await espera(() => { const { historia: h, vida } = window.__juego; return h.cuerpos?.get('josefina')?.listo && vida.elenco.find((g) => g.id === 'josefina')?.propio; }, 'llega el cuerpo de Josefina'); await calla();
  await expect(page.locator('#h-fin h2')).toHaveText('Misión cumplida');
  await page.locator('#h-fin [data-h="menu"]').click();
  await expect(page.locator('#start')).toBeVisible();
  expect(await libre(), 'el modo libre queda como estaba').toEqual(antes);
  expect(await page.evaluate(() => [window.__juego.vida.elenco.length, window.__juego.vida.autos.propios.length, document.body.classList.contains('historia')])).toEqual([0, 0, false]);
});
