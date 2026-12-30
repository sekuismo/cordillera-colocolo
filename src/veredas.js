// Solera, vereda y franja de pasto o tierra a los costados de las calles, donde no las dibuja la ciudad a nivel de calle
// (urban.js y sus teselas). data/veredas/<zona>.bin trae, por tramo y lado, cortes perpendiculares a la calle: borde de la
// calzada, rumbo hacia afuera y ancho de franja y vereda (tools/calles/generar_veredas.py). Las zonas de 4096 m se bajan
// al acercarse; la malla se arma por baldosas de 256 m y se suelta al alejarse. Colores y solera de 15 cm como en urban.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { Lista } from './lista.js';
import { turno } from './turno.js';
import { hastaMuro } from './consolidada.js';
import { SUELO, MARCA, ZONA_GLSL, FRANJA_GLSL, VEREDA_GLSL, tipoFranja, conAdocreto } from './suelo_calle.js';

const T = 256, ARMAR = 550, SOLTAR = 800, ALTO = 0.15, SOLERA = 0.16, G = 16, PASO = 2, BAJAR = 1700, DESNIVEL = 0.2; // m
// La vereda va al nivel de la calzada, pero en ladera baja con el terreno: si no, quedaba un muro de más de un metro.
// En la región, pegado a la solera hay pavimento en 38 de cada 100 lados (133 lados leídos en fotos de calle, sin diferencia
// entre avenida y barrio); el resto es tierra o pasto. Los datos no dicen cuál es cuál: se sortea por lado y tramo de 90 m,
// siempre igual. La cantidad es medida, el lugar no.
const PAVIMENTO = 0.35;
const pavimentada = ([x, z, nx, nz]) => {
  let h = Math.imul(Math.floor(x / 90), 73856093) ^ Math.imul(Math.floor(z / 90), 19349663) ^ Math.imul(Math.round(Math.atan2(nz, nx) / Math.PI * 4 + 8) % 8, 83492791);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296 < PAVIMENTO;
};
// Solera amarilla (no estacionar): se ve en 20 de 44 lados de avenida y en unos 10 de 44 de barrio, en fotos cargadas hacia las
// esquinas; aquí, algo menos. Sorteo fijo por corrida de solera, de unos 30 m.
const AMARILLA = [0.17, 0.38];
const amarilla = ([x, z], ancho) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 < AMARILLA[ancho > 2.3 ? 1 : 0]; };
const junto = (borde, suelo) => Math.max(suelo, Math.min(borde, suelo + DESNIVEL));
const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec2 tipo; // x: 0 solera (0,3 si es amarilla), 1 vereda, 2 pasto, 3 tierra, 4 bandejón angosto
attribute vec2 eje;  // metros a lo largo de la calle y desde la calzada: orientan los paños
varying vec3 vRel, vN;
varying vec2 vXZ, vEje;
varying float vTipo;
void main() {
  vEje = eje;
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vTipo = tipo.x;
  // En las esquinas y en los bandejones angostos se enciman las de dos calles: gana la vereda, después la solera y al final la franja.
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); float atras = tipo.x > 1.5 ? 1.0 : tipo.x < 0.5 ? 0.4 : 0.0;
  gl_Position = logDepth(c); c.w += atras * (0.03 + 0.003 * c.w); gl_Position.z = logDepth(c).z / c.w * gl_Position.w;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN;
varying vec2 vXZ, vEje;
varying float vTipo;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } // sin seno: con coordenadas de decenas de km salía en cuadros
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
${SUELO ? ZONA_GLSL : ''}void main() {
  float dist = length(vRel), cerca = 1.0 - smoothstep(25.0, 90.0, dist);
  float px = max(fwidth(vXZ.x), fwidth(vXZ.y));
  float grano = (ruido(vXZ * 9.0) - 0.5) * (1.0 - smoothstep(0.04, 0.12, px)) + (ruido(vXZ * 2.3) - 0.5) * cerca * 0.6 + (ruido(vXZ * 0.21) - 0.5) * 0.4;
  // Bandejón angosto: ahí se enciman los paños de las dos calzadas. Su suelo depende solo del lugar, así los dos salen iguales y no a parches;
  // en la misma proporción que la franja (pavimento 35 %, tierra 40 %, pasto 25 %).
  float suelo = vTipo, bandejon = step(3.5, vTipo) * step(vTipo, 4.5);
  if (bandejon > 0.5) { float q = azar(floor(vXZ / 90.0) + 7.0); suelo = q < 0.35 ? 1.0 : q < 0.75 ? 3.0 : 2.0; ${SUELO ? 'if (suelo > 2.5 && zonaReal(vXZ) < 0.5) suelo = zonaOriente(vXZ) > 0.5 ? 5.0 : 6.0;' : ''} }
  float mancha = ruido(vXZ * 0.09) - 0.5, cuadra = azar(floor(vXZ / 90.0)) - 0.5;
  vec3 alb;
  // grano de 1 a 3 cm: solo de cerca, donde cabe en la pantalla
  float menudo = (ruido(vXZ * 34.0) * 0.55 + ruido(vXZ * 83.0) * 0.45 - 0.5) * (1.0 - smoothstep(0.012, 0.035, px));
  if (suelo < 0.5) {
    alb = vec3(0.30, 0.285, 0.25) * (1.0 + 0.2 * mancha + 0.25 * grano); // solera de hormigón claro
    if (suelo > 0.2) alb = mix(alb, vec3(0.60, 0.40, 0.055) * (0.85 + 0.3 * grano), 0.92 - 0.75 * smoothstep(0.50, 0.78, ruido(vXZ * 6.0) * 0.55 + ruido(vXZ * 0.35) * 0.45)); // pintura gastada
  }
  ${SUELO ? FRANJA_GLSL.trimStart().replace(/^else/, 'else') : ''}
  else if (suelo < 1.5) { // hormigón gastado en paños de 1,2 m con junta fina; cada cuadra, un tono
${SUELO ? VEREDA_GLSL : `    vec2 p = vEje / 1.2, f = fwidth(p), g = 0.5 - abs(fract(p) - 0.5);
    float junta = (1.0 - smoothstep(0.008, 0.008 + max(f.x, f.y), min(g.x, g.y))) * (1.0 - smoothstep(0.08, 0.3, max(f.x, f.y))) * (1.0 - bandejon);
    alb = mix(vec3(0.135, 0.128, 0.116), vec3(0.150, 0.138, 0.118), ruido(vXZ * 0.031)) * (1.0 + 0.34 * cuadra + 0.3 * mancha + 0.28 * grano)
      * (1.0 + 0.07 * (azar(floor(p)) - 0.5) * (1.0 - bandejon)) * (1.0 - 0.28 * junta);`}
  } else if (suelo < 2.5) { // pasto: matas verdes y secas con grano fino, y algún pelado de tierra
    float mata = ruido(vXZ * 1.7), seco = smoothstep(0.35, 0.75, ruido(vXZ * 0.37) + 0.3 * (mata - 0.5));
    alb = mix(mix(vec3(0.030, 0.055, 0.015), vec3(0.062, 0.090, 0.028), mata), vec3(0.115, 0.100, 0.048), seco * 0.55) * (1.0 + 0.9 * grano);
    alb = mix(alb, vec3(0.115, 0.090, 0.060), smoothstep(0.72, 0.88, ruido(vXZ * 0.53 + 17.0)) * 0.7) * (1.0 + 1.5 * menudo);
  } else { // tierra apisonada con pasto ralo, casi todo seco (color medido con sol en fotos de calle)
    alb = vec3(0.116, 0.105, 0.078) * (1.0 + 0.7 * grano + 0.2 * mancha); // menos roja que antes: en las fotos con sol la tierra es gris café
    alb = mix(alb, mix(vec3(0.108, 0.098, 0.050), vec3(0.062, 0.075, 0.028), smoothstep(0.55, 0.8, ruido(vXZ * 0.19 + 41.0))) * (1.0 + grano), 0.8 * smoothstep(0.62, 0.8, ruido(vXZ * 2.9) * 0.6 + ruido(vXZ * 0.45) * 0.4)) * (1.0 + 0.9 * menudo);
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraSuelo(vRel);
  vec3 N = normalize(vN);
  vec3 amb = vTipo < 0.5 ? mix(uAmbient, vec3(dot(uAmbient, vec3(0.33))), 0.8) * 1.15 : uAmbient * (0.55 + 0.45 * N.y); // la cara de la solera, sin el azul del cielo
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * cieloDe(vRel));
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${MARCA ? 'if (suelo > 2.5 && suelo < 3.5 && dist < 25.0) gl_FragColor.rgb = vec3(1.0, 0.0, 1.0);' : ''}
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
  // Lo mismo, contado: [no han llegado, ya vienen en camino].
  cuantas(x0, z0, lado) {
    const S = this.lado; let faltan = 0, vienen = 0;
    for (let i = Math.floor(x0 / S); i <= Math.floor((x0 + lado) / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor((z0 + lado) / S); j++) {
      const k = i + '_' + j, z = this.zonas.get(k); if (this.hay.has(k) && !(z || {}).lista) { faltan++; if (z) vienen++; }
    }
    return [faltan, vienen];
  }
  get bajando() { for (const z of this.zonas.values()) if (!z.lista && !z.falla) return true; return false; }
  _pide(x, z) {
    const S = this.lado;
    for (let i = Math.floor((x - BAJAR) / S); i <= Math.floor((x + BAJAR) / S); i++) for (let j = Math.floor((z - BAJAR) / S); j <= Math.floor((z + BAJAR) / S); j++) {
      const k = i + '_' + j; if (!this.hay.has(k) || this.zonas.has(k)) continue;
      const zona = { lista: false }; this.zonas.set(k, zona);
      fetch(new URL(k + '.bin', this.base)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
        .then(async (datos) => { await this._lee(datos, k); zona.lista = true; if (this.alCargar) this.alCargar(i * S, j * S, S); })
        .catch((e) => { zona.falla = true; console.warn('veredas', k, e); });
    }
  }
  // Se lee de a pocos milisegundos, en rejillas aparte que se suman al final: hasta entonces no se ve ni se pisa nada de la zona.
  async _lee(datos, zona) {
    // Cada paño une dos cortes seguidos: [x, z, nx, nz, franja, vereda, resto, marcas] × 2.
    const v = new DataView(datos), n = v.getUint32(0, true), nuevas = { baldosas: new Map(), rejilla: new Map() }; let p = 4, fin = performance.now() + 3;
    for (let r = 0; r < n; r++) {
      if (r % 16 === 0 && performance.now() > fin) { await new Promise((ok) => setTimeout(ok, 0)); fin = performance.now() + 3; }
      const m = v.getUint16(p, true); p += 2; let antes = null, pav = null, am = false;
      if (m) { let ancho = 0; for (let i = 0; i < m; i++) ancho = Math.max(ancho, v.getUint8(p + i * 14 + 11) / 10); am = amarilla([v.getUint32(p, true) / 100, v.getUint32(p + 4, true) / 100], ancho); }
      for (let i = 0; i < m; i++, p += 14) {
        const a = (v.getUint16(p + 8, true) / 65536) * Math.PI * 2;
        const e = [v.getUint32(p, true) / 100, v.getUint32(p + 4, true) / 100, Math.cos(a), Math.sin(a), v.getUint8(p + 10) / 10, v.getUint8(p + 11) / 10, v.getUint8(p + 12) / 10, v.getUint8(p + 13)];
        const muro = hastaMuro(e[0], e[1], e[2], e[3]); if (muro) e[6] = Math.max(0, muro - e[4] - e[5]); // vereda pavimentada hasta el muro del colegio de la historia
        if (pav === null) pav = !(e[7] & 2) && pavimentada(e); // el bandejón queda como está
        if (antes) { const q = [antes, e]; q.zona = zona; q.pav = pav; q.am = am; this._pon(q, nuevas); }
        antes = e;
      }
    }
    for (const m of ['baldosas', 'rejilla']) for (const [h, l] of nuevas[m]) { const ya = this[m].get(h); this[m].set(h, ya ? ya.concat(l) : l.slice()); } // al tamaño justo: ocupan la mitad
  }
  _pon(q, { baldosas, rejilla }) {
    const [a, b] = q, k = Math.floor(a[0] / T) + ',' + Math.floor(a[1] / T);
    let l = baldosas.get(k); if (!l) baldosas.set(k, (l = [])); l.push(q);
    const wa = a[4] + a[5] + a[6], wb = b[4] + b[5] + b[6];
    const xs = [a[0], b[0], a[0] + a[2] * wa, b[0] + b[2] * wb], zs = [a[1], b[1], a[1] + a[3] * wa, b[1] + b[3] * wb];
    for (let i = Math.floor(Math.min(...xs) / G); i <= Math.floor(Math.max(...xs) / G); i++) for (let j = Math.floor(Math.min(...zs) / G); j <= Math.floor(Math.max(...zs) / G); j++) {
      const h = i * 65536 + j; let c = rejilla.get(h); if (!c) rejilla.set(h, (c = [])); c.push(q);
    }
  }
  // Si (x, z) está sobre una vereda o franja: { s: metros desde la calzada, total, franja, vereda, nx, nz }. Si no, null.
  en(x, z) {
    for (const q of this.rejilla.get(Math.floor(x / G) * 65536 + Math.floor(z / G)) || []) {
      const [a, b] = q;
      const ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-6, t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
      if (t < -0.02 || t > 1.02) continue;
      const nx = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t, s = (x - a[0] - ex * t) * nx + (z - a[1] - ez * t) * nz;
      const franja = a[4] + (b[4] - a[4]) * t, vereda = a[5] + (b[5] - a[5]) * t, total = franja + vereda + a[6] + (b[6] - a[6]) * t;
      if (s >= 0 && s <= total) return { s, total, franja, vereda, nx, nz, pav: q.pav, am: q.am, q }; // am: solera amarilla (estacionados.js)
    }
    return null;
  }
  // ¿Ese paño se encima con el de la calzada de enfrente? Es un bandejón angosto: ahí no hay vereda (tipo 4).
  _bandejon([a, b]) {
    const w = (a[4] + a[5] + a[6] + b[4] + b[5] + b[6]) / 4, nx = (a[2] + b[2]) / 2, nz = (a[3] + b[3]) / 2, x = (a[0] + b[0]) / 2 + nx * w, z = (a[1] + b[1]) / 2 + nz * w;
    return (this.rejilla.get(Math.floor(x / G) * 65536 + Math.floor(z / G)) || []).some(([p, q]) => {
      if (p[2] * nx + p[3] * nz > -0.9) return false;
      const ex = q[0] - p[0], ez = q[1] - p[1], t = ((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez || 1e-6); if (t < 0 || t > 1) return false;
      const s = (x - p[0] - ex * t) * p[2] + (z - p[1] - ez * t) * p[3]; return s > 0.1 && s < (p[4] + p[5] + p[6] + q[4] + q[5] + q[6]) / 2 - 0.1;
    });
  }
  // Para el gato: la cota de la vereda donde la hay.
  cota(x, z) {
    const p = this.en(x, z); if (!p || (this.omite && this.omite(x, z))) return -Infinity;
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

  // Suelta una zona que quedó lejos (una por cuadro); si se vuelve, se baja de nuevo. Sin esto la memoria solo crece.
  _suelta(cx, cz) {
    if (!this.soltando) this.soltando = this._sueltaLejos(cx, cz);
    const fin = performance.now() + turno.pide('sueltaVeredas', 1, 0.5); let r; do r = this.soltando.next(); while (!r.done && performance.now() < fin);
    if (r.done) this.soltando = null;
  }
  *_sueltaLejos(cx, cz) { // de a poco: repasar las dos rejillas enteras tomaba decenas de ms
    const S = this.lado; let v = 0;
    for (const [k, zona] of this.zonas) {
      const [i, j] = k.split('_').map(Number);
      if (!zona.lista || Math.max(i * S - cx, cx - (i + 1) * S, j * S - cz, cz - (j + 1) * S) < BAJAR + 1000) continue;
      for (const mapa of [this.baldosas, this.rejilla]) for (const [h, l] of mapa) {
        const quedan = l.filter((q) => q.zona !== k);
        if (!quedan.length) mapa.delete(h); else if (quedan.length < l.length) mapa.set(h, quedan);
        if (!(++v & 63)) yield;
      }
      this.zonas.delete(k); return;
    }
  }

  update(camera) {
    const cx = camera.position.x, cz = camera.position.z, t0 = performance.now();
    // Sin baldosa a medias, sin soltar nada y sin moverse, no hay nada nuevo que hacer: se repasa cada diez cuadros.
    if (!this.obra && !this.soltando && ++this._v < 10 && Math.abs(cx - this._x) + Math.abs(cz - this._z) < 1) return;
    this._v = 0; this._x = cx; this._z = cz;
    this._pide(cx, cz);
    if (!this.guarda) this._suelta(cx, cz);
    // guarda: la introducción vuelve a los mismos lugares; ahí se esconden en vez de botarse (intro.js)
    this.mallas.forEach((m, k) => { const dx = m.x - cx, dz = m.z - cz, lejos = dx * dx + dz * dz > SOLTAR * SOLTAR; if (this.guarda) { if (m.malla) m.malla.visible = !lejos; } else if (lejos) { if (m.malla) { this.group.remove(m.malla); m.malla.geometry.dispose(); } this.mallas.delete(k); } });
    // sigue con la baldosa que se está armando
    if (this.obra) { if (this._armar(this.obra, performance.now() + turno.pide('veredas', 2))) { this.obra = null; this._v = 10; } return; } // _v: la baldosa que sigue, al cuadro siguiente
    const r = Math.ceil(ARMAR / T), i0 = Math.floor(cx / T), j0 = Math.floor(cz / T);
    for (let d = 0; d <= r; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { // de cerca hacia afuera
      if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue;
      const k = i0 + i + ',' + (j0 + j), x = (i0 + i + 0.5) * T, z = (j0 + j + 0.5) * T;
      if (this.mallas.has(k) || Math.hypot(x - cx, z - cz) > ARMAR || this.faltan((i0 + i) * T - 20, (j0 + j) * T - 20, T + 40)) continue;
      const m = { x, z, malla: null }; this.mallas.set(k, m);
      const l = this.baldosas.get(k); if (!l) continue;
      this._v = 10; this.obra = { m, l, n: 0, x0: (i0 + i) * T, z0: (j0 + j) * T, pos: new Lista(4096), nrm: new Lista(4096), tipo: new Lista(2048), eje: new Lista(2048) };
      return;
    }
  }
  // Arma paños hasta la hora `fin`; true cuando la baldosa quedó lista.
  _armar(O, fin) {
    const hf = this.hf, { pos, nrm, tipo, eje, x0, z0 } = O;
    let tx = 1, tz = 0, ax = 0, az = 0, mx = 0, mz = 1; // eje del paño en curso
    const tri = (P, n, t) => { for (const q of P) { pos.push3(q[0] - x0, q[1], q[2] - z0); nrm.push3(n[0], n[1], n[2]); tipo.push2(t, 0); eje.push2((q[0] - x0) * tx + (q[2] - z0) * tz, (q[0] - ax) * mx + (q[2] - az) * mz); } };
    const cara = (a, b, c, d, n, t) => { tri([a, b, c], n, t); tri([a, c, d], n, t); };
    const up = [0, 1, 0];
    while (O.n < O.l.length) {
      const [a, b] = O.l[O.n], { pav, am } = O.l[O.n++], sol = am ? 0.3 : 0;
      const wa = a[4] + a[5] + a[6], wb = b[4] + b[5] + b[6]; if (Math.max(wa, wb) <= 0) continue;
      if (this.omite && this.omite((a[0] + b[0]) / 2 + a[2] * 2, (a[1] + b[1]) / 2 + a[3] * 2)) continue; // ese tramo lo dibuja otro módulo (plaza Ñuñoa)
      // límites de cada banda en los dos cortes: solera, franja, vereda, resto
      const la = [0, Math.min(SOLERA, wa), Math.min(wa, Math.max(SOLERA, a[4])), Math.min(wa, a[4] + a[5]), wa], lb = [0, Math.min(SOLERA, wb), Math.min(wb, Math.max(SOLERA, b[4])), Math.min(wb, b[4] + b[5]), wb];
      const verde = (a[7] & 1) ? 2 : SUELO ? tipoFranja(a) : 3, piso = SUELO && (conAdocreto(a) || hastaMuro(a[0], a[1], a[2], a[3])) ? 10 : 1, bandas = this._bandejon([a, b]) ? [sol, 4, 4, 4] : piso === 10 ? [sol, 10, 10, 10] : [sol, pav ? piso : verde, piso, verde];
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
      { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; tx = (b[0] - a[0]) / l; tz = (b[1] - a[1]) / l; ax = a[0]; az = a[1]; mx = -tz; mz = tx; if (mx * a[2] + mz * a[3] < 0) { mx = -mx; mz = -mz; } }
      let A = corte(0);
      for (let k = 1; k <= nl; k++) {
        const B = corte(k / nl);
        for (let i = 0; i < 4; i++) {
          if (la[i + 1] - la[i] < 0.02 && lb[i + 1] - lb[i] < 0.02) continue;
          for (let q = 1; q < A.filas[i].length; q++) cara(A.filas[i][q - 1], A.filas[i][q], B.filas[i][q], B.filas[i][q - 1], up, bandas[i]);
        }
        cara(A.at(0, -0.06), A.at(0), B.at(0), B.at(0, -0.06), [-a[2], 0, -a[3]], sol);                 // cara de la solera
        cara(A.at(A.w), A.pie, B.pie, B.at(B.w), [a[2], 0, a[3]], 0);                               // canto de atrás, hasta el terreno
        A = B;
      }
      if (performance.now() > fin) return false;
    }
    if (pos.n) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos.f32(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm.f32(), 3)); g.setAttribute('tipo', new THREE.BufferAttribute(tipo.f32(), 2)); g.setAttribute('eje', new THREE.BufferAttribute(eje.f32(), 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.position.set(x0, 0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m);
      if (this.mallas.has(Math.floor(O.m.x / T) + ',' + Math.floor(O.m.z / T))) O.m.malla = m; else this.group.remove(m);
    }
    return true;
  }
}
