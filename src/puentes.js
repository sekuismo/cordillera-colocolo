// Pasos sobre nivel: sube el tablero de los puentes que cruzan calzadas para que queden al menos 5 m libres por debajo.
// OSM dice que la vía es un puente pero el juego la dibujaba a ras de suelo. Aquí se buscan las calzadas que cruza cada
// uno (las mismas líneas que se pintan en el terreno), se levanta el tablero sobre ellas y se baja con pendiente hasta el
// suelo: dentro del propio puente y, si no alcanza, sobre la calle de acceso (vehicular) o con escaleras (peatonal).
// Los puentes unidos entre sí (un viaducto dibujado por tramos, las rampas de una pasarela) se resuelven juntos.
// No se tocan los que solo cruzan agua, los del Cajón del Maipo ni los relevados a mano. ?puentes=0 deja todo como antes.

export const GALIBO = 5.1;                     // m libres bajo el tablero (margen sobre los 5 pedidos)
const GALIBO_MIN = 4.65;                      // donde 5,1 no caben
const ORILLA = 2.2;                           // m que los pilares dejan libres a cada lado del agua (ahí van los muros)
const T_VEH = 1.1, T_PEA = 0.35;               // alto del tablero con sus vigas
const HW_PEA = 1.1, BORDE_VEH = 0.4;           // pasarela de 2,2 m; barrera de los vehiculares
const PIE = 0.14;                              // la punta del tablero sobre el suelo, como en los demás puentes
const LARGO_MAX = 320;                         // m de acceso nuevo: deckAt busca a no más de 128 m del trazado
const PEND_VEH = [0.07, 0.085, 0.1, 0.12];
const PEATON = [ // primero rampas suaves dentro del mismo puente; al final, escaleras
  { p: 0.1, acceso: 0 }, { p: 0.12, acceso: 0 }, { p: 0.12, acceso: 36 }, { p: 0.5, acceso: 45, escalera: true },
];

const kj = (x, z) => Math.round(x * 2) * 4194304 + Math.round(z * 2);
const dSeg = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9))); return Math.hypot(x - ax - ex * t, z - az - ez * t); };
function corte(ax, az, bx, bz, cx, cz, dx, dz) { // [t en ab, u en cd] o null
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / d, u = ((cx - ax) * rz - (cz - az) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

export class Elevados {
  // infra: la de infra.js (puentes, hash y alturas); calles: StreetIndex; agua: clases de líneas de río y canal.
  constructor(infra, calles, agua, manifest) {
    this.infra = infra; this.calles = calles;
    this.agua = new Map();
    for (const c of agua) {
      if (!c) continue;
      for (let k = 0; k < c.types.length; k++) {
        if (c.tapado && c.tapado[k]) continue; // bajo tierra no cuenta
        for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
          const s = [c.coords[i * 2], c.coords[i * 2 + 1], c.coords[i * 2 + 2], c.coords[i * 2 + 3], c.types[k] / 20], n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 64));
          let antes;
          for (let j = 0; j <= n; j++) {
            const key = Math.floor((s[0] + ((s[2] - s[0]) * j) / n) / 128) * 8192 + Math.floor((s[1] + ((s[3] - s[1]) * j) / n) / 128);
            if (key === antes) continue; antes = key;
            const l = this.agua.get(key); if (l) l.push(s); else this.agua.set(key, [s]);
          }
        }
      }
    }
    // Grupos: puentes del mismo tipo que comparten algún vértice.
    const B = infra.bridges, padre = B.map((_, i) => i), raiz = (i) => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; }, vert = new Map();
    this.vert = vert;
    B.forEach((b, i) => { b.id = i; });
    B.forEach((b, i) => {
      let L = 0; const p = b.pts;
      for (let k = 0; k < p.length; k += 2) {
        if (k) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
        const key = kj(p[k], p[k + 1]); let l = vert.get(key); if (!l) vert.set(key, (l = []));
        for (const j of l) if (B[j].foot === b.foot) padre[raiz(i)] = raiz(j);
        if (!l.includes(i)) l.push(i);
      }
      b.largo = L;
      const x = (p[0] + p[p.length - 2]) / 2, z = (p[1] + p[p.length - 1]) / 2, lat = manifest.core.north - z / manifest.mPerDegLat, lon = manifest.core.west + x / manifest.mPerDegLon;
      b.cajon = lat < -33.57 && lon > -70.45;
    });
    // También van juntos los gemelos: del mismo tipo, casi paralelos y con los tableros montados en planta.
    B.forEach((b, i) => {
      const p = b.pts;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if (l < 1) continue;
        const x = (p[k] + p[k + 2]) / 2, z = (p[k + 1] + p[k + 3]) / 2, tx = (p[k + 2] - p[k]) / l, tz = (p[k + 3] - p[k + 1]) / l;
        for (const o of this._puentes(x, z)) {
          if (o === b || o.foot !== b.foot || raiz(o.id) === raiz(i)) continue;
          const q = o.pts, ancho = (b.hw + o.hw) * 0.85;
          for (let j = 0; j + 3 < q.length; j += 2) {
            const m = Math.hypot(q[j + 2] - q[j], q[j + 3] - q[j + 1]) || 1;
            if (Math.abs((tx * (q[j + 2] - q[j]) + tz * (q[j + 3] - q[j + 1])) / m) > 0.94 && dSeg(x, z, q[j], q[j + 1], q[j + 2], q[j + 3]) < ancho) { padre[raiz(o.id)] = raiz(i); break; }
          }
        }
      }
    });
    B.forEach((b) => { const p = b.pts, n = p.length; b.medio = [(p[0] + p[n - 2]) / 2, (p[1] + p[n - 1]) / 2]; b.pares = b.camino = null; });
    this.vehiculares = B.filter((b) => !b.foot);
    const grupos = new Map();
    B.forEach((b, i) => { const r = raiz(i); let g = grupos.get(r); if (!g) grupos.set(r, (g = { puentes: [], estado: 0 })); g.puentes.push(b); b.grupo = g; });
  }

  _conAgua(b) {
    if (b.agua !== undefined) return b.agua;
    const p = b.pts;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 64));
      for (let j = 0; j <= n; j++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const key = (Math.floor((ax + ((bx - ax) * j) / n) / 128) + dx) * 8192 + Math.floor((az + ((bz - az) * j) / n) / 128) + dz;
        for (const s of this.agua.get(key) || []) if (corte(ax, az, bx, bz, s[0], s[1], s[2], s[3])) return (b.agua = true);
      }
    }
    return (b.agua = false);
  }

  // ¿A menos de `margen` m de la orilla de un río o canal?
  enAgua(x, z, margen) {
    const cx = Math.floor(x / 128), cz = Math.floor(z / 128);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const s of this.agua.get((cx + dx) * 8192 + cz + dz) || []) if (dSeg(x, z, s[0], s[1], s[2], s[3]) < s[4] + margen) return true;
    return false;
  }

  // Pilas que ya existen (viaductos de Metro): las nuevas no se ponen encima.
  evita(pilas) {
    this.ajenas = new Map();
    for (const [x, z] of pilas) { const k = Math.floor(x / 64) * 65536 + Math.floor(z / 64), l = this.ajenas.get(k); if (l) l.push(x, z); else this.ajenas.set(k, [x, z]); }
  }
  _ocupada(x, z, r) {
    if (!this.ajenas) return false;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = this.ajenas.get((Math.floor(x / 64) + dx) * 65536 + Math.floor(z / 64) + dz); if (l) for (let i = 0; i < l.length; i += 2) if (Math.hypot(l[i] - x, l[i + 1] - z) < r) return true; }
    return false;
  }

  // Tramos de calzada cerca del segmento.
  _calzadas(ax, az, bx, bz, lista = []) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 60)), sello = (this.calles.sello = (this.calles.sello || 0) + 1);
    for (let j = 0; j < n; j++) this.calles.tramos(ax + ((bx - ax) * (j + 0.5)) / n, az + ((bz - az) * (j + 0.5)) / n, l / n / 2 + 24, lista, sello);
    return lista;
  }
  // Puentes (por su trazado de OSM) cerca de (x, z).
  _puentes(x, z) {
    const out = new Set(), H = this.infra.HASH, cx = Math.floor(x / H), cz = Math.floor(z / H);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const b of this.infra.hash.get((cx + dx) * 8192 + cz + dz) || []) out.add(b);
    return out;
  }
  _arriba(a, b) { return a.foot !== b.foot ? a.foot : a.largo !== b.largo ? a.largo > b.largo : a.id > b.id; } // ¿a pasa sobre b?

  // Cruces de un puente sobre sus estaciones base: [{ s, medio, piso }] (piso: cota que hay que librar).
  _cruces(b, st) {
    const hf = this.infra.hf, out = [], L = st[st.length - 1].s, p = b.pts, ow = b.foot ? HW_PEA : b.hw + BORDE_VEH;
    const enEje = (x, z, d) => { for (let k = 0; k + 3 < p.length; k += 2) if (dSeg(x, z, p[k], p[k + 1], p[k + 2], p[k + 3]) < d) return true; return false; };
    let s0 = 0;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue;
      const tx = (bx - ax) / l, tz = (bz - az) / l;
      for (const t of this._calzadas(ax, az, bx, bz)) {
        const qx = t.x0 + t.tx * t.len, qz = t.z0 + t.tz * t.len, c = corte(ax, az, bx, bz, t.x0, t.z0, qx, qz); if (!c) continue;
        const sen = Math.abs(tx * t.tz - tz * t.tx), s = s0 + c[0] * l;
        if (sen < 0.342 || s < 2 || s > L - 2 || enEje(t.x0, t.z0, 0.7) || enEje(qx, qz, 0.7)) continue;
        const x = ax + (bx - ax) * c[0], z = az + (bz - az) * c[0];
        let deOtro = false; // lo pintado bajo otro puente es ese puente, no una calzada
        for (const o of this._puentes(x, z)) {
          if (o === b) continue; const q = o.pts;
          for (let i = 0; i + 3 < q.length && !deOtro; i += 2) {
            const m = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) || 1;
            deOtro = dSeg(x, z, q[i], q[i + 1], q[i + 2], q[i + 3]) <= o.hw + 1.5 && Math.abs(((q[i + 2] - q[i]) * t.tx + (q[i + 3] - q[i + 1]) * t.tz) / m) > 0.94;
          }
        }
        if (deOtro) continue;
        const medio = Math.min(40, (t.hw + 0.4 + ow * Math.abs(tx * t.tx + tz * t.tz)) / sen);
        let piso = hf.height(x, z, true);
        for (const d of [-t.hw, t.hw]) piso = Math.max(piso, hf.height(x + t.tx * d, z + t.tz * d, true));
        out.push({ s, medio, piso });
      }
      // otros puentes que pasan por debajo
      for (const o of this._puentes((ax + bx) / 2, (az + bz) / 2)) {
        if (o === b || !this._arriba(b, o) || o.grupo === b.grupo) continue;
        const q = o.pts;
        for (let i = 0; i + 3 < q.length; i += 2) {
          const c = corte(ax, az, bx, bz, q[i], q[i + 1], q[i + 2], q[i + 3]); if (!c) continue;
          const m = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) || 1, ux = (q[i + 2] - q[i]) / m, uz = (q[i + 3] - q[i + 1]) / m, sen = Math.abs(tx * uz - tz * ux), s = s0 + c[0] * l;
          if (sen < 0.342 || s < 2 || s > L - 2) continue;
          const x = ax + (bx - ax) * c[0], z = az + (bz - az) * c[0];
          if ([[q[i], q[i + 1]], [q[i + 2], q[i + 3]]].some(([u, w]) => Math.hypot(u - x, w - z) < 0.7 && enEje(u, w, 0.7))) continue; // unidos en un nodo
          const bajo = o.crudo ? o.crudo.st : this.infra._base(o);
          let d = 1e9, y = 0; for (const e of bajo) { const h = Math.hypot(e.x - x, e.z - z); if (h < d) { d = h; y = e.y; } }
          out.push({ s, medio: Math.min(40, (o.hw + o.walk + ow * Math.abs(tx * ux + tz * uz)) / sen), piso: y });
        }
      }
      s0 += l;
    }
    return out;
  }

  // Estaciones de trabajo: cada ≤ 3 m y en los bordes de cada tramo que hay que librar, con la cota base interpolada.
  _afina(st, cortes) {
    const S = new Set(), L = st[st.length - 1].s;
    for (const q of st) S.add(q.s);
    for (let i = 0; i + 1 < st.length; i++) { const d = st[i + 1].s - st[i].s, n = Math.ceil(d / 3); for (let j = 1; j < n; j++) S.add(st[i].s + (d * j) / n); }
    for (const s of cortes) if (s > 0.3 && s < L - 0.3) S.add(s);
    let i = 0;
    return [...S].sort((a, c) => a - c).map((s) => {
      while (i < st.length - 2 && st[i + 1].s < s) i++;
      const a = st[i], c = st[i + 1], t = (s - a.s) / (c.s - a.s || 1), u = t <= 0.001 ? a : t >= 0.999 ? c : null;
      return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, s, y: a.y + (c.y - a.y) * t, g: a.g + (c.g - a.g) * t, tx: u ? u.tx : (c.x - a.x) / (c.s - a.s || 1), tz: u ? u.tz : (c.z - a.z) / (c.s - a.s || 1), m: 1 };
    });
  }

  // Por dónde podría ir un vehicular con sus accesos: el trazado y la calle que sigue desde cada punta, cada 6 m.
  _camino(b) {
    if (b.camino) return b.camino;
    const out = [], p = b.pts, n = p.length;
    const pon = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return; const m = Math.ceil(l / 6); for (let j = 0; j <= m; j++) out.push(ax + ((bx - ax) * j) / m, az + ((bz - az) * j) / m, (bx - ax) / l, (bz - az) / l); };
    for (let k = 0; k + 3 < n; k += 2) pon(p[k], p[k + 1], p[k + 2], p[k + 3]);
    for (let [x, z, ux, uz] of [[p[0], p[1], p[0] - p[2], p[1] - p[3]], [p[n - 2], p[n - 1], p[n - 2] - p[n - 4], p[n - 1] - p[n - 3]]]) {
      const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      for (let s = 0, k = 0; s < LARGO_MAX && k < 80; k++) {
        const sig = this._sigue(x, z, ux, uz), bx = sig ? sig.bx : x + ux * (LARGO_MAX - s), bz = sig ? sig.bz : z + uz * (LARGO_MAX - s), d = Math.hypot(bx - x, bz - z); if (d < 0.05) break;
        const f = Math.min(1, (LARGO_MAX - s) / d), ex = x + (bx - x) * f, ez = z + (bz - z) * f;
        pon(x, z, ex, ez); s += d * f; ux = (bx - x) / d; uz = (bz - z) / d; x = ex; z = ez;
      }
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < out.length; i += 4) { x0 = Math.min(x0, out[i]); z0 = Math.min(z0, out[i + 1]); x1 = Math.max(x1, out[i]); z1 = Math.max(z1, out[i + 1]); }
    out.caja = [x0, z0, x1, z1];
    return (b.camino = out);
  }
  // Las parejas de b: los vehiculares cuyo camino se monta con el suyo. Por pasos.
  *parejas(b) {
    if (b.pares) return b.pares;
    if (b.foot) return (b.pares = []);
    const mio = this._camino(b), mapa = new Map(), C = 24, [x0, z0, x1, z1] = mio.caja, M = 2 * LARGO_MAX + 100;
    for (let i = 0; i < mio.length; i += 4) { const k = Math.floor(mio[i] / C) * 65536 + Math.floor(mio[i + 1] / C); let l = mapa.get(k); if (!l) mapa.set(k, (l = [])); l.push(i); }
    const cerca = this.vehiculares.filter((o) => o !== b && o.medio[0] > x0 - M && o.medio[0] < x1 + M && o.medio[1] > z0 - M && o.medio[1] < z1 + M);
    const pares = [];
    let hecho = 0;
    for (const o of cerca) {
      if (++hecho % 12 === 0) yield;
      if (!o.camino) { this._camino(o); if (++hecho % 4 === 0) yield; }
      const q = o.camino, ancho = (b.hw + o.hw) * 0.85 + 0.5;
      if (q.caja[0] > x1 + ancho || q.caja[2] < x0 - ancho || q.caja[1] > z1 + ancho || q.caja[3] < z0 - ancho) continue;
      busca: for (let j = 0; j < q.length; j += 4) {
        const cx = Math.floor(q[j] / C), cz = Math.floor(q[j + 1] / C);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const i of mapa.get((cx + dx) * 65536 + cz + dz) || []) {
          if (Math.abs(q[j] - mio[i]) < ancho && Math.abs(q[j + 1] - mio[i + 1]) < ancho && Math.hypot(q[j] - mio[i], q[j + 1] - mio[i + 1]) < ancho && Math.abs(q[j + 2] * mio[i + 2] + q[j + 3] * mio[i + 3]) > 0.9) { pares.push(o); break busca; }
        }
      }
    }
    return (b.pares ||= pares);
  }

  // El perfil definitivo de b (b.st, b.elev). Cada grupo se calcula "crudo" por separado; después, donde dos tableros quedan
  // montados, los dos toman la cota más alta y el acceso del segundo (el de índice mayor) termina ahí: sigue por el otro.
  // Todo sale de perfiles crudos y de los índices, así que el orden de cálculo no cambia el resultado.
  resolver(b, base) {
    const it = this.perfil(b, base); while (!it.next().done);
  }
  // Lo mismo por pasos, para repartirlo entre cuadros. Si alguien lo pide entero a medio camino, sale igual.
  *perfil(b, base) {
    if (b.st) return;
    yield* this.prepara(b, base);
    const k = this._recortado(b, base);
    if (!k) { b.st = base(b); return; } // cruce de ida y vuelta entre dos grupos: vale el perfil base
    yield;
    const otros = [];
    for (const o of b.pares) if (o.id > b.id) { const c = this._recortado(o, base); if (c) otros.push({ o, ...c }); yield; }
    let { st, elev } = this._iguala(b, k, otros, false);
    if (elev && !b.foot) { st = this._apoya(b, st, b.pares.map((o) => this._recortado(o, base)).filter(Boolean)); yield; }
    if (!elev) { b.st ||= st; return; }
    const walk = b.foot ? 0 : BORDE_VEH, hw = b.hw;
    let s = 0; st = st.map((q) => ({ ...q })); st.forEach((q, i) => { if (i) s += Math.hypot(q.x - st[i - 1].x, q.z - st[i - 1].z); q.s = s; });
    const pilas = yield* this._pilas(b, st, elev.T, hw);
    if (b.st) return;
    b.walk = walk; b.L = s; this._anota(b, st); // los accesos pueden salir de los cuadros del trazado
    b.elev = { ...elev, pilas }; b.st = st;
  }
  // Calcula por pasos lo que b necesita: su grupo, sus parejas y las de ellas que mandan (índice menor).
  *prepara(b, base) {
    const cola = [b], visto = new Set(cola);
    while (cola.length) {
      const o = cola.pop();
      yield* this.asegura(o.grupo, base);
      for (const u of yield* this.parejas(o)) {
        if (u.id > o.id && o !== b) continue;
        yield* this.asegura(u.grupo, base);
        if (!visto.has(u)) { visto.add(u); cola.push(u); }
      }
    }
  }
  _crudo(b, base) {
    const g = b.grupo;
    while (!g.listo) {
      if (g.corre) return null;
      this._avanza(g, base);
    }
    return b.crudo;
  }
  // El crudo de b con lo que mandan sus parejas de índice menor: { st, elev }.
  _recortado(b, base) {
    if (b.recorte) return b.recorte;
    const cr = this._crudo(b, base); if (!cr) return null;
    const it = this.parejas(b); while (!it.next().done);
    const otros = [];
    for (const o of b.pares) if (o.id < b.id) { const c = this._recortado(o, base); if (c) otros.push({ o, ...c }); }
    return (b.recorte = this._iguala(b, cr, otros, true));
  }
  // Sube el perfil a la cota del tablero montado más alto (a menos de 4,5 m: si no, son dos niveles) y baja de ahí con 12 %.
  // Con `corta`, el acceso termina donde lo cubre uno de los otros.
  _iguala(b, mio, otros, corta) {
    if (!otros.length || !(mio.elev || otros.some((c) => c.elev)) || (!mio.elev && (b.style || b.cajon || this._conAgua(b)))) return mio;
    const st = mio.st, fino = [];
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], c = st[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1e-9, n = Math.max(1, Math.ceil(l / 3));
      fino.push({ ...a });
      for (let j = 1; j < n; j++) { const t = j / n; fino.push({ x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, y: a.y + (c.y - a.y) * t, g: a.g + (c.g - a.g) * t, tx: (c.x - a.x) / l, tz: (c.z - a.z) / l, m: 1 }); }
    }
    fino.push({ ...st[st.length - 1] });
    for (const q of fino) q.m ||= 1;
    const p = b.pts, enTraza = (q) => { for (let k = 0; k + 3 < p.length; k += 2) if (dSeg(q.x, q.z, p[k], p[k + 1], p[k + 2], p[k + 3]) < 0.6) return true; return false; };
    let cambia = false;
    for (const q of fino) {
      const y0 = q.y;
      for (const { o, st: e } of otros) {
        let mejor = (b.hw + o.hw) * 0.85 + 0.5, y = -Infinity;
        for (let k = 0; k + 1 < e.length; k++) {
          const a = e[k], c = e[k + 1], ex = c.x - a.x, ez = c.z - a.z, l2 = ex * ex + ez * ez || 1e-9, t = ((q.x - a.x) * ex + (q.z - a.z) * ez) / l2;
          if (t < 0 || t > 1) continue;
          const d = Math.hypot(q.x - a.x - ex * t, q.z - a.z - ez * t);
          if (d < mejor && Math.abs(ex * q.tx + ez * q.tz) > 0.9 * Math.sqrt(l2)) { mejor = d; y = a.y + (c.y - a.y) * t; }
        }
        if (y >= y0 + 4.5 || y === -Infinity) continue;
        if (y > y0 - 0.05 && mejor < o.hw + 0.4) q.cubre = true;
        if (y > q.y + 0.05) { q.y = y; cambia = true; }
      }
    }
    if (corta) {
      let i0 = 0, i1 = fino.length - 1;
      while (i0 < i1 && !enTraza(fino[i0])) i0++;
      while (i1 > i0 && !enTraza(fino[i1])) i1--;
      let a = 0, z = fino.length - 1;
      for (let i = i0 - 1; i >= 0; i--) if (fino[i].cubre) { a = i; break; }
      for (let i = i1 + 1; i < fino.length; i++) if (fino[i].cubre) { z = i; break; }
      if (a > 0 || z < fino.length - 1) { fino.splice(z + 1); fino.splice(0, a); cambia = true; }
    }
    if (!cambia) return mio;
    let s = 0; fino.forEach((q, i) => { if (i) s += Math.hypot(q.x - fino[i - 1].x, q.z - fino[i - 1].z); q.s = s; });
    for (let i = 1; i < fino.length; i++) fino[i].y = Math.max(fino[i].y, fino[i - 1].y - 0.12 * (fino[i].s - fino[i - 1].s));
    for (let i = fino.length - 2; i >= 0; i--) fino[i].y = Math.max(fino[i].y, fino[i + 1].y - 0.12 * (fino[i + 1].s - fino[i].s));
    for (const q of fino) delete q.cubre;
    return { st: this._ralea(fino), elev: mio.elev || { T: T_VEH, escalera: false } };
  }
  // Una punta que quedó en el aire sin otro tablero donde apoyarse sigue bajando por su calle hasta el suelo.
  _apoya(b, st, otros) {
    const hf = this.infra.hf, apoyada = (q) => otros.some(({ st: e }) => {
      for (let k = 0; k + 1 < e.length; k++) {
        const a = e[k], c = e[k + 1], ex = c.x - a.x, ez = c.z - a.z, t = Math.max(0, Math.min(1, ((q.x - a.x) * ex + (q.z - a.z) * ez) / (ex * ex + ez * ez || 1e-9)));
        if (Math.hypot(q.x - a.x - ex * t, q.z - a.z - ez * t) < b.hw + 1 && Math.abs(a.y + (c.y - a.y) * t - q.y) < 0.35) return true;
      }
      return false;
    });
    for (const fin of [1, 0]) {
      const q = st[fin ? st.length - 1 : 0];
      if (q.y - hf.height(q.x, q.z, true) - PIE < 0.35 || (this.vert.get(kj(q.x, q.z)) || []).some((i) => i !== b.id) || apoyada(q)) continue;
      let x = q.x, z = q.z, y = q.y, ux = fin ? q.tx : -q.tx, uz = fin ? q.tz : -q.tz, resto = 0;
      const mas = [];
      for (let paso = 0; paso < 100; paso++) {
        if (resto < 0.05) {
          const sig = this._sigue(x, z, ux, uz);
          if (sig) { resto = Math.hypot(sig.bx - x, sig.bz - z); ux = (sig.bx - x) / resto; uz = (sig.bz - z) / resto; } else resto = 1e9;
        }
        const d = Math.min(3, resto); x += ux * d; z += uz * d; resto -= d;
        const g = hf.height(x, z, true);
        let baja = y - 0.12 * d;
        // sobre una calle que cruza no baja: sigue plano mientras la pasa
        if (baja - g > 0.8 && baja - T_VEH - g < GALIBO - 0.5 && y - T_VEH - g >= GALIBO - 0.5 && this._tapona(x, z, b.hw, (t) => Math.abs(t.tx * ux + t.tz * uz) > 0.87)) baja = y;
        y = Math.max(baja, g + PIE);
        const e = { x, z, y, g, tx: fin ? ux : -ux, tz: fin ? uz : -uz, m: 1 };
        mas.push(e);
        if (y <= g + PIE + 0.05 || apoyada(e)) break;
      }
      st = fin ? st.concat(mas) : mas.reverse().concat(st);
    }
    return this._ralea(st);
  }
  // Fuera las estaciones que no cambian nada: en línea recta en planta y en alto.
  _ralea(st) {
    const out = [st[0]];
    for (let i = 1; i < st.length - 1; i++) {
      const a = out[out.length - 1], q = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z, l2 = ex * ex + ez * ez || 1e-9, t = ((q.x - a.x) * ex + (q.z - a.z) * ez) / l2;
      if (l2 > 24 * 24 || q.m !== 1 || Math.abs((q.x - a.x) * ez - (q.z - a.z) * ex) / Math.sqrt(l2) > 0.05 || Math.abs(a.y + (c.y - a.y) * t - q.y) > 0.04 || Math.abs(a.g + (c.g - a.g) * t - q.g) > 0.4) out.push(q);
    }
    out.push(st[st.length - 1]);
    return out;
  }
  // Un paso del cálculo de un grupo. Lo usa infra.js para repartirlo entre cuadros.
  _avanza(g, base) {
    g.it ||= this._pasos(g, base);
    g.corre = true;
    try { if (g.it.next().done) { g.listo = true; g.it = null; } } finally { g.corre = false; }
  }
  // Lo mismo dentro de otro generador; si el grupo ya se está calculando más arriba, no hace nada.
  *asegura(g, base) { while (!g.listo && !g.corre) { this._avanza(g, base); yield; } }

  // Los grupos que pasan por debajo de o van antes: así ninguno se calcula de golpe en medio de otro.
  *_debajo(o, base) {
    const p = o.pts, vistos = new Set();
    for (let k = 0; k + 3 < p.length; k += 2) {
      for (const u of this._junto(p[k], p[k + 1], p[k + 2], p[k + 3])) {
        if (u.grupo === o.grupo || vistos.has(u.grupo) || !this._arriba(o, u)) continue;
        const q = u.pts;
        for (let i = 0; i + 3 < q.length; i += 2) if (corte(p[k], p[k + 1], p[k + 2], p[k + 3], q[i], q[i + 1], q[i + 2], q[i + 3])) { vistos.add(u.grupo); break; }
      }
    }
    for (const g of vistos) yield* this.asegura(g, base);
  }
  // Puentes cerca de un segmento del trazado, por largo que sea.
  _junto(ax, az, bx, bz) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / this.infra.HASH)), out = new Set();
    for (let j = 0; j <= n; j++) for (const o of this._puentes(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n)) out.add(o);
    return out;
  }

  *_pasos(g, base) {
    const T = g.puentes[0].foot ? T_PEA : T_VEH, foot = g.puentes[0].foot, datos = [], tramos = [];
    for (const o of g.puentes) {
      const st = base(o), quieto = !!o.style || o.cajon;
      if (!quieto) yield* this._debajo(o, base);
      const cr = quieto ? [] : this._cruces(o, st);
      const fijo = quieto || (!cr.length && this._conAgua(o)); // el que solo cruza agua queda tal cual
      cr.sort((a, c) => a.s - c.s);
      const mios = []; // parejos si están a menos de 40 m
      for (const c of cr) {
        const req = c.piso + GALIBO + T, a = c.s - c.medio, z = c.s + c.medio, u = mios[mios.length - 1];
        if (u && a - u.z < 40) { u.z = Math.max(u.z, z); u.req = Math.max(u.req, req); } else mios.push({ a, z, req });
      }
      const d = { b: o, st, fino: this._afina(st, mios.flatMap((t) => [t.a, t.z])), fijo, motivo: null };
      for (const t of mios) {
        t.d = d; t.i = [];
        for (let i = 0; i < d.fino.length; i++) if (d.fino[i].s >= t.a - 0.01 && d.fino[i].s <= t.z + 0.01) t.i.push(i);
        if (t.i.some((i) => d.fino[i].y < t.req - 0.05)) t.hace = true;
        tramos.push(t);
      }
      datos.push(d);
      yield;
    }
    if (tramos.some((t) => t.hace)) {
      const plan = foot ? PEATON : PEND_VEH.map((p) => ({ p, acceso: LARGO_MAX })), red = yield* this._red(datos);
      let sol = null, motivo = '';
      const prueba = function* (yo, activos, planes) {
        for (const intento of planes) {
          const r = yield* yo._intento(datos, red, activos, intento, T);
          yield;
          if (typeof r === 'string') motivo = r; else return r;
        }
        return null;
      };
      sol = yield* prueba(this, tramos, plan);
      if (!sol) {
        // No todo cabe: se agregan las exigencias de a una y queda fuera solo la que no se puede (antes, con un poco menos de gálibo).
        const activos = tramos.filter((t) => !t.hace), flojo = [plan[plan.length - 1]];
        for (const t of tramos) {
          if (!t.hace) continue;
          let puesto = false;
          for (const menos of [0, GALIBO - GALIBO_MIN]) {
            const u = { ...t, req: t.req - menos };
            if (yield* prueba(this, [...activos, u], flojo)) { activos.push(u); puesto = true; break; }
          }
          if (!puesto) t.d.motivo = motivo;
        }
        if (activos.some((t) => t.hace)) sol = yield* prueba(this, activos, plan);
      }
      for (const d of datos) d.b.motivo = sol ? d.motivo : motivo;
      if (sol) this._aplica(sol, T);
    }
    for (const d of datos) d.b.crudo ||= { st: d.st, elev: null };
  }

  // El grafo del grupo: un nodo por estación (donde se unen dos, uno solo), con los vecinos y la distancia a cada uno.
  *_red(datos) {
    const nodos = [], por = new Map();
    for (const d of datos) {
      d.nodos = d.fino.map((q, i) => {
        const extremo = i === 0 || i === d.fino.length - 1, key = kj(q.x, q.z);
        let n = por.get(key);
        if (!n || (!extremo && !this.vert.has(key))) { n = { y0: q.y, x: q.x, z: q.z, E: -Infinity, adj: new Map(), largo: new Set(), fijo: false }; nodos.push(n); por.set(key, n); }
        else if (extremo) n.y0 = Math.max(n.y0, q.y); // donde se unen dos, la cota es una sola
        if (d.fijo) n.fijo = true;
        return n;
      });
      for (let i = 1; i < d.nodos.length; i++) { const a = d.nodos[i - 1], c = d.nodos[i], l = d.fino[i].s - d.fino[i - 1].s; if (a !== c) { a.adj.set(c, l); c.adj.set(a, l); a.largo.add(c); c.largo.add(a); } }
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const q of d.fino) { x0 = Math.min(x0, q.x); z0 = Math.min(z0, q.z); x1 = Math.max(x1, q.x); z1 = Math.max(z1, q.z); }
      d.caja = [x0, z0, x1, z1];
    }
    yield;
    // gemelos: donde un tablero queda montado sobre otro, los dos van a la misma cota
    let hecho = 0;
    for (const d of datos) for (const e of datos) {
      const ancho = (d.b.hw + e.b.hw) * 0.85;
      if (d === e || d.caja[0] > e.caja[2] + ancho || e.caja[0] > d.caja[2] + ancho || d.caja[1] > e.caja[3] + ancho || e.caja[1] > d.caja[3] + ancho) continue;
      for (let i = 0; i < d.fino.length; i++) {
        const q = d.fino[i]; let mejor = ancho, j = -1;
        for (let k = 0; k < e.fino.length; k++) { const r = e.fino[k], h = Math.abs(r.x - q.x) < ancho && Math.abs(r.z - q.z) < ancho ? Math.hypot(r.x - q.x, r.z - q.z) : 1e9; if (h < mejor && Math.abs(r.tx * q.tx + r.tz * q.tz) > 0.94) { mejor = h; j = k; } }
        if (j < 0) continue;
        const a = d.nodos[i], c = e.nodos[j]; if (a === c || a.adj.has(c)) continue;
        const l = Math.abs((e.fino[j].x - q.x) * q.tx + (e.fino[j].z - q.z) * q.tz); // lo que se corren a lo largo
        a.adj.set(c, l); c.adj.set(a, l);
      }
      if ((hecho += d.fino.length * e.fino.length) > 150000) { hecho = 0; yield; }
    }
    return nodos;
  }

  // Un intento con pendiente dada: la envolvente de lo exigido sobre el grafo del grupo. Devuelve un texto si no se puede.
  *_intento(datos, nodos, tramos, { p, acceso, escalera }, T) { // por pasos: los accesos largos miran muchas calles
    for (const n of nodos) n.E = -Infinity;
    for (const t of tramos) for (const i of t.i) { const n = t.d.nodos[i]; n.E = Math.max(n.E, t.req); }
    const hf = this.infra.hf;
    let accesos;
    // Un acceso puede pedir la punta más alta (una calle cruza justo ahí): se sube y se rehace.
    for (let vuelta = 0; ; vuelta++) {
      // máximo primero: cada nodo exige a sus vecinos su cota menos la pendiente
      const cola = nodos.filter((n) => n.E > -Infinity).sort((a, c) => a.E - c.E);
      while (cola.length) {
        const n = cola.pop();
        for (const [m, l] of n.adj) {
          const e = n.E - p * l; if (e <= m.E + 1e-6 || e <= m.y0 - 0.01) continue;
          m.E = e; let a = 0, z = cola.length; while (a < z) { const h = (a + z) >> 1; if (cola[h].E < e) a = h + 1; else z = h; } cola.splice(a, 0, m);
        }
      }
      for (const n of nodos) if (n.fijo && n.E > n.y0 + 0.15) return 'empalma con un puente que no se toca';
      accesos = [];
      let subio = false;
      for (const d of datos) {
        if (d.fijo) continue;
        for (const fin of [0, 1]) {
          const i = fin ? d.fino.length - 1 : 0, n = d.nodos[i], q = d.fino[i];
          if (n.largo.size > 1 || n.E <= n.y0 + 0.01) continue;
          const g = hf.height(q.x, q.z, true); if (n.E - g - PIE <= 0.15) continue;
          if ((this.vert.get(kj(q.x, q.z)) || []).some((j) => this.infra.bridges[j].grupo !== d.b.grupo)) return 'su punta empalma con otro puente';
          if (!acceso) return 'no le alcanza el largo';
          const tx = fin ? q.tx : -q.tx, tz = fin ? q.tz : -q.tz;
          const r = d.b.foot ? this._escalera(d.b, q.x, q.z, tx, tz, n.E, p, acceso, T) : this._calle(d.b, q.x, q.z, tx, tz, n.E, p, acceso, T);
          if (typeof r === 'string') return r;
          if (r.subir) { n.E = r.subir; subio = true; continue; }
          accesos.push({ d, fin, pts: r });
          yield;
        }
      }
      if (!subio) break;
      if (vuelta === 6) return 'una calle pasa junto a la punta, más alta de lo que se puede subir';
    }
    return { datos, accesos, escalera };
  }

  // ¿Hay una calzada bajo (x, z) que un tablero de semiancho hw toparía? propio(t): la que no cuenta.
  _tapona(x, z, hw, propio) {
    for (const t of this.calles.tramos(x, z, hw + 20)) {
      if (t.hw >= 2 && dSeg(x, z, t.x0, t.z0, t.x0 + t.tx * t.len, t.z0 + t.tz * t.len) <= t.hw + hw && !propio(t)) return true;
    }
    return false;
  }

  // El tramo de calle que continúa desde (px, pz) en la dirección (ux, uz), o null.
  _sigue(px, pz, ux, uz) {
    let sig = null;
    for (const t of this.calles.tramos(px, pz, 2)) {
      if (t.hw < 2) continue;
      for (const [ax, az, bx, bz] of [[t.x0, t.z0, t.x0 + t.tx * t.len, t.z0 + t.tz * t.len], [t.x0 + t.tx * t.len, t.z0 + t.tz * t.len, t.x0, t.z0]]) {
        if (Math.hypot(ax - px, az - pz) > 1.2) continue;
        const dot = ((bx - ax) * ux + (bz - az) * uz) / t.len; if (dot > 0.7 && (!sig || dot > sig.dot)) sig = { dot, bx, bz };
      }
    }
    return sig;
  }

  // Acceso vehicular: sigue la calle que continúa desde la punta. Va a la altura del tablero hasta pasar las calles que
  // cruzan y de ahí baja con la pendiente dada hasta el suelo.
  _calle(b, x, z, tx, tz, y0, p, max, T) {
    const hf = this.infra.hf, pts = [];
    let ux = tx, uz = tz, px = x, pz = z, s = 0, alto = 0; // alto: hasta dónde va sin bajar
    let resto = 0; // metros que quedan del tramo de calle que se está siguiendo
    const propio = (t) => Math.abs(t.tx * ux + t.tz * uz) > 0.87; // lo paralelo es esta misma calle o la otra calzada
    for (let paso = 0; paso < 200; paso++) {
      if (resto < 0.05) {
        const sig = this._sigue(px, pz, ux, uz);
        if (sig) { resto = Math.hypot(sig.bx - px, sig.bz - pz); ux = (sig.bx - px) / resto; uz = (sig.bz - pz) / resto; }
        else resto = max; // sin calle que seguir: recto
      }
      const d = Math.min(3, resto); px += ux * d; pz += uz * d; s += d; resto -= d;
      if (s > max) return 'el acceso queda demasiado largo';
      const g = hf.height(px, pz, true);
      let y = y0 - p * Math.max(0, s - alto), fin = false;
      if (y <= g + PIE + 0.05) { y = g + PIE; fin = true; }
      if (y - g > 0.8 && y - T - g < GALIBO - 0.5 && this._tapona(px, pz, b.hw, propio)) {
        if (y0 - T - g < GALIBO - 0.5) return { subir: g + GALIBO + T };
        alto = s; y = y0; fin = false;
        for (const q of pts) q.y = y0;
      }
      pts.push({ x: px, z: pz, y, g, tx: ux, tz: uz, m: 1 });
      if (fin) return pts;
    }
    return 'el acceso queda demasiado largo';
  }

  // Acceso peatonal: rampa o escalera recta; si no cabe, doblada en ángulo recto o devuelta al lado. Sobre las calzadas
  // sigue plana y baja después.
  _escalera(b, x, z, tx, tz, y0, p, max, T) {
    const hf = this.infra.hf, nx = -tz, nz = tx, formas = [[[tx, tz, max]]];
    if (p > 0.2) for (const k of [1, -1]) formas.push([[tx, tz, 1.6], [nx * k, nz * k, max]], [[tx, tz, 1.6], [nx * k, nz * k, 2.4], [-tx, -tz, max]]);
    // si ninguna cabe: seguir plano un trecho antes de doblar o de bajar
    if (p > 0.2) for (const d of [7, 14]) for (const k of [1, -1]) formas.push([[tx, tz, d], [nx * k, nz * k, max]], [[tx, tz, 1.6], [nx * k, nz * k, d], [tx, tz, max]]);
    const propio = (t) => Math.abs(t.tx * tx + t.tz * tz) > 0.94 && dSeg(x, z, t.x0, t.z0, t.x0 + t.tx * t.len, t.z0 + t.tz * t.len) < 1.5;
    let motivo = 'no hay dónde poner la bajada', subir = 0;
    for (const forma of formas) {
      const pts = [];
      let px = x, pz = z, s = 0, alto = forma.length > 1 ? 1.6 : 0, fin = false, malo = false;
      for (const [ux, uz, largo] of forma) {
        if (fin || malo) break;
        if (pts.length) { // quiebre: la sección del codo va por la bisectriz
          const q = pts[pts.length - 1], bx = q.tx + ux, bz = q.tz + uz, l = Math.hypot(bx, bz) || 1;
          q.tx = bx / l; q.tz = bz / l; q.m = Math.min(1.5, 2 / l);
        }
        for (let a = 0; a < largo - 0.01 && !fin && !malo; ) {
          const d = Math.min(p > 0.2 ? 1.2 : 3, largo - a); a += d; s += d; px += ux * d; pz += uz * d;
          const g = hf.height(px, pz, true);
          let y = y0 - p * Math.max(0, s - alto);
          if (y <= g + PIE + 0.05) { y = g + PIE; fin = true; }
          if (s > 1.7 && y - T - g < GALIBO - 0.5 && this._tapona(px, pz, HW_PEA, propio)) {
            // solo la bajada recta se puede correr más allá de la calzada
            if (s > max * 0.8) { malo = true; motivo = 'la bajada caería sobre una calzada'; break; }
            if (y0 - T - g < GALIBO - 0.5) { subir = g + GALIBO + T; malo = true; break; }
            alto = s; y = y0; fin = false;
            for (const q of pts) q.y = y0;
          }
          for (const o of this._puentes(px, pz)) {
            if (o.grupo === b.grupo) continue; const q = o.pts;
            for (let i = 0; i + 3 < q.length; i += 2) {
              if (dSeg(px, pz, q[i], q[i + 1], q[i + 2], q[i + 3]) >= o.hw - 0.2) continue;
              let cerca = 1e9, yo = 0; for (const e of o.base || (o.base = this.infra._perfilBase(o))) { const h = Math.hypot(e.x - px, e.z - pz); if (h < cerca) { cerca = h; yo = e.y; } }
              if (Math.abs(y - yo) < 3) { malo = true; motivo = 'la bajada chocaría con otro puente'; } // con 3 m de diferencia caben los dos
            }
          }
          pts.push({ x: px, z: pz, y, g, tx: ux, tz: uz, m: 1 });
        }
      }
      if (fin && !malo) return pts;
    }
    return subir ? { subir } : motivo;
  }

  // Deja en cada puente que cambió su perfil nuevo (con los accesos), sus medidas y sus pilares.
  _aplica({ datos, accesos, escalera }, T) {
    for (const d of datos) {
      if (d.fijo) continue;
      const mios = accesos.filter((a) => a.d === d);
      let cambia = mios.length > 0;
      const punta = (i) => i === 0 || i === d.fino.length - 1;
      let st = d.fino.map((q, i) => { const n = d.nodos[i], y = Math.max(q.y, n.E, punta(i) ? n.y0 : -Infinity); if (y > q.y + 0.15) cambia = true; return { x: q.x, z: q.z, y, g: q.g, tx: q.tx, tz: q.tz, m: 1 }; });
      if (!cambia) continue;
      for (const a of mios) {
        if (a.fin) st = st.concat(a.pts);
        else st = a.pts.slice().reverse().map((q) => ({ ...q, tx: -q.tx, tz: -q.tz })).concat(st);
      }
      const b = d.b;
      if (b.foot) b.hw = HW_PEA; b.walk = b.foot ? 0 : BORDE_VEH;
      b.crudo = { st: this._ralea(st), elev: { T, escalera: !!escalera } };
    }
  }

  _anota(b, st) {
    const H = this.infra.HASH, hash = this.infra.hash;
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], c = st[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 32));
      for (let j = 0; j <= n; j++) {
        const k = Math.floor((a.x + ((c.x - a.x) * j) / n) / H) * 8192 + Math.floor((a.z + ((c.z - a.z) * j) / n) / H), l = hash.get(k);
        if (!l) hash.set(k, [b]); else if (!l.includes(b)) l.push(b);
      }
    }
  }

  // Pilares: cada tanto donde el tablero queda en el aire, corridos para no pisar ninguna calzada.
  *_pilas(b, st, T) {
    const pilas = [], hf = this.infra.hf, L = st[st.length - 1].s, paso = b.foot ? 14 : 24;
    const en = (s) => {
      let i = 0; while (i < st.length - 2 && st[i + 1].s < s) i++;
      const a = st[i], c = st[i + 1], d = c.s - a.s || 1, t = Math.max(0, Math.min(1, (s - a.s) / d));
      return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, y: a.y + (c.y - a.y) * t, tx: (c.x - a.x) / d, tz: (c.z - a.z) / d };
    };
    const libre = (x, z, q, la, an) => {
      if (this.enAgua(x, z, Math.hypot(la, an) + ORILLA)) return false; // ni en el agua ni en los muros de la orilla
      if (this._ocupada(x, z, Math.hypot(la, an) + 2)) return false; // ni contra una pila del Metro
      for (const t of this.calles.tramos(x, z, 24)) {
        const ex = t.x0 + t.tx * t.len, ez = t.z0 + t.tz * t.len;
        if (Math.abs(t.tx * q.tx + t.tz * q.tz) > 0.94 && dSeg(q.x, q.z, t.x0, t.z0, ex, ez) < 1.5) continue; // lo pintado bajo el propio puente
        if (dSeg(x, z, t.x0, t.z0, ex, ez) < t.hw + Math.hypot(la, an) + 0.1) return false;
      }
      return true;
    };
    const la = b.foot ? 0.22 : 0.45, an = b.foot ? 0.22 : 0.45, lados = b.foot ? [0] : [-0.62 * b.hw, 0.62 * b.hw];
    let ultimo = -paso * 0.6, hechas = 0;
    for (let s = 1.5; s < L - 1; s += 1.5) {
      if (s - ultimo < paso) continue;
      const q = en(s), g = hf.height(q.x, q.z, true); if (q.y - T - g < 2.2) continue;
      let puso = false;
      for (const o of lados) {
        const x = q.x - q.tz * o, z = q.z + q.tx * o; if (!libre(x, z, q, la, an)) continue;
        pilas.push({ x, z, tx: q.tx, tz: q.tz, la, an, y0: hf.height(x, z, true) - 0.8, top: q.y - T - (b.foot ? 0 : 0.5), cx: q.x, cz: q.z, viga: !puso && !b.foot }); puso = true;
      }
      if (puso) ultimo = s;
      if (++hechas % 3 === 0) yield;
    }
    return pilas;
  }
}
