// Cada panel abre y cierra, la pausa detiene, el mapa lleva a otro lado y la hora cambia el sol.
import { expect, test } from './comun.mjs';

test('abre y cierra cada panel, pausa, viaja por el mapa y cambia la hora', async ({ juego }) => {
  const { page } = juego;
  await juego.abre(); await juego.parte();
  const paneles = await page.locator('#pausa button[data-abre], #panel-ayuda button[data-abre]').evaluateAll((l) => l.map((b) => b.dataset.abre));
  expect(paneles.length).toBeGreaterThanOrEqual(4);
  expect(paneles.length, 'no hay paneles sin botón').toBe(await page.locator('.panel').count());
  for (const p of paneles) {
    await test.step(`panel ${p}`, async () => {
      await page.locator('#pausar').click();
      if (p === 'creditos') await page.locator('#pausa button[data-abre="ayuda"]').click(); // los créditos están al final de Controles
      await page.locator(`button[data-abre="${p}"]:visible`).click();
      await expect(page.locator(`#panel-${p}`)).toBeVisible();
      await juego.cuadros(2);
      await page.locator(`#panel-${p} .close`).click();
      await expect(page.locator(`#panel-${p}`)).toBeHidden();
      await page.locator('#pausa .seguir').click();
    });
  }
  await test.step('vuelve al menú y continúa', async () => {
    await page.locator('#pausar').click(); await page.locator('#pausa [data-menu]').click();
    await expect(page.locator('#start')).toHaveText('Continuar');
    await expect(page.locator('#menu')).toBeHidden();
    await page.locator('#start').click();
    await expect(page.locator('#menu')).toBeVisible();
  });
  await test.step('pausa', async () => {
    await page.locator('#pausar').click();
    await expect(page.locator('#pausa')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pausa')).toBeHidden();
  });
  await test.step('mapa', async () => {
    const a = await juego.estado();
    await page.locator('#mini').click();
    await expect(page.locator('#mapa .leaflet-marker-pane')).toBeAttached(); // el mapa (Leaflet) se baja al abrirlo
    const caja = await page.locator('#mapa').boundingBox();
    await page.mouse.click(caja.x + caja.width * 0.35, caja.y + caja.height * 0.5);
    await page.locator('#map-go').click();
    await expect(page.locator('#panel-mapa')).toBeHidden();
    await juego.asentado();
    const b = await juego.estado();
    expect(Math.hypot(b.x - a.x, b.z - a.z), 'quedó en otro lugar').toBeGreaterThan(500);
  });
  await test.step('hora', async () => {
    await page.locator('#pausar').click(); await page.locator('#pausa button[data-abre="capas"]').click();
    const soles = [], textos = [];
    for (const h of [6, 12, 18.5]) {
      await page.locator('#hora').fill(String(h));
      await juego.cuadros(4);
      soles.push(await page.evaluate(() => window.__juego.env.uniforms.uSunDir.value.toArray()));
      textos.push(await page.locator('#hora-out').textContent());
      await juego.foto(`hora_${Math.floor(h)}`);
    }
    expect(textos.map((t) => t.split(' · ')[1])).toEqual(['amanecer', 'mediodía', 'atardecer']);
    expect(soles[1][1], 'a mediodía el sol está más alto').toBeGreaterThan(Math.max(soles[0][1], soles[2][1]));
  });
});
