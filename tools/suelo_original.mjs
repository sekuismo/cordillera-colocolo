// Cuál es el original de un archivo de data/ (crudo o ya horneado) y cómo escribir sin perderlo.
// Los originales se guardan como <originales>/<archivo>.<sha256> y nunca se sobrescriben con otro contenido.
// Lo horneado se reconoce por huella en <originales>/registro.json y en data/suelo_horneado.json.
// build_suelo.py repite la lectura de estas tres cosas: si cambia el formato, cambiar ambos.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const sha = (b) => createHash('sha256').update(b).digest('hex');
export const leer = (f) => fs.readFile(f).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });

// HORNEAR_FALLA=n:fase corta el proceso en la escritura n (antes | medio | despues), para probar la recuperación.
let escrituras = 0;
const [fallaN, fallaFase] = (process.env.HORNEAR_FALLA || '').split(':');
const cortar = (fase) => { if (+fallaN === escrituras && fallaFase === fase) process.exit(99); };

export async function escribir(file, buf) { // atómica: o queda el archivo anterior completo, o el nuevo completo
  escrituras++;
  cortar('antes');
  const tmp = `${file}.tmp-${process.pid}`;
  const h = await fs.open(tmp, 'w');
  try {
    if (+fallaN === escrituras && fallaFase === 'medio') { await h.writeFile(buf.subarray(0, buf.length >> 1)); process.exit(99); }
    await h.writeFile(buf);
    await h.sync();
  } finally { await h.close(); }
  try { await fs.rename(tmp, file); } catch (e) { await fs.rm(tmp, { force: true }); throw e; }
  cortar('despues');
}

export async function estado(data, orig) {
  const marca = JSON.parse((await leer(path.join(data, 'suelo_horneado.json'))) || '{"files":{}}');
  const registro = JSON.parse((await leer(path.join(orig, 'registro.json'))) || '{}');
  const horneados = (f) => { // huella horneada → huella de su original
    const m = marca.files[f], mapa = { ...registro[f] };
    if (m) for (const h of [m.horneado, ...(m.anteriores || [])]) if (h !== m.original) mapa[h] ??= m.original;
    return mapa;
  };
  return { marca, registro, horneados };
}

// Devuelve el original de data/<f>. Falla si está horneado y no hay copia íntegra de su original.
export async function original(data, orig, f, est) {
  const actual = await fs.readFile(path.join(data, f)), s = sha(actual), de = (est || await estado(data, orig)).horneados(f)[s];
  if (!de || de === s) return { buf: actual, sha: s, actual, horneado: false };
  const copia = await leer(path.join(orig, `${f}.${de}`));
  if (!copia || sha(copia) !== de) {
    // Sin redirección de la terminal (PowerShell corrompe binarios) y sin tocar data/: solo crea la copia que falta.
    const destino = path.relative(path.dirname(data), path.join(orig, `${f}.${de}`)).replaceAll('\\', '/');
    throw new Error(`${f} está horneado y su original (${de.slice(0, 12)}) falta o está dañado en ${orig}. Recupéralo desde un commit anterior al horneado, en la raíz del repo (si hay una copia dañada, muévela antes):\n`
      + `node -e "require('fs').writeFileSync('${destino}', require('child_process').execFileSync('git', ['cat-file', '--filters', '<commit>:data/${f}'], { maxBuffer: 1e9 }), { flag: 'wx' })"`);
  }
  return { buf: copia, sha: de, actual, horneado: true };
}
