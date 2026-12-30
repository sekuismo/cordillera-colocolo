// Carteles: el nombre real de cada local, servicio o lugar (OpenStreetMap, data/zones/pois/, armado por
// tools/build_pois.mjs), puesto como letrero en la fachada del edificio donde está y mirando a su calle. Si ahí no
// hay edificio cargado, va en un poste al borde de la vereda (nunca en la calzada ni en el agua) y se lee por los dos lados.
// Todos los carteles cercanos se pintan en un solo lienzo (una casilla por cartel) y se dibujan con una sola malla
// instanciada: cuesta una textura y una llamada de dibujo.
import { pideDespues } from './boton.js';
import { rutaZona, sumaPoniente } from './poniente.js';
import * as THREE from 'three';
import { cartelRefugio } from './refugios.js';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { turno } from './turno.js';
import { estiloDe, rubroDe, pintaLetrero } from './letreros_estilo.js';
import { sube } from './sube.js';
import { mirones, entorno, porQueNo, deFrente } from './letreros_vista.js';

const CALLE = typeof location === 'undefined' || new URLSearchParams(location.search).get('letreros4') !== '0'; // ?letreros4=0: como antes

const ZONE = 4096, COLS = 8, ROWS = 20, CW = 256, CH = 64, MAX = 128, TOPE = 256, REACH = 230; // más casillas que carteles: los largos usan dos
// Colores de tablero y de letra según el tipo (ver build_pois.mjs); el comercio sortea entre varios, como en la calle.
const STYLE = [
  [['#f4f1e6', '#b3261e'], ['#f2c531', '#1c1b17'], ['#1f4e8c', '#ffffff'], ['#2f6b3a', '#fdfbf2'], ['#c0392b', '#fff6d8'], ['#1c1c1c', '#f2c531'], ['#ffffff', '#1f3b73']],
  [['#7a1f1a', '#f6e7c1'], ['#f3e6c4', '#5a2d0c'], ['#22343a', '#f0d28a'], ['#e8dcc0', '#8c1c13']],
  [['#16407a', '#ffffff'], ['#0f5c3a', '#ffffff'], ['#ffffff', '#16407a']],
  [['#1d5c3f', '#ffffff'], ['#f4f1e6', '#1d3f6e']],
  [['#efe6cf', '#4a2c14'], ['#4a2c14', '#efe6cf']],
  [['#5b3a1e', '#f3e3bd'], ['#2c4a34', '#f1e9cf']],
  [['#3a3d42', '#f2f2f2'], ['#e9e6dc', '#2a2a2a']],
];

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // posición relativa al ancla (xyz) y giro en Y
attribute vec3 iSC;   // ancho, alto (m) y casilla del lienzo (con medio de más: usa dos casillas)
attribute vec4 iEx;   // qué es (0 cartel, 1 caja luminosa, 2 bandera, 3 bandera luminosa, 4 toldo, 5 toldo a rayas) y el color del toldo
uniform vec3 uCamRel;
varying vec2 vUv;
varying vec4 vEx;
varying vec2 vM;
varying float vPlaca; // 1: placa baja o tablero de poste, con el texto por los dos lados
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w), x = position.x * iSC.x;
  float tela = step(3.5, iEx.x), ci = mix(1.0, 0.408, tela), si = mix(0.0, 0.913, tela), z = -position.y * iSC.y * si; // el toldo, inclinado hacia la vereda
  vec3 wp = vec3(c * x + s * z, position.y * iSC.y * ci, -s * x + c * z) + iPR.xyz;
  vN = vec3(s * ci, si, c * ci); vRel = wp - uCamRel; vEx = iEx; vM = vec2(x, position.y);
  vPlaca = step(iSC.y, 0.46);
  float q = floor(iSC.z), dos = step(0.25, iSC.z - q);
  vUv = (vec2(mod(q, ${COLS}.0), floor(q / ${COLS}.0)) + vec2(uv.x * (1.0 + dos), 1.0 - uv.y)) / vec2(${COLS}.0, ${ROWS}.0);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
// Postes de los carteles sin edificio: una caja por cartel, con la misma luz (el tablero es liso y va en gris).
const VERT_P = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // pie del poste relativo al ancla (xyz) y giro en Y
attribute float iH;
uniform vec3 uCamRel;
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w);
  vec3 p = position * vec3(0.07, iH, 0.07), wp = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPR.xyz;
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z); vRel = wp - uCamRel;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const FRAG_P = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform float uCamY;
varying vec3 vRel, vN;
void main() {
  HONDURA
  vec3 c = vec3(0.10, 0.10, 0.11) * (uSunColor * max(dot(normalize(vN), uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Cuerpo de los letreros de local: los cantos del cajón, desde el muro hasta la cara pintada.
const VERT_C = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // centro de la cara relativo al ancla (xyz) y giro en Y
attribute vec3 iSC;   // ancho, alto y fondo (m)
attribute vec3 iCol;
uniform vec3 uCamRel;
varying vec3 vRel, vN, vCol;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w);
  vec3 p = position * iSC, wp = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPR.xyz;
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z); vRel = wp - uCamRel; vCol = iCol;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const FRAG_C = FRAG_P.replace('varying vec3 vRel, vN;', 'varying vec3 vRel, vN, vCol;').replace('vec3(0.10, 0.10, 0.11)', 'vCol');
// Tamaño de un letrero de local, con la dispersión medida en 131 locales de la región con foto de calle: la mitad pasa de 3 m de ancho
// y de 1 m de alto; uno de cada cuatro, de 4,6 m. Qué local lleva cuál es sorteo fijo por su lugar.
const talla = (x, z) => {
  let h = Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663); const u = () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return ((h >>> 0) + 0.5) / 4294967296; };
  const r = Math.sqrt(-2 * Math.log(u())), a = 6.2832 * u(), n = r * Math.cos(a), m = r * Math.sin(a);
  const w = Math.min(10, Math.max(1.3, 3 * Math.exp(0.62 * n))), alto = Math.min(2, Math.max(0.5, Math.exp(0.58 * (0.58 * n + 0.815 * m))));
  return { w, h: Math.min(alto, w / 1.5), u: u() };
};
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform sampler2D tMap;
uniform float uCamY;
varying vec2 vUv;
varying float vPlaca;
varying vec3 vRel, vN;
varying vec4 vEx;
varying vec2 vM;
void main() {
  HONDURA
  vec2 q = vUv;
  if (vPlaca > 0.5) {
    if (length(vRel) < 0.9) discard; // con la cámara encima no tapa la vista
    if (!gl_FrontFacing) q.x = (2.0 * floor(q.x * ${COLS}.0) + 1.0) / ${COLS}.0 - q.x; // el reverso también se lee
  }
  float tela = step(3.5, vEx.x), dos = step(1.5, vEx.x) * (1.0 - tela); // la bandera se lee por los dos lados
  if (dos > 0.5 && !gl_FrontFacing) q.x = (2.0 * floor(q.x * 8.0) + 1.0) / 8.0 - q.x;
  vec3 col = texture2D(tMap, q).rgb, N = normalize(vN);
  if (tela > 0.5) col = vEx.x > 4.5 && fract(vM.x / 0.5) > 0.5 ? vec3(0.66, 0.65, 0.60) : vEx.yzw;
  if (!gl_FrontFacing) { if (vPlaca < 0.5 && dos + tela < 0.5) col = vec3(0.10); N = -N; } // por detrás, la plancha: nunca el texto al revés
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  float enciende = (step(0.5, vEx.x) * step(vEx.x, 1.5) + step(2.5, vEx.x) * step(vEx.x, 3.5)) * smoothstep(0.06, -0.07, uSunDir.y); // de noche brillan las cajas
  c += col * enciende * 0.75;
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const VECINO = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [4.2, 4.2], [4.2, -4.2], [-4.2, 4.2], [-4.2, -4.2]]; // un letrero con edificio encima o a 6 m no es placa de plaza
export class Signs {
  constructor({ env, hf, props }) {
    this.hf = hf; this.props = props; this.index = null; this.zones = new Map(); this.extra = []; // extra: carteles puestos a mano (pueblos.js)
    this.cv = document.createElement('canvas'); this.cv.width = COLS * CW; this.cv.height = ROWS * CH;
    this.g = this.cv.getContext('2d', { willReadFrequently: true }); // lienzo del procesador: leído desde la gráfica, cada tanda de letreros la dejaba 50 a 100 ms ocupada
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.anisotropy = 8;
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv); geo.setIndex(q.index);
    this.iPR = new THREE.InstancedBufferAttribute(new Float32Array(TOPE * 4), 4); this.iSC = new THREE.InstancedBufferAttribute(new Float32Array(TOPE * 3), 3); this.iEx = new THREE.InstancedBufferAttribute(new Float32Array(TOPE * 4), 4);
    geo.setAttribute('iPR', this.iPR); geo.setAttribute('iSC', this.iSC); geo.setAttribute('iEx', this.iEx); geo.instanceCount = 0;
    this.uniforms = { ...env, tMap: { value: this.tex }, uCamRel: { value: new THREE.Vector3() }, uCamY: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    const gp = new THREE.InstancedBufferGeometry(), bx = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    gp.setAttribute('position', bx.attributes.position); gp.setAttribute('normal', bx.attributes.normal); gp.setIndex(bx.index);
    this.pPR = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.pH = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    gp.setAttribute('iPR', this.pPR); gp.setAttribute('iH', this.pH); gp.instanceCount = 0;
    this.postes = new THREE.Mesh(gp, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT_P, fragmentShader: FRAG_P }));
    this.postes.frustumCulled = false; this.mesh.add(this.postes); // hijo del tablero: misma ancla y misma visibilidad
    const gc = new THREE.InstancedBufferGeometry(), cj = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5); // solo los cantos: la cara es el tablero y atrás está el muro
    gc.setAttribute('position', cj.attributes.position); gc.setAttribute('normal', cj.attributes.normal); gc.setIndex(Array.from(cj.index.array.slice(0, 24)));
    for (const [k, c] of [['iPR', 4], ['iSC', 3], ['iCol', 3]]) gc.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MAX * c), c)); gc.instanceCount = 0;
    this.cuerpos = new THREE.Mesh(gc, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT_C, fragmentShader: FRAG_C })); this.cuerpos.frustumCulled = false; this.mesh.add(this.cuerpos);
    this.quien = []; this.fondos = []; this.vistas = new Map(); // de qué local es cada cartel puesto y cuánto sale del muro (comercios.js)
    this.cache = new Map(); this.slots = []; this.vez = 0; this.pendientes = new Set(); this.ultima = 0;
    this.mesh.onBeforeRender = (renderer) => { if (this.obra) return; // lo pintado sube junto con los tableros nuevos
      // solo las casillas que cambiaron: subir el lienzo entero frena el juego (sube.js)
      if (this.pendientes.size > 24) { sube(renderer, this.cv, this.tex, 0, 0, true); this.pendientes.clear(); } /* muchas a la vez: sale más barato el lienzo entero de una */ let i = this.pendientes.size; for (const c of this.pendientes) { const t = c.dos ? (this.t2 ||= document.createElement('canvas')) : (this.t1 ||= document.createElement('canvas')); t.width = CW * (c.dos ? 2 : 1); t.height = CH; t.getContext('2d', { willReadFrequently: true }).drawImage(this.cv, (c.q % COLS) * CW, Math.floor(c.q / COLS) * CH, t.width, CH, 0, 0, t.width, CH); sube(renderer, t, this.tex, (c.q % COLS) * CW, Math.floor(c.q / COLS) * CH, --i === 0); }
      this.pendientes.clear();
    };
    this.foto = pideDespues(new URL('../data/letreros_foto.bin', import.meta.url)).then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).catch(() => ({})); // lo visto en la foto de cada local (tools/letreros/foto.py)
    // letreros recortados de fotos de calle (Mapillary, CC BY-SA 4.0), enderezados: se muestran tal cual (tools/letreros/imagenes.py)
    this.imgs = Promise.all([fetch(new URL('../data/letreros_img.json', import.meta.url)).then((r) => r.json()), fetch(new URL('../data/letreros_img.webp', import.meta.url)).then((r) => r.blob()).then((b) => createImageBitmap(b))])
      .then(([m, bm]) => { this.atlas = bm; return m; }).catch(() => ({}));
    this.tick = 0; this.sig = ''; this.zv = -1; this.labels = []; // labels: los mismos nombres, para quien quiera listarlos
    this.rubros = pideDespues(new URL('../data/letreros_rubro.bin', import.meta.url)).then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).catch(() => ({})); // rubro de cada local, en el orden de pois/
    fetch(new URL('../data/zones/pois/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => { this.index = sumaPoniente(new Set(l), 'pois'); }).catch(() => { this.index = new Set(); });
  }
  _load(key, ix, iz) {
    this.zones.set(key, null);
    Promise.all([fetch(new URL(rutaZona('pois', `${key}.json`), import.meta.url)).then((r) => r.json()), this.rubros, this.foto, this.imgs]).then(([list, R, F, I]) => {
      const vistos = new Map((F[key] || []).map(([x, z, bg, fg, tipo, toldo, rayas, bandera, w, h, muro, cx, cz]) => [x + '_' + z, { bg, fg, tipo, toldo, rayas, bandera, w: w / 10, h: h / 10, muro, cx: cx / 10, cz: cz / 10 }]));
      for (const [k, f] of vistos) { const r = I[key]?.[k]; if (r) { f.img = r; f.w = Math.min(9, 2.2 * r[2] / r[3]); f.h = Math.min(2.5, f.w * r[3] / r[2]); } } // con foto: hasta todo el frente (los reales lo cubren), con la proporción del letrero
      const t = R[key] && R[key].length === list.length ? R[key] : ''; // si pois/ cambió sin rehacer el archivo, se decide por el nombre
      if (this.zones.has(key)) this.zones.set(key, list.map(([n, k, x, z], i) => ({ n, k, x: x + ix * ZONE, z: z + iz * ZONE, r: t ? t.charCodeAt(i) - 48 : 0, f: vistos.get(x + '_' + z) })));
    }).catch(() => { this.zones.delete(key); });
  }
  update(dt, px, pz, camera) {
    this.uniforms.uCamRel.value.copy(camera.position).sub(this.mesh.position); this.uniforms.uCamY.value = camera.position.y;
    if (this.obra) { // se sigue rehaciendo: de una vez tomaba más de 10 ms
      const fin = performance.now() + turno.pide('letreros', 2, 0.5); let r; do r = this.obra.next(); while (!r.done && performance.now() < fin);
      if (r.done) { this.obra = null; this.alArmar?.(); this.uniforms.uCamRel.value.copy(camera.position).sub(this.mesh.position); } // el ancla cambió
      return;
    }
    if ((this.tick -= dt) > 0 || !this.index) return;
    this.tick = 1;
    const cx = Math.floor(px / ZONE), cz = Math.floor(pz / ZONE);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iz = cz + dz, key = ix + '_' + iz;
      if (Math.max(ix * ZONE - px, px - (ix + 1) * ZONE, iz * ZONE - pz, pz - (iz + 1) * ZONE) < REACH + 60 && this.index.has(key) && !this.zones.has(key)) this._load(key, ix, iz);
    }
    for (const key of this.zones.keys()) { const [ix, iz] = key.split('_').map(Number); if (Math.abs(ix - cx) > 1 || Math.abs(iz - cz) > 1) this.zones.delete(key); }
    const near = [];
    const take = (s) => { const d = Math.hypot(s.x - px, s.z - pz); if (!(d < REACH) || Math.hypot(s.x - 16588, s.z - 42099) < 1 || (this.omite && this.omite(s.x, s.z))) return; near.push({ s, d }); }; // primero la distancia: hay miles y casi todos están lejos
    for (const s of this.extra) take(s);
    // Los de OSM que caen encima de un cartel relevado a mano se omiten: es el mismo local, y manda lo leído en la calle.
    const mine = near.map((o) => o.s);
    for (const z of this.zones.values()) if (z) for (const s of z) { if (Math.abs(s.x - px) < REACH && Math.abs(s.z - pz) < REACH && !mine.some((e) => Math.abs(e.x - s.x) < 16 && Math.abs(e.z - s.z) < 16)) take(s); }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, MAX);
    // Solo se rehace si cambió el conjunto de carteles a la vista o si llegaron edificios nuevos donde apoyarlos.
    const P = this.props, zv = CALLE ? `${P.zoneVersion || 0},${P.jobs && P.jobs.length ? 1 : 0},${P.veredas ? P.veredas.rejilla.size : 0}` : P.zoneVersion || 0; // con ?letreros4 los cierros también cuentan
    const sig = near.map((o) => o.s.n + (o.s.x | 0)).join('|');
    if (sig === this.sig && zv === this.zv) return;
    this.sig = sig; this.zv = zv;
    this.obra = this._build(near.map((o) => o.s), px, pz);
  }
  // ¿Se puede plantar un poste aquí? Ni calzada, ni agua, ni dentro de un edificio.
  _seco(x, z) {
    if (this.ocupado && this.ocupado(x, z)) return false; // obras de los cerros (cumbre.js)
    const P = this.props, st = P.streets && P.streets.nearest(x, z, 30); if (st && st.d < st.hw + 0.5) return false;
    const u = P.urban && P.urban._en(x, z); if (u && u._capa(x - u.x0, z - u.z0) === 5) return false; // pileta
    if (P._cls(x, z) === 8) return false; // agua en la cobertura de suelo
    const rv = P.river && P.river.near(x, z); if (rv && rv.d < rv.hw * 1.1 + 1) return false;
    if (P.urban && (P.urban.dentro(x, z) ? !P.urban.libre(x, z, 0.3) : P.urban.edificioEn(x, z))) return false;
    return !(P.buildingNear && P.buildingNear(x, z, 0.3));
  }
  // ¿Cabe el tablero entero, de punta a punta, sin meterse en un muro?
  _holgado(x, z, yaw, w) {
    const P = this.props, U = P.urban, c = Math.cos(yaw), s = Math.sin(yaw), casa = P.buildingNear && P.buildingNear(x, z, w / 2 + 0.2);
    for (let t = -w / 2 - 0.1; t < w / 2 + 0.2; t += 0.2) for (const f of [-0.15, 0.15]) { const qx = x + c * t + s * f, qz = z - s * t + c * f; if ((U && U.edificioEn(qx, qz)) || (casa && P.buildingNear(qx, qz, 0.05))) return false; }
    return true;
  }
  // Lugar sin edificio: al borde de la vereda de su calle, del lado en que está el lugar; si no hay calle cerca, ahí
  // mismo. Devuelve { x, z, yaw } o null si no hay dónde (mejor sin cartel que uno en el aire).
  _alBorde(s, puestos, w) {
    const o = this.props.streets && this.props.streets.nearest(s.x, s.z, 40), st = o && { ...o }, cabe = (x, z, yaw) => !puestos.some((q) => Math.hypot(q.x - x, q.z - z) < 6) && this._seco(x, z) && this._holgado(x, z, yaw, w);
    if (st) {
      const { nx, nz, tx, tz, hw } = st, ex = s.x - st.px, ez = s.z - st.pz, yaw = Math.atan2(-nx, -nz);
      for (let d = hw + 1.4; d < hw + 7; d += 0.9) for (const t of [0, 2.5, -2.5, 5, -5, 9, -9, 14, -14]) { const x = ex + nx * d + tx * t, z = ez + nz * d + tz * t; if (cabe(x, z, yaw)) return { x, z, yaw }; }
      return null; // la vereda ya está llena de carteles (locales al interior de un centro comercial)
    }
    for (let d = 0; d < 26; d += 2) for (let a = 0; a < (d ? 12 : 1); a++) { const x = s.x + Math.cos(a * 0.5236) * d, z = s.z + Math.sin(a * 0.5236) * d; for (const yaw of [0, Math.PI / 2]) if (cabe(x, z, yaw)) return { x, z, yaw }; }
    return null;
  }
  // Pinta un letrero en su casilla (o en dos) con las letras en su proporción: el tablero mide `asp` veces más ancho que alto.
  // Cada letrero distinto conserva su casilla mientras se use: las sencillas son las primeras 16 filas y las dobles, las 4 últimas.
  _pinta(_, dos, e, text, asp) {
    const K = [e.img && this.atlas ? e.img.join(',') : text, e.tipo, e.bg, e.fg, e.franja, e.letra, e.mayus, e.u, Math.round(asp * 20), dos ? 2 : 1].join('|'); let c = this.cache.get(K);
    if (!c) {
      let q = -1, viejo = this.vez;
      for (let i = 0; i < (dos ? 16 : 128); i++) { const k = dos ? 128 + i * 2 : i, o = this.slots[k]; if (!o) { q = k; break; } if (o.uso < viejo) { viejo = o.uso; q = k; } }
      if (q < 0) return dos ? this._pinta(_, false, e, text, asp) : ((this.ultima = 0), 0);
      if (this.slots[q]) { this.cache.delete(this.slots[q].K); this.pendientes.delete(this.slots[q]); }
      c = this.slots[q] = { q, dos, K }; this.cache.set(K, c);
      const g = this.g, X = (q % COLS) * CW, Y = Math.floor(q / COLS) * CH, A = CH * asp;
      g.save(); g.beginPath(); g.rect(X, Y, CW * (dos ? 2 : 1), CH); g.clip(); g.translate(X, Y); g.scale((CW * (dos ? 2 : 1)) / A, 1);
      if (e.img && this.atlas) { const [u, v, w, h] = e.img; g.drawImage(this.atlas, u, v, w, h, 0, 0, A, CH); c.f = 42; } else c.f = pintaLetrero(g, A, CH, e, text); g.restore(); this.pendientes.add(c);
    }
    c.uso = this.vez; this.ultima = c.q + (c.dos ? 0.5 : 0); return c.f;
  }
  // Letrero de un local en su casa, del tamaño que se ve en las fotos: sobre la puerta, y si no cabe bajo el alero, por delante de él.
  _local(b, s, nx, nz, fondo, largo, porLargo, choca, franja) {
    const T = talla(s.x, s.z); if (s.f) { T.w = s.f.w; T.h = s.f.h; } if (franja) { T.w = Math.max(T.w, Math.min(5.5, largo - 0.3)); T.h = Math.max(0.65, Math.min(1.1, T.h)); }
    const H = b.floors * 2.9 + 0.3 + (b.floors < 2.5 ? (((b.semilla * 7.31) % 1) - 0.35) * 0.9 : 0), pie = this.hf.height(b.x, b.z, true) - 0.5, tx = nz, tz = -nx;
    const techo = pie + H + (b.alza || 0), tope = b.alza ? (b.floors > 1 ? pie + 4.35 : techo - 0.12) : b.floors > 1 ? pie + ((1.27 + 0.1 * ((b.semilla % 1) * 9.1 % 1)) * H) / b.floors - 0.05 : techo + 1.1; // bajo las ventanas del segundo piso (las cuentas del sombreador), o hasta un metro sobre el alero
    const mx = b.x + nx * fondo / 2, mz = b.z + nz * fondo / 2, t0 = (s.x - mx) * tx + (s.z - mz) * tz;
    for (const k of [1, 0.75, 0.55, 0.4]) {
      const w = Math.min(T.w, largo - 0.3) * k; if (w < 1.2) return null;
      const lim = Math.max(0, (largo - w) / 2 - 0.1), c = Math.max(-lim, Math.min(lim, t0));
      for (let i = 0; i < 60; i++) {
        const t = c + ((i + 1) >> 1) * (i & 1 ? -0.3 : 0.3); if (Math.abs(t) > lim + 0.01) continue;
        const g = Math.max(...[-0.5, 0, 0.5].map((e) => this.hf.height(mx + tx * (t + e * w) + nx * 0.5, mz + tz * (t + e * w) + nz * 0.5, true)));
        let h = s.f?.img ? Math.min(2.5, w * s.f.img[3] / s.f.img[2]) : Math.min(T.h, w / 1.5), y0 = g + 2.35 + 0.4 * T.u; if (y0 + h > tope) y0 = Math.max(g + 2.25, tope - h); if (y0 + h > tope) h = tope - y0; if (h < 0.5) return null;
        let sale = !b.alza && b.floors < 2 && y0 + h > techo - 0.06 ? fondo / 2 * (porLargo ? 0.0857 : 0.1111) + 0.14 : 0.16; // el vuelo del alero en props.js
        if (sale > 0.45 && techo - h - 0.08 >= g + 2.1) { y0 = techo - h - 0.08; sale = 0.16; }
        const x = mx + nx * sale + tx * t, z = mz + nz * sale + tz * t, yaw = Math.atan2(nx, nz);
        const tapada = franja && this.props.buildingNear && [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].some((k) => this.props.buildingNear(x + tx * w * k + nx * 0.05, z + tz * w * k + nz * 0.05, 0.02)); // la franja no atraviesa un volumen vecino
        if (!tapada && !choca(x, y0 + h / 2, z, yaw, w, h)) return { x, y: y0 + h / 2, z, yaw, w, h, sale, nx, nz, g, cabe: largo - 2 * Math.abs(t) };
      }
    }
    return null;
  }
  // Lo que rodea a un local y desde dónde se lo mira. null: está adentro (galería, fondo de un sitio) y no se fuerza.
  _vista(s) {
    const P = this.props, ver = `${P.zoneVersion || 0},${P.jobs && P.jobs.length ? 1 : 0},${P.veredas ? P.veredas.rejilla.size : 0}`;
    if (ver !== this.verVista) { this.verVista = ver; this.vistas = new Map(); this.celdas = new Map(); }
    let V = this.vistas.get(s); if (V !== undefined) return V;
    const M = mirones(P.streets, this.hf, s.x, s.z);
    V = M && M.d - M.hw <= 25 ? { M, E: entorno({ props: P, hf: this.hf, urban: P.urban, solidos: this.solidos && this.solidos() }, s.x, s.z, this.celdas) } : null;
    this.vistas.set(s, V); return V;
  }
  // Otro lugar desde donde sí se vea: en el frente a la calle de la casa (o torre) del local o de la que tiene delante; en un muro
  // del centro que mire a la calle; o sobre el cierro. Devuelve el lugar como _local, o null.
  _otroLugar(s, V, choca) {
    const { M, E } = V, T = talla(s.x, s.z); if (s.f) { T.w = s.f.w; T.h = s.f.h; }
    const ux = -M.nx, uz = -M.nz; // hacia la calle
    const libre = (x, y, z, yaw, w, h) => !choca(x, y, z, yaw, w, h) && !porQueNo(E, M, { x, y, z, yaw, w, h });
    // 1. frente de una casa o torre
    const cajas = [];
    for (const b of E.casas) {
      const ox = s.x - b.x, oz = s.z - b.z, d = Math.hypot(Math.max(Math.abs(b.c * ox - b.s * oz) - b.hx, 0), Math.max(Math.abs(b.s * ox + b.c * oz) - b.hz, 0));
      // ni torres (su caja no es el muro que se ve) ni plantas bajas y largas (de cerca su muro se hunde en el suelo, ver comercios.js)
      if (d > 14 || b.hx < 0.8 || b.hz < 0.8 || b.tipo === 'torre' || Math.max(b.hx, b.hz) > 22.5 || (Math.max(b.hx, b.hz) > 13 && b.v < 2)) continue;
      if (Math.abs((b.x - s.x) * M.tx + (b.z - s.z) * M.tz) > Math.max(b.hx, b.hz) + 6) continue; // no la del vecino de más allá
      const [nx, nz, fondo, largo, porLargo] = [[b.c, -b.s, b.hx * 2, b.hz * 2, 1], [-b.c, b.s, b.hx * 2, b.hz * 2, 1], [b.s, b.c, b.hz * 2, b.hx * 2, 0], [-b.s, -b.c, b.hz * 2, b.hx * 2, 0]].sort((p, q) => q[0] * ux + q[1] * uz - p[0] * ux - p[1] * uz)[0];
      if (nx * ux + nz * uz < 0.7) continue;
      cajas.push({ b, nx, nz, fondo, largo, porLargo, costo: d });
    }
    cajas.sort((a, b) => a.costo - b.costo);
    for (let i = 0, probadas = 0; i < cajas.length && probadas < 4; i++) {
      const { b, nx, nz, fondo, largo, porLargo } = cajas[i];
      const mx = b.x + nx * (fondo / 2 + 0.17), mz = b.z + nz * (fondo / 2 + 0.17), g = this.hf.height(mx, mz, true), yaw = Math.atan2(nx, nz);
      if (![0, -0.3, 0.3].some((k) => !porQueNo(E, M, { x: mx + nz * largo * k, y: g + 2.6, z: mz - nx * largo * k, yaw, w: 1.4, h: 0.6 }))) continue; // ese frente no se ve
      probadas++;
      const casa = { x: b.x, z: b.z, floors: Math.max(1, Math.floor(b.v)), semilla: b.v, alza: b.alza };
      const G = this._local(casa, s, nx, nz, fondo, largo, porLargo, (x, y, z, yaw2, w, h) => (x - b.x) * nx + (z - b.z) * nz - fondo / 2 > 0.45 || !libre(x, y, z, yaw2, w, h)); // nada colgando lejos del muro
      if (G) return G;
    }
    // 2. muro del centro (o de una tesela) que mire a la calle
    const muros = [];
    for (const m of E.muros) {
      const w = m.w; if (w.pano !== 1 || w.L < 1.9 || w.nx * ux + w.nz * uz < 0.7) continue;
      const t = (s.x - m.ax) * w.dx + (s.z - m.az) * w.dz, c = Math.max(0, Math.min(w.L, t)), d = Math.hypot(s.x - m.ax - w.dx * c, s.z - m.az - w.dz * c);
      if (d <= 18) muros.push({ m, t, d });
    }
    muros.sort((a, b) => a.d - b.d);
    for (const { m, t } of muros.slice(0, 5)) {
      const w = m.w, W = Math.min(T.w, 4.5, w.L - 0.2); if (W < 1.2) continue;
      const h = Math.min(T.h, W / 1.8, 0.9), lim = (w.L - W) / 2 - 0.05, c0 = Math.max(-lim, Math.min(lim, t - w.L / 2)), yaw = Math.atan2(w.nx, w.nz);
      for (let i = 0; i < 24; i++) {
        const c = w.L / 2 + c0 + ((i + 1) >> 1) * (i & 1 ? -0.5 : 0.5); if (Math.abs(c - w.L / 2) > lim + 0.01) continue;
        const x = m.ax + w.dx * c + w.nx * 0.14, z = m.az + w.dz * c + w.nz * 0.14, g = m.u.suelo(x + w.nx * 0.4, z + w.nz * 0.4), y = g + 2.55 + h / 2;
        if (y + h / 2 > m.y1 - 0.1 || !libre(x, y, z, yaw, W, h)) continue;
        return { x, y, z, yaw, w: W, h, sale: 0.12, nx: w.nx, nz: w.nz, g, cabe: W };
      }
    }
    // 3. sobre el cierro (reja, muro o portón): tablero apoyado, a la altura de la vista
    const lineas = [];
    for (const c of E.cierros) {
      if (c.y1 - c.y0 < 1.5 || Math.floor(c.v) === 7) continue;
      const cx = (c.ax + c.bx) / 2, cz = (c.az + c.bz) / 2, tx = (c.bx - c.ax) / c.largo, tz = (c.bz - c.az) / c.largo;
      if (Math.abs(tx * M.tx + tz * M.tz) < 0.85) continue;
      const lado = Math.abs((cx - s.x) * M.tx + (cz - s.z) * M.tz), fondo = (s.x - cx) * M.nx + (s.z - cz) * M.nz; // fondo: cuánto queda el local detrás del cierro
      if (lado > 8 + c.largo / 2 || fondo < -4 || fondo > 18 || (cx - M.fx) * M.nx + (cz - M.fz) * M.nz < M.hw + 0.3) continue;
      lineas.push({ c, cx, cz, tx, tz, costo: lado + Math.abs(fondo) * 0.6 });
    }
    lineas.sort((a, b) => a.costo - b.costo);
    for (const { c, cx, cz, tx, tz } of lineas.slice(0, 6)) {
      // los paños seguidos de la misma línea dan el largo disponible
      let a = -c.largo / 2, b = c.largo / 2;
      for (let v = 0; v < 2; v++) for (const q of E.cierros) {
        if (q === c || Math.abs(q.y1 - c.y1) > 0.5 || Math.floor(q.v) === 7 || Math.abs(((q.bx - q.ax) * tx + (q.bz - q.az) * tz) / q.largo) < 0.99) continue;
        const u0 = (q.ax - cx) * tx + (q.az - cz) * tz, u1 = (q.bx - cx) * tx + (q.bz - cz) * tz, fuera = Math.abs((q.ax - cx) * tz - (q.az - cz) * tx), p = Math.min(u0, u1), r = Math.max(u0, u1);
        if (fuera < 0.12 && p < b + 0.15 && r > a - 0.15) { a = Math.min(a, p); b = Math.max(b, r); }
      }
      let nx = -tz, nz = tx; if (nx * ux + nz * uz < 0) { nx = -nx; nz = -nz; }
      const W = Math.min(T.w, 3.2, b - a - 0.1); if (W < 1.1) continue;
      const h = Math.max(0.45, Math.min(T.h, W / 2.2, 0.8)), ts = (s.x - cx) * tx + (s.z - cz) * tz, ini = Math.max(a + W / 2 + 0.05, Math.min(b - W / 2 - 0.05, ts)), yaw = Math.atan2(nx, nz);
      for (let i = 0; i < 24; i++) {
        const u = ini + ((i + 1) >> 1) * (i & 1 ? -0.4 : 0.4); if (u < a + W / 2 || u > b - W / 2) continue;
        const x = cx + tx * u + nx * 0.14, z = cz + tz * u + nz * 0.14, g = this.hf.height(x + nx * 0.3, z + nz * 0.3, true);
        const y = c.y1 - h / 2 - 0.08;
        if (y - h / 2 < g + 0.7 || !libre(x, y, z, yaw, W, h)) continue;
        return { x, y, z, yaw, w: W, h, sale: 0.05, nx, nz, g, cabe: W, reja: true };
      }
    }
    return null;
  }
  // Generador: todo se escribe aparte y pasa a las mallas al final, así lo puesto se sigue viendo entero mientras tanto.
  *_build(list, px, pz) {
    const streets = this.props.streets, CA = this.cuerpos.geometry.attributes;
    const destino = [this.iPR, this.iSC, this.iEx, CA.iPR, CA.iSC, CA.iCol, this.pPR, this.pH], aparte = (this.aparte ||= destino.map((a) => a.array.slice()));
    const [P, S, EX, cPR, cSC, cCol, pPR, pH] = aparte;
    const ax = Math.round(px), az = Math.round(pz); // ancla: los carteles van relativos a ella
    this.vez++;
    let n = 0, np = 0, cas = 0, nc = 0; const puestos = [], tablas = [], quien = [], fondos = []; // cas: próxima casilla libre
    const color = new THREE.Color();
    // ¿Choca con un tablero ya puesto? Se recorre el ancho del nuevo y se mide a cada tablero que comparta altura.
    const choca = (x, y, z, yaw, w, h, suyo) => tablas.some((q) => {
      if ((suyo && q.x === suyo.x && q.z === suyo.z) || Math.abs(q.y - y) >= (q.h + h) / 2 + 0.05 || Math.hypot(q.x - x, q.z - z) > (q.w + w) / 2 + 0.3) return false;
      const c = Math.cos(yaw), si = -Math.sin(yaw), qc = Math.cos(q.yaw), qs = -Math.sin(q.yaw);
      for (let i = 0; i <= 12; i++) { const t = (i / 12 - 0.5) * w, ox = x + c * t - q.x, oz = z + si * t - q.z, k = Math.max(-q.w / 2, Math.min(q.w / 2, ox * qc + oz * qs)); if (Math.hypot(ox - qc * k, oz - qs * k) < 0.25) return true; }
      return false;
    });
    const extras = [], banderas = [], color2 = new THREE.Color();
    const pon = (x, y, z, yaw, w, h, lum) => { tablas.push({ x, y, z, yaw, w, h }); EX.fill(0, n * 4, n * 4 + 4); EX[n * 4] = lum ? 1 : 0; P[n * 4] = x - ax; P[n * 4 + 1] = y; P[n * 4 + 2] = z - az; P[n * 4 + 3] = yaw; S[n * 3] = w; S[n * 3 + 1] = h; S[n * 3 + 2] = this.ultima; cas++; n++; };
    // Cuelga un letrero de local en el lugar G: cajón (o pintado sobre el muro), bandera y toldo.
    const cuelga = (s, e, G) => {
      const { nx, nz } = G, dos = G.w / G.h > 5 && cas % COLS < COLS - 1 && cas + 2 < COLS * ROWS - (list.length - n); this._pinta(cas, dos, e, s.n, G.w / G.h);
      if (!G.reja && (e.tipo === 'pintado' || e.tipo === 'corporeas') && G.sale < 0.2) { G.x -= nx * (G.sale - 0.09); G.z -= nz * (G.sale - 0.09); G.sale = 0.09; } // pintado: sobre el muro, sin cajón
      else { cPR.set([G.x - ax, G.y, G.z - az, G.yaw], nc * 4); cSC.set([G.w, G.h, G.sale], nc * 3); color.set(e.bg); cCol.set([color.r * 0.6 + 0.03, color.g * 0.6 + 0.03, color.b * 0.6 + 0.03], nc * 3); nc++; }
      if (e.bandera && !G.reja && G.sale < 0.2) banderas.push({ ...G, e, n: s.n }); // si el letrero sale por delante del alero, ni bandera ni toldo
      if (e.toldo && !G.reja && G.sale < 0.2 && G.y - G.h / 2 - G.g >= 2.36) extras.push({ G, t: e.toldo });
      fondos[n] = G.sale; pon(G.x, G.y, G.z, G.yaw, G.w, G.h, e.lum); if (dos) cas++;
    };
    const coloca = (s) => {
      const U = this.props.urban, W = Math.min(6.4, Math.max(2.3, s.n.length * 0.27)), uf = U && U.dentro(s.x, s.z) ? U.fachada(s.x, s.z, W) : null; if (uf && uf.no) return; // fachada que en la realidad no lleva letreros
      // --- tablero: según el rubro (letreros_estilo.js); colegios, iglesias y otros, como antes
      const h = [...s.n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), st = STYLE[s.k] || STYLE[6], [bg, fg] = s.col || st[h % st.length];
      const local = s.k <= 2 && !this.extra.includes(s), E = local && (s.f || s.k < 2 || [4, 13, 15, 16].includes(rubroDe(s))) ? estiloDe(s) : null; // municipalidad, carabineros, correo: como antes
      const text = s.k === 2 || (h & 3) === 0 ? s.n.toUpperCase() : s.n, e = E || { tipo: 'plancha', bg, fg, letra: '"Arial Narrow", "Roboto Condensed", system-ui, sans-serif', peso: 700, mayus: s.k === 2 || (h & 3) === 0, u: 0.9 };
      const casilla = (asp) => this._pinta(cas, false, e, s.n, asp);
      // --- dónde va: en la fachada que da a la calle del edificio más cercano; si no hay, en un poste junto a la vereda
      const w = Math.min(6.4, Math.max(2.3, text.length * 0.27)), hgt = w * (CH / CW);
      let x = s.x, z = s.z, y = 2.5, yaw = 0;
      if (uf) { // no más ancho que su muro; si el sitio está ocupado, un piso de letreros más arriba o no va
        const w1 = Math.min(w, uf.L - 0.2), h1 = w1 * (CH / CW), y1 = [0, 1].map((r) => uf.y + r * (h1 + 0.1)).find((v) => !choca(uf.x, v, uf.z, uf.yaw, w1, h1));
        if (y1 !== undefined) { casilla(w1 / h1); if (E && E.bandera) banderas.push({ x: uf.x, y: y1, z: uf.z, yaw: uf.yaw, w: w1, h: h1, sale: 0.12, e, n: s.n }); pon(uf.x, y1, uf.z, uf.yaw, w1, h1, e.lum); }
        return;
      }
      const rf = cartelRefugio(this.refugios, this.hf, s.x, s.z, w);
      if (rf) {
        casilla(w / hgt); EX.fill(0, n * 4, n * 4 + 4); P[n * 4] = rf.x - ax; P[n * 4 + 1] = rf.y; P[n * 4 + 2] = rf.z - az; P[n * 4 + 3] = rf.yaw;
        S[n * 3] = w; S[n * 3 + 1] = hgt; S[n * 3 + 2] = this.ultima; cas++; n++; return;
      }
      const ficha = this.muro && this.muro(s.x, s.z), b = ficha || (this.props.buildingNear ? this.props.buildingNear(s.x, s.z, 9) : null), road = (b && b.calle) || (streets && streets.nearest(b ? b.x : s.x, b ? b.z : s.z, 40)); // `calle`: frente de una ficha a más de 40 m de su calle
      const dc = s.f ? Math.hypot(s.f.cx, s.f.cz) : 0;
      if (dc > 1 || (road && road.d > 0.5)) {
        const ux = dc > 1 ? -s.f.cx / dc : road.px / road.d, uz = dc > 1 ? -s.f.cz / dc : road.pz / road.d; // de la calle (o de donde se vio el letrero) hacia el edificio
        yaw = Math.atan2(-ux, -uz);
        if (b) { // pegado al muro que mira a la calle, sin pasar de su largo ni del alero; si no queda sitio, no va
          const c = Math.cos(b.rot), si = Math.sin(b.rot);
          const [nx, nz, fondo, largo, porLargo] = [[c, -si, b.L, b.W, 1], [-c, si, b.L, b.W, 1], [si, c, b.W, b.L, 0], [-si, -c, b.W, b.L, 0]].sort((p, q) => (p[0] * ux + p[1] * uz) - (q[0] * ux + q[1] * uz))[0];
          const G = !ficha && local && ((E && E.ancho && this._local(b, s, nx, nz, fondo, largo, porLargo, choca, true)) || this._local(b, s, nx, nz, fondo, largo, porLargo, choca));
          if (G) { cuelga(s, e, G); return; }
          const w1 = Math.min(w, 3, largo - 0.3); if (w1 < 1.2) return;
          const h1 = w1 * (CH / CW), alto = b.floors * 2.9 + 0.3 + (b.floors < 2.5 ? (((b.semilla * 7.31) % 1) - 0.35) * 0.9 : 0); // como en el sombreador de props.js
          const suelo = this.hf.height(b.x, b.z, true), y1 = Math.min(suelo - 0.5 + alto - h1 / 2 - 0.06, suelo + 2.75);
          const fx = b.x + nx * (fondo / 2 + 0.14), fz = b.z + nz * (fondo / 2 + 0.14), tx = nz, tz = -nx, libre = (largo - w1) / 2 - 0.1;
          const t0 = Math.max(-libre, Math.min(libre, (s.x - fx) * tx + (s.z - fz) * tz)), giro = Math.atan2(nx, nz);
          for (let i = 0; i < 80; i++) {
            const t = t0 + ((i + 1) >> 1) * (i & 1 ? -0.3 : 0.3); if (Math.abs(t) > Math.max(libre, 0) + 0.01) continue;
            if (!choca(fx + tx * t, y1, fz + tz * t, giro, w1, h1)) { casilla(w1 / h1); pon(fx + tx * t, y1, fz + tz * t, giro, w1, h1, e.lum); break; }
          }
          return;
        }
      } else if (b) { yaw = b.rot; y = 2.75; }
      else if (U && U.dentro(s.x, s.z) && !VECINO.some(([i, k]) => U.edificioEn(s.x + i, s.z + k))) { // en plena plaza, sin fachada, edificio ni calle cerca: placa baja apoyada en el suelo, no un tablero en el aire que tape el cielo
        const w1 = Math.min(w, 1), o = (U.seco && U.seco(s.x, s.z)) || [s.x, s.z];
        casilla(4); EX.fill(0, n * 4, n * 4 + 4); P[n * 4] = o[0] - ax; P[n * 4 + 1] = U.suelo(o[0], o[1]) + w1 / 8 + 0.04; P[n * 4 + 2] = o[1] - az; P[n * 4 + 3] = 0;
        S[n * 3] = w1; S[n * 3 + 1] = w1 / 4; S[n * 3 + 2] = this.ultima; cas++; n++; return;
      }
      if (!b) { // sin fachada: poste y tablero encima
        const w1 = Math.min(w, 1.8), q = this._alBorde(s, puestos, w1); if (!q) return; // la casilla la ocupa el siguiente
        puestos.push(q); const y0 = this.hf.height(q.x, q.z, true);
        pPR.set([q.x - ax, y0 - 0.2, q.z - az, q.yaw], np * 4); pH[np++] = 2.25;
        casilla(4); EX.fill(0, n * 4, n * 4 + 4); P[n * 4] = q.x - ax; P[n * 4 + 1] = y0 + 2.05 + w1 / 8; P[n * 4 + 2] = q.z - az; P[n * 4 + 3] = q.yaw;
        S[n * 3] = w1; S[n * 3 + 1] = w1 / 4; S[n * 3 + 2] = this.ultima; cas++; n++; return;
      }
      const yf = this.hf.height(x, z, true) + y; if (!choca(x, yf, z, yaw, w, hgt)) { casilla(w / hgt); pon(x, yf, z, yaw, w, hgt, e.lum); }
    };
    // Mirar qué tapa cuesta: se hace de a uno, los más cercanos primero.
    if (CALLE) for (const s of [...list].sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))) { if (s.k > 2 || this.extra.includes(s)) continue; this._vista(s); yield; }
    // Primero los que se ven donde les toca; después se mudan los que no, para que no les quiten el sitio a los que estaban bien.
    const mudan = [], dobles = [], puestosDobles = [];
    const estilo = (s) => { const h = [...s.n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), st = STYLE[s.k] || STYLE[6], [bg, fg] = s.col || st[h % st.length];
      return s.f || s.k < 2 || [4, 13, 15, 16].includes(rubroDe(s)) ? estiloDe(s) : { tipo: 'plancha', bg, fg, letra: '"Arial Narrow", "Roboto Condensed", system-ui, sans-serif', peso: 700, mayus: true, u: 0.9 }; };
    const pasa = (s, muda) => {
      quien.length = n; quien.push(s); // si este no se pone, el siguiente ocupa su lugar
      const m0 = [n, nc, cas, np, tablas.length, banderas.length, extras.length, puestos.length];
      if (!muda) coloca(s);
      if (!muda && (!CALLE || s.k > 2 || this.extra.includes(s))) return;
      const V = this._vista(s);
      // ¿Se ve desde la calle? Si no, se prueba en otra parte; si no hay dónde, queda donde estaba.
      const i = m0[0];
      if (!muda) {
        if (!V) return;
        let esquina = false; // se ve desde la calle que tiene enfrente, pero no desde la suya: se queda y lleva otro letrero a la suya
        if (n > i) { const p = { x: P[i * 4] + ax, y: P[i * 4 + 1], z: P[i * 4 + 2] + az, yaw: P[i * 4 + 3], w: S[i * 3], h: S[i * 3 + 1], dos: np > m0[3] || S[i * 3 + 1] <= 0.46 };
          const K = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)},${p.yaw.toFixed(2)}`;
          if (V.K !== K) { V.K = K; V.como = !porQueNo(V.E, V.M, p) ? 0 : deFrente(V.E, this.props.streets, this.hf, p) ? 1 : 2; } // 0 se ve, 1 solo desde la calle de enfrente, 2 no
          if (!V.como) return;
          esquina = V.como === 1; }
        if (esquina) { if (V.G === undefined) V.G = this._otroLugar(s, V, choca); if (V.G) dobles.push(s); return; }
        [n, nc, cas, np] = m0; tablas.length = m0[4]; banderas.length = m0[5]; extras.length = m0[6]; puestos.length = m0[7];
        // el lugar hallado se guarda; si no hay ninguno, queda donde estaba
        if (V.G === undefined) V.G = this._otroLugar(s, V, choca);
        if (V.G) mudan.push(s); else coloca(s);
        return;
      }
      if (V.G && choca(V.G.x, V.G.y, V.G.z, V.G.yaw, V.G.w, V.G.h)) V.G = this._otroLugar(s, V, choca); // otro llegó antes
      const G = V.G; if (!G) { coloca(s); return; }
      cuelga(s, estilo(s), { ...G });
    };
    for (const s of [...list].sort((a, b) => a.x - b.x || a.z - b.z)) { if (n >= MAX || cas >= COLS * ROWS) break; pasa(s, false); yield; } // orden fijo: al caminar no cambia cuál queda
    for (const s of mudan) { if (n >= MAX || cas >= COLS * ROWS) break; if (this.vistas.get(s)) pasa(s, true); yield; }
    quien.length = n;
    // Toldos y banderas van después de los carteles (comercios.js solo mira los primeros `quien.length`).
    let m = n;
    const agrega = (x, y, z, yaw, w, h, q, ex) => { P[m * 4] = x - ax; P[m * 4 + 1] = y; P[m * 4 + 2] = z - az; P[m * 4 + 3] = yaw; S[m * 3] = w; S[m * 3 + 1] = h; S[m * 3 + 2] = q; EX.set(ex, m * 4); m++; };
    const dentro = (x, z) => (this.props.urban && this.props.urban.edificioEn(x, z)) || (this.props.buildingNear && this.props.buildingNear(x, z, 0.05));
    for (const { G, t } of extras) { // toldo bajo el letrero, desde el muro
      if (m >= TOPE) break; yield; const x = G.x + G.nx * (0.39 - G.sale), z = G.z + G.nz * (0.39 - G.sale), y = G.y - G.h / 2 - 0.19, tx = G.nz, tz = -G.nx, w = Math.max(G.w, Math.min(2.8, G.cabe)) - 0.06; // el toldo cubre los vanos, no solo el letrero
      if ([-0.5, 0, 0.5].some((k) => dentro(x + tx * w * k + G.nx * 0.36, z + tz * w * k + G.nz * 0.36)) || choca(x, y, z, G.yaw, w, 0.24)) continue;
      color2.set(t.color); agrega(x, y, z, G.yaw, w, 0.8, 0, [t.rayas ? 5 : 4, color2.r, color2.g, color2.b]);
    }
    for (const b of banderas) { // bandera: sale del muro junto a un extremo del letrero, con el mismo nombre
      if (m >= TOPE || cas >= COLS * ROWS) break; yield;
      const bw = 0.85, bh = 0.55, nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), tx = nz, tz = -nx;
      for (const lado of b.e.u < 0.5 ? [1, -1] : [-1, 1]) {
        const ex = b.w / 2 + 0.1, mx = b.x + tx * lado * ex - nx * (b.sale + 0.35), mz = b.z + tz * lado * ex - nz * (b.sale + 0.35);
        if (!dentro(mx, mz)) continue; // sin muro detrás quedaría en el aire
        const d = 0.08 + bw / 2 - b.sale, x = b.x + tx * lado * ex + nx * d, z = b.z + tz * lado * ex + nz * d;
        const y = Math.max(b.y + b.h / 2 - bh / 2, this.hf.height(x, z, true) + 2.3 + bh / 2);
        if (y - bh / 2 > b.y + b.h / 2 || [-0.4, 0, 0.45].some((k) => dentro(x + nx * bw * k, z + nz * bw * k)) || choca(x, y, z, b.yaw + Math.PI / 2, bw, bh, b)) continue;
        if (this._pinta(cas, false, { ...b.e, franja: null }, b.n, bw / bh) < 13) break; // nombre muy largo: no se leería
        tablas.push({ x, y, z, yaw: b.yaw + Math.PI / 2, w: bw, h: bh }); agrega(x, y, z, b.yaw + Math.PI / 2, bw, bh, this.ultima, [b.e.lum ? 3 : 2, 0, 0, 0]); cas++; break;
      }
    }
    for (const s of dobles) { // el segundo letrero de un local en esquina
      const V = this.vistas.get(s); let G = V && V.G; if (!G || m >= TOPE || nc >= MAX || cas >= COLS * ROWS) continue; yield;
      if (choca(G.x, G.y, G.z, G.yaw, G.w, G.h)) G = V.G = this._otroLugar(s, V, choca); if (!G) continue;
      const e = estilo(s); this._pinta(cas, false, e, s.n, G.w / G.h); cas++;
      cPR.set([G.x - ax, G.y, G.z - az, G.yaw], nc * 4); cSC.set([G.w, G.h, G.sale], nc * 3); color.set(e.bg); cCol.set([color.r * 0.6 + 0.03, color.g * 0.6 + 0.03, color.b * 0.6 + 0.03], nc * 3); nc++;
      tablas.push({ x: G.x, y: G.y, z: G.z, yaw: G.yaw, w: G.w, h: G.h }); agrega(G.x, G.y, G.z, G.yaw, G.w, G.h, this.ultima, [e.lum ? 1 : 0, 0, 0, 0]); puestosDobles.push({ s, G });
    }
    this.extras = m - n; this.dobles = puestosDobles; quien.length = n; this.quien = quien; this.fondos = fondos;
    destino.forEach((a, i) => { a.array.set(aparte[i]); a.needsUpdate = true; });
    this.mesh.position.set(ax, 0, az);
    this.postes.geometry.instanceCount = np; this.cuerpos.geometry.instanceCount = nc;
    this.mesh.geometry.instanceCount = m; this.mesh.visible = m > 0;
  }
}
