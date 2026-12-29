// Barandas peatonales, bandejones, rejas de automotoras, bodegas y sitios, muros y mallas de autopista, segregadores de
// ciclovía, pilotes y rejas de árbol (data/bordes/, por zona; tools/bordes/genera.mjs). Las calles, semáforos, colegios y
// recintos son del mapa; que ahí haya una baranda o una reja es una regla (tools/bordes/INFORME.md). Todo lo cercano va en
// una sola malla (una llamada de dibujo) que se arma de a poco: completa de cerca y simple de lejos. ?bordes=0 lo apaga.
// Antes de jugar solo se pide el índice; las formas (bordes_formas.js) llegan al partir.
import * as F from './bordes_datos.js';
import { turno } from './turno.js';

const CELDA = 64, PLAZO = 1.6, MOVER = 8, LEJOS_ORIGEN = 1200; // m, ms por cuadro, m para revisar, m para cambiar el origen

export class Bordes {
  constructor({ hf, manifest, env, shadowTex, liviano, suave }) {
    this.opciones = { manifest, env, shadowTex, liviano: !!liviano, suave }; this.hf = hf; this.liviano = !!liviano;
    this.celdas = new Map(); this.zonas = new Set(); this.index = null; this.malla = null; this.pidiendo = false;
    this.cola = []; this.obra = null; this.hechas = new Set(); this.cx = this.cz = this.ox = this.oz = 1e9; this.cambio = false; this.cuando = 0;
    this.veredas = null; this.piso = null; this.deck = null; this.scene = null; this.p = [0, 0];
    this.stats = { piezas: 0, vertices: 0, peor: 0, armadas: 0, sinSitio: 0 };
    fetch(new URL('../data/bordes/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => { this.index = new Set(l); });
  }

  cota(x, z) {
    let y = this.hf.height(x, z, true);
    if (this.veredas) y = Math.max(y, this.veredas.cota(x, z));
    if (this.piso) y = Math.max(y, this.piso(x, z));
    return y;
  }

  _pide(key) {
    this.zonas.add(key);
    fetch(new URL(`../data/bordes/${key}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => {
        const [i, j] = key.split('_').map(Number);
        for (const it of F.leer(b, i, j)) {
          const s = F.SUELTAS(it.t), x = s ? it.x : it.x + it.dx / 2, z = s ? it.z : it.z + it.dz / 2, k = Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA);
          let c = this.celdas.get(k); if (!c) this.celdas.set(k, (c = { x: (Math.floor(x / CELDA) + 0.5) * CELDA, z: (Math.floor(z / CELDA) + 0.5) * CELDA, l: [], nivel: -1, quiere: -1, of: 0, n: 0, y: 0, d: 0 }));
          c.l.push(it); c.viejo = true;
        }
        this.cambio = true;
      })
      .catch((e) => { console.warn('[bordes]', key, e); this.zonas.delete(key); });
  }

  update(camera) {
    if (!this.index) return;
    if (!this.malla) {
      if (!this.pidiendo) { this.pidiendo = true; import('./bordes_formas.js').then((m) => { this.malla = m.malla(this.opciones); this.scene.add(this.malla.trozos.malla); this.cambio = true; }).catch((e) => { console.warn('[bordes]', e); this.pidiendo = false; }); }
      return;
    }
    const x = camera.position.x, z = camera.position.z, t0 = performance.now();
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER || t0 - this.cuando > 1500) this._revisa(x, z, t0);
    else if (this.obra || this.cola.length) this._avanza(t0 + turno.pide('bordes', PLAZO));
    else return;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
  }

  _revisa(x, z, ahora) {
    this.cx = x; this.cz = z; this.cambio = false; this.cuando = ahora;
    const R = this.malla.R, lejos = R[1];
    for (let i = Math.floor((x - lejos - CELDA) / F.ZONA); i <= Math.floor((x + lejos + CELDA) / F.ZONA); i++) for (let j = Math.floor((z - lejos - CELDA) / F.ZONA); j <= Math.floor((z + lejos + CELDA) / F.ZONA); j++) { const k = i + '_' + j; if (this.index.has(k) && !this.zonas.has(k)) this._pide(k); }
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se arma otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const c of this.hechas) this._suelta(c);
      this.obra = null;
      const m = this.malla.trozos.malla; m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix);
    }
    const nivel = (c, d) => (d < R[0] * (c.nivel === 0 ? 1.15 : 1) ? 0 : d < lejos * (c.nivel >= 0 ? 1.1 : 1) ? 1 : -1);
    for (const c of this.hechas) if (nivel(c, Math.hypot(c.x - x, c.z - z)) < 0) this._suelta(c);
    const cola = [], n = Math.ceil(lejos / CELDA) + 1, ci = Math.floor(x / CELDA), cj = Math.floor(z / CELDA);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const c = this.celdas.get((ci + i) * 65536 + cj + j); if (!c) continue;
      const d = Math.hypot(c.x - x, c.z - z), q = nivel(c, d);
      if (q < 0) continue;
      // el relieve y las veredas de cerca llegan después: si el suelo cambió, se rehace
      if (q !== c.nivel || c.viejo || (q === 0 && Math.abs(this.cota(c.l[0].x, c.l[0].z) - c.y) > 0.06)) { c.quiere = q; c.d = d; cola.push(c); }
    }
    cola.sort((a, b) => b.d - a.d); this.cola = cola; // se saca del final: primero lo cercano
    if (this.obra && !cola.includes(this.obra.c)) this.obra = null; else if (this.obra) cola.splice(cola.indexOf(this.obra.c), 1);
  }

  _suelta(c) {
    if (c.n > 0) this.malla.trozos.suelta(c.of, c.n);
    c.n = 0; c.nivel = -1; this.hechas.delete(c);
  }

  // Arma celdas pieza por pieza hasta la hora `fin`; la celda cambia entera cuando está lista.
  _avanza(fin) {
    const M = this.malla;
    do {
      if (!this.obra) {
        const c = this.cola.pop(); if (!c) break;
        M.empieza(this.ox, this.oz); c.viejo = false; this.obra = { c, k: 0, nivel: c.quiere };
      }
      const o = this.obra, c = o.c;
      if (o.k < c.l.length) { M.arma(c.l[o.k++], o.nivel, this); continue; }
      this._suelta(c);
      const n = M.n();
      if (n) { const of = M.trozos.pide(n); if (of >= 0) { c.of = of; c.n = n; M.escribe(of); } else this.stats.sinSitio++; }
      c.nivel = o.nivel; c.y = this.cota(c.l[0].x, c.l[0].z); this.hechas.add(c); this.obra = null; this.stats.armadas++;
    } while (performance.now() < fin);
    this.stats.piezas = this.hechas.size; this.stats.vertices = M.trozos.tope;
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese barandas, rejas ni postes; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const p = this.p; p[0] = x; p[1] = z;
    const i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      if (x < i * CELDA - 14 || x > (i + 1) * CELDA + 14 || z < j * CELDA - 14 || z > (j + 1) * CELDA + 14) continue;
      const c = this.celdas.get(i * 65536 + j); if (!c) continue;
      for (let k = 0; k < c.l.length; k++) {
        const it = c.l[k], alto = F.ALTO[it.t];
        if (alto <= 0.4) continue;
        if (F.SUELTAS(it.t)) { this._poste(it.x, it.z, it.t === F.REJA_ARBOL ? 0.6 : 0.12, alto, y, r); continue; }
        const dx = it.dx, dz = it.dz;
        if (p[0] < Math.min(it.x, it.x + dx) - 1 || p[0] > Math.max(it.x, it.x + dx) + 1 || p[1] < Math.min(it.z, it.z + dz) - 1 || p[1] > Math.max(it.z, it.z + dz) + 1) continue;
        const L = Math.hypot(dx, dz) || 1;
        if (it.t === F.BOLARDOS || it.t === F.HITO) { const n = F.partes(L, F.CADA[it.t]); for (let q = 0; q <= n; q++) this._poste(it.x + (dx * q) / n, it.z + (dz * q) / n, F.ANCHO[it.t], alto, y, r); continue; }
        let u = Math.max(0, Math.min(1, ((p[0] - it.x) * dx + (p[1] - it.z) * dz) / (L * L)));
        if (it.t === F.BARANDA) { const n = F.partes(L, F.MODULO), q = Math.min(n - 1, Math.floor(u * n)); if (F.estado(it.x + (dx * (q + 0.5)) / n, it.z + (dz * (q + 0.5)) / n) === 1) continue; } // falta ese módulo: se pasa
        const ex = p[0] - it.x - dx * u, ez = p[1] - it.z - dz * u, d = Math.hypot(ex, ez), lim = r + F.ANCHO[it.t];
        if (d >= lim || d < 1e-4) continue;
        const suelo = it.t === F.MALLA_PUENTE ? (this.deck ? this.deck(p[0], p[1]) : -Infinity) : this.cota(it.x + dx * u, it.z + dz * u);
        if (y > suelo + alto || y < suelo - 1.5) continue;
        p[0] += (ex / d) * (lim - d); p[1] += (ez / d) * (lim - d);
      }
    }
    return p;
  }
  _poste(x, z, ancho, alto, y, r) {
    const p = this.p, ex = p[0] - x, ez = p[1] - z, lim = r + ancho; if (Math.abs(ex) >= lim || Math.abs(ez) >= lim) return;
    const d = Math.hypot(ex, ez); if (d >= lim || d < 1e-4) return;
    const suelo = this.cota(x, z); if (y > suelo + alto || y < suelo - 1.5) return;
    p[0] += (ex / d) * (lim - d); p[1] += (ez / d) * (lim - d);
  }
}
