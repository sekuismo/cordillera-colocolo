// Lo común de rieles.js y aeropuerto.js: dos mallas grandes (dos órdenes de dibujo) que se rehacen al caminar.
//   suelo: cintas y losas pegadas al terreno; el sombreador pinta ripio, durmientes, rieles y marcas de pista.
//   cosas: lo que tiene volumen (postes, cables, cierros, andenes, trenes, edificios, aviones).
// Cada pieza (un cuadro del mapa) tiene un molde de cerca y otro de lejos, que se arman con generadores de a pocos milisegundos;
// cuando todos están, se copian a las mallas (también repartido) y se suben de una vez.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

export const PLAZO = 1.8, COCHES = 40, BARRERAS = 16; // ms por cuadro, cosas que se mueven, barreras a la vez
// tipos de suelo
export const RIPIO = 0, PANO = 1, PISTA = 2, RODAJE = 3, LOSA = 4, TIERRA = 5, ANDEN = 6, PINTURA = 7, AMARILLO = 8, HELI = 9, HORMIGON = 10;
// clases de cosas
export const SOLIDO = 0, VIDRIO = 1, CABLE = 2, COCHE = 3, BRAZO = 4, LUZ_ROJA = 5, REJA = 6, PANDERETA = 7;

const SUELO_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 dato; attribute float ancho;
varying vec3 vRel, vN; varying vec4 vDato; varying vec2 vXZ; varying float vW, vHondo;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vN = normal; vDato = dato; vW = ancho;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p; gl_Position.z = 0.0;
  // La profundidad va por píxel (abajo): con losas y andenes de triángulos largos, por vértice el terreno asomaba a través.
  // De lejos la malla del terreno es más gruesa que esta: se le da una ventaja.
  vHondo = p.w;
}`;
const SUELO_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow; uniform float uLogF;
varying vec3 vRel, vN; varying vec4 vDato; varying vec2 vXZ; varying float vW, vHondo;
float azar(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y); }
// 1 dentro de la franja [-m, m] alrededor de 0, suavizada según lo que cubre un píxel
float raya(float x, float m) { float w = max(fwidth(x), 1e-4); return clamp((m - abs(x)) / w + 0.5, 0.0, 1.0); }
float peine(float x, float paso, float lleno) { float w = fwidth(x) / paso; float f = fract(x / paso); float t = smoothstep(0.0, max(w, 0.01), f) * (1.0 - smoothstep(lleno, lleno + max(w, 0.01), f)); return mix(t, lleno, smoothstep(0.3, 0.9, w)); }
void main() {
  float u = vDato.x, s = vDato.y, L = vDato.z; int tipo = int(vDato.w + 0.5);
  gl_FragDepth = log2(max(1e-6, 1.0 + vHondo - clamp(0.006 * (vHondo - 70.0), 0.0, 2.5))) * uLogF * 0.5;
  float dist = length(vRel), cerca = 1.0 - smoothstep(25.0, 90.0, dist);
  float grano = ruido(vXZ * 9.0) * cerca + 0.5 * (1.0 - cerca), mancha = ruido(vXZ * 0.13);
  vec3 col = vec3(0.1);
  if (tipo == ${RIPIO}) {
    // ripio gris pardo; L: 1 si los durmientes son de madera, +2 si es un patio (con maleza)
    float madera = mod(L, 2.0), patio = step(1.5, L);
    float piedra = mix(0.5, ruido(vXZ * 23.0), cerca), sombra = mix(0.5, ruido(vXZ * 41.0 + 3.0), 1.0 - smoothstep(6.0, 30.0, dist));
    col = mix(vec3(0.062, 0.052, 0.043), vec3(0.098, 0.088, 0.076), mancha) * (0.35 + 0.75 * piedra + 0.55 * sombra);
    col = mix(col, col * vec3(1.25, 0.85, 0.6), smoothstep(1.3, 0.75, abs(u)) * 0.35); // óxido entre los rieles
    float tabla = peine(s, 0.6, 0.42) * raya(u, 1.3);
    vec3 dur = mix(vec3(0.17, 0.16, 0.143), vec3(0.038, 0.025, 0.017), madera) * (0.8 + 0.35 * ruido(vec2(floor(s / 0.6) * 7.0, u * 2.0)));
    col = mix(col, dur, tabla);
    col = mix(col, vec3(0.028, 0.02, 0.016), raya(abs(u) - 0.838, 0.075) * 0.55); // sombra bajo el riel
    col = mix(col, vec3(0.10, 0.085, 0.075), raya(abs(u) - 0.838, 0.038) * (1.0 - cerca)); // de lejos el riel va pintado
    float maleza = patio * smoothstep(0.66, 0.84, ruido(vXZ * 0.9) * 0.6 + ruido(vXZ * 0.21) * 0.55) * mix(0.6, step(0.45, ruido(vXZ * 14.0)), cerca);
    col = mix(col, vec3(0.062, 0.064, 0.022) * (0.5 + 1.0 * grano), maleza * (1.0 - 0.8 * tabla));
  } else if (tipo == ${PANO}) {
    // paño del cruce a nivel: losetas entre los rieles y la garganta de cada riel
    col = vec3(0.045, 0.044, 0.043) * (0.8 + 0.4 * grano);
    if (abs(u) < 0.76) col = vec3(0.095, 0.09, 0.082) * (0.85 + 0.3 * grano) * (1.0 - 0.5 * raya(fract(s / 1.2) - 0.5, 0.02));
    col = mix(col, vec3(0.008), raya(abs(u) - 0.795, 0.035));
    col = mix(col, vec3(0.20, 0.18, 0.16), raya(abs(u) - 0.855, 0.028));
  } else if (tipo == ${PISTA}) {
    float W = vW, d = min(s, L - s);
    col = vec3(0.052, 0.053, 0.056) * (0.82 + 0.25 * mancha + 0.2 * grano);
    col *= 1.0 - 0.1 * raya(fract(vXZ.x / 7.5) - 0.5, 0.49) * step(0.5, fract(vXZ.x / 15.0));
    // goma en las zonas de toque
    float goma = smoothstep(120.0, 260.0, d) * (1.0 - smoothstep(480.0, 850.0, d)) * (1.0 - smoothstep(4.0, W * 0.34, abs(u)));
    col = mix(col, vec3(0.012), goma * (0.35 + 0.55 * ruido(vec2(u * 1.7, s * 0.025))));
    float b = 0.0;
    if (L > 900.0) {
      b = max(b, raya(u, 0.45) * peine(s, 50.0, 0.6) * step(72.0, d));                    // eje
      b = max(b, raya(abs(u) - (W * 0.5 - 1.6), 0.45));                                    // bordes
      b = max(b, step(6.0, d) * step(d, 36.0) * peine(abs(u) + 0.9, 3.4, 0.52) * step(1.6, abs(u)) * step(abs(u), W * 0.5 - 3.0)); // umbral
      b = max(b, raya(abs(u) - 9.0, 2.6) * raya(d - 330.0, 24.0));                        // punto de visada
      for (int i = 0; i < 4; i++) { float c = i == 0 ? 170.0 : i == 1 ? 480.0 : i == 2 ? 630.0 : 780.0; b = max(b, raya(abs(u) - 8.5, 2.4) * peine(abs(u), 1.9, 0.55) * raya(d - c, 11.0)); }
    } else {
      b = max(b, raya(u, 0.2) * peine(s, 30.0, 0.55) * step(20.0, d));
      b = max(b, step(3.0, d) * step(d, 12.0) * peine(abs(u) + 0.5, 1.8, 0.5) * step(abs(u), W * 0.5 - 1.0));
    }
    col = mix(col, vec3(0.55, 0.55, 0.52), b * (0.85 - 0.45 * goma));
  } else if (tipo == ${RODAJE}) {
    col = vec3(0.075, 0.074, 0.074) * (0.82 + 0.3 * mancha + 0.2 * grano);
    col = mix(col, vec3(0.6, 0.42, 0.03), raya(u, 0.16));
    col = mix(col, vec3(0.6, 0.42, 0.03), raya(abs(u) - (vW * 0.5 - 0.6), 0.12) * step(14.0, vW));
  } else if (tipo == ${LOSA}) {
    col = vec3(0.27, 0.265, 0.245) * (0.86 + 0.2 * mancha + 0.1 * grano);
    vec2 q = abs(fract(vXZ / 7.5) - 0.5) * 7.5;
    col *= 1.0 - 0.4 * max(raya(3.75 - q.x, 0.05), raya(3.75 - q.y, 0.05));
    col *= 1.0 - 0.3 * smoothstep(0.72, 0.9, ruido(vXZ * 0.35)); // manchas de aceite y arreglos
  } else if (tipo == ${TIERRA}) {
    col = L > 0.5 ? vec3(0.115, 0.125, 0.05) : vec3(0.19, 0.145, 0.095);
    col *= 0.7 + 0.4 * mancha + 0.35 * grano;
    col = mix(col, vec3(0.6, 0.6, 0.57), raya(abs(u) - (vW * 0.5 - 0.3), 0.25) * peine(s, 40.0, 0.12)); // balizas de borde
  } else if (tipo == ${ANDEN}) {
    col = vec3(0.23, 0.225, 0.21) * (0.85 + 0.2 * mancha + 0.15 * grano);
    vec2 q = abs(fract(vXZ / 1.2) - 0.5) * 1.2; col *= 1.0 - 0.18 * max(raya(0.6 - q.x, 0.015), raya(0.6 - q.y, 0.015));
  } else if (tipo == ${PINTURA}) col = vec3(0.56, 0.56, 0.53) * (0.9 + 0.2 * grano);
  else if (tipo == ${AMARILLO}) col = vec3(0.68, 0.45, 0.02) * (0.85 + 0.3 * peine(s, 0.12, 0.5) * cerca);
  else if (tipo == ${HELI}) {
    // u, s: metros desde el centro; vW: radio
    float r = length(vec2(u, s)), R = vW;
    col = vec3(0.13, 0.135, 0.135) * (0.85 + 0.2 * mancha + 0.15 * grano);
    float b = raya(r - R * 0.82, R * 0.05);
    float h = max(raya(abs(u) - R * 0.24, R * 0.075) * step(abs(s), R * 0.4), raya(s, R * 0.075) * step(abs(u), R * 0.24));
    col = mix(col, vec3(0.62, 0.45, 0.04), b); col = mix(col, vec3(0.6, 0.6, 0.58), h);
  } else col = vec3(0.2, 0.195, 0.18) * (0.85 + 0.2 * mancha + 0.2 * grano);
  vec3 N = normalize(vN); // siempre hacia arriba
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraSuelo(vRel);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.6 + 0.4 * N.y) * cieloDe(vRel));
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const COSA_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 nk, tinte, aux;
uniform vec4 uCoche[${COCHES}]; uniform vec2 uGiro[${COCHES}]; uniform float uBarrera[${BARRERAS}];
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vHondo; varying vec4 vAux; flat varying int vClase;
void main() {
  int k = int(floor(nk.w * 127.0 + 0.5));
  vec3 p = position, n = nk.xyz; vAux = aux; vClase = k;
  if (k == ${COCHE}) {
    int i = int(aux.x + 0.5); vec4 c = uCoche[i]; vec2 g = uGiro[i];
    if (c.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float co = cos(g.x), si = sin(g.x), cp = cos(g.y), sp = sin(g.y);
    vec3 q = vec3(p.x * cp - p.y * sp, p.x * sp + p.y * cp, p.z), m = vec3(n.x * cp - n.y * sp, n.x * sp + n.y * cp, n.z);
    p = c.xyz + vec3(q.x * co - q.z * si, q.y, q.x * si + q.z * co); n = vec3(m.x * co - m.z * si, m.y, m.x * si + m.z * co);
  } else if (k == ${BRAZO}) {
    // aux: barrera, dirección del brazo en planta, metros desde el eje de giro
    float t = uBarrera[int(aux.x + 0.5)];
    p.xz -= aux.yz * aux.w * (1.0 - cos(t)); p.y += aux.w * sin(t);
  }
  vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
  float ancho = 1.0;
  if (k == ${CABLE}) { // aux.xyz: hacia dónde engrosar; aux.w: medio grosor real. Nunca menos de medio píxel.
    float d = length(wp - cameraPosition), h = max(aux.w, d * 0.0011);
    wp += aux.xyz * h; p += aux.xyz * h; vAux.w = aux.w / h;
  }
  vRel = wp - cameraPosition; vXZ = wp.xz; vN = n; vCol = tinte.rgb * tinte.rgb; vLuz = tinte.a * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); vHondo = gl_Position.w; gl_Position.z = 0.0; // profundidad por píxel, como el suelo
}`;
const COSA_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow; uniform float uBarrera[${BARRERAS}], uLogF;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vHondo; varying vec4 vAux; flat varying int vClase;
float azar(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y); }
void main() {
  gl_FragDepth = log2(max(1e-6, 1.0 + vHondo)) * uLogF * 0.5;
  int k = vClase;
  vec3 col = vCol; float dist = length(vRel);
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  if (k == ${REJA}) { // aux: metros a lo largo, metros de alto. Barrotes, dos largueros y un poste cada 2,5 m
    float fw = fwidth(vAux.x);
    float barras = step(fract(vAux.x / 0.13), 0.22) + step(abs(vAux.y - 1.85), 0.04) + step(abs(vAux.y - 0.18), 0.04) + step(fract(vAux.x / 2.5), 0.035);
    if (barras < 0.5 && fw < 0.09) discard;
    if (fw >= 0.09 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5 && fract(vAux.x / 2.5) > 0.06) discard;
  } else if (k == ${PANDERETA}) { // placas de hormigón de 2 m en cuatro tablas, con rayados
    float x = vAux.x, y = vAux.y, fino = 1.0 - smoothstep(0.02, 0.2, fwidth(x));
    col *= 0.85 + 0.3 * ruido(vec2(x * 1.3, y * 2.1));
    col *= 1.0 - 0.35 * fino * max(step(fract(y / 0.55), 0.04), step(fract(x / 2.0), 0.05));
    float placa = floor(x / 3.1), h = azar(vec2(placa, vAux.z));
    if (h < 0.45) { // una firma: trazo ondulado de un color
      float t = fract(x / 3.1), yc = 0.7 + 0.45 * azar(vec2(placa, 3.0)) + 0.28 * sin(t * (14.0 + 20.0 * h) + h * 30.0) + 0.14 * sin(t * 41.0 + placa);
      float tr = (1.0 - smoothstep(0.05, 0.11, abs(y - yc))) * step(0.08, t) * step(t, 0.9);
      vec3 pint = h < 0.14 ? vec3(0.012) : h < 0.22 ? vec3(0.30, 0.02, 0.015) : h < 0.30 ? vec3(0.02, 0.07, 0.30) : h < 0.37 ? vec3(0.55, 0.55, 0.52) : vec3(0.04, 0.22, 0.1);
      col = mix(col, pint, tr * 0.9);
    }
  }
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.55);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.8 + 0.3 * N.y));
  if (N.y < -0.5) c += col * dot(uSunColor, vec3(0.333)) * 0.14;
  if (k == ${VIDRIO}) {
    vec3 r = reflect(vRel / dist, N); float f = 0.12 + 0.6 * pow(1.0 - clamp(-dot(N, vRel / dist), 0.0, 1.0), 3.0);
    c = mix(c, skyColor(vec3(r.x, abs(r.y), r.z)), f);
    c += vec3(0.9, 0.75, 0.45) * noche * vLuz * 0.6;
  } else if (k == ${LUZ_ROJA}) { // destellan alternadas cuando la barrera está abajo
    float baja = 1.0 - step(0.9, uBarrera[int(vAux.x + 0.5)]);
    float on = baja * step(0.5, fract(uTime * 1.3 + vAux.y * 0.5));
    c = mix(c * 0.5, vec3(2.2, 0.03, 0.01), on);
  } else if (vLuz > 1.0) c = mix(c, col * (1.0 + 1.2 * noche), vLuz - 1.0);
  else c += col * vLuz * noche * 1.2;
  if (k == ${CABLE}) c = mix(skyColor(vRel / dist), c, 0.55 + 0.45 * vAux.w);
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- moldes ----------
// S: [x, y, z, nx, ny, nz, u, s, L, tipo, ancho] · C: [x, y, z, nx, ny, nz, clase, r, g, b, luz, aux0, aux1, aux2, aux3]
export const NS = 11, NC = 15;
export class Molde {
  constructor() { this.S = []; this.C = []; }
  sv(p, n, u, s, L, tipo, W = 0) { this.S.push(p[0], p[1], p[2], n[0], n[1], n[2], u, s, L, tipo, W); }
  // cuadrilátero de suelo: cada esquina [x, y, z, u, s]
  paño(a, b, c, d, tipo, L = 0, W = 0, n = null) {
    if (!n) { n = normal(a, b, c); if (n[1] < 0) n = [-n[0], -n[1], -n[2]]; }
    for (const p of [a, b, c, a, c, d]) this.S.push(p[0], p[1], p[2], n[0], n[1], n[2], p[3], p[4], L, tipo, W);
  }
  cv(p, n, clase, col, luz, a0 = 0, a1 = 0, a2 = 0, a3 = 0) { this.C.push(p[0], p[1], p[2], n[0], n[1], n[2], clase, col[0], col[1], col[2], luz, a0, a1, a2, a3); }
  tri(a, b, c, col, luz = 0, clase = SOLIDO, a0 = 0, a1 = 0, a2 = 0, a3 = 0) {
    const n = normal(a, b, c);
    for (const p of [a, b, c]) this.cv(p, n, clase, col, luz, a0, a1, a2, a3);
  }
  quad(a, b, c, d, col, luz = 0, clase = SOLIDO, a0 = 0, a1 = 0, a2 = 0, a3 = 0) { this.tri(a, b, c, col, luz, clase, a0, a1, a2, a3); this.tri(a, c, d, col, luz, clase, a0, a1, a2, a3); }
  // caja de centro (x, z), rumbo a, medio largo u y medio ancho v, de y0 a y1 (sin la cara de abajo salvo piso)
  caja(x, z, a, u, v, y0, y1, col, luz = 0, clase = SOLIDO, a0 = 0, piso = false) {
    const c = Math.cos(a), s = Math.sin(a), P = (p, q, y) => [x + p * c - q * s, y, z + p * s + q * c];
    const E = [[-u, -v], [u, -v], [u, v], [-u, v]];
    for (let i = 0; i < 4; i++) { const [p, q] = E[i], [r, t] = E[(i + 1) % 4]; this.quad(P(p, q, y0), P(r, t, y0), P(r, t, y1), P(p, q, y1), col, luz, clase, a0); }
    this.quad(P(-u, -v, y1), P(-u, v, y1), P(u, v, y1), P(u, -v, y1), col, luz, clase, a0);
    if (piso) this.quad(P(-u, -v, y0), P(u, -v, y0), P(u, v, y0), P(-u, v, y0), col, luz, clase, a0);
  }
  // palo de sección redonda de a a b
  palo(a, b, r0, r1, col, lados = 4, luz = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, ax = dx / l, ay = dy / l, az = dz / l;
    let ux = az, uz = -ax; const ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
    const vx = ay * uz, vy = az * ux - ax * uz, vz = -ay * ux;
    const P = (p, r, t) => [p[0] + (ux * Math.cos(t) + vx * Math.sin(t)) * r, p[1] + vy * Math.sin(t) * r, p[2] + (uz * Math.cos(t) + vz * Math.sin(t)) * r];
    for (let i = 0; i < lados; i++) { const t = ((i + 0.5) / lados) * 6.2832, q = ((i + 1.5) / lados) * 6.2832; this.quad(P(a, r0, t), P(a, r0, q), P(b, r1, q), P(b, r1, t), col, luz); }
  }
  // cable delgado: una cinta que el sombreador engruesa hasta que se vea
  cable(a, b, r, col) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, o = Math.abs(b[1] - a[1]) > l ? [dz / l || 1, 0, -dx / l] : [0, 1, 0];
    const n = [-dz / l, 0, dx / l], v = (p, s) => this.cv(p, n, CABLE, col, 0, o[0] * s, o[1] * s, o[2] * s, r);
    v(a, -1); v(b, -1); v(b, 1); v(a, -1); v(b, 1); v(a, 1);
  }
}
export function normal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// ---------- las dos mallas ----------
export class Obra {
  // fuente(x, z) → [{ d, p, lod }] piezas a la vista, lo cercano primero. arma(pieza, lod) → generador que devuelve un Molde.
  constructor({ nombre, manifest, env, shadowTex, maxS, maxC, fuente, arma, fijo, renueva = 32 }) {
    this.maxS = maxS; this.maxC = maxC; this.fuente = fuente; this.arma = arma; this.fijo = fijo || null; this.renueva = renueva;
    this.uCoche = Array.from({ length: COCHES }, () => new THREE.Vector4()); this.uGiro = Array.from({ length: COCHES }, () => new THREE.Vector2());
    this.uBarrera = new Array(BARRERAS).fill(1.45);
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uCoche: { value: this.uCoche }, uGiro: { value: this.uGiro }, uBarrera: { value: this.uBarrera } };
    this.matS = new THREE.ShaderMaterial({ uniforms, vertexShader: SUELO_VERT, fragmentShader: SUELO_FRAG, side: THREE.DoubleSide });
    this.matC = new THREE.ShaderMaterial({ uniforms, vertexShader: COSA_VERT, fragmentShader: COSA_FRAG, side: THREE.DoubleSide });
    this.group = new THREE.Group(); this.group.name = nombre;
    this.mallas = null; this.obra = null; this.cx = this.cz = 1e9; this.sucio = true; this.ox = this.oz = 0; this.moldes = new Set();
    this.stats = { s: 0, c: 0, peor: 0, armados: 0 };
  }
  // Las mallas se crean recién cuando hay algo que mostrar: lejos de todo no cuestan nada.
  _crea() {
    const geo = (lista, max) => {
      const g = new THREE.BufferGeometry(), at = lista.map(([n, k, T, norm]) => { const a = new THREE.BufferAttribute(new T(max * k), k, !!norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
      g.setDrawRange(0, 0); return [g, at];
    };
    const [gs, as] = geo([['position', 3, Float32Array], ['normal', 3, Int8Array, true], ['dato', 4, Float32Array], ['ancho', 1, Float32Array]], this.maxS);
    const [gc, ac] = geo([['position', 3, Float32Array], ['nk', 4, Int8Array, true], ['tinte', 4, Uint8Array, true], ['aux', 4, Float32Array]], this.maxC);
    this.mallas = [new THREE.Mesh(gs, this.matS), new THREE.Mesh(gc, this.matC)];
    for (const m of this.mallas) { m.frustumCulled = false; m.visible = false; this.group.add(m); }
    this.at = [as, ac];
    this.borrador = [as.map((a) => new a.array.constructor(a.array.length)), ac.map((a) => new a.array.constructor(a.array.length))];
  }
  _copia(k, M, i0, i1, n, dx, dz) { // vértices [i0, i1) del molde a partir del lugar n
    const B = this.borrador[k];
    if (k === 0) {
      const [P, N, D, W] = B;
      for (let i = i0, m = i0 * NS; i < i1; i++, m += NS, n++) {
        P[n * 3] = M[m] + dx; P[n * 3 + 1] = M[m + 1]; P[n * 3 + 2] = M[m + 2] + dz;
        N[n * 3] = M[m + 3] * 127; N[n * 3 + 1] = M[m + 4] * 127; N[n * 3 + 2] = M[m + 5] * 127;
        D[n * 4] = M[m + 6]; D[n * 4 + 1] = M[m + 7]; D[n * 4 + 2] = M[m + 8]; D[n * 4 + 3] = M[m + 9]; W[n] = M[m + 10];
      }
    } else {
      const [P, N, C, A] = B;
      for (let i = i0, m = i0 * NC; i < i1; i++, m += NC, n++) {
        const movil = M[m + 6] === COCHE;
        P[n * 3] = M[m] + (movil ? 0 : dx); P[n * 3 + 1] = M[m + 1]; P[n * 3 + 2] = M[m + 2] + (movil ? 0 : dz);
        N[n * 4] = M[m + 3] * 127; N[n * 4 + 1] = M[m + 4] * 127; N[n * 4 + 2] = M[m + 5] * 127; N[n * 4 + 3] = M[m + 6];
        C[n * 4] = Math.sqrt(M[m + 7]) * 255; C[n * 4 + 1] = Math.sqrt(M[m + 8]) * 255; C[n * 4 + 2] = Math.sqrt(M[m + 9]) * 255; C[n * 4 + 3] = M[m + 10] * 127.5;
        A[n * 4] = M[m + 11]; A[n * 4 + 1] = M[m + 12]; A[n * 4 + 2] = M[m + 13]; A[n * 4 + 3] = M[m + 14];
      }
    }
  }
  // Un paso por cuadro, hasta PLAZO ms.
  update(camera) {
    const x = camera.position.x, z = camera.position.z, t0 = performance.now(), fin = t0 + PLAZO;
    if (!this.obra) {
      if (!this.sucio && Math.hypot(x - this.cx, z - this.cz) < this.renueva) return;
      this.sucio = false; this.cx = x; this.cz = z;
      this.obra = this._pasos(x, z);
    }
    let r;
    do { r = this.obra.next(); if (r.value === 'espera') break; } while (!r.done && performance.now() < fin);
    if (r.done) this.obra = null;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
  }
  *_pasos(x, z) {
    const lista = this.fuente(x, z);
    yield;
    const usados = new Set(), partes = [];
    if (this.fijo) partes.push({ M: yield* this.fijo(), dx: 0, dz: 0 });
    for (const { p, lod } of lista) {
      const k = 'm' + lod;
      let M = p[k];
      if (!M) {
        const m = yield* this.arma(p, lod);
        M = p[k] = { S: Float32Array.from(m.S), C: Float32Array.from(m.C) };
        this.stats.armados++; yield;
      }
      usados.add(p); this.moldes.add(p);
      partes.push({ M, dx: p.ox - x, dz: p.oz - z });
    }
    let total = 0; for (const q of partes) total += q.M.S.length + q.M.C.length;
    if (!total && !this.mallas) return;
    if (!this.mallas) this._crea();
    const n = [0, 0];
    for (const q of partes) {
      for (let k = 0; k < 2; k++) {
        const M = k ? q.M.C : q.M.S, ancho = k ? NC : NS, nv = M.length / ancho;
        if (!nv || n[k] + nv > (k ? this.maxC : this.maxS)) continue;
        for (let i = 0; i < nv; i += 1500) { this._copia(k, M, i, Math.min(nv, i + 1500), n[k] + i, q.dx, q.dz); yield; }
        n[k] += nv;
      }
    }
    for (let k = 0; k < 2; k++) {
      const m = this.mallas[k];
      for (let i = 0; i < this.at[k].length; i++) {
        const a = this.at[k][i]; a.array.set(this.borrador[k][i].subarray(0, n[k] * a.itemSize));
        a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n[k]) * a.itemSize); a.needsUpdate = true;
      }
      m.geometry.setDrawRange(0, n[k]); m.visible = n[k] > 0; m.position.set(x, 0, z); m.updateMatrixWorld();
    }
    this.ox = x; this.oz = z; this.stats.s = n[0] / 3; this.stats.c = n[1] / 3;
    for (const p of this.moldes) if (!usados.has(p)) { p.m0 = p.m1 = p.m2 = null; this.moldes.delete(p); } // lo que quedó atrás se suelta
  }
}
