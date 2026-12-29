// Estacionamientos, patios de micros, automotoras, paraderos de taxi y demás (data/estacionamientos/, por zona;
// tools/estacionamientos/generar.mjs; contornos y nombres de OpenStreetMap, ODbL). Los puestos vienen ya elegidos; aquí se
// llenan según la hora y se pinta el suelo. ?estac=0 lo apaga.
// Los autos van en la flota de siempre (autos2.js), sin mallas nuevas, y todo lo demás en una sola malla: una orden de dibujo.
// Se arma por cuadros de 64 m, de a pocos milisegundos, y la ocupación de un cuadro solo cambia cuando no se está mirando.
import * as THREE from 'three';
import * as F from './estacionamientos_datos.js';
import { Trozos } from './canchas.js';
import { escribe } from './servicentros.js';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { FICHA, elige, eligeMicro, pinta } from './autos2.js';
import { color } from './vida.js';

const CELDA = 64, PLAZO = 1.7, BORDE = 40, LEJOS_ORIGEN = 1500, MAX_FILA = 16;
// [alta, liviana]: radio de autos, de suelo, vehículos a la vez, de ellos con el modelo completo, y vértices del suelo
const R_AUTOS = [250, 120], R_SUELO = [260, 140], MAX_AUTOS = [900, 280], MAX_CERCA = [250, 36], VERTICES = [240000, 100000];

const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Qué parte de los puestos está ocupada (SUPUESTO). s: la suerte de cada recinto.
export function ocupacion(k, h, s) {
  const en = (a, b) => h >= a && h < b;
  switch (k) {
    case F.COMERCIO: return en(11, 21) ? 0.6 + 0.25 * s : en(9, 11) || en(21, 22) ? 0.3 : 0.05;
    case F.RESIDENCIAL: return en(9, 18) ? 0.3 : en(22, 24) || en(0, 7) ? 0.85 : 0.55;
    case F.OFICINA: return en(9, 18) ? 0.65 + 0.2 * s : en(8, 9) || en(18, 20) ? 0.35 : 0.06;
    case F.OTRO: return en(10, 20) ? 0.3 + 0.3 * s : en(8, 10) || en(20, 22) ? 0.25 : 0.12;
    case F.AUTOMOTORA: return 0.95;
    case F.MICRO: return en(23, 24) || en(0, 5) ? 0.9 : en(5, 7) || en(21, 23) ? 0.6 : en(10, 16) ? 0.22 : 0.35;
    case F.CAMION: return en(8, 19) ? 0.65 : 0.35;
    case F.TAXI: return en(7, 22) ? 0.85 : 0.3;
    case F.CHATARRA: return 0.85;
    case F.REVISION: return en(9, 18) ? 0.7 : 0;
    default: return en(9, 19) ? 0.7 : 0.3;
  }
}

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 tinte; // rgb: color (raíz); a: 0 suelo pintado, 1 cosa parada, 2 cosa que alumbra
attribute vec2 campo, dato; // suelo: (a lo largo de la fila, desde la orilla del pasillo) y (ancho del puesto, marcas)
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vCampo; flat varying vec2 vDato; varying float vTipo, vZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vTipo = tinte.a * 255.0; vN = normal; vCampo = campo; vDato = dato;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = logDepth(c);
  // lo pintado gana la profundidad por unos centímetros (más de lejos): así no parpadea contra el terreno
  vZ = 1.0 + (tinte.a < 0.5 / 255.0 ? c.w - (0.13 + 0.006 * c.w) : c.w);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow; uniform float uLogF;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vCampo; flat varying vec2 vDato; varying float vTipo, vZ;
float ruidoE(vec2 p) {
  p = mod(p, 289.0);
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(dot(i, vec2(1.0, 57.0))) + vec4(0.0, 1.0, 57.0, 58.0); h = fract(h * 0.1031); h *= h + 33.33; h = fract(h * (h + h));
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
void main() {
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5; // por punto: con triángulos grandes a ras de suelo la de cada vértice no sirve
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel), dist = length(vRel);
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 alb = vCol;
  if (vTipo < 0.5) {
    // suelo: asfalto u hormigón con grano, parches, manchas de aceite y líneas gastadas
    float m = vDato.y, W = vDato.x, u = vCampo.x, v = vCampo.y, px = max(0.002, max(fwidth(u), fwidth(v)));
    float lineas = step(0.5, mod(m, 2.0)), amarillo = step(0.5, mod(floor(m / 2.0), 2.0)), azul = step(0.5, mod(floor(m / 4.0), 2.0)), horm = step(0.5, mod(floor(m / 8.0), 2.0));
    float L = floor(m / 16.0) * 0.1; // largo del puesto
    float fino = 1.0 - smoothstep(0.05, 0.22, px);
    alb = mix(vec3(0.078, 0.078, 0.082), vec3(0.205, 0.197, 0.178), horm);
    alb *= 1.0 + 0.35 * (ruidoE(vXZ * 0.21) - 0.5) + 0.22 * (ruidoE(vXZ * 0.9) - 0.5) + 0.5 * (ruidoE(vXZ * 14.0) - 0.5) * fino;
    if (horm > 0.5) { vec2 j = abs(fract(vXZ / 4.0) - 0.5) * 4.0; alb *= 1.0 - 0.3 * step(1.98, max(j.x, j.y)) * fino; } // juntas de las losas
    float i = floor(u / W), du = u - (i + 0.5) * W; // puesto y metros desde su eje
    vec2 q = vec2(du, v - L * 0.62) + (vec2(ruidoE(vXZ * 2.3), ruidoE(vXZ * 2.9 + 7.0)) - 0.5) * 0.45;
    float hay = fract(sin(i * 12.9898 + floor(vXZ.x * 0.05) * 7.1 + floor(vXZ.y * 0.05) * 3.3) * 437.5);
    alb *= 1.0 - 0.55 * smoothstep(0.55, 0.05, length(q * vec2(1.7, 0.9))) * step(0.3, hay) * step(0.0, v) * lineas;
    if (azul > 0.5 && v > 0.12 && v < L - 0.05) {
      alb = mix(alb, vec3(0.012, 0.075, 0.30), 0.85);
      vec2 s = vec2(du, v - L * 0.5); // cuadro blanco con un monito en silla simplificado
      float a = step(max(abs(s.x), abs(s.y)), 0.62), rueda = 1.0 - smoothstep(0.06, 0.06 + px, abs(length(s - vec2(-0.05, -0.12)) - 0.3)), tronco = step(abs(s.x + 0.05), 0.07) * step(-0.1, s.y) * step(s.y, 0.35), cabeza = step(length(s - vec2(-0.05, 0.48)), 0.11), pierna = step(abs(s.y + 0.1), 0.06) * step(-0.05, s.x) * step(s.x, 0.38);
      alb = mix(alb, vec3(0.55), a * max(max(rueda, tronco), max(cabeza, pierna)));
    }
    if (lineas > 0.5 && v > -0.02) {
      float d = min(abs(du - W * 0.5), abs(du + W * 0.5));
      float raya = clamp((0.06 - d) / px + 0.5, 0.0, 1.0) * step(v, L);
      raya = max(raya, clamp((0.06 - abs(v - L + 0.06)) / px + 0.5, 0.0, 1.0));
      raya *= min(1.0, 0.16 / px + 0.12);
      float gasto = 0.72 + 0.55 * (ruidoE(vXZ * 1.3) - 0.5) + 0.5 * (ruidoE(vXZ * 7.0) - 0.5) * fino;
      alb = mix(alb, mix(vec3(0.55, 0.55, 0.52), vec3(0.60, 0.40, 0.02), amarillo), raya * clamp(gasto, 0.15, 1.0));
    }
  } else alb *= 1.0 + 0.12 * (ruidoE(vXZ * 3.0 + vRel.y * 2.0) - 0.5);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  c += vec3(1.0, 0.70, 0.38) * alb * noche * 0.32; // el alumbrado del recinto
  if (vTipo > 1.5) c = mix(c, vCol * 1.8, noche);
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- cosas paradas ----------
// Un molde: [x, y, z, nx, ny, nz, r, g, b, tipo] por vértice, en coordenadas del mundo.
function tri(M, a, b, c, col, tipo = 1) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  for (const p of [a, b, c]) M.push(p[0], p[1], p[2], nx / l, ny / l, nz / l, col[0], col[1], col[2], tipo);
}
const quad = (M, a, b, c, d, col, tipo) => { tri(M, a, b, c, col, tipo); tri(M, a, c, d, col, tipo); };
// Caja de centro (x, z), eje (ax, az), medio largo u y medio fondo v, de y0 a y1. Sin la cara de abajo.
function caja(M, x, z, ax, az, u, v, y0, y1, col, tipo) {
  const P = (p, q, y) => [x + p * ax - q * az, y, z + p * az + q * ax];
  const E = [[-u, -v], [u, -v], [u, v], [-u, v]];
  for (let i = 0; i < 4; i++) { const [p, q] = E[i], [r, t] = E[(i + 1) % 4]; quad(M, P(p, q, y0), P(r, t, y0), P(r, t, y1), P(p, q, y1), col, tipo); }
  quad(M, P(-u, -v, y1), P(u, -v, y1), P(u, v, y1), P(-u, v, y1), col, tipo);
}
const HORMIGON = [0.36, 0.34, 0.30], FIERRO = [0.10, 0.11, 0.12], GALVA = [0.30, 0.32, 0.33], AMAR = [0.62, 0.42, 0.02], BLANCO = [0.74, 0.74, 0.72], AZUL = [0.006, 0.05, 0.30], NEGRO = [0.02, 0.02, 0.025];
const BANDERIN = [[0.6, 0.02, 0.02], [0.85, 0.6, 0.0], [0.0, 0.16, 0.55], [0.75, 0.75, 0.72], [0.0, 0.3, 0.1], [0.8, 0.2, 0.0]];
const LETRERO = [[0.6, 0.03, 0.02], [0.006, 0.05, 0.28], [0.015, 0.016, 0.02], [0.0, 0.14, 0.07]];

export class Estacionamientos {
  constructor({ hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; this.env = env; const q = liviano ? 1 : 0; this.q = q;
    this.radio = R_AUTOS[q]; this.rSuelo = R_SUELO[q];
    const uniforms = { ...env.uniforms, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    this.suelo = new Trozos(VERTICES[q], [['position', 3, Float32Array], ['normal', 3, Int8Array, true], ['tinte', 4, Uint8Array, true], ['campo', 2, Float32Array], ['dato', 2, Float32Array]], new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.group = new THREE.Group(); this.group.name = 'estacionamientos'; this.group.add(this.suelo.malla);
    this.celdas = new Map(); this.zonas = new Map(); this.index = null; this.visibles = []; this.obra = null;
    this.cx = this.cz = 1e9; this.ox = this.oz = 0; this.hora = null; this.cambio = false; this.mira = new THREE.Vector3(); this.ver = new THREE.Vector3();
    this.vida = null; this.omite = null; this.alLlegar = null; this.taxis = new Map(); this.alTaxi = null;
    this.stats = { autos: 0, cerca: 0, suelo: 0, peor: 0, ms: [] };
    this._lista = fetch(new URL('../data/estacionamientos/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (this.index = new Set(l)));
  }

  // ---------- datos ----------
  _pide(key) {
    let p = this.zonas.get(key); if (p) return p;
    p = this._lista.then(async (idx) => {
      if (!idx.has(key)) return;
      const r = await fetch(new URL(`../data/estacionamientos/${key}.bin`, import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const [i, j] = key.split('_').map(Number);
      this._guarda(F.leer(b, i, j));
      this.cambio = true;
      if (this.alLlegar) this.alLlegar(i * F.ZONA, j * F.ZONA, F.ZONA);
    }).catch((e) => { console.warn('[estacionamientos]', key, e); this.zonas.delete(key); });
    this.zonas.set(key, p); return p;
  }
  _celda(x, z) {
    const i = Math.floor(x / CELDA), j = Math.floor(z / CELDA), k = i * 65536 + j;
    let c = this.celdas.get(k);
    if (!c) this.celdas.set(k, (c = { i, j, x: (i + 0.5) * CELDA, z: (j + 0.5) * CELDA, filas: [], cosas: [], solidos: [], autos: null, os: 0, ns: 0, pintada: false, hora: 0, d: 0, t0: 0, listo: false }));
    return c;
  }
  _guarda({ filas, cosas }) {
    let taxis = false;
    for (const f of filas) {
      const W = F.ANCHO[f.k], rx = -f.az, rz = f.ax;
      for (let i = 0; i < f.n; i += MAX_FILA) { // las filas largas se parten, para que cada trozo quede cerca de su cuadro
        const n = Math.min(MAX_FILA, f.n - i), t = { x: f.x + rx * W * i, z: f.z + rz * W * i, ax: f.ax, az: f.az, n, k: f.k, b: f.b };
        this._celda(t.x + rx * W * (n - 1) / 2, t.z + rz * W * (n - 1) / 2).filas.push(t);
      }
      if (f.poste) { const x = f.x - rx * W, z = f.z - rz * W, c = this._celda(x, z); c.cosas.push(['poste', x, z, f.ax, f.az]); c.solidos.push([x, z, x, z, 0.22, 5]); }
      if (f.k === F.TAXI) { const k = Math.floor(f.x / 16) * 65536 + Math.floor(f.z / 16); let l = this.taxis.get(k); if (!l) this.taxis.set(k, (l = [])); l.push([f.x, f.z]); taxis = true; }
    }
    for (const [x, z, x1, z1] of cosas.rejas || []) { // cada reja, en paños de 3 m
      const L = Math.hypot(x1 - x, z1 - z), n = Math.max(1, Math.round(L / 3));
      for (let q = 0; q < n; q++) {
        const a = [x + (x1 - x) * q / n, z + (z1 - z) * q / n], b = [x + (x1 - x) * (q + 1) / n, z + (z1 - z) * (q + 1) / n], c = this._celda((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        c.cosas.push(['reja', ...a, ...b]); c.solidos.push([...a, ...b, 0.08, 2.1]);
      }
    }
    for (const [x, z, a] of cosas.casetas || []) { const c = this._celda(x, z), ax = Math.cos(a), az = Math.sin(a); c.cosas.push(['caseta', x, z, ax, az]); c.solidos.push([x - ax * 0.25, z - az * 0.25, x + ax * 0.25, z + az * 0.25, 1.2, 2.6]); }
    for (const [x0, z0, x1, z1] of cosas.banderas || []) { const c = this._celda((x0 + x1) / 2, (z0 + z1) / 2); c.cosas.push(['banderas', x0, z0, x1, z1]); c.solidos.push([x0, z0, x0, z0, 0.07, 4], [x1, z1, x1, z1, 0.07, 4]); }
    for (const [x, z, a, n] of cosas.letreros || []) { const c = this._celda(x, z); c.cosas.push(['letrero', x, z, a, n]); const tx = -Math.sin(a) * 1.7, tz = Math.cos(a) * 1.7; c.solidos.push([x + tx, z + tz, x + tx, z + tz, 0.1, 3], [x - tx, z - tz, x - tx, z - tz, 0.1, 3]); }
    for (const [x, z, a] of cosas.pes || []) { const c = this._celda(x, z); c.cosas.push(['e', x, z, a]); c.solidos.push([x, z, x, z, 0.08, 3]); }
    if (taxis && this.alTaxi) this.alTaxi();
  }
  // Ahí espera un taxi: los estacionados de la calle no se ponen encima.
  reservado(x, z) {
    const i = Math.floor(x / 16), j = Math.floor(z / 16);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const q of this.taxis.get(a * 65536 + b) || []) if (Math.hypot(q[0] - x, q[1] - z) < 5) return true;
    return false;
  }
  // ¿(x, z) cae en un puesto? Ahí no crecen matas ni piedras.
  ocupado(x, z) {
    const i = Math.floor(x / CELDA), j = Math.floor(z / CELDA);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const c = this.celdas.get(a * 65536 + b); if (!c) continue;
      for (const f of c.filas) {
        if (f.k === F.CHATARRA || f.k === F.TAXI) continue;
        const dx = x - f.x, dz = z - f.z, v = dx * f.ax + dz * f.az, u = dz * f.ax - dx * f.az, W = F.ANCHO[f.k], L = F.LARGO[f.k];
        if (u > -W / 2 - 0.3 && u < W * (f.n - 0.5) + 0.3 && v > -L / 2 - (f.b & F.PASILLO ? 3 : 0) && v < L / 2 + 0.3) return true;
      }
    }
    return false;
  }

  // ---------- autos de un cuadro ----------
  *_autos(c, hora) {
    const out = [], hf = this.hf;
    let hechos = 0;
    for (const f of c.filas) {
      const k = f.k, W = F.ANCHO[k], L = F.LARGO[k], rx = -f.az, rz = f.ax;
      const ocu = ocupacion(k, hora, azar(Math.floor(f.x / 96), Math.floor(f.z / 96), 7));
      for (let i = 0; i < f.n; i++) {
        const x0 = f.x + rx * W * i, z0 = f.z + rz * W * i;
        if (this.omite && this.omite(x0, z0)) continue;
        const azul = f.b & F.AZUL && k <= F.OTRO;
        if (azar(x0, z0) >= (azul ? ocu * 0.4 : ocu)) continue;
        const r1 = azar(x0, z0, 1), r2 = azar(x0, z0, 2), r3 = azar(x0, z0, 3);
        let mod, c0, c1, fx = f.ax, fz = f.az, largo = 1, alto = 0.97 + 0.06 * r3, lat = (r2 - 0.5) * 0.18, baja = 0;
        if (k === F.MICRO) {
          mod = eligeMicro(r1); if (FICHA[mod].l > 7) mod = eligeMicro(0.1);
          [c0, c1] = f.b & F.AZUL ? [color(['E8E8E4', 'D9DDE0', '24466E', 'E8E8E4'][Math.floor(azar(f.x, f.z, 5) * 4)]), color('E8E8E4')] : pinta(mod, r2, r3, color);
          if (r3 < 0.5) { fx = -fx; fz = -fz; }
        } else if (k === F.TAXI) { mod = FICHA.findIndex((q) => q.nombre === 'taxi'); [c0, c1] = pinta(mod, r1, r2, color); lat = 0; }
        else {
          mod = elige('quieto', r1);
          if (k === F.CAMION) mod = FICHA.findIndex((q) => q.nombre === 'camion');
          else if (FICHA[mod].nombre === 'camion') mod = elige('quieto', r1 * 0.5);
          [c0, c1] = pinta(mod, r2, r3, color);
          largo = Math.min(1, 2.42 / FICHA[mod].l);
          if (k <= F.OTRO) { if (r3 < 0.3) { fx = -fx; fz = -fz; } }
          else if (k === F.CAMION) { largo = 1; fx = -fx; fz = -fz; } // la cola contra el andén
          else if (k === F.AUTOMOTORA) { // en ángulo, mirando a la calle
            const g = 0.42, co = Math.cos(g), si = Math.sin(g); [fx, fz] = [fx * co - fz * si, fx * si + fz * co]; fx = -fx; fz = -fz; lat = 0; largo = Math.min(largo, 2.3 / FICHA[mod].l);
          } else if (k === F.CHATARRA) {
            largo = Math.min(1, 2.2 / FICHA[mod].l); c0 = c1 = color(['6E4A36', '8D8A80', '55636B', 'A79F8E', '7A3A22', '9A9DA0', '4D5A45', '5A3B2A'][Math.floor(r2 * 8)]);
            baja = 0.17; // sin ruedas, apoyado en el piso de la carrocería if (r3 < 0.5) { fx = -fx; fz = -fz; }
          }
        }
        const giro = Math.atan2(fx, fz) + (k === F.TAXI || k === F.AUTOMOTORA ? 0 : (azar(x0, z0, 4) - 0.5) * (k === F.CHATARRA ? 0.2 : 0.035));
        // corrido a lo largo, sin salirse del puesto
        const l = FICHA[mod].l * largo, juego = Math.max(0, L / 2 - 0.08 - l), du = k === F.TAXI || k === F.AUTOMOTORA ? 0 : (azar(x0, z0, 6) - 0.5) * juego * 2;
        const x = x0 + f.ax * du + rx * lat, z = z0 + f.az * du + rz * lat;
        const ux = Math.sin(giro), uz = Math.cos(giro), y = hf.height(x, z, true), dy = hf.height(x + ux, z + uz, true) - hf.height(x - ux, z - uz, true);
        const sol = this.vida ? this.vida.autos.sol(x, y + 1.2, z) : 1, inc = Math.atan2(dy, 2);
        out.push({ x, z, y: y - baja, fx: ux, fz: uz, giro, inc, mod, largo, alto, c0, c1, sol, sombra: true, ruedas: k !== F.CHATARRA, taxi: k === F.TAXI });
        if (k === F.CHATARRA && azar(x0, z0, 8) < 0.35) { // otro encima
          const h = FICHA[mod].h * alto - 0.24, g2 = giro + (r2 - 0.5) * 0.3, m2 = elige('quieto', r3 * 0.9), cl = Math.min(1, 2.0 / FICHA[m2].l), col = color(['6E4A36', '8D8A80', '55636B', '7A3A22', '9A9DA0'][Math.floor(r1 * 5)]);
          out.push({ x, z, y: y - baja + h, ruedas: false, fx: Math.sin(g2), fz: Math.cos(g2), giro: g2, inc, mod: m2, largo: cl, alto: 0.92, c0: col, c1: col, sol, sombra: false });
        }
        if (++hechos % 12 === 0) yield;
      }
    }
    c.autos = out; c.hora = hora;
  }

  // ---------- suelo y cosas paradas de un cuadro ----------
  *_piso(c) {
    const hf = this.hf, Y = (x, z) => hf.height(x, z, true), V = []; // [x, y, z, nx, ny, nz, r, g, b, tipo, u, v, W, marcas]
    const punto = (x, z, u, v, W, m) => V.push(x, Y(x, z) + 0.05, z, 0, 1, 0, 0, 0, 0, 0, u, v, W, m);
    const M = [];
    for (const f of c.filas) {
      const k = f.k; if (k === F.CHATARRA || k === F.TAXI) continue;
      if (this.omite && this.omite(f.x, f.z)) continue;
      const W = F.ANCHO[k], L = F.LARGO[k], rx = -f.az, rz = f.ax, apron = f.b & F.PASILLO ? (k === F.MICRO ? 4.6 : k === F.CAMION ? 3.5 : k >= F.AUTOMOTORA ? 1.3 : 3) : 0;
      const lineas = k === F.AUTOMOTORA || k === F.TALLER || k === F.REVISION ? 0 : 1, amarillo = f.b & F.AMARILLO || k === F.MICRO ? 2 : 0, horm = k === F.MICRO || k === F.CAMION ? 8 : 0;
      const marcas = lineas + amarillo + horm + Math.round(L * 10) * 16;
      // orilla del puesto del lado del pasillo, en el primer puesto
      const x0 = f.x - f.ax * (L / 2) - rx * (W / 2), z0 = f.z - f.az * (L / 2) - rz * (W / 2);
      // el suelo sigue el relieve con puntos cada 2,5 m o menos en los dos sentidos
      const vs = apron ? [-apron] : [], nv = Math.ceil(L / 2.5); for (let j = 0; j <= nv; j++) vs.push((L * j) / nv);
      const paso = Math.max(1, Math.round(2.5 / W)); // puestos por tramo de suelo
      for (let i = 0; i < f.n; i += paso) {
        const u0 = i * W, u1 = Math.min(f.n, i + paso) * W, azul = f.b & F.AZUL && k <= F.OTRO ? 4 : 0;
        for (let j = 0; j + 1 < vs.length; j++) {
          const a = vs[j], b = vs[j + 1], P = (u, v) => punto(x0 + rx * u + f.ax * v, z0 + rz * u + f.az * v, u, v, W, marcas + azul);
          P(u0, a); P(u1, a); P(u1, b); P(u0, a); P(u1, b); P(u0, b);
        }
        yield;
      }
      if (f.b & F.TOPES && k <= F.OTRO) for (let i = 0; i < f.n; i++) {
        const x = f.x + rx * W * i + f.ax * (L / 2 - 0.3), z = f.z + rz * W * i + f.az * (L / 2 - 0.3), y = Y(x, z);
        caja(M, x, z, rx, rz, 0.8, 0.09, y - 0.05, y + 0.11, f.b & F.AMARILLO ? AMAR : HORMIGON);
        if (i % 8 === 7) yield;
      }
    }
    for (const o of c.cosas) {
      const [t] = o;
      if (t === 'poste') {
        const [, x, z, ax, az] = o, y = Y(x, z);
        caja(M, x, z, ax, az, 2.3, 0.95, y - 0.2, y + 0.14, HORMIGON);
        caja(M, x, z, ax, az, 0.07, 0.07, y, y + 5.4, GALVA);
        caja(M, x, z, ax, az, 0.45, 0.14, y + 5.4, y + 5.52, FIERRO); caja(M, x, z, ax, az, 0.35, 0.1, y + 5.36, y + 5.4, [0.9, 0.82, 0.6], 2);
      } else if (t === 'reja') {
        const [, x0, z0, x1, z1] = o, L = Math.hypot(x1 - x0, z1 - z0) || 1, ax = (x1 - x0) / L, az = (z1 - z0) / L, y0 = Y(x0, z0), y1 = Y(x1, z1);
        caja(M, x0, z0, ax, az, 0.04, 0.04, y0 - 0.2, y0 + 2.15, FIERRO);
        for (const h of [0.25, 1.95]) quad(M, [x0, y0 + h, z0], [x1, y1 + h, z1], [x1, y1 + h + 0.07, z1], [x0, y0 + h + 0.07, z0], FIERRO);
        for (let u = 0.25; u < L; u += 0.28) { const x = x0 + ax * u, z = z0 + az * u, y = y0 + (y1 - y0) * u / L; quad(M, [x - ax * 0.014, y + 0.1, z - az * 0.014], [x + ax * 0.014, y + 0.1, z + az * 0.014], [x + ax * 0.014, y + 2.1, z + az * 0.014], [x - ax * 0.014, y + 2.1, z - az * 0.014], FIERRO); }
      } else if (t === 'caseta') {
        const [, x, z, ax, az] = o, y = Y(x, z);
        caja(M, x, z, ax, az, 1.2, 1.0, y - 0.2, y + 2.35, [0.62, 0.60, 0.54]);
        caja(M, x, z, ax, az, 1.23, 1.03, y + 1.05, y + 1.95, [0.02, 0.04, 0.06]);
        caja(M, x, z, ax, az, 1.5, 1.3, y + 2.35, y + 2.52, [0.25, 0.05, 0.03]);
      } else if (t === 'banderas') {
        const [, x0, z0, x1, z1] = o, L = Math.hypot(x1 - x0, z1 - z0) || 1, ax = (x1 - x0) / L, az = (z1 - z0) / L, y0 = Y(x0, z0), y1 = Y(x1, z1);
        for (const [x, z, y] of [[x0, z0, y0], [x1, z1, y1]]) caja(M, x, z, 1, 0, 0.045, 0.045, y - 0.2, y + 4.1, BLANCO);
        const n = Math.floor(L / 0.42), cae = (u) => 4.0 - 0.55 * 4 * (u / L) * (1 - u / L), P = (u, d) => [x0 + ax * u, y0 + (y1 - y0) * u / L + cae(u) - d, z0 + az * u];
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) * L / n;
          quad(M, P(u - 0.21, 0), P(u + 0.21, 0), P(u + 0.21, 0.02), P(u - 0.21, 0.02), NEGRO);
          tri(M, P(u - 0.15, 0.02), P(u + 0.15, 0.02), P(u, 0.36), BANDERIN[(i + Math.floor(azar(x0, z0) * 6)) % BANDERIN.length]);
        }
      } else if (t === 'letrero') {
        const [, x, z, a, nombre] = o, nx = Math.cos(a), nz = Math.sin(a), tx = -nz, tz = nx, y = Y(x, z), ancho = Math.min(4.4, Math.max(2.2, nombre.length * 0.3)), fondo = LETRERO[Math.floor(azar(x, z, 9) * LETRERO.length)];
        for (const s of [-1, 1]) caja(M, x + tx * s * ancho * 0.4, z + tz * s * ancho * 0.4, tx, tz, 0.06, 0.06, y - 0.2, y + 2.8, GALVA);
        caja(M, x, z, tx, tz, ancho / 2, 0.07, y + 2.75, y + 3.55, fondo, 1);
        for (const s of [1, -1]) escribe(M, nombre, 0.42, (u, v) => [x + nx * s * 0.085 + nz * s * u, y + 2.96 + v, z + nz * s * 0.085 - nx * s * u], BLANCO, 2, ancho - 0.3);
      } else if (t === 'e') {
        const [, x, z, a] = o, tx = Math.cos(a), tz = Math.sin(a), y = Y(x, z); // (tx, tz): la calle; el letrero mira a lo largo de ella
        caja(M, x, z, tx, tz, 0.04, 0.04, y - 0.2, y + 2.3, GALVA);
        caja(M, x, z, -tz, tx, 0.36, 0.04, y + 2.25, y + 2.97, AZUL);
        for (const s of [1, -1]) escribe(M, 'E', 0.46, (u, v) => [x + tx * s * 0.055 + tz * s * u, y + 2.38 + v, z + tz * s * 0.055 - tx * s * u], BLANCO, 2);
      }
      yield;
    }
    const n = V.length / 14 + M.length / 10;
    if (!n) return;
    const origen = this.ox + ',' + this.oz, k = this.suelo.pide(n); if (k < 0) return;
    c.os = k; c.ns = n; c.pintada = true;
    const [P, N, T, C, D] = this.suelo.at.map((q) => q.array);
    let v = k;
    for (const [A, paso] of [[V, 14], [M, 10]]) for (let i = 0; i < A.length; i += paso, v++) {
      P[v * 3] = A[i] - this.ox; P[v * 3 + 1] = A[i + 1]; P[v * 3 + 2] = A[i + 2] - this.oz;
      N[v * 3] = A[i + 3] * 127; N[v * 3 + 1] = A[i + 4] * 127; N[v * 3 + 2] = A[i + 5] * 127;
      T[v * 4] = Math.sqrt(A[i + 6]) * 255; T[v * 4 + 1] = Math.sqrt(A[i + 7]) * 255; T[v * 4 + 2] = Math.sqrt(A[i + 8]) * 255; T[v * 4 + 3] = A[i + 9];
      C[v * 2] = paso === 14 ? A[i + 10] : 0; C[v * 2 + 1] = paso === 14 ? A[i + 11] : 0; D[v * 2] = paso === 14 ? A[i + 12] : 0; D[v * 2 + 1] = paso === 14 ? A[i + 13] : 0;
    }
    if (origen === this.ox + ',' + this.oz) { this.suelo.sube(k, n); this.suelo._tope(); }
  }
  _suelta(c) { if (c.pintada) { this.suelo.suelta(c.os, c.ns); c.pintada = false; } c.listo = false; }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.index) return;
    const t0 = performance.now(), x = camera.position.x, z = camera.position.z, hora = Math.floor(this.env.hour * 2) / 2;
    const R = this.rSuelo, mueve = Math.hypot(x - this.cx, z - this.cz) > 10;
    if (mueve || this.cambio || hora !== this.hora) {
      const salto = this.hora === null || Math.min(Math.abs(hora - this.hora), 24 - Math.abs(hora - this.hora)) > 1.5 || Math.hypot(x - this.cx, z - this.cz) > 200;
      this.cx = x; this.cz = z; this.hora = hora; this.cambio = false;
      for (let i = Math.floor((x - R - 800) / F.ZONA); i <= Math.floor((x + R + 800) / F.ZONA); i++) for (let j = Math.floor((z - R - 800) / F.ZONA); j <= Math.floor((z + R + 800) / F.ZONA); j++) if (this.index.has(i + '_' + j)) this._pide(i + '_' + j);
      if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) {
        this.ox = Math.round(x); this.oz = Math.round(z); this.obra = null; this.suelo.vacia(); for (const c of this.celdas.values()) { c.pintada = false; c.listo = false; }
        const m = this.suelo.malla; m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix);
      }
      for (const c of this.visibles) if (Math.hypot(c.x - x, c.z - z) > R + CELDA) { this._suelta(c); c.autos = null; if (this.obra && this.obra.c === c) this.obra = null; }
      const v = [];
      for (let i = Math.floor((x - R - CELDA) / CELDA); i <= Math.floor((x + R + CELDA) / CELDA); i++) for (let j = Math.floor((z - R - CELDA) / CELDA); j <= Math.floor((z + R + CELDA) / CELDA); j++) {
        const c = this.celdas.get(i * 65536 + j); if (!c) continue;
        c.d = Math.hypot(c.x - x, c.z - z); if (c.d > R + CELDA * 0.75) continue;
        if (salto) c.listo = false; // se llegó de golpe o cambió la hora de una vez: se rehace todo
        v.push(c);
      }
      v.sort((a, b) => a.d - b.d); this.visibles = v;
    }
    // Armar lo que falta, lo cercano primero. La hora nueva entra solo en lo que no se está mirando.
    camera.getWorldDirection(this.mira);
    let n = 0;
    while (performance.now() - t0 < PLAZO) {
      if (!this.obra) {
        let c = null;
        for (; n < this.visibles.length; n++) {
          const q = this.visibles[n];
          if (!q.listo) { c = q; break; }
          if (q.hora !== this.hora) {
            const atras = (q.x - x) * this.mira.x + (q.z - z) * this.mira.z < -CELDA * 0.75;
            if (atras || Math.hypot(q.x - x, q.z - z) > this.radio + CELDA) { c = q; break; }
          }
        }
        if (!c) break;
        this.obra = { c, g: this._arma(c) };
      }
      if (this.obra.g.next().done) this.obra = null;
    }
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t; if (t > 0.05 && this.stats.ms.length < 4000) this.stats.ms.push(t);
    this.stats.suelo = this.suelo.tope / 3;
  }
  *_arma(c) {
    const nuevo = !c.autos;
    yield* this._autos(c, this.hora);
    if (nuevo) c.t0 = performance.now();
    if (!c.pintada) yield* this._piso(c);
    c.listo = true;
  }

  // ---------- autos a la vista (lo llama estacionados.js, que comparte la flota y las sombras) ----------
  dibuja(camera, S) {
    const flota = this.vida && this.vida.flota; if (!flota) return;
    const { x: cx, y: cy, z: cz } = camera.position, f = camera.getWorldDirection(this.ver), ancho = Math.cos(Math.min(1.5, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect)) + 0.06));
    const R = this.radio, tope = MAX_AUTOS[this.q], topeCerca = MAX_CERCA[this.q], ahora = performance.now();
    let n = 0, cerca = 0;
    for (let q = 0; q < this.visibles.length && n < tope; q++) {
      const c = this.visibles[q], autos = c.autos; if (!autos || !autos.length) continue;
      const nuevo = Math.min(1, (ahora - c.t0) / 800);
      for (let i = 0; i < autos.length && n < tope; i++) {
        const g = autos[i], x = g.x - cx, y = g.y - cy, z = g.z - cz, d = Math.hypot(x, y + 1, z), pres = Math.min(nuevo, (R - d) / BORDE, 1); if (pres <= 0) continue;
        if (g.taxi && this.vida.ferias && this.vida.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue; // calle con feria (ferias.js)
        if (d > 16 && (x * f.x + (y + 1) * f.y + z * f.z) / d < ancho - 7 / d) continue;
        let nivel = d; if (d < 55) { if (cerca >= topeCerca) nivel = 56; else cerca++; }
        flota.pon(g.mod, x, y, z, g.giro, g.inc, pres, g.sol, g.ruedas ? -1 : -2, g.c0, g.c1, g.largo, g.alto, 0, nivel); n++;
        if (g.sombra && d < 90 && S.n < S.tope) { const F_ = FICHA[g.mod]; let j = S.n++ * 10; const s = S.a; s[j++] = x; s[j++] = y; s[j++] = z; s[j++] = g.giro; s[j++] = F_.l * g.largo - 0.1; s[j++] = F_.a - 0.06; s[j++] = F_.h * g.alto; s[j++] = pres * Math.min(1, (90 - d) / 30); s[j++] = g.sol; s[j] = Math.tan(g.inc); }
      }
    }
    this.stats.autos = n; this.stats.cerca = cerca;
  }

  // ---------- choques ----------
  // Autos (caja orientada, como los estacionados) y lo parado (cápsulas). y: altura de las patas.
  choca(x, z, y, r = 0.33) {
    const p = [x, z], i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = this.celdas.get(i * 65536 + j); if (!c) continue;
      for (const s of c.solidos) {
        const [ax, az, bx, bz, e, h] = s, ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1))), dx = p[0] - ax - ex * u, dz = p[1] - az - ez * u, d = Math.hypot(dx, dz), lim = r + e;
        if (d >= lim || d < 1e-4) continue;
        const suelo = this.hf.height(ax + ex * u, az + ez * u, true); if (y > suelo + h || y < suelo - 1.5) continue;
        p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
      }
      for (const g of c.autos || []) {
        const dx = p[0] - g.x, dz = p[1] - g.z; if (dx > 7 || dx < -7 || dz > 7 || dz < -7) continue;
        if (g.taxi && this.vida && this.vida.ferias && this.vida.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue;
        const Fi = FICHA[g.mod]; if (y > g.y + Fi.h * g.alto - 0.1 || y < g.y - 1.5) continue;
        let a = dx * g.fx + dz * g.fz, l = dx * g.fz - dz * g.fx; const A = Fi.l * g.largo + r, B = Fi.a + r; if (Math.abs(a) >= A || Math.abs(l) >= B) continue;
        if (A - Math.abs(a) < B - Math.abs(l)) a = Math.sign(a || 1) * A; else l = Math.sign(l || 1) * B; p[0] = g.x + a * g.fx + l * g.fz; p[1] = g.z + a * g.fz - l * g.fx;
      }
    }
    return p;
  }
}
