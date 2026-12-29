// Lo que se ve en el juego desde cada lugar, clasificado celda por celda (ver CLASES en comun.mjs), más una imagen para la lámina.
//   node tools/parecido/vista.mjs lugares.json carpeta [--solo a,b] [--parte 1/4] [--consulta "&suelo=0"]
// lugares.json: [{ id, x, z, rumbo, alto? }] en metros del juego. Escribe carpeta/<id>.json (celdas) y carpeta/<id>.jpg.
// La clase sale de esconder un grupo y ver qué píxeles cambian: no toca ningún sombreador. El suelo se separa con los datos de calles y
// veredas. Autos, gente y animales van escondidos: en la foto tampoco se cuentan.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { NX, NY, FOV, CLASES, NADA, rayos } from './comun.mjs';

const req = createRequire(import.meta.url), { chromium } = (() => { try { return req('playwright'); } catch { return req('@playwright/test'); } })();
const [entrada, salida, ...resto] = process.argv.slice(2), op = (n) => { const i = resto.indexOf('--' + n); return i < 0 ? null : resto[i + 1]; };
if (!entrada || !salida) { console.error('uso: node tools/parecido/vista.mjs lugares.json carpeta [--solo a,b] [--parte 1/4]'); process.exit(2); }
const solo = op('solo')?.split(','), [parte, partes] = (op('parte') || '1/1').split('/').map(Number), PUERTO = 8160 + parte;
const lugares = JSON.parse(fs.readFileSync(entrada, 'utf8')).filter((l) => !solo || solo.includes(String(l.id))).filter((_, i) => i % partes === parte - 1);
fs.mkdirSync(salida, { recursive: true });
const E = 4, W = NX * E, H = NY * E; // píxeles por celda y tamaño de la vista

const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const errores = []; let malos = 0;
pag.on('pageerror', (e) => errores.push(e.message));
await pag.addInitScript(() => localStorage.setItem('cordillera:v1', JSON.stringify({ sat: false }))); // sin foto aérea: que el resultado no dependa de la red
await pag.route((u) => u.protocol.startsWith('http') && u.hostname !== 'localhost', (r) => r.abort());
await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0${op('consulta') || ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 300000, polling: 500 });
await pag.evaluate(({ W, H }) => {
  const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false;
  window.__vista = {
    pinta(c) { const r = J.renderer, gl = r.getContext(), p = new Uint8Array(W * H * 4); r.setRenderTarget(null); r.render(J.scene, c); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; },
  };
}, { W, H });

for (const l of lugares) {
  const t0 = Date.now();
  try {
    await pag.evaluate((l) => { const J = window.__juego, a = (l.rumbo * Math.PI) / 180; J.player.teleport(l.x, l.z, Math.atan2(Math.sin(a), -Math.cos(a))); J.env.setHour(14); }, l);
    // Se espera a que todo lo de alrededor esté bajado y armado: nada cambia en cuatro miradas seguidas.
    let antes = '', iguales = 0, lista = false;
    for (let i = 0; i < 160 && !lista; i++) {
      const [firma, ocupado] = await pag.evaluate(() => {
        const J = window.__juego, p = J.props, dibuja = J.renderer.render; J.renderer.render = () => {};
        try { for (let k = 0; k < 6; k++) { if (p.jobs?.length) p._work(80); J.frame(); } } finally { J.renderer.render = dibuja; }
        let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position && !J.vida?.group.getObjectById(o.id)) { n++; v += o.geometry.attributes.position.count; } });
        return [n + '/' + v, J.zones.loading.size || p.jobs?.length || p.faltan || J.carveState.busy];
      });
      iguales = !ocupado && firma === antes ? iguales + 1 : 0; antes = firma; lista = iguales >= 4;
      await pag.waitForTimeout(100);
    }
    const r = await pag.evaluate(async ({ l, W, H, E, NX, NY, FOV, CLASES, NADA, R }) => {
      const J = window.__juego, V = window.__vista, c = J.camera, a = (l.rumbo * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), p = J.props;
      J.renderer.setPixelRatio(1); J.renderer.setSize(W, H, false);
      const suelo0 = J.urban?.dentro(l.x, l.z) ? J.urban.suelo(l.x, l.z) : J.hf.height(l.x, l.z, true), y = Math.max(suelo0, J.player.deck?.(l.x, l.z) ?? -Infinity) + (l.alto || 2);
      c.position.set(l.x, y, l.z); c.aspect = W / H; c.fov = (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * H / W) * 180) / Math.PI; c.updateProjectionMatrix();
      c.lookAt(l.x + fx * 20, y, l.z + fz * 20); c.updateMatrixWorld();
      J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
      for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
      J.terrain.update(c); J.roadside.update(c); for (let k = 0; k < 300; k++) p.update(c, 0); J.urban?.update(c, J.env.elevation);
      const fuera = [J.cat.group || J.cat.root, J.vida?.group, J.estac?.group, J.npcs?.group, J.fauna?.group, J.speedfx?.group, J.env.precip, J.ferias?.group].filter(Boolean);
      for (const m of Object.values(J.models)) if (m.root) fuera.push(m.root);
      const visto = new Map(), esconde = (os) => os.forEach((o) => { if (!visto.has(o)) visto.set(o, o.visible); o.visible = false; }), vuelve = (os) => os.forEach((o) => { o.visible = visto.get(o); });
      esconde(fuera);
      const tipo = (ks) => p.types.filter((t) => ks.includes(t.key)).flatMap((t) => t.lods.map((d) => d.mesh));
      const g = (...os) => os.map((o) => o?.group || o?.mesh || (o?.isObject3D ? o : null)).filter(Boolean);
      const grupos = [ // en orden: si un píxel cambia con dos, manda el primero
        ['cielo', [J.env.sky]],
        ['cierro', [...tipo(['reja']), ...g(J.bordes)]],
        ['vegetacion', tipo(['arbusto', 'arbol', 'quisco', 'alto', 'vid', 'palma'])],
        ['edificio', [...tipo(['casa']), J.city.mesh, ...g(J.conjuntos, J.equip, J.hitos, J.cuadra, J.refugios, J.urban, J.armas, J.servicentros, p.lejos)]],
        ['otro', g(J.roadside, J.objetos, J.vivas, J.calle, J.monumentos, J.signs, J.comercios, J.letreros, J.autopistas, J.infra, J.campo, J.cerros)], // postes, letreros y muebles: no se comparan
      ];
      const base = V.pinta(c), otra = V.pinta(c); let ruido = 0; for (let i = 0; i < base.length; i += 4) if (Math.abs(base[i] - otra[i]) + Math.abs(base[i + 1] - otra[i + 1]) + Math.abs(base[i + 2] - otra[i + 2]) > 6) ruido++;
      const jpg = J.renderer.domElement.toDataURL('image/jpeg', 0.85);
      const OTRO = 100, clase = new Uint8Array(W * H).fill(NADA);
      for (const [n, os] of grupos) {
        const id = n === 'otro' ? OTRO : CLASES.indexOf(n); esconde(os); const q = V.pinta(c); vuelve(os);
        for (let i = 0; i < W * H; i++) if (clase[i] === NADA && Math.abs(base[i * 4] - q[i * 4]) + Math.abs(base[i * 4 + 1] - q[i * 4 + 1]) + Math.abs(base[i * 4 + 2] - q[i * 4 + 2]) > 6) clase[i] = id;
      }
      vuelve(fuera);
      // Punto del suelo que ve cada celda, avanzando por el rayo; `libre` es falso si antes entra a un edificio del centro.
      const golpe = (dx, dn, dy) => {
        let t = 0.5, tapado = false;
        while (t < 400) {
          const x = l.x + dx * t, z = l.z - dn * t, h = y + dy * t, s = J.urban?.dentro(x, z) ? J.urban.suelo(x, z) : J.hf.height(x, z, true);
          if (J.urban?.dentro(x, z) && h < J.urban.techo(x, z)) tapado = true;
          if (h <= s + 0.02) return { x, z, tapado };
          t += Math.max(0.1, Math.min(4, (h - s) * 0.4));
        }
        return null;
      };
      const calzadaCentro = (x, z) => { const u = J.urban._en(x, z); return u._capa(x - u.x0, z - u.z0) === 1; }; // sin contar plazas ni paseos
      const S = p.streets, ve = p.veredas, C = Object.fromEntries(CLASES.map((n, i) => [n, i])), celdas = [];
      for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
        const v = new Uint16Array(256); for (let b = 0; b < E; b++) for (let e = 0; e < E; e++) v[clase[(H - 1 - (j * E + b)) * W + i * E + e]]++;
        let m = NADA; for (let q = 0; q < CLASES.length; q++) if (v[q] > v[m]) m = q;
        if (v[C.cierro] >= (E * E) / 4) m = C.cierro; // una reja se ve a través de los barrotes, y en la foto se marca entera
        if (v[OTRO] > v[m]) { celdas.push(NADA); continue; }
        if (m === NADA || m === C.edificio) { // suelo, o el suelo que trae el centro junto con sus edificios
          const s = golpe(R[k * 3], R[k * 3 + 1], R[k * 3 + 2]);
          const enCentro = s && J.urban?.dentro(s.x, s.z);
          if (m === C.edificio && !(enCentro && !s.tapado)) { celdas.push(m); continue; }
          m = !s ? C.terreno : (enCentro ? calzadaCentro(s.x, s.z) : S.pisa(s.x, s.z)) ? C.calzada : enCentro || ve?.en(s.x, s.z) ? C.vereda : C.terreno;
        }
        celdas.push(m);
      }
      return { jpg, ruido, celdas };
    }, { l, W, H, E, NX, NY, FOV, CLASES, NADA, R: Array.from(rayos(l.rumbo)) });
    fs.writeFileSync(path.join(salida, l.id + '.jpg'), Buffer.from(r.jpg.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(salida, l.id + '.json'), JSON.stringify({ id: l.id, armado: lista, ruido: r.ruido, celdas: r.celdas }));
    const n = CLASES.map((c, i) => `${c} ${Math.round(r.celdas.filter((v) => v === i).length / r.celdas.length * 100)}`).join(' · ');
    console.log(`${l.id}: ${n}${lista ? '' : ' · NO TERMINÓ DE ARMARSE'}${r.ruido ? ` · ${r.ruido} px cambian solos` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) { malos++; console.log(`${l.id}: falló, ${e.message.split('\n')[0]}`); }
}
if (errores.length) console.log('errores del juego:', [...new Set(errores)].slice(0, 5));
await nav.close(); servidor.close(); process.exit(malos ? 1 : 0);
