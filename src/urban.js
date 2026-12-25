// Santiago a nivel de calle (piloto: el centro). Reemplaza, dentro de un rectángulo, el terreno pintado y las casas-caja por
// la ciudad misma: calzada con el ancho de sus pistas, soleras, veredas, paseos, áreas verdes, demarcación, mobiliario y cada
// edificio con su huella completa y su altura. Los datos salen de tools/build_centro.py (data/urban/centro.json).
//
// El suelo corregido (sin techos) entra antes, en el DEM mismo (worker.js), así que terreno, física y sombras parten de la
// misma cota. Aquí todo se apoya en hf.base(): la calzada va a esa cota y lo demás 15 cm más arriba. El terreno normal se
// hunde un poco bajo el rectángulo (carve.js, `flat`) para que nunca asome.
//
// Se ve igual desde la vereda que desde un cerro: es la misma malla, partida en trozos de ~150 m. Cerca, la profundidad se
// escribe por píxel (un muro de 50 m pegado a la cámara no tolera la profundidad logarítmica por vértice); lejos, por vértice.
import * as THREE from 'three';
import { ATMOS_GLSL } from './shaders.js';

const R = 0.5;          // m por celda de las rejillas de consulta (qué hay en cada punto)
const TROZO = 152;      // m: lado de cada trozo de malla
const CERCA = 330;      // m: bajo esta distancia, profundidad por píxel
const SR = 2;           // m por celda de la textura de sombras
export const DROP = 0.35; // m que se hunde el terreno bajo la ciudad
// Orden = código en la rejilla y en el shader.
const CAPAS = ['nada', 'calzada', 'vereda', 'paseo', 'verde', 'agua', 'servicio', 'interior'];
const TRANSITABLE = [0, 1, 1, 1, 1, 0, 1, 0]; // capas que cuentan como vía pública: hacia ellas miran los locales

const VERT = /* glsl */ `
attribute vec4 aA; // u y v en metros (muro), largo del paño, alto del edificio
attribute vec4 aB; // tipo de superficie, semilla, estilo, paño: 0 a patio, 1 a la calle, 2 + altura del vecino (m) si es medianero
uniform float uLogF;
varying vec3 vRel, vN, vW;
varying vec4 vA, vB;
#ifdef FRAGDEPTH
varying float vZ;
#endif
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vW = position; vRel = wp - cameraPosition; vN = normal; vA = aA; vB = aB;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Se adelanta un pelo en profundidad (0,3 %): a kilómetros, la malla gruesa del relieve no la tapa. La demarcación, algo más.
  float k = aB.x > 8.5 && aB.x < 9.5 ? 0.9955 : 0.997;
  #ifdef FRAGDEPTH
    vZ = 1.0 + gl_Position.w * k;
  #else
    gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w * k)) * uLogF - 1.0) * gl_Position.w;
  #endif
}`;

const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uNight, uLogF;
uniform sampler2D uNoise, uCoreAlb, uSombra;
uniform vec2 uCoreSize, uOrig, uTam;
uniform sampler2DArray uSat;
uniform vec4 uSatA[3];
uniform vec3 uSatB[3];
varying vec3 vRel, vN, vW;
varying vec4 vA, vB;
#ifdef FRAGDEPTH
varying float vZ;
#endif
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float linea(float x, float w) { float f = fwidth(x); return (1.0 - smoothstep(w, w + f, abs(x))) * (1.0 - smoothstep(0.3, 1.0, f)); }
// Junta de una trama de baldosas; se desvanece sola cuando la trama ya no cabe en un píxel.
float junta(vec2 p, float w) { vec2 q = abs(fract(p) - 0.5), f = fwidth(p); vec2 l = smoothstep(vec2(0.5 - w) - f, vec2(0.5 - w), q); return max(l.x, l.y) * (1.0 - smoothstep(0.15, 0.6, max(f.x, f.y))); }
vec4 foto(vec2 rel, float lod) { // color de la imagen satelital en ese punto (techos y patios)
  for (int i = 0; i < 2; i++) if (uSatB[i].z > 0.5) {
    vec2 dt = rel * uSatA[i].zw, q = abs(dt + uSatB[i].xy);
    if (max(q.x, q.y) < 3.4) { vec4 s = textureLod(uSat, vec3((uSatA[i].xy + dt) / 8.0, float(i)), max(0.0, lod - 2.0 * float(i))); if (s.a > 0.9) return vec4(s.rgb / s.a, 1.0); }
  }
  return vec4(0.0);
}
vec3 piedra(float s) { // tonos de fachada del centro: estucos, piedra y hormigón
  float k = floor(s * 9.0);
  return 0.82 * (k < 1.0 ? vec3(0.52, 0.48, 0.41) : k < 2.0 ? vec3(0.44, 0.40, 0.34) : k < 3.0 ? vec3(0.56, 0.53, 0.47) : k < 4.0 ? vec3(0.37, 0.35, 0.32) : k < 5.0 ? vec3(0.49, 0.42, 0.31)
    : k < 6.0 ? vec3(0.42, 0.41, 0.39) : k < 7.0 ? vec3(0.58, 0.55, 0.50) : k < 8.0 ? vec3(0.45, 0.36, 0.28) : vec3(0.33, 0.32, 0.30));
}
void main() {
  float tipo = vB.x, seed = vB.y, dist = length(vRel), lit = 0.0, espejo = 0.0;
  vec3 N = normalize(vN), V = vRel / dist, col = vec3(0.4);
  vec2 xz = vW.xz;
  vec4 n0 = texture2D(uNoise, xz / 37.0), n1 = texture2D(uNoise, xz / 5.3);
  float mancha = n0.w * 0.6 + n1.w * 0.4;
  vec2 suv = (xz + (tipo > 10.5 && tipo < 11.5 ? N.xz * 1.7 : vec2(0.0))) / uTam;
  float sombra = 1.0, abierto = 1.0;
  if (all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) {
    float tope = textureLod(uSombra, suv, 0.0).r; sombra = smoothstep(-0.8, 0.8, vW.y - tope);
    float med = textureLod(uSombra, suv, 4.0).g; abierto = 1.0 - 0.58 * clamp((med - vW.y) / 24.0, 0.0, 1.0);
  }
  if (tipo < 1.5) {          // calzada
    col = vec3(0.062, 0.062, 0.066) * (1.0 + 0.30 * mancha + 0.10 * n1.x);
    col = mix(col, vec3(0.040), smoothstep(0.35, 0.6, n0.w) * 0.35);
  } else if (tipo < 2.5) {   // vereda: baldosa gris de 40 cm
    vec2 p = xz / 0.4;
    col = vec3(0.195, 0.190, 0.180) * (1.0 + 0.16 * mancha) * (0.95 + 0.10 * h2(floor(p)) * (1.0 - smoothstep(0.2, 0.8, fwidth(p.x))));
    col *= 1.0 - 0.32 * junta(p, 0.03);
  } else if (tipo < 3.5) {   // paseo: pastelones claros con franjas oscuras
    vec2 p = xz / vec2(0.6, 0.6); vec2 b = abs(fract(xz / 6.0) - 0.5);
    float franja = max(smoothstep(0.44, 0.45, b.x), smoothstep(0.44, 0.45, b.y)) * (1.0 - smoothstep(60.0, 260.0, dist));
    col = mix(vec3(0.255, 0.235, 0.205), vec3(0.135, 0.122, 0.112), franja * 0.75) * (1.0 + 0.14 * mancha) * (0.93 + 0.14 * h2(floor(p)) * (1.0 - smoothstep(0.2, 0.8, fwidth(p.x))));
    col *= 1.0 - 0.30 * junta(p, 0.02);
  } else if (tipo < 4.5) {   // pasto regado
    col = mix(vec3(0.026, 0.052, 0.014), vec3(0.058, 0.082, 0.026), clamp(0.5 + mancha + n1.x * 0.4, 0.0, 1.0));
  } else if (tipo < 5.5) {   // agua de piletas
    vec3 nn = normalize(vec3(n1.y * 0.02, 1.0, n1.z * 0.02)); col = vec3(0.03, 0.07, 0.08); espejo = 0.45; N = nn;
  } else if (tipo < 6.5) {   // pasajes y accesos de servicio
    col = vec3(0.14, 0.138, 0.134) * (1.0 + 0.3 * mancha);
  } else if (tipo < 7.5) {   // interior de manzana
    vec4 f = foto(vRel.xz, 1.0); col = vec3(0.15, 0.143, 0.132) * (1.0 + 0.25 * mancha);
    if (f.a > 0.5) col = mix(col, f.rgb, 0.55);
  } else if (tipo < 8.5) {   // solera
    col = vec3(0.36, 0.355, 0.34) * (1.0 + 0.2 * mancha);
  } else if (tipo < 9.5) {   // demarcación, gastada
    col = mix(vB.z > 0.5 ? vec3(0.55, 0.38, 0.05) : vec3(0.56, 0.56, 0.54), vec3(0.1), clamp(0.18 + 0.5 * n1.w + 0.3 * n1.x, 0.0, 0.6)); N = vec3(0.0, 1.0, 0.0);
  } else if (tipo < 10.5) {  // techo: el color sale de la foto, borroneado, porque la imagen no calza exacto en lo alto
    vec4 f = foto(vRel.xz, 1.5); vec3 base = mix(vec3(0.20, 0.195, 0.19), vec3(0.34, 0.32, 0.30), h1(seed * 31.0));
    vec3 lejos = texture2D(uCoreAlb, (xz + uOrig) / uCoreSize).rgb;
    vec3 ft = mix(vec3(dot(f.rgb, vec3(0.3, 0.55, 0.15))), f.rgb, 0.7) * 0.72; // apagada: la foto ya trae su propia luz
    col = f.a > 0.5 ? mix(base, ft, 0.55) : mix(base, lejos * 0.8, 0.35);
    col *= 0.94 + 0.12 * n1.w;
  } else if (tipo < 11.5) {  // muro
    float u = vA.x, v = vA.y, L = vA.z, H = vA.w, est = vB.z, pano = vB.w;
    float calle = step(0.5, pano) * step(pano, 1.5), medianero = step(1.5, pano) * step(v, pano - 2.0);
    float pb = est > 1.5 ? 0.0 : calle * min(3.9, H * 0.7);        // planta baja comercial
    float nf = max(1.0, floor((H - pb) / (est > 1.5 ? 4.8 : 3.05) + 0.35)), alto = (H - pb) / nf;
    float mod_ = est > 1.5 ? 3.6 : 2.3 + 1.9 * h1(seed * 17.0), nm = max(1.0, floor(L / mod_ + 0.5)), an = L / nm;
    vec2 c = vec2(u / an, (v - pb) / alto), id = floor(c), f = fract(c);
    float fw = max(fwidth(c.x), fwidth(c.y)), aa = 1.0 - smoothstep(0.35, 1.1, fw);
    float rnd = h2(id + seed * 91.0), fam = h1(seed * 53.0);
    col = piedra(h1(seed * 7.0)) * (0.94 + 0.12 * n1.w); if (est > 1.5) col = vec3(0.56, 0.525, 0.455) * (0.94 + 0.12 * n1.w);
    // chorreo y hollín: más oscuro bajo cornisas y hacia abajo
    col *= 0.90 + 0.10 * smoothstep(0.0, 9.0, v) + 0.05 * texture2D(uNoise, vec2(u / 9.0, v / 60.0)).w;
    float fres = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
    // En un cañón el vidrio refleja el edificio de enfrente; el cielo, solo mirando hacia arriba o desde lejos.
    vec3 rf = reflect(V, N), enfrente = vec3(0.20, 0.185, 0.165) * (0.22 * uSunColor * max(uSunDir.y, 0.0) + uAmbient);
    vec3 cielo = mix(enfrente, skyColor(rf), smoothstep(0.12, 0.55, rf.y + (abierto - 0.6) * 0.5));
    vec3 vidrio = mix(vec3(0.030, 0.038, 0.045), vec3(0.16, 0.15, 0.13), step(0.6, rnd) * 0.7) + cielo * (0.10 + 0.55 * fres);
    float win = 0.0, marco = 0.0, prof = 0.0;
    if (v > pb && v < H && medianero < 0.5) {
      vec2 a, b; float corrido = 0.0;
      if (est > 2.5) { a = vec2(0.38, 0.22); b = vec2(0.62, 0.80); }                                     // iglesia: ventanas altas y pocas
      else if (est > 1.5) { a = vec2(0.31, 0.18); b = vec2(0.69, 0.80); }                                 // palacio
      else if (est > 0.5) { a = vec2(0.03, 0.05); b = vec2(0.97, 0.96); }                                 // muro cortina
      else if (H < 17.0) { a = vec2(0.27, 0.12 + 0.12 * fam); b = vec2(0.73, 0.82); }                     // fachada continua antigua: ventana vertical
      else if (fam < 0.38) { a = vec2(-0.1, 0.34); b = vec2(1.1, 0.80); corrido = 1.0; }                  // ventana corrida
      else if (fam < 0.72) { a = vec2(0.15, 0.30); b = vec2(0.85, 0.80); }                                // retícula
      else { a = vec2(0.08, 0.10); b = vec2(0.92, 0.84); }                                                // paño amplio, casi balcón
      vec2 m = step(a, f) * step(f, b); win = m.x * m.y;
      vec2 e = fwidth(c) + vec2(0.05 / an, 0.05 / alto) * 1.4;
      vec2 m2 = step(a - e, f) * step(f, b + e); marco = m2.x * m2.y - win;
      prof = win * (1.0 - smoothstep(0.0, 0.16, b.y - f.y));                                              // sombra del dintel: da espesor al muro
      if (corrido > 0.5) win *= 1.0 - linea((fract(u / 1.5) - 0.5) * 1.5, 0.04);
      if (est < 0.5 && H < 17.0) win *= 1.0 - linea((f.x - 0.5) * an, 0.035);                             // hojas de la ventana
      if (est > 0.5 && est < 1.5) { vidrio = mix(vec3(0.05, 0.08, 0.10), vec3(0.07, 0.11, 0.12), rnd) + cielo * (0.22 + 0.6 * fres); }
      float prom = clamp((min(b.x, 1.0) - max(a.x, 0.0)) * (b.y - a.y), 0.0, 1.0);                        // de lejos: el promedio de la fachada
      win = mix(prom, win, aa); marco *= aa; prof *= aa;
      // losas, cornisas y balcones
      float losa = 1.0 - smoothstep(0.0, 0.11 + fwidth(c.y), min(f.y, 1.0 - f.y));
      if (est < 0.5) col = mix(col, col * (H < 17.0 ? 1.16 : fam > 0.72 ? 0.70 : 0.86), losa * aa * 0.8);
      if (est > 1.5) col = mix(col, col * 1.18, losa * aa);
      col = mix(col, col * 1.22, marco);
      col = mix(col, vidrio * (1.0 - 0.55 * prof), win);
      espejo = 0.0; lit = win * step(0.60, rnd) * step(0.02, uNight);
    }
    // coronación
    float cor = smoothstep(H - 0.75, H - 0.70, v); if (medianero < 0.5) col = mix(col, col * 1.12, cor * step(est, 2.5));
    if (pb > 0.0 && v < pb) { // locales: vitrina o cortina metálica, y encima la franja del letrero
      float wl = 4.6, k = max(1.0, floor(L / wl + 0.5)), lw = L / k, id2 = floor(u / lw), fx = fract(u / lw), r = h2(vec2(id2, seed * 77.0)), nit = 1.0 - smoothstep(0.03, 0.25, fwidth(fx));
      vec3 zoc = col * 0.72; float vano = step(0.05, fx) * step(fx, 0.95) * step(0.12, v) * step(v, pb - 0.95);
      vec3 vit = vec3(0.035, 0.036, 0.038) + cielo * (0.08 + 0.5 * fres) + vec3(0.10, 0.085, 0.06) * step(0.3, r) * (0.6 + 0.4 * n1.w);
      vit *= 1.0 - 0.7 * linea((fract(fx * 3.0) - 0.5) * lw / 3.0, 0.03);
      if (r < 0.22) vit = vec3(0.24, 0.245, 0.25) * (0.82 + 0.18 * sin(v * 42.0) * (1.0 - smoothstep(0.02, 0.10, fwidth(v))));                       // cortina bajada
      vec3 let_ = r < 0.35 ? vec3(0.42, 0.05, 0.04) : r < 0.5 ? vec3(0.04, 0.10, 0.30) : r < 0.62 ? vec3(0.50, 0.36, 0.04) : r < 0.74 ? vec3(0.04, 0.20, 0.10) : r < 0.88 ? vec3(0.50, 0.49, 0.46) : vec3(0.05);
      float band = step(pb - 0.85, v) * step(v, pb - 0.20) * step(0.05, fx) * step(fx, 0.95);
      vec3 pbC = mix(mix(zoc, vit, vano), mix(let_, col, 0.35), band);
      col = mix(mix(zoc, vit, 0.5), pbC, max(nit, 0.35)); lit = vano * step(0.22, r) * 0.8;
    }
    if (medianero > 0.5) col *= 0.80 + 0.12 * texture2D(uNoise, vec2(u, v) / 21.0).w;
  } else col = vec3(vB.y, vB.z, vB.w); // mobiliario: color propio

  // Luz: sol con la sombra de los edificios, cielo tapado según lo hondo del cañón, y algo de rebote.
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.68 + 0.32 * N.y) * abierto;
  vec3 c = col * (uSunColor * ndl * sombra + amb + uSunColor * vec3(1.0, 0.93, 0.82) * 0.12 * max(uSunDir.y, 0.0) * (1.0 - 0.4 * N.y) * (0.35 + 0.65 * abierto));
  if (espejo > 0.0) c += skyColor(reflect(V, N)) * espejo;
  c += vec3(1.0, 0.74, 0.42) * lit * uNight * 0.75;
  if (tipo < 8.5) c += vec3(1.0, 0.70, 0.38) * col * uNight * 0.35;
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #ifdef FRAGDEPTH
    gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Acumulador de vértices: posición, normal, aA y aB.
class Malla {
  constructor() { this.p = []; this.n = []; this.a = []; this.b = []; }
  v(x, y, z, n, a0, a1, a2, a3, b0, b1, b2, b3) { this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.a.push(a0, a1, a2, a3); this.b.push(b0, b1, b2, b3); }
  caja(x, y, z, lx, ly, lz, rot, c) { // caja sólida de color propio; (x, y, z) es el centro de su base
    const co = Math.cos(rot), si = Math.sin(rot), P = (i, j, k) => [x + (co * i * lx + si * k * lz) / 2, y + j * ly, z + (-si * i * lx + co * k * lz) / 2];
    const cara = (q, n) => { const m = [co * n[0] + si * n[2], n[1], -si * n[0] + co * n[2]]; for (const t of [0, 1, 2, 0, 2, 3]) this.v(q[t][0], q[t][1], q[t][2], m, 0, 0, 0, 0, 12, c[0], c[1], c[2]); };
    cara([P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1)], [0, 0, 1]); cara([P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1)], [0, 0, -1]);
    cara([P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1)], [1, 0, 0]); cara([P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1)], [-1, 0, 0]);
    cara([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [0, 1, 0]);
  }
  geo() {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('aA', F(this.a, 4)); g.setAttribute('aB', F(this.b, 4));
    g.computeBoundingSphere(); return g;
  }
}
const areaDe = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

export class Urban {
  constructor({ data, hf, manifest, env, noise, coreAlb }) {
    const [x0, z0, x1, z1] = data.rect;
    Object.assign(this, { x0, z0, x1, z1, W: x1 - x0, H: z1 - z0, hf, alza: data.solera, group: new THREE.Group() });
    const U = data.u, pts = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / U, r[i + 1] / U]); return o; };
    this.nx = Math.ceil(this.W / R); this.nz = Math.ceil(this.H / R);
    this.capa = new Uint8Array(this.nx * this.nz);
    this.sat = { uSat: { value: null }, uSatA: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uSatB: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } };

    // --- rejillas: qué capa y qué edificio hay en cada medio metro
    const capas = {}; for (const k in data.capas) capas[k] = data.capas[k].map((p) => p.map(pts));
    CAPAS.forEach((k, id) => { for (const p of capas[k] || []) this._rellena(p, this.capa, id); });
    this.b = data.edificios.map(([alto, estilo, fuente, nombre, rings]) => ({ alto, estilo, fuente, nombre, rings: rings.map(pts) }));
    this.b.forEach((b, i) => {
      let lo = Infinity, s = 0, n = 0; for (const [x, z] of b.rings[0]) { const y = this.cota(x, z); lo = Math.min(lo, y); s += y; n++; }
      b.piso = lo; b.techo = s / n + b.alto + this.alza; b.seed = ((i * 0.61803399) % 1) * 0.98 + 0.01;
    });
    // Donde dos huellas se pisan manda la más alta, que es la que se ve: así nadie queda parado en el techo bajo, dentro de la otra.
    // La rejilla de edificios es más grande que la de capas: cubre también lo que las huellas del borde se salen del rectángulo.
    this.asoma = 0; for (const b of this.b) for (const [x, z] of b.rings[0]) this.asoma = Math.max(this.asoma, -x, -z, x - this.W, z - this.H); // m
    this.em = Math.ceil(this.asoma / R) + 1; this.enx = this.nx + 2 * this.em; this.edif = new Uint16Array(this.enx * (this.nz + 2 * this.em));
    this.b.map((b, i) => i).sort((p, q) => this.b[p].techo - this.b[q].techo || p - q).forEach((i) => this._rellena(this.b[i].rings, this.edif, i + 1, this.em));
    this.cima = this.b.reduce((m, b) => Math.max(m, b.techo), -Infinity);
    this.segs = new Map(); // muros por celda de 8 m, para chocar y para colgar letreros

    const ncx = Math.ceil(this.W / TROZO), ncz = Math.ceil(this.H / TROZO), M = Array.from({ length: ncx * ncz }, () => new Malla());
    const en = (x, z) => M[Math.min(ncz - 1, Math.max(0, Math.floor(z / TROZO))) * ncx + Math.min(ncx - 1, Math.max(0, Math.floor(x / TROZO)))];
    this._suelo(capas, data, en, U); this._edificios(en); this._mobiliario(data, en, U);

    // --- sombras: rejilla de 2 m con el tope de la sombra (r) y la altura de lo construido (g)
    this.sx = Math.ceil(this.W / SR); this.sz = Math.ceil(this.H / SR); const ns = this.sx * this.sz;
    let y0 = Infinity; for (const b of this.b) y0 = Math.min(y0, b.piso);
    this.y0 = Math.floor(y0) - 2; this.alt = new Float32Array(ns); this.tope = new Float32Array(ns); this.sdat = new Uint16Array(ns * 2);
    for (let j = 0, k = 0; j < this.sz; j++) for (let i = 0; i < this.sx; i++, k++) {
      const x = (i + 0.5) * SR, z = (j + 0.5) * SR, e = this._edif(x, z);
      this.alt[k] = (e ? this.b[e - 1].techo : this.cota(x, z)) - this.y0; this.sdat[k * 2 + 1] = THREE.DataUtils.toHalfFloat(this.alt[k]);
    }
    this.stex = new THREE.DataTexture(this.sdat, this.sx, this.sz, THREE.RGFormat, THREE.HalfFloatType);
    this.stex.minFilter = THREE.LinearMipmapLinearFilter; this.stex.magFilter = THREE.LinearFilter; this.stex.generateMipmaps = true; this.sol = new THREE.Vector3();

    this.uniforms = { ...env, ...this.sat, uNight: { value: 0 }, uNoise: { value: noise }, uCoreAlb: { value: coreAlb }, uSombra: { value: this.stex },
      uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uOrig: { value: new THREE.Vector2(x0, z0) }, uTam: { value: new THREE.Vector2(this.sx * SR, this.sz * SR) } };
    const mat = (defines) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, defines, side: THREE.FrontSide });
    this.mats = [mat({ FRAGDEPTH: 1 }), mat({})]; this.env = env; this.tris = 0; this.trozos = [];
    for (const m of M) {
      if (!m.p.length) continue;
      for (let k = 1; k < m.p.length; k += 3) m.p[k] -= this.y0;
      const mesh = new THREE.Mesh(m.geo(), this.mats[1]); mesh.position.set(x0, this.y0, z0); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false;
      this.tris += m.p.length / 9; this.group.add(mesh); this.trozos.push(mesh);
    }
  }

  // ---------- consultas (coordenadas del mundo, salvo las que empiezan con _) ----------
  dentro(x, z) { return x > this.x0 && z > this.z0 && x < this.x1 && z < this.z1; }
  _alcance(lx, lz) { const m = this.asoma; return lx > -m && lz > -m && lx < this.W + m && lz < this.H + m; } // hasta donde llegan los muros
  cota(lx, lz) { return this.hf.base(lx + this.x0, lz + this.z0); }
  _celda(lx, lz) { const i = Math.floor(lx / R), j = Math.floor(lz / R); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  _capa(lx, lz) { const k = this._celda(lx, lz); return k < 0 ? 0 : this.capa[k]; }
  _edif(lx, lz) { const m = this.em, i = Math.floor(lx / R) + m, j = Math.floor(lz / R) + m; return i < 0 || j < 0 || i >= this.enx || j >= this.nz + 2 * m ? 0 : this.edif[j * this.enx + i]; }
  suelo(x, z) { const c = this._capa(x - this.x0, z - this.z0); return this.hf.base(x, z) + (c === 1 ? 0 : c === 5 ? this.alza - 0.05 : this.alza); }
  edificioEn(x, z) { const e = this._edif(x - this.x0, z - this.z0); return e ? this.b[e - 1] : null; }
  techo(x, z) { const b = this.edificioEn(x, z); return b ? b.techo : -Infinity; } // se puede andar por los techos
  via(x, z) { const c = this._capa(x - this.x0, z - this.z0); return c === 1 || c === 3; }
  libre(x, z, r = 0.6) { // ¿cabe un árbol o un poste? (ni edificio ni calzada)
    const lx = x - this.x0, lz = z - this.z0;
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this._edif(lx + a, lz + b) || this._capa(lx + a, lz + b) === 1) return false;
    return true;
  }
  _cerca(lx, lz, max, f) { // muro más cercano: { d, x, z, nx, nz, s }
    let best = null, bd = max; const n = Math.ceil(max / 8), ci = Math.floor(lx / 8), cj = Math.floor(lz / 8);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) for (const s of this.segs.get(j * 4096 + i) || []) {
      if (f && !f(s)) continue;
      const t = Math.max(0, Math.min(s.L, (lx - s.ax) * s.dx + (lz - s.az) * s.dz)), px = s.ax + s.dx * t, pz = s.az + s.dz * t, d = Math.hypot(lx - px, lz - pz);
      if (d < bd) { bd = d; best = { d, x: px, z: pz, nx: s.nx, nz: s.nz, s }; }
    }
    return best;
  }
  // Fachada a la calle más cercana a un local de OSM: dónde colgar su letrero.
  fachada(x, z, ancho) {
    const w = this._cerca(x - this.x0, z - this.z0, 26, (s) => s.pano === 1 && s.L > 2.2); if (!w) return null;
    const s = w.s, half = Math.min(ancho / 2 + 0.2, s.L / 2), t = Math.max(half, Math.min(s.L - half, (w.x - s.ax) * s.dx + (w.z - s.az) * s.dz));
    const px = s.ax + s.dx * t + s.nx * 0.12 + this.x0, pz = s.az + s.dz * t + s.nz * 0.12 + this.z0;
    return { x: px, z: pz, y: this.suelo(px + s.nx, pz + s.nz) + 3.35, yaw: Math.atan2(s.nx, s.nz) };
  }
  collide(x, z, y, r = 0.38) {
    let lx = x - this.x0, lz = z - this.z0; if (!this._alcance(lx, lz)) return [x, z];
    for (let k = 0; k < 3; k++) {
      let e = this._edif(lx, lz); if (e && y >= this.b[e - 1].techo - 0.9) e = 0; // parado en un techo: cuentan los muros de los vecinos más altos
      const w = this._cerca(lx, lz, e ? 14 : r, (s) => y < this.b[s.e].techo - 0.9 && (!e || s.e === e - 1)); if (!w) break;
      const din = e || (lx - w.x) * w.nx + (lz - w.z) * w.nz < 0;
      if (din) { if (y > this.b[w.s.e].techo - 0.9) break; lx = w.x + w.nx * (r + 0.01); lz = w.z + w.nz * (r + 0.01); }
      else { const d = Math.max(w.d, 1e-4); lx = w.x + ((lx - w.x) / d) * (r + 0.001); lz = w.z + ((lz - w.z) / d) * (r + 0.001); }
    }
    return [lx + this.x0, lz + this.z0];
  }
  // Vuelo de (x, z) a (qx, qz) a la altura y. Va de a 40 cm, menos que el radio, para no saltarse un muro ni a 180 m/s.
  // Devuelve null si no toca nada; si no, hasta dónde llega y la normal del muro. Fuera del rectángulo (y de los edificios que asoman de él) no interviene.
  vuela(x, z, y, qx, qz, r = 0.8) {
    const m = this.asoma; if (y > this.cima || Math.max(x, qx) < this.x0 - m || Math.min(x, qx) > this.x1 + m || Math.max(z, qz) < this.z0 - m || Math.min(z, qz) > this.z1 + m) return null;
    const alto = (e) => e && y < this.b[e - 1].techo - 0.9, muro = (s) => y < this.b[s.e].techo - 0.9;
    const mal = (x, z) => { if (alto(this._edif(x, z))) return true; const w = this._cerca(x, z, 0.4, muro); return !!w && (x - w.x) * w.nx + (z - w.z) * w.nz < -0.01; }; // la rejilla es de medio metro: el muro exacto manda
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4)), dx = (qx - x) / n, dz = (qz - z) / n;
    let lx = x - this.x0, lz = z - this.z0, hit = null;
    for (let i = 0; i < n; i++) {
      const px = lx, pz = lz; lx += dx; lz += dz;
      for (let k = 0; k < 4 && this._alcance(lx, lz); k++) {
        const e = this._edif(lx, lz), w = this._cerca(lx, lz, alto(e) ? 14 : r, muro); if (!w) break;
        const s = w.s, t = (lx - s.ax) * s.dx + (lz - s.az) * s.dz, lado = (lx - w.x) * w.nx + (lz - w.z) * w.nz;
        const din = t > 0 && t < s.L ? lado < 0 : alto(e), d = Math.max(w.d, 1e-4); // en una esquina la normal no dice de qué lado se está
        hit = din || w.d < 1e-4 ? { nx: w.nx, nz: w.nz } : { nx: (lx - w.x) / d, nz: (lz - w.z) / d };
        lx = w.x + hit.nx * (r + 0.001); lz = w.z + hit.nz * (r + 0.001);
      }
      if (hit && (Math.hypot(lx - px, lz - pz) > 1.7 || mal(lx, lz)) && !mal(px, pz)) { lx = px; lz = pz; break; } // rincón sin salida: se queda donde cabía
    }
    return hit && { x: lx + this.x0, z: lz + this.z0, nx: hit.nx, nz: hit.nz };
  }
  // ¿Tapa algún edificio la línea entre dos puntos? (para los nombres: un cerro detrás de una torre no se lee)
  tapa(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, D = Math.hypot(dx, dz); if (D < 1) return false;
    let t0 = 0, t1 = 1; // tramo que cruza el rectángulo
    for (const [o, d, lo, hi] of [[ax, dx, this.x0, this.x1], [az, dz, this.z0, this.z1]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; }
      const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    for (let s = t0 * D + 2; s < t1 * D - 12; s += 3) { // los últimos metros no cuentan: el nombre de un edificio no se tapa a sí mismo
      const t = s / D, y = ay + dy * t; if (dy > 0 && y > this.y0 + 135) return false;
      const e = this._edif(ax + dx * t - this.x0, az + dz * t - this.z0); if (e && this.b[e - 1].techo > y) return true;
    }
    return false;
  }
  // Si hay un edificio entre el animal y la cámara, la acerca hasta quedar delante del muro.
  despeja(camera, x, y, z) {
    const c = camera.position, dx = c.x - x, dy = c.y - y, dz = c.z - z, L = Math.hypot(dx, dy, dz); if (L < 0.3 || L > 120 || !this._alcance(x - this.x0, z - this.z0)) return;
    for (let d = 0.3; d <= L; d += 0.25) {
      const t = d / L, b = this.edificioEn(x + dx * t, z + dz * t);
      if (b && y + dy * t < b.techo + 0.2) { const k = Math.max(0.12, (d - 0.45) / L); c.set(x + dx * k, y + dy * k, z + dz * k); break; }
    }
    const s = this.collide(c.x, c.z, c.y, 0.45); c.x = s[0]; c.z = s[1]; camera.updateMatrixWorld(); // la rejilla es de medio metro: aquí se separa del muro exacto
  }
  // De una zona recién cargada se quitan las casas-caja del rectángulo y los árboles que caen en muros o calzada, y se
  // agregan los árboles que OpenStreetMap tiene ubicados uno por uno.
  filtraZona(d) {
    if (d.x0 > this.x1 || d.z0 > this.z1 || d.x0 + 4096 < this.x0 || d.z0 + 4096 < this.z0) return d;
    const B = [], T = [], g = new Set(), key = (x, z) => Math.floor(x / 5) * 65536 + Math.floor(z / 5);
    for (let k = 0; k < d.bld.length; k += 6) if (!this.dentro(d.bld[k], d.bld[k + 1])) for (let i = 0; i < 6; i++) B.push(d.bld[k + i]);
    for (const [x, z] of this.arboles) if (x >= d.x0 && z >= d.z0 && x < d.x0 + 4096 && z < d.z0 + 4096 && this.libre(x, z, 0)) {
      const r = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1; T.push(x, z, 6 + r * 5, 2.4 + r); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) g.add(key(x + i * 5, z + j * 5));
    }
    for (let k = 0; k < d.trees.length; k += 4) { const x = d.trees[k], z = d.trees[k + 1]; if (!this.dentro(x, z) || (this.libre(x, z, 0.9) && !g.has(key(x, z)))) T.push(x, z, d.trees[k + 2], d.trees[k + 3]); }
    return { ...d, bld: new Float32Array(B), trees: new Float32Array(T) };
  }
  setSat(s) { this.sat.uSat.value = s.tex; this.sat.uSatA.value = s.A; this.sat.uSatB.value = s.B; }

  // ---------- armado ----------
  _rellena(rings, grid, id, m = 0) { // barrido par-impar por el centro de cada celda; m: celdas de margen de la rejilla a cada lado
    const nx = this.nx + 2 * m;
    let a = Infinity, b = -Infinity; for (const [, z] of rings[0]) { a = Math.min(a, z); b = Math.max(b, z); }
    for (let j = Math.max(-m, Math.floor(a / R)); j <= Math.min(this.nz + m - 1, Math.floor(b / R)); j++) {
      const z = (j + 0.5) * R, xs = [];
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [xa, za] = r[k], [xb, zb] = r[i]; if (za > z !== zb > z) xs.push(xa + ((z - za) / (zb - za)) * (xb - xa)); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(-m, Math.ceil(xs[k] / R - 0.5)), e = Math.min(this.nx + m - 1, Math.floor(xs[k + 1] / R - 0.5)); i <= e; i++) grid[(j + m) * nx + i + m] = id;
    }
  }
  _tapa(m, rings, y, tipo, seed) { // polígono horizontal (con hoyos); y(x, z) da la cota
    // three quita por su cuenta el vértice de cierre repetido, y con eso corre los índices de los hoyos: se quita antes.
    rings = rings.map((r) => { const a = r[0], b = r[r.length - 1]; return r.length > 1 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r; });
    const V = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), all = rings.flat(), up = [0, 1, 0];
    let T; try { T = THREE.ShapeUtils.triangulateShape(V[0], V.slice(1)); } catch { return; }
    for (const [i0, i1, i2] of T) for (const i of (all[i1][1] - all[i0][1]) * (all[i2][0] - all[i0][0]) > (all[i1][0] - all[i0][0]) * (all[i2][1] - all[i0][1]) ? [i0, i1, i2] : [i0, i2, i1]) { const [x, z] = all[i]; // siempre mirando hacia arriba
      m.v(x, y(x, z), z, up, 0, 0, 0, 0, tipo, seed, 0, 0); }
  }
  _suelo(capas, data, en, U) {
    for (const k in capas) {
      const id = CAPAS.indexOf(k), dy = id === 1 ? 0 : id === 5 ? this.alza - 0.05 : this.alza;
      for (const p of capas[k]) this._tapa(en(p[0][0][0], p[0][0][1]), p, (x, z) => this.cota(x, z) + dy, id, 0);
    }
    for (const r of data.soleras) for (let i = 0; i + 3 < r.length; i += 2) {
      const ax = r[i] / U, az = r[i + 1] / U, bx = r[i + 2] / U, bz = r[i + 3] / U, L = Math.hypot(bx - ax, bz - az); if (L < 0.02) continue;
      const m = en(ax, az), k = Math.ceil(L / 40); let n = [(bz - az) / L, 0, -(bx - ax) / L];
      const inv = this._capa((ax + bx) / 2 + n[0] * 0.5, (az + bz) / 2 + n[2] * 0.5) !== 1; if (inv) n = [-n[0], 0, -n[2]]; // la cara mira a la calzada
      for (let s = 0; s < k; s++) {
        const p = [ax + ((bx - ax) * s) / k, az + ((bz - az) * s) / k], q = [ax + ((bx - ax) * (s + 1)) / k, az + ((bz - az) * (s + 1)) / k], y0 = this.cota(...p), y1 = this.cota(...q), h = this.alza;
        const c = [[p[0], y0, p[1]], [q[0], y1, q[1]], [q[0], y1 + h, q[1]], [p[0], y0 + h, p[1]]];
        for (const i of inv ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [x, y, z] = c[i]; m.v(x, y, z, n, 0, 0, 0, 0, 8, 0, 0, 0); }
      }
    }
    for (const [x_, z_, a, l, w, k] of data.marcas) {
      const x = x_ / U, z = z_ / U, c = Math.cos(a), s = Math.sin(a), hl = l / U / 2, hw = w / U / 2, m = en(x, z), up = [0, 1, 0];
      if (this._capa(x, z) !== 1) continue;
      const P = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([i, j]) => [x + c * i - s * j, z + s * i + c * j]);
      for (const i of [0, 2, 1, 0, 3, 2]) m.v(P[i][0], this.cota(...P[i]) + 0.015, P[i][1], up, 0, 0, 0, 0, 9, 0, k, 0);
    }
  }
  _edificios(en) {
    this.b.forEach((b, e) => {
      const m = en(b.rings[0][0][0], b.rings[0][0][1]), base = b.piso - 0.6, pret = b.alto > 7 ? 0.9 : 0.25, top = b.techo + pret, H = b.alto;
      b.rings.forEach((r0, h) => {
        const r = areaDe(r0) > 0 === (h === 0) ? r0 : r0.slice().reverse(); // exterior en un sentido y patios en el otro: la normal siempre mira hacia fuera
        for (let i = 0; i < r.length; i++) {
          const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
          const dx = (bx - ax) / L, dz = (bz - az) / L, n = [dz, 0, -dx], mx = (ax + bx) / 2, mz = (az + bz) / 2;
          // Hacia dónde mira el paño: otro edificio pegado (medianero, hasta la altura de ese vecino), la vía pública o un patio.
          const vecino = (x, z) => { const v = this._edif(x + n[0] * 0.9, z + n[2] * 0.9); return v && v !== e + 1 ? v : 0; };
          const mira = (x, z) => { for (const d of [1.5, 3, 5]) if (TRANSITABLE[this._capa(x + n[0] * d, z + n[2] * d)]) return 1; else if (this._edif(x + n[0] * d, z + n[2] * d)) break; return 0; };
          const pano = vecino(mx, mz) ? 2 : mira(mx, mz);
          const s = { ax, az, dx, dz, L, nx: n[0], nz: n[2], e, pano };
          for (let t = 0, k0 = -1; t <= L + 4; t += 4) { const q = Math.min(t, L), k = Math.floor((az + dz * q) / 8) * 4096 + Math.floor((ax + dx * q) / 8); if (k !== k0) { const l = this.segs.get(k); if (l) l.push(s); else this.segs.set(k, [s]); k0 = k; } }
          const piso = this.cota(mx, mz) + this.alza, v0 = base - piso, v1 = top - piso;
          // Un medianero largo puede tocar a su vecino solo en una parte: se corta donde cambia lo que tiene al frente
          // (vecinos que difieren en menos de 1 m cuentan como uno, para no gastar triángulos). Lo que
          // asoma sobre el techo del vecino lleva ventanas, como un paño a patio (lo resuelve el shader con esa altura).
          const tramos = []; // [desde, hasta, paño]
          if (pano < 2) tramos.push([0, L, pano]);
          else for (let k = 0, N = Math.max(1, Math.round(L / 2)), u0 = null; k < N; k++) {
            const t = ((k + 0.5) * L) / N, x = ax + dx * t, z = az + dz * t, v = vecino(x, z), h = v ? Math.min(b.techo, this.b[v - 1].techo) : -1;
            if (h === u0 || (h >= 0 && u0 >= 0 && Math.abs(h - u0) < 1)) tramos[tramos.length - 1][1] = ((k + 1) * L) / N;
            else { tramos.push([(k * L) / N, ((k + 1) * L) / N, v ? 2 + Math.max(0, h === b.techo ? v1 : h - piso) : mira(x, z)]); u0 = h; }
          }
          for (const [t0, t1, vb] of tramos) {
            const y = [[t0, base, v0], [t1, base, v0], [t1, top, v1], [t0, top, v1]];
            for (const j of [0, 2, 1, 0, 3, 2]) { const [t, h, v] = y[j]; m.v(ax + dx * t, h, az + dz * t, n, t, v, L, H, 11, b.seed, b.estilo, vb); }
          }
        }
      });
      this._tapa(m, b.rings, () => b.techo, 10, b.seed);
      if (b.alto > 18 && b.estilo < 2) { // sala de máquinas y estanque sobre el techo (no en iglesias, palacios ni monumentos)
        let cx = 0, cz = 0; for (const [x, z] of b.rings[0]) { cx += x; cz += z; } cx /= b.rings[0].length; cz /= b.rings[0].length;
        const [p, q] = [b.rings[0][0], b.rings[0][1]], rot = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
        if ([[0, 0], [3, 3], [-3, 3], [3, -3], [-3, -3]].every(([i, j]) => this._edif(cx + i, cz + j) === e + 1)) m.caja(cx, b.techo, cz, 5.5, 3, 4, rot, [0.34, 0.33, 0.31]);
      }
    });
  }
  _mobiliario(data, en, U) {
    const l = (k) => { const o = []; for (let i = 0; i < (data[k] || []).length; i += 2) o.push([data[k][i] / U, data[k][i + 1] / U]); return o; };
    const FE = [0.05, 0.055, 0.06], MAD = [0.16, 0.09, 0.045];
    const y = (x, z) => this.cota(x, z) + this.alza;
    this.arboles = l('arboles').map(([x, z]) => [x + this.x0, z + this.z0]);
    for (const [x, z] of l('faroles')) { const m = en(x, z), h = this._capa(x, z) === 3 ? 4.2 : 7.5; m.caja(x, y(x, z), z, 0.13, h, 0.13, 0, FE); m.caja(x, y(x, z) + h, z, 0.42, 0.45, 0.42, 0, [0.62, 0.58, 0.48]); }
    for (const [x, z] of l('semaforos')) { // el nodo de OSM va sobre la calzada: el poste se corre a la vereda más cercana
      let best = null; for (let a = 0; a < 16 && !best; a++) for (let d = 1; d < 14; d += 0.5) { const px = x + Math.cos(a * 0.3927) * d, pz = z + Math.sin(a * 0.3927) * d, c = this._capa(px, pz); if ((c === 2 || c === 3) && !this._edif(px, pz)) { best = [px, pz]; break; } }
      if (!best) continue; const [px, pz] = best, m = en(px, pz), g = y(px, pz);
      m.caja(px, g, pz, 0.12, 3.4, 0.12, 0, FE); m.caja(px, g + 2.5, pz, 0.34, 0.95, 0.3, 0, [0.03, 0.03, 0.03]); m.caja(px, g + 3.16, pz, 0.2, 0.18, 0.36, 0, [0.6, 0.03, 0.02]); m.caja(px, g + 2.6, pz, 0.2, 0.18, 0.36, 0, [0.02, 0.35, 0.08]);
    }
    for (const [x, z] of l('bancos')) { const m = en(x, z), g = y(x, z); m.caja(x, g + 0.38, z, 1.7, 0.07, 0.45, 0, MAD); m.caja(x - 0.65, g, z, 0.08, 0.38, 0.4, 0, FE); m.caja(x + 0.65, g, z, 0.08, 0.38, 0.4, 0, FE); m.caja(x, g + 0.55, z + 0.22, 1.7, 0.35, 0.05, 0, MAD); }
  }

  // Altura bajo la cual cada punto queda en sombra: un barrido en el sentido del sol, celda a celda.
  _sombras(d) {
    const { sx, sz, alt, tope, sdat } = this, hor = Math.hypot(d.x, d.z);
    if (d.y < 0.02 || hor < 1e-3) tope.fill(d.y < 0.02 ? 999 : 0);
    else {
      const ex = Math.abs(d.x) >= Math.abs(d.z), n1 = ex ? sx : sz, n2 = ex ? sz : sx, mayor = ex ? d.x : d.z, menor = ex ? d.z : d.x;
      const sg = mayor > 0 ? 1 : -1, corr = menor / Math.abs(mayor), baja = (SR * Math.hypot(1, corr) * d.y) / hor, at = (a, b) => (ex ? b * sx + a : a * sx + b);
      for (let s = 0; s < n1; s++) {
        const a = sg > 0 ? n1 - 1 - s : s, pa = a + sg; // desde el lado del sol hacia el otro
        for (let b = 0; b < n2; b++) {
          if (!s) { tope[at(a, b)] = 0; continue; }
          const pb = b + corr, i = Math.floor(pb), t = pb - i; let v = 0;
          for (const [q, w] of [[i, 1 - t], [i + 1, t]]) if (q >= 0 && q < n2) { const k = at(pa, q); v += Math.max(alt[k], tope[k]) * w; }
          tope[at(a, b)] = v - baja;
        }
      }
    }
    for (let k = 0; k < tope.length; k++) sdat[k * 2] = THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(999, tope[k])));
    this.stex.needsUpdate = true;
  }
  update(camera, elevation) {
    const c = camera.position, lejos = Math.hypot(Math.max(this.x0 - c.x, 0, c.x - this.x1), Math.max(this.z0 - c.z, 0, c.z - this.z1));
    if (!(this.group.visible = lejos < 60000)) return;
    this.uniforms.uNight.value = Math.min(1, Math.max(0, (9 - elevation) / 11));
    const s = this.env.uSunDir.value, now = performance.now();
    if (lejos < 9000 && this.sol.angleTo(s) > 0.012 && now - (this.tSol || -1e9) > 700) { this.sol.copy(s); this.tSol = now; this._sombras(s); }
    for (const m of this.trozos) { const g = m.geometry.boundingSphere, d = Math.hypot(this.x0 + g.center.x - c.x, this.y0 + g.center.y - c.y, this.z0 + g.center.z - c.z) - g.radius; m.material = this.mats[d < CERCA ? 0 : 1]; }
  }
}

// Varias zonas detrás de la misma interfaz que una sola: main, heightfield, props, signs, city y player no distinguen.
// Los rectángulos no deben pisarse (lo que asoma de sus edificios sí puede llegar a la zona vecina).
export class UrbanSet {
  constructor({ data, ...comun }) {
    this.zonas = data.map((d) => new Urban({ data: d, ...comun }));
    this.group = new THREE.Group();
    for (const a of this.zonas) {
      this.group.add(a.group);
      if (this.zonas.some((b) => b !== a && a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1)) console.warn('[urban] zonas urbanas superpuestas', a.x0, a.z0);
    }
  }
  get tris() { return this.zonas.reduce((s, u) => s + u.tris, 0); }
  get trozos() { return this.zonas.flatMap((u) => u.trozos); }
  _en(x, z) { for (const u of this.zonas) if (u.dentro(x, z)) return u; return null; }
  dentro(x, z) { return this._en(x, z) !== null; }
  suelo(x, z) { return (this._en(x, z) || this.zonas[0]).suelo(x, z); } // fuera de todas, cualquiera responde igual
  via(x, z) { const u = this._en(x, z); return u !== null && u.via(x, z); }
  fachada(x, z, ancho) { // la zona que contiene el punto; fuera de todas, el muro que asome de alguna
    const u = this._en(x, z); if (u) return u.fachada(x, z, ancho);
    for (const v of this.zonas) { const f = v.fachada(x, z, ancho); if (f) return f; }
    return null;
  }
  edificioEn(x, z) { let m = null; for (const u of this.zonas) { const b = u.edificioEn(x, z); if (b && (!m || b.techo > m.techo)) m = b; } return m; }
  techo(x, z) { let m = -Infinity; for (const u of this.zonas) m = Math.max(m, u.techo(x, z)); return m; }
  libre(x, z, r) { return this.zonas.every((u) => u.libre(x, z, r)); }
  collide(x, z, y, r) { let p = [x, z]; for (const u of this.zonas) p = u.collide(p[0], p[1], y, r); return p; }
  vuela(x, z, y, qx, qz, r) { // cada zona corrige el destino que dejó la anterior: así cuentan los muros de dos zonas en un mismo tramo
    let hit = null;
    for (const u of this.zonas) { const h = u.vuela(x, z, y, qx, qz, r); if (h) { hit = h; qx = h.x; qz = h.z; } }
    return hit;
  }
  tapa(ax, ay, az, bx, by, bz) { return this.zonas.some((u) => u.tapa(ax, ay, az, bx, by, bz)); }
  despeja(camera, x, y, z) { for (const u of this.zonas) u.despeja(camera, x, y, z); }
  filtraZona(d) { return this.zonas.reduce((r, u) => u.filtraZona(r), d); }
  setSat(s) { for (const u of this.zonas) u.setSat(s); }
  update(camera, elevation) { for (const u of this.zonas) u.update(camera, elevation); }
}
