// Versiones empaquetadas de archivos de data/ (<archivo>.p, las hace tools/empaca.mjs). Dan los mismos bytes que el
// original ya descomprimido. Si el .p falta o falla, se usa el original: código y datos de distinta fecha no rompen el juego.
// PAQUETES:inicio (lo escribe tools/empaca.mjs; no editar a mano): archivo → bytes de su .p
export const PAQUETES = {
  'core_hi.dem': 5846831,
  'core_lo.dem': 2107204,
  'ctx.dem': 847271,
  'lines.bin': 888526,
  'streets_res.bin': 1031999,
  'cerros.bin': 122746,
  'cerros_verde.bin': 502185,
  'cruces.bin': 208071,
};
// PAQUETES:fin

const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

// 'PQF1': diferencia entre palabras de `ancho` bytes separadas `salto` palabras, luego bytes agrupados por columna de
// registros de `paso` bytes, luego gzip.
export async function quitaFiltro(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), ancho = b[4], paso = b[5], salto = dv.getUint16(6, true);
  let a = await gunzip(b.subarray(12));
  if (a.length !== dv.getUint32(8, true)) throw new Error('paquete cortado');
  if (paso > 1) {
    const o = a.slice(), n = Math.floor(a.length / paso);
    for (let k = 0, p = 0; k < paso; k++) for (let i = 0; i < n; i++) o[i * paso + k] = a[p++];
    a = o;
  }
  if (salto) {
    const T = ancho === 4 ? Uint32Array : ancho === 2 ? Uint16Array : Uint8Array, v = new T(a.buffer, 0, Math.floor(a.length / ancho));
    for (let i = salto; i < v.length; i++) v[i] += v[i - salto];
  }
  return a;
}

const ruta = (u) => new URL(u, new URL('../data/', import.meta.url));
async function crudo(u) { // el archivo original, descomprimido si venía en gzip
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${u.pathname}: HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return b[0] === 31 && b[1] === 139 ? gunzip(b) : b;
}

// ArrayBuffer con el contenido de data/<nombre>.
export async function bajar(nombre) {
  if (PAQUETES[nombre]) {
    try {
      const r = await fetch(ruta(nombre + '.p'));
      if (r.ok) return (await quitaFiltro(new Uint8Array(await r.arrayBuffer()))).buffer;
    } catch (e) { console.warn('[paquete]', nombre, e); }
  }
  return (await crudo(ruta(nombre))).buffer;
}
