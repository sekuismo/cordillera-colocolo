// Escribe archivos.json: la huella del contenido de cada archivo que el juego puede pedir. Con ella sw.js baja,
// al salir una versión nueva, solo lo que cambió.
//   node tools/publica/archivos.mjs              reescribe archivos.json
//   node tools/publica/archivos.mjs --comprueba  no escribe; sale con 1 si está atrasado
// precarga.mjs lo corre solo. Va después de cambiar version.json y del último cambio: si después se edita algo, hay que repetirlo.
// Solo necesita Node y git. La huella son los 12 primeros caracteres del SHA-1 que git le da al contenido que publicaría
// (no al del disco: así los fines de línea de Windows dan lo mismo que en el sitio). sw.js la calcula igual.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLICO = ['index.html', 'src', 'vendor', 'data', 'css'];

// Arma un índice de git aparte, igual al que dejaría «git add», sin tocar el verdadero.
function huellas(raiz) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'archivos-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: path.join(temp, 'index') };
    const git = (args, e = env) => execFileSync('git', args, { cwd: raiz, env: e, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
    const indice = path.resolve(raiz, git(['rev-parse', '--git-path', 'index'], process.env).trim());
    if (fs.existsSync(indice)) { // con su fecha: git la usa para saber qué archivos tiene que releer
      const { atime, mtime } = fs.statSync(indice);
      fs.copyFileSync(indice, env.GIT_INDEX_FILE); fs.utimesSync(env.GIT_INDEX_FILE, atime, mtime);
    }
    const hay = PUBLICO.filter((p) => fs.existsSync(path.join(raiz, p)));
    git(['add', '-A', '--', ...hay]);
    return git(['ls-files', '-s', '-z', '--', ...hay]).split('\0').filter(Boolean).map((l) => {
      const tab = l.indexOf('\t');
      return [l.slice(tab + 1), l.split(' ')[1].slice(0, 12)];
    });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

// Devuelve true si archivos.json quedó (o ya estaba) al día.
export function archivos({ raiz = RAIZ, comprueba = false } = {}) {
  const ruta = path.join(raiz, 'archivos.json');
  let texto, total;
  try {
    const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'version.json'), 'utf8'));
    const lista = huellas(raiz);
    total = lista.length;
    texto = `{"formato":1,"version":${JSON.stringify(version)},"archivos":{\n${lista.map(([p, h]) => `${JSON.stringify(p)}:"${h}"`).join(',\n')}\n}}\n`;
  } catch (e) { // sin lista el juego funciona igual; con una lista vieja, no necesariamente
    if (!comprueba) fs.rmSync(ruta, { force: true });
    console.warn(`archivos.json ${comprueba ? 'no se pudo comprobar' : 'no se pudo escribir y se borró'}: ${String(e.message).split('\n')[0]}`);
    return false;
  }
  const antes = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : null;
  // En Windows git puede dejar el propio archivos.json con otros fines de línea.
  const igual = antes?.replace(/\r\n/g, '\n') === texto;
  if (comprueba) { console.log(igual ? 'archivos.json al día' : 'archivos.json atrasado: corre node tools/publica/archivos.mjs'); return igual; }
  if (!igual) fs.writeFileSync(ruta, texto);
  console.log(`${total} archivos en archivos.json`);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const comprueba = process.argv.includes('--comprueba');
  if (!archivos({ comprueba }) && comprueba) process.exit(1);
}
