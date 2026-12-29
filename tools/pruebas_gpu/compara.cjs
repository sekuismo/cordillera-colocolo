// Compara las imágenes .raw de dos corridas de ordenes.cjs: píxeles distintos y la mayor diferencia (de 255).
//   node tools/pruebas_gpu/compara.cjs <antes> <despues>
const fs = require('fs');
const [a, b] = process.argv.slice(2);
let mal = 0;
for (const f of fs.readdirSync(a).filter((q) => q.endsWith('.raw')).sort()) {
  if (!fs.existsSync(`${b}/${f}`)) continue;
  const A = fs.readFileSync(`${a}/${f}`), B = fs.readFileSync(`${b}/${f}`); let n = 0, max = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < A.length; i += 4) {
    const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]));
    if (d) { n++; if (d > max) max = d; const x = (i / 4) % 640, y = 359 - Math.floor(i / 4 / 640); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const pct = (100 * n) / (A.length / 4); if (pct > 0.1 || max > 2) mal++;
  console.log(f.padEnd(22), `${n} px (${pct.toFixed(3)} %), máx ${max}`, n ? `caja ${x0},${y0}–${x1},${y1}` : '');
}
console.log(mal ? `FALLA en ${mal}` : 'dentro del criterio');
