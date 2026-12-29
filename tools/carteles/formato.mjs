// Tipos de cartel y formato de data/carteles/<zona>.bin (gzip): u32 largo del JSON de textos, el JSON, u32 n y las columnas
// x, z (u16, 1/16 m dentro de la zona), rumbo (u8), tipo (u8), estilo (u8), ancho (u8, dm), y (u8, dm), texto (u16).
import zlib from 'node:zlib';
export const PARE = 0, CEDA = 1, ESCUELA = 2, CEBRA = 3, NO_ESTACIONAR = 4, PLACA = 5, LIENZO = 6, OBRA = 7, CAMINERO = 8;
export const NOMBRES = ['PARE', 'ceda el paso', 'zona de escuela y 30', 'paso de cebra', 'no estacionar', 'placa de institución', 'lienzo', 'obra', 'caminero'];
export const DE_POSTE = [PARE, CEDA, ESCUELA, CEBRA, NO_ESTACIONAR, CAMINERO];
export function escribe(lista, x0, z0) {
  const textos = [], idx = new Map(), t = (s) => { if (!idx.has(s)) { idx.set(s, textos.length); textos.push(s); } return idx.get(s); };
  lista.sort((a, b) => a.t - b.t || a.x - b.x || a.z - b.z);
  const ti = lista.map((c) => t(c.texto || '')), j = Buffer.from(JSON.stringify(textos)), n = lista.length, B = Buffer.alloc(8 + j.length + n * 11);
  B.writeUInt32LE(j.length, 0); j.copy(B, 4); B.writeUInt32LE(n, 4 + j.length);
  let p = 8 + j.length;
  const u16 = (f) => { lista.forEach((c, i) => B.writeUInt16LE(f(c, i), p + i * 2)); p += n * 2; }, u8 = (f) => { lista.forEach((c, i) => B.writeUInt8(f(c, i), p + i)); p += n; };
  u16((c) => Math.max(0, Math.min(65535, Math.round((c.x - x0) * 16)))); u16((c) => Math.max(0, Math.min(65535, Math.round((c.z - z0) * 16))));
  u8((c) => Math.round((c.yaw / (2 * Math.PI)) * 256) & 255); u8((c) => c.t); u8((c) => c.e || 0); u8((c) => Math.round((c.w || 0) * 10)); u8((c) => Math.round((c.y || 0) * 10)); u16((c, i) => ti[i]);
  return zlib.gzipSync(B, { level: 9 });
}
