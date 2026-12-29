// Cuadras de una sola malla con un solo material (formato 'malla' en su archivo): una llamada de dibujo cada una y texturas comunes para todas.
// Las otras cuadras (varias mallas por GLB) las arma cuadra.js; choques, techos y suelo son los mismos para ambas.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

const CAPAS = ['blanco', 'estuco', 'bolon', 'piedra', 'baldosa', 'zinc']; // texturas comunes; después vienen 6 vidrio, 7 luz y 8 letreros
const N_FAROL = 12;
const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 aCol;
varying vec3 vRel, vN, vCol, vP;
varying vec2 vU, vXZ;
varying float vW;
flat varying float vCapa;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vRel = w.xyz - cameraPosition; vP = position; vXZ = w.xz; vN = normal; vCol = aCol.rgb * aCol.rgb; vCapa = floor(aCol.a * 255.0 + 0.5); vU = uv;
  gl_Position = logDepth(projectionMatrix * viewMatrix * w); vW = 1.0 + gl_Position.w; gl_Position.z = 0.0;
}`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uMapa; uniform sampler2DArray uComun; uniform float uNight, uLogF; uniform vec3 uFarol[N_FAROL]; uniform int uFaroles;
#ifndef LIVIANA
  uniform sampler2DArray uRelieve;
#endif
varying vec3 vRel, vN, vCol, vP;
varying vec2 vU, vXZ;
varying float vW;
flat varying float vCapa;
void main() {
  gl_FragDepth = log2(vW) * uLogF * 0.5; // por píxel: con la profundidad por vértice, un letrero largo pelea con su muro
  float dist = length(vRel), shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r; vec3 V = vRel / dist, N = normalize(vN), col = vCol;
  float comun = vCapa > 5.5 ? 0.0 : vCapa; vec4 t = texture2D(uMapa, vU); vec3 q = texture(uComun, vec3(vU, comun)).rgb;
  if (vCapa > 7.5) { if (t.a < 0.5) discard; col *= t.rgb; } else col *= q;
  col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 0.80) * 0.80; // la ficha trae el color de la foto; el revelado del juego sube saturación y contraste
  vec3 G = N;
  #ifndef LIVIANA // mapa de normales estándar; la base tangente sale de las derivadas
    vec3 a = dFdx(vRel), b = dFdy(vRel); vec2 p = dFdx(vU), r2 = dFdy(vU); vec3 rel = texture(uRelieve, vec3(vU, comun)).xyz * 2.0 - 1.0;
    if (dist < 60.0 && comun > 0.5) {
      vec3 A = cross(b, N), B = cross(N, a), T = A * p.x + B * r2.x, S = A * p.y + B * r2.y;
      float k = inversesqrt(max(max(dot(T, T), dot(S, S)), 1e-12));
      N = normalize(mix(normalize(T * k * rel.x + S * k * rel.y + N * rel.z), N, smoothstep(25.0, 60.0, dist)));
    }
  #endif
  float sn = smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + cameraPosition.y) * smoothstep(0.1, 0.7, G.y);
  col = mix(col, vec3(0.64, 0.68, 0.74), sn * 0.88);
  // La misma luz de las casas del juego (props.js): sol, cielo y rebote del suelo.
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb + vec3(0.30, 0.28, 0.24) * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * shade);
  float rug = vCapa > 6.5 ? (vCapa > 7.5 ? 0.7 : 0.4) : vCapa > 5.5 ? 0.12 : vCapa > 4.5 ? 0.5 : 0.9;
  if (rug < 0.6) { // vidrio y zinc: algo de cielo reflejado
    vec3 r = reflect(V, N); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
    c += skyColor(vec3(r.x, abs(r.y), r.z)) * fr * (1.0 - rug) * 0.7 * shade * (1.0 - uNight);
  }
  if (uNight > 0.01) { // de noche alumbran los faroles de la cuadra
    vec3 f = vec3(0.0);
    for (int i = 0; i < uFaroles; i++) { vec3 l = uFarol[i] - vP; float d2 = dot(l, l); if (d2 < 180.0) f += max(dot(N, l / sqrt(d2)), 0.0) / (1.0 + d2 * 0.35) * (1.0 - d2 / 180.0) * vec3(1.0, 0.66, 0.34); }
    c += (col * f * 0.55 + (vCapa > 6.5 && vCapa < 7.5 ? vec3(1.0, 0.72, 0.38) * vCol * 0.9 : vec3(0.0))) * uNight;
  }
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Las texturas que se repiten vienen en una tira y se bajan una vez para todas las cuadras.
export function comunes(K) {
  const tira = async (n, srgb) => {
    const im = await new THREE.ImageLoader().loadAsync(new URL(`../data/cuadras/${n}.jpg`, import.meta.url).href), L = im.width, k = CAPAS.length, cv = document.createElement('canvas'); cv.width = L; cv.height = L * 5;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const D = new Uint8Array(L * L * 4 * k).fill(255);
    for (let i = 0; i < k - 1; i++) { const p = x.getImageData(0, i * L, L, L).data; for (let f = 0; f < L; f++) D.set(p.subarray((L - 1 - f) * L * 4, (L - f) * L * 4), ((i + 1) * L + f) * L * 4); } // la fila 0 de WebGL es la de abajo
    const t = new THREE.DataArrayTexture(D, L, L, k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = K.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return (K._comunes = K._comunes || Promise.all(K.liviana ? [tira('comun_telefono', true)] : [tira('comun', true), tira('comun_relieve', false)]).catch((e) => { K._comunes = null; throw e; }));
}
// Arma la malla de la cuadra c, con c.base ya calculada. K: el objeto Cuadras.
export function armaMalla(K, c, scene, [comun, relieve]) {
  let o; scene.traverse((q) => { if (q.isMesh) o = q; });
  // Del GLB (x por la calle, y hacia arriba, −z hacia las casas, en enteros) a metros del mundo desde el origen de la cuadra, con cada punto sobre su vereda.
  const G = o.geometry, { position: P, normal: N, uv: U, color: V } = G.attributes, m = P.count, [a, b] = c.u, [ox, oz] = K.punto(c, 0, c.fachada), oy = c.base[0], p = new Float32Array(m * 3), q = new Int8Array(m * 4), u = new Float32Array(m * 2), S = o.scale, T = o.position;
  for (let i = 0; i < m; i++) {
    const s = P.getX(i) * S.x + T.x, e = -(P.getZ(i) * S.z + T.z), nx = N.getX(i), nz = -N.getZ(i), k = V.getW(i) > 7.5 / 255 ? 1 / 32767 : 1 / 256;
    p[i * 3] = a * s + b * e; p[i * 3 + 1] = P.getY(i) * S.y + T.y + K._base(c, s) - oy; p[i * 3 + 2] = b * s - a * e;
    q[i * 4] = Math.round((a * nx + b * nz) * 127); q[i * 4 + 1] = Math.round(N.getY(i) * 127); q[i * 4 + 2] = Math.round((b * nx - a * nz) * 127); u[i * 2] = U.getX(i) * k; u[i * 2 + 1] = U.getY(i) * k;
  }
  const g = new THREE.BufferGeometry(), normales = new THREE.InterleavedBuffer(q, 4); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(normales, 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aCol', V); g.setIndex(G.index); g.computeBoundingSphere();
  const luz = c.faroles.length > N_FAROL ? c.faroles.filter((_, i, v) => Math.floor((i * N_FAROL) / v.length) !== Math.floor(((i - 1) * N_FAROL) / v.length)) : c.faroles, mapa = o.material.map; mapa.anisotropy = K.aniso;
  const far = Array.from({ length: N_FAROL }, (_, i) => { const [s, d] = luz[i] || [0, 0]; return new THREE.Vector3(a * s + b * d, K._base(c, s) - oy + 3.0, b * s - a * d); });
  const mat = new THREE.ShaderMaterial({ uniforms: { ...K.u, uMapa: { value: mapa }, uComun: { value: comun }, ...(relieve ? { uRelieve: { value: relieve } } : {}), uFarol: { value: far }, uFaroles: { value: luz.length } }, vertexShader: VERT, fragmentShader: FRAG, defines: { N_FAROL, ...(K.liviana ? { LIVIANA: 1 } : {}) } });
  const g3 = new THREE.Mesh(g, mat); g3.position.set(ox, oy, oz); g3.updateMatrixWorld(); g3.matrixAutoUpdate = false; o.material.dispose();
  c.lejos = o.userData.lejos ?? Infinity; c.stats = { triangulos: G.index.count / 3, lejos: c.lejos / 3, vertices: m }; return g3;
}
export const lejosMalla = (K, c, r) => c.g.geometry.setDrawRange(0, r > (K.liviana ? 220 : 450) ? c.lejos : Infinity); // de lejos bastan muros, techos y vanos
export function sueltaMalla(g) { g.geometry.dispose(); g.material.uniforms.uMapa.value.dispose(); g.material.dispose(); }
