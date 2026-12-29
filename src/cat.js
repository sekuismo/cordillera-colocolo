// Gato colocolo (Leopardus colocola) procedural: una sola piel sobre un esqueleto de felino, patas movidas por
// cinemática inversa y pelaje por shader. Sin assets externos. El puma (Puma concolor) sale del mismo esqueleto con
// otras medidas: más largo de tronco, cuello y patas, cabeza chica, cola larga y pelaje leonado liso.
import * as THREE from 'three';
import { COMMON_VERT } from './shaders.js';
import { Piel, Huesos, dobla } from './cuerpo.js';
import { NUEVO } from './animals.js';

export const CAT_SCALE = 1.0; // tamaño real: el modelo a escala 1 mide ~60 cm de nariz a grupa, 29 cm de cola y ~34 cm a la cruz

// Pelo: la piel se dibuja CAPAS veces, cada vez un poco más afuera y con menos mechones. De lejos solo se nota en el
// borde, que deja de ser una línea de plástico. Todo en una llamada de dibujo (instancias).
const CAPAS = 4;
const VERT = /* glsl */ `
${COMMON_VERT}
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aDat; // máscara de pata, posición en la cola (0: no es cola), material, largo del pelo (m)
uniform float uCapas;
varying vec3 vPos, vNrm, vViewPos, vViewNrm;
varying vec4 vDat;
varying float vCapa;
void main() {
  vPos = position; vNrm = normal; vDat = aDat;
  vCapa = float(gl_InstanceID) / (uCapas - 1.0);
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = position + (normal + vec3(0.0, -0.35, -0.75) * vCapa) * (aDat.z < 0.5 ? aDat.w : 0.0) * vCapa; // el pelo se peina hacia atrás y cae
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vViewPos = mv.xyz; vViewNrm = normalMatrix * objectNormal;
  gl_Position = logDepth(projectionMatrix * mv);
}`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunColor, uAmbient;
uniform float uShade, uPuma;
varying vec3 vPos, vNrm, vViewPos, vViewNrm;
varying vec4 vDat;
varying float vCapa;

float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Colocolo de Chile central: fondo gris ocráceo, manchas canela alargadas y oblicuas en los flancos, anillos pardo
// oscuro en las patas, vientre blanquecino con barras, cola gruesa con cinco anillos y los dos últimos casi negros.
vec3 colocolo(vec3 n) {
  const vec3 BASE = vec3(0.215, 0.175, 0.125), RUST = vec3(0.080, 0.040, 0.021), CREAM = vec3(0.52, 0.45, 0.34), DARK = vec3(0.030, 0.017, 0.010);
  float lado = abs(n.x), pata = vDat.x;
  vec3 col = mix(BASE, BASE * vec3(0.70, 0.62, 0.55), smoothstep(0.55, 0.95, n.y));          // el lomo, más oscuro
  col = mix(col, CREAM, smoothstep(-0.15, -0.75, n.y) * (1.0 - pata));
  col *= 0.82 + 0.36 * vnoise(vPos.zy * vec2(60.0, 150.0));
  if (vDat.y > 0.0) {                                                                         // cola
    float a = vDat.y * 6.2 + 0.25, anillo = smoothstep(0.20, 0.31, abs(fract(a) - 0.5) + 0.07 * (vnoise(vPos.xz * 90.0) - 0.5));
    vec3 c = mix(RUST * 0.8, DARK, smoothstep(0.35, 0.75, vDat.y));
    col = mix(col * 1.12, c, max(1.0 - anillo, smoothstep(0.90, 0.94, vDat.y)));
  } else {
  // Flancos: bandas que bajan hacia atrás, cortadas en manchas; se juntan en la línea del lomo.
  float q = vPos.z * 25.0 + vPos.y * 13.0 + (vnoise(vPos.zy * 16.0 + vec2(sign(vPos.x) * 7.0, 0.0)) - 0.5) * 1.5;
  float corte = vnoise(vec2(floor(q) * 5.3 + sign(vPos.x) * 2.0, vPos.y * 27.0 + floor(q) * 3.1));
  float ancho = 0.25 + 0.17 * corte;
  float banda = smoothstep(ancho, ancho - 0.10, abs(fract(q) - 0.5)) * smoothstep(0.20, 0.42, corte);
  float tronco = (1.0 - pata) * smoothstep(0.31, 0.24, vPos.z) * smoothstep(-0.95, -0.35, n.y);
  col = mix(col, RUST, banda * tronco * 0.88);
  col = mix(col, RUST * 0.62, smoothstep(0.014, 0.004, abs(vPos.x) + 0.006 * vnoise(vPos.zx * 80.0)) * step(0.27, vPos.y) * smoothstep(0.26, 0.20, vPos.z) * 0.75); // cresta
  // Patas: anillos completos, más juntos hacia el pie; la garra queda clara.
  float r = vPos.y * 30.0 + (vnoise(vPos.xz * 45.0) - 0.5) * 0.7, an = smoothstep(0.24, 0.12, abs(fract(r) - 0.5));
  col = mix(col, CREAM * 0.72, pata * smoothstep(0.10, 0.02, vPos.y) * 0.6);
  col = mix(col, DARK * 1.25, an * smoothstep(0.35, 0.9, pata) * step(0.034, vPos.y) * 0.9);
  // Collares del pecho y cara: dos rayas que salen del ojo hacia la mejilla, frente rayada, ojos y hocico claros.
  float cabeza = smoothstep(CZ - 0.043, CZ - 0.023, vPos.z) * step(0.25, vPos.y);
  float collar = smoothstep(0.22, 0.10, abs(fract((vPos.y - vPos.z * 0.35) * 30.0) - 0.5)) * smoothstep(0.17, 0.21, vPos.z) * (1.0 - cabeza) * smoothstep(0.35, -0.1, n.y);
  col = mix(col, DARK * 1.6, collar * 0.7 * (1.0 - pata));
  if (cabeza > 0.0) {
    vec3 c = BASE * (0.9 + 0.25 * vnoise(vPos.xy * 300.0)); vec2 p = vec2(abs(vPos.x), vPos.y - CY) / HC; float z = (vPos.z - CZ) / HC;
    c = mix(c, CREAM, smoothstep(-0.006, -0.020, p.y) * smoothstep(0.004, 0.030, z));                                       // mejilla y boca
    c = mix(c, CREAM * 1.05, smoothstep(0.0205, 0.0165, length((p - vec2(0.0205, 0.0045)) * vec2(1.0, 0.85))) * smoothstep(0.018, 0.028, z) * 0.9); // contorno claro del ojo
    c = mix(c, DARK, smoothstep(0.0024, 0.0010, abs(p.x - 0.0125 + (p.y + 0.006) * 0.35)) * step(p.y, 0.004) * step(-0.012, p.y) * smoothstep(0.035, 0.045, z) * 0.4);  // lagrimal
    c = mix(c, CREAM * 1.12, smoothstep(0.054, 0.060, z) * smoothstep(-0.008, -0.014, p.y));
    float raya = min(abs(p.y + 0.008 + (0.038 - z) * 0.30), abs(p.y + 0.024 + (0.038 - z) * 0.22) * 1.2);
    c = mix(c, DARK * 1.8, smoothstep(0.0042, 0.0018, raya) * smoothstep(0.029, 0.035, p.x) * smoothstep(-0.036, -0.02, z) * 0.85);
    c = mix(c, DARK * 2.2, smoothstep(0.32, 0.12, abs(fract(p.x * 95.0 + 0.5) - 0.5)) * smoothstep(0.012, 0.024, p.y) * smoothstep(0.050, 0.030, z) * 0.55); // frente rayada
    col = mix(col, c, cabeza);
  }
  }
  return col;
}
// Puma de los Andes: pardo grisáceo parejo, más oscuro en el lomo, blanco en vientre, mentón y labios; una mancha
// oscura a cada lado del hocico y la punta de la cola casi negra.
vec3 puma(vec3 n) {
  const vec3 BASE = vec3(0.220, 0.162, 0.110), CREAM = vec3(0.47, 0.42, 0.35), DARK = vec3(0.035, 0.022, 0.016);
  float pata = vDat.x;
  vec3 col = mix(BASE, BASE * vec3(0.66, 0.60, 0.55), smoothstep(0.35, 0.95, n.y) * (1.0 - pata));
  col = mix(col, CREAM, max(smoothstep(-0.25, -0.8, n.y) * (1.0 - pata), pata * 0.28 * smoothstep(0.30, 0.05, vPos.y)));
  col = mix(col, CREAM * 0.9, pata * smoothstep(0.012, 0.045, 0.052 - abs(vPos.x)) * 0.35);
  col *= 0.93 + 0.14 * vnoise(vPos.zy * vec2(70.0, 170.0));
  if (vDat.y > 0.0) return mix(col, DARK, smoothstep(0.84, 0.93, vDat.y));
  float cabeza = smoothstep(CZ - 0.040, CZ - 0.020, vPos.z) * step(0.25, vPos.y);
  if (cabeza > 0.0) {
    vec2 p = vec2(abs(vPos.x), vPos.y - CY) / HC; float z = (vPos.z - CZ) / HC;
    vec3 c = BASE * 0.95 * (0.92 + 0.18 * vnoise(vPos.xy * 300.0));
    c = mix(c, CREAM * 0.85, smoothstep(0.0215, 0.0165, length((p - vec2(0.0205, 0.0045)) * vec2(1.0, 0.85))) * smoothstep(0.018, 0.028, z) * 0.65);
    c = mix(c, CREAM * 0.9, smoothstep(-0.008, -0.022, p.y) * smoothstep(0.008, 0.032, z));
    c = mix(c, DARK * 1.6, smoothstep(0.0120, 0.0060, length(vec2(p.x - 0.0235, p.y + 0.0165))) * smoothstep(0.034, 0.044, z) * 0.9);  // mancha oscura junto al bigote
    c = mix(c, CREAM * 1.15, smoothstep(0.054, 0.060, z) * smoothstep(-0.008, -0.014, p.y));
    c = mix(c, BASE * 0.40, smoothstep(0.0045, 0.0015, abs(p.x - 0.0085)) * smoothstep(0.014, 0.024, p.y) * smoothstep(0.0, 0.02, z) * 0.6);  // dos trazos en la frente
    col = mix(col, c, cabeza);
  }
  return col;
}

void main() {
  vec3 n = normalize(vNrm), col; float fuzz = 1.0, d = length(vViewPos);
  float px = d * 0.0016;                                   // tamaño aproximado de un píxel, en metros
  if (vDat.z < 0.5) {
    // Mechones: una trama fija a la piel. La primera capa es la piel completa; en las demás quedan solo los mechones altos.
    vec3 g = vPos * mix(400.0, 420.0, uPuma); vec2 cel = abs(n.x) > 0.6 ? vec2(g.z, g.y * 0.45) : abs(n.y) > 0.6 ? vec2(g.x, g.z * 0.45) : vec2(g.x, g.y * 0.45);
    float mecha = vnoise(cel) * 0.75 + vnoise(cel * 2.3) * 0.25;
    if (vCapa > 0.0 && (!gl_FrontFacing || mecha < 0.22 + 0.62 * vCapa || vDat.w < px * 0.5)) discard;
    col = uPuma > 0.5 ? puma(n) : colocolo(n);
    float lejos = smoothstep(0.012, 0.003, px);            // de lejos la trama es más fina que un píxel: se apaga
    col *= mix(1.0, (0.68 + 0.32 * smoothstep(0.0, 0.8, vCapa + 0.35 * mecha)) * mix(0.84 + 0.34 * mecha, 0.93 + 0.15 * mecha, uPuma), lejos);
  } else if (vDat.z < 1.5) {                               // orejas
    vec3 dorso = uPuma > 0.5 ? mix(vec3(0.07, 0.045, 0.03), vec3(0.20, 0.14, 0.09), smoothstep(0.55, 0.2, vDat.x)) : mix(vec3(0.17, 0.075, 0.028), vec3(0.018, 0.011, 0.008), smoothstep(0.62, 0.86, max(vDat.x, abs(vDat.w * 100.0 - 0.5) * 1.75)));
    col = gl_FrontFacing ? dorso : mix(vec3(0.30, 0.20, 0.16), vec3(0.42, 0.37, 0.29), smoothstep(0.5, 0.9, abs(vDat.w * 100.0 - 0.5) * 2.0));
  } else if (vDat.z < 2.5) {                               // ojos: ámbar verdoso, pupila y borde oscuro
    float r = vDat.x, parpado = vDat.w - 0.16 * vDat.y * sign(vPos.x); fuzz = 0.0;   // el párpado cae hacia el lagrimal: mirada de felino
    col = mix(vec3(0.30, 0.215, 0.055), vec3(0.13, 0.095, 0.03), smoothstep(0.30, 0.75, r)) * smoothstep(0.62, 0.10, parpado);
    col = mix(col, vec3(0.004), max(smoothstep(0.36, 0.26, length(vec2(vDat.y * mix(1.9, 1.2, uPuma), vDat.w))), smoothstep(0.76, 0.84, r)));
    float cierra = max(smoothstep(0.34, 0.40, parpado), smoothstep(-0.62, -0.68, parpado));
    col = mix(col, vec3(0.012, 0.008, 0.006), cierra); if (max(parpado - 0.52, -0.80 - parpado) > 0.0) { col = uPuma > 0.5 ? vec3(0.20, 0.155, 0.11) : vec3(0.27, 0.23, 0.17); fuzz = 1.0; }
  } else { col = uPuma > 0.5 ? vec3(0.23, 0.095, 0.075) : vec3(0.24, 0.10, 0.085); fuzz = 0.0; } // nariz rosada

  vec3 N = normalize(vViewNrm), V = normalize(-vViewPos);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float ndl = dot(N, L);
  float wrap = clamp(ndl * 0.65 + 0.35, 0.0, 1.0);          // difuso envolvente: el pelaje no corta en seco
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  float nu = dot(N, up);
  vec3 light = uSunColor * wrap * wrap * 0.85 * uShade + uAmbient * (0.62 + 0.38 * nu) + uSunColor * uShade * max(-nu, 0.0) * 0.05; // abajo, algo de rebote del suelo
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 c = col * light + rim * fuzz * (uSunColor * uShade * max(ndl + 0.5, 0.0) * 0.05 + uAmbient * 0.07) * (0.4 + 2.0 * col);
  if (fuzz < 0.5) c += (uSunColor * uShade * pow(max(dot(reflect(-L, N), V), 0.0), 60.0) * 0.5 + uAmbient * 0.05);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Medidas de cada especie, en metros a escala 1 y con el animal parado. +z es adelante, +x su izquierda. De las
// patas, solo las del lado izquierdo: hombro/cadera, codo/rodilla, muñeca/talón, dedos y radios a lo largo.
const ESPECIE = {
  colocolo: {
    lomo: 0.272, tronco: [[-0.170, 0.274, 0.061], [-0.06, 0.262, 0.064], [0.05, 0.258, 0.069], [0.15, 0.257, 0.067]], pecho: [0.198, 0.246, 0.049], sx: 0.9,
    cuello: [0, 0.276, 0.180], rCuello: [0.056, 0.049], cabeza: [0, 0.360, 0.288], hc: 1.06,
    esc: [0.034, 0.312, 0.122], del: [[0.044, 0.232, 0.180], [0.047, 0.158, 0.122], [0.045, 0.040, 0.146], [0.045, 0.0175, 0.164]], rd: [0.040, 0.030, 0.021, 0.0165, 0.0190],
    tra: [[0.040, 0.258, -0.150], [0.050, 0.168, -0.100], [0.046, 0.082, -0.188], [0.046, 0.017, -0.158]], rt: [0.056, 0.037, 0.018, 0.0160, 0.0185],
    cola: [0, 0.292, -0.218], nCola: 8, largoCola: 0.29, rCola: 0.0235, pelo: [0.0085, 0.0032, 0.0085], oreja: [0.020, 0.040, 0.033],
  },
  puma: {
    lomo: 0.292, tronco: [[-0.205, 0.300, 0.058], [-0.08, 0.284, 0.060], [0.05, 0.278, 0.064], [0.165, 0.276, 0.064]], pecho: [0.215, 0.268, 0.046], sx: 0.84,
    cuello: [0, 0.298, 0.200], rCuello: [0.054, 0.046], cabeza: [0, 0.376, 0.318], hc: 0.89,
    esc: [0.032, 0.336, 0.142], del: [[0.040, 0.256, 0.200], [0.043, 0.172, 0.138], [0.041, 0.044, 0.166], [0.041, 0.0197, 0.186]], rd: [0.041, 0.032, 0.0225, 0.0175, 0.0215],
    tra: [[0.036, 0.284, -0.180], [0.046, 0.186, -0.124], [0.042, 0.096, -0.222], [0.042, 0.0187, -0.188]], rt: [0.060, 0.040, 0.019, 0.0170, 0.0205],
    cola: [0, 0.316, -0.250], nCola: 10, largoCola: 0.43, rCola: 0.0165, pelo: [0.0040, 0.0022, 0.0045], oreja: [0.017, 0.029, 0.031],
  },
};
// Huesos: 0 pelvis, 1 lomo, 2 pecho, 3 cuello, 4 cabeza, 5-6 orejas, 7-8 escápulas, 9-24 patas (4 × muslo, pierna, metatarso, garra), 25… cola.
const PATA = 9, COLA = 25;
const pieles = {};
function piel(id) {
  if (pieles[id]) return pieles[id];
  const E = ESPECIE[id], S = new Piel(), T = E.tronco, C = E.cabeza, q = E.hc, ps = [];
  const pto = ([z, y]) => [0, y, z], s2 = (p, s) => [p[0] * s, p[1], p[2]];
  for (let i = 0; i < 3; i++) ps.push({ h: i, a: pto(T[i]), b: pto(T[i + 1]), ra: T[i][2], rb: T[i + 1][2], sx: E.sx, k: 0.03, suave: 0.05 });
  ps.push({ h: 2, a: pto(T[3]), b: [0, E.pecho[1], E.pecho[0]], ra: T[3][2] * 0.94, rb: E.pecho[2], sx: 0.92, k: 0.03, suave: 0.05 });
  const cue = { h: 3, a: E.cuello, b: [0, C[1] - 0.012 * q, C[2] - 0.018], ra: E.rCuello[0], rb: E.rCuello[1] * 0.92, k: 0.035, suave: 0.05 };
  ps.push(cue, { h: 0, a: E.cola, b: [0, E.cola[1] - 0.004, E.cola[2] - 0.02], ra: E.rCola * 1.35, rb: E.rCola * 1.05, k: 0.04 });
  for (const s of [1, -1]) {
    const d = E.del.map((p) => s2(p, s)), t = E.tra.map((p) => s2(p, s)), D = PATA + (s > 0 ? 0 : 4), R = PATA + (s > 0 ? 8 : 12), rd = E.rd, rt = E.rt;
    const garra = (p, r) => [[p[0], p[1] + 0.003, p[2] - 0.006], [p[0], p[1] - 0.001, p[2] + 0.014], r];
    ps.push({ h: s > 0 ? 7 : 8, a: s2(E.esc, s), b: d[0], ra: rd[0] * 0.55, rb: rd[0] * 0.95, sx: 0.72, k: 0.03, lado: s });
    ps.push({ h: D, a: d[0], b: d[1], ra: rd[0], rb: rd[1], sx: 0.8, k: 0.028, lado: s }, { h: D + 1, a: d[1], b: d[2], ra: rd[1] * 0.92, rb: rd[2] * 0.86, k: 0.012, lado: s, suave: 0.02 });
    ps.push({ h: D + 2, a: d[2], b: d[3], ra: rd[2] * 0.86, rb: rd[3], k: 0.01, lado: s, suave: 0.014 });
    ps.push({ h: R, a: [t[0][0], t[0][1], t[0][2] - 0.006], b: t[1], ra: rt[0], rb: rt[1], sx: 0.74, k: 0.034, lado: s }, { h: R + 1, a: t[1], b: t[2], ra: rt[1] * 0.92, rb: rt[2] * 0.92, sx: 0.9, k: 0.014, lado: s, suave: 0.02 });
    ps.push({ h: R + 2, a: t[2], b: t[3], ra: rt[2], rb: rt[3], k: 0.01, lado: s, suave: 0.014 });
    for (const [h, p, r] of [[D + 3, d[3], rd[4]], [R + 3, t[3], rt[4]]]) { const g = garra(p, r); ps.push({ h, a: g[0], b: g[1], ra: r * 0.92, rb: r * 0.86, sx: 1.12, k: 0.008, lado: s, suave: 0.012 }); }
  }
  const largo = (x, y, z, pata) => (E.pelo[0] + (E.pelo[1] - E.pelo[0]) * pata) * (y > 0.26 && z > 0.2 ? 0.7 : 1);
  const esPata = (x, y, z) => { const c = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a))); return z > 0 ? c(0.205, 0.165, y) : c(0.225, 0.165, y) * c(-0.05, -0.075, z); };
  // Tronco: pelvis, lomo y pecho se reparten a lo largo de z, así el espinazo se curva parejo en vez de quebrarse.
  const reparte = (x, y, z, w) => {
    let t = 0; const o = []; for (const [h, p] of w) if (h < 3) t += p; else o.push([h, p]);
    if (t) { const u = Math.min(1, Math.max(-1, (z + 0.01) / 0.13)), f = u * u * (3 - 2 * Math.abs(u)); o.push([1, t * (1 - f)], [u < 0 ? 0 : 2, t * f]); }
    return o;
  };
  const top = 0.4 * (id === 'puma' ? 1.05 : 1);
  S.funde(ps, [-0.115, -0.012, E.cola[2] - 0.05, 0.115, top, C[2] - 0.01], 0.0076, { reparte, dat: (x, y, z) => { const p = esPata(x, y, z); return [p, 0, 0, largo(x, y, z, p)]; } });
  // Cabeza, con más detalle: cráneo, mejillas, hocico, puente de la nariz, mentón y arcos de las cejas.
  const c = (x, y, z) => [C[0] + x * q, C[1] + y * q, C[2] + z * q], f = (a, b, ra, rb, o = {}) => ({ h: 4, a: c(...a), b: c(...b), ra: ra * q, rb: rb * q, k: 0.016 * q, ...o });
  const hs = [cue, f([0, 0.004, -0.012], [0, 0.010, 0.006], 0.046, 0.045, { sx: 1.08 }), f([0, -0.020, 0.034], [0, -0.0215, 0.052], 0.0215, 0.0170, { sx: 1.25 }), f([0, 0.014, 0.027], [0, -0.0085, 0.0590], 0.0155, 0.0088, { sx: 1.1 }), f([0, -0.034, 0.024], [0, -0.0340, 0.0470], 0.0165, 0.0110)];
  const cachete = id === 'puma' ? [0.027, 0.0235] : [0.0315, 0.0285];
  for (const s of [1, -1]) hs.push(f([s * cachete[0], -0.012, -0.002], [s * cachete[0] * 0.9, -0.015, 0.014], cachete[1], cachete[1] * 0.92), f([s * 0.0085, -0.0225, 0.055], [s * 0.0095, -0.023, 0.0585], 0.0116, 0.0102, { k: 0.006 * q }), f([s * 0.014, 0.0195, 0.030], [s * 0.030, 0.0165, 0.020], 0.0105, 0.0095, { k: 0.012 * q }));
  S.funde(hs, [-0.075 * q, C[1] - 0.085 * q, C[2] - 0.06, 0.075 * q, C[1] + 0.075 * q, C[2] + 0.078 * q], 0.0046 * (0.5 + 0.5 * q), { dat: (x, y, z) => [0, 0, 0, E.pelo[0] * 0.6 * Math.min(1, Math.max(0.06, (C[2] + 0.030 * q - z) / (0.055 * q)))] });
  for (const s of [1, -1]) {
    // Oreja: cono abierto hacia adelante y algo hacia afuera.
    const [r, al, bx] = E.oreja, giro = s * 0.42;
    S.lamina(10, 6, (u, v) => {
      const a = (u - 0.5) * 4.0 + Math.PI + giro, w = r * Math.pow(1 - Math.pow(v, id === 'puma' ? 2.6 : 1.5), 0.6), y = v * al;
      return { p: [C[0] + s * (bx * q + v * 0.013) + Math.sin(a) * w, C[1] + 0.031 * q + y, C[2] - 0.010 + Math.cos(a) * w * 0.72 - v * 0.004], dat: [v, 0, 1, u * 0.01], pesos: [[s > 0 ? 5 : 6, 1]] };
    });
    // Ojo: casquete que asoma de la órbita. dat: radio 0..1, x, material, y.
    const ex = s * 0.0208 * q, ey = 0.0045 * q, ez = 0.0372 * q, er = 0.0142 * q;
    S.lamina(8, 14, (u, v) => {
      const a = v * Math.PI * 2, t = u * 1.35, dx = Math.sin(t) * Math.cos(a), dy = Math.sin(t) * Math.sin(a) * 0.86, dz = Math.cos(t), g = s * 0.5;
      const nx = dx * Math.cos(g) + dz * Math.sin(g), nz = dz * Math.cos(g) - dx * Math.sin(g);
      return { p: [C[0] + ex + nx * er, C[1] + ey + dy * er, C[2] + ez + nz * er], n: [nx, dy, nz], dat: [Math.sin(t), dx, 2, dy], pesos: [[4, 1]] };
    });
  }
  S.lamina(8, 8, (u, v) => { const a = v * Math.PI * 2, t = u * 1.5, dx = Math.sin(t) * Math.cos(a), dy = Math.sin(t) * Math.sin(a), n = [dx, dy + 0.35, Math.cos(t)]; return { p: c(dx * 0.0078 * (1 + 0.35 * dy), -0.0095 + dy * 0.0052, 0.0655 + Math.cos(t) * 0.0058), n, dat: [0, 0, 3, 0], pesos: [[4, 1]] }; });
  // Cola: tubo con un hueso cada pocos centímetros.
  const nc = E.nCola, lc = E.largoCola;
  S.lamina(12, nc * 4, (u, v) => {
    const a = -u * Math.PI * 2, r = E.rCola * (id === 'puma' ? 1.18 - 0.35 * Math.min(1, v * 2) + 0.12 * v : 1.12 - 0.05 * v) * (v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1);
    const k = Math.min(nc - 0.001, v * nc), i = Math.floor(k), w = k - i, lo = w < 0.5 ? Math.max(0, i - 1) : i, mz = w < 0.5 ? 0.5 + w : w - 0.5; // a mitad de tramo manda un solo hueso
    return { p: [Math.cos(a) * r, E.cola[1] + Math.sin(a) * r, E.cola[2] - v * lc], n: v > 0.985 ? [Math.cos(a) * 0.2, Math.sin(a) * 0.2, -1] : [Math.cos(a), Math.sin(a), 0], dat: [0, Math.max(0.001, v), 0, E.pelo[2] * Math.min(1, 0.35 + v * 3)], pesos: [[COLA + lo, 1 - mz], [COLA + Math.min(nc - 1, lo + 1), mz]] };
  });
  const base = S.geometria(), g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.instanceCount = CAPAS;
  return (pieles[id] = g);
}

// Movimiento. No se animan articulaciones con senos: cada pata tiene un ciclo de apoyo y vuelo. Al apoyar, la garra
// queda clavada en un punto del MUNDO y el cuerpo le pasa por encima, también al girar o en ladera; al volar, va desde
// donde despegó hasta donde caerá el próximo apoyo. El resto (rodillas, talones, escápulas) lo resuelve la cinemática
// inversa. Paso, trote y galope son el mismo código con otro desfase y otra fracción de apoyo.
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0, 0.5, 0.5, 0], GALLOP = [0.52, 0.64, 0, 0.12]; // desfase de cada pata: del. izq., del. der., tras. izq., tras. der.
const { clamp, lerp } = THREE.MathUtils, suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = () => new THREE.Vector3(), ARRIBA = new THREE.Vector3(0, 1, 0), COSTADO = new THREE.Vector3(1, 0, 0);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), a1 = V(), a2 = V(), a5 = V(), hip = V(), rod = V(), tal = V(), pie = V(), polo = V(), esc = V(), cos_ = V();

export class Cat {
  constructor(env, { puma = false, scale = CAT_SCALE } = {}) {
    this.root = new THREE.Group(); this.scale = scale; this.root.scale.setScalar(scale);
    const id = puma ? 'puma' : 'colocolo', E = (this.E = ESPECIE[id]); this.puma = puma;
    this.shade = { value: 1 }; // baja a 0 cuando el gato está a la sombra de un cerro
    this.hu = new Huesos(COLA + E.nCola);
    const vec = (p, s = 1) => new THREE.Vector3(p[0] * s, p[1], p[2]);
    // Orden: delantera izq., delantera der., trasera izq., trasera der.
    this.legs = [0, 1, 2, 3].map((i) => {
      const fr = i < 2, s = i % 2 ? -1 : 1, P = (fr ? E.del : E.tra).map((p) => vec(p, s));
      return { fr, s, H: P[0], K: P[1], A: P[2], T: P[3], esc: vec(E.esc, s), l1: P[0].distanceTo(P[1]), l2: P[1].distanceTo(P[2]), l3: P[2].distanceTo(P[3]), incl: Math.atan2(P[3].z - P[2].z, P[2].y - P[3].y),
        ap: false, w: V(), de: V(), p: P[3].clone(), alza: 0, paso: -1, h: PATA + i * 4 };
    });
    this.C0 = new THREE.Vector3(0, E.lomo, -0.01); this.cue = vec(E.cuello); this.cab = vec(E.cabeza); this.col = vec(E.cola);
    this.qp = [0, 1, 2, 3, 4].map(() => new THREE.Quaternion()); this.pp = [0, 1, 2, 3, 4].map(V); this.colaA = Array.from({ length: E.nCola }, () => [0, 0]);
    this._dy = 0; this._d1 = 0; this._y = null; this.acc = 0; this.cycle = 0; this.gait = 0; this.speedSmooth = 0; this.air = 0; this.tuck = 0; this.lean = 0; this.giro = 0; this.golpe = 0; this.vg = 0; this.quieto = 0; this.enAire = false; this.vyAnt = 0;
    this._up = new THREE.Vector3(0, 1, 0); this._m = new THREE.Matrix4(); this._f = V(); this._r = V(); this._n = V(); this._qi = new THREE.Quaternion();
    this._reposo();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: env.uSunDir, uSunColor: env.uSunColor, uAmbient: env.uAmbient, uLogF: env.uLogF, uShade: this.shade, uPuma: { value: puma ? 1 : 0 }, uCapas: { value: CAPAS } },
      vertexShader: VERT, fragmentShader: FRAG.replace(/\b(CY|CZ|HC)\b/g, (k) => (k === 'HC' ? E.hc : E.cabeza[k === 'CY' ? 1 : 2]).toFixed(4)), side: THREE.DoubleSide,
    });
    this.mesh = this.hu.malla(piel(id), this.mat); this.root.add(this.mesh);
  }
  // La postura en que está modelada la piel: de ahí salen las matrices de amarre.
  _reposo() {
    const Q = q1.identity(), h = this.hu, E = this.E;
    h.pon(0, this.C0, Q); h.pon(1, this.C0, Q); h.pon(2, this.C0, Q); h.pon(3, this.cue, Q); h.pon(4, this.cab, Q); h.pon(5, this.cab, Q); h.pon(6, this.cab, Q);
    for (const L of this.legs) { if (L.fr) h.tramo(L.s > 0 ? 7 : 8, L.esc, L.H, COSTADO); h.tramo(L.h, L.H, L.K, COSTADO); h.tramo(L.h + 1, L.K, L.A, COSTADO); h.tramo(L.h + 2, L.A, L.T, COSTADO); h.pon(L.h + 3, L.T, Q); }
    for (let i = 0; i < E.nCola; i++) h.pon(COLA + i, a1.copy(this.col).setZ(this.col.z - (i * E.largoCola) / E.nCola), Q);
  }
  // Punto del suelo bajo (x, z). El jugador entrega la altura exacta; si no la hay, se usa el plano de la pendiente.
  _suelo(x, z) { const f = this._sue, y = f ? f(x, z) : NaN, yp = this._py - (this._up.x * (x - this._px) + this._up.z * (z - this._pz)) / Math.max(0.2, this._up.y); return Math.abs(y - yp) < 0.35 * this.scale ? y : yp; }
  _aMundo(p, o) { return o.copy(p).multiplyScalar(this.scale).applyQuaternion(this.root.quaternion).add(this.root.position); }
  _aLocal(p, o) { return o.copy(p).sub(this.root.position).applyQuaternion(this._qi).divideScalar(this.scale); }

  // speed: m/s en el mundo; normal: normal del terreno (y normal.suelo, altura del suelo por punto); airborne: en salto;
  // vy: velocidad vertical; spin: giro del cuerpo (rad) al rodar o hacer un mortal; turn: rad/s de viraje; tuck: 0..1, encogido en una pirueta.
  update(dt, t, { x, y, z, heading, speed, normal, airborne, vy, spin = 0, turn = 0, tuck = 0 }) {
    const k = (r) => 1 - Math.exp(-dt * r), E = this.E;
    const salto = Math.hypot(x - this.root.position.x, z - this.root.position.z) > Math.max(2, speed * dt * 3 + 1); // reaparece en otro lugar
    // Un escalón sube o baja el cuerpo en unos cuadros y no de golpe; las patas siguen clavadas donde pisan.
    const sube = this._y === null || salto || airborne || this.enAire ? 0 : y - this._y, extra = sube - this._d1; // lo que no viene de la pendiente
    if (NUEVO && Math.abs(extra) > 0.05) this._dy = Math.max(-0.5, Math.min(0.5, this._dy - extra)); else this._d1 = sube;
    this._dy *= salto ? 0 : Math.exp(-dt * 12); this._y = y;
    this.root.position.set(x, y + this._dy, z); this._px = x; this._py = y; this._pz = z; this._sue = normal.suelo;
    this._up.lerp(airborne ? this._n.set(0, 1, 0) : normal, salto ? 1 : k(9)).normalize(); // sigue la pendiente, manteniendo el rumbo
    this._f.set(Math.sin(heading), 0, Math.cos(heading)); this._r.crossVectors(this._up, this._f).normalize(); this._f.crossVectors(this._r, this._up).normalize();
    this.root.quaternion.setFromRotationMatrix(this._m.makeBasis(this._r, this._up, this._f)); this._qi.copy(this.root.quaternion).invert();

    const antes = this.speedSmooth;
    this.speedSmooth += (speed - this.speedSmooth) * k(10); if (salto) this.speedSmooth = speed;
    // Peso: al partir se agacha hacia adelante y al frenar clava las patas traseras; en el puma se nota más.
    this.acc += ((NUEVO && !salto && !airborne ? clamp((this.speedSmooth - antes) / Math.max(dt, 1e-3) / this.scale, -30, 30) : 0) - this.acc) * k(8);
    const v = this.speedSmooth / this.scale; // velocidad en "tamaños de gato"
    this.gait += ((v < 2.4 ? 0 : v < 5.6 ? 1 : 2) - this.gait) * k(6); // 0 = paso, 1 = trote, 2 = galope
    const g = this.gait, g1 = Math.min(g, 1), gal = Math.max(0, g - 1), anda = suave(0.12, 0.5, v);
    this.air += ((airborne ? 1 : 0) - this.air) * k(airborne ? 11 : 16); this.tuck += (tuck - this.tuck) * k(10);
    const air = this.air, tk = this.tuck, rueda = Math.min(1, Math.abs(Math.sin(spin * 0.5)) * 1.6);
    // Aterrizaje: el cuerpo se hunde sobre las patas según el golpe y vuelve, como un resorte amortiguado.
    if (this.enAire && !airborne) this.vg = -clamp(-this.vyAnt * (NUEVO && this.puma ? 0.09 : 0.07), 0, NUEVO && this.puma ? 1.05 : 0.85);
    this.enAire = airborne; if (airborne) this.vyAnt = vy;
    for (let i = 0, d = dt / 2; i < 2; i++) { this.vg += (-this.golpe * 230 - this.vg * 21) * d; this.golpe = clamp(this.golpe + this.vg * d, -0.085, 0.02); }

    // Zancada (metros de gato por ciclo). En contacto la pata no puede recorrer más que su alcance, S: a más velocidad,
    // menos tiempo de apoyo y más vuelo, como en un felino de verdad. Sobre unos 70 km/h ya no hay pata que alcance.
    const lambda = lerp(lerp(Math.min(0.58, 0.27 + 0.2 * v), Math.max(0.6, v / (2.5 + 0.28 * v)), g1), Math.max(1, v / Math.min(4.7, 3 + 0.12 * v)), gal);
    const Smax = lerp(lerp(0.34, 0.33, g1), 0.36, gal), beta = Math.max(0.1, Math.min(lerp(lerp(0.62, 0.46, g1), 0.36, gal), Smax / lambda)), f = v / lambda, S = Math.min(Smax * 1.05, beta * lambda);
    this.cycle = (this.cycle + f * dt) % 1;
    const cyc = this.cycle * Math.PI * 2, alza = lerp(lerp(0.034, 0.05, g1), 0.085, gal), resp = Math.sin(t * 2.1) * (1 - anda), vira = clamp(turn, -3, 3);
    this.giro += (vira - this.giro) * k(7); this.lean += (clamp(-vira * 0.1 * Math.min(1, v / 2.5), -0.35, 0.35) - this.lean) * k(7);

    // --- pies
    let baja = 0; const mundo = a5;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], off = g < 1 ? WALK[i] + (TROT[i] - WALK[i]) * g : TROT[i] + (GALLOP[i] - TROT[i]) * (g - 1);
      const ph = (this.cycle + off + 2) % 1, rx = L.T.x * lerp(1, 0.72, Math.max(g1 * 0.6, gal)), rz = L.T.z + (L.fr ? 0.02 * g1 : -0.004 - 0.02 * gal); // al correr, los pies caen casi en una línea
      if (salto) { L.ap = false; L.paso = -1; }
      if (airborne || rueda > 0.4) {
        // En el aire: al subir, manos recogidas al pecho y patas estiradas atrás; al caer, las manos buscan el suelo y las patas entran bajo el cuerpo.
        const sube = suave(-3, 4, vy); L.ap = false; L.paso = -1;
        if (L.fr) a1.set(L.T.x, lerp(0.022, 0.085, sube), L.T.z + lerp(0.075, 0.09, sube)); else a1.set(L.T.x, lerp(0.075, 0.045, sube), L.T.z + lerp(0.05, -0.105, sube));
        a2.set(L.T.x * 0.85, L.fr ? 0.13 : 0.125, L.T.z + (L.fr ? -0.02 : 0.07)); a1.lerp(a2, Math.max(tk, rueda));
        L.p.lerp(a1, k(14)); L.de.copy(L.p); L.alza = 1; continue;
      }
      a1.set(rx, 0, rz); // punto de reposo
      if (anda > 0.02 && f > 0.2) {
        L.paso = -1;
        if (ph < beta) {
          if (!L.ap) { this._aMundo(a1.set(rx, 0, rz + S * (0.5 - ph / beta)), L.w); L.w.y = this._suelo(L.w.x, L.w.z); L.ap = true; }
          this._aLocal(L.w, L.p); L.p.y += L.T.y;
          const ex = L.p.z - rz; if (Math.abs(ex) > S * 0.5 + 0.07 || Math.abs(L.p.x - rx) > 0.09) { L.p.z = rz + clamp(ex, -S * 0.5 - 0.07, S * 0.5 + 0.07); L.p.x = rx + clamp(L.p.x - rx, -0.09, 0.09); this._aMundo(a2.copy(L.p).setY(L.p.y - L.T.y), L.w); L.w.y = this._suelo(L.w.x, L.w.z); }
          L.alza = 0; L.de.copy(L.p);
        } else {
          if (L.ap) { L.ap = false; L.de.copy(L.p); }
          const u = (ph - beta) / (1 - beta), e = u * u * (3 - 2 * u);
          this._aMundo(a1.set(rx, 0, rz + S * 0.5), mundo); mundo.y = this._suelo(mundo.x, mundo.z); this._aLocal(mundo, a2); a2.y += L.T.y;
          L.p.lerpVectors(L.de, a2, e); L.alza = Math.sin(Math.PI * Math.pow(u, 0.8)); if (NUEVO) L.alza = Math.max(L.alza, 0.52); L.p.y += L.alza * alza * (L.fr ? 1 : 0.85); // se despega de una: si no, la garra barre el suelo al partir y al llegar
        }
      } else { // quieto: si un pie quedó lejos de su lugar, da un pasito y se acomoda (de a dos, en diagonal)
        this._aMundo(a1, mundo); mundo.y = this._suelo(mundo.x, mundo.z); this._aLocal(mundo, a2); a2.y += L.T.y;
        if (L.paso < 0) {
          if (L.ap) { this._aLocal(L.w, L.p); L.p.y += L.T.y; }
          const otra = this.legs[i ^ 1].paso >= 0 || this.legs[(i + 2) % 4].paso >= 0, lejos = Math.hypot(L.p.x - a2.x, L.p.z - a2.z);
          if ((!L.ap || lejos > 0.03) && (!otra || lejos > 0.12)) { L.paso = 0; L.de.copy(L.p); L.ap = false; }
          L.alza = 0;
        }
        if (L.paso >= 0) { L.paso = Math.min(1, L.paso + dt / 0.2); const e = L.paso * L.paso * (3 - 2 * L.paso); L.p.lerpVectors(L.de, a2, e); L.alza = Math.sin(Math.PI * L.paso); L.p.y += L.alza * 0.02; if (L.paso >= 1) { L.paso = -1; L.ap = true; L.w.copy(mundo); L.alza = 0; } }
      }
      baja += Math.min(0.02, L.ap ? L.p.y - L.T.y : 0) / 4;
    }

    // --- tronco. Al paso y al trote sube y baja dos veces por ciclo; al galope el lomo se arquea y se estira una vez.
    const mov = anda * (1 - air), fl = Math.sin(cyc + 2.35), vuelo = suave(-4, 5, vy);
    const flex = (0.30 * fl - 0.03) * gal * mov + air * (1 - tk) * lerp(-0.18, 0.16, vuelo) - 0.62 * tk - 0.55 * rueda + this.golpe * 2.2;
    const C = this.pp[1].set(0, E.lomo + baja - 0.010 * g1 * anda - 0.026 * gal * anda + 0.0018 * resp + Math.sin(cyc * 2 + 0.6) * 0.0045 * mov * (1 - gal) + Math.sin(cyc + 0.7) * 0.016 * gal * mov + this.golpe, this.C0.z);
    if (spin) C.y = lerp(C.y, 0.17, rueda * (airborne ? 0 : 1));
    const cab = Math.sin(cyc + 0.35) * 0.075 * gal * mov - air * clamp(vy * 0.045, -0.45, 0.5) * (1 - tk) * (1 - rueda) - this.golpe * 1.2, vai = Math.sin(cyc) * mov * (1 - gal);
    const peso = clamp(this.acc * (this.puma ? 0.007 : 0.004), -0.11, 0.09) * (1 - air);
    this.qp[1].setFromEuler(eu.set(cab + spin + peso, 0, this.lean + vai * 0.025));
    const ondula = this.giro * (NUEVO ? 0.085 : 0.055) * anda;
    this.qp[0].copy(this.qp[1]).multiply(q1.setFromEuler(eu.set(flex, -ondula * 0.8 + vai * 0.05, -vai * 0.05)));
    this.qp[2].copy(this.qp[1]).multiply(q1.setFromEuler(eu.set(-flex * 0.85, ondula - vai * 0.045, vai * 0.045)));
    for (let i = 0; i < 3; i++) this.hu.pon(i, C, this.qp[i]);
    const deTronco = (i, p, o) => o.copy(p).sub(this.C0).applyQuaternion(this.qp[i]).add(C);

    // --- cuello y cabeza: la cabeza se mantiene nivelada aunque el lomo trabaje, mira hacia donde dobla y, quieta, otea.
    const mira = Math.sin(t * 0.43) * 0.55 * (1 - anda) * (Math.sin(t * 0.17) > 0.1 ? 1 : 0.2) + clamp(this.giro * 0.2, -0.5, 0.5) * anda, agacha = (this.puma ? 0.34 : 0.26) * anda + 0.16 * gal * anda + 0.05 * Math.sin(t * 0.61) * (1 - anda);
    this.qp[3].copy(this.qp[1]).multiply(q1.setFromEuler(eu.set(agacha - cab * 0.7 + 0.03 * Math.sin(cyc * 2) * mov * (1 - gal) + 0.6 * Math.max(tk, rueda) + air * 0.1, mira * 0.45 + ondula, 0)));
    deTronco(2, this.cue, this.pp[3]); this.hu.pon(3, this.pp[3], this.qp[3]);
    this.pp[4].copy(this.cab).sub(this.cue).applyQuaternion(this.qp[3]).add(this.pp[3]);
    this.qp[4].setFromEuler(eu.set((cab + spin) * (spin ? 1 : 0.25) + 0.06 - 0.02 * gal + 0.5 * Math.max(tk, rueda) + 0.05 * Math.sin(t * 0.9) * (1 - anda), mira, this.lean * 0.3 - mira * 0.1));
    this.hu.pon(4, this.pp[4], this.qp[4]);
    const orejas = 0.5 * suave(4, 12, v) + 0.3 * rueda;
    for (const s of [1, -1]) { // las orejas giran cada una por su cuenta y se echan atrás al correr
      q1.setFromEuler(eu.set(-orejas - Math.max(0, Math.sin(t * 2.3 + s) - 0.96) * 5, s * 0.25 * Math.max(0, Math.sin(t * 0.8 + s * 1.7)) * (1 - anda), 0)).premultiply(this.qp[4]);
      a1.set(s * 0.033 * E.hc, 0.031 * E.hc, -0.01); a2.copy(a1).applyQuaternion(q1); a1.applyQuaternion(this.qp[4]).sub(a2).add(this.pp[4]); this.hu.pon(s > 0 ? 5 : 6, a1, q1);
    }

    // --- patas: de la garra hacia arriba
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i]; pie.copy(L.p);
      deTronco(L.fr ? 2 : 0, L.H, hip); cos_.copy(COSTADO).applyQuaternion(this.qp[L.fr ? 2 : 0]);
      if (L.fr) { // la escápula acompaña a la mano: ese trabajo del hombro se ve sobre el lomo de un gato que camina
        deTronco(2, L.esc, esc); const av = clamp((pie.z - L.T.z - (C.z - this.C0.z)) * 1.7, -0.5, 0.62), sop = L.ap ? 0.007 * anda : -0.003 * anda; a1.copy(hip).sub(esc).applyAxisAngle(cos_, -av); esc.y += sop; hip.copy(esc).add(a1); this.hu.tramo(L.s > 0 ? 7 : 8, esc, hip, cos_);
      }
      // Metatarso: se inclina más cuando el pie queda atrás (empuja con los dedos) y se recoge en el vuelo.
      const at = clamp((L.T.z - pie.z) * (L.fr ? 1.6 : 1.9), -0.25, 0.85), inc = L.incl + at * (L.fr ? 0.9 : 0.55) + L.alza * (L.fr ? 0.75 : 0.35);
      tal.set(0, Math.cos(inc), -Math.sin(inc)).multiplyScalar(L.l3); if (spin) tal.applyQuaternion(this.qp[1]);
      if (spin) { pie.sub(a1.set(0, E.lomo, 0)).applyQuaternion(q2.setFromEuler(eu.set(spin, 0, 0))).add(C); }
      tal.add(pie); a2.copy(tal);
      polo.set(L.s * 0.12, 0, L.fr ? -1 : 1).applyQuaternion(this.qp[L.fr ? 2 : 0]);
      dobla(hip, tal, L.l1, L.l2, polo, rod); pie.add(tal).sub(a2);
      this.hu.tramo(L.h, hip, rod, cos_); this.hu.tramo(L.h + 1, rod, tal, cos_); this.hu.tramo(L.h + 2, tal, pie, cos_);
      // La garra apoya plana sobre su propio pedazo de suelo y cuelga al levantarse.
      this.hu.pon(L.h + 3, pie, q1.setFromEuler(eu.set(L.alza * (L.fr ? 0.9 : 0.6) + spin, 0, 0)));
    }

    // --- cola: cuelga y remonta en la punta al caminar; al correr va tendida y hace de balancín; en los virajes se queda atrás.
    const nc = E.nCola, l = E.largoCola / nc, P = deTronco(0, this.col, a1), largo = this.puma ? 1 : 0;
    for (let i = 0; i < nc; i++) {
      const u = i / (nc - 1), A = this.colaA[i], r = k(16 - 9 * u);
      const cae = lerp(lerp(1.28, 1.18, largo) - u * u * lerp(1.15, 1.55, largo) - 0.10 * (1 - u), lerp(1.05, 1.2, largo) - u * lerp(1.0, 1.35, largo), anda);
      const corre = 0.12 - 0.28 * u + 0.16 * Math.sin(cyc - u * 2.2) * (0.3 + u);
      const pit = lerp(cae + 0.05 * Math.sin(cyc * 2 - u * 2) * mov, corre, clamp(g1 * 0.75 * anda + gal * 0.25 * anda + air, 0, 1)) - air * vy * 0.03 * u + tk * 0.8;
      const lad = (0.16 + 0.35 * u) * Math.sin(t * (1.1 + 0.5 * (1 - anda)) - u * 1.9) * lerp(1, 0.35, anda) + 0.14 * Math.sin(cyc - u * 1.7) * mov * (1 - gal) - this.giro * 0.28 * (0.3 + u) * anda;
      A[0] += (pit - A[0]) * r; A[1] += (lad - A[1]) * r;
      q1.setFromEuler(eu.set(-A[0], A[1], 0)).premultiply(this.qp[0]); this.hu.pon(COLA + i, P, q1);
      P.add(a2.set(0, 0, -l).applyQuaternion(q1));
      const piso = E.rCola * 0.9; if (!spin && !airborne && P.y < piso) P.y = piso; // no se entierra
    }
  }
}
