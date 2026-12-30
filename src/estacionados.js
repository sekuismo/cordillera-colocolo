// Autos estacionados en cualquier calle de la región. No hay archivos: cada cuadro de 64 m sale de las calles y de su
// posición, así que se repite igual. Donde hay autos propios (ZONAS de vida.js y el centro) no se pone ninguno de estos.
// La cantidad por tipo de calle se ajustó contra la mitad de 428 fotos al azar (CC BY-SA, Mapillary).
import * as THREE from 'three';
import { Carroceria, Tanda, PINTURA, color, auto, azar, V_VERT, V_FRAG } from './vida.js';
import { bocas } from './entradas.js';
import { FICHA, elige, pinta as colorea } from './autos2.js';
import { turno } from './turno.js';
import { AUTOS } from './fachadas_sector.js'; // parados de punta en la berma, contados en fotos

const LADO = 64, PUESTO = 6.3;          // m del cuadro y del puesto de estacionamiento
const RADIO = 165, BORDE = 40;          // m hasta donde se ven, y ancho en que se van apareciendo (lejos, sin saltos)
const MAX = 520;                        // autos a la vez por carrocería
// Parte de los puestos ocupada, por semiancho de la calle. Sobre 5 m son autopistas y ejes grandes: nunca.
const clase = (hw) => (hw >= 5 ? 0 : hw >= 4.4 ? 0.035 : hw >= 3.9 ? 0.07 : hw >= 3.4 ? 0.13 : 0.22);
const ESCALA = 0.85;                    // ajuste general (fotos, mitad A)
// En calles anchas no todo auto corrido encuentra otro puesto en su cuadro: se sortea algo más (en las angostas, algo menos) para que quede la misma cantidad.
const REPONE = (hw) => (hw >= 4.4 ? 1 : hw >= 3.9 ? 1.12 : hw >= 3.4 ? 1.09 : 0.985);
const ESPERA = 20;                      // s que un cuadro espera sus rejas y veredas antes de armarse con lo que haya
const LARGO = 2.3;                      // medio largo del auto más largo, para no tapar entradas ni portones
// Dónde probar, corriendo a lo largo de la solera, el auto que caía en un lugar prohibido.
const CORRIDAS = [1.1, -1.1, 2.2, -2.2, 3.2, -3.2, 4.3, -4.3, 5.4, -5.4];
// ¿El tramo de (a0, b0) a (a1, b1) corta la caja |a| < A, |b| < B?
const corta = (a0, b0, a1, b1, A, B) => {
  let t0 = 0, t1 = 1;
  for (const [p, q, m] of [[a0, a1 - a0, A], [b0, b1 - b0, B]]) {
    if (Math.abs(q) < 1e-9) { if (Math.abs(p) > m) return false; continue; }
    const u = (-m - p) / q, v = (m - p) / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1;
};

// Carrocería de cola vertical (city car y SUV, según largo y alto) y camioneta con pick-up, con la técnica de auto().
const cola = () => { const c = new Carroceria(); c.anillos([[0.24, 0.80, -2.02, 2.0], [0.50, 0.88, -2.12, 2.12], [0.80, 0.86, -2.12, 2.06], [0.92, 0.80, -2.08, 1.15]], [0, 0, 0], 0); c.anillos([[0.90, 0.78, -2.06, 0.98], [1.40, 0.66, -1.98, 0.18], [1.48, 0.58, -1.88, 0.02]], [1, 2], 2); for (const x of [-0.89, 0.89]) for (const z of [-1.32, 1.3]) c.rueda(x, z, 0.32, 0.2); return c.geo(); };
const pick = () => { const c = new Carroceria(); c.anillos([[0.34, 0.80, -2.14, 2.0], [0.55, 0.90, -2.20, 2.12], [0.86, 0.89, -2.20, 2.06], [0.96, 0.84, -2.20, 1.20]], [0, 0, 0], 0); c.anillos([[0.94, 0.80, -0.62, 1.05], [1.42, 0.68, -0.56, 0.34], [1.50, 0.60, -0.48, 0.22]], [1, 2], 2); for (const x of [-0.91, 0.91]) for (const z of [-1.36, 1.34]) c.rueda(x, z, 0.36, 0.24); return c.geo(); };
// Ventanas: z de adelante (abajo, arriba) y de atrás (abajo, arriba), para que calcen con cada cabina.
const TIPOS = [
  { geo: () => auto(), def: {}, l: 2.14 },
  { geo: cola, def: { CAB_A: '0.98, 0.18', CAB_B: '-2.06, -1.98' }, l: 2.12 },
  { geo: pick, def: { CAB_A: '1.05, 0.34', CAB_B: '-0.62, -0.56', EJE_A: '1.34', EJE_B: '1.36', RADIO_R: '0.36' }, l: 2.2 },
];
// Santiago (SUPUESTO, por lo que se vende y se ve): city car, sedán, SUV y camioneta. [parte, carrocería, largo, alto]
const MODELOS = [[0.27, 1, 0.84, 1.03], [0.29, 0, 0.99, 1.0], [0.31, 1, 0.98, 1.16], [0.13, 2, 1.12, 1.17]];
// Blanco, plata y gris mandan; después negro, rojo y azul.
const colores = () => [...PINTURA, ...['EDEDEA', 'E8E8E5', 'BFC2C5', 'A6AAAE', '7C8085', '232529', '8E1B1E', '24466E'].map(color)]; // vida.js y este archivo se importan entre sí: se arman al usarlos

export class Estacionados {
  constructor({ autos, hf, env, urban, props, infra, sombra, zonas, liviano, pasos, uNoche, flota }) {
    Object.assign(this, { autos, hf, urban, props, infra, zonas, pasos, flota });
    this.radio = liviano ? 125 : RADIO; this.group = new THREE.Group(); this.colores = colores(); this.uNoche = uNoche; this.ver = new THREE.Vector3();
    const campos = [['iP', 4], ['iV', 4], ['iC', 4]];
    this.tandas = flota ? [] : TIPOS.map((t) => new Tanda(t.geo(), new THREE.ShaderMaterial({ uniforms: { ...env, uNoche }, vertexShader: V_VERT, fragmentShader: V_FRAG, defines: { EJE_A: '1.3', EJE_B: '1.32', RADIO_R: '0.32', ...t.def } }), MAX, campos));
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.sombras = new Tanda(q, sombra, MAX + 300, [['iP', 4], ['iS', 4], ['iL', 2]]); this.sombras.tope = MAX + 300; // 300 más para los de los estacionamientos (estacionamientos.js) this.sombras.mesh.renderOrder = 2;
    this.group.add(...this.tandas.map((t) => t.mesh), this.sombras.mesh);
    this.vacia();
  }
  vacia() { this.cuadros = new Map(); this.obra = null; this.t = 0; this.version = -1; this.red = undefined; this.al_dia = ''; this.espera = new Map(); this.otra = Infinity; this.faltanT = undefined; }
  _excluido(x, z) { if (this.urban && this.urban.dentro(x, z)) return true; for (const q of this.zonas) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return true; return false; }

  // ¿Ya están las veredas y las rejas de ese cuadro? Si no, se espera: así los autos se arman una sola vez y ninguno se va después.
  _listo(i, j) {
    const P = this.props, V = P.veredas, x0 = i * LADO - 20, z0 = j * LADO - 20, L = LADO + 40, S = P.zoneSize;
    if ((V && V.faltan(x0, z0, L)) || bocas('') === undefined) return false; // bocas: entradas de calles interiores
    if (this.autos.falta && this.autos.falta(x0, z0, L)) return false; // el tránsito de la zona va primero: los estacionados le dejan su pista
    if (!P.zoneCells) return true;
    const hay = (this.hayZona ||= new Set((P.m.zones && P.m.zones.bin) || []));
    for (let a = Math.floor(x0 / S); a <= Math.floor((x0 + L) / S); a++) for (let b = Math.floor(z0 / S); b <= Math.floor((z0 + L) / S); b++) {
      const k = a + '_' + b; if (!hay.has(k)) continue;
      if (!P.zoneCells.has(k) && !P.jobs.some((q) => q.key === k)) return false; // la zona aún no llega
      if (P.jobs.some((q) => q.key === k && (!q.lotes || !q.cuadras))) return false; // faltan sus casas o anotarlas
    }
    return !this._faltan().has(i * 65536 + j);
  }
  // Cuadros cerca de la cámara con rejas o portones de pasaje todavía por poner.
  _faltan() {
    if (this.faltanT !== undefined && this.t - this.faltanT < 0.25 && this.t >= this.faltanT) return this.sinReja;
    this.faltanT = this.t; const F = (this.sinReja = new Set()), P = this.props, lejos = this.radio + 400;
    const marca = (x, z, r) => { for (let i = Math.floor((x - r) / LADO); i <= Math.floor((x + r) / LADO); i++) for (let j = Math.floor((z - r) / LADO); j <= Math.floor((z + r) / LADO); j++) F.add(i * 65536 + j); };
    for (const q of P.jobs) {
      if (!q.lotes || !q.cuadras) continue;
      // Las cuadras se arman de cerca a lejos: las que quedan son las del final de la lista.
      for (let n = q.cuadras.length - 1; n >= 0 && q.cuadras[n][0] < lejos; n--) { const t = q.cuadras[n][1].t; marca(t.x0 + t.tx * t.len / 2, t.z0 + t.tz * t.len / 2, t.len / 2 + 15); }
      // Los portones de pasaje se ponen al final del trabajo de la zona.
      const B = q.portones; for (let o = 0; B && o < B.byteLength; o += 10) { const x = q.data.x0 + B.getUint16(o, true) / 16, z = q.data.z0 + B.getUint16(o + 2, true) / 16; if (Math.hypot(x - P.camX, z - P.camZ) < lejos) marca(x, z, 20); }
    }
    return F;
  }
  // Portones alrededor del cuadro, sacados de los cierros ya puestos: entradas de auto y portones de pasaje (giro + 32π).
  _portones(ox, oz) {
    const entradas = [], pasajes = [], salidas = [], real = this.props.real, Z = this.props.zoneSize;
    for (let i = Math.floor((ox - 14) / Z); i <= Math.floor((ox + LADO + 14) / Z); i++) for (let j = Math.floor((oz - 14) / Z); j <= Math.floor((oz + LADO + 14) / Z); j++) for (const e of bocas(i + '_' + j) || []) if (e.x > ox - 14 && e.x < ox + LADO + 14 && e.z > oz - 14 && e.z < oz + LADO + 14) salidas.push(e);
    if (!real) return { entradas, pasajes, salidas };
    const C = this.props.types[8].cell;
    for (let i = Math.floor((ox - 14) / C); i <= Math.floor((ox + LADO + 14) / C); i++) for (let j = Math.floor((oz - 14) / C); j <= Math.floor((oz + LADO + 14) / C); j++) {
      const l = real[8].get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const g = l[k + 2], medio = l[k + 3] / 2, dibujo = Math.floor(l[k + 4]), p = { x: l[k], z: l[k + 1], tx: Math.cos(g), tz: -Math.sin(g), medio };
        if (g > 50) pasajes.push(p); else if (dibujo >= 3 && dibujo <= 5 && medio >= 1) entradas.push(p); // los de menos de 2 m son puertas
      }
    }
    return { entradas, pasajes, salidas };
  }
  // ¿Se puede estacionar un auto en (x, z) mirando hacia (ux, uz)? (nx, nz) va hacia la solera de su lado.
  _prohibido(G, x, z, ux, uz) {
    if (this.estac?.reservado(x, z)) return true; // paradero de taxis (estacionamientos.js)
    const nx = -uz, nz = ux;
    for (const e of G.entradas) { // portón de su lado, paralelo y a la altura del auto
      const dx = e.x - x, dz = e.z - z, v = dx * nx + dz * nz;
      if (v > 0.4 && v < 7 && Math.abs(dx * ux + dz * uz) < e.medio + LARGO - 0.35 && Math.abs(e.tx * ux + e.tz * uz) > 0.85) return true;
    }
    for (const e of G.salidas) { // salida de una calle interior: su punto está en el borde de la calzada y mira hacia adentro
      const dx = e.x - x, dz = e.z - z, v = dx * nx + dz * nz, co = e.dx * nx + e.dz * nz;
      if (co > 0.5 && v > -0.5 && v < 3 && Math.abs(dx * ux + dz * uz) < e.hw / co + LARGO) return true;
    }
    for (const e of G.pasajes) { // ningún paño del portón de pasaje dentro de la planta del auto, con holgura
      const dx = e.x - x, dz = e.z - z, a = dx * ux + dz * uz, b = dx * nx + dz * nz, da = (e.tx * ux + e.tz * uz) * e.medio, db = (e.tx * nx + e.tz * nz) * e.medio;
      const cruza = Math.abs(e.tx * ux + e.tz * uz) < 0.5; // hoja o reja atravesada en la calle del auto: además, 4 m libres delante
      if (corta(a - da, b - db, a + da, b + db, LARGO + (cruza ? 4 : 0.9), cruza ? 2.2 : 1.1)) return true; // 2,2: con el portón abierto solo quedan las rejas de los costados
    }
    const V = this.props.veredas; if (!V) return false;
    for (const a of [-2.1, -0.7, 0.7, 2.1]) for (const o of [0.9, 1.3, 1.8, 2.4]) { // solera amarilla: la primera vereda de su lado
      const q = V.en(x + ux * a + nx * o, z + uz * a + nz * o); if (!q || q.nx * nx + q.nz * nz < 0.7) continue;
      if (q.am) return true; break;
    }
    return false;
  }

  // Los autos de un cuadro, de a pocos.
  *_arma(c) {
    const S = this.props.streets, ox = c.i * LADO, oz = c.j * LADO, segs = [], autos = [];
    for (let bz = Math.floor((oz - 270) / 2048); bz <= Math.floor((oz + LADO + 270) / 2048); bz++) for (let bx = Math.floor((ox - 270) / 2048); bx <= Math.floor((ox + LADO + 270) / 2048); bx++) {
      const g = S._grid(bx, bz); if (!g) continue; const v = new Set();
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of g.map.get((c.i + dx) * 65536 + c.j + dz) || []) v.add(i);
      for (const i of v) { let x0 = g.seg[i * 4], z0 = g.seg[i * 4 + 1], x1 = g.seg[i * 4 + 2], z1 = g.seg[i * 4 + 3];
        if (x1 < x0 || (x1 === x0 && z1 < z0)) [x0, z0, x1, z1] = [x1, z1, x0, z0]; // el mismo sentido siempre
        const L = Math.hypot(x1 - x0, z1 - z0); if (L > 0.5) segs.push({ x0, z0, tx: (x1 - x0) / L, tz: (z1 - z0) / L, L, hw: g.wc[i * 2], tierra: g.wc[i * 2 + 1] > 0.5 }); }
    }
    // Cuánta ciudad hay alrededor: metros de calle a la vista desde el cuadro. En el campo casi no quedan autos en la orilla.
    let metros = 0; for (const s of segs) metros += Math.min(s.L, 120); // un camino largo de campo no es ciudad
    const ciudad = Math.max(0.12, Math.min(1, (metros - 300) / 900));
    const dist = (q, x, z) => { const u = Math.max(0, Math.min(q.L, (x - q.x0) * q.tx + (z - q.z0) * q.tz)); return Math.hypot(x - q.x0 - q.tx * u, z - q.z0 - q.tz * u); };
    // Puestos: se sortea igual que siempre. El auto que cae en solera amarilla, frente a una entrada o en un portón de pasaje
    // no se borra: se corre a lo largo de la solera o pasa a otro puesto libre del cuadro en una calle del mismo ancho.
    const G = this._portones(ox, oz), malos = [], libres = [];
    let n = 0;
    // El lugar del auto que va en el metro u del tramo, por ese lado; null si no cabe o no se puede.
    const lugar = (s, lado, u, du) => {
      const px = s.x0 + s.tx * u, pz = s.z0 + s.tz * u;
      if (u < 0 || u > s.L || px < ox || px >= ox + LADO || pz < oz || pz >= oz + LADO) return null;
      if (this.pasos && this.pasos(px, pz, 7.5)) return null; // ni sobre un paso de cebra ni pegado a él
      // Ni en la esquina, ni bajo una autopista, ni sobre un puente.
      if (segs.some((q) => q !== s && (q.hw >= 5 ? dist(q, px, pz) < q.hw + s.hw + 1 : Math.abs(q.tx * s.tx + q.tz * s.tz) < 0.9 && dist(q, px, pz) < q.hw + 6))) return null;
      const fx = s.tx * lado, fz = s.tz * lado, f = { x: px + s.tx * du, z: pz + s.tz * du, a: Math.atan2(fx, fz), lado: 1 };
      if (this._excluido(f.x - fz * s.hw, f.z + fx * s.hw) || this._excluido(f.x, f.z)) return null;
      return f;
    };
    const cabe = (p) => p && !(this.infra && this.infra.deckAt(p.x, p.z) > -Infinity) && !this.props.vias?.some((v) => v.arbol(p.x, p.z)) && !autos.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 5) && !this._agua(p.x, p.z);
    // Antes de acomodar el auto (lo caro) se mira dónde quedaría, más o menos.
    const prueba = (s, lado, u) => {
      const f = lugar(s, lado, u, 0); if (!f) return null;
      const fx = s.tx * lado, fz = s.tz * lado, q = s.hw - 0.95; if (this._prohibido(G, f.x - fz * q, f.z + fx * q, fx, fz)) return null;
      const p = this.autos._estaciona(f);
      return cabe(p) && !this._prohibido(G, p.x, p.z, p.fx, p.fz) ? p : null;
    };
    const pon = (p, o) => {
      const ax = p.fx * o.alReves, az = p.fz * o.alReves, y = this.hf.height(p.x, p.z, true);
      const dy = this.hf.height(p.x + ax, p.z + az, true) - this.hf.height(p.x - ax, p.z - az, true);
      autos.push({ x: p.x, z: p.z, y, fx: ax, fz: az, giro: Math.atan2(ax, az) + o.giro, inc: Math.atan2(dy, 2), tipo: o.M[1], mod: o.mod, largo: o.largo, alto: o.alto, c: o.c, c1: o.c1, sol: this.autos.sol(p.x, y + 1.2, p.z), k: o.s.hw });
    };
    // Lo que se sortea de cada auto: modelo, color y detalles.
    const pinta = (r, s) => {
      let m = r(), M = MODELOS[0]; for (const q of MODELOS) { M = q; if ((m -= q[0]) <= 0) break; }
      const c = this.colores[Math.floor(r() * this.colores.length)], giro = (r() - 0.5) * 0.035;
      const u = r(), v = r(), o = { s, M, c, giro, largo: M[2] * (0.96 + u * 0.08), alto: M[3] * (0.97 + v * 0.06), alReves: 1 };
      if (this.flota) { // los mismos sorteos eligen el modelo y su color (autos2.js)
        o.mod = elige('quieto', (u * 7.31 + v * 3.17) % 1); [o.c, o.c1] = colorea(o.mod, (giro * 811 + 50) % 1, u, color); o.largo = 0.97 + 0.06 * u; o.alto = 0.97 + 0.06 * v;
      }
      return o;
    };
    for (const s of segs) {
      const base = clase(s.hw) * ciudad * ESCALA * (s.tierra ? 0.15 : 1); if (!base) continue;
      const a0 = s.x0 * s.tx + s.z0 * s.tz;
      for (let k = Math.ceil(a0 / PUESTO); k * PUESTO <= a0 + s.L; k++) {
        const u = k * PUESTO - a0, px = s.x0 + s.tx * u, pz = s.z0 + s.tz * u;
        if (px < ox || px >= ox + LADO || pz < oz || pz >= oz + LADO) continue; // cada puesto es de un solo cuadro
        for (const lado of [1, -1]) {
          const r = azar((Math.round(px * 2) * 73856093) ^ (Math.round(pz * 2) * 19349663) ^ (lado * 83492791));
          // Hay cuadras llenas y cuadras vacías: la misma suerte para todo un trecho de 50 m por lado.
          const t = azar((Math.floor((k * PUESTO) / 50) * 2654435761) ^ (Math.round(s.tx * 20) * 40503) ^ (Math.round((s.z0 * s.tx - s.x0 * s.tz) / 8) * 97) ^ lado)();
          const toca = r(), parte = base * 2 * t * t * 1.5 * REPONE(s.hw);
          if (toca >= parte) { libres.push({ s, lado, u, orden: toca / Math.max(parte, 1e-6) }); continue; }
          const du = (r() - 0.5) * 0.7, alReves = r() < 0.08 ? -1 : 1, f = lugar(s, lado, u, du);
          if (!f) continue;
          const p = this.autos._estaciona(f); n++;
          if (cabe(p)) {
            const o = pinta(r, s); o.alReves = alReves;
            if (this._prohibido(G, p.x, p.z, p.fx, p.fz)) malos.push({ o, lado, u }); else pon(p, o);
          }
          if (n % 3 === 0) yield;
        }
      }
    }
    // 1. Corrido unos metros, en su mismo lado. 2. Si no, en otro puesto: primero donde más cerca estuvo de tocar (cuadras llenas).
    const sin = [];
    for (const m of malos) {
      let p = null;
      for (const d of CORRIDAS) if ((p = prueba(m.o.s, m.lado, m.u + d))) break;
      if (p) pon(p, m.o); else sin.push(m);
      yield;
    }
    if (sin.length) libres.sort((a, b) => a.orden - b.orden);
    for (const m of sin) {
      let p = null, intentos = 0;
      for (let i = 0; i < libres.length && !p && intentos < 60; i++) {
        const c = libres[i]; if (!c || clase(c.s.hw) !== clase(m.o.s.hw) || c.s.tierra !== m.o.s.tierra) continue;
        for (const d of [0, 2.1, -2.1]) if ((p = prueba(c.s, c.lado, c.u + d))) { m.o.s = c.s; break; }
        libres[i] = null; intentos++; // el puesto queda usado o no sirve
      }
      if (p) pon(p, m.o);
      yield;
    }
    for (let i = 0; i < AUTOS.length; i += 4) {
      const [x, z, fx, fz] = AUTOS.slice(i, i + 4); if (x < ox || x >= ox + LADO || z < oz || z >= oz + LADO || autos.some((o) => Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
      const r = azar((Math.round(x * 2) * 73856093) ^ (Math.round(z * 2) * 19349663)); pon({ x, z, fx, fz }, pinta(r, { hw: 3 }));
    }
    c.autos = autos;
  }
  _agua(x, z) { for (const R of [this.props.river, this.props.canal]) { const r = R && R.near(x, z); if (r && r.d < r.hw + 1) return true; } return false; }

  update(dt, camera, J, ms = 1.2) {
    const { x: cx, y: cy, z: cz } = camera.position; this.t += dt;
    if (cy - J.y > 600) { for (const t of [...this.tandas, this.sombras]) t.mesh.visible = false; return; }
    // Al llegar casas, árboles o la red de tránsito se rehace cada cuadro, sin borrar lo que ya se ve.
    if (this.version !== this.props.zoneVersion || this.red !== this.autos.actual) { this.version = this.props.zoneVersion; this.red = this.autos.actual; for (const c of this.cuadros.values()) c.vieja = true; this.al_dia = ''; }
    const R = this.radio + 20, n = Math.ceil(R / LADO), ci = Math.floor(cx / LADO), cj = Math.floor(cz / LADO), aqui = Math.floor(cx / 16) * 65536 + Math.floor(cz / 16);
    const t0 = performance.now(), tope = this.t < 2 ? 12 : this.al_dia !== aqui ? turno.pide('estacionados', ms) : 0; // al llegar de golpe se arma todo pronto
    if (this.t > this.otra) { this.al_dia = ''; this.otra = Infinity; } // volver a mirar lo que esperaba veredas o rejas
    let listos = null; const listo = (i, j) => { const k = i * 65536 + j; let v = (listos ||= new Map()).get(k); if (v === undefined) listos.set(k, (v = this._listo(i, j))); return v; };
    const mira = camera.getWorldDirection(this.ver);
    while (this.al_dia !== aqui && performance.now() - t0 < tope) {
      if (!this.obra) {
        let mejor = null, bd = Infinity;
        for (const [k, c] of this.cuadros) if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) > n + 2) this.cuadros.delete(k);
        let falta = false, sinTodo = false;
        for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
          const k = i * 65536 + j, d = Math.hypot((i + 0.5) * LADO - cx, (j + 0.5) * LADO - cz), c = this.cuadros.get(k); if (d > R + 46 || (c && !c.vieja && !c.aMedias)) continue;
          let medias = false;
          if (c && c.aMedias) { // se armó sin todo: se rehace solo lejos o a la espalda, para que no se vea
            const atras = ((i + 0.5) * LADO - cx) * mira.x + ((j + 0.5) * LADO - cz) * mira.z < -46;
            if (!listo(i, j) || (d < 110 && !atras)) { sinTodo = true; continue; }
          } else if (!listo(i, j)) {
            if (c) { falta = true; continue; } // lo que ya se ve se queda como está
            let e = this.espera.get(k); if (e === undefined) this.espera.set(k, (e = this.t));
            if (this.t - e < ESPERA) { falta = true; continue; }
            medias = true;
          }
          const orden = d + (c ? 1000 : 0); if (orden < bd) { bd = orden; mejor = c || { i, j, k, autos: null }; mejor.medias = medias; } // primero los que faltan
        }
        if (!mejor) { this.al_dia = aqui; this.otra = falta ? this.t + 0.3 : sinTodo ? this.t + 1.5 : Infinity; break; }
        mejor.vieja = false; mejor.aMedias = mejor.medias; this.espera.delete(mejor.k); this.obra = { c: mejor, g: this._arma(mejor) };
      }
      if (this.obra.g.next().done) { const c = this.obra.c; if (c.t0 === undefined) c.t0 = this.t < 2 ? -9 : this.t; this.cuadros.set(c.k, c); this.obra = null; }
    }
    this.dibuja(camera);
  }
  dibuja(camera) {
    const { x: cx, y: cy, z: cz } = camera.position, f = camera.getWorldDirection(this.ver), ancho = Math.cos(Math.min(1.5, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect)) + 0.06)), S = this.sombras;
    for (const t of this.tandas) t.n = 0; S.n = 0;
    for (const c of this.cuadros.values()) {
      if (!c.autos) continue; const nuevo = Math.min(1, (this.t - c.t0) / 0.8);
      for (const g of c.autos) {
        if (this.autos.ferias && this.autos.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue; // calle con feria: nadie estacionado en la calzada
        const x = g.x - cx, y = g.y - cy, z = g.z - cz, d = Math.sqrt(x * x + (y + 1) * (y + 1) + z * z), pres = Math.min(nuevo, (this.radio - d) / BORDE, 1); if (pres <= 0) continue;
        if (d > 6 && (x * f.x + (y + 1) * f.y + z * f.z) / d < ancho - 2.4 / d) continue; // detrás de la cámara
        const F = this.flota && FICHA[g.mod];
        if (F) this.flota.pon(g.mod, x, y, z, g.giro, g.inc, pres, g.sol, -1, g.c, g.c1, g.largo, g.alto, 0, d);
        else {
          const t = this.tandas[g.tipo]; if (t.n >= MAX) continue; const a = t.a; let i = t.n++ * 12;
          a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = g.giro; a[i++] = g.inc; a[i++] = pres; a[i++] = g.sol; a[i++] = 0; a[i++] = g.c; a[i++] = g.c; a[i++] = g.largo; a[i] = g.alto;
        }
        if (d < 110 && S.n < MAX) { let j = S.n++ * 10; const s = S.a; s[j++] = x; s[j++] = y; s[j++] = z; s[j++] = g.giro; s[j++] = (F ? F.l : TIPOS[g.tipo].l) * g.largo - 0.1; s[j++] = F ? F.a - 0.06 : 0.82; s[j++] = (F ? F.h : 1.46) * g.alto; s[j++] = pres * Math.min(1, (110 - d) / 30); s[j++] = g.sol; s[j] = Math.tan(g.inc); }
      }
    }
    this.estac?.dibuja(camera, S);
    for (const t of this.tandas) t.cierra(); S.cierra();
  }
  // Chocan como los demás autos.
  choca(x, z, y, r) {
    for (let j = Math.floor((z - 4) / LADO); j <= Math.floor((z + 4) / LADO); j++) for (let i = Math.floor((x - 4) / LADO); i <= Math.floor((x + 4) / LADO); i++) {
      const c = this.cuadros.get(i * 65536 + j); if (!c || !c.autos) continue;
      for (const g of c.autos) {
        const F = g.mod === undefined ? null : FICHA[g.mod], dx = x - g.x, dz = z - g.z; if (dx > 4.5 || dx < -4.5 || dz > 4.5 || dz < -4.5 || y > g.y + (F ? F.h : 1.46) * g.alto - 0.1 || y < g.y - 1.5) continue;
        if (this.autos.ferias && this.autos.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue;
        let a = dx * g.fx + dz * g.fz, l = dx * g.fz - dz * g.fx; const A = (F ? F.l : TIPOS[g.tipo].l) * g.largo + r, B = (F ? F.a : 0.88) + r; if (Math.abs(a) >= A || Math.abs(l) >= B) continue;
        if (A - Math.abs(a) < B - Math.abs(l)) a = Math.sign(a || 1) * A; else l = Math.sign(l || 1) * B; x = g.x + a * g.fx + l * g.fz; z = g.z + a * g.fz - l * g.fx;
      }
    }
    return [x, z];
  }
}
