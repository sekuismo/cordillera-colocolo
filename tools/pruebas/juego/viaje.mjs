// Viajar a un punto y quedar sobre suelo firme y libre: en el suelo, fuera del agua, sin nada encima ni adentro, y pudiendo andar.
import { expect } from './comun.mjs';

export async function viajaA(juego, info, nombre, x, z) {
  const { page } = juego;
  await juego.viaja(x, z);
  await page.waitForFunction(() => window.__juego.player.grounded, null, { timeout: 60_000 });
  const d = await page.evaluate(() => {
    const j = window.__juego, p = j.player, suelo = Math.max(j.hf.height(p.x, p.z), p.deck(p.x, p.z));
    const c = p.collide(p.x, p.z, p.y);
    return { x: p.x, z: p.z, hueco: p.y - suelo, empuje: Math.hypot(c[0] - p.x, c[1] - p.z), encima: (p.roofAt ? p.roofAt(p.x, p.z) : -Infinity) - p.y, agua: !p.onDeck && j.hf.slope2(p.x, p.z) < 2.5e-5, calle: !!p.road(p.x, p.z) };
  });
  const donde = `${nombre}, en (${d.x.toFixed(0)}, ${d.z.toFixed(0)})`;
  expect.soft(Math.abs(d.hueco), `${donde}: apoyado en el suelo`).toBeLessThan(0.3);
  expect.soft(d.empuje, `${donde}: nada lo empuja`).toBeLessThan(0.05);
  expect.soft(d.encima, `${donde}: no está dentro de un edificio`).toBeLessThan(0.5);
  // Error conocido (ver INFORME.md): el juego toma por agua todo suelo casi plano, también el de algunas calles.
  if (d.agua && d.calle) info.annotations.push({ type: 'conocido', description: `${donde}: es una calle y el juego la toma por agua` });
  else expect.soft(d.agua, `${donde}: no está en el agua`).toBe(false);
  await juego.foto(nombre.replaceAll(' ', '_'));
  // Alguno de los cuatro rumbos deja andar.
  let avanzo = 0;
  for (let k = 0; k < 4 && avanzo < 0.5; k++) {
    await page.evaluate((k) => { const p = window.__juego.player; p.camYaw += k ? Math.PI / 2 : 0; }, k);
    avanzo = Math.max(avanzo, (await juego.con(['KeyW'], 0.7)).avanzo);
  }
  expect.soft(avanzo, `${donde}: se puede andar`).toBeGreaterThan(0.5);
}
