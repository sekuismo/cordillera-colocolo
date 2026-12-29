// Abre el juego y vigila lo que no puede pasar: errores de consola, archivos perdidos, pedidos a internet y errores de WebGL.
import { test as base, expect } from '@playwright/test';

// Avisos que da el Chromium por software y no dicen nada del juego.
const AJENOS = [/KHR_parallel_shader_compile extension not supported/, /GPU stall due to ReadPixels/];

// Errores del juego ya conocidos (ver INFORME.md): se anotan en la corrida y no la botan. Al arreglarlos, borrar de aquí.
// Las zonas del poniente no tienen data/corre y el juego igual lo pide.
const CONOCIDOS = [/\/data\/corre\/-\d+_\d+\.bin$/];

export const test = base.extend({
  juego: async ({ page }, use, info) => {
    const problemas = [];
    page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !AJENOS.some((r) => r.test(t))) problemas.push(`consola (${m.type()}): ${t.slice(0, 400)} ${m.location().url || ''}`); });
    page.on('pageerror', (e) => problemas.push(`excepción: ${e.message}`));
    page.on('crash', () => problemas.push('la página se cayó'));
    page.on('requestfailed', async (r) => { const s = await r.response().then((x) => x?.status()).catch(() => 'x'); console.log('DIAG', Math.round(performance.now()), r.resourceType(), s, JSON.stringify(r.timing()), r.url().slice(-30)); problemas.push(`pedido fallido: ${r.url().slice(0, 200)} (${r.failure()?.errorText})`); });
    page.on('framenavigated', (f) => console.log('DIAG nav', Math.round(performance.now()), f.url()));
    page.on('load', () => console.log('DIAG load', Math.round(performance.now())));
    page.on('response', (r) => {
      if (r.status() < 400) return;
      if (CONOCIDOS.some((c) => c.test(r.url()))) info.annotations.push({ type: 'conocido', description: `HTTP ${r.status()} ${new URL(r.url()).pathname}` });
      else problemas.push(`archivo perdido (HTTP ${r.status()}): ${r.url()}`);
    });
    await page.route((u) => u.protocol.startsWith('http') && u.hostname !== 'localhost', (r) => { problemas.push(`pedido a internet: ${new URL(r.request().url()).hostname}`); return r.abort(); });
    // La imagen de alta resolución se pide a un servicio de afuera: en las pruebas va apagada, como permite el propio juego en Ajustes.
    await page.addInitScript(() => { if (!localStorage.getItem('cordillera:v1')) localStorage.setItem('cordillera:v1', JSON.stringify({ sat: false })); });

    const J = {
      page, problemas,
      async abre() {
        await page.goto('?q=lo');
        await expect(page.locator('#start')).toBeVisible({ timeout: 180_000 });
      },
      async parte() {
        await page.locator('#start').click();
        await J.cuadros(3);
        await page.evaluate(() => window.__juego.ui.closeCard());
      },
      cuadros: (n) => page.evaluate((n) => new Promise((ok) => { let i = 0; const f = () => (++i >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n),
      // Todo lo de alrededor cargado y armado: zonas, casas y celdas. El juego arma unos milisegundos por cuadro, y por
      // software un cuadro tarda 0,2 s: mientras espera no se dibuja y se le da más tiempo de armado (_work). Al final
      // vuelve a dibujar de verdad.
      async asentado() {
        await J.cuadros(2);
        await page.evaluate(() => new Promise((ok, mal) => {
          const j = window.__juego, r = j.renderer, dibuja = r.render, fin = performance.now() + 90_000;
          r.render = () => {};
          const paso = () => {
            const z = j.zones, p = j.props;
            if (p.jobs?.length) p._work(150);
            if (!z.loading.size && !p.jobs?.length && !p.faltan && !j.carveState.busy) { r.render = dibuja; ok(); }
            else if (performance.now() > fin) { r.render = dibuja; mal(new Error(`no terminó de cargar: ${z.loading.size} bajadas, ${p.jobs?.length} tandas por armar`)); }
            else requestAnimationFrame(paso);
          };
          requestAnimationFrame(paso);
        }));
        await J.cuadros(3);
      },
      // El mismo camino que el botón «Viajar aquí» del mapa: a la calle más cercana si la hay.
      async viaja(x, z) {
        await page.evaluate(([x, z]) => { const j = window.__juego, c = j.player.calle?.(x, z); j.ui.travel(c ? c.x : x, c ? c.z : z, null, c?.yaw); }, [x, z]);
        await J.asentado();
      },
      xz: (lat, lon) => page.evaluate(([lat, lon]) => { const m = window.__juego.ui.m; return [(lon - m.core.west) * m.mPerDegLon, (m.core.north - lat) * m.mPerDegLat]; }, [lat, lon]),
      estado: () => page.evaluate(() => { const j = window.__juego, p = j.player, suelo = Math.max(j.hf.height(p.x, p.z), p.deck ? p.deck(p.x, p.z) : -Infinity); return { x: p.x, y: p.y, z: p.z, suelo, enElSuelo: p.grounded, volando: p.flying, animal: p.animal.id }; }),
      // Aprieta teclas durante n cuadros y dice cuánto avanzó y cuánto se elevó.
      async con(teclas, n) {
        const a = await J.estado(); let alto = 0;
        for (const t of teclas) await page.keyboard.down(t);
        for (let i = 0; i < n; i++) { await J.cuadros(1); const e = await J.estado(); alto = Math.max(alto, e.y - e.suelo); }
        for (const t of teclas.slice().reverse()) await page.keyboard.up(t);
        const b = await J.estado();
        return { avanzo: Math.hypot(b.x - a.x, b.z - a.z), alto };
      },
      foto: (nombre) => page.screenshot({ path: new URL(`../resultados/laminas/${nombre}.jpg`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), type: 'jpeg', quality: 70 }),
    };
    await use(J);
    const gl = await page.evaluate(() => window.__juego?.renderer.getContext().getError() ?? 0).catch(() => 0);
    if (gl) problemas.push(`error de WebGL: ${gl}`);
    expect(problemas, 'consola, archivos, internet y WebGL').toEqual([]);
  },
});
export { expect };
