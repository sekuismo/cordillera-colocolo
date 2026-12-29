// Tránsito y gente del resto de la región. Los datos vienen por zona de 4096 m (data/vida_region, tools/build_vida_region.py, todo
// de OpenStreetMap), se piden al acercarse y se sueltan al alejarse. La red de calles se suma a la de los sectores que ya existen
// (vida.js) en un solo grafo, de a pocos por cuadro, sin sacar los vehículos que ya andan. ?region=0 lo apaga.
const ZONA = 4096, CEL = 64, PIDE = 800, SUELTA = 1300, MS = 1.2; // m: zona, celda de gente, a cuánto se pide y se suelta; ms de trabajo por cuadro
const RAPIDEZ = [22, 18, 12.5, 11, 9.5, 7.8];                       // m/s por clase: autopista, troncal, primaria, secundaria, terciaria, calle
// Personas por m² caminable [calle, avenida o plaza] según el nivel del lugar. SUPUESTO: no hay conteos de peatones.
const GENTE = [null, [1 / 600, 1 / 250], [1 / 350, 1 / 130], [1 / 200, 1 / 75], [1 / 120, 1 / 45]], NOCHE = 0.3;
const lejos = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));

export class Region {
  constructor({ rodado, skyline, alCambiar }) {
    this.rodado = rodado; this.alCambiar = alCambiar; this.zonas = new Map(); this.cola = []; this.obra = null; this.hay = null; this.falla = false;
    this.torres = new Map(); for (const t of skyline || []) { const k = Math.floor(t[0] / 256) * 65536 + Math.floor(t[1] / 256); if (!this.torres.has(k)) this.torres.set(k, []); this.torres.get(k).push(t); }
    fetch(new URL('../data/vida_region/indice.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.formato === 1) this.hay = new Set(d.zonas); else this.falla = true; }).catch(() => { this.falla = true; });
  }
  torresCerca(x, z) { const o = []; for (let i = Math.floor(x / 256) - 1; i <= Math.floor(x / 256) + 1; i++) for (let j = Math.floor(z / 256) - 1; j <= Math.floor(z / 256) + 1; j++) o.push(...(this.torres.get(i * 65536 + j) || [])); return o; }

  update(cx, cz) {
    if (!this.hay) return;
    const R = this.rodado;
    for (let i = Math.floor((cx - PIDE) / ZONA); i <= Math.floor((cx + PIDE) / ZONA); i++) for (let j = Math.floor((cz - PIDE) / ZONA); j <= Math.floor((cz + PIDE) / ZONA); j++) {
      const k = i + '_' + j; if (this.zonas.has(k) || !this.hay.has(k) || lejos(cx, cz, i * ZONA, j * ZONA, (i + 1) * ZONA, (j + 1) * ZONA) > PIDE) continue;
      const q = { k, i, j, lista: false }; this.zonas.set(k, q); this._baja(q);
    }
    for (const [k, q] of this.zonas) if (q.lista && lejos(cx, cz, q.i * ZONA, q.j * ZONA, (q.i + 1) * ZONA, (q.j + 1) * ZONA) > SUELTA) { this.zonas.delete(k); this.cola.push(R._quita(k)); }
    // Las redes de los sectores que ya existen entran y salen igual.
    for (const [n, q] of R.redes.entries()) {
      const [x0, z0, x1, z1] = q.rect, d = lejos(cx, cz, x0, z0, x1, z1), k = 'sector ' + x0 + ' ' + z0;
      if (!q.puesta && d < PIDE) { q.puesta = true; this.cola.push(R._pon(k, R._delSector(q, n), q.rect)); }
      else if (q.puesta && d > SUELTA) { q.puesta = false; this.cola.push(R._quita(k)); }
    }
    const t0 = performance.now();
    while (performance.now() - t0 < MS) {
      if (!this.obra) { this.obra = this.cola.shift() || null; if (!this.obra) break; }
      if (this.obra.next().done) { this.obra = null; this.alCambiar(); }
    }
  }
  _baja(q) {
    fetch(new URL(`../data/vida_region/${q.k}.bin`, import.meta.url)).then(async (r) => (r.ok ? new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : null))
      .then((b) => { if (this.zonas.get(q.k) !== q) return; if (!b || b[0] !== 86) { q.lista = true; return; } this.cola.push(this._lee(q, b)); }).catch(() => { q.lista = true; });
  }
  *_lee(q, b) {
    let o = 4;
    const u = () => { let v = 0, s = 1, c; do { c = b[o++]; v += (c & 127) * s; s *= 128; } while (c > 127); return v; }, z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
    const ox = q.i * ZONA * 10, oz = q.j * ZONA * 10, T = [];
    let px = ox, pz = oz;
    for (let n = u(), i = 0; i < n; i++) {
      const c = b[o++], lanes = b[o++], cls = c & 7, doble = c & 8, fw = lanes & 15, bw = lanes >> 4, rf = u(), rb = doble ? u() : 0, m = u(), P = [];
      let x = px, y = pz; for (let j = 0; j < m; j++) { x += z(); y += z(); P.push([x, y]); if (!j) { px = x; pz = y; } }
      const paradas = () => { const l = []; for (let k = u(), a = 0, j = 0; j < k; j++) l.push((a += u())); return l; };
      const par = paradas(), par2 = doble ? paradas() : [];
      for (const [pistas, Q, r, p] of [[fw, P, rf, par], [bw, doble ? [...P].reverse() : null, rb, par2]]) if (pistas && Q) T.push({ cls, n: pistas, total: fw + bw, v: RAPIDEZ[cls], r, P: Q, par: p });
      if (i % 40 === 39) yield;
    }
    const plazas = [];
    for (let n = u(), i = 0; i < n; i++) {
      const m = u(), P = []; let x = q.i * ZONA, y = q.j * ZONA; for (let j = 0; j < m; j++) { x += z(); y += z(); P.push([x, y]); }
      const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); plazas.push({ P, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
      if (i % 20 === 19) yield;
    }
    q.nivel = b.slice(o, o + 4096);
    // Avenidas (se camina junto a ellas con más gente) y autopistas (nadie cerca), por cuadro de 64 m.
    const ejes = new Map(), vetos = new Map();
    const marca = (M, s, R) => { for (let i = Math.floor((Math.min(s[0], s[2]) - R) / CEL); i <= Math.floor((Math.max(s[0], s[2]) + R) / CEL); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - R) / CEL); j <= Math.floor((Math.max(s[1], s[3]) + R) / CEL); j++) { const k = i * 65536 + j; if (!M.has(k)) M.set(k, []); M.get(k).push(s); } };
    for (let n = 0; n < T.length; n++) {
      const t = T[n]; if (t.cls < 5) for (let k = 1; k < t.P.length; k++) { const s = [t.P[k - 1][0] / 10, t.P[k - 1][1] / 10, t.P[k][0] / 10, t.P[k][1] / 10]; if (t.cls < 2) marca(vetos, [...s, t.cls ? 9 : 12], 14); else marca(ejes, s, 14); }
      if (n % 100 === 99) yield;
    }
    const info = { ejes, plazas, vetos };
    q.cuadros = GENTE.map((d) => d && { d, noche: NOCHE, info, reg: true, n: 'region' });
    // Tránsito: menos en colectoras, y mucho menos donde no hay ciudad.
    for (const t of T) { const m = t.P[t.P.length >> 1], nivel = this._nivel(q, m[0] / 10, m[1] / 10); t.k = (t.cls > 3 ? 0.6 : 1) * (nivel ? 1 : 0.25); }
    yield* this.rodado._pon(q.k, T, [q.i * ZONA, q.j * ZONA, (q.i + 1) * ZONA, (q.j + 1) * ZONA]);
    q.lista = true;
  }
  _nivel(q, x, z) { const i = Math.floor(x / CEL) - q.i * 64, j = Math.floor(z / CEL) - q.j * 64; return i >= 0 && j >= 0 && i < 64 && j < 64 ? q.nivel[j * 64 + i] : 0; }
  // Lo que vida.js pide para poner gente en un cuadro de 64 m; null: ahí no va nadie (o la zona no está).
  zona(x, z) {
    const q = this.zonas.get(Math.floor(x / ZONA) + '_' + Math.floor(z / ZONA));
    return q && q.lista && q.nivel ? q.cuadros[this._nivel(q, x, z)] : null;
  }
  // ¿Falta todavía la zona de ese punto?
  pendiente(x, z) {
    if (!this.hay) return !this.falla;
    const k = Math.floor(x / ZONA) + '_' + Math.floor(z / ZONA), q = this.zonas.get(k);
    return q ? !q.lista : this.hay.has(k);
  }
}
