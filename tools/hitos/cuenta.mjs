// Triángulos y ms de armado de cada lugar, completo y simple.   node tools/hitos/cuenta.mjs
import { lugares, arma } from './cargar.mjs';
const E = await lugares();
let A = 0, B = 0, peor = 0;
for (const l of E.lugares) {
  if (!l.ficha) { console.log('SIN FICHA', l.id); continue; }
  try {
    const a = arma(E, l, false), b = arma(E, l, true), na = a.molde.M.length / 42, nb = b.molde.M.length / 42;
    A += na; B += nb; peor = Math.max(peor, a.peor);
    const mal = a.molde.M.some((v) => !Number.isFinite(v)) ? ' NaN' : '';
    console.log(l.id.padEnd(20), String(na).padStart(6), String(nb).padStart(5), a.total.toFixed(1).padStart(6), 'ms, trozo', a.peor.toFixed(1), mal);
  } catch (e) { console.log(l.id, 'ERROR', e.stack.split('\n').slice(0, 4).join(' | ')); }
}
const trozos = [];
for (const l of E.lugares) for (const s of [false, true]) { const g = E._arma(l, s); let r; do { const t = performance.now(); r = g.next(); trozos.push(performance.now() - t); } while (!r.done); }
trozos.sort((a, b) => a - b);
console.log('pasos de armado (ya en caliente):', trozos.length, 'mediana', trozos[trozos.length >> 1].toFixed(2), 'ms, p95', trozos[Math.floor(trozos.length * 0.95)].toFixed(2), 'ms, peor', trozos.at(-1).toFixed(2), 'ms');
console.log('total completos', A, 'simples', B, 'trozo más largo', peor.toFixed(1), 'ms');
