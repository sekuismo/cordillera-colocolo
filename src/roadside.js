// Lo que acompaña a un camino de verdad y no viene en ningún dato: las defensas camineras donde el borde cae al
// barranco, y los postes con su tendido en las calles de los pueblos y la ciudad. Todo sale de los mismos trazados
// de OSM que pintan los caminos (overlay.js) más el relieve: se recorre cada tramo y se decide con la altura del
// terreno. Se arma por celdas de 2 km cerca de la cámara, de a poco (un par de milisegundos por cuadro), y se suelta
// al alejarse.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { CELL } from './overlay.js';
import { Postes } from './postes.js';
import { barreras } from './barreras.js';
import { cargaPaso, enPaso } from './paso.js';
import { turno } from './turno.js';

const BUILD = 1500, DROP = 3200, STEP = 4; // m: distancia para armar y para soltar; largo de una defensa

const CAIDA = 2.4;                 // m: caída al costado del camino desde la que lleva defensa
const GRANDE = 4;                  // m: caída natural grande junto a la berma: ahí el camino conserva la defensa aunque ya no vaya levantado
const MIRAR = [6.5, 12, 18, 24, 30]; // m desde la berma hacia afuera: hasta dónde se busca la caída natural o el cauce

// ¿Tenía defensa este borde cuando el camino iba recto entre vértices, y el relieve sin tallar cae mucho hacia ese costado?
function conservaDefensa(hf, ex, ez, ox, oz, ux, uz) {
  const c = hf.carve, h = hf.base(ex, ez) - GRANDE;
  if (!c || !c.conRecta || !MIRAR.some((d) => hf.base(ex + ux * d, ez + uz * d) <= h)) return false;
  return c.conRecta(() => hf.height(ex, ez, true) - hf.height(ox, oz, true)) >= CAIDA;
}

// En ciudad, el tallado inventa caídas (terraplenes, emparejado de calles): la defensa va solo si el relieve sin tallar
// cae hacia ese costado, o si hacia ese costado hay un cauce (que el relieve de 34 m por muestra no ve).
function caidaReal(hf, x, z, ux, uz) {
  const h = hf.base(x, z) - CAIDA;
  for (const d of MIRAR) if (hf.base(x + ux * d, z + uz * d) <= h) return true;
  const c = hf.carve;
  if (!c) return false;
  for (const d of [0, ...MIRAR]) {
    const px = x + ux * d, pz = z + uz * d, i = Math.floor(px / 128), j = Math.floor(pz / 128); // 128 m: los bloques de carve.js
    if (i < 0 || j < 0 || i >= c.nx || j >= c.nz) continue;
    for (let k = c.off[j * c.nx + i], fin = c.off[j * c.nx + i + 1]; k < fin; k++) {
      const s = c.ids[k]; if (c.segK[s] < 4 || !c.segPlat[s]) continue; // 4: río; 5 en adelante: canales
      const v = c.segV[s], ax = c.P[v * 2], az = c.P[v * 2 + 1], ex = c.P[v * 2 + 2] - ax, ez = c.P[v * 2 + 3] - az;
      const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1e-9)));
      if (Math.hypot(px - ax - ex * t, pz - az - ez * t) < c.segPlat[s] + 3) return true;
    }
  }
  return false;
}

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
varying vec3 vRel, vN, vCol;
varying vec2 vXZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vCol = color; vXZ = wp.xz;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol;
varying vec2 vXZ;
void main() {
  HONDURA
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel), dist = length(vRel);
  vec3 N = normalize(vN);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.55) * (0.6 + 0.4 * N.y)); // ambiente menos azul, como en las casas
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Las seis caras de una caja: cuatro esquinas (en signos) y la normal. Se dibuja por los dos lados, así el orden no importa.
const FACES = [
  [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], [1, 0, 0]], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, 0, 0]],
  [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [0, 0, -1]],
], TRI = [0, 1, 2, 0, 2, 3];
export const SOLID_VERT = VERT, SOLID_FRAG = FRAG; // el mismo material sirve para otras mallas sólidas de color por vértice
const STEEL = [0.40, 0.41, 0.42];

export class Roadside {
  // cls(x, z): clase de cobertura de suelo (5 = ciudad). overlay: de ahí salen los tramos de camino por celda.
  constructor({ hf, env, overlay, shadowTex, manifest, cls }) {
    this.hf = hf; this.cls = cls; this.group = new THREE.Group(); this.cells = new Map(); this.job = null;
    this.src = new Map(); for (const c of overlay.cells) this.src.set(Math.round(c.x0 / CELL) + ',' + Math.round(c.z0 / CELL), c);
    const u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
    this.mat = new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.postes = new Postes(this); this._v = 0;
    this.stats = { rails: 0, poles: 0 };
    this.zonas = new Set((manifest.zones && manifest.zones.bin) || []);
  }
  update(camera) {
    if (this.veredas) { this.veredas.guarda = this.guarda; this.veredas.update(camera); }
    barreras(this, camera);
    const cx = camera.position.x, cz = camera.position.z;
    this.postes.mira(camera);
    if (!this.postes.listo) return; // primero hay que saber dónde van las autopistas
    if (!this.conPaso) { this.pidePaso ||= cargaPaso().then(() => { this.conPaso = true; }); return; } // y las vías interiores
    // sigue con la celda que se está armando, con lo que dejaron las veredas y defensas de este cuadro
    const ms = this.cerrando || this.job ? turno.pide('postes', 2.2) : 0;
    if (this.cerrando) { const fin = performance.now() + ms; let r; do r = this.cerrando.next(); while (!r.done && performance.now() < fin); if (r.done) this.cerrando = null; return; }
    if (this.job) { if (this._work(this.job, ms)) { this.cerrando = this._finish(this.job); this.job = null; } return; }
    if (!this.guarda) for (const [key, c] of this.cells) { // guarda: la introducción vuelve a los mismos lugares (intro.js)
      if (Math.max(c.x0 - cx, cx - c.x0 - CELL, c.z0 - cz, cz - c.z0 - CELL) > DROP) { for (const o of c.objects) { this.group.remove(o); o.geometry.dispose(); } this.cells.delete(key); }
    }
    const R = this.guarda ? 600 : BUILD, i0 = Math.floor((cx - R) / CELL), i1 = Math.floor((cx + R) / CELL), j0 = Math.floor((cz - R) / CELL), j1 = Math.floor((cz + R) / CELL); // en la introducción, solo lo que alcanza a verse
    // Ordenar las celdas para ver cuál falta, solo al avanzar o cada diez cuadros.
    if (++this._v < 10 && Math.abs(cx - this._x) + Math.abs(cz - this._z) < 2) return;
    this._v = 0; this._x = cx; this._z = cz;
    const orden = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) orden.push([Math.hypot((i + 0.5) * CELL - cx, (j + 0.5) * CELL - cz), i, j]);
    for (const [, i, j] of orden.sort((a, b) => a[0] - b[0])) { // primero la celda donde está el jugador
      const key = i + ',' + j, antes = this.cells.get(key);
      if (antes && !this._rehacer(antes)) continue;
      const src = this.src.get(key);
      if (!src) { this.cells.set(key, { x0: i * CELL, z0: j * CELL, objects: [] }); continue; }
      const g = src.mesh.geometry;
      this.job = { key, x0: i * CELL, z0: j * CELL, seg: g.attributes.iSeg.array, wc: g.attributes.iWC.array, pis: g.attributes.iPis.array, n: g.instanceCount, i: 0, pos: [], nrm: [], col: [], rails: 0, poles: 0, casas: !this._faltanCasas(i * CELL, j * CELL), sinVeredas: this._faltanVeredas(i * CELL, j * CELL)[0] };
      this._v = 10; return;
    }
  }
  // Caja orientada (centro, tamaño, giro en Y) sin índices: 36 vértices. Relativa a la esquina de la celda.
  _box(J, cx, cy, cz, sx, sy, sz, yaw, c) {
    const co = Math.cos(yaw), si = Math.sin(yaw), hx = sx / 2, hy = sy / 2, hz = sz / 2;
    for (const f of FACES) {
      const n = f[4];
      for (const k of TRI) {
        const lx = f[k][0] * hx, ly = f[k][1] * hy, lz = f[k][2] * hz;
        J.pos.push(cx + co * lx + si * lz, cy + ly, cz - si * lx + co * lz);
        J.nrm.push(co * n[0] + si * n[2], n[1], -si * n[0] + co * n[2]); J.col.push(c[0], c[1], c[2]);
      }
    }
  }
  _work(J, ms) {
    const t0 = performance.now(), hf = this.hf;
    if (J.i === 0 && J.casas && J.galpones !== true) {
      J.galpones ||= this._galpones(J.x0, J.z0);
      while (!J.galpones.next().done) if (performance.now() - t0 > ms) return false;
      J.galpones = true;
    }
    while (J.i < J.n) {
      const i = J.i++, hw = J.wc[i * 2], ch = J.wc[i * 2 + 1];
      if (ch > 0.9 || hw < 1.5 || (hw < 1.8 && Math.floor(J.pis[i] / 256) % 2 === 1)) continue; // solo calzadas (no huellas, ríos ni senderos); los pasajes, sin defensas
      const x0 = J.seg[i * 4], z0 = J.seg[i * 4 + 1], dx = J.seg[i * 4 + 2] - x0, dz = J.seg[i * 4 + 3] - z0, len = Math.hypot(dx, dz);
      if (len < 2) continue;
      if (this.hf.urban && this.hf.urban.dentro(x0 + dx / 2, z0 + dz / 2)) continue; // en el centro no hay postes ni defensas
      const tx = dx / len, tz = dz / len, nx = -tz, nz = tx, yaw = Math.atan2(-tz, tx);
      const f = J.pis[i], teniaBorde = Math.floor(f / 256) % 2 === 1, sinDefensas = Math.floor(f / 1024) % 2 === 1;
      // --- postes con luminaria y cables en las calles y avenidas de la ciudad (postes.js); no en autopistas. Sin las casas
      // cargadas no se sabe dónde caben: esa celda se rehace, con sus postes, cuando llegan.
      // (+4096, calle de ciudad, también lleva; solo las calzadas agregadas, +2048, quedan sin postes)
      if (J.d === undefined && Math.floor(f / 2048) % 2 === 0 && hw <= 12 && (this.cls(x0 + dx / 2, z0 + dz / 2) === 5 || this._campo(J, x0 + dx / 2, z0 + dz / 2, hw)) && !this.postes.autopista(x0 + dx / 2, z0 + dz / 2, tx, tz)) {
        if (!J.casas) J.pendiente = true; else if (!this.postes.tramo(J, x0, z0, dx, dz, len, hw, t0 + ms)) { J.i--; return false; }
      }
      if (teniaBorde || (hw >= 3.2 && !sinDefensas)) {
        // --- defensas camineras: donde, al lado de la berma, el terreno cae más de un par de metros
        for (let d = J.d ?? STEP / 2; d < len; d += STEP) {
          if (d !== J.d && performance.now() - t0 > ms) { J.d = d; J.i--; return false; } // los tramos largos, por partes
          for (const s of [-1, 1]) {
          const px = x0 + tx * d, pz = z0 + tz * d, ex = px + nx * s * (hw + 1.0), ez = pz + nz * s * (hw + 1.0);
          const ox = px + nx * s * (hw + 7.5), oz = pz + nz * s * (hw + 7.5), he = hf.height(ex, ez, true), drop = he - hf.height(ox, oz, true);
          if ((drop < CAIDA && !conservaDefensa(hf, ex, ez, ox, oz, nx * s, nz * s)) || (this.ciudad !== undefined && this.ciudad(ex, ez) && !caidaReal(hf, ex, ez, nx * s, nz * s))) continue;
          this._box(J, ex - J.x0, he + 0.62, ez - J.z0, STEP + 0.05, 0.3, 0.07, yaw, STEEL);   // la doble onda, simplificada a una viga
          this._box(J, ex - J.x0, he + 0.32, ez - J.z0, 0.1, 0.72, 0.12, yaw, STEEL);          // su poste
          J.rails++;
          }
        }
      }
      J.d = undefined;
      if (performance.now() - t0 > ms) return false;
    }
    return true;
  }
  // Calle de campo que también lleva tendido (supuesto): calzada de 6 m o más con alguna casa a menos de 80 m.
  _campo(J, x, z, hw) {
    const P = this.props; if (hw < 3 || !P || !P.buildingNear) return false;
    if (!J.casas) { J.pendiente = true; return false; }
    return !!P.buildingNear(x, z, 80, 120);
  }
  // Con qué comprobar el sitio de un poste: las calzadas (streets), las casas (props) y los edificios altos (skyline).
  calles(streets, props, skyline) {
    // ciudad grande (no pueblo): ahí la caída de una defensa tiene que ser natural o un cauce
    if (props && props._urbanAt) this.ciudad = (x, z) => props._urbanAt(x, z, true) > 0;
    this.idx = streets; this.props = props; this.torres = new Map(); this.galpones = new Map();
    for (const [x, z, L, W, a] of skyline || []) this._anota(this.torres, x, z, L, W, -a / 1000);
  }
  _anota(mapa, x, z, L, W, rot) {
    const t = [x, z, L / 2, W / 2, Math.cos(rot), Math.sin(rot)], r = Math.hypot(L, W) / 2 + 1;
    for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) {
      const k = i * 65536 + j, l = mapa.get(k); if (l) l.push(t); else mapa.set(k, [t]);
    }
  }
  // Los galpones de la celda (hay de más de 300 m), una sola vez: buscarlos alrededor de cada poste era lo más caro. Mismo formato que buildingNear (props.js).
  *_galpones(x0, z0) { // generador: con muchas casas pasaba de 10 ms
    this.galpones.clear(); const p = this.props; if (!p || !p.real) return;
    const C = p.types[5].cell, m = p.real[5];
    for (let i = Math.floor((x0 - 450) / C); i <= (x0 + CELL + 450) / C; i++) for (let j = Math.floor((z0 - 450) / C); j <= (z0 + CELL + 450) / C; j++) {
      if (!(j & 15)) yield;
      const l = m.get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) { const q = -l[k + 3], a = Math.floor(q / 1000), L = a * 0.1, W = (q - a * 1000) * 0.1; if (L * L + W * W > 3200) this._anota(this.galpones, l[k], l[k + 1], L, W, l[k + 2] % (2 * Math.PI)); }
    }
  }
  _libre(x, z) {
    if (!this.idx) return true;
    if (enPaso(x, z)) return false; // ni un poste en medio de una entrada (paso.js)
    if (this.tapa && this.tapa(x, z, 10)) return false; // ni uno que atraviese un paso sobre nivel
    if (this.idx.pisa(x, z, 0.25) || this.props.buildingNear(x, z, 0.35, 30)) return false;
    for (const mapa of [this.torres, this.galpones]) for (const [tx, tz, hl, hw, co, si] of mapa.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) || []) {
      const ox = x - tx, oz = z - tz;
      if (Math.abs(co * ox - si * oz) < hl + 0.35 && Math.abs(si * ox + co * oz) < hw + 0.35) return false;
    }
    return true;
  }
  // Zonas con casas cerca de la celda (sus tramos pueden asomarse 200 m) que todavía no se procesan.
  _faltanCasas(x0, z0) {
    const p = this.props; if (!p || !p.zoneCells) return false;
    const S = p.zoneSize;
    for (let i = Math.floor((x0 - 250) / S); i <= Math.floor((x0 + CELL + 250) / S); i++)
      for (let j = Math.floor((z0 - 250) / S); j <= Math.floor((z0 + CELL + 250) / S); j++) if (this.zonas.has(i + '_' + j) && !p.zoneCells.has(i + '_' + j)) return true;
    return false;
  }
  // Zonas con veredas que tocan la celda: [las que no han llegado, las que ya vienen]. Las lejanas ni siquiera se piden: no se las espera.
  _faltanVeredas(x0, z0) { return this.veredas ? this.veredas.cuantas(x0 - 250, z0 - 250, CELL + 500) : [0, 0]; }
  // Una celda se arma de nuevo cuando llegaron las casas o las veredas que le faltaban (sus postes dependen de ellas).
  _rehacer(c) {
    if (!c.espera || this._faltanCasas(c.x0, c.z0)) return false;
    const [faltan, vienen] = this._faltanVeredas(c.x0, c.z0); return !vienen && (!c.casas || faltan < c.sinVeredas);
  }
  *_finish(J) { // generador: las mallas se arman de a poco y entran todas juntas, en el mismo cambio en que salen las viejas
    const c = { x0: J.x0, z0: J.z0, objects: [], rails: J.rails, poles: J.poles, casas: J.casas, sinVeredas: J.sinVeredas, espera: (!J.casas || J.sinVeredas > 0) && (J.poles > 0 || !!J.pendiente) };
    const place = (o) => { o.position.set(J.x0, 0, J.z0); o.updateMatrixWorld(); o.matrixAutoUpdate = false; c.objects.push(o); };
    if (J.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(J.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(J.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(J.col, 3));
      place(new THREE.Mesh(g, this.mat));
      yield;
    }
    c.postes = yield* this.postes.termina(J, place);
    const viejo = this.cells.get(J.key); // una celda rehecha con las casas ya cargadas reemplaza a la anterior
    if (viejo) { for (const o of viejo.objects) { this.group.remove(o); o.geometry.dispose(); } this.stats.rails -= viejo.rails; this.stats.poles -= viejo.poles; }
    for (const o of c.objects) this.group.add(o);
    this.cells.set(J.key, c); this.stats.rails += J.rails; this.stats.poles += J.poles;
  }
}
