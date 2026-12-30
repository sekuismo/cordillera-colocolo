// Un reloj común para lo que se arma de a poco. Cada módulo tenía su propio presupuesto de pocos milisegundos, y cuando
// varios tenían trabajo en el mismo cuadro, sumaban el doble o más. Ahora hay un total por cuadro, repartido en proporción a
// lo que pidió cada uno en el cuadro anterior, con más para quien arma algo cercano. A nadie le toca cero: cada módulo que
// pide avanza en cada cuadro (y todos hacen al menos una pieza, por chico que sea su pedazo).
//   const fin = performance.now() + turno.pide('nombre', msDeSiempre, peso);   peso 2: lo pendiente está cerca
// Caminando el total es chico, porque un tirón se ve. Quieto (recién llegado, mirando) es mayor, para que todo aparezca pronto.
let tope = 6, topeQuieto = 16, total = 6, suma = 0, nueva = 0, x0 = 0, z0 = 0, anda = 0;
let antes = new Map(), ahora = new Map();
export const turno = {
  liviano(si) { tope = si ? 4 : 6; topeQuieto = si ? 12 : 16; },
  empieza(dt, x, z) { // al partir cada cuadro, con dónde está el jugador
    anda = Math.abs(x - x0) + Math.abs(z - z0) > 0.02 ? 1 : anda - dt; x0 = x; z0 = z; // tras andar, se espera 1 s antes de dar más
    total = anda > 0 ? tope : topeQuieto;
    suma = nueva; nueva = 0; const t = antes; antes = ahora; ahora = t; ahora.clear();
  },
  apuro: 0, // detrás del telón de la introducción (intro.js): ms para cada uno, sin tope
  pide(quien, ms, peso = 1) {
    if (this.apuro) return this.apuro;
    const quiere = ms * peso;
    if (!ahora.has(quien)) { ahora.set(quien, quiere); nueva += quiere; }
    const todos = antes.has(quien) ? suma : suma + quiere; // uno que recién llega se suma a los de antes
    return todos <= total ? ms : Math.min(ms, (total * quiere) / todos);
  },
};
