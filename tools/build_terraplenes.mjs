// Calcula data/rasante_{hi,lo}.bin: por dónde el camino baja entre vértices de OSM para seguir el terreno (src/carve.js) y, donde hay
// casas, por dónde sube: la recta pasaba por debajo de una loma y la calle quedaba en una zanja.
// Todo cambio que cree un salto, una zanja, una casa con aire bajo el muro o mueva el agua se descarta y ese tramo queda como estaba.
// Uso, desde la raíz del juego: node tools/build_terraplenes.mjs [hi|lo] ...   (repetir si cambian las calles, el relieve o el agua)
import fs from 'node:fs'; import zlib from 'node:zlib';
import { registerHooks } from 'node:module';
import { join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const D = process.env.RAIZ || fileURLToPath(new URL('..', import.meta.url)), CAPA = process.env.CAPA, mod = (f) => import(pathToFileURL(CAPA && fs.existsSync(join(CAPA, 'src', f)) ? join(CAPA, 'src', f) : join(D, 'src', f)).href); // CAPA: carpeta con cambios por probar; ahí queda la salida
globalThis.self = globalThis;
// fuera del navegador, 'three' lo resuelve el import map de index.html
registerHooks({ resolve: (e, c, sigue) => { if (e === 'three') return { url: pathToFileURL(join(D, 'vendor/three.module.min.js')).href, shortCircuit: true }; const f = CAPA && e.startsWith('./') && [CAPA, D].map((r) => join(r, 'src', e.slice(2))).find((r) => fs.existsSync(r)); return f ? { url: pathToFileURL(f).href, shortCircuit: true } : sigue(e, c); } });
const leer = (f) => fs.readFileSync(join(D, 'data', f)), json = (f) => JSON.parse(leer(f));
const gz = (f) => { const b = leer(f); return b[0] === 31 && b[1] === 139 ? new Uint8Array(zlib.gunzipSync(b)) : new Uint8Array(b); };

const PASO = 10;                               // m entre vértices candidatos
const PENDIENTE = [0.08, 0.10, 0.12, 0.15];    // por clase (pav, ter, res, dirt); si la recta ya es más empinada, manda ella
const JUNTO_A_PUENTE = 15;                     // m
const HUECO = 0.5;                             // m: solo se agregan vértices donde el terreno baja más que esto de la recta
const FIEL = 0.4;                              // m: lo que la poligonal agregada puede separarse de ese terreno
const VITRINA = [[-33.4378, -70.6505], [-33.427, -70.61], [-33.433, -70.635], [-33.420, -70.630], [-33.455, -70.595], [-33.52, -70.595], [-33.61, -70.575], [-33.64, -70.353],
  [-33.4405, -70.65091], [-33.4253, -70.6333], [-33.43218, -70.60953], [-33.4567, -70.5937], [-33.5195, -70.5995], [-33.6095, -70.5757], [-33.6410, -70.3520]];

const W = new Function('self', fs.readFileSync(join(D, 'src/worker.js'), 'utf8') + '\nreturn { decodeDem, parcheSuelo, decodeLines, buildNormals, buildMinMax };')({});
const C = await mod('carve.js'), H_ = await mod('heightfield.js'), U = await mod('urban.js'), Z = await mod('zones.js');
const m = json('manifest.json');

// Casas por celda de 32 m: solo donde hay 8 o más en las nueve celdas de alrededor la calle puede subir. En el cerro, un corte es un corte.
const CASAS = 8, celdas = new Map(), k32 = (i, j) => i * 65536 + j;
const conCasas = (x, z) => { let n = 0; const a = Math.floor(x / 32), b = Math.floor(z / 32); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) n += celdas.get(k32(a + i, b + j)) || 0; return n >= CASAS; };
// Qué puntos de un tramo hacen falta: los quiebres (Douglas-Peucker) de "la recta, o el terreno donde va más abajo" (con casas, el terreno
// también donde el eje y las dos orillas van más arriba). p: semiancho de la plataforma.
function quiebres(x0, z0, dx, dz, n, base, p) {
  const l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * (p + 4), nz = (dx / l) * (p + 4);
  const h0 = base(x0, z0), h1 = base(x0 + dx, z0 + dz), h = new Float64Array(n + 1);
  let hondo = 0;
  for (let j = 0; j <= n; j++) {
    const recta = h0 + ((h1 - h0) * j) / n;
    const x = x0 + (dx * j) / n, z = z0 + (dz * j) / n, eje = base(x, z);
    h[j] = eje > recta && conCasas(x, z) ? Math.max(recta, Math.min(eje, base(x + nx, z + nz), base(x - nx, z - nz))) : Math.min(recta, eje); hondo = Math.max(hondo, Math.abs(recta - h[j]));
  }
  const usar = [];
  const partir = (a, b) => {
    let peor = FIEL, q = 0;
    for (let j = a + 1; j < b; j++) { const d = Math.abs(h[j] - h[a] - ((h[b] - h[a]) * (j - a)) / (b - a)); if (d > peor) { peor = d; q = j; } }
    if (q) { partir(a, q); usar.push(q); partir(q, b); }
  };
  if (hondo > HUECO) partir(0, n);
  return usar;
}

// Tramos candidatos de una clase: entre dos anclas, los quiebres y los vértices que solo marcan un cambio de ancho.
function candidatos(c, base) {
  const tramos = [];
  for (let k = 0, e = 1; k < c.types.length; k = e) {
    for (e = k + 1; e < c.types.length && c.sigue && c.sigue[e]; e++);
    let regs = [];
    for (let j = k; j < e; j++) {
      const o = c.offsets[j], n = c.offsets[j + 1] - o;
      for (let i = 0; i < n - 1; i++) {
        const x0 = c.coords[(o + i) * 2], z0 = c.coords[(o + i) * 2 + 1], dx = c.coords[(o + i) * 2 + 2] - x0, dz = c.coords[(o + i) * 2 + 3] - z0;
        const q = Math.ceil(Math.hypot(dx, dz) / PASO);
        if (q > 1) for (const p of quiebres(x0, z0, dx, dz, q, base, c.types[j] / 20 + 1)) regs.push({ j, i, t: Math.round((p / q) * 1e6), x: x0 + (dx * p) / q, z: z0 + (dz * p) / q });
        const fin = i + 1 === n - 1, corte = fin && j + 1 < e && c.sigue[j + 1] & 2;
        if (corte) regs.push({ j, i: i + 1, t: 0, x: x0 + dx, z: z0 + dz });
        else if (i + 1 < n - 1 || (fin && (j + 1 < e || j + 1 === e))) { // vértice de OSM: ancla, cierra el tramo
          if (regs.length) tramos.push(regs);
          regs = [];
        }
      }
    }
    if (regs.length) tramos.push(regs);
  }
  return tramos;
}

// La bajada de cada punto se calcula dentro del armado del tallado, con las cotas del perfil ya puestas.
function calcular(c, kind, P, H, v0) {
  const G = PENDIENTE[kind], salida = [];
  for (let k = 0, e = 1; k < c.types.length; k = e) {
    for (e = k + 1; e < c.types.length && c.sigue && c.sigue[e]; e++);
    const idx = [], ancla = [];
    for (let j = k; j < e; j++) {
      if (j > k && c.sigue[j] & 2) ancla[ancla.length - 1] = false;
      for (let i = c.offsets[j] + (j > k ? 1 : 0); i < c.offsets[j + 1]; i++) { idx.push(v0 + i); ancla.push(!c.nuevo[i]); }
      if (j > k) { const i = c.offsets[j]; H[v0 + i] = H[v0 + c.offsets[j] - 1]; }
    }
    const n = idx.length, s = new Float64Array(n);
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(P[idx[i] * 2] - P[idx[i - 1] * 2], P[idx[i] * 2 + 1] - P[idx[i - 1] * 2 + 1]);
    for (let a = 0, b = 1; b < n; b++) {
      if (!ancla[b] && b < n - 1) continue;
      const h0 = H[idx[a]], h1 = H[idx[b]], L = s[b] - s[a] || 1;
      for (let i = a + 1; i < b; i++) {
        const local = idx[i] - v0; if (!(c.baja[local] >= 0)) continue;
        const x = P[idx[i] * 2], z = P[idx[i] * 2 + 1], recta = h0 + (h1 - h0) * ((s[i] - s[a]) / L);
        // un vértice que solo marca un cambio de ancho llega aquí ya puesto en la recta (Carve.build): su cota es la del terreno
        const suelo = c.nuevo[local] ? H[idx[i]] : this.base(x, z), puente = this._bridgeGap(x, z) < JUNTO_A_PUENTE, sube = !puente && suelo > recta && conCasas(x, z);
        const y = sube ? Math.max(recta, Math.min(suelo, h0 + G * (s[i] - s[a]), h1 + G * (s[b] - s[i]))) : Math.min(recta, puente ? recta : Math.max(suelo, h0 - G * (s[i] - s[a]), h1 - G * (s[b] - s[i])));
        salida[local] = recta - y; H[idx[i]] = y; this.sube[idx[i]] = recta - y;
      }
      a = b;
    }
    for (let j = k + 1; j < e; j++) { const i = v0 + c.offsets[j]; H[i] = H[i - 1]; this.sube[i] = this.sube[i - 1]; }
  }
  this.bajadas[kind] = salida;
}

for (const f of fs.readdirSync(join(D, 'data/zones/bin'))) {
  const [i, j] = f.slice(0, -4).split('_').map(Number), S = m.zones.size, d = Z.decodeZone(gz('zones/bin/' + f), f.replace('.bin', ''), S);
  for (let n = 0; n < d.bld.length; n += 6) { const k = k32(Math.floor(d.bld[n] / 32), Math.floor(d.bld[n + 1] / 32)); celdas.set(k, (celdas.get(k) || 0) + 1); }
}
async function hacer(calidad) {
  const tier = m.tiers[calidad], zonasU = [].concat(m.urban || []).map((f) => json(f));
  const dem = (file, tx, tz, suelo) => {
    const d = W.decodeDem(gz(file)), { q, w, h } = d; let step = d.step;
    if (step === 0.5) { step = 0.125; for (let k = 0; k < q.length; k++) q[k] *= 4; }
    for (const p of suelo || []) if (p) W.parcheSuelo(q, w, h, step, tx, tz, p);
    return { q, w, h, step, normals: W.buildNormals(q, w, h, step, tx, tz), ...W.buildMinMax(q, w, h) };
  };
  const core = dem(tier.dem, m.core.sizeX / tier.w, m.core.sizeZ / tier.h, zonasU.map((u) => u.suelo));
  const ctx = dem(m.ctx.dem, m.ctx.sizeX / m.ctx.demSize.w, m.ctx.sizeZ / m.ctx.demSize.h);
  const lines = W.decodeLines(gz(m.lines));
  for (const s of (m.streets || []).filter((s) => s.tiers.includes(calidad))) Object.assign(lines, W.decodeLines(gz(s.file)));
  try { const P = json('pistas.json'); for (const [n, p] of Object.entries(P)) if (lines[n] && lines[n].types.length === p.n) lines[n].pistas = p.v; } catch {}
  const conAgua = fs.existsSync(join(D, 'data/aguas.json'));
  if (conAgua) (await mod('aguas.js')).sumarAguas(lines, json('aguas.json'));
  const infra = m.infra ? json(m.infra) : null;
  const hf = new H_.Heightfield(m, core, ctx, H_.makeNoise());
  const rects = zonasU.map(({ rect: [x0, z0, x1, z1] }) => ({ x0, z0, x1, z1, drop: U.DROP }));
  const enUrbano = (x, z) => rects.some((r) => x > r.x0 && z > r.z0 && x < r.x1 && z < r.z1);
  hf.urban = { dentro: enUrbano, suelo: (x, z) => hf.base(x, z), tapa: () => false };
  const strip = (d) => ({ q: d.q, w: d.w, h: d.h, step: d.step });
  const baseF = C.makeBase(m, strip(core), strip(ctx));
  const armar = (terr) => {
    const cl = {};
    for (const [kind, k] of C.CLASSES.entries()) if (lines[k]) cl[k] = terr && terr[kind] ? { ...lines[k], terr: terr[kind] } : lines[k];
    return C.Carve.build({ lines: cl, bridges: infra && infra.bridges, manifest: { core: m.core, ctx: m.ctx }, base: baseF, flat: rects.map((r) => ({ ...r })) });
  };
  const enteros = (regs) => { const v = new Int32Array(regs.length * 4); regs.forEach((r, i) => v.set([r.j, r.i, r.t, r.cm], i * 4)); return v; };

  // ---- candidatos y sus bajadas
  const tramos = [], porClase = [];
  for (let kind = 0; kind < 4; kind++) {
    const c = lines[C.CLASSES[kind]]; if (!c) continue;
    const T = candidatos(c, baseF.base), regs = T.flat().sort((a, b) => a.j - b.j || a.i - b.i || a.t - b.t);
    regs.forEach((r) => (r.cm = 0));
    porClase[kind] = regs;
    for (const t of T) tramos.push({ kind, regs: t, fuera: false });
  }
  const A = armar(null);
  const original = C.Carve.prototype._seguir;
  C.Carve.prototype._seguir = function (c, kind, P, H, v0) { (this.bajadas ||= []); calcular.call(this, c, kind, P, H, v0); };
  const primero = armar(porClase.map((r) => r && enteros(r)));
  C.Carve.prototype._seguir = original;
  porClase.forEach((regs, kind) => {
    if (!regs) return;
    const b = primero.bajadas[kind].filter((v) => v !== undefined);
    if (b.length !== regs.length) throw new Error(`clase ${kind}: ${b.length} bajadas para ${regs.length} puntos`);
    regs.forEach((r, i) => (r.cm = Math.round(b[i] * 100)));
  });
  // los tramos que se mueven menos de 20 cm no se guardan: no se nota y el archivo pesa la mitad
  for (const t of tramos) if (!t.regs.some((r) => Math.abs(r.cm) > 20)) t.fuera = true;
  const elegidos = () => {
    const por = [];
    for (const t of tramos) if (!t.fuera) (por[t.kind] ||= []).push(...t.regs);
    return por.map((regs) => regs && enteros(regs.sort((a, b) => a.j - b.j || a.i - b.i || a.t - b.t)));
  };

  // ---- quién está cerca de qué
  const celda = (x, z) => Math.floor(x / 64) * 65536 + Math.floor(z / 64), indice = new Map();
  for (const t of tramos) {
    if (t.fuera) continue;
    const c = lines[C.CLASSES[t.kind]];
    t.segs = [];
    const vistos = new Set();
    for (const r of t.regs) {
      const o = c.offsets[r.j] + r.i;
      const lados = r.t ? [o] : [o - 1, o];
      // un vértice que solo marca un cambio de ancho también toca el primer tramo de la línea que sigue
      if (!r.t && o + 1 === c.offsets[r.j + 1] && r.j + 1 < c.types.length) lados.push(o + 1);
      for (const s of lados) {
        const j = s < c.offsets[r.j + 1] ? r.j : r.j + 1;
        if (s < c.offsets[j] || s + 1 >= c.offsets[j + 1] || vistos.has(s)) continue;
        vistos.add(s);
        const seg = [c.coords[s * 2], c.coords[s * 2 + 1], c.coords[s * 2 + 2], c.coords[s * 2 + 3]];
        t.segs.push(seg);
        const L = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]), n = Math.max(1, Math.ceil(L / 32));
        for (let q = 0; q <= n; q++) { const k = celda(seg[0] + ((seg[2] - seg[0]) * q) / n, seg[1] + ((seg[3] - seg[1]) * q) / n); let l = indice.get(k); if (!l) indice.set(k, (l = new Set())); l.add(t); }
      }
    }
  }
  const distancia = (t, x, z) => Math.min(...t.segs.map(([ax, az, bx, bz]) => { const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9))); return Math.hypot(x - ax - ex * u, z - az - ez * u); }));
  const cerca = (x, z, R) => {
    const out = new Set(), k = Math.ceil((R + 32) / 64);
    for (let i = Math.floor(x / 64) - k; i <= Math.floor(x / 64) + k; i++) for (let j = Math.floor(z / 64) - k; j <= Math.floor(z / 64) + k; j++)
      for (const t of indice.get(i * 65536 + j) || []) if (!t.fuera && distancia(t, x, z) < R) out.add(t);
    return [...out];
  };

  // ---- edificios
  const casas = [];
  for (const f of fs.readdirSync(join(D, 'data/zones/bin'))) {
    const d = Z.decodeZone(gz('zones/bin/' + f), f.replace('.bin', ''), m.zones.size);
    for (let n = 0; n < d.bld.length; n += 6) {
      const x = d.bld[n], z = d.bld[n + 1]; if (enUrbano(x, z)) continue;
      const L = d.bld[n + 2] / 2, Wd = d.bld[n + 3] / 2, co = Math.cos(d.bld[n + 4]), si = Math.sin(d.bld[n + 4]);
      casas.push({ x, z, pt: [[0, 0], [L, Wd], [-L, Wd], [L, -Wd], [-L, -Wd]].map(([p, q]) => [x + co * p + si * q, z - si * p + co * q]), faldon: (Math.max(1, d.bld[n + 5]) * 2.9 + 0.3) * 0.5 / 2.7 });
    }
  }
  const vitrina = VITRINA.map(([la, lo]) => [(lo - m.core.west) * m.mPerDegLon, (m.core.north - la) * m.mPerDegLat]);
  const enVitrina = (x, z) => vitrina.some(([a, b]) => Math.hypot(x - a, z - b) < 1000);

  // ---- revisión: lo que el cambio crea y antes no estaba. Solo en los bloques marcados.
  const h = (carve, x, z) => { hf.carve = carve; return hf.height(x, z, true); };
  const k128 = (x, z) => Math.floor(x / 128) * 8192 + Math.floor(z / 128);
  const revisar = (B, marca) => {
    const malos = [], alA = (x, z) => h(A, x, z), alB = (x, z) => h(B, x, z);
    const antesCerca = (x, z, ux, uz, nx, nz, hw) => { let g = 0; for (const o of [-0.7, 0, 0.7]) { let y = null; for (let d = -15; d <= 15; d++) { const t = alA(x + ux * d + nx * o * hw, z + uz * d + nz * o * hw); if (y !== null) g = Math.max(g, Math.abs(t - y)); y = t; } } return g; };
    const zanjaCerca = (x, z, ux, uz, nx, nz, lado) => { let q = -99; for (let d = -15; d <= 15; d += 3) { const a = x + ux * d, b = z + uz * d; q = Math.max(q, Math.min(alA(a + nx * lado, b + nz * lado), alA(a - nx * lado, b - nz * lado)) - alA(a, b)); } return q; };
    for (let s = 0; s < A.segV.length; s++) {
      const kind = A.segK[s];
      const v = A.segV[s], ax = A.P[v * 2], az = A.P[v * 2 + 1], ex = A.P[v * 2 + 2] - ax, ez = A.P[v * 2 + 3] - az, L = Math.hypot(ex, ez); if (L < 1) continue;
      let toca = marca.has(k128(ax + ex, az + ez)); for (let d = 0; d <= L && !toca; d += 64) toca = marca.has(k128(ax + (ex * d) / L, az + (ez * d) / L));
      if (!toca) continue;
      const ux = ex / L, uz = ez / L, nx = -uz, nz = ux;
      if (kind >= 4) { // ríos y canales: ni el eje ni las orillas se mueven
        if (!conAgua) continue;
        const w = Math.max(1, A.segPlat[s]);
        for (let d = 0; d <= L; d += 4) for (const o of [0, -w, w, -w - 3, w + 3]) {
          const x = ax + ux * d + nx * o, z = az + uz * d + nz * o;
          if (marca.has(k128(x, z)) && Math.abs(alB(x, z) - alA(x, z)) > 0.05) malos.push([x, z, 'agua']);
        }
        continue;
      }
      const lado = A.segPlat[s] + 7, hw = Math.max(1, A.segPlat[s] - 1.2), n = Math.ceil(L), ds = L / n;
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const x = ax + ux * ds * i, z = az + uz * ds * i;
        if (enUrbano(x, z) || !marca.has(k128(x, z))) { prev = null; continue; }
        const cur = [-0.7, 0, 0.7].map((o) => [alA(x + nx * o * hw, z + nz * o * hw), alB(x + nx * o * hw, z + nz * o * hw)]);
        if (prev) {
          let ga = 0, gb = 0;
          for (let c = 0; c < 3; c++) { ga = Math.max(ga, Math.abs(cur[c][0] - prev[c][0]) / ds); gb = Math.max(gb, Math.abs(cur[c][1] - prev[c][1]) / ds); }
          // en la vitrina, todo salto nuevo; fuera, los de más de 1 m por metro
          if (gb > ga + 0.2 && gb > (enVitrina(x, z) ? 0.35 : 1) && gb > antesCerca(x, z, ux, uz, nx, nz, hw) + 0.2) malos.push([x, z, 'salto']);
        }
        if (i % 4 === 0 && i < n) {
          const par = (s2) => [alA(x + nx * s2, z + nz * s2), alB(x + nx * s2, z + nz * s2)];
          const c = cur[1], I = par(lado), De = par(-lado);
          const za = Math.min(I[0], De[0]) - c[0], zb = Math.min(I[1], De[1]) - c[1];
          if (Math.max(I[1], De[1]) - c[1] < -1 && Math.max(I[0], De[0]) - c[0] >= -1 && c[1] > c[0] + 0.1) malos.push([x, z, 'terraplen']); // subió más que sus dos orillas
          if (zb > 1 && za <= 1 && zb > zanjaCerca(x, z, ux, uz, nx, nz, lado) + 0.5) malos.push([x, z, 'zanja']);
        }
        prev = cur;
      }
    }
    for (const c of casas) {
      if (!marca.has(k128(c.x, c.z))) continue;
      const aire = [A, B].map((J) => { const hs = c.pt.map(([p, q]) => h(J, p, q)); return hs[0] - 0.5 - Math.min(...hs) - c.faldon; });
      if (aire[1] > 0.05 && aire[0] <= 0.05) malos.push([c.x, c.z, 'casa']);
    }
    return malos;
  };
  const marcar = (marca, lista, r) => { for (const t of lista) for (const [ax, az, bx, bz] of t.segs) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 64) || 1; for (let q = 0; q <= n; q++) { const x = ax + ((bx - ax) * q) / n, z = az + ((bz - az) * q) / n; for (let dx = -r; dx <= r; dx += 64) for (let dz = -r; dz <= r; dz += 64) marca.add(k128(x + dx, z + dz)); } } };

  let marca = new Set();
  marcar(marca, tramos.filter((t) => !t.fuera), 64);
  const veces = new Map(), total = tramos.filter((t) => !t.fuera).length;
  for (let vuelta = 1; vuelta <= 12; vuelta++) {
    const t0 = Date.now(), B = armar(elegidos()), malos = revisar(B, marca);
    const cuenta = {}; for (const q of malos) cuenta[q[2]] = (cuenta[q[2]] || 0) + 1;
    console.log(calidad, 'vuelta', vuelta, JSON.stringify(cuenta), 'bloques', marca.size, Math.round((Date.now() - t0) / 1000) + ' s');
    if (!malos.length) break;
    const quitar = new Set(), sinTramo = [];
    for (const [x, z, tipo] of malos) {
      // mientras un sitio siga mal, se amplía el radio de lo que vuelve a como estaba
      const k = tipo + celda(x, z), n = veces.get(k) || 0;
      let R = [12, 20, 32, 48, 80][Math.min(4, n)], l = cerca(x, z, R);
      while (!l.length && R < 120) l = cerca(x, z, (R *= 2));
      if (!l.length) sinTramo.push([Math.round(x), Math.round(z), tipo]);
      for (const t of l) { quitar.add(t); if (!t.porque) t.porque = tipo; }
    }
    for (const k of new Set(malos.map(([x, z, tipo]) => tipo + celda(x, z)))) veces.set(k, (veces.get(k) || 0) + 1);
    if (!quitar.size) { console.log(calidad, 'sin tramo que quitar', sinTramo.length, JSON.stringify(sinTramo.slice(0, 10))); break; }
    marca = new Set();
    marcar(marca, quitar, 64);
    for (const [x, z] of malos) marca.add(k128(x, z));
    // un tramo que sube y molesta queda primero a la mitad; si sigue mal, o si solo baja, vuelve a como estaba
    let mitad = 0;
    for (const t of quitar) if (!t.mitad && t.regs.some((r) => r.cm < -30)) { t.mitad = true; mitad++; for (const r of t.regs) if (r.cm < 0) r.cm = Math.round(r.cm / 2); } else t.fuera = true;
    console.log(calidad, 'tramos que vuelven a como estaban', quitar.size - mitad, 'a la mitad', mitad);
  }

  if (process.env.LISTA) fs.writeFileSync(process.env.LISTA, JSON.stringify(tramos.filter((t) => t.segs && (t.fuera || t.mitad)).map((t) => [t.kind, t.fuera ? 0 : 1, t.porque || '', t.segs[0].map(Math.round)])));
  const por = elegidos(), trozos = [];
  por.forEach((v, kind) => { if (!v) return; const c = lines[C.CLASSES[kind]]; 
    const n = v.length / 4, col = [new Int16Array(n), new Int16Array(n), new Uint16Array(n), new Int16Array(n)];
    for (let i = 0, l = 0, j = 0; i < n; i++) { // por columnas y con diferencias: pesa 40 % menos
      const [a, b, t, cm] = v.subarray(i * 4, i * 4 + 4); if (a - l > 32767 || Math.abs(cm) > 32767 || b > 32767) throw new Error('no cabe en 16 bits');
      col[0][i] = a - l; col[1][i] = a !== l || !i ? b : b - j; col[2][i] = Math.round(t / 100); col[3][i] = cm; l = a; j = b;
    }
    trozos.push(Int32Array.of(kind, c.types.length, c.coords.length / 2, n), ...col);
  });
  const bin = zlib.gzipSync(Buffer.concat(trozos.map((v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength))), { level: 9 });
  fs.writeFileSync(join(CAPA || D, `data/rasante_${calidad}.bin`), bin);
  console.log(calidad, 'tramos que se mueven', tramos.filter((t) => !t.fuera).length, 'de', total, 'bytes', bin.length);
}

for (const calidad of process.argv.length > 2 ? process.argv.slice(2) : ['hi', 'lo']) await hacer(calidad);
