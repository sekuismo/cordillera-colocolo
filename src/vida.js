// Gente, micros y autos en la calle, solo donde pasa el recorrido (Plaza de Armas, Ahumada y el resto del centro; Bellavista; las calles hasta Providencia) y solo cerca de la cámara.
//
// Por dónde se camina: una rejilla de 50 cm por cuadro de 64 m, que se arma de a pocas filas por cuadro con lo mismo que se dibuja y
// se choca: veredas y paseos de urban.js en el centro; en el resto, una franja al costado de la calzada (streets.js), menos casas,
// torres, rejas y árboles (props.js). Si cambian las calles o los edificios, cambia sola. Nadie da un paso fuera de ella.
//
// Cuánta gente y cómo es cada persona sale de la semilla y del cuadro, así que se repite. Todo va en cinco llamadas de dibujo.
// Se apaga con ?vida=0, en Ajustes o con vida.pon(false).
import { pideDespues } from './boton.js';
import * as THREE from 'three';
import { ATMOS_GLSL } from './shaders.js';
import { Estacionados } from './estacionados.js';
import { Region } from './vida_region.js';
import { Recorridos } from './recorridos.js';
import { AUTOS2, Flota, FICHA, elige, eligeMicro, pinta } from './autos2.js';
import { turno as reloj } from './turno.js';
import { GENTE, Gente } from './gente.js';

const LADO = 64, C = 0.5, N = LADO / C, B = 2, NB = N + 2 * B; // cuadro (m), celda (m), celdas por lado y margen para el retiro
const RADIO = 125, MAXG = 180, CERCA = 32, LEJOS = 92;  // m a la redonda con gente; personas a la vez; m con el modelo detallado; desde dónde puede aparecer alguien a la vista
const SEMILLA = 20261225;
const FRANJA = [0.3, 3.1];                 // m desde el borde de la calzada: por ahí va la vereda donde no está dibujada
// Zonas con gente: [oeste, norte, este, sur], personas por m² caminable en vereda y en paseo, y qué parte queda de noche.
const ZONAS = [
  { n: 'centro', r: [-70.6590, -33.4332, -70.6450, -33.4452], d: [1 / 75, 1 / 34], noche: 0.35 },
  { n: 'bellavista', r: [-70.6400, -33.4290, -70.6262, -33.4368], d: [1 / 32, 1 / 32], noche: 0.9 },
  // Comunas del recorrido: sus avenidas, plazas y autos estacionados vienen en data/vida/<n>.json (tools/build_vida.py),
  // que se pide solo al acercarse. d: [calle de barrio, avenida o plaza]. SUPUESTO: no hay conteos de peatones; el orden
  // (barrio menos, avenida y plaza más) sale de la clase highway y las plazas de OSM, y las cifras son prudentes a propósito.
  { n: 'san_jose', r: [-70.3570, -33.6340, -70.3480, -33.6480], d: [1 / 320, 1 / 110], noche: 0.35, datos: true },
  { n: 'nunoa', r: [-70.6040, -33.4500, -70.5840, -33.4620], d: [1 / 220, 1 / 70], noche: 0.5, datos: true },
  { n: 'providencia', r: [-70.6320, -33.4180, -70.6000, -33.4390], d: [1 / 110, 1 / 45], noche: 0.5, datos: true },
  { n: 'florida', r: [-70.6070, -33.5130, -70.5920, -33.5260], d: [1 / 240, 1 / 80], noche: 0.35, datos: true },
  { n: 'puente_alto', r: [-70.5830, -33.6040, -70.5690, -33.6150], d: [1 / 180, 1 / 60], noche: 0.35, datos: true },
];
const ZONA_FERIA = { n: 'feria', d: [0, 0], noche: 1 }, DENSIDAD_FERIA = 6; // donde no hay datos de gente pero sí feria; m² de pasillo por persona (SUPUESTO)
export const azar = (s) => { let h = s | 0; return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// El color se pide como se ve; la curva final del juego aclara y satura, así que aquí se oscurece (igual que los muros de urban.js).
export const color = (hex) => { let v = 0; for (const i of [0, 2, 4]) { const c = ((parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4; v = v * 256 + Math.round(255 * Math.sqrt(0.42 * c + 0.14 * c * c * c)); } return v; };
const TELA = ['2B3442', '1F2124', '6E7276', 'E4E1D8', 'B9B2A2', '7A2F2F', '2F4A3A', '3E5F86', 'C9A24A', '8A5A3C', 'D7CFC0', '4B3B52', 'A8483A', '88A0AE', '23303A', 'C98F93', 'F0EEE8', '5B6A3E'].map(color);
const BAJO = ['26324A', '1D1F22', '3A4A66', '6B6355', '8C8470', '33363A', '4C5A70', '241F1C', '55504A'].map(color);
const PELO = ['17120F', '241A14', '2E2018', '3B2A1D', '5A4632', '8F8B86', '120F0E'].map(color);
const PIEL = ['C99B7C', 'B98663', 'A87250', 'DDB397', '8E5E40', 'CFA283'].map(color);

// ---------- figura ----------
// Partes: 0 torso, 1 y 2 piernas, 3 y 4 brazos, 5 cabeza, 6 pelo corto, 7 pelo largo, 8 falda, 9 mochila, 10 bolso. aP: parte, material (0 arriba, 1 abajo, 2 pelo, 3 piel, 4 zapato).
class Figura {
  constructor() { this.p = []; this.n = []; this.a = []; this.i = []; }
  // Tubo de anillos [x, y, z, rx, rz]; tapa los extremos.
  tubo(A, k, parte, mat) {
    const b = this.p.length / 3;
    A.forEach(([x, y, z, rx, rz], j) => {
      const q = A[Math.min(j + 1, A.length - 1)], o = A[Math.max(j - 1, 0)], ny = (o[3] - q[3]) / Math.max(0.02, Math.abs(q[1] - o[1])) * Math.sign(q[1] - o[1] || 1);
      for (let i = 0; i < k; i++) { const t = ((i + 0.5) / k) * 6.28319, c = Math.cos(t), s = Math.sin(t), l = Math.hypot(1, ny); this.p.push(x + c * rx, y, z + s * rz); this.n.push(c / l, ny / l, s / l); this.a.push(parte, Array.isArray(mat) ? mat[j] : mat); }
    });
    for (let j = 0; j + 1 < A.length; j++) for (let i = 0; i < k; i++) { const u = b + j * k + i, v = b + j * k + (i + 1) % k; if (A[1][1] > A[0][1]) this.i.push(u, u + k, v, v, u + k, v + k); else this.i.push(u, v, u + k, v, v + k, u + k); }
    for (const j of [0, A.length - 1]) { const arriba = (j > 0) === (A[1][1] > A[0][1]); for (let i = 1; i + 1 < k; i++) { const o = b + j * k; arriba ? this.i.push(o, o + i + 1, o + i) : this.i.push(o, o + i, o + i + 1); } }
  }
  geo() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.a, 2)); g.setIndex(this.i);
    return g;
  }
}
// Persona de 1,70 m que mira hacia +z.
function persona(cerca) {
  const f = new Figura(), k = cerca ? 6 : 4;
  for (const s of [-1, 1]) {
    const x = s * 0.088, p = s < 0 ? 1 : 2, h = s < 0 ? 3 : 4;
    if (cerca) {
      f.tubo([[x, 0.90, 0, 0.088, 0.098], [x, 0.66, 0, 0.074, 0.082], [x, 0.47, 0, 0.056, 0.063], [x, 0.30, -0.008, 0.053, 0.060], [x, 0.07, -0.008, 0.042, 0.048]], k, p, 1);
      f.tubo([[x, 0.085, 0.012, 0.043, 0.075], [x, 0.045, 0.035, 0.050, 0.120], [x, 0, 0.035, 0.050, 0.125]], k, p, 4);
      f.tubo([[s * 0.200, 1.41, 0, 0.050, 0.056], [s * 0.232, 1.28, 0, 0.049, 0.054], [s * 0.245, 1.12, 0, 0.040, 0.043], [s * 0.250, 0.89, 0.012, 0.031, 0.034]], 5, h, 0);
      f.tubo([[s * 0.250, 0.895, 0.012, 0.027, 0.034], [s * 0.250, 0.78, 0.022, 0.020, 0.036]], 5, h, 3);
    } else {
      f.tubo([[x, 0.90, 0, 0.088, 0.098], [x, 0.46, 0, 0.058, 0.064], [x, 0, 0.02, 0.050, 0.085]], k, p, [1, 1, 4]);
      f.tubo([[s * 0.205, 1.40, 0, 0.052, 0.058], [s * 0.250, 0.80, 0.015, 0.030, 0.036]], 3, h, [0, 3]);
    }
  }
  if (cerca) {
    f.tubo([[0, 0.86, 0, 0.150, 0.105], [0, 0.98, 0, 0.162, 0.112], [0, 1.12, 0, 0.148, 0.102], [0, 1.30, 0, 0.182, 0.118], [0, 1.41, -0.005, 0.180, 0.105], [0, 1.465, -0.01, 0.085, 0.068]], 8, 0, 0);
    f.tubo([[0, 1.45, -0.008, 0.050, 0.052], [0, 1.52, 0.004, 0.048, 0.052]], 6, 5, 3);
    f.tubo([[0, 1.485, 0.018, 0.040, 0.050], [0, 1.535, 0.012, 0.066, 0.080], [0, 1.60, 0.008, 0.076, 0.094], [0, 1.66, 0.002, 0.066, 0.084], [0, 1.70, 0, 0.032, 0.045]], 8, 5, 3);
    f.tubo([[0, 1.565, -0.030, 0.080, 0.078], [0, 1.625, -0.014, 0.086, 0.096], [0, 1.68, -0.008, 0.072, 0.088], [0, 1.72, -0.008, 0.032, 0.044]], 8, 6, 2);
    f.tubo([[0, 1.36, -0.085, 0.075, 0.030], [0, 1.50, -0.055, 0.088, 0.060], [0, 1.62, -0.018, 0.088, 0.094], [0, 1.69, -0.008, 0.070, 0.086], [0, 1.725, -0.008, 0.032, 0.044]], 8, 7, 2);
    f.tubo([[0, 0.42, 0, 0.215, 0.185], [0, 0.72, 0, 0.190, 0.150], [0, 0.98, 0, 0.158, 0.112]], 8, 8, 1);
    f.tubo([[0, 0.98, -0.175, 0.125, 0.068], [0, 1.22, -0.190, 0.135, 0.082], [0, 1.40, -0.160, 0.110, 0.055]], 6, 9, 4);
    f.tubo([[0.265, 0.74, 0.01, 0.050, 0.130], [0.262, 0.96, 0.01, 0.040, 0.110]], 6, 10, 4);
  } else {
    f.tubo([[0, 0.86, 0, 0.155, 0.108], [0, 1.28, 0, 0.178, 0.116], [0, 1.45, -0.005, 0.11, 0.08]], 5, 0, 0);
    f.tubo([[0, 1.47, 0.005, 0.045, 0.055], [0, 1.60, 0.005, 0.076, 0.092], [0, 1.71, 0, 0.045, 0.060]], 5, 5, [3, 3, 2]);
    f.tubo([[0, 0.42, 0, 0.215, 0.185], [0, 0.98, 0, 0.158, 0.112]], 5, 8, 1);
  }
  return f.geo();
}

const VERT_COMUN = /* glsl */ `
uniform float uLogF;
vec4 hondo(vec4 p, float k) { p.z = (log2(max(1e-6, 1.0 + p.w * k)) * uLogF - 1.0) * p.w; return p; } // k: el mismo adelanto de urban.js
vec3 tinta(float v) { vec3 c = vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0; return c * c; }`;
const TRAMA = /* glsl */ `
// Aparecer y desaparecer: se tramea, sin transparencia ni orden de dibujo.
void trama(float a) { if (a < 0.999 && a <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`;
const G_VERT = /* glsl */ `
${VERT_COMUN}
attribute vec2 aP;
attribute vec4 iP; // posición relativa a la cámara y rumbo
attribute vec4 iV; // fase del paso, m que avanza en un ciclo (dos pasos), estatura (respecto de 1,70 m), presencia 0 a 1
attribute vec4 iC; // colores: arriba, abajo, pelo, piel
attribute vec3 iW; // ancho, accesorios (1 pelo largo, 2 falda, 4 mochila, 8 bolso, 16 pierna o brazo descubierto), sol
varying vec3 vRel, vN, vCol;
varying float vSol, vPres;
vec3 gx(vec3 p, float a, float y) { float c = cos(a), s = sin(a); p.y -= y; return vec3(p.x, c * p.y + s * p.z + y, c * p.z - s * p.y); } // gira en torno a la cadera, la rodilla, el hombro
vec2 giro2(vec2 v, vec2 d) { return vec2(-d.y * v.x - d.x * v.y, d.x * v.x - d.y * v.y); } // (z, y): lo que colgaba derecho hacia abajo queda apuntando a d
void main() {
  vec3 p = position, n = normal; float t = aP.x, m = aP.y, w = iW.y, f = iV.x, zs = 0.6 + 0.4 * iV.z, ciclo = iV.y / zs, A = min(1.0, ciclo / 1.25), cad = 0.90 - 0.035 * A;
  float largo = mod(w, 2.0), falda = mod(floor(w / 2.0), 2.0), moch = mod(floor(w / 4.0), 2.0), bolso = mod(floor(w / 8.0), 2.0), desc = mod(floor(w / 16.0), 2.0);
  bool fuera = (t == 6.0 && largo > 0.5) || (t == 7.0 && largo < 0.5) || (t == 8.0 && falda < 0.5) || (t == 9.0 && moch < 0.5) || (t == 10.0 && bolso < 0.5);
  p.x *= iW.x; p.z *= 0.5 + 0.5 * iW.x;
  if (t > 0.5 && t < 2.5) { // pierna: en el apoyo el tobillo retrocede justo lo que avanza el cuerpo; en el aire vuelve adelante. Muslo y rodilla se doblan para alcanzarlo
    float h = fract(f / 6.283185 + (t > 1.5 ? 0.5 : 0.0)), u = max(0.0, h - 0.52) * 2.083333, al = 4.0 * u * (1.0 - u), alza = 0.10 * A * al * al, z = clamp(ciclo * (0.208 - h + smoothstep(0.52, 1.0, h)), -0.75, 0.75); // 52 % del ciclo en el suelo
    float y = max(0.07 + alza, cad - sqrt(0.688 - z * z)), punta = clamp((y - 0.07 - alza) / 0.13, 0.0, 0.8), d = min(length(vec2(z, cad - y)), 0.8295);
    vec2 tob = vec2(z, y), e = vec2(z, y - cad) / max(0.05, length(vec2(z, cad - y))), rod; float x = (0.0249 + d * d) / (2.0 * d); rod = vec2(0.0, cad) + e * x + vec2(-e.y, e.x) * sqrt(max(0.0, 0.1849 - x * x)); // rodilla: muslo 0,43 y pierna 0,40
    vec2 m1 = normalize(rod - vec2(0.0, cad)), m2 = normalize(tob - rod), m3 = vec2(-sin(punta), -cos(punta)); float q1 = smoothstep(0.52, 0.42, p.y), q2 = smoothstep(0.10, 0.06, p.y); // hacia dónde apunta cada segmento (z, y)
    vec2 M = mix(mix(m1, m2, q1), m3, q2), a1 = giro2(p.zy - vec2(0.0, 0.90), m1) + vec2(0.0, cad), a2 = giro2(p.zy - vec2(0.0, 0.47), m2) + rod, a3 = giro2(p.zy - vec2(0.0, 0.07), m3) + tob;
    p.zy = mix(mix(a1, a2, q1), a3, q2); n.zy = giro2(n.zy, normalize(M));
  } else if ((t > 2.5 && t < 4.5) || t == 10.0) { // brazo: al revés de su pierna, con el codo algo doblado
    float g = f + (t == 3.0 ? 3.14159 : 0.0), q = smoothstep(1.16, 1.06, p.y), c = 0.12 + 0.22 * A;
    if (t < 5.0 && q > 0.0) { p = mix(p, gx(p, c, 1.12), q); n = mix(n, gx(n, c, 0.0), q); }
    float a = -A * 0.36 * cos(g) * (t == 10.0 ? 0.5 : 1.0); p = gx(p, a, 1.40); n = gx(n, a, 0.0);
  } else if (t == 8.0) { float q = smoothstep(0.95, 0.42, p.y); p.z -= q * A * 0.10 * cos(f) * sign(p.x); p.z *= 1.0 + 0.35 * q * A; }
  if (t < 0.5 || t > 4.5) { float s = -0.05 * A * cos(f) * smoothstep(0.9, 1.4, p.y); p.x += s * p.z; p.z -= s * p.x; } // los hombros acompañan
  if (t < 0.5 || t > 2.5) p.y += cad - 0.90 + 0.010 * A * cos(2.0 * f - 2.6); p.y *= iV.z; p.xz *= zs;
  float co = cos(iP.w), si = sin(iP.w);
  vRel = iP.xyz + vec3(co * p.x + si * p.z, p.y, co * p.z - si * p.x); vN = vec3(co * n.x + si * n.z, n.y, co * n.z - si * n.x);
  vec3 piel = tinta(iC.w);
  vCol = m < 0.5 ? tinta(iC.x) : m < 1.5 ? tinta(iC.y) : m < 2.5 ? tinta(iC.z) : m < 3.5 ? piel : mix(vec3(0.018, 0.017, 0.016), tinta(iC.y), 0.25);
  if (desc > 0.5 && ((t > 2.5 && t < 4.5 && position.y < 1.24) || (falda > 0.5 && t > 0.5 && t < 2.5 && m < 1.5))) vCol = piel;
  vSol = iW.z; vPres = iV.w;
  gl_Position = fuera || iV.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : hondo(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0), 0.997);
}`;
const LUZ = /* glsl */ `
vec3 alumbra(vec3 col, vec3 N, float sol) { // la misma receta de urban.js
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.68 + 0.32 * N.y);
  return col * (uSunColor * max(dot(N, uSunDir), 0.0) * sol + amb * (0.62 + 0.38 * sol) + uSunColor * vec3(1.0, 0.93, 0.82) * 0.12 * max(uSunDir.y, 0.0) * (1.0 - 0.4 * N.y));
}`;
const G_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ}
${TRAMA}
uniform float uNoche;
varying vec3 vRel, vN, vCol;
varying float vSol, vPres;
void main() {
  trama(vPres);
  float d = length(vRel);
  gl_FragColor = vec4(applyFog(alumbra(vCol, normalize(vN), vSol * sombraDe(vRel)) + vec3(1.0, 0.70, 0.38) * (vCol * 0.55 + 0.004) * uNoche * (0.75 + 0.25 * normalize(vN).y), cameraPosition.y, vRel, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Sombra en el suelo: contacto bajo los pies y, si da el sol, una silueta tendida hacia el lado contrario.
const S_VERT = /* glsl */ `
${VERT_COMUN}
attribute vec4 iP; // centro relativo a la cámara y rumbo
attribute vec4 iS; // medio largo, medio ancho, alto, presencia
attribute vec2 iL; // sol y pendiente del vehículo
uniform vec3 uSunDir;
varying vec2 vQ, vF; varying vec4 vS; varying vec3 vRel; varying float vSol, vZ;
void main() {
  float hor = max(length(uSunDir.xz), 1e-3), alarga = uSunDir.y > 0.03 ? min(iS.z * hor / uSunDir.y, iS.z * 3.0) : 0.0;
  vec2 u = -uSunDir.xz / hor * alarga, r = vec2(length(iS.xy) + 0.12);
  vec2 q = position.xz * r + max(vec2(0.0), sign(position.xz * u)) * u;
  float co = cos(iP.w), si = sin(iP.w); vQ = vec2(si * q.x + co * q.y, co * q.x - si * q.y); vF = vec2(si * u.x + co * u.y, co * u.x - si * u.y); vS = iS; vSol = iL.x;
  vRel = iP.xyz + vec3(q.x, 0.03 + vQ.x * iL.y, q.y);
  gl_Position = iS.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : hondo(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0), 0.994); vZ = 1.0 + gl_Position.w * 0.994; gl_Position.z = 0.0;
}`;
const S_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uLogF;
varying vec2 vQ, vF; varying vec4 vS; varying vec3 vRel; varying float vSol, vZ;
void main() {
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5; // por píxel: en caras largas y cercanas, interpolar entre vértices deja delante lo de atrás
  float L2 = dot(vF, vF), t = L2 > 1e-4 ? clamp(dot(vQ, vF) / L2, 0.0, 1.0) : 0.0, b = 0.05 + 0.10 * t * min(vS.z, 1.8);
  vec2 q = abs(vQ - vF * t) - vS.xy * (1.0 - 0.25 * t), c = abs(vQ) - vS.xy; // barrido de la planta a lo largo de la sombra
  float tendida = (1.0 - smoothstep(-b, b, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0))) * vSol * sombraDe(vRel) * smoothstep(0.03, 0.12, uSunDir.y) * 0.62;
  float toca = (1.0 - smoothstep(-0.12, 0.12, length(max(c, 0.0)) + min(max(c.x, c.y), 0.0))) * 0.45;
  float a = max(tendida, toca) * vS.w * airTransmit(cameraPosition.y, vRel, length(vRel)).g;
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

// Un búfer entrelazado por tanda (todos los campos de cada instancia seguidos): se rellena en cada cuadro y se sube de una vez.
export class Tanda {
  constructor(geo, mat, max, campos) {
    this.n = 0; this.s = campos.reduce((m, [, k]) => m + k, 0); this.a = new Float32Array(max * this.s); this.b = new THREE.InstancedInterleavedBuffer(this.a, this.s, 1); this.b.setUsage(THREE.DynamicDrawUsage);
    let o = 0; for (const [k, n] of campos) { geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.b, n, o)); o += n; }
    geo.instanceCount = 0; this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  cierra() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.n * this.s); this.b.needsUpdate = true; } }
}
// Cada cuánto da su paso cada quien (s): cerca, en cada cuadro; lejos o detrás de la cámara, por turnos, y entre medio se dibuja siguiendo derecho.
const turno = (d, cerca, medio, lejos) => (d < cerca ? 0 : d < medio ? 0.064 : d < lejos ? 0.098 : 0.195);

// ================= Micros y autos =================
// Circulan por data/vida_vias.json (tools/build_vida.py): tramos de un sentido con sus pistas, y por cuáles pasan
// micros, todo sacado de OpenStreetMap. El ancho y el eje se toman de la calle dibujada, así que las pistas calzan con ella si cambia.
// Las micros siguen solo tramos con recorridos, por la derecha, y paran en sus paraderos. En los cruces se turnan dos fases.
const ALCANCE = 230, MAXA = 52, MAXM = 14, PASO = 700; // m a la redonda con vehículos; autos y micros a la vez; m entre micros de un mismo recorrido
const CLASE = [ // auto y micro: eje delantero desde el centro, distancia entre ejes, medio largo, medio ancho, alto
  { eje: 1.30, D: 2.62, l: 2.14, a: 0.88, h: 1.46 }, { eje: 3.35, D: 6.0, l: 6.08, a: 1.275, h: 3.3 },
];
const LARGO = [[-0.9, 0, 0.9], [-0.97, -0.33, 0.33, 0.97]]; // puntos a lo largo de cada uno con que se mira el choque
export const PINTURA = ['E6E6E3', 'C9CCCE', '8D9195', '4A4E53', '1C1E21', 'E6E6E3', 'B9BCBE', '7E1F22', '1F3A5C', '5B6B73', 'A79F8E', '26282B'].map(color), TAXI = [color('17181A'), color('E9B21C')];

export class Carroceria {
  constructor() { this.p = []; this.n = []; this.m = []; this.i = []; }
  cara(P, mat) { const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), o = this.p.length / 3; for (const q of P) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.m.push(mat); } for (let k = 1; k + 1 < P.length; k++) this.i.push(o, o + k, o + k + 1); }
  // Cuerpo por anillos rectangulares [alto, medio ancho, atrás, adelante]; mats: material de cada faja; tapa: el de arriba.
  anillos(R, mats, tapa) {
    const e = ([y, a, z0, z1]) => [[-a, y, z1], [a, y, z1], [a, y, z0], [-a, y, z0]];
    for (let j = 0; j + 1 < R.length; j++) { const A = e(R[j]), B = e(R[j + 1]); for (let k = 0; k < 4; k++) this.cara([A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]], mats[j]); }
    this.cara(e(R[R.length - 1]), tapa);
  }
  rueda(x, z, r, w) { const s = Math.sign(x), K = 10, P = (k, d) => { const t = (k / K) * 6.28319; return [x + s * d, r + Math.sin(t) * r, z + Math.cos(t) * r]; }; for (let k = 0; k < K; k++) { const q = [P(k, 0), P(k, -w), P(k + 1, -w), P(k + 1, 0)]; this.cara(s > 0 ? q : q.reverse(), 3); } const d = Array.from({ length: K }, (_, k) => P(k, 0)); this.cara(s > 0 ? d.reverse() : d, 3); }
  geo() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 1)); g.setIndex(this.i); return g; }
}
// Materiales: 0 carrocería, 1 cabina con vidrios, 2 techo, 3 rueda.
export const auto = () => { const c = new Carroceria(); c.anillos([[0.24, 0.80, -2.02, 2.0], [0.50, 0.88, -2.14, 2.12], [0.80, 0.86, -2.12, 2.06], [0.92, 0.79, -2.02, 1.15]], [0, 0, 0], 0); c.anillos([[0.90, 0.78, -1.78, 0.98], [1.40, 0.61, -1.32, 0.18], [1.46, 0.52, -1.2, 0.08]], [1, 2], 2); for (const x of [-0.89, 0.89]) for (const z of [-1.32, 1.3]) c.rueda(x, z, 0.32, 0.2); return c.geo(); };
const micro = () => { const c = new Carroceria(); c.anillos([[0.30, 1.22, -5.95, 5.9], [0.42, 1.275, -6.08, 6.06], [1.25, 1.275, -6.08, 6.08], [2.92, 1.25, -6.05, 5.92], [3.08, 1.12, -5.9, 5.7]], [0, 0, 0, 0], 2); c.anillos([[3.0, 0.92, -3.9, 2.6], [3.27, 0.84, -3.7, 2.2]], [2], 2); for (const x of [-1.285, 1.285]) for (const z of [-2.65, 3.35]) c.rueda(x, z, 0.48, 0.3); return c.geo(); };

export const V_VERT = /* glsl */ `
${VERT_COMUN}
attribute float aM;
attribute vec4 iP; // centro relativo a la cámara (en el suelo) y rumbo
attribute vec4 iV; // inclinación, presencia, sol, freno
attribute vec4 iC; // color, color del techo, escala de largo, escala de alto
varying vec3 vRel, vN, vL, vA, vB; varying vec4 vE; varying float vM, vZ;
void main() {
  vec3 p = position, n = normal; vL = p; if (aM < 2.5) p.y *= iC.w; p.z *= iC.z;
  float cp = cos(iV.x), sp = sin(iV.x), co = cos(iP.w), si = sin(iP.w);
  p = vec3(p.x, cp * p.y + sp * p.z, cp * p.z - sp * p.y); n = vec3(n.x, cp * n.y + sp * n.z, cp * n.z - sp * n.y);
  vRel = iP.xyz + vec3(co * p.x + si * p.z, p.y, co * p.z - si * p.x); vN = vec3(co * n.x + si * n.z, n.y, co * n.z - si * n.x);
  vA = tinta(iC.x); vB = tinta(iC.y); vM = aM; vE = iV;
  gl_Position = iV.y <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : hondo(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0), 0.997); vZ = 1.0 + gl_Position.w * 0.997; gl_Position.z = 0.0;
}`;
export const V_FRAG = /* glsl */ `
${ATMOS_GLSL}
${LUZ}
${TRAMA}
uniform float uNoche, uLogF;
#ifndef CAB_A
#define CAB_A 0.98, 0.18
#define CAB_B -1.78, -1.32
#endif
varying vec3 vRel, vN, vL, vA, vB; varying vec4 vE; varying float vM, vZ;
float en(float x, float a, float b) { float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  trama(vE.y);
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5;
  float d = length(vRel), y = vL.y, z = vL.z, ax = abs(vL.x), vidrio = 0.0; vec3 N = normalize(vN), V = vRel / d, col = vA, luz = vec3(0.0); float frente = step(0.0, z), lado;
  #ifdef MICRO
    // Pintura de la flota actual: rojo arriba y al medio, franja de ventanas negra y faldón blanco. Sin textos ni logos.
    const vec3 ROJO = vec3(0.285, 0.012, 0.014), BLANCO = vec3(0.33, 0.33, 0.325), NEGRO = vec3(0.010, 0.010, 0.012);
    lado = step(ax, 1.29) * step(1.2, ax) * step(abs(z), 5.8); col = ROJO;
    if (lado > 0.5) {
      col = mix(col, BLANCO, 1.0 - en(y, 0.86, 9.0));
      float ven = en(y, 1.22, 2.70), par = en(abs(fract(z / 1.42) - 0.5), 0.47, 0.6); col = mix(col, NEGRO, ven); vidrio = ven * (1.0 - par) * 0.8;
      if (vL.x < 0.0) { float p = max(en(z, 4.35, 5.55), en(z, -0.15, 1.15)) * en(y, 0.42, 2.62), h = en(abs(z - (z > 3.0 ? 4.95 : 0.5)), 0.03, 9.0); col = mix(col, NEGRO * 1.6, p); vidrio = mix(vidrio, h * 0.7 * en(y, 0.6, 2.5), p); }
      col = mix(col, NEGRO, step(length(vec2(min(abs(z - 3.35), abs(z + 2.65)), y - 0.48)), 0.60));
    } else if (y < 2.99) {
      if (frente > 0.5) {
        col = mix(col, BLANCO, 1.0 - en(y, 0.70, 9.0)); float p = en(y, 1.22, 2.94); col = mix(col, NEGRO, p); vidrio = p * 0.8;
        float l = en(y, 2.56, 2.82) * en(ax, -1.0, 0.86); luz += vec3(0.75, 0.33, 0.02) * l * (0.35 + 0.65 * step(0.45, fract(sin(floor(vL.x * 9.0) * 12.9 + floor(y * 14.0) * 78.2) * 437.5))) * 0.8; vidrio *= 1.0 - l;
        float f = en(y, 0.74, 0.92) * en(ax, 0.86, 1.14); col = mix(col, vec3(0.42), f); luz += vec3(1.0, 0.92, 0.75) * f * (0.15 + 1.6 * uNoche);
      } else { col = mix(col, BLANCO, 1.0 - en(y, 0.72, 9.0)); float p = en(y, 1.95, 2.70) * en(ax, -1.0, 1.02); col = mix(col, NEGRO, p); vidrio = p * 0.6; float f = en(y, 0.95, 1.40) * en(ax, 1.06, 1.20); col = mix(col, vec3(0.22, 0.01, 0.01), f); luz += vec3(0.9, 0.03, 0.02) * f * (0.6 * vE.w + 0.5 * uNoche); }
    }
    luz += vec3(1.0, 0.86, 0.62) * vidrio * uNoche * (0.05 + 0.13 * smoothstep(1.2, 2.7, y)) * lado; // luz interior
  #else
    lado = step(abs(N.y), 0.75);
    if (vM > 1.5) col = vB;
    else if (vM > 0.5) { float q = (y - 0.90) / 0.5, za = mix(CAB_A, q), zb = mix(CAB_B, q), la = mix(0.78, 0.61, q); col = vB; vidrio = en(y, 0.94, 1.36); if (ax > la - 0.03) vidrio *= en(z, zb + 0.16, za - 0.10) * en(abs(z + 0.42), 0.045, 9.0); else vidrio *= en(ax, -1.0, la - 0.07); col = mix(col, vec3(0.012), vidrio); }
    else {
      float punta = step(1.95, abs(z)); col *= 1.0 - 0.75 * (1.0 - smoothstep(0.24, 0.34, y));
      col = mix(col, vec3(0.012), step(length(vec2(min(abs(z - 1.3), abs(z + 1.32)), y - 0.32)), 0.385) * step(0.7, ax));
      float f = punta * en(y, 0.56, 0.74) * en(ax, 0.50, 0.83); if (frente > 0.5) { col = mix(col, vec3(0.40), f); luz += vec3(1.0, 0.93, 0.78) * f * (0.1 + 1.6 * uNoche); col = mix(col, vec3(0.015), punta * en(y, 0.36, 0.52) * en(ax, -1.0, 0.55)); } else { col = mix(col, vec3(0.20, 0.01, 0.01), f); luz += vec3(0.9, 0.03, 0.02) * f * (0.7 * vE.w + 0.5 * uNoche); }
      col = mix(col, vec3(0.30), punta * en(y, 0.42, 0.52) * en(ax, -1.0, 0.24)); // patente, sin texto
    }
  #endif
  if (vM > 2.5) { vidrio = 0.0; luz = vec3(0.0); float r = length(vec2(min(abs(z - EJE_A), abs(z + EJE_B)), y - RADIO_R)); col = mix(vec3(0.16), vec3(0.012), smoothstep(0.58, 0.64, r / RADIO_R)); }
  vec3 c = alumbra(col, N, vE.z * sombraDe(vRel + N * 0.2)) + vec3(1.0, 0.70, 0.38) * col * uNoche * 0.35; float fr = pow(1.0 - max(dot(-V, N), 0.0), 4.0); vec3 R = reflect(V, N);
  vec3 cielo = mix(uAmbient * 0.22, skyColor(R), smoothstep(-0.05, 0.35, R.y)) * (0.35 + 0.65 * vE.z);
  c += cielo * (vidrio * (0.10 + 0.6 * fr) + (vM < 2.5 ? (1.0 - vidrio) * (0.025 + 0.22 * fr) : 0.0)) + luz;
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Rodado {
  constructor({ hf, env, urban, props, infra, sol, zonas, parte, paisaje, extras, flota }) {
    this.flota = flota; this.paisaje = paisaje; this.extras = extras; this.redes = []; this.actual = null; this.fijos = []; this.pilas = []; this.por = []; this.nfijos = 0; this.reserva = 0;
    this.parte = parte; this.maxa = Math.round(MAXA * parte); this.maxm = Math.round(MAXM * parte);
    Object.assign(this, { hf, urban, props, infra, sol }); this.group = new THREE.Group(); this.lista = []; this.propios = []; /* vehículos que maneja otro (la micro de la historia) */ this.red = null; this.t = 0; this.cuadro = 0; this.quieto = ''; this.obras = []; this.nace_ = 0; this.uNoche = { value: 0 };
    const mat = (defines) => new THREE.ShaderMaterial({ uniforms: { ...env, uNoche: this.uNoche }, vertexShader: V_VERT, fragmentShader: V_FRAG, defines }), campos = [['iP', 4], ['iV', 4], ['iC', 4]];
    this.tandas = flota ? [] : [new Tanda(auto(), mat({ EJE_A: '1.3', EJE_B: '1.32', RADIO_R: '0.32' }), MAXA, campos), new Tanda(micro(), mat({ MICRO: 1, EJE_A: '3.35', EJE_B: '2.65', RADIO_R: '0.48' }), MAXM, campos)];
    if (!flota) this.group.add(...this.tandas.map((t) => t.mesh));
    this.carga = pideDespues(new URL('../data/vida_vias.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.formato === 1) this.redes.unshift({ d, rect: [12500, 40200, 19000, 44500] }); }).catch(() => {}); // sin el archivo, solo hay gente
  }
  // La red de una comuna (si trae tramos; Providencia usa la del centro) y sus autos estacionados.
  comuna(q, d) {
    if (d.tramos) this.redes.push({ d, rect: [q.x0 - 250, q.z0 - 250, q.x1 + 250, q.z1 + 250], ralo: true });
    for (const [x, z, a, lado] of d.estacionados) this.fijos.push({ x: x / 10, z: z / 10, a: a / 1000, lado, puesto: null });
    this.quieto = '';
  }
  // Deja armada la red del lugar donde está la cámara.
  elige(x, z) {
    const r = this.redes.find((q) => x > q.rect[0] && x < q.rect[2] && z > q.rect[1] && z < q.rect[3]);
    if (this.region && !this.region.falla) return !!(this.red && this.red.length); // las piezas las pone y saca vida_region.js
    if (!r) return false;
    if (r !== this.actual) { this.actual = r; this.ralo = !!r.ralo; this.pilas = pilas(this.paisaje, ...r.rect); this._red(r.d); }
    return true;
  }
  // En las comunas, las calles de barrio sin micro no llevan tránsito: el juego las dibuja angostas y son de los estacionados.
  _quieta(e) { return e.ralo && e.v < 8 && !e.r; }
  _estorbo(x, z, r) {
    for (const p of this.pilas) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.tx + dz * p.tz) < p.l / 2 + r && Math.abs(dz * p.tx - dx * p.tz) < p.a / 2 + r) return true; }
    if (!this.extras.length) return false; const y = this.hf.height(x, z, true) + 0.5; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => empuja(this.extras, x + a, z + b, y));
  }
  // Un estacionado: arrimado a la solera de lo que el juego dibuja, sin estorbar ninguna pista. null si ahí no cabe.
  _estaciona(f) {
    const u = [Math.sin(f.a), Math.cos(f.a)], b = this._borde(f.x, f.z, u, 4); if (!b) return null;
    const borde = f.lado > 0 ? b[1] : b[0]; if (borde < 1.9) return null;
    const cerca = ((this.celdas ? this.celdas.get(Math.floor(f.x / 128) * 65536 + Math.floor(f.z / 128)) : this.red) || []).filter((e) => !this._quieta(e) && Math.hypot(e.mx - f.x, e.mz - f.z) < e.L / 2 + 12);
    for (const fuera of cerca.some((e) => e.reg) ? [0.95, 0.65, 0.35, 0.05, -0.2] : [0.95, 0.65, 0.35]) { // si no cabe entero en la calzada, con dos ruedas en la vereda
      const q = f.lado * (borde - fuera), x = f.x - u[1] * q, z = f.z + u[0] * q;
      if (this._estorbo(x, z, 1.1) || this._tapado(x, z, 1.0)) continue;
      const libre = cerca.every((e) => this._via(e).carriles.every((c) => c.malo || c.P.every((p, k) => { if (!k) return true; const a = c.P[k - 1], ex = p[0] - a[0], ez = p[1] - a[1], l2 = ex * ex + ez * ez || 1e-6, m = e.reg ? (e.r ? 2.05 : 1.77) : e.r ? 2.3 : 1.9;
        return [-1.5, 0, 1.5].every((s) => { const px = x + u[0] * s, pz = z + u[1] * s, t = Math.max(0, Math.min(1, ((px - a[0]) * ex + (pz - a[1]) * ez) / l2)); return (px - a[0] - ex * t) ** 2 + (pz - a[1] - ez * t) ** 2 > m * m; }); })));
      if (libre) return { x, z, fx: u[0], fz: u[1] };
    }
    return null;
  }
  // Los estacionados de alrededor, de a pocos por cuadro y donde no se vea aparecer.
  _fija(cx, cz, J) {
    const f = this.ver, max = Math.round(this.maxa * 0.45), tel = this.parte < 1, t0 = performance.now();
    if (!this.por.length && this.t > 0.5) this.llega = false;
    const ini = this.t < 1.5 || (tel && this.llega && this.t < 10); // en teléfono se reparten por tiempo: a lo más unos 4 ms por cuadro, y los de la llegada pueden tardar más
    for (let n = 0; n < (ini ? 12 : 2) && this.por.length; n++) {
      if (tel && performance.now() - t0 > 4) break;
      const q = this.por.pop(); if (q.g) continue; const dx = q.x - cx, dz = q.z - cz, d = Math.hypot(dx, dz);
      if (d > 130 || (!ini && d < 90 && dx * f.x + dz * f.z > 0.35 * d)) continue;
      if (this.nfijos >= max) { // lleno: deja su lugar el más lejano
        let k = -1, m = d + 25; for (let i = 0; i < this.lista.length; i++) { const g = this.lista[i]; if (!g.fijo) continue; const l = Math.hypot(g.x - cx, g.z - cz); if (l > m && (g.x - cx) * f.x + (g.z - cz) * f.z < 0.35 * l) { m = l; k = i; } }
        if (k < 0) continue; this._saca(k);
      }
      const p = q.puesto === null ? (q.puesto = this._estaciona(q) || false) : q.puesto; if (!p || !this._libre(p.x, p.z, 2.3) || Math.hypot(p.x - J.x, p.z - J.z) < 5) continue;
      const r = azar(Math.round(q.x * 31 + q.z * 17)), c = PINTURA[Math.floor(r() * PINTURA.length)], t = r(), y = this._y(p.x, p.z, p.fx, p.fz), dy = this._y(p.x + p.fx, p.z + p.fz, p.fx, p.fz) - this._y(p.x - p.fx, p.z - p.fz, p.fx, p.fz);
      q.g = { fijo: true, f: q, m: 0, ...p, y, inc: Math.atan2(dy, 2), v: 0, wx: 0, wz: 0, debe: 0, freno: 0, pres: this.t < 1.5 ? 1 : 0, sol: this.sol(p.x, y + 1.2, p.z), d, c0: c, c1: c, via: {}, sig: null, n: this.nace_++, largo: 0.9 + r() * 0.17, alto: t < 0.42 ? 1.13 + r() * 0.08 : 0.98 + r() * 0.06 };
      if (this.flota) this._viste(q.g, elige('quieto', r()), r(), r());
      this.lista.push(q.g); this.nfijos++;
    }
  }
  // Modelo y color de un vehículo de la flota (autos2.js). fl: cuánto más largo que el de las cuentas del tránsito.
  _viste(g, mod, x, y) { g.mod = mod; const F = FICHA[mod]; g.fl = F.l / CLASE[g.m].l; g.andado = 0; [g.c0, g.c1] = pinta(mod, x, y, color); g.largo = 0.97 + 0.06 * y; g.alto = 0.97 + 0.06 * x; }
  _saca(k) { const g = this.lista[k]; if (g.fijo) { g.f.g = null; this.nfijos--; } this.lista[k] = this.lista[this.lista.length - 1]; this.lista.pop(); }
  vacia() { for (const g of this.lista) if (g.fijo) g.f.g = null; for (const q of this.fijos) q.puesto = null; this.nfijos = 0; this.llega = true; this.por.length = 0; this.lista.length = 0; this.obras.length = 0; this.quieto = ''; this.t = 0; this.cuadro = 0; this.nace_ = 0; this.azar = azar(SEMILLA + 7); if (this.red) for (const e of this.red) { e.act = false; e.v_ = null; } }
  _arista(i, a, b, n, total, v, r, P, par) {
    let L = 0; for (let k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    const u = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }, m = P[P.length >> 1], a20 = (Q) => { let k = 1; while (k < Q.length - 1 && Math.hypot(Q[k][0] - Q[0][0], Q[k][1] - Q[0][1]) < 20) k++; return u(Q[0], Q[k]); }, w = a20([...P].reverse());
    return { i, a, b, va: a20(P), viene: [-w[0], -w[1]], n, total, v, r, P, L, par, ini: u(P[0], P[1]), fin: u(P[P.length - 2], P[P.length - 1]), mx: (P[0][0] + P[P.length - 1][0] + m[0]) / 3, mz: (P[0][1] + P[P.length - 1][1] + m[1]) / 3, act: false, v_: null, ralo: false, reg: false, k: 1, t0: 0, t1: 0, dentro: false, turno: -1, contra: false, fase: 0 };
  }
  _puntos(D) { const P = [[D[0] / 10, D[1] / 10]]; let x = D[0], z = D[1]; for (let k = 2; k < D.length; k += 2) { x += D[k]; z += D[k + 1]; P.push([x / 10, z / 10]); } return P; }
  // Las piezas del grafo: la red de un sector o la de una zona de la región. ka y kb son las puntas en dm: así se unen entre sí.
  _delSector(q, n) {
    return q.d.tramos.map(([a, b, pistas, total, v, r, D, par], i) => { const A = q.d.nodos[a], B = q.d.nodos[b]; return { sector: true, i, ka: A[0] * 4194304 + A[1], kb: B[0] * 4194304 + B[1], oa: a, ob: b, n: pistas, total, v, r, D, par, ralo: !!q.ralo }; });
  }
  *_pon(clave, lista, rect) {
    if (!this.piezas) { this.piezas = new Map(); this.nodos = new Map(); this.libres = []; this.N = []; this.red = []; this.celdas = new Map(); this.cruces = new Map(); this.vacia(); }
    const E = [];
    for (let k = 0; k < lista.length; k++) {
      const t = lista[k]; let e;
      if (t.sector) { e = this._arista(t.i, 0, 0, t.n, t.total, t.v, t.r, this._puntos(t.D), t.par); e.ralo = t.ralo; }
      else { const P = t.P.map(([x, z]) => [x / 10, z / 10]), A = t.P[0], B = t.P[t.P.length - 1]; e = this._arista((Math.imul(A[0], 73856093) ^ Math.imul(B[1], 19349663) ^ B[0]) >>> 8, 0, 0, t.n, t.total, t.v, t.r, P, t.par); e.ralo = e.reg = true; e.k = t.k; t.ka = A[0] * 4194304 + A[1]; t.kb = B[0] * 4194304 + B[1]; }
      E.push([e, t]); if (k % 60 === 59) yield;
    }
    const nodo = (k, o) => { let i = this.nodos.get(k); if (i === undefined) { i = this.libres.length ? this.libres.pop() : this.N.length; this.nodos.set(k, i); this.N[i] = { x: Math.floor(k / 4194304) / 10, z: (k % 4194304) / 10, k, o: o ?? k % 4001, sale: [], entra: [], g: i, i }; } return i; };
    const mias = [];
    for (const [e, t] of E) { e.a = nodo(t.ka, t.oa); e.b = nodo(t.kb, t.ob); this.N[e.a].sale.push(e); this.N[e.b].entra.push(e); mias.push(e); }
    for (const e of mias) this.red.push(e);
    const P = [];
    if (this.paisaje) for (const v of this.paisaje.viaductos) { const n = P.length; P.push(...pilas({ viaductos: [v], _perfil: (q) => this.paisaje._perfil(q) }, ...rect)); if (P.length > n) yield; }
    this.piezas.set(clave, { E: mias, pilas: P });
    yield* this._cruza(); this._listo(clave);
  }
  *_quita(clave) {
    const p = this.piezas && this.piezas.get(clave); if (!p) return;
    this.piezas.delete(clave); const fuera = new Set(p.E);
    this.red = this.red.filter((e) => !fuera.has(e)); yield;
    let k = 0;
    for (const e of p.E) {
      for (const [i, lado] of [[e.a, 'sale'], [e.b, 'entra']]) { const n = this.N[i]; if (!n) continue; const l = n[lado], j = l.indexOf(e); if (j >= 0) l.splice(j, 1); if (!n.sale.length && !n.entra.length) { this.nodos.delete(n.k); this.N[i] = undefined; this.libres.push(i); } }
      if (++k % 500 === 0) yield;
    }
    for (let n = this.lista.length - 1; n >= 0; n--) { const g = this.lista[n]; if (!g.fijo && (fuera.has(g.e) || (g.sig && fuera.has(g.sig.e)) || fuera.has(g.via.e))) { this.lista[n] = this.lista[this.lista.length - 1]; this.lista.pop(); } }
    yield* this._cruza(); this._listo(clave);
  }
  _listo(clave) { if (clave.startsWith('sector') || !this.actual) this.actual = {}; this.quieto = ''; this.obras.length = 0; this.cerca_ = null; }
  // Cruces, fases de semáforo, hasta dónde llega cada pista y el índice por celdas: se rehacen de a poco y se cambian de una vez.
  *_cruza() {
    const T = this.red, N = this.N, cabeza = new Map(), raiz = (i) => { let c; while ((c = cabeza.get(i)) !== undefined && c !== i) i = c; return i; };
    let w = 0;
    for (const e of T) { if (e.L < 30) { const a = raiz(e.a), b = raiz(e.b); if (a !== b) cabeza.set(a, b); } if (++w % 1500 === 0) yield; }
    const cruces = new Map();
    for (const e of T) { const k = raiz(e.b); e.dentro_ = raiz(e.a) === k; if (!e.dentro_) { let l = cruces.get(k); if (!l) cruces.set(k, (l = [])); l.push(e); } if (++w % 800 === 0) yield; }
    for (const e of T) { e.dentro = e.dentro_; if (++w % 3000 === 0) yield; }
    for (const [k, E] of cruces) {
      const p = E.reduce((m, e) => (e.v * e.n > m.v * m.n ? e : m)); let dos = false;
      for (const e of E) { e.fase = Math.abs(e.fin[0] * p.fin[0] + e.fin[1] * p.fin[1]) > 0.7 ? 0 : 1; if (e.fase) dos = true; }
      const o = N[k] ? N[k].o : 0; for (const e of E) { e.turno = dos ? (o * 7.3) % 40 : -1; e.contra = E.some((q) => q !== e && q.fin[0] * e.fin[0] + q.fin[1] * e.fin[1] < -0.7); if (++w % 300 === 0) yield; }
    }
    this.cruces = cruces;
    const an = (i, u) => { const n = N[i]; let m = 0; if (n) for (const l of [n.sale, n.entra]) for (const e of l) { const d = e.a === i ? e.va : e.viene; if (Math.abs(d[0] * u[0] + d[1] * u[1]) < 0.75) m = Math.max(m, e.total * 1.6 + 3.2); } return m; };
    for (const e of T) { let t0 = an(e.a, e.va), t1 = an(e.b, e.viene); const s = t0 + t1, max = Math.max(0, e.L - 1.5); if (s > max) { t0 *= max / s; t1 *= max / s; } if (t0 !== e.t0 || t1 !== e.t1) { e.t0 = t0; e.t1 = t1; e.v_ = null; } if (++w % 300 === 0) yield; }
    const celdas = new Map();
    for (const e of T) {
      const R = e.L / 2 + 12; for (let i = Math.floor((e.mx - R) / 128); i <= Math.floor((e.mx + R) / 128); i++) for (let j = Math.floor((e.mz - R) / 128); j <= Math.floor((e.mz + R) / 128); j++) { const k = i * 65536 + j; let l = celdas.get(k); if (!l) celdas.set(k, (l = [])); l.push(e); }
      if (++w % 300 === 0) yield;
    }
    this.celdas = celdas;
  }
  _red(d) {
    const N = d.nodos.map(([x, z]) => ({ x: x / 10, z: z / 10, sale: [], entra: [], g: -1 }));
    const T = (this.red = d.tramos.map(([a, b, n, total, v, r, D, par], i) => { const e = this._arista(i, a, b, n, total, v, r, this._puntos(D), par); e.ralo = this.ralo; return e; }));
    this.celdas = null;
    for (const e of T) { N[e.a].sale.push(e); N[e.b].entra.push(e); }
    // Cruces: los nodos a menos de 30 m por una calle son el mismo cruce (una avenida con bandejón tiene dos).
    const cabeza = N.map((_, i) => i), raiz = (i) => { while (cabeza[i] !== i) i = cabeza[i] = cabeza[cabeza[i]]; return i; }; for (const e of T) if (e.L < 30) cabeza[raiz(e.a)] = raiz(e.b);
    this.cruces = new Map(); N.forEach((n, i) => { n.g = raiz(i); });
    for (const e of T) { e.dentro = N[e.a].g === N[e.b].g; if (e.dentro) continue; const k = N[e.b].g; if (!this.cruces.has(k)) this.cruces.set(k, []); this.cruces.get(k).push(e); }
    for (const [k, E] of this.cruces) { const p = E.reduce((m, e) => (e.v * e.n > m.v * m.n ? e : m)); let dos = false; for (const e of E) { e.fase = Math.abs(e.fin[0] * p.fin[0] + e.fin[1] * p.fin[1]) > 0.7 ? 0 : 1; if (e.fase) dos = true; } for (const e of E) { e.turno = dos ? (k * 7.3) % 40 : -1; e.contra = E.some((o) => o !== e && o.fin[0] * e.fin[0] + o.fin[1] * e.fin[1] < -0.7); } }
    N.forEach((n, i) => { n.i = i; }); const an = (n, u) => [...n.sale, ...n.entra].reduce((m, e) => { const w = e.a === n.i ? e.va : e.viene; return Math.abs(w[0] * u[0] + w[1] * u[1]) < 0.75 ? Math.max(m, e.total * 1.6 + 3.2) : m; }, 0);
    for (const e of T) { e.t0 = an(N[e.a], e.va); e.t1 = an(N[e.b], e.viene); const s = e.t0 + e.t1, max = Math.max(0, e.L - 1.5); if (s > max) { e.t0 *= max / s; e.t1 *= max / s; } }
    this.N = N; this.vacia();
  }
  // Lo dibujado a cada lado del eje en ese punto: [izquierda, derecha] en m, o null si ahí no se distingue la calle.
  _borde(x, z, u, nom) {
    if (this.urban && this.urban.dentro(x, z)) {
      const q = this.urban._en(x, z), lx = x - q.x0, lz = z - q.z0; if (q._capa(lx, lz) !== 1) return null;
      const va = (s) => { let d = 0; while (d < nom + 1.5 && q._capa(lx - u[1] * s * (d + 0.5), lz + u[0] * s * (d + 0.5)) === 1) d += 0.5; return d; }; return [va(-1), va(1)];
    }
    const s = this.props.streets.nearest(x, z, 9); if (!s || Math.abs(s.tx * u[0] + s.tz * u[1]) < 0.85) return null;
    const c = -s.px * u[1] + s.pz * u[0]; return s.hw - Math.abs(c) < 0.8 ? null : [s.hw + c, s.hw - c];
  }
  // ¿Se mete ahí una casa o un tronco? (algunas huellas de casas pisan la calle dibujada)
  _tapado(x, z, r) {
    if (this._estorbo(x, z, r)) return true;
    const P = this.props, real = P.real; if (!real || (this.urban && this.urban.dentro(x, z))) return false;
    for (const ti of [3, 5, 6, 9]) {
      const T = P.types[ti].cell, m = ti === 5 ? 30 : 2; for (let i = Math.floor((x - m) / T); i <= Math.floor((x + m) / T); i++) for (let j = Math.floor((z - m) / T); j <= Math.floor((z + m) / T); j++) {
        const l = real[ti].get(i * 65536 + j); if (!l) continue;
        for (let n = 0; n < l.length; n += 5) {
          const dx = x - l[n], dz = z - l[n + 1], s = l[n + 3]; if (ti !== 5) { if (Math.hypot(dx, dz) < r + 0.12 * s) return true; continue; }
          const c = Math.cos(l[n + 2]), q = Math.sin(l[n + 2]); if (Math.hypot(Math.max(0, Math.abs(c * dx - q * dz) - Math.floor(-s / 1000) * 0.05), Math.max(0, Math.abs(q * dx + c * dz) - (-s - Math.floor(-s / 1000) * 1000) * 0.05)) < r) return true;
        }
      }
    }
    return false;
  }
  _via(e) { // pistas de un tramo sobre la calle dibujada
    if (e.v_) return e.v_;
    const P = e.P, M = [], paso = Math.max(1, Math.round((e.L - e.t0 - e.t1) / 5)); let k = 1, a = 0;
    for (let j = 0; j <= paso; j++) { const s = e.t0 + ((e.L - e.t0 - e.t1) * j) / paso; for (;;) { const l = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); if (s <= a + l || k === P.length - 1) { const t = Math.min(1, (s - a) / (l || 1)); M.push({ x: P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, z: P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t }); break; } a += l; k++; } }
    const nom = (e.total * 3.25) / 2, B = M.map((p, j) => { const o = M[Math.max(0, j - 1)], q = M[Math.min(M.length - 1, j + 1)], l = Math.hypot(q.x - o.x, q.z - o.z); p.u = l > 0.1 ? [(q.x - o.x) / l, (q.z - o.z) / l] : e.fin; return (p.b = this._borde(p.x, p.z, p.u, nom)); }).filter(Boolean);
    const med = (i) => { const l = B.map((b) => b[i]).sort((p, q) => p - q); return l.length ? l[l.length >> 1] : nom; }, I = med(0), D = med(1), w = I + D, justo = B.length ? B.map((b) => b[0] + b[1]).sort((p, q) => p - q)[Math.floor(B.length * 0.15)] : w; // las pistas que caben también donde se angosta
    const doble = e.n < e.total, n = Math.max(doble ? 2 : 1, Math.min(e.total, Math.floor(justo / 2.55))), mias = Math.max(1, Math.min(doble ? n - 1 : n, Math.round((e.n * n) / e.total)));
    const sinCalle = e.reg && B.length < M.length * 0.7, enCalle = (x, z) => !e.reg || this.props.streets.pisa(x, z, -0.7) || (this.urban && this.urban.dentro(x, z));
    const carriles = []; for (let c = 0; c < mias; c++) {
      const o = M.map((p) => { let v = -I + ((n - mias + c + 0.5) * w) / n;
        if (e.reg && p.b && p.b[0] + p.b[1] < 10) { const eje = (p.b[1] - p.b[0]) / 2, lim = Math.max(e.r ? 1.35 : 1.0, (p.b[0] + p.b[1]) / 2 - 2.7); v = eje + Math.max(-lim, Math.min(lim, v - eje)); }
        return p.b ? (p.b[0] + p.b[1] < 2.9 ? (p.b[1] - p.b[0]) / 2 : Math.max(1.4 - p.b[0], Math.min(p.b[1] - 1.4, v))) : v; });
      let malo = sinCalle; if (!malo) M.forEach((p, j) => { for (const d of [0, -0.4, 0.4, -0.8, 0.8, -1.2, 1.2]) { const x = p.x - p.u[1] * (o[j] + d), z = p.z + p.u[0] * (o[j] + d); if (enCalle(x, z) && !this._tapado(x, z, 1.3)) { o[j] += d; return; } } malo = true; });
      carriles.push(this._camino(M.map((p, j) => { const q = (o[Math.max(0, j - 1)] + 2 * o[j] + o[Math.min(o.length - 1, j + 1)]) / 4; return [p.x - p.u[1] * q, p.z + p.u[0] * q]; }), e)); carriles[c].malo = malo;
    }
    return (e.v_ = { carriles });
  }
  // (dx, dz): hacia dónde va; antes: a qué altura venía. Con las dos, lo que pasa bajo un paso sobre nivel no se sube a su
  // tablero y lo que va por él sigue su pendiente sin saltar a otro.
  _y(x, z, dx, dz, antes) { const y = this.hf.height(x, z, true), e = this.infra && this.infra.elevados; return this.infra ? Math.max(y, Math.min(y + (e ? 60 : 9), this.infra.deckAt(x, z, dx, dz, e && antes !== undefined ? antes + 1.3 : Infinity))) : y; }
  _camino(P, e) { const s = [0]; for (let k = 1; k < P.length; k++) s.push(s[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); return { P, s, L: s[s.length - 1], y: P.reduce((l, [x, z], k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; l.push(this._y(x, z, b[0] - a[0], b[1] - a[1], l[k - 1])); return l; }, []), e }; }
  _pto(c, s, g) { let k = g.k || 1; if (k >= c.s.length) k = c.s.length - 1; while (k < c.s.length - 1 && s > c.s[k]) k++; while (k > 1 && s < c.s[k - 1]) k--; g.k = k; const l = c.s[k] - c.s[k - 1] || 1e-6, t = (s - c.s[k - 1]) / l, a = c.P[k - 1], b = c.P[k]; g.px = a[0] + (b[0] - a[0]) * t; g.pz = a[1] + (b[1] - a[1]) * t; g.py = c.y[k - 1] + (c.y[k] - c.y[k - 1]) * Math.min(1, Math.max(0, t)); }
  // Por dónde sigue: solo hacia adelante o doblando desde la pista que corresponde; nunca en U ni a la izquierda contra el tránsito.
  _sigue(e, c, m) {
    const nc = this._via(e).carriles.length, op = []; let suma = 0;
    for (const o of this.N[e.b].sale) {
      if (o.b === e.a || (m && !o.r) || this._quieta(o)) continue; const cs = e.viene[0] * o.va[0] + e.viene[1] * o.va[1], a = Math.atan2(e.viene[0] * o.va[1] - e.viene[1] * o.va[0], cs); if (cs < -0.5) continue; // a > 0: hacia la derecha; el rumbo se mira a 20 m, porque una salida parte casi derecha
      const g = Math.abs(a) < 0.6 ? 0 : a > 0 ? 1 : -1; if ((g > 0 && c !== nc - 1) || (g < 0 && (c || e.contra || e.n < e.total))) continue;
      if (this._via(o).carriles.every((c) => c.malo)) continue;
      const p = (g ? 1 : 5) * (m ? o.r : o.v / 10); op.push([o, g, p]); suma += p;
    }
    if (!op.length) return null; let r = this.azar() * suma; const q = op.find((o) => (r -= o[2]) <= 0) || op[op.length - 1];
    const no = this._via(q[0]).carriles.length; let d = q[1] > 0 ? no - 1 : q[1] < 0 ? 0 : Math.max(0, Math.min(no - 1, Math.round(((c + 0.5) / nc) * no - 0.5)));
    if (m && no > 1) { const h = this.N[q[0].b].sale.filter((o) => o.r && o.b !== q[0].a); d = h.length && h.every((o) => q[0].fin[0] * o.ini[1] - q[0].fin[1] * o.ini[0] < -0.56) ? 0 : no - 1; } // la micro va por la derecha, salvo que solo pueda doblar a la izquierda
    if (this._via(q[0]).carriles[d].malo) d = this._via(q[0]).carriles.findIndex((c) => !c.malo);
    return { e: q[0], c: d, g: q[1] };
  }
  _une(c, o, giro) { // curva del cruce, de una pista a la otra
    const a = c.P[c.P.length - 1], a0 = c.P[c.P.length - 2] || a, b = o.P[0], b1 = o.P[1] || b, u = (p, q, f) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return l > 0.05 ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : f; }, d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = d * (giro ? 0.55 : 0.38), ta = u(a0, a, c.e.fin), tb = u(b, b1, o.e.ini);
    const n = Math.max(1, Math.min(10, Math.ceil(d / 2.2))), P = []; for (let j = 0; j <= n; j++) { const t = j / n, v = 1 - t, A = v * v * v, B = 3 * v * v * t, C_ = 3 * v * t * t, D = t * t * t; P.push([0, 1].map((i) => A * a[i] + B * (a[i] + ta[i] * k) + C_ * (b[i] - tb[i] * k) + D * b[i])); }
    const r = this._camino(P, null); r.giro = giro; return r;
  }
  _libre(x, z, r) { for (const g of this.lista) if (Math.abs(g.x - x) < r + CLASE[g.m].l && Math.abs(g.z - z) < r + CLASE[g.m].l) return false; return true; }
  _nace(e, c, s, m, r) {
    if (this.cuenta[m] >= (m ? this.maxm : this.maxa - this.reserva)) return; const K = CLASE[m], via = this._via(e).carriles[c]; if (!via || via.L < 6 || via.malo) return;
    const g = { m, e, via, c, s, v: e.v * 0.6, k: 1, pres: 0, sol: 1, solq: 1, debe: 0.1 * r(), cada: 0, mira: 0, wx: 0, wz: 0, freno: 0, espera: 0, d: 0, n: this.nace_++, largo: 1, alto: 1, prisa: 0.82 + r() * 0.3, c0: 0, c1: 0, parada: -1, para: 0, orden: 1e9 };
    this._pto(via, s, g); if (!this._libre(g.px, g.pz, K.l + 3) || Math.hypot(g.px - this.jx, g.pz - this.jz) < K.l * 2 + 6) return; // ni sobre otro ni encima del animal
    if (!m) { if (r() < 0.13) [g.c0, g.c1] = TAXI; else { g.c0 = g.c1 = PINTURA[Math.floor(r() * PINTURA.length)]; const t = r(); g.alto = t < 0.42 ? 1.13 + r() * 0.08 : 0.98 + r() * 0.06; g.largo = 0.90 + r() * 0.17; } } // cuatro de cada diez, más altos: camionetas y SUV
    if (this.flota) { // el largo cambia con el modelo: se mira otra vez que quepa
      const c = this.centro, q = azar(Math.imul(e.i + 1, 7919) ^ Math.imul(g.n + 1, 104729)); // sorteo aparte: el tránsito queda igual que sin la flota
      this._viste(g, m ? eligeMicro(q()) : elige(c && c(g.px, g.pz) ? 'centro' : 'mueve', q()), q(), q());
      if (g.fl > 1.1 && !this._libre(g.px, g.pz, K.l * g.fl + 3)) return;
    }
    const x = g.px, z = g.pz, y = g.py; this._pto(via, Math.min(via.L, s + 1), g); let ux = g.px - x, uz = g.pz - z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; Object.assign(g, { px: x, pz: z, rx: x - ux * K.D, rz: z - uz * K.D, x: x - ux * K.eje, z: z - uz * K.eje, y, fx: ux, fz: uz, inc: 0 });
    this.cuenta[m]++; g.sig = this._sigue(e, c, m); this._paradero(g); this.lista.push(g);
  }
  _paradero(g) { g.parada = -1; if (!g.m || !g.via.e || g.c !== this._via(g.e).carriles.length - 1) return; for (const p of g.e.par) if (p - g.e.t0 > g.s + 14 && p - g.e.t0 < g.via.L - 3 && this.azar() < 0.6) { g.parada = p - g.e.t0; g.para = 5 + this.azar() * 7; return; } }
  update(dt, camera, J, noche) {
    this.uNoche.value = noche; if (!this.red) return; const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z; this.t += dt; this.cuadro++; this.jx = J.x; this.jz = J.z;
    if (this.version !== this.props.zoneVersion) { this.version = this.props.zoneVersion; for (const e of this.red) e.v_ = null; // llegaron casas y árboles
      for (let n = this.lista.length - 1; n >= 0; n--) { const g = this.lista[n]; if (g.fijo) this._saca(n); else if (g.via.e && g.via.e.ralo && this._via(g.via.e).carriles[g.c]?.malo !== false) { this.lista[n] = this.lista[this.lista.length - 1]; this.lista.pop(); } }
      for (const q of this.fijos) q.puesto = null; this.quieto = ''; }
    this.cuenta = [0, 0]; for (const g of this.lista) if (!g.fijo) this.cuenta[g.m]++;
    const aqui = Math.floor(cx / 20) * 65536 + Math.floor(cz / 20);
    if (aqui !== this.quieto) { this.por = this.fijos.filter((q) => !q.g && Math.hypot(q.x - cx, q.z - cz) < 130).sort((a, b) => Math.hypot(b.x - cx, b.z - cz) - Math.hypot(a.x - cx, a.z - cz));
      this.reserva = Math.min(Math.round(this.maxa * 0.45), this.nfijos + this.por.length);
      if (this.piezas) this.pilas = [...this.piezas.values()].flatMap((q) => q.pilas).filter((p) => Math.abs(p.x - cx) < ALCANCE + 250 && Math.abs(p.z - cz) < ALCANCE + 250);
      this.quieto = aqui; this.obras.length = 0; this.orilla = []; let m = 0; for (const e of this.red) { const d = Math.hypot(e.mx - cx, e.mz - cz) - e.L / 2; if (d > ALCANCE + 160) { e.act = false; e.v_ = null; } else if (d < ALCANCE + 40) { if (!e.act) this.obras.push([d, e]); if (d < ALCANCE) m += e.L * e.n * e.k; if (d > ALCANCE - 90 && !this._quieta(e)) this.orilla.push(e); } } this.obras.sort((p, q) => q[0] - p[0]); this.meta = [Math.min(this.maxa, (m * this.parte) / 42), 0]; }
    if (this.obras.length) { const t0 = performance.now(); do { const e = this.obras.pop()[1]; e.act = true; this._puebla(e, noche); } while (this.piezas && this.obras.length && performance.now() - t0 < 0.8); }
    else if (this.cuadro % 5 === 0 && this.orilla.length) for (let k = 0, otra = true; otra && k < 8; k++) { // los que se fueron vuelven a entrar por la orilla, donde no se ven
      otra = false; const e = this.orilla[Math.floor(this.azar() * this.orilla.length)], m = e.r && this.azar() < (e.reg ? Math.min(0.2, e.r / 40) : e.r / 9) ? 1 : 0; if (m || this.cuenta[0] < this.meta[0] * (1 - 0.55 * noche)) { const V = this._via(e).carriles, c = m ? V.length - 1 : Math.floor(this.azar() * V.length), s = this.azar() * V[c].L, q = { k: 1 }; this._pto(V[c], s, q); const d = Math.hypot(q.px - cx, q.pz - cz); if (d > ALCANCE + 4 && d < ALCANCE + 80 && (!e.reg || (cx - q.px) * e.fin[0] + (cz - q.pz) * e.fin[1] > 0)) this._nace(e, c, s, m, this.azar); else otra = e.reg; } else otra = e.reg;
    }
    this._fija(cx, cz, J);
    // Dos calles que confluyen pueden dejar dos autos detenidos uno dentro del otro (solo pasa en las redes de las comunas): se va el segundo.
    if (this.cuadro % 20 === 0) for (const g of this.lista) if (!g.fijo && g.e.ralo && !g.fin && g.v < 0.1 && this.lista.some((o) => o !== g && !o.fijo && !o.fin && o.n < g.n && Math.hypot(o.x - g.x, o.z - g.z) < 2 && o.fx * g.fx + o.fz * g.fz > 0.7)) g.fin = true;
    this._rueda(dt, cx, cy, cz, J);
  }
  _puebla(e, noche) {
    const r = azar(SEMILLA ^ Math.imul(e.i + 1, 2654435761)), V = this._via(e).carriles; if (e.L < 18) return;
    if (this._quieta(e)) return;
    for (let s = r() * 60; e.r && s < V[V.length - 1].L; s += Math.max(45, (e.reg ? 2 * PASO : PASO) / e.r) * (0.4 + 1.2 * r())) if (r() < ((V[V.length - 1].L * e.r) / (e.reg ? 2 * PASO : PASO)) * this.parte) this._nace(e, V.length - 1, s, 1, r);
    V.forEach((c, i) => { for (let s = 3 + r() * 40; s < c.L - 2; s += 9 + r() * (e.v > 10 ? 52 : 80)) if (r() > 0.55 * noche && (this.parte === 1 || r() < this.parte) && (e.k >= 1 || r() < e.k)) this._nace(e, i, s, 0, r); });
  }
  _rojo(e) { if (e.dentro || e.turno < 0) return false; const t = (this.t + e.turno) % 40; return e.fase ? !(t > 24 && t < 36.5) : t > 20.5; } // principal 20,5 s, la otra 12,5 s; entre medio se despeja
  _rueda(dt0, cx, cy, cz, J) {
    const G = this.lista, f = this.ver;
    for (let n = G.length - 1; n >= 0; n--) {
      const g = G[n], K = CLASE[g.m];
      if (g.fijo) { const l = Math.hypot(g.x - cx, g.z - cz); g.d = Math.hypot(l, g.y + 1 - cy); g.pres = Math.max(0, Math.min(1, g.pres + (l > 140 ? -dt0 : dt0))); if (l > 165) this._saca(n); continue; }
      g.debe += dt0; if (g.debe < g.cada) continue; const dt = Math.min(g.debe, 0.2); g.debe = 0;
      const hx = g.x - cx, hz = g.z - cz, lejos = Math.sqrt(hx * hx + hz * hz); g.d = Math.sqrt(lejos * lejos + (g.y + 1 - cy) ** 2); g.cada = turno(g.d > 20 && hx * f.x + hz * f.z < -7 ? 90 : g.d, 18, 80, 999); g.pres += Math.max(-dt * 1.4, Math.min(dt, (g.fin || lejos > ALCANCE - 8 ? 0 : 1) - g.pres)); g.pres = Math.max(0, g.pres);
      if (lejos > ALCANCE + 100 || (g.fin && g.pres <= 0) || (g.e.reg && g.pres <= 0 && lejos > ALCANCE && hx * g.fx + hz * g.fz > 0)) { G[n] = G[G.length - 1]; G.pop(); continue; }
      if (dt <= 0) continue;
      // Hasta dónde puede avanzar: el de adelante, el animal, la luz roja, un cruce tapado o su paradero.
      const nariz = K.l * g.largo * (g.fl || 1) - K.eje; let hueco = 60, vmax = g.via.e ? g.via.e.v * g.prisa : g.via.giro ? 5.2 : g.e.v * g.prisa * 0.9; const resta = g.via.L - g.s;
      for (let k = 0; k < G.length; k++) {
        const o = G[k]; if (o === g || o.fijo) continue; const ox = o.x - g.px, oz = o.z - g.pz; if (ox > 40 || ox < -40 || oz > 40 || oz < -40) continue; const delante = ox * g.fx + oz * g.fz, lado = ox * g.fz - oz * g.fx; if (delante < -6 || lado > 8.5 || lado < -8.5) continue;
        if (!o.via.e && g.via.e && o.sig.e === g.e && o.sig.c === g.c) continue; // viene entrando a mi pista: espera él
        if (g.sig && o.sig && o.sig.e === g.sig.e && o.sig.c === g.sig.c && resta < 25 && !(o.via.e && (o.e !== g.e || o.c === g.c))) { // los dos van a la misma pista: primero el que está más cerca de ella, y el otro lo sigue aunque venga al lado
          const mio = resta + (g.via.e ? 3 : 0), suyo = o.via.L - o.s + (o.via.e ? 3 : 0); if (mio < suyo || (mio === suyo && g.n < o.n)) continue;
          hueco = Math.min(hueco, mio - suyo - nariz - CLASE[o.m].l * o.largo * (o.fl || 1) - CLASE[o.m].eje); continue;
        }
        const cs = o.fx * g.fx + o.fz * g.fz; const Q = CLASE[o.m], cruza = cs < 0.6, dentro = !o.via.e || o.e.dentro; if (cs < -0.35 && !dentro) continue; // de frente, cada uno por su lado
        if (cruza && !(g.sig && o.via.e && o.e === g.sig.e && o.c === g.sig.c) && (!dentro || o.orden > g.orden || g.espera > 9)) continue; // en el cruce pasa primero el que entró primero; el que ya está en mi pista de destino, siempre
        if (!cruza && g.n < o.n && (g.x - o.x) * o.fx + (g.z - o.z) * o.fz > 0.3) continue; // dos que se juntan y cada uno ve al otro delante: cede el último en llegar
        for (let i = 0, H = LARGO[o.m]; i < H.length; i++) { const h = H[i], qx = ox + o.fx * Q.l * h * (o.fl || 1), qz = oz + o.fz * Q.l * h * (o.fl || 1), a = qx * g.fx + qz * g.fz, l = Math.abs(qx * g.fz - qz * g.fx); if (a < 0.4 || a > (cruza ? 13 : 45) || l > K.a + (cruza ? Q.a + 0.5 : Q.a * 0.75)) continue; hueco = Math.min(hueco, a - nariz - (cruza ? Q.a : 0.25)); }
      }
      if (Math.abs(J.y - g.y) < 2.5) { const jx = J.x - g.px, jz = J.z - g.pz, a = jx * g.fx + jz * g.fz; if (a > 0 && a < 45 && Math.abs(jx * g.fz - jz * g.fx) < K.a + 0.7) hueco = Math.min(hueco, a - nariz - 0.8); }
      if (g.via.e) {
        const linea = resta - nariz + 0.6;
        if (linea > -0.6 && linea < 45 && this._rojo(g.e) && (g.v * g.v) / 9 < linea + 1.5) hueco = Math.min(hueco, linea + 1.4);
        else if (g.sig && linea > -0.6 && linea < 14 && !g.e.dentro && g.e.turno >= 0) for (const o of G) if (o !== g && o.e === g.sig.e && o.c === g.sig.c && o.via.e && o.s < K.l * 2 + 5 && o.v < 1.2) hueco = Math.min(hueco, linea + 1.4); // no se mete si no va a caber
        if (g.sig && linea > -0.6 && linea < 12 && g.espera < 20) for (let k = 0; k < G.length; k++) { const o = G[k]; if (o !== g && o.via.e && o.e === g.sig.e && o.c === g.sig.c && o.s < CLASE[o.m].l + CLASE[o.m].eje) hueco = Math.min(hueco, linea + 1.4); } // otro recién entró a esa pista: espera a que despeje
        if (g.parada >= 0) { const a = g.parada - g.s; hueco = Math.min(hueco, Math.max(0, a) + 2); if (a < 1.6 && g.v < 0.4 && (g.para -= dt) <= 0) g.parada = -1; }
        if (g.sig && g.sig.g && resta < 16) vmax = Math.min(vmax, 5.2 + resta * 0.4); if (!g.sig && resta < 14) g.fin = true;
      }
      const v = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 2.4 * (hueco - 2)))), antes = g.v; g.v = v > g.v ? Math.min(v, g.v + dt * (g.m ? 1.1 : 1.9)) : Math.max(v, g.v - dt * (hueco < 3 ? 9 : 4.5)); if (hueco < 0.6) g.v = 0; g.freno += ((g.v < antes - 0.004 || g.v < 0.1 ? 1 : 0) - g.freno) * Math.min(1, dt * 8);
      g.espera = g.v < 0.15 && !(g.via.e && this._rojo(g.e)) && g.parada < 0 ? g.espera + dt : 0;
      g.s += g.v * dt; if (this.flota) g.andado += g.v * dt;
      while (g.s > g.via.L) { // pasa de la pista al cruce y del cruce a la pista siguiente
        if (g.via.e) { if (!g.sig) { g.s = g.via.L; g.fin = true; g.v = 0; break; } if (!g.e.dentro) g.orden = this.t + g.n * 1e-6; g.s -= g.via.L; g.via = this._une(g.via, this._via(g.sig.e).carriles[g.sig.c], g.sig.g); g.k = 1; }
        else { g.s -= g.via.L; g.e = g.sig.e; g.c = g.sig.c; g.via = this._via(g.e).carriles[g.c]; g.k = 1; g.sig = this._sigue(g.e, g.c, g.m); this._paradero(g); if (!g.e.dentro) g.orden = 1e9; }
      }
      this._pto(g.via, g.s, g); let ux = g.px - g.rx, uz = g.pz - g.rz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; g.rx = g.px - ux * K.D; g.rz = g.pz - uz * K.D; // el eje trasero sigue al delantero
      const x = g.px - ux * K.eje, z = g.pz - uz * K.eje; g.wx = (x - g.x) / dt; g.wz = (z - g.z) / dt; g.x = x; g.z = z; g.fx = ux; g.fz = uz;
      if ((g.mira -= dt) <= 0 && (g.v > 0.05 || g.mira < -1)) { g.mira = g.d < 80 ? 0.1 : 0.35; const a = this._y(g.px, g.pz, g.fx, g.fz, g.py > g.yq + 1.3 ? g.py : g.yq), b = this._y(g.rx, g.rz, g.fx, g.fz, a); g.yq = b + ((a - b) * (K.D - K.eje)) / K.D; g.iq = Math.atan2(a - b, K.D); g.solq = this.sol(x, g.y + 1.2, z); }
      const q = 1 - Math.exp(-dt * 8); g.y += (g.yq - g.y) * q; g.inc += (g.iq - g.inc) * q; g.sol += (g.solq - g.sol) * q;
    }
  }
  dibuja(camera, S, f, ancho) {
    const { x: cx, y: cy, z: cz } = camera.position; for (const t of this.tandas) t.n = 0;
    for (const G of [this.propios, this.lista]) for (const g of G) {
      const pres0 = Math.min(g.pres, Math.max(0, Math.min(1, (340 - g.d) / 70))); if (pres0 <= 0) continue;
      if (this.ferias && this.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue; // calle con feria: cortada (ferias.js)
      const x = g.x + g.wx * g.debe - cx, y = g.y - cy, z = g.z + g.wz * g.debe - cz, K = CLASE[g.m], d = Math.sqrt(x * x + (y + 1) * (y + 1) + z * z); if (d > K.l * 2.5 && (x * f.x + (y + 1) * f.y + z * f.z) / d < ancho - (K.l * 1.1) / d) continue;
      const giro = Math.atan2(g.fx, g.fz);
      if (this.flota) {
        const F = FICHA[g.mod]; if (F.micro && g.ruta === undefined && d < 220) g.ruta = this.flota.recorridos?.elige(g.x, g.z, g.fx, g.fz, ((g.n * 0.618034) % 1 + 1) % 1); // el letrero no cambia después
        this.flota.pon(g.mod, x, y, z, giro, g.inc, pres0, g.sol, g.fijo ? -1 : g.freno, g.c0, g.c1, g.largo, g.alto, g.andado, d, d < 90 ? g.ruta : null);
        if (d < 200) S.pon(x, y, z, giro, F.l * g.largo - 0.1, F.a - 0.06, F.h * g.alto, pres0 * Math.min(1, (200 - d) / 50), g.sol, Math.tan(g.inc));
        continue;
      }
      const t = this.tandas[g.m], a = t.a; let i = t.n++ * 12;
      a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = giro; a[i++] = g.inc; a[i++] = pres0; a[i++] = g.sol; a[i++] = g.freno; a[i++] = g.c0; a[i++] = g.c1; a[i++] = g.largo; a[i] = g.alto;
      if (d < 200) S.pon(x, y, z, giro, K.l * g.largo - 0.1, K.a - 0.06, K.h * g.alto, pres0 * Math.min(1, (200 - d) / 50), g.sol, Math.tan(g.inc));
    }
    for (const t of this.tandas) t.cierra();
  }
  choca(x, z, y, r) {
    for (const G of [this.propios, this.lista]) for (const g of G) {
      if (g.mio) continue; // el que maneja el jugador no choca consigo mismo
      const K = g.mod === undefined ? CLASE[g.m] : FICHA[g.mod], dx = x - g.x, dz = z - g.z; if (dx > 11 || dx < -11 || dz > 11 || dz < -11 || g.pres < 0.5 || y > g.y + K.h * g.alto - 0.1 || y < g.y - 1.5) continue;
      if (this.ferias && this.ferias.tapa(g.x, g.z, g.fx, g.fz)) continue;
      let a = dx * g.fx + dz * g.fz, l = dx * g.fz - dz * g.fx; const A = K.l * g.largo + r, B_ = K.a + r; if (Math.abs(a) >= A || Math.abs(l) >= B_) continue;
      if (A - Math.abs(a) < B_ - Math.abs(l)) a = Math.sign(a || 1) * A; else l = Math.sign(l || 1) * B_; x = g.x + a * g.fx + l * g.fz; z = g.z + a * g.fz - l * g.fx;
    }
    return [x, z];
  }
}

// Pilas y cuerpos de estación de los viaductos cuya caja toca el rectángulo.
function pilas(paisaje, x0, z0, x1, z1) {
  const out = []; if (!paisaje) return out;
  for (const v of paisaje.viaductos) { const [a, b, c, d] = v.caja; if (a > x1 || c < x0 || b > z1 || d < z0) continue; for (const p of paisaje._perfil(v).pilas) if (p.x > x0 - 8 && p.x < x1 + 8 && p.z > z0 - 8 && p.z < z1 + 8) out.push(p); }
  return out;
}
const empuja = (extras, x, z, y) => extras.some((f) => { const q = f(x, z, y); return Math.abs(q[0] - x) > 1e-3 || Math.abs(q[1] - z) > 1e-3; });

export class Vida {
  constructor({ hf, manifest, env, urban, props, shadows, skyline, urbanData, infra, paisaje, liviano, pasos }) {
    this.parte = liviano ? 0.55 : 1; this.maxg = Math.round(MAXG * this.parte); // en el teléfono, menos gente y vehículos
    Object.assign(this, { hf, urban, props, shadows, paisaje, infra }); const m = manifest;
    this.elenco = []; // personas puestas por la historia (historia.js): se dibujan siempre y no caminan solas; las que traen `propio` se dibujan aparte (personaje.js)
    this.extras = []; this.piso = null; // otros que chocan, (x, z, y) -> [x, z]: la iglesia de San José, las cuadras hechas en Blender
    this.group = new THREE.Group(); this.cuadros = new Map(); this.gente = []; this.obra = null; this.ax = this.az = NaN; this.vx = this.vz = this.estreno = 0; this.cuadro = 0; this.version = 0;
    this.zonas = ZONAS.map((z) => ({ ...z, x0: (z.r[0] - m.core.west) * m.mPerDegLon, z0: (m.core.north - z.r[1]) * m.mPerDegLat, x1: (z.r[2] - m.core.west) * m.mPerDegLon, z1: (m.core.north - z.r[3]) * m.mPerDegLat }));
    this.torres = (skyline || []).filter(([x, z]) => this.zonas.some((q) => x > q.x0 - 90 && x < q.x1 + 90 && z > q.z0 - 90 && z < q.z1 + 90));
    // Faroles y bancos de las zonas urbanas: no están en la rejilla de edificios, pero nadie los atraviesa.
    this.postes = []; for (const u of urbanData || []) for (const [k, r] of [['faroles', 0.12], ['bancos', 0.9]]) for (let i = 0; i + 1 < (u[k] || []).length; i += 2) this.postes.push([u[k][i] / u.u + u.rect[0], u[k][i + 1] / u.u + u.rect[1], r]);
    this.uNoche = { value: 0 }; const mat = new THREE.ShaderMaterial({ uniforms: { ...env, uNoche: this.uNoche }, vertexShader: G_VERT, fragmentShader: G_FRAG }), campos = [['iP', 4], ['iV', 4], ['iC', 4], ['iW', 3]];
    // La gente de hoy (gente.js) es una sola malla. ?gente=0 deja las dos de antes.
    this.viva = GENTE ? new Gente({ vida: this, env, uNoche: this.uNoche, comun: VERT_COMUN, atmos: ATMOS_GLSL, luz: LUZ, trama: TRAMA, liviano }) : null;
    this.finas = this.viva ? null : new Tanda(persona(true), mat, MAXG, campos); this.gruesas = this.viva ? null : new Tanda(persona(false), mat, MAXG, campos);
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.sombras = new Tanda(q, new THREE.ShaderMaterial({ uniforms: env, vertexShader: S_VERT, fragmentShader: S_FRAG, transparent: true, depthWrite: false }), MAXG + MAXA + MAXM, [['iP', 4], ['iS', 4], ['iL', 2]]);
    this.group.add(...(this.viva ? [this.viva.mesh] : [this.finas.mesh, this.gruesas.mesh]), this.sombras.mesh); this.sombras.mesh.renderOrder = 2;
    this.sombras.pon = function (x, y, z, giro, largo, ancho, alto, pres, sol, pend) { const a = this.a; let i = this.n++ * 10; a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = giro; a[i++] = largo; a[i++] = ancho; a[i++] = alto; a[i++] = pres; a[i++] = sol; a[i] = pend; };
    // Vehículos de hoy (autos2.js): una sola flota para el tránsito y los estacionados. ?autos2=0 deja los de antes.
    this.flota = AUTOS2 ? new Flota({ env, uNoche: this.uNoche, Tanda, comun: VERT_COMUN, atmos: ATMOS_GLSL, luz: LUZ, trama: TRAMA, recorridos: new Recorridos() }) : null; if (this.flota) this.group.add(...this.flota.meshes);
    this.autos = new Rodado({ hf, env, urban, props, infra, sol: (x, y, z) => this._sol(x, y, z), parte: this.parte, paisaje, extras: this.extras, flota: this.flota }); this.group.add(this.autos.group);
    const centro = this.zonas.find((q) => q.n === 'centro'); this.autos.centro = (x, z) => x > centro.x0 && x < centro.x1 && z > centro.z0 && z < centro.z1; // ahí hay más taxis
    // Estacionados en el resto de la región (estacionados.js); los de las zonas con datos siguen siendo los de arriba.
    this.calle = new Estacionados({ autos: this.autos, hf, env, urban, props, infra, sombra: this.sombras.mesh.material, zonas: this.zonas, liviano, pasos, uNoche: this.autos.uNoche, flota: this.flota }); this.group.add(this.calle.group);
    if (new URLSearchParams(location.search).get('region') !== '0') {
      this.region = this.autos.region = new Region({ rodado: this.autos, skyline, alCambiar: () => { this.quieto = ''; } });
      this.autos.falta = (x0, z0, L) => [[x0, z0], [x0 + L, z0], [x0, z0 + L], [x0 + L, z0 + L]].some(([x, z]) => this.region.pendiente(x, z));
    }
    this._ver = this.autos.ver = new THREE.Vector3(); this._ajuste();
  }
  // Interruptor: ?vida=0 manda; si no, lo último que eligió la persona en Ajustes.
  _ajuste() {
    const q = new URLSearchParams(location.search).get('vida'); let on = true; try { on = localStorage.getItem('cordillera:vida') !== '0'; } catch { /* sin almacenamiento */ }
    this.pon(q ? q !== '0' : on);
    const junto = document.querySelector('[data-layer="limite"]')?.closest('label'); if (!junto) return;
    const l = document.createElement('label'); l.innerHTML = '<input type="checkbox" id="vida"><span>Gente, micros y autos en las calles</span>'; junto.after(l);
    const c = l.querySelector('input'); c.checked = this.activa; c.addEventListener('change', () => { this.pon(c.checked); try { localStorage.setItem('cordillera:vida', c.checked ? '1' : '0'); } catch { /* sin almacenamiento */ } });
  }
  pon(on) { this.activa = on; this.group.visible = on; if (!on) this._vacia(); }
  _vacia() { this.ax = this.az = NaN; this.cuadros.clear(); this.ult = null; this.quieto = ''; this.gente.length = 0; this.obra = null; this.viva?.vacia(); this.autos.vacia(); this.calle.vacia(); }

  // Los datos de una comuna: se piden al acercarse; sin archivo, esa comuna queda como estaba.
  _pide(q) {
    q.pedido = true;
    fetch(new URL(`../data/vida/${q.n}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || d.formato !== 1) return;
      const ejes = new Map(); // avenidas por celda de 64 m
      for (const [a, b, c, e] of d.ejes) { const s = [a / 10, b / 10, c / 10, e / 10];
        for (let i = Math.floor((Math.min(s[0], s[2]) - 14) / LADO); i <= Math.floor((Math.max(s[0], s[2]) + 14) / LADO); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - 14) / LADO); j <= Math.floor((Math.max(s[1], s[3]) + 14) / LADO); j++) { const k = i * 65536 + j; if (!ejes.has(k)) ejes.set(k, []); ejes.get(k).push(s); } }
      const plazas = d.plazas.map((f) => { const P = []; for (let i = 0; i < f.length; i += 2) P.push([f[i] / 10, f[i + 1] / 10]); const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); return { P, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });
      q.info = { ejes, plazas };
      this.autos.comuna(q, d);
      this.cuadros.clear(); this.ult = null; this.obra = null; this.quieto = ''; this.gente.length = 0; this.ax = NaN; // se rehace con plazas y avenidas
    }).catch(() => {});
  }
  // Plazas y parques: se camina por dentro. Junto a una avenida, la vereda lleva más gente.
  _abre(c, q, crudo, ox, oz) {
    const libre = () => { for (const [ax, az, bx, bz, R] of (q.info.vetos && q.info.vetos.get(c.i * 65536 + c.j)) || []) { const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6;
      for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R - oz) / C)); j <= Math.min(NB - 1, (Math.max(az, bz) + R - oz) / C); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - R - ox) / C)); i <= Math.min(NB - 1, (Math.max(ax, bx) + R - ox) / C); i++) { const x = ox + (i + 0.5) * C, z = oz + (j + 0.5) * C, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); if ((x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2 < R * R) crudo[j * NB + i] = 0; } } };
    for (const p of q.info.plazas) {
      if (p.x1 < ox || p.z1 < oz || p.x0 > ox + NB * C || p.z0 > oz + NB * C) continue;
      for (let j = 0; j < NB; j++) { const z = oz + (j + 0.5) * C, cortes = [];
        for (let k = 0; k < p.P.length; k++) { const [ax, az] = p.P[k], [bx, bz] = p.P[(k + 1) % p.P.length]; if ((az > z) !== (bz > z)) cortes.push(ax + ((z - az) / (bz - az)) * (bx - ax)); }
        cortes.sort((a, b) => a - b);
        for (let k = 0; k + 1 < cortes.length; k += 2) for (let i = Math.max(0, Math.ceil((cortes[k] - ox) / C - 0.5)); i < NB && ox + (i + 0.5) * C < cortes[k + 1]; i++) crudo[j * NB + i] = 2;
      }
    }
    for (const [ax, az, bx, bz] of q.info.ejes.get(c.i * 65536 + c.j) || []) {
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6, R = 14;
      for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R - oz) / C)); j <= Math.min(NB - 1, (Math.max(az, bz) + R - oz) / C); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - R - ox) / C)); i <= Math.min(NB - 1, (Math.max(ax, bx) + R - ox) / C); i++) {
        if (crudo[j * NB + i] !== 1) continue; const x = ox + (i + 0.5) * C, z = oz + (j + 0.5) * C, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); if ((x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2 < R * R) crudo[j * NB + i] = 2;
      }
    }
    libre();
  }

  // ---------- por dónde se camina ----------
  _zona(x, z) { for (const q of this.zonas) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return q; const q = this.region ? this.region.zona(x, z) : null; return q || (this.ferias && this.ferias.cerca(x, z, 48) ? ZONA_FERIA : null); }
  // Las ferias libres (ferias.js): su calle queda sin autos y el pasillo se llena de gente.
  ponFerias(f) { this.ferias = this.autos.ferias = f; }
  _feriantes(c) { // gente de más en el pasillo
    const g = c.feria && this.ferias.gente(c.x0 + LADO / 2, c.z0 + LADO / 2); c.conFeria = !!g; if (!g || !c.pend) return;
    const r = azar(SEMILLA ^ Math.imul(c.i, 19349663) ^ Math.imul(c.j, 83492791)), L = c.feria.filter((o) => c.pasa[o]);
    for (let n = Math.floor((L.length * C * C * g * this.parte) / DENSIDAD_FERIA + r()); n > 0; n--) { const o = L[Math.floor(r() * L.length)]; c.pend.push([c.x0 + ((o % N) + 0.5) * C, c.z0 + (((o / N) | 0) + 0.5) * C, Math.floor(r() * 1e9)]); }
  }
  _en(x, z) { // 0 no se camina, 1 vereda, 2 paseo
    let c = this.ult; if (!c || x < c.x0 || z < c.z0 || x >= c.x0 + LADO || z >= c.z0 + LADO) { c = this.cuadros.get(Math.floor(x / LADO) * 65536 + Math.floor(z / LADO)); if (!c) return 0; this.ult = c; }
    return c.pasa ? c.pasa[((z - c.z0) / C | 0) * N + ((x - c.x0) / C | 0)] : 0;
  }
  _tramo(x, z, dx, dz, max) { let d = 0; while (d < max) { const p = d < 1 ? 0.2 : 0.5; if (!this._en(x + dx * (d + p), z + dz * (d + p))) break; d += p; } return d; } // m libres en esa dirección
  *_arma(c) {
    const crudo = new Uint8Array(NB * NB), duro = new Uint8Array(NB * NB), ox = c.x0 - B * C, oz = c.z0 - B * C, U = this.urban;
    const zonaU = U ? U.zonas.filter((u) => u.x0 < c.x0 + LADO + 1 && u.x1 > c.x0 - 1 && u.z0 < c.z0 + LADO + 1 && u.z1 > c.z0 - 1) : [];
    const disco = (x, z, r, v) => { for (let j = Math.max(0, Math.floor((z - r - oz) / C)); j <= Math.min(NB - 1, (z + r - oz) / C); j++) for (let i = Math.max(0, Math.floor((x - r - ox) / C)); i <= Math.min(NB - 1, (x + r - ox) / C); i++) if (Math.hypot(ox + (i + 0.5) * C - x, oz + (j + 0.5) * C - z) < r + 0.2) crudo[j * NB + i] = v; };
    const caja = (x, z, a, b, rot) => { // rectángulo girado: a y b son medios lados
      const co = Math.cos(rot), si = Math.sin(rot), R = Math.hypot(a, b);
      for (let j = Math.max(0, Math.floor((z - R - oz) / C)); j <= Math.min(NB - 1, (z + R - oz) / C); j++) for (let i = Math.max(0, Math.floor((x - R - ox) / C)); i <= Math.min(NB - 1, (x + R - ox) / C); i++) { const px = ox + (i + 0.5) * C - x, pz = oz + (j + 0.5) * C - z; if (Math.abs(co * px - si * pz) < a + 0.2 && Math.abs(si * px + co * pz) < b + 0.2) crudo[j * NB + i] = 0; }
    };
    // 1. Al costado de las calles, donde no hay veredas dibujadas.
    const S = this.props.streets, tramos = []; let k = 0;
    for (let bz = Math.floor((c.z0 - 270) / 2048); bz <= Math.floor((c.z0 + LADO + 270) / 2048); bz++) for (let bx = Math.floor((c.x0 - 270) / 2048); bx <= Math.floor((c.x0 + LADO + 270) / 2048); bx++) {
      const g = S._grid(bx, bz); if (!g) continue; const v = new Set();
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of g.map.get((c.i + dx) * 65536 + c.j + dz) || []) v.add(i);
      for (const i of v) tramos.push([g.seg[i * 4], g.seg[i * 4 + 1], g.seg[i * 4 + 2], g.seg[i * 4 + 3], g.wc[i * 2]]);
    }
    yield;
    const zona = this._zona(c.x0 + LADO / 2, c.z0 + LADO / 2);
    if (!zonaU.some((u) => u.x0 <= ox && u.z0 <= oz && u.x1 >= c.x0 + LADO + 1 && u.z1 >= c.z0 + LADO + 1)) for (const [r, v] of [[1, 1], [0, 0]]) {
      if (!r && zona && zona.info) { this._abre(c, zona, crudo, ox, oz); yield; } // antes de sacar las calzadas
      for (const [ax, az, bx, bz, hw] of tramos) {
      if (r && hw > 9) continue; // autopistas y nudos: nadie camina al borde
      const R = hw + FRANJA[r], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - ox) / C)), i1 = Math.min(NB - 1, Math.floor((Math.max(ax, bx) + R - ox) / C));
      for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R - oz) / C)); j <= Math.min(NB - 1, (Math.max(az, bz) + R - oz) / C); j++) {
        for (let i = i0; i <= i1; i++) { const x = ox + (i + 0.5) * C, z = oz + (j + 0.5) * C, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); if ((x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2 < R * R) crudo[j * NB + i] = v; }
        if ((k += i1 - i0) > 400) { k = 0; yield; }
      }
      }
    }
    // 2. Casas, torres, rejas y árboles puestos por props.js y city.js.
    const P = this.props, real = P.real;
    if (real) for (const ti of [3, 5, 6, 8, 9]) {
      const T = P.types[ti].cell, m = ti === 5 || ti === 8 ? 45 : 2; let q = 0;
      for (let iz = Math.floor((c.z0 - m) / T); iz <= Math.floor((c.z0 + LADO + m) / T); iz++) for (let ix = Math.floor((c.x0 - m) / T); ix <= Math.floor((c.x0 + LADO + m) / T); ix++) {
        const l = real[ti].get(ix * 65536 + iz); if (!l) continue;
        for (let n = 0; n < l.length; n += 5) {
          const x = l[n], z = l[n + 1], s = l[n + 3];
          if (ti === 5) caja(x, z, Math.floor(-s / 1000) * 0.05, (-s - Math.floor(-s / 1000) * 1000) * 0.05, l[n + 2]); else if (ti === 8) caja(x, z, s / 2, 0.1, l[n + 2]); else disco(x, z, 0.12 * s + 0.1, 0);
          if (++q % 12 === 0) yield;
        }
      }
    }
    for (const [x, z, L, W, a] of zona && zona.reg ? this.region.torresCerca(c.x0 + 32, c.z0 + 32) : this.torres) if (Math.hypot(x - c.x0 - 32, z - c.z0 - 32) < 50 + Math.hypot(L, W) / 2) caja(x, z, L / 2, W / 2, -a / 1000);
    // Pilas y cuerpos de estación de los viaductos.
    for (const p of pilas(this.paisaje, ox, oz, ox + NB * C, oz + NB * C)) caja(p.x, p.z, p.l / 2, p.a / 2, Math.atan2(-p.tz, p.tx));
    if (this.extras.length) for (let j = 0; j < NB; j++) { const z = oz + (j + 0.5) * C; for (let i = 0; i < NB; i++) { if (!crudo[j * NB + i]) continue; const x = ox + (i + 0.5) * C; if (empuja(this.extras, x, z, this.hf.height(x, z) + 0.5)) crudo[j * NB + i] = 0; } if (j % 16 === 15) yield; }
    // Rellenos, pilares y tableros bajos de los pasos sobre nivel: por ahí no se camina.
    if (this.infra) for (let j = 0; j < NB; j++) { const z = oz + (j + 0.5) * C; for (let i = 0; i < NB; i++) if (crudo[j * NB + i] && this.infra.corta(ox + (i + 0.5) * C, z, 0.3, 1.8)) crudo[j * NB + i] = 0; if (j % 16 === 15) yield; }
    // Postes del tendido, con la misma regla con que los reparte roadside.js: cada 38 m, a 1,3 m de la calzada.
    for (const [ax, az, bx, bz, hw] of tramos) { const L = Math.hypot(bx - ax, bz - az); if (L < 2) continue; const tx = (bx - ax) / L, tz = (bz - az) / L, a0 = ax * tx + az * tz; for (let q = Math.ceil(a0 / 38); q <= Math.floor((a0 + L) / 38); q++) { const d = q * 38 - a0; disco(ax + tx * d - tz * (hw + 1.3), az + tz * d + tx * (hw + 1.3), 0.12, 0); } }
    yield;
    // 3. En las zonas a nivel de calle mandan sus propias capas; los edificios que se salen del rectángulo también cuentan.
    for (const u of zonaU) for (let j = 0; j < NB; j++) {
      const z = oz + (j + 0.5) * C - u.z0;
      for (let i = 0; i < NB; i++) { const x = ox + (i + 0.5) * C - u.x0, dentro = x > 0 && z > 0 && x < u.W && z < u.H, q = dentro ? u._capa(x, z) : 0; if (u._edif(x, z)) { crudo[j * NB + i] = 0; duro[j * NB + i] = 1; } else if (dentro) { crudo[j * NB + i] = q === 2 ? 1 : q === 3 ? 2 : 0; duro[j * NB + i] = crudo[j * NB + i] ? 2 : 1; } }
      if (j % 7 === 6) yield;
    }
    if (zonaU.length) {
      for (const u of zonaU) for (const [x, z] of [...u.arboles, ...(u.semaforos || [])]) if (x > ox - 1 && z > oz - 1 && x < ox + NB * C + 1 && z < oz + NB * C + 1) disco(x, z, 0.3, 0);
      for (const [x, z, r] of this.postes) if (x > ox - 1 && z > oz - 1 && x < ox + NB * C + 1 && z < oz + NB * C + 1) disco(x, z, r, 0);
      if (real) for (const ti of [3, 6, 9]) { const T = P.types[ti].cell; for (let iz = Math.floor((c.z0 - 2) / T); iz <= Math.floor((c.z0 + LADO + 2) / T); iz++) for (let ix = Math.floor((c.x0 - 2) / T); ix <= Math.floor((c.x0 + LADO + 2) / T); ix++) { const l = real[ti].get(ix * 65536 + iz); for (let n = 0; l && n < l.length; n += 5) disco(l[n], l[n + 1], 0.12 * l[n + 3] + 0.1, 0); } }
    }
    yield;
    c.feria = this.ferias ? this.ferias.pinta(c.x0, c.z0, N, C, B, crudo) : null;
    // 4. Retiro: en veredas dibujadas y junto a edificios, media celda larga para que el cuerpo quepa entero. En la franja no hace falta: la calzada y cada obstáculo ya se pusieron con holgura.
    const pasa = new Uint8Array(N * N), area = [0, 0], V8 = [-1, 1, -NB, NB, -NB - 1, -NB + 1, NB - 1, NB + 1]; let w = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) { const o = (j + B) * NB + i + B, v = crudo[o]; if (!v) continue; let k = 0; if (duro[o] === 2) while (k < 8 && crudo[o + V8[k]]) k++; else while (k < 8 && duro[o + V8[k]] !== 1) k++; if (k === 8) pasa[j * N + i] = v; }
      if (j % 8 === 7) yield;
    }
    // 5. Fuera los retazos: un trozo suelto donde no se puede caminar unos pasos solo junta gente detenida.
    const visto = new Uint8Array(N * N), pila = [];
    for (let o = 0; o < N * N; o++) {
      if (!pasa[o] || visto[o]) continue; let borde = false, n = 0; pila.length = 0; pila.push(o); visto[o] = 1;
      while (n < pila.length) {
        const q = pila[n++], i = q % N, j = (q / N) | 0; if (i > 0) { if (pasa[q - 1] && !visto[q - 1]) { visto[q - 1] = 1; pila.push(q - 1); } } else borde = true; if (i < N - 1) { if (pasa[q + 1] && !visto[q + 1]) { visto[q + 1] = 1; pila.push(q + 1); } } else borde = true;
        if (j > 0) { if (pasa[q - N] && !visto[q - N]) { visto[q - N] = 1; pila.push(q - N); } } else borde = true; if (j < N - 1) { if (pasa[q + N] && !visto[q + N]) { visto[q + N] = 1; pila.push(q + N); } } else borde = true; if (++w > 1500) { w = 0; yield; }
      }
      if (n < (borde ? 24 : 100)) for (const q of pila) pasa[q] = 0; else for (const q of pila) area[pasa[q] - 1]++;
    }
    c.pasa = pasa; c.area = area;
  }

  // ---------- quién es cada uno ----------
  _puebla(c) {
    c.pend = []; const q = this._zona(c.x0 + LADO / 2, c.z0 + LADO / 2); if (!q) return;
    const r = azar(SEMILLA ^ Math.imul(c.i, 73856093) ^ Math.imul(c.j, 19349663)), cupo = [c.area[0] * C * C * q.d[0], c.area[1] * C * C * q.d[1]].map((w) => w * this.parte).map((v) => Math.floor(v * (this.noche ? q.noche : 1) + r()));
    for (const k of [1, 0]) for (let n = 0, t = 0; n < cupo[k] && t < cupo[k] * 40; t++) {
      const i = Math.floor(r() * N), j = Math.floor(r() * N), s = Math.floor(r() * 1e9); if (c.pasa[j * N + i] !== k + 1) continue;
      n++; c.pend.push([c.x0 + (i + 0.5) * C, c.z0 + (j + 0.5) * C, s]);
    }
    if (c.feria) this._feriantes(c);
  }
  // Los que esperan en cada cuadro aparecen donde no se nota: fuera de la vista o lejos, y de a poco. Solo al llegar de golpe a un lugar aparecen todos.
  _brota(cx, cz) {
    const f = this._ver, corte = (this._ancho ?? 0.5) - 0.12, G = this.gente;
    for (const c of this.cuadros.values()) for (let n = c.pend ? c.pend.length - 1 : -1; n >= 0; n--) {
      const [x, z, s] = c.pend[n], dx = x - cx, dz = z - cz, d = Math.sqrt(dx * dx + dz * dz); if (d > RADIO || (!(this.estreno > 0) && d < LEJOS && (d < 15 || dx * f.x + dz * f.z > corte * d))) continue;
      if (G.length >= this.maxg) { // lleno: deja su lugar el más lejano de los que quedaron atrás
        let k = -1, m = dx * f.x + dz * f.z > 0 ? 45 : Math.max(50, d + 15); for (let i = 0; i < G.length; i++) { const g = G[i], gx = g.x - cx, gz = g.z - cz, l = Math.sqrt(gx * gx + gz * gz); if (l > m && gx * f.x + gz * f.z < corte * l) { m = l; k = i; } }
        if (k < 0) return; this._guarda(G[k]); G[k] = G[G.length - 1]; G.pop();
      }
      if (c.pasa[((z - c.z0) / C | 0) * N + ((x - c.x0) / C | 0)]) this._nace(x, z, s); c.pend[n] = c.pend[c.pend.length - 1]; c.pend.pop();
    }
  }
  _guarda(g) { const c = this.cuadros.get(Math.floor(g.x / LADO) * 65536 + Math.floor(g.z / LADO)); if (c && c.pend && !g.fuera) c.pend.push([g.x, g.z, g.s]); } // si se vuelve, está la misma persona
  _nace(x, z, s) {
    const r = azar(s), de = (l) => l[Math.floor(r() * l.length)], mujer = r() < 0.5, nino = r() < 0.07, alto = nino ? 0.62 + r() * 0.2 : (mujer ? 0.945 : 1.0) + (r() - 0.5) * 0.11, falda = mujer && r() < 0.22;
    const vestido = falda && r() < 0.5, arriba = de(TELA), largo = mujer ? r() < 0.75 : r() < 0.06, calor = r() < 0.55;
    const g = { x, z, s, y: this._suelo(x, z), dir: r() * 6.28319, yaw: 0, v: 0, paso: (nino ? 1.0 : 1.12 + r() * 0.42) * (0.75 + 0.25 * alto), queda: 0, para: 0, fase: r() * 6.28, ciclo: 0, pres: 0, sol: 1, solq: 1, yq: 0, wx: 0, wz: 0, debe: 0.1 * r(), cada: 0, mira: 0.3 * r(), hx: 1e9, hz: 0, d: 0, freno: 1, lado: 0, r,
      alto, ancho: nino ? 0.92 : 0.92 + r() * r() * 0.34, c0: arriba, c1: vestido ? arriba : de(BAJO), c2: de(PELO), c3: de(PIEL), acc: (largo ? 1 : 0) + (falda ? 2 : 0) + (r() < 0.24 ? 4 : 0) + (mujer && r() < 0.35 ? 8 : 0) + (calor || falda ? 16 : 0) };
    if (this.ferias && this.ferias.tapa(x, z)) { g.feria = true; g.paso *= 0.6; if (r() < 0.35) g.para = 2 + r() * 12; } // en la feria se anda lento y se para a mirar
    g.yaw = g.dir; g.yq = g.y; this.gente.push(g); this._decide(g, true);
    if (this.viva) { g.mujer = mujer; g.nino = nino; this.viva.viste(g); }
  }
  // Rumbo nuevo: se tantea en abanico y se prefiere seguir derecho y donde quede más trecho libre.
  _decide(g, inicio) {
    let mejor = -1, dir = g.dir, largo = 0;
    for (const a of inicio ? [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6] : [0, 0.12, -0.12, 0.28, -0.28, 0.5, -0.5, 0.85, -0.85, 1.3, -1.3, 1.8, -1.8, 2.6, 3.14]) {
      const t = g.dir + a, d = this._tramo(g.x, g.z, Math.sin(t), Math.cos(t), 9), v = d * (inicio ? 1 : 1 - 0.27 * Math.abs(a)) * (0.8 + 0.4 * g.r());
      if (d >= 0.8 && v > mejor) { mejor = v; dir = t; largo = d; }
    }
    g.dir = dir; g.queda = mejor < 0 ? 0 : Math.max(0.6, Math.min(largo - 0.4, 3 + g.r() * 6));
    if (g.feria && !inicio && g.r() < 0.22) g.para = 3 + g.r() * 10;
    if (mejor < 0) g.para = 1.5; else if (!inicio && this._en(g.x, g.z) === 2 && g.r() < 0.045) g.para = 4 + g.r() * 14; // se detiene un rato
  }

  // ---------- cada cuadro ----------
  _suelo(x, z) { const y = this.hf.height(x, z); return this.piso ? Math.max(y, this.piso(x, z)) : y; } // la vereda de las cuadras va sobre el relieve

  update(dt, camera, jugador, elevacion) {
    if (!this.activa) return;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z; this.cuadro++; this.noche = elevacion < 1; this.uNoche.value = Math.min(1, Math.max(0, (9 - elevacion) / 11));
    const enRegion = !!this.region && !this.region.falla && cy - jugador.y < 600; if (enRegion) this.region.update(cx, cz);
    const cerca = enRegion || this.zonas.some((q) => cx > q.x0 - 250 && cx < q.x1 + 250 && cz > q.z0 - 250 && cz < q.z1 + 250);
    for (const q of this.zonas) if (q.datos && !q.pedido && cx > q.x0 - 900 && cx < q.x1 + 900 && cz > q.z0 - 900 && cz < q.z1 + 900) this._pide(q);
    const pista = cy - jugador.y < 600 && this.autos.elige(cx, cz);
    if (cerca) { this._cuadros(cx, cz, dt); this._camina(dt, cx, cy, cz, jugador); } else if (this.cuadros.size) { this.ax = NaN; this.cuadros.clear(); this.ult = null; this.quieto = ''; this.obra = null; this.gente.length = 0; }
    if (pista) this.autos.update(dt, camera, jugador, this.uNoche.value); else if (this.autos.lista.length) this.autos.vacia();
    this.flota?.empieza(); this.autos.uNoche.value = this.uNoche.value; this.calle.update(dt, camera, jugador);
    this.viva?.empieza(dt, cx, cz);
    if (cerca || pista || this.sombras.n || this.viva?.mesh.visible || this.gruesas?.n || this.finas?.n || this.elenco.length || this.autos.propios.length) this._dibuja(camera); // llena la flota con el tránsito
    this.flota?.cierra();
  }
  _cuadros(cx, cz, dt) {
    // La rejilla se arma hacia donde va la cámara y más rápido mientras más corre. Un salto (partir, viajar) reinicia el estreno.
    const ux = cx - this.ax, uz = cz - this.az, salto = !(Math.hypot(ux, uz) < 40); this.ax = cx; this.az = cz; if (salto) { this.estreno = 5; this.vx = this.vz = 0; } else if (dt > 0) { const k = 1 - Math.exp(-dt * 4); this.vx += (ux / dt - this.vx) * k; this.vz += (uz / dt - this.vz) * k; } this.estreno -= dt;
    const v = Math.hypot(this.vx, this.vz), ad = Math.min(1.8, 80 / (v + 0.1)), qx = cx + this.vx * ad, qz = cz + this.vz * ad;
    const vf = this.ferias ? this.ferias.version : 0;
    if (this.version !== this.props.zoneVersion || this.vf !== vf) { this.version = this.props.zoneVersion; this.vf = vf; for (const c of this.cuadros.values()) c.vieja = true; this.quieto = ''; } // al llegar árboles y casas la rejilla se rehace; quien quedó en mal lugar se retira solo
    if (this.cuadro % 3 === 0 || this.estreno > 0) this._brota(cx, cz);
    const aqui = Math.floor(qx / 16) * 65536 + Math.floor(qz / 16); if (!this.obra && this.quieto === aqui) return;
    // En un cuadro lento eran hasta 12 pasos seguidos: pasado el primero, mandan los milisegundos (turno.js).
    const fin = this.estreno > 0 ? Infinity : performance.now() + reloj.pide('gente', 2);
    for (let pasos = this.estreno > 0 ? 12 : Math.ceil((1 + Math.min(5, v / 5)) * Math.min(4, dt * 60)), hechos = 0; pasos > 0; pasos--, hechos++) {
      if (hechos && performance.now() > fin) break;
      if (!this.obra) {
        let mejor = null, bd = Infinity; const n = Math.ceil(RADIO / LADO), ci = Math.floor(qx / LADO), cj = Math.floor(qz / LADO);
        for (const [k, c] of this.cuadros) if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) > n + 2) { this.cuadros.delete(k); this.ult = null; }
        for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
          const k = i * 65536 + j, d = Math.hypot((i + 0.5) * LADO - qx, (j + 0.5) * LADO - qz), c = this.cuadros.get(k); if (d > RADIO + 46 || d >= bd || (c && !c.vieja)) continue;
          if (this.region && this.region.pendiente((i + 0.5) * LADO, (j + 0.5) * LADO) && !this._zona((i + 0.5) * LADO, (j + 0.5) * LADO)) continue; // aún no llega su zona
          bd = d; mejor = c || { i, j, x0: i * LADO, z0: j * LADO, k };
        }
        if (!mejor) { this.quieto = aqui; if (this.estreno > 0.5) this.estreno = 0.5; return; }
        if (!this._zona(mejor.x0 + LADO / 2, mejor.z0 + LADO / 2)) { mejor.pasa = null; mejor.vieja = false; this.cuadros.set(mejor.k, mejor); continue; }
        this.obra = { c: mejor, g: this._arma(mejor) };
      }
      if (this.obra.g.next().done) { const c = this.obra.c; c.vieja = false; this.cuadros.set(c.k, c); this.obra = null; if (!c.pend) this._puebla(c); else if (c.feria && !c.conFeria) this._feriantes(c); }
    }
  }
  // Los pasos van por turnos (ver turno); quien está detrás de la cámara cuenta como lejano.
  _camina(paso, cx, cy, cz, J) {
    const G = this.gente, f = this._ver, jr = 0.32 + 0.22 * (J.animal?.cuerpo ?? J.size);
    for (let n = G.length - 1; n >= 0; n--) {
      const g = G[n]; g.debe += paso; if (g.debe < g.cada) continue;
      const dt = Math.min(g.debe, 0.25), hx = g.x - cx, hz = g.z - cz, lejos = Math.sqrt(hx * hx + hz * hz); g.debe = 0;
      g.d = Math.sqrt(lejos * lejos + (g.y + 1 - cy) ** 2); g.cada = turno(g.d > 12 && hx * f.x + hz * f.z < 0 ? 999 : g.d, 10, 45, 75);
      const meta = g.fuera || lejos > RADIO - 6 ? 0 : 1; g.pres += Math.max(-dt * 1.6, Math.min(dt * 1.1, meta - g.pres));
      if (lejos > RADIO + 70 || (g.pres <= 0 && (g.fuera || lejos > RADIO + 25))) { this._guarda(g); G[n] = G[G.length - 1]; G.pop(); continue; }
      if (dt <= 0) continue;
      // El que quedó donde ya no se puede (la rejilla cambió) se desvanece.
      if ((g.mira -= dt) <= 0) {
        g.mira = g.cada < 0.07 ? 0.15 : g.cada < 0.1 ? 0.35 : 0.6;
        const c = this.cuadros.get(Math.floor(g.x / LADO) * 65536 + Math.floor(g.z / LADO)); if (c && c.pasa && !this._en(g.x, g.z)) g.fuera = true;
        if (Math.abs(g.x - g.hx) + Math.abs(g.z - g.hz) > (g.d < 30 ? 0.12 : 0.5)) { g.hx = g.x; g.hz = g.z; g.yq = this._suelo(g.x, g.z); g.solq = this._sol(g.x, g.y + 1, g.z); } g.freno = 1; // suelo y sol, solo si se movió
        g.lado = 0;
        const fx = Math.sin(g.dir), fz = Math.cos(g.dir); // con quién se va a topar en los próximos pasos
        for (let k = 0; k < G.length; k++) {
          const o = G[k], ox = o.x - g.x, oz = o.z - g.z; if (o === g || ox > 1.8 || ox < -1.8 || oz > 1.8 || oz < -1.8) continue;
          const a = ox * fx + oz * fz, l = ox * fz - oz * fx; if (a < -0.1 || Math.abs(l) > 0.62) continue;
          if (Math.cos(o.dir - g.dir) > 0.5 && o.v > 0.3) { if (a < 1.1) g.freno = Math.min(g.freno, o.v / g.paso * 0.95); } else g.lado = l > 0.12 ? 1 : -1; // de frente, o detenido: se abre
        }
      }
      if (this.viva && this.viva.conduce(g, dt, J)) continue; // grupos, esperas, bancas y niños de la mano
      const k = 1 - Math.exp(-dt * 9); g.y += (g.yq - g.y) * k; g.sol += (g.solq - g.sol) * k;
      // El animal: si está en el camino se frena y se le abre; si se le viene encima, se aparta.
      let v = g.paso * g.freno, lx = 0, lz = 0; const fx = Math.sin(g.dir), fz = Math.cos(g.dir), jx = J.x - g.x, jz = J.z - g.z, jd = Math.sqrt(jx * jx + jz * jz); // Math.hypot deja basura en cada llamada
      if (g.lado) { lx = -fz * g.lado * 0.55; lz = fx * g.lado * 0.55; }
      if (jd < 3.2 && Math.abs(J.y - g.y) < 1.6) {
        const a = jx * fx + jz * fz, l = jx * fz - jz * fx, s = l > 0 ? -1 : 1;
        if (a > -0.2 && Math.abs(l) < jr + 0.3) { v *= Math.max(0, Math.min(1, (jd - jr - 0.25) / 1.2)); lx = fz * s * 0.8; lz = -fx * s * 0.8; }
        if (jd < jr + 0.35) { const e = 2.2 / Math.max(jd, 0.05); lx = -jx * e; lz = -jz * e; v = 0; }
      }
      if (g.para > 0) { g.para -= dt; v = 0; }
      const giro = Math.atan2(Math.sin(g.dir - g.yaw), Math.cos(g.dir - g.yaw)); g.yaw += Math.max(-dt * 3.4, Math.min(dt * 3.4, giro)); v *= Math.max(0, Math.cos(giro)) ** 2;
      g.v += (v - g.v) * (1 - Math.exp(-dt * 5));
      const sx = (fx * g.v + lx) * dt, sz = (fz * g.v + lz) * dt; let x = g.x + sx, z = g.z + sz, bien = this._en(x, z);
      if (!bien && (lx || lz)) { x = g.x + fx * g.v * dt; z = g.z + fz * g.v * dt; bien = this._en(x, z); }
      const m = bien ? Math.sqrt((x - g.x) * (x - g.x) + (z - g.z) * (z - g.z)) : 0; g.wx = g.wz = 0;
      if (bien) { g.wx = (x - g.x) / dt; g.wz = (z - g.z) / dt; g.x = x; g.z = z; }
      g.queda -= g.v * dt; if (g.para <= 0 && !g.fuera && (g.queda <= 0 || (!bien && g.v > 0.05))) { this._decide(g, false); if (!bien) g.v *= 0.3; }
      const w = m / dt; g.ciclo += (g.alto * (Math.min(1, w / 0.35) * 0.5 + 0.69 * w) - g.ciclo) * (1 - Math.exp(-dt * 7)); g.fase += (m * 6.28319) / Math.max(0.3, g.ciclo); // paso más largo mientras más rápido, y la fase avanza con lo caminado: el pie no patina
    }
  }
  _sol(x, y, z) { // 1 al sol, 0 a la sombra de un edificio o de un cerro
    const s = this.shadows.at(x, z), u = this.urban && this.urban._en(x, z); if (!u) return s;
    return u.tope[Math.min(u.sz - 1, Math.floor((z - u.z0) / 2)) * u.sx + Math.min(u.sx - 1, Math.floor((x - u.x0) / 2))] < y - u.y0 ? s : 0;
  }
  _dibuja(camera) {
    const { x: cx, y: cy, z: cz } = camera.position, F = this.finas, L = this.gruesas, S = this.sombras, f = camera.getWorldDirection(this._ver), ancho = Math.cos(Math.min(1.5, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect)) + 0.06)); this._ancho = ancho; S.n = 0; if (!this.viva) F.n = L.n = 0;
    for (const G of [this.elenco, this.gente]) for (const g of G) {
      if (g.pres <= 0 || g.propio) continue; const x = g.x + g.wx * g.debe - cx, y = g.y - cy, z = g.z + g.wz * g.debe - cz, d = Math.sqrt(x * x + (y + 0.9) * (y + 0.9) + z * z);
      if (d > 7 && (x * f.x + (y + 0.9) * f.y + z * f.z) / d < ancho) continue; // detrás de la cámara
      const pres = Math.min(g.pres, Math.max(0, Math.min(1, (190 - d) / 40)), y < 0.4 && y > -2 ? Math.max(0, Math.min(1, (Math.sqrt(x * x + z * z) - 0.45) / 0.5)) : 1); if (pres <= 0) continue; // la cámara nunca queda dentro de alguien
      const fase = (g.fase + (Math.sqrt(g.wx * g.wx + g.wz * g.wz) * g.debe * 6.28319) / Math.max(0.3, g.ciclo)) % 6.283185;
      if (this.viva) this.viva.pon(g, x, y, z, d, pres, fase);
      else {
        const t = d < CERCA ? F : L, a = t.a; let i = t.n++ * 15;
        a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = g.yaw; a[i++] = fase; a[i++] = g.ciclo; a[i++] = g.alto; a[i++] = pres;
        a[i++] = g.c0; a[i++] = g.c1; a[i++] = g.c2; a[i++] = g.c3; a[i++] = g.ancho; a[i++] = g.acc; a[i] = g.sol;
      }
      if (d < 90) S.pon(x, y, z, g.yaw, 0.15, 0.21 * g.ancho, 1.65 * g.alto, pres * Math.min(1, (90 - d) / 25), g.sol, 0);
    }
    this.autos.dibuja(camera, S, f, ancho); if (this.viva) this.viva.cierra(); else { F.cierra(); L.cierra(); } S.cierra();
  }
  // Para player.collide: nadie atraviesa a nadie. Devuelve la posición corregida.
  choca(x, z, y, r = 0.2) {
    if (!this.activa) return [x, z];
    for (const g of this.gente) { const dx = x - g.x, dz = z - g.z, R = 0.2 * g.ancho + r; if (dx > R || dx < -R || dz > R || dz < -R || g.pres < 0.5 || y > g.y + 1.7 * g.alto || y < g.y - 1) continue; const d = Math.hypot(dx, dz); if (d < R && d > 1e-4) { x = g.x + (dx / d) * R; z = g.z + (dz / d) * R; } }
    const v = this.autos.choca(x, z, y, r); return this.calle.choca(v[0], v[1], y, r);
  }
}
