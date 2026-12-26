// Pone las pilas de los viaductos de data/paisaje.json donde no pisan calzadas, puentes dibujados ni edificios. Usa los
// módulos y datos del propio juego, sin navegador. Con otras copias del juego como argumentos vale la unión: una posición
// sirve solo si está libre en todas. Volver a correrlo si cambian calles, puentes, edificios o build_paisaje.py.
//   node tools/pilas_paisaje.mjs [otra copia del juego ...]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';

const AQUI = fileURLToPath(new URL('..', import.meta.url)), TRES = pathToFileURL(join(AQUI, 'vendor/three.module.min.js')).href;
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: TRES, shortCircuit: true } : n(s, c)) });
globalThis.fetch = async (u) => new Response(readFileSync(new URL(u))); // el worker del juego lee sus datos con fetch

const PASO = 2, LADOS = [0, ...Array.from({ length: 15 }, (_, i) => (i + 1) / 2).flatMap((o) => [-o, o])], LUZ = { min: 18, ideal: 30, max: 45 }; // m

let cargas = 0;
export async function cargar(raiz) {
  const mod = (f) => import(pathToFileURL(join(raiz, 'src', f)).href), copia = ++cargas, dato = (f) => pathToFileURL(join(raiz, 'data', f)).href;
  const json = (f) => JSON.parse(readFileSync(join(raiz, 'data', f), 'utf8')), M = json('manifest.json');
  const salida = new Map(); globalThis.self = {}; globalThis.postMessage = (m) => { if (m.progress === undefined) salida.set(m.id, m); };
  await import(pathToFileURL(join(raiz, 'src/worker.js')).href + '?' + copia); const trabajo = globalThis.self.onmessage;
  let id = 0; const obrero = async (d) => { await trabajo({ data: { id: ++id, ...d } }); const r = salida.get(id); if (r.error) throw new Error(r.error); return r.result; };
  const lineas = {};
  for (const f of [M.lines, ...(M.streets || []).map((s) => s.file)]) Object.assign(lineas, await obrero({ type: 'lines', url: dato(f) }));
  const { Overlay } = await mod('overlay.js'), { StreetIndex } = await mod('streets.js'), { decodeZone } = await mod('zones.js');
  const { Heightfield, makeNoise } = await mod('heightfield.js'), { Infra } = await mod('infra.js');
  const capa = new Overlay({ overlayRes: 16 }); capa.setLines(lineas); const calles = new StreetIndex(capa);
  const t = M.tiers.hi, dem = await obrero({ type: 'dem', url: dato(t.dem), texelX: M.core.sizeX / t.w, texelZ: M.core.sizeZ / t.h });
  const ctx = await obrero({ type: 'dem', url: dato(M.ctx.dem), texelX: M.ctx.sizeX / M.ctx.demSize.w, texelZ: M.ctx.sizeZ / M.ctx.demSize.h });
  const hf = new Heightfield(M, dem, ctx, makeNoise()), infra = new Infra({ hf, manifest: M, env: {}, data: json('infra.json'), shadowTex: null });

  const zonas = new Set(), G = new Map(); // edificios por zona de 4 km, en una grilla de 64 m
  const zona = (i, k) => {
    const key = i + '_' + k, f = join(raiz, 'data/zones/bin', key + '.bin'); if (zonas.has(key)) return; zonas.add(key); if (!existsSync(f)) return;
    const d = decodeZone(new Uint8Array(gunzipSync(readFileSync(f))), key, M.zones.size).bld;
    for (let n = 0; n < d.length; n += 6) { const c = Math.floor(d[n] / 64) + ',' + Math.floor(d[n + 1] / 64); if (!G.has(c)) G.set(c, []); G.get(c).push({ x: d[n], z: d[n + 1], L: d[n + 2], W: d[n + 3], a: -d[n + 4] }); }
  };
  const edificio = (x, z) => {
    for (const dx of [-100, 100]) for (const dz of [-100, 100]) zona(Math.floor((x + dx) / M.zones.size), Math.floor((z + dz) / M.zones.size));
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (const b of G.get((Math.floor(x / 64) + a) + ',' + (Math.floor(z / 64) + c)) || []) {
      const co = Math.cos(b.a), si = Math.sin(b.a), ox = x - b.x, oz = z - b.z; if (Math.abs(co * ox - si * oz) < b.L / 2 && Math.abs(si * ox + co * oz) < b.W / 2) return true;
    }
    return false;
  };
  const dist = (x, z, x0, z0, x1, z1) => { const ex = x1 - x0, ez = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1e-6))); return Math.hypot(x - x0 - ex * u, z - z0 - ez * u); };
  const calzada = (x, z) => { // cualquier calzada, no solo la del eje más cercano
    for (let bz = Math.floor((z - 270) / 2048); bz <= Math.floor((z + 270) / 2048); bz++) for (let bx = Math.floor((x - 270) / 2048); bx <= Math.floor((x + 270) / 2048); bx++) {
      const g = calles._grid(bx, bz); if (!g) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of g.map.get((Math.floor(x / 64) + dx) * 65536 + Math.floor(z / 64) + dz) || [])
        if (dist(x, z, g.seg[i * 4], g.seg[i * 4 + 1], g.seg[i * 4 + 2], g.seg[i * 4 + 3]) < g.wc[i * 2]) return true;
    }
    return false;
  };
  const puentes = infra.bridges.map((b) => { const xs = b.pts.filter((_, i) => !(i % 2)), zs = b.pts.filter((_, i) => i % 2); return { b, x0: Math.min(...xs) - 20, x1: Math.max(...xs) + 20, z0: Math.min(...zs) - 20, z1: Math.max(...zs) + 20 }; });
  const puente = (x, z) => puentes.some(({ b, x0, x1, z0, z1 }) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; for (let i = 0; i + 3 < b.pts.length; i += 2) if (dist(x, z, b.pts[i], b.pts[i + 1], b.pts[i + 2], b.pts[i + 3]) < b.hw + b.walk) return true; return false; });
  // Qué pisa una pila en q = {x, z, tx, tz}, muestreada en 5 × 5 puntos de una caja de medio largo y medio ancho dados.
  const pisa = (q, medio = 1.1, ancho = 1.1) => { // por defecto, 20 cm de margen sobre la columna de 1,8 m
    const r = { calzada: false, edificio: false, puente: false };
    for (const u of [-1, -0.5, 0, 0.5, 1]) for (const w of [-1, -0.5, 0, 0.5, 1]) { const x = q.x + q.tx * u * medio - q.tz * w * ancho, z = q.z + q.tz * u * medio + q.tx * w * ancho; r.calzada ||= calzada(x, z); r.edificio ||= edificio(x, z); r.puente ||= puente(x, z); }
    return r;
  };
  return { raiz, hf, infra, calles, pisa, edificio, mod };
}

export function colocar(paisaje, mundos, estaciones = []) {
  const bases = [], resumen = { baseEstacion: 0, angostas: 0, pilas: 0, corridas: 0, desplazadas: 0, omitidas: 0, luzMax: 0, vanosLargos: [], alzas: 0 };
  return { resumen, bases, pilas: paisaje.viaductos.map((v) => {
    v.pilas = []; v.perfil = null; const P = paisaje._perfil(v), L = P.st[P.st.length - 1].s, c = []; resumen.alzas += P.alzas;
    for (let s = 0; s <= L; s += PASO) {
      const q = paisaje._en(P, s), h = q.y - P.T - paisaje._y(q.x, q.z);
      let lado = null; // el libre más cercano al eje; más allá del tablero va con cabezal, que necesita altura para dejar pasar por debajo
      if (h > 2.5) for (const o of LADOS) {
        const p = { x: q.x - q.tz * o, z: q.z + q.tx * o, tx: q.tx, tz: q.tz };
        if ((Math.abs(o) + 0.9 > v.hw && h - 0.8 < 4.5) || mundos.some((m) => { const r = m.pisa(p); return r.calzada || r.edificio || r.puente; })) continue;
        lado = o; break;
      }
      let angosta = false; // si la columna normal no cabe en ningún lado, se prueba la de 1,2 m
      if (h > 2.5 && lado === null) for (const o of LADOS) {
        if (Math.abs(o) + 0.6 > v.hw && h - 0.8 < 4.5) continue;
        const p = { x: q.x - q.tz * o, z: q.z + q.tx * o, tx: q.tx, tz: q.tz };
        if (mundos.some((m) => { const r = m.pisa(p, 0.7, 0.7); return r.calzada || r.edificio || r.puente; })) continue;
        lado = o; angosta = true; break;
      }
      c.push({ s, h, lado, angosta, x: q.x, z: q.z });
    }
    const pilas = [], base = []; bases.push(base);
    // En un vano largo junto a una estación, su cuerpo llega al suelo (como se ve en San Joaquín): apoya donde no hay calzada.
    const apoyar = (i0, i1) => {
      if (!estaciones.some((e) => c.slice(i0, i1).some((q) => Math.hypot(q.x - e[0], q.z - e[1]) < 90))) return;
      for (let i = i0 + 5, ini = null; i <= i1 - 5; i++) {
        const q = c[i], ok = i < i1 - 5 && !mundos.some((m) => { const d = Math.hypot(c[i + 1].x - q.x, c[i + 1].z - q.z) || 1; const n = m.pisa({ x: q.x, z: q.z, tx: (c[i + 1].x - q.x) / d, tz: (c[i + 1].z - q.z) / d }, 1, 3.5); return n.calzada || n.puente; });
        if (ok && ini === null) ini = q.s;
        if (!ok && ini !== null) { if (q.s - ini >= 12) { base.push(Math.round(ini * 10), Math.round(q.s * 10)); resumen.baseEstacion += q.s - ini; } ini = null; }
      }
    };
    for (let a = 0; a < c.length; a++) { // cada tramo seguido que necesita apoyo: programación dinámica sobre las posiciones libres
      if (c[a].h <= 2.5) continue;
      let b = a; while (b + 1 < c.length && c[b + 1].h > 2.5) b++;
      const N = b - a, costo = [0], de = [-1];
      for (let i = 1; i <= N; i++) {
        costo[i] = Infinity;
        if (i < N && c[a + i].lado === null) continue;
        for (let k = 0; k < i; k++) {
          const V = (i - k) * PASO; if (costo[k] === Infinity || (V < LUZ.min && i < N && k > 0)) continue;
          const faltan = Math.max(0, Math.ceil(V / LUZ.max) - 1);
          const x = costo[k] + faltan * 1e6 + (faltan ? V : (V - LUZ.ideal) ** 2) + (V < LUZ.min ? 300 : 0) + (i < N ? 8 * c[a + i].lado ** 2 + (c[a + i].angosta ? 2000 : 0) : 0);
          if (x < costo[i]) { costo[i] = x; de[i] = k; }
        }
      }
      const camino = []; for (let i = N; i >= 0; i = de[i]) camino.unshift(i);
      for (let m = 1; m < camino.length; m++) {
        const V = (camino[m] - camino[m - 1]) * PASO, q = c[a + camino[m]]; resumen.luzMax = Math.max(resumen.luzMax, V);
        if (V > LUZ.max) { apoyar(a + camino[m - 1], a + camino[m]); resumen.omitidas += Math.ceil(V / LUZ.max) - 1; const d = c[a + camino[m - 1]]; resumen.vanosLargos.push({ x: Math.round(d.x), z: Math.round(d.z), m: V }); }
        if (camino[m] < N) { pilas.push((q.angosta ? -1 : 1) * Math.round(q.s * 10), Math.round(q.lado * 10)); resumen.pilas++; if (q.angosta) resumen.angostas++; if (q.lado) resumen.desplazadas++; if (Math.abs(V - LUZ.ideal) > 4) resumen.corridas++; }
      }
      a = b;
    }
    return pilas;
  }) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ruta = join(AQUI, 'data/paisaje.json'), datos = JSON.parse(readFileSync(ruta, 'utf8'));
  const mundos = []; for (const r of [AQUI, ...process.argv.slice(2)]) mundos.push(await cargar(resolve(r)));
  const { Paisaje } = await mundos[0].mod('paisaje.js');
  const { pilas, bases, resumen } = colocar(new Paisaje({ hf: mundos[0].hf, data: datos, infra: mundos[0].infra }), mundos, datos.estaciones.map(([x, z]) => [x / 10, z / 10]));
  pilas.forEach((p, i) => { datos.vias[i][2] = p; datos.vias[i][3] = bases[i]; });
  writeFileSync(ruta, JSON.stringify(datos));
  console.log(JSON.stringify(resumen));
}
