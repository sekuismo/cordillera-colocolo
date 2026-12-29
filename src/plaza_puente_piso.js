// Pavimentos de Puente Alto, Ñuñoa y Plaza Baquedano, adaptados de plaza_cultura.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

// Marco de cada piso: o es el origen y u la dirección de s; d va hacia adentro del edificio (igual que en cuadra.js).
const ESTACION = { o: [20780, 62038], u: [0.98438, 0.17606] };
const local = (m, x, z) => { const a = x - m.o[0], b = z - m.o[1]; return [a * m.u[0] + b * m.u[1], a * m.u[1] - b * m.u[0]]; };
const mundo = (m, s, d) => [m.o[0] + s * m.u[0] + d * m.u[1], m.o[1] + s * m.u[1] - d * m.u[0]];
const NUNOA = { o: [19102.5, 44837.6], u: [1, 0] };
// Plaza Baquedano: origen en el centro del óvalo; +s hacia el oriente por su eje mayor y +d hacia el norte.
const BAQUEDANO = { o: [15335, 42916.2], u: [0.998342, 0.05756] }, TURRI_PISO = { ...BAQUEDANO };
const PLAZA_BAQ = [
  [-65.0, 41.3], [-22.7, 45.5], [12.3, 46.5], [47.4, 47.2], [78.0, 53.6], [97.6, 61.4], [123.8, 76.0],
  [151.3, 34.4], [141.9, 29.4], [97.4, 2.7], [93.8, 0.1], [61.9, -14.6], [31.1, -23.2], [-1.9, -25.8],
  [-33.8, -23.6], [-50.3, -22.2], [-54.1, -14.4], [-57.8, -1.6], [-60.6, 15.6], [-64.5, 33.0],
];
const VEREDA_TURRI = [
  [-41.2, -49.4], [-28.9, -49.1], [-6.6, -49.9], [21.3, -48.1], [41.9, -45.1], [53.7, -41.7], [70.8, -36.6],
  [72.3, -37.4], [87.9, -62.6], [96.4, -78.4], [100.2, -86.1], [87.3, -89.4], [48.8, -99.2], [11.3, -108.8],
  [-18.9, -114.6], [-25.4, -108.8], [-26.9, -102.3], [-29.2, -94.6], [-30.6, -89.2], [-31.2, -82.4],
  [-34.3, -72.9], [-37.2, -63.3], [-40.2, -53.8],
];
const distOval = (s, d) => {
  const qx = s / 42.5, qy = d / 23.0, r = Math.hypot(qx, qy) || 1e-4;
  return ((r - 1) * r) / Math.hypot(qx / 42.5, qy / 23.0);
};
const elevOval = (s, d) => {
  const e = distOval(s, d);
  if (e > 5.0) { const w = Math.min(1, (e - 5.0) / 8.0); return 0.085 * w * w * (3 - 2 * w); }
  if (e >= 0.14) return 0;
  const u = Math.min(1, Math.max(0, (0.14 - e) / 0.36));
  return 0.13 * u * u * (3 - 2 * u);
};
// Distintos paños dejan césped lateral y mantienen las calzadas libres.
const rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
const PISOS = [
  { P: rect(0, 71, 6, -58), m: ESTACION, zona: 0, tipo: 0 },
  { P: PLAZA_BAQ, m: BAQUEDANO, zona: 2, tipo: 4 },
  { P: VEREDA_TURRI, m: TURRI_PISO, zona: 2, tipo: 5 },
];
const CENTROS = [[20812, 62064], [19120, 44960], [15350, 42945]];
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
attribute vec3 sdt; // s, d y qué piso: 0 Puente Alto, 1..3 Ñuñoa, 4 Plaza Baquedano, 5 vereda Turri
varying vec3 vRel, vN, vSdt;
varying vec2 vXZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vSdt = sdt;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Profundidad más cerca: va por vértice y, junto a la cámara, el relieve o la franja genérica de abajo le ganaban.
  float bias = sdt.z < 0.5 ? 0.55 : (sdt.z > 3.5 ? 0.80 : 0.94);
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
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a; return length(p - a - e * clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0)); }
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
  else if (vSdt.z < 3.5) alb = vec3(0.27, 0.22, 0.16);
  else if (vSdt.z < 4.5) {
    // Plaza Baquedano: explanada gris, prados de enlace a Balmaceda y óvalo central con su borde, pasto parejo, senderos y piso del plinto.
    float px = clamp(length(fwidth(p)), 0.004, 0.35);
    vec2 bq = p / 0.60;
    float j60 = junta(bq, vec2(0.025)) * (1.0 - smoothstep(0.22, 0.65, max(fwidth(bq.x), fwidth(bq.y))));
    float faja = max(1.0 - smoothstep(0.16, 0.16 + px, abs(mod(p.x + 3.6, 7.2) - 3.6)), 1.0 - smoothstep(0.16, 0.16 + px, abs(mod(p.y + 3.6, 7.2) - 3.6)));
    vec3 baldosa = mix(vec3(0.148, 0.150, 0.153), vec3(0.104, 0.106, 0.110), 0.65 * faja) * (1.0 - 0.18 * j60);
    vec3 pasto = mix(vec3(0.050, 0.090, 0.027), vec3(0.069, 0.114, 0.036), ruido(vXZ * 0.45)) * (0.96 + 0.08 * ruido(vXZ * 3.2));

    // Prados laterales hacia Parque Balmaceda (oriente) y borde poniente, cruzados por el paseo peatonal diagonal.
    float paseoE = abs(p.y - (21.5 + 0.36 * (p.x - 56.0))) - 2.4;
    float dPradoE = max(58.0 - p.x, -paseoE);
    float dPradoO = max(p.x + 50.0, abs(p.y - 4.0) - 16.5);
    float dPradoExt = min(dPradoE, dPradoO);
    alb = mix(baldosa, vec3(0.24, 0.24, 0.23), 1.0 - smoothstep(0.0, 0.20 + px, abs(dPradoExt)));
    alb = mix(alb, pasto, 1.0 - smoothstep(-0.18 - px, -0.18, dPradoExt));

    // Óvalo principal (42,5 x 23,0 m, época foto 05) con borde de piedra, pasto parejo hacia el oriente, senderos de acceso y piso del plinto.
    vec2 qOv = vec2(p.x / 42.5, p.y / 23.0);
    float rOv = max(length(qOv), 1e-4);
    float dOv = ((rOv - 1.0) * rOv) / length(vec2(qOv.x / 42.5, qOv.y / 23.0));

    vec2 rPl = p - vec2(13.26, -3.29);
    vec2 qAp = vec2(rPl.x / 11.4, rPl.y / 7.9);
    float rAp = max(length(qAp), 1e-4);
    float dAp = ((rAp - 1.0) * rAp) / length(vec2(qAp.x / 11.4, qAp.y / 7.9));
    float dNS = seg(p, vec2(14.2, -22.2), vec2(17.2, 21.8)) - 1.85;
    float dNO = seg(p, vec2(-25.2, 19.0), vec2(5.2, -2.2)) - 1.75;
    float dSO = seg(p, vec2(-25.2, -19.0), vec2(5.2, -4.4)) - 1.75;
    float dO = seg(p, vec2(-43.0, -1.2), vec2(5.2, -3.3)) - 1.85;
    float dSend = min(min(dAp, dNS), min(min(dNO, dSO), dO));

    // Interior del óvalo: pasto parejo + solerilla gris + maicillo en senderos y losa clara alrededor del plinto.
    vec3 maicillo = vec3(0.245, 0.202, 0.142) * (0.96 + 0.08 * ruido(vXZ * 4.5));
    vec3 losaPlinto = vec3(0.255, 0.250, 0.236) * (1.0 - 0.16 * j60);
    vec3 pisoSend = mix(maicillo, losaPlinto, 1.0 - smoothstep(-2.4, -1.1, dAp));
    vec3 intOval = pasto;
    intOval = mix(intOval, vec3(0.21, 0.21, 0.205), 1.0 - smoothstep(-0.24 - px, -0.24, dSend));
    intOval = mix(intOval, pisoSend, 1.0 - smoothstep(-0.02 - px, -0.02, dSend));

    // Borde del óvalo: contrahuella oscura exterior + coronación ancha de piedra clara (62 cm) con juntas radiales.
    float ang = atan(p.y, p.x) * 34.0;
    float jCurb = (1.0 - smoothstep(0.04, 0.09, abs(fract(ang) - 0.5))) * (1.0 - smoothstep(18.0, 58.0, dist));
    vec3 piedraBorde = vec3(0.39, 0.385, 0.365) * (1.0 - 0.20 * jCurb);
    vec3 caraExt = vec3(0.055, 0.057, 0.060);

    alb = mix(alb, caraExt, 1.0 - smoothstep(0.09, 0.14 + px, dOv));
    alb = mix(alb, piedraBorde, 1.0 - smoothstep(-0.06 - px, -0.06, dOv));
    alb = mix(alb, intOval, 1.0 - smoothstep(-0.68 - px, -0.68, dOv));
  } else {
    // Vereda pavimentada continua delante de los Edificios Turri: baldosas grises con juntas suaves y fajas cada 6 m.
    float px = clamp(length(fwidth(p)), 0.004, 0.35);
    vec2 vq = p / 0.50;
    float j50 = junta(vq, vec2(0.028)) * (1.0 - smoothstep(0.22, 0.65, max(fwidth(vq.x), fwidth(vq.y))));
    float fajaV = max(1.0 - smoothstep(0.14, 0.14 + px, abs(mod(p.x, 6.0) - 3.0)), 1.0 - smoothstep(0.14, 0.14 + px, abs(mod(p.y, 6.0) - 3.0)));
    alb = mix(vec3(0.165, 0.162, 0.155), vec3(0.118, 0.117, 0.113), 0.55 * fajaV) * (1.0 - 0.18 * j50);
  }
  alb *= 1.0 + 0.05 * mancha + 0.035 * grano;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel); vec3 N = normalize(vN);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y));
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, dist), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class PlazaPuentePiso {
  // sigue: el otro piso construido (Plaza de la Cultura / San José de Maipo); props.js pregunta a uno solo y este le pasa lo que no es suyo.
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
    if (this._piso(x, z)) return true;
    // Plaza Baquedano y franjas de parque vecinas (Forestal, Balmaceda, Bustamante y bandejón Alameda): sin arbustos ni piedras de potrero.
    if (x > 15100 && x < 15690 && z > 42730 && z < 43050) {
      const [sb, db] = local(BAQUEDANO, x, z);
      if ((sb > -240 && sb < 350 && db > -30 && db < 135) || (sb > -185 && sb < -40 && db > -85 && db < -30) || (sb > 75 && sb < 195 && db > -130 && db < -5)) return true;
    }
    return this.sigue.pisado(x, z);
  }
  // El relieve tiene arrugas más finas que una celda y asomaban por el adoquín: cada nudo toma lo más alto que haya a 1,5 m.
  _nudo(m, i, j) { // sin funciones ni arreglos de paso: se pide miles de veces al armar el piso
    const Y = (m.Y ||= new Map()), k = (i + 500) * 2048 + j + 500; let y = Y.get(k);
    if (y !== undefined) return y;
    let t = -Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const p = i * 2 + a, q = j * 2 + b, c = -((p + 1000) * 4096 + q + 1000); let h = Y.get(c);
      if (h === undefined) { const s = (p * PASO) / 2, d = (q * PASO) / 2; Y.set(c, (h = this.hf.height(m.o[0] + s * m.u[0] + d * m.u[1], m.o[1] + s * m.u[1] - d * m.u[0], true))); }
      t = Math.max(t, h);
    }
    Y.set(k, (y = t + (m === TURRI_PISO ? 0.155 : ALTO))); return y;
  }
  _alto(m, s, d) {
    const a = s / PASO, b = d / PASO, i = Math.floor(a + 1e-6), j = Math.floor(b + 1e-6), u = a - i, v = b - j;
    const h = (this._nudo(m, i, j) * (1 - u) + this._nudo(m, i + 1, j) * u) * (1 - v) + (this._nudo(m, i, j + 1) * (1 - u) + this._nudo(m, i + 1, j + 1) * u) * v;
    return m === BAQUEDANO ? h + elevOval(s, d) : h;
  }
  cota(x, z) { const q = this._piso(x, z); return q ? this._alto(q.m, ...local(q.m, x, z)) : -Infinity; }
  update(px, pz) {
    if (this.obra) { // el piso se arma de a poco: de una vez eran más de 300 ms con el juego pegado
      const t0 = performance.now(), tope = Math.hypot(px - this.donde[0], pz - this.donde[1]) < 400 ? 14 : 3; while (performance.now() - t0 < tope) { const p = this.obra.next(); if (p.done) this.obra = null; if (p.done || p.value) break; }
      return;
    }
    const zona = CENTROS.findIndex(([x, z], i) => !this.built.has(i) && Math.hypot(px - x, pz - z) <= 1500);
    if (zona < 0) return;
    this.built.add(zona); this.donde = CENTROS[zona]; this.obra = this._arma(zona);
  }
  *_arma(zona) {
    const pisos = PISOS.filter((p) => p.zona === zona); if (!pisos.length) return; // el piso de Plaza Ñuñoa vive en plaza_nunoa.js
    const O = pisos[0].m.o, celda = zona === 2 ? 0.6 : MALLA;
    const pos = [], nrm = [], sdt = [];
    const pon = ([s, d], t) => {
      const m = pisos[t].m, [x, z] = mundo(m, s, d), y = this._alto(m, s, d);
      pos.push(x - O[0], y, z - O[1]);
      if (m === BAQUEDANO && Math.abs(distOval(s, d) + 0.08) < 0.35) {
        const ds = elevOval(s - 0.16, d) - elevOval(s + 0.16, d), dd = elevOval(s, d - 0.16) - elevOval(s, d + 0.16);
        const nx = ds * m.u[0] + dd * m.u[1], nz = ds * m.u[1] - dd * m.u[0], ny = 0.22, l = Math.hypot(nx, ny, nz) || 1;
        nrm.push(nx / l, ny / l, nz / l);
      } else nrm.push(0, 1, 0);
      sdt.push(s, d, pisos[t].tipo);
    };
    const triangulos = (P) => THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), []).map((t) => t.map((i) => P[i]));
    for (const [t, { P }] of pisos.entries()) {
      for (const T of triangulos(P)) { // cada triángulo del contorno, partido en celdas para que siga el relieve
        const S = T.map((p) => p[0]), D = T.map((p) => p[1]), signo = Math.sign(area(T));
        for (let i = Math.floor(Math.min(...S) / celda); i * celda < Math.max(...S); i++) for (let j = Math.floor(Math.min(...D) / celda), c = 0; j * celda < Math.max(...D); j++) {
          if (++c % 16 === 0) yield;
          const a = i * celda, b = j * celda, C = recorta([[a, b], [a + celda, b], [a + celda, b + celda], [a, b + celda]], T, signo);
          for (let k = 2; k < C.length; k++) { pon(C[0], t); pon(C[k - 1], t); pon(C[k], t); }
        }
      }
    }
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('sdt', new THREE.Float32BufferAttribute(sdt, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    m.position.set(O[0], 0, O[1]); m.updateMatrixWorld(); m.matrixAutoUpdate = false;
    if (this.prepara) { let listo = false; this.prepara(m).catch(() => {}).then(() => { listo = true; }); while (!listo) yield true; } // su sombreador se compila aparte, sin frenar el juego
    this.group.add(m);
  }
}
