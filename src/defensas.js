// Guardavías y barreras de hormigón de autopistas y enlaces (data/defensas.bin; tools/calles/defensas.py). Van sobre la
// rasante de la calzada, con los cortes ya hechos en cruces, entradas y salidas. Dos mallas instanciadas (una por tipo): solo lo
// que está cerca de la cámara, y las alturas se calculan de a poco, por cuadros de 128 m. A pie atajan; se pasan saltando.
import { pideDespues } from './boton.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { turno } from './turno.js';

const CELDA = 128, PASO = 4, CUPO = 9000, RENUEVA = 48, PLAZO = 1.5; // m, m, piezas por tipo, m caminados para rehacer, ms por cuadro
export const ALTO = [0.75, 0.82], ANCHO = [0.08, 0.28];         // alto y medio ancho (m): guardavía, hormigón

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  vec4 q = instanceMatrix * vec4(position, 1.0);
  vec3 wp = (modelMatrix * q).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color;
  vN = normalize(instanceMatrix[0].xyz) * normal.x + vec3(0.0, normal.y, 0.0) + instanceMatrix[2].xyz * normal.z;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * q);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  HONDURA
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N; // la cara que se ve
  // ambiente menos azul y más parejo, como en los postes: el hormigón en sombra se ve gris claro, no pizarra
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.65);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Pieza tipo: x de 0 a 1 (se estira al largo), y en metros, z a lo ancho en metros.
function pieza(tipo) {
  const pos = [], nrm = [], col = [];
  const cara = (a, b, c, d, n, k) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); nrm.push(...n); col.push(...k); } };
  const tira = (y0, z0, y1, z1, k) => { const l = Math.hypot(y1 - y0, z1 - z0), ny = -(z1 - z0) / l, nz = (y1 - y0) / l; cara([0, y0, z0], [1, y0, z0], [1, y1, z1], [0, y1, z1], [0, ny, nz], k); };
  if (tipo === 0) {
    const acero = [0.30, 0.31, 0.32], poste = [0.17, 0.175, 0.18];
    // viga de doble onda
    const P = [[0.44, -0.02], [0.52, 0.06], [0.595, -0.01], [0.67, 0.06], [0.75, -0.02]];
    for (let i = 0; i < 4; i++) tira(...P[i], ...P[i + 1], acero);
    for (const x of [0.0, 0.5]) { // un poste cada 2 m
      // dos planos cruzados: se ve como poste desde cualquier lado con la mitad de triángulos
      cara([x, -0.1, -0.05], [x + 0.025, -0.1, -0.05], [x + 0.025, 0.72, -0.05], [x, 0.72, -0.05], [0, 0, 1], poste);
      cara([x + 0.012, -0.1, -0.09], [x + 0.012, -0.1, -0.02], [x + 0.012, 0.72, -0.02], [x + 0.012, 0.72, -0.09], [1, 0, 0], poste);
    }
  } else {
    const horm = [0.40, 0.38, 0.34], pie = [0.30, 0.29, 0.26];
    for (const s of [-1, 1]) { tira(-0.05, s * 0.28, 0.25, s * 0.22, pie); tira(0.25, s * 0.22, 0.82, s * 0.11, horm); }
    cara([0, 0.82, -0.11], [1, 0.82, -0.11], [1, 0.82, 0.11], [0, 0.82, 0.11], [0, 1, 0], horm);
  }
  const g = new THREE.BufferGeometry(), at = (a) => new THREE.Float32BufferAttribute(a, 3);
  g.setAttribute('position', at(pos)); g.setAttribute('normal', at(nrm)); g.setAttribute('color', at(col));
  return g;
}

// data/defensas.bin ya descomprimido → Map de celda → [x0, z0, x1, z1, tipo, ...] (piezas de 4 m o menos)
export function leer(buf) {
  const v = new DataView(buf), celdas = new Map(); let p = 8;
  for (let k = 0, n = v.getUint32(4, true); k < n; k++) {
    const tipo = v.getUint8(p), m = v.getUint16(p + 1, true); let x = v.getUint32(p + 3, true), z = v.getUint32(p + 7, true); p += 11;
    for (let i = 1; i < m; i++, p += 4) {
      const ax = x / 8, az = z / 8; x += v.getInt16(p, true); z += v.getInt16(p + 2, true);
      const dx = x / 8 - ax, dz = z / 8 - az, partes = Math.max(1, Math.ceil(Math.hypot(dx, dz) / PASO - 0.05));
      for (let s = 0; s < partes; s++) {
        const x0 = ax + dx * s / partes, z0 = az + dz * s / partes, x1 = ax + dx * (s + 1) / partes, z1 = az + dz * (s + 1) / partes;
        const c = Math.floor((x0 + x1) / 2 / CELDA) * 65536 + Math.floor((z0 + z1) / 2 / CELDA);
        let l = celdas.get(c); if (!l) celdas.set(c, (l = []));
        l.push(x0, z0, x1, z1, tipo);
      }
    }
  }
  for (const [c, l] of celdas) celdas.set(c, l.slice()); // al tamaño justo: estas listas ya no crecen
  return celdas;
}

export class Defensas {
  constructor({ hf, manifest, env, shadowTex, deck, liviano }) {
    this.hf = hf; this.deck = deck; this.R = liviano ? 260 : 450; this.celdas = null; this.hechas = new Map(); this.stats = { piezas: [0, 0], tris: 0 };
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const mat = new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.group = new THREE.Group();
    this.mallas = [0, 1].map((t) => { const m = new THREE.InstancedMesh(pieza(t), mat, CUPO); m.count = 0; m.visible = false; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; });
    this.cx = this.cz = 1e9; this.falta = false;
    pideDespues(new URL('../data/defensas.bin', import.meta.url))
      .then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null))
      .then((b) => { this.celdas = b ? leer(b) : new Map(); this.cx = 1e9; })
      .catch((e) => { console.warn('[defensas]', e); this.celdas = new Map(); });
  }

  // Las piezas de una celda ya puestas sobre el suelo: [x0, y0, z0, x1, y1, z1, tipo, ...]
  _celda(k) {
    let c = this.hechas.get(k); if (c) return c;
    const l = this.celdas.get(k); c = [];
    for (let i = 0; l && i < l.length; i += 5) {
      const [x0, z0, x1, z1] = [l[i], l[i + 1], l[i + 2], l[i + 3]], y0 = this.hf.height(x0, z0, true), y1 = this.hf.height(x1, z1, true); // la rasante de verdad, sin depender de la ventana de tallado cargada
      const d = this.deck ? this.deck((x0 + x1) / 2, (z0 + z1) / 2) : -Infinity;
      if (d > y0 - 0.5 && d < y0 + 1.5) continue; // sobre un puente ya hay baranda
      c.push(x0, y0, z0, x1, y1, z1, l[i + 4]);
    }
    this.hechas.set(k, c);
    return c;
  }

  update(camera) {
    if (!this.celdas) return;
    const x = camera.position.x, z = camera.position.z, lejos = Math.hypot(x - this.cx, z - this.cz) > RENUEVA;
    if (!lejos && !this.falta) return;
    // primero se calculan, de a poco, las celdas cercanas que faltan
    const R = this.R, cerca = [], fin = performance.now() + turno.pide('defensas', PLAZO); let falta = false;
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      const d = Math.hypot((i + 0.5) * CELDA - x, (j + 0.5) * CELDA - z), k = i * 65536 + j;
      if (d < R + CELDA * 0.7 && this.celdas.has(k)) cerca.push([d, k]);
    }
    cerca.sort((a, b) => a[0] - b[0]);
    let nuevas = 0;
    for (const [, k] of cerca) if (!this.hechas.has(k)) { if (performance.now() > fin) { falta = true; break; } this._celda(k); nuevas++; }
    this.falta = falta;
    if (!lejos && !nuevas) return;
    this.cx = x; this.cz = z;
    const n = [0, 0];
    for (const m of this.mallas) m.position.set(x, 0, z);
    for (const [, k] of cerca) {
      const c = this.hechas.get(k); if (!c) continue;
      for (let i = 0; i < c.length; i += 7) {
        const t = c[i + 6]; if (n[t] >= CUPO) continue;
        const dx = c[i + 3] - c[i], dz = c[i + 5] - c[i + 2], l = Math.hypot(dx, dz) || 1, e = this.mallas[t].instanceMatrix.array, o = n[t]++ * 16;
        e[o] = dx; e[o + 1] = c[i + 4] - c[i + 1]; e[o + 2] = dz; e[o + 3] = 0;
        e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0;
        e[o + 8] = -dz / l; e[o + 9] = 0; e[o + 10] = dx / l; e[o + 11] = 0;
        e[o + 12] = c[i] - x; e[o + 13] = c[i + 1]; e[o + 14] = c[i + 2] - z; e[o + 15] = 1;
      }
    }
    for (const t of [0, 1]) { const m = this.mallas[t]; m.count = n[t]; m.visible = n[t] > 0; m.instanceMatrix.needsUpdate = true; m.updateMatrixWorld(); }
    this.stats = { piezas: n, tris: n[0] * this.mallas[0].geometry.attributes.position.count / 3 + n[1] * this.mallas[1].geometry.attributes.position.count / 3 };
    // lo que quedó lejos se suelta
    if (this.hechas.size > 600) for (const k of this.hechas.keys()) if (Math.hypot((Math.floor(k / 65536) + 0.5) * CELDA - x, ((k % 65536) + 0.5) * CELDA - z) > R * 2) this.hechas.delete(k);
  }

  // Corrige (x, z) para que un cuerpo de radio r quede fuera; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const p = [x, z]; if (!this.celdas) return p;
    const i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      // solo las celdas que la pieza puede alcanzar
      if (x < i * CELDA - 8 || x > (i + 1) * CELDA + 8 || z < j * CELDA - 8 || z > (j + 1) * CELDA + 8 || !this.celdas.has(i * 65536 + j)) continue;
      const c = this._celda(i * 65536 + j);
      for (let k = 0; k < c.length; k += 7) {
        const ax = c[k], az = c[k + 2], ex = c[k + 3] - ax, ez = c[k + 5] - az, u = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1)));
        const dx = p[0] - ax - ex * u, dz = p[1] - az - ez * u, d = Math.hypot(dx, dz), lim = r + ANCHO[c[k + 6]];
        if (d >= lim || d < 1e-4) continue;
        const suelo = c[k + 1] + (c[k + 4] - c[k + 1]) * u;
        if (y > suelo + ALTO[c[k + 6]] || y < suelo - 1.5) continue;
        p[0] += dx / d * (lim - d); p[1] += dz / d * (lim - d);
      }
    }
    return p;
  }
}
