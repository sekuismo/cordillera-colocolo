// La gente de la calle: cómo se ve y cómo se mueve. Dónde camina, cuántos son y sus semillas los pone vida.js, igual que antes.
// Todas las mallas (gente_mallas.js) van en una textura y cada persona se arma con parches de 48 triángulos, así que la gente
// entera, con todos sus accesorios, es una sola orden de dibujo y cada cosa cuesta solo cuando se lleva puesta.
// La pose (huesos, paso, gestos) se calcula en el sombreador de vértices. La misma semilla da siempre la misma persona.
// ?gente=0 deja la figura de antes.
import * as THREE from 'three';
import { armaMallas, NVP, TRIP, CU, CV } from './gente_mallas.js';
import { azar, color } from './vida.js';

export const GENTE = typeof location === 'undefined' || new URLSearchParams(location.search).get('gente') !== '0';

const MAXP = 256, TX = 7, MAXI = 24000, ANCHO = NVP * 3 * 8; // personas, texeles por persona, parches a la vez, ancho de la textura de mallas
// Triángulos de la figura de antes (cerca y lejos de 32 m): la gente nueva no pasa de `tope` veces eso.
const VIEJA = [700, 124];
const NIVEL = { hi: { cerca: 14, medio: 40, tope: 1.48, piso: 12000 }, lo: { cerca: 10, medio: 28, tope: 0.98, piso: 0 } };
// Poses (las mismas cifras en el sombreador).
export const P = { anda: 0, fono: 1, charla: 2, espera: 3, sentado: 4, brazos: 5, barre: 6, empuja: 7, baston: 8, perro: 9, manoD: 10, manoI: 11, bici: 12, pedalea: 13 };

// ---------- sombreadores ----------
export const POSE_GLSL = /* glsl */ `
attribute vec2 aI; // parche y persona
uniform highp sampler2D uMall, uGente;
uniform float uTime;
const float PI = 3.14159265;
vec3 rx(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y + s * v.z, c * v.z - s * v.y); } // lo que cuelga va hacia adelante
vec3 ry(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
vec3 rz(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
vec3 arco(vec3 v, vec3 a, vec3 b) { vec3 k = cross(a, b); float c = dot(a, b); return v * c + cross(k, v) + k * dot(k, v) / max(0.05, 1.0 + c); } // gira v como de a hacia b

struct Cuerpo { float f, ciclo, A, quieto, peso, pose, semilla, grueso, cabeza, lean, brazada, vaiven; float giro, roll; vec3 pelvis; };
const vec3 P0 = vec3(0.0, 0.93, 0.0), C0 = vec3(0.0, 1.07, -0.005), N0 = vec3(0.0, 1.49, 0.0);
vec3 dePelvis(Cuerpo q, vec3 v) { return rz(ry(v, q.giro), q.roll); }
vec3 dePecho(Cuerpo q, vec3 v) { return ry(rx(rz(v, -q.roll * 1.6), -q.lean), -q.giro * 2.3); }
vec3 pechoEn(Cuerpo q, vec3 p) { return q.pelvis + dePelvis(q, C0 - P0) + dePecho(q, p - C0); }

// Lleva el punto p (en reposo) y su normal a donde los deja el hueso h.
void hueso(int h, Cuerpo q, inout vec3 p, inout vec3 n) {
  if (h == 0) { p = q.pelvis + dePelvis(q, p - P0); n = dePelvis(q, n); return; }
  if (h == 1) { p = pechoEn(q, p); n = dePecho(q, n); return; }
  if (h == 2) { // la cabeza: mira alrededor, asiente al conversar, baja la vista al teléfono
    float t = uTime + q.semilla * 90.0, mira = q.quieto * 0.45 * sin(t * 0.31) * sin(t * 0.17), baja = q.lean * 0.25;
    if (q.pose == 1.0) { baja += 0.42; mira = 0.0; }
    if (q.pose == 2.0) { baja += 0.06 * max(0.0, sin(t * 2.1)) * step(0.3, sin(t * 0.47)); mira = 0.22 * sin(t * 0.43); }
    vec3 base = pechoEn(q, N0);
    p = base + rx(ry((p - N0) * q.cabeza, mira), -baja); n = rx(ry(n, mira), -baja); return;
  }
  if (h >= 3 && h <= 8) { // piernas: en el apoyo el tobillo retrocede justo lo que avanza el cuerpo
    int k = (h - 3) / 3, parte = (h - 3) - k * 3; float lado = k == 0 ? -1.0 : 1.0;
    float fr = fract(q.f / (2.0 * PI) + 0.5 * float(k)), u = max(0.0, fr - 0.52) * 2.083333, al = 4.0 * u * (1.0 - u), alza = 0.10 * q.A * al * al;
    vec3 H0 = vec3(lado * 0.088, 0.91, 0.0), K0 = vec3(lado * 0.084, 0.48, 0.004), T0 = vec3(lado * 0.080, 0.07, -0.01);
    vec3 cad = q.pelvis + dePelvis(q, H0 - P0);
    vec3 tob = vec3(lado * (0.080 + 0.018 * q.quieto), 0.0, clamp(q.ciclo * (0.208 - fr + smoothstep(0.52, 1.0, fr)), -0.75, 0.75) - 0.01);
    if (q.pose == 4.0) tob = vec3(lado * 0.13, 0.0, 0.40);
    vec2 d2 = tob.xz - cad.xz; tob.y = max(0.07 + alza, cad.y - sqrt(max(0.0, 0.7040 - dot(d2, d2))));
    if (q.pose == 13.0) { float g = q.f + float(k) * PI; tob = vec3(lado * 0.11, 0.36 + 0.165 * cos(g), 0.165 * sin(g) - 0.05); alza = tob.y; } // el pie va con el pedal
    float punta = q.pose == 4.0 ? 0.0 : clamp((tob.y - 0.07 - alza) / 0.13, 0.0, 0.8);
    vec3 d = tob - cad; float L = min(length(d), 0.839); vec3 e = d / max(0.01, length(d));
    float a = (0.1849 - 0.1681 + L * L) / (2.0 * max(0.05, L)); vec3 polo = normalize(vec3(0.0, 0.0, 1.0) - e * e.z);
    vec3 rod = cad + e * a + polo * sqrt(max(0.0, 0.1849 - a * a)); tob = rod + normalize(tob - rod) * 0.41;
    if (parte == 0) { vec3 a0 = normalize(K0 - H0), a1 = normalize(rod - cad); p = cad + arco(p - H0, a0, a1); n = arco(n, a0, a1); }
    else if (parte == 1) { vec3 a0 = normalize(T0 - K0), a1 = normalize(tob - rod); p = rod + arco(p - K0, a0, a1); n = arco(n, a0, a1); }
    else { float a1 = -punta + 0.20 * q.A * (1.0 - smoothstep(0.0, 0.10, fr)) * step(fr, 0.5) + 0.20 * q.A * smoothstep(0.90, 1.0, fr); p = tob + rx(p - T0, a1); n = rx(n, a1); }
    return;
  }
  if (h >= 9 && h <= 12) { // brazos: al revés de su pierna, con el codo que se dobla
    int k = (h - 9) / 2, parte = (h - 9) - k * 2; float lado = k == 0 ? -1.0 : 1.0, t = uTime + q.semilla * 90.0;
    vec3 S0 = vec3(lado * 0.19, 1.40, -0.006), E0 = vec3(lado * 0.226, 1.11, -0.006), W0 = vec3(lado * 0.242, 0.855, -0.006);
    float cg = cos(q.f + float(k) * PI), a = -q.A * q.brazada * cg, c = 0.16 + q.A * (0.22 + 0.22 * max(0.0, -cg)), b = 0.04 + max(0.0, q.grueso) * 1.4, m = 0.0;
    if (q.quieto > 0.5) { a += 0.02; c += 0.06 * sin(t * 0.7 + float(k) * 2.0); }
    if (q.pose == 1.0 && k == 0) { a = 0.20; c = 1.85; m = 0.55; }
    else if (q.pose == 2.0) { float g = step(0.35, sin(t * 0.47 + float(k) * 2.6)) * q.quieto; a += g * (0.14 + 0.08 * sin(t * 1.9)); c += g * (0.85 + 0.35 * sin(t * 2.7)); m += g * 0.15; }
    else if (q.pose == 4.0) { a = 0.42; c = 0.95; m = 0.2; b = 0.06; }
    else if (q.pose == 5.0) { a = 0.16; b = 0.12 + max(0.0, q.grueso); } // brazos cruzados: el antebrazo va atravesado, abajo
    else if (q.pose == 6.0) { float v = sin(t * 2.6); a = (k == 0 ? 0.30 : 0.55) + 0.16 * v; c = k == 0 ? 0.95 : 0.65; m = 0.75; }
    else if (q.pose == 7.0) { a = 0.46; c = 0.56; m = 0.10; b = 0.03; }
    else if (q.pose == 8.0 && k == 0) { a = 0.20 + 0.12 * q.A * cg; c = 0.45; b = 0.08; }
    else if (q.pose == 9.0 && k == 0) { a = 0.16 + 0.04 * sin(q.f); c = 0.45; b = 0.12; }
    else if ((q.pose == 10.0 && k == 0) || (q.pose == 11.0 && k == 1)) { a *= 0.25; c = 0.12; b = q.cabeza > 1.1 ? 0.80 : 0.24; }
    else if (q.pose == 12.0) { if (k == 0) { a = 0.30; c = 0.75; b = 0.22; } else { a = 0.55; c = 0.95; m = 1.5; b = 0.0; } }
    vec3 U = vec3(lado * sin(b), -cos(a) * cos(b), sin(a) * cos(b)), F = normalize(vec3(lado * (sin(b) * 0.5 - m * 0.5), -cos(a + c), sin(a + c)));
    if (q.pose == 5.0) F = normalize(vec3(-lado * 0.93, k == 0 ? 0.08 : 0.20, k == 0 ? 0.36 : 0.30));
    U = ry(U, -q.giro * 2.3); F = ry(F, -q.giro * 2.3);
    vec3 hom = pechoEn(q, S0 + vec3(lado * max(-0.01, q.grueso * 0.5), 0.0, 0.0));
    if (q.pose == 13.0) { // las manos en el manubrio: el codo se dobla lo justo
      vec3 w = vec3(lado * 0.25, 1.03, 0.25) - hom; float D = min(length(w), 0.545); vec3 e = normalize(w), polo = normalize(vec3(lado * 0.7, -0.7, 0.0) - e * dot(vec3(lado * 0.7, -0.7, 0.0), e));
      float s = (0.0854 - 0.0653 + D * D) / (2.0 * D); vec3 co = e * s + polo * sqrt(max(0.0, 0.0854 - s * s)); U = normalize(co); F = normalize(e * D - co);
    }
    if (parte == 0) { vec3 a0 = normalize(E0 - S0); p = hom + arco(p - S0, a0, U); n = arco(n, a0, U); }
    else { vec3 a0 = normalize(W0 - E0); p = hom + U * length(E0 - S0) + arco(p - E0, a0, F); n = arco(n, a0, F); }
    return;
  }
  if (h == 14 || (h >= 15 && h <= 18)) { // el perro trota a su lado
    if (h >= 15) { int k = h - 15; vec3 eje = vec3(p.x, 0.36, k < 2 ? 0.05 : 0.38); float a = 0.45 * q.A * sin(2.0 * q.f + (k == 0 || k == 3 ? 0.0 : PI)); p = eje + rx(p - eje, a); n = rx(n, a); }
    p.y += 0.012 * q.A * abs(sin(2.0 * q.f)); return;
  }
  if (h == 19) { float a = 0.22 * sin((uTime + q.semilla * 90.0) * 2.6); vec3 eje = vec3(0.0, 1.10, 0.15); p = eje + rz(p - eje, a); n = rz(n, a); return; }
}`;

const vert = (comun) => /* glsl */ `
${comun}
${POSE_GLSL}
varying vec3 vRel, vN; varying vec4 vR; // vR: punto en reposo y la medida a lo largo de la prenda
flat varying vec4 vC0, vC1; flat varying vec4 vD; // colores; material, prendas, largo de manga y de pierna
varying float vSol, vPres;
void main() {
  int v = (int(aI.x) * ${NVP} + gl_VertexID) * 3, per = int(aI.y);
  ivec2 en = ivec2(v % ${ANCHO}, v / ${ANCHO});
  vec4 a = texelFetch(uMall, en, 0), b = texelFetch(uMall, en + ivec2(1, 0), 0), c = texelFetch(uMall, en + ivec2(2, 0), 0);
  vec4 g0 = texelFetch(uGente, ivec2(0, per), 0), g1 = texelFetch(uGente, ivec2(1, per), 0), g2 = texelFetch(uGente, ivec2(2, per), 0), g5 = texelFetch(uGente, ivec2(5, per), 0), g6 = texelFetch(uGente, ivec2(6, per), 0);
  vC0 = texelFetch(uGente, ivec2(3, per), 0); vC1 = texelFetch(uGente, ivec2(4, per), 0);
  float alto = g1.z, zs = 0.6 + 0.4 * alto, mat = c.x;
  Cuerpo q; q.f = g1.x; q.ciclo = g1.y / zs; q.pose = g2.z; q.semilla = g2.w; q.grueso = g2.y; q.cabeza = g5.x; q.lean = g5.y; q.brazada = g6.y; q.vaiven = g6.z;
  q.A = min(1.0, q.ciclo / 1.25); q.quieto = 1.0 - smoothstep(0.02, 0.45, q.A);
  q.peso = q.quieto * clamp(2.2 * sin(uTime * (0.21 + 0.1 * q.semilla) + q.semilla * 40.0), -1.0, 1.0); // cambia el peso de pierna
  q.giro = 0.075 * q.A * cos(q.f); q.roll = 0.030 * q.A * sin(q.f) - 0.050 * q.peso;
  q.pelvis = P0 + vec3(-0.022 * q.vaiven * q.A * sin(q.f) + 0.040 * q.peso, -0.035 * q.A + 0.014 * q.A * cos(2.0 * q.f - 2.6) - 0.008 * q.quieto, 0.0);
  if (q.pose == 4.0) { q.pelvis = vec3(0.0, 0.52, 0.0); q.roll = 0.0; q.lean = -0.08; }
  if (q.pose == 6.0) q.lean += 0.14;
  if (q.pose == 13.0) { q.A = 0.0; q.quieto = 0.0; q.giro = 0.0; q.roll = 0.0; q.lean = 0.52; q.pelvis = vec3(0.0, 1.0, -0.20); } // sentado en la bicicleta
  // En reposo: la contextura engorda o adelgaza, y los bordes de la ropa sobresalen un poco.
  vec3 p = a.xyz, n = b.xyz; float u = c.z, borde = 0.0;
  p += n * q.grueso * c.y; // c.y: cuánto pesa la contextura en ese punto
  int flags = int(vC1.w);
  if (mat == 7.0) borde = u < g5.z ? 0.005 : 0.0;
  else if (mat == 2.0) borde = u < g5.w ? (u > 0.88 ? 0.009 : 0.004) : -0.002;
  else if (mat == 1.0 && a.y > 0.93 && a.y < 1.43) borde = ((flags >> 10) & 3) > 0 ? 0.011 : 0.0;
  p += n * borde;
  vR = vec4(a.xyz, u);
  int hh = int(a.w), h1 = hh / 32, h2 = hh - h1 * 32;
  vec3 p1 = p, n1 = n; hueso(h1, q, p1, n1);
  if (h1 == 20) { vec3 w = vec3(0.244, 0.772, 0.0), nw = vec3(0.0, 1.0, 0.0), w0 = w; hueso(12, q, w, nw); p1 = p + w - w0; } // la bolsa cuelga derecha de la mano
  if (b.w > 0.001 && h2 != h1) { vec3 p2 = p, n2 = n; hueso(h2, q, p2, n2); p1 = mix(p1, p2, b.w); n1 = mix(n1, n2, b.w); }
  p1.y *= alto; p1.xz *= zs;
  float co = cos(g0.w), si = sin(g0.w);
  vRel = g0.xyz + vec3(co * p1.x + si * p1.z, p1.y, co * p1.z - si * p1.x); vN = vec3(co * n1.x + si * n1.z, n1.y, co * n1.z - si * n1.x);
  vD = vec4(mat, vC1.w, g5.z, g5.w); vSol = g2.x; vPres = g1.w;
  gl_Position = g1.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : hondo(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0), 0.997);
}`;

// Cómo va vestida y la cara. Prendas (bits de vD.y): 0-2 arriba (polera, camisa, camisa de oficina, fútbol, vestido, tirantes),
// 3-4 abajo (jeans, pantalón, shorts, falda), 5 mochila, 6 cartera cruzada, 7 lentes, 8 barba, 9 sandalias, 10-11 chaleco.
const frag = (atmos, luz, trama) => /* glsl */ `
${atmos}
${luz}
${trama}
uniform float uNoche;
varying vec3 vRel, vN; varying vec4 vR;
flat varying vec4 vC0, vC1; flat varying vec4 vD;
varying float vSol, vPres;
vec3 tono(float v) { vec3 c = vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0; return c * c; }
float mancha(vec2 p, vec2 c, vec2 r) { float d = length((p - c) / r); return 1.0 - smoothstep(0.75, 1.0 + fwidth(d) * 0.7, d); }
void main() {
  trama(vPres);
  float d = length(vRel), m = floor(vD.x + 0.5); int F = int(vD.y + 0.5), arriba = F & 7, abajo = (F >> 3) & 3, chaleco = (F >> 10) & 3;
  vec3 top = tono(vC0.x), bot = tono(vC0.y), pelo = tono(vC0.z), piel = tono(vC0.w), zap = tono(vC1.x), cosa = tono(vC1.y), otro = tono(vC1.z);
  float x = vR.x, y = vR.y, z = vR.z, ax = abs(x), u = vR.w;
  vec3 col = piel;
  if (m == 1.0) {
    float cintura = arriba == 1 || arriba == 2 ? 1.012 : 0.950;
    col = top;
    if (y < cintura && arriba != 4) { col = bot; if (arriba == 1 || arriba == 2) col = y > 0.975 ? vec3(0.012, 0.009, 0.007) : bot; }
    else if (y < cintura + 0.014 && arriba != 4) col = top * 0.72; // basta de la polera
    if (arriba == 4) col *= 1.0 - 0.3 * step(abs(y - 1.04), 0.012);
    float cuello = y - 1.452;
    if (arriba == 1 || arriba == 2) {
      if (z > 0.0 && y > 1.375 && ax < (y - 1.375) * 0.55) col = piel; // escote en V
      else if (y > 1.425 && ax < 0.085) col = top * 1.25 + 0.012; // cuello de camisa
      else if (z > 0.0 && ax < 0.007 && y > cintura + 0.03) col *= 0.6; // botones
      if (y > 1.482 && ax < 0.066) col = piel;
    } else if (arriba == 5) {
      if (y > 1.385 - 0.02 * step(0.0, z) || (y > 1.33 && ax > 0.135)) col = ax > 0.075 && ax < 0.105 && y < 1.46 ? top : piel;
    } else {
      float borde_ = z > 0.0 ? -0.014 + 3.0 * x * x : 0.006; // escote redondo
      if (cuello > borde_ && ax < 0.066) col = piel;
      else if (cuello > borde_ - 0.015 && ax < 0.080) col = arriba == 3 ? otro : top * 0.68;
    }
    if (chaleco > 0 && y > 0.985 && y < 1.425 && !(z > 0.0 && ax < (y - 1.30) * 0.5) && ax < 0.175) {
      col = chaleco == 1 ? vec3(0.36, 0.50, 0.012) : chaleco == 2 ? vec3(0.62, 0.16, 0.006) : vec3(0.014, 0.016, 0.022);
      if (chaleco < 3 && (abs(y - 1.09) < 0.016 || abs(y - 1.17) < 0.016)) col = vec3(0.42, 0.43, 0.42);
      if (z > 0.0 && ax < 0.006) col *= 0.4;
    }
    if ((F & 32) != 0 && z > 0.0 && abs(ax - 0.105) < 0.016 && y > 1.10) col = cosa * 0.6; // tirantes de la mochila
    if ((F & 64) != 0 && y > 0.98 && y < 1.46 && abs(x * 0.93 - (y - 1.21) * 0.70) < 0.011) col = cosa * 0.5;
  } else if (m == 7.0) {
    col = u < vD.z ? (u > vD.z - 0.045 ? (arriba == 3 ? otro : top * 0.72) : top) : piel;
  } else if (m == 2.0) {
    col = u < vD.w ? bot : piel;
    if (u < vD.w) { if (u > vD.w - 0.028) col *= 0.72; if (abajo == 0) col *= 0.92 + 0.22 * smoothstep(0.03, 0.09, z) * (1.0 - smoothstep(0.55, 0.95, u)); }
    else if (u > 0.93 && (F & 512) == 0) col = vec3(0.30, 0.30, 0.29); // calcetín
  } else if (m == 3.0) {
    col = zap; if ((F & 512) != 0) col = abs(z - 0.075) < 0.018 || abs(z + 0.01) < 0.012 ? zap : piel;
    if (y < 0.022) col = (F & 512) != 0 ? zap * 0.5 : mix(vec3(0.36, 0.35, 0.33), zap, 0.18);
  } else if (m == 6.0) {
    if ((F & 256) != 0 && y < 1.553 && z > 0.02) col = mix(piel, pelo, 0.62);
    float cerca = 1.0 - smoothstep(16.0, 30.0, d);
    if (z > 0.045 && cerca > 0.0) {
      vec2 q = vec2(ax, y);
      col = mix(col, col * 0.80, mancha(q, vec2(0.031, 1.597), vec2(0.020, 0.012)) * cerca); // cuenca
      col = mix(col, vec3(0.020, 0.012, 0.010), mancha(q, vec2(0.030, 1.596), vec2(0.0100, 0.0048)) * cerca);
      col = mix(col, pelo * 0.8, mancha(q, vec2(0.031, 1.616), vec2(0.021, 0.0045)) * cerca * 0.85);
      col = mix(col, col * 0.72, mancha(q, vec2(0.0, 1.553), vec2(0.015, 0.006)) * cerca);
      col = mix(col, piel * vec3(0.72, 0.42, 0.40), mancha(q, vec2(0.0, 1.529), vec2(0.022, 0.0055)) * cerca);
    }
    if ((F & 128) != 0 && z > 0.0 && abs(y - 1.597) < 0.013) { if (ax > 0.011 && ax < 0.058 && z > 0.05) col = vec3(0.008, 0.010, 0.014); else if (abs(y - 1.603) < 0.004) col = vec3(0.01); }
  } else if (m == 5.0) col = pelo * (0.82 + 0.36 * fract(sin(floor(atan(x, z) * 26.0) * 12.9898) * 43758.5453));
  else if (m == 8.0) col = (arriba == 4 ? top : bot) * (0.9 + 0.2 * step(0.5, fract(atan(x, z) * 3.0))) * (y < 0.585 ? 0.75 : 1.0);
  else if (m == 9.0) col = cosa;
  else if (m == 10.0) col = vec3(0.012, 0.012, 0.013);
  else if (m == 11.0) col = vec3(0.17, 0.18, 0.19);
  else if (m == 12.0) col = otro;
  else if (m == 13.0) col = cosa * 0.85;
  else if (m == 14.0) col = u > 0.9 ? vec3(0.012) : otro;
  else if (m == 15.0) { float k = fract(u * 7.31); col = k < 0.2 ? vec3(0.34, 0.03, 0.02) : k < 0.4 ? vec3(0.45, 0.32, 0.03) : k < 0.6 ? vec3(0.03, 0.14, 0.30) : k < 0.8 ? vec3(0.45, 0.43, 0.38) : vec3(0.10, 0.20, 0.05); if (u > 0.85 && u < 0.95) col = vec3(0.20, 0.13, 0.05); }
  else if (m == 16.0) col = vec3(0.10, 0.075, 0.05);
  vec3 N = normalize(vN);
  float hondo_ = 1.0;
  if (m == 2.0 || m == 8.0) hondo_ = 0.86 + 0.14 * smoothstep(0.0, 0.5, y);
  if (m == 1.0 && ax > 0.13 && y < 1.35) hondo_ = 0.85; // axila y costado
  gl_FragColor = vec4(applyFog(alumbra(col * hondo_, N, vSol * sombraDe(vRel)) + vec3(1.0, 0.70, 0.38) * (col * 0.55 + 0.004) * uNoche * (0.75 + 0.25 * N.y), cameraPosition.y, vRel, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- paletas (colores como se ven; verano en Santiago, apagados) ----------
const HEX = {
  polera: ['E9E7E1', 'E9E7E1', '23252A', '23252A', '8D9093', '2F3E57', '2F3E57', '6E2F31', '4E6355', 'B7AD99', '54718F', 'A45A45', 'C99A9C', '3F4045', 'D8CFB8', '7C7A52', '87A0AE'],
  camisa: ['EDEBE6', 'EDEBE6', 'A9C0D6', '8FA6BF', 'C7B8A0', '39465C', 'D9D4CA', '7A8B7D', 'B98C86', '50545C'],
  futbol: ['B5232A', 'EDEDEA', '1F4C9A', '1D6B45', 'D9A21E', '17181C', '6DA2D2', '7A1F3D'],
  vestido: ['A8483A', '2F3E57', '1F2124', '5B6A3E', 'C9A24A', '8A4F6A', '3E6F7F', 'D7CFC0'],
  jeans: ['2F3F5C', '3E557A', '56708F', '26324A', '1F232C', '6E86A3'],
  pantalon: ['1D1F22', '33363A', '2C3345', '8C8470', '6B6355', '55504A', 'A2977E'],
  short: ['B7AD99', '6B6355', '26324A', '33363A', '56708F', '4F5A45', '1D1F22', '8D9093'],
  falda: ['1D1F22', '2F3F5C', '6B6355', 'B7AD99', '5A3A44', '3E5547', '56708F'],
  zapato: ['E8E6E0', 'E8E6E0', '17181A', '17181A', '8A8D91', '6B4B33', '2F3A55', '8E2E2E', 'C9B99A'],
  cosa: ['17181A', '17181A', '2B3348', '54585E', '6B5A45', '4E5A40', '6E2F31', '8C8470', 'B7A078'],
  pelo: ['17120F', '17120F', '241A14', '241A14', '2E2018', '3B2A1D', '5A4632', '120F0E', '6E4A2C', '8A6A44'],
  cana: ['8F8B86', 'B8B4AE', '6B6560'],
  piel: ['C99B7C', 'B98663', 'A87250', 'DDB397', '8E5E40', 'CFA283', 'BF8F6E'],
  perro: ['6B4B2E', '23201D', 'B89263', 'D9D2C4', '77716A', '8A5A33'],
  casco: ['E8E6E0', 'D9A21E', 'D9A21E', '2F5C8F', 'B5232A'],
  cajon: ['C4571C', '2E7D4F', 'B5232A', 'D9A21E', '2F5C8F'],
  trim: ['EDEDEA', '17181C', 'D9A21E', 'EDEDEA'],
};

export class Gente {
  constructor({ vida, env, uNoche, comun, atmos, luz, trama, liviano }) {
    this.vida = vida; this.liviano = !!liviano; this.nivel = NIVEL[liviano ? 'lo' : 'hi'];
    this.C = Object.fromEntries(Object.entries(HEX).map(([k, l]) => [k, l.map(color)]));
    const g = new THREE.InstancedBufferGeometry(), idx = [], W = CU + 1;
    for (let j = 0; j < CV; j++) for (let i = 0; i < CU; i++) { const o = j * W + i; idx.push(o, o + 1, o + W + 1, o, o + W + 1, o + W); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NVP * 3), 3)); g.setIndex(idx);
    this.aI = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 2), 2); this.aI.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', this.aI); g.instanceCount = 0;
    const tex = (w, h, d) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.datos = new Float32Array(TX * MAXP * 4); this.tGente = tex(TX, MAXP, this.datos);
    this.uMall = { value: tex(1, 1, new Float32Array(4)) };
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...env, uNoche, uMall: this.uMall, uGente: { value: this.tGente } }, vertexShader: vert(comun), fragmentShader: frag(atmos, luz, trama), side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.name = 'gente';
    this.piezas = null; this.obra = null; this.puede = false; this.ms = 0; this.armadaEn = 0; this.t = 0;
    this.q = []; this.n = 0; this.d = new Float32Array(MAXP); this.x = new Float32Array(MAXP * 4); // los de este cuadro
    this.tri = 0; this.radios = [0, 0];
    this.puntos = []; this.puntosT = -1; this.puntosX = 1e9; this.puntosZ = 1e9; this.objetos = null;
    this.hijos = []; this.padres = [];
  }
  // Las mallas se arman de a pasos, y solo desde que aparece el botón de jugar.
  _arma() {
    if (!this.puede) { const b = document.getElementById('start'); this.puede = !!b && !b.hidden; if (!this.puede) return; }
    const t0 = performance.now();
    if (!this.obra) { this.obra = armaMallas(); this.armadaEn = t0; }
    do {
      const r = this.obra.next();
      if (r.done) {
        const { d, parches, piezas } = r.value, filas = Math.ceil((parches * NVP * 3) / ANCHO), D = new Float32Array(ANCHO * filas * 4); D.set(d);
        const t = new THREE.DataTexture(D, ANCHO, filas, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
        this.uMall.value.dispose(); this.uMall.value = t; this.piezas = piezas; this.obra = null; break;
      }
    } while (performance.now() - t0 < 4);
    this.ms += performance.now() - t0;
  }

  // ---------- quién es ----------
  // Todo sale de la semilla de la persona, con un sorteo aparte: vida.js sigue sacando los mismos números que antes.
  viste(g) {
    const r = azar(g.s ^ 0x5eed17), de = (l) => l[Math.floor(r() * l.length)], C = this.C;
    const fem = !!g.mujer, nino = !!g.nino, edad = r(), joven = !nino && edad < 0.09, mayor = !nino && edad > 0.85;
    const z = this.vida._zona(g.x, g.z), paseo = this.vida._en(g.x, g.z) === 2, centro = z && z.n === 'centro';
    let rol = null; const q = r();
    if (!nino && !joven) {
      if (q < 0.012 && !mayor) rol = 'guardia';
      else if (q < 0.022 && !mayor && (centro || paseo)) rol = 'barrendero';
      else if (q < 0.048 && !mayor) rol = 'maestro';
      else if (q < 0.068 && !mayor) rol = 'reparto';
      else if (q < 0.092 && paseo && centro) rol = 'vendedor';
      else if (q < 0.115 && !mayor) rol = 'coche';
      else if (q < 0.155) rol = 'perro';
    }
    if (mayor && !rol && r() < 0.3) rol = 'baston';
    const oficina = !nino && !joven && r() < (centro ? 0.28 : 0.12);
    // prendas
    const s = r(); let arriba, abajo, cArriba, cAbajo;
    if (oficina) { arriba = r() < 0.6 ? 2 : 1; abajo = 1; cArriba = de(C.camisa); cAbajo = de(C.pantalon); }
    else {
      if (fem) arriba = s < 0.44 ? 0 : s < 0.58 ? 1 : s < 0.75 ? 5 : s < 0.90 ? 4 : s < 0.94 ? 3 : 0; else arriba = s < 0.58 ? 0 : s < 0.76 ? 1 : s < 0.88 ? 3 : 0;
      if (arriba === 4 && (nino ? r() < 0.4 : false)) arriba = 0;
      cArriba = de(arriba === 1 ? C.camisa : arriba === 3 ? C.futbol : arriba === 4 ? C.vestido : C.polera);
      const b = r();
      abajo = arriba === 4 ? 3 : fem ? (b < 0.44 ? 0 : b < 0.60 ? 1 : b < 0.82 ? 2 : 3) : (b < 0.52 ? 0 : b < 0.68 ? 1 : 2);
      if (mayor && abajo === 2 && r() < 0.7) abajo = 1;
      cAbajo = de([C.jeans, C.pantalon, C.short, C.falda][abajo]);
      if (arriba === 4) cAbajo = cArriba;
    }
    const manga = arriba === 5 || arriba === 4 ? 0.0 : arriba === 2 ? (r() < 0.5 ? 0.95 : 0.52) : arriba === 1 ? 0.42 : 0.34 + r() * 0.06;
    const pierna = arriba === 4 || abajo === 3 ? 0.04 : abajo === 2 ? (fem ? 0.30 + r() * 0.16 : 0.46 + r() * 0.10) : 0.975;
    // pelo
    const k = r(); let corte, moño = null;
    if (fem) { corte = k < 0.34 ? 'largo' : k < 0.54 ? 'melena' : k < 0.70 ? 'corto' : k < 0.80 ? 'rizado' : 'corto'; if (k >= 0.80) moño = k < 0.91 ? 'cola' : 'mono'; }
    else { corte = k < 0.45 ? 'corto' : k < 0.66 ? 'volumen' : k < 0.82 ? 'rapado' : k < 0.90 ? 'rizado' : k < 0.95 ? 'melena' : 'corto'; if (k >= 0.95) moño = 'mono'; if (mayor && r() < 0.45) { corte = 'calvo'; moño = null; } }
    const jockey = r() < (rol === 'barrendero' ? 0.8 : fem ? 0.06 : 0.16), casco = rol === 'maestro' || (rol === 'reparto' && r() < 0.55);
    // cosas que lleva
    const libre = !rol || rol === 'perro', mochila = rol === 'reparto' ? false : libre && r() < (joven || nino ? 0.45 : 0.2), cartera = libre && !mochila && !nino && r() < (fem ? 0.34 : 0.08);
    const bolsa = !rol && !nino && r() < 0.14, lentes = !nino && r() < 0.2, audi = !rol && !jockey && r() < 0.09, barba = !fem && !nino && !joven && r() < 0.24, sandalias = !rol && (fem ? r() < 0.22 : r() < 0.05);
    const fono = !nino && !rol && !bolsa && r() < 0.09, cruza = r() < 0.3, bici = rol === 'reparto' && r() < 0.45;
    const chaleco = rol === 'guardia' ? 3 : rol === 'maestro' ? 2 : rol === 'barrendero' ? (r() < 0.5 ? 1 : 2) : 0;
    const flags = arriba | (abajo << 3) | (mochila ? 32 : 0) | (cartera ? 64 : 0) | (lentes ? 128 : 0) | (barba ? 256 : 0) | (sandalias ? 512 : 0) | (chaleco << 10);
    const L = {
      sexo: fem ? 'm' : 'h', rol, corte, mono: moño, jockey: jockey && !casco, casco, mochila, cartera, bolsa, audi, bici, falda: abajo === 3 || arriba === 4, telefono: fono, cruza,
      c: [cArriba, cAbajo, mayor && r() < 0.8 ? de(C.cana) : de(C.pelo), de(C.piel), de(C.zapato), rol === 'guardia' ? C.cosa[0] : rol === 'reparto' ? de(C.cajon) : de(C.cosa), casco ? de(C.casco) : rol === 'perro' ? de(C.perro) : de(C.trim), flags],
      manga, pierna, cabeza: nino ? 1.20 : joven ? 1.06 : 1.0, lean: (mayor ? 0.16 + r() * 0.12 : rol === 'coche' ? 0.09 : 0.015 + r() * 0.05), brazada: 0.22 + r() * 0.22, vaiven: 0.5 + r() * 0.9,
      escala: joven ? 0.93 : mayor ? 0.97 : 1, semilla: r(), grueso: (g.ancho - 1.02) * 0.11 - (joven ? 0.006 : 0),
      edad: nino ? 'niño' : joven ? 'joven' : mayor ? 'mayor' : 'adulto', p: [null, null, null], v: null,
    };
    g.q = L; g.est = null; g.hasta = 0; g.proxima = this.t + 1 + r() * 6; g.latido = this.t; g.pasoBase = g.paso * (mayor ? 0.8 : 1); g.paso = g.pasoBase; g.guia = null; g.hijo = null; g.mano = 0; g.tx = g.tz = 0; g.punto = null;
    // Quien trabaja parado se queda donde nació, mirando hacia donde hay más espacio.
    if (rol === 'guardia' || rol === 'vendedor') { g.est = 'puesto'; g.hasta = 1e9; g.para = 1e9; let m = -1; for (let a = 0; a < 8; a++) { const t = a * 0.7854, l = this.vida._tramo(g.x, g.z, Math.sin(t), Math.cos(t), 6); if (l > m) { m = l; g.dir = g.yaw = t; } } if (rol === 'vendedor') L.carro = L.semilla < 0.4; }
    if (rol === 'barrendero') g.paso = g.pasoBase *= 0.45;
    if (rol === 'coche' || rol === 'baston') g.paso = g.pasoBase *= 0.85;
    // Cada niño busca un adulto cercano que lo lleve.
    const par = (nin, adu) => { nin.guia = adu; adu.hijo = nin; };
    const sirve = (a) => a.q && !a.hijo && !a.q.rol && a.q.edad === 'adulto' && !a.q.bolsa && !a.q.telefono, cerca = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 16;
    if (nino) { const a = this.vida.gente.find((o) => o !== g && sirve(o) && cerca(o, g)); if (a) par(g, a); }
    else if (sirve(g)) { const h = this.vida.gente.find((o) => o !== g && o.q && o.q.edad === 'niño' && !o.guia && cerca(o, g)); if (h) par(h, g); }
  }

  // Las piezas de cada nivel, una sola vez por persona.
  _piezas(L) {
    const M = this.piezas, x = L.sexo, de = (n) => (M[n] ? M[n] : [0, 0]);
    const arma = (nivel) => {
      const l = [];
      if (nivel === 2) { const [o, k] = de('lejos'); l.push([o, this.liviano ? k - 1 : k]); if (L.falda) l.push(de('faldaLejos')); } // en liviana, de lejos sin el parche de los brazos
      else {
        const u = nivel ? '1' : '';
        l.push(de(x + nivel)); if (!L.casco) l.push(de(L.corte + u));
        if (L.falda) l.push(de(nivel ? 'faldaLejos' : 'falda'));
        if (L.mono) l.push(de(L.mono)); if (L.jockey) l.push(de('jockey')); if (L.casco) l.push(de('casco')); if (L.audi && !nivel) l.push(de('audifonos'));
        if (L.cartera) l.push(de('cartera')); if (L.bolsa) l.push(de('bolsa')); if (L.telefono && !nivel) l.push(de('telefono'));
        if (L.rol === 'baston') l.push(de('baston')); if (L.rol === 'barrendero') l.push(de('escoba'));
      }
      if (L.mochila && nivel < 2) l.push(de('mochila'));
      if (L.rol === 'reparto') { l.push(de(nivel < 2 ? 'cajon' : 'cajonLejos')); if (L.bici && nivel < 2) l.push(de('bici')); }
      if (L.rol === 'coche') l.push(de(nivel < 2 ? 'coche' : 'cocheLejos'));
      if (L.rol === 'vendedor' && nivel < 2) l.push(de(L.carro ? 'carrito' : 'pano'));
      if (L.rol === 'perro' && nivel < 2) l.push(de(nivel ? 'perroLejos' : 'perro'));
      let n = 0; for (const [, k] of l) n += k; const a = new Float32Array(n); let i = 0; for (const [o, k] of l) for (let j = 0; j < k; j++) a[i++] = o + j; return a;
    };
    L.p = [arma(0), arma(1), arma(2)]; L.v = M;
  }

  // ---------- conducta ----------
  // Puntos de interés cerca de la cámara (bancas, semáforos y paraderos): se juntan cada par de segundos.
  _junta(cx, cz) {
    const V = this.vida, P_ = this.puntos; if (this.t < this.puntosT && Math.abs(cx - this.puntosX) + Math.abs(cz - this.puntosZ) < 30) return;
    this.puntosT = this.t + 3; this.puntosX = cx; this.puntosZ = cz;
    const antes = new Map(P_.map((p) => [p.k, p])); P_.length = 0;
    const pon = (x, z, tipo, fx, fz) => { if (Math.abs(x - cx) > 110 || Math.abs(z - cz) > 110) return; const k = tipo + ':' + Math.round(x * 2) + ':' + Math.round(z * 2); P_.push(antes.get(k) || { k, x, z, tipo, fx, fz, ocupa: [null, null] }); };
    for (const [x, z, r] of V.postes) if (r > 0.5) pon(x, z, 'banca', 0, -1);
    if (this.objetos) for (const [, l] of this.objetos.celdas) for (let i = 0; i < l.length; i += 5) if (l[i + 2] === 7 && !this.objetos.ocultos.has(l[i] * 1e6 + l[i + 1])) pon(l[i], l[i + 1], 'banca', -Math.sin(l[i + 3]), -Math.cos(l[i + 3]));
    for (const u of V.urban ? V.urban.zonas : []) for (const [x, z] of u.semaforos || []) pon(x, z, 'cruce', 0, 0);
    for (const e of V.autos.red || []) for (const s of e.par || []) { let a = 0; for (let k = 1; k < e.P.length; k++) { const p = e.P[k - 1], q = e.P[k], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (a + l >= s) { const t = (s - a) / (l || 1); pon(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 'paradero', 0, 0); break; } a += l; } }
  }
  _libre(o) { return o.q && !o.est && !o.guia && !o.hijo && !o.q.rol && o.para <= 0 && !o.fuera; }
  _suelta(g) {
    if (g.punto) { for (let i = 0; i < 2; i++) if (g.punto.ocupa[i] === g) g.punto.ocupa[i] = null; g.punto = null; }
    g.est = null; g.para = 0; g.queda = 0; g.paso = g.pasoBase; g.proxima = this.t + 15 + g.r() * 30;
  }
  // Se llama en cada paso de cada persona, antes de moverla. true: está sentada y no hay que moverla.
  conduce(g, dt, J) {
    const L = g.q; if (!L) return false;
    g.latido = this.t; const V = this.vida;
    if (g.est !== 'banca' && g.est !== 'puesto') this._separa(g, dt);
    if (g.guia) return this._deLaMano(g);
    if (g.hijo && (g.hijo.guia !== g || this.t - g.hijo.latido > 2)) g.hijo = null;
    if (L.rol === 'coche' || L.rol === 'perro' || L.rol === 'vendedor' || L.bici) { // lo que llevan no se mete en los muros
      if ((g.mira2 = (g.mira2 || 0) - dt) <= 0 && !g.est) { g.mira2 = 0.3; const fx = Math.sin(g.dir), fz = Math.cos(g.dir); if (!V._en(g.x + fx * 1.2, g.z + fz * 1.2) && g.para <= 0) g.queda = 0; }
    }
    if (g.est === 'puesto') { g.para = 1e9; return false; }
    if (g.est === 'banca') return this._sienta(g, dt, J);
    if (g.est) { // cita (camina a su lugar) y luego charla o espera
      if (g.est === 'cita') {
        const dx = g.tx - g.x, dz = g.tz - g.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.14) { g.est = g.luego; g.para = g.hasta - this.t; g.dir = g.cara; g.paso = g.pasoBase; }
        else if (this.t > g.plazo) this._suelta(g);
        else { g.dir = Math.atan2(dx, dz); g.para = 0; g.queda = d + 2; g.lado = 0; g.paso = g.pasoBase * Math.min(1, 0.25 + d / 0.9); }
      } else if (this.t > g.hasta) { if (g.est === 'charla') g.dir += Math.PI; this._suelta(g); }
      else { g.para = Math.max(g.para, 0.2); g.dir = g.cara; }
      return false;
    }
    if (this.t < g.proxima || g.fuera || L.rol || g.hijo) return false;
    g.proxima = this.t + 1.5 + g.r() * 2.5;
    if (g.para > 0) return false;
    // Al pasar junto a una banca, un semáforo o un paradero, a veces se queda ahí.
    for (const p of this.puntos) {
      const dx = p.x - g.x, dz = p.z - g.z, d2 = dx * dx + dz * dz;
      if (p.tipo === 'banca') { if (d2 > 9 || g.r() > 0.35) continue; const i = p.ocupa[0] ? 1 : 0; if (p.ocupa[i] && this.t - p.ocupa[i].latido < 2 && p.ocupa[i].punto === p) continue;
        p.ocupa[i] = g; g.punto = p; g.est = 'banca'; g.fase2 = 0; const s = i ? 0.42 : -0.42; g.tx = p.x - p.fz * s; g.tz = p.z + p.fx * s; g.ox = g.x; g.oz = g.z; g.hasta = this.t + 20 + g.r() * 45; return this._sienta(g, dt, J); }
      if (p.tipo === 'cruce') { if (d2 > 9 || g.r() > 0.3) continue; this._espera(g, Math.atan2(dx, dz), 8 + g.r() * 22); return false; }
      if (d2 > 64 || g.r() > 0.22) continue; this._espera(g, Math.atan2(dx, dz), 15 + g.r() * 40); return false;
    }
    // Conversar: dos o tres que se cruzan se detienen mirándose.
    if (g.r() < (V._en(g.x, g.z) === 2 ? 0.06 : 0.025) && this._libre(g)) {
      let a = null, b = null; for (const o of V.gente) { if (o === g || Math.abs(o.x - g.x) > 3 || Math.abs(o.z - g.z) > 3 || !this._libre(o) || Math.abs(o.y - g.y) > 0.6) continue; if (!a) a = o; else { b = o; break; } }
      if (!a) return false; if (g.r() > 0.35) b = null;
      const cx = (g.x + a.x) / 2, cz = (g.z + a.z) / 2, ang = Math.atan2(g.x - cx, g.z - cz), R = b ? 0.55 : 0.42, hasta = this.t + 14 + g.r() * 35, G = b ? [g, a, b] : [g, a];
      for (let i = 0; i < G.length; i++) { const t = ang + (i * 2 * Math.PI) / G.length, x = cx + Math.sin(t) * R, z = cz + Math.cos(t) * R; if (!V._en(x, z)) return false; }
      for (let i = 0; i < G.length; i++) { const o = G[i], t = ang + (i * 2 * Math.PI) / G.length; o.est = 'cita'; o.luego = 'charla'; o.tx = cx + Math.sin(t) * R; o.tz = cz + Math.cos(t) * R; o.cara = t + Math.PI; o.hasta = hasta; o.plazo = this.t + 6; }
    }
    return false;
  }
  _espera(g, hacia, seg) { g.est = 'espera'; g.cara = hacia; g.dir = hacia; g.hasta = this.t + seg; g.para = seg; }
  // Sentarse: se mueve hasta el asiento, se queda y vuelve al punto de donde salió (que sí es caminable).
  _sienta(g, dt, J) {
    const p = g.punto, volver = this.t > g.hasta || Math.abs(J.x - g.x) + Math.abs(J.z - g.z) < 0.7;
    if (volver && g.fase2 === 1) g.fase2 = 2;
    const ax = g.fase2 === 2 ? g.ox : g.tx, az = g.fase2 === 2 ? g.oz : g.tz, dx = ax - g.x, dz = az - g.z, d = Math.sqrt(dx * dx + dz * dz);
    let m = 0;
    if (g.fase2 !== 1) {
      if (d < 0.06) { if (g.fase2 === 2) { this._suelta(g); return true; } g.fase2 = 1; }
      else { m = Math.min(d, g.pasoBase * 0.7 * dt); g.x += (dx / d) * m; g.z += (dz / d) * m; g.dir = Math.atan2(dx, dz); }
    } else g.dir = Math.atan2(p.fx, p.fz);
    const giro = Math.atan2(Math.sin(g.dir - g.yaw), Math.cos(g.dir - g.yaw)); g.yaw += Math.max(-dt * 4, Math.min(dt * 4, giro));
    const w = m / dt; g.ciclo += (g.alto * (Math.min(1, w / 0.35) * 0.5 + 0.69 * w) - g.ciclo) * (1 - Math.exp(-dt * 7)); g.fase += (m * 6.28319) / Math.max(0.3, g.ciclo); g.v = w; g.wx = g.wz = 0;
    return true;
  }
  // Nadie queda encima de otro: el que está muy cerca se corre de a poco, solo si por ahí se puede caminar.
  _separa(g, dt) {
    const G = this.vida.gente; let px = 0, pz = 0;
    for (let k = 0; k < G.length; k++) { const o = G[k], dx = g.x - o.x, dz = g.z - o.z; if (o === g || dx > 0.44 || dx < -0.44 || dz > 0.44 || dz < -0.44) continue; const d = Math.sqrt(dx * dx + dz * dz); if (d >= 0.44) continue; const f = (0.44 - d) / Math.max(d, 0.01); px += d > 0.005 ? dx * f : 0.05; pz += dz * f; }
    if (!px && !pz) return;
    const l = Math.sqrt(px * px + pz * pz), m = Math.min(l, 0.7 * dt) / l, x = g.x + px * m, z = g.z + pz * m;
    if (this.vida._en(x, z)) { g.x = x; g.z = z; }
  }
  // El niño va al lado de quien lo lleva, un pasito atrás.
  _deLaMano(g) {
    const a = g.guia, V = this.vida;
    if (this.t - a.latido > 2 || a.fuera || Math.abs(a.x - g.x) + Math.abs(a.z - g.z) > 25 || a.est === 'banca') { if (a.hijo === g) a.hijo = null; g.guia = null; g.mano = a.mano = 0; g.paso = g.pasoBase; g.para = 0; return false; }
    const fx = Math.sin(a.dir), fz = Math.cos(a.dir); let lado = g.q.semilla < 0.5 ? 1 : -1, tx = a.x + fz * lado * 0.46 - fx * 0.16, tz = a.z - fx * lado * 0.46 - fz * 0.16;
    if (!V._en(tx, tz)) { lado = -lado; tx = a.x + fz * lado * 0.46 - fx * 0.16; tz = a.z - fx * lado * 0.46 - fz * 0.16; if (!V._en(tx, tz)) { tx = a.x - fx * 0.55; tz = a.z - fz * 0.55; lado = 0; } }
    const dx = tx - g.x, dz = tz - g.z, d = Math.sqrt(dx * dx + dz * dz);
    g.freno = 1; g.lado = 0; g.queda = 9;
    if (d > 0.3) { g.dir = Math.atan2(dx, dz); g.para = 0; g.paso = Math.min(a.paso * 1.6 + 0.3, a.v + d * 1.3); }
    else { g.dir = a.dir; g.paso = a.v + Math.max(0, dx * fx + dz * fz) * 1.5; g.para = a.v < 0.08 ? 0.2 : 0; }
    g.mano = d < 0.4 && lado ? (lado > 0 ? -1 : 1) : 0; a.mano = -g.mano; // a.dir + lado > 0: el niño va a la izquierda del adulto
    return false;
  }

  // ---------- cada cuadro ----------
  empieza(dt, cx, cz) { this.t += Math.min(dt, 0.25); this.n = 0; if (!this.piezas) this._arma(); this._junta(cx, cz); }
  vacia() { this.n = 0; this.mesh.visible = false; this.mesh.geometry.instanceCount = 0; this.puntos.length = 0; this.puntosT = -1; this.tri = 0; }
  // x, y, z relativos a la cámara.
  pon(g, x, y, z, d, pres, fase) {
    if (!this.piezas || this.n >= MAXP || !g.q) return;
    if (g.q.v !== this.piezas) this._piezas(g.q);
    const i = this.n++, a = this.x; this.q[i] = g; this.d[i] = g.fino ? 0 : d; /* los de la historia van siempre con la malla de cerca */ a[i * 4] = x; a[i * 4 + 1] = y; a[i * 4 + 2] = z; a[i * 4 + 3] = pres; this.datos[i * TX * 4 + 4] = fase;
  }
  // Los parches de todos con esos radios de cerca y de medio.
  _cuesta(c, m) { let n = 0; for (let i = 0; i < this.n; i++) { const d = this.d[i]; n += this.q[i].q.p[d < c ? 0 : d < m ? 1 : 2].length; } return n * TRIP; }
  cierra() {
    const N = this.nivel, D = this.datos, A = this.aI.array; let n = this.n, k = 0;
    // Con mucha gente a la vista, los niveles finos se achican para no pasar del presupuesto.
    let vieja = 0; for (let i = 0; i < n; i++) vieja += VIEJA[this.d[i] < 32 ? 0 : 1];
    this.vieja = vieja; const tope = Math.max(N.piso, vieja * N.tope); let c = N.cerca, m = N.medio;
    while ((c > 0 || m > 0) && this._cuesta(c, m) > tope) { if (c > 6 || (m <= 20 && c > 0)) c -= 1; else m = Math.max(0, m - 2); }
    this.radios[0] = c; this.radios[1] = m;
    for (let i = 0; i < n; i++) {
      const g = this.q[i], L = g.q, a = this.x, d = this.d[i], o = i * TX * 4, l = L.p[d < c ? 0 : d < m ? 1 : 2];
      D[o] = a[i * 4]; D[o + 1] = a[i * 4 + 1]; D[o + 2] = a[i * 4 + 2]; D[o + 3] = g.yaw;
      D[o + 5] = g.ciclo; D[o + 6] = g.alto * L.escala; D[o + 7] = a[i * 4 + 3];
      let pose = P.anda; const quieto = g.v < 0.15;
      if (g.pose !== undefined) pose = g.pose;
      else if (g.est === 'banca' && g.fase2 === 1) pose = P.sentado;
      else if (L.rol === 'barrendero') pose = P.barre;
      else if (L.rol === 'coche' || (L.rol === 'vendedor' && L.carro && L.semilla < 0.1)) pose = P.empuja;
      else if (L.bici) pose = P.bici;
      else if (g.mano) pose = g.mano < 0 ? P.manoD : P.manoI;
      else if (L.rol === 'baston') pose = P.baston;
      else if (L.rol === 'perro') pose = P.perro;
      else if (L.telefono) pose = P.fono;
      else if (g.est === 'charla') pose = P.charla;
      else if (quieto) pose = L.cruza && !L.bolsa && !L.cartera ? P.brazos : P.espera;
      D[o + 8] = g.sol; D[o + 9] = L.grueso; D[o + 10] = pose; D[o + 11] = L.semilla;
      const col = L.c; for (let j = 0; j < 8; j++) D[o + 12 + j] = col[j];
      D[o + 20] = L.cabeza; D[o + 21] = L.lean; D[o + 22] = L.manga; D[o + 23] = L.pierna;
      D[o + 24] = 0; D[o + 25] = L.brazada; D[o + 26] = L.vaiven;
      for (let j = 0; j < l.length && k < MAXI; j++, k++) { A[k * 2] = l[j]; A[k * 2 + 1] = i; }
    }
    this.mesh.geometry.instanceCount = k; this.mesh.visible = k > 0; this.tri = k * TRIP;
    if (k) { this.tGente.needsUpdate = true; this.aI.clearUpdateRanges(); this.aI.addUpdateRange(0, k * 2); this.aI.needsUpdate = true; }
  }
}
