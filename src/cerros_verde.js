// El verde de los cerros de la ciudad, en dos partes:
//
// 1. cargarVerde(): los árboles que el satélite ve y la altura de dosel no trae (data/cerros_verde.bin, de
//    tools/build_cerros_verde.py). Se suman a los de cada zona y los dibuja props.js como a cualquier otro.
// 2. ArbolesLejos: props.js deja de dibujar árboles a los ~560 m, así que un cerro boscoso se ve pelado apenas uno se
//    aleja. Aquí los mismos árboles siguen hasta ~4,5 km como una sola tarjeta cada uno (2 triángulos), que crece justo
//    donde la malla de cerca se achica. Se leen de props.real, ya con su especie y escala: cada tarjeta tiene en metros
//    el ancho, el alto y el color de la malla que reemplaza. Más allá de 2 km se ralean, sin agrandarse.
import { primeros } from './dist.js';
import { pideDato } from './desempaca.js';
import { alBoton } from './boton.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { turno } from './turno.js';
import { MAXC } from './arbolado.js';

const ZONA = 4096, LADO = 2048, FIN = 4500, PLENO = 2000, POR_CUADRO = 2500;

// Opcional: si el archivo no está o viene de otra versión, el juego sigue con los árboles de siempre.
// Devuelve altiro: el archivo se pide cuando ya está el botón y main.js no arma ninguna zona antes de `listo`.
export function cargarVerde(liviano) {
  let v = null;
  return { listo: alBoton.then(() => lee(liviano)).then((r) => { v = r; }), sumar: (key, d) => (v ? v.sumar(key, d) : d) };
}
async function lee(liviano) {
  try {
    const datos = await pideDato('cerros_verde.bin'); if (!datos) return null;
    const b = new Uint8Array(datos);
    const dv = new DataView(b.buffer), n = dv.getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
    if (cab.v !== 2) return null;
    const zonas = new Map(); let o = 4 + n;
    for (const [i, j, c] of cab.zonas) {
      const t = new Float32Array(c * 4);
      for (let k = 0; k < c; k++) { t[k * 4] = i * ZONA + dv.getUint16(o + k * 2, true) / 16; t[k * 4 + 1] = j * ZONA + dv.getUint16(o + c * 2 + k * 2, true) / 16; t[k * 4 + 2] = (b[o + c * 4 + k] & 63) / 4; t[k * 4 + 3] = 100 + (b[o + c * 4 + k] >> 6); } // 100 + ancho de copa: ver _step en props.js
      // En liviano entra solo parte de estos árboles (siempre los mismos): el tope cercano es 2500 y, si se llena, quedan cortes rectos.
      let q = t; if (liviano) { let m = 0; for (let k = 0; k < c; k++) if (((Math.imul((Math.round(t[k * 4] * 16) * 73856093) ^ (Math.round(t[k * 4 + 1] * 16) * 19349663), 2654435761) >>> 0) % 100) < 50) { t.copyWithin(m * 4, k * 4, k * 4 + 4); m++; } q = t.slice(0, m * 4); }
      zonas.set(i + '_' + j, q); o += c * 5;
    }
    const quita = new Set((cab.quita || []).map((q) => q.join())); // árboles del dosel sobre el santuario del San Cristóbal
    const xs = primeros(quita);
    return { sumar(key, d) {
      const t = zonas.get(key), T = d.trees, n = T.length, a = new Float32Array(n + (t ? t.length : 0)); let k = 0;
      for (let i = 0; i < n; i += 4) { const x = Math.round(T[i] * 16); if (xs.has(x) && quita.has(x + ',' + Math.round(T[i + 1] * 16))) continue; a[k++] = T[i]; a[k++] = T[i + 1]; a[k++] = T[i + 2]; a[k++] = T[i + 3]; }
      if (t) { a.set(t, k); k += t.length; }
      return { ...d, trees: a.subarray(0, k) };
    } };
  } catch { return null; }
}

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iT;    // posición relativa al trozo (x, y, z) y escala del árbol, la misma de props.js
attribute vec4 iV;    // orden al azar (0 a 1: los de valor alto se van primero al alejarse), especie.tono, tipo de malla y cuartos de ancho
uniform float uCerca;
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
uniform vec4 uCopa[${MAXC}], uPalma[8];
uniform vec3 uLeaf;
varying vec2 vQ; varying vec3 vRel; varying float vVar, vTipo, vSol, vAlto;
void main() {
  vec3 base = (modelMatrix * vec4(iT.xyz, 1.0)).xyz, r = base - cameraPosition;
  float d = length(r), quedan = d < ${PLENO}.0 ? 1.0 : pow(${PLENO}.0 / d, 1.35), kind = floor(iV.y), f = fract(iV.y * 5.7);
  float k = smoothstep(uCerca * 0.72, uCerca * 0.97, d) * (1.0 - smoothstep(quedan * 0.85, quedan * 0.85 + 0.12, iV.x)) * (1.0 - smoothstep(${(FIN * 0.82).toFixed(1)}, ${FIN.toFixed(1)}, d));
  // Medio ancho, base y punta de la copa en la malla liviana de props.js (arbolFar, altoFar, palma), con su deformación por especie.
  float w, y0, y1; vTipo = 0.0;
  if (iV.z < 3.5) {
    vec4 esp = uCopa[int(kind)]; float sy = kind < 0.5 ? 0.82 : 0.9 + f * 0.35, baja = kind < 2.5 ? 1.18 : kind > 4.5 ? esp.z : 1.0;
    w = 1.08 * (kind > 4.5 ? mix(esp.x, esp.y, 0.45) : kind > 3.5 ? 0.96 : kind < 0.5 ? 1.25 : 1.0) * (1.0 + 0.12 * iV.w) * mix(1.0, 0.6, (kind > 4.5 ? esp.w : step(3.5, kind)) * (1.0 - uLeaf.x));
    y1 = 2.6 * sy; y0 = (2.65 - 1.62 * baja) * sy * (kind < 2.5 ? 0.22 : 1.0); // nativos: nacen del manto, sin fuste de lejos
  } else if (iV.z < 6.5) {
    w = 0.6 * (kind < 0.5 ? 0.42 * mix(0.7, 1.0, uLeaf.x) : kind < 1.5 ? 0.7 : kind < 2.5 ? 0.85 : 1.0); vTipo = kind > 0.5 && kind < 1.5 || kind > 2.5 ? 1.0 : 0.0;
    y1 = 4.9 * (0.9 + f * 0.25); y0 = 0.95 * (0.9 + f * 0.25);
  } else { w = 0.95 * uPalma[int(kind)].y; y0 = 1.75; y1 = 2.65; vTipo = 2.0; }
  float e = iT.w * k;
  vec3 lado = normalize(vec3(-r.z, 0.0, r.x)), arriba = normalize(cross(lado, r)); if (arriba.y < 0.0) arriba = -arriba;
  arriba = normalize(mix(arriba, vec3(0.0, 1.0, 0.0), 0.5)); // vista desde arriba, la copa se acorta como la malla
  vQ = position.xy; vVar = iV.y + (iV.z > 6.5 ? 64.0 : iV.z > 3.5 ? 32.0 : 0.0); vSol = textureLod(uShadow, base.xz / uCoreSize, 0.0).r;
  vAlto = mix(y0, y1, position.y * 0.5 + 0.5) / (iV.z > 3.5 && iV.z < 6.5 ? 4.9 : 2.65);
  vRel = r + (vec3(0.0, (y0 + y1) * 0.5, 0.0) + lado * position.x * w + arriba * position.y * (y1 - y0) * 0.5) * e;
  gl_Position = k < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : logDepth(projectionMatrix * viewMatrix * vec4(vRel + cameraPosition, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec4 uCopa[${MAXC}];
uniform vec3 uVerdeA[${MAXC}], uVerdeB[${MAXC}], uOtono[${MAXC}], uPalmaA[8], uPalmaB[8];
varying vec2 vQ; varying vec3 vRel; varying float vVar, vTipo, vSol, vAlto;
void main() {
  float a = atan(vQ.y, vQ.x), v = fract(vVar), kind = mod(floor(vVar), 32.0), x = vQ.x;
  if (vTipo > 0.5 && vTipo < 1.5) x /= mix(1.0, 0.1, vQ.y * 0.5 + 0.5); // ciprés y pino: cono
  float q = vTipo > 0.5 && vTipo < 1.5 ? x * x : dot(vQ, vQ); q *= 1.0 + 0.22 * sin(a * 5.0 + v * 40.0) + 0.12 * sin(a * 9.0 - v * 71.0) + 0.08 * sin(a * 3.0 + v * 19.0);
  if (q > 0.92) discard;
  float d = length(vRel); vec3 V = vRel / d, L = normalize(vec3(-V.z, 0.0, V.x)), N = normalize(L * vQ.x + vec3(0.0, 1.0, 0.0) * (vQ.y + 0.25) - V * sqrt(max(0.0, 1.0 - dot(vQ, vQ))) * 0.7);
  // Los mismos verdes de props.js.
  vec3 leaf, decid = mix(mix(vec3(0.075, 0.062, 0.05), mix(vec3(0.04, 0.095, 0.022), vec3(0.075, 0.14, 0.035), v), uLeaf.x), vec3(0.36, 0.25, 0.035), uLeaf.y * 0.85);
  if (vVar >= 64.0) leaf = mix(uPalmaA[int(kind)], uPalmaB[int(kind)], v);
  else if (vVar >= 32.0) leaf = kind < 0.5 ? decid * 1.15 : kind < 1.5 ? mix(vec3(0.014, 0.032, 0.016), vec3(0.03, 0.055, 0.026), v) : kind < 2.5 ? mix(vec3(0.04, 0.062, 0.05), vec3(0.075, 0.10, 0.08), v) : mix(vec3(0.016, 0.035, 0.016), vec3(0.035, 0.06, 0.026), v);
  else if (kind > 4.5) { int e = int(kind); vec3 g = mix(uVerdeA[e], uVerdeB[e], v) * mix(1.0, 0.48, uCopa[e].w); leaf = mix(g, mix(mix(vec3(0.075, 0.062, 0.05), g, uLeaf.x), uOtono[e], uLeaf.y * 0.85), uCopa[e].w); }
  else leaf = kind < 0.5 ? mix(vec3(0.075, 0.088, 0.042), vec3(0.115, 0.125, 0.06), v) : kind < 1.5 ? mix(vec3(0.026, 0.040, 0.021), vec3(0.055, 0.070, 0.036), v) : kind < 2.5 ? mix(vec3(0.022, 0.043, 0.018), vec3(0.045, 0.07, 0.03), v) : decid;
  vec3 col = leaf * (0.45 + 0.7 * vAlto);
  float s = clamp((dot(N, uSunDir) + 0.6) / 1.6, 0.0, 1.0);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  vec3 c = applyFog(col * (uSunColor * s * vSol + amb), cameraPosition.y, vRel, d);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class ArbolesLejos {
  constructor({ hf, env, manifest, shadowTex, props }) {
    Object.assign(this, { hf, props }); this.group = new THREE.Group(); this.zonas = new Map(); this.cola = [];
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      uniforms: { ...env, ...props.types[3].uniforms, uCerca: { value: props.types[3].range }, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } } });
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3); this.idx = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    this.activo = true; this.stats = { trozos: 0, arboles: 0 };
  }
  sumar(key, d) { this.soltar(key); this.cola.push({ key, d, lista: null, k: 0, trozos: new Map() }); }
  soltar(key) {
    this.cola = this.cola.filter((c) => c.key !== key);
    for (const m of this.zonas.get(key) || []) { this.group.remove(m); m.geometry.dispose(); }
    this.zonas.delete(key);
  }
  _paso(c, fin) { // de a poco, hasta la hora `fin`: cada árbol pregunta su cota. Espera a que props.js termine la zona.
    const P = this.props, hf = this.hf, { x0, z0 } = c.d;
    if (!P.zoneCells.has(c.key)) return false;
    if (!c.lista) {
      c.lista = [];
      for (const ti of [3, 6, 9]) { const C = P.types[ti].cell, m = P.real[ti]; for (let i = Math.floor(x0 / C); i * C < x0 + ZONA; i++) for (let j = Math.floor(z0 / C); j * C < z0 + ZONA; j++) { const l = m.get(i * 65536 + j); if (l) c.lista.push(ti, l); } }
      return false;
    }
    for (let n = 0, mira = 16, tope = P.amount < 1 ? 600 : POR_CUADRO; c.k < c.lista.length && n < tope; c.k += 2) { // en teléfono, menos por cuadro
      const ti = c.lista[c.k], l = c.lista[c.k + 1];
      for (let k = c.dentro || 0; k < l.length; k += 5, n++) {
        if (n >= mira) { if (performance.now() > fin) { c.dentro = k; return false; } mira = n + 16; } // también a mitad de una lista larga
        const x = l[k], z = l[k + 1]; if (x < x0 || z < z0 || x >= x0 + ZONA || z >= z0 + ZONA) continue; // las celdas del borde son de dos zonas
        const y = hf.height(x, z, true); if (hf.lastW > 0.95) continue; // el mismo suelo y la misma regla que _realCell
        const i = Math.floor(x / LADO), j = Math.floor(z / LADO), id = i + ',' + j; let t = c.trozos.get(id); if (!t) c.trozos.set(id, (t = { i, j, a: [] }));
        t.a.push([x - (i + 0.5) * LADO, y - 0.15, z - (j + 0.5) * LADO, l[k + 3], Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1, l[k + 4], ti, Math.floor(l[k + 2] / 6.2831853)]);
      }
      c.dentro = 0;
    }
    return c.k >= c.lista.length;
  }
  _cierra(c, fin) { // por partes hasta la hora `fin`; las mallas se muestran todas juntas. true cuando está la zona
    c.faltan ||= [...c.trozos.values()]; c.ms ||= [];
    while (c.obra || c.faltan.length) {
      if (!c.obra) { // ordenados al azar de cada uno: así basta dibujar los primeros. Van en 256 grupos, para no ordenar miles de una vez
        const { i, j, a } = c.faltan.shift(), cubos = Array.from({ length: 256 }, () => []); for (const p of a) cubos[Math.floor(p[4] * 256)].push(p);
        c.obra = { i, j, n: a.length, cubos, q: 0, k: 0, t: new Float32Array(a.length * 4), v: new Float32Array(a.length * 4), y0: Infinity, y1: -Infinity };
      }
      const b = c.obra, { i, j, n, t, v } = b;
      while (b.q < 256) {
        for (const p of b.cubos[b.q].sort((p, q) => p[4] - q[4])) { const o = 4 * b.k++; t[o] = p[0]; t[o + 1] = p[1]; t[o + 2] = p[2]; t[o + 3] = p[3]; v[o] = p[4]; v[o + 1] = p[5]; v[o + 2] = p[6]; v[o + 3] = p[7]; b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1] + p[3] * 5); }
        b.cubos[b.q++] = null; if (performance.now() > fin) return false;
      }
      const { y0, y1 } = b, g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', this.quad); g.setIndex(this.idx); g.setAttribute('iT', new THREE.InstancedBufferAttribute(t, 4)); g.setAttribute('iV', new THREE.InstancedBufferAttribute(v, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (y0 + y1) / 2, 0), Math.hypot(LADO * 0.71, (y1 - y0) / 2) + 12);
      const m = new THREE.Mesh(g, this.mat); m.position.set((i + 0.5) * LADO, 0, (j + 0.5) * LADO); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.userData = { n, y0, y1 }; m.visible = false;
      c.ms.push(m); c.obra = null;
      if (c.faltan.length && performance.now() > fin) return false;
    }
    for (const m of c.ms) this.group.add(m);
    this.zonas.set(c.key, c.ms); return true;
  }
  update(camera) {
    const c = this.cola[0];
    if (c) { const fin = performance.now() + turno.pide('arbolesLejos', 2, 0.5); if (!c.leida) c.leida = this._paso(c, fin); if (c.leida && this._cierra(c, fin)) this.cola.shift(); }
    const p = camera.position, cerca = this.mat.uniforms.uCerca.value * 0.72; let nt = 0, na = 0;
    for (const m of this.group.children) {
      const { y0, y1 } = m.userData, dx = Math.max(0, Math.abs(m.position.x - p.x) - LADO / 2), dz = Math.max(0, Math.abs(m.position.z - p.z) - LADO / 2);
      const dy = Math.max(0, y0 - p.y, p.y - y1) * 0.7, d = Math.sqrt(dx * dx + dz * dz + dy * dy); // al árbol más cercano que pueda haber: nunca se dibujan menos de los que se ven
      const ex = Math.abs(m.position.x - p.x) + LADO / 2, ez = Math.abs(m.position.z - p.z) + LADO / 2, ey = Math.max(p.y - y0, y1 - p.y), lejos = Math.sqrt(ex * ex + ez * ez + ey * ey);
      m.visible = this.activo && d < FIN && lejos > cerca;
      if (m.visible) { const f = d < PLENO ? 1 : Math.min(1, Math.pow(PLENO / d, 1.35) * 0.85 + 0.12); m.geometry.instanceCount = Math.ceil(m.userData.n * f); nt++; na += m.geometry.instanceCount; }
    }
    this.stats.trozos = nt; this.stats.arboles = na;
  }
}
