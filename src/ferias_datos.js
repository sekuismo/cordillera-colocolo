// Formato de data/ferias/<zona>.bin (lo escribe tools/ferias/arma.mjs) y geometría de las ranuras, compartida por el juego y las
// pruebas. No usa nada más.
// gzip de: 'FER1', u16 cuántas, y por feria: u16 id, u32 x, u32 z (decímetros), u16 puntos, (i16 dx, i16 dz) por cada punto
// siguiente, u8 corrimiento (dm del eje de la calle al centro del puesto), u16 ranuras, u8 por ranura.
// El recorrido es el eje de la calle. La ranura k está en el metro PASO/2 + k·PASO. Cada byte: bit 0 y 1, puesto a la izquierda y
// a la derecha; bit 2 y 3, camioneta detrás; bit 4, esquina o cruce (queda libre).
export const ZONA = 4096, PASO = 3, FRENTE = 2.9, FONDO = 2.0, ATRAS = 2.2; // m: ranura, puesto y, desde su centro, el de la camioneta
export const IZQ = 0, DER = 1, P_IZQ = 1, P_DER = 2, C_IZQ = 4, C_DER = 8, CRUCE = 16;

export function leer(buf) {
  const v = new DataView(buf), out = []; let o = 6;
  for (let n = v.getUint16(4, true), i = 0; i < n; i++) {
    const id = v.getUint16(o, true); let x = v.getUint32(o + 2, true), z = v.getUint32(o + 6, true); const np = v.getUint16(o + 10, true); o += 12;
    const p = [x / 10, z / 10];
    for (let k = 1; k < np; k++, o += 4) { x += v.getInt16(o, true); z += v.getInt16(o + 2, true); p.push(x / 10, z / 10); }
    const off = v.getUint8(o) / 10, nr = v.getUint16(o + 1, true); o += 3;
    out.push(recorrido(id, p, off, new Uint8Array(buf.slice(o, o + nr)))); o += nr;
  }
  return out;
}

export function recorrido(id, p, off, ranuras) {
  const s = [0];
  for (let k = 2; k < p.length; k += 2) s.push(s[s.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
  return { id, p, s, largo: s[s.length - 1], off, ranuras };
}

// Punto del eje en el metro m: [x, z].
export function punto(f, m) {
  const { p, s } = f; let i = 1;
  while (i < s.length - 1 && s[i] < m) i++;
  const t = (m - s[i - 1]) / (s[i] - s[i - 1] || 1), a = (i - 1) * 2;
  return [p[a] + (p[a + 2] - p[a]) * t, p[a + 1] + (p[a + 3] - p[a + 1]) * t];
}

// La ranura k por un lado: centro (x, z), eje de la calle (ux, uz) y normal hacia afuera (nx, nz).
export function ranura(f, k, lado, mas = 0) {
  const m = PASO / 2 + k * PASO, c = punto(f, m), a = punto(f, m - 1.5), b = punto(f, m + 1.5);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, g = lado === IZQ ? 1 : -1;
  const nx = uz * g, nz = -ux * g, d = f.off + mas;
  return { x: c[0] + nx * d, z: c[1] + nz * d, ux, uz, nx, nz };
}

// Azar fijo por feria, ranura, lado y para qué.
export const sorteo = (id, k, lado, q = 0) => {
  let h = Math.imul(id + 1, 374761393) ^ Math.imul(k + 7, 668265263) ^ Math.imul(lado * 97 + q + 3, 2246822519);
  h = Math.imul(h ^ (h >>> 15), 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
