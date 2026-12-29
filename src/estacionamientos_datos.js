// Formato de data/estacionamientos/<zona>.bin (lo escribe tools/estacionamientos/formato.mjs). Lo leen el juego y las pruebas.
// gzip de: 'EST1', u32 n, columnas de n filas: x, z (u16, 1/16 m en la zona, en diferencias), rumbo del auto (u16),
// cuántos puestos (7 bits; el 8.º: hay un poste justo antes), clase (4 bits) y banderas; y al final un JSON con lo que va parado.
export const ZONA = 4096;
export const COMERCIO = 0, RESIDENCIAL = 1, OFICINA = 2, OTRO = 3, AUTOMOTORA = 4, MICRO = 5, CAMION = 6, TAXI = 7, CHATARRA = 8, REVISION = 9, TALLER = 10;
export const ANCHO = [2.5, 2.5, 2.5, 2.5, 2.2, 3.3, 3.5, 5.4, 2.3, 2.5, 2.5], LARGO = [5, 5, 5, 5, 4.8, 12.4, 8.2, 5, 4.6, 5, 5];
// Banderas. En las micros, AZUL quiere decir que no son de RED.
export const AZUL = 0x10, TOPES = 0x20, AMARILLO = 0x40, PASILLO = 0x80;

// Fila: (x, z) centro del primer puesto, (ax, az) hacia el fondo del puesto; los siguientes avanzan hacia (−az, ax).
export function leer(buf, ix, iz) {
  const v = new DataView(buf), filas = [], x0 = ix * ZONA, z0 = iz * ZONA;
  if (v.getUint32(0, true) !== 0x31545345) return { filas, cosas: {} };
  const n = v.getUint32(4, true);
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) {
    x = (x + v.getUint16(8 + i * 2, true)) & 65535; z = (z + v.getUint16(8 + n * 2 + i * 2, true)) & 65535;
    const a = (v.getUint16(8 + n * 4 + i * 2, true) / 65536) * 2 * Math.PI, c = v.getUint8(8 + n * 6 + i), k = v.getUint8(8 + n * 7 + i);
    filas.push({ x: x0 + x / 16, z: z0 + z / 16, ax: Math.cos(a), az: Math.sin(a), n: c & 127, poste: c > 127, k: k & 15, b: k & 240 });
  }
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8 + n * 8))), cosas = {};
  for (const [t, l] of Object.entries(j)) cosas[t] = l.map((e) => (t === 'rejas' || t === 'banderas' ? [x0 + e[0] / 10, z0 + e[1] / 10, x0 + e[2] / 10, z0 + e[3] / 10] : [x0 + e[0] / 10, z0 + e[1] / 10, e[2] / 100, ...e.slice(3)]));
  return { filas, cosas };
}
