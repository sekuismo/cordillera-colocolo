// Versiones empaquetadas (<archivo>.p, las hace tools/empaca.mjs) de los binarios que lee el hilo principal: columnas de
// diferencias y gzip. Dan los mismos bytes que el original ya descomprimido; si el .p falta o falla, se usa el original.
import { PAQUETES } from './paquete.js';

const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

// 'PQV1' (data/cerros.bin): por cerro, alturas u16 como residuo del predictor plano en dos planos de bytes, y dos capas de bytes.
async function cerros(p) {
  const dv = new DataView(p.buffer, p.byteOffset), n = dv.getUint32(4, true), cajas = [];
  for (let i = 0; i < n; i++) cajas.push([dv.getUint32(8 + i * 8, true), dv.getUint32(12 + i * 8, true)]);
  const a = await gunzip(p.subarray(8 + n * 8)), out = new Uint8Array(a.length);
  let o = 0;
  for (const [w, h] of cajas) {
    const m = w * h, y = new Uint16Array(m);
    for (let k = 0; k < m; k++) {
      const z = a[o + k] | (a[o + m + k] << 8), i = k % w;
      y[k] = ((z >>> 1) ^ -(z & 1)) + (i ? y[k - 1] : 0) + (k >= w ? y[k - w] : 0) - (i && k >= w ? y[k - w - 1] : 0);
      out[o + 2 * k] = y[k] & 255; out[o + 2 * k + 1] = y[k] >> 8;
    }
    out.set(a.subarray(o + 2 * m, o + 4 * m), o + 2 * m); o += 4 * m;
  }
  return out;
}

// 'PQC1' (data/cruces.bin): registros de 12 bytes (x, z int32; rumbo int16; dos bytes) por columnas; x, z y rumbo en diferencias.
async function cruces(p) {
  const a = await gunzip(p.subarray(4)), n = a.length / 12, out = new Uint8Array(a.length), dv = new DataView(out.buffer);
  let x = 0, z = 0, r = 0;
  const lee = (o, k, bytes) => { let v = 0; for (let b = 0; b < bytes; b++) v |= a[o + b * n + k] << (8 * b); return v; };
  for (let k = 0; k < n; k++) {
    x = (x + lee(0, k, 4)) | 0; z = (z + lee(4 * n, k, 4)) | 0; r = (r + lee(8 * n, k, 2)) & 0xffff;
    dv.setInt32(k * 12, x, true); dv.setInt32(k * 12 + 4, z, true); dv.setUint16(k * 12 + 8, r, true);
    out[k * 12 + 10] = a[10 * n + k]; out[k * 12 + 11] = a[11 * n + k];
  }
  return out;
}

// 'PQA1' (data/cerros_verde.bin): la misma cabecera y, por zona, x y z en diferencias (dos planos de bytes) y el byte de cada árbol.
async function arboles(p) {
  const a = await gunzip(p.subarray(4)), dv = new DataView(a.buffer), n = dv.getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n)));
  const out = a.slice(), w = new DataView(out.buffer);
  let o = 4 + n;
  for (const [, , c] of cab.zonas) {
    for (let col = 0; col < 2; col++, o += 2 * c) for (let k = 0, v = 0; k < c; k++) { v = (v + (a[o + k] | (a[o + c + k] << 8))) & 0xffff; w.setUint16(o + 2 * k, v, true); }
    o += c;
  }
  return out;
}

export const FORMATOS = { PQV1: cerros, PQC1: cruces, PQA1: arboles };
export const desempaca = (p) => FORMATOS[String.fromCharCode(p[0], p[1], p[2], p[3])](p);

// El contenido de data/<nombre>, ya descomprimido (ArrayBuffer), o null si no está.
export async function pideDato(nombre) {
  const url = new URL('../data/' + nombre, import.meta.url);
  const baja = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${nombre}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  if (PAQUETES[nombre]) try { return (await desempaca(await baja(url.href + '.p'))).buffer; } catch (e) { console.warn('[paquete]', nombre, e); }
  try { const b = await baja(url); return (b[0] === 31 && b[1] === 139 ? await gunzip(b) : b).buffer; } catch (e) { console.warn('[dato]', e); return null; }
}
