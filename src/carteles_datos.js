// Tipos de cartel y lectura de data/carteles/<zona>.bin (el formato está en tools/carteles/formato.mjs).
export const ZONA = 4096, PARE = 0, CEDA = 1, ESCUELA = 2, CEBRA = 3, NO_ESTACIONAR = 4, PLACA = 5, LIENZO = 6, OBRA = 7, CAMINERO = 8;
export const VELOCIDAD = 9, NO_IZQ = 10, NO_DER = 11, NO_SEGUIR = 12, NO_U = 13, SOLO_DER = 14, SOLO_IZQ = 15, POR_DER = 16, POR_IZQ = 17, AMBOS = 18, NO_DETENER = 19, PLACA_NO_EST = 20,
  LOMO = 21, IRREGULAR = 22, SEMAFORO = 23, CURVA_DER = 24, CURVA_IZQ = 25, ANGOSTA_DER = 26, ANGOSTA_IZQ = 27, NO_ADELANTAR = 29;
export const ROMBOS = [ESCUELA, CEBRA, LOMO, IRREGULAR, SEMAFORO, CURVA_DER, CURVA_IZQ, ANGOSTA_DER, ANGOSTA_IZQ];
export const DE_SENAL = (t) => t < PLACA || t >= VELOCIDAD;
export const NOMBRES = ['PARE', 'ceda el paso', 'niños', 'paso peatonal', 'no estacionar', 'placa de institución', 'lienzo', 'obra', 'caminero', 'velocidad máxima', 'no virar izquierda', 'no virar derecha', 'no seguir derecho', 'no virar en U',
  'viraje obligado derecha', 'viraje obligado izquierda', 'paso por la derecha', 'paso por la izquierda', 'paso por ambos lados', 'no detenerse', 'no estacionar (placa)', 'resalto', 'pavimento irregular', 'semáforo próximo',
  'curva derecha', 'curva izquierda', 'angostamiento derecha', 'angostamiento izquierda', '', 'no adelantar'];
export function leer(buf, ix, iz) {
  const v = new DataView(buf), lj = v.getUint32(0, true), textos = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, lj))), n = v.getUint32(4 + lj, true), p = 8 + lj, out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = {
    x: ix * ZONA + v.getUint16(p + i * 2, true) / 16, z: iz * ZONA + v.getUint16(p + n * 2 + i * 2, true) / 16,
    yaw: (v.getUint8(p + n * 4 + i) / 256) * 2 * Math.PI, t: v.getUint8(p + n * 5 + i), e: v.getUint8(p + n * 6 + i), w: v.getUint8(p + n * 7 + i) / 10, y: v.getUint8(p + n * 8 + i) / 10,
    texto: textos[v.getUint16(p + n * 9 + i * 2, true)],
  };
  return out;
}
