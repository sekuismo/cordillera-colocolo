// Introducción: sale la primera vez, sigue el reloj de la canción, se puede saltar, deja todo como estaba y se repite desde el menú.
import { expect, test } from './comun.mjs';

test('la introducción sigue la canción, se salta y vuelve a verse desde el menú', async ({ juego }) => {
  const { page } = juego;
  await page.goto('?q=lo&intro=1'); await expect(page.locator('#start')).toBeVisible({ timeout: 180_000 });
  await page.evaluate(() => { const j = window.__juego; j.renderer.render = () => {}; j.speedfx.post = () => {}; j.sat?.setEnabled(false); });
  const estado = () => page.evaluate(() => { const { player: p, env, audio } = window.__juego; return [p.animal.id, Math.round(p.x), Math.round(p.z), env.hour, env.auto, !!env.despejado, !!audio.sinMusica, audio.kFondo ?? 1, window.__juego.renderer.toneMappingExposure, !!window.__juego.sat?.on]; });
  const antes = await estado();
  await expect.poll(() => page.evaluate(() => !!window.__juego.intro), { message: 'llega intro.js' }).toBe(true);
  await page.evaluate(() => { // una canción de prueba: 130 s de silencio en WAV, de 8000 muestras por segundo
    const n = 8000 * 130, b = new ArrayBuffer(44 + n), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    t(0, 'RIFF'); v.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); t(36, 'data'); v.setUint32(40, n, true); new Uint8Array(b, 44).fill(128);
    window.__juego.intro.pista = b;
  });
  await page.evaluate(() => { window.__juego.intro._ensaya = function* () {}; }); // sin ensayo: aquí no hay gráfica y tarda más de un minuto
  await page.locator('#start').click();
  const intro = (f) => page.evaluate(f);
  await expect.poll(() => intro(() => window.__juego.intro.t), { message: 'parte la introducción' }).toBeGreaterThan(1.5);
  expect(await intro(() => { const n = window.__juego.intro; return !!n.son && Math.abs(window.__juego.audio.ctx.currentTime - n.ini - n.t) < 1 && n.son.length === 2; }), 'el reloj es el de la canción').toBe(true);
  await intro(() => { const n = window.__juego.intro; n.ini -= 11.2 - n.t; }); // como si la canción fuera en el segundo 11
  await expect(page.locator('#cine-titulo')).toHaveText('Santiago');
  await page.keyboard.press('KeyT'); expect(await intro(() => window.__juego.intro.activa), 'otra tecla no la corta').toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#place')).toBeVisible(); await expect(page.locator('#cine')).toBeHidden();
  const luego = await estado(); expect([luego[0], ...luego.slice(3)], 'el juego parte como siempre').toEqual([antes[0], ...antes.slice(3)]);
  expect(Math.hypot(luego[1] - antes[1], luego[2] - antes[2]), 'y en el mismo lugar').toBeLessThan(5);
  expect(await intro(() => localStorage.getItem('cordillera:intro:v1'))).toBe('1');
  await intro(() => window.__juego.ui.alMenu());
  await page.locator('#ver-intro').click(); await expect.poll(() => intro(() => window.__juego.intro.activa && window.__juego.intro.parte)).toBe(true);
  await intro(() => { const n = window.__juego.intro; n._calla(0.1); n.t = n.fin - 0.5; }); // hasta el final, sola
  await expect(page.locator('#start')).toBeVisible(); await expect(page.locator('#cine')).toBeHidden();
  expect(await intro(() => window.__juego.ui.started)).toBe(false);
});

test('si se aprieta Jugar antes de que baje la canción, la introducción la espera', async ({ juego }) => {
  const { page } = juego; let suelta; const espera = new Promise((r) => { suelta = r; });
  await page.route('**/santiago_salvaje.mp3*', async (ruta) => { await espera; await ruta.continue(); });
  await page.goto('?q=lo&intro=1'); await expect(page.locator('#start')).toBeVisible({ timeout: 180_000 });
  await expect.poll(() => page.evaluate(() => !!window.__juego.intro)).toBe(true);
  await page.evaluate(() => { const j = window.__juego; j.renderer.render = () => {}; j.speedfx.post = () => {}; j.sat?.setEnabled(false); j.intro._ensaya = function* () {}; });
  await page.locator('#start').click(); await expect.poll(() => page.evaluate(() => window.__juego.intro.activa)).toBe(true); await page.waitForTimeout(3000);
  expect(await page.evaluate(() => window.__juego.intro.parte), 'sin canción todavía no parte').toBe(false);
  suelta(); await expect.poll(() => page.evaluate(() => { const n = window.__juego.intro; return n.parte && n.son?.length === 2; }), { message: 'parte con la canción' }).toBe(true);
});
