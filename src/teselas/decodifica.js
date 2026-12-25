// Decodificador UBT1 candidato para el juego: sin dependencias. Recibe el archivo ya descomprimido (Uint8Array). Formato en ubt.py.
export const CAPAS = ['calzada', 'agua', 'verde', 'paseo', 'servicio', 'vereda', 'interior'];
export function decodifica(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); if (dv.getUint32(0, true) !== 0x31544255) throw new Error('no es UBT1');
  const nivel = b[4], modo = b[5], u = b[6], nf = b[7], x0 = dv.getInt32(8, true), z0 = dv.getInt32(12, true), n = dv.getUint32(16, true);
  const ini = [], fin = []; let o = 20 + 4 * nf; for (let i = 0; i < nf; i++) { ini.push(o); o += dv.getUint32(20 + 4 * i, true); fin.push(o); }
  if (o !== b.length) throw new Error('largo de flujos');
  const cuenta = (i) => { let c = 0; for (let p = ini[i]; p < fin[i]; p++) if (b[p] < 128) c++; return c; };
  const V = (i) => { const r = new Uint32Array(cuenta(i)); for (let p = ini[i], k = 0; p < fin[i]; k++) { let v = 0, s = 0, t; do { t = b[p++]; v |= (t & 127) << s; s += 7; } while (t > 127); r[k] = v; } return r; };
  const D = (i) => { const r = new Int32Array(cuenta(i)); for (let p = ini[i], k = 0, a = 0; p < fin[i]; k++) { let v = 0, s = 0, t; do { t = b[p++]; v |= (t & 127) << s; s += 7; } while (t > 127); a += (v >>> 1) ^ -(v & 1); r[k] = a; } return r; };
  const B = (i) => b.subarray(ini[i], fin[i]), geom = (i) => ({ anillos: V(i), verts: V(i + 1), x: D(i + 2), z: D(i + 3) });
  const c = { nivel, modo, unidad: u / 100, x0, z0, n };
  if (nivel === 3) return { ...c, porCapa: V(0), ...geom(1), solN: V(5), solX: D(6), solZ: D(7), mx: D(8), mz: D(9), ma: D(10), ml: V(11), mw: V(12), mk: V(13), mobN: V(14), mobX: D(15), mobZ: D(16) };
  const e = { ...c, ...geom(0), estilo: B(4), semilla: B(5), fuente: B(7) }, h = B(6); e.alto = new Uint16Array(n); for (let k = 0; k < n; k++) e.alto[k] = h[k] | (h[k + n] << 8); // decímetros
  if (nivel === 0) { e.nombreEn = V(8); for (let k = 1; k < e.nombreEn.length; k++) e.nombreEn[k] += e.nombreEn[k - 1]; e.nombres = nf > 9 && fin[9] > ini[9] ? new TextDecoder().decode(B(9)).split('\n') : []; }
  if (nivel === 2) { e.tesela = V(8); for (let k = 1; k < e.tesela.length; k++) e.tesela[k] += e.tesela[k - 1]; e.porTesela = V(9); const d = V(10); let k = 0; for (const q of e.porTesela) for (let j = 0, a = 0; j < q; j++, k++) d[k] = a += d[k]; e.indice = d; }
  return e;
}
