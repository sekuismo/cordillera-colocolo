// Worker de teselas: baja, descomprime, decodifica, corta el suelo y arma la geometría. El hilo principal solo la sube a la GPU.
import { decodifica } from './decodifica.js';
import { fuenteUrban, creaTesela, armaTesela, armaBloque, relieve, transferibles } from './arma.js';
let C = null, Tesela, THREE; const cache = new Map();
async function baja(tipo, k) { // las últimas 160 teselas decodificadas quedan a mano: las vecinas se piden unas a otras
  const id = `${tipo}/${k}`; let p = cache.get(id);
  if (p) { cache.delete(id); cache.set(id, p); return p; }
  p = (async () => { const r = await fetch(new URL(`${id}.ubt`, C.datos)); if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`); return decodifica(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); })();
  cache.set(id, p); p.catch(() => cache.delete(id)); if (cache.size > 160) cache.delete(cache.keys().next().value); return p;
}
const inicia = async (d) => {
  C = d; THREE = await import(d.three);
  const url = URL.createObjectURL(new Blob([fuenteUrban(await (await fetch(d.urban)).text(), d.three)], { type: 'text/javascript' }));
  Tesela = creaTesela((await import(url)).Urban, THREE); URL.revokeObjectURL(url);
};
let listo, cola = Promise.resolve();
self.onmessage = ({ data: d }) => {
  if (d.tipo === 'inicia') { listo = inicia(d); listo.then(() => postMessage({ tipo: 'listo' }), (e) => postMessage({ tipo: 'error', error: String(e) })); return; }
  cola = cola.then(async () => {
    try {
      await listo; let r; const hf = relieve(d.core, d.ctx, C.banda);
      if (d.tipo === 'tesela') {
        const [e, s, ...v] = await Promise.all([baja('vereda', d.clave), d.suelo ? baja('suelo', d.clave) : null, ...d.vecinas.map(([k]) => baja('vereda', k).catch(() => null))]), t0 = performance.now();
        r = armaTesela(Tesela, THREE, { e, s, vecinas: v.map((q, i) => [q, d.vecinas[i][1]]).filter((q) => q[0]), ctx: d.reglas, hf, manifest: C.manifest, sol: d.sol && new THREE.Vector3(...d.sol), formato: C.formato }); r.ms = performance.now() - t0;
      } else {
        const E = await Promise.all(d.teselas.map(([k, c, borde]) => baja('cuadras', c).then((e) => [k, e, borde]))), t0 = performance.now();
        r = armaBloque(THREE, { x0: d.x0, z0: d.z0, teselas: E, ctx: d.reglas, hf }); r.ms = performance.now() - t0;
      }
      postMessage({ tipo: d.tipo, clave: d.clave, r }, transferibles(r));
    } catch (e) { postMessage({ tipo: d.tipo, clave: d.clave, error: String((e && e.stack) || e) }); }
  });
};
