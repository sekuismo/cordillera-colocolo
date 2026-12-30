// Modo historia: se entra desde el menú, se pierde y se reintenta, y al salir el modo libre queda como estaba. Después, cada misión de punta a cabo.
// Los tramos largos se acortan moviendo al personaje; sin dibujar, para que por software el mundo avance a paso normal.
import { expect, test } from './comun.mjs';

test('juega la primera mañana, pierde, reintenta y vuelve al modo libre', async ({ juego }) => {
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
  await espera(() => window.__juego.historia.parte === 1, 'sigue la cita');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cordillera:historia:v1')).va), 'queda anotado hasta dónde llegó').toEqual(['m1', 1]);
  await page.evaluate(() => window.__juego.ui.alMenu());
  await expect(page.locator('#start')).toBeVisible();
  expect(await libre(), 'el modo libre queda como estaba').toEqual(antes);
  expect(await page.evaluate(() => [window.__juego.vida.elenco.length, window.__juego.vida.autos.propios.length, document.body.classList.contains('historia')])).toEqual([0, 0, false]);
});

// Cada misión entera: se salta el camino (aparece en la meta), pero pasan todas las escenas, acciones, viajes y cortes.
const FIN = { m1: 'Misión cumplida', m2: 'Misión cumplida', m3: 'Misión cumplida', m4: 'Juan Chelo arrancó' };
for (const m of Object.keys(FIN)) test(`la misión ${m[1]} se puede terminar`, async ({ juego }) => {
  test.setTimeout(420_000); const { page } = juego;
  await page.addInitScript((m) => { if (!localStorage.getItem('cordillera:historia:v1')) localStorage.setItem('cordillera:historia:v1', JSON.stringify({ hechas: ['m1', 'm2', 'm3'], va: [m, 0] })); }, m);
  await juego.abre();
  await page.evaluate(() => { const j = window.__juego; j.renderer.render = () => {}; j.speedfx.post = () => {}; j.sat?.setEnabled(false); });
  await page.locator('#historia').click(); await page.locator(m === 'm1' ? '#h-fin nav button >> nth=0' : '#h-fin [data-h="otra"]').click();
  // Un paso de quien juega: lee, acepta, compra, se salta el viaje o llega a la meta.
  const paso = () => page.evaluate(() => {
    const h = window.__juego.historia, ve = (s) => !document.querySelector(s).hidden; if (ve('#h-fin')) return document.querySelector('#h-fin h2').textContent;
    if (ve('#h-telon')) return ''; if (ve('#h-tienda')) { for (const b of document.querySelectorAll('#h-tienda li button')) b.click(); document.querySelector('#h-tienda [data-sale]').click(); return ''; }
    if (h.lineas && h.parado) { h.pasaDialogo(); return ''; } if (h.llamada && ve('#h-accion')) { h.accionar(); return ''; } if (h.viaje) { h.saltaViaje(); return ''; }
    const p = window.__juego.player; if (h.meta && !h.quieto && Math.hypot(p.x - h.meta[0], p.z - h.meta[1]) > 1) h.pon(h.meta, p.heading); return '';
  });
  await expect.poll(paso, { timeout: 400_000, intervals: [120] }).toBe(FIN[m]);
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem('cordillera:historia:v1'))); expect(d.hechas).toContain(m); expect(d.va?.[0]).toBe({ m1: 'm2', m2: 'm3', m3: 'm4' }[m]);
  await page.locator('#h-fin [data-h="menu"]').click(); await expect(page.locator('#start')).toBeVisible();
  expect(await page.evaluate(() => { const j = window.__juego, n = ['mirada', 'bolso', 'bolsas', 'meson', 'mochilon', 'banca', 'bici']; return [j.vida.elenco.length, j.vida.autos.propios.length, j.scene.children.filter((o) => n.includes(o.name)).length]; }), 'no queda nada de la historia en el modo libre').toEqual([0, 0, 0]);
});
