// Versiones empaquetadas de archivos de data/ (<archivo>.p, las hace tools/empaca.mjs y las lee worker.js). Dan los mismos bytes que el
// original ya descomprimido. Si el .p falta o falla, se usa el original: código y datos de distinta fecha no rompen el juego.
// PAQUETES:inicio (lo escribe tools/empaca.mjs; no editar a mano): archivo → bytes de su .p
export const PAQUETES = {
  'core_hi.dem': 5846831,
  'core_lo.dem': 2107204,
  'ctx.dem': 847271,
  'lines.bin': 888526,
  'streets_res.bin': 1031999,
  'land_hi.bin': 860267,
  'land_lo.bin': 268593,
  'cerros.bin': 88224,
  'cruces.bin': 211926,
  'cerros_verde.bin': 493572,
};
// PAQUETES:fin
