// Carga por zonas: el core está partido en cuadrados de 4.096 m (tools/build_zones.mjs) y solo se bajan los que
// rodean al jugador. Así el detalle real (imagen a 8 m/px, árboles y edificios uno por uno) no pesa en la carga inicial.
//
// Imagen: una textura de 4×4 zonas usada como anillo (clipmap toroidal). La zona (i, j) va a la casilla
// (i mod 4, j mod 4) y el shader la muestrea con uv = xz / (4 · ZONE) y repetición, así que nunca hay que mover nada al
// avanzar: solo se sobrescriben las casillas que quedaron atrás. uZoneSlot dice qué zona tiene cada casilla.
import * as THREE from 'three';
import { sube } from './sube.js';
import { decodeZone } from './zona-formato.js';
import { pedidosWorker } from './data.js';
import { rutaZona } from './poniente.js';
export { decodeZone };

// Un hilo para bajar y decodificar (zona-worker.js). Devuelve undefined si no lo hay: entonces se hace aquí mismo.
let hilo, serie = 0; const esperan = new Map();
export async function enHilo(url, datos, transfiere) {
  if (hilo === undefined) try {
    hilo = new Worker(new URL('./zona-worker.js', import.meta.url), { type: 'module' });
    hilo.onmessage = ({ data }) => { const p = esperan.get(data.id); if (!p) return; esperan.delete(data.id); p(data); };
    hilo.onerror = (e) => { console.warn('[zonas] sin hilo', e.message); hilo = null; for (const p of esperan.values()) p(null); esperan.clear(); };
  } catch { hilo = null; }
  if (!hilo) return undefined;
  pedidosWorker.push(url.href);
  const id = ++serie, d = await new Promise((ok) => { esperan.set(id, ok); hilo.postMessage({ id, url: url.href, ...datos }, transfiere || []); });
  if (!d) return undefined;
  if (d.error) throw new Error(d.error);
  return d;
}

const RING = 4, MAX_LOADS = 4;

export class Zones {
  constructor(manifest, quality) {
    const z = manifest.zones;
    this.size = z.size; this.nx = z.nx; this.nz = z.nz;
    this.hasImg = new Set(z.img || []); this.hasBin = new Set(z.bin || []);
    this.px = quality.tier === 'hi' ? z.px : z.px / 2; // en móvil, la mitad de resolución (16 m/px)
    const S = this.px * RING;
    this.tex = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    Object.assign(this.tex, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true });
    this.slot = Array.from({ length: RING * RING }, () => new THREE.Vector2(-1e4, -1e4)); // uniform: zona en cada casilla
    this.slotWant = new Array(RING * RING).fill(null);
    this.bins = new Map();      // 'i_j' → datos de la zona ya cargados (árboles, edificios)
    this.onBin = null;          // (key, data) cuando llega una zona nueva
    this.onDrop = null;         // (key, data) cuando una zona queda lejos y se suelta
    this.pending = 0; this.queue = []; this.loading = new Set(); this.stats = { img: 0, bin: 0, bytes: 0 };
  }

  // Sigue en otra tarea, si la zona sigue siendo la misma: los filtros de main.js, seguidos, no caben en un cuadro.
  luego(key, fn) { const viva = this.bins.get(key); setTimeout(() => { if (this.bins.get(key) === viva) fn(); }, 0); }
  // Un filtro largo escrito como generador: avanza de a unos 3 ms por tarea y entrega su resultado a `fn`.
  porPartes(key, pasos, fn) {
    const viva = this.bins.get(key), sigue = () => {
      if (this.bins.get(key) !== viva) return;
      const fin = performance.now() + 3; let r; do r = pasos.next(); while (!r.done && performance.now() < fin);
      if (r.done) fn(r.value); else setTimeout(sigue, 0);
    };
    sigue();
  }

  // Pide lo que falta alrededor de (x, z): imagen en el bloque de 4×4 zonas centrado en el jugador, datos en 3×3.
  update(renderer, x, z) {
    this.renderer = renderer; if (this.fija) ({ x, z } = this.fija); // en la introducción el mapa no sigue a la cámara (intro.js)
    // Lo que se pide solo cambia al avanzar o al terminar una bajada: quieto, se repasa cada 30 cuadros.
    const kx = Math.floor(x / 4), kz = Math.floor(z / 4);
    if (kx === this._kx && kz === this._kz && this.loading.size === this._kl && this.bins.size === this._kb && ++this._v < 30) return;
    this._v = 0; this._kx = kx; this._kz = kz; this._kl = this.loading.size; this._kb = this.bins.size;
    const S = this.size, fx = x / S, fz = z / S;
    const bx = Math.floor(fx - RING / 2 + 0.5), bz = Math.floor(fz - RING / 2 + 0.5), want = [];
    for (let j = bz; j < bz + RING; j++) for (let i = bx; i < bx + RING; i++) {
      const k = (((j % RING) + RING) % RING) * RING + (((i % RING) + RING) % RING), key = i + '_' + j;
      this.slotWant[k] = key;
      const s = this.slot[k];
      if ((s.x !== i || s.y !== j) && this.hasImg.has(key)) want.push({ kind: 'img', i, j, k, key, d: Math.hypot(i + 0.5 - fx, j + 0.5 - fz) });
    }
    const ci = Math.floor(fx), cj = Math.floor(fz);
    const pide = (ci, cj, fx, fz, mas) => {
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        const key = i + '_' + j;
        if (this.hasBin.has(key) && !this.bins.has(key) && (!this.solo || this.solo.has(key))) want.push({ kind: 'bin', i, j, key, d: Math.hypot(i + 0.5 - fx, j + 0.5 - fz) + mas });
      }
    };
    pide(ci, cj, fx, fz, 0);
    const O = this.otra, oi = O ? Math.floor(O.x / S) : ci, oj = O ? Math.floor(O.z / S) : cj; if (O) pide(oi, oj, O.x / S, O.z / S, 9); // los otros sectores de la introducción (intro.js)
    // Las zonas de datos que quedaron lejos se sueltan (la vegetación ya copió lo que necesitaba).
    for (const [key, d] of this.bins) { const [i, j] = key.split('_').map(Number); if ((Math.abs(i - ci) > 2 || Math.abs(j - cj) > 2) && (Math.abs(i - oi) > 2 || Math.abs(j - oj) > 2)) { this.bins.delete(key); if (this.onDrop) this.onDrop(key, d); } }
    want.sort((a, b) => a.d - b.d);
    for (const w of want) {
      if (this.loading.size >= MAX_LOADS) break;
      const id = w.kind + w.key; if (this.loading.has(id)) continue;
      this.loading.add(id);
      (w.kind === 'img' ? this._loadImg(w) : this._loadBin(w)).catch((e) => console.warn('zona', w.key, e)).finally(() => this.loading.delete(id));
    }
  }

  async _loadImg({ i, j, k, key }) {
    const res = await fetch(new URL(rutaZona('img', `${key}.webp`), import.meta.url));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob(); this.stats.bytes += blob.size;
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: this.px, resizeHeight: this.px, resizeQuality: 'high' });
    if (this.slotWant[k] !== key) { bmp.close(); return; } // el jugador ya se fue de ahí
    const pos = new THREE.Vector2((((i % RING) + RING) % RING) * this.px, (((j % RING) + RING) % RING) * this.px);
    sube(this.renderer, bmp, this.tex, pos.x, pos.y, true); // regenera los mipmaps de la textura completa
    bmp.close();
    this.slot[k].set(i, j); this.stats.img++;
  }

  async _loadBin({ key }) {
    const url = new URL(rutaZona('bin', `${key}.bin`), import.meta.url), h = await enHilo(url, { tipo: 'zona', key, size: this.size });
    let data, bytes;
    if (h) {
      if (!h.r) throw new Error(`HTTP ${h.estado}`);
      ({ bytes, ...data } = h.r);
    } else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      bytes = buf.length; data = decodeZone(buf, key, this.size);
    }
    this.stats.bytes += bytes; this.stats.bin++;
    if (this.preBin) await this.preBin(key, data);
    this.bins.set(key, data);
    if (this.onBin) this.onBin(key, data);
  }
}
