// Las formas de bordes.js: una malla repartida en trozos y un sombreador que dibuja barrotes, cruces, mallas, planchas y
// cadenas sobre paños planos (dos triángulos cada uno). Colores, medidas y desgaste son supuestos, mirados en fotos de calle.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { Trozos } from './canchas.js';
import * as F from './bordes_datos.js';

const R = [[60, 250], [35, 140]], VERTICES = [330000, 130000]; // [alta, liviana]: hasta dónde va completo y simple, y tope
// modos del sombreador
const [LISO, BARROTES, CRUZ, REJA, MALLA, PANDERETA, LATAS, MURO, PUENTE, SUELO, HOJAS, FLECHA, CADENA, FRANJA] = Array.from({ length: 14 }, (_, i) => i);

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 color; attribute vec4 dat;
varying vec3 vRel, vCol; varying vec4 vD; flat varying float vModo;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vCol = color.rgb * color.rgb; vD = dat; vModo = color.a * 255.0;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vCol; varying vec4 vD; flat varying float vModo;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
// cuánto del píxel tapan barras de ancho w cada P metros; f: metros por píxel. De lejos queda la proporción.
float barras(float x, float P, float w, float f) { float d = abs(mod(x + 0.5 * P, P) - 0.5 * P); return mix(clamp((0.5 * w - d) / f + 0.5, 0.0, 1.0), w / P, smoothstep(0.35 * P, 0.9 * P, f)); }
float faja(float x, float a, float b, float f) { return clamp((min(x, b) - max(x, a)) / f + 0.5, 0.0, 1.0); }
float une(float a, float b) { return a + b - a * b; }
void main() {
  HONDURA
  int m = int(vModo + 0.5);
  float u = vD.x, v = vD.y, L = vD.z, s = vD.w;
  float fu = max(fwidth(u), 1e-4), fv = max(fwidth(v), 1e-4), a = 1.0;
  vec2 xz = cameraPosition.xz + vRel.xz;
  vec3 col = vCol, N = cross(dFdx(vRel), dFdy(vRel)); N = normalize(N); if (dot(N, vRel) > 0.0) N = -N;
  if (m == ${BARROTES} || m == ${CRUZ}) {
    a = une(faja(v, 0.97, 1.065, fv), faja(v, 0.13, 0.2, fv));
    float postes = max(faja(u, -1.0, 0.055, fu), faja(u, L - 0.055, L + 1.0, fu));
    a = une(a, postes * faja(v, -0.2, 1.08, fv));
    if (m == ${BARROTES}) a = une(a, barras(u, L / max(1.0, floor(L / 0.15 + 0.5)), 0.036, fu) * faja(v, 0.16, 1.0, fv));
    else {
      float w = fract(u / (L * 0.5)), h = (v - 0.17) / 0.82, d = min(abs(h - w), abs(h - 1.0 + w)) * 0.62;
      float x = mix(clamp((0.026 - d) / max(fu, fv) + 0.5, 0.0, 1.0), 0.12, smoothstep(0.05, 0.14, fu));
      a = une(a, une(x, barras(u, L * 0.5, 0.035, fu)) * faja(v, 0.16, 1.0, fv));
    }
    col *= (0.82 + 0.36 * ruido(vec2(u * 3.0 + s * 71.0, v * 4.0)));
    col = mix(col, vec3(0.11, 0.045, 0.018), smoothstep(0.62, 0.85, ruido(vec2(u * 7.0 + s * 13.0, v * 9.0))) * (1.0 - smoothstep(0.1, 0.6, v))); // óxido abajo
  } else if (m == ${REJA}) {
    a = une(barras(u, 0.14, 0.03, fu) * faja(v, 0.06, 2.08, fv), une(faja(v, 0.18, 0.25, fv), faja(v, 1.76, 1.83, fv)));
    a = une(a, barras(u, 3.0, 0.1, fu) * faja(v, -0.2, 2.12, fv));
    col *= 0.85 + 0.3 * ruido(vec2(u * 2.0, v * 3.0));
  } else if (m == ${MALLA} || m == ${PUENTE}) {
    float base = m == ${PUENTE} ? 0.3 : 0.04, tope = m == ${PUENTE} ? 2.55 : 1.98, f = fu + fv;
    a = une(barras(u + v, 0.11, 0.009, f), barras(u - v, 0.11, 0.009, f)) * faja(v, base, tope, fv);
    a = une(a, barras(u, m == ${PUENTE} ? 2.0 : 3.0, 0.065, fu) * faja(v, m == ${PUENTE} ? 0.0 : -0.2, tope + 0.05, fv));
    a = une(a, faja(v, tope - 0.02, tope + 0.035, fv));
  } else if (m == ${PANDERETA}) {
    float placa = azar(vec2(floor(u / 2.0 + s * 37.0), floor(v / 0.55)));
    col *= (0.86 + 0.24 * placa) * (0.85 + 0.3 * ruido(vec2(u * 1.3, v * 2.0) + s * 9.0));
    col *= 1.0 - 0.4 * barras(v - 0.02, 0.55, 0.025, fv);
    col = mix(col, vCol * 1.15, barras(u, 2.0, 0.12, fu));
    col *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.5, v)); // salpicado
  } else if (m == ${LATAS}) {
    float n = floor(u / 0.92 + s * 53.0), q = azar(vec2(n, 3.0));
    col = q < 0.4 ? vec3(0.25, 0.27, 0.28) : q < 0.55 ? vec3(0.16, 0.06, 0.025) : q < 0.66 ? vec3(0.04, 0.09, 0.17) : q < 0.74 ? vec3(0.05, 0.11, 0.07) : vec3(0.19, 0.19, 0.18);
    col *= (0.8 + 0.4 * ruido(vec2(u * 4.0, v * 1.2) + n)) * (1.0 + 0.18 * sin(u * 41.9) * (1.0 - smoothstep(0.012, 0.035, fu))) * (1.0 - 0.35 * barras(u, 0.92, 0.03, fu));
    col = mix(col, vec3(0.13, 0.055, 0.02), smoothstep(0.6, 0.85, ruido(vec2(u * 2.5, v * 3.5) + n * 7.0)) * 0.7);
    a = faja(v, -1.0, 2.18 - 0.22 * azar(vec2(n, 8.0)), fv);
  } else if (m == ${MURO}) {
    col *= (0.82 + 0.3 * ruido(vec2(u * 0.7, v * 1.4) + s * 5.0)) * (1.0 - 0.35 * barras(u, 3.0, 0.035, fu)) * (1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.7, v)));
  } else if (m == ${SUELO}) {
    float px = max(fwidth(xz.x), fwidth(xz.y)), cerca = 1.0 - smoothstep(25.0, 90.0, length(vRel));
    float grano = (ruido(xz * 9.0) - 0.5) * (1.0 - smoothstep(0.04, 0.12, px)) + (ruido(xz * 2.3) - 0.5) * cerca * 0.6 + (ruido(xz * 0.21) - 0.5) * 0.4;
    if (s < 0.5) { float mata = ruido(xz * 1.7), seco = smoothstep(0.35, 0.75, ruido(xz * 0.37) + 0.3 * (mata - 0.5)); col = mix(mix(vec3(0.030, 0.055, 0.015), vec3(0.062, 0.090, 0.028), mata), vec3(0.115, 0.100, 0.048), seco * 0.55) * (1.0 + 0.9 * grano); }
    else if (s < 1.5) col = vec3(0.116, 0.105, 0.078) * (1.0 + 0.8 * grano);
    else if (s > 2.5) col = vec3(0.075, 0.074, 0.072) * (1.0 + 0.5 * grano); // pavimento
    else col = vec3(0.20, 0.13, 0.07) * (1.0 + 0.6 * grano + 0.5 * (ruido(xz * 34.0) - 0.5) * (1.0 - smoothstep(0.012, 0.035, px)));
    N = vec3(0.0, 1.0, 0.0);
  } else if (m == ${HOJAS}) {
    float h = ruido(vec2(u * 9.0, v * 9.0) + xz * 3.0), g = ruido(vec2(u * 2.3, v * 2.3) + s * 3.0);
    col *= 0.55 + 0.9 * mix(h, 0.5, smoothstep(0.04, 0.15, fu)) + 0.3 * g - 0.15;
    a = v > 0.47 && L > 0.0 ? step(v - 0.47, 0.17 * h) : 1.0; // el borde de arriba, desparejo
  } else if (m == ${FLECHA}) { // señal de mantenerse a un lado: disco azul con flecha blanca hacia abajo y la derecha
    vec2 p = vec2(u, v); float r = length(p); if (r > 1.0) discard;
    vec2 q = mat2(0.707, -0.707, 0.707, 0.707) * p; // la flecha, sobre su eje
    float palo = step(abs(q.x), 0.13) * step(-0.25, q.y) * step(q.y, 0.62), punta = step(q.y, -0.2) * step(-0.66, q.y) * step(abs(q.x), (q.y + 0.66) * 0.95);
    col = r > 0.88 ? vec3(0.7) : max(palo, punta) > 0.0 ? vec3(0.75) : vec3(0.008, 0.07, 0.33);
  } else if (m == ${CADENA}) {
    float t = 2.0 * u / L - 1.0, y = 0.66 - 0.17 * (1.0 - t * t), w = 0.028 + 0.012 * step(0.5, fract(u / 0.07));
    a = clamp((0.5 * w - abs(v - y)) / fv + 0.5, 0.0, 1.0);
  } else if (m == ${FRANJA}) { // bolardos y topes: banda según la altura (s: desde y hasta dónde)
    if (fract(v / L) > abs(s)) col = s < 0.0 ? vec3(0.7) : vec3(0.02);
  }
  // con suavizado, lo que tapa cada píxel va en el alfa (alphaToCoverage); sin él, los huecos se resuelven tramando
#ifdef SUAVE
  if (a < 0.04) discard;
#else
  if (a < 0.02 || a < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
#endif
  float shade = textureLod(uShadow, xz / uCoreSize, 0.0).r * (m == ${SUELO} ? sombraSuelo(vRel) : sombraDe(vRel));
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.65);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y) * (m == ${SUELO} ? cieloDe(vRel) : 1.0));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// colores (lineales)
const PINTA = [[0.17, 0.19, 0.21], [0.022, 0.12, 0.065], [0.52, 0.34, 0.035]];
const GALV = [0.2, 0.215, 0.225], FIERRO = [0.035, 0.04, 0.045], VERDE_R = [0.02, 0.09, 0.05], OCRE = [0.23, 0.10, 0.04];
const HORM = [0.30, 0.29, 0.26], SOL = [0.33, 0.32, 0.29], AMARILLO = [0.75, 0.47, 0.012], NEGRO = [0.012, 0.012, 0.014], BLANCO = [0.7, 0.7, 0.68], NARANJA = [0.75, 0.16, 0.01], HOJA = [0.035, 0.075, 0.018], HOJA2 = [0.06, 0.085, 0.03];

export function malla({ manifest, env, shadowTex, liviano, suave }) {
  const q = liviano ? 1 : 0, uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
  const mat = new THREE.ShaderMaterial({ defines: suave ? { PROFUNDO: 1, SUAVE: 1 } : { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  mat.alphaToCoverage = !!suave;
  const trozos = new Trozos(VERTICES[q], [['position', 3, Float32Array], ['color', 4, Uint8Array, true], ['dat', 4, Float32Array]], mat);
  trozos.malla.name = 'bordes';
  // la celda que se está armando
  let P = new Float32Array(3 * 8192), C = new Uint8Array(4 * 8192), D = new Float32Array(4 * 8192), n = 0, ox = 0, oz = 0;
  const vert = (x, y, z, c, modo, u, v, L, s) => {
    if (n * 3 >= P.length) { const a = new Float32Array(P.length * 2); a.set(P); P = a; const b = new Uint8Array(C.length * 2); b.set(C); C = b; const d = new Float32Array(D.length * 2); d.set(D); D = d; }
    P[n * 3] = x - ox; P[n * 3 + 1] = y; P[n * 3 + 2] = z - oz;
    C[n * 4] = Math.sqrt(c[0]) * 255; C[n * 4 + 1] = Math.sqrt(c[1]) * 255; C[n * 4 + 2] = Math.sqrt(c[2]) * 255; C[n * 4 + 3] = modo;
    D[n * 4] = u; D[n * 4 + 1] = v; D[n * 4 + 2] = L; D[n * 4 + 3] = s; n++;
  };
  // cuatro puntos [x, y, z] en orden, con su (u, v)
  const cuad = (a, b, c, d, col, modo, ua, ub, va, vb, L, s) => {
    vert(a[0], a[1], a[2], col, modo, ua, va, L, s); vert(b[0], b[1], b[2], col, modo, ub, va, L, s); vert(c[0], c[1], c[2], col, modo, ub, vb, L, s);
    vert(a[0], a[1], a[2], col, modo, ua, va, L, s); vert(c[0], c[1], c[2], col, modo, ub, vb, L, s); vert(d[0], d[1], d[2], col, modo, ua, vb, L, s);
  };
  // paño vertical de (x0, z0) a (x1, z1) sobre el suelo y0 → y1, entre las alturas v0 y v1; lado: cuánto se ladea arriba
  const pano = (x0, z0, y0, x1, z1, y1, v0, v1, col, modo, u0, u1, L, s, lx = 0, lz = 0) => cuad([x0, y0 + v0, z0], [x1, y1 + v0, z1], [x1 + lx, y1 + v1, z1 + lz], [x0 + lx, y0 + v1, z0 + lz], col, modo, u0, u1, v0, v1, L, s);
  // caja parada: centro, medio ancho a lo largo (tx, tz) y a lo ancho, y de y0 a y1. tapa: con cara de arriba
  const caja = (x, z, y0, y1, tx, tz, a, b, col, modo = LISO, L = 1, s = 1, tapa = true) => {
    const nx = -tz * b, nz = tx * b, ax = tx * a, az = tz * a;
    const e = [[x - ax - nx, z - az - nz], [x + ax - nx, z + az - nz], [x + ax + nx, z + az + nz], [x - ax + nx, z - az + nz]];
    for (let i = 0; i < 4; i++) { const p = e[i], r = e[(i + 1) % 4]; cuad([p[0], y0, p[1]], [r[0], y0, r[1]], [r[0], y1, r[1]], [p[0], y1, p[1]], col, modo, 0, 1, 0, y1 - y0, L, s); }
    if (tapa) cuad([e[0][0], y1, e[0][1]], [e[1][0], y1, e[1][1]], [e[2][0], y1, e[2][1]], [e[3][0], y1, e[3][1]], col, modo, 0, 1, y1 - y0, y1 - y0, L, s);
  };
  // cinta acostada de ancho 2·w
  const cinta = (x0, z0, y0, x1, z1, y1, w, col, modo, L, s) => { const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * w, nz = ((x1 - x0) / l) * w; cuad([x0 - nx, y0, z0 - nz], [x1 - nx, y1, z1 - nz], [x1 + nx, y1, z1 + nz], [x0 + nx, y0, z0 + nz], col, modo, 0, l, 0, 2 * w, L, s); };

  function arma(it, nivel, B) {
    const t = it.t, cerca = nivel === 0, x = it.x, z = it.z, dx = it.dx, dz = it.dz;
    if (t === F.NARIZ) {
      if (!cerca) return;
      const y = B.cota(x, z) - 0.02, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l, nx = -tz, nz = tx; // (tx, tz): hacia quien llega
      caja(x, z, y, y + 1.25, tx, tz, 0.03, 0.03, GALV);
      const e = 0.33, c = [x + tx * 0.05, z + tz * 0.05];
      // mirando desde adelante, u crece hacia la derecha de quien mira
      cuad([c[0] - nx * e, y + 0.85, c[1] - nz * e], [c[0] + nx * e, y + 0.85, c[1] + nz * e], [c[0] + nx * e, y + 1.51, c[1] + nz * e], [c[0] - nx * e, y + 1.51, c[1] - nz * e], BLANCO, FLECHA, 1, -1, -1, 1, 1, 0);
      for (const [a, b] of [[0.55, 0], [0.05, 0.38], [0.05, -0.38]]) { const X = x + tx * a + nx * b, Z = z + tz * a + nz * b; caja(X, Z, y, y + 0.62, tx, tz, 0.035, 0.035, AMARILLO, FRANJA, 0.62, 0.72); }
      return;
    }
    if (t === F.REJA_ARBOL) {
      const y = B.cota(x, z) - 0.03, tx = dx || 1, tz = dz, e = 0.55, col = it.p ? VERDE_R : FIERRO;
      const P4 = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => [x + tx * a - tz * b, z + tz * a + tx * b]);
      for (let i = 0; i < 4; i++) { const a = P4[i], b = P4[(i + 1) % 4]; cuad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + 0.62, b[1]], [a[0], y + 0.62, a[1]], col, BARROTES, 0, 2 * e, 0.08, 1.07, 2 * e, 0); } // el dibujo de la baranda, a media altura
      return;
    }
    const largo = Math.hypot(dx, dz); if (largo < 0.1) return;
    const tx = dx / largo, tz = dz / largo, s = F.azar(x, z, 3);
    const en = (k) => [x + dx * k, z + dz * k];
    const Y = (X, Z) => (t === F.MALLA_PUENTE ? (B.deck ? B.deck(X, Z) : -Infinity) : B.cota(X, Z));
    // tramos a lo largo, siguiendo el suelo
    const corre = (paso, f) => { const k = F.partes(largo, paso); let [ax, az] = en(0), ay = Y(ax, az); for (let i = 0; i < k; i++) { const [bx, bz] = en((i + 1) / k), by = Y(bx, bz); if (ay > -1e9 && by > -1e9) f(ax, az, ay, bx, bz, by, (largo * i) / k, (largo * (i + 1)) / k, i, k); ax = bx; az = bz; ay = by; } };
    if (t === F.BARANDA) {
      const col = PINTA[it.p & 3], modo = it.p & 4 ? CRUZ : BARROTES;
      return corre(F.MODULO, (ax, az, ay, bx, bz, by, u0, u1, i, k) => {
        const e = F.estado((ax + bx) / 2, (az + bz) / 2), l = u1 - u0;
        if (e === 1) return;
        const lado = e === 2 ? (F.azar(ax, az, 22) < 0.5 ? -0.42 : 0.42) : 0, lx = -tz * lado, lz = tx * lado, baja = e === 2 ? 0.12 : 0;
        pano(ax, az, ay - baja, bx, bz, by - baja, 0, 1.08, col, modo, 0, l, l, F.azar(ax, az, 23), lx, lz);
        if (e === 0 && cerca) { // pasamanos y postes con volumen
          cinta(ax, az, ay + 1.065, bx, bz, by + 1.065, 0.035, col, LISO, 1, 0);
          caja(ax, az, ay - 0.15, ay + 1.09, tx, tz, 0.032, 0.032, col, LISO, 1, 0, false);
          if (i === k - 1) caja(bx, bz, by - 0.15, by + 1.09, tx, tz, 0.028, 0.028, col, LISO, 1, 0, false);
        }
      });
    }
    if (t === F.REJA || t === F.MALLA || t === F.PANDERETA || t === F.LATAS || t === F.MURO || t === F.MALLA_PUENTE) {
      const modo = t === F.REJA ? REJA : t === F.MALLA ? MALLA : t === F.PANDERETA ? PANDERETA : t === F.LATAS ? LATAS : t === F.MURO ? MURO : PUENTE;
      const col = t === F.REJA ? [FIERRO, VERDE_R, OCRE][it.p % 3] : t === F.MALLA || t === F.MALLA_PUENTE ? GALV : t === F.PANDERETA ? [HORM, [0.42, 0.36, 0.26], [0.36, 0.17, 0.11]][it.p % 3] : t === F.MURO ? HORM : GALV;
      const v1 = t === F.MALLA_PUENTE ? 2.62 : t === F.MURO ? 2.6 : t === F.MALLA ? 2.05 : 2.22;
      return corre(cerca ? 3 : 9, (ax, az, ay, bx, bz, by, u0, u1, i, k) => {
        pano(ax, az, ay, bx, bz, by, t === F.MALLA_PUENTE ? 0.0 : -0.12, v1, col, modo, u0, u1, largo, s);
        if (t === F.MURO) cinta(ax, az, ay + v1, bx, bz, by + v1, 0.14, HORM, LISO, 1, 0);
        if (!cerca) return;
        if (t === F.REJA || t === F.MALLA) { caja(ax, az, ay - 0.15, ay + v1 + 0.04, tx, tz, 0.045, 0.045, t === F.REJA ? col : GALV); if (i === k - 1) caja(bx, bz, by - 0.15, by + v1 + 0.04, tx, tz, 0.045, 0.045, t === F.REJA ? col : GALV); }
        else if (t === F.PANDERETA) caja(ax, az, ay - 0.15, ay + 2.3, tx, tz, 0.07, 0.07, col);
      });
    }
    if (t === F.BOLARDOS || t === F.HITO) {
      if (!cerca) return;
      const k = F.partes(largo, F.CADA[t]);
      for (let i = 0; i <= k; i++) {
        const [X, Z] = en(i / k), y = B.cota(X, Z);
        if (t === F.HITO) caja(X, Z, y - 0.1, y + 0.75, tx, tz, 0.04, 0.04, NARANJA, FRANJA, 0.3, -0.7);
        else caja(X, Z, y - 0.1, y + 0.78, tx, tz, 0.055, 0.055, it.p === 2 ? AMARILLO : [0.09, 0.1, 0.11], FRANJA, 0.88, it.p === 2 ? 0.76 : 0.82);
      }
      return;
    }
    if (t === F.CADENA) {
      if (!cerca) return;
      return corre(F.CADA[t], (ax, az, ay, bx, bz, by, u0, u1, i, k) => {
        pano(ax, az, ay, bx, bz, by, 0.35, 0.72, [0.06, 0.065, 0.07], CADENA, 0, u1 - u0, u1 - u0, s);
        caja(ax, az, ay - 0.1, ay + 0.72, tx, tz, 0.05, 0.05, FIERRO); if (i === k - 1) caja(bx, bz, by - 0.1, by + 0.72, tx, tz, 0.05, 0.05, FIERRO);
      });
    }
    if (t === F.SETO) {
      const col = it.p ? HOJA2 : HOJA, alto = 0.52 + 0.14 * s, w = 0.26, nx = -tz * w, nz = tx * w;
      corre(cerca ? 3 : 12, (ax, az, ay, bx, bz, by, u0, u1) => {
        for (const e of [-1, 1]) pano(ax + nx * e, az + nz * e, ay, bx + nx * e, bz + nz * e, by, -0.05, alto, col, HOJAS, u0, u1, cerca ? 1 : 0, s);
        cinta(ax, az, ay + alto - 0.07, bx, bz, by + alto - 0.07, w, col, HOJAS, 0, s);
      });
      for (const k of [0, 1]) { const [X, Z] = en(k), y = B.cota(X, Z); pano(X - nx, Z - nz, y, X + nx, Z + nz, y, -0.05, alto - 0.08, col, HOJAS, 0, 2 * w, 0, s); }
      return;
    }
    if (t === F.SUELO) { const ancho = (it.p >> 2) / 2; return corre(cerca ? 4 : 16, (ax, az, ay, bx, bz, by) => cinta(ax, az, ay + 0.12, bx, bz, by + 0.12, ancho / 2, BLANCO, SUELO, 1, it.p & 3)); }
    if (t === F.SOLERA) {
      const nx = -tz * 0.08, nz = tx * 0.08;
      return corre(cerca ? 4 : 16, (ax, az, ay, bx, bz, by) => {
        cinta(ax, az, ay + 0.15, bx, bz, by + 0.15, 0.08, SOL, LISO, 1, 0);
        for (const e of [-1, 1]) pano(ax + nx * e, az + nz * e, ay, bx + nx * e, bz + nz * e, by, -0.08, 0.15, SOL, LISO, 0, 1, 1, 0);
      });
    }
    if (!cerca) return;
    if (t === F.LINEA) return corre(4, (ax, az, ay, bx, bz, by) => cinta(ax, az, ay + 0.035, bx, bz, by + 0.035, 0.05, [0.5, 0.5, 0.47], LISO, 1, 0));
    if (t === F.SEGREGADOR) return corre(3, (x0, z0, ay, x1, z1, by) => { // bloques sueltos, con un hueco entre uno y otro
      const nx = -tz, nz = tx, ax = x0 + (x1 - x0) * 0.1, az = z0 + (z1 - z0) * 0.1, bx = x0 + (x1 - x0) * 0.8, bz = z0 + (z1 - z0) * 0.8;
      caja(bx, bz, by - 0.03, by + 0.24, tx, tz, 0.05, 0.09, AMARILLO); caja(ax, az, ay - 0.03, ay + 0.24, tx, tz, 0.05, 0.09, AMARILLO);
      for (const e of [-1, 1]) cuad([ax + nx * e * 0.19, ay - 0.03, az + nz * e * 0.19], [bx + nx * e * 0.19, by - 0.03, bz + nz * e * 0.19], [bx + nx * e * 0.1, by + 0.19, bz + nz * e * 0.1], [ax + nx * e * 0.1, ay + 0.19, az + nz * e * 0.1], HORM, LISO, 0, 1, 0, 1, 1, 0);
      cinta(ax, az, ay + 0.19, bx, bz, by + 0.19, 0.1, HORM, LISO, 1, 0);
    });
    // tachones y topellantas: piezas sueltas cada metro y medio
    const paso = t === F.TOPELLANTAS ? 1.6 : 1.1, k = F.partes(largo, paso);
    for (let i = 0; i < k; i++) {
      const [X, Z] = en((i + 0.5) / k), y = B.cota(X, Z);
      if (t === F.TACHONES) caja(X, Z, y - 0.01, y + 0.07, tx, tz, 0.11, 0.075, AMARILLO);
      else { caja(X, Z, y - 0.01, y + 0.12, tx, tz, 0.3, 0.085, NEGRO); caja(X, Z, y + 0.1, y + 0.125, tx, tz, 0.11, 0.087, AMARILLO); }
    }
  }
  return {
    trozos, R: R[q], arma,
    empieza(x, z) { n = 0; ox = x; oz = z; },
    n: () => n,
    escribe(of) {
      const [p, c, d] = trozos.at;
      p.array.set(P.subarray(0, n * 3), of * 3); c.array.set(C.subarray(0, n * 4), of * 4); d.array.set(D.subarray(0, n * 4), of * 4);
      trozos.sube(of, n); trozos._tope();
    },
  };
}
