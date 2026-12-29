// Carga de datos: los binarios pesados se decodifican en un worker; las imágenes las decodifica el navegador.
import * as THREE from 'three';
import { ponerTerraplenes } from './carve.js';
import { sumarAguas } from './aguas.js';
import { CUADRAS } from './cuadras_datos.js';
import { PAQUETES } from './paquete.js';

// ¿Suavizado de bordes (MSAA 4x)? Medido en una gráfica integrada: cada cuadro cuesta ~44 % más con él.
// Por defecto va apagado en gráficas integradas y en pantallas de alta densidad (donde casi no se nota);
// la preferencia del usuario (Capas) o ?aa=1 / ?aa=0 mandan. Hay que decidirlo antes de crear el contexto WebGL.
export function pickAntialias() {
  const q = new URLSearchParams(location.search).get('aa');
  if (q === '1' || q === '0') return q === '1';
  try { const s = JSON.parse(localStorage.getItem('cordillera:v1') || '{}'); if (typeof s.aa === 'boolean') return s.aa; } catch { /* sin almacenamiento */ }
  if (devicePixelRatio >= 2) return false;
  let name = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* sin WebGL2: fallará más adelante con su propio mensaje */ }
  const integrated = /Intel|Iris|UHD|HD Graphics|Radeon\(TM\) Graphics|Radeon Graphics|Vega|Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(name)
    && !/Arc\(TM\) [AB]\d|GeForce|RTX|GTX|Radeon RX|Radeon Pro/i.test(name);
  return !integrated;
}

export function pickQuality(maxTexture) {
  const params = new URLSearchParams(location.search);
  const mobile = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  let tier = params.get('q');
  if (tier !== 'hi' && tier !== 'lo') tier = mobile || (navigator.deviceMemory && navigator.deviceMemory < 4) ? 'lo' : 'hi';
  if (maxTexture < 4096) tier = 'lo';
  const hi = tier === 'hi';
  // Imagen del core a ~17 m/px (6544×8160, ~285 MB de memoria de video con mipmaps): solo en calidad alta, si la GPU
  // acepta texturas de ese tamaño y el equipo tiene memoria. ?img=xl / ?img=hi mandan.
  const img = params.get('img');
  const xl = hi && maxTexture >= 8192 && (img === 'xl' || (img !== 'hi' && !mobile && !(navigator.deviceMemory && navigator.deviceMemory < 8)));
  return {
    tier, mobile, xl,
    cells: hi ? 32 : 16,          // celdas por lado en cada nodo del terreno
    lodBias: 1,
    overlayRes: hi ? 2048 : 1024,
    maxPixelRatio: mobile ? 1.5 : 2,
    maxLabels: mobile ? 22 : 40,
    props: hi ? 1 : 0.5,
    calles: hi || params.get('calles') !== '0', // ?calles=0: liviana sin las calles residenciales, como hasta el 27-12-2026
  };
}

export const pedidosWorker = []; // URL que baja el worker: la página no las ve y cache.js las necesita
export async function loadAll(manifest, quality, onProgress) {
  const base = new URL('../data/', import.meta.url);
  const streets = (manifest.streets || []).filter((s) => s.tiers.includes(quality.tier) && (quality.calles || s.file !== 'streets_res.bin')).map((s) => s.file);
  const tier = manifest.tiers[quality.tier], coreImgFile = tier.img; // la grande (imgXL) llega después: detalle.js
  const files = [tier.dem, coreImgFile, manifest.ctx.dem, manifest.ctx.img, manifest.lines, ...streets];
  const total = files.reduce((s, f) => s + (PAQUETES[f] || manifest.bytes[f] || 0), 0), loaded = {};
  const report = (f, n) => { loaded[f] = n; onProgress(Math.min(1, Object.values(loaded).reduce((a, b) => a + b, 0) / total)); };

  const worker = new Worker(new URL('./worker.js', import.meta.url));
  const pending = new Map(); let seq = 0;
  // La cobertura de suelo se decodifica en un worker aparte, a la vez que el relieve.
  const workerSuelo = new Worker(new URL('./worker.js', import.meta.url));
  worker.onmessage = workerSuelo.onmessage = ({ data }) => {
    const p = pending.get(data.id); if (!p) return;
    if (data.progress !== undefined) return report(p.file, data.progress);
    pending.delete(data.id);
    data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
  };
  const pide = (type, file, nombre, extra) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject, file });
    const url = new URL(nombre, base).href; pedidosWorker.push(url);
    (type === 'suelo' ? workerSuelo : worker).postMessage({ id, type, url, ...extra });
  });
  // Primero el archivo empaquetado (src/paquete.js), si lo hay; si falta o el worker es anterior, el original.
  const viaWorker = async (type, file, extra = {}) => {
    if (!PAQUETES[file]) return pide(type, file, file, extra);
    if (type === 'dem') pedidosWorker.push(new URL('./dem2.wasm', import.meta.url).href);
    return pide(type, file, file + '.p', extra).catch((e) => { console.warn('[paquete]', file, e); return pide(type, file, file, extra); });
  };
  const image = async (file) => {
    const res = await fetch(new URL(file, base));
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    const reader = res.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.byteLength; report(file, n); }
    return createImageBitmap(new Blob(chunks, { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };

  // Descargas independientes comienzan mientras se decodifican el relieve y las líneas.
  const optional = (f) => fetch(new URL(f, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const extras = Promise.all([optional('pistas.json'), optional('pistas_ski.json'), optional('superficie.json'),
    fetch(new URL(`rasante_${quality.tier}.bin`, base)).then(async (r) => r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null),
    fetch(new URL('hormigon.bin', base)).then(async (r) => r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null).catch(() => null),
    viaWorker('suelo', tier.land),
    optional('aguas.json'), manifest.infra ? optional(manifest.infra) : null, manifest.skyline ? optional(manifest.skyline) : null, manifest.paisaje ? optional(manifest.paisaje) : null]);
  // Zonas urbanas a nivel de calle (opcionales; manifest.urban es un archivo o una lista). Traen el suelo corregido, que
  // tiene que entrar al decodificar el DEM. La que no carga se omite.
  const zonas = await Promise.all([].concat(manifest.urban || []).map((f) => fetch(new URL(f, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  const urban = zonas.some(Boolean) ? zonas.filter(Boolean) : null;
  for (const u of urban || []) if (!u.suelo) console.warn('[urban] zona sin suelo corregido: queda sobre el relieve original', u.rect);
  const streetsP = Promise.all(streets.map((f) => viaWorker('lines', f)));
  const [core, ctx, lines, coreImg, ctxImg, labels] = await Promise.all([
    viaWorker('dem', tier.dem, { texelX: manifest.core.sizeX / tier.w, texelZ: manifest.core.sizeZ / tier.h, suelo: [...(urban || []), ...CUADRAS].map((u) => u.suelo) }),
    viaWorker('dem', manifest.ctx.dem, { texelX: manifest.ctx.sizeX / manifest.ctx.demSize.w, texelZ: manifest.ctx.sizeZ / manifest.ctx.demSize.h }),
    viaWorker('lines', manifest.lines),
    image(coreImgFile), image(manifest.ctx.img),
    fetch(new URL(manifest.labels, base)).then((r) => r.json()),
  ]);
  for (const s of await streetsP) Object.assign(lines, s); // calles menores: mismas estructuras, otras clases
  const [pistas, ski, superficie, terr, horm, landBuffer, aguas, infra, skyline, paisaje] = await extras;
  worker.terminate(); workerSuelo.terminate();
  // Pistas declaradas en OSM de las vías de más de 10 m (opcional). Va por índice de polilínea: si los binarios cambian, se ignora.
  for (const [n, p] of Object.entries(pistas || {})) if (lines[n] && lines[n].types.length === p.n) lines[n].pistas = p.v;
  // Pistas de esquí pisadas (opcional; tools/pistas_ski.py): [ancho m, x0, z0, dx, dz…] en decímetros. Entran como una clase más de líneas.
  if (ski) {
    const types = [], offsets = [0], coords = [];
    for (const p of ski.pistas) {
      let x = 0, z = 0;
      for (let i = 1; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; coords.push(x / 10, z / 10); }
      types.push(p[0] * 10); offsets.push(coords.length / 2);
    }
    lines.ski = { types, offsets, coords };
  }
  // Tramos cuya superficie en OSM no es la de su clase (opcional): [línea, desde, hasta) por clase. No mueve líneas: aguas y pistas
  // siguen calzando por índice. Igual que las pistas, se ignora si cambia la cantidad de líneas.
  for (const [n, s] of Object.entries(superficie || {})) if (lines[n] && lines[n].types.length === s.n) lines[n].superficie = s.v;
  // Calles de hormigón según OSM (opcional; tools/calles/hormigon.py): por clase, cantidad de líneas y un bit por línea.
  if (horm) for (let o = 0, i = 0; i < 3; i++) {
    const c = lines[['pav', 'ter', 'res'][i]], n = new DataView(horm).getUint32(o, true), b = Math.ceil(n / 8);
    if (c && c.types.length === n) c.hormigon = new Uint8Array(horm, o + 4, b); o += 4 + b;
  }
  // El camino sigue el terreno también entre vértices (opcional; tools/build_terraplenes.mjs).
  if (terr) ponerTerraplenes(lines, terr);
  // Cobertura de suelo: 1 byte por texel, gzip. Decide qué vegetación crece en cada punto.
  const land = { data: new Uint8Array(landBuffer), w: tier.w, h: tier.h };
  land.patio = patioUrbano(land, manifest);
  // Cauces entre muros y canales (opcional: tools/build_aguas.mjs).
  sumarAguas(lines, aguas);
  // Puentes, alta tensión, tuberías y andariveles (opcional: existe si se corrió extract_infra + build_infra).
  // Edificios de 5 pisos o más sobre su huella real (opcional: lo genera build_zones.mjs).
  // Viaductos de Metro, antenas y teleférico (tools/build_paisaje.py, de OSM).
  return { core, ctx, lines, coreImg, ctxImg, labels, land, infra, skyline, urban, paisaje };
}

// Altura de 16 bits en una textura RG8 (byte bajo en R, alto en G); el shader hace el bilineal a mano
// porque así funciona en cualquier GPU con WebGL2, sin depender de filtrado de texturas float.
export function demTexture(d) {
  const t = new THREE.DataTexture(new Uint8Array(d.q.buffer), d.w, d.h, THREE.RGFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
// Suelo de manzana: dónde, dentro de Santiago, lo plano y rodeado de ciudad es patio y no campo. Sale de la misma
// cobertura de suelo: al menos 45 % de "construido" en ~400 m a la redonda. Parques, agua, viñas y frutales no entran.
function patioUrbano({ data, w, h }, { core }) {
  const out = new Uint8Array(w * h), i1 = Math.ceil((32000 / core.sizeX) * w), j0 = Math.floor((30000 / core.sizeZ) * h), j1 = Math.ceil((66000 / core.sizeZ) * h);
  const r = Math.round(200 / (core.sizeX / w)), W = i1 + r + 1, S = new Int32Array(W * (j1 - j0 + 2 * r + 2));
  for (let j = j0 - r; j <= j1 + r; j++) for (let i = 0, fila = 0; i < W - 1; i++) { fila += data[j * w + i] === 5 ? 1 : 0; S[(j - j0 + r + 1) * W + i + 1] = S[(j - j0 + r) * W + i + 1] + fila; }
  for (let j = j0; j < j1; j++) for (let i = 0; i < i1; i++) {
    const c = data[j * w + i]; if (!(c <= 3 || c === 5 || c === 6)) continue;
    const a = Math.max(0, i - r), b = i + r + 1, p = j - j0, q = p + 2 * r + 1;
    if (S[q * W + b] - S[q * W + a] - S[p * W + b] + S[p * W + a] > 0.45 * (b - a) * (q - p)) out[j * w + i] = 255;
  }
  return out;
}
// Villas de bloques entre jardines (data/conjuntos/indice.json, `pasto`): el suelo entre los edificios conserva su pasto. El
// satélite las ve como construidas. Solo cambia el dibujo del terreno (230 en vez de 255); hay que llamarlo antes del primer cuadro.
export function pastoVillas(t, { core }, villas) {
  const { data, width: w, height: h } = t.image;
  for (const v of villas) {
    const i0 = Math.max(0, Math.floor((v.x0 / core.sizeX) * w)), i1 = Math.min(w - 1, Math.floor((v.x1 / core.sizeX) * w));
    const j0 = Math.max(0, Math.floor((v.z0 / core.sizeZ) * h)), j1 = Math.min(h - 1, Math.floor((v.z1 / core.sizeZ) * h));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = 2 * (j * w + i) + 1; if (data[k] > 190) data[k] = 230; }
  }
  t.needsUpdate = true;
}
export function landTexture(l) {
  const rg = new Uint8Array(l.data.length * 2);
  for (let i = 0; i < l.data.length; i++) { rg[2 * i] = l.data[i]; rg[2 * i + 1] = l.patio[i]; }
  sueloRegion(l, rg);
  const t = new THREE.DataTexture(rg, l.w, l.h, THREE.RGFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
// Lo mismo para el resto de la región (patioUrbano mira solo el rectángulo central de Santiago), y solo para el dibujo del
// terreno: l.patio no cambia, así que nada de lo que se coloca se mueve. 196: barrio construido (45 % o más en ~400 m),
// se pinta como patio. 185: a medio construir (15 % o más), la tierra se ve gris café y no arena. El campo queda igual.
function sueloRegion({ data, w, h, patio }, rg) {
  const r = Math.round(200 / (111240 / w)), col = new Uint16Array(w);
  const fila = (j, s) => { if (j >= 0 && j < h) for (let i = 0, o = j * w; i < w; i++) if (data[o + i] === 5) col[i] += s; };
  for (let j = 0; j < r; j++) fila(j, 1);
  for (let j = 0; j < h; j++) {
    fila(j + r, 1); fila(j - r - 1, -1);
    const alto = Math.min(h, j + r + 1) - Math.max(0, j - r);
    for (let i = 0, n = 0; i < w + r; i++) {
      if (i < w) n += col[i];
      if (i - 2 * r - 1 >= 0) n -= col[i - 2 * r - 1];
      const x = i - r; if (x < 0) continue;
      const k = j * w + x, c = data[k]; if (patio[k] || !(c <= 3 || c === 5 || c === 6)) continue;
      const a = (Math.min(w, x + r + 1) - Math.max(0, x - r)) * alto;
      if (n > 0.45 * a) rg[2 * k + 1] = 196; else if (n > 0.15 * a) rg[2 * k + 1] = 185;
    }
  }
}
export function normalTexture(d) {
  const t = new THREE.DataTexture(d.normals, d.w, d.h, THREE.RGFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.unpackAlignment = 1; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export function albedoTexture(bitmap, anisotropy) {
  const t = new THREE.Texture(bitmap);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.premultiplyAlpha = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}
