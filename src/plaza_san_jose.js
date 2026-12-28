// Piso del centro de San José de Maipo: la Plaza de Armas (baldosa clara con fajas de adoquín y prados), la explanada de la
// iglesia, las dos calles peatonales que la bordean y las veredas de Comercio. Colores y dibujo según fotos de Wikimedia
// Commons (28757166, 33958551, 28674542); contorno de la plaza, prados y ejes de calle, © colaboradores de OpenStreetMap
// (ODbL). El ancho de las fajas y su separación son estimados en foto. Va sobre el relieve y no depende de ningún dato.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

// Metros del mundo. Contorno pavimentado: de la solera de Camino al Volcán a la de Comercio, y de la escuela y la iglesia
// (norte) al borde sur de 1 Sur.
const PISO = [[41408.9, 65428.4], [41485, 65434.8], [41497, 65435.6], [41486.9, 65539.7], [41400.1, 65531.8]];
const PRADOS = [
  [[41445.3, 65500.2], [41448.4, 65497.8], [41451.9, 65497.8], [41454.7, 65499.9], [41455.7, 65503.1], [41454.7, 65506.4], [41451.8, 65508.5], [41448, 65508.3], [41445.1, 65505.8], [41444.6, 65501.9]],
  [[41454.6, 65488.2], [41477.8, 65490.2], [41475.5, 65518], [41474.5, 65518.4], [41452, 65492.9], [41453.8, 65491]],
  [[41454, 65480.1], [41480.2, 65460.8], [41477.9, 65486.1], [41455.8, 65484.6], [41454.5, 65482.1]],
  [[41413.8, 65483.6], [41437, 65486.6], [41437.9, 65489.6], [41409.8, 65513.7]],
  [[41417.6, 65453], [41438.1, 65478.7], [41436.8, 65483.3], [41414, 65480.8], [41416.7, 65454]],
];
// Calles con calzada de hormigón, solera y vereda hasta las puertas, dos cuadras a cada lado de la plaza. Cada una es una recta
// x = x0 + p·(z − z0); hw, su semiancho; cruces, las z de las transversales.
const CALLES = [
  { x0: 41490.7, z0: 65535, p: -0.0974, hw: 3.3, cruces: [65251, 65347, 65442, 65535, 65633, 65729] },  // Comercio
  { x0: 41407.5, z0: 65403, p: -0.086, hw: 3.55, adoquin: true, cruces: [65251, 65347, 65433, 65527, 65633, 65729] },  // Camino al Volcán
];
const ZA = 65251, ZB = 65729, FONDO = 8.6; // m del eje hasta donde puede llegar una vereda
const enCalle = (c, x, z) => (x - c.x0 - c.p * (z - c.z0)) / Math.hypot(1, c.p); // distancia al eje, con signo
const ALTO_PISO = 0.08, ALTO_VEREDA = 0.14, ALTO_CALLE = 0.045, TEXEL = 0.25, GIRO = 0.093; // GIRO: rumbo de la plaza (rad)

const dentro = (P, x, z) => {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < P[i][0] + ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1])) d = !d;
  return d;
};
const X0 = Math.floor(Math.min(...PISO.map((p) => p[0]))) - 1, Z0 = Math.floor(Math.min(...PISO.map((p) => p[1]))) - 1;
const W = Math.ceil(Math.max(...PISO.map((p) => p[0]))) + 1 - X0, H = Math.ceil(Math.max(...PISO.map((p) => p[1]))) + 1 - Z0;

const VERT = /* glsl */ `
${COMMON_VERT}
attribute float tipo; // 0 piso de la plaza (con máscara), 1 vereda, 2 solera, 3 calzada, 4 bolardo
attribute vec2 calle; // en la calzada: distancia al eje y z
varying vec2 vCalle;
varying vec3 vRel, vN;
varying vec2 vXZ, vPl;
varying float vTipo;
uniform vec2 uOrigen;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vPl = position.xz; vTipo = tipo; vCalle = calle; // vPl: relativo a la esquina, con precisión
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize, uLado;
uniform sampler2D uShadow, uMascara;
varying vec3 vRel, vN;
varying vec2 vXZ, vPl, vCalle;
varying float vTipo;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
// junta de una trama de lado \`l\`; se desvanece cuando ya no cabe en un píxel
float junta(vec2 p, float l, float ancho) {
  vec2 q = p / l, f = fwidth(q), g = 0.5 - abs(fract(q) - 0.5);
  return (1.0 - smoothstep(ancho, ancho + max(f.x, f.y), min(g.x, g.y))) * (1.0 - smoothstep(0.2, 0.6, max(f.x, f.y)));
}
void main() {
  float dist = length(vRel), mancha = ruido(vXZ * 0.09) - 0.5, grano = ruido(vXZ * 1.7) - 0.5;
  float c0 = cos(${GIRO.toFixed(4)}), s0 = sin(${GIRO.toFixed(4)});
  vec2 g = vec2(c0 * vPl.x + s0 * vPl.y, -s0 * vPl.x + c0 * vPl.y);
  vec3 baldosa = vec3(0.205, 0.183, 0.150) * (1.0 + 0.14 * mancha + 0.10 * grano) * (1.0 - 0.34 * junta(g, 0.3, 0.035));
  vec3 adoquin = vec3(0.080, 0.082, 0.090) * (0.85 + 0.3 * azar(floor(g / 0.22))) * (1.0 - 0.35 * junta(g, 0.22, 0.06));
  vec3 alb = baldosa;
  if (vTipo > 3.5) alb = vec3(0.045, 0.105, 0.075) * (1.0 + 0.3 * grano);
  else if (vTipo < 0.5) {
    vec4 m = texture2D(uMascara, vPl / uLado);
    if (m.r < 0.5) discard;
    // fajas de adoquín de 0,8 m cada 4,8 m en los dos sentidos
    vec2 f = abs(mod(g, 4.8) - 2.4), a = max(fwidth(g), vec2(0.001));
    float faja = max(smoothstep(2.0 - a.x, 2.0 + a.x, f.x), smoothstep(2.0 - a.y, 2.0 + a.y, f.y));
    alb = mix(baldosa, adoquin, faja);
    if (m.g > 0.5) alb = m.b > 0.5 ? vec3(0.23, 0.22, 0.20) * (1.0 + 0.2 * grano) // solerilla de piedra del prado
      : mix(vec3(0.020, 0.040, 0.011), vec3(0.052, 0.072, 0.022), clamp(0.5 + mancha + (ruido(vXZ * 0.9) - 0.5) * 0.9 + grano * 0.7, 0.0, 1.0));
  } else if (vTipo < 1.5) { // vereda de Comercio y Camino al Volcán: pastelón gris de 40 cm, gastado
    alb = vec3(0.158, 0.150, 0.136) * (0.90 + 0.18 * azar(floor(g / 0.4)) + 0.25 * mancha + 0.2 * grano) * (1.0 - 0.3 * junta(g, 0.4, 0.03));
  } else if (vTipo < 2.5) alb = vec3(0.30, 0.29, 0.275) * (1.0 + 0.2 * mancha);
  else { // hormigón en losas de 4,5 m, con junta al medio y sin líneas pintadas; dos pasos de cebra en las esquinas de la plaza
    float volcan = step(10.0, vCalle.x), d = vCalle.x - 20.0 * volcan, z = vCalle.y - 65000.0;
    float s = vCalle.y / 4.5, a = max(fwidth(vCalle.x), 0.001), b = max(fwidth(vCalle.y), 0.001);
    float losa = azar(vec2(floor(s), step(0.0, d)));
    float surco = max(1.0 - smoothstep(0.02, 0.02 + a, abs(d)), 1.0 - smoothstep(0.02, 0.02 + b, (0.5 - abs(fract(s) - 0.5)) * 4.5));
    alb = vec3(0.108, 0.104, 0.097) * (0.88 + 0.24 * losa + 0.3 * mancha + 0.3 * grano + 0.35 * (ruido(vXZ * 0.55) - 0.5)) * (1.0 - 0.35 * surco * (1.0 - smoothstep(0.05, 0.25, max(a, b))));
    if (volcan > 0.5 && z > 425.0 && z < 540.0) { // Camino al Volcán frente a la plaza es de adoquín (visto en foto)
      vec2 q = vec2(d / 0.24, vCalle.y / 0.12); q.x += 0.5 * mod(floor(q.y), 2.0);
      vec2 f = fwidth(q), h = 0.5 - abs(fract(q) - 0.5);
      float j = max(1.0 - smoothstep(0.04, 0.04 + f.x, h.x), 1.0 - smoothstep(0.08, 0.08 + f.y, h.y)) * (1.0 - smoothstep(0.2, 0.7, max(f.x, f.y)));
      alb = vec3(0.140, 0.128, 0.112) * (0.86 + 0.28 * azar(floor(q)) * (1.0 - smoothstep(0.3, 0.9, f.y)) + 0.25 * mancha + 0.2 * grano) * (1.0 - 0.35 * j);
    }
    float cebra = max(step(436.5, z) * step(z, 439.5), step(529.0, z) * step(z, 532.0)) * (1.0 - volcan);
    float raya = smoothstep(0.25 - a, 0.25 + a, abs(fract(d) - 0.5));
    alb = mix(alb, vec3(0.42, 0.42, 0.40), cebra * (1.0 - raya) * step(abs(d), 3.0));
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// R: pavimentado; G: prado; B: solerilla (borde del prado). Con filtrado lineal el contorno queda liso.
// armas: el interior de la plaza (plaza_armas.js) trae su propio suelo; aquí queda solo lo que falta hasta las calles.
function mascara(armas) {
  const w = Math.ceil(W / TEXEL), h = Math.ceil(H / TEXEL), d = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = X0 + ((i + 0.5) / w) * W, z = Z0 + ((j + 0.5) / h) * H, k = (j * w + i) * 4;
    d[k + 3] = 255;
    if (!dentro(PISO, x, z) || (armas && armas.dentro(x, z))) continue;
    d[k] = 255;
    const p = PRADOS.find((q) => dentro(q, x, z)); if (!p) continue;
    d[k + 1] = 255;
    if (![[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => dentro(p, x + a, z + b))) d[k + 2] = 255;
  }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export class PlazaSanJose {
  constructor({ hf, env, shadowTex, manifest, props, hitos }) {
    this.hf = hf; this.props = props; this.hitos = hitos; this.group = new THREE.Group(); this.built = false;
    this.uniforms = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uLado: { value: new THREE.Vector2(W, H) }, uMascara: { value: null }, uOrigen: { value: new THREE.Vector2(X0, Z0) } };
  }
  // ¿Hay ahí, a ese lado de la calle (1, oriente; -1, poniente), una cuadra modelada (cuadra.js)? Trae su vereda desde los 4,5 m del eje: aquí solo
  // va la calzada hasta ese borde. Sin cuadras, hitos.omite no existe.
  _cuadra(c, z, s) {
    const omite = this.hitos && (s > 0 && !c.adoquin ? this.hitos.omite : this.hitos.frente); if (!omite) return false;
    const K = Math.hypot(1, c.p); return omite(c.x0 + c.p * (z - c.z0) + (5 * s) / K, z - (5 * s * c.p) / K);
  }
  // Calzada o vereda bajo (x, z): su altura sobre el relieve, o 0.
  _franja(x, z) {
    if (z < ZA || z > ZB) return 0;
    for (const c of CALLES) {
      const lado = enCalle(c, x, z), d = Math.abs(lado); if (d > FONDO) continue;
      if (this._cuadra(c, z, lado > 0 ? 1 : -1)) return d <= 4.5 ? ALTO_CALLE : 0;
      return d <= c.hw ? ALTO_CALLE : ALTO_VEREDA;
    }
    return 0;
  }
  // Para props.js: plaza y veredas (no la calzada). Los árboles que van ahí se quedan aunque el terreno esté aplanado.
  orilla(x, z) { return this.pisado(x, z) && (dentro(PISO, x, z) || this._franja(x, z) === ALTO_VEREDA); }
  // Para props.js: aquí no crecen matas ni hay piedras sueltas.
  pisado(x, z) {
    if (x < 41370 || x > 41560 || z < ZA || z > ZB) return false;
    return dentro(PISO, x, z) || this._franja(x, z) > 0;
  }
  // Altura del piso para el gato, o -Infinity.
  cota(x, z) {
    if (x < 41370 || x > 41560 || z < ZA || z > ZB) return -Infinity;
    const alto = dentro(PISO, x, z) ? ALTO_PISO : this._franja(x, z);
    return alto ? this.hf.height(x, z, true) + alto : -Infinity;
  }
  // Las puertas salen de las casas ya cargadas: se espera a las dos zonas que cubren el tramo.
  _listas() { const c = this.props && this.props.zoneCells; return !c || (c.has('10_15') && c.has('10_16')); }
  update(px, pz) {
    if (this.built || Math.hypot(px - 41450, pz - 65485) > 1100 || !this._listas()) return;
    this.built = true;
    this.uniforms.uMascara.value = mascara(this.armas);
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const pos = [], nrm = [], tipo = [], calle = [], hf = this.hf;
    const punto = (p, n, t) => { pos.push(p[0] - X0, p[1], p[2] - Z0); nrm.push(...n); tipo.push(t); calle.push(p[3] || 0, p[4] || 0); };
    const cara = (a, b, c, d, n, t) => { for (const p of [a, b, c, a, c, d]) punto(p, n, t); };
    const UP = [0, 1, 0];
    // plaza, explanada y peatonales: rejilla de 1 m que sigue el relieve; el contorno lo recorta la máscara
    const alt = new Map(), en = (i, j) => { const k = i * 1000 + j; let y = alt.get(k); if (y === undefined) alt.set(k, (y = hf.height(X0 + i, Z0 + j, true) + ALTO_PISO)); return [X0 + i, y, Z0 + j]; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (![[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].some(([a, b]) => dentro(PISO, X0 + i + a, Z0 + j + b))) continue;
      cara(en(i, j), en(i + 1, j), en(i + 1, j + 1), en(i, j + 1), UP, 0);
    }
    for (const c of CALLES) {
      const K = Math.hypot(1, c.p), lado = [1 / K, -c.p / K];
      const lugar = (z, d, dy) => { const a = c.x0 + c.p * (z - c.z0) + lado[0] * d, b = z + lado[1] * d; return [a, hf.height(a, b, true) + dy, b, d + (c.adoquin ? 20 : 0), z]; };
      const n = Math.ceil(ZB - ZA), dz = (ZB - ZA) / n;
      // calzada: tapa el asfalto y su demarcación
      for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) {
        const za = ZA + dz * k, a = -c.hw - 0.1 + ((c.hw + 0.1) * i) / 3, b = a + (c.hw + 0.1) / 3;
        cara(lugar(za, a, ALTO_CALLE), lugar(za, b, ALTO_CALLE), lugar(za + dz, b, ALTO_CALLE), lugar(za + dz, a, ALTO_CALLE), UP, 3);
      }
      for (const s of [1, -1]) for (let k = 0; k < n; k++) {
        const za = ZA + dz * k, a = s > 0 ? c.hw + 0.1 : -4.5, b = s > 0 ? 4.5 : -c.hw - 0.1; if (!this._cuadra(c, za + dz / 2, s)) continue;
        cara(lugar(za, a, ALTO_CALLE), lugar(za, b, ALTO_CALLE), lugar(za + dz, b, ALTO_CALLE), lugar(za + dz, a, ALTO_CALLE), UP, 3);
      }
      // veredas: desde la solera hasta el muro de la casa que haya detrás (a 6 m del eje si no hay ninguna)
      for (const s of [1, -1]) {
        const fondo = (z) => {
          for (let d = c.hw + 0.6; d <= FONDO; d += 0.3) { const [a, , b] = lugar(z, s * d, 0); if (this.props && this.props.buildingNear(a, b, 0.1)) return d + 0.35; }
          return 6;
        };
        let A = null;
        for (let k = 0; k <= n; k++) {
          const z = ZA + dz * k;
          if (c.cruces.some((t) => Math.abs(t - z) < 3.2) || this._cuadra(c, z, s)) { A = null; continue; }
          const f = fondo(z), m = 4, fila = [lugar(z, s * c.hw, ALTO_VEREDA), lugar(z, s * (c.hw + 0.18), ALTO_VEREDA)];
          for (let i = 1; i <= m; i++) fila.push(lugar(z, s * (c.hw + 0.18 + ((f - c.hw - 0.18) * i) / m), ALTO_VEREDA));
          const B = { fila, abajo: lugar(z, s * c.hw, 0), canto: lugar(z, s * f, -0.2) };
          if (A) {
            for (let i = 1; i < fila.length; i++) cara(A.fila[i - 1], A.fila[i], fila[i], fila[i - 1], UP, i === 1 ? 2 : 1);
            cara(A.abajo, A.fila[0], fila[0], B.abajo, [-s * lado[0], 0, -s * lado[1]], 2);
            cara(A.fila[m + 1], A.canto, B.canto, fila[m + 1], [s * lado[0], 0, s * lado[1]], 2);
          }
          A = B;
        }
      }
    }
    // bolardos de media esfera: en el borde de la plaza hacia Camino al Volcán y frente a la iglesia (vistos en foto)
    const bolardo = (x, z) => {
      const y = hf.height(x, z, true) + ALTO_PISO, R = 0.2, N = 8, anillo = (i, j) => {
        const a = (i / N) * Math.PI * 2, b = (j / 3) * (Math.PI / 2), c = Math.cos(b), s = Math.sin(b);
        return { p: [x + R * c * Math.cos(a), y + R * s, z + R * c * Math.sin(a)], n: [c * Math.cos(a), s, c * Math.sin(a)] };
      };
      for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const q = [anillo(i, j), anillo(i + 1, j), anillo(i + 1, j + 1), anillo(i, j + 1)]; for (const k of [0, 1, 2, 0, 2, 3]) punto(q[k].p, q[k].n, 4); }
    };
    for (let z = 65441; z < 65524; z += 2.2) for (const s of [-4.0, 4.0]) bolardo(41407.5 - 0.086 * (z - 65403) + s, z);
    for (let x = 41470; x < 41495; x += 2.6) bolardo(x, 65437.6 + 0.09 * (x - 41483));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('tipo', new THREE.Float32BufferAttribute(tipo, 1)); g.setAttribute('calle', new THREE.Float32BufferAttribute(calle, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.position.set(X0, 0, Z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m);
  }
}
