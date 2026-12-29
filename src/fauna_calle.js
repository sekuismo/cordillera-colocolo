// Perros sueltos y palomas de la vereda (data/vereda_viva/, por zona; lee lo que carga objetos_calle.js). Cuántos hay se contó en
// fotos de calle; dónde queda cada uno es sorteo con semilla fija. Todos van en una sola llamada de dibujo con instancias, sin
// sonido. Solo andan por el tramo de vereda que el generador comprobó libre de muros, calzada y objetos.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { FAUNA } from './objetos_calle.js';

const ECHADO = 9, SENTADO = 10, CAMINANDO = 11, PALOMAS = 12;
const CELDA = 128, ALCANCE = 110, TOPE = 96, PASO = 0.7, TROTE = 2.2; // m, m, instancias, m/s

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color; attribute float aPose, aPata;
attribute vec4 iPos;   // x, y, z relativos a la malla, giro
attribute vec4 iDato;  // pose, fase del paso, amplitud, pelaje
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  vec3 p = position, n = normal;
  if (abs(aPose - iDato.x) > 0.5) p = vec3(0.0); // las otras poses se aplastan en un punto y no se ven
  if (aPata != 0.0) { // patas: giran desde el hombro, las diagonales juntas
    float a = sin(iDato.y + (abs(aPata) > 1.5 ? 3.1416 : 0.0)) * 0.5 * iDato.z, y = p.y - 0.36, z = p.z - sign(aPata) * 0.22;
    p.y = 0.36 + y * cos(a); p.z = sign(aPata) * 0.22 + z + y * sin(a) * -1.0;
  }
  float co = cos(iPos.w), si = sin(iPos.w);
  vec3 wp = vec3(p.x * co + p.z * si, p.y, -p.x * si + p.z * co) + iPos.xyz;
  vN = vec3(n.x * co + n.z * si, n.y, -n.x * si + n.z * co);
  vec3 c = color;
  if (iDato.x < 2.5) { // perro: negro, café, canela o blanco sucio
    int k = int(iDato.w);
    vec3 pelo = k == 0 ? vec3(0.018, 0.015, 0.013) : k == 1 ? vec3(0.10, 0.045, 0.018) : k == 2 ? vec3(0.34, 0.19, 0.07) : vec3(0.42, 0.38, 0.30);
    c = color.g > 0.5 ? pelo * color.r : color;
  }
  vCol = c;
  vec4 w = modelMatrix * vec4(wp, 1.0);
  vRel = w.xyz - cameraPosition; vXZ = w.xz;
  gl_Position = logDepth(projectionMatrix * viewMatrix * w);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- moldes: cabeza hacia −z ----------
// El pelaje se marca con verde = 1 y en rojo cuánto se aclara o se oscurece.
function geometria() {
  const P = [], N = [], C = [], POSE = [], PATA = [];
  let pose = 0, pata = 0;
  const tri = (a, b, c, col) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); POSE.push(pose); PATA.push(pata); }
  };
  // barra de sección rectangular de a hasta b (ancho en x, alto en la otra), con sus tapas
  const barra = (a, b, ax, ay, bx, by, col) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, e = [0, -d[2] / l, d[1] / l];
    const q = (p, w, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + i * w / 2, p[1] + j * e[1] * h / 2, p[2] + j * e[2] * h / 2]);
    const A = q(a, ax, ay), B = q(b, bx, by);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(A[i], A[j], B[j], col); tri(A[i], B[j], B[i], col); }
    for (const S of [A, B]) { tri(S[0], S[1], S[2], col); tri(S[0], S[2], S[3], col); }
  };
  const PELO = [1, 1, 0], OSCURO = [0.55, 1, 0], NEGRO = [0.008, 0.007, 0.007];
  const cabeza = (y, z) => {
    barra([0, y, z + 0.08], [0, y + 0.02, z - 0.08], 0.15, 0.15, 0.13, 0.12, PELO);
    barra([0, y - 0.01, z - 0.07], [0, y - 0.03, z - 0.19], 0.08, 0.07, 0.06, 0.05, OSCURO);
    barra([0, y - 0.02, z - 0.19], [0, y - 0.025, z - 0.21], 0.04, 0.035, 0.03, 0.025, NEGRO);
    for (const x of [-0.06, 0.06]) barra([x, y + 0.06, z + 0.02], [x * 1.3, y + 0.14, z + 0.03], 0.05, 0.035, 0.012, 0.01, OSCURO);
  };
  // 0: echado
  pose = 0;
  barra([0, 0.13, 0.27], [0, 0.15, -0.2], 0.25, 0.22, 0.24, 0.24, PELO);
  barra([0, 0.2, -0.17], [0, 0.33, -0.3], 0.13, 0.13, 0.11, 0.11, PELO);
  cabeza(0.37, -0.34);
  for (const x of [-0.08, 0.08]) { barra([x, 0.05, -0.16], [x, 0.035, -0.5], 0.065, 0.08, 0.06, 0.06, OSCURO); barra([x * 1.7, 0.08, 0.24], [x * 1.8, 0.04, -0.02], 0.08, 0.12, 0.06, 0.06, OSCURO); }
  barra([0, 0.07, 0.28], [0.14, 0.03, 0.46], 0.06, 0.06, 0.035, 0.035, PELO);
  // 1: sentado
  pose = 1;
  barra([0, 0.15, 0.16], [0, 0.4, -0.12], 0.24, 0.25, 0.23, 0.22, PELO);
  barra([0, 0.4, -0.12], [0, 0.55, -0.2], 0.13, 0.13, 0.11, 0.11, PELO);
  cabeza(0.6, -0.22);
  for (const x of [-0.08, 0.08]) { barra([x, 0.38, -0.14], [x, 0, -0.18], 0.07, 0.08, 0.05, 0.06, OSCURO); barra([x * 1.6, 0.18, 0.18], [x * 1.7, 0.03, -0.01], 0.09, 0.14, 0.06, 0.06, OSCURO); }
  barra([0, 0.08, 0.2], [0.12, 0.03, 0.42], 0.06, 0.06, 0.035, 0.035, PELO);
  // 2: caminando
  pose = 2;
  barra([0, 0.42, 0.27], [0, 0.44, -0.24], 0.21, 0.22, 0.23, 0.25, PELO);
  barra([0, 0.48, -0.22], [0, 0.6, -0.36], 0.13, 0.13, 0.11, 0.11, PELO);
  cabeza(0.62, -0.4);
  barra([0, 0.48, 0.26], [0, 0.62, 0.45], 0.055, 0.055, 0.03, 0.03, PELO);
  for (const [x, z, k] of [[-0.08, -0.22, -1], [0.08, -0.22, -2], [-0.08, 0.22, 2], [0.08, 0.22, 1]]) { pata = k; barra([x, 0.37, z], [x, 0, z], 0.07, 0.085, 0.05, 0.055, OSCURO); pata = 0; }
  // 3: una paloma
  pose = 3;
  const G = [0.13, 0.14, 0.17], GO = [0.045, 0.05, 0.07], CU = [0.04, 0.09, 0.09], R = [0.3, 0.07, 0.06];
  barra([0, 0.09, 0.09], [0, 0.12, -0.07], 0.07, 0.06, 0.1, 0.1, G);
  barra([0, 0.1, 0.08], [0, 0.085, 0.18], 0.06, 0.025, 0.05, 0.012, GO);
  barra([0, 0.14, -0.06], [0, 0.2, -0.09], 0.055, 0.055, 0.045, 0.045, CU);
  barra([0, 0.215, -0.07], [0, 0.205, -0.125], 0.048, 0.048, 0.02, 0.02, GO);
  for (const x of [-0.025, 0.025]) barra([x, 0.07, 0], [x, 0, -0.01], 0.012, 0.012, 0.012, 0.012, R);
  const geo = new THREE.InstancedBufferGeometry();
  for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aPose', POSE, 1], ['aPata', PATA, 1]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  return geo;
}

const azar = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };

export class FaunaCalle {
  constructor({ env, shadowTex, manifest, objetos }) {
    this.objetos = objetos; this.vivos = new Map(); this.lista = []; this.cx = this.cz = 1e9; this.cuando = 0;
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const geo = geometria(), at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(TOPE * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.pos = at('iPos'); this.dato = at('iDato'); geo.instanceCount = 0;
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.add(this.malla);
    this.stats = { perros: 0, grupos: 0 };
  }

  // los animales a la vista; cada uno recuerda dónde quedó mientras siga cerca
  _cerca(x, z) {
    const vivos = new Map(), lista = [];
    for (let i = Math.floor((x - ALCANCE) / CELDA); i <= Math.floor((x + ALCANCE) / CELDA); i++) for (let j = Math.floor((z - ALCANCE) / CELDA); j <= Math.floor((z + ALCANCE) / CELDA); j++) {
      const l = this.objetos.celdas.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) {
        const tipo = l[q + 2]; if (tipo < FAUNA) continue;
        const ox = l[q], oz = l[q + 1]; if (Math.hypot(ox - x, oz - z) > ALCANCE || (this.objetos.omite && this.objetos.omite(ox, oz))) continue;
        const k = ox * 1e6 + oz; let a = this.vivos.get(k);
        if (!a) {
          a = { tipo, x: ox, z: oz, giro: l[q + 3], p: l[q + 4], s: 0, dir: 1, susto: 0, y: this.objetos.suelo(ox, oz) };
          if (tipo === CAMINANDO) a.s = azar(ox, oz, 1) * (a.p / 10);
        }
        vivos.set(k, a); lista.push(a);
      }
    }
    this.vivos = vivos; this.lista = lista;
  }

  update(camera, player, dt) {
    const x = camera.position.x, z = camera.position.z, ahora = performance.now();
    if (Math.hypot(x - this.cx, z - this.cz) > 12 || ahora - this.cuando > 2000) {
      this.cx = x; this.cz = z; this.cuando = ahora; this._cerca(x, z);
      for (const a of this.lista) a.y = null; // el suelo cercano se talla después
    }
    if (!this.lista.length) { this.malla.visible = false; this.stats = { perros: 0, grupos: 0 }; return; }
    dt = Math.min(dt, 0.1);
    const P = this.pos.array, D = this.dato.array, t = ahora / 1000; let n = 0, perros = 0, grupos = 0;
    this.malla.position.set(this.cx, 0, this.cz); this.malla.updateMatrixWorld();
    const pon = (px, py, pz, giro, pose, fase, amp, pelo) => {
      if (n >= TOPE) return;
      P.set([px - this.cx, py, pz - this.cz, giro], n * 4); D.set([pose, fase, amp, pelo], n * 4); n++;
    };
    for (const a of this.lista) {
      const fx = -Math.sin(a.giro), fz = -Math.cos(a.giro);
      if (a.tipo === PALOMAS) {
        // se espantan: suben y se abren un poco; vuelven al alejarse
        const d = Math.hypot(player.x - a.x, player.z - a.z), alza = d < 3.5 && Math.abs(player.y - (a.y ?? player.y)) < 3;
        a.susto += ((alza ? 1 : 0) - a.susto) * (1 - Math.exp(-dt * (alza ? 4 : 0.8)));
        if (a.y === null) a.y = this.objetos.suelo(a.x, a.z);
        grupos++;
        for (let i = 0; i < a.p; i++) {
          const r = 0.15 + azar(a.x, a.z, i) * 0.55, g = azar(a.x, a.z, i + 20) * 6.2832, abre = 1 + a.susto * 0.35;
          const pica = a.susto < 0.05 && Math.sin(t * 2.2 + i * 2.4) > 0.6 ? 0.012 : 0;
          pon(a.x + Math.cos(g) * r * abre, a.y - pica + a.susto * (0.8 + azar(a.x, a.z, i + 40) * 1.4), a.z + Math.sin(g) * r * abre, azar(a.x, a.z, i + 60) * 6.2832 + Math.sin(t * 0.4 + i) * 0.6, 3, 0, 0, 0);
        }
        continue;
      }
      perros++;
      const L = a.p / 10, px = a.x + fx * a.s, pz = a.z + fz * a.s;
      const d = Math.hypot(player.x - px, player.z - pz), cerca = d < 2.5 && Math.abs(player.y - (a.y ?? player.y)) < 3;
      let v = 0;
      if (cerca && L > 0) { // se corre hacia la punta de su tramo que se aleja del jugador
        const lado = (player.x - px) * fx + (player.z - pz) * fz > 0 ? -1 : 1;
        if (lado > 0 ? a.s < L : a.s > 0) { v = TROTE; a.dir = lado; }
      } else if (a.tipo === CAMINANDO) {
        v = PASO;
        if (a.s >= L) a.dir = -1; else if (a.s <= 0) a.dir = 1;
      }
      if (v) a.s = Math.max(0, Math.min(L, a.s + a.dir * v * dt));
      const X = a.x + fx * a.s, Z = a.z + fz * a.s;
      if (v || a.y === null) a.y = this.objetos.suelo(X, Z);
      // el que se tuvo que parar queda de pie donde llegó
      const quieto = !v && a.tipo !== CAMINANDO && a.s === 0;
      const pose = quieto ? (a.tipo === ECHADO ? 0 : 1) : 2;
      const giro = quieto ? a.giro + (azar(a.x, a.z, 3) - 0.5) * 0.8 : a.giro + (a.dir < 0 ? Math.PI : 0);
      pon(X, a.y, Z, giro, pose, t * (v > 1 ? 14 : 6.5), v ? (v > 1 ? 1.3 : 1) : 0, Math.floor(azar(a.x, a.z, 2) * 4));
    }
    this.malla.geometry.instanceCount = n; this.malla.visible = n > 0;
    for (const at of [this.pos, this.dato]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; }
    this.stats = { perros, grupos };
  }
}
