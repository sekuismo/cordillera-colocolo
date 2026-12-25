// Vegetación, rocas y construcciones instanciadas alrededor de la cámara: es lo que da la escala humana al paisaje.
// La distribución es determinista (hash por celda). Qué crece en cada punto lo decide la cobertura de suelo real
// (ESA WorldCover + polígonos OSM) cruzada con altitud, pendiente y exposición, siguiendo la vegetación de la zona central:
//   nativa   → espinal en el valle; bosque esclerófilo (quillay, litre, peumo) en laderas y quebradas; quiscos en las
//              laderas que miran al norte; ciprés de la cordillera en umbrías altas; neneo y coirón en el piso andino;
//              llareta sobre los 3.000 m; vegas verdes en los humedales de altura.
//   plantada → álamos en hilera en los campos, eucaliptos y pinos en plantaciones, frutales y viñas en cuadrícula,
//              árboles de calle y parque en la ciudad. Lo caduco amarillea en otoño y queda pelado en invierno;
//              lo nativo es siempre verde: esa es la gracia del bosque esclerófilo.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { PAREDES, COMUNES } from './pueblos.js';

const TYPES = [
  { key: 'pasto', cell: 6, range: 60, per: 14, max: 9000 },
  { key: 'roca', cell: 12, range: 170, per: 3, max: 1500, lod: 55 },
  { key: 'arbusto', cell: 14, range: 300, per: 4, max: 5000, lod: 70 },   // lod: distancia (m) desde la que se usa la malla liviana
  { key: 'arbol', cell: 26, range: 560, per: 4, max: 5000, lod: 120 },
  { key: 'quisco', cell: 26, range: 420, per: 2, max: 1500 },
  { key: 'casa', cell: 15, range: 560, per: 1, max: 6000 },
  { key: 'alto', cell: 6, range: 520, per: 1, max: 5000, lod: 120 },  // árboles columnares o cónicos
  { key: 'vid', cell: 9, range: 190, per: 3, max: 6000 },    // hileras de parra
  { key: 'reja', cell: 15, range: 170, per: 0, max: 5000 },  // cierres de antejardín: solo salen de los edificios reales (ver _step)
];
// Radio (m) y densidad máxima de construcciones alrededor de cada localidad OSM, según su tipo.
const URBAN = { ciudad: [4500, 1], pueblo: [950, 0.85], barrio: [1500, 0.8], villa: [430, 0.7], caserio: [150, 0.5] };

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // posición relativa al ancla (xyz) y rotación en Y
attribute vec2 iSV;   // escala y semilla de variación
uniform vec3 uCamRel; // cámara relativa al ancla
uniform vec2 uAnchor, uCoreSize;
uniform float uTime, uRange;
uniform vec3 uLeaf; // x: hoja en los caducos (0 = invierno), y: color de otoño, z: floración
uniform sampler2D uCoreAlb, uShadow;
#if TYPE == 5
uniform highp sampler2DArray uSat; // imagen de alta resolución (sat.js): de ahí sale el color real de cada techo
uniform vec4 uSatA[3];
uniform vec3 uSatB[3];
varying vec4 vRoof;
#endif
varying vec3 vRel, vN, vGround;
varying vec2 vUv;
varying float vVar, vShade, vAlong;
void main() {
  vec3 p = position;
  vAlong = 0.0;
  vec2 fl = vec2(0.0);
  float fade = 1.0 - smoothstep(uRange * 0.72, uRange, length(iPR.xyz - uCamRel)); // se encoge al borde del alcance: sin "pop"
  float kind = floor(iSV.y), crown = step(0.5, uv.x);
  vec2 sway = vec2(sin(uTime * 0.9 + iPR.x * 0.2), cos(uTime * 0.7 + iPR.z * 0.2)) * 0.03 * crown;
  #if TYPE == 0
    p.xz += uv.y * uv.y * vec2(sin(uTime * 1.7 + iPR.x * 0.6), cos(uTime * 1.3 + iPR.z * 0.6)) * 0.07;
    p *= iSV.x * fade * vec3(1.0, 0.7 + fract(iSV.y) * 0.6, 1.0);
  #elif TYPE == 1
    p *= iSV.x * fade * vec3(1.0, 0.55 + fract(iSV.y * 7.3) * 0.45, 0.7 + fract(iSV.y * 3.1) * 0.5);
  #elif TYPE == 2
    // 0 matorral esclerófilo · 1 neneo (cojín bajo) · 2 llareta (cojín plano) · 3 frutal
    float sy = kind < 0.5 ? 0.85 + fract(iSV.y * 5.7) * 0.4 : kind < 1.5 ? 0.6 : kind < 2.5 ? 0.3 : 1.3;
    p.xz += uv.y * sway * step(2.5, kind);
    p *= iSV.x * fade * vec3(1.0, sy, 1.0);
  #elif TYPE == 3
    // 0 espino (copa ancha y aplanada) · 1 quillay/litre · 2 peumo · 4 árbol urbano caduco
    vec3 shape = kind < 0.5 ? vec3(1.25, 0.82, 1.25) : vec3(1.0, 0.9 + fract(iSV.y * 5.7) * 0.35, 1.0);
    p.xz += uv.y * sway;
    p.xz *= mix(1.0, 0.6, crown * step(3.5, kind) * (1.0 - uLeaf.x)); // sin hojas queda solo el ramaje
    p *= iSV.x * fade * shape;
  #elif TYPE == 5
    if (iSV.x < 0.0) { // edificio real (zones.js): el rectángulo de su huella, con sus pisos (o un estimado)
      float q = -iSV.x, L = floor(q / 1000.0) * 0.1, Wd = (q - floor(q / 1000.0) * 1000.0) * 0.1;
      // Ninguna casa mide lo mismo que la del lado: la altura del muro y la pendiente del techo varían de una a otra.
      float floors = max(1.0, floor(iSV.y)), H = floors * 2.9 + 0.3 + (floors < 2.5 ? (fract(iSV.y * 7.31) - 0.35) * 0.9 : 0.0);
      // Casas con techo a dos aguas; galpones y naves, con poca pendiente; de 3 pisos para arriba, techo plano.
      float roofK = floors > 2.5 ? 0.04 : Wd < 13.0 ? min(1.2, Wd / 5.4) * (0.7 + 0.55 * fract(iSV.y * 3.17)) : min(2.2, Wd * 0.07);
      p.y = uv.x > 0.5 ? H + (p.y - 2.7) * roofK : p.y / 2.7 * H;
      p *= fade * vec3(L / 7.0, 1.0, Wd / 5.4);
      vAlong = abs(normal.x) > 0.5 ? p.z : p.x; // metros a lo largo del muro: para repartir las ventanas
    } else {
      float tall = floor(iSV.y); // pisos extra: edificios en el centro de las ciudades
      p *= iSV.x * fade * vec3(1.0 + tall * 0.05, 1.0 + tall * 0.9, 1.0 + tall * 0.05);
    }
  #elif TYPE == 6
    // 0 álamo (columna) · 1 ciprés de la cordillera (cono) · 2 eucalipto · 3 pino (cono ancho)
    float cone = step(0.5, kind) * step(kind, 1.5) + step(2.5, kind);
    float width = kind < 0.5 ? 0.42 * mix(0.7, 1.0, uLeaf.x) : kind < 1.5 ? 0.7 : kind < 2.5 ? 0.85 : 1.0;
    p.xz *= mix(1.0, width * mix(1.0, mix(1.5, 0.12, smoothstep(0.25, 1.0, uv.y)), cone), crown);
    p.xz += uv.y * sway * 2.0;
    p *= iSV.x * fade * vec3(1.0, 0.9 + fract(iSV.y * 5.7) * 0.25, 1.0);
  #elif TYPE == 7
    p *= fade * vec3(1.0, mix(0.62, 1.0, uLeaf.x), 1.0); // podada en invierno
  #elif TYPE == 8
    p *= fade * vec3(iSV.x, 1.75, 1.0); fl = p.xy; // cierre: iSV.x metros de largo, 1,75 m de alto
  #else
    p *= iSV.x * fade * vec3(1.0, 0.85 + fract(iSV.y * 5.7) * 0.4, 1.0);
  #endif
  float c = cos(iPR.w), s = sin(iPR.w);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
  vec3 wp = p + iPR.xyz;
  vRel = wp - uCamRel; vUv = uv; vVar = iSV.y;
  #if TYPE == 8
    vUv = fl; // metros a lo largo y altura
  #endif
  vGround = textureLod(uCoreAlb, (uAnchor + iPR.xz) / uCoreSize, 2.0).rgb;
  vShade = textureLod(uShadow, (uAnchor + iPR.xz) / uCoreSize, 0.0).r; // color del suelo donde está parada
  #if TYPE == 5
    // El techo toma el color que tiene en la foto, promediado sobre unos metros alrededor del centro de la casa.
    vRoof = vec4(0.0);
    for (int i = 1; i >= 0; i--) if (uSatB[i].z > 0.5) {
      vec2 dt = (iPR.xz - uCamRel.xz) * uSatA[i].zw, q = abs(dt + uSatB[i].xy);
      if (max(q.x, q.y) < 3.4) { vec4 s = textureLod(uSat, vec3((uSatA[i].xy + dt) / 8.0, float(i)), i == 0 ? 3.0 : 1.0); if (s.a > 0.9) vRoof = vec4(s.rgb / s.a, 1.0); }
    }
  #endif
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;

const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec3 uCamRel;
uniform float uCamY, uNear;
varying vec3 vRel, vN, vGround;
varying vec2 vUv;
varying float vVar, vShade, vAlong;
#if TYPE == 5
varying vec4 vRoof;
#endif
// Hash sin seno: el moteado del follaje llama a esto 16 veces por píxel.
float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#if TYPE == 5
const vec3 PAL[16] = vec3[16](${PAREDES.map((p) => `vec3(${p.map((c) => c.toFixed(3)).join(', ')})`).join(', ')});
#endif
void main() {
  // La cámara en tercera persona se mete a cada rato dentro de un arbusto o una copa: lo que queda a menos de
  // ~2 m se deshace en un tramado en vez de tapar toda la pantalla.
  // Arbustos y copas, además, se deshacen en todo el tramo entre la cámara y el animal (uNear): nunca lo tapan.
  float dcam = length(vRel);
  #if TYPE == 2 || TYPE == 3 || TYPE == 6
    float nearD = max(2.3, uNear);
  #else
    float nearD = 2.3;
  #endif
  if (dcam < nearD && (dcam - 0.5) / (nearD - 0.5) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 col; float wrap = 0.0;
  vec3 wp = vRel + uCamRel;
  float speck = vnoise(wp * 7.0) * 0.6 + vnoise(wp * 23.0) * 0.4;
  float kind = floor(vVar), v = fract(vVar);
  // Follaje caduco: verde → amarillo de otoño → ramaje gris en invierno → brote verde claro en primavera.
  vec3 decid = mix(mix(vec3(0.075, 0.062, 0.05), mix(vec3(0.04, 0.095, 0.022), vec3(0.075, 0.14, 0.035), v), uLeaf.x), vec3(0.36, 0.25, 0.035), uLeaf.y * 0.85);
  #if TYPE == 0      // coirón en champas (paja) y pasto verde en vegas, parques y campos regados
    vec3 straw = mix(vec3(0.15, 0.13, 0.055), vec3(0.30, 0.25, 0.10), vUv.y);
    vec3 green = mix(vec3(0.045, 0.09, 0.025), vec3(0.13, 0.22, 0.06), vUv.y);
    col = mix(straw, green, max(step(0.5, kind), uGreen * 0.65 * (1.0 - smoothstep(1500.0, 2700.0, wp.y)))) * (0.75 + v * 0.5);
    col = mix(col, vGround * 1.25, 0.25); wrap = 0.6; N = normalize(N + vec3(0.0, 1.4, 0.0));
  #elif TYPE == 1    // roca: toma el color del suelo, más gris
    float g = dot(vGround, vec3(0.33));
    col = mix(vGround, vec3(g), 0.45) * (1.0 + v * 0.55) * (0.85 + 0.3 * speck); wrap = 0.3;
    col = mix(col, vec3(0.27, 0.265, 0.25) * (0.75 + v * 0.6) * (0.85 + 0.3 * speck), step(0.5, kind) * 0.8); // bolón de río: granito gris lavado
  #elif TYPE == 2
    vec3 base = kind < 0.5 ? mix(vec3(0.03, 0.042, 0.016), vec3(0.075, 0.08, 0.032), v)   // matorral esclerófilo: oliva oscuro
      : kind < 1.5 ? mix(vec3(0.10, 0.105, 0.035), vec3(0.17, 0.155, 0.05), v)             // neneo: cojín amarillento del piso andino
      : kind < 2.5 ? mix(vec3(0.06, 0.14, 0.025), vec3(0.10, 0.19, 0.035), v)              // llareta: verde intenso, casi una roca viva
      : decid;                                                                              // frutal
    col = base * (0.55 + 0.9 * speck) * (0.6 + 0.5 * vUv.y); wrap = 0.5;
    col = mix(col, vec3(0.62, 0.50, 0.52), uLeaf.z * step(2.5, kind) * smoothstep(0.45, 0.7, speck)); // frutales en flor
  #elif TYPE == 3
    vec3 leaf = kind < 0.5 ? mix(vec3(0.075, 0.088, 0.042), vec3(0.115, 0.125, 0.06), v)  // espino: verde grisáceo, copa rala
      : kind < 1.5 ? mix(vec3(0.036, 0.058, 0.023), vec3(0.075, 0.095, 0.04), v)           // quillay y litre
      : kind < 2.5 ? mix(vec3(0.022, 0.043, 0.018), vec3(0.045, 0.07, 0.03), v)            // peumo: el más oscuro, en quebradas
      : decid;                                                                              // árbol urbano
    // Manchones de follaje: aclaran, oscurecen y tuercen la normal, para que la copa no se lea como una bola lisa.
    float clump = vnoise(wp * 1.4 + v * 17.0);
    col = vUv.x < 0.5 ? vec3(0.055, 0.04, 0.028) * (0.7 + 0.6 * speck) : leaf * (0.5 + 1.0 * speck) * (0.5 + 0.6 * vUv.y) * (0.62 + 0.76 * clump);
    wrap = vUv.x < 0.5 ? 0.0 : 0.5;
    if (vUv.x >= 0.5) N = normalize(N + vec3(clump - 0.5, 0.25, speck - 0.5) * 0.9);
  #elif TYPE == 4    // quisco: cactus columnar con costillas
    float rib = 0.72 + 0.28 * abs(sin(vUv.x * 37.7));
    col = vec3(0.075, 0.12, 0.06) * rib * (0.8 + 0.4 * v); wrap = 0.25;
  #elif TYPE == 5    // casas: muros estucados blancos, crema, ocre o adobe; techos de zinc (lo más común), teja o zinc oxidado
    // El color del muro sale de una paleta de 16 tonos (pueblos.js): la semilla de cada casa elige el suyo. Las casas
    // relevadas a mano traen la semilla que corresponde a su color real.
    vec3 wall = PAL[int(min(v, 0.999) * 16.0)];
    vec3 roof = v < 0.45 ? vec3(0.30, 0.31, 0.32) : v < 0.7 ? vec3(0.25, 0.10, 0.065) : v < 0.88 ? vec3(0.21, 0.13, 0.09) : vec3(0.13, 0.13, 0.14);
    // Fachada: un vano por tramo de muro y por piso (una franja corrida hace ver bloques de oficinas), con marco,
    // vidrio que refleja algo de cielo, cortinas en algunas, una puerta cada tantos tramos y zócalo. Los bordes se
    // suavizan según cuántos metros abarca cada píxel, así de lejos no centellean. El modelo mide 4,1 de alto y el muro 2,7.
    float tw = clamp(vUv.y * 4.1 / 2.7, 0.0, 1.0), fl = max(1.0, kind), isWall = step(abs(N.y), 0.5);
    float along = vAlong / 3.4 + v * 3.0, up = tw * fl, aw = fwidth(vAlong) + 1e-4;
    vec2 wv = vec2(fract(along), fract(up));
    float hb = fract(sin(floor(along) * 12.9898 + floor(up) * 4.1 + v * 78.233) * 43758.5453);
    float ex = aw / 3.4 * 1.2, ey = fwidth(up) * 1.2 + 1e-4;
    float isDoor = step(hb, 0.2) * step(up, 1.0);
    // Cada casa tiene sus ventanas: angostas o anchas, más altas o más bajas.
    float wh = 0.11 + 0.13 * fract(v * 5.3), w0 = 0.47 - wh, w1 = 0.47 + wh, s0 = 0.33 + 0.1 * fract(v * 9.1), s1 = 0.75 + 0.07 * fract(v * 3.3);
    float win = smoothstep(w0 - ex, w0 + ex, wv.x) * (1.0 - smoothstep(w1 - ex, w1 + ex, wv.x)) * smoothstep(s0 - ey, s0 + ey, wv.y) * (1.0 - smoothstep(s1 - ey, s1 + ey, wv.y)) * isWall * (1.0 - isDoor);
    float frame = smoothstep(w0 - 0.03 - ex, w0 - 0.03 + ex, wv.x) * (1.0 - smoothstep(w1 + 0.03 - ex, w1 + 0.03 + ex, wv.x)) * smoothstep(s0 - 0.04 - ey, s0 - 0.04 + ey, wv.y) * (1.0 - smoothstep(s1 + 0.04 - ey, s1 + 0.04 + ey, wv.y)) * isWall * (1.0 - isDoor);
    float door = isDoor * smoothstep(0.36 - ex, 0.36 + ex, wv.x) * (1.0 - smoothstep(0.6 - ex, 0.6 + ex, wv.x)) * (1.0 - smoothstep(0.74 - ey, 0.74 + ey, wv.y)) * isWall;
    vec3 glass = mix(vec3(0.03, 0.04, 0.05), vec3(0.15, 0.19, 0.24), smoothstep(0.38, 0.78, wv.y) * 0.8);
    glass = mix(glass, vec3(0.40, 0.38, 0.33), step(0.62, hb) * 0.6);                          // cortinas
    glass = mix(glass, vec3(0.02, 0.022, 0.02), step(0.5, fract(v * 11.7)) * step(fract(wv.x * 24.0), 0.2) * (1.0 - smoothstep(0.012, 0.04, aw)) * 0.85); // protecciones de fierro
    vec3 wc = wall * (0.86 + 0.14 * tw) * (0.94 + 0.12 * speck);
    wc *= 1.0 - 0.28 * (1.0 - smoothstep(0.1, 0.16, up));                                      // zócalo
    wc *= 1.0 - 0.2 * smoothstep(0.9, 0.97, tw);                                               // la sombra del alero
    wc = mix(wc, wall * 1.22 + 0.03, clamp(frame - win, 0.0, 1.0) * 0.8);                      // marco
    wc = mix(wc, glass, win * 0.95);
    wc = mix(wc, vec3(0.15, 0.095, 0.06) * (0.75 + 0.5 * fract(hb * 7.0)), door);
    // Techo: los nervios de la calamina (o las hileras de teja), solo de cerca.
    float rib = 1.0 + 0.06 * sin(vAlong * 27.0) * (1.0 - smoothstep(0.02, 0.07, aw));
    roof = mix(roof, vRoof.rgb * 0.62, vRoof.a * 0.85); // el color que ese techo tiene de verdad
    col = vUv.x > 0.5 ? roof * (0.85 + 0.3 * speck) * rib : wc;
  #elif TYPE == 8    // cierre del antejardín: reja de fierro sobre zócalo y entre pilares, pandereta, o tablas
    float al = vUv.x, hg = vUv.y, sty = fract(v * 7.31);
    float pil = step(abs(fract(al / 2.6 + 0.5) - 0.5) * 2.6, 0.15);
    vec3 stucco = (v < 0.3 ? vec3(0.50, 0.48, 0.43) : v < 0.55 ? vec3(0.42, 0.33, 0.24) : v < 0.8 ? vec3(0.38, 0.37, 0.35) : vec3(0.47, 0.41, 0.30)) * (0.88 + 0.24 * speck);
    if (sty < 0.55) {
      float solid = max(step(hg, 0.5), pil);
      if (solid < 0.5) {
        if (hg > 1.62) discard;                                             // los pilares sobresalen de la reja
        // De cerca, barrote por barrote y dos travesaños; de lejos, un tramado (los barrotes centellearían).
        float bars = max(step(fract(al * 8.0), 0.17), step(abs(hg - 1.5), 0.035) + step(abs(hg - 0.62), 0.035));
        float th = dcam < 38.0 ? bars : step(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), 0.3);
        if (th < 0.5) discard;
      }
      col = solid > 0.5 ? stucco : (v < 0.5 ? vec3(0.03, 0.035, 0.03) : vec3(0.045, 0.10, 0.065)); // fierro negro o verde
    } else if (sty < 0.85) {
      if (hg > 1.52 + 0.12 * pil) discard;
      col = stucco * (hg > 1.44 ? 0.72 : 1.0) * (0.92 + 0.08 * step(0.5, fract(hg * 5.0)));        // pandereta: hiladas, y su remate
    } else {
      if (hg > 1.38 || fract(al * 6.5) < 0.08) discard;
      col = vec3(0.16, 0.11, 0.07) * (0.7 + 0.6 * fract(sin(floor(al * 6.5) * 91.7 + v * 13.0) * 43758.5));   // tablas
    }
    wrap = 0.2;
  #elif TYPE == 6
    vec3 leaf = kind < 0.5 ? decid * 1.15                                                  // álamo: el amarillo del otoño en el Cajón
      : kind < 1.5 ? mix(vec3(0.014, 0.032, 0.016), vec3(0.03, 0.055, 0.026), v)           // ciprés de la cordillera
      : kind < 2.5 ? mix(vec3(0.04, 0.062, 0.05), vec3(0.075, 0.10, 0.08), v)              // eucalipto: verde azulado
      : mix(vec3(0.016, 0.035, 0.016), vec3(0.035, 0.06, 0.026), v);                       // pino
    vec3 bark = kind > 1.5 && kind < 2.5 ? vec3(0.22, 0.20, 0.17) : vec3(0.06, 0.045, 0.032);
    col = vUv.x < 0.5 ? bark * (0.7 + 0.6 * speck) : leaf * (0.5 + 1.0 * speck) * (0.5 + 0.6 * vUv.y);
    wrap = vUv.x < 0.5 ? 0.0 : 0.5;
  #else              // parra en espaldera
    vec3 vine = mix(mix(vec3(0.09, 0.07, 0.05), mix(vec3(0.04, 0.10, 0.02), vec3(0.08, 0.15, 0.035), v), uLeaf.x), vec3(0.33, 0.14, 0.03), uLeaf.y * 0.9);
    col = mix(vec3(0.07, 0.055, 0.04), vine, smoothstep(0.25, 0.5, vUv.y)) * (0.55 + 0.9 * speck); wrap = 0.5;
  #endif
  // Nieve sobre la línea de nieve de la estación: se posa en lo que mira hacia arriba.
  float sn = smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, wp.y) * smoothstep(-0.1, 0.65, N.y);
  col = mix(col, vec3(0.64, 0.68, 0.74), sn * 0.88);
  float ndl = clamp((dot(N, uSunDir) + wrap) / (1.0 + wrap), 0.0, 1.0);
  // Luz ambiente: cielo (menos azul de lo que es, o los muros blancos se ven celestes) más el rebote cálido del suelo asoleado.
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  vec3 c = col * (uSunColor * ndl * vShade + amb + vGround * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * vShade);
  c = applyFog(c, uCamY, vRel, dcam);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- geometrías base (y = 0 en el suelo) ----------
function blob(detail, jitter, seed, squash = 1, smooth = false) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  const h = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (h(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - 0.5) * jitter;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  if (smooth) { // follaje: normal de esfera, para que no se vean las caras
    const n = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i) / squash, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
function merge(parts) { // [{geo, part}] → una geometría indexada; uv.x = parte, uv.y = altura normalizada
  const pos = [], nrm = [], uv = [], index = [], seen = new Map();
  let top = 0;
  for (const { geo } of parts) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); }
  for (const { geo, part, ang } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), ang ? Math.atan2(p.getZ(i) - ang[1], p.getX(i) - ang[0]) / (Math.PI * 2) + 0.5 : part, p.getY(i) / top];
      // Vértices idénticos (posición, normal y uv) se comparten: una copa de normales suaves baja de 240 a 42 vértices,
      // y el vertex shader, que es donde se va el tiempo de la vegetación, corre casi 6 veces menos.
      const key = v.map((x) => Math.round(x * 2000)).join(',');
      let k = seen.get(key);
      if (k === undefined) { k = pos.length / 3; seen.set(key, k); pos.push(v[0], v[1], v[2]); nrm.push(v[3], v[4], v[5]); uv.push(v[6], v[7]); }
      index.push(k);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}
function geometries() {
  // Champa de coirón: abanico de hojas triangulares.
  const pos = [], nrm = [], uv = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 3) * 0.3, lean = 0.25 + (i % 4) * 0.16, w = 0.035, hgt = 0.75 + (i % 3) * 0.2;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, bx = dx * 0.05, bz = dz * 0.05;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + dx * lean, hgt, bz + dz * lean);
    for (let k = 0; k < 3; k++) nrm.push(dx * 0.5, 0.85, dz * 0.5);
    uv.push(0, 0, 0, 0, 0, 1);
  }
  const pasto = new THREE.BufferGeometry();
  pasto.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pasto.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  pasto.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const rock = blob(1, 0.42, 1.7); rock.translate(0, 0.35, 0);
  const bush = blob(1, 0.5, 4.2, 0.72, true); bush.translate(0, 0.5, 0);
  const trunk = new THREE.CylinderGeometry(0.07, 0.13, 1.5, 6, 1, true); trunk.translate(0, 0.6, 0);
  // Copa en tres masas que parten bajo: con una sola bola arriba de un tronco largo, el árbol parece chupete.
  const crownA = blob(1, 0.5, 9.1, 0.85, true); crownA.scale(1.1, 1.0, 1.1); crownA.translate(0, 1.72, 0);
  const crownB = blob(1, 0.4, 2.3, 0.7, true); crownB.scale(0.8, 0.8, 0.8); crownB.translate(0.75, 1.3, 0.3);
  const crownC = blob(0, 0.4, 6.7, 0.75, true); crownC.scale(0.72, 0.72, 0.72); crownC.translate(-0.6, 1.2, -0.5);
  // Casa: caja + techo a dos aguas (prisma triangular).
  const walls = new THREE.BoxGeometry(7, 3.2, 5.4); walls.translate(0, 1.1, 0);
  const rp = [-3.8, 2.7, -3.0, 3.8, 2.7, -3.0, -3.8, 2.7, 3.0, 3.8, 2.7, 3.0, -3.8, 4.1, 0, 3.8, 4.1, 0];
  const ri = [0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3], rpos = [];
  for (const i of ri) rpos.push(rp[i * 3], rp[i * 3 + 1], rp[i * 3 + 2]);
  const roofGeo = new THREE.BufferGeometry(); roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3)); roofGeo.computeVertexNormals();
  const fence = new THREE.BoxGeometry(1, 1, 0.09); fence.translate(0, 0.5, 0);
  // Árbol alto: tronco + copa alargada. En el vertex shader se vuelve columna (álamo) o cono (ciprés, pino).
  const tallTrunk = new THREE.CylinderGeometry(0.06, 0.11, 1.4, 6, 1, true); tallTrunk.translate(0, 0.6, 0);
  const tallCrown = blob(1, 0.28, 5.5, 1, true); tallCrown.scale(0.62, 2.0, 0.62); tallCrown.translate(0, 2.9, 0);
  const vineRow = new THREE.BoxGeometry(0.6, 1.5, 9); vineRow.translate(0, 0.75, 0);
  const far = (g, x, y, z, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  const col = (r, h, x, y, z) => { const g = new THREE.CapsuleGeometry(r, h, 3, 9); g.translate(x, y + h / 2 + r * 0.3, z); return g; };
  return {
    pasto: merge([{ geo: pasto, part: 0 }]),
    roca: merge([{ geo: rock, part: 0 }]),
    arbusto: merge([{ geo: bush, part: 1 }]),
    arbol: merge([{ geo: trunk, part: 0 }, { geo: crownA, part: 1 }, { geo: crownB, part: 1 }, { geo: crownC, part: 1 }]),
    quisco: merge([{ geo: col(0.17, 2.4, 0, -0.2, 0), ang: [0, 0] }, { geo: col(0.13, 1.3, 0.42, 0.5, 0.05), ang: [0.42, 0.05] }, { geo: col(0.12, 0.9, -0.3, 0.9, -0.22), ang: [-0.3, -0.22] }]),
    casa: merge([{ geo: walls, part: 0 }, { geo: roofGeo, part: 1 }]),
    reja: merge([{ geo: fence, part: 0 }]),
    alto: merge([{ geo: tallTrunk, part: 0 }, { geo: tallCrown, part: 1 }]),
    // Versiones livianas para lejos: icosaedro sin subdividir (20 caras) y tronco de 4 lados. A más de 100 m no se nota.
    rocaFar: merge([{ geo: far(blob(0, 0.42, 1.7), 0, 0.35, 0), part: 0 }]),
    arbustoFar: merge([{ geo: far(blob(0, 0.5, 4.2, 0.72, true), 0, 0.5, 0), part: 1 }]),
    arbolFar: merge([{ geo: far(new THREE.CylinderGeometry(0.07, 0.13, 1.5, 4, 1, true), 0, 0.6, 0), part: 0 }, { geo: far(blob(0, 0.45, 9.1, 0.8, true), 0.2, 1.75, 0.1, 1.3, 1.1, 1.3), part: 1 }]),
    altoFar: merge([{ geo: far(new THREE.CylinderGeometry(0.06, 0.11, 1.4, 4, 1, true), 0, 0.6, 0), part: 0 }, { geo: far(blob(0, 0.28, 5.5, 1, true), 0, 2.9, 0, 0.62, 2.0, 0.62), part: 1 }]),
    vid: merge([{ geo: vineRow, part: 1 }]),
  };
}

const hash2 = (ix, iz, k) => { let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Índice espacial de los ríos (tramos por celda): a qué distancia está el eje del río más cercano y su semiancho.
export class RiverIndex {
  constructor(c, cell = 128) {
    this.c = c; this.cell = cell; this.map = new Map(); this._o = { d: 0, hw: 0 };
    for (let k = 0; k < c.types.length; k++) {
      const hw = c.types[k] / 20, pad = hw * 2.4 + 10;
      for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
        const x0 = c.coords[i * 2], z0 = c.coords[i * 2 + 1], x1 = c.coords[i * 2 + 2], z1 = c.coords[i * 2 + 3];
        for (let cz = Math.floor((Math.min(z0, z1) - pad) / cell); cz <= Math.floor((Math.max(z0, z1) + pad) / cell); cz++)
          for (let cx = Math.floor((Math.min(x0, x1) - pad) / cell); cx <= Math.floor((Math.max(x0, x1) + pad) / cell); cx++) {
            const key = cx * 65536 + cz; let a = this.map.get(key); if (!a) this.map.set(key, (a = [])); a.push(i, hw);
          }
      }
    }
  }
  near(x, z) {
    const a = this.map.get(Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell)); if (!a) return null;
    const c = this.c.coords, o = this._o; o.d = Infinity;
    for (let j = 0; j < a.length; j += 2) {
      const i = a[j], x0 = c[i * 2], z0 = c[i * 2 + 1], dx = c[i * 2 + 2] - x0, dz = c[i * 2 + 3] - z0;
      const t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz + 1e-9))), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
      if (d < o.d) { o.d = d; o.hw = a[j + 1]; }
    }
    return o;
  }
}

export class Props {
  constructor({ hf, manifest, env, coreAlb, land, amount, labels, shadowTex, streets }) {
    this._c = [0, 0]; this.streets = streets; this.river = null; this.urban = null; this.relevados = null; this.zoneVersion = 0; // relevados: edificios descritos a mano (pueblos.js) // RiverIndex: para sembrar bolones en el lecho
    this.nearU = { value: 2.3 }; // distancia cámara–animal: la vegetación más cerca que eso se hace transparente
    this.satU = { uSat: { value: null }, uSatA: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uSatB: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } };
    this.hf = hf; this.m = manifest; this.land = land; this.amount = amount;
    this._buildUrban(labels);
    this.group = new THREE.Group();
    const geos = geometries(), nrm = new THREE.Vector3();
    this._n = nrm;
    this.types = TYPES.map((t, i) => {
      const range = t.range * (0.6 + 0.4 * amount), max = Math.ceil(t.max * amount);
      const uniforms = { ...env, ...this.satU, uNear: this.nearU, uCamRel: { value: new THREE.Vector3() }, uAnchor: { value: new THREE.Vector2() }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uRange: { value: range }, uCoreAlb: { value: coreAlb }, uShadow: { value: shadowTex }, uCamY: { value: 0 } };
      const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { TYPE: i }, side: i === 0 ? THREE.DoubleSide : THREE.FrontSide });
      const level = (geo) => { // un nivel de detalle = una malla instanciada con sus propios búferes
        const g = new THREE.InstancedBufferGeometry();
        for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geo.attributes[k]);
        g.setIndex(geo.index);
        const iPR = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), iSV = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
        iPR.setUsage(THREE.DynamicDrawUsage); iSV.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('iPR', iPR); g.setAttribute('iSV', iSV); g.instanceCount = 0;
        const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; this.group.add(mesh);
        return { mesh, iPR, iSV, n: 0 };
      };
      const lods = [level(geos[t.key])];
      if (t.lod && geos[t.key + 'Far']) lods.push(level(geos[t.key + 'Far']));
      return { ...t, range, max, mesh: lods[0].mesh, lods, uniforms, cache: new Map(), cx: NaN, cz: NaN, ax: 0, az: 0 };
    });
  }

  // Clase de cobertura de suelo en un punto (ver CLASES en tools/build_landcover.mjs).
  _cls(x, z) {
    const l = this.land, i = Math.floor((x / this.m.core.sizeX) * l.w), j = Math.floor((z / this.m.core.sizeZ) * l.h);
    return i < 0 || j < 0 || i >= l.w || j >= l.h ? 0 : l.data[j * l.w + i];
  }

  // Grilla de densidad urbana (100 m) a partir de las localidades OSM.
  _buildUrban(labels) {
    const G = 100, W = (this.uw = Math.ceil(this.m.core.sizeX / G)), H = Math.ceil(this.m.core.sizeZ / G);
    // Dos grillas: pueblos chicos (se confía en el nodo OSM, porque WorldCover no siempre los marca como urbanos) y
    // ciudades/barrios (solo deciden dónde van los edificios altos; la mancha urbana misma viene de la cobertura).
    const small = (this.urbanSmall = new Uint8Array(W * H)), big = (this.urbanBig = new Uint8Array(W * H));
    for (const [, k, x, z] of labels.items) {
      const cfg = URBAN[labels.kinds[k]]; if (!cfg) continue;
      const [R, peak] = cfg, r = Math.ceil(R / G), ci = Math.floor(x / G), cj = Math.floor(z / G), u = R > 1000 ? big : small;
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i++) {
        const d = Math.hypot(i - ci, j - cj) / r; if (d >= 1) continue;
        const val = 255 * peak * (1 - d * d); if (val > u[j * W + i]) u[j * W + i] = val;
      }
    }
  }
  _urbanAt(x, z, big) { return ((big ? this.urbanBig : this.urbanSmall)[Math.floor(z / 100) * this.uw + Math.floor(x / 100)] || 0) / 255; }

  // ---------- Árboles y edificios reales (zones.js) ----------
  // Donde hay datos por zonas, los árboles (tipos 3 y 6) y las casas (5) dejan de inventarse: cada árbol detectado en
  // la altura de dosel y cada huella de edificio se pone en su lugar. Qué especie es cada árbol sigue saliendo de la
  // cobertura de suelo, la altitud y la exposición, pero ahora con su altura real.
  useZones() { this.real = { 3: new Map(), 5: new Map(), 6: new Map(), 8: new Map() }; this.zoneCells = new Map(); this.jobs = []; }
  // Una zona trae decenas de miles de árboles y edificios: se clasifican de a poco (≈3 ms por cuadro) para no dar tirones.
  addZone(key, data) { this.jobs.push({ key, data, t: 0, b: 0, put: [] }); }
  _work(budget) {
    const t0 = performance.now();
    while (this.jobs.length && performance.now() - t0 < budget) {
      const job = this.jobs[0];
      if (this._step(job, 2000)) { this.jobs.shift(); this.zoneCells.set(job.key, job.put); this._invalidate(job.data.x0, job.data.z0); this.zoneVersion++; }
    }
  }
  _step(job, n) { // procesa hasta n elementos; true cuando terminó la zona
    const { data, put } = job, hf = this.hf, A = this.amount;
    const push = (ti, x, z, rot, sc, vk) => {
      const C = this.types[ti].cell, ck = Math.floor(x / C) * 65536 + Math.floor(z / C), m = this.real[ti];
      let l = m.get(ck); if (!l) { m.set(ck, (l = [])); put.push(ti, ck); }
      l.push(x, z, rot, sc, vk);
    };
    const T = data.trees, tEnd = Math.min(T.length, job.t + n * 4);
    for (let n = job.t; n < tEnd; n += 4) {
      const x = T[n], z = T[n + 1], h = T[n + 2], r = hash2(Math.round(x * 4), Math.round(z * 4), 11), v = hash2(Math.round(z * 4), Math.round(x * 4), 12);
      if (h < 8 && r > A) continue; // calidad liviana: la mitad de los árboles bajos
      const c = this._cls(x, z), alt = hf.base(x, z), south = (hf.slope2(x, z), hf._s[1]);
      let ti = 3, kind = 1;
      if (c === 13) { ti = 6; kind = alt > 1400 ? 3 : 2; }                                                         // plantación: eucalipto o pino
      else if (c === 4 || c === 10 || c === 11) { if (h >= 9) { ti = 6; kind = 0; } else kind = 4; }                // álamos en el campo
      else if (c === 5 || c === 12) { if (h >= 13) { ti = 6; kind = r < 0.5 ? 2 : 0; } else kind = c === 12 && r < 0.4 ? 1 : 4; } // ciudad
      else if (c === 8 || c === 9) { if (h >= 8) { ti = 6; kind = 0; } else kind = 4; }                             // sauces y álamos junto al agua
      else if (alt > 1050 && alt < 2300 && south > 0.12 && h >= 6 && r < 0.5) { ti = 6; kind = 1; }                // ciprés de la cordillera
      else if (h >= 15 && alt < 1200) { ti = 6; kind = 2; }                                                        // eucaliptos sueltos
      else kind = alt < 1100 && h < 6 && south <= 0.1 ? 0 : south > 0.1 ? 2 : 1;                                   // espino, peumo, quillay
      const vk = v * 0.999 + kind, f = (vk * 5.7) % 1;
      const sc = ti === 6 ? h / (4.9 * (0.9 + f * 0.25)) : h / (2.65 * (kind === 0 ? 0.76 : 0.9 + f * 0.35));
      push(ti, x, z, r * 6.283, Math.max(0.4, sc), vk);
    }
    job.t = tEnd; if (tEnd < T.length) return false;
    const B = data.bld, bEnd = Math.min(B.length, job.b + n * 6);
    for (let n = job.b; n < bEnd; n += 6) {
      if (B[n + 5] >= 5) continue; // los edificios altos están en el skyline (city.js), que se dibuja a cualquier distancia
      const x = B[n], z = B[n + 1], L = B[n + 2], W = B[n + 3], area = L * W, r = hash2(Math.round(x * 4), Math.round(z * 4), 13);
      // Sin dato de pisos (casi todo lo que no es OSM): un piso. Solo en ciudad una parte de las casas medianas tiene dos.
      // Una huella grande no es un edificio alto: es un galpón, un colegio o varias casas pareadas fundidas en una.
      let floors = B[n + 5] || (area > 110 && area < 320 && r < 0.3 && this._cls(x, z) === 5 && hf.base(x, z) < 900 ? 2 : 1);
      // Edificio relevado a mano: sus pisos y el tono real de su muro. Los demás sortean entre los tonos comunes.
      const rv = this.relevados && this.relevados.at(x, z, L, W, -B[n + 4]);
      if (rv && rv.hito) continue; // los hitos (la iglesia) se construyen aparte, a mano: hitos_pueblo.js
      if (rv && rv.pisos) floors = rv.pisos;
      const seed = rv && rv.tono >= 0 ? (rv.tono + 0.15 + r * 0.7) / 16 : (r * COMUNES) / 16;
      push(5, x, z, -B[n + 4], -(Math.min(3200, Math.round(L * 10)) * 1000 + Math.min(999, Math.round(W * 10))), Math.min(99, floors) + seed * 0.999);
      // Cierre del antejardín: si la casa queda retirada de su calle (en el centro de un pueblo las fachadas van a
      // la línea de la vereda y no hay reja; en una población, casi todas la tienen), una reja o pandereta a lo
      // largo de la vereda, del ancho del frente de la casa y un poco más.
      const cierre = rv ? rv.cierre : undefined;
      const st = cierre !== 'ninguno' && (cierre || (floors <= 2 && area < 700)) && this.streets ? this.streets.nearest(x, z, 26) : null;
      if (st && st.d > 1) {
        const ux = st.px / st.d, uz = st.pz / st.d, c = Math.cos(-B[n + 4]), s = Math.sin(-B[n + 4]);
        const depth = Math.abs(ux * c - uz * s) * L / 2 + Math.abs(ux * s + uz * c) * W / 2, line = st.hw + 1.7, gap = st.d - depth - line;
        if ((gap > 2.2 && gap < 15) || (cierre && gap > 0.8)) {
          const wl = Math.min(34, Math.abs(st.tx * c - st.tz * s) * L + Math.abs(st.tx * s + st.tz * c) * W + 3), fh = hash2(Math.round(z * 4), Math.round(x * 4), 14);
          // El estilo del cierre sale de fract(v * 7,31) en el shader: para forzar uno, se elige la semilla que cae en su tramo.
          const fv = cierre ? (Math.floor(fh * 6.99) + (cierre === 'reja' ? 0.25 : cierre === 'pandereta' ? 0.7 : 0.93)) / 7.31 : fh * 0.999;
          push(8, x - ux * (st.d - line), z - uz * (st.d - line), Math.atan2(-st.tz, st.tx), wl, Math.min(0.999, fv));
        }
      }
    }
    job.b = bEnd; return bEnd >= B.length;
  }
  dropZone(key) {
    for (const j of this.jobs) if (j.key === key) for (let k = 0; k < j.put.length; k += 2) this.real[j.put[k]].delete(j.put[k + 1]);
    this.jobs = this.jobs.filter((j) => j.key !== key);
    const put = this.zoneCells.get(key); if (!put) return;
    for (let k = 0; k < put.length; k += 2) this.real[put[k]].delete(put[k + 1]);
    this.zoneCells.delete(key);
  }
  _invalidate(x0, z0) { // las celdas ya armadas sobre la zona se rehacen con los datos reales
    const S = this.zoneSize;
    for (const ti of [3, 5, 6, 8]) {
      const t = this.types[ti], C = t.cell;
      for (const k of [...t.cache.keys()]) { const cx = Math.floor(k / 65536) * C, cz = (k % 65536) * C; if (cx + C > x0 && cx < x0 + S && cz + C > z0 && cz < z0 + S) t.cache.delete(k); }
      t.cx = NaN;
    }
  }
  _realCell(ti, ix, iz) {
    const l = this.real[ti].get(ix * 65536 + iz); if (!l) return new Float32Array(0);
    const hf = this.hf, out = [];
    for (let k = 0; k < l.length; k += 5) {
      const x = l[k], z = l[k + 1];
      let y = hf.height(x, z, true);
      if (ti !== 5 && hf.lastW > 0.95) continue; // sobre la calzada o dentro del cauce
      y -= ti === 5 ? 0.5 : 0.15;
      out.push(x, y, z, l[k + 2], l[k + 3], l[k + 4]);
    }
    return new Float32Array(out);
  }

  _cell(t, ti, ix, iz) {
    if (this.real && (ti === 3 || ti === 5 || ti === 6 || ti === 8)) return this._realCell(ti, ix, iz);
    const hf = this.hf, out = [], C = t.cell;
    for (let k = 0; k < t.per; k++) {
      const h0 = hash2(ix, iz, k * 5 + ti * 101), h1 = hash2(ix, iz, k * 5 + 1 + ti * 101);
      const jit = ti === 5 ? 0.3 : 1; // las casas van una por celda, casi centradas: así no se enciman
      let x = (ix + 0.5 + (h0 - 0.5) * jit) * C, z = (iz + 0.5 + (h1 - 0.5) * jit) * C;
      if (x < 0 || z < 0 || x > this.m.core.sizeX || z > this.m.core.sizeZ) continue;
      if (this.urban && this.urban.dentro(x, z)) continue;      // la ciudad a nivel de calle trae lo suyo
      const c = this._cls(x, z);
      if (c === 8 || c === 14) continue;                        // agua y glaciar: nada
      const r = hash2(ix, iz, k * 5 + 2 + ti * 101), v = hash2(ix, iz, k * 5 + 3 + ti * 101);
      const s2 = hf.slope2(x, z);
      if (s2 < 2.5e-5) continue;                                // superficie perfectamente plana = lago
      const south = hf._s[1];                                   // > 0: ladera que mira al sur (umbría); < 0: al norte (solana)
      const alt = hf.base(x, z), steep = sm(0.12, 0.5, s2);
      let dens = 0, scale = 1, rot = v * 6.283, kind = 0;
      if (ti === 0) {         // pastos
        dens = [0.25, 0.3, 0.6, 0.9, 0, 0.04, 0.12, 0, 0, 1, 0.12, 0.2, 0.55, 0.15][c] * (1 - steep) * (1 - sm(3500, 4100, alt));
        kind = c >= 9 && c <= 12 ? 1 : 0; scale = 0.28 + v * 0.3;
      } else if (ti === 1) {  // rocas
        dens = (0.1 + 0.55 * sm(0.04, 0.35, s2) + 0.25 * sm(2300, 3300, alt)) * [1, 0.5, 0.8, 0.7, 0.05, 0.03, 1.2, 1, 0, 0.2, 0.03, 0.03, 0.1, 0.4][c];
        scale = 0.14 + v * v * v * 1.3 + (v > 0.985 ? 1.4 : 0);
        // Lecho del río: bolones redondeados, muchos y más grandes que la piedra suelta del cerro.
        const rv = this.river && this.river.near(x, z);
        if (rv && rv.d < rv.hw * 2.4 + 8) { dens = 1.5; scale = 0.22 + v * v * 1.5 + (v > 0.95 ? 1.2 : 0); kind = 1; }
      } else if (ti === 2) {  // arbustos, cojines andinos y frutales
        if (c === 11) { // frutales: marco de plantación de 7 m
          x = (ix + ((k % 2) + 0.5) / 2) * C; z = (iz + (Math.floor(k / 2) + 0.5) / 2) * C;
          if (this._cls(x, z) !== 11) continue;
          kind = 3; dens = 0.96; scale = 1.45 + v * 0.35;
        } else {
          const cover = [0.25, 0.5, 0.85, 0.3, 0, 0.05, 0.12, 0, 0, 0.3, 0, 0, 0.25, 0.3][c];
          if (alt > 2950 + h0 * 400) { kind = 2; dens = (c === 6 ? 0.22 : cover * 0.4) * (1 - sm(3900, 4350, alt)); scale = 0.5 + v * 0.9; }
          else if (alt > 1900 + h1 * 350) { kind = 1; dens = Math.max(cover, c === 6 ? 0.3 : 0) * 0.8; scale = 0.35 + v * 0.5; }
          else { dens = cover * (1 - steep * 0.6); scale = 0.45 + v * 0.75; }
        }
      } else if (ti === 3) {  // árboles de copa redonda
        const low = 1 - sm(1600, 2050, alt);
        if (c === 5 || c === 12) { // en la ciudad los árboles van en la vereda, no en la calzada
          const st = this.streets && this.streets.nearest(x, z, 20);
          if (st && st.d < st.hw + 1.6) { x += st.nx * (st.hw + 1.6 - st.d); z += st.nz * (st.hw + 1.6 - st.d); }
        }
        if (c === 1 && s2 < 0.004 && alt < 1000) { kind = 4; dens = 0.5; scale = 1.6 + v * 1.5; }                              // arboleda en el plano del valle: plantada
        else if (c === 1) { kind = south > 0.1 ? 2 : 1; dens = 0.9 * low; scale = 1.6 + v * 1.9; }                             // bosque esclerófilo
        else if (c === 2) { if (alt < 1150) { dens = 0.2; scale = 1.3 + v * 1.0; } else { kind = 1; dens = (0.1 + (south > 0.12 ? 0.22 : 0)) * low; scale = 1.4 + v * 1.4; } } // espinal abajo; esclerófilo en umbrías
        else if (c === 3 && alt < 1100) { dens = 0.06; scale = 1.3 + v * 0.9; }                                                // espinos sueltos en la pradera
        else if (c === 5) { kind = 4; dens = 0.3; scale = 1.5 + v * 1.4; }                                                     // árboles de calle
        else if (c === 12) { kind = v > 0.4 ? 4 : 1; dens = 0.55; scale = 1.7 + v * 1.6; }                                     // parques
        else if (c === 4) { kind = 4; dens = 0.015; scale = 1.8 + v; }
        dens *= (1 - steep * 0.8) * (1 - sm(2000, 2300, alt)); // sobre los 2.200 m ya no crecen árboles, ni plantados
      } else if (ti === 4) {  // quiscos: laderas de solana, bajo los 1.900 m
        dens = c === 2 || c === 3 || c === 6 || c === 1 ? sm(0.12, 0.3, -south) * 0.75 * (1 - sm(1500, 1950, alt)) : 0; scale = 0.8 + v * 1.1;
      } else if (ti === 5) {  // construcciones: solo en terreno poco inclinado; en las ciudades siguen la cuadrícula de calles
        const urban = Math.max(this._urbanAt(x, z, false), c === 5 ? 0.8 : 0), center = c === 5 ? this._urbanAt(x, z, true) : 0;
        dens = urban * 0.8 * (1 - sm(0.02, 0.07, s2)); scale = 0.8 + v * 0.35;
        rot = Math.round(hash2(ix, iz, k * 5 + 4) * 4) * 1.5708 + (urban > 0.6 ? 0.1 : v * 0.8);
        kind = center > 0.86 ? Math.floor(hash2(iz, ix, k + 9) ** 2 * 8) : 0;
        // Con calles reales cerca, la casa se pone paralela a su calle y retirada de la calzada (antejardín incluido).
        const st = this.streets && this.streets.nearest(x, z, 45);
        if (st) {
          rot = Math.atan2(-st.tz, st.tx);
          const back = st.hw + 2.7 * scale * (1 + kind * 0.05) + 2.2;
          if (st.d < back) { x += st.nx * (back - st.d); z += st.nz * (back - st.d); }
          dens *= 1.15;
        }
      } else if (ti === 6) {  // árboles altos
        if (c === 13) { kind = alt > 1400 ? 3 : 2; dens = 0.5; scale = 2.6 + v * 1.7; }                                       // plantaciones: eucalipto abajo, pino arriba
        else if (c === 4 || c === 10 || c === 11) { // álamos en hilera (cortavientos) cada ~220 m, con tramos que existen y tramos que no
          const lx = Math.round(x / 220) * 220, lz = Math.round(z / 260) * 260;
          if (Math.abs(x - lx) < C / 2 && hash2(Math.round(x / 220), Math.floor(z / 450), 77) > 0.45) { x = lx; dens = 0.95; }
          else if (Math.abs(z - lz) < C / 2 && hash2(Math.floor(x / 450), Math.round(z / 260), 78) > 0.6) { z = lz; dens = 0.95; }
          scale = 3.4 + v * 1.0;
        } else if (c === 1 && s2 < 0.004 && alt < 1000) { kind = v > 0.55 ? 2 : 0; dens = 0.07; scale = 3 + v * 1.4; }         // eucaliptos y álamos entre las arboledas del valle
        else if (c === 1 && alt > 1050 && alt < 2250 && south > 0.12) { kind = 1; dens = 0.05; scale = 1.7 + v * 1.5; }        // ciprés de la cordillera
        else if (c === 9 && alt < 2000) { dens = 0.06; scale = 2.8 + v; }                                                      // álamos y sauces junto al agua
        else if (c === 5) { kind = 2; dens = 0.004; scale = 3 + v * 1.5; }
        else if (c === 12) { kind = v > 0.5 ? 2 : 3; dens = 0.03; scale = 2.6 + v * 1.4; }
        dens *= (1 - steep * 0.7) * (1 - sm(2000, 2300, alt));
      } else {                // viñas: hileras cada 3 m
        if (c !== 10) continue;
        x = (ix + (k + 0.5) / 3) * C; z = (iz + 0.5) * C; rot = 0; dens = 1.1 / Math.max(this.amount, 0.5);
      }
      if (r > dens * this.amount) continue;
      // Nada crece en la calzada ni en las huellas de vehículos (las casas ya se retiran solas de su calle).
      if (ti !== 5 && this.streets) { const st = this.streets.nearest(x, z, 12); if (st && st.d < st.hw + (ti === 0 ? 0.4 : ti >= 3 ? 1.6 : 0.9)) continue; }
      let y = hf.height(x, z, true);
      if (hf.lastW > 0.3 && ti !== 1 && ti !== 5) continue;        // taludes y cauces tallados: tierra desnuda (las piedras sí)
      if (ti === 1) y -= scale * 0.12; else if (ti === 5) y -= 0.5; else if (ti === 7) y -= 0.1; else if (ti >= 3) y -= 0.15;
      out.push(x, y, z, rot, scale, v * 0.999 + kind);
    }
    return new Float32Array(out);
  }

  // Edificio real más cercano a (x, z), midiendo hasta su muro: { x, z, rot, L, W, floors } o null. Para apoyar carteles.
  buildingNear(x, z, max) {
    if (!this.real) return null;
    const C = this.types[5].cell, m = this.real[5], n = Math.ceil((max + 40) / C);
    let best = null, bd = max;
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) {
      const l = m.get((Math.floor(x / C) + dx) * 65536 + Math.floor(z / C) + dz); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const q = -l[k + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, rot = l[k + 2], co = Math.cos(rot), si = Math.sin(rot);
        const ox = x - l[k], oz = z - l[k + 1], lx = co * ox - si * oz, lz = si * ox + co * oz;
        const d = Math.hypot(Math.max(Math.abs(lx) - L / 2, 0), Math.max(Math.abs(lz) - W / 2, 0));
        if (d < bd) { bd = d; best = { x: l[k], z: l[k + 1], rot, L, W, floors: Math.floor(l[k + 4]) }; }
      }
    }
    return best;
  }
  setSat(sat) { this.satU.uSat.value = sat.tex; this.satU.uSatA.value = sat.A; this.satU.uSatB.value = sat.B; }

  // Colisiones contra lo que tiene cuerpo: casas (caja orientada), troncos, quiscos y rocas grandes.
  // Usa las mismas celdas ya generadas para dibujar; devuelve la posición corregida.
  collide(x, z) {
    let nx = x, nz = z;
    for (const ti of [1, 3, 4, 5, 6]) {
      const t = this.types[ti], cx = Math.floor(nx / t.cell), cz = Math.floor(nz / t.cell);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const c = t.cache.get((cx + dx) * 65536 + (cz + dz)); if (!c) continue;
        for (let i = 0; i < c.length; i += 6) {
          const ox = nx - c[i], oz = nz - c[i + 2], sc = c[i + 4];
          if (ti === 5) {
            const k = 1 + Math.floor(c[i + 5]) * 0.05, q = -sc, L = Math.floor(q / 1000) * 0.1;
            const hx = sc < 0 ? L / 2 + 0.35 : 3.5 * sc * k + 0.35, hz = sc < 0 ? (q - Math.floor(q / 1000) * 1000) * 0.05 + 0.35 : 2.7 * sc * k + 0.35;
            const co = Math.cos(c[i + 3]), si = Math.sin(c[i + 3]);
            let lx = co * ox - si * oz, lz = si * ox + co * oz;
            if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
            if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx || 1) * hx; else lz = Math.sign(lz || 1) * hz;
            nx = c[i] + co * lx + si * lz; nz = c[i + 2] - si * lx + co * lz;
          } else {
            const r = ti === 1 ? (sc > 0.75 ? sc * 0.8 : 0) : ti === 4 ? 0.2 * sc + 0.22 : 0.12 * sc + 0.28;
            const d = Math.hypot(ox, oz);
            if (r && d < r && d > 1e-4) { nx = c[i] + (ox / d) * r; nz = c[i + 2] + (oz / d) * r; }
          }
        }
      }
    }
    this._c[0] = nx; this._c[1] = nz; return this._c;
  }

  update(camera, speed) {
    const cam = camera.position;
    if (this.jobs && this.jobs.length) this._work(3);
    this.types.forEach((t, ti) => {
      const cx = Math.floor(cam.x / t.cell), cz = Math.floor(cam.z / t.cell);
      if (cx !== t.cx || cz !== t.cz) {
        // A velocidad Turbo/Híper el pasto y las rocas chicas no alcanzan a verse: no vale la pena regenerarlos.
        if (speed > 45 && ti < 2 && Math.abs(cx - t.cx) + Math.abs(cz - t.cz) < 6) { /* espera a frenar */ }
        else this._rebuild(t, ti, cx, cz);
      }
      t.uniforms.uCamRel.value.set(cam.x - t.ax, cam.y, cam.z - t.az);
      t.uniforms.uCamY.value = cam.y;
    });
  }
  _rebuild(t, ti, cx, cz) {
    t.cx = cx; t.cz = cz;
    const R = Math.ceil(t.range / t.cell), ax = (cx + 0.5) * t.cell, az = (cz + 0.5) * t.cell;
    const keep = new Map(), lods = t.lods, far2 = lods.length > 1 ? t.lod * t.lod : Infinity;
    for (const l of lods) l.n = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5)) continue;
      const key = (cx + dx) * 65536 + (cz + dz);
      let c = t.cache.get(key);
      if (!c) c = this._cell(t, ti, cx + dx, cz + dz);
      keep.set(key, c);
      for (let i = 0; i < c.length; i += 6) {
        const rx = c[i] - ax, rz = c[i + 2] - az, l = rx * rx + rz * rz > far2 ? lods[1] : lods[0], n = l.n;
        if (n >= t.max) continue;
        const pr = l.iPR.array, sv = l.iSV.array;
        pr[n * 4] = rx; pr[n * 4 + 1] = c[i + 1]; pr[n * 4 + 2] = rz; pr[n * 4 + 3] = c[i + 3];
        sv[n * 2] = c[i + 4]; sv[n * 2 + 1] = c[i + 5]; l.n++;
      }
    }
    t.cache = keep; t.ax = ax; t.az = az;
    for (const l of lods) {
      l.mesh.geometry.instanceCount = l.n; l.mesh.visible = l.n > 0;
      l.iPR.clearUpdateRanges(); l.iPR.addUpdateRange(0, l.n * 4); l.iPR.needsUpdate = true;
      l.iSV.clearUpdateRanges(); l.iSV.addUpdateRange(0, l.n * 2); l.iSV.needsUpdate = true;
      l.mesh.position.set(ax, 0, az); l.mesh.updateMatrixWorld();
    }
    t.uniforms.uAnchor.value.set(ax, az);
  }
}
