// Mide los pasos sobre nivel con el código y los datos reales del juego, sin navegador.
//   node tools/puentes/mide.mjs [--sin] [--salida archivo.json] [--antes antes.json]     (--sin: como con ?puentes=0)
// Definiciones en CRITERIO.md. La búsqueda de cruces es propia (parte de las líneas del juego, no del código que se mide).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montar, sha } from '../huella/arnes.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SIN = process.argv.includes('--sin'), iS = process.argv.indexOf('--salida'), SALIDA = iS > 0 ? process.argv[iS + 1] : null;
const J = await montar({ repo: REPO, busqueda: SIN ? '?puentes=0' : '' });
const { infra, hf, data, manifest, THREE } = J;
const { Carve, makeBase, CLASSES } = await import(pathToFileURL(path.join(REPO, 'src/carve.js')).href);
const lineas = {}; for (const k of CLASSES) if (data.lines[k]) lineas[k] = data.lines[k];
const urbano = data.urban ? data.urban.map(({ rect: [x0, z0, x1, z1] }) => ({ x0, z0, x1, z1, drop: 0.35 })) : null;
const t0 = performance.now();
hf.carve = Carve.build({ lines: lineas, bridges: data.infra.bridges, manifest, base: makeBase(manifest, data.core, data.ctx), flat: urbano });

// ---------- índices propios de calzadas y de agua ----------
const C = 64, clave = (i, j) => i * 100000 + j;
function indice(lista) { // lista de [x0, z0, x1, z1, hw, id]
  const m = new Map();
  for (const t of lista) {
    const n = Math.max(1, Math.ceil(Math.hypot(t[2] - t[0], t[3] - t[1]) / 32)), vistos = new Set();
    for (let k = 0; k <= n; k++) {
      const k2 = clave(Math.floor((t[0] + ((t[2] - t[0]) * k) / n) / C), Math.floor((t[1] + ((t[3] - t[1]) * k) / n) / C));
      if (!vistos.has(k2)) { vistos.add(k2); if (!m.has(k2)) m.set(k2, []); m.get(k2).push(t); }
    }
  }
  return (x0, z0, x1, z1) => {
    const s = new Set();
    for (let i = Math.floor((Math.min(x0, x1) - 40) / C); i <= Math.floor((Math.max(x0, x1) + 40) / C); i++)
      for (let j = Math.floor((Math.min(z0, z1) - 40) / C); j <= Math.floor((Math.max(z0, z1) + 40) / C); j++) for (const t of m.get(clave(i, j)) || []) s.add(t);
    return s;
  };
}
const segmentos = (clases) => {
  const out = [];
  for (const n of clases) {
    const c = data.lines[n]; if (!c) continue;
    for (let k = 0; k < c.types.length; k++) {
      if (n === 'canal' && c.tapado && c.tapado[k]) continue;
      for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) out.push([c.coords[i * 2], c.coords[i * 2 + 1], c.coords[i * 2 + 2], c.coords[i * 2 + 3], c.types[k] / 20, out.length]);
    }
  }
  return out;
};
const calzadas = indice(segmentos(['pav', 'ter', 'res', 'dirt'])), agua = indice(segmentos(['river', 'canal']));
const dSeg = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9))); return Math.hypot(x - ax - ex * t, z - az - ez * t); };
function corte(ax, az, bx, bz, cx, cz, dx, dz) { // [t en ab, u en cd] o null
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / d, u = ((cx - ax) * rz - (cz - az) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

// ---------- puentes: perfil original (eje de OSM) y puentes que no se tocan ----------
const P = infra.bridges.map((b, i) => {
  const p = b.pts, seg = []; let s = 0;
  for (let k = 0; k + 3 < p.length; k += 2) { const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if (l < 0.05) continue; seg.push({ ax: p[k], az: p[k + 1], bx: p[k + 2], bz: p[k + 3], s, l }); s += l; }
  const n = p.length, mx = (p[0] + p[n - 2]) / 2, mz = (p[1] + p[n - 1]) / 2, lat = manifest.core.north - mz / manifest.mPerDegLat, lon = manifest.core.west + mx / manifest.mPerDegLon;
  let conAgua = false;
  for (const q of seg) for (const t of agua(q.ax, q.az, q.bx, q.bz)) if (corte(q.ax, q.az, q.bx, q.bz, t[0], t[1], t[2], t[3])) conAgua = true;
  return { b, i, seg, L: s, foot: b.foot, conAgua, cajon: lat < -33.57 && lon > -70.45, estilo: !!b.style, lat, lon, x: mx, z: mz };
});
const puentes = indice(P.flatMap((q) => q.seg.map((t) => [t.ax, t.az, t.bx, t.bz, q.b.hw, q.i])));
const arriba = (a, b) => (a.foot !== b.foot ? a.foot : a.L !== b.L ? a.L > b.L : a.i > b.i); // ¿a pasa sobre b?

// Estaciones del perfil que dibuja el juego, con distancia acumulada.
const perfil = (q) => infra._profile(q.b);
function yEn(st, x, z) { // cota del tablero en el punto del eje más cercano
  let d = 1e9, y = 0;
  for (let i = 0; i + 1 < st.length; i++) {
    const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-9))), e = Math.hypot(x - a.x - ex * t, z - a.z - ez * t);
    if (e < d) { d = e; y = a.y + (c.y - a.y) * t; }
  }
  return { y, d };
}
const espesor = (q) => (q.b.elev ? q.b.elev.T : q.foot ? 0.3 : Math.min(2.2, Math.max(0.9, q.b.L / 26)));

// ---------- cruces (sobre el eje de OSM) ----------
const cruces = [];
for (const q of P) {
  const vistos = [];
  for (const s of q.seg) {
    const tx = (s.bx - s.ax) / s.l, tz = (s.bz - s.az) / s.l;
    for (const t of calzadas(s.ax, s.az, s.bx, s.bz)) {
      const c = corte(s.ax, s.az, s.bx, s.bz, t[0], t[1], t[2], t[3]); if (!c) continue;
      const l = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1, ux = (t[2] - t[0]) / l, uz = (t[3] - t[1]) / l;
      if (Math.abs(tx * uz - tz * ux) < 0.342) continue; // menos de 20°: es él mismo o su continuación
      const sc = s.s + c[0] * s.l; if (sc < 2 || sc > q.L - 2) continue;
      // unida al puente en un nodo: es un empalme, no un cruce
      if ([[t[0], t[1]], [t[2], t[3]]].some(([x, z]) => q.seg.some((w) => dSeg(x, z, w.ax, w.az, w.bx, w.bz) < 0.7))) continue;
      const x = s.ax + (s.bx - s.ax) * c[0], z = s.az + (s.bz - s.az) * c[0];
      // ¿es el pintado de otro puente?
      let otro = false;
      for (const w of puentes(x, z, x, z)) {
        if (w[5] === q.i || dSeg(x, z, w[0], w[1], w[2], w[3]) > w[4] + 1.5) continue;
        const m = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1; if (Math.abs(((w[2] - w[0]) / m) * ux + ((w[3] - w[1]) / m) * uz) > 0.94) otro = true;
      }
      if (otro || vistos.some((v) => Math.abs(v - sc) < 1)) continue;
      vistos.push(sc); cruces.push({ q, x, z, hw: t[4], ux, uz, tipo: 'calzada' });
    }
    for (const w of puentes(s.ax, s.az, s.bx, s.bz)) {
      const o = P[w[5]]; if (o === q || !arriba(q, o)) continue;
      const c = corte(s.ax, s.az, s.bx, s.bz, w[0], w[1], w[2], w[3]); if (!c) continue;
      const l = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, ux = (w[2] - w[0]) / l, uz = (w[3] - w[1]) / l;
      if (Math.abs(tx * uz - tz * ux) < 0.342) continue;
      const sc = s.s + c[0] * s.l; if (sc < 2 || sc > q.L - 2) continue;
      const x = s.ax + (s.bx - s.ax) * c[0], z = s.az + (s.bz - s.az) * c[0];
      // unidos en un nodo: empalme
      if (q.seg.some((k) => o.seg.some((m) => [[k.ax, k.az], [k.bx, k.bz]].some(([a, b]) => Math.hypot(a - x, b - z) < 0.7 && (Math.hypot(m.ax - x, m.az - z) < 0.7 || Math.hypot(m.bx - x, m.bz - z) < 0.7))))) continue;
      if (vistos.some((v) => Math.abs(v - sc) < 1)) continue;
      vistos.push(sc); cruces.push({ q, o, x, z, hw: w[4], ux, uz, tipo: 'puente' });
    }
  }
}
for (const c of cruces) {
  const deck = yEn(perfil(c.q), c.x, c.z).y, piso = c.tipo === 'puente' ? yEn(perfil(c.o), c.x, c.z).y : hf.height(c.x, c.z, true);
  c.libre = deck - espesor(c.q) - piso;
}

// ---------- escalones, pilares, triángulos ----------
let escalones = [], pilaresEnCalzada = [];
for (const q of P) {
  const st = perfil(q);
  for (let i = 0; i + 1 < st.length; i++) {
    const a = st[i], c = st[i + 1], d = Math.hypot(c.x - a.x, c.z - a.z), paso = Math.abs(c.y - a.y) * Math.min(1, 0.5 / (d || 1e-9));
    if (paso > 0.35) escalones.push({ i: q.i, donde: 'tablero', paso, lat: q.lat, lon: q.lon });
  }
  if (!q.b.elev) continue;
  // puntas de los accesos: o llegan al suelo, o siguen en otro puente a la misma cota
  for (const e of [st[0], st[st.length - 1]]) {
    let mejor = e.y - hf.height(e.x, e.z, true) - 0.14;
    for (const w of puentes(e.x, e.z, e.x, e.z)) if (w[5] !== q.i && dSeg(e.x, e.z, w[0], w[1], w[2], w[3]) < 0.7) mejor = Math.min(mejor, Math.abs(yEn(perfil(P[w[5]]), e.x, e.z).y - e.y));
    // o la punta queda sobre otro tablero a la misma cota (ahí se juntan dos accesos)
    if (mejor > 0.35) for (const j of [...q.b.pares.map((o) => o.id), ...[...puentes(e.x, e.z, e.x, e.z)].map((w) => w[5])]) { if (j === q.i) continue; const o = P[j], r = yEn(perfil(o), e.x, e.z); if (r.d <= o.b.hw + o.b.walk) mejor = Math.min(mejor, Math.abs(r.y - e.y)); }
    if (mejor > 0.35) escalones.push({ i: q.i, donde: 'punta', paso: mejor, lat: q.lat, lon: q.lon });
  }
  // pilares: las cuatro esquinas y el centro de cada uno, contra toda calzada que no sea el pintado del propio puente
  for (const k of q.b.elev.pilas) for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = k.x + k.tx * a * k.la - k.tz * b * k.an, z = k.z + k.tz * a * k.la + k.tx * b * k.an;
    for (const t of calzadas(x, z, x, z)) {
      if (dSeg(x, z, t[0], t[1], t[2], t[3]) > t[4]) continue;
      const l = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1, ux = (t[2] - t[0]) / l, uz = (t[3] - t[1]) / l;
      // ¿es lo pintado bajo el propio puente? El punto de la calzada frente al pilar cae sobre el eje y corre paralelo
      const k2 = Math.max(0, Math.min(1, ((x - t[0]) * ux + (z - t[1]) * uz) / l)), cx = t[0] + (t[2] - t[0]) * k2, cz = t[1] + (t[3] - t[1]) * k2;
      const sobre = (ejes, ancho) => ejes.some((e, j) => { const f = ejes[j + 1]; if (!f) return false; const n = Math.hypot(f.x - e.x, f.z - e.z) || 1; return Math.abs(((f.x - e.x) * ux + (f.z - e.z) * uz) / n) > 0.9 && dSeg(cx, cz, e.x, e.z, f.x, f.z) < ancho; });
      let propio = sobre(st, 2);
      for (const w of puentes(cx, cz, cx, cz)) { const o = P[w[5]]; if (!propio && o !== q && o.b.elev && sobre(perfil(o), o.b.hw)) propio = true; } // ídem, de otro puente elevado
      if (!propio) { pilaresEnCalzada.push({ i: q.i, x, z, lat: q.lat, lon: q.lon }); break; }
    }
  }
}
// pilares en el agua o en la orilla (el ancho del cauce más 1,5 m de muro)
const pilaresEnAgua = [];
for (const q of P) { if (!q.b.elev) continue; for (const k of q.b.elev.pilas) for (const t of agua(k.x, k.z, k.x, k.z)) if (dSeg(k.x, k.z, t[0], t[1], t[2], t[3]) < t[4] + 1.5) { pilaresEnAgua.push({ i: q.i, x: k.x, z: k.z }); break; } }
// puentes unidos (la punta de uno sobre un vértice de otro): los dos tableros deben llegar a la misma cota
for (const q of P) {
  const st = perfil(q), p = q.b.pts;
  for (const fin of [0, 1]) {
    const x = p[fin ? p.length - 2 : 0], z = p[fin ? p.length - 1 : 1]; let mejor = Infinity, hay = false, toca = !!q.b.elev;
    for (const w of puentes(x, z, x, z)) {
      const o = P[w[5]]; if (o === q || o.foot !== q.foot || !(Math.hypot(w[0] - x, w[1] - z) < 0.7 || Math.hypot(w[2] - x, w[3] - z) < 0.7)) continue;
      hay = true; toca ||= !!o.b.elev; mejor = Math.min(mejor, Math.abs(yEn(perfil(o), x, z).y - yEn(st, x, z).y));
    }
    if (hay && toca && mejor > 0.35) escalones.push({ i: q.i, donde: 'unión', paso: mejor, lat: q.lat, lon: q.lon });
  }
}

// accesos nuevos (lo que el perfil agrega fuera del trazado de OSM) que cruzan una calzada a poca altura
const accesosBajos = [];
for (const q of P) {
  if (!q.b.elev) continue;
  const st = perfil(q), enEje = (x, z) => q.seg.some((w) => dSeg(x, z, w.ax, w.az, w.bx, w.bz) < 1);
  for (let i = 0; i + 1 < st.length; i++) {
    const a = st[i], c = st[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, tx = (c.x - a.x) / l, tz = (c.z - a.z) / l;
    for (const t of calzadas(a.x, a.z, c.x, c.z)) {
      const k = corte(a.x, a.z, c.x, c.z, t[0], t[1], t[2], t[3]); if (!k) continue;
      const m = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1; if (Math.abs(tx * (t[3] - t[1]) - tz * (t[2] - t[0])) / m < 0.5) continue;
      const x = a.x + (c.x - a.x) * k[0], z = a.z + (c.z - a.z) * k[0]; if (enEje(x, z)) continue;
      const alto = a.y + (c.y - a.y) * k[0] - hf.height(x, z, true);
      if (alto > 0.8 && alto - q.b.elev.T < 4.5) accesosBajos.push({ i: q.i, foot: q.foot, alto: +alto.toFixed(1), hw: t[4], x: +x.toFixed(1), z: +z.toFixed(1), lat: q.lat, lon: q.lon });
    }
  }
}

// caminata: ida por el eje de cada paso elevado con la regla del jugador (player.js: se sube al tablero si viene a
// menos de 1,3 m bajo él) y el deckAt del juego. Cuenta los saltos de más de 0,35 m y las veces que se sale del tablero.
const caminata = [];
for (const q of P) {
  if (!q.b.elev) continue;
  const st = perfil(q);
  for (const orden of [st, st.slice().reverse()]) {
    let y = Math.max(hf.height(orden[0].x, orden[0].z, true), orden[0].y), mal = null;
    for (let i = 0; i + 1 < orden.length && !mal; i++) {
      const a = orden[i], c = orden[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 0.25));
      for (let k = 1; k <= n; k++) {
        const x = a.x + ((c.x - a.x) * k) / n, z = a.z + ((c.z - a.z) * k) / n, g = hf.height(x, z, true), d = infra.deckAt(x, z, undefined, undefined, y + 1.3), ny = d > g && y > d - 1.3 ? d : g, eje = a.y + ((c.y - a.y) * k) / n;
        if (Math.abs(ny - y) > 0.35) { mal = { i: q.i, salto: +(ny - y).toFixed(2), lat: q.lat, lon: q.lon }; break; }
        if (eje - ny > 1) { mal = { i: q.i, fuera: +(eje - ny).toFixed(2), lat: q.lat, lon: q.lon }; break; }
        y = ny;
      }
    }
    if (mal) { caminata.push(mal); break; }
  }
}

let tris = 0;
const porTrozo = new Map();
for (const [k, f] of infra.features) { const c = infra._build(k, f); tris += c.tris; porTrozo.set(k, c.objects.length); }

const bajos = cruces.filter((c) => c.libre < 4.5);
// intocables: solo cruzan agua (sin calzada ni puente debajo), Cajón del Maipo o relevados a mano (CRITERIO2.md)
const conCruce = new Set(cruces.map((c) => c.q));
const agua45 = P.filter((q) => (q.conAgua && !conCruce.has(q)) || q.cajon || q.estilo).map((q) => [q.i, sha(perfil(q).map((e) => [e.x, e.z, e.y].map((v) => v.toFixed(3))))]);
const res = {
  puentes: P.length, peatonales: P.filter((q) => q.foot).length, noSeTocan: agua45.length, elevados: P.filter((q) => q.b.elev).length,
  cruces: cruces.length, crucesPuente: cruces.filter((c) => c.tipo === 'puente').length, bajos: bajos.length,
  bajosPeatonal: bajos.filter((c) => c.q.foot).length, bajosVehicular: bajos.filter((c) => !c.q.foot).length,
  bajosEnIntocables: bajos.filter((c) => c.q.conAgua || c.q.cajon || c.q.estilo).length,
  accesosBajos: accesosBajos.length, escalones: escalones.length, caminataMal: caminata.length, pilaresEnCalzada: pilaresEnCalzada.length, pilaresEnAgua: pilaresEnAgua.length, triangulos: tris, ordenesMax: Math.max(...porTrozo.values()), ordenes: [...porTrozo.values()].reduce((a, b) => a + b, 0),
  seg: +((performance.now() - t0) / 1000).toFixed(1),
};
const iC = process.argv.indexOf('--antes');
if (iC > 0) { const A = new Map(JSON.parse(fs.readFileSync(process.argv[iC + 1])).agua); res.intocablesCambiados = agua45.filter(([i, h]) => A.get(i) !== h).length; }
console.log(JSON.stringify(res, null, 1));
if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify({ ...res, agua: agua45, listaAccesos: accesosBajos, listaCaminata: caminata, listaEscalones: escalones, listaPilares: pilaresEnCalzada,
  lista: cruces.map((c) => ({ i: c.q.i, foot: c.q.foot, L: +c.q.L.toFixed(1), libre: +c.libre.toFixed(2), x: +c.x.toFixed(1), z: +c.z.toFixed(1), ux: +c.ux.toFixed(3), uz: +c.uz.toFixed(3), hw: c.hw, tipo: c.tipo, fijo: c.q.conAgua ? 'agua' : c.q.cajon ? 'cajon' : c.q.estilo ? 'estilo' : null, lat: +(manifest.core.north - c.z / manifest.mPerDegLat).toFixed(5), lon: +(manifest.core.west + c.x / manifest.mPerDegLon).toFixed(5), motivo: c.q.b.motivo || null })) }));
