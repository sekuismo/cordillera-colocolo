// La vista desde los cerros (?miradores=0 la apaga): prende la ciudad de lejos y el relieve del sombreador del suelo
// (uMirador) y la capa de esmog (uSmog), dibuja las sombras largas de las torres y pone baranda, banca y atril en los
// miradores que trae OpenStreetMap (data/miradores.json, tools/miradores/genera.mjs). A lo más 2 órdenes de dibujo.
// A pie en la ciudad todo vale 0: se activa según cuánto está la cámara sobre el terreno que la rodea.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';
import { turno } from './turno.js';
import { piezas } from './miradores_formas.js';

const CENTRO = [13900, 44400]; // centro de Santiago (m): la capa de esmog es de su cuenca
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PISOS = 7;               // desde cuántos pisos un edificio tira sombra visible de lejos
const VE = 1500, REHACE = 250; // m: miradores que se arman alrededor de la cámara

// 0 en la calle, 1 en la cumbre de un cerro o volando: cuánto está la cámara sobre la mediana de 8 puntos a 1,5 km. En una
// calle en pendiente pareja la mediana queda a la altura del que mira; con el promedio, un cerro vecino apagaba el Cerro Blanco.
export function activa(hf, x, y, z, a = new Float64Array(8)) {
  for (let k = 0; k < 8; k++) a[k] = hf.base(x + Math.cos(k * 0.785398) * 1500, z + Math.sin(k * 0.785398) * 1500);
  a.sort();
  return suave(22, 45, y - (a[3] + a[4]) / 2);
}

// Densidad (1/m), borde (m s. n. m.) y tono de mañana de la capa según época, hora y cuánto hace que llovió (limpio 0..1).
export function esmog(year, winter, hour, limpio) {
  const manana = suave(5, 7, hour) * (1 - suave(10, 13, hour)), primavera = suave(0.66, 0.72, year) * (1 - suave(0.84, 0.92, year));
  const densidad = (2.3e-5 + 6.8e-5 * winter) * (0.85 + 0.5 * manana) * (1 - 0.35 * primavera) * (1 - 0.95 * limpio);
  return [densidad, 1150 - 200 * winter - 60 * manana, manana];
}

const SOMBRA_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 aBase; // x, y del pie, z, alto
attribute vec4 aPlanta; // medio largo, medio ancho, coseno, seno
attribute vec2 aPend; // cuánto sube el suelo por metro hacia x y hacia z
uniform vec3 uSunDir;
varying vec3 vRel;
void main() {
  // La sombra de una caja sobre el suelo es un hexágono: la planta y la planta corrida contra el sol.
  vec2 sol = uSunDir.xz / max(length(uSunDir.xz), 1e-4);
  vec2 d = -sol * min(aBase.w * length(uSunDir.xz) / max(uSunDir.y, 0.05), 260.0);
  vec2 u = aPlanta.zw, v = vec2(-u.y, u.x);
  vec2 s = vec2(dot(d, u) < 0.0 ? -1.0 : 1.0, dot(d, v) < 0.0 ? -1.0 : 1.0);
  int k = int(position.x);
  vec2 c = k == 0 ? vec2(-s.x, -s.y) : k == 1 || k == 2 ? vec2(s.x, -s.y) : k == 3 ? s : vec2(-s.x, s.y);
  vec2 o = u * c.x * aPlanta.x + v * c.y * aPlanta.y + (k >= 2 && k <= 4 ? d : vec2(0.0));
  vec3 w = vec3(aBase.x + o.x, aBase.y + dot(o, aPend), aBase.z + o.y);
  w.y += 1.0 + 0.0012 * distance(w.xz, cameraPosition.xz); // de lejos la malla del suelo es más gruesa
  vRel = w - cameraPosition;
  gl_Position = logDepth(projectionMatrix * viewMatrix * vec4(w, 1.0));
}`;
const SOMBRA_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uMirador;
varying vec3 vRel;
void main() {
  float d = length(vRel), a = 0.42 * uMirador * smoothstep(450.0, 900.0, d) * smoothstep(0.04, 0.16, uSunDir.y) * (1.0 - 0.85 * uStorm);
  a *= airTransmit(cameraPosition.y, vRel, d).g * exp(-uSmog.x * smogPaso(cameraPosition.y, vRel.y, d)); // en la bruma se pierde
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.012, 0.018, 0.032, a);
}`;

export class Miradores {
  constructor({ hf, env, shadowTex, manifest, skyline, extra = [] }) {
    Object.assign(this, { hf, env });
    this.group = new THREE.Group(); this.limpio = 0; this._anillo = new Float64Array(8); this._t = 0; this._rel = 0; this.lista = []; this.stats = { torres: 0, miradores: 0 };
    const u = env.uniforms;
    // --- sombras de las torres: una sola malla instanciada que se llena de a poco
    const torres = [...(skyline || []).filter((t) => t[5] >= PISOS), ...extra];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0, 5, 0, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
    const n = torres.length, base = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), planta = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), pend = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute('aBase', base); g.setAttribute('aPlanta', planta); g.setAttribute('aPend', pend); g.instanceCount = 0;
    this.sombras = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SOMBRA_VERT, fragmentShader: SOMBRA_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.sombras.frustumCulled = false; this.sombras.renderOrder = 61; this.sombras.visible = false; this.group.add(this.sombras);
    this.pend = { torres, k: 0, base, planta, pend };
    // --- miradores del mapa
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...u, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } }, vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide });
    this.malla = null; this.obra = null; this.centro = [1e9, 1e9];
    fetch(new URL('../data/miradores.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) this.lista = d.m; }).catch((e) => console.warn('[miradores]', e));
  }
  _torres(fin) {
    const p = this.pend, hf = this.hf;
    while (p.k < p.torres.length) {
      const [x, z, L, W, a, pisos] = p.torres[p.k], k = p.k++, co = Math.cos(a / 1000), si = Math.sin(a / 1000);
      p.base.array.set([x, hf.base(x, z), z, pisos * 3.1 + 1.5], k * 4);
      p.planta.array.set([L / 2, W / 2, co, si], k * 4);
      p.pend.array.set([(hf.base(x + 40, z) - hf.base(x - 40, z)) / 80, (hf.base(x, z + 40) - hf.base(x, z - 40)) / 80], k * 2);
      if ((k & 7) === 7 && performance.now() > fin) break;
    }
    if (p.k >= p.torres.length) { for (const a of [p.base, p.planta, p.pend]) a.needsUpdate = true; this.sombras.geometry.instanceCount = p.k; this.stats.torres = p.k; this.pend = null; }
  }
  // Cambian los miradores de alrededor: la malla nueva se arma de a uno por vez (hasta `fin`) y reemplaza entera a la anterior.
  _miradores(x, z) {
    this.centro = [x, z];
    const cerca = this.lista.filter((m) => Math.hypot(m[0] - x, m[1] - z) < VE);
    const clave = cerca.map((m) => m[0]).join();
    if (clave === this.clave) return;
    this.clave = clave; this.stats.miradores = cerca.length;
    this.obra = { x, z, cerca, i: 0, pos: [], nrm: [], col: [] };
  }
  _arma(fin) {
    const o = this.obra, y = (px, pz) => this.hf.height(px, pz, true);
    while (o.i < o.cerca.length) { piezas(o.cerca[o.i++], y, o.x, o.z, o.pos, o.nrm, o.col); if (performance.now() > fin) return; }
    this.obra = null;
    if (this.malla) { this.group.remove(this.malla); this.malla.geometry.dispose(); this.malla = null; }
    if (!o.cerca.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
    g.computeBoundingSphere();
    const mesh = (this.malla = new THREE.Mesh(g, this.mat)); mesh.position.set(o.x, 0, o.z); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false; this.group.add(mesh);
  }
  update(camera, dt) {
    const { x, y, z } = camera.position, env = this.env, u = env.uniforms;
    if (this.pend) this._torres(performance.now() + turno.pide('miradores', 1.2, 0.5));
    if (Math.abs(x - this.centro[0]) + Math.abs(z - this.centro[1]) > REHACE && this.lista.length) this._miradores(Math.round(x), Math.round(z));
    if (this.obra) this._arma(performance.now() + turno.pide('miradoresMalla', 1, 0.5));
    // Lluvia reciente: la capa queda barrida y vuelve en un par de minutos de juego.
    this.limpio = Math.max(Math.min(1, env.storm * 1.6), this.limpio * Math.exp(-dt / 70));
    if ((this._t -= dt) <= 0 || Math.abs(y - this._y) > 20) {
      this._t = 0.25; this._y = y;
      this._rel = activa(this.hf, x, y, z, this._anillo);
    }
    const rel = this._rel, cuenca = 1 - suave(30000, 50000, Math.hypot(x - CENTRO[0], z - CENTRO[1]));
    const [densidad, borde, manana] = esmog(env.year, env.winter, env.hour, this.limpio);
    u.uMirador.value = rel;
    u.uSmog.value.set(densidad * rel * cuenca, borde, manana, 0);
    this.sombras.visible = rel > 0 && !this.pend;
  }
}
