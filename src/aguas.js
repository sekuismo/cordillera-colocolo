// Niveles del agua: ríos y canales como una sola red que siempre baja.
//
// carve.js perfila cada línea por separado con el DEM suavizado; acá se unen por sus empalmes y se recorre la red desde
// las nacientes: el agua nunca queda más alta que aguas arriba. Donde el DEM hace una loma que el río no tiene (gargantas
// más angostas que su celda de 34 m) se cava; donde hace un hoyo, se rellena sin pasar del terreno.
// No importa nada: corre en el hilo principal y en el worker del tallado.

const MIN_DEPTH = 0.2; // m: lo menos que el agua queda bajo el terreno al rellenar un hoyo
const CAVA = 5, CAVA_GARGANTA = 15; // m: lo más que se cava, sobre la hondura normal, para que el agua no suba: en terreno abierto y en una garganta
const HONDO_MAX = 18; // m: nivelar nunca deja el agua más abajo que esto respecto del terreno
const JUNTO = 28;    // m: a menos de esto de un edificio o camino que el río haría bajar (aguas.json, `cuida`) no se cava nada

// Cuánto se puede cavar en un punto. Solo una garganta (ladera a ambos lados en alguna dirección) admite más: ahí la loma es del DEM,
// que no resuelve el fondo. En terreno abierto la loma puede ser real, o el trazado ir corrido, y el agua sigue el terreno suavizado.
function excavable(x, z, suelo) {
  const h = suelo(x, z); let g = 0;
  for (const r of [70, 140]) for (let a = 0; a < 4; a++) { const c = Math.cos(a * 0.785398) * r, s = Math.sin(a * 0.785398) * r; g = Math.max(g, Math.min(suelo(x + c, z + s), suelo(x - c, z - s)) - h); }
  return Math.max(CAVA, Math.min(CAVA_GARGANTA, g * 0.4));
}

// Vértices intermedios donde el terreno se aparta de la recta entre dos de OSM: sin ellos, un tramo largo cruzaba las lomas por dentro.
export function densificarRio(c, suelo) {
  const PASO = 30, APARTE = 1.5, offsets = new Uint32Array(c.offsets.length), xz = [], lago = [];
  for (let k = 0; k < c.types.length; k++) {
    offsets[k] = xz.length / 2;
    for (let i = c.offsets[k]; i < c.offsets[k + 1]; i++) {
      const x1 = c.coords[i * 2], z1 = c.coords[i * 2 + 1], en = c.lago ? c.lago[i] : 0;
      if (i > c.offsets[k]) {
        const x0 = c.coords[i * 2 - 2], z0 = c.coords[i * 2 - 1], n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / PASO), dentro = en && c.lago[i - 1];
        if (n > 1 && !dentro) {
          const h = []; for (let j = 0; j <= n; j++) h.push(suelo(x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n));
          const usa = [], parte = (a, b) => { let peor = APARTE, m = 0; for (let j = a + 1; j < b; j++) { const d = Math.abs(h[j] - h[a] - ((h[b] - h[a]) * (j - a)) / (b - a)); if (d > peor) { peor = d; m = j; } } if (m) { parte(a, m); usa.push(m); parte(m, b); } };
          parte(0, n);
          for (const j of usa) { xz.push(x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n); lago.push(0); }
        }
      }
      xz.push(x1, z1); lago.push(en);
    }
  }
  offsets[c.types.length] = xz.length / 2;
  return { ...c, offsets, coords: Float32Array.from(xz), lago: Uint8Array.from(lago) };
}

// Lines: { river, canal } con coords/offsets/types y, opcional, lago (por vértice: dentro de un lago), prof (m, por línea) y
// tapado (por línea: el agua sigue bajo tierra). H trae el terreno suavizado de cada vértice y sale con el nivel del agua.
export function nivelar(redes, P, H, profundidad, suelo) {
  // --- nodos: vértices en el mismo punto (los empalmes de OSM) son uno solo
  const id = new Map(), nodo = new Map(), T = [], G = [], XY = [], MURO = [], LAGO = [], ejes = [];
  const clave = (v) => Math.round(P[v * 2] * 2) * 4194304 + Math.round(P[v * 2 + 1] * 2);
  const lineas = [];
  for (const { c, v0 } of redes) for (let k = 0; k < c.types.length; k++) {
    const a = c.offsets[k], b = c.offsets[k + 1], libre = !!(c.tapado && c.tapado[k]), d = c.prof ? c.prof[k] : profundidad(c.types[k] / 20), ns = [];
    // OSM dibuja el agua en el sentido en que corre; solo se da vuelta si el relieve lo contradice con claridad.
    for (let i = a; i < b; i++) {
      const v = v0 + i, q = clave(v); let n = id.get(q);
      if (n === undefined) { id.set(q, (n = T.length)); T.push(Infinity); G.push(Infinity); LAGO.push(0); }
      nodo.set(v, n); ns.push(n);
      if (c.lago && c.lago[i]) { LAGO[n] = 1; T[n] = G[n] = H[v]; } else if (!libre && !LAGO[n]) {
        const g = Math.min(H[v], suelo(P[v * 2], P[v * 2 + 1])); XY[n] = v; if (c.prof) MURO[n] = 1; // el perfil va suavizado: que no asome en una hondonada
        T[n] = Math.min(T[n], H[v] - d, g - MIN_DEPTH); G[n] = Math.min(G[n], g);
      }
    }
    lineas.push({ v: v0 + a, n: b - a, ns, inv: !c.prof && H[v0 + b - 1] - H[v0 + a] > 3 });
  }
  // --- empalmes que la simplificación del trazado separó: el extremo se une al tramo ajeno que pasa a menos de 4 m
  const CEL = 64, celdas = new Map(), sueltos = [], grado = new Uint8Array(T.length);
  for (const l of lineas) for (const n of l.ns) if (grado[n] < 9) grado[n]++;
  lineas.forEach((l, k) => { for (let i = 0; i < l.n - 1; i++) {
    const o = (l.v + i) * 2;
    for (let cx = Math.floor((Math.min(P[o], P[o + 2]) - 4) / CEL); cx <= (Math.max(P[o], P[o + 2]) + 4) / CEL; cx++)
      for (let cz = Math.floor((Math.min(P[o + 1], P[o + 3]) - 4) / CEL); cz <= (Math.max(P[o + 1], P[o + 3]) + 4) / CEL; cz++) {
        const q = cx * 65536 + cz; let a = celdas.get(q); if (!a) celdas.set(q, (a = [])); a.push(k, i);
      }
  } });
  for (const l of lineas) for (let i = 0; i < l.n - 1; i++) ejes.push(l.inv ? [l.ns[i + 1], l.ns[i]] : [l.ns[i], l.ns[i + 1]]);
  lineas.forEach((l, k) => { for (const e of [0, l.n - 1]) {
    if (grado[l.ns[e]] > 1) continue;
    const o = (l.v + e) * 2, x = P[o], z = P[o + 1], a = celdas.get(Math.floor(x / CEL) * 65536 + Math.floor(z / CEL)) || [];
    let best = 4, m = null;
    for (let j = 0; j < a.length; j += 2) {
      if (a[j] === k) continue;
      const u = lineas[a[j]], s = (u.v + a[j + 1]) * 2, dx = P[s + 2] - P[s], dz = P[s + 3] - P[s + 1];
      const t = Math.max(0, Math.min(1, ((x - P[s]) * dx + (z - P[s + 1]) * dz) / (dx * dx + dz * dz || 1e-9))), d = Math.hypot(x - P[s] - dx * t, z - P[s + 1] - dz * t);
      if (d < best) { best = d; m = [u.ns[a[j + 1]], u.ns[a[j + 1] + 1], t, u.inv]; }
    }
    if (!m) continue;
    const llega = (e > 0) !== l.inv, [arriba, abajo] = m[3] ? [m[1], m[0]] : m;
    ejes.push(llega ? [l.ns[e], abajo] : [arriba, l.ns[e]]);
    sueltos.push([l.ns[e], m]);
  } });
  // --- tramos que pasan junto a algo que no puede bajar: ahí no se cava
  const CERCA = new Uint8Array(T.length);
  for (const { c, v0 } of redes) if (c.cuida) {
    const g = new Map(), Q = 256; for (let i = 0; i < c.cuida.length; i += 2) { const q = Math.floor(c.cuida[i] / Q) * 65536 + Math.floor(c.cuida[i + 1] / Q); let a = g.get(q); if (!a) g.set(q, (a = [])); a.push(c.cuida[i], c.cuida[i + 1]); }
    for (let k = 0; k < c.types.length; k++) for (let i = v0 + c.offsets[k]; i < v0 + c.offsets[k + 1] - 1; i++) {
      const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az;
      for (let cx = Math.floor((Math.min(ax, ax + ex) - JUNTO) / Q); cx <= (Math.max(ax, ax + ex) + JUNTO) / Q; cx++) for (let cz = Math.floor((Math.min(az, az + ez) - JUNTO) / Q); cz <= (Math.max(az, az + ez) + JUNTO) / Q; cz++) {
        const a = g.get(cx * 65536 + cz); if (!a) continue;
        for (let j = 0; j < a.length; j += 2) { const t = Math.max(0, Math.min(1, ((a[j] - ax) * ex + (a[j + 1] - az) * ez) / (ex * ex + ez * ez || 1e-9))); if (Math.hypot(a[j] - ax - ex * t, a[j + 1] - az - ez * t) < JUNTO) CERCA[nodo.get(i)] = CERCA[nodo.get(i + 1)] = 1; }
      }
    }
  }
  // --- orden de aguas arriba a aguas abajo (si hubiera un ciclo, se corta donde quede)
  const N = T.length, sale = Array.from({ length: N }, () => []), faltan = new Int32Array(N), orden = [], puesto = new Uint8Array(N);
  for (const [a, b] of ejes) if (a !== b) { sale[a].push(b); faltan[b]++; }
  const cola = []; for (let n = 0; n < N; n++) if (!faltan[n]) cola.push(n);
  let ciclos = 0;
  for (let resto = 0; ;) {
    while (cola.length) { const n = cola.pop(); if (puesto[n]) continue; puesto[n] = 1; orden.push(n); for (const m of sale[n]) if (--faltan[m] === 0) cola.push(m); }
    while (resto < N && puesto[resto]) resto++;
    if (resto >= N) break;
    ciclos++; cola.push(resto);
  }
  const pos = new Int32Array(N); orden.forEach((n, i) => (pos[n] = i));
  // --- de abajo hacia arriba: hasta qué cota habría que rellenar (R) y el nivel de los lagos que esperan más abajo (S)
  const R = new Float64Array(N), S = new Float64Array(N), Y = new Float64Array(N).fill(Infinity);
  for (let i = N - 1; i >= 0; i--) {
    const n = orden[i]; let r = T[n] === Infinity ? -Infinity : T[n], s = LAGO[n] ? T[n] : -Infinity;
    for (const m of sale[n]) if (pos[m] > i) { r = Math.max(r, R[m]); s = Math.max(s, S[m]); }
    R[n] = r; S[n] = s;
  }
  // --- y de arriba hacia abajo: no sube, salvo donde habría que cavar más de lo que el lugar admite
  const PISO = new Float64Array(N).fill(NaN);
  const piso = (n, y) => { // cota mínima del agua en el nodo (se calcula solo si hace falta)
    if (T[n] === Infinity || LAGO[n] || y >= T[n] || MURO[n]) return -Infinity;
    if (PISO[n] !== PISO[n]) { const x = P[XY[n] * 2], z = P[XY[n] * 2 + 1]; PISO[n] = CERCA[n] ? T[n] : Math.max(T[n] - excavable(x, z, suelo), Math.min(T[n], suelo(x, z) - HONDO_MAX)); }
    return PISO[n];
  };
  for (const n of orden) {
    let y = T[n] === Infinity ? R[n] : LAGO[n] ? T[n] : Math.max(T[n], Math.min(R[n], G[n] - MIN_DEPTH));
    if (S[n] > y && S[n] - y < 6) y = S[n]; // al llegar a un lago, el río termina a su nivel
    y = Math.min(y, Y[n]);
    // Tope de excavación: antes que abrir una zanja, el agua acompaña la loma.
    Y[n] = y = Math.max(y, piso(n, y));
    for (const m of sale[n]) if (pos[m] > pos[n] && y < Y[m]) Y[m] = y;
  }
  for (const [n, [a, b, t]] of sueltos) { const y = Math.min(Y[n], Y[a] + (Y[b] - Y[a]) * t); Y[n] = Math.max(y, piso(n, y)); }
  for (let cambio = true, p = 0; cambio && p < 60; p++) { // empalmes sueltos y ciclos: hasta que nada suba
    cambio = false;
    for (const n of orden) for (const m of sale[n]) if (Y[m] > Y[n] + 1e-3) { const y = Math.max(Y[n], piso(m, Y[n])); if (y < Y[m] - 1e-3) { Y[m] = y; cambio = true; } }
  }
  for (const l of lineas) for (let i = 0; i < l.n; i++) H[l.v + i] = Y[l.ns[i]];
  return { ciclos, invertidas: lineas.filter((l) => l.inv).length, sueltos: sueltos.length };
}

// data/aguas.json sobre las líneas de OSM: cambia algunos ríos y polígonos de lecho por cauces entre muros (Mapocho central) y
// suma el canal San Carlos. Va por índice de polilínea: si lines.bin trae otra cantidad, no se toca nada.
export function sumarAguas(lines, d) {
  const quita = (c, fuera) => {
    const s = new Set(fuera), ks = Array.from(c.types.keys()).filter((k) => !s.has(k)), offsets = new Uint32Array(ks.length + 1);
    ks.forEach((k, i) => { offsets[i + 1] = offsets[i] + c.offsets[k + 1] - c.offsets[k]; });
    const coords = new Float32Array(offsets[ks.length] * 2);
    ks.forEach((k, i) => coords.set(c.coords.subarray(c.offsets[k] * 2, c.offsets[k + 1] * 2), offsets[i] * 2));
    return { types: Uint16Array.from(ks, (k) => c.types[k]), offsets, coords };
  };
  const arma = (ls, tipo) => {
    const offsets = new Uint32Array(ls.length + 1); ls.forEach((p, i) => { offsets[i + 1] = offsets[i] + p.length / 2; });
    const coords = new Float32Array(offsets[ls.length] * 2); ls.forEach((p, i) => coords.set(p, offsets[i] * 2));
    return { types: Uint16Array.from(tipo), offsets, coords };
  };
  const une = (a, b) => {
    const n = a.types.length, off = new Uint32Array(n + b.types.length + 1), coords = new Float32Array(a.coords.length + b.coords.length);
    off.set(a.offsets); b.offsets.forEach((o, i) => { off[n + i] = a.offsets[n] + o; }); coords.set(a.coords); coords.set(b.coords, a.coords.length);
    return { types: Uint16Array.from([...a.types, ...b.types]), offsets: off, coords };
  };
  if (d && lines.river && lines.lake && lines.river.types.length === d.rios && lines.lake.types.length === d.lagos) {
    const m = (p) => p.map((v) => v / 10);
    // Donde una calle cruza sin puente, el río se corta y pasa entubado (un cauce tapado une los dos trozos).
    lines.river = une(quita(lines.river, d.quitarRios), arma(d.rios2.map((c) => m(c.p)), d.rios2.map((c) => c.ancho)));
    lines.canal = arma(d.cauces.map((c) => m(c.p)), d.cauces.map((c) => c.ancho));
    Object.assign(lines.canal, { prof: Float32Array.from(d.cauces, (c) => c.prof / 10), tapado: Uint8Array.from(d.cauces, (c) => c.tapado || 0), muro: Uint8Array.from(d.cauces, (c) => c.muro || 0) });
    // El agua se pinta como franja de borde exacto, no como línea de río: esa agrega un lecho de piedras que taparía veredas.
    const franja = [], c = lines.canal;
    c.types.forEach((t, k) => {
      if (c.tapado[k]) return;
      const a = c.offsets[k], b = c.offsets[k + 1], hw = t / 20 - (c.muro[k] === 1 ? 2.4 : 0), P = c.coords, lado = []; // el Mapocho deja su banqueta en seco (carve.js)
      for (let i = a; i < b; i++) {
        const u = i > a ? i - 1 : i, v = i < b - 1 ? i + 1 : i, dir = (p, q) => { const x = P[q * 2] - P[p * 2], z = P[q * 2 + 1] - P[p * 2 + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
        const d0 = dir(u, u === i ? v : i), d1 = dir(v === i ? u : i, v), sx = d0[0] + d1[0], sz = d0[1] + d1[1], l = Math.hypot(sx, sz) || 1, w = hw * Math.min(1.6, 2 / l);
        lado.push([P[i * 2] - (sz / l) * w, P[i * 2 + 1] + (sx / l) * w, P[i * 2] + (sz / l) * w, P[i * 2 + 1] - (sx / l) * w]);
      }
      for (let i = 1; i < lado.length; i++) { const p = lado[i - 1], q = lado[i]; franja.push([p[0], p[1], q[0], q[1], q[2], q[3], p[2], p[3]]); }
    });
    lines.lake = une(quita(lines.lake, d.quitarLagos), arma([...d.poligonos.map(m), ...franja], [...d.poligonos, ...franja].map(() => 1)));
  }
  if (d && d.cuida && lines.river) lines.river.cuida = d.cuida;
  marcarLagos(lines);
  return lines;
}

// Qué vértices de río caen dentro de un lago o embalse: ahí el agua ya está a su nivel y no se talla.
function marcarLagos({ river: r, lake: l }) {
  if (!r || !l) return;
  const C = 1024, celdas = new Map(), n = r.coords.length / 2; r.lago = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const q = Math.floor(r.coords[i * 2] / C) * 65536 + Math.floor(r.coords[i * 2 + 1] / C); let a = celdas.get(q); if (!a) celdas.set(q, (a = [])); a.push(i); }
  for (let k = 0; k < l.types.length; k++) {
    if (l.types[k] !== 0) continue;
    const a = l.offsets[k], b = l.offsets[k + 1], c = l.coords; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = a; i < b; i++) { x0 = Math.min(x0, c[i * 2]); x1 = Math.max(x1, c[i * 2]); z0 = Math.min(z0, c[i * 2 + 1]); z1 = Math.max(z1, c[i * 2 + 1]); }
    for (let cx = Math.floor(x0 / C); cx <= x1 / C; cx++) for (let cz = Math.floor(z0 / C); cz <= z1 / C; cz++) for (const v of celdas.get(cx * 65536 + cz) || []) {
      const x = r.coords[v * 2], z = r.coords[v * 2 + 1]; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      let s = false;
      for (let i = a, j = b - 1; i < b; j = i++) { const zi = c[i * 2 + 1], zj = c[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < ((c[j * 2] - c[i * 2]) * (z - zi)) / (zj - zi) + c[i * 2]) s = !s; }
      if (s) r.lago[v] = 1;
    }
  }
}
