// Lo que comparten la foto y el juego: la vista común, las clases y el puntaje.
// La vista común es una cámara sin inclinar, de 90° de ancho, mirando hacia `rumbo` (0 = norte, crece al este). Foto y juego se
// muestrean con los mismos rayos, así que da lo mismo si la foto es normal o de 360°.
export const NX = 80, NY = 60, FOV = 90; // grados de ancho
export const CLASES = ['cielo', 'edificio', 'cierro', 'vegetacion', 'calzada', 'vereda', 'terreno'];
export const NADA = 255; // no se compara: fuera de la foto, autos, gente, el propio auto o sin clasificar

// Rayo (este, norte, arriba) del centro de cada celda, fila por fila desde arriba a la izquierda.
export function rayos(rumbo) {
  const a = (rumbo * Math.PI) / 180, t = Math.tan((FOV * Math.PI) / 360), s = Math.sin(a), c = Math.cos(a), R = new Float64Array(NX * NY * 3);
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k += 3) {
    const u = ((i + 0.5) / NX * 2 - 1) * t, v = (1 - (j + 0.5) / NY * 2) * t * NY / NX, l = Math.hypot(1, u, v);
    R[k] = (s + c * u) / l; R[k + 1] = (c - s * u) / l; R[k + 2] = v / l;
  }
  return R;
}

// Puntaje de 0 a 100 de un lugar. `cantidad`: cuánto ocupa cada clase; `lugar`: si cada celda cae en la misma clase.
// Solo cuentan las celdas conocidas en los dos lados.
export function puntaje(foto, juego) {
  const n = CLASES.length, f = new Float64Array(n), g = new Float64Array(n); let N = 0, igual = 0;
  for (let k = 0; k < foto.length; k++) { const a = foto[k], b = juego[k]; if (a === NADA || b === NADA) continue; N++; f[a]++; g[b]++; if (a === b) igual++; }
  if (!N) return null;
  let dif = 0; for (let c = 0; c < n; c++) { f[c] /= N; g[c] /= N; dif += Math.abs(f[c] - g[c]); }
  const cantidad = 100 * (1 - dif / 2), lugar = (100 * igual) / N;
  return { total: (cantidad + lugar) / 2, cantidad, lugar, visto: N / foto.length, foto: Array.from(f), juego: Array.from(g) };
}

// Celdas en texto corto: "0x31,5x9…" (clase x repeticiones).
export const aTexto = (c) => { const L = []; for (let i = 0, n = 1; i < c.length; i += n) { for (n = 1; c[i + n] === c[i] && i + n < c.length; n++); L.push(c[i] + 'x' + n); } return L.join(','); };
export const deTexto = (t) => Uint8Array.from(t.split(',').flatMap((p) => { const [v, n] = p.split('x').map(Number); return new Array(n).fill(v); }));
