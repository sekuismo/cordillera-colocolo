// Carga de datos: los binarios pesados se decodifican en un worker; las imágenes las decodifica el navegador.
import * as THREE from 'three';
import { ponerTerraplenes } from './carve.js';
import { sumarAguas } from './aguas.js';
import { CUADRAS } from './cuadras_datos.js';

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
  };
}

export async function loadAll(manifest, quality, onProgress) {
  const base = new URL('../data/', import.meta.url);
  const streets = (manifest.streets || []).filter((s) => s.tiers.includes(quality.tier)).map((s) => s.file);
  const tier = manifest.tiers[quality.tier], coreImgFile = quality.xl && tier.imgXL ? tier.imgXL.file : tier.img;
  const files = [tier.dem, coreImgFile, manifest.ctx.dem, manifest.ctx.img, manifest.lines, ...streets];
  const total = files.reduce((s, f) => s + (manifest.bytes[f] || 0), 0), loaded = {};
  const report = (f, n) => { loaded[f] = n; onProgress(Math.min(1, Object.values(loaded).reduce((a, b) => a + b, 0) / total)); };

  const worker = new Worker(new URL('./worker.js', import.meta.url));
  const pending = new Map(); let seq = 0;
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id); if (!p) return;
    if (data.progress !== undefined) return report(p.file, data.progress);
    pending.delete(data.id);
    data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
  };
  const viaWorker = (type, file, extra = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject, file });
    worker.postMessage({ id, type, url: new URL(file, base).href, ...extra });
  });
  const image = async (file) => {
    const res = await fetch(new URL(file, base));
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    const reader = res.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.byteLength; report(file, n); }
    return createImageBitmap(new Blob(chunks, { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };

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
  worker.terminate();
  // Pistas declaradas en OSM de las vías de más de 10 m (opcional). Va por índice de polilínea: si los binarios cambian, se ignora.
  const pistas = await fetch(new URL('pistas.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  for (const [n, p] of Object.entries(pistas || {})) if (lines[n] && lines[n].types.length === p.n) lines[n].pistas = p.v;
  // Pistas de esquí pisadas (opcional; tools/pistas_ski.py): [ancho m, x0, z0, dx, dz…] en decímetros. Entran como una clase más de líneas.
  const ski = await fetch(new URL('pistas_ski.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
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
  const superficie = await fetch(new URL('superficie.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  for (const [n, s] of Object.entries(superficie || {})) if (lines[n] && lines[n].types.length === s.n) lines[n].superficie = s.v;
  // El camino sigue el terreno también entre vértices (opcional; tools/build_terraplenes.mjs).
  const terr = await fetch(new URL(`terraplenes_${quality.tier}.bin`, base));
  if (terr.ok) ponerTerraplenes(lines, await new Response(terr.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  // Cobertura de suelo: 1 byte por texel, gzip. Decide qué vegetación crece en cada punto.
  const lres = await fetch(new URL(tier.land, base));
  if (!lres.ok) throw new Error(`${tier.land}: HTTP ${lres.status}`);
  const land = { data: new Uint8Array(await new Response(lres.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), w: tier.w, h: tier.h };
  land.patio = patioUrbano(land, manifest);
  // Cauces entre muros y canales (opcional: tools/build_aguas.mjs).
  sumarAguas(lines, await fetch(new URL('aguas.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  // Puentes, alta tensión, tuberías y andariveles (opcional: existe si se corrió extract_infra + build_infra).
  const infra = manifest.infra ? await fetch(new URL(manifest.infra, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  // Edificios de 5 pisos o más sobre su huella real (opcional: lo genera build_zones.mjs).
  const skyline = manifest.skyline ? await fetch(new URL(manifest.skyline, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  // Viaductos de Metro, antenas y teleférico (tools/build_paisaje.py, de OSM).
  const paisaje = manifest.paisaje ? await fetch(new URL(manifest.paisaje, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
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
export function landTexture(l) {
  const rg = new Uint8Array(l.data.length * 2);
  for (let i = 0; i < l.data.length; i++) { rg[2 * i] = l.data[i]; rg[2 * i + 1] = l.patio[i]; }
  const t = new THREE.DataTexture(rg, l.w, l.h, THREE.RGFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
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
