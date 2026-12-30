// Trozos GLSL compartidos. HEIGHT_GLSL es el gemelo en GPU de heightfield.js: si cambias uno, cambia el otro.
import { OCTAVES, CORE_BLEND } from './heightfield.js';
import { CARVE_FADE } from './carve.js';
import { SUELO, ZONA_GLSL, SUELO_TERRENO, DESGASTE_GLSL, MARCA, MARCA_TERRENO } from './suelo_calle.js';

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

// Profundidad logarítmica en el vértice: con near 0,3 m y far 600 km, un z-buffer lineal de 24 bits
// tiene ~500 m de error a 50 km. Como toda la geometría está teselada en proporción a la distancia,
// alcanza con hacerlo por vértice y no se pierde el early-Z.
// Con una excepción: una cara larga que pasa al lado de la cámara (el muro de una casa, una pandereta, un letrero). Ahí
// interpolar entre vértices la deja decenas de metros más atrás de donde está, o la corta: el suelo y lo del fondo se
// pintaban encima y al muro le faltaban pedazos. Esos materiales llevan PROFUNDO y calculan la profundidad en cada píxel.
export const COMMON_VERT = /* glsl */ `
uniform float uLogF;
#ifdef PROFUNDO
varying float vHondo;
vec4 logDepth(vec4 p) { vHondo = 1.0 + p.w; p.z = 0.0; return p; }
#else
vec4 logDepth(vec4 p) { p.z = (log2(max(1e-6, 1.0 + p.w)) * uLogF - 1.0) * p.w; return p; }
#endif
`;
export const PROFUNDO_FRAG = /* glsl */ `
#ifdef PROFUNDO
uniform float uLogF;
varying float vHondo;
#define HONDURA gl_FragDepth = log2(max(1e-6, vHondo)) * uLogF * 0.5;
#else
#define HONDURA
#endif`;

export const ATMOS_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunColor, uSkyZenith, uSkyHorizon, uAmbient, uFogColor;
uniform float uFogDensity, uTime, uSnowLine, uStorm, uGreen;
uniform vec3 uLeaf;
uniform sampler2D uSomb; // sombras de casas y árboles (sombras.js). r: hasta qué altura llega la sombra; g: alto de lo que hay encima
uniform vec4 uSombR;     // esquina x, z; 1 / lado; altura cero. z = 0: apagadas

// x: 1 al sol, 0 a la sombra; y: luz que se cuela entre las hojas. rel: el punto desde la cámara.
// Compara con los 9 texeles de alrededor (pesos de parábola): el borde sale suave y sin escalones.
vec2 sombraYHojas(vec3 rel) {
  if (uSombR.z == 0.0) return vec2(1.0, 0.0);
  vec3 w = cameraPosition + rel; vec2 q = (w.xz - uSombR.xy) * uSombR.z, e = abs(q - 0.5);
  float orilla = smoothstep(0.40, 0.49, max(e.x, e.y)); if (orilla >= 1.0) return vec2(1.0, 0.0);
  float y = w.y - uSombR.w + 0.05; vec2 p = q * vec2(textureSize(uSomb, 0)); ivec2 c = ivec2(floor(p)); p -= vec2(c) + 0.5;
  vec3 a = vec3(0.5 * (0.5 - p.x) * (0.5 - p.x), 0.75 - p.x * p.x, 0.5 * (0.5 + p.x) * (0.5 + p.x)), b = vec3(0.5 * (0.5 - p.y) * (0.5 - p.y), 0.75 - p.y * p.y, 0.5 * (0.5 + p.y) * (0.5 + p.y));
  vec2 s = vec2(0.0);
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { vec4 m = texelFetch(uSomb, c + ivec2(i - 1, j - 1), 0); s += a[i] * b[j] * vec2(smoothstep(-0.25, 0.15, y - m.r), m.b); }
  return vec2(mix(s.x, 1.0, orilla), s.y);
}
float sombraDe(vec3 rel) { return sombraYHojas(rel).x; } // en un muro conviene correr el punto medio metro hacia afuera
float sombraSuelo(vec3 rel) { vec2 s = sombraYHojas(rel); return s.x + (1.0 - s.x) * s.y; }
// Cuánto cielo ve el suelo: baja junto a muros y bajo las copas.
float cieloDe(vec3 rel) {
  if (uSombR.z == 0.0) return 1.0;
  vec2 q = (cameraPosition.xz + rel.xz - uSombR.xy) * uSombR.z, e = abs(q - 0.5);
  float a = textureLod(uSomb, q, 3.0).g * 0.6 + textureLod(uSomb, q, 5.0).g * 0.4;
  return 1.0 - 0.45 * (1.0 - exp(-a * 0.35)) * (1.0 - smoothstep(0.40, 0.49, max(e.x, e.y)));
}

vec3 skyColor(vec3 d) {
  float t = pow(clamp(d.y, 0.0, 1.0), 0.45);
  vec3 c = mix(uSkyHorizon, uSkyZenith, t);
  c = mix(c, uFogColor, smoothstep(0.02, -0.12, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * (0.05 * pow(s, 5.0) + 0.22 * pow(s, 60.0));
  return c;
}
// Niebla exponencial con la altura (integral analítica a lo largo del rayo): el valle de Santiago
// queda brumoso y la alta cordillera cristalina, como en la realidad. A la bruma (gris, pegada al valle) se suma el
// aire limpio, que dispersa más el azul que el rojo (Rayleigh, 5,8 / 13,5 / 33,1 por millón de metros, con 8 km de
// altura de escala): por eso la cordillera se ve azulada desde Santiago.
const float RAYLEIGH = 1.0;
vec3 airTransmit(float camY, vec3 rel, float dist) {
  const float H = 1700.0;
  float k = rel.y / H;
  float integral = exp(-camY / H) * (abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k);
  float air = exp(-(camY + 0.5 * rel.y) / 8000.0) * RAYLEIGH * mix(0.45, 1.0, smoothstep(0.07, 0.5, uSunDir.y));
  return exp(-dist * (uFogDensity * integral + air * vec3(5.8e-6, 13.5e-6, 33.1e-6)));
}
// Capa de esmog de Santiago (miradores.js): pareja bajo uSmog.y, con un borde de 120 m. x = 0: apagada (a pie, siempre).
uniform vec4 uSmog; // x: densidad por metro, y: altura del borde, z: 0..1 tono de mañana
float smogG(float y) { float u = y - uSmog.y; return u <= -60.0 ? u : u >= 60.0 ? 0.0 : u * 0.5 - u * u / 240.0 - 15.0; }
float smogPaso(float camY, float dy, float dist) { // metros del rayo que van dentro de la capa
  return abs(dy) < 1.0 ? dist * clamp((uSmog.y - camY) / 120.0 + 0.5, 0.0, 1.0) : dist * (smogG(camY + dy) - smogG(camY)) / dy;
}
vec3 smogColor(vec3 v) {
  return dot(uFogColor, vec3(0.333)) * mix(vec3(0.80, 0.83, 0.90), vec3(0.90, 0.82, 0.77), uSmog.z) + uSunColor * 0.035 * pow(max(dot(v, uSunDir), 0.0), 8.0);
}
vec3 applyFog(vec3 col, float camY, vec3 rel, float dist) {
  vec3 v = rel / dist;
  vec3 fc = uFogColor + uSunColor * 0.12 * pow(max(dot(v, uSunDir), 0.0), 8.0);
  vec3 r = mix(fc, col, airTransmit(camY, rel, dist));
  if (uSmog.x > 0.0) r = mix(smogColor(v), r, exp(-uSmog.x * smogPaso(camY, rel.y, dist)));
  return r;
}
`;

export const HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uCoreDem, uCtxDem, uCoreNrm, uCtxNrm, uNoise;
uniform vec2 uCoreSize, uCoreTex, uCtxTex;
uniform vec4 uCtxRect;
uniform float uStep;

float demFetch(sampler2D t, ivec2 p) { vec2 rg = texelFetch(t, p, 0).rg; return dot(rg, vec2(255.0, 65280.0)) * uStep; }
float demBilinear(sampler2D t, vec2 tc, vec2 size) {
  vec2 fp = clamp(tc - 0.5, vec2(0.0), size - 1.0);
  vec2 i = min(floor(fp), size - 2.0);
  vec2 w = fp - i; ivec2 p = ivec2(i);
  float a = demFetch(t, p), b = demFetch(t, p + ivec2(1, 0)), c = demFetch(t, p + ivec2(0, 1)), d = demFetch(t, p + ivec2(1, 1));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}
float coreWeight(vec2 xz) { vec2 d = min(xz, uCoreSize - xz); return smoothstep(0.0, ${f(CORE_BLEND)}, min(d.x, d.y)); }
#ifdef PONIENTE
// Capa del poniente (poniente.js): mitad de arriba altura (rg) y normal (ba); mitad de abajo suelo.
uniform sampler2D uPon;
uniform vec4 uPonRect; // x0, z0, ancho, alto en m (0 = todavía no llega)
float ponW(vec2 xz) {
  if (uPonRect.z <= 0.0 || xz.x >= 0.0) return 0.0;
  return smoothstep(0.0, ${f(CORE_BLEND)}, min(min(-xz.x, xz.x - uPonRect.x), min(xz.y - uPonRect.y, uPonRect.y + uPonRect.w - xz.y)));
}
vec4 ponFiltro(vec2 xz) { // bilineal a mano: x = altura, yz = pendiente sin desempaquetar
  vec2 size = vec2(textureSize(uPon, 0)) * vec2(1.0, 0.5);
  vec2 fp = clamp((xz - uPonRect.xy) / uPonRect.zw * size - 0.5, vec2(0.0), size - 1.0);
  vec2 i = min(floor(fp), size - 2.0), t = fp - i; ivec2 p = ivec2(i);
  vec4 a = texelFetch(uPon, p, 0), b = texelFetch(uPon, p + ivec2(1, 0), 0), c = texelFetch(uPon, p + ivec2(0, 1), 0), d = texelFetch(uPon, p + ivec2(1, 1), 0);
  vec2 k = vec2(255.0, 65280.0);
  float h = mix(mix(dot(a.rg, k), dot(b.rg, k), t.x), mix(dot(c.rg, k), dot(d.rg, k), t.x), t.y);
  return vec4(h * uStep, mix(mix(a.ba, b.ba, t.x), mix(c.ba, d.ba, t.x), t.y), 0.0);
}
vec2 ponSuelo(vec2 xz) {
  ivec2 size = textureSize(uPon, 0); size.y /= 2;
  ivec2 p = clamp(ivec2((xz - uPonRect.xy) / uPonRect.zw * vec2(size)), ivec2(0), size - 1);
  return texelFetch(uPon, p + ivec2(0, size.y), 0).rg;
}
#endif
float baseHeight(vec2 xz, float w) {
  float h = 0.0;
  if (w < 1.0) h = demBilinear(uCtxDem, (xz - uCtxRect.xy) / uCtxRect.zw * uCtxTex, uCtxTex);
  if (w > 0.0) h = mix(h, demBilinear(uCoreDem, xz / uCoreSize * uCoreTex, uCoreTex), w);
#ifdef PONIENTE
  float p = ponW(xz);
  if (p > 0.0) h = mix(h, ponFiltro(xz).x, p);
#endif
  return h;
}
vec2 unpackSlope(vec2 n) { return (n * 255.0 - 128.0) / 127.0; }
vec2 macroSlope(vec2 xz, float w) {
  vec2 n = textureLod(uCtxNrm, (xz - uCtxRect.xy) / uCtxRect.zw, 0.0).rg;
  if (w > 0.0) n = mix(n, textureLod(uCoreNrm, xz / uCoreSize, 0.0).rg, w);
#ifdef PONIENTE
  float p = ponW(xz);
  if (p > 0.0) n = mix(n, ponFiltro(xz).yz, p);
#endif
  return unpackSlope(n);
}
float roughAmp(float s2) { return 0.2 * smoothstep(0.00008, 0.0008, s2) + 0.8 * smoothstep(0.002, 0.07, s2); }
// Cada octava se apaga antes de que la malla de ese rango ya no pueda representarla.
float detailHeight(vec2 xz, float dist) {
  float d = ${f(OCTAVES[0].amp)} * textureLod(uNoise, xz / ${f(OCTAVES[0].tile)} + vec2(${OCTAVES[0].off.map(f)}), 0.0).r * (1.0 - smoothstep(600.0, 1200.0, dist));
  d += ${f(OCTAVES[1].amp)} * textureLod(uNoise, xz / ${f(OCTAVES[1].tile)} + vec2(${OCTAVES[1].off.map(f)}), 0.0).r * (1.0 - smoothstep(150.0, 300.0, dist));
  d += ${f(OCTAVES[2].amp)} * textureLod(uNoise, xz / ${f(OCTAVES[2].tile)} + vec2(${OCTAVES[2].off.map(f)}), 0.0).r * (1.0 - smoothstep(50.0, 100.0, dist));
  return d;
}
// Tallado de caminos y cauces (carve.js) en una ventana alrededor de la cámara: r = desnivel D, g = peso w,
// ba = cambio de pendiente. En el vertex shader el bilineal va a mano para calzar con la CPU.
uniform sampler2D uCarve;
uniform vec4 uCarveRect; // origen (x, z) del vértice 0, paso en m, vértices por lado
vec2 carveAt(vec2 xz) {
  vec2 fp = (xz - uCarveRect.xy) / uCarveRect.z;
  float n = uCarveRect.w - 1.0, e = min(min(fp.x, fp.y), min(n - fp.x, n - fp.y));
  if (e <= 0.0) return vec2(0.0);
  vec2 i = min(floor(fp), vec2(n - 1.0)), f = fp - i; ivec2 p = ivec2(i);
  vec2 a = texelFetch(uCarve, p, 0).rg, b = texelFetch(uCarve, p + ivec2(1, 0), 0).rg;
  vec2 c = texelFetch(uCarve, p + ivec2(0, 1), 0).rg, d = texelFetch(uCarve, p + ivec2(1, 1), 0).rg;
  vec2 r = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
#ifdef PONIENTE
  if (uPonRect.z > 0.0) r.y *= smoothstep(0.0, 300.0, xz.x);
#endif
  return vec2(r.x, r.y * smoothstep(0.0, ${f(CARVE_FADE)}, e));
}
vec4 carveShade(vec2 xz) { // filtrado por hardware: para sombrear basta
  vec2 fp = (xz - uCarveRect.xy) / uCarveRect.z;
  float n = uCarveRect.w - 1.0, e = min(min(fp.x, fp.y), min(n - fp.x, n - fp.y));
  if (e <= 0.0) return vec4(0.0);
  vec4 c = textureLod(uCarve, (fp + 0.5) / uCarveRect.w, 0.0);
#ifdef PONIENTE
  if (uPonRect.z > 0.0) c.y *= smoothstep(0.0, 300.0, xz.x);
#endif
  return vec4(c.x, c.yzw * smoothstep(0.0, ${f(CARVE_FADE)}, e));
}
`;

export const TERRAIN_VERT = /* glsl */ `
${COMMON_VERT}
${HEIGHT_GLSL}
attribute vec4 iA; // origen relativo a la cámara (x, z), tamaño del nodo, nivel de LOD
attribute vec2 iB; // origen absoluto (x, z)
uniform vec3 uCamPos;
uniform float uRange0;
varying vec3 vRel;

uniform float uCells; // celdas por lado de la malla: un solo programa para los dos niveles
void main() {
  float cell = iA.z / uCells;
  vec2 g = position.xz;
  vec2 absXZ = iB + g * cell, relXZ = iA.xy + g * cell;
  // CDLOD: cerca del borde del rango, los vértices impares se deslizan sobre sus vecinos pares,
  // así la malla calza exacta con el nivel más grueso y no hay grietas ni saltos.
  float h0 = baseHeight(absXZ, coreWeight(absXZ));
  float range = uRange0 * exp2(iA.w);
  float d0 = length(vec3(relXZ.x, h0 - uCamPos.y, relXZ.y));
  float k = clamp((d0 - range * MORPH_START) / (range * (1.0 - MORPH_START)), 0.0, 1.0);
  vec2 shift = fract(g * 0.5) * 2.0 * cell * k;
  // Solo los vértices que de verdad se deslizan (los impares, en el borde del rango: un tercio del total) leen la
  // altura por segunda vez; el resto ya la tiene. El vertex shader es lo más caro del relieve en gráficas integradas.
  float w = coreWeight(absXZ), h = h0;
  if (shift.x + shift.y > 0.0) { absXZ -= shift; relXZ -= shift; w = coreWeight(absXZ); h = baseHeight(absXZ, w); }
  vec2 s = macroSlope(absXZ, w);
  float d1 = length(vec3(relXZ.x, h - uCamPos.y, relXZ.y));
  vec2 cv = carveAt(absXZ);
  h += detailHeight(absXZ, d1) * roughAmp(dot(s, s)) * (1.0 - cv.y) + cv.y * cv.x;
  vRel = vec3(relXZ.x, h - uCamPos.y, relXZ.y);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(vRel, 1.0));
}
`;

// Cada octava se muestrea solo hasta la distancia en que su detalle todavía cabe en un píxel; más lejos el
// mipmap ya la promedió a cero y la lectura es trabajo perdido. Dentro de un `if` hay que usar textureGrad con
// las derivadas calculadas afuera: con derivadas implícitas, el compilador de Direct3D (ANGLE) aplana la rama
// y ejecuta igual las dos mitades.
const oct = (i, target, far) => {
  const T = f(OCTAVES[i].tile), k = f(OCTAVES[i].amp / OCTAVES[i].tile);
  const tap = `textureGrad(uNoise, uCamFrac[${i}] + vRel.xz / ${T}, dRx / ${T}, dRy / ${T})`;
  return far
    ? `vec4 t${i} = vec4(0.0);
  if (dist < ${f(far)}) { t${i} = ${tap} * (1.0 - smoothstep(${f(far * 0.6)}, ${f(far)}, dist)); ${target} += t${i}.yz * ${k}; }`
    : `vec4 t${i} = ${tap};
  ${target} += t${i}.yz * ${k};`;
};

// Un nivel de la imagen por streaming. La foto no se usa tal cual (viene con otra exposición y otra fecha que la
// Sentinel calibrada del repo, y pegada encima se ve lavada): se le saca el DETALLE, que es la foto dividida por
// su propio promedio de ~32 m, y ese detalle se aplica sobre el color de la imagen propia. Así los tonos, las
// estaciones y la iluminación siguen siendo los del juego, y lo que cambia es la nitidez.
const satLevel = (i) => `  if (uSatB[${i}].z > 0.5 && sat < 0.985) {
    vec2 dt = vRel.xz * uSatA[${i}].zw, q = abs(dt + uSatB[${i}].xy);
    float f = 1.0 - smoothstep(3.0, 3.8, max(q.x, q.y));
    if (f > 0.0) {
      vec3 uvw = vec3((uSatA[${i}].xy + dt) / 8.0, ${i}.0);
      vec4 s = textureGrad(uSat, uvw, dRx * uSatA[${i}].zw / 8.0, dRy * uSatA[${i}].zw / 8.0);
      float a = f * smoothstep(0.5, 0.97, s.a) * (1.0 - sat);
      if (a > 0.004) {
        vec4 l = textureLod(uSat, uvw, uSatB[${i}].z);
        vec3 hi = s.rgb / max(s.a, 0.05), lo = l.rgb / max(l.a, 0.05);
        // El detalle se toma en luminosidad (así un techo rojo cercano no tiñe la calle); el color de la foto entra en parte.
        float dl = clamp(dot(hi, vec3(0.3, 0.55, 0.15)) / max(dot(lo, vec3(0.3, 0.55, 0.15)), 0.02), 0.3, 2.6);
        satC += a * mix(hi * 0.6, alb * dl, 0.68); sat += a;
      }
    }
  }`;

// La ciudad y los cerros vistos desde un mirador (miradores.js). Sin texturas nuevas: lotes, copas, techos y galpones salen de
// un sorteo fijo por lugar, teñido con la foto. Qué techo va en qué casa es SUPUESTO. Cada escala se apaga antes de centellear.
const LEJOS_GLSL = /* glsl */ `
float lum3(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
vec3 techoLejos(float h, float barrio, float verde) { // h elige la cubierta; barrio corre las proporciones de la manzana
  float copa = 0.15 + 0.42 * verde;
  if (h < copa) return mix(vec3(0.024, 0.048, 0.017), vec3(0.060, 0.092, 0.032), fract(h * 37.0));
  h = fract((h - copa) / (1.0 - copa) + barrio * 0.35);
  if (h < 0.26) return mix(vec3(0.25, 0.085, 0.045), vec3(0.23, 0.13, 0.085), fract(h * 53.0)); // teja
  if (h < 0.52) return vec3(0.27, 0.29, 0.31) * (0.75 + 0.6 * fract(h * 41.0));                   // zinc
  if (h < 0.70) return vec3(0.185, 0.170, 0.150) * (0.8 + 0.4 * fract(h * 29.0));                 // losa
  if (h < 0.80) return vec3(0.070, 0.068, 0.070);                                                 // techo oscuro
  if (h < 0.86) return vec3(0.50, 0.50, 0.48);                                                    // blanco
  return vec3(0.105, 0.092, 0.075);                                                               // patio
}`;
const LEJOS_USO = /* glsl */ `
  float lejosW = uMirador * smoothstep(300.0, 800.0, dist);
  float fa = length(dRx), fb = length(dRy), fp = mix(min(fa, fb), max(fa, fb), 0.14); // m por píxel (algo hacia el lado corto: el suelo se ve rasante)
  float urb = lejosW * max(step(0.75, suelo.g), IS(5.0)) * (1.0 - smoothstep(0.02, 0.06, s2));
  if (urb > 0.001) {
    vec2 q = vec2(xz.x * 0.995 - xz.y * 0.1, xz.y * 0.995 + xz.x * 0.1);
    float verde = smoothstep(-0.012, 0.018, foto.g - foto.r);
    vec2 man = floor(q / vec2(118.0, 92.0)); float barrio = parcelHash(man + 91.0);
    float galpon = step(0.86, parcelHash(floor(q / vec2(236.0, 184.0)) + 13.0)) * smoothstep(0.13, 0.24, lum3(foto)); // manzanas de techos grandes y claros
    vec2 lado = mix(vec2(13.0, 11.0), vec2(38.0, 26.0), galpon);
    vec2 fila = q / lado; fila.x += 0.5 * mod(floor(fila.y), 2.0);
    vec2 c = floor(fila), f = fract(fila);
    float h = parcelHash(c + 11.0);
    vec3 lote = galpon > 0.5 ? mix(vec3(0.30, 0.31, 0.32), vec3(0.55, 0.55, 0.54), parcelHash(c + 5.0)) : techoLejos(h, barrio, verde);
    vec2 sd = vec2(uSunDir.x * 0.995 - uSunDir.z * 0.1, uSunDir.z * 0.995 + uSunDir.x * 0.1); // sombra en el borde que da la espalda al sol
    vec2 e = mix(f, 1.0 - f, step(0.0, sd));
    lote *= 1.0 - 0.55 * max(1.0 - smoothstep(0.12, 0.26, e.x), 1.0 - smoothstep(0.14, 0.30, e.y)) * min(1.0, length(sd) * 1.6) * (1.0 - smoothstep(1.2, 3.0, fp));
    // Escalas cada vez más gruesas: de cerca el lote, después medias manzanas, manzanas y barrios.
    vec3 medio = techoLejos(parcelHash(floor(q / vec2(39.0, 46.0)) + 29.0), barrio, verde);
    vec3 grueso = techoLejos(parcelHash(man + 57.0), barrio, verde);
    vec3 promedio = mix(vec3(0.165, 0.140, 0.122), vec3(0.085, 0.108, 0.058), verde * 0.75);
    vec3 m = mix(grueso, promedio, 0.45);
    m = mix(m, promedio, smoothstep(55.0, 120.0, fp));
    m = mix(mix(medio, promedio, 0.22), m, smoothstep(10.0, 24.0, fp));
    m = mix(lote, m, smoothstep(3.5, 8.0, fp));
    // Barrios: cuadras arboladas, de teja, claras o apretadas. Es lo único que queda a muchos kilómetros.
    vec2 bq = q + vec2(t0.w, t1.w) * 90.0;
    float bh = parcelHash(floor(bq / vec2(520.0, 450.0)) + 3.0), bm = parcelHash(floor(bq / vec2(190.0, 270.0)) + 43.0);
    vec3 tono = bh < 0.30 ? vec3(0.62, 0.86, 0.58) : bh < 0.45 ? vec3(1.14, 0.90, 0.80) : bh < 0.62 ? vec3(1.20, 1.21, 1.24) : bh < 0.80 ? vec3(0.76, 0.76, 0.78) : vec3(1.0);
    m *= mix(vec3(1.0), tono, smoothstep(2.0, 12.0, fp) * 0.85 + 0.15) * (1.0 + (bm - 0.5) * 0.5 * (1.0 - smoothstep(60.0, 160.0, fp)));
    m *= clamp(0.50 + 2.8 * lum3(foto), 0.70, 1.3);
    // Las calles de la trama entre manzanas (donde no llegan las de OpenStreetMap).
    vec2 ge = 0.5 - abs(fract(q / vec2(118.0, 92.0)) - 0.5);
    float calle = max(1.0 - smoothstep(0.05, 0.05 + fp / 118.0, ge.x), 1.0 - smoothstep(0.06, 0.06 + fp / 92.0, ge.y)) * (1.0 - smoothstep(12.0, 40.0, fp));
    m = mix(m, mix(vec3(0.075, 0.072, 0.070), vec3(0.040, 0.066, 0.028), step(0.62, parcelHash(floor(q / vec2(944.0, 92.0)) + 71.0))), calle * 0.7); // algunas, arboladas
    alb = mix(alb, m, urb * 0.9 * inv); // con foto aérea manda la foto: nada inventado encima
  }
  // Cerros: matorral y espinos en la umbría y las quebradas, pasto más claro en los filos.
  float silvestre = clamp(IS(0.0) + IS(1.0) + IS(2.0) + IS(3.0) + IS(6.0) * 0.4, 0.0, 1.0) * lejosW * inv * (1.0 - smoothstep(2200.0, 2800.0, y));
  if (silvestre > 0.001 && w >= 1.0 && s2 > 0.004) {
    vec2 ex = vec2(90.0, 0.0) / uCoreSize.x, ez = vec2(0.0, 90.0) / uCoreSize.y;
    float div = unpackSlope(textureLod(uCoreNrm, uvC + ex, 0.0).rg).x - unpackSlope(textureLod(uCoreNrm, uvC - ex, 0.0).rg).x
              + unpackSlope(textureLod(uCoreNrm, uvC + ez, 0.0).rg).y - unpackSlope(textureLod(uCoreNrm, uvC - ez, 0.0).rg).y; // < 0: hondonada
    float quebrada = smoothstep(0.04, 0.22, -div), filo = smoothstep(0.05, 0.25, div);
    float umbria = smoothstep(0.02, 0.35, nxz.y); // +z es el sur
    float zona_ = clamp(umbria * 0.85 + quebrada, 0.0, 1.0) * smoothstep(0.004, 0.03, s2);
    float mata = mix(smoothstep(0.62 - 0.45 * zona_, 0.72 - 0.45 * zona_, parcelHash(floor(xz / 9.0))), zona_ * 0.7, smoothstep(3.0, 9.0, fp));
    mata *= smoothstep(-0.55, 0.15, t1.w + t2.w * 0.5 + quebrada);
    alb = mix(alb, mix(vec3(0.030, 0.048, 0.020), vec3(0.062, 0.078, 0.030), uGreen), silvestre * mata * 0.8 * (1.0 - smoothstep(0.3, 0.6, s2)));
    alb *= 1.0 + silvestre * (0.16 * filo - 0.22 * quebrada - 0.10 * umbria);
  }
`;

export const TERRAIN_FRAG = /* glsl */ `
${ATMOS_GLSL}
${HEIGHT_GLSL}
varying vec3 vRel;
uniform vec3 uCamPos, uCapSun, uCatPos;
uniform float uCatR;      // tamaño del animal: escala su sombra de contacto
uniform float uMirador;   // 0 a pie, 1 mirando desde un cerro o en vuelo (miradores.js)
uniform sampler2D uCoreAlb, uCtxAlb, uOv0, uOv1, uOv2, uOv3;
uniform vec2 uCamFrac[${OCTAVES.length}];
uniform vec2 uWaterFrac;
uniform vec2 uLimo; // 0..1 según la época: limo de deshielo del Maipo y crecida del Mapocho (env.js)
uniform vec3 uOv[5];   // xy: cámara − centro de la cascada, z: tamaño. La 4 es la de la calle, a 6 cm: va en la mitad derecha de uOv0
uniform vec4 uShow;    // x: caminos y senderos, y: límite internacional
uniform sampler2D uShadow; // sombras arrojadas por el relieve (se recalculan en CPU cuando cambia el sol)
uniform float uStreets;     // 1 si están cargadas las calles menores de OSM
uniform sampler2D uLand;   // cobertura de suelo real: una clase por texel (ver tools/build_landcover.mjs)
uniform sampler2D uZoneImg; // imagen a 8 m/px de las 4×4 zonas que rodean al jugador, en anillo (ver zones.js)
uniform vec2 uZoneSlot[16]; // qué zona (i, j) tiene cada casilla del anillo
uniform float uZoneSize;    // m por zona (0 = sin zonas)
uniform vec4 uRuralBox[4];  // xz min/max de suelo rural (tinte seco)
uniform float uRuralN;
uniform highp sampler2DArray uSat; // imagen de alta resolución por streaming: una capa por nivel, de la más fina a la más gruesa (ver sat.js)
uniform vec4 uSatA[3];      // xy: cámara en teselas (mod 8); zw: teselas por metro
uniform vec3 uSatB[3];      // xy: cámara − centro del anillo (teselas); z: 0 si está apagado; si no, el mipmap que promedia ~32 m
#define IS(k) (1.0 - step(0.5, abs(cls - k)))
// Hash entero por parcela (estable entre GPUs, a diferencia de fract(sin())).
float parcelHash(vec2 c) {
  uvec2 q = uvec2(ivec2(c));
  uint h = (q.x * 374761393u) ^ (q.y * 668265263u);
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float((h ^ (h >> 16u)) & 0xffffu) / 65536.0;
}
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${SUELO ? ZONA_GLSL : ''}
${LEJOS_GLSL}
float ovCover, ovNear; // cuánto cubren las cascadas vectoriales este punto (1 cerca de la cámara, 0 más allá de ~26 km) y cuánto la más fina
vec4 overlay(vec2 rel, vec2 dx, vec2 dy) {
  vec2 uv0 = (uOv[0].xy + rel) / uOv[0].z + 0.5, uv1 = (uOv[1].xy + rel) / uOv[1].z + 0.5, uv2 = (uOv[2].xy + rel) / uOv[2].z + 0.5, uv3 = (uOv[3].xy + rel) / uOv[3].z + 0.5;
  vec2 e0 = abs(uv0 - 0.5) * 2.0, e1 = abs(uv1 - 0.5) * 2.0, e2 = abs(uv2 - 0.5) * 2.0, e3 = abs(uv3 - 0.5) * 2.0;
  float w0 = 1.0 - smoothstep(0.8, 0.96, max(e0.x, e0.y)), w1 = 1.0 - smoothstep(0.8, 0.96, max(e1.x, e1.y)), w2 = 1.0 - smoothstep(0.8, 0.96, max(e2.x, e2.y)), w3 = 1.0 - smoothstep(0.8, 0.96, max(e3.x, e3.y));
  ovCover = max(max(w3, w2), max(w1, w0)); ovNear = w0;
  // Una cascada más gruesa solo se lee si la más fina no cubre del todo el punto: casi siempre es 1 lectura (o ninguna, lejos).
  vec4 o = vec4(0.0);
  const vec2 mitad = vec2(0.5, 1.0);
  vec2 uvc = (uOv[4].xy + rel) / uOv[4].z + 0.5, ec = abs(uvc - 0.5); float wc = 1.0 - smoothstep(0.33, 0.47, max(ec.x, ec.y));
  if (wc < 1.0) { // donde la capa de la calle cubre del todo, reemplaza a las cascadas: no se leen
  if (w0 < 1.0) {
    if (w1 < 1.0) {
      if (w2 < 1.0 && w3 > 0.0) o = textureGrad(uOv3, uv3, dx / uOv[3].z, dy / uOv[3].z) * w3;
      if (w2 > 0.0) o = mix(o, textureGrad(uOv2, uv2, dx / uOv[2].z, dy / uOv[2].z), w2);
    }
    if (w1 > 0.0) o = mix(o, textureGrad(uOv1, uv1, dx / uOv[1].z, dy / uOv[1].z), w1);
  }
  if (w0 > 0.0) o = mix(o, textureGrad(uOv0, uv0 * mitad, dx / uOv[0].z * mitad, dy / uOv[0].z * mitad), w0);
  }
  if (wc > 0.0) o = mix(o, textureGrad(uOv0, uvc * mitad + vec2(0.5, 0.0), dx / uOv[4].z * mitad, dy / uOv[4].z * mitad), wc);
  return o;
}

void main() {
  float dist = length(vRel);
  vec3 V = vRel / dist;
  vec2 xz = uCamPos.xz + vRel.xz;
  float y = uCamPos.y + vRel.y;
  float w = coreWeight(xz);
  vec2 uvC = xz / uCoreSize, uvX = (xz - uCtxRect.xy) / uCtxRect.zw;
  // Derivadas de pantalla, una sola vez: de aquí salen todos los gradientes de textura y los anchos de línea.
  vec2 dRx = dFdx(vRel.xz), dRy = dFdy(vRel.xz);
  float dyx = dFdx(vRel.y), dyy = dFdy(vRel.y);
  // Imagen de detalle de las zonas cercanas: reemplaza a la del core (34 m/px) hasta ~5 km, donde el anillo se acaba.
  float zona = 0.0;
  bool conZona = w >= 1.0;
#ifdef PONIENTE
  // Las fotos por zona siguen a los dos lados de x = 0, sin la franja borrosa del relieve lejano.
  conZona = conZona || (xz.x < ${f(CORE_BLEND)} && uPonRect.z > 0.0 && xz.y > uPonRect.y && xz.y < uPonRect.y + uPonRect.w);
#endif
  if (uZoneSize > 0.0 && conZona) {
    float zf = 1.0 - smoothstep(4000.0, 5600.0, length(vRel.xz));
    vec2 zc = floor(xz / uZoneSize), sl = mod(zc, 4.0);
    if (zf > 0.0 && all(equal(uZoneSlot[int(sl.y * 4.0 + sl.x)], zc))) zona = zf;
  }
  vec3 alb = vec3(0.0); vec2 nrg;
  if (w >= 1.0) { // dentro del área jugable (casi todo lo que se ve): no hace falta leer las texturas de contexto
    // Donde la zona cubre del todo, la imagen del core se reemplaza entera: no se lee.
    if (zona < 1.0) alb = textureGrad(uCoreAlb, uvC, dRx / uCoreSize, dRy / uCoreSize).rgb;
    nrg = textureGrad(uCoreNrm, uvC, dRx / uCoreSize, dRy / uCoreSize).rg;
  } else {
    alb = textureGrad(uCtxAlb, uvX, dRx / uCtxRect.zw, dRy / uCtxRect.zw).rgb; nrg = textureGrad(uCtxNrm, uvX, dRx / uCtxRect.zw, dRy / uCtxRect.zw).rg;
    if (w > 0.0) { alb = mix(alb, textureGrad(uCoreAlb, uvC, dRx / uCoreSize, dRy / uCoreSize).rgb, w); nrg = mix(nrg, textureGrad(uCoreNrm, uvC, dRx / uCoreSize, dRy / uCoreSize).rg, w); }
  }
#ifdef PONIENTE
  float pw = ponW(xz);
  if (pw > 0.0) nrg = mix(nrg, ponFiltro(xz).yz, pw);
#endif
  if (zona > 0.0) {
    float R = uZoneSize * 4.0;
    alb = mix(alb, textureGrad(uZoneImg, xz / R, dRx / R, dRy / R).rgb, zona);
  }
  // Imagen de alta resolución: primero el nivel grueso (~8 km) y encima el fino (~2 km). Cada uno se mezcla según
  // el alfa de su textura (0 donde la tesela todavía no llega) y se desvanece hacia el borde de su anillo.
  // Se recorre del nivel más fino al más grueso y se deja de leer en cuanto uno ya cubre el píxel: casi siempre
  // son dos lecturas de textura, no seis.
  float sat = 0.0;
  vec3 satC = vec3(0.0);
  ${[0, 1, 2].map(satLevel).join('\n')}
  if (sat > 0.0) alb = mix(alb, satC / sat, sat);
  vec3 foto = alb; // el color de la imagen tal como viene: miradores lo usa para saber qué hay ahí
  float inv = 1.0 - sat; // donde hay foto real, lo inventado (cultivos sorteados, parches de suelo) se retira
  vec2 nxz = unpackSlope(nrg);
  float s2 = dot(nxz, nxz);
  float ny = sqrt(max(1.0 - s2, 0.02));
  vec3 N0 = vec3(nxz.x, ny, nxz.y);
  // Relieve tallado: pendiente corregida (plataforma plana, taludes) y, con ella, la inclinación que usa el resto.
  vec4 cv = carveShade(xz);
  vec2 gm = -nxz / ny + cv.zw;
  if (cv.y > 0.0) { float gg = dot(gm, gm); s2 = gg / (1.0 + gg); }

  // La imagen satelital trae el sombreado de las ~10:30 solar; se atenúa con la normal del DEM
  // para poder reiluminar con otra hora del día.
  float bake = 0.5 + 0.7 * max(dot(N0, uCapSun), 0.0);
  alb /= mix(1.0, clamp(bake, 0.6, 1.2), 0.6);
  // Las sombras arrojadas de la imagen no se pueden quitar con la normal: al menos se levantan los negros.
  alb *= 1.0 + 0.9 * (1.0 - smoothstep(0.0, 0.11, dot(alb, vec3(0.333))));

  float amp = roughAmp(s2);
  float near = 1.0 - smoothstep(250.0, 2500.0, dist);
  float close = 1.0 - smoothstep(6.0, 70.0, dist);
  vec2 gradD = vec2(0.0), gradM = vec2(0.0); // relieve desplazado en geometría / microrrelieve solo de sombreado
  ${oct(0, 'gradD')}
  ${oct(1, 'gradD')}
  ${oct(2, 'gradD', 2500)}
  ${oct(3, 'gradM', 600)}
  ${oct(4, 'gradM', 160)}
  ${oct(5, 'gradM', 45)}
  float cvar = t0.w * 0.30 + t1.w * 0.35 + t2.w * 0.30 + t3.w * 0.30;
  float cav = t2.x + t3.x * 0.7 + t4.x * 0.5;

  vec4 ov = overlay(vRel.xz, dRx, dRy);
  // --- Cobertura de suelo real (ESA WorldCover + OSM). El uv se desordena con ruido para que los bordes
  // entre clases sigan formas naturales y no los escalones del raster.
  // g: suelo de manzana (data.js). La cobertura llega hasta el borde del núcleo, pero antes no se leía en la franja donde este se
  // funde con el contexto (w < 1: todo el poniente de Pudahuel y Maipú), y ahí el barrio salía de arena clara. En esa franja se lee
  // solo el suelo de manzana; el resto de las clases (r) sigue como estaba.
  vec2 suelo = w > 0.0 ? textureLod(uLand, uvC + vec2(t0.w, t1.w) * 0.8 / uCoreTex, 0.0).rg : vec2(0.0);
  float planta = max(step(0.5, suelo.r * 255.0) * step(suelo.r * 255.0, 3.5), step(0.88, suelo.g) * step(suelo.g, 0.92)); // vegetación según el satélite, o villa de bloques (data.js, 230)
  if (w <= 0.999) suelo.r = 0.0;
#ifdef PONIENTE
  if (pw > 0.5) { suelo = ponSuelo(xz + vec2(t0.w, t1.w) * 27.0); planta = step(0.5, suelo.r * 255.0) * step(suelo.r * 255.0, 3.5); }
#endif
  float cls = floor(suelo.r * 255.0 + 0.5);
  // Viñas, frutales, parques, plantaciones y glaciares vienen de sus polígonos OSM; el resto, de WorldCover.
  // Lo único sorteado es qué se siembra en cada parcela de campo abierto (WorldCover dice "cultivo", no cuál).
  float ph = parcelHash(floor(xz / vec2(150.0, 205.0)));
  vec3 foliage = mix(mix(vec3(0.15, 0.12, 0.085), vec3(0.07, 0.15, 0.035), uLeaf.x), vec3(0.30, 0.19, 0.04), uLeaf.y * 0.85);
  // Ciudad: desde un cerro debe leerse como trama de calles y manzanas, no como mancha gris.
  float urbanish = IS(5.0) * (1.0 - smoothstep(0.004, 0.02, s2));
  if (urbanish > 0.0) { // casi ningún píxel es ciudad o cultivo: cada bloque de cobertura corre solo para su clase
  vec2 gcell = xz / vec2(118.0, 124.0), gfw = (abs(dRx) + abs(dRy)) / vec2(118.0, 124.0);
  vec2 gedge = 0.5 - abs(fract(gcell) - 0.5);
  // Donde hay calles reales cargadas (cerca), la trama inventada se apaga; más lejos sigue dando textura de ciudad.
  float gfade = (1.0 - smoothstep(0.15, 0.55, max(gfw.x, gfw.y))) * urbanish * (1.0 - ovCover * uStreets) * inv;
  float street = max(1.0 - smoothstep(0.045, 0.045 + gfw.x * 1.5, gedge.x), 1.0 - smoothstep(0.045, 0.045 + gfw.y * 1.5, gedge.y));
  alb *= 1.0 + (hash21(floor(gcell)) - 0.5) * 0.42 * gfade;
  alb = mix(alb, alb * 0.5, street * gfade * 0.75);
  }
  // Campos: parcelas de bordes algo chuecos, cada una con su cultivo, y surcos que se ven de cerca.
  if ((cls > 3.5 && cls < 4.5) || (cls > 9.5 && cls < 11.5)) {
  float xfw = abs(dRx.x) + abs(dRy.x) + abs(dRx.y) + abs(dRy.y);
  vec2 pedge = 0.5 - abs(fract(xz / vec2(150.0, 205.0)) - 0.5);
  float lane = (1.0 - smoothstep(0.012, 0.02, min(pedge.x, pedge.y))) * (1.0 - smoothstep(1.0, 6.0, xfw)); // camino de tierra entre parcelas
  vec3 cropCol = ph < 0.3 ? vec3(0.085, 0.15, 0.045) : ph < 0.55 ? vec3(0.15, 0.18, 0.06) : ph < 0.78 ? vec3(0.21, 0.175, 0.10) : vec3(0.11, 0.18, 0.06);
  cropCol = mix(cropCol, vec3(0.19, 0.155, 0.10), (1.0 - uLeaf.x) * 0.45 * step(0.3, ph));  // en invierno, más barbecho
  float furrow = 1.0 + 0.16 * sin((ph > 0.5 ? xz.x : xz.y) * 1.05) * (1.0 - smoothstep(0.5, 2.5, xfw));
  alb = mix(alb, cropCol * furrow * (0.85 + cvar * 0.35), IS(4.0) * 0.72 * inv);
  float farm = (IS(4.0) + IS(10.0) + IS(11.0)) * inv;
  // Viñas: hileras cada 3 m (calzan con las parras instanciadas). Frutales: marco de 7 m.
  float vrow = mix(0.55, smoothstep(-0.25, 0.5, cos((xz.x - 1.5) * 2.0944)), 1.0 - smoothstep(0.4, 1.6, xfw));
  alb = mix(alb, mix(vec3(0.20, 0.165, 0.11), foliage, vrow) * (0.85 + cvar * 0.3), IS(10.0) * 0.85 * inv);
  float odot = mix(0.5, 1.0 - smoothstep(0.22, 0.4, length(fract(xz / 7.0) - 0.5)), 1.0 - smoothstep(0.8, 3.0, xfw));
  alb = mix(alb, mix(vec3(0.19, 0.16, 0.105), foliage * 0.9, odot) * (0.85 + cvar * 0.3), IS(11.0) * 0.8 * inv);
  alb = mix(alb, vec3(0.20, 0.17, 0.12) * (0.9 + cvar * 0.3), lane * farm * 0.8);
  }
  // Parques (pasto regado), vegas y humedales (el verde intenso de la alta cordillera).
  // El pasto regado solo existe en lo plano: un parque en ladera (San Cristóbal, Mahuida) es cerro seco con árboles.
  alb = mix(alb, vec3(0.075, 0.125, 0.045) * (0.85 + cvar * 0.4), (IS(12.0) * 0.5 * (1.0 - smoothstep(0.003, 0.02, s2)) + IS(9.0) * 0.72) * (1.0 - 0.85 * sat));
  // Bosque y plantaciones: más allá del alcance de los árboles instanciados, el dosel sigue leyéndose como bosque.
  float canopy = (IS(1.0) + IS(13.0)) * smoothstep(150.0, 520.0, dist) * (1.0 - smoothstep(1900.0, 2300.0, y));
  alb = mix(alb, vec3(0.04, 0.068, 0.028) * (0.65 + 0.7 * smoothstep(-0.35, 0.4, t2.w + t3.w * 0.7)), canopy * 0.55);
  // Glaciares: hielo azulado con grietas y franjas de detritos; se distingue de la nieve de temporada.
  float glacier = clamp(IS(14.0) + IS(7.0) * 0.6, 0.0, 1.0), ice = glacier; // la clase "nieve y hielo" permanente de WorldCover es, en la práctica, glaciar
  if (ice > 0.0) {
  float crev = (1.0 - smoothstep(0.015, 0.06, abs(t1.x + t2.x * 0.5))) * glacier * (1.0 - smoothstep(600.0, 4000.0, dist));
  vec3 iceCol = mix(vec3(0.42, 0.56, 0.66), vec3(0.74, 0.81, 0.86), smoothstep(-0.4, 0.5, t0.w + t2.w * 0.6));
  iceCol = mix(iceCol, alb * 0.75 + 0.03, smoothstep(0.25, 0.7, t1.w) * 0.4) * (1.0 - 0.55 * crev);
  alb = mix(alb, iceCol, ice * 0.8);
  }
  // Estaciones: la imagen satelital es de verano (cerros secos). Con las lluvias de invierno la vegetación
  // silvestre del valle y la precordillera reverdece, y vuelve a amarillear hacia el verano.
  float lowland = 1.0 - smoothstep(1500.0, 2700.0, y);
  float wild = clamp(IS(0.0) + IS(1.0) + IS(2.0) + IS(3.0) + IS(6.0) * 0.4, 0.0, 1.0);
  alb = mix(alb, vec3(alb.g * 0.60, alb.g * 0.98 + 0.012, alb.b * 0.5), uGreen * lowland * wild * 0.55 * (1.0 - smoothstep(0.25, 0.6, s2)));

  // De cerca la imagen satelital (34 m/px) es solo un color medio: se le superpone un suelo procedural
  // de parches de tierra y pasto seco, grano fino y piedrecillas claras.
  float steep = smoothstep(0.10, 0.42, s2);
  float patchy = smoothstep(-0.3, 0.3, t1.w + t2.w * 0.6 + t3.x * 0.3);
  vec3 soil = alb * vec3(0.76, 0.70, 0.64), dry = alb * vec3(1.10, 1.06, 0.95) + 0.008;
  alb = mix(alb, mix(soil, dry, patchy), near * 0.8 * (1.0 - steep * 0.6) * (1.0 - 0.8 * sat));
  // Baños Morales: solo el césped de la textura se acerca al café de la ladera, a lo más a media mezcla.
  float rural = 0.0;
  for (int i = 0; i < 4; i++) if (float(i) < uRuralN) {
    vec4 b = uRuralBox[i];
    float e = 40.0;
    float fx = smoothstep(b.x - e, b.x + e, xz.x) * (1.0 - smoothstep(b.z - e, b.z + e, xz.x));
    float fz = smoothstep(b.y - e, b.y + e, xz.y) * (1.0 - smoothstep(b.w - e, b.w + e, xz.y));
    rural = max(rural, fx * fz);
  }
  if (rural > 0.0) {
    float verde = clamp((alb.g - alb.r) * 8.0, 0.0, 1.0);
    alb = mix(alb, alb * vec3(0.95, 0.82, 0.64), rural * verde * 0.45);
  }
  // Estratos en las laderas empinadas (las capas sedimentarias plegadas son la firma del Cajón del Maipo).
  float strata = 0.0;
  if (steep > 0.02) { strata = textureGrad(uNoise, vec2(y / 11.0 + cvar * 0.4, y / 190.0 + xz.x / 5000.0), vec2(dyx / 11.0, dyx / 190.0), vec2(dyy / 11.0, dyy / 190.0)).w; }
  float detail = 1.0 + (cvar * 0.42 + cav * 0.2 * max(amp, 0.4) + strata * 0.3 * steep) * mix(0.3, 1.0, near);
  detail += (t4.w * 0.30 + t5.w * 0.34) * close;
  alb *= max(detail, 0.3);
  float pebble = smoothstep(0.42, 0.7, t5.x * 0.6 + t4.x * 0.55) * close * (0.35 + 0.65 * max(amp, steep));
  alb = mix(alb, alb * 1.5 + vec3(0.035, 0.033, 0.03), pebble * 0.7);

  // Taludes de corte y relleno: tierra y roca desnudas (en el Cajón se ve el estrato cortado).
  float cut = smoothstep(0.03, 0.3, cv.y) * (1.0 - smoothstep(0.85, 1.0, cv.y)) * smoothstep(0.05, 0.3, s2);
  alb = mix(alb, vec3(0.20, 0.175, 0.14) * (0.8 + cvar * 0.45 + strata * 0.35), cut * 0.7);
  // Dentro de las manzanas de Santiago no hay tierra de cerro: patios de cemento o baldosa, pasto y algo de tierra de
  // jardín, por retazos del tamaño de un lote. La mezcla por sector es supuesta: más verde en Providencia y Ñuñoa, más
  // cemento hacia Puente Alto. De lejos pesa menos, para que la foto del suelo siga dando la trama de la ciudad.
  // Junto al camino a San José, donde las fotos muestran plantas (borde.js): pasto con manchas de tierra, no la tierra clara de la imagen de verano.
  float vera = step(0.3, suelo.g) * step(suelo.g, 0.7) * (1.0 - smoothstep(400.0, 1600.0, dist));
  if (vera > 0.0) {
    float mancha = smoothstep(-0.35, 0.25, t2.w + t3.w * 0.7 + t1.w * 0.3);
    vec3 hierba = mix(vec3(0.105, 0.088, 0.060), mix(vec3(0.052, 0.076, 0.030), vec3(0.088, 0.104, 0.044), smoothstep(-0.3, 0.4, t3.w + t4.w * 0.4)), 0.25 + 0.75 * mancha);
    alb = mix(alb, hierba * (1.0 + cvar * 0.2 + (t4.w * 0.22 + t5.w * 0.26) * close), vera * 0.88 * (1.0 - 0.6 * smoothstep(0.25, 0.6, s2)));
  }
  // A medio construir (data.js, 185): lo plano sin pasto es tierra gris café, como en las fotos, no la arena clara de la imagen.
  // La foto aérea manda de lejos; a pie, a menos de 160 m, sus 60 cm por píxel son una mancha (muchas veces arena) y manda el patio.
  float satP = sat * smoothstep(40.0, 160.0, dist);
  float gCod = 0.0; // qué pinta este píxel: 2 cemento, 3 baldosa, 4 tierra de patio, 5 pasto de patio (lo lee la medición)
  float orilla_ = step(0.71, suelo.g) * step(suelo.g, 0.74) * (1.0 - smoothstep(0.025, 0.06, s2)) * (1.0 - smoothstep(400.0, 1600.0, dist));
  if (orilla_ > 0.0) {
    vec3 tierra = vec3(0.112, 0.101, 0.077) * (1.0 + cvar * 0.3 + (t4.w * 0.2 + t5.w * 0.22) * close);
    alb = mix(alb, tierra, orilla_ * 0.8 * (1.0 - clamp((alb.g - alb.r) * 8.0, 0.0, 1.0)) * (1.0 - 0.75 * satP));
  }
  // La pendiente sale de un relieve que en la ciudad incluye techos y galpones: con el umbral de antes (5 a 8 grados) quedaban
  // manchas de arena junto a ellos. Hasta unos 9 grados es patio entero, y desde los 14 ya no.
  float patio = step(0.75, suelo.g) * (1.0 - smoothstep(0.025, 0.06, s2));
  if (patio > 0.0) {
    vec2 lc = floor(vec2(xz.x * 0.995 - xz.y * 0.1, xz.y * 0.995 + xz.x * 0.1) / vec2(9.0, 13.0));
    float h = parcelHash(lc), verde = mix(mix(0.46, 0.32, smoothstep(47000.0, 50000.0, xz.y)), 0.20, smoothstep(56000.0, 59000.0, xz.y));
    verde = mix(0.07, verde, smoothstep(1500.0, 3000.0, length(xz - vec2(13900.0, 43300.0)))); // el centro y sus bordes son casi puro patio de cemento
    vec3 pasto = vec3(0.056, 0.076, 0.034), cemento = vec3(0.165, 0.160, 0.150);
    if (xz.x > 9300.0 && xz.x < 13300.0 && xz.y > 48700.0 && xz.y < 52300.0) { verde = 0.12; h = h < 0.6 ? 0.26 + 0.079 * h / 0.6 : h; } // sector de la historia: bermas y patios son de tierra en tres de cada cinco, según fotos
    // A la altura de la calle las fotos casi no muestran pasto junto a la calzada: de cerca queda la mitad de los lotes de pasto
    // y el resto es cemento. Desde un cerro, la mezcla de siempre. Donde el satélite ve árboles o pasto (entre los bloques de una
    // villa, en los bandejones) el pasto se queda.
    float cesped = verde * mix(mix(0.5, 1.0, planta), 1.0, smoothstep(150.0, 500.0, dist));
    vec3 lote = h < cesped ? pasto : h < verde ? cemento : h < verde + 0.13 ? vec3(0.140, 0.122, 0.106) : h < verde + 0.21 ? vec3(0.098, 0.088, 0.067) : cemento;
    if (patio * (1.0 - 0.75 * satP) > 0.5) gCod = h < cesped ? 5.0 : h < verde ? 2.0 : h < verde + 0.13 ? 3.0 : h < verde + 0.21 ? 4.0 : 2.0;
    lote *= 0.90 + 0.20 * parcelHash(lc + 517.0);
    if (h >= cesped && (h < verde || h >= verde + 0.21 || h < verde + 0.13)) { // juntas de baldosa (40 cm) o paños de cemento (1,5 m); de lejos se apagan
      float paso = h >= verde && h < verde + 0.13 ? 0.4 : 1.5; vec2 jq = abs(fract(xz / paso) - 0.5);
      lote *= 1.0 - 0.22 * smoothstep(0.5 - 0.035 / paso, 0.5, max(jq.x, jq.y)) * (1.0 - smoothstep(0.03, 0.12, length(dRx) + length(dRy)));
    } else lote *= 1.0 + t4.w * 0.28 * near; // pasto y tierra, moteados
    lote *= 1.0 - 0.2 * smoothstep(0.1, 0.4, t2.w * 0.7 + t3.w * 0.5) * near * step(cesped, h); // parches y polvo: sin esto queda una losa blanca pareja
    lote = mix(lote, mix(cemento, pasto, cesped), max(smoothstep(0.7, 4.0, length(dRx) + length(dRy)), 0.85 * smoothstep(25.0, 110.0, dist))); // lejos, el promedio: sin centelleo ni damero
    lote *= 1.0 + cvar * 0.16 + (t4.w * 0.12 + t5.w * 0.14) * close;
    patio *= 1.0 - 0.65 * smoothstep(250.0, 1500.0, dist);
    alb = mix(alb, lote, patio * (1.0 - 0.75 * satP));
  }
  if (uMirador > 0.0) { ${LEJOS_USO} }
  // San Cristóbal: manto de matorral y copas en el suelo (de media distancia y de lejos). No se cubre con más árboles.
  // Ausente en cumbre, roca, caminos, funicular (vía en overlay) y construcciones; de cerca se desvanece.
  {
    float cerro = 1.0 - smoothstep(1050.0, 1780.0, length(xz - vec2(15450.0, 41630.0)));
    if (cerro > 0.0) {
      float via = min(1.0, ov.r * 1.75 + ov.g * 1.7);
      float agua = clamp((ov.b - 0.35) * 2.5, 0.0, 1.0);
      float libre = (1.0 - via) * (1.0 - patio) * (1.0 - agua) * (1.0 - smoothstep(0.15, 0.55, cv.y));
      float ladera = smoothstep(595.0, 650.0, y) * (1.0 - smoothstep(822.0, 858.0, y));
      float sur = mix(0.62, 1.0, smoothstep(-80.0, 180.0, xz.y - 41630.0));
      float noRoca = 1.0 - smoothstep(0.14, 0.36, s2) * smoothstep(750.0, 825.0, y);
      float grano = 0.48 + 0.52 * smoothstep(-0.4, 0.45, t0.w * 0.45 + t1.w * 0.4 + t2.w * 0.5);
      float sombra = 0.64 + 0.36 * smoothstep(-0.45, 0.28, t1.x + t2.x * 0.55);
      float parche = smoothstep(-0.05, 0.42, 0.55 + t0.w * 0.32 + t1.w * 0.38 + t2.w * 0.3 + 0.12 * sin(xz.x * 0.028) * sin(xz.y * 0.025));
      float lejos = smoothstep(45.0, 190.0, dist);
      vec3 mantoCol = mix(vec3(0.020, 0.038, 0.013), vec3(0.046, 0.068, 0.022), grano) * sombra;
      float manto = cerro * ladera * libre * noRoca * lejos * sur;
      alb = mix(alb, mantoCol, manto * mix(0.78, 0.94, parche));
      vec3 seco = mix(alb * vec3(1.12, 1.03, 0.78), vec3(0.29, 0.265, 0.205), 0.26);
      alb = mix(alb, seco, cerro * (1.0 - manto) * libre * 0.58);
      float aflor = cerro * libre * smoothstep(755.0, 808.0, y) * (1.0 - smoothstep(862.0, 882.0, y));
      aflor *= mix(smoothstep(0.05, 0.24, s2), 1.0, 0.45) * smoothstep(0.12, 0.55, t1.w * 0.55 + t2.w * 0.5);
      alb = mix(alb, vec3(0.38, 0.35, 0.30) * (0.86 + 0.22 * cvar), aflor * 0.88);
      float orilla = smoothstep(0.02, 0.18, ov.g) * (1.0 - smoothstep(0.45, 0.75, ov.g));
      alb = mix(alb, vec3(0.040, 0.058, 0.020) * (0.75 + 0.4 * grano), cerro * (1.0 - lejos) * orilla * libre * 0.62);
    }
  }
  // Caminos (ver overlay.js): en rojo, la calzada (hasta 0,8) y su eje pintado (sobre 0,8); en verde, huellas de tierra y bermas (hasta 0,6) y la línea de borde.
  float road = min(1.0, ov.r * 1.75) * uShow.x, trail = min(1.0, ov.g * 1.7) * uShow.x, border = clamp((ov.a - 0.45) / 0.55, 0.0, 1.0) * uShow.y;
  ${SUELO ? SUELO_TERRENO : ''}
  float pista = smoothstep(0.08, 0.36, ov.a) * (1.0 - smoothstep(0.5, 0.6, ov.a)); // pista de esquí pisada (ver overlay.js); solo se nota con nieve
  // Agua (ver overlay.js): lecho de piedras del río, agua de río y lago.
  // Los ríos anchos (Maipo, Colorado) vienen en OSM como polígonos de agua: overlay.js los escribe con 0,75, no con 1.
  float water = clamp((ov.b - 0.35) * 2.5, 0.0, 1.0), lake = smoothstep(0.8, 0.95, ov.b);
  // Lecho: bolones y ripio gris, de borde irregular. Donde hay foto real el lecho verdadero ya viene en ella y esto solo lo refuerza.
  float bed = smoothstep(0.3, 0.62, clamp(ov.b / 0.35, 0.0, 1.0) + (t1.w * 0.5 + t2.w * 0.35) * 0.45) * (1.0 - water) * (1.0 - road);
  vec3 gravel = mix(vec3(0.20, 0.19, 0.175), vec3(0.33, 0.32, 0.30), smoothstep(-0.35, 0.4, t3.w + t4.w * 0.6)) * (0.8 + 0.45 * cvar);
  gravel = mix(gravel, gravel * 1.5 + 0.03, smoothstep(0.34, 0.6, t5.x * 0.6 + t4.x * 0.55) * close); // bolones claros, de cerca
  vec3 albW = alb; // el color del agua sale de la imagen, no del ripio
  alb = mix(alb, gravel, bed * (1.0 - 0.6 * sat));
  float flat_ = max(max(max(road, trail * 0.6), water), patio * 0.8);
  alb = mix(alb, (alb * 0.9 + vec3(0.075, 0.062, 0.045)) * (1.0 + cvar * 0.3), trail * 0.85); // huella de tierra o berma: algo más clara que su entorno
  // Asfalto de cordillera: gastado y desparejo, con parches de reparación más oscuros y grano de cerca.
  // La mancha se midió en fotos de 360° desde el mismo punto: antes era de 1,3 a 1,8 veces la real.
  vec3 asphalt = vec3(0.0605, 0.0595, 0.0585) * (1.0 + cvar * 0.23 + (t4.w * 0.17 + t5.w * 0.16) * close);
  asphalt *= 1.0 - 0.22 * smoothstep(0.25, 0.4, t2.w * 0.7 + t3.w * 0.5) * near;
  // Losas de hormigón (surface=concrete en OSM; ver overlay.js): apenas más claras que el asfalto (unos 6 puntos de luminosidad en 154 fotos), más cálidas y con la junta sucia.
  float horm = smoothstep(0.012, 0.028, ov.a) * (1.0 - smoothstep(0.076, 0.09, ov.a)), junta = smoothstep(0.042, 0.064, ov.a) * horm;
  asphalt = mix(asphalt, vec3(0.081, 0.078, 0.0735) * (1.0 + cvar * 0.28 + (t4.w * 0.2 + t5.w * 0.18) * close), horm);
  asphalt *= 1.0 - 0.38 * junta;
  // Senderos y paseos peatonales (overlay.js, 28/255): claros como la vereda.
  asphalt = mix(asphalt, vec3(0.190, 0.176, 0.155) * (1.0 + cvar * 0.2 + (t4.w * 0.12 + t5.w * 0.1) * close), smoothstep(0.076, 0.095, ov.a) * (1.0 - smoothstep(0.13, 0.17, ov.a)));
  // Demarcación: solo de cerca, y solo mientras cada píxel abarca menos que el ancho de una línea (si no, centellea).
  float fpx = length(dRx), fpy = length(dRy);
  float mark = ovNear * uShow.x * (1.0 - smoothstep(0.2, 0.45, max(min(fpx, fpy), max(fpx, fpy) * 0.25)));
  // Eje: blanco en la ciudad y en el valle bajo (de La Obra a El Melocotón), amarillo desde San Alfonso hacia arriba y en los caminos de cordillera.
  asphalt = mix(asphalt, mix(vec3(0.52, 0.52, 0.49), vec3(0.62, 0.44, 0.05), smoothstep(1060.0, 1120.0, y)), smoothstep(0.87, 0.95, ov.r) * mark * ${SUELO ? '0.9 * clamp(0.82 + 0.9 * t3.w + 0.7 * t5.w, 0.35, 1.0)' : '0.9'});
  alb = mix(alb, asphalt, road * 0.92);
  ${SUELO ? DESGASTE_GLSL : ''}
  // Línea de borde: la franja que queda entre 20 y 45 cm hacia adentro del borde de la calzada (ver overlay.js).
  float ein = (ov.g - 0.6) * 2.5;
  alb = mix(alb, vec3(0.50, 0.50, 0.47) * (0.75 + 0.25 * t4.w), smoothstep(0.22, 0.3, ein) * (1.0 - smoothstep(0.5, 0.58, ein)) * mark * road * 0.85);

  // Nieve estacional: sobre la línea de nieve, con borde irregular, sin pegarse en los paredones y bajando
  // unos 300 m más en las laderas que miran al sur (en el hemisferio sur son las de umbría).
  // En la pista la nieve está compactada: aguanta algo más abajo y también en lo empinado.
  float sline = uSnowLine - 320.0 * clamp(nxz.y * 2.2, -1.0, 1.0) - 120.0 * pista;
  float snow = smoothstep(sline - 140.0, sline + 240.0, y + (t0.w * 0.55 + t1.w * 0.45) * 170.0);
  snow *= (1.0 - smoothstep(0.42, 0.78, s2) * (1.0 - 0.8 * pista)) * (1.0 - water) * (1.0 - road * 0.6);
  float pisada = pista * snow, canto = 4.0 * pista * (1.0 - pista); // canto: el bordillo que deja la máquina a cada lado
  alb = mix(alb, vec3(0.64, 0.68, 0.74) * (1.0 + (cvar * 0.10 + t1.x * 0.05) * (1.0 - 0.8 * pisada)) * (1.0 - 0.16 * pisada) * (1.0 - 0.3 * canto), snow); // no más claro: con el sol encima se quemaría y se perdería el relieve
  vec2 g = gm + (gradD * amp * 0.85 + gradM * max(amp, 0.55) * 1.15) * (1.0 - 0.8 * flat_) * (1.0 - 0.45 * snow) * (1.0 - 0.85 * pisada) * (1.0 - 0.85 * cv.y);
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

  float ndl = max(dot(N, uSunDir), 0.0);
  // Sombra de contacto del gato.
  vec2 dc = vRel.xz - uCatPos.xz + uSunDir.xz * 0.18 * uCatR;
  float blob = exp(-dot(dc, dc) / (0.13 * uCatR * uCatR)) * step(abs(vRel.y - uCatPos.y), 1.5);
  float shade = w > 0.0 ? mix(1.0, textureLod(uShadow, uvC, 0.0).r, w) : 1.0;
  float bajo = sombraSuelo(vRel); shade *= bajo;
  float gloss = pow(max(dot(reflect(V, N), uSunDir), 0.0), 40.0) * (ice * 0.35 + snow * 0.12) * shade; // el hielo brilla
  vec3 aire = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))) * 1.3, 0.75 * (1.0 - bajo)); // bajo un árbol o junto a un muro llega también el rebote cálido de lo que está al sol: la sombra es gris, no azul
  vec3 light = uSunColor * (ndl + gloss) * shade * (1.0 - 0.6 * blob) + aire * (0.55 + 0.45 * N.y) * (1.0 - 0.35 * blob) * cieloDe(vRel);
  vec3 col = alb * light;

  if (water > 0.004) {
    vec2 wuv = uWaterFrac + vRel.xz / 7.0;
    vec2 flow = uTime * vec2(0.031, 0.019);
    vec2 wdx = dRx / 7.0, wdy = dRy / 7.0;
    vec2 wg = textureGrad(uNoise, wuv + flow, wdx, wdy).yz + textureGrad(uNoise, wuv * 2.7 - flow * 1.6, wdx * 2.7, wdy * 2.7).yz * 0.6;
    vec3 Nw = normalize(vec3(nxz.x * 0.4 - wg.x * 0.010, 1.0, nxz.y * 0.4 - wg.y * 0.010));
    // Un río de cordillera va turbio y revuelto: casi no hace de espejo. Un lago sí.
    float fres = (0.03 + 0.97 * pow(1.0 - max(dot(-V, Nw), 0.0), 5.0)) * mix(0.12, 1.0, lake);
    vec3 R = reflect(V, Nw); R.y = abs(R.y);
    // El color del agua sale sobre todo de la imagen real: el Maipo baja café con leche por el sedimento glaciar y el embalse El Yeso es turquesa.
    // Tonos leídos en fotos libres (Commons). Cuenca del Maipo: en pleno deshielo (enero de 2010, Puente Alto) café con leche rosado y claro;
    // de abril a invierno (San José, 2014 y 2023) gris verdoso lechoso. Mapocho y sus esteros (Lo Barnechea, agosto de 2025): pardo
    // grisáceo con poca agua, y con la crecida el mismo café del tramo entre muros (rio.js). La luz del cielo (azul) se neutraliza
    // en el río: si no, el café se vuelve gris azulado.
    float mapocho = (1.0 - smoothstep(50000.0, 54000.0, xz.y)) * (1.0 - smoothstep(50000.0, 54000.0, xz.x)); // la divisoria, a grandes rasgos
    vec3 silt = mix(mix(vec3(0.255, 0.29, 0.215), vec3(0.355, 0.262, 0.225), uLimo.x), mix(vec3(0.258, 0.248, 0.212), vec3(0.310, 0.238, 0.165), uLimo.y), mapocho) * (0.85 + 0.3 * cvar);
    vec3 wamb = mix(vec3(dot(uAmbient, vec3(0.333))), uAmbient, 0.25 + 0.75 * lake);
    vec3 body = mix(mix(silt, albW * 0.9, 0.22 * sat), mix(vec3(0.05, 0.075, 0.07), albW * 0.85, 0.7), lake) * (uSunColor * max(uSunDir.y, 0.0) * 0.5 + wamb);
    // Rápidos: espuma donde el río corre con pendiente.
    float foam = smoothstep(0.004, 0.05, s2) * smoothstep(-0.2, 0.6, textureGrad(uNoise, wuv * 1.9 + flow * 3.0, wdx * 1.9, wdy * 1.9).w);
    foam = max(foam, (1.0 - lake) * 0.16 * smoothstep(0.3, 0.8, textureGrad(uNoise, wuv * 3.3 + flow * 5.0, wdx * 3.3, wdy * 3.3).w)); // el río siempre lleva algo de espuma
    body = mix(body, mix(vec3(0.66, 0.60, 0.50), vec3(0.72, 0.74, 0.73), lake) * (uSunColor * 0.3 + wamb), foam * 0.7);
    vec3 wc = mix(body, skyColor(R), fres * (1.0 - foam * 0.6));
    wc += uSunColor * pow(max(dot(R, uSunDir), 0.0), 420.0) * 5.0 * mix(0.3, 1.0, lake);
    col = mix(col, wc, water);
  }

  // Límite internacional: franja punteada pintada sobre el terreno.
  float dash = 0.75 + 0.25 * step(0.5, fract((xz.x + xz.y) / 90.0));
  col = mix(col, vec3(1.0, 0.16, 0.12) * (0.6 + uSunColor.r * 0.15) * dash, border * 0.82);

  col = applyFog(col, uCamPos.y, vRel, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${MARCA ? MARCA_TERRENO : ''}
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform sampler2D uNoise;
uniform float uCamY;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (smoothstep(0.99985, 0.99994, s) * 14.0 + pow(s, 900.0) * 1.2) * (1.0 - uStorm);
  // Cirros altos: una capa plana de ruido proyectada, tenue y sin costo real.
  if (d.y > 0.015) {
    vec2 p = d.xz / (d.y + 0.08) * 0.11 + uTime * vec2(0.0012, 0.0004);
    float c = texture2D(uNoise, p).w * 0.72 + texture2D(uNoise, p * 0.31).x * 0.5;
    c = smoothstep(0.22, 0.85, c) * smoothstep(0.015, 0.16, d.y) * 0.6;
    vec3 cc = uSunColor * (0.26 + 0.25 * pow(s, 6.0)) + uAmbient * 0.75;
    col = mix(col, cc, c);
    // Frente de mal tiempo: capa cerrada de nubes grises.
    float ov = 0.75 + (uStorm > 0.01 ? 0.25 * textureLod(uNoise, p * 0.7 + uTime * 0.004, 0.0).w : 0.0);
    col = mix(col, (uSkyHorizon * 0.8 + uAmbient * 0.35) * ov, uStorm * 0.92);
  }
  // El cielo detrás de la capa de esmog: desde dentro tiñe el horizonte; desde arriba deja ver su borde.
  if (uSmog.x > 0.0) col = mix(smogColor(d), col, exp(-uSmog.x * smogPaso(uCamY, d.y * 40000.0, 40000.0)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
