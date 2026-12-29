// Cuadras modeladas en Blender (GLB) puestas en su lugar: reemplazan las casas genéricas de esa cuadra y usan la misma
// luz, niebla, sombra del relieve, nieve y noche que el resto del juego. Los datos de cada una salen de su ficha y viven en cuadras/ID.js; cuadras_datos.js es el índice.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { CUADRAS } from './cuadras_datos.js';
import { comunes, armaMalla, lejosMalla, sueltaMalla } from './cuadra_malla.js';

const SUELTA = 2200; // m: pasada esta distancia se libera
const CERCA = 1500; // m: recién a esta distancia se baja y se dibuja (una casa mide ahí 2 o 3 px)

const VERT = /* glsl */ `
${COMMON_VERT}
varying vec3 vRel, vN, vCol, vP;
varying vec2 vU, vXZ;
varying float vW;
void main() {
  vec4 p = vec4(position, 1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p; vRel = w.xyz - cameraPosition; vP = p.xyz; vXZ = w.xz; vN = mat3(modelMatrix) * n; vCol = color.rgb;
  #ifdef CON_UV
    vU = uv;
  #endif
  gl_Position = logDepth(projectionMatrix * viewMatrix * w); vW = 1.0 + gl_Position.w; gl_Position.z = 0.0;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uMapa, uRelieve; uniform float uNight, uRug, uLogF; uniform vec3 uEmite, uFarol[N_FAROL];
varying vec3 vRel, vN, vCol, vP;
varying vec2 vU, vXZ;
varying float vW;
void main() {
  gl_FragDepth = log2(vW) * uLogF * 0.5; // por píxel: con la profundidad por vértice, un letrero largo pelea con su muro
  float dist = length(vRel), shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel); vec3 V = vRel / dist, N = normalize(vN), col = vCol;
  if (!gl_FrontFacing) N = -N;
  #ifdef CON_MAPA
    vec4 t = texture2D(uMapa, vU);
    #ifdef RECORTE
      if (t.a < 0.5) discard;
    #endif
    col *= t.rgb;
  #endif
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.80) * 0.80; // la ficha trae el color de la foto; el revelado del juego sube saturación y contraste
  vec3 G = N;
  #ifdef CON_RELIEVE // mapa de normales estándar; la base tangente sale de las derivadas
    if (dist < 60.0) {
      vec3 a = dFdx(vRel), b = dFdy(vRel); vec2 p = dFdx(vU), q = dFdy(vU); vec3 A = cross(b, N), B = cross(N, a), T = A * p.x + B * q.x, S = A * p.y + B * q.y;
      vec3 m = texture2D(uRelieve, vU).xyz * 2.0 - 1.0; float k = inversesqrt(max(max(dot(T, T), dot(S, S)), 1e-12));
      N = normalize(mix(normalize(T * k * m.x + S * k * m.y + N * m.z), N, smoothstep(25.0, 60.0, dist)));
    }
  #endif
  float sn = smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + cameraPosition.y) * smoothstep(0.1, 0.7, G.y);
  col = mix(col, vec3(0.64, 0.68, 0.74), sn * 0.88);
  // La misma luz de las casas del juego (props.js): sol, cielo y rebote del suelo.
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb + vec3(0.30, 0.28, 0.24) * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * shade);
  if (uRug < 0.6) { // vidrio y zinc: algo de cielo reflejado
    vec3 r = reflect(V, N); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
    c += skyColor(vec3(r.x, abs(r.y), r.z)) * fr * (1.0 - uRug) * 0.7 * shade * (1.0 - uNight);
  }
  if (uNight > 0.01) { // de noche alumbran los faroles de la cuadra
    vec3 f = vec3(0.0);
    for (int i = 0; i < N_FAROL; i++) { vec3 l = uFarol[i] - vP; float d2 = dot(l, l); if (d2 < 180.0) f += max(dot(mat3(LADO) * N, l / sqrt(d2)), 0.0) / (1.0 + d2 * 0.35) * (1.0 - d2 / 180.0) * vec3(1.0, 0.66, 0.34); }
    c += (col * f * 0.55 + uEmite * vCol * 0.9) * uNight;
  }
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PASO = 0.25; // m, celda de la grilla de techos
export class Cuadras {
  constructor({ hf, env, shadowTex, manifest, aniso = 4, liviana = false }) {
    this.hf = hf; this.liviana = liviana; this.aniso = aniso; this.group = new THREE.Group(); this.noche = { value: 0 };
    this.u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uNight: this.noche };
    this._p = [0, 0]; this._q = { x: 0, z: 0 }; this._g = { x: 0, z: 0, nx: 0, nz: 0 }; // respuestas de choca y vuela, siempre las mismas
    this.L = CUADRAS.map((c) => { const [cx, cz] = this.punto(c, c.largo / 2, 0); return this._planta({ ...c, cx, cz, estado: 0 }); });
    this.explanadas = this.L.filter((c) => c.explanada);
  }
  // s: metros por la calle, de izquierda a derecha para quien mira la cuadra; d: metros del eje de la calle hacia las casas.
  punto(c, s, d) { const [a, b] = c.u; return [c.o[0] + a * s + b * d, c.o[1] + b * s - a * d]; }
  local(c, x, z) { const a = c.u[0], b = c.u[1], dx = x - c.o[0], dz = z - c.o[1]; return [dx * a + dz * b, dx * b - dz * a]; }
  explanada(x, z) { return this.explanadas.some((c) => { if (Math.abs(x - c.cx) > 160 || Math.abs(z - c.cz) > 160) return false; const [s, d] = this.local(c, x, z), [a, b, p, q] = c.explanada; return s > a - 1 && s < b + 1 && d > p - 1 && d < q + 1; }); }
  hueco(c, s) { const H = c.huecos; if (H) for (let i = 0; i < H.length; i++) if (s > H[i][0] && s < H[i][1]) return true; return false; } // tramo que la cuadra deja como estaba (una iglesia, un pasaje)
  // Saca de los datos de la zona las casas y los árboles que caen donde va la cuadra.
  *filtra(d, formas = []) { // generador (zones.porPartes): cede después de cada cuadra
    let bld = d.bld, trees = d.trees; const saca = (A, n, f, x0, x1, z0, z1) => {
      let q = 0; for (; q < A.length; q += n) { const x = A[q], z = A[q + 1]; if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && f(x, z)) break; }
      if (q >= A.length) return A;
      const o = new Float32Array(A.length); o.set(A.subarray(0, q)); let m = q;
      for (let k = q + n; k < A.length; k += n) { const x = A[k], z = A[k + 1]; if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && f(x, z)) continue; for (let i = 0; i < n; i++) o[m++] = A[k + i]; }
      return o.slice(0, m);
    };
    // Los árboles de la ficha de una cuadra, sumados de una vez: sumar de a uno copiaba los cientos de miles de la zona por cada árbol.
    const planta = (c) => {
      const mas = [];
      for (const [s, e, h, f] of c.arboles || []) { const [x, z] = this.punto(c, s, c.fachada + e), k = formas.findIndex((q) => q.id === f) + 1; if (x >= d.x0 && x < d.x0 + 4096 && z >= d.z0 && z < d.z0 + 4096) mas.push(x, z, h, k ? -k : 2); }
      if (!mas.length) return;
      const o = new Float32Array(trees.length + mas.length); o.set(trees); o.set(mas, trees.length); trees = o;
    };
    for (const c of this.L) {
      if (c.cx < d.x0 - 200 || c.cx > d.x0 + 4296 || c.cz < d.z0 - 200 || c.cz > d.z0 + 4296) continue;
      // Caja del mundo (con 1 m de holgura) fuera de la cual esta cuadra no saca nada: las zonas traen decenas de miles de casas y árboles.
      const R = c.libre ? [...c.cuerpos.map((q) => this._mundo(c, q[0] - 1, q[1] + 1, q[2] - 1, q[3] + 1)), ...(c.quita || []).map(([a, b]) => [a - 3, a + 3, b - 3, b + 3])] : [this._mundo(c, -1.5, c.largo + 1.5, 2, Math.max(c.despeja, c.hasta + 0.5))];
      const x0 = Math.min(...R.map((r) => r[0])) - 1, x1 = Math.max(...R.map((r) => r[1])) + 1, z0 = Math.min(...R.map((r) => r[2])) - 1, z1 = Math.max(...R.map((r) => r[3])) + 1;
      if (c.libre) { // edificios exentos: solo sale lo que cae dentro de cada uno, y quedan los árboles del jardín salvo los marcados en `quita`
        const en = (x, z, m) => { const [s, e] = this.local(c, x, z); return c.cuerpos.some((q) => s > q[0] - m && s < q[1] + m && e > q[2] - m && e < q[3] + m); };
        const quita = (x, z) => (c.quita || []).some(([a, b]) => Math.hypot(x - a, z - b) < 3);
        bld = saca(bld, 6, (x, z) => en(x, z, 1) || quita(x, z), x0, x1, z0, z1); trees = saca(trees, 4, (x, z) => en(x, z, 0.8) || quita(x, z), x0, x1, z0, z1);
        planta(c);
        yield;
        continue;
      }
      const en = (x, z, a, b, m) => { const [s, e] = this.local(c, x, z); return s > -m && s < c.largo + m && e > a && e < b && !this.hueco(c, s); };
      bld = saca(bld, 6, (x, z) => en(x, z, 2, c.despeja, 1), x0, x1, z0, z1); trees = saca(trees, 4, (x, z) => en(x, z, 3, c.hasta + 0.5, 1.5), x0, x1, z0, z1);
      planta(c); // los de la ficha
      yield;
    }
    return { ...d, bld, trees };
  }
  // El skyline (city.js) dibuja aparte los edificios altos: salen solo los que la cuadra declara en `torres`.
  sinTorres(skyline) { const T = this.L.flatMap((c) => c.torres || []); return (skyline || []).filter(([x, z]) => !T.some(([a, b]) => Math.hypot(x - a, z - b) < 3)); }
  // tapa, deFoto y plantado se preguntan millones de veces al armar una zona: en vez de recorrer todas las cuadras, cada una se
  // anota una vez en las celdas de 128 m que puede alcanzar (con 1 m de holgura). `caja`: [x0, x1, z0, z1] del mundo, con su dato.
  _rejilla(cajas) {
    const g = new Map();
    for (const [x0, x1, z0, z1, q] of cajas) for (let i = Math.floor((x0 - 1) / 128); i <= Math.floor((x1 + 1) / 128); i++) for (let j = Math.floor((z0 - 1) / 128); j <= Math.floor((z1 + 1) / 128); j++) { const k = i * 65536 + j, l = g.get(k); if (l) l.push(q); else g.set(k, [q]); }
    return g;
  }
  _mundo(c, s0, s1, d0, d1) { // caja del mundo que envuelve el rectángulo [s0, s1] × [d0, d1] de la cuadra (inversa de local)
    const [a, b] = c.u, n = a * a + b * b, xs = [], zs = [];
    for (const s of [s0, s1]) for (const d of [d0, d1]) { xs.push(c.o[0] + (a * s + b * d) / n); zs.push(c.o[1] + (b * s - a * d) / n); }
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), c];
  }
  plantado(x, z) { // árbol puesto por la ficha
    const g = (this._gArbol ||= this._rejilla(this.L.flatMap((c) => (c.arboles || []).map(([s, e]) => { const [a, b] = this.punto(c, s, c.fachada + e); return [a - 0.3, a + 0.3, b - 0.3, b + 0.3, [a, b]]; }))));
    const l = g.get(Math.floor(x / 128) * 65536 + Math.floor(z / 128)); if (!l) return false;
    for (let i = 0; i < l.length; i++) if (Math.abs(l[i][0] - x) + Math.abs(l[i][1] - z) < 0.3) return true;
    return false;
  }
  deFoto(x, z) { // ahí no van hileras genéricas: la cuadra trae los suyos
    const g = (this._gFoto ||= this._rejilla(this.L.filter((c) => c.foto || c.sin_hileras).map((c) => this._mundo(c, -2, c.largo + 2, c.calzada - 0.5, c.hasta))));
    const l = g.get(Math.floor(x / 128) * 65536 + Math.floor(z / 128)); if (!l) return false;
    for (let i = 0; i < l.length; i++) { const c = l[i], a = c.u[0], b = c.u[1], dx = x - c.o[0], dz = z - c.o[1], s = dx * a + dz * b, d = dx * b - dz * a; if (s > -2 && s < c.largo + 2 && d > c.calzada - 0.5 && d < c.hasta) return true; }
    return false;
  }
  tapa(x, z, continuas = false) { // carteles genéricos que sobran
    const g = (this._gTapa ||= this._rejilla(this.L.flatMap((c) => (c.libre ? c.cuerpos.map((q) => this._mundo(c, q[0] - 2, q[1] + 2, q[2] - 5, q[3] + 2)) : [this._mundo(c, -2, c.largo + 2, 1, 40)]))));
    const l = g.get(Math.floor(x / 128) * 65536 + Math.floor(z / 128)); if (!l) return false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i]; if (continuas && c.libre) continue;
      const a = c.u[0], b = c.u[1], dx = x - c.o[0], dz = z - c.o[1], s = dx * a + dz * b, d = dx * b - dz * a;
      if (c.libre) { for (let k = 0; k < c.cuerpos.length; k++) { const q = c.cuerpos[k]; if (s > q[0] - 2 && s < q[1] + 2 && d > q[2] - 5 && d < q[3] + 2) return true; } } else if (s > -2 && s < c.largo + 2 && d > 1 && d < 40 && !this.hueco(c, s)) return true;
    }
    return false;
  }
  // --- Muros y techos. La cota de los techos sale de la malla ya cargada (aguas, parapetos, distintos altos), en una grilla de 25 cm por cuadra;
  // los muros son los cuerpos de la ficha y llegan hasta esa cota. Nada de esto crea objetos por cuadro.
  // _planta deja los cuerpos en una sola forma, [s0, s1, d0, d1, alto]: así vienen en las cuadras `libre` (edificios exentos); en las demás, [s0, s1, fondo, alto, retiro].
  _planta(c) {
    c.pisos ||= []; c.postes ||= [];
    const B = c.B = c.libre ? c.cuerpos : c.cuerpos.map(([a, b, f, h, e]) => [a, b, c.fachada + e - 0.1, c.fachada + e + f, h]), m = c.largo / 2;
    c.s0 = Math.min(...B.map((b) => b[0])); c.s1 = Math.max(...B.map((b) => b[1])); c.d0 = Math.min(...B.map((b) => b[2])); c.d1 = Math.max(...B.map((b) => b[3]));
    c.R = Math.hypot(Math.max(Math.abs(c.s0 - m), Math.abs(c.s1 - m)), Math.max(Math.abs(c.d0), Math.abs(c.d1))) + 4; return c;
  }
  _techa(c) {
    const s0 = c.s0 - 1.5, d0 = c.d0 - 1.1, ns = Math.ceil((c.s1 + 1.5 - s0) / PASO), nd = Math.ceil((c.d1 + 1.1 - d0) / PASO), T = new Float32Array(ns * nd).fill(-1e9), H = PASO / 2, v = new THREE.Vector3(), S = [0, 0, 0], D = [0, 0, 0], Y = [0, 0, 0];
    const tope = Math.max(...c.B.map((b) => b[4])) + 5; c.g.updateMatrixWorld(true);
    c.g.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(o.matrixWorld); const x = v.x - c.o[0], z = v.z - c.o[1]; S[k] = x * c.u[0] + z * c.u[1]; D[k] = x * c.u[1] - z * c.u[0]; Y[k] = v.y; }
        const A = (S[1] - S[0]) * (D[2] - D[0]) - (S[2] - S[0]) * (D[1] - D[0]), ps = (S[1] - S[0]) * (Y[2] - Y[0]) - (S[2] - S[0]) * (Y[1] - Y[0]), pd = (D[1] - D[0]) * (Y[2] - Y[0]) - (D[2] - D[0]) * (Y[1] - Y[0]);
        if (Math.abs(A) < 1e-4 || A * A < 0.12 * (ps * ps + pd * pd)) continue; // muros y caras casi verticales
        const alto = Math.max(Y[0], Y[1], Y[2]) - this._base(c, S[0]); if (alto < 1.6 || alto > tope) continue;
        const i1 = Math.floor((Math.max(S[0], S[1], S[2]) - s0) / H), j1 = Math.floor((Math.max(D[0], D[1], D[2]) - d0) / H); // dos muestras por lado de celda: un parapeto es más angosto que una celda
        for (let i = Math.max(0, Math.floor((Math.min(S[0], S[1], S[2]) - s0) / H)); i <= i1 && i < ns * 2; i++) for (let j = Math.max(0, Math.floor((Math.min(D[0], D[1], D[2]) - d0) / H)); j <= j1 && j < nd * 2; j++) {
          const s = s0 + (i + 0.5) * H - S[0], d = d0 + (j + 0.5) * H - D[0], a = (s * (D[2] - D[0]) - (S[2] - S[0]) * d) / A, b = ((S[1] - S[0]) * d - s * (D[1] - D[0])) / A;
          if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue; const y = Y[0] + a * (Y[1] - Y[0]) + b * (Y[2] - Y[0]), q = (i >> 1) * nd + (j >> 1); if (y > T[q]) T[q] = y;
        }
      }
    });
    c.nd = nd; c.ns = ns; c.T = T;
  }
  _cuerpo(c, s, d, r) { const B = c.B; for (let i = 0; i < B.length; i++) { const b = B[i]; if (s > b[0] - r && s < b[1] + r && d > b[2] - r && d < b[3] + r) return i; } return -1; }
  _cota(c, s, d) { // techo en (s, d), o −1e9; entre celdas parejas se interpola para que las aguas no queden en escalones
    const x = (s - c.s0 + 1.5) / PASO - 0.5, z = (d - c.d0 + 1.1) / PASO - 0.5, i = Math.floor(x), j = Math.floor(z), n = Math.round(x) * c.nd + Math.round(z); if (x < 0 || z < 0 || i >= c.ns - 1 || j >= c.nd - 1) return -1e9;
    const T = c.T, k = i * c.nd + j, a = T[k], b = T[k + 1], e = T[k + c.nd], f = T[k + c.nd + 1], u = x - i, w = z - j;
    return Math.max(a, b, e, f) - Math.min(a, b, e, f) < 0.45 ? (a * (1 - w) + b * w) * (1 - u) + (e * (1 - w) + f * w) * u : T[n];
  }
  _tope(c, i, s, d) { // hasta dónde sube el cuerpo i en el punto suyo más cercano a (s, d)
    const b = c.B[i], f = b[3] - b[2], m = Math.min(0.3, f / 2), S = Math.max(b[0] + m, Math.min(b[1] - m, s)), h = this._cota(c, S, Math.max(b[2] + m, Math.min(b[3] - m, d)));
    if (h > -1e8 && f > 2.1) return h; return Math.max(h, this._base(c, S) + b[4] - (c.libre ? 0 : f > 2.1 ? 1 : 0.3)); // sin techo encima, o en una reja de barrotes: el alto de la ficha, que trae ese margen
  }
  // Las cuadras al alcance de un punto, guardadas por cuadrado de 32 m: la gente pregunta por puntos repartidos, y con una sola
  // lista guardada se rehacía en cada paso. Con cientos instaladas, choques y piso cuestan lo mismo que con dos.
  cerca(x, z) {
    const i = Math.floor(x / 32), j = Math.floor(z / 32), k = i * 65536 + j, M = (this._c ||= new Map()); let v = M.get(k);
    if (v === undefined) { const px = (i + 0.5) * 32, pz = (j + 0.5) * 32; if (M.size > 512) M.clear(); M.set(k, (v = this.L.filter((c) => Math.hypot(px - c.cx, pz - c.cz) < c.R + 60))); }
    return v;
  }
  _toca(x, z, y, r) { // ¿hay muro a menos de r, a la altura y?
    const L = this.cerca(x, z); for (let n = 0; n < L.length; n++) {
      const c = L[n]; if (!c.T) continue; const dx = x - c.o[0], dz = z - c.o[1], s = dx * c.u[0] + dz * c.u[1], d = dx * c.u[1] - dz * c.u[0]; if (s < c.s0 - r || s > c.s1 + r || d < c.d0 - r || d > c.d1 + r) continue;
      const B = c.B; for (let i = 0; i < B.length; i++) { const b = B[i]; if (s > b[0] - r && s < b[1] + r && d > b[2] - r && d < b[3] + r && y < this._tope(c, i, s, d) - 0.9) return true; }
    }
    return false;
  }
  _sobre(x, z, y) { // ¿está (x, z) dentro de la planta de un cuerpo, por encima de su techo?
    const L = this.cerca(x, z); for (let n = 0; n < L.length; n++) { const c = L[n]; if (!c.T) continue; const dx = x - c.o[0], dz = z - c.o[1], s = dx * c.u[0] + dz * c.u[1], d = dx * c.u[1] - dz * c.u[0], i = this._cuerpo(c, s, d, 0); if (i >= 0) return y >= this._tope(c, i, s, d) - 0.9; }
    return false;
  }
  // Techo en (x, z). Dentro de los muros vale siempre; en el alero, solo para quien ya está a su altura.
  techo(x, z, y = Infinity) {
    const L = this.cerca(x, z); let m = -Infinity; for (let n = 0; n < L.length; n++) {
      const c = L[n]; if (!c.T) continue; const dx = x - c.o[0], dz = z - c.o[1], s = dx * c.u[0] + dz * c.u[1], d = dx * c.u[1] - dz * c.u[0]; if (s < c.s0 - 1.5 || s > c.s1 + 1.5 || d < c.d0 - 1.1 || d > c.d1 + 1.1) continue;
      const i = this._cuerpo(c, s, d, 0), h = i >= 0 ? this._tope(c, i, s, d) : this._cota(c, s, d); if (h > m && h > -1e8 && (i >= 0 || y > h - 1.3)) m = h;
    }
    return m;
  }
  _saca(x, z, y, r) { // saca (x, z) por el muro más cercano que dé a un lugar libre; deja el resultado en this._q y dice si se movió
    const q = this._q; q.x = x; q.z = z; let movio = false;
    for (let k = 0; k < 4 && this._toca(q.x, q.z, y, r); k++) {
      let mejor = Infinity, bx = q.x, bz = q.z;
      const L = this.cerca(q.x, q.z); for (let n = 0; n < L.length; n++) {
        const c = L[n]; if (!c.T) continue; const u = c.u, dx = q.x - c.o[0], dz = q.z - c.o[1], s = dx * u[0] + dz * u[1], d = dx * u[1] - dz * u[0]; if (s < c.s0 - r || s > c.s1 + r || d < c.d0 - r || d > c.d1 + r) continue;
        for (let i = 0; i < c.B.length; i++) {
          const b = c.B[i], p = b[2], f = b[3], e = r + 0.002; if (s <= b[0] - r || s >= b[1] + r || d <= p - r || d >= f + r || y >= this._tope(c, i, s, d) - 0.9) continue;
          for (let l = 0; l < 4; l++) {
            const a = l === 0 ? b[0] - e - s : l === 1 ? b[1] + e - s : l === 2 ? p - e - d : f + e - d, px = q.x + a * (l < 2 ? u[0] : u[1]), pz = q.z + a * (l < 2 ? u[1] : -u[0]), costo = Math.abs(a) + (this._toca(px, pz, y, r) ? 2 : 0); // en un rincón son dos pasos cortos, no uno largo
            if (costo < mejor) { mejor = costo; bx = px; bz = pz; }
          }
        }
      }
      if (mejor === Infinity) break; q.x = bx; q.z = bz; movio = true;
    }
    if (movio && this._toca(q.x, q.z, y, r)) for (let d = 0.4, listo = false; d < 60 && !listo; d += 0.4) for (let a = 0; a < 24; a++) { const px = x + Math.cos(a * 0.2618) * d, pz = z + Math.sin(a * 0.2618) * d; if (!this._toca(px, pz, y, r)) { q.x = px; q.z = pz; listo = true; break; } } // rincón: el punto libre más cercano
    return movio;
  }
  // El que vuela o va muy rápido: el tramo se revisa de a 40 cm, para no saltarse un muro. Devuelve null o hasta dónde llega y la normal del muro (siempre el mismo objeto).
  vuela(x, z, y, qx, qz, r = 0.8) {
    const largo = Math.hypot(qx - x, qz - z); const L = this.cerca(x, z); let cerca = false; for (let n = 0; n < L.length && !cerca; n++) { const c = L[n]; cerca = !!c.T && Math.hypot(x - c.cx, z - c.cz) < c.R + largo; } if (!cerca) return null;
    const n = Math.max(1, Math.ceil(largo / 0.4)), dx = (qx - x) / n, dz = (qz - z) / n, q = this._q; let hit = false, nx = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const ax = x + dx, az = z + dz; if (!this._toca(ax, az, y, r)) { x = ax; z = az; continue; }
      if (largo > 1e-6 && this._sobre(x, z, y) && this._toca(ax, az, y, 0.01)) { hit = true; nx = -dx * n / largo; nz = -dz * n / largo; break; } // ya sobre el techo, topó con su pendiente, un parapeto o el vecino más alto
      this._saca(ax, az, y, r); const mx = q.x - ax, mz = q.z - az, m = Math.hypot(mx, mz); if (m > 0) { hit = true; nx = mx / m; nz = mz / m; }
      if (Math.hypot(q.x - x, q.z - z) > 1.7 && !this._toca(x, z, y, 0.05)) break; // rincón sin salida: se queda donde cabía
      x = q.x; z = q.z;
    }
    if (!hit) return null; const g = this._g; g.x = x; g.z = z; g.nx = nx; g.nz = nz; return g;
  }
  // A pie. (px, pz): dónde está el animal; andando por un techo, un muro lo devuelve hacia ahí y no hacia la calle.
  choca(x, z, y, px = x, pz = z) {
    const o = this._p, L = this.cerca(x, z); o[0] = x; o[1] = z;
    if (y !== undefined && (px !== x || pz !== z) && this._sobre(px, pz, y)) {
      if (this._toca(x, z, y, 0.01)) {
        for (let n = 0; n < L.length; n++) { // primero, resbalar a lo largo de la cuadra; si no, a lo ancho; si no, se queda
          const c = L[n]; if (!c.T) continue; const u = c.u, s = (x - c.o[0]) * u[0] + (z - c.o[1]) * u[1], d = (x - c.o[0]) * u[1] - (z - c.o[1]) * u[0], a = (px - c.o[0]) * u[0] + (pz - c.o[1]) * u[1], b = (px - c.o[0]) * u[1] - (pz - c.o[1]) * u[0]; if (this._cuerpo(c, a, b, 0) < 0) continue;
          for (let m = 0; m < 3; m++) { const S = m === 0 ? s : a, D = m === 1 ? d : b, ex = px + u[0] * (S - a) + u[1] * (D - b), ez = pz + u[1] * (S - a) - u[0] * (D - b); if (m === 2 || !this._toca(ex, ez, y, 0.01)) { o[0] = ex; o[1] = ez; return o; } }
        }
      }
      return o;
    }
    // Desde afuera el margen es chico: con 90 cm, un cierro bajo servía de peldaño y lanzaba al animal por el aire.
    for (let n = 0; n < L.length; n++) {
      const c = L[n], u = c.u, dx = x - c.o[0], dz = z - c.o[1]; let s = dx * u[0] + dz * u[1], d = dx * u[1] - dz * u[0]; if (s < c.s0 - 2 || s > c.s1 + 2 || d < Math.min(2, c.d0 - 1) || d > c.d1 + 2) continue; const m = 0.35, s0 = s, d0 = d, suelo = this.hf.height(x, z, true);
      for (let i = 0; i < c.B.length; i++) {
        const B = c.B[i], a = B[0], b = B[1], p = B[2], q = B[3]; if (s <= a - m || s >= b + m || d <= p - m || d >= q + m || (y !== undefined && y > (c.T ? this._tope(c, i, s, d) - 0.35 : suelo + B[4]))) continue;
        let mejor = Infinity, S = s, D = p - m; // sale por el lado más corto; meterlo en el cuerpo vecino cuesta 2 m (en un rincón son dos pasos cortos, no uno largo)
        for (let l = 0; l < 4; l++) {
          const e = l === 0 ? s - a : l === 1 ? b - s : l === 2 ? d - p : q - d, S1 = l === 0 ? a - m : l === 1 ? b + m : s, D1 = l === 2 ? p - m : l === 3 ? q + m : d; if (e >= mejor) continue; let costo = e;
          for (let k = 0; k < c.B.length; k++) { const v = c.B[k]; if (k !== i && S1 > v[0] - m && S1 < v[1] + m && D1 > v[2] - m + 1e-6 && D1 < v[3] + m - 1e-6) { costo = e + 2; break; } }
          if (costo < mejor) { mejor = costo; S = S1; D = D1; }
        }
        s = S; d = D;
      }
      if (y === undefined || y < suelo + 5) for (let i = 0; i < c.postes.length; i++) { const P = c.postes[i], e = s - P[0], v = d - c.fachada - P[1], h = Math.hypot(e, v), R = P[2] + 0.22; if (h < R && h > 1e-4) { s = P[0] + (e / h) * R; d = c.fachada + P[1] + (v / h) * R; } }
      if (s !== s0 || d !== d0) { o[0] = c.o[0] + u[0] * s + u[1] * d; o[1] = c.o[1] + u[1] * s - u[0] * d; return o; }
    }
    return o;
  }
  // La vereda tiene piso: el animal camina sobre ella y no hundido en el relieve.
  piso(x, z) { // lo pregunta cada persona en cada paso: sin arreglos de paso (s, d como en local())
    const L = this.cerca(x, z); for (let n = 0; n < L.length; n++) { const c = L[n]; if (!c.base) continue; const dx = x - c.o[0], dz = z - c.o[1], s = dx * c.u[0] + dz * c.u[1], d = dx * c.u[1] - dz * c.u[0]; for (let i = 0; i < c.pisos.length; i++) { const P = c.pisos[i]; if (s > P[0] && s < P[1] && d > c.fachada + P[2] && d < c.fachada + P[3]) return this._base(c, s) + P[4]; } if (!c.libre && s > -1.4 && s < c.largo + 1.4 && d > c.calzada && d < c.fachada + 0.4 && !this.hueco(c, s)) return this._base(c, s); } return -Infinity; }
  _base(c, s) { if (c.linea) return c.linea[0] + c.linea[1] * s; const k = Math.min(c.base.length - 1.001, Math.max(0, (s + 3) / 1.5)), i = Math.floor(k); return c.base[i] + (c.base[i + 1] - c.base[i]) * (k - i); }
  update(camera, elev) {
    this.noche.value = 1 - Math.min(1, Math.max(0, (elev + 5) / 7));
    // Son cientos: se repasan al avanzar, y si no, cada ocho cuadros (una recién cargada entra visible, que es lo que le toca).
    if (++this._v < 8 && Math.abs(camera.position.x - this._x) + Math.abs(camera.position.z - this._z) < 0.5) return;
    this._v = 0; this._x = camera.position.x; this._z = camera.position.z;
    for (const c of this.L) { const dx = camera.position.x - c.cx, dz = camera.position.z - c.cz, r = Math.sqrt(dx * dx + dz * dz); if (!c.estado && r < CERCA) { c.estado = 1; this.carga(c).catch((e) => { c.estado = 3; console.error('[cuadra]', e); }); } if (c.g && c.estado === 2 && r > SUELTA) this.suelta(c); if (c.g && (c.g.visible = r < CERCA) && c.formato === 'malla') lejosMalla(this, c, r); }
  }
  // Al alejarse se libera de la memoria; al volver se carga de nuevo.
  suelta(c) {
    this.group.remove(c.g); if (c.formato === 'malla') sueltaMalla(c.g); else c.g.traverse((o) => { if (!o.isMesh) return; const u = o.material.uniforms; for (const k of [u.uMapa, u.uRelieve]) if (k && k.value) k.value.dispose(); o.geometry.dispose(); o.material.dispose(); if (o.dispose) o.dispose(); });
    c.g = null; c.T = null; c.estado = 0;
  }
  // Compila los sombreadores de la cuadra en segundo plano antes de mostrarla: al hacerlo recién al dibujar, el juego se pegaba más de 100 ms.
  async _lista(g) { if (this.prepara) try { await this.prepara(g); } catch (e) { console.warn('[cuadra]', e); } }
  async carga(c) {
    if (c.foto) return (await import('./cuadra_foto.js')).carga(this, c); // frente con foto enderezada: .bin y .webp en vez de GLB
    const t0 = performance.now(), { GLTFLoader } = await import('../vendor/loaders/GLTFLoader.js');
    const texturas = c.formato === 'malla' ? comunes(this) : null, { scene } = await new GLTFLoader().loadAsync(new URL(`../data/cuadras/${c.id}${this.liviana ? '_telefono' : ''}.glb`, import.meta.url).href);
    // Perfil del suelo a lo largo de la cuadra: la vereda va sobre la calzada y nunca bajo el relieve.
    const n = Math.ceil((c.largo + 6) / 1.5) + 2, h = (s, d) => this.hf.height(...this.punto(c, s, d), true), B = Array.from({ length: n }, (_, k) => { const s = -3 + k * 1.5; return c.libre ? Math.max(h(s, c.fachada - 1), h(s, c.fachada + 1)) + 0.05 : Math.max(h(s, c.calzada - 1) + 0.13, h(s, c.calzada + 0.2) + 0.05, h(s, c.fachada) + 0.05); });
    const M = B.map((_, k) => Math.max(...B.slice(Math.max(0, k - 1), k + 2))); c.base = M.map((_, k) => { const v = M.slice(Math.max(0, k - 2), k + 3); return v.reduce((a, b) => a + b) / v.length; });
    if (c.recta) { // edificios largos: el suelo pasa a una sola pendiente, así los paños no se doblan ni se separan
      const P = c.base.map((y, k) => [-3 + k * 1.5, y]).filter(([s]) => s >= 0 && s <= c.recta), m = P.length, S = P.reduce((a, p) => a + p[0], 0) / m, Y = P.reduce((a, p) => a + p[1], 0) / m, b = P.reduce((a, p) => a + (p[0] - S) * (p[1] - Y), 0) / P.reduce((a, p) => a + (p[0] - S) ** 2, 0); c.linea = [Y - b * S + 0.05, b];
    }
    if (texturas) { c.g = armaMalla(this, c, scene, await texturas); await this._lista(c.g); this.group.add(c.g); this._techa(c); c.estado = 2; c.stats.ms = performance.now() - t0; return; }
    const g = new THREE.Group(), [ox, oz] = this.punto(c, 0, c.fachada), oy = c.base[0]; g.position.set(ox, oy, oz); g.rotation.y = Math.atan2(-c.u[1], c.u[0]); g.updateMatrixWorld();
    const far = (c.faroles.length ? c.faroles : [[0, 1e4]]).map(([s, d]) => new THREE.Vector3(s, this._base(c, s) - oy + 3.0, -d)), mats = new Map(), iguales = new Map();
    // El grupo se gira para pasar de los ejes del GLB (x a lo largo de la calle, −z hacia adentro) a los del mundo; LADO deshace ese giro en las normales.
    const e = new THREE.Matrix3().setFromMatrix4(g.matrixWorld).transpose().elements, lado = `mat3(${Array.from(e, (v) => v.toFixed(6)).join(',')})`;
    const mat = (m) => {
      if (mats.has(m)) return mats.get(m); const t = m.map, r = m.normalMap; for (const k of [t, r]) if (k) k.anisotropy = this.aniso;
      const s = new THREE.ShaderMaterial({ uniforms: { ...this.u, uMapa: { value: t }, uRelieve: { value: r }, uRug: { value: m.roughness }, uEmite: { value: m.emissive }, uFarol: { value: far } }, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, side: m.side,
        defines: { N_FAROL: far.length, LADO: lado, ...(t ? { CON_MAPA: 1, CON_UV: 1 } : {}), ...(r ? { CON_RELIEVE: 1 } : {}), ...(m.alphaTest > 0 ? { RECORTE: 1 } : {}) } });
      mats.set(m, s); return s;
    };
    scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) { const k = o.geometry.uuid; iguales.has(k) ? iguales.get(k).push(o) : iguales.set(k, [o]); } });
    c.stats = { triangulos: 0, mallas: 0 };
    for (const os of iguales.values()) { // lo repetido (faroles) va en una sola llamada instanciada
      const G = os[0].geometry, P = G.attributes.position; let q;
      if (c.sin_malla && os.length === 1) { const I = G.index.array, en = (v) => c.sin_malla.some(([a, b, p, q]) => P.getX(v) > a && P.getX(v) < b && c.fachada - P.getZ(v) > p && c.fachada - P.getZ(v) < q), L = []; for (let i = 0; i < I.length; i += 3) if (!(en(I[i]) && en(I[i + 1]) && en(I[i + 2]))) L.push(I[i], I[i + 1], I[i + 2]); G.setIndex(L); } // lo que ya trae otra cuadra
      if (os.length > 1) { q = new THREE.InstancedMesh(G, mat(os[0].material), os.length); os.forEach((o, i) => { const m = o.matrixWorld.clone(); m.elements[13] += this._base(c, m.elements[12]) - oy; q.setMatrixAt(i, m); }); q.computeBoundingSphere(); }
      else { for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + this._base(c, P.getX(i)) - oy); G.computeBoundingSphere(); q = new THREE.Mesh(G, mat(os[0].material)); }
      c.stats.triangulos += (G.index.count / 3) * os.length; c.stats.mallas++; g.add(q);
    }
    c.g = g; await this._lista(g); this.group.add(g); this._techa(c); c.estado = 2; c.stats.ms = performance.now() - t0;
  }
}
