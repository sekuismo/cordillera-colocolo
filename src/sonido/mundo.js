// Lee el juego y llena la escena del director: dónde se está y qué hay alrededor. Solo lee; no cambia nada.
// Posiciones y contornos son del juego (OpenStreetMap); las distancias y umbrales con que algo "se oye" son SUPUESTO.
// Cada revisión es chica y van por turnos, una por vez; los pesos se acercan de a poco a su meta (unos 2 s).
import { AMBIENTES, AUTOS, escenaVacia } from './director.js';
import { PILETA } from '../monumentos_datos.js';
import { turno } from '../turno.js';

const LADO = 128;
const AVENIDA = 0, AUTOPISTA = 1, RIO = 2, TIERRA = 3;
const lim = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const PIE = [[0, 0], [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];

// Índice de las calles grandes, los ríos y las huellas (data.lines), armado de a pocos milisegundos.
export class Lineas {
  constructor(lines) { this.L = lines; this.m = new Map(); this.listo = false; this.it = this._arma(); this.hit = { d: 0, x: 0, z: 0, tx: 1, tz: 0 }; }
  *_arma() {
    const fuentes = [];
    for (const k of ['pav', 'ter', 'river', 'canal', 'dirt', 'path']) if (this.L[k]) fuentes.push([k, this.L[k]]);
    let n = 0;
    for (const [k, c] of fuentes) for (let i = 0; i < c.types.length; i++) {
      const w = c.types[i];
      const clase = k === 'river' || k === 'canal' ? (w >= 120 ? RIO : -1) : k === 'dirt' || k === 'path' ? TIERRA : w >= 150 ? AUTOPISTA : w >= 70 ? AVENIDA : -1;
      if (clase < 0) continue;
      for (let q = c.offsets[i]; q + 1 < c.offsets[i + 1]; q++) {
        const x0 = c.coords[q * 2], z0 = c.coords[q * 2 + 1], x1 = c.coords[q * 2 + 2], z1 = c.coords[q * 2 + 3];
        const pasos = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (LADO / 2))); let ult = null;
        for (let s = 0; s <= pasos; s++) {
          const key = (Math.floor((x0 + ((x1 - x0) * s) / pasos) / LADO) * 65536 + Math.floor((z0 + ((z1 - z0) * s) / pasos) / LADO)) * 4 + clase;
          if (key === ult) continue; ult = key;
          let l = this.m.get(key); if (!l) this.m.set(key, (l = [])); l.push(x0, z0, x1, z1);
        }
        if (!(++n & 63)) yield;
      }
    }
    this.listo = true;
  }
  avanza(fin) { while (!this.listo && performance.now() < fin) this.it.next(); }
  // Lo más cercano de una clase dentro de `max` m: distancia, punto y dirección. null si no hay (o aún no está armado).
  cerca(clase, x, z, max) {
    if (!this.listo) return null;
    let best = max * max, hay = false; const h = this.hit, n = Math.ceil(max / LADO), cx = Math.floor(x / LADO), cz = Math.floor(z / LADO);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) {
      const l = this.m.get((i * 65536 + j) * 4 + clase); if (!l) continue;
      for (let q = 0; q < l.length; q += 4) {
        const ex = l[q + 2] - l[q], ez = l[q + 3] - l[q + 1], len = ex * ex + ez * ez || 1e-6;
        const t = Math.max(0, Math.min(1, ((x - l[q]) * ex + (z - l[q + 1]) * ez) / len)), px = l[q] + ex * t, pz = l[q + 1] + ez * t, d = (x - px) ** 2 + (z - pz) ** 2;
        if (d < best) { best = d; hay = true; h.x = px; h.z = pz; const s = Math.sqrt(len); h.tx = ex / s; h.tz = ez / s; }
      }
    }
    if (!hay) return null;
    h.d = Math.sqrt(best); return h;
  }
}

export class Mundo {
  constructor(J) {
    this.J = J; this.E = escenaVacia(); this.meta = {}; for (const a of AMBIENTES) this.meta[a] = 0;
    this.lineas = new Lineas(J.lines); this.n = 0; this.t = 0; this.paradas = new WeakSet(); this.susto = new WeakSet(); this.cerca = [];
    // templos hechos a mano en el centro (urban.js), que no están en data/equip
    this.templos = [];
    for (const u of J.urban?.zonas || []) for (const q of u.b) if (/^(Catedral |Iglesia |Basílica |Antigua Iglesia|Primera Iglesia)/.test(q.nombre || '')) this.templos.push({ x: u.x0 + q.rings[0][0][0], z: u.z0 + q.rings[0][0][1], H: q.alto });
    this.tareas = [this._calles, this._casas, this._ferias, this._parque, this._agua, this._metro, this._cerro, this._lugares, this._cosas];
  }
  _punto(a, x, y, z) { const p = this.E.punto[a]; p.x = x; p.y = y; p.z = z; }
  _fuente(F, x, y, z) { F.en = true; F.x = x; F.y = y; F.z = z; }

  // una vez por cuadro
  cuadro(dt) {
    if (!this.lineas.listo) this.lineas.avanza(performance.now() + Math.min(1.5, turno.pide('sonido', 1.2)));
    this.t += dt;
  }
  // unas 15 veces por segundo
  lee(dt, x, y, z) {
    const E = this.E, J = this.J;
    E.x = x; E.y = y; E.z = z; E.hora = J.env.hour; E.dia = J.ferias ? J.ferias.dia : 2;
    E.bruma = lim(J.env.storm); E.lluvia = J.env.storm > 0.3 ? J.env.storm : 0;
    this.tareas[this.n++ % this.tareas.length].call(this, x, y, z);
    const k = 1 - Math.exp(-dt / 1.6);
    for (const a of AMBIENTES) E.peso[a] += (this.meta[a] - E.peso[a]) * k;
    this._autos(x, y, z); this._trenes(x, y, z);
  }

  _calles(x, y, z) {
    const L = this.lineas, alto = (px, pz) => this.J.hf.height(px, pz) + 1;
    let h = L.cerca(AVENIDA, x, z, 110);
    this.meta.avenida = h ? lim((90 - h.d) / 65) : 0; if (h) this._punto('avenida', h.x, alto(h.x, h.z), h.z);
    h = L.cerca(AUTOPISTA, x, z, 700);
    this.meta.autopista = h ? lim((650 - h.d) / 450) : 0; if (h) this._punto('autopista', h.x, alto(h.x, h.z), h.z);
  }
  _casas(x, y, z) {
    // las casas cargadas de la zona (props.real[5]: x, z, giro, escala, variante), aunque todavía no se dibujen
    const J = this.J, m = J.props.real?.[5], C = J.props.types[5].cell; let n = 0, izq = false, der = false;
    const s = J.props.streets.nearest(x, z, 30), tx = s ? s.tx : 1, tz = s ? s.tz : 0, hw = s ? s.hw : 0;
    if (s) { this._fuente(this.E.calle, x - s.px, y, z - s.pz); this.E.calle.tx = tx; this.E.calle.tz = tz; } else this.E.calle.en = false;
    if (m) for (let i = Math.floor((x - 40) / C); i <= Math.floor((x + 40) / C); i++) for (let j = Math.floor((z - 40) / C); j <= Math.floor((z + 40) / C); j++) {
      const c = m.get(i * 65536 + j); if (!c) continue;
      for (let k = 0; k < c.length; k += 5) {
        const dx = c[k] - x, dz = c[k + 1] - z; if (dx * dx + dz * dz > 1600) continue;
        n++;
        if (Math.abs(dx * tx + dz * tz) < 9) { const l = dz * tx - dx * tz; if (l > 0 && l < 11) izq = true; else if (l < 0 && l > -11) der = true; }
      }
    }
    const centro = J.urban && J.urban.dentro(x, z);
    this.casas = n; const E = this.E;
    E.ciudad = centro ? 1 : lim(n / 10);
    this.meta.pasaje = E.ciudad * (s && hw <= 3.6 ? 1 : 0.35) * (1 - 0.7 * this.meta.avenida) * (centro ? 0.3 : 1) * (1 - 0.8 * (this.meta.parque || 0));
    // reverberación: muros a los dos lados de una calle angosta, o algo ancho encima
    let eco = izq && der && hw <= 4 ? 0.55 : 0;
    const P = J.paisaje, I = J.infra;
    if ((P && P.deckAt(x, z) > y + 2.5) || (I && I.deckAt(x, z) > y + 2.5)) eco = 1;
    E.encierro = eco;
  }
  _ferias(x, y, z) {
    const F = this.J.ferias; let w = 0;
    if (F) for (let i = 0; i < PIE.length; i++) {
      const r = i ? 45 : 0, px = x + PIE[i][0] * r, pz = z + PIE[i][1] * r, g = F.gente(px, pz) * (F.cerca(px, pz, 0) ? 1 : 0) * (i ? 0.55 : 1);
      if (g > w) { w = g; this._punto('feria', px, y + 1, pz); }
    }
    this.meta.feria = w;
  }
  _parque(x, y, z) {
    const P = this.J.plazas; let n = 0, sx = 0, sz = 0;
    if (P) for (const [a, b] of PIE) { if (P.ocupado(x + a * 22, z + b * 22)) { n++; sx += a; sz += b; } }
    this.meta.parque = lim(n / 5); this._punto('parque', x + sx, y + 1, z + sz);
    this.enPlaza = !!(P && P.ocupado(x, z));
  }
  _agua(x, y, z) {
    const h = this.lineas.cerca(RIO, x, z, 130);
    this.meta.rio = h ? lim((110 - h.d) / 80) : 0; if (h) this._punto('rio', h.x, this.J.hf.height(h.x, h.z) + 0.5, h.z);
    this.huella = !!this.lineas.cerca(TIERRA, x, z, 3);
  }
  _metro(x, y, z) {
    let best = 130, q = null;
    for (const v of this.J.paisaje?.viaductos || []) {
      const [a, b, c, d] = v.caja; if (x < a - best || x > c + best || z < b - best || z > d + best) continue;
      for (let i = 0; i + 1 < v.pts.length; i++) {
        const [x0, z0] = v.pts[i], ex = v.pts[i + 1][0] - x0, ez = v.pts[i + 1][1] - z0, len = ex * ex + ez * ez || 1e-6;
        const t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / len)), px = x0 + ex * t, pz = z0 + ez * t, dd = Math.hypot(x - px, z - pz);
        if (dd < best) { best = dd; const s = Math.sqrt(len); q = [px, pz, ex / s, ez / s]; }
      }
    }
    const V = this.E.via; this.meta.metro = q ? lim((120 - best) / 80) : 0; V.en = !!q;
    if (q) { const py = this.J.hf.height(q[0], q[1], true) + 8; this._punto('metro', q[0], py, q[1]); this._fuente(V, q[0], py, q[1]); V.tx = q[2]; V.tz = q[3]; }
  }
  _cerro(x, y, z) {
    const hf = this.J.hf, g = hf.height(x, z); let lo = g, hi = g;
    for (let i = 1; i < PIE.length; i++) { const h = hf.height(x + PIE[i][0] * 250, z + PIE[i][1] * 250); if (h < lo) lo = h; if (h > hi) hi = h; }
    const campo = 1 - this.E.ciudad, alta = lim((g - 1500) / 400);
    this.meta.cordillera = alta * (0.4 + 0.6 * campo);
    this.meta.cerro = lim(Math.max((hi - lo - 45) / 60, (g - 950) / 300)) * campo * (1 - alta) * (g - lo > 12 || g > 950 ? 1 : 0.3);
    this._punto('cerro', x, y, z); this._punto('cordillera', x, y, z);
  }
  // obra, colegio en recreo e iglesia
  _lugares(x, y, z) {
    const J = this.J, E = this.E; let obra = 0, cole = 0;
    if (J.campo) for (let i = Math.floor((x - 160) / 128); i <= Math.floor((x + 160) / 128); i++) for (let j = Math.floor((z - 160) / 128); j <= Math.floor((z + 160) / 128); j++) {
      for (const o of J.campo.celdas.get(i * 65536 + j) || []) if (o.k === 'O') { const w = lim((170 - Math.hypot(o.x - x, o.z - z)) / 110); if (w > obra) { obra = w; this._punto('obra', o.x, J.hf.height(o.x, o.z) + 4, o.z); } }
    }
    this.meta.obra = E.hora >= 8 && E.hora < 18 && E.dia !== 0 ? obra : 0;
    const h = E.hora, recreo = E.dia >= 1 && E.dia <= 5 && ((h >= 10 && h < 10.34) || (h >= 11.75 && h < 12) || (h >= 13.25 && h < 14)); // SUPUESTO
    let templo = 480; E.iglesia.en = false;
    for (const o of this.templos) { const d = Math.hypot(o.x - x, o.z - z); if (d < templo) { templo = d; this._fuente(E.iglesia, o.x, J.hf.height(o.x, o.z) + o.H, o.z); } }
    if (J.equip) for (let i = Math.floor((x - 480) / 64); i <= Math.floor((x + 480) / 64); i++) for (let j = Math.floor((z - 480) / 64); j <= Math.floor((z + 480) / 64); j++) {
      for (const o of J.equip.celdas.get(i * 65536 + j) || []) {
        if (o.cls === 1) { const d = Math.hypot(o.x - x, o.z - z); if (d < templo) { templo = d; this._fuente(E.iglesia, o.spire ? o.spire[0] : o.x, J.hf.height(o.x, o.z) + o.H, o.spire ? o.spire[1] : o.z); } }
        else if (o.cls === 0 && recreo) { const w = lim((130 - Math.hypot(o.x - x, o.z - z) + o.R) / 90); if (w > cole) { cole = w; this._punto('colegio', o.x, J.hf.height(o.x, o.z) + 1.5, o.z); } }
      }
    }
    this.meta.colegio = cole;
  }
  // piletas, aire acondicionado, perros y palomas a la vista
  _cosas(x, y, z) {
    const J = this.J, E = this.E; let best = 70; E.pileta.en = false;
    if (J.monumentos) for (let i = Math.floor((x - 70) / 128); i <= Math.floor((x + 70) / 128); i++) for (let j = Math.floor((z - 70) / 128); j <= Math.floor((z + 70) / 128); j++) {
      for (const o of J.monumentos.celdas.get(i * 65536 + j) || []) if (o.c === PILETA) { const d = Math.hypot(o.x - x, o.z - z); if (d < best) { best = d; this._fuente(E.pileta, o.x, J.hf.height(o.x, o.z) + 1, o.z); } }
    }
    best = 16; E.aire.en = false;
    for (const a of J.aires?.values() || []) { const d = Math.hypot(a[0] - x, a[2] - z); if (d < best) { best = d; this._fuente(E.aire, a[0], a[1], a[2]); } }
    E.perros.length = 0;
    for (const a of J.fauna?.lista || []) {
      const d = Math.hypot(a.x - x, a.z - z), ay = a.y ?? y;
      if (a.tipo !== 12) { if (d < 60) E.perros.push({ x: a.x, y: ay, z: a.z }); }
      else if (a.susto > 0.3) { if (!this.susto.has(a)) { this.susto.add(a); E.sucesos.push({ nombre: 'aleteo', x: a.x, y: ay + 1, z: a.z, vol: 0.4, ref: 6 }); } }
      else {
        this.susto.delete(a);
        if (d < 14 && (this.t * 7 + a.x) % 9 < 1.4) E.sucesos.push({ nombre: 'paloma', x: a.x, y: ay, z: a.z, vol: 0.2, ref: 5 });
      }
    }
  }
  // los vehículos que se mueven más cerca: son los mismos que se ven
  _autos(x, y, z) {
    const E = this.E, l = this.J.vida?.autos?.lista, c = this.cerca; c.length = 0;
    if (l && this.J.vida.activa !== false) for (const g of l) {
      if (g.fijo || g.pres < 0.5) continue;
      const dx = g.x - x, dz = g.z - z, d = dx * dx + dz * dz + (g.y - y) ** 2; if (d > 5625) continue;
      g._d = d;
      let i = c.length; while (i && c[i - 1]._d > d) i--;
      if (i < AUTOS) { c.splice(i, 0, g); if (c.length > AUTOS) c.pop(); }
      // la micro que llega a su paradero
      if (g.m === 1 && g.parada >= 0 && g.v < 0.4 && d < 3600) { if (!this.paradas.has(g)) { this.paradas.add(g); E.sucesos.push({ nombre: 'frenos', x: g.x, y: g.y + 1, z: g.z, vol: 0.6, ref: 10 }); } }
      else if (g.v > 2) this.paradas.delete(g);
    }
    for (let i = 0; i < AUTOS; i++) {
      const a = E.autos[i], g = c[i]; a.en = !!g; if (!g) continue;
      a.id = g.n; a.x = g.x; a.y = g.y + 0.8; a.z = g.z; a.vx = g.v * g.fx; a.vz = g.v * g.fz; a.micro = g.m === 1;
    }
    if (c.length) this.meta.avenida = Math.max(this.meta.avenida, lim((c.length - 2) / 3) * 0.6);
  }
  // barreras abajo y trenes del mapa (rieles.js)
  _trenes(x, y, z) {
    const R = this.J.rieles, E = this.E; E.barrera.en = E.tren.en = false;
    if (!R) return;
    let best = 260;
    for (const c of R.cerca || []) if (c.baja) { const d = Math.hypot(c.x - x, c.z - z); if (d < best) { best = d; this._fuente(E.barrera, c.x, y + 2, c.z); } }
    best = 400;
    for (const k of R.trenes?.cajas || []) { const d = Math.hypot(k[0] - x, k[1] - z); if (d < best) { best = d; this._fuente(E.tren, k[0], k[5] + 2, k[1]); } }
  }
}
