// Los tres animales, con el teclado: caminar, saltar y correr. El cóndor, además, despega.
import { expect, test } from './comun.mjs';

for (const animal of ['colocolo', 'puma', 'condor']) {
  test(`${animal}: camina, salta y corre`, async ({ juego }) => {
    const { page } = juego;
    await juego.abre();
    await page.locator(`#animals .animal[data-id="${animal}"]`).click();
    await page.locator('#partida button[data-id="mahuida"]').click(); // campo abierto: correr no termina contra un muro
    await juego.parte();
    await juego.asentado();
    expect((await juego.estado()).animal).toBe(animal);
    await page.keyboard.press('Digit1'); // paseo
    const paso = await juego.con(['KeyW'], 1.2);
    expect(paso.avanzo, 'al paso').toBeGreaterThan(0.5);
    await juego.cuadros(10);
    const salto = await juego.con(['Space'], animal === 'condor' ? 2.5 : 0.8);
    expect(salto.alto, 'al saltar').toBeGreaterThan(0.5);
    if (animal === 'condor') expect(salto.alto, 'aleteando sube').toBeGreaterThan(3);
    if (animal === 'condor') await page.keyboard.down('KeyC'); // el cóndor baja planeando muy lento: en picada
    await page.waitForFunction(() => window.__juego.player.grounded, null, { timeout: 90_000 });
    await page.keyboard.up('KeyC');
    await page.keyboard.press('Digit3'); // carrera
    const carrera = await juego.con(['KeyW'], 1.4);
    expect(carrera.avanzo, 'corriendo').toBeGreaterThan(paso.avanzo * 2);
  });
}
