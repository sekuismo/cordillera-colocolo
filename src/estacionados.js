// Autos estacionados en cualquier calle de la región. No hay archivos: cada cuadro de 64 m sale de las calles y de su
// posición, así que se repite igual. Donde hay autos propios (ZONAS de vida.js y el centro) no se pone ninguno de estos.
// La cantidad por tipo de calle se ajustó contra la mitad de 428 fotos al azar (CC BY-SA, Mapillary).
import * as THREE from 'three';
import { Carroceria, Tanda, PINTURA, color, auto, azar, V_VERT, V_FRAG } from './vida.js';

const LADO = 64, PUESTO = 6.3;          // m del cuadro y del puesto de estacionamiento
const RADIO = 165, BORDE = 40;          // m hasta donde se ven, y ancho en que se van apareciendo (lejos, sin saltos)
const MAX = 520;                        // autos a la vez por carrocería
// Parte de los puestos ocupada, por semiancho de la calle. Sobre 5 m son autopistas y ejes grandes: nunca.
const clase = (hw) => (hw >= 5 ? 0 : hw >= 4.4 ? 0.035 : hw >= 3.9 ? 0.07 : hw >= 3.4 ? 0.13 : 0.22);
const ESCALA = 0.85;                    // ajuste general (fotos, mitad A)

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
  constructor({ autos, hf, env, urban, props, infra, sombra, zonas, liviano, pasos, uNoche }) {
    Object.assign(this, { autos, hf, urban, props, infra, zonas, pasos });
    this.radio = liviano ? 125 : RADIO; this.group = new THREE.Group(); this.colores = colores(); this.uNoche = uNoche; this.ver = new THREE.Vector3();
    const campos = [['iP', 4], ['iV', 4], ['iC', 4]];
    this.tandas = TIPOS.map((t) => new Tanda(t.geo(), new THREE.ShaderMaterial({ uniforms: { ...env, uNoche }, vertexShader: V_VERT, fragmentShader: V_FRAG, defines: { EJE_A: '1.3', EJE_B: '1.32', RADIO_R: '0.32', ...t.def } }), MAX, campos));
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.sombras = new Tanda(q, sombra, MAX, [['iP', 4], ['iS', 4], ['iL', 2]]); this.sombras.mesh.renderOrder = 2;
    this.group.add(...this.tandas.map((t) => t.mesh), this.sombras.mesh);
    this.vacia();
  }
  vacia() { this.cuadros = new Map(); this.obra = null; this.t = 0; this.version = -1; this.red = undefined; this.al_dia = ''; }
  _excluido(x, z) { if (this.urban && this.urban.dentro(x, z)) return true; for (const q of this.zonas) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return true; return false; }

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
    let n = 0;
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
          if (r() >= base * 2 * t * t * 1.5) continue;
          if (this.pasos && this.pasos(px, pz, 7.5)) continue; // ni sobre un paso de cebra ni pegado a él
          // Ni en la esquina, ni bajo una autopista, ni sobre un puente.
          if (segs.some((q) => q !== s && (q.hw >= 5 ? dist(q, px, pz) < q.hw + s.hw + 1 : Math.abs(q.tx * s.tx + q.tz * s.tz) < 0.9 && dist(q, px, pz) < q.hw + 6))) continue;
          const du = (r() - 0.5) * 0.7, alReves = r() < 0.08 ? -1 : 1, fx = s.tx * lado, fz = s.tz * lado;
          const f = { x: px + s.tx * du, z: pz + s.tz * du, a: Math.atan2(fx, fz), lado: 1 };
          if (this._excluido(f.x - fz * s.hw, f.z + fx * s.hw) || this._excluido(f.x, f.z)) continue;
          const p = this.autos._estaciona(f); n++;
          if (p && !(this.infra && this.infra.deckAt(p.x, p.z) > -Infinity) && !autos.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 5) && !this._agua(p.x, p.z)) {
            let m = r(), M = MODELOS[0]; for (const q of MODELOS) { M = q; if ((m -= q[0]) <= 0) break; }
            const tono = this.colores[Math.floor(r() * this.colores.length)], giro = (r() - 0.5) * 0.035, ax = p.fx * alReves, az = p.fz * alReves, y = this.hf.height(p.x, p.z, true);
            const dy = this.hf.height(p.x + ax, p.z + az, true) - this.hf.height(p.x - ax, p.z - az, true);
            autos.push({ x: p.x, z: p.z, y, fx: ax, fz: az, giro: Math.atan2(ax, az) + giro, inc: Math.atan2(dy, 2), tipo: M[1], largo: M[2] * (0.96 + r() * 0.08), alto: M[3] * (0.97 + r() * 0.06), c: tono, sol: this.autos.sol(p.x, y + 1.2, p.z), k: s.hw });
          }
          if (n % 3 === 0) yield;
        }
      }
    }
    c.autos = autos;
  }
  _agua(x, z) { for (const R of [this.props.river, this.props.canal]) { const r = R && R.near(x, z); if (r && r.d < r.hw + 1) return true; } return false; }

  update(dt, camera, J, ms = 1.2) {
    const { x: cx, y: cy, z: cz } = camera.position; this.t += dt;
    if (cy - J.y > 600) { for (const t of [...this.tandas, this.sombras]) t.mesh.visible = false; return; }
    // Al llegar casas, árboles o la red de tránsito se rehace cada cuadro, sin borrar lo que ya se ve.
    if (this.version !== this.props.zoneVersion || this.red !== this.autos.actual) { this.version = this.props.zoneVersion; this.red = this.autos.actual; for (const c of this.cuadros.values()) c.vieja = true; this.al_dia = ''; }
    const R = this.radio + 20, n = Math.ceil(R / LADO), ci = Math.floor(cx / LADO), cj = Math.floor(cz / LADO), aqui = Math.floor(cx / 16) + ',' + Math.floor(cz / 16);
    const t0 = performance.now(), tope = this.t < 2 ? 12 : ms; // al llegar de golpe se arma todo pronto
    while (this.al_dia !== aqui && performance.now() - t0 < tope) {
      if (!this.obra) {
        let mejor = null, bd = Infinity;
        for (const [k, c] of this.cuadros) if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) > n + 2) this.cuadros.delete(k);
        for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
          const k = i * 65536 + j, d = Math.hypot((i + 0.5) * LADO - cx, (j + 0.5) * LADO - cz), c = this.cuadros.get(k); if (d > R + 46 || (c && !c.vieja)) continue;
          const orden = d + (c ? 1000 : 0); if (orden < bd) { bd = orden; mejor = c || { i, j, k, autos: null }; } // primero los que faltan
        }
        if (!mejor) { this.al_dia = aqui; break; }
        mejor.vieja = false; this.obra = { c: mejor, g: this._arma(mejor) };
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
        const x = g.x - cx, y = g.y - cy, z = g.z - cz, d = Math.hypot(x, y + 1, z), pres = Math.min(nuevo, (this.radio - d) / BORDE, 1); if (pres <= 0) continue;
        if (d > 6 && (x * f.x + (y + 1) * f.y + z * f.z) / d < ancho - 2.4 / d) continue; // detrás de la cámara
        const t = this.tandas[g.tipo]; if (t.n >= MAX) continue; const a = t.a; let i = t.n++ * 12;
        a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = g.giro; a[i++] = g.inc; a[i++] = pres; a[i++] = g.sol; a[i++] = 0; a[i++] = g.c; a[i++] = g.c; a[i++] = g.largo; a[i] = g.alto;
        if (d < 110 && S.n < MAX) { let j = S.n++ * 10; const s = S.a; s[j++] = x; s[j++] = y; s[j++] = z; s[j++] = g.giro; s[j++] = TIPOS[g.tipo].l * g.largo - 0.1; s[j++] = 0.82; s[j++] = 1.46 * g.alto; s[j++] = pres * Math.min(1, (110 - d) / 30); s[j++] = g.sol; s[j] = Math.tan(g.inc); }
      }
    }
    for (const t of this.tandas) t.cierra(); S.cierra();
  }
  // Chocan como los demás autos.
  choca(x, z, y, r) {
    for (let j = Math.floor((z - 4) / LADO); j <= Math.floor((z + 4) / LADO); j++) for (let i = Math.floor((x - 4) / LADO); i <= Math.floor((x + 4) / LADO); i++) {
      const c = this.cuadros.get(i * 65536 + j); if (!c || !c.autos) continue;
      for (const g of c.autos) {
        const dx = x - g.x, dz = z - g.z; if (dx > 4 || dx < -4 || dz > 4 || dz < -4 || y > g.y + 1.46 * g.alto - 0.1 || y < g.y - 1.5) continue;
        let a = dx * g.fx + dz * g.fz, l = dx * g.fz - dz * g.fx; const A = TIPOS[g.tipo].l * g.largo + r, B = 0.88 + r; if (Math.abs(a) >= A || Math.abs(l) >= B) continue;
        if (A - Math.abs(a) < B - Math.abs(l)) a = Math.sign(a || 1) * A; else l = Math.sign(l || 1) * B; x = g.x + a * g.fx + l * g.fz; z = g.z + a * g.fz - l * g.fx;
      }
    }
    return [x, z];
  }
}
