// Solera, vereda y franja de pasto o tierra a los costados de las calles, donde no las dibuja la ciudad a nivel de calle
// (urban.js y sus teselas). data/veredas/<zona>.bin trae, por tramo y lado, cortes perpendiculares a la calle: borde de la
// calzada, rumbo hacia afuera y ancho de franja y vereda (tools/calles/generar_veredas.py). Las zonas de 4096 m se bajan
// al acercarse; la malla se arma por baldosas de 256 m y se suelta al alejarse. Colores y solera de 15 cm como en urban.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

const T = 256, ARMAR = 550, SOLTAR = 800, ALTO = 0.15, SOLERA = 0.16, G = 16, PASO = 2, BAJAR = 1700, DESNIVEL = 0.2; // m
// La vereda va al nivel de la calzada, pero en ladera baja con el terreno: si no, quedaba un muro de más de un metro.
const junto = (borde, suelo) => Math.max(suelo, Math.min(borde, suelo + DESNIVEL));
const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec2 tipo; // x: 0 solera, 1 vereda, 2 pasto, 3 tierra
varying vec3 vRel, vN;
varying vec2 vXZ;
varying float vTipo;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vTipo = tipo.x;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN;
varying vec2 vXZ;
varying float vTipo;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } // sin seno: con coordenadas de decenas de km salía en cuadros
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float dist = length(vRel), cerca = 1.0 - smoothstep(25.0, 90.0, dist);
  float grano = (ruido(vXZ * 2.3) - 0.5) * cerca + (ruido(vXZ * 0.21) - 0.5) * 0.6;
  vec3 alb;
  float mancha = ruido(vXZ * 0.09) - 0.5;
  if (vTipo < 0.5) alb = vec3(0.36, 0.355, 0.34) * (1.0 + 0.2 * mancha);
  else if (vTipo < 1.5) { // baldosa gris de 40 cm, como en el centro; la junta se desvanece cuando ya no cabe en un píxel
    vec2 p = vXZ / 0.4, f = fwidth(p), g = 0.5 - abs(fract(p) - 0.5);
    float junta = (1.0 - smoothstep(0.03, 0.03 + max(f.x, f.y), min(g.x, g.y))) * (1.0 - smoothstep(0.2, 0.6, max(f.x, f.y)));
    alb = vec3(0.195, 0.190, 0.180) * (1.0 + 0.16 * mancha) * (0.95 + 0.10 * azar(floor(p)) * (1.0 - smoothstep(0.2, 0.8, f.x))) * (1.0 - 0.32 * junta);
  } else if (vTipo < 2.5) alb = mix(vec3(0.026, 0.052, 0.014), vec3(0.058, 0.082, 0.026), clamp(0.5 + mancha + (ruido(vXZ * 0.9) - 0.5) * 0.6, 0.0, 1.0));
  else alb = vec3(0.165, 0.125, 0.082) * (1.0 + grano * 0.5);
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r;
  vec3 N = normalize(vN);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Veredas {
  // base: URL de data/veredas/; indice: su indice.json; alCargar(x0, z0, lado): para rehacer lo ya colocado sobre esa zona.
  constructor({ base, indice, hf, env, shadowTex, manifest, alCargar }) {
    this.hf = hf; this.base = base; this.lado = indice.zona; this.hay = new Set(indice.zonas); this.alCargar = alCargar;
    this.group = new THREE.Group(); this.zonas = new Map(); this.baldosas = new Map(); this.mallas = new Map(); this.rejilla = new Map(); this.obra = null;
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  }
  // ¿Falta por llegar alguna zona con veredas sobre ese cuadrado?
  faltan(x0, z0, lado) {
    const S = this.lado;
    for (let i = Math.floor(x0 / S); i <= Math.floor((x0 + lado) / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor((z0 + lado) / S); j++) {
      const k = i + '_' + j; if (this.hay.has(k) && !(this.zonas.get(k) || {}).lista) return true;
    }
    return false;
  }
  _pide(x, z) {
    const S = this.lado;
    for (let i = Math.floor((x - BAJAR) / S); i <= Math.floor((x + BAJAR) / S); i++) for (let j = Math.floor((z - BAJAR) / S); j <= Math.floor((z + BAJAR) / S); j++) {
      const k = i + '_' + j; if (!this.hay.has(k) || this.zonas.has(k)) continue;
      const zona = { lista: false }; this.zonas.set(k, zona);
      fetch(new URL(k + '.bin', this.base)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
        .then((datos) => { this._lee(datos); zona.lista = true; if (this.alCargar) this.alCargar(i * S, j * S, S); })
        .catch((e) => console.warn('veredas', k, e));
    }
  }
  _lee(datos) {
    // Cada paño une dos cortes seguidos: [x, z, nx, nz, franja, vereda, resto, marcas] × 2.
    const v = new DataView(datos), n = v.getUint32(0, true); let p = 4;
    for (let r = 0; r < n; r++) {
      const m = v.getUint16(p, true); p += 2; let antes = null;
      for (let i = 0; i < m; i++, p += 14) {
        const a = (v.getUint16(p + 8, true) / 65536) * Math.PI * 2;
        const e = [v.getUint32(p, true) / 100, v.getUint32(p + 4, true) / 100, Math.cos(a), Math.sin(a), v.getUint8(p + 10) / 10, v.getUint8(p + 11) / 10, v.getUint8(p + 12) / 10, v.getUint8(p + 13)];
        if (antes) this._pon([antes, e]);
        antes = e;
      }
    }
  }
  _pon(q) {
    const [a, b] = q, k = Math.floor(a[0] / T) + ',' + Math.floor(a[1] / T);
    let l = this.baldosas.get(k); if (!l) this.baldosas.set(k, (l = [])); l.push(q);
    const wa = a[4] + a[5] + a[6], wb = b[4] + b[5] + b[6];
    const xs = [a[0], b[0], a[0] + a[2] * wa, b[0] + b[2] * wb], zs = [a[1], b[1], a[1] + a[3] * wa, b[1] + b[3] * wb];
    for (let i = Math.floor(Math.min(...xs) / G); i <= Math.floor(Math.max(...xs) / G); i++) for (let j = Math.floor(Math.min(...zs) / G); j <= Math.floor(Math.max(...zs) / G); j++) {
      const h = i * 65536 + j; let c = this.rejilla.get(h); if (!c) this.rejilla.set(h, (c = [])); c.push(q);
    }
  }
  // Si (x, z) está sobre una vereda o franja: { s: metros desde la calzada, total, franja, vereda, nx, nz }. Si no, null.
  en(x, z) {
    for (const [a, b] of this.rejilla.get(Math.floor(x / G) * 65536 + Math.floor(z / G)) || []) {
      const ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-6, t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
      if (t < -0.02 || t > 1.02) continue;
      const nx = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t, s = (x - a[0] - ex * t) * nx + (z - a[1] - ez * t) * nz;
      const franja = a[4] + (b[4] - a[4]) * t, vereda = a[5] + (b[5] - a[5]) * t, total = franja + vereda + a[6] + (b[6] - a[6]) * t;
      if (s >= 0 && s <= total) return { s, total, franja, vereda, nx, nz };
    }
    return null;
  }
  // Para el gato: la cota de la vereda donde la hay.
  cota(x, z) {
    const p = this.en(x, z); if (!p) return -Infinity;
    return junto(this.hf.height(x - p.nx * p.s, z - p.nz * p.s), this.hf.height(x, z)) + ALTO;
  }
  // Árboles (tipos 3, 6 y 9) y cierres (8): el árbol parado en la vereda pasa a la franja, si hay; el cierre, detrás de todo.
  mover(ti, x, z) {
    const p = this.en(x, z); if (!p) return [x, z];
    let d = 0;
    if (ti === 8) d = p.total + 0.15 - p.s;
    else if (p.franja >= 0.9 && p.s > p.franja - 0.3 && p.s < p.franja + p.vereda) d = p.franja * 0.55 - p.s;
    return [x + p.nx * d, z + p.nz * d];
  }

  update(camera) {
    const cx = camera.position.x, cz = camera.position.z, t0 = performance.now();
    this._pide(cx, cz);
    for (const [k, m] of this.mallas) if (Math.hypot(m.x - cx, m.z - cz) > SOLTAR) { if (m.malla) { this.group.remove(m.malla); m.malla.geometry.dispose(); } this.mallas.delete(k); }
    // sigue con la baldosa que se está armando
    if (this.obra) { if (this._armar(this.obra, t0 + 2)) this.obra = null; return; }
    const r = Math.ceil(ARMAR / T), i0 = Math.floor(cx / T), j0 = Math.floor(cz / T);
    for (let d = 0; d <= r; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { // de cerca hacia afuera
      if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;
      const k = i0 + i + ',' + (j0 + j), x = (i0 + i + 0.5) * T, z = (j0 + j + 0.5) * T;
      if (this.mallas.has(k) || Math.hypot(x - cx, z - cz) > ARMAR || this.faltan((i0 + i) * T - 20, (j0 + j) * T - 20, T + 40)) continue;
      const m = { x, z, malla: null }; this.mallas.set(k, m);
      const l = this.baldosas.get(k); if (!l) continue;
      this.obra = { m, l, n: 0, x0: (i0 + i) * T, z0: (j0 + j) * T, pos: [], nrm: [], tipo: [] };
      return;
    }
  }
  // Arma paños hasta la hora `fin`; true cuando la baldosa quedó lista.
  _armar(O, fin) {
    const hf = this.hf, { pos, nrm, tipo, x0, z0 } = O;
    const tri = (P, n, t) => { for (const q of P) { pos.push(q[0] - x0, q[1], q[2] - z0); nrm.push(n[0], n[1], n[2]); tipo.push(t, 0); } };
    const cara = (a, b, c, d, n, t) => { tri([a, b, c], n, t); tri([a, c, d], n, t); };
    const up = [0, 1, 0];
    while (O.n < O.l.length) {
      const [a, b] = O.l[O.n++];
      const wa = a[4] + a[5] + a[6], wb = b[4] + b[5] + b[6]; if (Math.max(wa, wb) <= 0) continue;
      // límites de cada banda en los dos cortes: solera, franja, vereda, resto
      const la = [0, Math.min(SOLERA, wa), Math.min(wa, Math.max(SOLERA, a[4])), Math.min(wa, a[4] + a[5]), wa], lb = [0, Math.min(SOLERA, wb), Math.min(wb, Math.max(SOLERA, b[4])), Math.min(wb, b[4] + b[5]), wb];
      const verde = (a[7] & 1) ? 2 : 3, bandas = [0, verde, 1, verde];
      // El terreno de al lado ondula: se corta cada ~2 m a lo largo y a lo ancho para seguirlo, y casi no baja de la solera (ver junto).
      const nl = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PASO));
      const corte = (f) => {
        const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, nx = a[2] + (b[2] - a[2]) * f, nz = a[3] + (b[3] - a[3]) * f;
        const borde = hf.height(x, z, true), at = (s, dy = ALTO) => [x + nx * s, (s > 0 ? junto(borde, hf.height(x + nx * s, z + nz * s, true)) : borde) + dy, z + nz * s];
        const filas = [];
        for (let i = 0; i < 4; i++) {
          const s0 = la[i] + (lb[i] - la[i]) * f, s1 = la[i + 1] + (lb[i + 1] - la[i + 1]) * f, na = Math.max(1, Math.ceil(Math.max(la[i + 1] - la[i], lb[i + 1] - lb[i]) / PASO));
          filas.push(Array.from({ length: na + 1 }, (_, k) => at(s0 + (s1 - s0) * k / na)));
        }
        const w = wa + (wb - wa) * f, px = x + nx * w, pz = z + nz * w;
        return { filas, nx, nz, at, w, pie: [px, Math.min(borde, hf.height(px, pz, true)) - 0.1, pz] };
      };
      let A = corte(0);
      for (let k = 1; k <= nl; k++) {
        const B = corte(k / nl);
        for (let i = 0; i < 4; i++) {
          if (la[i + 1] - la[i] < 0.02 && lb[i + 1] - lb[i] < 0.02) continue;
          for (let q = 1; q < A.filas[i].length; q++) cara(A.filas[i][q - 1], A.filas[i][q], B.filas[i][q], B.filas[i][q - 1], up, bandas[i]);
        }
        cara(A.at(0, -0.06), A.at(0), B.at(0), B.at(0, -0.06), [-a[2], 0, -a[3]], 0);                 // cara de la solera
        cara(A.at(A.w), A.pie, B.pie, B.at(B.w), [a[2], 0, a[3]], 0);                               // canto de atrás, hasta el terreno
        A = B;
      }
      if (performance.now() > fin) return false;
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('tipo', new THREE.Float32BufferAttribute(tipo, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.position.set(x0, 0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m);
      if (this.mallas.has(Math.floor(O.m.x / T) + ',' + Math.floor(O.m.z / T))) O.m.malla = m; else this.group.remove(m);
    }
    return true;
  }
}
