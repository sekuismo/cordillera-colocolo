// Copia de A (registros de n números) solo con los que cumplen queda(x, z, k). Sin arreglos intermedios: las zonas traen cientos
// de miles de árboles y pasan por varios filtros al llegar.
export function compacta(A, n, queda) {
  const o = new Float32Array(A.length); let m = 0;
  for (let k = 0; k < A.length; k += n) if (queda(A[k], A[k + 1], k)) for (let i = 0; i < n; i++) o[m++] = A[k + i];
  return m === A.length ? o : o.slice(0, m);
}
// Lo mismo, como generador: se corta cada tanto, para repartir en varias tareas los filtros de una zona que llega.
export function* compactaPasos(A, n, queda) {
  const o = new Float32Array(A.length); let m = 0;
  for (let k = 0, v = 0; k < A.length; k += n) { if (!(++v & 4095)) yield; if (queda(A[k], A[k + 1], k)) for (let i = 0; i < n; i++) o[m++] = A[k + i]; }
  return m === A.length ? o : o.slice(0, m);
}
// Los primeros números de unas claves 'x,z,...': con ellos se descarta casi todo sin armar el texto de cada registro.
export const primeros = (claves) => new Set(Array.from(claves, (k) => +k.split(',')[0]));
// ¿Math.hypot(dx, dz) < r? Math.hypot no lo optimiza el navegador y deja basura en cada llamada; al armar una zona se pregunta
// millones de veces. Se compara con los cuadrados y solo en el filo (una parte en un millón) se llama a hypot, así da lo mismo.
export const menosDe = (dx, dz, r) => {
  const d2 = dx * dx + dz * dz, r2 = r * r;
  return r > 0 && (d2 < r2 * 0.999999 || (d2 <= r2 * 1.000001 && Math.hypot(dx, dz) < r));
};
