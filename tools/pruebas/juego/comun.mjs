// Abre el juego y vigila lo que no puede pasar: errores de consola, archivos perdidos, pedidos a internet y errores de WebGL.
import { test as base, expect } from '@playwright/test';

// Avisos que da el Chromium por software y no dicen nada del juego.
const AJENOS = [/KHR_parallel_shader_compile extension not supported/, /GPU stall due to ReadPixels/];

// Errores del juego ya conocidos (ver INFORME.md): se anotan en la corrida y no la botan. Al arreglarlos, borrar de aquí.
// Las zonas del poniente no tienen data/corre y el juego igual lo pide.
const CONOCIDOS = [/\/data\/corre\/-\d+_\d+\.bin$/];

const BLANCO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

export const test = base.extend({
  juego: async ({ page }, use, info) => {
    const problemas = [];
    page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !AJENOS.some((r) => r.test(t))) problemas.push(`consola (${m.type()}): ${t.slice(0, 400)} ${m.location().url || ''}`); });
    page.on('pageerror', (e) => problemas.push(`excepción: ${e.message}`));
    page.on('crash', () => problemas.push('la página se cayó'));
    // Chromium a veces da por abortado un pedido que ya había llegado entero (200 y el cuerpo completo): ese no está perdido.
    page.on('requestfailed', async (r) => {
      const res = await r.response().catch(() => null);
      if (r.failure()?.errorText === 'net::ERR_ABORTED' && res?.ok() && r.timing().responseEnd >= 0) return;
      if (CONOCIDOS.some((c) => c.test(r.url()))) return; // ya queda anotado al llegar la respuesta
      problemas.push(`pedido fallido: ${r.url().slice(0, 200)} (${r.failure()?.errorText})`);
    });
    page.on('response', (r) => {
      if (r.status() < 400) return;
      if (CONOCIDOS.some((c) => c.test(r.url()))) info.annotations.push({ type: 'conocido', description: `HTTP ${r.status()} ${new URL(r.url()).pathname}` });
      else problemas.push(`archivo perdido (HTTP ${r.status()}): ${r.url()}`);
    });
    await page.route((u) => u.protocol.startsWith('http') && u.hostname !== 'localhost', (r) => { problemas.push(`pedido a internet: ${new URL(r.request().url()).hostname}`); return r.abort(); });
    // El mapa grande pide sus calles en vivo a OpenStreetMap: en las pruebas se contestan aquí con un cuadro en blanco.
    await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: BLANCO }));
    // La imagen de alta resolución se pide a un servicio de afuera: en las pruebas va apagada, como permite el propio juego en Ajustes.
    await page.addInitScript(() => { if (!localStorage.getItem('cordillera:v1')) localStorage.setItem('cordillera:v1', JSON.stringify({ sat: false })); });

    const J = {
      page, problemas,
      async abre() {
        await page.goto('?q=lo');
        // Si el juego no parte (una excepción al cargar), no tiene sentido esperar el botón tres minutos.
        const roto = () => problemas.some((p) => p.startsWith('excepción'));
        await expect.poll(async () => roto() || (await page.locator('#start').isVisible()), { timeout: 180_000, message: 'no apareció el botón Comenzar' }).toBe(true);
        expect(roto(), problemas.filter((p) => p.startsWith('excepción')).join('\n')).toBe(false);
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
      // Aprieta teclas durante `seg` segundos de juego (cada cuadro vale a lo más 0,1 s, igual que en main.js) y dice
      // cuánto avanzó y cuánto se elevó. Contar cuadros no sirve: en un computador rápido cada uno vale menos.
      async con(teclas, seg) {
        const a = await J.estado();
        for (const t of teclas) await page.keyboard.down(t);
        const alto = await page.evaluate((seg) => new Promise((ok) => {
          const p = window.__juego.player; let t = 0, antes = performance.now(), alto = 0, n = 0;
          const f = () => {
            const ahora = performance.now(); if (n++) t += Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
            alto = Math.max(alto, p.y - Math.max(window.__juego.hf.height(p.x, p.z), p.deck(p.x, p.z)));
            if (t >= seg) ok(alto); else requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        }), seg);
        for (const t of teclas.slice().reverse()) await page.keyboard.up(t);
        const b = await J.estado();
        return { avanzo: Math.hypot(b.x - a.x, b.z - a.z), alto };
      },
      // En modo foto del juego, para que las fichas no tapen lo que se quiere ver.
      foto: async (nombre) => { await page.evaluate(() => document.body.classList.add('photo')); await page.screenshot({ path: new URL(`../resultados/laminas/${nombre}.jpg`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), type: 'jpeg', quality: 70 }); await page.evaluate(() => document.body.classList.remove('photo')); },
    };
    await use(J);
    const gl = await page.evaluate(() => window.__juego?.renderer.getContext().getError() ?? 0).catch(() => 0);
    if (gl) problemas.push(`error de WebGL: ${gl}`);
    expect(problemas, 'consola, archivos, internet y WebGL').toEqual([]);
  },
});
export { expect };
