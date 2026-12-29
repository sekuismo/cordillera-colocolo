// Cuadra con la foto como textura del frente: relieve simple (cornisas, vanos hundidos, letreros) y encima la foto enderezada.
// Fotos de Mapillary, CC BY-SA (ver créditos). La malla sale de arma.py; usa la misma luz, niebla, nieve y noche que cuadra.js.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 aCol;
varying vec3 vRel, vN, vCol, vP; varying vec2 vU, vXZ; varying float vW, vCapa;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vRel = w.xyz - cameraPosition; vP = position; vXZ = w.xz; vN = normal; vU = uv;
  vCapa = floor(aCol.a * 255.0 + 0.5); vCol = pow(aCol.rgb, vec3(2.2));
  gl_Position = logDepth(projectionMatrix * viewMatrix * w); vW = 1.0 + gl_Position.w; gl_Position.z = 0.0;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uMapa; uniform float uNight, uLogF; uniform vec3 uFarol[N_FAROL]; uniform mat3 uLado;
varying vec3 vRel, vN, vCol, vP; varying vec2 vU, vXZ; varying float vW, vCapa;
float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float grano(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y); }
void main() {
  gl_FragDepth = log2(vW) * uLogF * 0.5;
  // capas: 0 color, 1 foto, 2 vidrio, 3 vereda, 4 ampolleta, 5 letrero
  int k = int(vCapa + 0.5); float dist = length(vRel), shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r; vec3 V = vRel / dist, L = normalize(vN), N = normalize(uLado * L), foto = texture2D(uMapa, vU).rgb, col = vCol;
  if (k == 1 || k == 2 || k == 5) col = foto * vec3(1.05, 1.0, 0.94) * FOTO;
  else if (k != 4) {
    vec2 q = abs(L.y) > 0.5 ? vP.xz : abs(L.x) > 0.5 ? vP.zy : vP.xy; float cerca = 1.0 - smoothstep(25.0, 90.0, dist);
    col *= 0.90 + 0.12 * grano(q * 0.7) + 0.10 * grano(q * 9.0) * cerca;
    if (k == 3) { vec2 j = abs(fract(q / 1.5) - 0.5) * 1.5, a = fwidth(q); vec2 r = smoothstep(vec2(0.738) - a, vec2(0.744) , j); col *= (0.86 + 0.18 * azar(floor(q / 1.5))) * (1.0 - 0.45 * max(r.x, r.y) * cerca); }
  }
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.86) * 0.82;
  float sn = smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + cameraPosition.y) * smoothstep(0.1, 0.7, N.y);
  col = mix(col, vec3(0.64, 0.68, 0.74), sn * 0.88);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  // la foto ya trae sus sombras chicas: en los muros el sol entra suavizado para no sombrear dos veces
  float sol = max(dot(N, uSunDir), 0.0);
  vec3 c = col * (uSunColor * sol * shade + amb + vec3(0.30, 0.28, 0.24) * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * shade);
  if (k == 2) { vec3 r = reflect(V, N); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0); c += skyColor(vec3(r.x, abs(r.y), r.z)) * fr * 0.45 * shade * (1.0 - uNight); }
  if (uNight > 0.01) {
    vec3 f = vec3(0.0);
    for (int i = 0; i < N_FAROL; i++) { vec3 l = uFarol[i] - vP; float d2 = dot(l, l); if (d2 < 180.0) f += max(dot(L, l / sqrt(d2)), 0.0) / (1.0 + d2 * 0.35) * (1.0 - d2 / 180.0) * vec3(1.0, 0.66, 0.34); }
    c += col * f * 0.55 * uNight;
    if (k == 2) { float piso = azar(floor(vP.xy * vec2(0.45, 0.3))), baja = step(vP.y, 3.4); // de noche la vitrina se enciende con lo que muestra la foto; arriba, solo algunas ventanas
      c += (foto * 2.1 + vec3(0.045, 0.036, 0.024)) * vec3(1.0, 0.76, 0.48) * uNight * mix(step(0.55, piso) * 0.45, 1.0, baja); }
    if (k == 5) c += foto * 0.75 * uNight;
    if (k == 4) c += vec3(1.0, 0.72, 0.40) * 1.6 * uNight;
  }
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export async function carga(Q, c) {
  const t0 = performance.now(), ruta = (f) => new URL(`../data/cuadras/${c.id}${f}`, import.meta.url).href;
  const [b, img] = await Promise.all([fetch(ruta('.bin')).then((r) => { if (!r.ok) throw new Error('falta ' + r.url); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(ruta(Q.liviana ? '_telefono.webp' : '.webp'))]);
  img.colorSpace = THREE.SRGBColorSpace; img.anisotropy = Q.aniso;
  // Perfil del suelo a lo largo de la cuadra: el mismo cálculo de cuadra.js.
  const n = Math.ceil((c.largo + 6) / 1.5) + 2, h = (s, d) => Q.hf.height(...Q.punto(c, s, d), true), B = Array.from({ length: n }, (_, k) => { const s = -3 + k * 1.5; return Math.max(h(s, c.calzada - 1) + 0.13, h(s, c.calzada + 0.2) + 0.05, h(s, c.fachada) + 0.05); });
  const M = B.map((_, k) => Math.max(...B.slice(Math.max(0, k - 1), k + 2))); c.base = M.map((_, k) => { const v = M.slice(Math.max(0, k - 2), k + 3); return v.reduce((a, q) => a + q) / v.length; });
  const g = new THREE.Group(), [ox, oz] = Q.punto(c, 0, c.fachada), oy = c.base[0]; g.position.set(ox, oy, oz); g.rotation.y = Math.atan2(-c.u[1], c.u[0]); g.updateMatrixWorld();
  const [nv, ni] = new Uint32Array(b, 0, 2), P = new THREE.InterleavedBuffer(new Float32Array(b, 8, nv * 5), 5), o = 8 + nv * 20, G = new THREE.BufferGeometry();
  for (let i = 0; i < nv; i++) P.array[i * 5 + 1] += Q._base(c, P.array[i * 5]) - oy;
  G.setAttribute('position', new THREE.InterleavedBufferAttribute(P, 3, 0)); G.setAttribute('uv', new THREE.InterleavedBufferAttribute(P, 2, 3));
  G.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o, nv * 4), 4, true)); G.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b, o + nv * 4, nv * 4), 4, true));
  G.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(b, o + nv * 8, ni) : new Uint32Array(b, o + nv * 8, ni), 1)); G.computeBoundingSphere();
  const luz = (s, d, y) => new THREE.Vector3(s, Q._base(c, s) - oy + y, -d), far = [...c.faroles.map(([s, d]) => luz(s, d, 3.7)), ...(c.vitrinas || []).map((s) => luz(s, -1.1, 2.3))];
  const m = new THREE.ShaderMaterial({ uniforms: { ...Q.u, uMapa: { value: img }, uFarol: { value: far }, uLado: { value: new THREE.Matrix3().setFromMatrix4(g.matrixWorld) } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.FrontSide, defines: { N_FAROL: far.length, FOTO: (c.luzFoto || 1.4).toFixed(2) } });
  g.add(new THREE.Mesh(G, m)); c.stats = { triangulos: ni / 3, mallas: 1, ms: performance.now() - t0 }; c.g = g; await Q._lista(g); Q.group.add(g); Q._techa(c); c.estado = 2;
}
