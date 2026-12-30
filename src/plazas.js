// Lo de adentro de las plazas y parques (data/plazas/, por zona; tools/plazas/arma.mjs): suelo de pasto y maicillo, senderos
// con solerillas, bancas, faroles, basureros, arbustos, setos, rejas, letreros. Contornos, senderos y nombres son de
// OpenStreetMap (ODbL); lo demás es supuesto. ?plazas=0 lo apaga.
// Todo va en una sola malla partida en baldosas de 32 m con tres niveles de detalle, que se arman de a poco al caminar;
// de noche, una segunda orden dibuja el halo de los faroles.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { Trozos } from './canchas.js';
import { turno } from './turno.js';
import { escribe } from './servicentros.js';
import * as F from './plazas_datos.js';

// el armado y las formas se piden recién al jugar
let amuebla, enPoli, G;
export const carga = () => Promise.all([import('./plazas_armado.js'), import('./plazas_formas.js')]).then(([a, f]) => { ({ amuebla, enPoli } = a); G = f; });
const MAT = F.MAT;

const TEJA = 32, CUADRO = 128, BUSCA = 16, PLAZO = 2, MOVER = 6, LEJOS_ORIGEN = 1500; // m, ms por cuadro, m
// [completo, simple, solo muros y rejas] en m; [calidad alta, liviana]
const ALCANCE = [[45, 220, 330], [45, 110, 190]];
const VERTICES = [360000, 135000]; // tope de la malla: 120 mil y 45 mil triángulos
const HALOS = 900;

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 nor, tinte; attribute vec2 cuv; // nor.w: material
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLuz, vW; flat varying int vMat;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vLuz = tinte.a; vN = nor.xyz; vUv = cuv; vMat = int(floor(nor.w * 127.0 + 0.5));
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0)); vW = gl_Position.w; gl_Position.z = 0.0; // la profundidad la pone el píxel
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow; uniform float uLogF;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLuz, vW; flat varying int vMat;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y); }
float junta(float x, float paso, float g) { float d = abs(fract(x / paso + 0.5) - 0.5) * paso, w = fwidth(x) + 1e-4; return clamp((g - d) / w + 0.5, 0.0, 1.0) * (1.0 - smoothstep(paso * 0.15, paso * 0.5, w)); }
void main() {
  int k = vMat; float dist = length(vRel);
  bool suelo = k >= ${MAT.PASTO} && k <= ${MAT.PARQUE} || k == ${MAT.CIRCULO};
  // lo pegado al terreno gana la profundidad por unos centímetros (más de lejos); lo demás va un pelo más adelante que el suelo
  float sesgo = k == ${MAT.PASTO} || k == ${MAT.PARQUE} ? 0.06 + 0.006 * vW : suelo ? 0.08 + 0.007 * vW : 0.09 + 0.0075 * vW;
  if (k == ${MAT.MAICILLO} && vCol.r > 0.5) sesgo = 0.06 + 0.006 * vW; // explanada (suelo entero de maicillo)
  gl_FragDepth = log2(max(1e-6, 1.0 + max(vW - sesgo, 0.05))) * uLogF * 0.5;
  float px = max(fwidth(vXZ.x), fwidth(vXZ.y)), fino = 1.0 - smoothstep(0.015, 0.05, px), medio = 1.0 - smoothstep(0.1, 0.4, px);
  vec3 col = vCol;
  float grano = (ruido(vXZ * 34.0) - 0.5) * fino + (ruido(vXZ * 7.0) - 0.5) * medio * 0.7;
  if (k == ${MAT.PASTO} || k == ${MAT.PARQUE}) { // pasto a medio secar con peladeros de tierra; en los parques, más parejo; vCol.r: lo verde que se ve desde el satélite
    float parejo = k == ${MAT.PARQUE} ? 1.0 : 0.0, mata = ruido(vXZ * 1.9), verde = clamp(vCol.r, 0.0, 1.0);
    float seco = smoothstep(0.3, 0.75, ruido(vXZ * 0.23) * 0.75 + ruido(vXZ * 0.9) * 0.35);
    col = mix(mix(vec3(0.046, 0.066, 0.022), vec3(0.090, 0.106, 0.038), mata) * mix(vec3(1.0), vec3(0.80, 1.06, 0.78), verde), vec3(0.178, 0.148, 0.070), seco * (0.88 - 0.45 * parejo) * mix(1.0, 0.22, verde));
    col *= 1.0 + 1.3 * grano + 0.55 * (ruido(vXZ * vec2(61.0, 57.0)) - 0.5) * fino;
    float pelado = smoothstep(0.62, 0.74, ruido(vXZ * 0.31 + 17.0) * 0.72 + ruido(vXZ * 1.4) * 0.28 + 0.04 * seco - 0.09 * parejo * (1.0 - verde) + 0.03 - 0.21 * verde);
    col = mix(col, vec3(0.215, 0.150, 0.095) * (1.0 + 0.6 * grano), pelado);
  } else if (k == ${MAT.MAICILLO}) { // arena gruesa rojiza
    col = vec3(0.315, 0.170, 0.100) * (1.0 + 0.75 * grano + 0.3 * (ruido(vXZ * 0.4) - 0.5));
    col = mix(col, vec3(0.42, 0.30, 0.21), step(0.82, ruido(vXZ * 23.0)) * fino * 0.7);
    col = mix(col, vec3(0.19, 0.11, 0.07), step(0.84, ruido(vXZ * 29.0 + 5.0)) * fino * 0.7);
  } else if (k == ${MAT.PASTELON}) { // pastelones de 50 cm
    col = vec3(0.245, 0.232, 0.205) * (1.0 + 0.16 * (azar(floor(vUv / 0.5)) - 0.5) + 0.3 * grano + 0.2 * (ruido(vXZ * 0.3) - 0.5));
    col *= 1.0 - 0.42 * max(junta(vUv.x, 0.5, 0.008), junta(vUv.y, 0.5, 0.008));
  } else if (k == ${MAT.ADOCRETO}) { // adoquines de cemento trabados, gris y colorado
    vec2 q = vec2(vUv.x + step(0.5, fract(vUv.y / 0.2)) * 0.1, vUv.y);
    float h = azar(floor(q / vec2(0.2, 0.1))), rojo = step(0.5, azar(floor(vXZ / 40.0)));
    col = mix(vec3(0.215, 0.20, 0.18), vec3(0.245, 0.115, 0.075), rojo) * (1.0 + 0.32 * (h - 0.5) * (1.0 - smoothstep(0.05, 0.12, px)) + 0.35 * grano);
    col *= 1.0 - 0.38 * max(junta(q.x, 0.2, 0.006), junta(q.y, 0.1, 0.006));
  } else if (k == ${MAT.ASFALTO}) col = vec3(0.07, 0.069, 0.067) * (1.0 + 0.8 * grano + 0.2 * (ruido(vXZ * 0.2) - 0.5));
  else if (k == ${MAT.CIRCULO}) { // anillos de baldosa: claro, con una franja colorada al borde y en el medio
    float r = length(vUv), a = atan(vUv.y, vUv.x), anillo = floor(r / 0.55);
    float rojo = step(0.5, mod(anillo + 1.0, 4.0) / 3.0) * step(2.5, mod(anillo, 4.0));
    col = mix(vec3(0.255, 0.24, 0.21), vec3(0.26, 0.115, 0.07), rojo) * (1.0 + 0.3 * grano + 0.14 * (azar(vec2(anillo, floor(a * max(anillo, 1.0) * 1.6))) - 0.5));
    col *= 1.0 - 0.35 * max(junta(r, 0.55, 0.01), junta(a * (anillo + 0.5) * 0.55, 0.45, 0.008) * step(0.55, r));
  } else if (k == ${MAT.REJA}) { // barrotes y dos largueros; u: metros a lo largo, v: alto
    float alto = vLuz * 4.0, fw = fwidth(vUv.x), travesano = step(abs(vUv.y - alto + 0.08), 0.035) + step(abs(vUv.y - 0.14), 0.035);
    if (travesano < 0.5) {
      if (fw < 0.07) { if (fract(vUv.x / 0.14) > 0.16) discard; }
      else if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5 || mod(floor(gl_FragCoord.y), 2.0) < 0.5) discard;
    }
  } else if (k == ${MAT.MURO}) {
    col *= 0.9 + 0.2 * ruido(vec2(vUv.x * 0.7, vUv.y * 1.3) + vXZ * 0.3);
    col *= 1.0 - 0.3 * (1.0 - smoothstep(0.1, 0.45, vUv.y + 0.2 * ruido(vUv * 3.0))) * step(0.001, abs(vUv.x) + abs(vUv.y)); // salpicado al pie
  } else if (k == ${MAT.HOJAS}) col *= 0.55 + 0.9 * mix(0.5, ruido(vXZ * 13.0 + vRel.y * 17.0), 1.0 - smoothstep(0.03, 0.1, px)) + 0.3 * (ruido(vXZ * 3.0 + vRel.y * 4.0) - 0.5);
  else if (k == ${MAT.FLORES}) {
    vec2 c = floor(vUv / 0.16); float h = azar(c);
    vec3 flor = h < 0.25 ? vec3(0.55, 0.03, 0.03) : h < 0.4 ? vec3(0.65, 0.45, 0.02) : h < 0.5 ? vec3(0.6, 0.58, 0.55) : vec3(0.04, 0.10, 0.025) * (0.6 + h);
    col = mix(mix(vec3(0.075, 0.075, 0.03), flor, step(length(fract(vUv / 0.16) - 0.5), 0.42)), vec3(0.11, 0.09, 0.045), smoothstep(0.03, 0.09, px));
  } else if (k == ${MAT.MADERA}) col *= 0.82 + 0.36 * ruido(vec2(vXZ.x + vXZ.y, vRel.y * 9.0) * 6.0);
  else if (!suelo) col *= 1.0 + 0.14 * grano;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  if (suelo) N = vec3(0.0, 1.0, 0.0);
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * (suelo ? sombraSuelo(vRel) : sombraDe(vRel));
  vec3 amb = suelo ? uAmbient * cieloDe(vRel) : mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6) * (0.95 + 0.25 * N.y);
  float dif = max(dot(N, uSunDir), 0.0); if (k == ${MAT.HOJAS}) dif = 0.6 * dif + 0.25;
  vec3 c = col * (uSunColor * dif * shade + amb);
  if (k == ${MAT.AGUA}) { vec3 V = vRel / dist, r = reflect(V, vec3(0.0, 1.0, 0.0)); c = mix(vec3(0.02, 0.05, 0.05), skyColor(vec3(r.x, abs(r.y), r.z)), 0.25); }
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  if (k == ${MAT.VIDRIO}) c = mix(c, vec3(2.3, 1.95, 1.45), noche);
  else if (k != ${MAT.REJA}) c += col * vec3(1.0, 0.82, 0.55) * vLuz * noche * 1.5; // la luz de los faroles en el suelo
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// El halo del farol encendido: un cuadrado que mira a la cámara, aditivo, solo de noche (como en postes.js).
const HALO_VERT = /* glsl */ `
${COMMON_VERT}
uniform float uAlto; attribute vec3 iP;
varying vec2 vU; varying vec3 vRel;
void main() {
  vec3 wp = (modelMatrix * vec4(iP, 1.0)).xyz; vRel = wp - cameraPosition; vU = position.xy;
  vec4 v = viewMatrix * vec4(wp, 1.0); v.xy += position.xy * max(0.55, 2.0 * length(vRel) / (projectionMatrix[1][1] * uAlto)); v.z += 0.35;
  gl_Position = logDepth(projectionMatrix * v);
}`;
const HALO_FRAG = /* glsl */ `
${ATMOS_GLSL}
varying vec2 vU; varying vec3 vRel;
void main() {
  float r = length(vU), d = length(vRel); if (r > 1.0) discard;
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0), a = (0.5 * pow(1.0 - r, 3.0) + 0.4 * smoothstep(0.24, 0.05, r)) * noche * (1.0 - smoothstep(150.0, 220.0, d));
  vec3 paso = applyFog(vec3(1.0), cameraPosition.y, vRel, d) - applyFog(vec3(0.0), cameraPosition.y, vRel, d);
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a * clamp(paso, 0.0, 1.0), 1.0);
}`;

const clave = (i, j) => i * 65536 + j;
const mete = (mapa, x0, z0, x1, z1, lado, v) => {
  for (let i = Math.floor(x0 / lado); i <= Math.floor(x1 / lado); i++) for (let j = Math.floor(z0 / lado); j <= Math.floor(z1 / lado); j++) { const k = clave(i, j); let l = mapa.get(k); if (!l) mapa.set(k, (l = [])); l.push(v); }
};
// recorta un polígono convexo [x, z, …] contra un semiplano: lado·(p[eje] − v) ≥ 0
function corta(p, eje, v, lado) {
  const out = [];
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, a = lado * (p[i + eje] - v), b = lado * (p[j + eje] - v);
    if (a >= 0) out.push(p[i], p[i + 1]);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push(p[i] + (p[j] - p[i]) * t, p[i + 1] + (p[j + 1] - p[i + 1]) * t); }
  }
  return out;
}
const caja = (p, x0, z0, x1, z1) => corta(corta(corta(corta(p, 0, x0, 1), 0, x1, -1), 1, z0, 1), 1, z1, -1);
const LUZ = [2.3, 2.3, 2.3]; // color de las explanadas de maicillo (marca para el sombreador)

export class Plazas {
  constructor({ hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; this.q = liviano ? 1 : 0; this.R = ALCANCE[this.q];
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    this.trozos = new Trozos(VERTICES[this.q], [['position', 3, Float32Array], ['nor', 4, Int8Array, true], ['tinte', 4, Uint8Array, true], ['cuv', 2, Float32Array]], new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    // los halos
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.iP = new THREE.InstancedBufferAttribute(new Float32Array(HALOS * 3), 3); this.iP.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', this.iP); g.instanceCount = 0;
    this.alto = { value: 800 };
    this.halos = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, uAlto: this.alto }, vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halos.frustumCulled = false; this.halos.visible = false; this.halos.matrixAutoUpdate = false;
    this.sol = env.uSunDir;
    this.group = new THREE.Group(); this.group.name = 'plazas'; this.group.add(this.trozos.malla, this.halos);
    this.M = null; this.pidiendo = null;
    this.zonas = new Map(); this.cuadros = new Map(); this.tejas = new Map(); this.hechas = new Set(); this.solidos = new Map(); this.faroles = new Map(); this.suelos = new Map();
    this.cola = []; this.porPreparar = []; this.obra = null; this.cx = this.cz = this.ox = this.oz = 1e9; this.cambio = false; this.halosViejos = false; this.cuando = 0;
    this.omite = null; this.veredas = null; this.calles = null; this.canchas = null; this.estac = null; this.rieles = null; this.alLlegar = null;
    this.stats = { lugares: 0, tejas: 0, vertices: 0, peor: 0, sinLugar: 0, ms: [] };
    this._lista = fetch(new URL('../data/plazas/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (this.index = new Set(l)));
  }

  // Todo lo que hay que conectar con el resto del juego, para no repartirlo en main.js.
  engancha({ player, props, veredas, canchas, estac, rieles, armas, plazaNunoa, puentePiso, cuadra }) {
    this.veredas = veredas; this.calles = props.streets; this.canchas = canchas; this.estac = estac; this.rieles = rieles;
    this.omite = (x, z) => armas.dentro(x, z) || plazaNunoa.dentro(x, z) || puentePiso.pisado(x, z) || (!!cuadra && cuadra.tapa(x, z, true)); // ahí manda lo hecho a mano
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return this.choca(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = this.barre(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
    const matas = props.sinMatas; props.sinMatas = (x, z) => (!!matas && matas(x, z)) || this.ocupado(x, z); // los arbustos de una plaza son los suyos
    this.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 4, 7]); };
    // si llega una vereda o una cancha después de armado el suelo, se rehace
    const rehace = (o) => { if (!o) return; const antes = o.alCargar || o.alLlegar, k = o.alCargar ? 'alCargar' : 'alLlegar'; o[k] = (x0, z0, lado) => { antes?.(x0, z0, lado); this.rehaz(x0, z0, lado); }; };
    rehace(veredas); rehace(canchas); rehace(estac);
  }
  rehaz(x0, z0, lado) { for (const t of this.hechas) if (t.i * TEJA >= x0 - TEJA && t.i * TEJA < x0 + lado && t.j * TEJA >= z0 - TEJA && t.j * TEJA < z0 + lado) t.vieja = true; this.cambio = true; }

  // ---------- datos ----------
  _pide(key) {
    this.zonas.set(key, true);
    fetch(new URL(`../data/plazas/${key}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => {
        const [i, j] = key.split('_').map(Number), lugares = F.leer(b, i, j);
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const o of lugares) {
          mete(this.cuadros, o.x0, o.z0, o.x1, o.z1, CUADRO, o);
          if (!(o.marcas & F.SIN_SUELO)) mete(this.suelos, o.x0, o.z0, o.x1, o.z1, BUSCA * 4, o);
          x0 = Math.min(x0, o.x0); z0 = Math.min(z0, o.z0); x1 = Math.max(x1, o.x1); z1 = Math.max(z1, o.z1);
        }
        this.cambio = true;
        if (this.alLlegar && lugares.length) this.alLlegar(x0, z0, Math.max(x1 - x0, z1 - z0));
      })
      .catch((e) => { console.warn('[plazas]', key, e); this.zonas.delete(key); });
  }
  // ¿(x, z) está dentro de una plaza o parque con suelo propio?
  ocupado(x, z) {
    for (const o of this.suelos.get(clave(Math.floor(x / (BUSCA * 4)), Math.floor(z / (BUSCA * 4)))) || []) if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && enPoli(o.p, x, z)) return !(this.omite && this.omite(x, z));
    return false;
  }

  _teja(i, j) {
    const k = clave(i, j); let t = this.tejas.get(k);
    if (!t) this.tejas.set(k, (t = { i, j, x: (i + 0.5) * TEJA, z: (j + 0.5) * TEJA, lugares: [], cosas: [], tramos: [], muros: false, nivel: -1, quiere: -1, os: 0, ns: 0, d: 0, vieja: false }));
    return t;
  }
  // Un lugar se amuebla una sola vez, cuando queda cerca: sus cosas y líneas se reparten en baldosas.
  _prepara(o) {
    o.listo = true;
    const hechos = this.hechos?.(o); // pisos de hitos.js puestos dentro de esta plaza: ella sigue, con hoyos ahí
    if (!hechos && this.omite && (this.omite((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2))) return;
    let n = 0;
    const { cosas, lineas } = amuebla(o, () => { const v = (o.bits[n >> 3] >> (n & 7)) & 1; n++; return v === 1; });
    const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2, semilla = Math.floor(F.azar(cx, cz, 50) * 997);
    const L = o.lugar = { semilla, banca: semilla % 5 < 2 ? 0 : semilla % 5 < 4 ? 1 : 2, farol: semilla % 3, parque: o.clase === F.PARQUE };
    o.senderos = o.lineas.filter((l) => l.tipo <= F.ASFALTO);
    o.huecos = o.lineas.filter((l) => l.tipo === F.HOYO || l.tipo === F.AGUA).map((l) => l.p);
    if (hechos) o.huecos.push(...hechos);
    o.explanada = o.clase === F.PLAZA && F.azar(cx, cz, 51) < [0.14, 0.06, 0, 0][o.marcas >> 6];
    o.faroles = [];
    for (const c of cosas) {
      if (hechos && this.omite(c.x, c.z)) continue;
      const t = this._teja(Math.floor(c.x / TEJA), Math.floor(c.z / TEJA));
      t.cosas.push({ c, o });
      if (c.t === F.CIRCULO) o.circulo = [c.x, c.z, c.v / 10];
      if (c.t === F.FAROL) { o.faroles.push(c); mete(this.faroles, c.x, c.z, c.x, c.z, 8, c); }
      this._solido(c, L);
    }
    for (const l of [...o.senderos, ...lineas, ...o.lineas.filter((q) => q.tipo === F.AGUA)]) {
      let s = 0;
      for (let i = 2; i < l.p.length; i += 2) {
        const ax = l.p[i - 2], az = l.p[i - 1], bx = l.p[i], bz = l.p[i + 1], largo = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(largo / 6));
        for (let k = 0; k < m; k++) {
          const x0 = ax + ((bx - ax) * k) / m, z0 = az + ((bz - az) * k) / m, x1 = ax + ((bx - ax) * (k + 1)) / m, z1 = az + ((bz - az) * (k + 1)) / m;
          if (hechos && this.omite((x0 + x1) / 2, (z0 + z1) / 2)) continue;
          const t = this._teja(Math.floor((x0 + x1) / 2 / TEJA), Math.floor((z0 + z1) / 2 / TEJA));
          t.tramos.push({ l, ax: x0, az: z0, bx: x1, bz: z1, s: s + (largo * k) / m, o });
          if (l.tipo === F.MURO || l.tipo === F.REJA) { t.muros = true; this._choca(x0, z0, x1, z1, l.tipo === F.MURO ? 2.4 : l.ancho >= 0.15 ? 2.2 : 1, l.tipo === F.MURO ? 0.15 : 0.05); }
        }
        s += largo;
      }
    }
    if (!(o.marcas & F.SIN_SUELO)) {
      const v = []; for (let i = 0; i < o.p.length; i += 2) v.push(new THREE.Vector2(o.p[i] - o.x0, o.p[i + 1] - o.z0));
      for (const tri of THREE.ShapeUtils.triangulateShape(v, [])) {
        const p = [o.p[tri[0] * 2], o.p[tri[0] * 2 + 1], o.p[tri[1] * 2], o.p[tri[1] * 2 + 1], o.p[tri[2] * 2], o.p[tri[2] * 2 + 1]];
        const x0 = Math.min(p[0], p[2], p[4]), x1 = Math.max(p[0], p[2], p[4]), z0 = Math.min(p[1], p[3], p[5]), z1 = Math.max(p[1], p[3], p[5]);
        for (let i = Math.floor(x0 / TEJA); i <= Math.floor(x1 / TEJA); i++) for (let j = Math.floor(z0 / TEJA); j <= Math.floor(z1 / TEJA); j++) {
          if (!caja(p, i * TEJA, j * TEJA, (i + 1) * TEJA, (j + 1) * TEJA).length) continue;
          const t = this._teja(i, j);
          let e = t.lugares.find((q) => q.o === o); if (!e) t.lugares.push((e = { o, tri: [] }));
          e.tri.push(p);
        }
      }
    }
    this.stats.lugares++;
  }

  // ---------- armar una baldosa ----------
  _luz(x, z) {
    let v = 0;
    const i = Math.floor(x / 8), j = Math.floor(z / 8);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const c of this.faroles.get(clave(a, b)) || []) { const d = Math.hypot(c.x - x, c.z - z); if (d < 8) v += (1 - d / 8) ** 2; }
    return Math.min(1, v);
  }
  _hueco(o, x, z) {
    for (const p of o.huecos) if (enPoli(p, x, z)) return true;
    const s = this.calles && this.calles.nearest(x, z, 14); if (s && s.d < s.hw + 0.15) return true;
    return !!((this.veredas && this.veredas.en(x, z)) || (this.canchas && this.canchas.ocupado(x, z, false)) || (this.estac && this.estac.ocupado(x, z)) || (this.rieles && this.rieles.arbol(x, z)) || (this.omite && this.omite(x, z)));
  }
  // El suelo de un lugar dentro de una baldosa: el contorno cortado en cuadros que siguen el terreno; los que pisan algo se
  // parten en cuatro y lo que queda encima de calzada, vereda o piscina no se pone.
  *_suelo(M, t, e, nivel) {
    const o = e.o, lado = nivel === 0 ? 2 : 8, minimo = nivel === 0 ? 1 : 2, x0 = t.i * TEJA, z0 = t.j * TEJA, hf = this.hf;
    const mat = o.explanada ? MAT.MAICILLO : o.clase === F.PARQUE ? MAT.PARQUE : MAT.PASTO, col = o.explanada ? LUZ : [F.verdor(o), 0, 0], alza = o.marcas & F.ADENTRO ? 0.028 : 0.018;
    const alturas = new Map(), luces = new Map(), huecos = new Map();
    const llave = (x, z) => Math.round((x - x0) * 64) * 4096 + Math.round((z - z0) * 64);
    const alto = (x, z) => { const k = llave(x, z); let v = alturas.get(k); if (v === undefined) alturas.set(k, (v = hf.height(x, z, true) + alza)); return v; };
    const luz = (x, z) => { const k = llave(x, z); let v = luces.get(k); if (v === undefined) luces.set(k, (v = this._luz(x, z))); return v; };
    const hueco = (x, z) => { const k = llave(x, z); let v = huecos.get(k); if (v === undefined) huecos.set(k, (v = this._hueco(o, x, z))); return v; };
    const emite = (ax, az, s) => {
      for (const T of e.tri) {
        const p = caja(T, ax, az, ax + s, az + s); if (p.length < 6) continue;
        for (let i = 2; i + 3 < p.length; i += 2) {
          const q = [p[0], p[1], p[i], p[i + 1], p[i + 2], p[i + 3]];
          if (Math.abs((q[2] - q[0]) * (q[5] - q[1]) - (q[4] - q[0]) * (q[3] - q[1])) < 0.002) continue;
          for (let k = 0; k < 6; k += 2) M._v(q[k], alto(q[k], q[k + 1]), q[k + 1], 0, 1, 0, mat, col, luz(q[k], q[k + 1]), q[k], q[k + 1]);
        }
      }
    };
    const celda = (ax, az, s) => {
      if (s <= minimo) { if (!hueco(ax + s / 2, az + s / 2)) emite(ax, az, s); return; }
      const m = s * 0.12;
      if (!hueco(ax + s / 2, az + s / 2) && !hueco(ax + m, az + m) && !hueco(ax + s - m, az + m) && !hueco(ax + m, az + s - m) && !hueco(ax + s - m, az + s - m)) { emite(ax, az, s); return; }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) celda(ax + (i * s) / 2, az + (j * s) / 2, s / 2);
    };
    let ux0 = Infinity, uz0 = Infinity, ux1 = -Infinity, uz1 = -Infinity;
    for (const T of e.tri) for (let i = 0; i < 6; i += 2) { ux0 = Math.min(ux0, T[i]); ux1 = Math.max(ux1, T[i]); uz0 = Math.min(uz0, T[i + 1]); uz1 = Math.max(uz1, T[i + 1]); }
    let n = 0;
    for (let ax = x0; ax < x0 + TEJA; ax += lado) for (let az = z0; az < z0 + TEJA; az += lado) {
      if (ax >= ux1 || ax + lado <= ux0 || az >= uz1 || az + lado <= uz0) continue;
      celda(ax, az, lado);
      if (++n % 8 === 0) yield;
    }
  }
  *_arma(t, nivel) {
    const M = this.M; M.vacia(this.ox, this.oz);
    const origen = this.ox;
    if (nivel < 2) for (const e of t.lugares) { yield* this._suelo(M, t, e, nivel); yield; }
    const y = (x, z) => this.hf.height(x, z, true), luz = (x, z) => this._luz(x, z);
    const sobre = (x, z) => { const q = this.calles && this.calles.nearest(x, z, 14); return (!!q && q.d < q.hw + 0.1) || !!(this.veredas && this.veredas.en(x, z)); };
    const ctxDe = (o) => ({ y, luz, sobre, nivel, lugar: o.lugar, otros: o.senderos, circulo: o.circulo, nombre: o.nombre, escribe: (mm, texto, h, punto, col, l) => {
      const tmp = []; escribe(tmp, texto, h, punto, col, 0, 1.45);
      for (let i = 0; i < tmp.length; i += 10) mm._v(tmp[i], tmp[i + 1], tmp[i + 2], tmp[i + 3], tmp[i + 4], tmp[i + 5], MAT.LISO, col, 0.25, 0, 0);
    } });
    let n = 0, ctx = null, de = null;
    for (const q of t.tramos) {
      if (q.o !== de) ctx = ctxDe((de = q.o));
      if (q.l.tipo <= F.ASFALTO) { if (nivel < 2) G.sendero(M, q.l, q.ax, q.az, q.bx, q.bz, q.s, ctx); }
      else if (nivel < 2 || q.l.tipo === F.MURO || q.l.tipo === F.REJA) G.tramo(M, q.l, q.ax, q.az, q.bx, q.bz, q.s, ctx);
      if (++n % 4 === 0) yield;
    }
    if (nivel < 2) for (const q of t.cosas) {
      if (q.o !== de) ctx = ctxDe((de = q.o));
      if (q.c.t === F.CIRCULO) G.circulo(M, q.c, ctx); else G.cosa(M, q.c, ctx);
      if (++n % 4 === 0) yield;
    }
    if (origen !== this.ox) return;
    yield;
    this._escribe(t, nivel);
  }
  _escribe(t, nivel) {
    const M = this.M, n = M.vertices, T = this.trozos;
    if (t.ns) { T.suelta(t.os, t.ns); t.ns = 0; }
    t.nivel = nivel; t.vieja = false; this.hechas.add(t); this.halosViejos = true;
    if (!n) return;
    let k = T.pide(n);
    while (k < 0) { // no cabe: se suelta lo más lejano
      let peor = null; for (const q of this.hechas) if (q.ns && q.d > t.d + 1 && (!peor || q.d > peor.d)) peor = q;
      if (!peor) { this.stats.sinLugar++; return; }
      T.suelta(peor.os, peor.ns); peor.ns = 0; peor.nivel = -1; this.hechas.delete(peor);
      k = T.pide(n);
    }
    t.os = k; t.ns = n; T._tope();
    const [P, N, C, U] = T.at.map((a) => a.array), a = M.a;
    for (let i = 0, j = 0; i < n; i++, j += G.ANCHO_V) {
      const v = k + i;
      P[v * 3] = a[j]; P[v * 3 + 1] = a[j + 1]; P[v * 3 + 2] = a[j + 2];
      N[v * 4] = a[j + 3] * 127; N[v * 4 + 1] = a[j + 4] * 127; N[v * 4 + 2] = a[j + 5] * 127; N[v * 4 + 3] = a[j + 6];
      C[v * 4] = Math.sqrt(a[j + 7]) * 255; C[v * 4 + 1] = Math.sqrt(a[j + 8]) * 255; C[v * 4 + 2] = Math.sqrt(a[j + 9]) * 255; C[v * 4 + 3] = a[j + 6] === MAT.REJA ? (a[j + 10] / 4) * 255 : Math.min(1, a[j + 10]) * 255;
      U[v * 2] = a[j + 11]; U[v * 2 + 1] = a[j + 12];
    }
    T.sube(k, n);
  }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.index) return;
    if (!this.M) { this.pidiendo ||= carga().then(() => { this.M = new G.Molde(); this.cambio = true; }).catch((e) => { console.warn('[plazas]', e); this.pidiendo = null; }); return; }
    const x = camera.position.x, z = camera.position.z, t0 = performance.now();
    this.alto.value = window.innerHeight;
    this.halos.visible = this.sol.value.y < 0.156 && this.halos.geometry.instanceCount > 0;
    const fin = t0 + turno.pide('plazas', PLAZO, this.cola.length && this.cola[this.cola.length - 1].d < 60 ? 2 : 1);
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER) this._revisa(x, z);
    else if (this.porPreparar.length) { do this._prepara(this.porPreparar.pop()); while (this.porPreparar.length && performance.now() < fin); if (!this.porPreparar.length) this.cambio = true; }
    else if (this.obra || this.cola.length) this._avanza(fin);
    else if (this.halosViejos) this._halos();
    else return;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
    if (this.stats.ms.length < 4000) this.stats.ms.push(t);
  }
  _revisa(x, z) {
    this.cx = x; this.cz = z; this.cambio = false;
    const [r0, r1, r2] = this.R, lejos = r2 + 64;
    for (let i = Math.floor((x - lejos - 700) / F.ZONA); i <= Math.floor((x + lejos + 700) / F.ZONA); i++) for (let j = Math.floor((z - lejos - 700) / F.ZONA); j <= Math.floor((z + lejos + 700) / F.ZONA); j++) { const k = i + '_' + j; if (this.index.has(k) && !this.zonas.has(k)) this._pide(k); }
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se arma otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const t of this.hechas) { t.ns = 0; t.nivel = -1; }
      this.hechas.clear(); this.obra = null; this.trozos.vacia();
      for (const m of [this.trozos.malla, this.halos]) { m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix); }
      this.halos.geometry.instanceCount = 0;
    }
    // lugares a la vista que faltan amueblar: lo cercano primero
    const falta = new Map();
    for (let i = Math.floor((x - lejos) / CUADRO); i <= Math.floor((x + lejos) / CUADRO); i++) for (let j = Math.floor((z - lejos) / CUADRO); j <= Math.floor((z + lejos) / CUADRO); j++) {
      for (const o of this.cuadros.get(clave(i, j)) || []) if (!o.listo && !falta.has(o)) { const d = Math.hypot(Math.max(o.x0 - x, 0, x - o.x1), Math.max(o.z0 - z, 0, z - o.z1)); if (d < lejos) falta.set(o, d); }
    }
    this.porPreparar = [...falta.keys()].sort((a, b) => falta.get(b) - falta.get(a));
    // baldosas: cuáles sobran y cuáles cambian de nivel
    const nivel = (t) => {
      const d = (t.d = Math.hypot(t.x - x, t.z - z)), k = (n) => (t.nivel === n ? 8 : 0); // margen para no rehacer al ir y volver
      return d < r0 + k(0) ? 0 : d < r1 + k(1) ? 1 : d < r2 + k(2) && t.muros ? 2 : -1;
    };
    for (const t of this.hechas) if (nivel(t) < 0) { if (t.ns) this.trozos.suelta(t.os, t.ns); t.ns = 0; t.nivel = -1; this.hechas.delete(t); this.halosViejos = true; }
    const cola = [];
    for (let i = Math.floor((x - r2) / TEJA); i <= Math.floor((x + r2) / TEJA); i++) for (let j = Math.floor((z - r2) / TEJA); j <= Math.floor((z + r2) / TEJA); j++) {
      const t = this.tejas.get(clave(i, j)); if (!t) continue;
      const n = nivel(t);
      if (n >= 0 && (n !== t.nivel || t.vieja)) { t.quiere = n; cola.push(t); }
    }
    cola.sort((a, b) => b.d - a.d); this.cola = cola; // se saca del final: primero lo cercano
  }
  _avanza(fin) {
    do {
      if (!this.obra) {
        const t = this.cola.pop(); if (!t) break;
        if (t.quiere < 2 && t.lugares.length && this.veredas && this.veredas.faltan(t.i * TEJA, t.j * TEJA, TEJA)) continue; // cuando lleguen, se revisa
        this.obra = this._arma(t, t.quiere);
      }
      if (this.obra.next().done) this.obra = null;
    } while (performance.now() < fin);
    this.stats.tejas = this.hechas.size; this.stats.vertices = this.trozos.tope;
  }
  _halos() {
    this.halosViejos = false;
    const P = this.iP.array, l = [];
    for (const t of this.hechas) if (t.nivel < 2) for (const q of t.cosas) if (q.c.t === F.FAROL) l.push([t.d, q.c, q.o.lugar]);
    l.sort((a, b) => a[0] - b[0]);
    const n = Math.min(HALOS, l.length);
    for (let i = 0; i < n; i++) {
      const [, c, L] = l[i], alto = c.v === 1 || L.parque ? 5.4 : 3.6 + (L.semilla % 5) * 0.2;
      P[i * 3] = c.x - this.ox; P[i * 3 + 1] = this.hf.height(c.x, c.z, true) + alto + 0.2; P[i * 3 + 2] = c.z - this.oz;
    }
    this.iP.clearUpdateRanges(); this.iP.addUpdateRange(0, Math.max(1, n) * 3); this.iP.needsUpdate = true; this.halos.geometry.instanceCount = n;
  }

  // ---------- choques ----------
  _choca(ax, az, bx, bz, alto, r) { mete(this.solidos, Math.min(ax, bx) - 1, Math.min(az, bz) - 1, Math.max(ax, bx) + 1, Math.max(az, bz) + 1, BUSCA, [ax, az, bx, bz, alto, r]); }
  _solido(c, L) {
    const u = [Math.cos(c.a), Math.sin(c.a)], v = [-u[1], u[0]];
    const P = (a, b) => [c.x + u[0] * a + v[0] * b, c.z + u[1] * a + v[1] * b];
    const raya = (a0, b0, a1, b1, alto, r) => this._choca(...P(a0, b0), ...P(a1, b1), alto, r);
    const punto = (alto, r) => raya(0, 0, 0, 0, alto, r);
    switch (c.t) {
      case F.BANCA: raya(-0.75, -0.03, 0.75, -0.03, 0.8, 0.24); break;
      case F.ESCANO: raya(-c.L / 2 + 0.2, 0, c.L / 2 - 0.2, 0, 0.5, 0.3); break;
      case F.FAROL: punto(3.5, 0.1); break;
      case F.BASURERO: punto(1, 0.22); break;
      case F.MACETERO: punto(0.9, 0.66); break;
      case F.MEDIDOR: punto(1.1, 0.3); break;
      case F.LETRERO: raya(-0.75, 0, 0.75, 0, 1.7, 0.07); break;
      case F.BEBEDERO: punto(0.95, 0.18); break;
      case F.MESA: raya(-0.6, 0, 0.6, 0, 0.75, 0.7); break;
      case F.BANO: { const a = c.L / 2, b = c.W / 2; raya(-a, -b, a, -b, 2.7, 0.05); raya(a, -b, a, b, 2.7, 0.05); raya(a, b, -a, b, 2.7, 0.05); raya(-a, b, -a, -b, 2.7, 0.05); break; }
      case F.TECHO: { const nu = Math.max(1, Math.round(c.L / 3.5)); for (let i = 0; i <= nu; i++) for (const b of [-c.W / 2 + 0.15, c.W / 2 - 0.15]) { const a = -c.L / 2 + 0.15 + (i * (c.L - 0.3)) / nu; raya(a, b, a, b, 2.6, 0.1); } break; }
      case F.CANTERO: { const a = c.L / 2, b = c.W / 2; raya(-a, -b, a, -b, 0.3, 0.05); raya(a, -b, a, b, 0.3, 0.05); raya(a, b, -a, b, 0.3, 0.05); raya(-a, b, -a, -b, 0.3, 0.05); break; }
    }
  }
  // Corrige (x, z) para que un cuerpo de radio r no atraviese muros, rejas ni bancas; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const l = this.solidos.get(clave(Math.floor(x / BUSCA), Math.floor(z / BUSCA))), p = [x, z];
    if (l) for (const s of l) {
      const ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((p[0] - s[0]) * ex + (p[1] - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      const dx = p[0] - s[0] - ex * u, dz = p[1] - s[1] - ez * u, d = Math.hypot(dx, dz), lim = r + s[5];
      if (d >= lim || d < 1e-4) continue;
      const suelo = this.hf.height(s[0] + ex * u, s[1] + ez * u, true);
      if (y > suelo + s[4] + 0.1 || y < suelo - 1.5) continue;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    }
    return p;
  }
  // Primer muro o reja que cruza el trayecto, para no atravesarlos en un cuadro largo. null si va libre.
  barre(x, z, y, qx, qz) {
    const largo = Math.hypot(qx - x, qz - z); if (largo < 0.3 || largo > 60) return null;
    let f = 2, nx = 0, nz = 0;
    for (let k = 0, n = Math.ceil(largo / BUSCA); k <= n; k++) {
      const l = this.solidos.get(clave(Math.floor((x + ((qx - x) * k) / Math.max(1, n)) / BUSCA), Math.floor((z + ((qz - z) * k) / Math.max(1, n)) / BUSCA)));
      if (l) for (const s of l) {
        const ex = s[2] - s[0], ez = s[3] - s[1], den = (qx - x) * ez - (qz - z) * ex;
        if (s[4] < 1 || Math.abs(den) < 1e-9) continue;
        const t = ((s[0] - x) * ez - (s[1] - z) * ex) / den, u = ((s[0] - x) * (qz - z) - (s[1] - z) * (qx - x)) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1 || t >= f) continue;
        const suelo = this.hf.height(s[0] + ex * u, s[1] + ez * u, true);
        if (y > suelo + s[4] + 0.1 || y < suelo - 1.5) continue;
        const m = Math.hypot(ex, ez), g = den > 0 ? 1 : -1; f = t; nx = (-ez / m) * g; nz = (ex / m) * g;
      }
    }
    if (f > 1) return null;
    if (nx * (qx - x) + nz * (qz - z) > 0) { nx = -nx; nz = -nz; }
    return { x: x + (qx - x) * f + nx * 0.34, z: z + (qz - z) * f + nz * 0.34, nx, nz };
  }
}
