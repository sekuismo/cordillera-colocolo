// Worker de las zonas: baja, descomprime y decodifica sus binarios fuera del hilo principal (zones.js y corre.js).
import { decodeZone, leeCorre } from './zona-formato.js';

self.onmessage = async ({ data: { id, tipo, url, key, size, ids } }) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return postMessage({ id, estado: res.status });
    const buf = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (tipo === 'zona') { const r = { ...decodeZone(buf, key, size), bytes: buf.length }; postMessage({ id, r }, [r.trees.buffer, r.bld.buffer]); }
    else { const r = leeCorre(buf, ids); postMessage({ id, r }, r ? [r.nodos.buffer, r.claves.buffer, r.fuentes.buffer, r.fuera.buffer] : []); }
  } catch (e) { postMessage({ id, error: String((e && e.message) || e) }); }
};
