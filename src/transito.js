// Tránsito que se comporta como tránsito: semáforo con fase, PARE, distancia al de adelante, prioridad en el cruce, paraderos,
// mezcla según hora y lugar, animal y peatones en el paso. Usa la red, las pistas y los giros de vida.js (Rodado) y reemplaza
// solo cómo avanzan y quién nace; el dibujo de autos y micros sigue siendo el de siempre. ?transito=0 no lo carga.
// La calle, el sentido, las pistas, los paraderos, los PARE, los pasos y dónde hay semáforo son del mapa (OpenStreetMap y
// Mapillary). La fase, los tiempos, la mezcla y la cantidad son SUPUESTOS (tools/transito/INFORME.md).
import { elige, FICHA, MODELOS, pinta } from './autos2.js';
import { color, azar } from './vida.js';
import { Extras, MOTO, BICI, GAS, BASURA, ESCOLAR, PUERTAS } from './transito_formas.js';

const CICLO = 60, VERDE = 28, AMBAR = 3;          // s: cada eje, 28 de verde y 3 de ámbar, con 2 de todo rojo
const ALCANCE = 230, CERCA = 80;                  // los mismos m de vida.js; a menos de CERCA y a la vista no aparece ni desaparece nada
const PARTE = +(globalThis.PARTE_CERCA || 0.22);             // del cupo, lo que se repone hasta tener junto a la cámara
const M_AUTO = { l: 2.14, a: 0.88, h: 1.46, eje: 1.3, D: 2.62 }, M_MICRO = { l: 6.08, a: 1.275, h: 3.3, eje: 3.35, D: 6.0 };
const M_MOTO = { l: 1.0, a: 0.42, h: 1.6, eje: 0.66, D: 1.32 };
const K = (g) => (g.moto ? M_MOTO : g.m ? M_MICRO : M_AUTO);
const MUESTRAS = 40, PASO = 1.5;                  // puntos con que cada uno mira su camino hacia adelante, y m entre ellos
const NADA = Object.freeze({ e: null });
const ID = Object.fromEntries(MODELOS.map((k, i) => [k, i]));
// Cuánto tránsito hay a cada hora (1 = taco). SUPUESTO: forma típica de un día de semana, sin conteos.
const HORAS = [0.08, 0.05, 0.05, 0.05, 0.1, 0.22, 0.55, 0.9, 1, 0.75, 0.55, 0.58, 0.65, 0.75, 0.65, 0.6, 0.7, 0.85, 1, 0.9, 0.6, 0.45, 0.3, 0.16];
export const porHora = (h) => { const x = ((h % 24) + 24) % 24, i = x | 0, f = x - i; return HORAS[i] + (HORAS[(i + 1) % 24] - HORAS[i]) * f; };
const mezcla = (x, z) => azar(Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663))();
// Luz para quien avanza en la dirección del grupo (0 el eje principal, 1 el otro): 0 verde, 1 ámbar, 2 rojo. queda: s que dura.
export function luz(desfase, grupo, t) {
  const u = (((t + desfase - grupo * (CICLO / 2)) % CICLO) + CICLO) % CICLO;
  return u < VERDE ? 0 : u < VERDE + AMBAR ? 1 : 2;
}
const queda = (desfase, grupo, t) => VERDE + AMBAR - ((((t + desfase - grupo * (CICLO / 2)) % CICLO) + CICLO) % CICLO);
const desfaseDe = (x, z) => mezcla(Math.round(x / 64), Math.round(z / 64)) * CICLO;
const celda = (x, z) => Math.floor(x / 32) * 65536 + Math.floor(z / 32);

export class Transito {
  constructor({ vida, overlay, objetos, letreros, carteles, urban, env, uniforms, audio, bordes, hora }) {
    const R = (this.R = vida.autos); Object.assign(this, { vida, overlay, objetos, letreros, carteles, urban, env, audio, bordes });
    this.hora = hora || (() => (env ? env.hour : 12));
    this.motor = []; this.flota = []; this.obstaculos = []; this.juntas = new Map(); this.vistos = null; this.senales = new Map(); this.pares = [];
    this.pasos = []; this.cabezas = []; this.lamparas = 0; this.cuando = -9; this.bocinazo = 0; this.peatones = []; this.usados = new Map(); this.bicis = [];
    this.llegada = 3; this.salto = 0; this.ux = this.uz = NaN; this.stats = { cruzaron: 0, detenciones: 0, bocinas: 0, cruzando: 0, sacados: 0, retenidos: 0 };
    this.formas = uniforms ? new Extras(uniforms, R.uNoche) : null; if (this.formas) vida.group.add(...this.formas.meshes);
    R._rueda = (dt, cx, cy, cz, J) => this.rueda(dt, cx, cy, cz, J);
    R._nace = (e, c, s, m, r) => this.nace(e, c, s, m, r);
    R._puebla = (e, noche) => this.puebla(e, noche);
    const dibuja = R.dibuja.bind(R), choca = R.choca.bind(R);
    R.dibuja = (camera, S, f, ancho) => { const todos = R.lista; R.lista = this.sinMotos(todos); dibuja(camera, S, f, ancho); R.lista = todos; this.dibuja(camera, S, f, ancho); };
    R.choca = (x, z, y, r) => { const todos = R.lista; R.lista = this.sinMotos(todos); const v = choca(x, z, y, r); R.lista = todos; return v; };
    const viva = vida.viva;
    if (viva) { const conduce = viva.conduce.bind(viva); viva.conduce = (g, dt, J) => (g.cruza ? this.cruzaPeaton(g, dt) : conduce(g, dt, J)); }
    // Lo que ya andaba (puesto por el tránsito de antes) se saca: aún no se ve, se carga al partir.
    for (let i = R.lista.length - 1; i >= 0; i--) if (!R.lista[i].fijo) { R.lista[i] = R.lista[R.lista.length - 1]; R.lista.pop(); }
    R.t = 0; R.quieto = ''; // (la primera llegada)
     for (const e of R.red || []) e.act = false;
  }
  sinMotos(todos) { const o = this.flota; o.length = 0; for (let i = 0; i < todos.length; i++) if (!todos[i].moto) o.push(todos[i]); return o; }

  // ---------- semáforos, PARE y pasos: se juntan cada dos segundos ----------
  senas(cx, cz) {
    const S = this.senales, P = this.pares; S.clear(); P.length = 0; this.pasos.length = 0; this.cabezas.length = 0;
    const pon = (M, x, z) => { const k = celda(x, z); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push(x, z); };
    const R2 = 340;
    for (const c of this.overlay?.pasos || []) {
      const p = c.p; if (cx < c.x0 - R2 || cz < c.z0 - R2 || cx > c.x0 + 2048 + R2 || cz > c.z0 + 2048 + R2) continue;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - cx) < R2 && Math.abs(p[i + 1] - cz) < R2) {
        if (c.tipo && c.tipo[i >> 2] & 1) pon(S, p[i], p[i + 1]);
        this.pasos.push({ x: p[i], z: p[i + 1], tx: Math.cos(p[i + 2]), tz: Math.sin(p[i + 2]), hw: p[i + 3], sem: !!(c.tipo && c.tipo[i >> 2] & 1) });
      }
    }
    const O = this.objetos;
    if (O) for (let i = Math.floor((cx - R2) / 128); i <= Math.floor((cx + R2) / 128); i++) for (let j = Math.floor((cz - R2) / 128); j <= Math.floor((cz + R2) / 128); j++) {
      const l = O.celdas.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) if (l[q + 2] <= 1) { pon(S, l[q], l[q + 1]); if (Math.hypot(l[q] - cx, l[q + 1] - cz) < 130) this.cabezas.push({ x: l[q], z: l[q + 1], giro: l[q + 3], p: l[q + 4], tipo: l[q + 2], urbano: false, y: null, j: null }); }
    }
    for (const u of this.urban?.zonas || []) for (const [x, z] of u.semaforos || []) { if (Math.abs(x - cx) > R2 || Math.abs(z - cz) > R2) continue; pon(S, x, z); if (Math.hypot(x - cx, z - cz) < 130) this.cabezas.push({ x, z, giro: 0, p: 0, tipo: 0, urbano: true, y: u.hf.base(x, z) + u.alza, j: null }); }
    for (const zona of this.letreros?.zones.values() || []) if (zona) for (const o of zona) if ((o.k === 0 || o.k === 1) && Math.abs(o.x - cx) < R2 && Math.abs(o.z - cz) < R2 && !this.letreros.cede?.(o)) P.push(o.x, o.z, Math.sin(o.r), Math.cos(o.r), o.k);
    // y las que pone carteles.js (vistas en fotos o por regla): miran a quien llega
    for (const zona of this.carteles?.zonas.values() || []) if (zona) for (let i = Math.floor((cx - R2) / 64); i <= Math.floor((cx + R2) / 64); i++) for (let j = Math.floor((cz - R2) / 64); j <= Math.floor((cz + R2) / 64); j++) for (const o of zona.get(i * 65536 + j) || []) if (o.t <= 1) P.push(o.x, o.z, -Math.sin(o.yaw), -Math.cos(o.yaw), o.t);
    for (const j of this.juntas.values()) j.visto = false;
  }
  hayEn(M, x, z, r) {
    for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++) for (let k = Math.floor((z - r) / 32); k <= Math.floor((z + r) / 32); k++) {
      const l = M.get(i * 65536 + k); if (l) for (let n = 0; n < l.length; n += 2) if (Math.abs(l[n] - x) < r && Math.abs(l[n + 1] - z) < r && (l[n] - x) ** 2 + (l[n + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  }
  // Los cruces del grafo: cuántas calles llegan, dónde está y cuál es su eje principal. Se rehace solo cuando cambia la red.
  cruces() {
    const R = this.R;
    if (this.vistos !== R.cruces) { this.vistos = R.cruces; this.quedan = R.cruces.values(); this.nuevas = new Map(); }
    if (!this.quedan) return;
    // de a pocos por cuadro (mientras, mandan los de antes); la primera vez, de una
    for (let n = this.juntas.size ? 250 : Infinity; n > 0; n--) {
      const q = this.quedan.next();
      if (q.done) { this.juntas = this.nuevas; this.quedan = null; for (const c of this.cabezas) c.j = null; return; }
      const E = q.value;
      let x = 0, z = 0, p = E[0]; for (const e of E) { const N = R.N[e.b]; if (!N) continue; x += N.x; z += N.z; if (e.v * e.n > p.v * p.n) p = e; } x /= E.length; z /= E.length;
      let radio = 0, cruzan = false; for (const e of E) { const N = R.N[e.b]; if (N) radio = Math.max(radio, Math.hypot(N.x - x, N.z - z)); if (Math.abs(e.fin[0] * p.fin[0] + e.fin[1] * p.fin[1]) < 0.7) cruzan = true; }
      const j = { x, z, rx: p.fin[0], rz: p.fin[1], n: E.length, cruzan, radio, sem: false, desfase: desfaseDe(x, z), visto: false };
      for (const e of E) this.nuevas.set(e, j);
    }
  }
  junta(e) {
    const j = this.juntas.get(e); if (!j) return null;
    if (!j.visto) { j.visto = true; j.sem = j.cruzan && this.hayEn(this.senales, j.x, j.z, j.radio + 20); }
    return j;
  }
  // Lo que manda la señal de esa llegada: 0 PARE, 1 ceda el paso, -1 nada. Vale solo para la calle a la que mira.
  senal(e, via) {
    if (via.senalT === this.cuando) return via.senal;
    const P = this.pares, b = via.P[via.P.length - 1], [ux, uz] = e.fin; via.senal = -1; via.senalT = this.cuando;
    for (let i = 0; i < P.length; i += 5) {
      const dx = P[i] - b[0], dz = P[i + 1] - b[1]; if (dx > 26 || dx < -26 || dz > 26 || dz < -26 || P[i + 2] * ux + P[i + 3] * uz < 0.8) continue;
      const a = dx * ux + dz * uz, l = dz * ux - dx * uz; if (a < -24 || a > 8 || l < -5 || l > 12) continue; // l > 0: a la derecha de quien llega
      if (P[i + 4] === 0) { via.senal = 0; break; } via.senal = 1;
    }
    return via.senal;
  }
  grupo(j, ux, uz) { return Math.abs(ux * j.rx + uz * j.rz) > 0.7 ? 0 : 1; }
  // La línea donde se para: antes del paso pintado si hay uno junto al final de la pista; si no, al final.
  linea(e, via) {
    if (via.alto !== undefined && via.altoT === this.cuando) return via.alto;
    const b = via.P[via.P.length - 1], u = e.fin; let d = 99;
    for (const p of this.pasos) { const dx = p.x - b[0], dz = p.z - b[1]; if (dx > 14 || dx < -14 || dz > 14 || dz < -14) continue; if (Math.abs(p.tx * u[0] + p.tz * u[1]) < 0.9 || Math.abs(dx * u[1] - dz * u[0]) > p.hw + 1) continue; const a = dx * u[0] + dz * u[1]; if (a > -10 && a < 10 && a < d) d = a; }
    if (d >= 99) { via.alto = Math.max(Math.min(1, via.L), via.L - 1.5); via.altoT = this.cuando; return via.alto; }
    via.alto = d < 99 ? Math.max(1, via.L + Math.min(0, d - (this.hayEn(this.senales, b[0], b[1], 22) ? 3.8 : 2.8))) : via.L; via.altoT = this.cuando;
    return via.alto;
  }

  // ---------- el camino ----------
  // Punto del camino de g a `d` m desde su eje delantero: sigue por el cruce y la pista siguiente. Escribe en o (px, pz, py).
  punto(g, d, o) {
    let via = g.a, s = g.s + d;
    if (s > via.L && g.x_) { s -= via.L; via = g.x_; if (s > via.L && g.b) { s -= via.L; via = g.b; } }
    if (s > via.L) { // más allá de lo conocido: derecho
      const n = via.P.length, p = via.P[n - 1], q = via.P[n - 2], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, m = s - via.L; o.px = p[0] + ((p[0] - q[0]) / l) * m; o.pz = p[1] + ((p[1] - q[1]) / l) * m; o.py = via.y[n - 1]; return;
    }
    this.R._pto(via, Math.max(0, s), o);
  }
  // Une la pista con la que sigue, pasando por los tramos de adentro del cruce. Deja g.x_ (la curva) y g.b (la pista de salida).
  planea(g) {
    const R = this.R; g.x_ = null; g.b = null; g.sig = null; g.be = null; g.bc = 0; g.giro = 0; g.paso = false; g.paro = false; g.ojos = 0;
    let e = g.e, c = g.c, via = g.a, giro = 0; const P = [], tramos = [];
    for (let salto = 0; salto < 6; salto++) {
      let q = null;
      for (let i = 0; i < 4; i++) { const o = R._sigue(e, c, g.m); if (!o) break; q = o; if (R.N[o.e.b].sale.some((s) => s.b !== o.e.a)) break; } // si se puede, no a una calle sin salida
      // desde su pista no hay giro permitido: sigue por donde haya, desde la pista que toque
      if (!q) for (const o of R.N[e.b].sale) { if (o.b === e.a) continue; const V = R._via(o).carriles, d = V.findIndex((v) => !v.malo); if (d >= 0) { q = { e: o, c: Math.min(V.length - 1, Math.max(d, c)), g: 0 }; if (V[q.c].malo) q.c = d; break; } }
      if (!q) return;
      const lane = this.pista(q.e, q.c); if (!lane || lane.malo) return;
      const curva = g.m && q.g ? this.abierta(via, lane) : R._une(via, lane, q.g); if (q.g) giro = q.g;
      tramos.push(curva); e = q.e; c = q.c; via = lane;
      if (!e.dentro) {
        for (const t of tramos) { for (const p of t.P) { const u = P[P.length - 1]; if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > 0.05) P.push(p); } }
        if (P.length < 2) P.push([P[0][0] + e.ini[0] * 0.1, P[0][1] + e.ini[1] * 0.1]);
        this.enCalle(P, g.m);
        g.x_ = R._camino(P, null); g.b = lane; g.be = e; g.bc = c; g.giro = giro; g.sig = { e, c };
        return;
      }
      tramos.push(lane);
    }
  }
  // Las pistas vienen de vida.js; donde un punto queda al borde o fuera de la calzada, se arrima (una vez por pista).
  pista(e, c) {
    const v = this.R._via(e).carriles[c]; if (!v || v.arrimada) return v;
    v.arrimada = true; this.enCalle(v.P, false, true); const q = this.R._camino(v.P, v.e); v.s = q.s; v.L = q.L; v.y = q.y;
    return v;
  }
  // La micro dobla abierta: la punta entra más en la otra calle antes de girar, para que la cola no suba a la vereda.
  abierta(c, o) {
    const a = c.P[c.P.length - 1], b = o.P[0], ta = c.e.fin, tb = o.e.ini, k = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.95, P = [];
    for (let j = 0; j <= 10; j++) { const t = j / 10, v = 1 - t; P.push([0, 1].map((i) => v * v * v * a[i] + 3 * v * v * t * (a[i] + ta[i] * k) + 3 * v * t * t * (b[i] - tb[i] * k) + t * t * t * b[i])); }
    return { P, L: 0 };
  }
  // La curva de un cruce no se sube a la vereda: el punto que queda fuera de la calzada se arrima a la recta de sus vecinos.
  enCalle(P, micro, puntas) {
    const S = this.R.props.streets, U = this.urban, bien = (x, z) => (U && U.dentro(x, z) ? U.via(x, z) : S.pisa(x, z, micro ? -1.4 : -0.6)), a = puntas ? 0 : 1;
    for (let v = 0; v < 2; v++) for (let i = a; i < P.length - a; i++) {
      const [x, z] = P[i]; if (bien(x, z)) continue;
      if (U && U.dentro(x, z)) { // en el centro manda la calzada dibujada: el punto de ella más cercano
        for (let r = 0.6, listo = false; r < 4 && !listo; r += 0.6) for (let n = 0; n < 8; n++) { const qx = x + Math.cos(n * 0.7854) * r, qz = z + Math.sin(n * 0.7854) * r; if (U.via(qx, qz)) { P[i] = [qx + Math.cos(n * 0.7854) * 0.6, qz + Math.sin(n * 0.7854) * 0.6]; listo = true; break; } }
        continue;
      }
      const s = S.nearest(x, z, 20); if (!s) continue;
      const m = Math.max(0, s.hw - (micro ? 1.8 : 0.8)) / (s.d || 1); P[i] = [x - s.px + s.px * m, z - s.pz + s.pz * m];
    }
  }

  // ---------- quién nace ----------
  cupo(m) { const R = this.R, h = porHora(this.hora()); return Math.max(0, Math.round((m ? R.maxm * (0.2 + 0.5 * h) : R.maxa * h * 0.75) - (m ? 0 : R.reserva * h * 0.25))); }
  puebla(e, noche) {
    const R = this.R; if (e.L < 18 || R._quieta(e)) return;
    const r = azar(20261229 ^ Math.imul(e.i + 1, 2654435761)), V = R._via(e).carriles, h = porHora(this.hora()), av = e.v >= 9.4;
    for (let s = r() * 60; e.r && s < V[V.length - 1].L; s += Math.max(45, (e.reg ? 1400 : 700) / e.r) * (0.4 + 1.2 * r())) if (r() < ((V[V.length - 1].L * e.r) / (e.reg ? 1400 : 700)) * R.parte * (0.3 + 0.7 * h)) this.nace(e, V.length - 1, s, 1, r);
    const sep = (av ? 40 : 120) / Math.max(0.06, h * h * 0.6 + h * 0.4); // m entre autos de una pista: taco en avenidas, casi nada en la calle chica
    V.forEach((c, i) => { for (let s = 3 + r() * sep; s < c.L - 2; s += 8 + r() * sep * 1.6) if ((R.parte === 1 || r() < R.parte) && (e.k >= 1 || r() < e.k)) this.nace(e, i, s, 0, r); });
  }
  nace(e, c, s, m, r) {
    const R = this.R; if (R.cuenta[m] >= this.cupo(m)) return false;
    const via = this.pista(e, c); if (!via || via.L < 6 || via.malo || s > via.L - 1) return false;
    if (this.cuando < 0 && this.cx !== undefined) { this.cuando = R.t; this.senas(this.cx, this.cz); } // recién llegado: los pasos y semáforos antes que los autos
    else if (this.cx === undefined && !this.primeras) { this.primeras = true; this.senas(R.jx, R.jz); }
    this.cruces();
    const h = this.hora(), g = { m, moto: false, e, c, a: via, via: NADA, s, x_: null, b: null, be: null, bc: 0, sig: null, giro: 0, v: e.v * 0.5, k: 1, pres: 0, sol: 1, solq: 1, debe: 0, cada: 0, mira: 0, wx: 0, wz: 0, freno: 0, espera: 0, parado: 0, retro: 0, retroT: 0, margen: 0, d: 0, n: R.nace_++, largo: 1, alto: 1, prisa: 0.82 + r() * 0.3, c0: 0, c1: 0, parada: -1, para: 0, orden: 0, lat: 0, latq: 0, sl: s, sinRetro: 0, noCabe: -99, fija: -99, defrente: 0, paso: false, paro: false, fin: false, mod: undefined, fl: 1, andado: 0, extra: -1, ojos: 0, motivo: 0, mem: new Float32Array(MUESTRAS * 2), np: 0, x0: 0, z0: 0, px: 0, pz: 0, py: 0, rx: 0, rz: 0, x: 0, z: 0, y: 0, yq: 0, iq: 0, inc: 0, fx: 0, fz: 0, l: 0, a_: 0, quieto: 0, qx: 0, qz: 0, pito: 0 };
    R._pto(via, s, g); const x = g.px, z = g.pz, y = g.py;
    // cerca solo nace a la espalda de la cámara; delante, únicamente en los primeros segundos de llegar a un lugar (nadie alcanzó a mirar)
    const cx = this.cx ?? R.jx, cz = this.cz ?? R.jz; if (R.t > this.llegada) { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d < CERCA + 8 && (d < 25 || dx * R.ver.x + dz * R.ver.z > -0.15 * d)) return false; }
    if (Math.hypot(x - R.jx, z - R.jz) < 12) return false;
    const q = azar(Math.imul(e.i + 1, 7919) ^ Math.imul(g.n + 1, 104729)), u = q();
    if (!m) { // la mezcla de Santiago según la hora y el lugar. SUPUESTO: las proporciones
      const noche = h >= 21 || h < 2.5, reparto = (h >= 12 && h < 15) || (h >= 19 && h < 23) ? 0.14 : h >= 7 && h < 23 ? 0.07 : 0.02, escolar = (h >= 7 && h < 8.6) || (h >= 13 && h < 14.2) || (h >= 16 && h < 17.2);
      if (u < reparto) { g.moto = true; g.extra = MOTO; g.prisa *= 1.1; }
      else if (noche && u < reparto + 0.05) { g.mod = ID.camion; g.extra = BASURA; [g.c0, g.c1] = [color('E8E8E2'), color('2F7A3C')]; g.prisa = 0.55; }
      else if (h >= 9 && h < 19 && e.v < 10 && u < reparto + 0.035) { g.mod = ID.camioneta; g.extra = GAS; [g.c0, g.c1] = [color('E8E8E2'), color('E8E8E2')]; g.prisa = 0.65; }
      else if (escolar && u < reparto + 0.09) { g.mod = ID.furgon; g.extra = ESCOLAR; [g.c0, g.c1] = [color('EDEDEA'), color('EDEDEA')]; g.prisa = 0.8; }
      else { g.mod = elige(R.centro && R.centro(x, z) ? 'centro' : 'mueve', q()); if (g.mod === ID.camion && (noche || h < 6)) g.mod = ID.sedan; [g.c0, g.c1] = pinta(g.mod, q(), q(), color); g.largo = 0.97 + 0.06 * q(); g.alto = 0.97 + 0.06 * q(); }
    } else { const t = q(); g.mod = t < 0.68 ? ID.micro : ID.microe; /* sin la articulada: es un bloque rígido de 18 m y al doblar barre la esquina */ [g.c0, g.c1] = pinta(g.mod, q(), q(), color); }
    if (R.t <= this.llegada) g.pres = 1;
    const k = K(g); g.l = g.moto ? M_MOTO.l : FICHA[g.mod].l * g.largo; g.a_ = g.moto ? M_MOTO.a : FICHA[g.mod].a; g.fl = g.l / k.l;
    R._pto(via, Math.min(via.L, s + 1), g); let ux = g.px - x, uz = g.pz - z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    g.fx = ux; g.fz = uz; g.x = x - ux * k.eje; g.z = z - uz * k.eje;
    { const j = this.junta(e); if (j && j.n > 1 && s + g.l > this.linea(e, via) - 9) return false; } // no nace encima de la línea
    if (!g.moto && this.fuera(g.x, g.z)) return false; // ni con el cuerpo fuera de la calzada
    for (const o of R.lista) { const dx = o.x - g.x, dz = o.z - g.z, lim = g.l + (o.fijo ? 2.4 : o.l) + 4; if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue; if (o.fijo ? this.tocan(g, g.x, g.z, ux, uz, o, 0.1) : Math.hypot(dx, dz) < lim) return false; }
    g.px = x; g.pz = z; g.y = g.yq = y; g.rx = x - ux * k.D; g.rz = z - uz * k.D; g.qx = g.x; g.qz = g.z;
    this.planea(g); if (!g.b && R.t > this.llegada) return false; this.paradero(g); R.cuenta[m]++; R.lista.push(g); return true;
  }
  // Entra gente nueva a media distancia (nunca a menos de CERCA), por calles que vienen hacia la cámara: si no, con los
  // semáforos, todos terminan en la orilla y junto a la cámara no queda nadie.
  repone(dt, cx, cz) {
    const R = this.R; if ((this.reponer = (this.reponer || 0) - dt) > 0 || !R.celdas) return; this.reponer = 0.25;
    let cerca = 0; for (const g of this.motor) if (Math.abs(g.x - cx) < 110 && Math.abs(g.z - cz) < 110) cerca++; if (cerca >= this.cupo(0) * PARTE) return;
    for (let i = 0; i < 6; i++) {
      const a = R.azar() * 6.2832, d = 95 + R.azar() * 75, l = R.celdas.get(Math.floor((cx + Math.cos(a) * d) / 128) * 65536 + Math.floor((cz + Math.sin(a) * d) / 128));
      if (!l) continue; const e = l[Math.floor(R.azar() * l.length)], dx = cx - e.mx, dz = cz - e.mz, m = Math.hypot(dx, dz);
      if (m < 95 || m > 190 || e.L < 18 || R._quieta(e) || dx * e.fin[0] + dz * e.fin[1] < 0.5 * m || (e.v < 9.4 && R.azar() < 0.6)) continue;
      const V = R._via(e).carriles, micro = e.r && R.azar() < 0.15 ? 1 : 0, c = micro ? V.length - 1 : Math.floor(R.azar() * V.length);
      if (V[c] && V[c].L > 8) this.nace(e, c, R.azar() * (V[c].L - 4), micro, R.azar);
    }
  }
  paradero(g) {
    g.parada = -1; if (!g.m || g.c !== this.R._via(g.e).carriles.length - 1) return;
    for (const p of g.e.par) { const s = p - g.e.t0; if (s > g.s + 8 && s < g.a.L - 0.5 && mezcla(g.n * 17, s) < 0.75) { g.parada = s; g.para = 6 + mezcla(s, g.n) * 6; return; } }
  }

  // Dos rectángulos en planta (largo × ancho): ¿se pisan? holgura > 0 los agranda, < 0 los achica.
  tocan(g, x, z, fx, fz, o, holgura) {
    const dx = o.x - x, dz = o.z - z, k = o.fijo ? FICHA[o.mod] : null, ol = o.fijo ? (k ? k.l : 2.14) * o.largo : o.l, oa = o.fijo ? (k ? k.a : 0.88) : o.a_;
    const al = g.l + holgura, aa = g.a_ + holgura, c = Math.abs(fx * o.fx + fz * o.fz), s = Math.abs(fx * o.fz - fz * o.fx);
    if (Math.abs(dx * fx + dz * fz) > al + ol * c + oa * s || Math.abs(dx * fz - dz * fx) > aa + ol * s + oa * c) return false;
    return !(Math.abs(dx * o.fx + dz * o.fz) > ol + al * c + aa * s || Math.abs(dx * o.fz - dz * o.fx) > oa + al * s + aa * c);
  }

  // Cuánto se pisan los dos rectángulos (m; negativo: lo que los separa).
  hondo(g, x, z, fx, fz, o) {
    const dx = o.x - x, dz = o.z - z, k = o.fijo ? FICHA[o.mod] : null, ol = o.fijo ? (k ? k.l : 2.14) * o.largo : o.l, oa = o.fijo ? (k ? k.a : 0.88) : o.a_, c = Math.abs(fx * o.fx + fz * o.fz), s = Math.abs(fx * o.fz - fz * o.fx);
    return Math.min(g.l + ol * c + oa * s - Math.abs(dx * fx + dz * fz), g.a_ + ol * s + oa * c - Math.abs(dx * fz - dz * fx), ol + g.l * c + g.a_ * s - Math.abs(dx * o.fx + dz * o.fz), oa + g.l * s + g.a_ * c - Math.abs(dx * o.fz - dz * o.fx));
  }
  // ¿La postura nueva de g se mete en o? Rozarse solo vale si antes ya se rozaban; meterse, solo para salir.
  choca2(g, o, x0, z0, fx, fz) {
    if (!this.tocan(g, g.x, g.z, g.fx, g.fz, o, 0.12)) return false;
    const antes = this.tocan(g, x0, z0, fx, fz, o, 0.03);
    const h = this.hondo(g, g.x, g.z, g.fx, g.fz, o); if (h > 0.01 && h > this.hondo(g, x0, z0, fx, fz, o) + 1e-4) return true; // ni avanzando ni girando se mete más
    if (this.tocan(g, g.x, g.z, g.fx, g.fz, o, -0.02) && !this.tocan(g, x0, z0, fx, fz, o, -0.02)) return true; // girando tampoco se mete
    if (this.tocan(g, g.x, g.z, g.fx, g.fz, o, 0.03)) return !antes || (g.x - o.x) ** 2 + (g.z - o.z) ** 2 < (x0 - o.x) ** 2 + (z0 - o.z) ** 2;
    return !antes && !this.tocan(g, x0, z0, fx, fz, o, 0.12);
  }

  // ---------- puede entrar al cruce ----------
  luzPara(g) { const j = this.juntas.get(g.e); return j && j.sem ? luz(j.desfase, this.grupo(j, g.e.fin[0], g.e.fin[1]), this.R.t) : 0; }
  // Sus curvas no se acercan a la de otro que ya tiene el paso, y en la pista de salida hay dónde quedar.
  libre(g, vale) {
    const G = this.motor, x = g.x_; if (!x) return true;
    let falta = 2 * g.l + 1.5, hay = Infinity;
    for (let i = 0; i < G.length; i++) {
      const o = G[i]; if (o === g) continue;
      // uno que lleva mucho esperando pasa antes que los que llegan después
      if (o.espera > 15 && !o.paso && o.x_ && o.a !== g.a && g.espera < o.espera - 5 && Math.abs(o.x - g.x) < 40 && Math.abs(o.z - g.z) < 40 && this.luzPara(o) === 0 && this.cruzan(g, o)) return false;
      if (o.be === g.be && o.bc === g.bc && o.paso) falta += 2 * o.l + 2;
      if (o.e === g.be && o.c === g.bc && o.v < 2) hay = Math.min(hay, o.s - K(o).eje - o.l);
      if (o.a === g.a && o.paso && o.be && o.be.ini[0] * g.e.fin[0] + o.be.ini[1] * g.e.fin[1] < -0.5 && (o.s > g.s)) return false; // el de adelante da la vuelta en U: barre la pista hasta terminar
      if (o.a === g.a || (o.e === g.e && o.c === g.c)) continue; // sale de mi pista: va adelante y se sigue
      const ox = o.x - g.x, oz = o.z - g.z; if (ox > 70 || ox < -70 || oz > 70 || oz < -70) continue;
      if (!o.paso) { if (o.v < 0.5 && this.estorbaCurva(g, o)) return false; continue; } // parado encima de mi curva
      if (this.cruzan(g, o)) return false;
    }
    return !vale || hay >= Math.min(falta, g.b.L);
  }
  estorbaCurva(g, o) {
    const x = g.x_, lim = (g.a_ + o.a_ + 0.3) ** 2, m = Math.max(0, o.l - o.a_), u = this.tmp2 || (this.tmp2 = { k: 1, px: 0, pz: 0, py: 0 });
    for (let s = 0; s <= x.L + g.l; s += 1.4) {
      if (s <= x.L) this.R._pto(x, s, u); else this.R._pto(g.b, Math.min(g.b.L, s - x.L), u);
      const dx = u.px - o.x, dz = u.pz - o.z, t = Math.max(-m, Math.min(m, dx * o.fx + dz * o.fz));
      if ((dx - o.fx * t) ** 2 + (dz - o.fz * t) ** 2 < lim) return true;
    }
    return false;
  }
  cruzan(g, o) {
    const x = g.x_, lim = (g.a_ + o.a_ + 0.45) ** 2, atras = K(o).eje + o.l;
    const hasta = o.x_ ? o.a.L + o.x_.L - o.s + atras + 2 : atras - o.s; if (hasta <= 0) return false;
    const t = this.tmp || (this.tmp = { k: 1, px: 0, pz: 0, py: 0 }), u = this.tmp2 || (this.tmp2 = { k: 1, px: 0, pz: 0, py: 0 });
    for (let d = 0; d <= hasta; d += 1.6) {
      this.punto(o, d - atras + 1, t);
      for (let s = 0; s <= x.L + g.l; s += 1.6) { if (s <= x.L) this.R._pto(x, s, u); else this.R._pto(g.b, Math.min(g.b.L, s - x.L), u); if ((u.px - t.px) ** 2 + (u.pz - t.pz) ** 2 < lim) return true; }
    }
    return false;
  }

  // ---------- cada cuadro ----------
  rueda(dt0, cx, cy, cz, J) {
    const R = this.R, L = R.lista, f = R.ver, dt = Math.min(dt0, 0.1), t = R.t, G = this.motor; this.cx = cx; this.cz = cz;
    // salto de la cámara (viaje por el mapa): lo que andaba queda lejos y el lugar nuevo se puebla de una vez
    if ((cx - this.ux) ** 2 + (cz - this.uz) ** 2 > 60 * 60) { for (let i = L.length - 1; i >= 0; i--) if (!L[i].fijo) { L[i] = L[L.length - 1]; L.pop(); } this.llegada = t + 3; this.salto = t; this.cuando = -9; this.bicis.length = 0; this.biciT = -9; for (const e of R.red) e.act = false; R.quieto = ''; }
    this.ux = cx; this.uz = cz;
    // la red de calles llega por la red del navegador: mientras falte, sigue siendo "recién llegado" (a lo más 15 s)
    const V = this.vida.region; if (t <= this.llegada && t < this.salto + 15 && V && (V.cola.length || V.obra || R.obras.length || (V.hay && [...V.zonas.values()].some((q) => !q.lista)))) this.llegada = t + 2;
    if (t < this.cuando || t - this.cuando > 2) { this.cuando = t; this.senas(cx, cz); }
    this.cruces();
    G.length = 0; for (let i = 0; i < L.length; i++) if (!L[i].fijo) G.push(L[i]);
    const jx = J.x, jz = J.z, punto = this.tmp3 || (this.tmp3 = { k: 1, px: 0, pz: 0, py: 0 });
    // Cuántos hay de más para la hora (cambió el reloj): se van por lejos.
    let sobran = G.length - this.cupo(0) - this.cupo(1);
    const lleno = G.length >= this.cupo(0) + this.cupo(1) - 4;
    for (let n = G.length - 1; n >= 0; n--) {
      const g = G[n], k = K(g), hx = g.x - cx, hz = g.z - cz, lejos = Math.sqrt(hx * hx + hz * hz), aVista = hx * f.x + hz * f.z > -4;
      g.d = Math.sqrt(lejos * lejos + (g.y + 1 - cy) ** 2); g.debe = 0;
      if (sobran > 0 && lejos > ALCANCE - 30 && !g.m) { g.fin = true; sobran--; }
      // el que ya se va lejos deja su cupo a otro que venga llegando
      else if (lleno && lejos > 130 && hx * g.fx + hz * g.fz > 0.3 * lejos) g.fin = true;
      const oculto = lejos > CERCA + 10 || !aVista;
      // un atasco o una calle que se acaba: se retira solo donde no se ve
      const sacar = (g.quieto > 45 && g.v < 0.2 && oculto) || (!g.b && g.a.L - g.s < g.l + 3 && oculto && g.v < 0.3) || lejos > ALCANCE + 100 || (g.fin && g.pres <= 0) || (g.e.reg && g.pres <= 0 && lejos > ALCANCE && hx * g.fx + hz * g.fz > 0);
      g.pres = Math.max(0, Math.min(1, g.pres + Math.max(-dt * 1.4, Math.min(dt, (g.fin || lejos > ALCANCE - 8 ? 0 : 1) - g.pres))));
      if (sacar) { if (g.quieto > 45 && g.v < 0.2) { this.stats.sacados++; this.alSacar?.(g); } const i = L.indexOf(g); L[i] = L[L.length - 1]; L.pop(); G[n] = G[G.length - 1]; G.pop(); }
    }
    this.repone(dt, cx, cz);
    this.todos = R.propios.length ? G.concat(R.propios) : G; // propios: la micro de la historia, que maneja otro (src/historia_cosas.js)
    for (let n = 0; n < G.length; n++) this.avanza(G[n], dt, J, punto);
    this.bocinazo -= dt;
    this.peatonesPaso(dt, cx, cz);
    this.ciclistas(dt, cx, cz);
  }

  avanza(g, dt, J, punto) {
    if (dt <= 0) return;
    const R = this.R, G = this.motor, V = this.todos, k = K(g), t = R.t, nariz = g.l - k.eje; // del eje delantero a la punta
    let vmax = g.e.v * g.prisa, hueco = 80, motivo = 0; const resta = g.a.L - g.s;
    if (resta < 0) { vmax = 5.2 * (g.giro ? 1 : 1.5); }
    else if (g.giro && resta < 20) vmax = Math.min(vmax, 5.2 + resta * 0.35);
    // 1. El cruce: semáforo, PARE y prioridad. La línea frena hasta que se tiene el paso.
    if (resta >= 0) {
      const j = this.junta(g.e), alto = (j && j.n > 1 ? this.linea(g.e, g.a) : g.a.L) - g.margen, falta = alto - g.s - nariz;
      if (!g.b) hueco = Math.min(hueco, (j && j.sem && j.n > 1 ? falta + 1.4 : g.a.L - g.s - nariz + 2));
      else if (g.paso) {
        // alcanza a parar y la luz cambió: devuelve el paso
        if (j && j.sem && falta > 0) { const l = luz(j.desfase, this.grupo(j, g.e.fin[0], g.e.fin[1]), t); if (l && falta > (g.v * g.v) / (l === 2 ? 17 : 7) - 0.05) g.paso = false; }
      }
      if (g.b && !g.paso) {
        const cerca = falta < (g.v * g.v) / 4 + 6;
        let puede = cerca;
        if (cerca && j && j.sem) { const gr = this.grupo(j, g.e.fin[0], g.e.fin[1]), l = luz(j.desfase, gr, t); puede = l === 0 ? queda(j.desfase, gr, t) > Math.max(0, falta) / Math.max(2, g.v) + 0.5 : l === 1 && falta < (g.v * g.v) / 7; }
        else if (cerca && j && j.n > 1) { const q = this.senal(g.e, g.a); if (q === 0) { if (g.v < 0.15 && falta < 1.5) g.paro = true; puede = g.paro && !this.viene(g, j); } else if (q === 1) puede = !this.viene(g, j); }
        if (falta <= -0.8 && (!j || !j.sem || luz(j.desfase, this.grupo(j, g.e.fin[0], g.e.fin[1]), t) === 0)) puede = true; // ya pasó la línea (cambió la línea o devolvió el paso)
        if (puede) {
          if (this.libre(g, g.espera < 25)) { g.paso = true; g.margen = 0; g.orden = t + g.n * 1e-6; }
        }
        if (!g.paso) { const h = falta + 1.4; if (h < hueco) { hueco = h; motivo = j && j.sem ? 1 : 2; } if (falta < 1.5) g.espera += dt; }
      }
      // sin el paso, no se queda encima de la curva de quien ya lo tiene
      if (g.b && !g.paso && resta < 18) for (let i = 0; i < G.length; i++) {
        const o = G[i]; if (o === g || !o.paso || !o.x_ || o.a === g.a || Math.abs(o.x - g.x) > 45 || Math.abs(o.z - g.z) > 45) continue;
        const h = this.hastaCurva(g, o, resta + 4); if (h < hueco) { hueco = h; motivo = 2; }
      }
      // la pista que sigue es corta y su luz no está verde: se empieza a frenar desde antes
      if (g.b && g.paso && g.b.L < 45) { const j2 = this.junta(g.be); if (j2 && j2.sem && j2.n > 1 && luz(j2.desfase, this.grupo(j2, g.be.fin[0], g.be.fin[1]), t) !== 0) { const h = resta + g.x_.L + this.linea(g.be, g.b) - nariz + 1.4; if (h < hueco) { hueco = Math.max(0, h); motivo = 1; } } }
      // 2. Paradero: la micro para, abre un momento y sigue.
      if (g.parada >= 0) {
        const a = g.parada - g.s, h = Math.max(0, a) + 1.5; if (h < hueco) { hueco = h; motivo = 3; }
        if (a < 1.8 && g.v < 0.3) { g.para -= dt; if (g.para <= 0) { g.parada = -1; this.stats.detenciones++; } }
      }
    }
    // 3. Lo que hay en el camino: otros vehículos, gente en el paso y el animal.
    const mira = Math.min((MUESTRAS - 1) * PASO, 9 + (g.v * g.v) / 4.4), P = g.mem; let np = 0;
    const lx = -g.fz * g.lat, lz = g.fx * g.lat;
    for (let d = 0.4; d <= mira; d += PASO) { this.punto(g, nariz + d, punto); P[np * 2] = punto.px + lx; P[np * 2 + 1] = punto.pz + lz; np++; }
    g.np = np; let visto = null;
    const R2 = mira + nariz + 14;
    for (let i = 0; i < V.length; i++) {
      const o = V[i]; if (o === g) continue; const ox = o.x - g.x, oz = o.z - g.z; if (ox > R2 || ox < -R2 || oz > R2 || oz < -R2) continue;
      if (ox * g.fx + oz * g.fz < -g.l) continue;
      if (g.quieto > 30 && o.quieto > 30 && g.n < o.n) continue; // trancados los dos hace rato: el más antiguo avanza hasta donde de verdad quepa (lo cuida el paso 5)
      const cos = o.fx * g.fx + o.fz * g.fz, lim = (g.a_ + o.a_ + (cos < -0.5 ? 0.05 : 0.22)) ** 2, m = Math.max(0, o.l - o.a_);
      for (let q = 0; q < np; q++) {
        const dx = P[q * 2] - o.x, dz = P[q * 2 + 1] - o.z, u = Math.max(-m, Math.min(m, dx * o.fx + dz * o.fz));
        if ((dx - o.fx * u) ** 2 + (dz - o.fz * u) ** 2 < lim) {
          if (o.ojos === g && g.n < o.n && cos < 0.6) break; // los dos se ven adelante: pasa el más antiguo
          if (cos < -0.7) g.defrente = 3; // de frente en una calle angosta: cada uno se arrima a su derecha
          const h = q * PASO + 0.4; if (h < hueco) { hueco = h + 0.6; visto = o; motivo = 4; } break;
        }
      }
    }
    g.ojos = visto;
    for (const p of this.peatones) { if (!p.cruza || p.cruza.fase !== 2) continue; if (Math.abs(p.x - g.x) > R2 || Math.abs(p.z - g.z) > R2) continue; for (let q = 0; q < np; q++) if ((P[q * 2] - p.x) ** 2 + (P[q * 2 + 1] - p.z) ** 2 < (g.a_ + 0.9) ** 2) { if (q * PASO + 0.4 < hueco) { hueco = q * PASO + 0.4; motivo = 5; } break; } }
    let animal = 99;
    if (Math.abs(J.y - g.y) < 2.5 && Math.abs(J.x - g.x) < R2 + 6 && Math.abs(J.z - g.z) < R2 + 6) {
      for (let q = 0; q < np; q++) if ((P[q * 2] - J.x) ** 2 + (P[q * 2 + 1] - J.z) ** 2 < (g.a_ + 0.55) ** 2) { animal = q * PASO + 0.4; if (animal < hueco) { hueco = animal; motivo = 6; } break; }
      this.esquiva(g, J, animal);
    } else g.latq = 0;
    if (g.defrente > 0) { g.defrente -= dt; if (!g.latq || Math.abs(g.latq) < 1.1) g.latq = 1.1; } else if (g.latq === 1.1) g.latq = 0;
    // 4. Acelera y frena suave.
    let v = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 2.4 * (hueco - 1.6)))); const antes = g.v;
    g.v = v > g.v ? Math.min(v, g.v + dt * (g.m || g.moto ? (g.m ? 1.1 : 2.4) : 1.8)) : Math.max(v, g.v - dt * (hueco < 4 || motivo === 1 ? 8 : 4)); if (hueco < 0.7) g.v = 0;
    g.freno += ((g.v < antes - 0.004 || g.v < 0.1 ? 1 : 0) - g.freno) * Math.min(1, dt * 8);
    g.motivo = motivo;
    if (g.v > 0.3) g.espera = 0; else if (motivo !== 1 && motivo !== 3) g.espera += dt;
    if (g.paso && g.v < 0.1 && resta - nariz > 1 && g.espera > 4) g.paso = false; // tiene el paso y no avanza: lo suelta
    // 5. Mueve. Si la nueva postura se mete en otro, no se mueve.
    if (t < g.sinRetro) g.retro = 0;
    if (g.retro > 0) { if (g.s > 2 && (g.retroT = (g.retroT || 0) + dt) < 4) g.v = 0; else { g.retro = 0; g.retroT = 0; } }
    g.topo = null;
    const s0 = g.s, px = g.px, pz = g.pz, rx = g.rx, rz = g.rz, x0 = g.x, z0 = g.z, fx = g.fx, fz = g.fz, lat = g.lat; g.sl = s0;
    if (g.v > 0) {
      g.s += g.v * dt;
      if (!g.b && g.s > g.a.L) { g.s = g.a.L; g.v = 0; }
      this.pose(g, k);
      for (let i = 0; i < V.length; i++) {
        const o = V[i]; if (o === g) continue; const ox = o.x - g.x, oz = o.z - g.z, lim = g.l + o.l + 0.5; if (ox > lim || ox < -lim || oz > lim || oz < -lim) continue;
        // se frena si queda pisando a otro, salvo que ya lo rozara y con este paso se aleje
        if (this.choca2(g, o, x0, z0, fx, fz)) { g.s = s0; g.px = px; g.pz = pz; g.rx = rx; g.rz = rz; g.x = x0; g.z = z0; g.fx = fx; g.fz = fz; g.lat = lat; if (fx * o.fx + fz * o.fz < -0.6) g.defrente = o.defrente = 3; /* de frente: los dos se arriman a su derecha */ else if (fx * o.fx + fz * o.fz > 0.6 && lat !== g.latq) g.fija = t + 1.5; /* dos lado a lado que vuelven a la misma línea: sigue derecho */ g.v = 0; g.ojos = o; g.topo = o; this.stats.retenidos++; break; }
      }
    }
    // el que tiene el paso y queda trancado por uno que espera le pide que retroceda un poco, como en la calle
    const tapa = g.v < 0.1 && g.ojos;
    if (tapa && !tapa.paso && tapa.s < tapa.a.L && tapa.a.L - tapa.s < 16 && (g.paso || tapa.fx * g.fx + tapa.fz * g.fz < 0.6) && (g.espera > 1.5 || g.quieto > 6)) tapa.retro = 3;
    // y si ni así, el otro retrocede; o este, si el otro recién entró a su calle o hace poco no le cupo. Al que va adelante hacia el mismo lado no se le pide
    if (tapa && g.quieto > 40 && (tapa.fx * g.fx + tapa.fz * g.fz < 0.6 || (tapa.x - g.x) * g.fx + (tapa.z - g.z) * g.fz < 0) && (tapa.quieto > 40 || tapa.fx * g.fx + tapa.fz * g.fz < -0.7) && (g.n < tapa.n || tapa.s <= 2)) (tapa.s > 2 && t - tapa.noCabe > 20 ? tapa : tapa.fx * g.fx + tapa.fz * g.fz < 0.6 ? g : tapa).retro = 3;
    if (g.topo && g.lat !== g.latq) this.acomoda(g, dt, V);
    if (g.retro > 0 && g.v < 0.05 && g.s > 2) {
      const d = Math.min(g.retro, dt * 1.4), s1 = g.s, ax = g.px, az = g.pz, bx = g.rx, bz = g.rz, cx = g.x, cz = g.z, ux = g.fx, uz = g.fz, la = g.lat; g.sl = s1;
      g.s -= d; g.retro -= d; g.margen = Math.min(6, g.margen + d); g.rx -= g.fx * d; g.rz -= g.fz * d;
      // el eje trasero también retrocede y vuelve al camino: si no, el auto termina girando en su sitio y tapa la calle
      if (g.s > k.D) { const q = Math.min(1, (2 * d) / k.D), u = punto; u.k = 1; R._pto(g.a, g.s - k.D, u); g.rx += (u.px - g.fz * g.lat - g.rx) * q; g.rz += (u.pz + g.fx * g.lat - g.rz) * q; }
      this.pose(g, k);
      let topa = this.fuera(g.x, g.z) && !this.fuera(cx, cz); // retrocediendo tampoco se sale de la calzada
      if (!topa) for (let i = 0; i < V.length; i++) { const o = V[i]; if (o === g || Math.abs(o.x - g.x) > 20 || Math.abs(o.z - g.z) > 20) continue; if (this.choca2(g, o, cx, cz, ux, uz) || (this.tocan(g, g.x, g.z, g.fx, g.fz, o, 0.15) && (g.x - o.x) ** 2 + (g.z - o.z) ** 2 < (cx - o.x) ** 2 + (cz - o.z) ** 2)) { topa = true; if (o.s < o.a.L && !o.paso && !(o.retro > 0)) o.retro = 2; break; } }
      if (topa) { g.noCabe = t; if (!g.ojos) { g.retro = 0; g.sinRetro = t + 5; } g.s = s1; // no cabe y adelante está libre: sigue, en vez de pedirse retroceder uno al otro para siempre
         g.px = ax; g.pz = az; g.rx = bx; g.rz = bz; g.x = cx; g.z = cz; g.fx = ux; g.fz = uz; g.lat = la; }
    } else if (g.v > 0.5) g.retro = 0;
    g.wx = (g.x - x0) / dt; g.wz = (g.z - z0) / dt; g.andado += g.v * dt;
    if (Math.abs(g.x - g.qx) + Math.abs(g.z - g.qz) > 1) { g.qx = g.x; g.qz = g.z; g.quieto = 0; } else g.quieto += dt;
    // 6. Pasó a la pista siguiente.
    if (g.b && g.s > g.a.L + g.x_.L) {
      g.s -= g.a.L + g.x_.L; g.e = g.be; g.c = g.bc; g.a = g.b; g.k = 1; this.planea(g); this.paradero(g); g.espera = 0;
    }
    // suelo y sol
    if ((g.mira -= dt) <= 0 && (g.v > 0.05 || g.mira < -1)) { g.mira = g.d < 80 ? 0.1 : 0.35; const a = R._y(g.px, g.pz, g.fx, g.fz, g.py > g.yq + 1.3 ? g.py : g.yq), b = R._y(g.rx, g.rz, g.fx, g.fz, a); g.yq = b + ((a - b) * (k.D - k.eje)) / k.D; g.iq = Math.atan2(a - b, k.D); g.solq = R.sol(g.x, g.y + 1.2, g.z); }
    const q = 1 - Math.exp(-dt * 8); g.y += (g.yq - g.y) * q; g.inc += (g.iq - g.inc) * q; g.sol += (g.solq - g.sol) * q;
  }
  fuera(x, z) { const U = this.urban; return !(U && U.dentro(x, z) ? U.via(x, z) : this.R.props.streets.pisa(x, z, 0.2)); }
  // Trancado de costado: vuelve de a poco a su línea (entero, sin girar) mientras no se meta en nadie ni salga de la calzada.
  acomoda(g, dt, G) {
    const d = Math.max(-0.3 * dt, Math.min(0.3 * dt, g.latq - g.lat)), dx = -g.fz * d, dz = g.fx * d, x = g.x + dx, z = g.z + dz;
    if (this.fuera(x, z)) return;
    for (let i = 0; i < G.length; i++) { const o = G[i]; if (o === g || Math.abs(o.x - x) > 14 || Math.abs(o.z - z) > 14) continue; const h = this.hondo(g, x, z, g.fx, g.fz, o); if (h > -0.05 && h > this.hondo(g, g.x, g.z, g.fx, g.fz, o)) return; }
    g.lat += d; g.x = x; g.z = z; g.px += dx; g.pz += dz; g.rx += dx; g.rz += dz;
  }
  // El eje delantero sigue el camino (más el corrimiento al esquivar) y el trasero lo sigue a él.
  pose(g, k) {
    const viejo = g.k; let s = g.s, via = g.a;
    if (s > via.L && g.x_) { s -= via.L; via = g.x_; }
    g.k = via === g.ultima ? viejo : 1; g.ultima = via; this.R._pto(via, s, g);
    const paso = this.R.t < g.fija ? 0 : Math.min(0.035, Math.abs(g.s - g.sl) * 0.5); g.sl = g.s; // de lado solo se corre andando
    g.lat += Math.max(-paso, Math.min(paso, g.latq - g.lat));
    let px = g.px - g.fz * g.lat, pz = g.pz + g.fx * g.lat;
    if (g.lat !== 0) { const U = this.urban; if (!(U && U.dentro(px, pz) ? U.via(px, pz) : this.R.props.streets.pisa(px, pz, -0.7))) { px = g.px; pz = g.pz; g.lat *= 0.8; } }
    g.px = px; g.pz = pz;
    let ux = px - g.rx, uz = pz - g.rz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    g.rx = px - ux * k.D; g.rz = pz - uz * k.D; g.x = px - ux * k.eje; g.z = pz - uz * k.eje; g.fx = ux; g.fz = uz;
    if (!g.moto) this.arrima(g);
  }
  // En una esquina cerrada el centro puede quedar fuera de la calzada: se arrima (solo el cuerpo, no el camino).
  arrima(g) {
    const U = this.urban, S = this.R.props.streets;
    if (U && U.dentro(g.x, g.z)) {
      if (U.via(g.x, g.z)) return;
      for (let r = 0.5; r <= 3.5; r += 0.5) for (let n = 0; n < 8; n++) { const x = g.x + Math.cos(n * 0.7854) * r, z = g.z + Math.sin(n * 0.7854) * r; if (U.via(x, z)) { g.x = x; g.z = z; return; } }
    } else if (!S.pisa(g.x, g.z, 0.2)) {
      const s = S.nearest(g.x, g.z, 20); if (!s || s.d < 1e-3) return;
      const m = Math.min(3, s.d - s.hw - 0.1) / s.d; if (m > 0) { g.x -= s.px * m; g.z -= s.pz * m; }
    }
  }
  // m que puede avanzar g antes de meterse en la curva que o todavía no recorre.
  hastaCurva(g, o, tope) {
    const P = o.x_.P, S = o.x_.s, hecho = o.s - o.a.L - K(o).eje - o.l, lim = (g.a_ + o.a_ + 0.3) ** 2, u = this.tmp2 || (this.tmp2 = { k: 1, px: 0, pz: 0, py: 0 }), nariz = g.l - K(g).eje;
    for (let d = 1; d <= tope; d += 1.3) {
      this.punto(g, nariz + d - 0.5, u);
      for (let i = 0; i < P.length; i++) if (S[i] >= hecho && (P[i][0] - u.px) ** 2 + (P[i][1] - u.pz) ** 2 < lim) return d;
    }
    return 99;
  }
  // Ante el animal: frena (ya está en el camino), se corre si cabe en la calzada y toca la bocina.
  esquiva(g, J, adelante) {
    const dx = J.x - g.x, dz = J.z - g.z, a = dx * g.fx + dz * g.fz, l = dx * g.fz - dz * g.fx;
    if (adelante < 22 && g.v > 1 && this.bocinazo <= 0 && this.R.t - g.pito > 4) { g.pito = this.R.t; this.bocinazo = 1.2; this.stats.bocinas++; const d = Math.hypot(dx, dz); this.audio?.play('bocina', { gain: Math.max(0.15, 1 - d / 45) * (g.m ? 1.2 : 1) }); }
    if (a > 4 && a < 26 && Math.abs(l) < g.a_ + 0.9 && g.v > 3 && !g.latq) {
      const lado = l > 0 ? 1 : -1, q = lado * 1.5, x = J.x - g.fz * q, z = J.z + g.fx * q, U = this.urban; // lado > 0: el animal está a la izquierda, se corre a la derecha
      if ((U && U.dentro(x, z) && U.via(x, z)) || this.R.props.streets.pisa(x, z, -g.a_)) g.latq = q;
    } else if (a < -3 || Math.abs(l) > 4) g.latq = 0;
  }
  // Ante un PARE: ¿viene alguien por la otra calle?
  viene(g, j) {
    for (const o of this.motor) {
      if (o === g || o.e === g.e || o.v < 1 || o.s > o.a.L) continue; const oj = this.juntas.get(o.e); if (oj !== j) continue;
      if (o.a.L - o.s < o.v * 3.5 && Math.abs(o.e.fin[0] * g.e.fin[0] + o.e.fin[1] * g.e.fin[1]) < 0.8) return true;
    }
    return false;
  }

  // ---------- gente que cruza por el paso ----------
  // No aparece nadie: se toma a quien ya anda cerca de la punta de un paso, camina hasta ella, espera y cruza.
  peatonesPaso(dt, cx, cz) {
    const V = this.vida, P = this.peatones;
    for (let i = P.length - 1; i >= 0; i--) if (!P[i].cruza || !V.gente.includes(P[i])) { P[i] = P[P.length - 1]; P.pop(); }
    this.stats.cruzando = P.length;
    if ((this.busca = (this.busca || 0) - dt) > 0 || !V.viva) return;
    this.busca = 0.7; const t = this.R.t;
    for (let n = 0; n < this.pasos.length && P.length < 8; n++) {
      const p = this.pasos[n]; if (Math.abs(p.x - cx) > 60 || Math.abs(p.z - cz) > 60) continue;
      const k = p.x * 65536 + p.z; if (t < (this.usados.get(k) || 0)) continue;
      for (const g of V.gente) {
        if (g.cruza || g.guia || g.hijo || g.est || g.punto || g.fuera || (g.q && g.q.rol && g.q.rol !== 'solo' && g.q.rol !== 'normal')) continue;
        const nx = -p.tz, nz = p.tx, lado = (g.x - p.x) * nx + (g.z - p.z) * nz > 0 ? 1 : -1, w = p.hw + 1.1, ax = p.x + nx * w * lado, az = p.z + nz * w * lado;
        if ((g.x - ax) ** 2 + (g.z - az) ** 2 > 36) continue;
        g.cruza = { fase: 0, ax, az, bx: p.x - nx * w * lado, bz: p.z - nz * w * lado, p }; g.mira = 1e9; P.push(g); this.usados.set(k, t + 25); break;
      }
    }
  }
  // ¿Puede bajar a la calzada? Con semáforo, cuando los autos de esa calle tienen roja por el tiempo que demora; sin él, cuando no viene nadie encima.
  puedeCruzar(c) {
    const p = c.p, t = this.R.t, dura = (2 * (p.hw + 1.1)) / 1.2;
    for (const o of this.motor) {
      const dx = p.x - o.x, dz = p.z - o.z; if (dx > 45 || dx < -45 || dz > 45 || dz < -45) continue;
      const a = dx * o.fx + dz * o.fz, l = Math.abs(dx * o.fz - dz * o.fx);
      if (p.sem) { if (a > -o.l - 2 && a < 7 && l < p.hw + 1 && Math.abs(o.fx * p.tx + o.fz * p.tz) > 0.6) return false; }
      else if (a > -o.l - 2 && a < 6 + o.v * 3 && l < p.hw + 1) return false;
    }
    if (!p.sem) return true;
    let j = null, d = 30 * 30; for (const q of this.juntas.values()) { const m = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (m < d && q.cruzan) { d = m; j = q; } }
    const desfase = j ? j.desfase : desfaseDe(p.x, p.z), gr = j ? this.grupo(j, p.tx, p.tz) : 0, u = (((t + desfase - gr * (CICLO / 2)) % CICLO) + CICLO) % CICLO;
    return u > VERDE + AMBAR && CICLO - u > dura;
  }
  cruzaPeaton(g, dt) {
    const c = g.cruza, V = this.vida;
    const tx = c.fase === 2 ? c.bx : c.ax, tz = c.fase === 2 ? c.bz : c.az, dx = tx - g.x, dz = tz - g.z, d = Math.sqrt(dx * dx + dz * dz);
    let v = g.paso * (c.fase === 2 ? 1.1 : 1);
    if (c.fase === 1) { v = 0; if (this.puedeCruzar(c)) c.fase = 2; else if ((c.espera = (c.espera || 0) + dt) > 90) { g.cruza = null; g.mira = 0; } }
    else if (d < 0.3) { if (c.fase === 0) c.fase = 1; else { this.stats.cruzaron++; g.cruza = null; g.mira = 0; g.queda = 3; return true; } v = 0; }
    const giro = c.fase === 1 ? Math.atan2(c.bx - g.x, c.bz - g.z) : Math.atan2(dx, dz), a = Math.atan2(Math.sin(giro - g.yaw), Math.cos(giro - g.yaw));
    g.yaw += Math.max(-dt * 3.4, Math.min(dt * 3.4, a)); g.dir = giro;
    g.v += (v - g.v) * (1 - Math.exp(-dt * 5)); const m = d > 1e-3 ? Math.min(d, g.v * dt) : 0;
    if (m) { g.wx = (dx / d) * (m / dt); g.wz = (dz / d) * (m / dt); g.x += (dx / d) * m; g.z += (dz / d) * m; } else g.wx = g.wz = 0;
    g.y += (V.hf.height(g.x, g.z, true) + (c.fase === 2 ? 0.02 : 0.1) - g.y) * Math.min(1, dt * 9);
    const w = m / dt; g.ciclo += (g.alto * (Math.min(1, w / 0.35) * 0.5 + 0.69 * w) - g.ciclo) * (1 - Math.exp(-dt * 7)); g.fase += (m * 6.28319) / Math.max(0.3, g.ciclo);
    return true;
  }

  // ---------- bicicletas ----------
  // Andan por la ciclovía que dibuja bordes.js (su línea de separación), a 0,7 m del lado contrario a la calle. Al final se devuelven.
  ciclistas(dt, cx, cz) {
    const B = this.bordes && this.bordes(), t = this.R.t, l = this.bicis; if (!B) return;
    if (t - (this.biciT || -9) > 3) {
      this.biciT = t; const S = this.R.props.streets, tope = Math.round(6 * Math.max(0.15, porHora(this.hora())));
      for (let i = l.length - 1; i >= 0; i--) if (Math.hypot(l[i].x - cx, l[i].z - cz) > 180) { l[i] = l[l.length - 1]; l.pop(); }
      if (l.length < tope) for (let i = Math.floor((cx - 150) / 64); i <= Math.floor((cx + 150) / 64) && l.length < tope; i++) for (let j = Math.floor((cz - 150) / 64); j <= Math.floor((cz + 150) / 64) && l.length < tope; j++) {
        const c = B.celdas.get(i * 65536 + j); if (!c) continue;
        for (const it of c.l) {
          if (it.t < 13 || it.t > 16) continue; // tachones, hito, topellantas y segregador
          const d = Math.hypot(it.x - cx, it.z - cz); if (d > 150 || (t > this.llegada && d < CERCA + 8) || mezcla(it.x, it.z) > 0.08 || l.some((b) => Math.hypot(b.x - it.x, b.z - it.z) < 25)) continue;
          const s = S.nearest(it.x, it.z, 16); if (!s) continue; const n = Math.hypot(s.px, s.pz) || 1, lx = s.px / n, lz = s.pz / n;
          let ux = -lz, uz = lx; // con la calle a la izquierda, como quien va por la derecha
          l.push({ x: it.x + lx * 0.7, z: it.z + lz * 0.7, y: this.R._y(it.x, it.z, ux, uz), fx: ux, fz: uz, lx, lz, v: 0, max: 3.2 + mezcla(it.z, it.x) * 1.8, pres: t < 1.5 ? 1 : 0, andado: 0, sol: 1, busca: 0, c: Math.floor(mezcla(it.x + 1, it.z) * 4), vuelta: 0 });
          break;
        }
      }
    }
    for (const b of l) {
      b.pres = Math.min(1, b.pres + dt);
      if ((b.busca -= dt) <= 0) { // ¿sigue la ciclovía adelante? se arrima al separador que quede 3 m más allá
        b.busca = 0.25; const x = b.x + b.fx * 3, z = b.z + b.fz * 3; let mejor = null, md = 9;
        const ci = Math.floor(x / 64), cj = Math.floor(z / 64);
        for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const c = B.celdas.get(i * 65536 + j); if (c) for (const it of c.l) { if (it.t < 13 || it.t > 16) continue; const s = this.R.props.streets.nearest(it.x, it.z, 16); if (!s) continue; const n = Math.hypot(s.px, s.pz) || 1, qx = it.x + (s.px / n) * 0.7, qz = it.z + (s.pz / n) * 0.7, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < md) { md = d; mejor = it; b.qx = qx; b.qz = qz; } } }
        if (!mejor) { b.fx = -b.fx; b.fz = -b.fz; b.busca = 1.5; } // se acabó: se devuelve
        else { const dx = b.qx - b.x, dz = b.qz - b.z, m = Math.hypot(dx, dz) || 1; if ((dx * b.fx + dz * b.fz) / m > 0.8) { b.gx = dx / m; b.gz = dz / m; } }
      }
      if (b.gx !== undefined) { const k = Math.min(1, dt * 3), fx = b.fx + (b.gx - b.fx) * k, fz = b.fz + (b.gz - b.fz) * k, m = Math.hypot(fx, fz) || 1; if (b.gx * b.fx + b.gz * b.fz > 0) { b.fx = fx / m; b.fz = fz / m; } }
      let v = b.max;
      const j = this.hayEn(this.senales, b.x + b.fx * 5, b.z + b.fz * 5, 6);
      if (j && luz(desfaseDe(b.x + b.fx * 8, b.z + b.fz * 8), Math.abs(b.fz) > Math.abs(b.fx) ? 0 : 1, t) === 2) v = 0;
      b.v += Math.max(-dt * 3, Math.min(dt * 1.2, v - b.v)); b.x += b.fx * b.v * dt; b.z += b.fz * b.v * dt; b.andado += b.v * dt;
      b.y += (this.R._y(b.x, b.z, b.fx, b.fz, b.y) - b.y) * Math.min(1, dt * 6);
    }
  }

  // ---------- dibujo de lo nuevo: motos, bicicletas, cargas, puertas y luces de semáforo ----------
  dibuja(camera, S, f, ancho) {
    const F = this.formas; if (!F) return;
    const { x: cx, y: cy, z: cz } = camera.position, R = this.R; F.empieza();
    for (const g of R.lista) {
      if (g.fijo || (!g.moto && g.extra < 0 && !g.m)) continue;
      const x = g.x - cx, y = g.y - cy, z = g.z - cz, d = Math.sqrt(x * x + y * y + z * z), pres = Math.min(g.pres, Math.max(0, Math.min(1, (260 - d) / 60))); if (pres <= 0) continue;
      if (d > 20 && (x * f.x + y * f.y + z * f.z) / d < ancho - 8 / d) continue;
      const giro = Math.atan2(g.fx, g.fz);
      if (g.moto) { F.pon(MOTO, x, y, z, giro, g.inc, pres, g.sol, g.freno, g.n); if (d < 120) S.pon(x, y, z, giro, 0.9, 0.3, 1.4, pres, g.sol, Math.tan(g.inc)); continue; }
      if (g.extra >= 0) F.pon(g.extra, x, y, z, giro, g.inc, pres, g.sol, g.freno, g.n, g.largo, g.alto);
      if (g.m && g.parada >= 0 && g.v < 0.3 && g.parada - g.s < 1.6) F.pon(PUERTAS, x, y, z, giro, g.inc, pres, g.sol, 0);
    }
    for (const b of this.bicis) {
      const x = b.x - cx, y = b.y - cy, z = b.z - cz, d = Math.sqrt(x * x + y * y + z * z); if (d > 170) continue;
      F.pon(BICI, x, y, z, Math.atan2(b.fx, b.fz), 0, Math.min(b.pres, (170 - d) / 40), b.sol, 0, b.c); if (d < 90) S.pon(x, y, z, Math.atan2(b.fx, b.fz), 0.85, 0.22, 1.5, b.pres, b.sol, 0);
    }
    // Las luces: se pinta encima de cada cabeza dibujada el color que corresponde ahora.
    const t = R.t;
    for (const c of this.cabezas) {
      const x = c.x - cx, z = c.z - cz; if (x * x + z * z > 120 * 120 || x * f.x + z * f.z < -10) continue;
      if (!c.j) { let d = 34 * 34; for (const q of this.juntas.values()) { const m = (q.x - c.x) ** 2 + (q.z - c.z) ** 2; if (m < d && q.cruzan) { d = m; c.j = q; } } if (!c.j) c.j = false; }
      const ux = Math.sin(c.giro), uz = Math.cos(c.giro), gr = c.j ? this.grupo(c.j, ux, uz) : Math.abs(uz) > Math.abs(ux) ? 0 : 1, desfase = c.j ? c.j.desfase : desfaseDe(c.x, c.z), l = luz(desfase, gr, t);
      if (c.y === null) c.y = this.vida.hf.height(c.x, c.z, true);
      const y = c.y - cy, co = Math.cos(c.giro), si = Math.sin(c.giro);
      this.en_x = x; this.en_y = y; this.en_z = z; this.en_co = co; this.en_si = si; this.en_giro = c.giro;
      if (c.urbano) { this.lente(0, 3.25, 0, 2, l === 2, 0.215, 0.375);  this.lente(0, 2.97, 0, 1, l === 1, 0.215, 0.375);  this.lente(0, 2.69, 0, 0, l === 0, 0.215, 0.375); continue; }
      if (c.tipo === 1) { const pasa = l === 2 ? 0 : 2;  this.lente(0, 2.75, -0.205, 2, pasa === 2, 0.19, 0.02);  this.lente(0, 2.45, -0.205, 0, pasa === 0, 0.19, 0.02); continue; }
      const brazo = (((c.p >> 1) & 63) / 5) * (c.p & 128 ? -1 : 1);
      for (let n = 0; n < (brazo ? 2 : 1); n++) { const bx = n ? brazo : 0, by = n ? 5.45 : 2.95, bz = (n ? -0.08 : -0.13) - 0.19;  this.lente(bx, by + 0.87, bz, 2, l === 2, 0.21, 0.02);  this.lente(bx, by + 0.56, bz, 1, l === 1, 0.21, 0.02);  this.lente(bx, by + 0.25, bz, 0, l === 0, 0.21, 0.02); }
      if (c.p & 1) { const pasa = l === 2;  this.lente(0.2, 2.72, -0.09, 2, !pasa, 0.17, 0.02);  this.lente(0.2, 2.45, -0.09, 0, pasa, 0.17, 0.02); }
    }
    F.cierra();
  }
  lente(lx, ly, lz, color_, on, ancho, fondo) { this.formas.lampara(this.en_x + lx * this.en_co + lz * this.en_si, this.en_y + ly, this.en_z - lx * this.en_si + lz * this.en_co, this.en_giro, color_, on, ancho, fondo); }
}
