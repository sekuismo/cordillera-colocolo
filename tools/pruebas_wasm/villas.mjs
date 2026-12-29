// Arma todas las villas (data/conjuntos) con las clases reales y saca la huella de mallas, casas, choques y sólidos; después
// suelta la mitad y la saca de nuevo. Correr con dos repos y comparar: node villas.mjs <repo>
import { montar, sha } from '../huella/arnes.mjs';
const J = await montar({ repo: process.argv[2] }), C = J.conjuntos;
const huella = () => {
  const m = [];
  C.group.traverse((o) => { if (!o.geometry) return; const g = o.geometry; let t = o.name + g.drawRange.count; for (const [k, a] of Object.entries(g.attributes)) t += k + sha(a.array); if (g.index) t += sha(g.index.array); if (o.instanceMatrix) t += o.count + sha(o.instanceMatrix.array); m.push(t); });
  const ed = C.ed.map((e) => JSON.stringify(e)), S = J.city.solidos;
  const celdas = [...S.celdas].filter(([, l]) => l.length).map(([k, l]) => k + ':' + sha(JSON.stringify(l.map((b) => [b.x, b.z, b.S, b.T])))).sort();
  return { mallas: m.length, huellaMallas: sha(m.join()), casas: ed.length, huellaCasas: sha(ed.join()), bloques: C.bloques.length, solidos: S.b.length, huellaSolidos: sha(S.b.map((b) => `${b.x},${b.z},${b.S}`).join()), celdas: celdas.length, huellaCeldas: sha(celdas.join()) };
};
for (const rec of C.porId.values()) { for (const z of rec.meta.zonas || []) C._zonasVivas.add(z); await C.baja(rec.meta.id); }
for (const rec of C.porId.values()) if (rec.data?.casas) for (const ch of rec.chunks.values()) { C._armaChunk(rec, ch, rec.data, true); C._armaChunk(rec, ch, rec.data, false); }
console.log('todas', JSON.stringify(huella()));
let n = 0; for (const rec of C.porId.values()) if (rec.data && n++ % 2 === 0) C._soltar(rec);
console.log('mitad', JSON.stringify(huella()));
process.exit(0);
