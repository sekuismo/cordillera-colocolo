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
  'cuadras/bellavista.glb': 252342,
  'cuadras/bellavista_norte.bin': 52385,
  'cuadras/bellavista_sur.glb': 439174,
  'cuadras/bellavista_sur_telefono.glb': 169244,
  'cuadras/bellavista_telefono.glb': 114225,
  'cuadras/castillo_pio_nono.glb': 18510,
  'cuadras/castillo_pio_nono_telefono.glb': 18510,
  'cuadras/comercio.glb': 440872,
  'cuadras/comercio_sur_poniente.glb': 27307,
  'cuadras/comercio_sur_poniente_telefono.glb': 21853,
  'cuadras/comercio_telefono.glb': 153265,
  'cuadras/cuatro_sur.glb': 55757,
  'cuadras/cuatro_sur_telefono.glb': 47730,
  'cuadras/don_drinks.glb': 35815,
  'cuadras/don_drinks_telefono.glb': 32417,
  'cuadras/donde_ramos.glb': 48810,
  'cuadras/donde_ramos_telefono.glb': 40253,
  'cuadras/esquina_un_sur.glb': 79273,
  'cuadras/esquina_volcan.glb': 56060,
  'cuadras/estacion_mapocho.glb': 210199,
  'cuadras/estacion_mapocho_telefono.glb': 106994,
  'cuadras/farmacia.glb': 24272,
  'cuadras/farmacia_telefono.glb': 24177,
  'cuadras/funeraria.glb': 47339,
  'cuadras/funeraria_telefono.glb': 41662,
  'cuadras/gam.glb': 6832,
  'cuadras/gam_telefono.glb': 6832,
  'cuadras/iglesia_divina_providencia.glb': 22703,
  'cuadras/iglesia_divina_providencia_telefono.glb': 22703,
  'cuadras/jardin_maipo.glb': 49606,
  'cuadras/jardin_maipo_telefono.glb': 39185,
  'cuadras/la_florida.glb': 240800,
  'cuadras/la_florida_telefono.glb': 125630,
  'cuadras/mercado_central.glb': 180496,
  'cuadras/mercado_central_telefono.glb': 131984,
  'cuadras/municipalidad_nunoa.glb': 5481,
  'cuadras/municipalidad_nunoa_telefono.glb': 5481,
  'cuadras/nunoa.glb': 268174,
  'cuadras/nunoa_telefono.glb': 132295,
  'cuadras/pa_nororiente.glb': 21435,
  'cuadras/pa_nororiente_telefono.glb': 20710,
  'cuadras/pa_poniente.glb': 55543,
  'cuadras/pa_poniente_telefono.glb': 54514,
  'cuadras/pannus.glb': 53244,
  'cuadras/pannus_telefono.glb': 47535,
  'cuadras/pio_nono_a_oriente.bin': 55799,
  'cuadras/pio_nono_a_poniente.bin': 48195,
  'cuadras/pio_nono_b_oriente.bin': 35930,
  'cuadras/pio_nono_b_poniente.bin': 35650,
  'cuadras/pio_nono_c_oriente.bin': 28324,
  'cuadras/pio_nono_c_poniente.bin': 27731,
  'cuadras/pio_nono_derecho.bin': 15571,
  'cuadras/plaza_norte.glb': 123598,
  'cuadras/plaza_norte_telefono.glb': 65035,
  'cuadras/plaza_pa_interior.glb': 61460,
  'cuadras/plaza_pa_interior_telefono.glb': 32866,
  'cuadras/plaza_poniente.glb': 503820,
  'cuadras/plaza_poniente_telefono.glb': 157478,
  'cuadras/plaza_puente_alto.glb': 230239,
  'cuadras/plaza_puente_alto_telefono.glb': 114376,
  'cuadras/plaza_sur.glb': 219645,
  'cuadras/plaza_sur_telefono.glb': 59596,
  'cuadras/pollos_pio.glb': 46306,
  'cuadras/pollos_pio_telefono.glb': 40403,
  'cuadras/providencia.glb': 223552,
  'cuadras/providencia_telefono.glb': 111727,
  'cuadras/puente_alto.glb': 221075,
  'cuadras/puente_alto_telefono.glb': 105917,
  'cuadras/sanatorio.glb': 161453,
  'cuadras/sanatorio_telefono.glb': 68392,
  'cuadras/trucco_locales.glb': 24551,
  'cuadras/trucco_locales_telefono.glb': 23081,
  'cuadras/turri.glb': 37497,
  'cuadras/turri_telefono.glb': 29006,
  'cuadras/volcan_wiken.glb': 43967,
  'cuadras/volcan_wiken_telefono.glb': 38146,
  'cuadras/washington_nunoa.glb': 53451,
  'cuadras/washington_nunoa_telefono.glb': 49902,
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
