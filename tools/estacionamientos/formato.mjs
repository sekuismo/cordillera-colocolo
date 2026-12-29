// Escribe data/estacionamientos/: un archivo por zona de 4096 m y un índice. El formato lo lee src/estacionamientos_datos.js.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const Z = 4096;
export function escribe(dir, filas, extras) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const zonas = new Map(), zona = (x, z) => {
    const i = Math.floor(x / Z), j = Math.floor(z / Z), k = i + '_' + j;
    let q = zonas.get(k); if (!q) zonas.set(k, (q = { x0: i * Z, z0: j * Z, filas: [], j: {} }));
    return q;
  };
  for (const f of filas) zona(f.x, f.z).filas.push(f);
  for (const [tipo, lista] of Object.entries(extras)) for (const e of lista) {
    const q = zona(e[0], e[1]), dm = (v, i) => Math.round((v - (i % 2 ? q.z0 : q.x0)) * 10);
    let fila;
    if (tipo === 'rejas' || tipo === 'banderas') fila = e.slice(0, 4).map(dm);
    else fila = [dm(e[0], 0), dm(e[1], 1), Math.round(e[2] * 100), ...e.slice(3)];
    (q.j[tipo] ||= []).push(fila);
  }
  let total = 0;
  for (const [k, q] of zonas) {
    // por celdas de 64 m y de arriba abajo, para que las diferencias sean chicas
    q.filas.sort((a, b) => Math.floor(a.z / 64) - Math.floor(b.z / 64) || Math.floor(a.x / 64) - Math.floor(b.x / 64) || a.z - b.z || a.x - b.x);
    const n = q.filas.length, B = Buffer.alloc(8 + n * 8);
    B.write('EST1'); B.writeUInt32LE(n, 4);
    let X = 0, Zz = 0;
    q.filas.forEach((f, i) => {
      const x = Math.min(65535, Math.max(0, Math.round((f.x - q.x0) * 8) * 2)), z = Math.min(65535, Math.max(0, Math.round((f.z - q.z0) * 8) * 2));
      // columnas: x, z (diferencias), rumbo, cuántos, clase y banderas
      B.writeUInt16LE((x - X) & 65535, 8 + i * 2); B.writeUInt16LE((z - Zz) & 65535, 8 + n * 2 + i * 2); X = x; Zz = z;
      B.writeUInt16LE((Math.round((((f.a / (2 * Math.PI)) % 1) + 1) * 4096) * 16) & 65535, 8 + n * 4 + i * 2);
      B[8 + n * 6 + i] = f.n | (f.poste ? 128 : 0); B[8 + n * 7 + i] = (f.k & 15) | f.b;
    });
    const z = zlib.gzipSync(Buffer.concat([B, Buffer.from(JSON.stringify(q.j))]), { level: 9 });
    fs.writeFileSync(path.join(dir, k + '.bin'), z); total += z.length;
  }
  const indice = JSON.stringify([...zonas.keys()].sort());
  fs.writeFileSync(path.join(dir, 'index.json'), indice);
  return { total, indice: indice.length, zonas: zonas.size };
}
