// El sitio tal como está en el repo, servido en localhost para las pruebas. Sin caché.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg' };

http.createServer((q, r) => {
  let ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (ruta.endsWith('/')) ruta += 'index.html';
  const f = path.join(RAIZ, ruta);
  if (!f.startsWith(RAIZ + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b);
  });
}).listen(+process.env.PUERTO || 4173, '127.0.0.1');
