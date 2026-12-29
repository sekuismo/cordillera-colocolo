// Locales y equipamiento del recorrido (data/comercios.json, armado por tools/build_comercios.py): el primer piso de cada uno,
// con su zócalo, puerta, vitrina (o la cortina metálica abajo), toldo y letrero genérico sobre la puerta. Sin nombres ni logos:
// los nombres de OpenStreetMap ya los pone signs.js, y donde hay uno aquí no se repite el letrero ni se tapa. El muro no se
// guarda: se calcula cada vez sobre lo que esté dibujado (urban.js, casas de props.js, torres de city.js o teselas), y el frente
// se encaja en sus vanos para no cortar ventanas. Todo sale de un atlas fijo y una sola malla instanciada.
import { pideDespues } from './boton.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { HITOS } from './city.js';
import { antetecho, esLocal, vanosDe } from './frentes_local.js';
import { COLORES } from './letreros_estilo.js';

const REACH = 170, MAX = 1200, LOCALES = 110, G = 64;
// Por tipo: rótulo, color del letrero, color de la vitrina, palabra que delata que el nombre ya lo dice, toldo y banderín.
const TIPOS = {
  farmacia: ['Farmacia', '#1f7a45', '#dfe9e4', /farmacia/i, 0, 1], cafe: ['Café', '#6b4226', '#4a3324', /caf[eé]/i, 1, 1],
  libreria: ['Librería', '#3d3a6e', '#3b3128', /librer/i, 1, 0], colegio: ['Colegio', '#1c5a96', '#35434d', /colegio|escuela|liceo|instituto/i, 0, 1],
  bomberos: ['Bomberos', '#b3231b', '#35434d', /bomber/i, 0, 1], salud: ['Salud', '#0f7c80', '#cfdcdc', /cl[ií]nica|hospital|cesfam|consultorio|salud|m[eé]dic/i, 0, 1],
  restaurante: ['Restaurante', '#7a1f1f', '#3f2a22', /restaur/i, 1, 0], bar: ['Bar', '#23262e', '#191a1e', /\bbar\b|pub\b/i, 1, 0],
  comida: ['Comida', '#c25e12', '#5a3a1c', /sandwich|pizza|burger|comida/i, 0, 0], panaderia: ['Panadería', '#a06a1c', '#4d3820', /panader|pasteler/i, 1, 0],
  almacen: ['Almacén', '#2f6b3a', '#384038', /almac[eé]n|market|botiller/i, 1, 0], vestuario: ['Ropa', '#2b2b2b', '#c9c2b4', /ropa|moda|boutique|calzado/i, 0, 0],
  banco: ['Banco', '#16407a', '#9fb4c4', /banco/i, 0, 0], belleza: ['Peluquería', '#8a3a6b', '#cdbfc4', /peluquer|barber|belleza|sal[oó]n/i, 0, 0],
  ferreteria: ['Ferretería', '#8c3b17', '#4a463e', /ferreter/i, 0, 0],
  neutro: ['', '', '#2b2e31', /$^/, 0, 0], // rubro sin confirmar: solo puerta y vitrina o cortina
};
// Letreros y banderines en gris parejo; otro color solo si viene de una foto libre.
const GRIS = '#6f6a63';
for (const k in TIPOS) if (k !== 'neutro') TIPOS[k][1] = GRIS;
const NOMBRES = Object.keys(TIPOS);
// Atlas de 1024 × 1024: rótulos (256 × 64, uno por tipo), pictogramas (64 × 64), vitrinas (128 × 128), puertas, portón, cortina,
// toldos, colores lisos y bandera.
const AW = 1024, AH = 2048; // bajo los 1024 van las filas de colores sacados de fotos
const LISOS = ['#4b4845', '#5a5651', '#8a857d', '#a39e95', '#3f4143', '#c4bfb5', '#6b665f', '#585c60', '#97928a', '#4a4643', // muros de local, sin color
  '#3a3735', '#5c5650', '#23211f', // zócalos
  // marcos vistos en las fotos libres: aluminio, negro, blanco, madera, bronce, rojo, verde, azul gris
  '#9a9ea1', '#222427', '#e4e2dc', '#6a4427', '#5b4a36', '#8e2a22', '#2f5a45', '#3f5566'];
const MUROS = 10, ZOCALOS = 3, MARCOS = 8;
const R = {
  foto: (i) => [0, 1024 + i * 64, 256, 64], fotoIcono: (i) => [256, 1024 + i * 64, 64, 64], fotoToldo: (i) => [320, 1024 + i * 64, 256, 32],
  rotulo: (t) => [0, t * 64, 256, 64], icono: (t) => [256, t * 64, 64, 64], vitrina: (t) => (t < 15 ? [320 + (t % 5) * 128, Math.floor(t / 5) * 128, 128, 128] : [832, 384, 128, 128]), // la 15 (neutro) caería sobre las puertas
  puerta: (i) => (i < 4 ? [320 + i * 64, 384, 64, 128] : [320 + (i - 4) * 64, 528, 64, 128]), porton: [576, 384, 128, 128], cortina: [704, 384, 128, 128],
  liso: (i) => [320 + i * 16 + 4, 704, 8, 8],
  afiche: (i) => [320 + i * 72, 728, 64, 112],
  pintura: (i) => [320 + i * 16 + 4, 860, 8, 8],
};

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // posición relativa al ancla (xyz) y giro en Y
attribute vec4 iSC;   // ancho, alto (m), inclinación, 1 si por detrás se lee igual que por delante
attribute vec4 iUV;   // recorte del atlas
uniform vec3 uCamRel;
varying vec4 vUv;     // uv, borde izquierdo del recorte y su ancho
varying float vEspejo;
varying vec3 vRel, vN;
varying float vZ;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w), cp = cos(iSC.z), sp = sin(iSC.z);
  float x = position.x * iSC.x, y = position.y * iSC.y * cp, z = -position.y * iSC.y * sp;
  vec3 wp = vec3(c * x + s * z, y, -s * x + c * z) + iPR.xyz;
  vN = vec3(s * cp, sp, c * cp); vRel = wp - uCamRel; vEspejo = iSC.w;
  vUv = vec4(iUV.x + uv.x * iUV.z, iUV.y + (1.0 - uv.y) * iUV.w, iUV.x, iUV.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(wp, 1.0);
  // Los muros se adelantan en profundidad (urban.js, 0,3 %) y los de las casas la llevan por vértice: el frente, algo más,
  // y por píxel, para que no se hunda en ellos de cerca ni de lejos.
  vZ = 1.0 + gl_Position.w * 0.991;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform sampler2D tMap;
uniform float uCamY, uLogF;
varying float vZ;
varying vec4 vUv;
varying float vEspejo;
varying vec3 vRel, vN;
void main() {
  vec3 N = normalize(vN);
  float u = vUv.x;
  if (!gl_FrontFacing) { N = -N; if (vEspejo > 0.5) u = 2.0 * vUv.z + vUv.w - u; }
  vec4 t = texture2D(tMap, vec2(u, vUv.y));
  if (t.a < 0.5) discard;
  vec3 c = t.rgb * (uSunColor * max(dot(N, uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  gl_FragDepth = log2(max(1e-6, vZ)) * uLogF * 0.5;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function atlas() {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d'), blanco = '#f7f4ea';
  const caja = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disco = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  let semilla = 7; const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const icono = {
    farmacia: () => { g.fillRect(-7, -22, 14, 44); g.fillRect(-22, -7, 44, 14); },
    cafe: () => { g.fillRect(-17, -4, 28, 22); g.lineWidth = 5; g.beginPath(); g.arc(13, 6, 8, -1.6, 1.6); g.stroke(); g.lineWidth = 3; for (const x of [-11, -2, 7]) { g.beginPath(); g.moveTo(x, -10); g.quadraticCurveTo(x + 6, -15, x, -22); g.stroke(); } g.fillRect(-21, 20, 40, 4); },
    libreria: () => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 2, -12); g.quadraticCurveTo(s * 12, -20, s * 24, -15); g.lineTo(s * 24, 16); g.quadraticCurveTo(s * 12, 11, s * 2, 19); g.closePath(); g.fill(); } },
    colegio: () => { g.beginPath(); g.moveTo(-26, -5); g.lineTo(0, -23); g.lineTo(26, -5); g.closePath(); g.fill(); g.fillRect(-21, -5, 42, 28); const t = g.fillStyle; g.fillStyle = '#1c5a96'; g.fillRect(-5, 7, 10, 16); for (const x of [-16, 8]) g.fillRect(x, 2, 8, 8); g.fillStyle = t; },
    bomberos: () => { g.beginPath(); g.moveTo(2, -24); g.bezierCurveTo(6, -10, 20, -6, 17, 9); g.bezierCurveTo(14, 27, -16, 27, -18, 8); g.bezierCurveTo(-19, -3, -10, -6, -9, -14); g.bezierCurveTo(-3, -9, -3, -5, -2, -2); g.bezierCurveTo(4, -8, 4, -16, 2, -24); g.fill(); },
    salud: () => { g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-25, 2); g.lineTo(-12, 2); g.lineTo(-5, -17); g.lineTo(5, 19); g.lineTo(11, 2); g.lineTo(25, 2); g.stroke(); },
  };
  // Lo que se ve tras el vidrio, por tipo (x, y: esquina de la casilla de 128).
  const repisas = (x, y, colores, ancho, alto) => { for (const fy of [34, 66, 98]) { caja('rgba(20,16,12,0.75)', x + 8, y + fy, 112, 4); for (let px = 10; px < 116;) { const w = ancho[0] + azar() * ancho[1], h = alto[0] + azar() * alto[1]; caja(colores[(azar() * colores.length) | 0], x + px, y + fy - h, w - 1, h); px += w + 1; } } };
  const mesas = (x, y, mantel) => { for (const px of [34, 94]) { disco('rgba(255,214,140,0.85)', x + px, y + 20, 9); caja('#1d140e', x + px - 1, y, 2, 14); caja(mantel, x + px - 20, y + 78, 40, 7); caja('#140f0b', x + px - 2, y + 85, 4, 36); for (const s of [-1, 1]) { caja('#140f0b', x + px + s * 27 - 3, y + 70, 6, 34); caja('#140f0b', x + px + s * 27 - 9, y + 96, 18, 5); } } };
  const dibuja = {
    farmacia: (x, y) => repisas(x, y, ['#ffffff', '#7fb59a', '#e8e4da', '#4f8fb8', '#d8695f'], [7, 8], [10, 12]),
    cafe: (x, y) => mesas(x, y, '#d9b98a'), restaurante: (x, y) => mesas(x, y, '#f1ece0'),
    libreria: (x, y) => repisas(x, y, ['#8c3b2b', '#2f5a48', '#c9a14a', '#34496e', '#d8d0bc'], [3, 5], [18, 8]),
    salud: (x, y) => { for (let px = 0; px < 128; px += 26) caja('rgba(255,255,255,0.45)', x + px, y, 20, 128); caja('#0f7c80', x, y + 58, 128, 10); },
    bar: (x, y) => { repisas(x, y, ['#3f6b3a', '#7a4a1c', '#8a2c28', '#c9b27a'], [5, 4], [16, 8]); disco('rgba(255,170,80,0.5)', x + 64, y + 14, 12); },
    comida: (x, y) => { caja('#f2c14a', x + 10, y + 12, 108, 34); for (const px of [20, 56, 92]) { caja('#8c2f16', x + px, y + 18, 18, 14); caja('#3a2a14', x + px, y + 36, 18, 3); } caja('#2a1c10', x, y + 82, 128, 46); caja('#d8d2c2', x, y + 78, 128, 7); },
    panaderia: (x, y) => { for (const fy of [46, 82, 116]) { caja('#2b1c0e', x + 6, y + fy, 116, 5); for (let px = 18; px < 112; px += 23) { g.fillStyle = azar() < 0.5 ? '#d99a45' : '#b97428'; g.beginPath(); g.ellipse(x + px, y + fy - 8, 11, 8, 0, 0, 7); g.fill(); } } },
    almacen: (x, y) => repisas(x, y, ['#d9452c', '#f0c33c', '#3f8f4f', '#3567b0', '#f2eee2', '#e07a2a'], [6, 8], [9, 14]),
    vestuario: (x, y) => { for (const [px, c] of [[28, '#8c2f3a'], [66, '#2e3f55'], [102, '#4f6b47']]) { disco('#4a4038', x + px, y + 30, 8); g.fillStyle = c; g.beginPath(); g.moveTo(x + px - 9, y + 40); g.lineTo(x + px + 9, y + 40); g.lineTo(x + px + 16, y + 96); g.lineTo(x + px - 16, y + 96); g.fill(); caja('#4a4038', x + px - 2, y + 96, 4, 22); } },
    banco: (x, y) => { caja('#16407a', x, y + 52, 128, 9); caja('#41505c', x + 82, y + 66, 30, 62); caja('#bfe0f0', x + 87, y + 74, 20, 14); caja('#dfe6ea', x + 10, y + 96, 58, 6); },
    belleza: (x, y) => { for (const px of [34, 94]) { g.fillStyle = '#e8eef0'; g.beginPath(); g.ellipse(x + px, y + 40, 18, 27, 0, 0, 7); g.fill(); caja('#3a2630', x + px - 15, y + 80, 30, 26); caja('#3a2630', x + px - 3, y + 106, 6, 22); } },
    ferreteria: (x, y) => { for (let i = 0; i < 14; i++) { const px = 14 + (i % 5) * 24, py = 16 + Math.floor(i / 5) * 34; caja('#d8d4c8', x + px, y + py, 4, 26); caja(azar() < 0.5 ? '#c4461c' : '#2b2b2b', x + px - 6, y + py, 16, 8); } caja('#8a6a3c', x + 8, y + 108, 112, 20); },
    colegio: (x, y) => { caja('#c9d4da', x + 10, y + 24, 108, 60); }, bomberos: (x, y) => { caja('#c9d4da', x + 10, y + 24, 108, 60); },
  };
  const letrero = (k, fondo, Y) => {
    const texto = TIPOS[k][0], con = icono[k], n = parseInt(fondo.slice(1), 16);
    const tinta = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 170 ? '#2b2b2b' : blanco;
    for (const [X, w] of [[0, 256], [256, 64]]) { caja(fondo, X, Y, w, 64); g.strokeStyle = tinta; g.lineWidth = 3; g.strokeRect(X + 3, Y + 3, w - 6, 58); }
    g.fillStyle = g.strokeStyle = tinta;
    if (con) for (const x of [34, 288]) { g.save(); g.translate(x, Y + 32); if (x > 256) g.scale(0.92, 0.92); con(); g.restore(); }
    g.fillStyle = tinta; g.font = '700 36px "Arial Narrow", "Roboto Condensed", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, con ? 154 : 128, Y + 34, con ? 182 : 232);
  };
  cv.color = (i, k, fondo, toldo) => { if (toldo) { const [x, y, w, h] = R.fotoToldo(i); caja(fondo, x, y, w, h); } else letrero(k, fondo, R.foto(i)[1]); };
  NOMBRES.forEach((k, t) => {
    const [, fondo, dentro] = TIPOS[k];
    if (k !== 'neutro') letrero(k, fondo, t * 64);
    const [vx, vy] = R.vitrina(t);
    g.save(); g.beginPath(); g.rect(vx, vy, 128, 128); g.clip(); caja(dentro, vx, vy, 128, 128); if (dibuja[k]) dibuja[k](vx, vy);
    // reflejo del cielo y marco
    g.fillStyle = 'rgba(190,215,235,0.16)'; g.beginPath(); g.moveTo(vx, vy + 70); g.lineTo(vx + 70, vy); g.lineTo(vx + 108, vy); g.lineTo(vx, vy + 108); g.fill();
    g.strokeStyle = '#1b1c1f'; g.lineWidth = 8; g.strokeRect(vx + 4, vy + 4, 120, 120); g.restore();
  });
  // puertas: madera, vidrio con aluminio, fierro negro y madera de dos hojas (colegio)
  [['#6a4427', '#4d3019'], ['#aeb6bc', '#33444f'], ['#222427', '#3b4a52'], ['#7a4f2a', '#54351c'], ['#e4e2dc', '#3b4a52'], ['#8e2a22', '#33444f'], ['#2f5a45', '#33444f'], ['#5b4a36', '#2f3438']].forEach(([marco, hoja], i) => {
    const [x, y, w, h] = R.puerta(i); caja(marco, x, y, w, h); caja(hoja, x + 5, y + 5, w - 10, h - 5);
    if (i === 1 || i === 2 || i > 3) { caja('rgba(190,215,235,0.22)', x + 9, y + 10, w - 18, 56); caja(marco, x + 5, y + 74, w - 10, 5); }
    else for (const py of [14, 70]) { caja(marco, x + 12, y + py, w - 24, 44); caja(hoja, x + 15, y + py + 3, w - 30, 38); }
    if (i === 3) caja('#2a1a0d', x + w / 2 - 1, y + 5, 3, h - 5);
    disco('#d8c48a', x + (i === 3 ? w / 2 - 7 : w - 13), y + 70, 3);
  });
  { const [x, y] = R.porton; caja('#5a5854', x, y, 128, 128); for (let py = 8; py < 128; py += 14) caja('#46443f', x, y + py, 128, 3); caja('#d8d4c8', x + 62, y, 4, 128); for (const px of [14, 82]) caja('#c9d4da', x + px, y + 24, 32, 16); }
  { const [x, y] = R.cortina; caja('#83878b', x, y, 128, 128); for (let py = 0; py < 128; py += 8) { caja('#5d6165', x, y + py, 128, 3); caja('#a2a6a9', x, y + py + 3, 128, 1); } caja('#3a3c3f', x, y, 128, 6); caja('#4a4d50', x + 58, y + 112, 12, 6); }
  LISOS.forEach((c, i) => caja(c, 320 + i * 16, 700, 16, 16));
  COLORES.forEach((c, i) => caja(c, 320 + i * 16, 856, 16, 16)); // muro pintado visto en foto
  // afiches: manchas de color y rayas, sin texto ni marcas
  [['#f4f2ea', '#c8261e', '#2a2a2a'], ['#f4c20d', '#1d3f7a', '#161616'], ['#c8261e', '#f4f2ea', '#f4c20d'], ['#1d5ca8', '#f4f2ea', '#f4c20d']].forEach(([f, a, b], i) => {
    const [x, y, w, h] = R.afiche(i); caja(f, x, y, w, h); caja(a, x + 6, y + 8, w - 12, 18); disco(a, x + (i & 1 ? 40 : 24), y + 54, 18); caja(b, x + 8, y + 82, w - 16, 5); caja(b, x + 8, y + 94, w - 28, 4);
  });
  return cv;
}

// Rubro de un local de OpenStreetMap: por su nombre; si no lo dice, comida para los de comida y sin rubro para el resto.
// De los servicios, solo farmacias y bancos tienen frente de local; una clínica, un cuartel o una oficina pública no.
const rubro = ({ n, k }) => {
  if (k === 2) return TIPOS.farmacia[3].test(n) || /\bsalcobrand|cruz verde|dr\.? ?simi/i.test(n) ? 'farmacia' : /\bbanco|bancoestado|santander|scotiabank|\bbci\b|ita[uú]\b/i.test(n) ? 'banco' : null;
  for (const t of ['cafe', 'libreria', 'bar', 'panaderia', 'almacen', 'vestuario', 'belleza', 'ferreteria', 'comida', 'restaurante']) if (TIPOS[t][3].test(n)) return t;
  return k === 1 ? 'restaurante' : k === 0 ? 'neutro' : null;
};
export class Comercios {
  constructor({ env, hf, props, urban, manifest, skyline, signs }) {
    Object.assign(this, { hf, props, urban, signs, locales: [], nombres: [], nv: 0, sig: '', tick: 0, cache: new Map(), version: '' });
    const tex = new THREE.CanvasTexture(atlas()); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8;
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv); geo.setIndex(q.index);
    for (const k of ['iPR', 'iSC', 'iUV']) geo.setAttribute(k, (this[k] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)));
    geo.instanceCount = 0;
    this.uniforms = { ...env, tMap: { value: tex }, uCamRel: { value: new THREE.Vector3() }, uCamY: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    // Las torres de fuera del centro (city.js) no tienen consulta propia: se indexan aquí, igual que las dibuja.
    this.torres = new Map();
    const X = (lon) => (lon - manifest.core.west) * manifest.mPerDegLon, Z = (lat) => (manifest.core.north - lat) * manifest.mPerDegLat;
    for (const [x, z, L, W, a, floors] of skyline || []) {
      if ((urban && urban.dentro(x, z)) || HITOS.some((k) => Math.hypot(X(k.lon) - x, Z(k.lat) - z) < 45)) continue;
      const k = Math.floor(x / G) * 65536 + Math.floor(z / G); let l = this.torres.get(k); if (!l) this.torres.set(k, (l = []));
      l.push({ x, z, L, W, rot: -a / 1000, floors });
    }
    // Se anota qué letreros con nombre puso signs.js, para no repetirlos ni taparlos.
    signs.alArmar = () => { this.nombres = signs.quien; this.nv++; };
    pideDespues(new URL('../data/comercios.json', import.meta.url)).then((r) => r.json()).then(({ tipos, p }) => {
      let n = 0; const pinta = (k, color, toldo) => { tex.image.color(n, k, color, toldo); return n++; };
      this.locales = p.map(([x, z, t, color, toldo]) => ({ x, z, k: t < 0 ? 'neutro' : tipos[t], foto: color ? pinta(tipos[t], color) : -1, tela: toldo ? pinta(tipos[t], toldo, true) : -1 }));
      tex.needsUpdate = true; this.sig = '';
    }).catch(() => {});
  }

  // Los locales con nombre de OpenStreetMap (los mismos de los letreros) que no están ya en la lista del recorrido ni en la ciudad a nivel de calle.
  _osm(px, pz) {
    const o = [], U = this.urban; this.deZona ||= new Map();
    for (const [key, l] of this.signs.zones) {
      if (!l) continue; let z = this.deZona.get(key);
      if (!z || z.de !== l) this.deZona.set(key, (z = { de: l, locales: l.map((e) => ({ x: Math.round(e.x), z: Math.round(e.z), k: rubro(e), foto: -1, tela: -1, osm: e })).filter((s) => s.k && !this.locales.some((t) => Math.abs(t.x - s.x) < 12 && Math.abs(t.z - s.z) < 12)) }));
      for (const s of z.locales) if (Math.abs(s.x - px) < REACH && Math.abs(s.z - pz) < REACH && !(U && U.dentro(s.x, s.z))) o.push(s);
    }
    for (const key of this.deZona.keys()) if (!this.signs.zones.has(key)) this.deZona.delete(key);
    return o;
  }
  update(dt, px, pz, camera) {
    this.uniforms.uCamRel.value.copy(camera.position).sub(this.mesh.position); this.uniforms.uCamY.value = camera.position.y;
    if ((this.tick -= dt) > 0 || !this.locales.length) return;
    this.tick = 0.5;
    const version = `${this.props.zoneVersion || 0},${this.urban ? this.urban.zonas.length : 0},${this.props.veredas ? this.props.veredas.rejilla.size : 0}`; // llegaron o se fueron edificios
    if (version !== this.version) { this.version = version; this.cache.clear(); }
    const sig = `${Math.round(px / 30)},${Math.round(pz / 30)},${version},${this.nv}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const near = [];
    for (const s of this.locales.concat(this._osm(px, pz))) { const d = Math.hypot(s.x - px, s.z - pz); if (d < REACH) near.push({ s, d }); }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, LOCALES);
    this._build(near.map((o) => o.s), px, pz);
  }

  // Casas (props.js) y torres (city.js) cuya planta está a menos de `max` metros.
  _cajas(x, z, max) {
    const o = [], Rm = max + 40, T = this.props.teselas, mira = (m, C, f) => { if (!m) return; for (let i = Math.floor((x - Rm) / C); i <= Math.floor((x + Rm) / C); i++) for (let j = Math.floor((z - Rm) / C); j <= Math.floor((z + Rm) / C); j++) { const l = m.get(i * 65536 + j); if (l) f(l); } };
    const toma = (b) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), ox = x - b.x, oz = z - b.z; if (Math.hypot(Math.max(Math.abs(c * ox - s * oz) - b.L / 2, 0), Math.max(Math.abs(s * ox + c * oz) - b.W / 2, 0)) < max) o.push(b); };
    mira(this.props.real && this.props.real[5], this.props.real ? this.props.types[5].cell : 1, (l) => {
      for (let k = 0; k < l.length; k += 5) {
        const q = -l[k + 3], L = Math.floor(q / 1000), b = { x: l[k], z: l[k + 1], rot: l[k + 2], L: L * 0.1, W: (q - L * 1000) * 0.1, v: l[k + 4], casa: true };
        if (q > 0 && !(T && T.ocupa(b.x, b.z, b.L, b.W, b.rot))) toma(b); // donde hay tesela, la casa no se dibuja
      }
    });
    mira(this.torres, G, (l) => { for (const b of l) toma(b); });
    return o;
  }
  _pavimento(x, z) { // ¿ese suelo es de baldosa? En la ciudad a nivel de calle, o sobre una vereda (no su franja ni el antejardín)
    if (this.urban && this.urban.dentro(x, z)) return true;
    const V = this.props.veredas, p = V && V.en(x, z);
    return !!p && p.s >= p.franja - 0.1 && p.s <= p.franja + p.vereda + 0.3;
  }
  _adentro(x, z) { // ¿ese punto cae dentro de algún edificio? (lo que se ponga ahí quedaría escondido)
    const u = this.urban;
    if (u && u.edificioEn(x, z)) return true;
    return this._cajas(x, z, 0.01).length > 0;
  }

  _cruza([px, pz], [qx, qz]) { // ¿el tramo p-q atraviesa un muro de urban.js? (su huella en grilla es muy gruesa para esto)
    for (const u of this.urban ? this.urban.zonas : []) {
      if (!u.dentro(px, pz)) continue;
      const lx = px - u.x0, lz = pz - u.z0, rx = qx - px, rz = qz - pz;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const m of u.segs.get((Math.floor(lz / 8) + j) * 4096 + Math.floor(lx / 8) + i) || []) {
        const den = rx * m.dz - rz * m.dx; if (Math.abs(den) < 1e-6) continue;
        const ox = m.ax - lx, oz = m.az - lz, t = (ox * m.dz - oz * m.dx) / den, k = (ox * rz - oz * rx) / den;
        if (t >= 0 && t <= 1 && k >= 0 && k <= m.L) return true;
      }
    }
    return false;
  }
  // Cuánto hay que subir una pieza para que ninguna punta de su borde quede a menos de `libre` metros del suelo que tiene debajo.
  _falta(x, y, z, yaw, w, h, libre = 2.01, incl = 0) {
    const U = this.urban, c = Math.cos(yaw), s = Math.sin(yaw); let f = 0;
    for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) for (const b of [-0.5, 0.5]) {
      const lx = a * w, lz = -b * h * Math.sin(incl), px = x + c * lx + s * lz, pz = z - s * lx + c * lz;
      f = Math.max(f, libre - (y + b * h * Math.cos(incl) - (U && U.dentro(px, pz) ? U.suelo(px, pz) : this.hf.height(px, pz, true))));
    }
    return f;
  }

  // Muros donde podría ir un local, del más cercano al más lejano: punto de partida a, dirección d, largo L, normal n, t (dónde
  // cae el local), los módulos en que se puede encajar un frente ([desde, hasta] sobre el muro) y hasta qué altura.
  _muros(s) {
    let o = this.cache.get(s); if (o) return o;
    const max = s.k === 'colegio' ? 60 : 28, U = this.urban; o = [];
    for (const u of U ? U.zonas : []) {
      if (s.x < u.x0 - max || s.x > u.x1 + max || s.z < u.z0 - max || s.z > u.z1 + max) continue;
      const lx = s.x - u.x0, lz = s.z - u.z0, vistos = new Set();
      for (let j = Math.floor((lz - max) / 8); j <= Math.floor((lz + max) / 8); j++) for (let i = Math.floor((lx - max) / 8); i <= Math.floor((lx + max) / 8); i++) for (const w of u.segs.get(j * 4096 + i) || []) {
        if (vistos.has(w) || w.pano !== 1 || w.L < 1.9) continue; vistos.add(w);
        const t = (lx - w.ax) * w.dx + (lz - w.az) * w.dz, c = Math.max(0, Math.min(w.L, t)), d = Math.hypot(lx - w.ax - w.dx * c, lz - w.az - w.dz * c);
        if (d <= max) o.push(this._muroUrbano(u, w, t, d));
      }
    }
    if (!o.length && !(U && U.dentro(s.x, s.z))) {
      const st = this.props.streets;
      for (const b of this._cajas(s.x, s.z, max)) {
        // Las plantas enormes (centros comerciales) llevan la profundidad por vértice y de cerca su muro se hunde en el suelo:
        // un frente puesto ahí se vería suelto.
        if (b.casa && Math.max(b.L, b.W) > 45) continue;
        let road = st && st.nearest(b.x, b.z, 70); if (road && road.d < 0.5) road = null;
        const lejos = Math.hypot(s.x - b.x, s.z - b.z) || 1; // sin calle cargada cerca: la cara que mira al local
        const sx = road ? -road.px / road.d : (s.x - b.x) / lejos, sz = road ? -road.pz / road.d : (s.z - b.z) / lejos, c = Math.cos(b.rot), si = Math.sin(b.rot);
        // [normal, medio fondo, largo de la cara, signo con que avanza la coordenada propia de la caja a lo largo de d]
        for (const [nx, nz, medio, L, sg] of [[c, -si, b.L / 2, b.W, -1], [-c, si, b.L / 2, b.W, 1], [si, c, b.W / 2, b.L, 1], [-si, -c, b.W / 2, b.L, -1]]) {
          if (nx * sx + nz * sz < (road ? 0.6 : 0.7) || L < 1.9) continue; // solo el frente
          const dx = nz, dz = -nx, ax = b.x + nx * medio - (dx * L) / 2, az = b.z + nz * medio - (dz * L) / 2;
          const t = (s.x - ax) * dx + (s.z - az) * dz, k = Math.max(0, Math.min(L, t)), d = Math.hypot(s.x - ax - dx * k, s.z - az - dz * k);
          if (d > max) continue;
          const w = { d, ax, az, dx, dz, nx, nz, L, t, sinCalle: !road, suelo: (px, pz) => this.hf.height(px, pz, true) };
          if (b.casa) { // las mismas cuentas que el shader de las casas: alto, pisos y dónde cae cada ventana
            const v = Math.fround(b.v), pisos = Math.max(1, Math.floor(v)), f = v - Math.floor(v), H = pisos * 2.9 + 0.3 + (pisos < 2.5 ? ((v * 7.31) % 1 - 0.35) * 0.9 : 0), base = this.hf.height(b.x, b.z, true) - 0.5, s0 = 0.33 + 0.1 * ((f * 9.1) % 1);
            const local = esLocal(b.rot), techo = base + H + (local ? antetecho(v) : 0), ventana = local ? base + (pisos > 1 ? 4.4 : Math.min(H, 3.6)) : pisos > 1 ? base + ((1 + s0 - 0.06) * H) / pisos : techo - 0.06; // hasta donde empiezan las de arriba
            // Los vanos van cada 3,4 m de la coordenada propia de la casa: un frente de tramos enteros no parte ninguna ventana.
            const cero = (((L / 2 - sg * 3.4 * 3 * f) % 3.4) + 3.4) % 3.4, mod = [];
            if (local) for (let n = vanosDe(L), a = 0; a < n; a++) mod.push([Math.max(0.05, a * L / n), Math.min(L - 0.05, (a + 1) * L / n)]); // los vanos de su fachada
            else for (let a = cero - 3.4; a < L; a += 3.4) { const p = Math.max(0.05, a), q = Math.min(L - 0.05, a + 3.4); if (q - p > 1.9) mod.push([p, q]); }
            if (!mod.length) mod.push([0.05, Math.min(L - 0.05, 3.4)]);
            Object.assign(w, { clase: 'casa', modulos: mod, tope: (g) => Math.min(ventana - g, 3.5), alto: (g) => techo - g });
          } else { // torres: la primera fila de ventanas empieza a 4,2 m de su base, que está 1,5 m bajo el suelo
            const base = this.hf.base(b.x, b.z) - 1.5, mod = [];
            for (let a = 0.1; a < L - 2; a += 4) mod.push([a, Math.min(L - 0.1, a + 3.8)]);
            Object.assign(w, { clase: 'torre', modulos: mod, tope: (g) => Math.min(base + 4.15 - g, 3.4), alto: (g) => base + b.floors * 3.1 + 1.5 - g });
          }
          o.push(w);
        }
      }
    }
    o.sort((a, b) => a.d - b.d); o.length = Math.min(o.length, 6); this.cache.set(s, o);
    return o;
  }

  // Un paño de urban.js (ciudad a nivel de calle o tesela): los vanos según la planta baja que dibuja su shader.
  _muroUrbano(u, w, t, d) {
    const b = u.b[w.e], f = u.fich.image.data, k = w.e * 44, pb = f[k + 11], P = f[k + 15], paso = f[k + 20] || 3, F = b.F || {};
    const ax = w.ax + u.x0, az = w.az + u.z0, m = { d, ax, az, dx: w.dx, dz: w.dz, nx: w.nx, nz: w.nz, L: w.L, t, clase: 'urbano', suelo: (px, pz) => u.suelo(px, pz), alto: (g) => b.techo - g };
    if (F.e === 0 || F.sinLocales) return Object.assign(m, { modulos: [] }); // fachada que en la realidad no lleva letreros (urban.js): sin frente
    // Metros ya recorridos de la fachada a la que pertenece el paño (el shader reparte los vanos sobre ella entera).
    let u0 = 0, largo = w.L;
    for (let h = 0; h < (b.rings || []).length; h++) {
      let r = b.rings[h], a2 = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a2 += r[j][0] * r[i][1] - r[i][0] * r[j][1];
      if (a2 > 0 !== (h === 0)) r = r.slice().reverse();
      const i = r.findIndex(([x, z]) => Math.abs(x - w.ax) < 0.01 && Math.abs(z - w.az) < 0.01);
      if (i >= 0) { const c = u._corridas(r)[i]; u0 = c.u; largo = c.c.L; break; }
    }
    const trozos = (ancho, margen) => { const o = []; for (let i = 0; i < Math.ceil(largo / ancho); i++) { const p = Math.max(0.05, i * ancho + margen * ancho - u0), q = Math.min(w.L - 0.05, (i + 1) * ancho - margen * ancho - u0); if (q - p > 1.5) o.push([p, q]); } return o; };
    if (F.g && F.g[0] > 0) Object.assign(m, { modulos: [], rotulo: F.g[3] + 0.3 }); // puertas descritas a mano: solo el letrero, encima
    else if (P === 2 && pb > 3) { // portales: puerta y vitrina dentro del arco, letrero sobre él
      const an = largo / Math.max(1, Math.round(largo / paso)), hw = 0.3 * an, o = [];
      for (let i = 0; i < Math.round(largo / an); i++) { const c = (i + 0.5) * an - u0; if (c - hw > 0.02 && c + hw < w.L - 0.02) o.push([c - hw + 0.03, c + hw - 0.03]); }
      Object.assign(m, { modulos: o, arco: true, rotulo: pb * 0.8 + 0.25, tope: () => Math.min(pb * 0.8 - hw, 3.2) });
    } else if (P === 1) { // locales: el mismo ancho de vitrina y la misma altura de la franja que pinta el shader
      const n = Math.max(1, Math.floor(largo / 4.6 + 0.5));
      Object.assign(m, { modulos: trozos(largo / n, 0.03), tope: () => Math.min(pb - 0.95, 3.3) + 0.72 });
    } else if (pb > 0) { // muro o institucional: un vano entero
      const an = largo / Math.max(1, Math.round(largo / paso));
      Object.assign(m, { modulos: trozos(an, 0.02), tope: () => Math.min(P === 3 ? pb * 0.82 : pb - 0.15, 3.8), institucional: P === 3 });
    } else Object.assign(m, { modulos: trozos(3.6, 0.02), tope: (g) => Math.min(2.9, b.techo - g - 0.1) });
    if (!m.modulos.length && !m.arco && m.rotulo === undefined && w.L >= 1.9) m.modulos = [[0.05, Math.min(w.L - 0.05, 3.6)]];
    return m;
  }

  _build(list, px, pz) {
    this.mesh.position.set(Math.round(px), 0, Math.round(pz));
    const O = this.mesh.position, P = this.iPR.array, S = this.iSC.array, V = this.iUV.array;
    let n = 0; const puestos = [], lista = []; // puestos: lo que ya ocupa muro; lista: locales colocados, para revisar en pruebas
    // Los letreros con nombre ya puestos ocupan su sitio.
    const sm = this.signs.mesh, A = sm.geometry.attributes, m = sm.visible ? Math.min(sm.geometry.instanceCount, this.nombres.length) : 0, carteles = [];
    for (let i = 0; i < m; i++) carteles.push({ s: this.nombres[i], f: (this.signs.fondos || [])[i] || 0, x: A.iPR.array[i * 4] + sm.position.x, y: A.iPR.array[i * 4 + 1], z: A.iPR.array[i * 4 + 2] + sm.position.z, w: A.iSC.array[i * 3], h: A.iSC.array[i * 3 + 1] });
    const libre = (x, z, r) => !puestos.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r - 0.08);
    const pone = (x, y, z, yaw, w, h, rec, incl = 0, espejo = 0) => {
      if (n >= MAX) return;
      P.set([x - O.x, y, z - O.z, yaw], n * 4); S.set([w, h, incl, espejo], n * 4); V.set([(rec[0] + 0.5) / AW, (rec[1] + 0.5) / AH, (rec[2] - 1) / AW, (rec[3] - 1) / AH], n * 4); n++;
    };
    for (const s of list.slice().sort((a, b) => (a.k === 'neutro') - (b.k === 'neutro'))) { // primero los que tienen rubro
      const T = TIPOS[s.k]; if (!T || this.omite?.(s.x, s.z)) continue; // ahí hay un edificio de uso público (equipamiento.js)
      const tipo = NOMBRES.indexOf(s.k), h = (Math.imul(s.x, 73856093) ^ Math.imul(s.z, 19349663) ^ (tipo * 83492791)) >>> 0, de = (k, q) => (h >>> k) % q;
      // ¿Ya hay un letrero con nombre de este mismo local?
      const suyo = s.osm ? carteles.findIndex((e) => e.s === s.osm) : this.nombres.findIndex((e) => { const d = Math.hypot(e.x - s.x, e.z - s.z); return d < 6 || (d < 18 && T[3].test(e.n)); }), nombrado = suyo >= 0;
      let hecho = null;
      // primero, un vano cercano que no quede bajo el nombre de otro negocio; si no hay, cualquiera
      for (const ajeno of [false, true]) for (const w of this._muros(s)) {
        if (hecho) break;
        const mio = nombrado && suyo < m ? carteles[suyo] : null, ahi = mio && Math.abs((mio.x - w.ax) * w.nx + (mio.z - w.az) * w.nz - mio.f) < (mio.f ? 0.4 : 0.7) ? (mio.x - w.ax) * w.dx + (mio.z - w.az) * w.dz : null;
        if (s.osm && (ahi === null || ahi < 0 || ahi > w.L)) continue; // bajo su propio letrero, o no va
        const busca = ahi !== null && ahi > 0 && ahi < w.L ? ahi : Math.max(0, Math.min(w.L, w.t));
        const mods = w.modulos.slice().sort((a, b) => Math.abs((a[0] + a[1]) / 2 - busca) - Math.abs((b[0] + b[1]) / 2 - busca)).slice(0, 6);
        // bajo un letrero largo va un frente de dos o tres módulos seguidos, no uno solo
        if (s.osm && mio && mio.w > 5) { const o = w.modulos, j = Math.round(mio.w / 3.4); for (let i = o.length - j; i >= 0; i--) if (j > 1 && o[i + j - 1][0] - o[i][1] < 0.1) mods.push([o[i][0], o[i + j - 1][1]]); mods.sort((p, q) => (q[1] - q[0] > 4) - (p[1] - p[0] > 4) || Math.abs((p[0] + p[1]) / 2 - busca) - Math.abs((q[0] + q[1]) / 2 - busca)); }
        const tallas = mods.length || w.rotulo === undefined ? mods : [[Math.max(0.05, busca - 1.3), Math.min(w.L - 0.05, busca + 1.3)]];
        for (const [a, b] of tallas) {
          const c = (a + b) / 2, W = b - a, x = w.ax + w.dx * c, z = w.az + w.dz * c;
          if (s.osm && Math.abs(c - ahi) > Math.max(W, mio.w) / 2) continue;
          if (W < 1 || !libre(x, z, W / 2) || (!ajeno && Math.hypot(x - s.x, z - s.z) > 16 + (s.k === 'colegio' ? 40 : 0))) continue;
          if (!s.osm && ![-0.4, 0, 0.4].every((e) => this._pavimento(x + w.dx * W * e + w.nx * 0.7, z + w.dz * W * e + w.nz * 0.7))) continue; // bajo su letrero, un local de strip center da a su estacionamiento
          // ni un extremo puede quedar dentro de un edificio vecino
          if ([-0.46, 0, 0.46].some((e) => this._adentro(x + w.dx * W * e + w.nx * 0.3, z + w.dz * W * e + w.nz * 0.3))) continue;
          const gs = [a, c, b].map((e) => w.suelo(w.ax + w.dx * e + w.nx * 0.4, w.az + w.dz * e + w.nz * 0.4)), g = gs[1], gmin = Math.min(...gs), gmax = Math.max(...gs);
          if (gmax - gmin > 1) continue; // ladera: un frente plano quedaría enterrado o en el aire
          let tope = w.tope ? w.tope(g) : 0, rotulado = false, mal = false, otro = false;
          for (let i = 0; i < carteles.length; i++) { const e = carteles[i]; // nada del frente pasa por delante de un letrero con nombre
            const k = (e.x - w.ax) * w.dx + (e.z - w.az) * w.dz;
            if (Math.abs((e.x - w.ax) * w.nx + (e.z - w.az) * w.nz) > 0.7 + e.f || k + e.w / 2 < a || k - e.w / 2 > b) continue;
            const abajo = e.y - e.h / 2 - g;
            if (abajo < tope + 0.6) { rotulado = true; if (i !== suyo) otro = true; if (abajo - 0.04 < tope) tope = abajo - 0.04; }
          }
          if (w.tope && tope < (rotulado ? 2.0 : 2.25)) mal = !w.arco || tope < 2.0;
          if (mal || (otro && !ajeno)) continue;
          hecho = { w, a, b, c, W, x, z, g, gmin, tope, rotulado, otro, frente: !!w.tope }; break;
        }
      }
      if (!hecho) continue;
      let cerrado = false; // cortina abajo a toda hora
      const { w, a, b, c, W, x, z, g, gmin, tope, rotulado, otro, frente } = hecho, yaw = Math.atan2(w.nx, w.nz);
      const en = (t, y, sale, ancho, alto, rec, incl, espejo) => pone(w.ax + w.dx * t + w.nx * sale, y, w.az + w.dz * t + w.nz * sale, yaw, ancho, alto, rec, incl, espejo);
      const tramo = (p, q, y0, y1, sale, rec) => en((p + q) / 2, (y0 + y1) / 2, sale, q - p, y1 - y0, rec);
      puestos.push({ x, z, r: W / 2 });
      const conLetrero = s.k !== 'neutro' && !nombrado && !rotulado, bajo = gmin - 0.2;
      let tPuerta = c, yRotulo = g + 2.7, hb = 0.5, ho = 0;
      if (frente) {
        hb = w.arco || !conLetrero ? 0 : Math.max(0.3, Math.min(0.55, tope - 2.2));
        ho = tope - hb - 0.04; // alto de los vanos
        const porton = s.k === 'bomberos', reja = s.k === 'colegio'; cerrado = !porton && !reja && !w.institucional && de(3, 100) < 12;
        const muro = s.osm && s.osm.f ? s.osm.f.muro : -1, marco = muro >= 0 ? R.pintura(muro) : R.liso(MUROS + ZOCALOS + (porton ? 1 : de(7, MARCOS)));
        if (muro >= 0) tramo(a, b, bajo, g + Math.max(ho + 0.1, rotulado ? tope : Math.min(3.25, w.alto(g) - 0.05)), 0.03, R.pintura(muro)); // el frente pintado de su color, detrás del letrero
        const dw = porton ? Math.min(3.2, W - 0.2) : Math.min(reja ? 1.8 : 1.05, W - 0.16), dh = porton ? Math.min(3, ho) : Math.min(2.35, ho);
        const lado = porton || reja || W < 2.5 ? 1 : de(13, 3); // puerta a un costado o al medio
        tPuerta = lado === 0 ? a + 0.1 + dw / 2 : lado === 2 ? b - 0.1 - dw / 2 : c;
        const p0 = tPuerta - dw / 2, p1 = tPuerta + dw / 2;
        tramo(a + 0.06, b - 0.06, bajo, g + ho + 0.07, 0.04, marco); // el marco del frente
        tramo(a + 0.06, b - 0.06, bajo, g + 0.22, 0.07, R.liso(MUROS + de(11, ZOCALOS)));
        if (cerrado) tramo(a + 0.12, b - 0.12, g + 0.22, g + ho, 0.06, R.cortina);
        else {
          tramo(p0, p1, g, g + dh, 0.065, porton ? R.porton : R.puerta(reja ? 2 : w.institucional ? 2 : [1, 2, 4, 0, 7, 5, 6, 1][de(17, 8)]));
          if (!porton && ho - dh > 0.25) tramo(p0, p1, g + dh + 0.04, g + ho, 0.065, R.vitrina(tipo));
          if (!porton && !reja) for (const [p, q] of [[a + 0.12, p0 - 0.08], [p1 + 0.08, b - 0.12]]) {
            if (q - p < 0.45) continue;
            const panos = Math.ceil((q - p) / 1.9);
            for (let k = 0; k < panos; k++) tramo(p + ((q - p) * k) / panos, p + ((q - p) * (k + 1)) / panos, g + 0.42, g + ho, 0.06, R.vitrina(tipo));
            // uno de cada cinco frentes, en promedio, con afiches pegados (contado en fotos)
            if (s.k !== 'banco' && q - p >= 0.7 && de(19, 100) < 28) for (let k = 0; k < Math.min(3, Math.floor((q - p) / 0.55)); k++) tramo(p + 0.08 + k * 0.55, p + 0.53 + k * 0.55, g + 0.6 + 0.12 * (k & 1), g + 1.35 + 0.12 * (k & 1), 0.062, R.afiche((de(21, 4) + k) & 3));
          }
          // toldo sobre los vanos, bajo el letrero
          // el toldo y su faldón, fuera de cualquier otro muro y sin bajar de 2 m en la pendiente
          const punta = (e, o) => [x + w.dx * W * e + w.nx * o, z + w.dz * W * e + w.nz * o];
          const libreToldo = () => !(this._falta(...[x + w.nx * 0.74, g + ho - 0.38, z + w.nz * 0.74], yaw, W - 0.08, 0.16) > 0.01
            || [-0.5, -0.25, 0, 0.25, 0.5].some((e) => [0.15, 0.5, 0.82].some((o) => this._cajas(...punta(e, o), 0.01).length > 0))
            || [[-0.5, 0.1, 0.5, 0.1], [-0.5, 0.45, 0.5, 0.45], [-0.5, 0.8, 0.5, 0.8], [-0.5, 0.05, -0.5, 0.85], [0.5, 0.05, 0.5, 0.85]].some(([e, o, f, q]) => this._cruza(punta(e, o), punta(f, q))));
          if (s.tela >= 0 && !w.arco && ho >= 2.45 && libreToldo()) {
            const tela = R.fotoToldo(s.tela);
            en(c, g + ho - 0.15, 0.4, W - 0.08, 0.75, tela, 1.15);
            en(c, g + ho - 0.38, 0.74, W - 0.08, 0.16, tela);
          }
        }
        yRotulo = w.arco ? g + w.rotulo + hb / 2 : g + tope - hb / 2 - 0.02;
      } else yRotulo = g + w.rotulo + 0.25;
      if (w.arco) { hb = 0.45; yRotulo = g + w.rotulo + hb / 2; }
      // letrero sobre la puerta
      let puesto = false;
      if (conLetrero && hb > 0 && yRotulo + hb / 2 <= g + w.alto(g)) {
        const bw = Math.min(2.6, Math.max(W, 1.8) - 0.1, hb * 4.6), t = w.arco ? c : Math.max(a + bw / 2, Math.min(b - bw / 2, tPuerta));
        yRotulo += this._falta(w.ax + w.dx * t + w.nx * 0.09, yRotulo, w.az + w.dz * t + w.nz * 0.09, yaw, bw, hb, 1.7); // en pendiente
        if (yRotulo + hb / 2 <= g + w.alto(g)) { en(t, yRotulo, 0.09, bw, hb, s.foto >= 0 ? R.foto(s.foto) : R.rotulo(tipo)); puesto = true; }
      }
      // banderín: sale del muro a un costado; se lee desde los dos lados de la vereda
      if (T[5]) {
        const bl = 0.5, alto = g + Math.min(2.75, frente ? Math.max(2.3, tope - 0.3) : w.rotulo);
        for (const t of [b + 0.02, a - 0.02]) {
          if (t < 0.05 || t > w.L - 0.05) continue;
          const bx = w.ax + w.dx * t + w.nx * (0.1 + bl / 2), bz = w.az + w.dz * t + w.nz * (0.1 + bl / 2);
          const y = alto + this._falta(bx, alto, bz, yaw + Math.PI / 2, bl, bl);
          if (y + bl / 2 > g + w.alto(g) || carteles.some((e) => Math.abs(e.y - y) < (e.h + bl) / 2 && Math.hypot(e.x - bx, e.z - bz) < e.w / 2 + 0.3)) continue;
          // ni el canto de afuera ni el pegado al muro pueden meterse en otro edificio
          if ([0.12, 0.1 + bl / 2, 0.1 + bl].some((o) => this._adentro(w.ax + w.dx * t + w.nx * o, w.az + w.dz * t + w.nz * o))) continue;
          pone(bx, y, bz, yaw + Math.PI / 2, bl, bl, s.foto >= 0 ? R.fotoIcono(s.foto) : R.icono(tipo), 0, 1); break;
        }
      }
      lista.push({ cerrado, s: s.osm || s, osm: !!s.osm, k: s.k, x, z, nx: w.nx, nz: w.nz, y: g + (frente ? tope / 2 : w.rotulo), suelo: g, w: W, tope, nombrado: !conLetrero, letrero: puesto, ajeno: otro, frente, arco: !!w.arco, clase: w.clase, sinCalle: !!w.sinCalle });
    }
    for (const at of [this.iPR, this.iSC, this.iUV]) at.needsUpdate = true;
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; this.puestos = lista;
  }
}
