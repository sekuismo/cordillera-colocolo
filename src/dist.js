// ¿Math.hypot(dx, dz) < r? Math.hypot no lo optimiza el navegador y deja basura en cada llamada; al armar una zona se pregunta
// millones de veces. Se compara con los cuadrados y solo en el filo (una parte en un millón) se llama a hypot, así da lo mismo.
export const menosDe = (dx, dz, r) => {
  const d2 = dx * dx + dz * dz, r2 = r * r;
  return r > 0 && (d2 < r2 * 0.999999 || (d2 <= r2 * 1.000001 && Math.hypot(dx, dz) < r));
};
