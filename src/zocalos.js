// Zócalo de las casas en ladera: cada casa se apoya en el suelo de su centro, y donde el cerro cae (o lo corta un camino) una
// esquina quedaba al aire. Aquí se mide cuánto debe bajar el muro para llegar al punto más bajo de su contorno. El piso, la puerta
// y las ventanas no se mueven, y como el muro baja a plomo desde la misma planta, el choque (props.collide) sigue siendo el que se ve.
export const HUNDIDO = 0.5, TOPE = 4; // m: del piso al origen de la casa (props.js); muro a la vista desde el que ya no se tapa: ahí el dato está malo
const PASO = 3, ENTRA = 0.2;          // m: entre muestras del contorno; lo que el muro entra en el suelo

// Largo, ancho y alto del muro bajo el origen, en metros, tal como los dibuja el vertex shader (TYPE 5).
export function caja(sc, v, o) {
  const n = Math.floor(v);
  if (sc < 0) { const q = -sc, p = Math.max(1, n); o.hx = Math.floor(q / 1000) * 0.05; o.hz = (q - Math.floor(q / 1000) * 1000) * 0.05; o.pie = 0.5 / 2.7 * (p * 2.9 + 0.3 + (p < 2.5 ? ((v * 7.31) % 1 - 0.35) * 0.9 : 0)); }
  else { const k = 1 + n * 0.05; o.hx = 3.5 * sc * k; o.hz = 2.7 * sc * k; o.pie = 0.5 * sc * (1 + n * 0.9); }
  return o;
}
const O = {};
// alto(x, z): suelo. y: origen de la casa. Devuelve los metros que baja el muro (0: ya llega) y, si el muro a la vista pasa de
// TOPE, ese largo en negativo.
export function zocalo(alto, x, y, z, giro, sc, v) {
  const { hx, hz, pie } = caja(sc, v, O), c = Math.cos(giro), s = Math.sin(giro), suelo = (lx, lz) => alto(x + c * lx + s * lz, z - s * lx + c * lz);
  let min = Math.min(suelo(hx, hz), suelo(-hx, hz), suelo(hx, -hz), suelo(-hx, -hz));
  if (min > y + HUNDIDO - 0.15) return 0; // terreno parejo: no hace falta recorrer el contorno
  const a = Math.ceil(2 * hx / PASO), b = Math.ceil(2 * hz / PASO);
  for (let i = 1; i < a; i++) { const l = -hx + 2 * hx * i / a; min = Math.min(min, suelo(l, hz), suelo(l, -hz)); }
  for (let i = 1; i < b; i++) { const l = -hz + 2 * hz * i / b; min = Math.min(min, suelo(hx, l), suelo(-hx, l)); }
  const vista = y + HUNDIDO - min; if (vista > TOPE) return -vista;
  return Math.max(0, y - pie - min + ENTRA);
}
