// Los cuerpos de Juan Chelo y Josefina: mallas con huesos propias, solo para ellos (la gente de la calle sigue en gente.js). Se bajan con el modo historia.
// data/historia/juanchelo.bin y josefina.bin traen la malla, los huesos y la caminata, el trote y la carrera grabados de personas (tools/personaje/).
// Aquí se mezclan esos movimientos según la velocidad: la fase avanza con lo caminado, así el pie apoyado no patina. Encima van los
// pies sobre el desnivel, la bici, el teléfono, la boca, los ojos y su sombra de verdad.
import * as THREE from 'three';
import { ATMOS_GLSL } from './shaders.js';

const { clamp, lerp } = THREE.MathUtils, V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const LADO = 1.35; // medio lado de lo que ve la luz (m)
const enAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a)), suave = (dt, k) => 1 - Math.exp(-dt * k);

const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uLogF; uniform vec3 uRel, uVaiven; uniform mat4 uLuz;
attribute vec4 aN; attribute vec3 aR; attribute vec2 aM; attribute float aO; // normal y material; punto en reposo; medidas; cuánto cielo ve
varying vec3 vRel, vN, vR, vL; varying vec3 vM; flat varying int vMat;
void main() {
  mat4 h = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y) + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w);
  mat3 g = mat3(modelMatrix); vec3 p = (h * vec4(position, 1.0)).xyz; if (aN.w > 9.5) p += uVaiven * aM.y * aM.y; p = g * p; // las puntas de la melena se quedan atrás
  vN = g * mat3(h) * aN.xyz; vR = aR; vM = vec3(aM, aO); vMat = int(aN.w + 0.5);
  vRel = uRel + p; vL = (uLuz * vec4(p + normalize(vN) * 0.012, 1.0)).xyz * 0.5 + 0.5;
  vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.0); c.z = (log2(max(1e-6, 1.0 + c.w * 0.997)) * uLogF - 1.0) * c.w; gl_Position = c;
}`;
const LUZ_GLSL = /* glsl */ `
uniform sampler2D uTapa;
float hondura(vec2 q) { vec3 t = texture2D(uTapa, q).rgb; return t.r + t.g / 255.0; }`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ_GLSL}
uniform sampler2D uCara; uniform float uNoche, uSol, uMochila; uniform int uRopa; // uRopa 0: uniforme; 1: polerón y jeans; 2: ropa nueva
varying vec3 vRel, vN, vR, vL; varying vec3 vM; flat varying int vMat;
float azar(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float azar2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azar(i), azar(i + vec3(1, 0, 0)), f.x), mix(azar(i + vec3(0, 1, 0)), azar(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(azar(i + vec3(0, 0, 1)), azar(i + vec3(1, 0, 1)), f.x), mix(azar(i + vec3(0, 1, 1)), azar(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 sRGB(float r, float g, float b) { vec3 c = vec3(r, g, b) / 255.0; return c * c; }
float raya(float d, float w) { return 1.0 - smoothstep(w, w + clamp(fwidth(d), 1e-5, 0.0025) * 1.2, abs(d)); }
void main() {
  float d = length(vRel), ax = abs(vR.x), brillo = 0.0, filo = 24.0, pliegue = 0.0, tela = 0.0, pelo = 0.0; vec3 N = normalize(vN), V = -vRel / d, col = vec3(0.5), p = vR; int m = vMat;
  if (!gl_FrontFacing && m != 0) N = -N; if (uMochila < 0.5 && (m == 7 || m == 8)) discard;
  float cerca = 1.0 - smoothstep(6.0, 16.0, d);
  if (m == 0) {
    #ifdef ELLA
    col = sRGB(194.0, 145.0, 113.0) * (0.96 + 0.08 * ruido(p * 60.0));
    #else
    col = sRGB(188.0, 138.0, 104.0) * (0.95 + 0.10 * ruido(p * 60.0));
    #endif
    if (p.y > 1.47 && vM.y > 0.0 && p.z > 0.06) { vec2 q = vec2((p.x + 0.08) / 0.16, (p.y - 1.472) / 0.196); vec3 t = texture2D(uCara, q).rgb * 2.0; col *= mix(vec3(1.0), t * t, smoothstep(0.02, 0.25, vM.y)); }
    #ifdef ELLA
    if (vM.x > -0.006) col = mix(col, sRGB(36.0, 24.0, 19.0), smoothstep(-0.006, 0.004, vM.x + 0.004 * (azar2(floor(p.xz * 900.0)) - 0.5)) * 0.92);
    #else
    if (vM.x > -0.003) col = mix(col, sRGB(34.0, 27.0, 24.0), smoothstep(-0.003, 0.006, vM.x) * 0.85); // el cuero cabelludo, bajo el pelo
    #endif
    if (p.y < 1.0) col *= vec3(1.0, 0.93, 0.90); // las manos
    brillo = 0.10; filo = 18.0;
  } else if (m == 1) {
    vec2 o = vec2(ax - OJO_X, p.y - OJO_Y); float r = length(o); col = vec3(0.60, 0.57, 0.54) * (1.0 - 0.35 * smoothstep(0.007, 0.0125, r));
    if (p.z > OJO_Z) { col = mix(col, mix(sRGB(74.0, 45.0, 28.0), sRGB(38.0, 24.0, 17.0), smoothstep(0.0035, 0.0058, r)), 1.0 - smoothstep(0.0056, 0.0062, r)); col *= 1.0 - 0.97 * (1.0 - smoothstep(0.0022, 0.0027, r)); }
    col *= 0.55 + 0.45 * smoothstep(0.0045, -0.001, o.y); brillo = 0.9; filo = 220.0;
  } else if (m == 2) {
    col = uRopa == 1 ? sRGB(66.0, 82.0, 112.0) : uRopa == 2 ? sRGB(34.0, 35.0, 40.0) : PANTALON; tela = 1.0; pliegue = 0.45;
    col *= 1.0 - 0.25 * cerca * raya(p.y - 0.084, 0.0007); // la basta
    col *= 1.0 + 0.10 * (ruido(vec3(p.x * 900.0, p.y * 90.0, p.z * 900.0)) - 0.5) * cerca;
    if (abs(p.y - 0.98) < 0.018) col = vec3(0.012);
  } else if (uRopa > 0 && (m == 3 || m == 4)) { // el polerón: la camisa y el chaleco del mismo género, sin insignia
    if (vM.x < 0.0) discard;
    col = uRopa == 1 ? sRGB(84.0, 100.0, 90.0) : sRGB(232.0, 230.0, 226.0); tela = 1.3; pliegue = 0.8; if (m == 3 && vM.y < 0.5 && vM.x < 0.05) col *= 0.82;
    if (uRopa == 2 && m == 4 && p.z > 0.0 && abs(p.y - 1.215) < 0.030 && ax < 0.085) col = mix(col, sRGB(214.0, 58.0, 42.0), step(0.32, fract(p.x * 34.0 + 0.5 * (p.y - 1.215) * 34.0)));
  } else if (m == 3) {
    if (vM.x < 0.0) discard;
    col = sRGB(233.0, 232.0, 227.0); tela = 0.7; pliegue = 1.0;
    if (vM.x < 0.30 && vM.y < 0.5) col *= 1.0 - 0.22 * cerca * raya(vM.x - 0.058, 0.0010); // el puño doblado
    if (vM.y < 0.5 && p.z > 0.0 && vM.x > 0.31) { col *= 1.0 - 0.25 * cerca * raya(p.x + 0.014, 0.0006); if (length(vec2(p.x, mod(p.y, 0.075) - 0.037)) < 0.0052) col = vec3(0.55, 0.53, 0.48); }
  } else if (m == 4) {
    if (vM.x < 0.0) discard;
    col = sRGB(28.0, 34.0, 54.0); tela = 1.6; pliegue = 0.7;
    float punto = sin(p.x * 1500.0 + sin(p.y * 1300.0) * 1.2), borde = 1.0 - smoothstep(0.013, 0.015, vM.x);
    col *= 1.0 + 0.16 * punto * cerca * (1.0 - smoothstep(1.5, 4.0, d)); col *= mix(1.0, 0.72, borde); col = mix(col, sRGB(196.0, 190.0, 176.0), raya(vM.x - 0.0075, 0.0014) * step(1.0, p.y));
    vec2 e = vec2(p.x - 0.072, p.y - 1.245); float esc = max(abs(e.x) - 0.017, max(e.y - 0.020, -e.y - 0.020 + abs(e.x) * 0.55)); // la insignia
    if (p.z > 0.0 && esc < 0.0) { col = esc > -0.0025 ? sRGB(206.0, 176.0, 84.0) : e.x * e.y > 0.0 ? sRGB(150.0, 38.0, 40.0) : sRGB(224.0, 220.0, 208.0); }
  } else if (m == 5) {
    col = uRopa == 2 ? sRGB(206.0, 52.0, 38.0) : sRGB(30.0, 30.0, 33.0); brillo = 0.12; filo = 20.0; float t = p.z - 0.02, y = p.y;
    float cx = ax - mix(0.092, 0.122, clamp(p.z / 0.13 + 0.15, 0.0, 1.0)); // al medio del empeine
    if (p.z > 0.022 && p.z < 0.105 && abs(cx) < 0.021 && N.y > 0.0) col = mix(col, sRGB(226.0, 224.0, 218.0), step(0.55, fract(p.z * 72.0 + abs(cx) * 9.0)));
    if (p.z > 0.125) col *= 1.5; if (abs(p.z + 0.045 + y * 0.3) < 0.012 && N.y < 0.6) col = sRGB(205.0, 203.0, 197.0);
  } else if (m == 6) { col = sRGB(222.0, 219.0, 210.0); if (abs(p.y - 0.012) < 0.0018) col *= 0.55; if (p.y < 0.004) col *= 0.4; }
  else if (m == 7) {
    col = MOCHILA; tela = 1.5; pliegue = 0.5; brillo = 0.05; bool bol = vM.x > 0.31; float y = bol ? p.y - 1.105 : p.y - 1.185;
    float cierre = bol ? y - 0.062 : p.z < -0.16 ? y - 0.135 : 9.0; col = mix(col, vec3(0.010), raya(cierre, 0.0045)); if (abs(cierre) < 0.0012) col = vec3(0.10);
    if (bol && length(vec2(p.x, y + 0.01) * vec2(1.0, 1.6)) < 0.024) col = sRGB(190.0, 62.0, 40.0);
    col *= 1.0 + 0.15 * (step(0.5, fract(p.x * 260.0)) - 0.5) * (step(0.5, fract(p.y * 260.0)) - 0.5) * 2.0 * cerca;
  } else if (m == 8) { col = MOCHILA * 0.75 * (abs(abs(vM.y) - 0.72) < 0.06 ? 1.7 : 1.0); }
  else if (m == 9) { // el pelo: capas; en cada una quedan los mechones que llegan hasta ahí
    vec3 q = p - vec3(0.006, 1.655, 0.012); float a = atan(q.x, q.z), r = acos(clamp(normalize(q).y, -1.0, 1.0)), h = vM.y; 
    float w = a + 0.10 * sin(r * 9.0 + a * 3.0), k1 = floor(w * 62.0), k2 = floor(w * 150.0 + 7.0 * r), mech = azar2(vec2(k1, floor(r * 5.0 + azar2(vec2(k1, 3.0)) * 5.0))), fino = azar2(vec2(k2, floor(r * 9.0)));
    float borde = abs(fract(w * 62.0) - 0.5) * 2.0, alto = (0.35 + 0.65 * mech) * (1.0 - 0.45 * borde * borde) * (0.62 + 0.38 * fino); alto = mix(1.0, alto, smoothstep(0.003, 0.016, vM.x));
    if (vM.x < 0.009) alto *= step(0.25, azar2(floor(vec2(a * 170.0, r * 170.0)))); if (h > alto || vM.x < 0.0015) discard;
    col = mix(sRGB(20.0, 15.0, 13.0), sRGB(58.0, 43.0, 34.0), h * h) * (0.75 + 0.5 * fino); brillo = 0.07 * h; filo = 14.0;
  }
  else if (m == 10) { // la melena: cada cinta es un mechón de pelos que se separan en los bordes y en la punta
    float id = floor(vM.x / 0.01), u = fract(vM.x / 0.01), v = vM.y, k = floor(u * 11.0 + sin(v * 5.0 + id) * 0.6), a = azar2(vec2(k, id)), hebra = abs(fract(u * 11.0 + sin(v * 5.0 + id) * 0.6) - 0.5) * 2.0, orilla = min(u, 1.0 - u) * 2.0;
    if (orilla < 0.22 * a + 0.10 * smoothstep(0.5, 1.0, v) || v > 0.80 + 0.20 * a || (v > 0.55 && hebra > 1.25 - 0.55 * v)) discard;
    col = mix(sRGB(30.0, 20.0, 16.0), sRGB(56.0, 37.0, 28.0), a * 0.7 + 0.3 * v) * (0.80 + 0.35 * azar2(vec2(id, 5.0))) * (1.0 - 0.35 * hebra * cerca);
    vec3 T = normalize(vec3(0.0, -1.0, 0.0) + N * N.y + 0.001); vec3 Hh = normalize(uSunDir + V); float th = dot(T, Hh) + (a - 0.5) * 0.16; brillo = 0.0; pelo = pow(max(1.0 - th * th, 0.0), 40.0) * 0.10 + pow(max(1.0 - (th + 0.14) * (th + 0.14), 0.0), 14.0) * 0.035;
  }
  if (pliegue > 0.0 && cerca > 0.0) { // arrugas finas de la tela
    vec3 q = p * vec3(34.0, 15.0, 34.0) + 3.0; float e = 0.35, c0 = ruido(q) + 0.5 * ruido(q * 2.3);
    vec3 g = vec3(ruido(q + vec3(e, 0, 0)) + 0.5 * ruido((q + vec3(e, 0, 0)) * 2.3), ruido(q + vec3(0, e, 0)) + 0.5 * ruido((q + vec3(0, e, 0)) * 2.3), ruido(q + vec3(0, 0, e)) + 0.5 * ruido((q + vec3(0, 0, e)) * 2.3)) - c0;
    N = normalize(N - (g - dot(g, N) * N) * 0.42 * pliegue * cerca); col *= 1.0 + (c0 - 0.75) * 0.07 * cerca;
  }
  // Sombra propia, desde la luz.
  float s = 0.0, paso = 1.6 / float(textureSize(uTapa, 0).x), z = vL.z - 0.006;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += step(z, hondura(vL.xy + vec2(float(i), float(j)) * paso));
  s /= 9.0; float nl = dot(N, uSunDir), sol = uSol * sombraDe(vRel) * mix(s, 1.0, smoothstep(0.04, -0.02, uSunDir.y)), ao = 0.30 + 0.70 * vM.z; if (uMochila < 0.5 && (m == 3 || m == 4) && p.y > 0.95) ao = max(ao, 0.92); // sin la mochila, tampoco su sombra pintada en la espalda
  float da = max(nl, 0.0); vec3 dir = vec3(da * sol); if (m == 0) dir = mix(dir, vec3(max((nl + 0.22) / 1.22, 0.0), max((nl + 0.09) / 1.09, 0.0), da) * mix(sol, uSol, 0.10), 0.65); if (m >= 9) dir = vec3((0.35 + 0.65 * da) * sol * smoothstep(-0.35, 0.2, nl));
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.68 + 0.32 * N.y) * (0.62 + 0.38 * uSol) + uSunColor * vec3(1.0, 0.93, 0.82) * 0.12 * max(uSunDir.y, 0.0) * (1.0 - 0.4 * N.y); // la misma luz de la gente
  vec3 H = normalize(uSunDir + V); float bl = brillo * pow(max(dot(N, H), 0.0), filo) * sol, orilla = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 c = col * (uSunColor * dir + amb * ao) + uSunColor * bl * step(-0.1, nl) + amb * ao * orilla * (tela * 0.035 + (m == 1 ? 0.01 : brillo * 0.12));
  c += uSunColor * vec3(1.0, 0.82, 0.62) * pelo * sol * ao * smoothstep(-0.2, 0.4, nl);
  c += vec3(1.0, 0.70, 0.38) * (col * 0.55 + 0.004) * uNoche * (0.75 + 0.25 * N.y);
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const TAPA_VERT = /* glsl */ `
#ifdef HUESOS
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aN; attribute vec2 aM; uniform float uMochila;
#endif
varying float vC;
void main() {
  vC = 1.0; vec3 p = position;
  #ifdef HUESOS
  mat4 h = skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y) + skinWeight.z * getBoneMatrix(skinIndex.z) + skinWeight.w * getBoneMatrix(skinIndex.w); p = (h * vec4(p, 1.0)).xyz;
  if (aN.w > 9.5) vC = 1.0; else if (aN.w > 8.5) vC = aM.y < 0.62 ? 1.0 : -1.0; else if (aN.w > 2.5 && aN.w < 4.5) vC = aM.x; else if (aN.w > 6.5 && uMochila < 0.5) vC = -1.0;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const TAPA_FRAG = 'varying float vC; void main() { if (vC < 0.0) discard; float z = min(gl_FragCoord.z, 0.999) * 255.0; gl_FragColor = vec4(floor(z) / 255.0, fract(z), 0.0, 1.0); }';
// La sombra en el suelo: la silueta que ve la luz, solo detrás del cuerpo, más borrosa mientras más lejos del pie, y el contacto bajo cada zapatilla.
const SOMBRA_VERT = /* glsl */ `
uniform vec3 uRel; uniform mat4 uLuz; varying vec3 vRel, vP, vL; varying float vZ;
void main() { vP = position; vRel = uRel + position; vL = (uLuz * vec4(position, 1.0)).xyz * 0.5 + 0.5; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.0); vZ = 1.0 + c.w * 0.994; c.z = 0.0; gl_Position = c; }`;
const SOMBRA_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ_GLSL}
uniform float uLogF, uSol; uniform vec4 uPies[2]; varying vec3 vRel, vP, vL; varying float vZ;
void main() {
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5;
  float r = 0.0022 + 0.007 * smoothstep(0.1, 3.0, length(vP.xz)), s = 0.0, t = 0.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 q = vL.xy + vec2(float(i), float(j)) * r * 0.5; float w = 3.0 - max(abs(float(i)), abs(float(j))); t += w; if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) s += w * step(hondura(q), min(0.998, vL.z + 0.001)); }
  float a = s / t * uSol * sombraDe(vRel) * smoothstep(0.03, 0.12, uSunDir.y) * 0.62, toca = 0.0;
  for (int k = 0; k < 2; k++) { vec2 e = vP.xz - uPies[k].xz; toca = max(toca, 0.55 * exp(-dot(e, e) / 0.012) * uPies[k].w); }
  a = (1.0 - (1.0 - a) * (1.0 - toca)) * airTransmit(cameraPosition.y, vRel, length(vRel)).g; if (a < 0.01) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

// Cuánto pesa cada movimiento a cada velocidad (m/s).
const TRAMOS = [[0, 'quieto'], [1.05, 'camina'], [2.1, 'camina'], [3.1, 'trota'], [3.9, 'trota'], [5.4, 'corre']];
const _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _m = new THREE.Matrix4(), EJEX = new V3(1, 0, 0), EJEY = new V3(0, 1, 0), EJEZ = new V3(0, 0, 1);

// Lo que cambia de un cuerpo a otro: el porte respecto de los 1,70 m en que está hecho, dónde van los ojos y los colores.
const CUERPOS = {
  juanchelo: { porte: 1, def: { OJO_X: '0.0315', OJO_Y: '1.5852', OJO_Z: '0.13', PANTALON: 'sRGB(84.0, 88.0, 95.0)', MOCHILA: 'sRGB(44.0, 50.0, 58.0)' } },
  josefina: { porte: 0.95, capas: 2, def: { ELLA: 1, OJO_X: '0.0322', OJO_Y: '1.5824', OJO_Z: '0.112', PANTALON: 'sRGB(58.0, 61.0, 68.0)', MOCHILA: 'sRGB(98.0, 40.0, 46.0)' } },
};
export const TIENE_CUERPO = (id) => id in CUERPOS;

export class Personaje {
  constructor({ env, uNoche, suelo, liviano, quien = 'juanchelo' }) {
    this.quien = quien; this.porte = CUERPOS[quien].porte; this.pelo = new V3(); this.peloV = new V3();
    this.capas = CUERPOS[quien].capas || (liviano ? 9 : 14); const px = liviano ? 512 : 1024; // capas del pelo y píxeles de la sombra
    this.suelo = suelo; this.root = new THREE.Group(); this.root.name = 'personaje'; this.listo = false; this.fase = 0; this.v = 0; this.yaw = null; this.t = 0; this.aire = 0; this.charla = 0; this.fono = 0; this.bici = 0; this.boca = 0; this.pest = 2; this.hundido = 0; this.vh = 0; this.giro = 0; this.ladea = 0; this.mira = 0; this.baja = 0; this.pies = [0, 0];
    this.tapa = new THREE.WebGLRenderTarget(px, px, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.u = { ...env, uNoche: uNoche || { value: 0 }, uRel: { value: new V3() }, uLuz: { value: new THREE.Matrix4() }, uTapa: { value: this.tapa.texture }, uCara: { value: null }, uVaiven: { value: new V3() }, uSol: { value: 1 }, uRopa: { value: 0 }, uMochila: { value: 1 }, uPies: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
    this.sol = new THREE.OrthographicCamera(-LADO, LADO, LADO, -LADO, 0.1, 6); this.escLuz = new THREE.Scene(); this.escLuz.matrixWorldAutoUpdate = true;
  }
  async carga(base = new URL('../data/historia/', import.meta.url)) {
    const [b, cara] = await Promise.all([fetch(new URL(this.quien + '.bin', base)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }), new THREE.TextureLoader().loadAsync(new URL(this.quien + '.webp', base).href)]);
    cara.generateMipmaps = true; cara.minFilter = THREE.LinearMipmapLinearFilter; cara.anisotropy = 4; this.u.uCara.value = cara; this._arma(b); this.listo = true; return this;
  }
  _arma(b) {
    const hl = new Uint32Array(b, 0, 1)[0], CAPAS = this.capas, H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), n = H.n; let o = 4 + hl;
    const lee = (T, k) => { const a = new T(b, o, k); o += (a.byteLength + 3) & ~3; return a; };
    const P = lee(Uint16Array, n * 4), N = lee(Int8Array, n * 4), SI = lee(Uint8Array, n * 4), SW = lee(Uint8Array, n * 4), M = lee(Int16Array, n * 2), D = lee(Uint16Array, H.i);
    const ix = new Uint32Array(H.i); for (let i = 0, a = 0; i < H.i; i++) { const d = D[i]; a += (d >>> 1) ^ -(d & 1); ix[i] = a; }
    const [g0, gn] = H.grupos.pelo, pel = ix.subarray(g0, g0 + gn), v0 = Math.min(...pel), nv = Math.max(...pel) - v0 + 1, T = n + nv * (CAPAS - 1);
    const pos = new Float32Array(T * 3), rep = new Float32Array(T * 3), nor = new Float32Array(T * 4), si = new Uint8Array(T * 4), sw = new Uint8Array(T * 4), med = new Float32Array(T * 2), cie = new Float32Array(T);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = rep[i * 3 + k] = H.mn[k] + (P[k * n + i] / 65535) * H.tam[k]; nor[i * 4 + k] = N[k * n + i] / 127; }
      nor[i * 4 + 3] = N[3 * n + i]; cie[i] = P[3 * n + i] / 65535; for (let k = 0; k < 4; k++) { si[i * 4 + k] = SI[k * n + i]; sw[i * 4 + k] = SW[k * n + i]; }
      med[i * 2] = (M[i] / 32767) * 0.32; med[i * 2 + 1] = M[n + i] / 32767;
    }
    // El pelo: la misma piel de la cabeza repetida en capas hacia afuera, peinada desde el remolino hacia adelante.
    const otro = new Uint32Array(gn * (CAPAS - 1)), C = new V3(0.006, 1.655, 0.012);
    for (let c = 0; c < CAPAS; c++) for (let i = 0; i < nv; i++) {
      const s = v0 + i, t = c ? n + (c - 1) * nv + i : s, h = (c + 1) / CAPAS, l = med[s * 2]; _a.set(rep[s * 3], rep[s * 3 + 1], rep[s * 3 + 2]); _b.set(nor[s * 4], nor[s * 4 + 1], nor[s * 4 + 2]);
      _c.copy(_a).sub(C).normalize(); _d.set(0, -1, 0).addScaledVector(_c, _c.y); const w = _d.length(); if (w > 1e-3) _d.multiplyScalar(1 / Math.max(0.35, w)); _d.z += 0.25; _a.addScaledVector(_b, l * h * (1 - 0.18 * h)).addScaledVector(_d, l * 0.55 * h * h);
      _a.toArray(pos, t * 3); if (c) { for (let k = 0; k < 3; k++) rep[t * 3 + k] = rep[s * 3 + k]; for (let k = 0; k < 4; k++) { nor[t * 4 + k] = nor[s * 4 + k]; si[t * 4 + k] = si[s * 4 + k]; sw[t * 4 + k] = sw[s * 4 + k]; } } cie[t] = cie[s] * (0.45 + 0.55 * h); med[t * 2] = l; med[t * 2 + 1] = h - 0.5 / CAPAS;
    }
    for (let c = 1; c < CAPAS; c++) for (let i = 0; i < gn; i++) otro[(c - 1) * gn + i] = pel[i] - v0 + n + (c - 1) * nv;
    const todo = new Uint32Array(ix.length + otro.length); todo.set(ix); todo.set(otro, ix.length);
    const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(todo, 1));
    for (const [k, a, d, z] of [['position', pos, 3], ['aR', rep, 3], ['aN', nor, 4], ['aM', med, 2], ['aO', cie, 1], ['skinIndex', si, 4], ['skinWeight', sw, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(a, d, !!z));
    // Huesos: viven aparte del mundo, en torno al cero, para que a 50 km del origen no tiriten.
    this.h = {}; this.reposo = {}; const huesos = H.huesos.map((nm, i) => { const q = new THREE.Bone(); q.name = nm; const p = H.pos[i], a = H.padre[i], r = a < 0 ? [0, 0, 0] : H.pos[a]; q.position.set(p[0] - r[0], p[1] - r[1], p[2] - r[2]); this.h[nm] = q; this.reposo[nm] = new V3(...p); return q; });
    huesos.forEach((q, i) => { if (H.padre[i] >= 0) huesos[H.padre[i]].add(q); }); this.esq = new THREE.Skeleton(huesos, H.pos.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))); this.pelvis = huesos[0]; this.pelvis0 = this.pelvis.position.clone();
    const malla = (mat) => { const m = new THREE.SkinnedMesh(g, mat); m.bindMode = THREE.DetachedBindMode; m.bind(this.esq, new THREE.Matrix4()); m.frustumCulled = false; return m; };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, defines: CUERPOS[this.quien].def, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.malla = malla(this.mat); this.malla.name = this.quien; this.malla.scale.setScalar(this.porte); this.root.add(this.malla);
    this.enLuz = malla(new THREE.ShaderMaterial({ defines: { HUESOS: 1 }, uniforms: { uMochila: this.u.uMochila }, vertexShader: TAPA_VERT, fragmentShader: TAPA_FRAG, side: THREE.DoubleSide })); this.enLuz.scale.setScalar(this.porte); this.escLuz.add(this.enLuz); this.matLuz = new THREE.ShaderMaterial({ vertexShader: TAPA_VERT, fragmentShader: TAPA_FRAG, side: THREE.DoubleSide });
    this.NX = 6; this.NZ = 14; const sg = new THREE.BufferGeometry(), si_ = []; for (let j = 0; j < this.NZ; j++) for (let i = 0; i < this.NX; i++) { const q = j * (this.NX + 1) + i; si_.push(q, q + this.NX + 1, q + 1, q + 1, q + this.NX + 1, q + this.NX + 2); }
    sg.setIndex(si_); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.NX + 1) * (this.NZ + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.sombra = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SOMBRA_VERT, fragmentShader: SOMBRA_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.sombra.frustumCulled = false; this.sombra.renderOrder = -1; this.sombra.name = 'sombra de ' + this.quien; this.root.add(this.sombra);
    this.anim = H.anim; this.clips = {}; for (const k in H.clips) { const c = H.clips[k], m = this.anim.length; this.clips[k] = { n: c.n, z: c.z, q: lee(Int16Array, m * 4 * c.n), p: lee(Int16Array, c.n * 3) }; }
    this.acum = this.anim.map(() => new Q4()); this.peso = { quieto: 1, camina: 0, trota: 0, corre: 0, charla: 0 };
    this.malla.onBeforeRender = (r, _, cam) => this._antes(r, cam); this.sombra.onBeforeRender = (r, _, cam) => { this.u.uRel.value.copy(this.root.position).sub(cam.position); };
  }

  // ---------- movimiento ----------
  // Suma un movimiento a la mezcla, en el punto u (0 a 1) de su ciclo.
  _suma(k, u, w) {
    const c = this.clips[k], n = c.n, f = (((u % 1) + 1) % 1) * n, a = Math.floor(f) % n, b = (a + 1) % n, t = f - Math.floor(f), q = c.q;
    for (let j = 0; j < this.anim.length; j++) {
      const o = j * 4 * n, A = this.acum[j]; let x = lerp(q[o + a], q[o + b], t), y = lerp(q[o + n + a], q[o + n + b], t), z = lerp(q[o + 2 * n + a], q[o + 2 * n + b], t), v = lerp(q[o + 3 * n + a], q[o + 3 * n + b], t);
      const s = (w / Math.hypot(x, y, z, v)) * (A.x * x + A.y * y + A.z * z + A.w * v < 0 ? -1 : 1); A.x += x * s; A.y += y * s; A.z += z * s; A.w += v * s;
    }
    const p = c.p; for (let i = 0; i < 3; i++) this.cad[i] += (lerp(p[a * 3 + i], p[b * 3 + i], t) / 20000) * w;
  }
  _gira(b, q) { b.parent ? b.parent.getWorldQuaternion(_q2) : _q2.identity(); _q3.copy(_q2).invert().multiply(q).multiply(_q2); b.quaternion.premultiply(_q3); b.updateMatrixWorld(true); } // q: giro en el espacio del cuerpo
  _apunta(b, de, a, w = 1) { _q.setFromUnitVectors(de.normalize(), a.normalize()); if (w < 1) _q.slerp(_q2.identity(), 1 - w); this._gira(b, _q); }
  // Dobla a-b-c para que c quede en `meta`; `polo`: hacia dónde va la rodilla o el codo.
  _dobla(a, b, c, meta, polo) {
    const A = a.getWorldPosition(new V3()), B = b.getWorldPosition(new V3()), C = c.getWorldPosition(new V3()), l1 = A.distanceTo(B), l2 = B.distanceTo(C), e = _d.copy(meta).sub(A), D = clamp(e.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995); e.normalize();
    const s = (l1 * l1 - l2 * l2 + D * D) / (2 * D), p = _e.copy(polo).addScaledVector(e, -polo.dot(e)).normalize(), R = new V3().copy(A).addScaledVector(e, s).addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - s * s))), M = new V3().copy(A).addScaledVector(e, D);
    this._apunta(a, B.sub(A), _a.copy(R).sub(A)); b.getWorldPosition(B); c.getWorldPosition(C); this._apunta(b, C.sub(B), _a.copy(M).sub(B));
  }
  viste(ropa, mochila) { this.u.uRopa.value = ropa; this.u.uMochila.value = mochila ? 1 : 0; }
  // e: x, y, z, yaw, v, aire, sol, visible, habla, conversa, fono, mira [x, z], sentado, bici { pedal, pend, inclina, partes }
  paso(dt, e) {
    if (!this.listo) return; const h = this.h, R = this.root; this.t += dt; R.visible = e.visible !== false; if (this.yaw === null || Math.hypot(e.x - R.position.x, e.z - R.position.z) > 4) { this.yaw = e.yaw; this.y = e.y; this.v = e.v; }
    e = this._bordea(dt, e);
    // El cuerpo gira y arranca con peso; al girar parado da pasitos.
    const yaw0 = this.yaw; this.yaw += enAngulo(e.yaw - this.yaw) * suave(dt, e.bici ? 60 : 13); const vg = dt > 0 ? enAngulo(this.yaw - yaw0) / dt : 0; this.giro += (vg - this.giro) * suave(dt, 9);
    const v0 = this.v; this.v += (e.v - this.v) * suave(dt, 10); const ace = dt > 0 ? (this.v - v0) / dt : 0; this.y = e.aire || e.bici ? e.y : this.y + (e.y - this.y) * suave(dt, 16); if (Math.abs(this.y - e.y) > 0.4) this.y = e.y;
    const va = (k, m, r) => { this[k] += (m - this[k]) * suave(dt, r); return this[k]; }, cae = va('aire', e.aire ? 1 : 0, e.aire ? 9 : 14), enBici = va('bici', e.bici ? 1 : 0, 12), fono = va('fono', e.fono && !e.bici ? 1 : 0, 7), conv = va('charla', e.conversa && e.habla && !e.fono ? 1 : 0, 4);
    if (this.volaba && !e.aire) this.vh -= Math.min(1.6, 0.5 + (this.alto || 0) * 0.5); if (e.aire) this.alto = Math.max(0, (this.y0 ?? e.y) - e.y); else this.y0 = e.y; if (e.aire) this.y0 = Math.max(this.y0 ?? e.y, e.y); this.volaba = !!e.aire;
    this.vh += (-this.hundido * 190 - this.vh * 20) * dt; this.hundido = clamp(this.hundido + this.vh * dt, -0.22, 0.03); // las piernas amortiguan al caer
    const vv = Math.max(this.v, Math.min(0.7, Math.abs(this.giro) * 0.22)), W = this.peso; for (const k in W) W[k] = 0;
    let i = 0; while (i < TRAMOS.length - 2 && vv > TRAMOS[i + 1][0]) i++; const [a0, ka] = TRAMOS[i], [a1, kb] = TRAMOS[i + 1], tt = clamp((vv - a0) / (a1 - a0), 0, 1); W[ka] += 1 - tt; W[kb] += tt; W.charla = W.quieto * conv; W.quieto *= 1 - conv;
    let z = 0; for (const k of ['camina', 'trota', 'corre']) z += W[k] * this.clips[k].z; const mov = 1 - W.quieto - W.charla; if (mov > 0.01 && !e.aire) this.fase = (this.fase + (vv * dt) / Math.max(0.35, z * this.porte)) % 1; else if (e.aire) this.fase = (this.fase + dt * 0.25) % 1;
    for (const q of this.acum) q.set(0, 0, 0, 0); this.cad = [0, 0, 0];
    const sa = cae * 0.75; for (const k in W) if (W[k] > 0.001) this._suma(k, k === 'quieto' ? this.t / 3.6 : k === 'charla' ? this.t / 8.4 : this.fase, W[k] * (1 - sa)); if (sa > 0.001) this._suma('corre', 0.93, sa);
    this.anim.forEach((k, j) => h[k].quaternion.copy(this.acum[j].normalize())); const P = this.pelvis; P.position.set(this.pelvis0.x + this.cad[0], this.pelvis0.y + this.cad[1], this.pelvis0.z + this.cad[2]);
    // Se inclina al doblar corriendo y al partir o frenar.
    this.ladea += (clamp(-this.giro * this.v * 0.022, -0.22, 0.22) - this.ladea) * suave(dt, 7); this.baja += (clamp(ace * 0.018, -0.12, 0.14) - this.baja) * suave(dt, 6);
    for (const k of ['ojoL', 'ojoR', 'parpadoL', 'parpadoR', 'mandibula']) h[k].quaternion.identity();
    P.updateMatrixWorld(true); this.pies[0] = this.pies[1] = 0; if (enBici > 0.02 && e.bici) this._enBici(e, enBici); else if (e.sentado) this._sienta(); else { if (enBici < 0.02 && !e.bici) this._inclina(1 - cae); this._suelo(e, 1 - cae, dt); }
    this._arriba(e, dt, fono, conv);
    if (dt > 0) { // la melena se queda atrás al avanzar y al girar, y vuelve como resorte
      const f = this.pelo, w = this.peloV, sal = Math.min(1, this.v / 3) * 0.012 * Math.sin(this.fase * 12.566), d = Math.min(dt, 0.04); _a.set(clamp(-this.giro * 0.012, -0.05, 0.05), 0, -Math.min(0.05, this.v * 0.012)); _a.y = sal + Math.abs(_a.z) * 0.3;
      w.addScaledVector(_b.copy(_a).sub(f), 120 * d).multiplyScalar(Math.exp(-9 * d)); f.addScaledVector(w, d).clampLength(0, 0.08); this.u.uVaiven.value.copy(f);
    }
    R.position.set(e.x, this.y, e.z); this.malla.rotation.set(0, this.yaw, 0); this.enLuz.rotation.y = this.yaw; if (e.bici) { this.malla.rotation.set(-e.bici.pend, this.yaw, e.bici.inclina || 0, 'YXZ'); this.enLuz.rotation.copy(this.malla.rotation); }
    this.u.uSol.value += (e.sol - this.u.uSol.value) * suave(dt, 12); this.partes = e.bici?.partes || null; this.aire_ = !!e.aire; if (R.visible) this._tiende(e);
  }
  // Parado justo en un borde alto se corre unos centímetros hacia su lado, para que los dos pies queden al mismo nivel y no con una pierna arriba.
  _bordea(dt, e) {
    const o = this.corre_ ??= [0, 0]; if (Math.hypot(e.x + o[0] - this.root.position.x, e.z + o[1] - this.root.position.z) > 4) o[0] = o[1] = 0;
    if (e.v > 0.3 || e.aire || e.bici) { const k = 1 - suave(dt, 5); o[0] *= k; o[1] *= k; } else {
      const y = this.suelo(e.x, e.z); let a = 0, b = 0;
      for (let i = 0; i < 12; i++) { const c = Math.cos(i * Math.PI / 6), s = Math.sin(i * Math.PI / 6); if (Math.abs(this.suelo(e.x + o[0] + c * 0.32, e.z + o[1] + s * 0.32) - y) > 0.13) { a -= c; b -= s; } }
      const m = Math.hypot(a, b); if (m > 0.5) { o[0] += (a / m) * 0.8 * dt; o[1] += (b / m) * 0.8 * dt; const l = Math.hypot(o[0], o[1]); if (l > 0.42) { o[0] *= 0.42 / l; o[1] *= 0.42 / l; } }
    }
    return o[0] || o[1] ? { ...e, x: e.x + o[0], z: e.z + o[1] } : e;
  }
  _inclina(w) { _q.setFromAxisAngle(EJEZ, this.ladea * w); this._gira(this.pelvis, _q); _q.setFromAxisAngle(EJEX, this.baja * w); this._gira(this.h.col1, _q); }
  // Cada pie a la altura del suelo que pisa: veredas, cunetas y pendientes; la cadera baja lo que haga falta.
  _suelo(e, w, dt) {
    const h = this.h, c = Math.cos(this.yaw), s = Math.sin(this.yaw), T = [];
    for (const [i, l] of [[0, 'L'], [1, 'R']]) { const p = h['pie' + l].getWorldPosition(new V3()), x = p.x, z = p.z + 0.05, k = this.porte, g = w > 0.05 ? (clamp(this.suelo(e.x + (c * x + s * z) * k, e.z + (c * z - s * x) * k) - this.y, -0.3, 0.3) * w) / k : 0; this.pies[i] = g; T.push(p); }
    let bajo = 0; for (const l of 'LR') for (const [k, dz] of [['pie', -0.045], ['punta', 0], ['punta', 0.05]]) { const r = this.reposo[k + l]; bajo = Math.min(bajo, _a.set(0, -r.y, dz).applyMatrix4(h[k + l].matrixWorld).y); }
    if (bajo < 0) { this.pelvis.position.y -= bajo * w; this.pelvis.updateMatrixWorld(true); for (const p of T) p.y -= bajo * w; } // al mezclar dos pasos la suela no se entierra
    this.d0 ??= 0; this.d1 ??= 0; const k = suave(dt, 18); this.d0 += (this.pies[0] - this.d0) * k; this.d1 += (this.pies[1] - this.d1) * k;
    const baja = Math.min(this.d0, this.d1, 0) + this.hundido; if (Math.abs(baja) < 0.002 && Math.abs(this.d0) < 0.002 && Math.abs(this.d1) < 0.002) return;
    this.pelvis.position.y += baja; this.pelvis.updateMatrixWorld(true); const polo = new V3(0, 0, 1);
    for (const [l, p, d] of [['L', T[0], this.d0], ['R', T[1], this.d1]]) { const q = h['pie' + l].getWorldQuaternion(new Q4()); p.y += d; polo.set(l === 'L' ? 0.08 : -0.08, 0, 1); this._dobla(h['muslo' + l], h['pierna' + l], h['pie' + l], p, polo); this._fija(h['pie' + l], q); }
  }
  _fija(b, q) { b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(q)); b.updateMatrixWorld(true); } // deja el hueso con el giro q
  _enBici(e) {
    const h = this.h, B = e.bici, P = this.pelvis, g = B.pedal, balance = Math.sin(g) * 0.012; for (const k of this.anim) h[k].quaternion.identity();
    const fuerza = clamp(((e.v || 0) - 8) / 5, 0, 1), incl = 0.42 + 0.16 * fuerza; P.position.set(balance, 1.062 + 0.02 * fuerza, -0.300 + 0.06 * fuerza); P.quaternion.setFromEuler(new THREE.Euler(incl * 0.55, 0, balance * 2.5)); P.updateMatrixWorld(true);
    for (const [k, a] of [['col1', 0.16], ['col2', 0.18], ['pecho', 0.10], ['cuello', -0.26], ['cabeza', -0.34]]) h[k].quaternion.setFromAxisAngle(EJEX, a * (incl / 0.42)); P.updateMatrixWorld(true);
    for (const [l, s] of [['L', 1], ['R', -1]]) {
      // El pie sigue al pedal con la planta: el talón baja un poco al empujar y sube al volver.
      const a = g + (s > 0 ? Math.PI : 0), py = 0.30 + 0.165 * Math.cos(a), pz = 0.165 * Math.sin(a), inc = 0.16 - 0.22 * Math.cos(a + 0.9), r = this.reposo; _q.setFromAxisAngle(EJEX, inc);
      const pie = new V3(s * 0.112, py + 0.012, pz).sub(_b.set(0, -r['pie' + l].y, 0.115).applyQuaternion(_q)), qp = _q.clone(); this._dobla(h['muslo' + l], h['pierna' + l], h['pie' + l], pie, _c.set(s * 0.10, 0.2, 1).clone()); this._fija(h['pie' + l], qp.multiply(new Q4().setFromAxisAngle(EJEY, -s * 0.10)));
      const mano = new V3(s * 0.262, 1.088, 0.232); this._dobla(h['brazo' + l], h['ante' + l], h['mano' + l], mano, new V3(s * 0.75, -0.7, -0.25));
      // La mano agarra el puño: dedos hacia adelante y abajo, cerrados.
      const m = h['mano' + l], de = h['dedosA' + l].getWorldPosition(new V3()).sub(m.getWorldPosition(new V3())); this._apunta(m, de, new V3(s * 0.10, -0.42, 0.95)); const pul = h['pulgar' + l].getWorldPosition(new V3()).sub(m.getWorldPosition(new V3())), ej = h['dedosA' + l].getWorldPosition(new V3()).sub(m.getWorldPosition(new V3())).normalize();
      pul.addScaledVector(ej, -pul.dot(ej)).normalize(); const q0 = new V3(-s, -0.25, 0).addScaledVector(ej, s * ej.x + 0.25 * ej.y).normalize(); _q.setFromUnitVectors(pul, q0); this._gira(m, _q); this._cierra(l, 1.05);
    }
  }
  // En un banco: muslos adelante, pies en el suelo y manos sobre las piernas.
  _sienta() {
    const h = this.h, P = this.pelvis; for (const k of this.anim) h[k].quaternion.identity(); P.position.set(0, 0.555, -0.10); P.quaternion.setFromAxisAngle(EJEX, -0.10);
    for (const [k, a] of [['col1', 0.10], ['col2', 0.10], ['pecho', 0.06], ['cuello', -0.06]]) h[k].quaternion.setFromAxisAngle(EJEX, a); P.updateMatrixWorld(true);
    for (const [l, s] of [['L', 1], ['R', -1]]) {
      this._dobla(h['muslo' + l], h['pierna' + l], h['pie' + l], new V3(s * 0.13, this.reposo['pie' + l].y, 0.36 + s * 0.03), new V3(s * 0.12, 1, 0.6)); this._fija(h['pie' + l], new Q4());
      this._dobla(h['brazo' + l], h['ante' + l], h['mano' + l], new V3(s * 0.13, 0.665, 0.20), new V3(s * 0.7, -0.5, -0.6)); const m = h['mano' + l], de = h['dedosA' + l].getWorldPosition(new V3()).sub(m.getWorldPosition(new V3())); this._apunta(m, de, new V3(-s * 0.15, -0.22, 0.95));
    }
  }
  // Cierra los dedos alrededor del eje que cruza la palma.
  _cierra(l, a) { const s = l === 'L' ? -1 : 1; for (const [k, f] of [['dedosA', 1], ['dedosB', 1.05]]) this.h[k + l].quaternion.setFromAxisAngle(EJEZ, s * a * f); this.h['pulgar' + l].quaternion.setFromAxisAngle(EJEX, -0.25 * a); this.h['mano' + l].updateMatrixWorld(true); }
  _arriba(e, dt, fono, conv) {
    const h = this.h, t = this.t; if (!e.bici) for (const l of 'LR') this._cierra(l, 0.12 + 0.38 * clamp((this.v - 2) / 2.5, 0, 1) * (1 - this.aire));
    _q.setFromAxisAngle(EJEX, 0.010 * Math.sin(t * 1.5)); this._gira(h.pecho, _q); // respira
    // Mira a quien le habla, o hacia donde va a doblar.
    let mira = clamp(this.giro * 0.16, -0.5, 0.5); if (e.mira) mira = clamp(enAngulo(Math.atan2(e.mira[0] - e.x, e.mira[1] - e.z) - this.yaw), -1.0, 1.0); else if (!e.bici && this.v < 0.2) mira += 0.30 * Math.sin(t * 0.37) * Math.sin(t * 0.21); this.mira += (mira - this.mira) * suave(dt, 5);
    for (const [k, w] of [['cuello', 0.4], ['cabeza', 0.6]]) { _q.setFromAxisAngle(EJEY, this.mira * w * (1 - fono)); this._gira(h[k], _q); }
    if (fono > 0.01) { // el teléfono a la altura del pecho, y la vista en él
      const m = h.manoR, p = m.getWorldPosition(new V3()).lerp(new V3(-0.085, 1.13, 0.355), fono); this._dobla(h.brazoR, h.anteR, m, p, new V3(-0.55, -0.8, -0.1)); const de = h.dedosAR.getWorldPosition(new V3()).sub(m.getWorldPosition(new V3())); this._apunta(m, de, new V3(0.30, 0.72, 0.42), fono);
      _q.setFromAxisAngle(EJEX, 0.34 * fono); this._gira(h.cabeza, _q); _q.setFromAxisAngle(EJEX, 0.12 * fono); this._gira(h.cuello, _q); this._cierra('R', 0.12 + 0.55 * fono);
    }
    this.telefono(fono > 0.5);
    this.boca += ((e.habla ? 0.05 + 0.10 * Math.max(0, Math.sin(t * 13.1) * 0.6 + Math.sin(t * 7.7 + 1) * 0.6) : 0) - this.boca) * suave(dt, 22); h.mandibula.quaternion.setFromAxisAngle(EJEX, this.boca);
    if ((this.pest -= dt) < -0.16) this.pest = 1.4 + Math.random() * 3.6; const ci = this.pest < 0 ? Math.sin((-this.pest / 0.16) * Math.PI) : 0, pa = Math.max(ci * 0.62, 0.07 + fono * 0.2); for (const l of 'LR') { h['parpado' + l].quaternion.setFromAxisAngle(EJEX, pa); h['ojo' + l].quaternion.setFromEuler(new THREE.Euler(fono * 0.2 + 0.02 * Math.sin(t * 0.9), this.mira * 0.22 + 0.05 * Math.sin(t * 0.53) * Math.sin(t * 1.3), 0)); }
    this.pelvis.updateMatrixWorld(true);
  }
  telefono(si) {
    if (!this.fonoM) { const g = new THREE.BoxGeometry(0.068, 0.142, 0.009), m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'uniform float uLogF; uniform vec3 uRel; varying vec3 vRel, vN, vP; void main() { vP = position; vN = mat3(modelMatrix) * normal; vRel = mat3(modelMatrix) * position + modelMatrix[3].xyz - cameraPosition; vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); c.z = (log2(max(1e-6, 1.0 + c.w * 0.997)) * uLogF - 1.0) * c.w; gl_Position = c; }', fragmentShader: `${ATMOS_GLSL} varying vec3 vRel, vN, vP; void main() { vec3 c = vec3(0.10, 0.11, 0.13) * (uSunColor * max(dot(normalize(vN), uSunDir), 0.0) + uAmbient); if (vP.z > 0.004 && abs(vP.x) < 0.031 && abs(vP.y) < 0.066) c = mix(vec3(0.30, 0.42, 0.50), vec3(0.75), step(0.5, fract(vP.y * 45.0)) * step(abs(vP.x + 0.006), 0.018)); gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, length(vRel)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }); this.fonoM = new THREE.Mesh(g, m); this.fonoM.frustumCulled = false; this.malla.add(this.fonoM); }
    if (!(this.fonoM.visible = si)) return; const m = this.h.manoR.getWorldPosition(new V3()), d = this.h.dedosAR.getWorldPosition(new V3()); d.sub(m); this.fonoM.position.copy(m).addScaledVector(d, 0.92).add(_a.set(0.02, 0.012, -0.012)); const cab = this.h.cabeza.getWorldPosition(new V3()); cab.y += 0.05; this.fonoM.up.set(0, 1, 0); this.fonoM.quaternion.setFromRotationMatrix(_m.lookAt(cab, this.fonoM.position, EJEY));
  }

  // ---------- sombra ----------
  _tiende(e) {
    const s = this.u.uSunDir.value, H = Math.max(0.02, Math.hypot(s.x, s.z)), ux = -s.x / H, uz = -s.z / H, l = s.y > 0.02 ? Math.min((1.85 * H) / s.y, 5.2) : 0, an = e.bici ? 1.5 : 1.0, P = this.sombra.geometry.attributes.position, a = P.array; let o = 0;
    for (let j = 0; j <= this.NZ; j++) { const v = j / this.NZ, d = -an * 0.75 + v * (l + an * 1.5); for (let i = 0; i <= this.NX; i++) { const w = (i / this.NX - 0.5) * 2 * an * 0.8, x = ux * d - uz * w, z = uz * d + ux * w; a[o++] = x; a[o++] = clamp(this.suelo(e.x + x, e.z + z) - this.y, -1.5, 1.5) + 0.018; a[o++] = z; } } P.needsUpdate = true;
    // La luz mira al cuerpo desde el sol; todo en metros desde sus pies.
    const c = this.sol; _a.set(s.x, Math.max(s.y, 0.03), s.z).normalize(); c.position.copy(_a).multiplyScalar(3).add(_b.set(0, 0.86, 0)); c.up.set(0, 1, 0); if (_a.y > 0.99) c.up.set(0, 0, 1); c.lookAt(0, 0.86, 0); c.updateMatrixWorld(true); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.u.uLuz.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); ['L', 'R'].forEach((l, i) => { const p = this.h['punta' + l].getWorldPosition(_a), z = p.z - 0.03, k = this.porte; this.u.uPies.value[i].set((cy * p.x + sy * z) * k, 0, (cy * z - sy * p.x) * k, this.aire_ || e.bici ? 0 : Math.exp(-Math.max(0, p.y - this.reposo['punta' + l].y - (i ? this.d1 : this.d0)) * 14)); });
  }
  _antes(r, cam) {
    this.u.uRel.value.copy(this.root.position).sub(cam.position); if (this.hechoEn === r.info.render.frame) return; this.hechoEn = r.info.render.frame;
    const E = this.escLuz; if (this.partes) { this.copias ||= this.partes.map((m) => { const c = new THREE.Mesh(m.geometry, this.matLuz); c.matrixAutoUpdate = false; c.frustumCulled = false; E.add(c); return c; }); this.partes.forEach((m, i) => { const c = this.copias[i]; c.visible = true; c.matrix.copy(m.matrixWorld); c.matrix.elements[12] -= this.root.position.x; c.matrix.elements[13] -= this.root.position.y; c.matrix.elements[14] -= this.root.position.z; c.matrixWorldNeedsUpdate = true; }); } else this.copias?.forEach((c) => { c.visible = false; });
    const t = r.getRenderTarget(), cf = r.getActiveCubeFace(), mm = r.getActiveMipmapLevel(), au = r.autoClear, tm = r.toneMapping, ca = r.getClearAlpha(); r.getClearColor(this.fondo ||= new THREE.Color()); r.toneMapping = THREE.NoToneMapping; r.autoClear = true; r.setClearColor(0xffffff, 1);
    r.setRenderTarget(this.tapa); r.render(E, this.sol); r.setRenderTarget(t, cf, mm); r.setClearColor(this.fondo, ca); r.autoClear = au; r.toneMapping = tm;
  }
}
