// Cuadras modeladas en Blender (GLB) puestas en su lugar: reemplazan las casas genéricas de esa cuadra y usan la misma
// luz, niebla, sombra del relieve, nieve y noche que el resto del juego. Los datos de cada una salen de su ficha (cuadras_datos.js).
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { CUADRAS } from './cuadras_datos.js';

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
  gl_Position = logDepth(projectionMatrix * viewMatrix * w); vW = 1.0 + gl_Position.w;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uMapa, uRelieve; uniform float uNight, uRug, uLogF; uniform vec3 uEmite, uFarol[N_FAROL];
varying vec3 vRel, vN, vCol, vP;
varying vec2 vU, vXZ;
varying float vW;
void main() {
  gl_FragDepth = log2(vW) * uLogF * 0.5; // por píxel: con la profundidad por vértice, un letrero largo pelea con su muro
  float dist = length(vRel), shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r; vec3 V = vRel / dist, N = normalize(vN), col = vCol;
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

export class Cuadras {
  constructor({ hf, env, shadowTex, manifest, aniso = 4, liviana = false }) {
    this.hf = hf; this.liviana = liviana; this.aniso = aniso; this.group = new THREE.Group(); this.noche = { value: 0 };
    this.u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uNight: this.noche };
    this.L = CUADRAS.map((c) => { const [cx, cz] = this.punto(c, c.largo / 2, 0); return { ...c, cx, cz, estado: 0 }; });
  }
  // s: metros por la calle, de izquierda a derecha para quien mira la cuadra; d: metros del eje de la calle hacia las casas.
  punto(c, s, d) { const [a, b] = c.u; return [c.o[0] + a * s + b * d, c.o[1] + b * s - a * d]; }
  local(c, x, z) { const [a, b] = c.u, dx = x - c.o[0], dz = z - c.o[1]; return [dx * a + dz * b, dx * b - dz * a]; }
  hueco(c, s) { return (c.huecos || []).some(([a, b]) => s > a && s < b); } // tramo que la cuadra deja como estaba (una iglesia, un pasaje)
  // Saca de los datos de la zona las casas y los árboles que caen donde va la cuadra.
  filtra(d, formas = []) {
    let bld = d.bld, trees = d.trees; const saca = (A, n, f) => { const o = []; for (let k = 0; k < A.length; k += n) if (!f(A[k], A[k + 1])) for (let i = 0; i < n; i++) o.push(A[k + i]); return o.length === A.length ? A : new Float32Array(o); };
    for (const c of this.L) {
      if (c.cx < d.x0 - 200 || c.cx > d.x0 + 4296 || c.cz < d.z0 - 200 || c.cz > d.z0 + 4296) continue;
      const en = (x, z, a, b, m) => { const [s, e] = this.local(c, x, z); return s > -m && s < c.largo + m && e > a && e < b && !this.hueco(c, s); };
      bld = saca(bld, 6, (x, z) => en(x, z, 2, c.despeja, 1)); trees = saca(trees, 4, (x, z) => en(x, z, 3, c.hasta + 0.5, 1.5));
      for (const [s, e, h, f] of c.arboles || []) { const [x, z] = this.punto(c, s, c.fachada + e), k = formas.findIndex((q) => q.id === f) + 1; if (x >= d.x0 && x < d.x0 + 4096 && z >= d.z0 && z < d.z0 + 4096) trees = new Float32Array([...trees, x, z, h, k ? -k : 2]); } // los de la ficha
    }
    return { ...d, bld, trees };
  }
  plantado(x, z) { return this.L.some((c) => (c.arboles || []).some(([s, e]) => { const [a, b] = this.punto(c, s, c.fachada + e); return Math.abs(a - x) + Math.abs(b - z) < 0.3; })); } // árbol puesto por la ficha
  tapa(x, z) { return this.L.some((c) => { const [s, d] = this.local(c, x, z); return s > -2 && s < c.largo + 2 && d > 1 && d < 40 && !this.hueco(c, s); }); } // carteles genéricos que sobran
  choca(x, z, y) {
    for (const c of this.L) {
      let [s, d] = this.local(c, x, z); if (s < -2 || s > c.largo + 2 || d < 2 || d > c.hasta + 2) continue; const m = 0.35, s0 = s, d0 = d, suelo = this.hf.height(x, z, true);
      for (const B of c.cuerpos) {
        const [a, b, f, h, r] = B, p = c.fachada + r - 0.1, q = c.fachada + r + f; if (s <= a - m || s >= b + m || d <= p - m || d >= q + m || (y !== undefined && y > suelo + h)) continue;
        // sale por el lado más corto que no lo meta en el cuerpo vecino
        const L = [[s - a, a - m, d], [b - s, b + m, d], [d - p, s, p - m], [q - d, s, q + m]].filter(([, S, D]) => !c.cuerpos.some((o) => o !== B && S > o[0] - m && S < o[1] + m && D > c.fachada + o[4] - 0.1 - m + 1e-6 && D < c.fachada + o[4] + o[2] + m - 1e-6));
        if (L.length) [, s, d] = L.reduce((u, v) => (v[0] < u[0] ? v : u)); else d = p - m;
      }
      for (const [fs, fd, g] of c.postes) { const u = s - fs, v = d - c.fachada - fd, r = Math.hypot(u, v), R = g + 0.22; if (r < R && r > 1e-4) { s = fs + (u / r) * R; d = c.fachada + fd + (v / r) * R; } }
      if (s !== s0 || d !== d0) return this.punto(c, s, d);
    }
    return [x, z];
  }
  // La vereda tiene piso: el animal camina sobre ella y no hundido en el relieve.
  piso(x, z) { for (const c of this.L) if (c.base) { const [s, d] = this.local(c, x, z); for (const [a, b, p, q, h] of c.pisos) if (s > a && s < b && d > c.fachada + p && d < c.fachada + q) return this._base(c, s) + h; if (s > -1.4 && s < c.largo + 1.4 && d > c.calzada && d < c.fachada + 0.4 && !this.hueco(c, s)) return this._base(c, s); } return -Infinity; }
  _base(c, s) { const k = Math.min(c.base.length - 1.001, Math.max(0, (s + 3) / 1.5)), i = Math.floor(k); return c.base[i] + (c.base[i + 1] - c.base[i]) * (k - i); }
  update(camera, elev) {
    this.noche.value = 1 - Math.min(1, Math.max(0, (elev + 5) / 7));
    for (const c of this.L) { const r = Math.hypot(camera.position.x - c.cx, camera.position.z - c.cz); if (!c.estado && r < CERCA) { c.estado = 1; this.carga(c).catch((e) => { c.estado = 3; console.error('[cuadra]', e); }); } if (c.g) c.g.visible = r < CERCA; }
  }
  async carga(c) {
    const t0 = performance.now(), { GLTFLoader } = await import('../vendor/loaders/GLTFLoader.js');
    const { scene } = await new GLTFLoader().loadAsync(new URL(`../data/cuadras/${c.id}${this.liviana ? '_telefono' : ''}.glb`, import.meta.url).href);
    // Perfil del suelo a lo largo de la cuadra: la vereda va sobre la calzada y nunca bajo el relieve.
    const n = Math.ceil((c.largo + 6) / 1.5) + 2, h = (s, d) => this.hf.height(...this.punto(c, s, d), true), B = Array.from({ length: n }, (_, k) => { const s = -3 + k * 1.5; return Math.max(h(s, c.calzada - 1) + 0.13, h(s, c.calzada + 0.2) + 0.05, h(s, c.fachada) + 0.05); });
    const M = B.map((_, k) => Math.max(...B.slice(Math.max(0, k - 1), k + 2))); c.base = M.map((_, k) => { const v = M.slice(Math.max(0, k - 2), k + 3); return v.reduce((a, b) => a + b) / v.length; });
    const g = new THREE.Group(), [ox, oz] = this.punto(c, 0, c.fachada), oy = c.base[0]; g.position.set(ox, oy, oz); g.rotation.y = Math.atan2(-c.u[1], c.u[0]); g.updateMatrixWorld();
    const far = c.faroles.map(([s, d]) => new THREE.Vector3(s, this._base(c, s) - oy + 3.0, -d)), mats = new Map(), iguales = new Map();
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
      if (os.length > 1) { q = new THREE.InstancedMesh(G, mat(os[0].material), os.length); os.forEach((o, i) => { const m = o.matrixWorld.clone(); m.elements[13] += this._base(c, m.elements[12]) - oy; q.setMatrixAt(i, m); }); q.computeBoundingSphere(); }
      else { for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + this._base(c, P.getX(i)) - oy); G.computeBoundingSphere(); q = new THREE.Mesh(G, mat(os[0].material)); }
      c.stats.triangulos += (G.index.count / 3) * os.length; c.stats.mallas++; g.add(q);
    }
    c.g = g; this.group.add(g); c.estado = 2; c.stats.ms = performance.now() - t0;
  }
}
