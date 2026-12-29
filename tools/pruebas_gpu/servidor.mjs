// Servidor estático para las pruebas. Además de la carpeta del juego, sirve en /__base/src/ los módulos de otro
// commit (REF), para comparar el sombreador de antes y el de ahora dentro de la misma página.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
// urban.js y city.js no exportan sus sombreadores: aquí se les agrega la exportación al servirlos.
const EXPORTA = { 'src/urban.js': '\nexport { FRAG as __FRAG };\n', 'src/city.js': '\nexport { VERT as __VERT, FRAG as __FRAG };\n' };

export function servir(puerto, ref) {
  const s = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
    const m = p.match(/^__(base|nuevo)\/(.*)$/);
    if (m) p = m[2];
    let datos;
    try {
      const f = path.join(RAIZ, p);
      if (!f.startsWith(RAIZ)) throw new Error('fuera');
      datos = m && m[1] === 'base' ? execFileSync('git', ['show', `${ref}:${p}`], { cwd: RAIZ, maxBuffer: 1 << 26 }) : fs.readFileSync(f);
      if (m && EXPORTA[p]) datos = Buffer.concat([datos, Buffer.from(EXPORTA[p])]);
    } catch { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(datos);
  });
  return new Promise((ok) => s.listen(puerto, '127.0.0.1', () => ok(s)));
}
