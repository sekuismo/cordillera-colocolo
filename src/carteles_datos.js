// Tipos de cartel y lectura de data/carteles/<zona>.bin (el formato está en tools/carteles/formato.mjs).
export const ZONA = 4096, PARE = 0, CEDA = 1, ESCUELA = 2, CEBRA = 3, NO_ESTACIONAR = 4, PLACA = 5, LIENZO = 6, OBRA = 7, CAMINERO = 8;
export function leer(buf, ix, iz) {
  const v = new DataView(buf), lj = v.getUint32(0, true), textos = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, lj))), n = v.getUint32(4 + lj, true), p = 8 + lj, out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = {
    x: ix * ZONA + v.getUint16(p + i * 2, true) / 16, z: iz * ZONA + v.getUint16(p + n * 2 + i * 2, true) / 16,
    yaw: (v.getUint8(p + n * 4 + i) / 256) * 2 * Math.PI, t: v.getUint8(p + n * 5 + i), e: v.getUint8(p + n * 6 + i), w: v.getUint8(p + n * 7 + i) / 10, y: v.getUint8(p + n * 8 + i) / 10,
    texto: textos[v.getUint16(p + n * 9 + i * 2, true)],
  };
  return out;
}
