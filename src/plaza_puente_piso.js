// Pavimentos de Puente Alto y Ñuñoa, adaptados de plaza_cultura.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

// Marco de cada piso: o es el origen y u la dirección de s; d va hacia adentro del edificio (igual que en cuadra.js).
const ESTACION = { o: [20780, 62038], u: [0.98438, 0.17606] };
const local = (m, x, z) => { const a = x - m.o[0], b = z - m.o[1]; return [a * m.u[0] + b * m.u[1], a * m.u[1] - b * m.u[0]]; };
const mundo = (m, s, d) => [m.o[0] + s * m.u[0] + d * m.u[1], m.o[1] + s * m.u[1] - d * m.u[0]];
const NUNOA = { o: [19102.5, 44837.6], u: [1, 0] };
// Distintos paños dejan césped lateral y mantienen Irarrázaval libre.
const rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
const PISOS = [
  { P: rect(0, 71, 6, -58), m: ESTACION, zona: 0, tipo: 0 },
  { P: rect(7, 45, -10, -103), m: NUNOA, zona: 1, tipo: 1 },
  { P: rect(-10, 7, -34, -103), m: NUNOA, zona: 1, tipo: 2 },
  { P: rect(15, 21, -143, -174), m: NUNOA, zona: 1, tipo: 3 },
  { P: rect(12, 23, -179, -193), m: NUNOA, zona: 1, tipo: 3 },
  { P: rect(15, 21, -193, -225), m: NUNOA, zona: 1, tipo: 3 },
];
const CENTROS = [[20812, 62064], [19120, 44960]];
const ALTO = 0.07, PASO = 1.5, MALLA = 0.75; // m sobre el relieve, celda de alturas y celda dibujada
const dentro = (P, x, z) => {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < P[i][0] + ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1])) d = !d;
  return d;
};
// Recorta un polígono convexo (una celda) contra otro: aquí, contra cada borde de una pieza convexa.
const recorta = (C, P, signo) => {
  for (let i = 0, j = P.length - 1; i < P.length && C.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i], f = (p) => signo * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)), S = [];
    for (let k = 0, m = C.length - 1; k < C.length; m = k++) {
      const a = f(C[m]), b = f(C[k]); if ((a < 0) !== (b < 0)) { const t = a / (a - b); S.push([C[m][0] + (C[k][0] - C[m][0]) * t, C[m][1] + (C[k][1] - C[m][1]) * t]); }
      if (b >= 0) S.push(C[k]);
    }
    C = S;
  }
  return C;
};
const area = (P) => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 sdt; // s, d y qué piso: 0 plaza, 1 explanada, 2 vereda del Mercado
varying vec3 vRel, vN, vSdt;
varying vec2 vXZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vSdt = sdt;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Profundidad 6 cm más cerca: va por vértice y, junto a la cámara, el relieve de abajo le ganaba por el tamaño de sus triángulos.
  float bias = sdt.z < 0.5 ? 0.55 : 0.94;
  gl_Position.z = (log2(max(1e-6, bias + gl_Position.w)) * uLogF - 1.0) * gl_Position.w;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
uniform sampler2D uPavimento;
varying vec3 vRel, vN, vSdt;
varying vec2 vXZ;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
float franja(float v, float a, float b) { float w = max(fwidth(v), 0.001); return smoothstep(a - w * 0.5, a + w * 0.5, v) * (1.0 - smoothstep(b - w * 0.5, b + w * 0.5, v)); }
// junta de una trama trabada de celdas \`l\`; se desvanece cuando ya no cabe en un píxel
float junta(vec2 q, vec2 ancho) {
  vec2 f = fwidth(q); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 h = 0.5 - abs(fract(q) - 0.5);
  return max(1.0 - smoothstep(ancho.x, ancho.x + f.x, h.x), 1.0 - smoothstep(ancho.y, ancho.y + f.y, h.y)) * (1.0 - smoothstep(0.2, 0.7, max(f.x, f.y)));
}
void main() {
  float dist = length(vRel), mancha = ruido(vXZ * 0.09) - 0.5, grano = ruido(vXZ * 1.7) - 0.5;
  vec2 p = vSdt.xy; vec3 alb;
  vec2 g = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
  if (vSdt.z < 0.5) alb = texture2D(uPavimento, g / 3.1).rgb;
  else if (vSdt.z < 1.5) {
    // Adoquines hexagonales de 20 cm con cintas grises espaciadas.
    vec2 h = vec2(p.x / 0.20, p.y / 0.173205);
    vec2 cell = floor(h); vec2 a = fract(h) - 0.5; a.x += 0.5 * mod(cell.y, 2.0);
    a.x = fract(a.x + 0.5) - 0.5;
    float edge = max(abs(a.x), abs(a.y) * 0.58 + abs(a.x) * 0.5);
    float detail = (1.0 - smoothstep(0.32, 0.8, max(fwidth(h.x), fwidth(h.y))));
    float joints = smoothstep(0.46, 0.50, edge) * detail;
    alb = vec3(0.29, 0.20, 0.12) * (1.0 - 0.25 * joints);
    float band = max(1.0 - smoothstep(0.12, 0.17, abs(mod(p.x + 1.0, 8.0) - 4.0)), 1.0 - smoothstep(0.12, 0.17, abs(mod(p.y + 1.0, 8.0) - 4.0)));
    alb = mix(alb, vec3(0.14, 0.14, 0.13), band);
  } else if (vSdt.z < 2.5) alb = vec3(0.30, 0.31, 0.29);
  else alb = vec3(0.27, 0.22, 0.16);
  alb *= 1.0 + 0.05 * mancha + 0.035 * grano;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r; vec3 N = normalize(vN);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y));
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, dist), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class PlazaPuentePiso {
  // sigue: el otro piso construido (San José de Maipo); props.js pregunta a uno solo y este le pasa lo que no es suyo.
  constructor({ hf, env, shadowTex, manifest, sigue }) {
    this.hf = hf; this.sigue = sigue; this.group = new THREE.Group(); this.built = new Set();
    // Texture stores linear RGB; the shader and renderer handle lighting and output conversion.
    const N = 256, pixels = new Uint8Array(N * N * 4), linear = (n) => { const v = n / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const band = x < N * 0.6 / 3.1 || y < N * 0.6 / 3.1;
      const joint = band && (x % 9 === 0 || y % 9 === 0);
      const c = band ? [94, 96, 99] : [201, 194, 178], k = (y * N + x) * 4;
      for (let j = 0; j < 3; j++) pixels[k + j] = Math.round(255 * linear(c[j]) * (band ? 0.36 : [0.45, 0.42, 0.36][j]) * (joint ? 0.7 : 1));
      pixels[k + 3] = 255;
    }
    const textura = new THREE.DataTexture(pixels, N, N, THREE.RGBAFormat); textura.wrapS = textura.wrapT = THREE.RepeatWrapping; textura.magFilter = THREE.LinearFilter; textura.minFilter = THREE.LinearMipmapLinearFilter; textura.generateMipmaps = true; textura.needsUpdate = true;
    this.uniforms = { ...env, uShadow: { value: shadowTex }, uPavimento: { value: textura }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
  }
  _piso(x, z) { return PISOS.find((q) => Math.abs(x - q.m.o[0]) < 250 && Math.abs(z - q.m.o[1]) < 300 && dentro(q.P, ...local(q.m, x, z))); }
  orilla(x, z) { return !!this._piso(x, z) || this.sigue.orilla(x, z); }
  pisado(x, z) {
    const [s, d] = local(NUNOA, x, z);
    // Matas y piedras no deben invadir la plataforma o sus tres peldaños.
    return !!this._piso(x, z) || (s > 9 && s < 26 && d < -169 && d > -191) || this.sigue.pisado(x, z);
  }
  // El relieve tiene arrugas más finas que una celda y asomaban por el adoquín: cada nudo toma lo más alto que haya a 1,5 m.
  _nudo(m, i, j) {
    const Y = (m.Y ||= new Map()), guarda = (k, f) => { let y = Y.get(k); if (y === undefined) Y.set(k, (y = f())); return y; };
    return guarda((i + 500) * 2048 + j + 500, () => {
      let t = -Infinity;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = i * 2 + a, q = j * 2 + b; t = Math.max(t, guarda(-((p + 1000) * 4096 + q + 1000), () => this.hf.height(...mundo(m, (p * PASO) / 2, (q * PASO) / 2), true))); }
      return t + ALTO;
    });
  }
  _alto(m, s, d) { const a = s / PASO, b = d / PASO, i = Math.floor(a + 1e-6), j = Math.floor(b + 1e-6), u = a - i, v = b - j; return (this._nudo(m, i, j) * (1 - u) + this._nudo(m, i + 1, j) * u) * (1 - v) + (this._nudo(m, i, j + 1) * (1 - u) + this._nudo(m, i + 1, j + 1) * u) * v; }
  cota(x, z) { const q = this._piso(x, z); return q ? this._alto(q.m, ...local(q.m, x, z)) : -Infinity; }
  update(px, pz) {
    const zona = CENTROS.findIndex(([x, z], i) => !this.built.has(i) && Math.hypot(px - x, pz - z) <= 1500);
    if (zona < 0) return;
    this.built.add(zona);
    const pisos = PISOS.filter((p) => p.zona === zona), O = pisos[0].m.o;
    const pos = [], nrm = [], sdt = [];
    const pon = ([s, d], t) => { const m = pisos[t].m, [x, z] = mundo(m, s, d); pos.push(x - O[0], this._alto(m, s, d), z - O[1]); nrm.push(0, 1, 0); sdt.push(s, d, pisos[t].tipo); };
    const triangulos = (P) => THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), []).map((t) => t.map((i) => P[i]));
    pisos.forEach(({ P }, t) => {
      for (const T of triangulos(P)) { // cada triángulo del contorno, partido en celdas para que siga el relieve
        const S = T.map((p) => p[0]), D = T.map((p) => p[1]), signo = Math.sign(area(T));
        for (let i = Math.floor(Math.min(...S) / MALLA); i * MALLA < Math.max(...S); i++) for (let j = Math.floor(Math.min(...D) / MALLA); j * MALLA < Math.max(...D); j++) {
          const a = i * MALLA, b = j * MALLA, C = recorta([[a, b], [a + MALLA, b], [a + MALLA, b + MALLA], [a, b + MALLA]], T, signo);
          for (let k = 2; k < C.length; k++) { pon(C[0], t); pon(C[k - 1], t); pon(C[k], t); }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('sdt', new THREE.Float32BufferAttribute(sdt, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    m.position.set(O[0], 0, O[1]); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m);
  }
}
