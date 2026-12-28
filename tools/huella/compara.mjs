// Compara dos huellas doradas. Falla si cambia algo que no venga declarado.
//   node compara.mjs <antes.json> <despues.json> [declarados.json]   declarados: { "5_15": { "casa": -3, "cierro": "cambia" } }
import fs from 'node:fs';
const [a, b, d] = process.argv.slice(2), A = JSON.parse(fs.readFileSync(a)), B = JSON.parse(fs.readFileSync(b)), D = d ? JSON.parse(fs.readFileSync(d)) : {};
if (A.sin_medir || B.sin_medir) { console.log('SIN RESULTADO: murió un proceso sin error del juego (¿memoria?); hay que repetir la medición'); process.exit(2); }
let mal = 0; const di = (t) => { mal++; if (mal <= 25) console.log(' - ' + t); };
if (B.muertas.length) di(`el juego NO ARRANCA (${B.avisos.find((x) => x.startsWith('NO ARRANCA')) || ''})`);
for (const [k, z] of Object.entries(A.zonas)) {
  const w = B.zonas[k]; if (!w) { if (!B.muertas.includes(k)) di(`${k}: falta la zona`); continue; }
  for (const t of Object.keys(z.sha)) if (z.sha[t] !== w.sha[t]) { const n = z.n[t], m = w.n[t], q = (D[k] || {})[t]; if (q === 'cambia' ? n === m : q !== undefined && q === m - n) continue; if (t !== 'lotes') di(`${k} ${t}: ${n} -> ${m}${n === m ? ' (misma cantidad, otro aspecto o lugar)' : ''}`); }
}
if (A.ciudad && B.ciudad && JSON.stringify(A.ciudad) !== JSON.stringify(B.ciudad)) di(`torres o sus choques: ${JSON.stringify(A.ciudad)} -> ${JSON.stringify(B.ciudad)}`);
for (const x of B.avisos) if (!A.avisos.includes(x) && !x.startsWith('NO ARRANCA')) di('aviso nuevo: ' + x);
console.log(mal ? `NO PASA: ${mal} diferencias sin declarar` : `PASA: ${Object.keys(A.zonas).length} zonas iguales`); process.exit(mal ? 1 : 0);
