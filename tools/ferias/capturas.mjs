// Láminas de ferias en el juego real.  node tools/ferias/capturas.mjs carpeta id[,id...] [--sin] [--q hi|lo] [--vistas pasillo,esquina,lejos] [--hora h]
// --sin: con ?ferias=0 (el antes). PUERTO para correr varias a la vez.
import fs from 'node:fs';
import { abre } from './navegador.mjs';
import { ferias, vistas, diaDe } from './vistas.mjs';

const [salida, ids, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const SIN = r.includes('--sin'), cuales = op('vistas', 'pasillo,esquina,lejos').split(',');
const todas = ferias(); fs.mkdirSync(salida, { recursive: true });
const J = await abre(+process.env.PUERTO || 8140, { q: op('q', 'hi'), extra: SIN ? '&ferias=0' : '' });
for (const id of ids.split(',').map(Number)) {
  const q = todas.find((e) => e.id === id), V = vistas(q), t0 = Date.now();
  const hora = +op('hora', 0) || Math.min(q.h1 - 1, Math.max(q.h0 + 1, 11.5));
  for (const n of cuales) {
    await J.va({ ...V[n], hora, dia: diaDe(q) });
    await J.foto(`${salida}/${id}_${n}${SIN ? '_antes' : ''}${r.includes('--hora') ? '_h' + hora : ''}.jpg`);
  }
  console.log(id, q.comuna, q.nombre, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(await J.pag.evaluate(() => { const f = window.__juego.ferias; return f ? { ...f.stats, cuadros: undefined, gente: window.__juego.vida.gente.length } : {}; })));
}
console.log('avisos:', [...new Set(J.avisos)].slice(0, 10));
await J.cierra();
