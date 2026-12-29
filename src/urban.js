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
import { catedralFrente } from './catedral_frente.js';
import { correoFrente } from './correo_frente.js';
import { bibliotecaFrente } from './biblioteca_frente.js';
import { ATMOS_GLSL } from './shaders.js';
import { turno } from './turno.js';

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
attribute vec4 aB; // tipo de superficie; índice del edificio (muro y techo) o dirección de las franjas (paseo); canto: 0 normal, 1 sin vanos,
                   // 2 mansarda; paño: 0 a patio, 1 a la calle (1,25 si es su frente), 2 + altura del vecino (m) si es medianero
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
uniform sampler2D uNoise, uCoreAlb, uSombra, uFach; // uFach: una fila por edificio, armada en fichas()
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
// Distancia (m, negativa adentro) al borde de un vano de medio ancho hw entre y0 e y1; arc: remata en medio punto.
float hueco(vec2 p, float hw, float y0, float y1, float arc) {
  float yc = y1 - hw * arc; if (arc > 0.5 && p.y > yc) return length(vec2(p.x, p.y - yc)) - hw;
  return max(abs(p.x) - hw, max(y0 - p.y, p.y - y1));
}
float lleno(float d, float mp) { return 1.0 - smoothstep(-0.5 * mp, 0.5 * mp, d); }
// Vano con dintel recto (fl = 0) o arco rebajado de flecha fl; el umbral queda abierto hacia abajo.
float boca(vec2 p, float hw, float h, float fl) { return fl > 0.01 && p.y > h - fl ? (length(vec2(p.x / hw, (p.y - h + fl) / fl)) - 1.0) * min(hw, fl) : max(abs(p.x) - hw, p.y - h); }
float faja(float y, float a, float b, float mp) { return smoothstep(a - 0.5 * mp, a + 0.5 * mp, y) * (1.0 - smoothstep(b - 0.5 * mp, b + 0.5 * mp, y)); }
void main() {
  float tipo = vB.x, seed = vB.y, dist = length(vRel), lit = 0.0, espejo = 0.0;
  vec3 N = normalize(vN), V = vRel / dist, col = vec3(0.4);
  vec2 xz = vW.xz;
  // Los muros (casi todo lo que se ve) solo usan el ruido fino: el grueso se lee nada más en el suelo y los techos.
  // tipo es el mismo en todo el triángulo, así que la lectura dentro del if conserva bien sus derivadas.
  vec4 n0 = vec4(0.0), n1 = texture2D(uNoise, xz / 5.3);
  if (tipo < 8.5 || (tipo > 9.5 && tipo < 10.5)) n0 = texture2D(uNoise, xz / 37.0);
  float mancha = n0.w * 0.6 + n1.w * 0.4;
  vec2 suv = (xz + (tipo > 10.5 ? N.xz * 1.7 : vec2(0.0))) / uTam;
  float sombra = 1.0, abierto = 1.0;
  if (all(greaterThan(suv, vec2(0.0))) && all(lessThan(suv, vec2(1.0)))) {
    float tope = textureLod(uSombra, suv, 0.0).r; sombra = smoothstep(-0.8, 0.8, vW.y - tope);
    float med = textureLod(uSombra, suv, 4.0).g; abierto = 1.0 - 0.58 * clamp((med - vW.y) / 24.0, 0.0, 1.0);
  }
  sombra *= sombraDe(vRel + N * 0.6); // árboles y casas (sombras.js); los edificios del centro van en la de arriba
  if (tipo < 1.5) {          // calzada
    col = vec3(0.062, 0.062, 0.066) * (1.0 + 0.30 * mancha + 0.10 * n1.x);
    col = mix(col, vec3(0.040), smoothstep(0.35, 0.6, n0.w) * 0.35);
  } else if (tipo < 2.5) {   // vereda: baldosa gris de 40 cm
    vec2 p = xz / 0.4;
    col = vec3(0.195, 0.190, 0.180) * (1.0 + 0.16 * mancha) * (0.95 + 0.10 * h2(floor(p)) * (1.0 - smoothstep(0.2, 0.8, fwidth(p.x))));
    col *= 1.0 - 0.32 * junta(p, 0.03);
  } else if (tipo < 3.5) {   // paseo: baldosa gris; en Ahumada y Huérfanos, gris pardo con franjas claras en zigzag
    float ca = cos(seed), sa = sin(seed); vec2 q = vec2(xz.x * ca + xz.y * sa, xz.y * ca - xz.x * sa), p = (seed == 0.0 ? xz : q) / 0.6, b = abs(fract(xz / 6.0) - 0.5);
    float franja = max(smoothstep(0.44, 0.45, b.x), smoothstep(0.44, 0.45, b.y)) * (1.0 - smoothstep(60.0, 260.0, dist));
    vec3 base = mix(vec3(0.098, 0.096, 0.095), vec3(0.066, 0.063, 0.062), franja * 0.75);
    if (seed != 0.0) { float t = (q.x + abs(fract(q.y / 14.0) - 0.5) * 13.0) / 5.2, ft = fwidth(t), z = abs(fract(t) - 0.5); base = mix(vec3(0.0505, 0.0475, 0.0475), vec3(0.132, 0.131, 0.128), mix(smoothstep(0.31 - ft, 0.31 + ft, z), 0.38, smoothstep(0.4, 1.2, ft))); }
    col = base * (1.0 + 0.14 * mancha) * (0.93 + 0.14 * h2(floor(p)) * (1.0 - smoothstep(0.2, 0.8, fwidth(p.x))));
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
    int e = int(vB.y + 0.5); vec4 te = texelFetch(uFach, ivec2(9, e), 0); seed = texelFetch(uFach, ivec2(0, e), 0).w;
    vec4 f = foto(vRel.xz, 1.5); vec3 base = mix(vec3(0.20, 0.195, 0.19), vec3(0.34, 0.32, 0.30), h1(seed * 31.0));
    vec3 lejos = texture2D(uCoreAlb, (xz + uOrig) / uCoreSize).rgb;
    vec3 ft = mix(vec3(dot(f.rgb, vec3(0.3, 0.55, 0.15))), f.rgb, 0.7) * 0.72; // apagada: la foto ya trae su propia luz
    col = f.a > 0.5 ? mix(base, ft, 0.55) : mix(base, lejos * 0.8, 0.35);
    if (te.w > 0.5) { // cubierta vista en la foto: teja (canales a favor de la pendiente) o plancha
      vec2 pd = abs(N.x) > abs(N.z) ? xz.yx : xz; float fx = fwidth(pd.x / 0.28);
      col = te.rgb * (0.86 + 0.28 * n1.w + 0.18 * n0.x); if (te.w > 1.5) col *= 1.0 - 0.38 * smoothstep(0.25, 0.45, abs(fract(pd.x / 0.28) - 0.5)) * (1.0 - smoothstep(0.3, 0.9, fx));
    }
    col *= 0.94 + 0.12 * n1.w;
  } else if (tipo < 11.5) {  // muro
    int e = int(vB.y + 0.5);
    #define FICHA(k) texelFetch(uFach, ivec2(k, e), 0)
    vec4 f0 = FICHA(0), f1 = FICHA(1), f2 = FICHA(2), f3 = FICHA(3), f4 = FICHA(4), f5 = FICHA(5), f6 = FICHA(6), f7 = FICHA(7), f8 = FICHA(8), f9 = FICHA(9), f10 = FICHA(10);
    seed = f0.w; float clase = f4.w, canto = vB.z, pano = vB.w, u = vA.x, v = vA.y - f7.w, L = vA.z, H = vA.w - f7.w; // f7.w: altura desde donde parte el dibujo (cuerpos altos de una torre)
    float calle = step(0.5, pano) * step(pano, 1.5), frente = step(1.1, pano) * step(pano, 1.5), medianero = step(1.5, pano) * step(vA.y, pano - 2.0);
    float modo = frente > 0.5 ? f3.w : f3.w > 0.5 && f3.w < 1.5 ? calle : 0.0;                                // planta baja: 0 muro, 1 locales, 2 arcada, 3 institucional, 4 placa
    float mp = max(max(fwidth(vA.x), fwidth(vA.y)), 1e-4);                                                    // metros por píxel
    vec3 T = vec3(-N.z, 0.0, N.x); vec2 par = vec2(dot(V, T), V.y) / max(-dot(V, N), 0.14);                   // cuánto se corre lo que está un metro más adentro
    float trama = 0.94 + 0.12 * n1.w; vec3 muro = f0.rgb * trama, mold = f2.rgb * trama;
    float fres = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
    // En un cañón el vidrio refleja el edificio de enfrente; el cielo, solo mirando hacia arriba o desde lejos.
    vec3 rf = reflect(V, N), enfrente = vec3(0.20, 0.185, 0.165) * (0.22 * uSunColor * max(uSunDir.y, 0.0) + uAmbient);
    vec3 cielo = mix(enfrente, skyColor(rf), smoothstep(0.12, 0.55, rf.y + (abierto - 0.6) * 0.5));
    if (canto > 1.5) {                                                                                        // mansarda: pizarra o teja, con lucarnas si es alta
      float fy = fwidth(v / 0.3); col = f9.rgb * (0.86 + 0.28 * n1.w) * (1.0 - 0.25 * smoothstep(0.3, 0.5, abs(fract(v / 0.3) - 0.5)) * (1.0 - smoothstep(0.3, 0.9, fy)));
      if (f9.w < 1.5 && L > 3.0) { float an = L / max(1.0, floor(L / f5.x + 0.5)), x = (fract(u / an) - 0.5) * an, d = hueco(vec2(x, v), 0.55, 0.45, min(2.5, vA.w * 0.68), 1.0);
        col = mix(col, mold, lleno(d - 0.28, mp)); col = mix(col, vec3(0.03) + cielo * 0.25 * fres, lleno(d, mp)); lit = lleno(d, mp) * step(0.7, h2(vec2(floor(u / an), seed))); }
    } else {
      float pb = min(f2.w, H * 0.8), nf = f1.w, alto = (H - pb) / nf, nm = max(1.0, floor(L / f5.x + 0.5)), an = L / nm;
      float bajo = step(v, pb), ah = bajo > 0.5 ? pb : alto, y = bajo > 0.5 ? v : v - pb, ip = bajo > 0.5 ? -1.0 : min(floor(y / alto), nf - 1.0); y -= max(ip, 0.0) * alto;
      float ix = floor(u / an), x = (u / an - ix - 0.5) * an, rnd = h2(vec2(ix, ip) + seed * 91.0), lejos = smoothstep(0.35, 1.1, mp / min(an, max(alto, 0.5)));
      float atico = step(nf - f7.x - 0.5, ip) * step(0.5, f7.x), arco = bajo > 0.5 ? mod(f6.x, 2.0) : atico > 0.5 ? step(3.5, f6.x) : step(1.5, mod(f6.x, 4.0));
      col = mix(muro, mold, atico * f10.y);
      if (bajo > 0.5 && (modo > 0.5 || clase < 5.5)) col = f4.rgb * trama;
      // chorreo y hollín: más oscuro bajo cornisas y hacia abajo
      col *= 0.90 + 0.10 * smoothstep(0.0, 9.0, v) + 0.05 * texture2D(uNoise, vec2(u / 9.0, v / 60.0)).w;
      if (medianero < 0.5 && v > (f8.x > 0.5 && frente > 0.5 ? -1.5 : 0.0) && v < H && canto < 0.5) { // un frente con portada lleva una sola cota: el zócalo y las puertas siguen hasta el suelo
        vec3 vidrio = mix(vec3(0.030, 0.038, 0.045), vec3(0.16, 0.15, 0.13), step(0.6, rnd) * 0.7) + cielo * (0.10 + 0.55 * fres);
        if (clase > 7.5 && (bajo < 0.5 || modo < 0.5)) {                                                      // muro cortina: vidrio espejo del color de la torre, con retícula fina
          vec2 g = abs(vec2(x / an, fract(y / alto * 2.0) - 0.5)); float my = alto * 0.5, l = max(smoothstep(0.5 * an - 0.05 - mp, 0.5 * an - 0.05, g.x * an), smoothstep(0.5 * my - 0.05 - mp, 0.5 * my - 0.05, g.y * my)) * (1.0 - smoothstep(0.25, 0.9, mp));
          vec3 tinte = f0.rgb / max(max(f0.r, f0.g), f0.b); vec2 on = (vec2(rnd, fract(rnd * 7.3)) - 0.5) * 0.03;  // cada paño, apenas fuera de plomo
          vec3 r2 = mix(enfrente, skyColor(normalize(rf + vec3(on.x, on.y + 0.02, on.x))), 0.25 + 0.75 * smoothstep(-0.10, 0.50, rf.y + (abierto - 0.75) * 0.5 + on.x));
          r2 = mix(vec3(dot(r2, vec3(0.3, 0.5, 0.2))), r2, 0.5); col = f0.rgb * (0.18 + 0.10 * rnd) + r2 * tinte * (0.42 + 0.45 * fres); col = mix(col, f2.rgb * 0.7, l * 0.8); lit = step(0.72, h2(vec2(floor(ix / 3.0), ip) + seed)) * 0.6;
        } else if (bajo > 0.5 && modo > 0.5 && modo < 1.5) {                                                  // locales: vitrina o cortina metálica; la franja del letrero, sin marca
          float k = max(1.0, floor(L / 4.6 + 0.5)), lw = L / k, id2 = floor(u / lw), fx = fract(u / lw), r = h2(vec2(id2, seed * 77.0)), nit = 1.0 - smoothstep(0.03, 0.25, fwidth(fx)), hv = min(pb - 0.95, 3.3);
          vec3 zoc = mix(col * 0.85, vec3(0.115, 0.112, 0.108), 0.55); float vano = step(0.03, fx) * step(fx, 0.97) * step(0.12, v) * step(v, hv);
          vec3 vit = vec3(0.030, 0.031, 0.033) + cielo * (0.08 + 0.5 * fres) + vec3(0.10, 0.085, 0.06) * step(0.45, r) * (0.6 + 0.4 * n1.w);
          vit *= 1.0 - 0.7 * linea((fract(fx * 3.0) - 0.5) * lw / 3.0, 0.03);
          if (r < 0.45) vit = mix(vec3(0.085, 0.088, 0.092), vec3(0.17, 0.172, 0.175), step(0.2, r)) * (0.82 + 0.18 * sin(v * 42.0) * (1.0 - smoothstep(0.02, 0.10, fwidth(v)))); // cortina bajada
          vec3 let_ = r < 0.5 ? vec3(0.055, 0.056, 0.060) : r < 0.75 ? vec3(0.15, 0.145, 0.135) : vec3(0.095, 0.040, 0.036);
          float band = step(hv + 0.08, v) * step(v, hv + 0.72) * step(0.03, fx) * step(fx, 0.97);
          col = mix(mix(zoc, vit, 0.5), mix(mix(zoc, vit, vano), let_, band), max(nit, 0.35)); lit = vano * step(0.45, r) * 0.8;
        } else if (bajo > 0.5 && modo > 1.5 && modo < 2.5) {                                                  // arcada: arcos hondos, y al fondo la galería con sus locales
          float hw = 0.30 * an, ya = pb * 0.80, d = hueco(vec2(x, v), hw, -1.0, ya, 1.0), in_ = lleno(d, mp), j = abs(fract(v / 0.55) - 0.5);
          col *= 1.0 - 0.16 * smoothstep(0.44, 0.48, j) * (1.0 - smoothstep(0.05, 0.25, mp));
          col = mix(col, mold * 1.05, lleno(abs(d - 0.22) - 0.2, mp) * step(0.0, v - ya + hw));
          vec2 q = vec2(x, v) + par * 0.75; float dentro = lleno(hueco(q, hw, -1.0, ya, 1.0), mp); vec2 g = vec2(u, v) + par * 4.0; float fx = fract(g.x / 3.4), r = h2(vec2(floor(g.x / 3.4), seed));
          vec3 fondo = g.y < 0.0 ? vec3(0.085, 0.080, 0.076) : g.y > pb - 0.5 ? vec3(0.10, 0.092, 0.080) : step(0.1, fx) * step(fx, 0.9) * step(g.y, 2.9) > 0.5 ? mix(vec3(0.035, 0.037, 0.04), vec3(0.15, 0.13, 0.10), step(0.5, r)) : f4.rgb * 0.45;
          col = mix(col, mix(col * 0.55, fondo * 0.55, dentro), in_); lit = in_ * dentro * step(0.5, r) * 0.7;
        } else {
          float hw = 0.5 * an * f5.y, y0 = f5.z * ah, y1 = f5.w * ah, corrido = step(0.99, f5.y), rec = 0.24;
          if (bajo > 0.5) { y0 = max(0.24 * pb, f6.z + 0.5); y1 = 0.80 * pb;
            if (modo > 2.5) { hw = max(hw, 0.24 * an); y0 = modo > 3.5 ? 0.3 : max(f6.z * 0.7, 0.4); y1 = 0.84 * pb; rec = 0.45; if (modo > 3.5) hw = 0.44 * an; float j = abs(fract(v / 0.62) - 0.5); col *= 1.0 - 0.20 * smoothstep(0.44, 0.48, j) * (1.0 - smoothstep(0.05, 0.25, mp)); } }
          if (corrido > 0.5) hw = an; if (bajo > 0.5 && modo > 4.5) hw = -9.0; // 5: piso bajo sin ventanas, los vanos van aparte
          if (f5.y < 0.01) hw = -9.0;                                                                         // sin vanos: tampoco marcos
          if (f8.x > 0.5 && frente > 0.5 && L > 2.0 * f8.z + 2.4 && v - y + y0 < f8.w + 0.3) {                // una puerta alta se come la ventana que cruza
            float c = u - x - 0.5 * L; c -= (clamp(floor(c / f8.y + 0.5 * f8.x), 0.0, f8.x - 1.0) - 0.5 * (f8.x - 1.0)) * f8.y; if (abs(c) < f8.z + 0.5 * hw) hw = -9.0; }
          y1 = max(y1, y0 + hw * arco + 0.1);
          float d = hueco(vec2(x, y), hw, y0, y1, arco), in_ = hw < 0.0 ? 0.0 : lleno(d, mp), prom = clamp(min(1.0, 2.0 * hw / an) * (y1 - y0) / ah, 0.0, 1.0) * step(0.0, hw);
          // pilastras y antepechos
          if (f6.y > 0.0 && bajo < 0.5) { float pi_ = smoothstep(0.5 * an - f6.y * an * 0.5 - mp, 0.5 * an - f6.y * an * 0.5, abs(x)) * (1.0 - lejos); col = mix(col, mold * 1.04, pi_); col *= 1.0 - 0.22 * faja(abs(x), 0.5 * an - f6.y * an * 0.5 - 0.14, 0.5 * an - f6.y * an * 0.5, mp) * (1.0 - lejos); }
          float ante = f10.x * (1.0 - bajo) * (1.0 - atico) * mix(step(abs(x), hw) * step(y, y0), 0.35, lejos); col = mix(col, f1.rgb * trama, ante);
          // marco, alféizar y vano con su espesor
          if (corrido < 0.5 && clase < 5.5) { col = mix(col, mold * 1.08, lleno(d - 0.20, mp) * (1.0 - lejos)); col = mix(col, mold * 1.1, faja(y, y1 + 0.28, y1 + 0.50, mp) * step(abs(x), hw + 0.38) * (1.0 - lejos) * (1.0 - bajo) * step(clase, 3.5)); }
          col *= 1.0 - 0.30 * faja(y, y0 - 0.30, y0 - 0.08, mp) * step(abs(x), hw + 0.2) * (1.0 - lejos);
          vec2 q = vec2(x, y) + par * rec; if (corrido > 0.5) q.x = 0.0; float d2 = hueco(q, hw, y0, y1, arco), hoja = lleno(d2, mp);
          vec3 carp = f3.rgb; float cierra = step(rnd, abs(f10.z)); // persiana cerrada: si su color es sorteado (signo menos) se aclara según el muro, o parece un hoyo negro
          vidrio = mix(vidrio, mix(carp, max(carp, muro * 0.3), step(f10.z, -1e-4)) * (0.9 + 0.2 * step(0.5, fract(q.y / 0.12))), cierra);
          float jm = corrido > 0.5 ? (fract((x + par.x * rec) / 1.4) - 0.5) * 1.4 : q.x;
          float bar = max(lleno(abs(jm) - 0.04, mp), max(lleno(abs(d2 + 0.05) - 0.05, mp), lleno(abs(q.y - mix(y0, y1, 0.66)) - 0.03, mp) * (1.0 - corrido))); vidrio = mix(vidrio, carp, bar * (1.0 - lejos) * 0.85);
          vec3 cerca_ = mix(col, mix(col * 0.55, vidrio * (1.0 - 0.45 * smoothstep(0.35, 0.0, y1 - q.y)), hoja), in_);
          col = mix(cerca_, mix(col, vidrio, prom), lejos); lit = mix(in_ * hoja, prom, lejos) * step(0.60, rnd) * (1.0 - cierra) * step(0.02, uNight);
          if (f7.y > 0.5 && bajo < 0.5 && atico < 0.5) { float bx = step(abs(x), hw + 0.28); // balcón de fierro
            float fe = mix(step(0.62, fract(x / 0.13)), 0.38, smoothstep(0.03, 0.12, mp)) * faja(y, y0 - 0.02, y0 + 0.85, mp); fe = max(fe, faja(y, y0 + 0.82, y0 + 0.92, mp)); col = mix(col, vec3(0.022, 0.022, 0.024), fe * bx * (1.0 - lejos)); }
        }
        // puertas y pórticos del frente
        float portal = 0.0;
        if (f8.x > 0.5 && frente > 0.5 && L > 2.0 * f8.z + 2.4) {
          float c = u - 0.5 * L, i = clamp(floor(c / f8.y + 0.5 * f8.x), 0.0, f8.x - 1.0) - 0.5 * (f8.x - 1.0), px = c - i * f8.y; vec2 p = vec2(px, v), q = p + par * 0.9;
          float d = hueco(p, f8.z, -1.0, f8.w, 1.0), in_ = lleno(d, mp), d2 = hueco(q, f8.z, -1.0, f8.w, 1.0); if (d < 0.9) { col = mix(col, mold * 1.08, lleno(d - 0.45, mp)); lit *= 1.0 - in_; } portal = in_;
          vec3 hoja = f3.rgb * 0.45 * (0.8 + 0.2 * step(0.08, abs(q.x)));
          if (f8.z > 2.5) { float d3 = hueco(q, f8.z * 0.46, -1.0, f8.w * 0.52, 1.0); hoja = mix(muro * 0.62, hoja, lleno(d3, mp)); hoja = mix(hoja, mold * 0.75, lleno(abs(d3 - 0.2) - 0.18, mp)); } // portada dentro de un nicho grande
          if (clase > 2.5 && clase < 3.5 && f8.z > 1.8) { // portada con arco vidriado arriba, balcón de piedra al medio y reja abajo
            float yb = f8.w * 0.54, ax = abs(q.x), ma = max(max(lleno(abs(ax - 0.62) - 0.05, mp), lleno(abs(q.y - yb - 2.0) - 0.06, mp)), lleno(abs(d2) - 0.12, mp));
            vec3 vid = mix(vec3(0.05, 0.075, 0.10), vec3(0.17, 0.22, 0.27), smoothstep(yb, f8.w, q.y)), bajoA = mix(muro * 0.42, vec3(0.03, 0.035, 0.042), step(ax, 1.25) * step(q.y, yb - 0.9));
            float reja = max(mix(step(0.62, fract(q.x / 0.17)), 0.38, smoothstep(0.04, 0.14, mp)), faja(q.y, 2.75, 2.9, mp)) * step(q.y, 2.9);
            hoja = q.y > yb ? mix(vid, mold * 0.7, ma) : mix(bajoA, vec3(0.012), reja);
            float bal = faja(q.y, yb - 0.25, yb + 0.75, mp), cal = step(0.58, fract(q.x / 0.36)) * step(yb, q.y) * step(q.y, yb + 0.58);
            hoja = mix(hoja, mold * mix(0.9, 0.32, mix(cal, 0.3, smoothstep(0.08, 0.3, mp))), bal);
          }
          col = mix(col, mix(muro * 0.6, hoja, lleno(d2, mp)), in_);
        }
        // zócalo, cornisas y losas
        if (modo < 0.5 || modo > 2.5) col = mix(col, f1.rgb * trama, step(v, f6.z) * calle * step(hueco(vec2(x, v), 0.0, 9.0, 9.0, 0.0), 1e3) * (f8.x > 0.5 && frente > 0.5 && L > 2.0 * f8.z + 2.4 && lleno(hueco(vec2(u - 0.5 * L - (clamp(floor((u - 0.5 * L) / f8.y + 0.5 * f8.x), 0.0, f8.x - 1.0) - 0.5 * (f8.x - 1.0)) * f8.y, v), f8.z, -1.0, f8.w, 1.0), mp) > 0.5 ? 0.0 : 1.0));
        if (clase < 7.5) {
          float g = f7.z, c1 = pb > 1.0 ? faja(v, pb - 0.1, pb + g * 0.7, mp) : 0.0, s1 = pb > 1.0 ? faja(v, pb - 0.1 - g, pb - 0.1, mp) : 0.0, ya = pb + (nf - f7.x) * alto;
          if (f7.x > 0.5) { c1 = max(c1, faja(v, ya - g * 0.4, ya + g, mp)); s1 = max(s1, faja(v, ya - g * 1.6, ya - g * 0.4, mp)); }
          c1 = max(c1, faja(v, H - g, H + 0.02, mp)); s1 = max(s1, faja(v, H - g * 2.2, H - g, mp));
          c1 *= 1.0 - portal; s1 *= 1.0 - portal;                                                              // la moldura no cruza el vano de la puerta
          col *= 1.0 - 0.38 * s1 * (1.0 - smoothstep(0.3, 1.5, mp)); col = mix(col, mold * 1.12, c1 * 0.9);
          if (clase > 5.5 && bajo < 0.5) col = mix(col, col * (clase > 6.5 ? 0.84 : 1.10), (1.0 - smoothstep(0.0, 0.11 + mp, min(y, alto - y))) * (1.0 - lejos));
        }
      }
      if (v >= H && medianero < 0.5) { // antetecho; si lleva balaustrada, balaústres entre pedestales
        col = mix(mold, muro, f10.w); if (f6.w > 0.5) { float w = v - H, b = step(0.30, abs(fract(u / 0.34) - 0.5)) * step(0.18, w) * step(w, 0.92) * step(abs(x), 0.5 * an - 0.35); col *= 1.0 - 0.72 * mix(b, 0.3 * step(0.18, w) * step(w, 0.92), smoothstep(0.08, 0.3, mp)); }
      }
      if (medianero > 0.5) col = muro * (0.72 + 0.12 * texture2D(uNoise, vec2(u, v) / 21.0).w);
    }
  } else if (tipo > 12.5) {  // piezas puestas sobre un muro, medidas en fotos (ver _obras). vA: metros desde el eje y desde el umbral, medio ancho y alto
    float k = floor(tipo - 12.5), hw = vA.z, h = vA.w, mp = max(max(fwidth(vA.x), fwidth(vA.y)), 1e-4), az = floor((tipo - 13.0 - k) * 40.0 + 0.5) / 16.0; // az: azar propio de cada pieza
     vec2 p = vA.xy;
    vec3 T = vec3(-N.z, 0.0, N.x), c = vec3(vB.y, vB.z, vB.w); vec2 par = vec2(dot(V, T), V.y) / max(-dot(V, N), 0.14);
    float fres = 0.12 + 0.88 * pow(1.0 - max(dot(-V, N), 0.0), 4.0), cerca = 1.0 - smoothstep(0.03, 0.14, mp); vec3 rf = reflect(V, N);
    vec3 cielo = mix(vec3(0.20, 0.185, 0.165) * (0.22 * uSunColor * max(uSunDir.y, 0.0) + uAmbient), skyColor(rf), smoothstep(0.12, 0.55, rf.y + (abierto - 0.6) * 0.5)), negro = vec3(0.012, 0.012, 0.013);
    if (k > 7.5) {           // 8 reja y 9 portón: barrotes, pasamanos y travesaños
      float b = abs(fract(p.x / 0.13) - 0.5) * 0.13, al = k > 8.5 ? h - 0.22 + 0.22 * step(b, 0.03) : h, bar = max(step(b, 0.013), step(b, 0.028) * step(h - 0.2, p.y) * step(8.5, k)), rie = max(step(abs(p.y - 0.14), 0.025), step(abs(p.y - al + (k > 8.5 ? 0.3 : 0.03)), 0.028));
      float m = max(mix(bar * step(p.y, al), 0.22, smoothstep(0.03, 0.07, mp)), rie); if (m < 0.05 + fract(floor(gl_FragCoord.x) * 0.25)) discard; /* de lejos, una columna de píxeles de cada cuatro */ col = c;
    } else if (k > 6.5) {    // 7 enchape de piedra veteada
      float ve = texture2D(uNoise, vec2(p.x * 0.16 + p.y * 0.10, p.y * 0.045 - p.x * 0.03)).w, v2 = texture2D(uNoise, vec2(p.x + p.y, p.y - p.x) * 0.31).w, am = clamp((c.r - c.b) / max(c.r, 0.01) * 2.2 - 0.25, 0.25, 1.0); col = c * (1.0 + am * (0.32 * ve + 0.20 * v2)) * (1.0 - 0.25 * junta(p / vec2(1.2, 0.85), 0.004));
    } else {
      float fl = k < 0.5 ? hw * 0.62 : k > 3.5 && k < 4.5 ? hw * 0.6 : k > 4.5 && k < 5.5 ? hw : 0.0, d = boca(p, hw, h, fl), rec = k > 5.5 ? 0.12 : 0.38; if (d > (fl > 0.0 ? 0.26 : 0.0)) discard;
      vec2 q = p + par * rec; float in_ = lleno(d, mp), hoja = lleno(boca(q, hw, h, fl), mp); vec3 vid = vec3(0.022, 0.025, 0.028) + cielo * (0.07 + 0.5 * fres), f = vid;
      if (k < 0.5) {         // 0 puerta de madera de dos hojas: tableros abajo, vidrios con fierro, frontón y montante en arco
        vec3 mad = vec3(0.140, 0.070, 0.036) * (0.82 + 0.3 * texture2D(uNoise, vec2(q.x * 1.3, q.y * 0.12)).w); float u = q.y - 0.32, ax = abs(q.x), hd = hw * 0.5, hx = abs(ax - hd), yt = h - fl - 0.32;
        float pane = step(hx, hd * 0.66) * step(0.86, u) * step(u, yt - 0.12), arriba = step(yt + 0.12, u) * step(0.05, abs(ax - hw * 0.42)) * step(boca(q, hw, h, fl), -0.1), fr = step(abs(u - yt - 0.12 - 0.55 * max(0.0, 1.0 - ax / (hw * 0.8))), 0.055) * step(ax, hw * 0.8);
        vec3 fe = mix(vid, negro, cerca * max(step(abs(fract(q.x / 0.12) - 0.5), 0.14), step(abs(fract(u / 0.42) - 0.5), 0.05)) * step(u, yt));
        f = mix(mad, fe, max(pane, arriba)); f = mix(f, mad * 1.35, fr); f *= 1.0 - 0.6 * cerca * max(step(ax, 0.012), step(abs(max(hx - hd * 0.62, abs(u - 0.42) - 0.28)), 0.016)); lit = pane * step(0.7, az) * 0.5;
        if (q.y < 0.32) f = c * (0.62 + 0.25 * step(0.16, q.y)); // dos gradas
      } else if (k < 1.5) {  // 1 frente vidriado: puertas de vidrio y, adentro, una sala con cielo de luces
        vec2 g = p + par * 3.2; float luz = step(abs(fract(g.x / 1.6) - 0.5), 0.3) * step(abs(g.y - h + 0.25), 0.07), ma = max(step(abs(fract(q.x / 1.5) - 0.5), 0.014), step(abs(q.y - 2.35), 0.035)); vec3 sala = g.y < 0.0 ? vec3(0.13, 0.125, 0.115) : mix(vec3(0.040, 0.037, 0.033), vec3(0.10, 0.09, 0.075), step(0.62, h2(vec2(floor(g.x / 1.1), 3.0))) * step(g.y, 2.2));
        f = sala * 0.42 + vec3(0.42, 0.43, 0.41) * luz + cielo * (0.02 + 0.40 * fres); f = mix(f, vec3(0.30, 0.29, 0.27), ma * 0.8); lit = (0.16 + 0.5 * luz + 0.10 * step(0.0, g.y)) * (1.0 - ma);
      } else if (k < 2.5) {  // 2 local cerrado: ventanas altas, franja y dos cortinas metálicas rayadas
        float ya = h * 0.70, yb = h * 0.50; vec2 pa = vec2(fract((q.x + hw) / (2.0 * hw) * 5.0) - 0.5, q.y); f = mix(vid, vec3(0.13, 0.12, 0.105), max(step(0.47, abs(pa.x)), step(q.y, ya + 0.05)));
        if (p.y < ya) f = c; if (p.y < yb) { float o = 0.5 + 0.5 * sin(p.y * 58.0), ra = sin(p.x * 1.1 + az * 9.0) + cos(p.y * 1.7), rb = abs(0.5 * sin(p.x * 5.2 + 2.2 * sin(p.y * 4.1 + az * 20.0)) + 0.5 * cos(p.y * 5.6 + 1.8 * sin(p.x * 3.3 + az * 7.0))); f = vec3(0.048, 0.044, 0.050) * mix(1.0, 0.65 + 0.7 * o, cerca);
          f = mix(f, mix(vec3(0.33, 0.32, 0.34), vec3(0.20, 0.09, 0.22), step(0.0, ra)), (1.0 - smoothstep(0.10, 0.17, rb)) * step(0.5, p.y) * smoothstep(-0.9, -0.2, sin(p.x * 2.1 + az * 5.0)) * (1.0 - smoothstep(0.05, 0.2, mp)) * 0.7); f = mix(f, negro, max(step(abs(p.x), 0.05), step(abs(p.y - 0.95), 0.03))); }
      } else if (k < 3.5) {  // 3 pasaje: cielo de casetones que se aleja, fondo oscuro y portón de fierro con puntas
        vec3 fo = vec3(0.020, 0.019, 0.019); float ta = par.y > 0.001 ? (h - p.y) / par.y : 99.0, ts = par.y < -0.001 ? -p.y / par.y : 99.0, tl = abs(par.x) > 0.001 ? (sign(par.x) * hw * 1.02 - p.x) / par.x : 99.0, t = min(min(ta, ts), min(tl, 14.0)), som = exp(-t * 0.26);
        if (t == ta) { vec2 g = vec2(p.x + par.x * t, t) / 0.95; fo = vec3(0.24, 0.235, 0.24) * mix(1.0, 0.42, 1.0 - junta(g, 0.16)); } else if (t == ts) fo = vec3(0.12, 0.115, 0.11); else if (t == tl) fo = vec3(0.11, 0.10, 0.088); f = fo * som; lit = step(13.9, t) * 0.25;
        vec2 g = p + par * 0.22; float b = abs(fract(g.x / 0.2) - 0.5) * 0.2, al = 2.15 + 0.24 * max(0.0, 1.0 - b / 0.032), bar = max(max(step(b, 0.05), step(abs(g.y - 0.25), 0.2)), step(abs(g.y - 1.95), 0.05)); bar = mix(bar, 0.75, smoothstep(0.05, 0.12, mp)) * step(g.y, al);
        f = mix(f, vec3(0.020, 0.017, 0.015) + 0.16 * cerca * step(b, 0.014) * step(abs(fract(g.y / 0.3) - 0.5), 0.09) + vec3(0.30, 0.27, 0.20) * cerca * step(2.15, g.y), bar);
      } else if (k < 4.5) {  // 4 arco de tienda: tímpano negro, filete y cortina enrollable sobre un zócalo
        float yi = h - fl - 0.25, o = 0.5 + 0.5 * sin(p.y * 64.0); f = vec3(0.016, 0.016, 0.018) + cielo * 0.05 * fres; f = mix(f, vec3(0.045, 0.043, 0.042), step(q.y, yi)); if (q.y < yi - 0.55) f = mix(vec3(0.050, 0.044, 0.038), vec3(0.24, 0.245, 0.25), step(0.6, az)) * mix(1.0, 0.7 + 0.6 * o, cerca); f = mix(f, vec3(0.17, 0.12, 0.10), step(abs(q.y - yi), 0.035)); if (q.y < 0.35) f = c * 0.42;
      } else if (k < 5.5) {  // 5 portal: gran puerta oscura en medio punto
        float ax = abs(q.x), yi = h - hw; f = vec3(0.030, 0.022, 0.017) * (0.8 + 0.4 * step(0.03, abs(ax - hw * 0.5))); f = mix(f, vec3(0.012), max(step(ax, 0.02), step(abs(q.y - yi), 0.05))); f = mix(f, vid, step(yi + 0.05, q.y) * step(0.04, abs(fract(atan(q.x, q.y - yi) * 2.23) - 0.5)));
      } else {               // 6 ventanal corrido de perfiles delgados
        float ma = max(step(abs(fract(q.x / 1.25) - 0.5), 0.022), step(abs(q.y - h * 0.32), 0.03)); f = vec3(0.030, 0.055, 0.048) + cielo * vec3(0.72, 0.95, 0.88) * (0.22 + 0.5 * fres); f = mix(f, vec3(0.28, 0.30, 0.29), ma); lit = step(0.6, h2(vec2(floor(q.x / 2.5), 1.0))) * 0.6;
      }
      vec3 marco = c * (1.05 - 0.22 * step(abs(d - 0.25), 0.02) - 0.16 * step(0.42, abs(fract(p.y / 0.5) - 0.5))), jamba = (k > 0.5 && k < 1.5 || k > 1.5 && k < 3.5 ? vec3(0.17, 0.15, 0.12) : c) * 0.52;
      col = mix(marco, mix(jamba, f * (1.0 - 0.4 * smoothstep(0.4, 0.0, -d)), hoja), in_); lit *= in_ * hoja;
    }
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
// Lo que cada tipología trae por defecto. Las 8 clases y las claves de `F` están explicadas en tools/build_centro.py. Los colores
// de un edificio sin foto salen de la gama que se ve en las fotos del centro: son de su tipología, no suyos.
const GAMA = {
  1: ['B8B1A2', 'D6CDBB', 'C6B08C'], 2: ['DDD3BE', 'D3BB8E', 'CDC2B0', 'CFB084', 'BF9A78', 'DAD5C9', 'B4A998', 'C4A7A0'], 3: ['D8D4C9', 'C9BEA8', 'B5A68C'],
  4: ['A89470', 'B8A382'], 5: ['CDC3AF', 'B7AE9E', 'A59B8B', 'D5CCB4'], 6: ['D5CBB6', 'B5B1A1', 'C7BA9B', 'CDBD9A', 'A9A598'],
  7: ['C8B899', 'B5AFA4', 'A19A8E', 'CCC3B2', '979186', 'BBA98A', 'B98465', 'ABA79F'], 8: ['56626E', '667A72', '6B695A', '5A7482', '72808A'],
};
// Los datos con `formato` 2 o más traen las 8 tipologías. Sin ese campo son los anteriores, con otros códigos: 0 común, 1 torre de
// vidrio, 2 monumento, 3 iglesia. Un código ausente o desconocido, en cualquiera de los dos, se resuelve por la altura.
const tipologia = (tipo, alto, formato) => { const t = formato >= 2 ? tipo : { 1: 8, 2: 2, 3: 1 }[tipo]; return Object.hasOwn(GAMA, t) ? +t : alto < 16 ? 2 : 7; };
const ANTEPECHO = ['5E6B75', '8A8E8F', '6E665B', '4E5558', '9A8F7E'], CARP = ['3A3632', '4A4038', '5C5F60', 'D0CCC2'];
// De un color visto en una foto al que hay que darle al muro para que, con el sol y la exposición del juego, se lea parecido.
// La curva final del juego aclara y satura, así que aquí se oscurece y se apaga.
const tono = (hex) => { const l = [0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055).map((c) => c ** 2.4), g = 0.3 * l[0] + 0.55 * l[1] + 0.15 * l[2]; return l.map((v) => { const c = g + (v - g) * 0.62; return 0.38 * c + 0.16 * c * c * c; }); };
const TX = 11; // texeles por edificio en uFach
function ficha(b, o) {
  const F = b.F || {}, s = b.seed, h = (k) => { const v = Math.sin(s * k * 127.1) * 43758.5453; return v - Math.floor(v); }, de = (l, k) => l[Math.floor(h(k) * l.length)], T = b.tipo;
  const H = b.alto - (F.d || 0), bajo = H < 16, tienda = F.P === undefined;
  const D = { // planta baja, su alto, módulo, vano [ancho, desde, hasta], alto de piso
    1: { P: 0, b: 0, o: 8, w: [0.15, 0.45, 0.80], a: 2, ph: 11, z: 1.2, g: 0.5 },
    2: { P: tienda && H > 3.6 ? 1 : 0, b: H > 6 ? Math.min(3.9, H * 0.5) : 0, o: 2.8 + 1.1 * h(17), w: [0.36, 0.14 + 0.10 * h(3), 0.80], a: 0, ph: 3.7, g: 0.38, l: h(5) < 0.35 ? 1 : 0, u: h(6) < 0.25 ? 1 : 0 },
    3: { P: 3, b: Math.min(5, H * 0.35), o: 3.8, w: [0.38, 0.12, 0.78], a: 1, ph: 4.4, z: 0.9, g: 0.45, l: 1 },
    4: { P: 2, b: Math.min(6, H * 0.3), o: 4.3, w: [0.32, 0.14, 0.80], a: 0, ph: 3.4, g: 0.5, l: 1, j: 1, u: 1 },
    5: { P: 3, b: Math.min(6.2, H * 0.3), o: 3.3, w: [0.48, 0.24, 0.80], a: h(7) < 0.5 ? 1 : 0, ph: 3.5, z: 1, g: 0.5, i: h(8) < 0.6 ? 0.18 : 0, j: 1 },
    6: { P: 1, b: 4.1, o: 4, w: [h(9) < 0.75 ? 1 : 0.7, 0.35, 0.78], a: 0, ph: 3.1, g: 0.3 },
    7: { P: 1, b: 4.1, o: 2.2 + 1.7 * h(17), w: h(10) < 0.3 ? [1, 0.36, 0.84] : [0.72 + 0.16 * h(11), 0.32, 0.88], a: 0, ph: 3.05, g: 0.25, n: h(12) < 0.6 ? 1 : 0, i: h(10) >= 0.3 && h(13) < 0.5 ? 0.14 : 0 },
    8: { P: 4, b: Math.min(6, H * 0.2), o: 1.7, w: [1, 0, 1], a: 0, ph: 3.4, g: 0.2 },
  }[T];
  const g = (k, d = 0) => F[k] ?? D[k] ?? d, col = (k, d) => tono(F[k] || d), c = F.c || de(GAMA[T], 7), pb = F.b ?? (H < 6 ? 0 : D.b), w = F.w || D.w, pu = F.g || [0, 1, 1, 1];
  const pisos = F.p || Math.max(1, Math.round((H - pb) / (tienda || T !== 2 ? D.ph : 4.8))), n = g('n');
  const t = F.t ? [...tono(F.t.replace('R', '')), F.t[0] === 'R' ? 2 : 1] : [0, 0, 0, 0], q = F.q || (T === 7 || T === 6 ? de(['2E2F31', c, '6E665B', '8A8478'], 14) : T === 8 ? '3A3C3E' : c);
  o.set([...col('c', c), s, ...col('s', T === 7 ? de(ANTEPECHO, 15) : T < 6 ? '6C6860' : c), pisos, ...col('m', c).map((v) => (F.m ? v : v * 1.12)), pb, ...col('k', de(CARP, 16)), pb > 0 ? g('P') : 0, ...tono(q), T,
    g('o', 3), w[0], w[1], w[2], g('a'), g('i'), g('z'), g('u'), Math.min(g('j'), pisos - 1), g('l'), g('g_', D.g), F.d || 0, ...pu, ...t, n, F.y || 0, (F.k ? 1 : -1) * (F.x || (T === 2 || T === 4 ? 0.12 : 0)), F.h && F.h[0] !== 'm' ? 1 : 0], b.i * TX * 4);
  if (pb <= 0 && g('P') === 1 && bajo && H > 2.8) { o[b.i * TX * 4 + 11] = H * 0.8; o[b.i * TX * 4 + 15] = 1; } // casa de un piso: todo el frente es el local
  b.mod = g('o', 3); b.local = pb > 0 && g('P') === 1; b.pb = pb; b.vent = { w, pisos, hierro: !!g('l') }; // el ritmo de sus ventanas, para altura_viva.js
}
// Cubiertas con forma: [clase, alto, eje de la cumbrera o retiro]. g a dos aguas, a bóveda, m mansarda o faldón hacia adentro.
function cubierta(b) {
  const [k, h, e] = b.F.h, r = b.rings[0]; if (k === 'm') return { k, h, e };
  let mx = 0, best = 0; // la cumbrera sigue el muro más largo que corre en ese sentido (EO o NS)
  for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if ((Math.abs(dx) > Math.abs(dz)) === (e === 'EO') && L > best) { best = L; mx = Math.atan2(dz, dx); } }
  const nx = -Math.sin(mx), nz = Math.cos(mx), q = r.map(([x, z]) => x * nx + z * nz), a = Math.min(...q), c = Math.max(...q);
  return { k, h, nx, nz, m: (a + c) / 2, w: (c - a) / 2, cortes: k === 'g' ? [0] : [-0.94, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 0.94] };
}
const corteDe = (r, f) => { // agrega vértices donde el borde cruza las líneas de quiebre de la cubierta
  const o = []; for (let i = 0; i < r.length; i++) { const A = r[i], B = r[(i + 1) % r.length], qa = f.q(A), qb = f.q(B); o.push(A);
    f.cortes.filter((c) => (qa - c) * (qb - c) < -1e-6).map((c) => (c - qa) / (qb - qa)).sort((p, s) => p - s).forEach((t) => o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t])); }
  return o;
};
const mitad = (r, f, c, s) => { const o = []; for (let i = 0; i < r.length; i++) { const A = r[i], B = r[(i + 1) % r.length], a = (f.q(A) - c) * s, b = (f.q(B) - c) * s; if (a >= 0) o.push(A); if (a * b < 0) { const t = a / (a - b); o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } return o; };
// Fuera del constructor a propósito: la función queda guardada en la cubierta y, creada adentro, retenía todo lo del
// constructor, incluidas las listas de vértices ya copiadas a la geometría.
const distancia = (f) => ([x, z]) => (x * f.nx + z * f.nz - f.m) / f.w;
const F_ = (b) => b.F || {};
const RUMBO = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
const areaDe = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

const enAnillo = (x, z, r) => r.reduce((c, a, i) => { const b = r[(i + 1) % r.length]; return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);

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
    // F: lo particular de su fachada, si lo tiene; con v = 1 se contrastó con una foto. Sin eso, la tipología es deducida.
    this.b = data.edificios.filter(([alto, tipo, fuente, nombre]) => !(nombre === 'Palacio de la Real Audiencia de Santiago' && alto > 11) && nombre !== 'Casa Central Universidad de Chile' && nombre !== 'Iglesia de Santo Domingo').map(([alto, tipo, fuente, nombre, rings, F], i) => ({ i, alto, tipo: tipologia(tipo, alto, data.formato), fuente, nombre, F, visto: !!(F && F.v), rings: rings.map(pts) }));
    for (const [x, z, alto] of data.reemplaza || []) for (const b of this.b) if (enAnillo(x - x0, z - z0, b.rings[0])) { b.oculto = true; b.alto = alto; } // lo dibuja un conjunto
    this.b.forEach((b, i) => {
      let lo = Infinity, s = 0, n = 0; for (const [x, z] of b.rings[0]) { const y = this.cota(x, z); lo = Math.min(lo, y); s += y; n++; }
      b.piso = lo; b.techo = s / n + b.alto + this.alza; b.seed = ((i * 0.61803399) % 1) * 0.98 + 0.01;
      if (F_(b).h) { const f = (b.cub = cubierta(b)); if (f.k !== 'm') { f.q = distancia(f); b.rings[0] = corteDe(b.rings[0], f); } else f.r = b.rings.map((r, h) => this._retira(r, h, 0)); }
      b.puntas = (F_(b).r || []).filter((p) => p[0] === 'C' || p[0] === 'P').map(([k, r, h, , x, z]) => ({ k, r, h, x: x ?? this._centro(b)[0], z: z ?? this._centro(b)[1] }));
    });
    // Donde dos huellas se pisan manda la más alta, que es la que se ve: así nadie queda parado en el techo bajo, dentro de la otra.
    // La rejilla de edificios es más grande que la de capas: cubre también lo que las huellas del borde se salen del rectángulo.
    this.asoma = 0; for (const b of this.b) for (const [x, z] of b.rings[0]) this.asoma = Math.max(this.asoma, -x, -z, x - this.W, z - this.H); // m
    this.em = Math.ceil(this.asoma / R) + 1; this.enx = this.nx + 2 * this.em; this.edif = new Uint16Array(this.enx * (this.nz + 2 * this.em));
    this.b.map((b, i) => i).sort((p, q) => this.b[p].techo - this.b[q].techo || p - q).forEach((i) => this._rellena(this.b[i].rings, this.edif, i + 1, this.em));
    this.cima = this.b.reduce((m, b) => Math.max(m, b.techo + (b.cub ? b.cub.h : 0) + b.puntas.reduce((h, p) => Math.max(h, p.h), 0)), -Infinity);
    const fichas = new Float32Array(this.b.length * TX * 4); for (const b of this.b) ficha(b, fichas);
    this.fich = new THREE.DataTexture(fichas, TX, this.b.length, THREE.RGBAFormat, THREE.FloatType); this.fich.needsUpdate = true;
    this.segs = new Map(); // muros por celda de 8 m, para chocar y para colgar letreros

    const ncx = Math.ceil(this.W / TROZO), ncz = Math.ceil(this.H / TROZO), M = Array.from({ length: ncx * ncz }, () => new Malla());
    const en = (x, z) => M[Math.min(ncz - 1, Math.max(0, Math.floor(z / TROZO))) * ncx + Math.min(ncx - 1, Math.max(0, Math.floor(x / TROZO)))];
    this._suelo(capas, data, en, U); this._edificios(en); this._mobiliario(data, en, U); this._obras(data.obras || [], en);

    const frente = this.b.find((b) => b.nombre === 'Catedral Metropolitana de Santiago de Chile' && F_(b).g?.[0] === 3);
    const detalle = frente ? new Malla() : null;
    if (detalle) catedralFrente(detalle, frente.techo - frente.alto, tono);
    const correo = this.b.find((b) => b.nombre === 'Correo Central');
    if (detalle && correo) correoFrente(detalle, correo.techo - correo.alto, tono);

    // Biblioteca Nacional: fachada propia, en su malla porque queda lejos de la Catedral
    const bib = this.b.find((b) => b.nombre === 'Biblioteca Nacional de Chile'), portada = bib ? new Malla() : null;
    if (portada) bibliotecaFrente(portada, bib.techo - bib.alto, tono, this.cota(1192.6, 939) + this.alza);
    if (portada) bib.F = { ...bib.F, sinLocales: 1 }; // sin locales genéricos (puerta ni rótulo) sobre la fachada

    // --- sombras: rejilla de 2 m con el tope de la sombra (r) y la altura de lo construido (g)
    this.sx = Math.ceil(this.W / SR); this.sz = Math.ceil(this.H / SR); const ns = this.sx * this.sz;
    let y0 = Infinity; for (const b of this.b) y0 = Math.min(y0, b.piso);
    this.y0 = Math.floor(y0) - 2; this.alt = new Float32Array(ns); this.tope = new Float32Array(ns); this.sdat = new Uint16Array(ns * 2);
    for (let j = 0, k = 0; j < this.sz; j++) for (let i = 0; i < this.sx; i++, k++) {
      const x = (i + 0.5) * SR, z = (j + 0.5) * SR, e = this._edif(x, z);
      this.alt[k] = (e ? this._techo(this.b[e - 1], x, z) : this.cota(x, z)) - this.y0; this.sdat[k * 2 + 1] = THREE.DataUtils.toHalfFloat(this.alt[k]);
    }
    this.stex = new THREE.DataTexture(this.sdat, this.sx, this.sz, THREE.RGFormat, THREE.HalfFloatType);
    this.stex.minFilter = THREE.LinearMipmapLinearFilter; this.stex.magFilter = THREE.LinearFilter; this.stex.generateMipmaps = true; this.sol = new THREE.Vector3();

    this.uniforms = { ...env, ...this.sat, uNight: { value: 0 }, uNoise: { value: noise }, uCoreAlb: { value: coreAlb }, uSombra: { value: this.stex }, uFach: { value: this.fich },
      uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uOrig: { value: new THREE.Vector2(x0, z0) }, uTam: { value: new THREE.Vector2(this.sx * SR, this.sz * SR) } };
    const mat = (defines) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, defines, side: THREE.FrontSide });
    this.mats = [mat({ FRAGDEPTH: 1 }), mat({})]; this.env = env; this.tris = 0; this.trozos = [];
    for (const m of M) {
      if (!m.p.length) continue;
      for (let k = 1; k < m.p.length; k += 3) m.p[k] -= this.y0;
      const mesh = new THREE.Mesh(m.geo(), this.mats[1]); mesh.position.set(x0, this.y0, z0); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false;
      this.tris += m.p.length / 9; this.group.add(mesh); this.trozos.push(mesh);
    }
    if (detalle) {
      for (let k = 1; k < detalle.p.length; k += 3) detalle.p[k] -= this.y0;
      this.catedral = new THREE.Mesh(detalle.geo(), this.mats[0]);
      this.catedral.position.set(x0, this.y0, z0); this.catedral.updateMatrixWorld(); this.catedral.matrixAutoUpdate = false;
      this.group.add(this.catedral); this.tris += detalle.p.length / 9;
    }
    if (portada) {
      for (let k = 1; k < portada.p.length; k += 3) portada.p[k] -= this.y0;
      this.biblioteca = new THREE.Mesh(portada.geo(), this.mats[0]);
      this.biblioteca.position.set(x0, this.y0, z0); this.biblioteca.updateMatrixWorld(); this.biblioteca.matrixAutoUpdate = false;
      this.group.add(this.biblioteca); this.tris += portada.p.length / 9;
    }
  }

  // ---------- consultas (coordenadas del mundo, salvo las que empiezan con _) ----------
  dentro(x, z) { return x > this.x0 && z > this.z0 && x < this.x1 && z < this.z1; }
  _alcance(lx, lz) { const m = this.asoma; return lx > -m && lz > -m && lx < this.W + m && lz < this.H + m; } // hasta donde llegan los muros
  cota(lx, lz) { return this.hf.base(lx + this.x0, lz + this.z0); }
  _celda(lx, lz) { const i = Math.floor(lx / R), j = Math.floor(lz / R); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  _capa(lx, lz) { const k = this._celda(lx, lz); return k < 0 ? 0 : this.capa[k]; }
  _edif(lx, lz) { const m = this.em, i = Math.floor(lx / R) + m, j = Math.floor(lz / R) + m; return i < 0 || j < 0 || i >= this.enx || j >= this.nz + 2 * m ? 0 : this.edif[j * this.enx + i]; }
  // Las piletas no se pisan: a ras de suelo, el punto seco más cercano (null si ahí no hay agua).
  seco(x, z, y = -Infinity) {
    const lx = x - this.x0, lz = z - this.z0; if (this._capa(lx, lz) !== 5 || y > this.suelo(x, z) + 1.2) return null;
    for (let d = 0.25; d < 24; d += 0.25) for (let a = 0; a < 24; a++) { const px = lx + Math.cos(a * 0.2618) * d, pz = lz + Math.sin(a * 0.2618) * d, c = this._capa(px, pz); if (c && c !== 5 && !this._edif(px, pz)) return [px + this.x0, pz + this.z0]; }
    return null;
  }
  suelo(x, z) { const c = this._capa(x - this.x0, z - this.z0); return this.hf.base(x, z) + (c === 1 ? 0 : c === 5 ? this.alza - 0.05 : this.alza); }
  edificioEn(x, z) { const e = this._edif(x - this.x0, z - this.z0); return e ? this.b[e - 1] : null; }
  techo(x, z) { const b = this.edificioEn(x, z); return b ? this._techo(b, x - this.x0, z - this.z0) : -Infinity; } // se puede andar por los techos
  _techo(b, lx, lz) { // cota del techo en ese punto: plano, o con la forma de su cubierta, cúpula o aguja
    let y = b.techo; const f = b.cub;
    if (f) {
      if (f.k !== 'm') { const q = Math.min(1, Math.abs(f.q([lx, lz]))); y += f.h * (f.k === 'g' ? 1 - q : Math.sqrt(1 - q * q)); }
      else { let d = f.e; for (const r of f.r) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, az] = r[j], ex = r[i][0] - ax, ez = r[i][1] - az, t = Math.max(0, Math.min(1, ((lx - ax) * ex + (lz - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(lx - ax - ex * t, lz - az - ez * t)); } y += (f.h * d) / f.e; }
    }
    for (const p of b.puntas) { const d = Math.hypot(lx - p.x, lz - p.z) / p.r; if (d < 1) y = Math.max(y, b.techo + p.h * (p.k === 'P' ? 1 - d : Math.sqrt(1 - d * d))); }
    return y;
  }
  via(x, z) { const c = this._capa(x - this.x0, z - this.z0); return c === 1 || c === 3; }
  libre(x, z, r = 0.6) { // ¿cabe un árbol o un poste? (ni edificio ni calzada)
    const lx = x - this.x0, lz = z - this.z0;
    for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this._edif(lx + a, lz + b) || this._capa(lx + a, lz + b) === 1) return false;
    return true;
  }
  _cerca(lx, lz, max, f) { // muro más cercano: { d, x, z, nx, nz, s }
    let best = null, bd = max; const n = Math.ceil(max / 8), ci = Math.floor(lx / 8), cj = Math.floor(lz / 8);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) for (const s of this.segs.get(j * 4096 + i) || []) {
      const t = Math.max(0, Math.min(s.L, (lx - s.ax) * s.dx + (lz - s.az) * s.dz)); if (f && !f(s, s.y0 + ((s.y1 - s.y0) * t) / s.L)) continue; // f(muro, cota de su borde superior ahí)
      const px = s.ax + s.dx * t, pz = s.az + s.dz * t, d = Math.hypot(lx - px, lz - pz);
      if (d < bd) { bd = d; best = { d, x: px, z: pz, nx: s.nx, nz: s.nz, s }; }
    }
    return best;
  }
  // Fachada a la calle más cercana a un local de OSM: dónde colgar su letrero.
  fachada(x, z, ancho) {
    const w = this._cerca(x - this.x0, z - this.z0, 26, (s) => s.pano === 1 && s.L > 2.2); if (!w) return null;
    const s = w.s, half = Math.min(ancho / 2 + 0.2, s.L / 2), t = Math.max(half, Math.min(s.L - half, (w.x - s.ax) * s.dx + (w.z - s.az) * s.dz));
    const px = s.ax + s.dx * t + s.nx * 0.12 + this.x0, pz = s.az + s.dz * t + s.nz * 0.12 + this.z0;
    const b = this.b[s.e], e = F_(b).e; if (e === 0) return { no: 1 };
    const [alto, sale] = e && b.portico && Math.hypot(px - this.x0 - b.portico[0], pz - this.z0 - b.portico[1]) < 8 ? e : [3.35, 0]; // con pórtico, el letrero va sobre él y no detrás de las columnas
    return { L: s.L, x: px + s.nx * sale, z: pz + s.nz * sale, y: this.suelo(px + s.nx, pz + s.nz) + alto, yaw: Math.atan2(s.nx, s.nz) };
  }
  collide(x, z, y, r = 0.38) {
    let lx = x - this.x0, lz = z - this.z0; if (!this._alcance(lx, lz)) return [x, z];
    for (let k = 0; k < 3; k++) {
      let e = this._edif(lx, lz); if (e && y >= this._techo(this.b[e - 1], lx, lz) - 0.9) e = 0; // parado en un techo: cuentan los muros de los vecinos más altos
      const w = this._cerca(lx, lz, e ? 14 : r, (s, tope) => y < tope - 0.9 && (!e || s.e === e - 1)); if (!w) break;
      const din = e || (lx - w.x) * w.nx + (lz - w.z) * w.nz < 0;
      if (din) { lx = w.x + w.nx * (r + 0.01); lz = w.z + w.nz * (r + 0.01); }
      else { const d = Math.max(w.d, 1e-4); lx = w.x + ((lx - w.x) / d) * (r + 0.001); lz = w.z + ((lz - w.z) / d) * (r + 0.001); }
    }
    return [lx + this.x0, lz + this.z0];
  }
  // Vuelo de (x, z) a (qx, qz) a la altura y. Va de a 40 cm, menos que el radio, para no saltarse un muro ni a 180 m/s.
  // Devuelve null si no toca nada; si no, hasta dónde llega y la normal del muro. Fuera del rectángulo (y de los edificios que asoman de él) no interviene.
  vuela(x, z, y, qx, qz, r = 0.8) {
    const m = this.asoma; if (y > this.cima || Math.max(x, qx) < this.x0 - m || Math.min(x, qx) > this.x1 + m || Math.max(z, qz) < this.z0 - m || Math.min(z, qz) > this.z1 + m) return null;
    const alto = (e, x, z) => e && y < this._techo(this.b[e - 1], x, z) - 0.9, muro = (s, tope) => y < tope - 0.9;
    const mal = (x, z) => { if (alto(this._edif(x, z), x, z)) return true; const w = this._cerca(x, z, 0.4, muro); return !!w && (x - w.x) * w.nx + (z - w.z) * w.nz < -0.01; }; // la rejilla es de medio metro: el muro exacto manda
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4)), dx = (qx - x) / n, dz = (qz - z) / n;
    let lx = x - this.x0, lz = z - this.z0, hit = null;
    for (let i = 0; i < n; i++) {
      const px = lx, pz = lz; lx += dx; lz += dz;
      for (let k = 0; k < 4 && this._alcance(lx, lz); k++) {
        const e = this._edif(lx, lz), den = alto(e, lx, lz);
        if (den && y >= this.b[e - 1].techo - 0.9) { hit = { nx: -dx, nz: -dz }; lx = px; lz = pz; break; } // sobre el alero: topó con la pendiente de una cubierta o una cúpula
        const w = this._cerca(lx, lz, den ? 14 : r, muro); if (!w) break;
        const s = w.s, t = (lx - s.ax) * s.dx + (lz - s.az) * s.dz, lado = (lx - w.x) * w.nx + (lz - w.z) * w.nz;
        const din = t > 0 && t < s.L ? lado < 0 : den, d = Math.max(w.d, 1e-4); // en una esquina la normal no dice de qué lado se está
        hit = din || w.d < 1e-4 ? { nx: w.nx, nz: w.nz } : { nx: (lx - w.x) / d, nz: (lz - w.z) / d };
        lx = w.x + hit.nx * (r + 0.001); lz = w.z + hit.nz * (r + 0.001);
      }
      if (hit && (Math.hypot(lx - px, lz - pz) > 1.7 || mal(lx, lz))) {
        if (!mal(px, pz)) { lx = px; lz = pz; break; } // rincón sin salida: se queda donde cabía
        if (mal(lx, lz)) { // ya venía metido en un muro (junto a dos edificios pegados): sale al punto libre más cercano
          let q = null; for (let d = 0.4; d < 16 && !q; d += 0.4) for (let a = 0; a < 16 && !q; a++) { const ax = px + Math.cos(a * 0.3927) * d, az = pz + Math.sin(a * 0.3927) * d; if (!mal(ax, az)) q = [ax, az]; }
          if (q) { [lx, lz] = q; break; }
        }
      }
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
      const e = this._edif(ax + dx * t - this.x0, az + dz * t - this.z0); if (e && this._techo(this.b[e - 1], ax + dx * t - this.x0, az + dz * t - this.z0) > y) return true;
    }
    return false;
  }
  // Si hay un edificio entre el animal y la cámara, la acerca hasta quedar delante del muro.
  despeja(camera, x, y, z) {
    const c = camera.position, dx = c.x - x, dy = c.y - y, dz = c.z - z, L = Math.hypot(dx, dy, dz); if (L < 0.3 || L > 120 || !this._alcance(x - this.x0, z - this.z0)) return;
    for (let d = 0.3; d <= L; d += 0.25) {
      const t = d / L, techo = this.techo(x + dx * t, z + dz * t);
      if (y + dy * t < techo + 0.2) { const k = Math.max(0.12, (d - 0.45) / L); c.set(x + dx * k, y + dy * k, z + dz * k); break; }
    }
    const s = this.collide(c.x, c.z, c.y, 0.45); c.x = s[0]; c.z = s[1]; camera.updateMatrixWorld(); // la rejilla es de medio metro: aquí se separa del muro exacto
  }
  // De una zona recién cargada se quitan las casas-caja del rectángulo y los árboles que caen en muros o calzada, y se
  // agregan los árboles que OpenStreetMap tiene ubicados uno por uno.
  filtraZona(d) {
    if (d.x0 > this.x1 || d.z0 > this.z1 || d.x0 + 4096 < this.x0 || d.z0 + 4096 < this.z0) return d;
    const B = new Float32Array(d.bld.length), T = new Float32Array(d.trees.length + this.arboles.length * 4), g = new Set(), key = (x, z) => Math.floor(x / 5) * 65536 + Math.floor(z / 5); // tipados: sin listas que llenen el recolector
    let m = 0, n = 0;
    for (let k = 0; k < d.bld.length; k += 6) if (!this.dentro(d.bld[k], d.bld[k + 1])) for (let i = 0; i < 6; i++) B[m++] = d.bld[k + i];
    for (const [x, z] of this.arboles) if (x >= d.x0 && z >= d.z0 && x < d.x0 + 4096 && z < d.z0 + 4096 && this.libre(x, z, 0)) {
      const r = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758.5) % 1; T[n++] = x; T[n++] = z; T[n++] = 6 + r * 5; T[n++] = 2.4 + r; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) g.add(key(x + i * 5, z + j * 5));
    }
    for (let k = 0; k < d.trees.length; k += 4) { const x = d.trees[k], z = d.trees[k + 1]; if (!this.dentro(x, z) || (this.libre(x, z, 0.9) && !g.has(key(x, z)))) { T[n++] = x; T[n++] = z; T[n++] = d.trees[k + 2]; T[n++] = d.trees[k + 3]; } }
    return { ...d, bld: B.slice(0, m), trees: T.slice(0, n) };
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
  _tapa(m, rings, y, tipo, seed, up = [0, 1, 0]) { // polígono horizontal (con hoyos); y(x, z) da la cota
    // three quita por su cuenta el vértice de cierre repetido, y con eso corre los índices de los hoyos: se quita antes.
    rings = rings.map((r) => { const a = r[0], b = r[r.length - 1]; return r.length > 1 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r; });
    const V = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), all = rings.flat();
    let T; try { T = THREE.ShapeUtils.triangulateShape(V[0], V.slice(1)); } catch { return; }
    for (const [i0, i1, i2] of T) for (const i of (all[i1][1] - all[i0][1]) * (all[i2][0] - all[i0][0]) > (all[i1][0] - all[i0][0]) * (all[i2][1] - all[i0][1]) ? [i0, i1, i2] : [i0, i2, i1]) { const [x, z] = all[i]; // siempre mirando hacia arriba
      m.v(x, y(x, z), z, up, 0, 0, 0, 0, tipo, seed, 0, 0); }
  }
  _suelo(capas, data, en, U) {
    for (const k in capas) {
      const id = CAPAS.indexOf(k), dy = id === 1 ? 0 : id === 5 ? this.alza - 0.05 : this.alza;
      capas[k].forEach((p, i) => this._tapa(en(p[0][0][0], p[0][0][1]), p, (x, z) => this.cota(x, z) + dy, id, id === 3 && data.paseo_eje ? data.paseo_eje[i] : 0));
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
  _centro(b) { let x = 0, z = 0; for (const p of b.rings[0]) { x += p[0]; z += p[1]; } return [x / b.rings[0].length, z / b.rings[0].length]; }
  _retira(r0, h, d) { // el anillo corrido d metros hacia adentro del edificio, sin sus quiebres menores a 1,5 m
    let r = areaDe(r0) > 0 === (h === 0) ? r0 : r0.slice().reverse(); const o = [];
    for (const p of r) if (!o.length || Math.hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 1.5) o.push(p);
    r = o; const n = r.map((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; });
    return r.map((p, i) => { const a = n[(i + r.length - 1) % r.length], b = n[i], k = d / Math.max(0.45, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] - (a[0] + b[0]) * k, p[1] - (a[1] + b[1]) * k]; });
  }
  // Los lados seguidos de un anillo que forman una misma fachada (también en una esquina curva) comparten módulo: así una pilastra o
  // un quiebre de medio metro no parte las ventanas. Por lado: metros recorridos, largo de la fachada y si es solo el canto de un resalte.
  _corridas(r) {
    const n = r.length, E = r.map((a, i) => { const b = r[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1]; return { L: Math.hypot(dx, dz), a: Math.atan2(dz, dx) }; }), giro = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
    const canto = E.map((e, i) => e.L < 1.3 && giro(e.a, E[(i + n - 1) % n].a) > 0.9 && giro(e.a, E[(i + 1) % n].a) > 0.9), sigue = E.map((e, i) => { let j = (i + n - 1) % n, k = 0; while (canto[j] && k++ < n) j = (j + n - 1) % n; return canto[i] || giro(e.a, E[j].a) < 0.62; });
    let ini = sigue.indexOf(false); if (ini < 0) ini = 0;
    const o = new Array(n); let c = null; for (let k = 0; k < n; k++) { const i = (ini + k) % n; if (!k || !sigue[i]) c = { L: 0, l: [] }; o[i] = { c, u: c.L, canto: canto[i] }; if (!canto[i]) { c.L += E[i].L; c.l.push(i); } }
    return o;
  }
  _edificios(en) {
    this.b.forEach((b, e) => {
      const m = en(b.rings[0][0][0], b.rings[0][0][1]), F = F_(b), f = b.cub, base = b.piso - 0.6, pret = f ? 0 : F.u ? 1.1 : b.alto > 7 ? 0.9 : 0.25, H = b.alto, frentes = [...(F.f || '')].map((k) => RUMBO[k]);
      const cubre = f && f.k !== 'm' ? (x, z) => { const q = Math.min(1, Math.abs(f.q([x, z]))); return f.h * (f.k === 'g' ? 1 - q : Math.sqrt(Math.max(0, 1 - q * q))); } : () => 0;
      const mejor = frentes.map(() => null); // la fachada más larga hacia cada frente: ahí van frontones y puertas
      b.rings.forEach((r0, h) => {
        const r = areaDe(r0) > 0 === (h === 0) ? r0 : r0.slice().reverse(), corr = this._corridas(r); // exterior en un sentido y patios en el otro: la normal siempre mira hacia fuera
        for (let i = 0; i < r.length; i++) {
          const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
          const dx = (bx - ax) / L, dz = (bz - az) / L, n = [dz, 0, -dx], mx = (ax + bx) / 2, mz = (az + bz) / 2, co = corr[i];
          // Hacia dónde mira el paño: otro edificio pegado (medianero, hasta la altura de ese vecino), la vía pública o un patio.
          const vecino = (x, z) => { const v = this._edif(x + n[0] * 0.9, z + n[2] * 0.9); return v && v !== e + 1 ? v : 0; };
          const mira = (x, z) => { for (const d of [1.5, 3, 5]) if (TRANSITABLE[this._capa(x + n[0] * d, z + n[2] * d)]) return 1; else if (this._edif(x + n[0] * d, z + n[2] * d)) break; return 0; };
          const pano = vecino(mx, mz) ? 2 : F.r && F.r[0][0] === 'V' ? 1 : mira(mx, mz), // un cuerpo redondo se dibuja entero como calle
            ya = cubre(ax, az), yb = cubre(bx, bz), top = b.techo + pret, borde = b.techo;
          const fr = frentes.findIndex((k) => k[0] * n[0] + k[1] * n[2] > 0.72), calle = !frentes.length || fr >= 0 ? 1.25 : 1; if (fr >= 0 && h === 0 && !co.canto && (!mejor[fr] || co.c.L > mejor[fr].c.L)) mejor[fr] = { c: co.c, r, n };
          const s = { ax, az, dx, dz, L, nx: n[0], nz: n[2], e, pano, y0: borde + ya, y1: borde + yb };
          for (let t = 0, k0 = -1; t <= L + 4; t += 4) { const q = Math.min(t, L), k = Math.floor((az + dz * q) / 8) * 4096 + Math.floor((ax + dx * q) / 8); if (k !== k0) { const l = this.segs.get(k); if (l) l.push(s); else this.segs.set(k, [s]); k0 = k; } }
          if (b.oculto) continue;
          // La fachada sur de la Real Audiencia la aporta la cuadra de foto; el resto y las colisiones se conservan.
          if (b.nombre === 'Palacio de la Real Audiencia de Santiago' && b.alto === 11 && (n[2] > 0.7 || L < 2)) continue;
          const piso = F.d ? b.techo - H : ((F.f || F.r && F.r[0][0] === 'V') && co.c.l.length > 1 ? (co.c.y ??= co.c.l.reduce((t, i) => t + this.cota(r[i][0], r[i][1]), 0) / co.c.l.length) : this.cota(mx, mz)) + this.alza, // un frente con portada lleva una sola cota: si no, el dibujo se corta en cada quiebre
            v0 = base - piso, v1 = top - piso;
          // Un medianero largo puede tocar a su vecino solo en una parte: se corta donde cambia lo que tiene al frente
          // (vecinos que difieren en menos de 1 m cuentan como uno, para no gastar triángulos). Lo que
          // asoma sobre el techo del vecino lleva ventanas, como un paño a patio (lo resuelve el shader con esa altura).
          const tramos = []; // [desde, hasta, paño]
          const via = [...(F.v_ || '')].some((k) => RUMBO[k][0] * n[0] + RUMBO[k][1] * n[2] > 0.7); // v_: hacia ese lado da a la calle aunque OSM no la dibuje ahí
          if (pano < 2) tramos.push([0, L, pano || via ? calle : 0]);
          else for (let k = 0, N = Math.max(1, Math.round(L / 2)), u0 = null; k < N; k++) {
            const t = ((k + 0.5) * L) / N, x = ax + dx * t, z = az + dz * t, v = vecino(x, z), h = v ? Math.min(b.techo, this.b[v - 1].techo) : -1;
            if (h === u0 || (h >= 0 && u0 >= 0 && Math.abs(h - u0) < 1)) tramos[tramos.length - 1][1] = ((k + 1) * L) / N;
            else { tramos.push([(k * L) / N, ((k + 1) * L) / N, v ? 2 + Math.max(0, h === b.techo ? v1 : h - piso) : via || mira(x, z) ? calle : 0]); u0 = h; }
          }
          for (const [t0, t1, vb] of tramos) {
            const e0 = ya + ((yb - ya) * t0) / L, e1 = ya + ((yb - ya) * t1) / L, y = [[t0, base, v0], [t1, base, v0], [t1, top + e1, v1 + e1], [t0, top + e0, v1 + e0]], u = co.canto ? 0 : co.u;
            for (const j of [0, 2, 1, 0, 3, 2]) { const [t, h, v] = y[j]; m.v(ax + dx * t, h, az + dz * t, n, u + t, v, co.canto ? L : co.c.L, H, 11, e, co.canto ? 1 : 0, vb); }
            if (!co.canto && vb < 2) (b.panos ||= []).push([ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, n[0], n[2], u + t0, co.c.L, piso, vb]); // muros con ventanas (altura_viva.js)
            // Marquesina continua sobre los locales que dan a un paseo (se ve en Ahumada y Huérfanos). Va a más de 4 m: no se choca con ella a pie.
            if (b.local && vb >= 1 && vb < 2 && t1 - t0 > 3 && H > 9 && b.seed * 7 % 1 < 0.75 && this._capa(mx + n[0] * 3, mz + n[2] * 3) === 3) this._voladizo(m, [ax + dx * t0, az + dz * t0], [ax + dx * t1, az + dz * t1], n, piso + b.pb - 0.12, 1.35, 0.34, b.seed * 13 % 1 < 0.55 ? [0.075, 0.075, 0.078] : [0.21, 0.20, 0.18]);
          }
        }
      });
      if (b.oculto) return;
      if (!f || f.k === 'm') this._tapa(m, b.rings, () => b.techo, 10, e);
      if (f && f.k === 'm') {
        const A = b.rings.map((r, h) => this._retira(r, h, 0)), B = b.rings.map((r, h) => this._retira(r, h, f.e));
        A.forEach((r, h) => { const co = this._corridas(r); r.forEach((p, i) => { const q = r[(i + 1) % r.length], P = B[h][i], Q = B[h][(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), en_ = (c) => ((c[0] - p[0]) * (q[0] - p[0]) + (c[1] - p[1]) * (q[1] - p[1])) / L; if (L < 0.05) return; // en_: metros a lo largo del alero
          const s = Math.hypot(f.h, f.e), n = [((q[1] - p[1]) / L) * (f.h / s), f.e / s, (-(q[0] - p[0]) / L) * (f.h / s)], V = [[p, 0, 0], [q, L, 0], [Q, en_(Q), f.h], [P, en_(P), f.h]];
          for (const j of [0, 2, 1, 0, 3, 2]) { const [c, u, v] = V[j]; m.v(c[0], b.techo + v, c[1], n, co[i].u + u, v + (F.d || 0), co[i].c.L, f.h, 11, e, 2, 0); } }); });
        this._tapa(m, B, () => b.techo + f.h, 10, e);
      } else if (f) {
        const k = [-1.01, ...f.cortes, 1.01];
        for (let i = 0; i + 1 < k.length; i++) { const r = mitad(mitad(b.rings[0], f, k[i], 1), f, k[i + 1], -1); if (r.length < 3) continue;
          const alt = (q) => f.h * (f.k === 'g' ? 1 - Math.abs(q) : Math.sqrt(Math.max(0, 1 - q * q))), g = (alt(Math.min(1, k[i + 1])) - alt(Math.max(-1, k[i]))) / ((Math.min(1, k[i + 1]) - Math.max(-1, k[i])) * f.w), s = Math.hypot(1, g);
          this._tapa(m, [r], (x, z) => b.techo + cubre(x, z), 10, e, [(-g * f.nx) / s, 1 / s, (-g * f.nz) / s]); }
      }
      if (b.nombre !== 'Palacio de la Real Audiencia de Santiago') this._remates(m, b, F, mejor);
      if (b.alto > 18 && b.tipo > 4 && !f) { // sala de máquinas y estanque sobre el techo (no en iglesias, palacios ni portales)
        const [cx, cz] = this._centro(b), [p, q] = [b.rings[0][0], b.rings[0][1]], rot = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
        if ([[0, 0], [3, 3], [-3, 3], [3, -3], [-3, -3]].every(([i, j]) => this._edif(cx + i, cz + j) === e + 1)) m.caja(cx, b.techo, cz, 5.5, 3, 4, rot, [0.34, 0.33, 0.31]);
      }
    });
  }
  _cara(m, P, n, c) { for (let i = 1; i + 1 < P.length; i++) { const [a, b, d] = [P[0], P[i], P[i + 1]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], g = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; for (const q of g > 0 ? [a, b, d] : [a, d, b]) m.v(q[0], q[1], q[2], n, 0, 0, 0, 0, 12, c[0], c[1], c[2]); } }
  _voladizo(m, a, b, n, y, d, h, c) {
    const A = [a[0] + n[0] * d, a[1] + n[2] * d], B = [b[0] + n[0] * d, b[1] + n[2] * d];
    this._cara(m, [[a[0], y, a[1]], [b[0], y, b[1]], [B[0], y, B[1]], [A[0], y, A[1]]], [0, -1, 0], c.map((v) => v * 0.8)); this._cara(m, [[a[0], y + h, a[1]], [b[0], y + h, b[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]]], [0, 1, 0], c); this._cara(m, [[A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]]], n, c);
  }
  // Remates vistos en las fotos: F frontón [dónde (0 a 1 de la fachada), ancho, alto, sobre el alero], M mansarda curva del centro, C cúpula
  // y P aguja [radio, alto, color, x, z], O esferas de reloj en las cuatro caras [bajo el techo, radio].
  // Columna de `lados` caras (4: pilastra, delgada contra el muro) entre dos cotas, con basa y capitel más anchos.
  // Con `pie`, un pedestal macizo la lleva desde esa cota (bajo el suelo, por la pendiente) hasta su basa.
  _columna(m, x, z, y0, y1, r, lados, giro, c, pie = null) {
    const liso = lados === 0; if (liso) lados = 4;
    const caja4 = lados === 4, a0 = giro + (caja4 ? Math.PI / 4 : 0), rr = caja4 ? r * 1.41 : r, h = Math.min(0.45, (y1 - y0) * 0.08), fino = caja4 && !liso ? Math.min(1, 0.22 / r) : 1;
    const tramo = (ya, yb, k) => { const p = (i, q) => { const a = (i / lados) * 6.28319 + a0 - giro, s = Math.sin(a) * rr * k, o = Math.cos(a) * rr * k * fino; return [x + Math.cos(giro) * s + Math.sin(giro) * o, q, z - Math.sin(giro) * s + Math.cos(giro) * o]; };
      for (let i = 0; i < lados; i++) { const am = a0 + ((i + 0.5) / lados) * 6.28319; this._cara(m, [p(i, ya), p(i + 1, ya), p(i + 1, yb), p(i, yb)], [Math.sin(am), 0, Math.cos(am)], c); } };
    if (liso) return tramo(y0, y1, 1);
    if (pie !== null && !caja4) { this._columna(m, x, z, pie, y0 + 0.02, r * 1.32, 0, giro, c); this._cara(m, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (Math.cos(giro) * i + Math.sin(giro) * j) * r * 1.32, y0 + 0.02, z + (Math.cos(giro) * j - Math.sin(giro) * i) * r * 1.32]), [0, 1, 0], c); }
    else if (pie !== null) tramo(pie, y0, 1.25);
    tramo(y0, y0 + h, 1.25); tramo(y0 + h, y1 - h, 0.94); tramo(y1 - h, y1, 1.3);
  }
  _urna(m, x, z, y, h, c, an = 1) { // pie, vaso, cuello y remate fino, en seis caras
    const K = [[0.15, 0], [0.15, 0.26], [0.055, 0.32], [0.155, 0.52], [0.05, 0.68], [0.075, 0.76], [0, 1]].map(([a, b]) => [a * an, b]), N = 6;
    for (let i = 0; i < N; i++) { const am = ((i + 0.5) / N) * 6.28319; for (let j = 0; j + 1 < K.length; j++) { const p = (a, q) => [x + Math.cos((a / N) * 6.28319) * h * q[0], y + h * q[1], z + Math.sin((a / N) * 6.28319) * h * q[0]], nr = K[j + 1][1] - K[j][1], ny = K[j][0] - K[j + 1][0], s = Math.hypot(nr, ny), n = [(Math.cos(am) * nr) / s, ny / s, (Math.sin(am) * nr) / s];
      this._cara(m, K[j + 1][0] ? [p(i, K[j]), p(i + 1, K[j]), p(i + 1, K[j + 1]), p(i, K[j + 1])] : [p(i, K[j]), p(i + 1, K[j]), p(i, K[j + 1])], n, c); } }
  }
  // Faja que sobresale alrededor de un cuerpo, con su cara de abajo y la de arriba.
  _cornisa(m, b, y0, y1, sale, c) {
    const r = this._retira(b.rings[0], 0, 0), o = this._retira(b.rings[0], 0, -sale), N = o.length;
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, A = o[i], B = o[j], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, n = [(B[1] - A[1]) / L, 0, -(B[0] - A[0]) / L], p = (q, y) => [q[0], y, q[1]];
      this._cara(m, [p(A, y0), p(B, y0), p(B, y1), p(A, y1)], n, c); this._cara(m, [p(A, y0), p(B, y0), p(r[j], y0), p(r[i], y0)], [0, -1, 0], c); this._cara(m, [p(A, y1), p(B, y1), p(r[j], y1), p(r[i], y1)], [0, 1, 0], c); }
  }
  _remates(m, b, F, mejor) {
    const c = tono(F.c || 'B8B1A2'), cm = tono(F.m || F.c || 'C6BEAD'), y = b.techo, [cx, cz] = this._centro(b);
    for (const R of F.r || []) {
      if (R[0] === 'C' || R[0] === 'P') {
        const [k, r, h, col, x = cx, z = cz] = R, N = 8, K = k === 'P' ? [[1, 0], [0, 1]] : [[1, 0], [0.92, 0.39], [0.71, 0.71], [0.38, 0.92], [0, 1]], cc = tono(col);
        for (let i = 0; i < N; i++) for (let j = 0; j + 1 < K.length; j++) { const p = (a, q) => [x + Math.cos((a / N) * 6.28319) * r * q[0], y + h * q[1], z + Math.sin((a / N) * 6.28319) * r * q[0]], am = ((i + 0.5) / N) * 6.28319, [r0, h0] = K[j], [r1, h1] = K[j + 1], ny = (r0 - r1) * r, nr = (h1 - h0) * h, s = Math.hypot(ny, nr);
          this._cara(m, r1 ? [p(i, K[j]), p(i + 1, K[j]), p(i + 1, K[j + 1]), p(i, K[j + 1])] : [p(i, K[j]), p(i + 1, K[j]), p(i, K[j + 1])], [(Math.cos(am) * nr) / s, ny / s, (Math.sin(am) * nr) / s], cc); }
      } else if (R[0] === 'O') {
        const r = b.rings[0]; r.forEach((p, i) => { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / L, 0, -(q[0] - p[0]) / L], M = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], t = [-n[2], n[0]];
          for (const [rr, d, col] of [[R[2] + 0.18, 0.10, [0.05, 0.05, 0.05]], [R[2], 0.16, [0.42, 0.41, 0.38]]]) this._cara(m, Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * 6.28319; return [M[0] + n[0] * d + t[0] * Math.cos(a) * rr, y - R[1] + Math.sin(a) * rr, M[1] + n[2] * d + t[1] * Math.cos(a) * rr]; }), n, col);
          for (const [w, h, a] of [[0.05, 0.75, 0.5], [0.05, 0.55, 2.2]]) { const ca = Math.cos(a), sa = Math.sin(a), P = (i, j) => { const s = i * w * R[2] * -sa + j * h * R[2] * ca, v = i * w * R[2] * ca + j * h * R[2] * sa; return [M[0] + n[0] * 0.2 + t[0] * s, y - R[1] + v, M[1] + n[2] * 0.2 + t[1] * s]; }; this._cara(m, [P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)], n, [0.03, 0.03, 0.03]); } });
      } else if (R[0] === 'G') this._cornisa(m, b, y - b.alto + R[1], y - b.alto + R[2], R[3], cm);
      else if (R[0] === 'A') { // una columna en cada vértice del cuerpo: torres
        const [, r, a, z] = R, o = this._retira(b.rings[0], 0, -r * 0.55); for (const [px, pz] of o) this._columna(m, px, pz, y - b.alto + a, y - b.alto + z, r, 6, 0, cm);
      } else if (R[0] === 'V') { // galería curva: [V, x, z, grados desde y hasta, losas [desde, hasta, radio de adentro y de afuera], columnas [radio, desde, hasta, grosor, grados], baranda [radio, desde, hasta, pedestales]]
        const [, x, z, a0, a1, losas, cols, [rb, b0, b1, ped]] = R, yb = y - b.alto, N = 24, G = Math.PI / 180, p = (r, a, v) => [x + r * Math.cos(a * G), yb + v, z + r * Math.sin(a * G)];
        for (let i = 0; i < N; i++) { const A = a0 + ((a1 - a0) * i) / N, B = a0 + ((a1 - a0) * (i + 1)) / N, M = ((A + B) / 2) * G, n = [Math.cos(M), 0, Math.sin(M)];
          for (const [v0, v1, r0, r1] of losas) { this._cara(m, [p(r1, A, v0), p(r1, B, v0), p(r1, B, v1), p(r1, A, v1)], n, cm); this._cara(m, [p(r0, A, v0), p(r0, B, v0), p(r1, B, v0), p(r1, A, v0)], [0, -1, 0], cm); this._cara(m, [p(r0, A, v1), p(r0, B, v1), p(r1, B, v1), p(r1, A, v1)], [0, 1, 0], cm); }
          for (const k of [0.17, 0.5, 0.83]) { const g = A + (B - A) * k, d = ((B - A) / 3) * 0.24, q = [p(rb, g - d, b0), p(rb, g + d, b0), p(rb, g + d, b1), p(rb, g - d, b1)]; this._cara(m, q, n, cm); this._cara(m, q, n.map((v) => -v), cm); } }
        for (const [r, v0, v1, g, an] of cols) for (const a of an) { const q = p(r, a, 0); this._columna(m, q[0], q[2], yb + v0, yb + v1, g, 8, Math.PI / 2 - a * G, cm); }
        for (const a of ped) { const q = p(rb, a, 0); this._columna(m, q[0], q[2], yb + b0 - 0.1, yb + b1 + 0.2, 0.3, 0, Math.PI / 2 - a * G, cm); this._urna(m, q[0], q[2], yb + b1 + 0.2, 1.35, cm, 2.2); }
      } else for (const g of mejor) {
        if (!g) continue; const [k, t, w, h, dy = 0] = R, d = t * g.c.L; let P = null, n = g.n, a = 0; // el punto de la fachada a esa distancia
        for (const i of g.c.l) { const p = g.r[i], q = g.r[(i + 1) % g.r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= a + L + 1e-6) { P = [p[0] + ((q[0] - p[0]) * (d - a)) / L, p[1] + ((q[1] - p[1]) * (d - a)) / L]; n = [(q[1] - p[1]) / L, 0, -(q[0] - p[0]) / L]; break; } a += L; } if (!P) continue;
        const tx = [-n[2], n[0]], T = (s, v, o) => [P[0] + tx[0] * s + n[0] * o, y + dy + v, P[1] + tx[1] * s + n[2] * o], s = Math.hypot(h, w / 2);
        if (k === 'K') { // columnas o pilastras a plomo del frente: [K, dónde, [corrimientos], desde, hasta, radio, cuánto salen, lados]
          const [, , , y0, y1, r, sale = 0.5, lados = 8] = R; b.portico = P; for (const s of w) { const q = T(s, 0, sale); this._columna(m, q[0], q[2], y - b.alto + y0, y - b.alto + y1, r, lados, Math.atan2(n[0], n[2]), cm, y0 < 2.5 ? y - b.alto - 1.5 : null); if (y0 < 2.5 && sale > 1.5) this._tope(q[0] - r, q[2], q[0] + r, q[2], 2 * r, y - b.alto - 1, y - b.alto + y1, b.i); }
        } else if (k === 'U') { // copones torneados a plomo del frente: [U, dónde, [corrimientos], desde, alto, cuánto salen]
          const [, , , y0, hu, sale = -0.25] = R; for (const s of w) { const q = T(s, 0, sale); this._urna(m, q[0], q[2], y - b.alto + y0, hu, cm); }
        } else if (k === 'W') { // frontón curvo: [W, dónde, ancho, flecha, dy, cuánto sale]
          this._frontonCurvo(m, P, n, y + dy, w, h, R[5] ?? 0.55, c, cm);
        } else if (k === 'D') { // cuerpo sobre el techo: [D, dónde, ancho, alto, dy, cuánto sale, fondo, vanos]
          const [, , , , , sale = 0.1, fondo = 2, vanos = 0] = R, c4 = (s, o) => [[s, 0, o], [s, h, o]], [A, B, C, E] = [c4(-w / 2, sale), c4(w / 2, sale), c4(w / 2, sale - fondo), c4(-w / 2, sale - fondo)], P4 = (p, q) => [T(...p[0]), T(...q[0]), T(...q[1]), T(...p[1])], lado = [tx[0], 0, tx[1]];
          this._cara(m, P4(A, B), n, c); this._cara(m, P4(B, C), lado, c); this._cara(m, P4(C, E), n.map((v) => -v), c); this._cara(m, P4(E, A), lado.map((v) => -v), c); this._cara(m, [A, B, C, E].map((p) => T(...p[1])), [0, 1, 0], cm); if (dy < 0) this._cara(m, [A, B, C, E].map((p) => T(...p[0])), [0, -1, 0], c);
          for (let i = 0; i < vanos; i++) { const s0 = ((i + 0.5) / vanos - 0.5) * w * 0.86, a = (w * 0.86) / vanos * 0.33, v1 = h * 0.62, arco = (f, o) => [T(s0 - a * f, h * 0.14, o), T(s0 + a * f, h * 0.14, o), ...[0, 0.8, 1.57, 2.34, 3.14].map((g_) => T(s0 + Math.cos(g_) * a * f, v1 + Math.sin(g_) * a * f, o))]; this._cara(m, arco(1.3, sale + 0.04), n, cm); this._cara(m, arco(1, sale + 0.08), n, [0.05, 0.06, 0.075]); }
        } else if (k === 'F') { // tímpano entre cornisas, con fondo hacia el techo
          this._cara(m, [T(-w / 2, 0, 0.12), T(w / 2, 0, 0.12), T(0, h, 0.12)], n, c);
          for (const sg of [-1, 1]) { const nn = [(tx[0] * sg * h) / s, w / 2 / s, (tx[1] * sg * h) / s], e = 0.5; this._cara(m, [T((sg * w) / 2, 0, 0.45), T(0, h, 0.45), T(0, h - e, 0.45), T(sg * (w / 2 - (e * w) / 2 / h), 0, 0.45)], n, cm); this._cara(m, [T((sg * w) / 2, 0, 0.45), T(0, h, 0.45), T(0, h, -2.4), T((sg * w) / 2, 0, -2.4)], nn, cm); }
          this._cara(m, [T(-w / 2, 0, -2.4), T(w / 2, 0, -2.4), T(0, h, -2.4)], n.map((v) => -v), c); this._cara(m, [T(-w / 2, -0.35, 0.45), T(w / 2, -0.35, 0.45), T(w / 2, 0.12, 0.45), T(-w / 2, 0.12, 0.45)], n, cm);
        } else { const o0 = R[5] ?? 0.05, ct = tono(R[6] || F.t || '565C68'), N = 8, q = (i) => { const a = (i / N) * Math.PI; return [-Math.cos(a) * (w / 2), Math.sin(a) ** 0.6 * h]; }; // medio cañón de pizarra al centro del techo
          this._cara(m, Array.from({ length: N + 1 }, (_, i) => T(q(i)[0], q(i)[1], o0)), n, ct); // a plomo del muro: tapa enteras las lucarnas que quedan detrás
          for (let i = 0; i < N; i++) { const [a, b0] = [q(i), q(i + 1)], l = Math.hypot(b0[0] - a[0], b0[1] - a[1]), nv = [-(b0[1] - a[1]) / l, (b0[0] - a[0]) / l]; this._cara(m, [T(a[0], a[1], o0), T(b0[0], b0[1], o0), T(b0[0], b0[1], -8), T(a[0], a[1], -8)], [tx[0] * nv[0], nv[1], tx[1] * nv[0]], ct); }
          this._cara(m, Array.from({ length: N + 1 }, (_, i) => T(q(i)[0], q(i)[1], -8)), n.map((v) => -v), ct); }
      }
    }
  }
  _mobiliario(data, en, U) {
    const l = (k) => { const o = []; for (let i = 0; i < (data[k] || []).length; i += 2) o.push([data[k][i] / U, data[k][i + 1] / U]); return o; };
    const FE = [0.05, 0.055, 0.06], MAD = [0.16, 0.09, 0.045];
    const y = (x, z) => this.cota(x, z) + this.alza;
    this.arboles = l('arboles').map(([x, z]) => [x + this.x0, z + this.z0]);
    for (const [x, z] of l('faroles')) { const m = en(x, z), h = this._capa(x, z) === 3 ? 4.2 : 7.5; m.caja(x, y(x, z), z, 0.13, h, 0.13, 0, FE); m.caja(x, y(x, z) + h, z, 0.42, 0.45, 0.42, 0, [0.62, 0.58, 0.48]); }
    for (const [x, z] of l('semaforos')) { // el nodo de OSM va sobre la calzada: el poste se corre a la vereda más cercana
      let best = null; for (let a = 0; a < 16 && !best; a++) for (let d = 1; d < 14; d += 0.5) { const px = x + Math.cos(a * 0.3927) * d, pz = z + Math.sin(a * 0.3927) * d, c = this._capa(px, pz); if ((c === 2 || c === 3) && !this._edif(px, pz)) { best = [px, pz]; break; } }
      if (best && this._capa(best[0], best[1]) === 3) { // en un paseo peatonal el poste va junto a las fachadas, no al medio
        const w = this._cerca(best[0], best[1], 14, (s) => s.pano === 1), q = w && [w.x + w.nx * 1.8, w.z + w.nz * 1.8]; if (w && w.d > 1.8 && !this._edif(q[0], q[1]) && this._capa(q[0], q[1]) !== 1) best = q;
      }
      if (!best) continue; const [px, pz] = best, m = en(px, pz), g = y(px, pz); (this.semaforos ||= []).push([px + this.x0, pz + this.z0]); // para que la gente (vida.js) los esquive
      m.caja(px, g, pz, 0.12, 3.4, 0.12, 0, FE); m.caja(px, g + 2.5, pz, 0.34, 0.95, 0.3, 0, [0.03, 0.03, 0.03]); const roja = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 < 0.5; // una sola luz encendida; las otras dos, lentes apagados
      m.caja(px, g + 3.16, pz, 0.2, 0.18, 0.36, 0, roja ? [0.6, 0.03, 0.02] : [0.05, 0.012, 0.01]); m.caja(px, g + 2.88, pz, 0.2, 0.18, 0.36, 0, [0.05, 0.035, 0.008]); m.caja(px, g + 2.6, pz, 0.2, 0.18, 0.36, 0, roja ? [0.008, 0.035, 0.014] : [0.02, 0.35, 0.08]);
    }
    for (const [x, z] of l('bancos')) { const m = en(x, z), g = y(x, z); m.caja(x, g + 0.38, z, 1.7, 0.07, 0.45, 0, MAD); m.caja(x - 0.65, g, z, 0.08, 0.38, 0.4, 0, FE); m.caja(x + 0.65, g, z, 0.08, 0.38, 0.4, 0, FE); m.caja(x, g + 0.55, z + 0.22, 1.7, 0.35, 0.05, 0, MAD); }
  }

  _frontonCurvo(m, [x, z], n, y, w, h, sale, c, cm) {
    const N = 10, g = Math.min(0.5, h * 0.35), T = (s, v, o) => [x - n[2] * s + n[0] * o, y + v, z + n[0] * s + n[2] * o], q = (i, e) => { const a = (i / N) * Math.PI; return [-Math.cos(a) * (w / 2 - e), Math.sin(a) ** 0.8 * (h - e)]; };
    this._cara(m, Array.from({ length: N + 1 }, (_, i) => T(...q(i, g), 0.1)), n, c);
    for (let i = 0; i < N; i++) { const [a, d, e, f] = [q(i, 0), q(i + 1, 0), q(i + 1, g), q(i, g)], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nv = [-(d[1] - a[1]) / l, (d[0] - a[0]) / l], N3 = (s) => [-n[2] * nv[0] * s, nv[1] * s, n[0] * nv[0] * s];
      this._cara(m, [T(...a, sale), T(...d, sale), T(...e, sale), T(...f, sale)], n, cm); this._cara(m, [T(...a, sale), T(...d, sale), T(...d, -0.1), T(...a, -0.1)], N3(1), cm); this._cara(m, [T(...f, sale), T(...e, sale), T(...e, 0.05), T(...f, 0.05)], N3(-1), cm); }
  }
  // Bloque redondeado de caras planas; `punta` lo afina hacia arriba como una hoja.
  _bulto(m, x, y, z, rx, h, rz, punta, giro, c) {
    const N = 9, K = 6, p = (i, j) => { const v = j / K, a = (i / N) * 6.28319, k = punta ? Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.14)) ** 0.8 * (1 - v * 0.25) : Math.min(1, 1.85 * (Math.max(0, v * (1 - v)) + 0.02) ** 0.32), b = 1 + 0.10 * Math.sin(i * 2.4 + j * 1.7 + x), s = Math.cos(a) * rx * k * b, o = Math.sin(a) * rz * k * b; return [x + s * Math.cos(giro) + o * Math.sin(giro), y + h * v, z - s * Math.sin(giro) + o * Math.cos(giro)]; };
    this._cara(m, Array.from({ length: N }, (_, i) => p(i, K)), [0, 1, 0], c);
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const A = p(i, j), B = p(i + 1, j), C = p(i + 1, j + 1), D = p(i, j + 1), M = [(A[0] + C[0]) / 2 - x, (A[1] + C[1]) / 2 - y - h / 2, (A[2] + C[2]) / 2 - z], u = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], v = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1, sg = n[0] * M[0] + n[1] * M[1] + n[2] * M[2] < 0 ? -1 : 1; n = n.map((q) => (q / l) * sg); const t = 0.90 + 0.2 * Math.abs(Math.sin(i * 12.9 + j * 7.3 + z)), cc = c.map((q) => q * t); this._cara(m, [A, B, C], n, cc); this._cara(m, [A, C, D], n, cc); }
  }
  // Estorbo angosto para quien anda a pie (columna, reja): cuatro muros alrededor de un segmento de ese grosor.
  _tope(ax, az, bx, bz, g, y0, y1, e) {
    const L = Math.hypot(bx - ax, bz - az), t = [(bx - ax) / L, (bz - az) / L], n = [t[1] * g / 2, -t[0] * g / 2], P = [[ax + n[0], az + n[1]], [bx + n[0], bz + n[1]], [bx - n[0], bz - n[1]], [ax - n[0], az - n[1]]];
    P.forEach((p, i) => { const q = P[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l, s = { ax: p[0], az: p[1], dx, dz, L: l, nx: dz, nz: -dx, e, pano: 9, y0: y1, y1 }, ya = new Set();
      for (let d = 0; d <= l + 4; d += 4) { const u = Math.min(d, l), k = Math.floor((p[1] + dz * u) / 8) * 4096 + Math.floor((p[0] + dx * u) / 8); if (!ya.has(k)) { ya.add(k); const c = this.segs.get(k); if (c) c.push(s); else this.segs.set(k, [s]); } } });
  }
  // Piezas ubicadas una por una con fotos. Cada fila: letra, puntos (m) y medidas; los colores van como en las fachadas.
  // V vano o enchape [x, z, nx, nz, ancho, desde, alto, clase, color, cuánto sale] · B caja contra un muro [x1, z1, x2, z2, desde, hasta, sale, color, desde dónde]
  // R reja [x1, z1, x2, z2, alto, portón] · T toldo [x1, z1, x2, z2, y, sale, caída, color]. Recorriendo de 1 a 2, el lado de afuera queda como en los muros.
  // W frontón curvo [x, z, nx, nz, ancho, desde, flecha, sale, color] · Q marquesina de vidrio en medio punto [x, z, nx, nz, radio, cota del centro, sale] · E escaño [x, z, giro, cuerpos]
  // S quitasol [x, z, lado, color] · M monumento de bloques de granito [x, z, giro].
  _obras(L, en) {
    const y = (x, z) => this.cota(x, z) + this.alza, FE = [0.018, 0.018, 0.02], tinta = (h) => h[0] === '!' ? [1, 3, 5].map((i) => 0.46 * (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) : tono(h); // con ! va el color entero: pintura o lona, no piedra
    const plano = (m, x, z, n, tx, y0, a, b, v0, v1, hw, h, k, c, o) => { const P = [[a, v0], [b, v0], [b, v1], [a, v1]], az = Math.floor(16 * (Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1)) / 40; for (const j of [0, 2, 1, 0, 3, 2]) { const [s, v] = P[j]; m.v(x + tx[0] * s + n[0] * o, y0 + v, z + tx[1] * s + n[2] * o, n, s, v, hw, h, 13 + k + az, c[0], c[1], c[2]); } };
    for (const [k, ...p] of L) {
      if (k === 'V') { const [x, z, nx, nz, an, y0, h, cl, col, sale = 0.06] = p, mg = cl === 0 || cl === 4 || cl === 5 ? 0.27 : 0; plano(en(x, z), x, z, [nx, 0, nz], [-nz, nx], y(x, z) + y0, -an / 2 - mg, an / 2 + mg, y0 > 0.2 ? 0 : -0.5, h + mg, an / 2, h, cl, tinta(col), sale); continue; }
      if (k === 'W') { const [x, z, nx, nz, w, y0, h, sale, col] = p, c = tono(col); this._frontonCurvo(en(x, z), [x, z], [nx, 0, nz], y(x, z) + y0, w, h, sale, c.map((v) => v * 0.92), c); continue; }
      if (k === 'Q') { const [x, z, nx, nz, R, y0, sale] = p, m = en(x, z), Y = y(x, z) + y0, N = 11, T = (a, r, o) => [x + nz * -Math.cos(a) * r * -1 + nx * o, Y + Math.sin(a) * r, z - nx * -Math.cos(a) * r * -1 + nz * o], V = [0.40, 0.42, 0.40];
        for (let i = 0; i < N; i++) for (const [f0, f1, c] of [[0.09, 0.91, V], [-0.09, 0.09, FE]]) { const a = ((i + f0) / N) * Math.PI, b = ((i + f1) / N) * Math.PI, M = (a + b) / 2, r = (T(M, 1, 0)), nn = [r[0] - x, Math.sin(M), r[2] - z], q = [T(a, R, 0.05), T(b, R, 0.05), T(b, R, sale), T(a, R, sale)]; if (b < 0 || a < 0 && i) continue; this._cara(m, q, nn, c); this._cara(m, q, nn.map((v) => -v), c); }
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI, b = ((i + 1) / 14) * Math.PI, q = [T(a, R - 0.05, sale), T(b, R - 0.05, sale), T(b, R + 0.2, sale), T(a, R + 0.2, sale)]; this._cara(m, q, [nx, 0, nz], FE); this._cara(m, q, [-nx, 0, -nz], FE); }
        for (const a of [0, Math.PI]) { const q = T(a, R + 0.05, sale / 2), w = T(a, R + 0.05, 0.12); m.caja(q[0], Y - 0.12, q[2], 0.12, 0.2, sale, Math.atan2(nx, nz), FE); m.caja(w[0], Y - 1.5, w[2], 0.14, 1.5, 0.2, Math.atan2(nx, nz), FE); } continue; }
      if (k === 'E') { const [x, z, giro, N] = p, m = en(x, z), g = y(x, z), w = 2.2, co = Math.cos(giro), si = Math.sin(giro), at = (s, o) => [x + co * s + si * o, z - si * s + co * o], MA = [0.27, 0.125, 0.045];
        for (let i = 0; i < N; i++) { const s = (i - (N - 1) / 2) * w; for (let j = 0; j < 5; j++) { const q = at(s, -0.24 - j * 0.02); m.caja(q[0], g + 0.5 + j * 0.115, q[1], w - 0.05, 0.095, 0.035, giro, MA); } for (let j = 0; j < 3; j++) { const q = at(s, -0.12 + j * 0.16); m.caja(q[0], g + 0.42, q[1], w - 0.05, 0.05, 0.14, giro, MA); } }
        for (let i = 0; i <= N; i++) { const q = at((i - N / 2) * w * 0.985, 0.02), b = at((i - N / 2) * w * 0.985, -0.30); m.caja(q[0], g - 0.1, q[1], 0.09, 0.52, 0.42, giro, FE); m.caja(b[0], g + 0.3, b[1], 0.07, 0.72, 0.05, giro, FE); }
        const a = at((-N * w) / 2, 0), b = at((N * w) / 2, 0); this._tope(a[0], a[1], b[0], b[1], 0.5, g - 1, g + 1.9, 0); continue; }
      if (k === 'S') { const [x, z, w, col] = p, m = en(x, z), g = y(x, z), c = tono(col), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w) / 2, g + 2.45, z + (j * w) / 2]), O = [x, g + 3.15, z]; m.caja(x, g, z, 0.07, 3.1, 0.07, 0, FE);
        P.forEach((q, i) => { const r = P[(i + 1) % 4], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][i], N3 = [n[0] * 0.33, 0.944, n[1] * 0.33]; this._cara(m, [q, r, O], N3, c); this._cara(m, [q, r, O], N3.map((v) => -v), c.map((v) => v * 0.7)); for (const s of [1, -1]) this._cara(m, [q, r, [r[0], r[1] - 0.25, r[2]], [q[0], q[1] - 0.25, q[2]]], [n[0] * s, 0, n[1] * s], c); }); continue; }
      if (k === 'M') { const [x, z, giro] = p, m = en(x, z), g = y(x, z), GR = [0.112, 0.086, 0.070], at = (s, o) => [x + Math.cos(giro) * s + Math.sin(giro) * o, z - Math.sin(giro) * s + Math.cos(giro) * o]; m.caja(x, g - 0.3, z, 5.4, 0.9, 4.2, giro, [0.13, 0.125, 0.12]);
        for (const [s, o, y0, rx, h, rz, pu] of [[-0.35, 0, 0.5, 1.45, 3.1, 1.2, 0], [0.9, -0.1, 0.5, 1.0, 2.7, 1.1, 0], [-0.95, 0.15, 3.1, 1.15, 3.6, 1.15, 0], [-0.15, -0.5, 4.6, 0.5, 3.1, 0.55, 1], [0.7, -0.15, 3.7, 0.72, 2.9, 0.6, 1], [1.15, 0.35, 3.0, 0.45, 0.95, 0.45, 0], [0.45, 0.65, 2.7, 0.5, 1.5, 0.4, 1], [1.55, 0.2, 0.5, 0.55, 2.7, 0.7, 1]]) { const q = at(s, o); this._bulto(m, q[0], g + y0, q[1], rx, h, rz, pu, giro, GR); }
        for (let i = 0; i < 6; i++) { const q = at(-1.85 + i * 0.34, 1.1 - 0.05 * Math.abs(i - 2.5)); m.caja(q[0], g + 3.45, q[1], 0.29, 0.5, 0.5, giro, [0.145, 0.115, 0.095]); } const h = at(-1, 0.75); m.caja(h[0], g + 5.0, h[1], 2.0, 0.22, 0.95, giro, GR);
        const a = at(-2.7, 0), b = at(2.7, 0); this._tope(a[0], a[1], b[0], b[1], 4.2, g - 1, g + 8.7, 0); continue; }
      const [x1, z1, x2, z2, ...q] = p, l = Math.hypot(x2 - x1, z2 - z1), t = [(x2 - x1) / l, (z2 - z1) / l], n = [t[1], 0, -t[0]], cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, m = en(cx, cz), rot = Math.atan2(-t[1], t[0]), g = y(cx, cz);
      if (k === 'B') { const [y0, y1, sale, col, o = 0] = q, d = (sale + o) / 2; m.caja(cx + n[0] * d, g + y0, cz + n[2] * d, l, y1 - y0, sale - o, rot, tinta(col)); }
      else if (k === 'R') { const [h, porton = 0] = q, N = Math.max(1, Math.round(l / (porton ? 2.5 : 2.4)));
        for (let i = 0; i < N; i++) { const a = (i / N) * l, b = ((i + 1) / N) * l, M = (a + b) / 2, X = x1 + t[0] * M, Z = z1 + t[1] * M, w = (b - a) / 2; for (const s of [1, -1]) plano(m, X, Z, [n[0] * s, 0, n[2] * s], [-n[2] * s, n[0] * s], y(X, Z), -w, w, 0, h + 0.02, w, h, porton ? 9 : 8, FE, 0); }
        for (let i = 0; i <= N; i++) { const a = (i / N) * l, X = x1 + t[0] * a, Z = z1 + t[1] * a; m.caja(X, y(X, Z) - 0.2, Z, porton ? 0.1 : 0.06, h + (porton ? 0.35 : 0.26), porton ? 0.1 : 0.06, rot, FE); }
        this._tope(x1, z1, x2, z2, 0.08, g - 1, g + h + 0.9, 0); }
      else if (k === 'T') { const [h, sale, cae, col] = q, c = tinta(col), P = (s, o, v) => [x1 + t[0] * s + n[0] * o, g + v, z1 + t[1] * s + n[2] * o], s = Math.hypot(sale, cae), nn = [(n[0] * cae) / s, sale / s, (n[2] * cae) / s], A = [P(0, 0.05, h), P(l, 0.05, h), P(l, sale, h - cae), P(0, sale, h - cae)], F = [P(0, sale, h - cae - 0.28), P(l, sale, h - cae - 0.28), P(l, sale, h - cae), P(0, sale, h - cae)];
        this._cara(m, A, nn, c); this._cara(m, A, nn.map((v) => -v), c.map((v) => v * 0.6)); this._cara(m, F, n, c); this._cara(m, F, n.map((v) => -v), c.map((v) => v * 0.6)); for (const [u, sg] of [[0, -1], [l, 1]]) for (const d of [1, -1]) this._cara(m, [P(u, 0.05, h), P(u, sale, h - cae), P(u, sale, h - cae - 0.28), P(u, 0.05, h - cae - 0.28)], [t[0] * sg * d, 0, t[1] * sg * d], c); }
    }
  }

  // Altura bajo la cual cada punto queda en sombra: un barrido en el sentido del sol, celda a celda. Generador: entero tomaba decenas de ms.
  *_sombras(d) {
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
          if (i >= 0 && i < n2) { const k = at(pa, i); v += Math.max(alt[k], tope[k]) * (1 - t); }
          if (i + 1 >= 0 && i + 1 < n2) { const k = at(pa, i + 1); v += Math.max(alt[k], tope[k]) * t; }
          tope[at(a, b)] = v - baja;
        }
        if (!(s & 7)) yield;
      }
    }
    for (let k = 0; k < tope.length; k++) { sdat[k * 2] = THREE.DataUtils.toHalfFloat(Math.max(0, Math.min(999, tope[k]))); if (!(k & 4095)) yield; }
    this.stex.needsUpdate = true;
  }
  update(camera, elevation) {
    const c = camera.position, lejos = Math.hypot(Math.max(this.x0 - c.x, 0, c.x - this.x1), Math.max(this.z0 - c.z, 0, c.z - this.z1));
    if (!(this.group.visible = lejos < 60000)) return;
    if (this.catedral) this.catedral.visible = Math.hypot(c.x - this.x0 - 664.3, c.z - this.z0 - 397.85) < 600;
    if (this.biblioteca) this.biblioteca.visible = Math.hypot(c.x - this.x0 - 1192, c.z - this.z0 - 935) < 900;
    this.uniforms.uNight.value = Math.min(1, Math.max(0, (9 - elevation) / 11));
    const s = this.env.uSunDir.value, now = performance.now();
    if (!this.barrido && lejos < 9000 && this.sol.angleTo(s) > 0.012 && now - (this.tSol || -1e9) > 700) {
      if (!this.tSol) this.stex.needsUpdate = true; // la primera vez, mientras se barre: sin sombra, pero con las alturas
      this.sol.copy(s); this.tSol = now; this.barrido = this._sombras(this.sol.clone());
    }
    if (this.barrido) { const fin = performance.now() + turno.pide('sombraCentro', 2, 0.5); let r; do r = this.barrido.next(); while (!r.done && performance.now() < fin); if (r.done) this.barrido = null; }
    for (const m of this.trozos) { const g = m.geometry.boundingSphere, dx = this.x0 + g.center.x - c.x, dy = this.y0 + g.center.y - c.y, dz = this.z0 + g.center.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - g.radius; m.material = this.mats[d < CERCA ? 0 : 1]; }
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
  collide(x, z, y, r) { let p = [x, z]; for (const u of this.zonas) p = u.collide(p[0], p[1], y, r); return (r === undefined && this.seco(p[0], p[1], y)) || p; } // sin radio es el jugador; la cámara sí pasa sobre el agua
  seco(x, z, y) { const u = this._en(x, z); return u && u.seco(x, z, y); }
  vuela(x, z, y, qx, qz, r) { // cada zona corrige el destino que dejó la anterior: así cuentan los muros de dos zonas en un mismo tramo
    let hit = null;
    for (const u of this.zonas) { const h = u.vuela(x, z, y, qx, qz, r); if (h) { hit = h; qx = h.x; qz = h.z; } }
    const s = x === qx && z === qz && this.seco(x, z, y); if (s) hit = { x: s[0], z: s[1], nx: 0, nz: 0 }; // aparecer o caer en una pileta: a la orilla
    return hit;
  }
  tapa(ax, ay, az, bx, by, bz) { return this.zonas.some((u) => u.tapa(ax, ay, az, bx, by, bz)); }
  despeja(camera, x, y, z) { for (const u of this.zonas) u.despeja(camera, x, y, z); }
  filtraZona(d) { return this.zonas.reduce((r, u) => u.filtraZona(r), d); }
  setSat(s) { for (const u of this.zonas) u.setSat(s); }
  update(camera, elevation) { for (const u of this.zonas) u.update(camera, elevation); }
}
