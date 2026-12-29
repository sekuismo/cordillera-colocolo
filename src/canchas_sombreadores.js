// Sombreadores de canchas, juegos y piscinas (canchas.js). La luz, la niebla, las sombras y la profundidad son las del resto del juego.
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

// lo pintado va pegado al suelo y gana la profundidad por unos centímetros (más de lejos): así no parpadea contra el terreno
const PEGADO = /* glsl */ `
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float w = c.w - (0.14 + 0.01 * c.w);
  gl_Position = logDepth(c);
  if (w > 0.05) gl_Position.z = logDepth(vec4(c.xyz, w)).z / w * c.w;`;

const LUZ = /* glsl */ `
uniform vec2 uCoreSize; uniform sampler2D uShadow;
float ruidoC(vec2 p) {
  p = mod(p, 289.0); // con coordenadas de decenas de km salía a rayas
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(dot(i, vec2(1.0, 57.0))) + vec4(0.0, 1.0, 57.0, 58.0); h = fract(h * 0.1031); h *= h + 33.33; h = fract(h * (h + h));
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}`;

export const SUELO_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 campo;   // u, v (m desde el centro), largo y ancho del campo de juego
attribute float tipo;   // juego + 16 · suelo + 256 · canchas lado a lado (0: sin líneas)
attribute float paso;   // ancho que le toca a cada cancha cuando hay varias
varying vec3 vRel, vN; varying vec2 vXZ; varying vec4 vCampo; flat varying float vTipo, vPaso;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vN = normal; vCampo = campo; vTipo = tipo; vPaso = paso;
  ${PEGADO}
}`;

export const SUELO_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ}
varying vec3 vRel, vN; varying vec2 vXZ; varying vec4 vCampo; flat varying float vTipo, vPaso;
float gPx; // metros por punto de pantalla
float linea(float d, float medio) { return clamp((medio - abs(d)) / gPx + 0.5, 0.0, 1.0) * min(1.0, 2.0 * medio / gPx + 0.15); }
float tramo(float d, float t, float a, float b) { return linea(d, 0.05) * step(a - 0.05, t) * step(t, b + 0.05); } // línea a distancia d, entre a y b
float marco(vec2 p, vec2 h) { return max(tramo(abs(p.y) - h.y, p.x, -h.x, h.x), tramo(abs(p.x) - h.x, p.y, -h.y, h.y)); }
void main() {
  float dist = length(vRel);
  gPx = max(0.001, max(fwidth(vCampo.x), fwidth(vCampo.y)));
  float juego = mod(vTipo, 16.0), suelo = mod(floor(vTipo / 16.0), 16.0), n = floor(vTipo / 256.0);
  vec2 p = vCampo.xy, h = vCampo.zw * 0.5;
  float fino = 1.0 - smoothstep(0.05, 0.25, gPx), grano = (ruidoC(vXZ * 14.0) - 0.5) * fino, mancha = ruidoC(vXZ * 0.23) - 0.5, parche = ruidoC(vXZ * 0.9) - 0.5;
  vec3 alb; float gasto = 0.75 + 0.5 * ruidoC(vXZ * 0.55);
  if (suelo < 2.5) alb = suelo < 0.5 ? vec3(0.052, 0.150, 0.092) : suelo < 1.5 ? vec3(0.250, 0.068, 0.045) : vec3(0.040, 0.105, 0.230);
  else if (suelo < 3.5) alb = vec3(0.045, 0.135, 0.035) * (1.0 + 0.12 * step(0.5, fract(p.x / 10.0)) * step(juego, 1.5));   // pasto sintético parejo, con franjas
  else if (suelo < 4.5) alb = mix(vec3(0.050, 0.095, 0.025), vec3(0.105, 0.110, 0.042), smoothstep(-0.1, 0.4, mancha + parche * 0.5)); // pasto natural
  else if (suelo < 5.5) alb = vec3(0.255, 0.170, 0.100) * (1.0 + 0.35 * mancha);                                                   // tierra apisonada
  else if (suelo < 6.5) alb = vec3(0.330, 0.105, 0.040);                                                                           // arcilla
  else if (suelo < 7.5) alb = vec3(0.150, 0.147, 0.140);                                                                           // hormigón
  else if (suelo < 8.5) alb = vec3(0.330, 0.250, 0.155);                                                                           // arena
  else if (suelo < 9.5) alb = vec3(0.300, 0.190, 0.115);                                                                           // maicillo
  else if (suelo < 10.5) alb = mix(vec3(0.230, 0.055, 0.040), vec3(0.045, 0.120, 0.070), step(0.5, ruidoC(vXZ * 0.35)));           // caucho
  else alb = vec3(0.260, 0.070, 0.040);                                                                                            // tartán
  bool pintada = suelo < 2.5;
  alb *= 1.0 + (pintada ? 0.22 : 0.3) * mancha + (suelo > 3.5 ? 0.55 : 0.25) * grano + 0.12 * parche;
  if (pintada || (suelo > 6.5 && suelo < 7.5)) alb = mix(alb, vec3(0.20, 0.195, 0.185), smoothstep(0.62, 0.85, ruidoC(vXZ * 0.37 + 9.0)) * 0.45); // pintura gastada

  if (n > 0.5) {
    if (n > 1.5) p.y = p.y - (clamp(floor(p.y / vPaso + n * 0.5), 0.0, n - 1.0) + 0.5 - n * 0.5) * vPaso;
    float b = 0.0, a = 0.0, L = h.x, W = h.y, x = abs(p.x), y = abs(p.y); // b: blancas; a: amarillas
    if (juego < 0.5) { // multicancha: baby fútbol en blanco y básquetbol en amarillo
      float r = min(3.0, W * 0.4), g = min(6.0, W * 0.7);
      b = max(marco(p, h), tramo(p.x, p.y, -W, W)); b = max(b, linea(length(p) - r, 0.05));
      b = max(b, linea(length(vec2(L - x, max(y - 1.5, 0.0))) - g, 0.05) * step(x, L));
      float c = L - 1.575, k = min(6.25, W - 0.6);
      a = max(marco(vec2(x - (L - 2.9), p.y), vec2(2.9, min(2.45, W - 0.3))), linea(length(vec2(x - c, y)) - k, 0.05) * step(x, c));
      a = max(a, linea(length(vec2(x - (L - 5.8), y)) - 1.8, 0.05) * step(x, L - 5.8));
    } else if (juego < 1.5) { // fútbol
      float s = min(1.0, L / 52.0), r = 9.15 * s;
      b = max(marco(p, h), tramo(p.x, p.y, -W, W)); b = max(b, linea(length(p) - r, 0.06));
      b = max(b, marco(vec2(x - (L - 8.25 * s), p.y), vec2(8.25 * s, min(W - 1.0, 20.15 * s))));
      b = max(b, marco(vec2(x - (L - 2.75 * s), p.y), vec2(2.75 * s, min(W - 2.0, 9.16 * s))));
      b = max(b, linea(length(vec2(x - (L - 11.0 * s), y)) - 0.12, 0.12));
      b = max(b, linea(length(p) - 0.14, 0.14));
    } else if (juego < 2.5) { // tenis
      float s = L / 11.885, sy = W / 5.485;
      b = max(marco(p, h), tramo(y - 4.115 * sy, p.x, -L, L)); b = max(b, tramo(x - 6.4 * s, p.y, -4.115 * sy, 4.115 * sy));
      b = max(b, tramo(p.y, p.x, -6.4 * s, 6.4 * s));
    } else if (juego < 3.5) { // pádel
      float s = L / 10.0;
      b = max(marco(p, h), tramo(x - 6.95 * s, p.y, -W, W)); b = max(b, tramo(p.y, p.x, -6.95 * s, 6.95 * s));
    } else if (juego < 4.5) { // básquetbol
      float c = L - 1.575, k = min(6.75, W - 0.6);
      b = max(marco(p, h), tramo(p.x, p.y, -W, W)); b = max(b, linea(length(p) - 1.8, 0.05));
      a = max(marco(vec2(x - (L - 2.9), p.y), vec2(2.9, min(2.45, W - 0.3))), linea(length(vec2(x - c, y)) - k, 0.05) * step(x, c));
      a = max(a, linea(length(vec2(x - (L - 5.8), y)) - 1.8, 0.05));
    } else { // vóleibol
      b = max(marco(p, h), tramo(p.x, p.y, -W, W)); b = max(b, tramo(x - L / 3.0, p.y, -W, W));
    }
    if (suelo > 4.5 && suelo < 5.5) { b *= 0.35 * smoothstep(0.35, 0.7, ruidoC(vXZ * 0.31)); a *= 0.3; } // en tierra, la cal casi borrada
    alb = mix(alb, vec3(0.62, 0.45, 0.035), a * clamp(gasto, 0.0, 0.95));
    alb = mix(alb, vec3(0.62, 0.62, 0.58), b * clamp(gasto, 0.0, 0.95));
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraSuelo(vRel);
  vec3 N = normalize(vN);
  vec3 col = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y) * cieloDe(vRel));
  col = applyFog(col, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const FIERRO_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 color;   // rgb y material
attribute vec2 rombo;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; flat varying float vMat;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color.rgb * color.rgb; vMat = floor(color.a * 255.0 + 0.5); vUv = rombo; vN = normal;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;

// Mallas, redes y vidrios se hacen dejando pasar puntos: de cerca se ve el rombo y de lejos queda un velo parejo.
export const FIERRO_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ}
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; flat varying float vMat;
float trama() { vec2 p = floor(gl_FragCoord.xy); return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  if (vMat > 0.5 && vMat < 3.5) {
    float cubre;
    if (vMat < 2.5) {
      float lado = vMat < 1.5 ? 0.11 : 0.13, hilo = vMat < 1.5 ? 0.0042 : 0.005;
      vec2 q = vMat < 1.5 ? vec2(vUv.x + vUv.y, vUv.x - vUv.y) * 0.707 : vUv, d = abs(fract(q / lado) - 0.5) * lado, f = fwidth(q);
      float m = min(lado * 0.5 - d.x, lado * 0.5 - d.y), px = max(f.x, f.y) + 1e-4;
      float fino = clamp((hilo - m) / px + 0.5, 0.0, 1.0), velo = min(0.4, 3.0 * hilo / lado + 0.02);
      cubre = mix(fino, velo, smoothstep(lado * 0.15, lado * 0.45, px));
    } else cubre = 0.16 + 0.5 * pow(1.0 - abs(dot(normalize(vN), normalize(vRel))), 3.0); // vidrio
    if (cubre <= trama()) discard;
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel * 0.995);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  float sol = max(dot(N, uSunDir), 0.0); if (vMat > 0.5 && vMat < 2.5) sol = 0.5;
  vec3 col = vCol * (uSunColor * sol * shade + amb * (0.95 + 0.25 * N.y));
  if (vMat > 3.5 && vMat < 4.5) col = mix(col, vec3(1.6, 1.5, 1.2), smoothstep(0.08, -0.06, uSunDir.y)); // focos de noche
  col = applyFog(col, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const AGUA_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iSitio;  // x, y, z (desde el origen de la malla), rumbo
attribute vec3 iMedida; // medio largo, medio ancho, forma + alto del canto / 16
attribute vec2 iCaida;  // pendiente del espejo a lo largo y a lo ancho (solo en ladera)
varying vec3 vRel, vN; varying vec2 vXZ, vP; flat varying vec3 vMedida;
void main() {
  float forma = floor(iMedida.z), canto = fract(iMedida.z) * 16.0;
  vec2 h = iMedida.xy + 0.4, q = position.xz * h;
  float co = cos(iSitio.w), si = sin(iSitio.w);
  vec3 p = vec3(iSitio.x + q.x * co - q.y * si, iSitio.y + position.y * canto + dot(iCaida, q), iSitio.z + q.x * si + q.y * co);
  vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vP = q; vMedida = vec3(iMedida.xy, forma);
  vN = vec3(normal.x * co - normal.z * si, normal.y, normal.x * si + normal.z * co);
  vec4 c = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float w = c.w - (0.04 + 0.003 * c.w);
  gl_Position = logDepth(c);
  if (w > 0.05) gl_Position.z = logDepth(vec4(c.xyz, w)).z / w * c.w;
}`;

export const AGUA_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ}
varying vec3 vRel, vN; varying vec2 vXZ, vP; flat varying vec3 vMedida;
void main() {
  float dist = length(vRel), px = max(fwidth(vP.x), fwidth(vP.y)) + 1e-4;
  // cuánto se sale del espejo de agua, en metros (negativo: adentro)
  float d = vMedida.z > 0.5 ? (length(vP / vMedida.xy) - 1.0) * min(vMedida.x, vMedida.y) : max(abs(vP.x) - vMedida.x, abs(vP.y) - vMedida.y);
  if (d > 0.4 && vMedida.z > 0.5) discard;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraSuelo(vRel);
  vec3 N = normalize(vN), v = vRel / dist, col;
  float borde = N.y < 0.5 ? 1.0 : clamp(d / px + 0.5, 0.0, 1.0);
  vec3 piedra = vec3(0.50, 0.47, 0.40) * (0.9 + 0.2 * ruidoC(vXZ * 3.0)) * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.6 + 0.4 * N.y));
  if (borde < 1.0) {
    vec2 o = vec2(ruidoC(vXZ * 1.9 + uTime * 0.4), ruidoC(vXZ * 1.9 - uTime * 0.33 + 7.0)) - 0.5;
    vec3 n = normalize(vec3(o.x * 0.12, 1.0, o.y * 0.12)), r = reflect(v, n);
    float fondo = 0.82 + 0.3 * clamp(-d / 1.2, 0.0, 1.0), fres = 0.04 + 0.6 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
    col = vec3(0.060, 0.420, 0.560) * (1.15 - 0.35 * fondo + 0.25) * (uSunColor * 0.55 * max(uSunDir.y, 0.0) * (0.45 + 0.55 * shade) + uAmbient * 0.9);
    col = mix(col, skyColor(r), fres) + uSunColor * pow(max(dot(r, uSunDir), 0.0), 350.0) * shade * 1.5;
  } else col = piedra;
  col = mix(col, piedra, borde);
  col = applyFog(col, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
