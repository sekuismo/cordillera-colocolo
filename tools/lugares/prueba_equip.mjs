// En el juego real: que los muros atajen, que no queden casas metidas en los edificios nuevos y que ?equip=0 no pida nada.
//   node tools/lugares/prueba_equip.mjs sitios.jsonl [--lo]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const sitios = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l)).slice(0, 8), LO = process.argv.includes('--lo');
const servidor = await servir(8151, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 480, height: 270 }, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_TUNNEL')) avisos.push(m.text()); });
await pag.goto(`http://localhost:8151/?q=${LO ? 'lo' : 'hi'}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); });
for (const s of sitios) {
  await pag.evaluate((s) => window.__juego.player.teleport(s.c[0] + 30, s.c[1] + 30, 0), s);
  for (let i = 0; i < 80; i++) { const listo = await pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true; return !J.props.jobs.length && !J.equip.obra; }); await pag.waitForTimeout(300); if (listo && i > 8) break; }
  const r = await pag.evaluate((s) => {
    const J = window.__juego, E = J.equip, P = J.props, y = J.hf.height(s.c[0], s.c[1], true);
    // casas repartidas cuyo centro cae en un edificio nuevo
    let casas = 0, miradas = 0;
    for (const l of P.real[5].values()) for (let k = 0; k < l.length; k += 5) { if (Math.hypot(l[k] - s.c[0], l[k + 1] - s.c[1]) > 250) continue; miradas++; if (E.edificio(l[k], l[k + 1])) casas++; }
    // choque: desde el medio del frente, caminando hacia adentro en pasos de 15 cm, con todo el juego
    const a = s.p[s.f], b = s.p[(s.f + 1) % s.p.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (E.edificio(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
    let x = mx + nx * 3, z = mz + nz * 3;
    for (let i = 0; i < 80; i++) { const c = J.player.collide(x - nx * 0.15, z - nz * 0.15, y); x = c[0]; z = c[1]; }
    const veloz = J.player.airWalls(mx + nx * 6, mz + nz * 6, y + 1, mx - nx * 6, mz - nz * 6, 0.4);
    return { casas, miradas, entro: !!E.edificio(x, z), frenaVeloz: !!veloz };
  }, s);
  console.log(s.nombre, JSON.stringify(r));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
