// Capas vectoriales (ríos, lagos, caminos, senderos, frontera) pintadas sobre el terreno.
// Un DEM/imagen de 34 m no resuelve un sendero de 1,4 m, así que las líneas se rasterizan en GPU
// a 4 texturas en cascada centradas en la cámara (512 m, 4 km, 16 km y 66 km de lado) que el shader del terreno muestrea.
// La de 16 km existe por los caminos: a 2–8 km (mirando valle abajo) una ruta de 8 m necesita ~8 m por texel para leerse como línea.
import * as THREE from 'three';
import { SUELO } from './suelo_calle.js';

const SIZES = [512, 4096, 16384, 65536, 128]; // la última, la de la calle (6 cm por punto), comparte textura con la primera: una mitad cada una
export const CELL = 2048;   // m: grilla espacial para dibujar solo los tramos cercanos a cada cascada
const MAX_SEG = 400; // m: los tramos más largos se parten, así cada uno vive en una sola celda
const CHANNEL = { pav: 0, ter: 0, res: 0.2, dirt: 1, path: 1, river: 2, border: 3, ski: 4 }; // las pistas de esquí comparten el canal alfa con la frontera: 0,45 contra 1

const LINE_VERT = /* glsl */ `
attribute vec4 iSeg;  // x0, z0, x1, z1
attribute vec2 iWC;   // semiancho (m), canal
attribute float iPis; // pistas * 16 + pistas a la izquierda del eje; +256 borde y berma como hoy; +512 sin eje por defecto; +1024 sin defensas; +2048 agregada; +4096 calle de ciudad (sin línea de borde); +8192 hormigón; +16384 extremos redondos; +32768 sendero claro; +65536 calle de ciudad con banda al costado
uniform vec3 uRect;   // centro x, centro z, semilado
uniform float uTexel;
varying float vAcross, vHalf, vAlpha, vPav, vMid, vRiver;
varying vec2 vEnd;   // posición a lo largo del tramo desde su centro (m) y medio largo del tramo
varying vec4 vChan;
varying float vSinBorde;
varying float vPis, vW, vAlong; // pistas, semiancho real y metros a lo largo (fase de la línea discontinua)
varying float vHorm, vRed, vClaro, vBanda;
void main() {
  vec2 a = iSeg.xy, b = iSeg.zw;
  vec2 t = normalize(b - a + vec2(1e-5, 0.0)), n = vec2(-t.y, t.x);
  float isBorder = step(2.5, iWC.y) * step(iWC.y, 3.5);
  // Ancho mínimo de medio texel (uno para la frontera) para que la línea no parpadee de lejos; se compensa con transparencia.
  float vis = max(iWC.x, uTexel * mix(0.5, 1.0, isBorder));
  // Las rutas pavimentadas (7 m o más) llevan berma de ripio; las de una calzada, además, eje pintado.
  float borde = mod(floor(iPis / 256.0), 2.0), sinEje = mod(floor(iPis / 512.0), 2.0);
  vPav = max((1.0 - step(0.1, iWC.y)) * step(3.4, iWC.x), borde); vMid = vPav * step(iWC.x, 5.0) * (1.0 - sinEje);
  vSinBorde = mod(floor(iPis / 4096.0), 2.0); vHorm = mod(floor(iPis / 8192.0), 2.0); vRed = mod(floor(iPis / 16384.0), 2.0); vClaro = mod(floor(iPis / 32768.0), 2.0);
  vRiver = step(1.5, iWC.y) * step(iWC.y, 2.5);
  float ext = vis + uTexel + vPav * 1.6 + vRiver * (vis * 1.4 + 8.0); // el río lleva su lecho de piedras, bastante más ancho que el agua
  vec2 p = mix(a, b, position.x) + t * (position.x * 2.0 - 1.0) * vis + n * position.y * ext;
  vBanda = step(0.5, mod(floor(iPis / 65536.0), 2.0)) * step(uTexel, 0.6) * (iWC.x <= 2.6 ? 4.0 : 3.5); // ancho de la banda (suelo_calle.js)
  if (vBanda > 0.0) { ext = max(ext, vis + uTexel + vBanda); p = mix(a, b, position.x) + t * (position.x * 2.0 - 1.0) * vis + n * position.y * ext; }
  vAcross = position.y * ext; vHalf = vis;
  float hl = length(b - a) * 0.5; vEnd = vec2((position.x * 2.0 - 1.0) * (hl + vis), hl);
  vAlpha = mix(pow(iWC.x / vis, 0.6), 1.0, isBorder);
  vPis = mod(iPis, 256.0); vW = iWC.x; vAlong = dot(p, t);
  vChan = vec4(equal(vec4(floor(iWC.y + 0.5)), vec4(0.0, 1.0, 2.0, 3.0)));
  if (iWC.y > 3.5) vChan = vec4(0.0, 0.0, 0.0, 0.45);
  gl_Position = vec4((p - uRect.xy) / uRect.z, 0.0, 1.0);
}`;
const LINE_FRAG = /* glsl */ `
uniform float uTexel;
varying float vAcross, vHalf, vAlpha, vPav, vMid, vRiver;
varying vec2 vEnd;
varying vec4 vChan;
varying float vPis, vW, vAlong, vSinBorde, vHorm, vRed, vClaro, vBanda;
void main() {
  float d = abs(vAcross);
  if (vRed > 0.5) d = length(vec2(max(abs(vEnd.x) - vEnd.y, 0.0), d)); // sin puntas en las curvas cerradas
  float a = clamp((vHalf - d) / uTexel + 0.5, 0.0, 1.0) * vAlpha;
  gl_FragColor = vChan * a;
  // Canal rojo: 0–0,8 es cuánto cubre la calzada; de 0,8 a 1, el eje pintado. Canal verde: 0–0,6 es huella de tierra
  // o berma (1,5 m más ancha que la calzada); de 0,6 a 1, qué tan adentro de la calzada está el punto (0 en el borde,
  // 1 a 80 cm o más). La línea de borde la saca el shader del terreno de esa distancia: como los tramos se combinan
  // con MAX, en una curva cerrada o un cruce gana el que tiene el punto más adentro y la línea solo aparece en el
  // borde verdadero del conjunto, en vez de una franja por tramo cruzándose con las demás.
  // El eje no pasa del extremo de su tramo (los tramos se alargan medio ancho para empalmar, y esos sobrantes se cruzaban).
  float ancho = uTexel < 0.2 ? 0.08 : 0.14; // medio ancho de la línea: 16 cm donde la textura alcanza a dibujarla
  float rampa = uTexel * (uTexel < 0.2 ? 1.7 : 1.0); // un degradado de casi dos puntos: al leerla con filtro el borde sale parejo, sin dientes
  float mid = clamp((ancho - d) / rampa + 0.5, 0.0, 1.0) * min(1.0, 2.0 * ancho / uTexel) * vMid * step(abs(vEnd.x), vEnd.y + uTexel);
  // Vías anchas con pistas conocidas: separadores discontinuos (3 m de cada 8) y, si es de dos sentidos, eje continuo.
  if (vPis > 0.5 && uTexel < 0.6) {
    float n = floor(vPis / 16.0 + 0.001), eje = vPis - n * 16.0, lw = 2.0 * vW / n, u = vAcross + vW, k = floor(u / lw + 0.5);
    float centro = step(abs(k - eje), 0.5);
    mid = clamp((max(ancho, mix(0.0, 0.18, centro * step(0.2, uTexel))) - abs(u - k * lw)) / rampa + 0.5, 0.0, 1.0) * min(1.0, 2.0 * ancho / uTexel)
      * step(0.5, k) * step(k, n - 0.5) * max(centro, step(mod(vAlong, 8.0), 3.0)) * step(abs(vEnd.x), vEnd.y + uTexel);
  }
  float inside = clamp((vHalf - d) / 0.8, 0.0, 1.0) * step(uTexel, 0.3) * (1.0 - vSinBorde); // con texeles de 0,5 m (calidad liviana) no hay línea de borde
  // Canal azul: hasta 0,35 es el lecho de piedras del río; de 0,35 a 0,75, cuánta agua de río; 1 es lago o embalse.
  if (vRiver > 0.5) gl_FragColor.b = max(0.35 * clamp((vHalf * 2.4 + 8.0 - d) / max(uTexel, 3.0), 0.0, 1.0), a > 0.0 ? 0.35 + 0.4 * a : 0.0);
  // Hormigón (dato de OSM): el canal alfa lleva 9/255 en la losa y 18/255 en la junta, muy por debajo de la pista de esquí y la frontera.
  // Juntas cada 4 m a lo largo y entre pistas a lo ancho; solo se dibujan donde la textura alcanza.
  if (vHorm > 0.5 && a > 0.5) {
    float junta = 0.0;
    if (uTexel < 0.2) {
      float g = max(0.02, uTexel * 0.55), n = max(1.0, floor(vW / 1.75 + 0.5)), lw = 2.0 * vW / n, u = vAcross + vW, k = floor(u / lw + 0.5);
      junta = max(g - abs(mod(vAlong, 4.0) - 2.0), (g - abs(u - k * lw)) * step(0.5, k) * step(k, n - 0.5) - 9.0 * (1.0 - step(0.5, k) * step(k, n - 0.5)));
      junta = clamp(junta / uTexel + 0.5, 0.0, 1.0) * step(abs(vEnd.x), vEnd.y + uTexel); // sin pasar del extremo del tramo: en las curvas se cruzaban
    }
    gl_FragColor.a = max(gl_FragColor.a, (9.0 + 9.0 * junta) / 255.0);
  }
  if (vClaro > 0.5) gl_FragColor.a = max(gl_FragColor.a, a * 28.0 / 255.0);
  gl_FragColor.r *= 0.8 + 0.2 * mid;
  gl_FragColor.g = max(gl_FragColor.g * 0.6, clamp((vHalf + 1.5 - d) / uTexel + 0.5, 0.0, 1.0) * vAlpha * vPav * (0.6 + 0.4 * inside));
  // Banda al costado de la calle de ciudad: un valor bajo en verde, que ni las huellas ni las bermas usan.
  if (vBanda > 0.0 && d < vHalf + vBanda && abs(vEnd.x) <= vEnd.y + vHalf) gl_FragColor.g = max(gl_FragColor.g, vW <= 2.6 ? 0.22 : 0.32);
}`;
// Pasos de cebra y cruces con semáforo (data/cruces.bin, tools/calles/cruces.mjs): un cuadro por cruce, encima de las líneas. Borra el eje
// que pasaba por ahí y pinta barras de 50 cm, o dos líneas con su línea de detención donde hay semáforo. Solo toca el canal rojo.
const PASO_VERT = /* glsl */ `
attribute vec4 iPaso; // x, z, rumbo, semiancho
attribute float iTipo; // +1: semáforo; +2: un sentido, a favor del rumbo; +4: un sentido, en contra
uniform vec3 uRect;
varying vec2 vP; flat varying vec3 vI; // vP: metros a la derecha del eje y a lo largo; vI: semiancho, tipo y semilla
void main() {
  vec2 t = vec2(cos(iPaso.z), sin(iPaso.z)), n = vec2(-t.y, t.x); float w = iPaso.w - 0.2;
  vP = vec2((position.x * 2.0 - 1.0) * w, position.y * 4.6); vI = vec3(w, iTipo, fract(sin(dot(iPaso.xy, vec2(12.9898, 78.233))) * 43758.5453));
  gl_Position = vec4((iPaso.xy + n * vP.x + t * vP.y - uRect.xy) / uRect.z, 0.0, 1.0);
}`;
const PASO_FRAG = /* glsl */ `
uniform float uTexel; varying vec2 vP; flat varying vec3 vI;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + vI.z * 17.0) * 43758.5453); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float sem = mod(vI.y, 2.0), aFavor = step(1.5, mod(vI.y, 4.0)), contra = step(3.5, vI.y), g = uTexel * 1.4, v = abs(vP.y), L = vI.x < 4.0 ? 1.5 : 2.0; // medio largo del paso
  float barra = min((0.25 - abs(mod(vP.x + 1000.0, 1.0) - 0.5)) / g, (L - v) / g) + 0.5;
  float lineas = (0.15 - abs(v - L)) / g + 0.5;
  // Línea de detención, antes del paso para quien llega: por la derecha si la calle es de doble sentido.
  float lado = aFavor > 0.5 ? step(vP.y, 0.0) : contra > 0.5 ? step(0.0, vP.y) : step(0.15, -vP.y * vP.x) * step(0.15, abs(vP.x));
  float alto = ((0.2 - abs(v - L - 1.4)) / g + 0.5) * lado;
  float m = sem > 0.5 ? max(lineas, alto) : barra;
  if (m < 0.01 && v > L + 0.3) discard; // fuera del paso queda el eje
  float gasto = mix(0.5, 1.0, vI.z) + 0.5 * (r(vP * 1.7) - 0.5) + 0.35 * (r(vP * 6.0) - 0.5); // pintura gastada, unas más que otras
  gl_FragColor = vec4(0.8 + 0.2 * clamp(m, 0.0, 1.0) * clamp(gasto, 0.3, 1.0), 0.0, 0.0, 0.0);
}`;
// Polígonos de agua. position.y lleva el valor del canal azul: 1 para un lago, 0,75 para un polígono de río.
const FILL_VERT = /* glsl */ `
uniform vec3 uRect;
varying float vB;
void main() { vB = position.y; gl_Position = vec4((position.xz - uRect.xy) / uRect.z, 0.0, 1.0); }`;
const FILL_FRAG = /* glsl */ `varying float vB;
void main() { gl_FragColor = vec4(0.0, 0.0, vB, 0.0); }`;

export class Overlay {
  constructor(quality) {
    const res = quality.overlayRes;
    this.targets = SIZES.slice(0, 4).map((s, i) => {
      const rt = new THREE.WebGLRenderTarget(i ? res : res * 2, res, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      rt.texture.anisotropy = 4;
      return rt;
    });
    this.res = res;
    this.uniformValue = SIZES.map((s) => new THREE.Vector3(0, 0, s));
    this.centers = SIZES.map(() => [NaN, NaN]);
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.uRect = { value: new THREE.Vector3() }; this.uTexel = { value: 1 };
    const blend = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide };
    this.lineMat = new THREE.ShaderMaterial({ uniforms: { uRect: this.uRect, uTexel: this.uTexel }, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, ...blend });
    this.fillMat = new THREE.ShaderMaterial({ uniforms: { uRect: this.uRect }, vertexShader: FILL_VERT, fragmentShader: FILL_FRAG, ...blend });
    this.pasoMat = new THREE.ShaderMaterial({ uniforms: { uRect: this.uRect, uTexel: this.uTexel }, vertexShader: PASO_VERT, fragmentShader: PASO_FRAG, blending: THREE.NoBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    this.cells = []; this.pasos = []; this.interiores = [];
    this.ready = false; this.hasStreets = false;
  }

  setLines(classes, land, core) {
    // ¿Construido alrededor? Clase 5 de la cobertura en al menos 3 de las 9 celdas vecinas.
    const ciudad = (x, z) => {
      if (!land) return false;
      const i = Math.floor((x / core.sizeX) * land.w), j = Math.floor((z / core.sizeZ) * land.h);
      let n = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (i + a >= 0 && j + b >= 0 && i + a < land.w && j + b < land.h && land.data[(j + b) * land.w + i + a] === 5) n++;
      return n >= 3;
    };
    this.hasStreets = !!(classes.res && classes.res.types.length);
    const buckets = this._tramos(classes, ciudad);
    const quad = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3);
    const index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 1, 3, 2]), 1);
    let segs = 0;
    for (const [key, b] of buckets) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', quad); g.setIndex(index);
      g.setAttribute('iSeg', new THREE.InstancedBufferAttribute(new Float32Array(b.seg), 4));
      g.setAttribute('iWC', new THREE.InstancedBufferAttribute(new Float32Array(b.wc), 2));
      g.setAttribute('iPis', new THREE.InstancedBufferAttribute(new Float32Array(b.pis), 1));
      g.instanceCount = b.wc.length / 2; segs += g.instanceCount;
      const mesh = new THREE.Mesh(g, this.lineMat); mesh.frustumCulled = false;
      const [cx, cz] = key.split(',').map(Number);
      this.cells.push({ mesh, x0: cx * CELL, z0: cz * CELL });
      this.scene.add(mesh);
    }
    // Lagos y embalses: polígonos triangulados, todos en una sola malla.
    const lake = classes.lake, pos = [];
    for (let k = 0; lake && k < lake.types.length; k++) {
      const pts = [];
      for (let i = lake.offsets[k]; i < lake.offsets[k + 1]; i++) pts.push(new THREE.Vector2(lake.coords[i * 2], lake.coords[i * 2 + 1]));
      if (pts.length > 3 && pts[0].distanceToSquared(pts[pts.length - 1]) < 1) pts.pop();
      if (pts.length < 3) continue;
      const vb = lake.types[k] === 1 ? 0.75 : 1;
      for (const tri of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of tri) pos.push(pts[i].x, vb, pts[i].y);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    const lm = new THREE.Mesh(lg, this.fillMat); lm.frustumCulled = false; this.scene.add(lm);
    this.ready = true;
    this.centers.forEach((c) => (c[0] = NaN));
    return segs;
  }

  // Calles que llegan después (poniente.js). Donde la celda ya existe, se juntan; no se mueve ningún tramo.
  addLines(classes, ciudad) {
    const quad = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3);
    const index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 1, 3, 2]), 1);
    for (const [key, b] of this._tramos(classes, ciudad)) {
      const [cx, cz] = key.split(',').map(Number), k = this.cells.findIndex((c) => c.x0 === cx * CELL && c.z0 === cz * CELL);
      if (k >= 0) {
        const m = this.cells[k].mesh, geo = m.geometry, n = geo.instanceCount;
        b.seg = [...geo.attributes.iSeg.array.subarray(0, n * 4), ...b.seg]; b.wc = [...geo.attributes.iWC.array.subarray(0, n * 2), ...b.wc]; b.pis = [...geo.attributes.iPis.array.subarray(0, n), ...b.pis];
        this.scene.remove(m); geo.dispose(); this.cells.splice(k, 1);
      }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', quad); g.setIndex(index);
      g.setAttribute('iSeg', new THREE.InstancedBufferAttribute(new Float32Array(b.seg), 4));
      g.setAttribute('iWC', new THREE.InstancedBufferAttribute(new Float32Array(b.wc), 2));
      g.setAttribute('iPis', new THREE.InstancedBufferAttribute(new Float32Array(b.pis), 1));
      g.instanceCount = b.wc.length / 2;
      const mesh = new THREE.Mesh(g, this.lineMat); mesh.frustumCulled = false;
      this.cells.push({ mesh, x0: cx * CELL, z0: cz * CELL }); this.scene.add(mesh);
    }
    this.centers.forEach((c) => (c[0] = NaN));
  }

  _tramos(classes, ciudad) {
    const buckets = new Map();
    this._ciudad = ciudad;
    const put = (x0, z0, x1, z1, hw, ch, pis = 0) => {
      const key = Math.floor((x0 + x1) / 2 / CELL) + ',' + Math.floor((z0 + z1) / 2 / CELL);
      let b = buckets.get(key); if (!b) buckets.set(key, (b = { seg: [], wc: [], pis: [] }));
      b.seg.push(x0, z0, x1, z1); b.wc.push(hw, ch); b.pis.push(pis);
    };
    for (const name of Object.keys(CHANNEL)) {
      const c = classes[name]; if (!c) continue;
      const ch = CHANNEL[name], pistas = new Map();
      for (let i = 0; i < (c.pistas || []).length; i += 2) pistas.set(c.pistas[i], c.pistas[i + 1]);
      // Superficie contraria a la de la clase: tierra pintada como pavimento (0,2) o pavimento como tierra. La tierra de una calle
      // usa 0,8 y no 1: se pinta igual que un camino de tierra, pero roadside.js le mantiene sus postes.
      const otra = new Set();
      for (let i = 0, s = c.superficie || []; i < s.length; i += 3) for (let t = s[i + 1]; t < s[i + 2]; t++) otra.add(c.offsets[s[i]] + t);
      for (let k = 0; k < c.types.length; k++) {
        const hw = c.types[k] / 20; // el tipo es el ancho en decímetros
        for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
          const x0 = c.coords[i * 2], z0 = c.coords[i * 2 + 1], x1 = c.coords[i * 2 + 2], z1 = c.coords[i * 2 + 3];
          let canal = ch, pis = pistas.get(k) || 0;
          if (otra.has(i)) { canal = ch > 0.5 ? 0.2 : 0.8; if (canal > 0.5) pis &= 3072; } // en tierra no hay pistas, eje ni berma
          if (canal < 0.5 && c.hormigon && (c.hormigon[k >> 3] >> (k & 7)) & 1) pis |= 8192;
          if (canal < 0.1 && ciudad((x0 + x1) / 2, (z0 + z1) / 2)) pis |= 4096;
          if (SUELO && canal < 0.5 && hw < 7 && ciudad((x0 + x1) / 2, (z0 + z1) / 2)) pis |= 65536;
          const parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / MAX_SEG));
          for (let s = 0; s < parts; s++)
            put(x0 + ((x1 - x0) * s) / parts, z0 + ((z1 - z0) * s) / parts, x0 + ((x1 - x0) * (s + 1)) / parts, z0 + ((z1 - z0) * (s + 1)) / parts, hw, canal, pis);
        }
      }
    }
    return buckets;
  }

  // ¿Hay un cruce peatonal a menos de `r` metros?
  cercaDePaso(x, z, r) {
    for (const { x0, z0, p } of this.pasos) if (x > x0 - r && x < x0 + CELL + r && z > z0 - r && z < z0 + CELL + r) for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - x) < r && Math.abs(p[i + 1] - z) < r && Math.hypot(p[i] - x, p[i + 1] - z) < r) return true;
    return false;
  }

  // Cruces peatonales: 12 bytes cada uno (x, z en decímetros; rumbo; semiancho; tipo), ordenados por celda de 2 km.
  setPasos(buffer) {
    const D = new DataView(buffer), N = buffer.byteLength / 12, quad = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3), index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 1, 3, 2]), 1);
    const celda = (i) => [Math.floor(D.getInt32(i * 12, true) / 10 / CELL), Math.floor(D.getInt32(i * 12 + 4, true) / 10 / CELL)];
    for (let i = 0; i < N;) {
      const [cx, cz] = celda(i); let j = i + 1; for (; j < N; j++) { const [a, b] = celda(j); if (a !== cx || b !== cz) break; }
      const p = new Float32Array((j - i) * 4), t = new Float32Array(j - i);
      for (let k = i; k < j; k++) { const o = k * 12, q = (k - i) * 4; p[q] = D.getInt32(o, true) / 10; p[q + 1] = D.getInt32(o + 4, true) / 10; p[q + 2] = D.getInt16(o + 8, true) / 10000; p[q + 3] = D.getUint8(o + 10) / 10; t[k - i] = D.getUint8(o + 11); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex(index); g.setAttribute('iPaso', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iTipo', new THREE.InstancedBufferAttribute(t, 1)); g.instanceCount = j - i;
      const m = new THREE.Mesh(g, this.pasoMat); m.frustumCulled = false; m.renderOrder = 1; // después de las líneas, y solo sobre el rojo: el resto de los canales queda como estaba
      m.onBeforeRender = (r) => r.getContext().colorMask(true, false, false, false); m.onAfterRender = (r) => r.getContext().colorMask(true, true, true, true);
      this.scene.add(m); this.pasos.push({ mesh: m, x0: cx * CELL, z0: cz * CELL, p, tipo: t }); i = j;
    }
    this.centers[0][0] = this.centers[4][0] = NaN; // que se vuelvan a dibujar las dos capas donde se notan
  }

  // Calles interiores, pasillos de estacionamiento, ciclovías y senderos (data/interiores.bin, tools/calles/interiores.py): solo pintura en el
  // suelo. Van aparte del índice de calles, así que no mueven casas, árboles, cierros ni autos. Se cargan después de abrir.
  setInteriores(buffer) {
    const B = new Uint8Array(buffer), n = new DataView(buffer).getUint32(4, true); let o = 8, X = 0, Y = 0;
    const u = () => { let r = 0, s = 0, b; do { b = B[o++]; r |= (b & 127) << s; s += 7; } while (b > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
    const C = new Map(), CANAL = [0.2, 0.2, 1, 0.2, 0.2], PIS = [16384, 24576, 16384, 16384, 49152]; // asfalto, hormigón o adoquín, tierra, ciclovía, sendero o paseo pavimentado
    for (let i = 0; i < n; i++) {
      const k = u(), hw = u() / 20, m = u();
      for (let j = 0; j < m; j++) {
        const x0 = X, y0 = Y; X += z(); Y += z(); if (!j) continue;
        const L = Math.hypot(X - x0, Y - y0) * 0.2, P = Math.max(1, Math.ceil(L / MAX_SEG));
        for (let s = 0; s < P; s++) {
          const a = (x0 + ((X - x0) * s) / P) * 0.2, b = (y0 + ((Y - y0) * s) / P) * 0.2, c = (x0 + ((X - x0) * (s + 1)) / P) * 0.2, d = (y0 + ((Y - y0) * (s + 1)) / P) * 0.2;
          const cx = Math.floor((a + c) / 2 / CELL), cz = Math.floor((b + d) / 2 / CELL), key = cx * 4096 + cz; let q = C.get(key); if (!q) C.set(key, (q = { cx, cz, seg: [], wc: [], pis: [] }));
          q.seg.push(a, b, c, d); q.wc.push(hw, CANAL[k]); q.pis.push(PIS[k] | (SUELO && k < 2 && this._ciudad?.((a + c) / 2, (b + d) / 2) ? 65536 : 0));
        }
      }
    }
    const quad = new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3), index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 1, 3, 2]), 1);
    for (const q of C.values()) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex(index);
      for (const [a, v, e] of [['iSeg', q.seg, 4], ['iWC', q.wc, 2], ['iPis', q.pis, 1]]) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(v), e));
      g.instanceCount = q.pis.length; const mesh = new THREE.Mesh(g, this.lineMat); mesh.frustumCulled = false; this.scene.add(mesh); this.interiores.push({ mesh, x0: q.cx * CELL, z0: q.cz * CELL });
    }
    this.centers[0][0] = this.centers[1][0] = this.centers[4][0] = NaN;
  }

  // Re-rasteriza una cascada solo cuando la cámara se aleja 1/4 de su tamaño del centro actual.
  update(renderer, cam) {
    for (let i = 0; i < SIZES.length; i++) {
      const size = SIZES[i], snap = size / 4, c = this.centers[i];
      const cx = Math.round(cam.x / snap) * snap, cz = Math.round(cam.z / snap) * snap;
      if (this.ready && (cx !== c[0] || cz !== c[1])) {
        c[0] = cx; c[1] = cz;
        const half = size / 2, pad = MAX_SEG + 60;
        for (const cell of this.cells)
          cell.mesh.visible = cell.x0 < cx + half + pad && cell.x0 + CELL > cx - half - pad && cell.z0 < cz + half + pad && cell.z0 + CELL > cz - half - pad;
        for (const p of this.interiores) p.mesh.visible = size < 5000 && p.x0 < cx + half + pad && p.x0 + CELL > cx - half - pad && p.z0 < cz + half + pad && p.z0 + CELL > cz - half - pad;
        for (const p of this.pasos) p.mesh.visible = size < 1000 && p.x0 < cx + half + 20 && p.x0 + CELL > cx - half - 20 && p.z0 < cz + half + 20 && p.z0 + CELL > cz - half - 20;
        this.uRect.value.set(cx, cz, half); this.uTexel.value = size / this.res;
        const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
        const rt = this.targets[i % 4]; // la 0 y la 4, en su mitad
        if (i % 4 === 0) { rt.viewport.set(i ? this.res : 0, 0, this.res, this.res); rt.scissor.copy(rt.viewport); rt.scissorTest = true; }
        renderer.setRenderTarget(rt); renderer.setClearAlpha(0); renderer.clear();
        renderer.render(this.scene, this.camera);
        renderer.setRenderTarget(prevTarget); renderer.setClearAlpha(prevAlpha);
      }
      this.uniformValue[i].set(cam.x - (c[0] || 0), cam.z - (c[1] || 0), size);
    }
  }
}
