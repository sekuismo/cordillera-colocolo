// Cementerios, antenas, subestaciones, plantas solares, invernaderos, silos, estanques, chimeneas, obras, tranques y canales
// donde dice OpenStreetMap (data/campo/, por zona; tools/campo/campo.mjs, ODbL). Las formas están en campo_formas.js. ?campo=0 lo apaga.
// Dos llamadas de dibujo: todo lo cercano va en una malla grande por trozos (cada pieza se arma, se escribe y se borra sola, de a
// pocos milisegundos) y las antenas y chimeneas lejanas en otra muy liviana que no cambia. También dice qué casas no se dibujan.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { Trozos } from './canchas.js';
import { moldear, panos, PASO_V, ALTO_MURO, azar } from './campo_formas.js';

const ZONA = 4096, CELDA = 128, CHICA = 32, PLAZO = 1.6, MOVER = 10, LEJOS_ORIGEN = 1500; // m, ms por cuadro, m
// Hasta dónde llega cada nivel de detalle (m): [completo, simple, apenas]. Calidad alta; la liviana usa otra.
const ALCANCE = {
  alta: { A: [160], M: [120, 650], P: [700], C: [65, 160, 340], S: [150, 650], F: [130, 800], N: [180, 1100], T: [220, 1800], B: [220, 1800], H: [300, 2500], O: [160, 1100], Y: [140, 420], W: [180, 1400], Z: [100, 260] },
  liviana: { A: [100], M: [70, 400], P: [350], C: [40, 90, 220], S: [80, 380], F: [70, 500], N: [90, 600], T: [120, 1100], B: [120, 1100], H: [160, 1500], O: [90, 600], Y: [70, 220], W: [90, 800], Z: [55, 150] },
};
const VERTICES = [450000, 180000]; // tope de vértices: 150 mil y 60 mil triángulos

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 nor, tinte; attribute vec2 cuv; // nor.w: material
uniform float uTime;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; flat varying float vMat;
void main() {
  vec3 p = position; vMat = floor(nor.w * 127.0 + 0.5); vUv = cuv;
  if (vMat == 3.0) { float f = uTime * 0.6 + cuv.x * 1.7; p += vec3(sin(f) * 0.5 + 0.3 * sin(f * 0.37), sin(f * 1.3) * 0.35, cos(f * 0.8) * 0.4) * (0.4 + cuv.x * 0.25); }
  vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vN = nor.xyz;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(p, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; flat varying float vMat;
float az(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 flor(float h) { return h < 0.3 ? vec3(0.65, 0.02, 0.02) : h < 0.5 ? vec3(0.8, 0.55, 0.02) : h < 0.7 ? vec3(0.75, 0.73, 0.7) : h < 0.85 ? vec3(0.65, 0.1, 0.26) : vec3(0.28, 0.05, 0.4); }
void main() {
  float d = length(vRel), noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  vec3 col = vCol, emite = vec3(0.0); vec2 fw = fwidth(vUv);
  if (vMat == 1.0) { // malla: rombos de cerca, de lejos un tramado parejo
    vec2 q = vec2(vUv.x + vUv.y, vUv.x - vUv.y) / 0.16;
    if (max(fw.x, fw.y) > 0.035) { if (az(floor(gl_FragCoord.xy)) > 0.3) discard; }
    else if (min(fract(q.x), fract(q.y)) > 0.14 && vUv.y > 0.05) discard;
  } else if (vMat == 3.0) { if (az(floor(gl_FragCoord.xy) + floor(uTime * 8.0)) > 0.22) discard; }
  else if (vMat == 4.0) col *= 1.0 - 0.16 * step(0.55, fract(vUv.x / 0.19)) * (1.0 - smoothstep(0.03, 0.09, fw.x));
  else if (vMat == 5.0) {
    float linea = max(step(fract(vUv.x / 1.05), 0.028), step(fract(vUv.y / 0.66), 0.035)) * (1.0 - smoothstep(0.03, 0.12, max(fw.x, fw.y)));
    col = mix(col, vec3(0.14, 0.16, 0.18), linea);
  } else if (vMat == 7.0) col *= mix(1.0, 0.72 + 0.56 * az(floor(vXZ * 4.0)), 1.0 - smoothstep(20.0, 80.0, d)) * (0.9 + 0.2 * az(floor(vXZ * 0.37)));
  else if (vMat == 8.0) { // plástico de invernadero: costillas cada 2 m, correas a lo largo y manchas
    float nitido = 1.0 - smoothstep(0.05, 0.3, fw.x);
    col *= 1.0 - (0.38 * step(fract(vUv.x / 2.0), 0.05) + 0.18 * step(fract(vUv.y), 0.05) * (1.0 - smoothstep(0.02, 0.1, fw.y))) * nitido;
    col *= 0.9 + 0.18 * az(floor(vec2(vUv.x / 2.0, vUv.y)));
    col = mix(col, col * vec3(0.72, 0.9, 0.7), 0.5 * (1.0 - smoothstep(0.0, 1.6, vUv.y)));
  }
  else if (vMat == 9.0) col *= (0.965 + 0.055 * az(floor(vec2(vUv.x * 1.3, vUv.y * 2.1)) * (1.0 - step(0.08, fw.x)) + 3.0)) * (0.84 + 0.16 * smoothstep(0.0, 0.7, vUv.y));
  else if (vMat == 12.0) { // frente de un pabellón de nichos: lápidas de distintos materiales, sin nombres, y flores
    vec2 t = vec2(0.92, 0.62), c = floor(vUv / t), f = vUv - c * t; float h = az(c + 7.0), h2 = az(c + 19.0);
    vec3 lapida = h < 0.45 ? vec3(0.66, 0.65, 0.61) : h < 0.68 ? vec3(0.34, 0.34, 0.34) : h < 0.8 ? vec3(0.055, 0.055, 0.06) : h < 0.92 ? vec3(0.52, 0.44, 0.30) : vec3(0.26, 0.13, 0.10);
    float dentro = step(0.05, f.x) * step(f.x, 0.87) * step(0.06, f.y) * step(f.y, 0.56);
    vec3 fino = mix(col * 0.82, lapida, dentro);
    fino = mix(fino, lapida * 0.45, dentro * step(0.22, f.x) * step(f.x, 0.5 + 0.2 * h2) * step(abs(f.y - 0.42), 0.012)); // grabado
    fino = mix(fino, lapida * 0.45, dentro * step(0.3, f.x) * step(f.x, 0.62) * step(abs(f.y - 0.36), 0.009));
    if (h2 < 0.55) {
      float x0 = 0.2 + 0.5 * az(c + 31.0);
      fino = mix(fino, vec3(0.04, 0.12, 0.03), step(abs(f.x - x0), 0.09) * step(0.07, f.y) * step(f.y, 0.2));
      for (int i = 0; i < 3; i++) { vec2 m = vec2(x0 + float(i - 1) * 0.085, 0.21 + 0.04 * az(c + float(i))); fino = mix(fino, flor(az(c + float(i) * 3.0 + 41.0)), step(length(f - m), 0.055)); }
    }
    vec3 medio = mix(col * 0.82, lapida, 0.72) + (h2 < 0.55 ? vec3(0.03, 0.008, 0.008) : vec3(0.0));
    col = mix(fino, medio, smoothstep(0.035, 0.11, max(fw.x, fw.y)));
  } else if (vMat == 13.0) { // placas a ras de suelo en el pasto, con flores de a ratos; lo demás es el suelo de siempre
    vec2 t = vec2(2.4, 1.5), c = floor(vUv / t), f = vUv - c * t; float h = az(c + 3.0), h2 = az(c + floor(vXZ / 40.0));
    bool placa = f.x > 0.9 && f.x < 1.55 && f.y > 0.5 && f.y < 0.92;
    float fl = h2 < 0.45 ? step(length(f - vec2(0.72, 0.72)), 0.13) : 0.0;
    if (!placa && fl < 0.5) discard;
    if (max(fw.x, fw.y) > 0.35 && az(floor(gl_FragCoord.xy)) > 0.5) discard;
    col = fl > 0.5 ? flor(h) : (h < 0.7 ? vec3(0.21, 0.21, 0.20) : vec3(0.14, 0.095, 0.06)) * (f.x > 0.95 && f.x < 1.5 && f.y > 0.55 && f.y < 0.87 ? 1.0 : 1.8);
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  if (vMat == 8.0) c += col * (amb * 0.5 + uSunColor * 0.08 * shade); // el plástico deja pasar luz
  if (vMat == 5.0) { vec3 r = reflect(vRel / d, N); c += mix(uSkyHorizon, uSkyZenith, clamp(r.y, 0.0, 1.0)) * (0.025 + 0.35 * pow(1.0 - abs(dot(N, vRel / d)), 4.0)); }
  if (vMat == 2.0) { // agua quieta y turbia: refleja el cielo al mirarla rasante
    vec2 o = vec2(sin(vXZ.x * 1.7 + uTime) + sin(vXZ.y * 2.3 - uTime * 0.8), cos(vXZ.y * 1.9 + uTime * 1.1)) * 0.025 * (1.0 - smoothstep(30.0, 160.0, d));
    vec3 n = normalize(vec3(o.x, 1.0, o.y)), v = -vRel / d; vec3 r = reflect(-v, n);
    float fr = 0.04 + 0.7 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    c = mix(col * (uSunColor * max(uSunDir.y, 0.0) * shade * 0.8 + amb), mix(uSkyHorizon, uSkyZenith, clamp(r.y, 0.0, 1.0)), fr);
  }
  if (vMat == 6.0) c += vec3(1.4, 0.03, 0.01) * noche;
  if (vMat == 11.0) c += vec3(1.5, 1.4, 1.1) * noche;
  c = applyFog(c, cameraPosition.y, vRel, d);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Antenas y chimeneas de lejos: cintas verticales que miran a la cámara y nunca bajan de un píxel de ancho.
const L_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 lado; attribute vec4 tinte; // lado: (−1|1, medio ancho m, luz)
uniform float uCerca;
varying vec3 vRel, vCol; varying float vLuz;
void main() {
  vec3 p = position; vec2 v = p.xz - cameraPosition.xz; float d = length(v);
  float w = max(lado.y, d * 0.00055);
  p.xz += vec2(-v.y, v.x) / max(d, 0.001) * lado.x * w;
  vRel = p - cameraPosition; vCol = tinte.rgb * tinte.rgb; vLuz = lado.z;
  gl_Position = d < uCerca ? vec4(2.0, 2.0, 2.0, 1.0) : logDepth(projectionMatrix * viewMatrix * vec4(p, 1.0));
}`;
const L_FRAG = /* glsl */ `
${ATMOS_GLSL}
varying vec3 vRel, vCol; varying float vLuz;
void main() {
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = vCol * (uSunColor * 0.55 + amb) + vec3(1.4, 0.03, 0.01) * noche * vLuz;
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const clave = (x, z) => Math.round(x * 16) * 1e7 + Math.round(z * 16);
const suma = (p, f = 1, x0 = 0, z0 = 0) => { let x = 0, z = 0; const o = new Array(p.length); for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; o[i] = x0 + x * f; o[i + 1] = z0 + z * f; } return o; };
const rectangulo = (x, z, a, u, v) => { const c = Math.cos(a), s = Math.sin(a); return [[-u, -v], [u, -v], [u, v], [-u, v]].map(([p, q]) => [x + p * c - q * s, z + p * s + q * c]); };

// ---------- un archivo de zona: de lo guardado (decímetros, deltas) a metros del mundo ----------
export function leerZona(j, ix, iz) {
  const x0 = ix * ZONA, z0 = iz * ZONA, X = (v) => x0 + v / 10, Z = (v) => z0 + v / 10;
  const obj = j.o.map((q) => {
    const o = { ...q, x: X(q.x), z: Z(q.z) };
    if (q.k === 'A' && Math.hypot(o.x - 11015, o.z - 47456.5) < 4) { o.f = 2; delete o.b; } // la de Metro Lo Valledor: un poste sin recinto, visto en foto
    if (q.k === 'M') o.s = q.s.map((l) => suma(l, 0.5, x0, z0));
    else if (q.k === 'Y') { o.P = suma(q.P, 0.1, x0, z0); const c = suma(q.no || [], 1, Math.floor(x0 / q.g), Math.floor(z0 / q.g)); o.no = []; for (let i = 0; i < c.length; i += 2) o.no.push(c[i] + ',' + c[i + 1]); }
    else if (q.k === 'W' || q.k === 'K') o.P = suma(q.P, 0.1, x0, z0);
    else if (q.k === 'Z') o.p = suma(q.p, 1, x0, z0);
    else if (q.k === 'S') { let x = 0, z = 0; o.i = q.i.map(([t, dx, dz]) => { x += dx; z += dz; return [t, X(x), Z(z), q.a]; }); }
    else if (q.k === 'F') { let x = 0, z = 0; o.i = q.i.map(([dx, dz, a, L, W, s]) => { x += dx; z += dz; return [X(x), Z(z), a, L, W, s]; }); }
    else if (q.k === 'N') o.i = q.i.map(([x, z, a, L, W]) => [X(x), Z(z), a, L, W]);
    else if (q.k === 'C') { let x = 0, z = 0; o.i = q.i.map(([t, dx, dz, a = 0, L = 0, W = 0]) => { x += dx; z += dz; return [t, x0 + x / 5, z0 + z / 5, a / 57.3, L / 2, W / 2]; }); }
    else if (q.k === 'O') o.i = q.i.map(([t, x, z, a, h]) => [t, X(x), Z(z), a, h]);
    return o;
  });
  // Lo grande se parte al leerlo, para que ninguna pieza cueste más de unos milisegundos de una vez.
  const partes = [];
  for (const o of obj) {
    if (o.k === 'F' || o.k === 'S') { // por celdas
      const m = new Map(), [a, b, g] = o.k === 'F' ? [0, 1, 48] : [1, 2, 32];
      for (const it of o.i) { const k = Math.floor(it[a] / g) * 65536 + Math.floor(it[b] / g); let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(it); }
      for (const l of m.values()) partes.push({ k: o.k, x: l[0][a], z: l[0][b], i: l });
    } else if (o.k === 'Y') { // el mismo contorno, por cuadros de 48 m
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < o.P.length; i += 2) { x0 = Math.min(x0, o.P[i]); x1 = Math.max(x1, o.P[i]); z0 = Math.min(z0, o.P[i + 1]); z1 = Math.max(z1, o.P[i + 1]); }
      for (let u = Math.floor(x0 / 48); u * 48 < x1; u++) for (let v = Math.floor(z0 / 48); v * 48 < z1; v++) partes.push({ ...o, x: (u + 0.5) * 48, z: (v + 0.5) * 48, caja: [u * 48, v * 48, (u + 1) * 48, (v + 1) * 48], otra: u > Math.floor(x0 / 48) || v > Math.floor(z0 / 48) });
    } else partes.push(o);
  }
  const fuera = [];
  for (let i = 0; i < j.q.length; i += 2) fuera.push((x0 * 16 + j.q[i]) * 1e7 + (z0 * 16 + j.q[i + 1]));
  return { obj: partes, fuera };
}

// Lo que choca: tramos [ax, az, bx, bz, alto, radio]. Y lo que tapa árboles y matas: formas { p, arbol }.
export function solidos(o, S, H) {
  const poli = (p, alto, r = 0.05) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; S.push(a[0], a[1], b[0], b[1], alto, r); } };
  const redondo = (x, z, r, n = 8) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r]);
  const tapa = (p, arbol = true) => H.push({ p, arbol });
  const tira = (ax, az, bx, bz, w, arbol) => { const l = Math.hypot(bx - ax, bz - az) || 1; tapa(rectangulo((ax + bx) / 2, (az + bz) / 2, Math.atan2(bz - az, bx - ax), l / 2, w), arbol); };
  switch (o.k) {
    case 'M': for (const l of o.s) for (const [ax, az, bx, bz] of panos(l, 8)) { S.push(ax, az, bx, bz, ALTO_MURO[o.e], 0.18); tira(ax, az, bx, bz, 0.7, true); } break;
    case 'K': { const p = []; for (let i = 0; i < o.P.length; i += 2) p.push([o.P[i], o.P[i + 1]]); tapa(p, false); break; }
    case 'P': {
      const u = Math.cos(o.a), v = Math.sin(o.a);
      if (o.c) for (const s of [-1, 1]) poli(rectangulo(o.x + u * s * (o.w / 2 + 0.45), o.z + v * s * (o.w / 2 + 0.45), o.a, 0.45, 0.45), 4);
      tapa(rectangulo(o.x, o.z, o.a, o.w / 2 + 1, 5));
      H.push({ p: rectangulo(o.x, o.z, o.a, o.w / 2 + 2, 14), abre: true }); break; // frente a la portada no cruza ningún cierro
    }
    case 'C': for (const [t, x, z, a, L, W] of o.i) {
      if (t === 0 || t === 4) { const p = rectangulo(x, z, a, L / 2, W / 2); poli(p, t === 0 ? 3 : 2.5); tapa(p); }
      else if (t === 1) { const p = rectangulo(x, z, a, L / 2 - 0.15, Math.max(0.8, W / 2 - 0.4)); poli(p, 2.6); tapa(p); }
      else if (t === 2 || t === 8 || t === 3) tapa(rectangulo(x, z, a, L / 2, W / 2), false);
      else poli(redondo(x, z, t === 5 ? 0.3 : 0.4, 6), 3);
    } break;
    case 'S': for (const [t, x, z, a] of o.i) {
      if (t === 0) for (const s of [-4, 4]) poli(rectangulo(x + Math.cos(a) * s, z + Math.sin(a) * s, a, 0.45, 0.45), 9);
      else if (t === 1) poli(rectangulo(x, z, a, 2.1, 1.6), 4);
      else if (t === 2) poli(rectangulo(x, z, a, 3, 2), 3.2);
      else poli(rectangulo(x, z, a, 1.7, 0.3), 3);
      tapa(rectangulo(x, z, a, t === 0 ? 4.8 : 3.4, t === 0 ? 2 : 3));
    } break;
    case 'Y': { if (o.otra) break; const p = []; for (let i = 0; i < o.P.length; i += 2) p.push([o.P[i], o.P[i + 1]]); tapa(p, o.c === 0); break; }
    case 'F': for (const [x, z, a, L, W] of o.i) tapa(rectangulo(x, z, a, L / 2, W / 2 + 0.6)); break;
    case 'N': for (const [x, z, a, L, W] of o.i) { const p = rectangulo(x, z, a, L / 2, W / 2); poli(p, 3); tapa(p); } break;
    case 'T': poli(redondo(o.x, o.z, o.r, o.r > 5 ? 14 : 8), o.h); tapa(redondo(o.x, o.z, o.r + 0.5)); break;
    case 'B': { const p = rectangulo(o.x, o.z, o.a, o.u, o.v); poli(p, o.h); tapa(p); break; }
    case 'H': poli(redondo(o.x, o.z, o.r), o.h); tapa(redondo(o.x, o.z, o.r + 0.5)); break;
    case 'A':
      if (o.y) break; // en una azotea
      if (o.f < 2) poli(rectangulo(o.x, o.z, 0, 0.8, 0.8), o.h); else poli(redondo(o.x, o.z, 0.45, 6), o.h);
      tapa(redondo(o.x, o.z, 1.5));
      if (o.b !== undefined) { poli(rectangulo(o.x, o.z, o.b, 3.5, 3.5), 2.1); tapa(rectangulo(o.x, o.z, o.b, 3.8, 3.8)); }
      break;
    case 'O': for (const [t, x, z, a] of o.i) if (t === 1) { const p = rectangulo(x, z, a, 3.05, 1.22); poli(p, 2.6); tapa(p); } else if (t === 2) { const p = rectangulo(x, z, a, 1.7, 1.7); poli(p, 30); tapa(p); } break;
    case 'W': { const p = []; for (let i = 0; i < o.P.length; i += 2) p.push([o.P[i], o.P[i + 1]]); tapa(p); break; }
    case 'Z': for (let i = 0; i + 3 < o.p.length; i += 2) tira(o.p[i], o.p[i + 1], o.p[i + 2], o.p[i + 3], o.w / 2 + 0.7, true); break;
  }
}
const enPoli = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };

export class Campo {
  constructor({ hf, manifest, env, shadowTex, calles, liviano }) {
    this.hf = hf; this.calles = calles; this.q = liviano ? 1 : 0; this.alcance = ALCANCE[liviano ? 'liviana' : 'alta'];
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.cerca = new Trozos(VERTICES[this.q], [['position', 3, Float32Array], ['nor', 4, Int8Array, true], ['tinte', 4, Uint8Array, true], ['cuv', 2, Float32Array]], mat);
    this.uCerca = { value: this.alcance.A[0] * 0.92 };
    this.lejos = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { ...env, uCerca: this.uCerca }, vertexShader: L_VERT, fragmentShader: L_FRAG, side: THREE.DoubleSide }));
    this.lejos.frustumCulled = false; this.lejos.visible = false;
    this.group = new THREE.Group(); this.group.name = 'campo'; this.group.add(this.cerca.malla, this.lejos);
    this.zonas = new Map(); this.celdas = new Map(); this.choques = new Map(); this.formas = new Map(); this.fuera = new Set();
    this.hechos = new Set(); this.cola = []; this.obra = null; this.cx = this.cz = 1e9; this.ox = this.oz = 1e9; this.cambio = false; this.radMax = 0;
    this.alLlegar = null; this.stats = { objetos: 0, vertices: 0, ms: 0, peor: 0, sinLugar: 0 };
    this._lista = fetch(new URL('../data/campo/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (this.index = new Set(l)));
  }

  // ---------- datos ----------
  zona(key) {
    let p = this.zonas.get(key); if (p) return p;
    p = this._lista.then(async (idx) => {
      if (!idx.has(key)) return;
      const r = await fetch(new URL(`../data/campo/${key}.bin`, import.meta.url)); if (!r.ok) throw new Error('HTTP ' + r.status);
      this._suma(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(), key);
    }).catch((e) => { console.warn('[campo]', key, e); this.zonas.delete(key); });
    this.zonas.set(key, p); return p;
  }
  _suma(j, key) {
    const [i, k] = key.split('_').map(Number), z = leerZona(j, i, k);
    for (const c of z.fuera) this.fuera.add(c);
    const en = (m, c, v) => { let l = m.get(c); if (!l) m.set(c, (l = [])); l.push(v); }, S = [], H = [];
    for (const o of z.obj) {
      // hasta dónde llega desde su centro
      let r = 0; const P = (x, z2, m = 0) => { r = Math.max(r, Math.hypot(x - o.x, z2 - o.z) + m); };
      if (o.caja) r = 34;
      else if (o.k === 'M') for (const l of o.s) for (let q = 0; q < l.length; q += 2) P(l[q], l[q + 1]);
      else if (o.P) for (let q = 0; q < o.P.length; q += 2) P(o.P[q], o.P[q + 1]);
      else if (o.p) for (let q = 0; q < o.p.length; q += 2) P(o.p[q], o.p[q + 1]);
      else if (o.i) for (const it of o.i) { if (o.k === 'F' || o.k === 'N') P(it[0], it[1], it[3] / 2); else P(it[1], it[2], 4); }
      o.rad = r;
      if (o.k !== 'K') { this.radMax = Math.max(this.radMax, r); en(this.celdas, Math.floor(o.x / CELDA) * 65536 + Math.floor(o.z / CELDA), o); } // el contorno de un cementerio no se dibuja
      const s0 = S.length, h0 = H.length; solidos(o, S, H);
      for (let q = s0; q < S.length; q += 6) {
        const t = S.slice(q, q + 6);
        for (let a = Math.floor((Math.min(t[0], t[2]) - 1) / CHICA); a <= Math.floor((Math.max(t[0], t[2]) + 1) / CHICA); a++) for (let b = Math.floor((Math.min(t[1], t[3]) - 1) / CHICA); b <= Math.floor((Math.max(t[1], t[3]) + 1) / CHICA); b++) en(this.choques, a * 65536 + b, t);
      }
      for (let q = h0; q < H.length; q++) {
        const f = H[q], xs = f.p.map((v) => v[0]), zs = f.p.map((v) => v[1]);
        for (let a = Math.floor(Math.min(...xs) / CHICA); a <= Math.floor(Math.max(...xs) / CHICA); a++) for (let b = Math.floor(Math.min(...zs) / CHICA); b <= Math.floor(Math.max(...zs) / CHICA); b++) en(this.formas, a * 65536 + b, f);
      }
    }
    this.cambio = true;
    if (this.alLlegar && z.obj.length) this.alLlegar(i * ZONA, k * ZONA, ZONA);
  }
  // Las casas de una zona se reparten recién cuando se sabe cuáles no se dibujan.
  engancha(zones, props) {
    const poner = zones.onBin;
    zones.onBin = (key, d) => { const viva = zones.bins.get(key); this.zona(key).then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); };
    const falsa = props.falsa; props.falsa = (x, z) => (!!falsa && falsa(x, z)) || this.fuera.has(clave(x, z));
    const abre = props.abreCierro; // donde va algo nuestro no queda el cierro de una casa vecina
    props.abreCierro = (x, z, giro, largo) => {
      if (abre && abre(x, z, giro, largo)) return true;
      const ax = Math.cos(giro) * largo * 0.45, az = -Math.sin(giro) * largo * 0.45;
      return this._cruza(x, z) || this._cruza(x + ax, z + az) || this._cruza(x - ax, z - az);
    };
  }
  _en(x, z) { return this.formas.get(Math.floor(x / CHICA) * 65536 + Math.floor(z / CHICA)); }
  tapaArbol(x, z) { const l = this._en(x, z); if (l) for (const f of l) if (f.arbol && enPoli(f.p, x, z)) return true; return false; }
  _cruza(x, z) { const l = this._en(x, z); if (l) for (const f of l) if ((f.arbol || f.abre) && enPoli(f.p, x, z)) return true; return false; }
  ocupado(x, z) { const l = this._en(x, z); if (l) for (const f of l) if (!f.abre && enPoli(f.p, x, z)) return true; return false; }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.index) return;
    const t0 = performance.now(), x = camera.position.x, z = camera.position.z;
    if (!this.pidioLejos) { this.pidioLejos = true; this._pideLejos(); }
    if (this.porLejos) this._armaLejos(t0 + PLAZO);
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER) this._revisa(x, z);
    else if (this.obra || this.cola.length) this._avanza(t0 + PLAZO);
    else return;
    const t = performance.now() - t0; this.stats.ms = t; if (t > this.stats.peor) this.stats.peor = t;
  }

  _nivel(o, d) {
    const R = this.alcance[o.k], antes = o.nivel;
    for (let n = 0; n < R.length; n++) if (d < R[n] * (antes !== undefined && antes <= n ? 1.08 : 1)) return n;
    return -1;
  }
  _suelta(o) { if (o.n) this.cerca.suelta(o.of, o.n); o.n = 0; o.nivel = undefined; this.hechos.delete(o); }

  // Qué falta armar, qué cambia de detalle y qué sobra.
  _revisa(x, z) {
    this.cx = x; this.cz = z; this.cambio = false;
    let R = 0; for (const k in this.alcance) R = Math.max(R, this.alcance[k][this.alcance[k].length - 1]);
    const Rz = R + 300;
    for (let i = Math.floor((x - Rz) / ZONA); i <= Math.floor((x + Rz) / ZONA); i++) for (let j = Math.floor((z - Rz) / ZONA); j <= Math.floor((z + Rz) / ZONA); j++) this.zona(i + '_' + j);
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se copia otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const o of this.hechos) { o.n = 0; o.nivel = undefined; }
      this.hechos.clear(); this.obra = null; this.cerca.vacia();
      const m = this.cerca.malla; m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix);
    }
    for (const o of this.hechos) {
      const d = Math.max(0, Math.hypot(o.x - x, o.z - z) - o.rad);
      if (this._nivel(o, d) < 0) this._suelta(o);
      if (d > 1.6 * this.alcance[o.k][0] + 100) o.m0 = null; // el molde completo se suelta antes: pesa harto
    }
    const cola = [], Rb = R + this.radMax;
    for (let i = Math.floor((x - Rb) / CELDA); i <= Math.floor((x + Rb) / CELDA); i++) for (let j = Math.floor((z - Rb) / CELDA); j <= Math.floor((z + Rb) / CELDA); j++) {
      for (const o of this.celdas.get(i * 65536 + j) || []) {
        const d = Math.max(0, Math.hypot(o.x - x, o.z - z) - o.rad);
        o.d = d;
        const n = this._nivel(o, d);
        if (n >= 0 && n !== o.nivel) { o.quiere = n; cola.push(o); }
      }
    }
    cola.sort((a, b) => b.d - a.d); this.cola = cola; // se saca del final: primero lo cercano
    if (this.obra && this.obra.o.d > R * 1.2) this.obra = null;
  }

  _avanza(fin) {
    while (performance.now() < fin) {
      if (!this.obra) {
        if (!this.cola.length) break;
        const o = this.cola.pop();
        if (o.quiere === o.nivel) continue;
        this.obra = { o, g: this._arma(o, o.quiere, fin) };
      }
      this.fin = fin;
      if (this.obra.g.next().done) this.obra = null;
    }
    this.stats.objetos = this.hechos.size; this.stats.vertices = this.cerca.tope; this.stats.cola = this.cola.length;
  }

  *_arma(o, nivel) {
    let M = o['m' + nivel];
    if (!M) {
      const g = moldear(o, this.hf, this.calles, nivel);
      let r = g.next();
      while (!r.done) { if (performance.now() >= this.fin) yield; r = g.next(); }
      M = o['m' + nivel] = Float32Array.from(r.value);
      yield;
    }
    const n = M.length / PASO_V, origen = this.ox;
    let k = n ? this.cerca.pide(n) : 0;
    if (n && k < 0 && o.n) { this.cerca.suelta(o.of, o.n); o.n = 0; k = this.cerca.pide(n); } // sin sitio para las dos: primero sale la anterior
    while (n && k < 0) { // lleno: se va lo más lejano
      let peor = null; for (const q of this.hechos) if (q !== o && q.d > o.d + 20 && (!peor || q.d > peor.d)) peor = q;
      if (!peor) { this.stats.sinLugar++; return; }
      this._suelta(peor); k = this.cerca.pide(n);
    }
    const [P, N, C, U] = this.cerca.at.map((a) => a.array), dx = o.x - origen, dz = o.z - this.oz;
    // se escribe de a trozos; mientras, la versión anterior sigue puesta
    for (let i = 0; i < n;) {
      const hasta = Math.min(n, i + 900);
      for (let q = i, m = i * PASO_V, v = k + i; q < hasta; q++, m += PASO_V, v++) {
        P[v * 3] = M[m] + dx; P[v * 3 + 1] = M[m + 1]; P[v * 3 + 2] = M[m + 2] + dz;
        N[v * 4] = M[m + 3] * 127; N[v * 4 + 1] = M[m + 4] * 127; N[v * 4 + 2] = M[m + 5] * 127; N[v * 4 + 3] = M[m + 9];
        C[v * 4] = Math.sqrt(M[m + 6]) * 255; C[v * 4 + 1] = Math.sqrt(M[m + 7]) * 255; C[v * 4 + 2] = Math.sqrt(M[m + 8]) * 255; C[v * 4 + 3] = 255;
        U[v * 2] = M[m + 10]; U[v * 2 + 1] = M[m + 11];
      }
      this.cerca.sube(k + i, hasta - i); i = hasta;
      if (i < n && performance.now() >= this.fin) { yield; if (origen !== this.ox) return; }
    }
    if (o.n) this.cerca.suelta(o.of, o.n);
    o.of = k; o.n = n; o.nivel = nivel; this.hechos.add(o); this.cerca._tope();
  }

  // ---------- lo alto, de lejos ----------
  _pideLejos() {
    fetch(new URL('../data/campo/lejos.bin', import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then((b) => {
      if (!b) return;
      const v = new DataView(b); if (v.getUint32(0, true) !== 0x314a454c) return;
      this.porLejos = { v, n: v.getUint32(4, true), i: 0, P: [], L: [], C: [] };
    }).catch((e) => console.warn('[campo] lejos', e));
  }
  _armaLejos(fin) {
    const q = this.porLejos, { v, P, L, C } = q;
    const cinta = (x, z, y0, y1, w0, w1, col, luz = 0) => {
      const c = col.map((k) => Math.sqrt(k) * 255);
      for (const [y, s, w] of [[y0, -1, w0], [y0, 1, w0], [y1, 1, w1], [y0, -1, w0], [y1, 1, w1], [y1, -1, w1]]) { P.push(x, y, z); L.push(s, w, luz); C.push(c[0], c[1], c[2], 255); }
    };
    const ROJO = [0.55, 0.025, 0.012], BLANCO = [0.72, 0.72, 0.70], GRIS = [0.22, 0.23, 0.25];
    for (; q.i < q.n && performance.now() < fin; q.i++) {
      const o = 8 + q.i * 13, x = v.getInt32(o, true) / 10, z = v.getInt32(o + 4, true) / 10, h = v.getUint16(o + 8, true) / 10, y0 = v.getUint16(o + 10, true) / 10, f = v.getUint8(o + 12);
      const y = this.hf.height(x, z, true) + y0;
      if (f === 0 || f === 1) { // celosía: siete franjas, más ancha abajo, y los paneles arriba
        const rb = Math.max(0.6, h * 0.045);
        for (let k = 0; k < 7; k++) cinta(x, z, y + (h * k) / 7, y + (h * (k + 1)) / 7, rb + (0.45 - rb) * Math.min(1, (k / 7) * 1.35), rb + (0.45 - rb) * Math.min(1, ((k + 1) / 7) * 1.35), k % 2 ? BLANCO : ROJO);
        cinta(x, z, y + h - 2.2, y + h, 1.25, 1.25, BLANCO);
        cinta(x, z, y + h, y + h + 1.2, 0.25, 0.25, GRIS, 1);
      } else if (f === 2) { cinta(x, z, y, y + h, 0.3, 0.2, GRIS); cinta(x, z, y + h - 2, y + h, 0.95, 0.95, BLANCO); }
      else if (f === 3) { cinta(x, z, y, y + h, 0.25, 0.14, GRIS); cinta(x, z, y + h - 0.45, y + h, 1.25, 1.25, GRIS); }
      else if (f === 4) { const c = [0.40, 0.37, 0.32]; cinta(x, z, y, y + h * 0.66, 1.6, 1.3, c); for (let k = 0; k < 5; k++) cinta(x, z, y + h * (0.66 + k * 0.068), y + h * (0.66 + (k + 1) * 0.068), 1.25, 1.2, h < 30 ? c : k % 2 ? BLANCO : ROJO, k === 4 ? 0.3 : 0); }
      else cinta(x, z, y, y + h, 0.15, 0.1, GRIS);
    }
    if (q.i < q.n) return;
    const g = this.lejos.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('lado', new THREE.Float32BufferAttribute(L, 3)); g.setAttribute('tinte', new THREE.BufferAttribute(Uint8Array.from(C), 4, true));
    this.lejos.visible = P.length > 0; this.porLejos = null; this.stats.lejos = P.length / 9;
  }

  // ---------- choques ----------
  _tramos(x, z) { return this.choques.get(Math.floor(x / CHICA) * 65536 + Math.floor(z / CHICA)); }
  // Corrige (x, z) para que un cuerpo de radio r no atraviese muros, torres ni estanques; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const l = this._tramos(x, z), p = [x, z];
    if (!l) return p;
    for (let i = 0; i < l.length; i++) {
      const s = l[i], ex = s[2] - s[0], ez = s[3] - s[1], u = Math.max(0, Math.min(1, ((p[0] - s[0]) * ex + (p[1] - s[1]) * ez) / (ex * ex + ez * ez || 1)));
      const dx = p[0] - s[0] - ex * u, dz = p[1] - s[1] - ez * u, d = Math.hypot(dx, dz), lim = r + s[5];
      if (d >= lim || d < 1e-4) continue;
      const suelo = this.hf.height(s[0] + ex * u, s[1] + ez * u, true);
      if (y > suelo + s[4] + 0.15 || y < suelo - 1.5) continue;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    }
    return p;
  }
  // Primer muro que cruza el trayecto (x, z) → (qx, qz), para no atravesarlo en un cuadro largo. null si va libre.
  barre(x, z, y, qx, qz) {
    const largo = Math.hypot(qx - x, qz - z); if (largo < 0.3 || largo > 60) return null;
    let f = 2, nx = 0, nz = 0;
    for (let k = 0, n = Math.ceil(largo / CHICA); k <= n; k++) {
      const l = this._tramos(x + ((qx - x) * k) / Math.max(1, n), z + ((qz - z) * k) / Math.max(1, n));
      if (!l) continue;
      for (const s of l) {
        const ex = s[2] - s[0], ez = s[3] - s[1], den = (qx - x) * ez - (qz - z) * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s[0] - x) * ez - (s[1] - z) * ex) / den, u = ((s[0] - x) * (qz - z) - (s[1] - z) * (qx - x)) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1 || t >= f) continue;
        const suelo = this.hf.height(s[0] + ex * u, s[1] + ez * u, true);
        if (y > suelo + s[4] + 0.15 || y < suelo - 1.5) continue;
        const len = Math.hypot(ex, ez), g = den > 0 ? 1 : -1; f = t; nx = (-ez / len) * g; nz = (ex / len) * g;
      }
    }
    if (f > 1) return null;
    if (nx * (qx - x) + nz * (qz - z) > 0) { nx = -nx; nz = -nz; }
    return { x: x + (qx - x) * f + nx * 0.34, z: z + (qz - z) * f + nz * 0.34, nx, nz };
  }
}
