// Servidor local que imita a GitHub Pages: max-age=600, gzip en los textos, Last-Modified y ETag nuevos en TODOS los
// archivos con cada publicación, y dos servidores (se turnan) que fechan la misma publicación con 1 s de diferencia.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const TIPOS = { html: 'text/html; charset=utf-8', js: 'application/javascript', mjs: 'application/javascript', json: 'application/json',
  css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', mp3: 'audio/mpeg', csv: 'text/csv', txt: 'text/plain', md: 'text/markdown' };
const COMPRIME = new Set(['html', 'js', 'mjs', 'json', 'css', 'csv', 'txt', 'md']);

export async function servidor(raiz) {
  const encima = new Map(); // ruta → Buffer (o null: borrado): lo publicado que difiere de la carpeta
  const atrasos = []; // {ruta, cuerpo, veces, servidor, conConsulta}
  const zips = new Map();
  let numero = 1, fecha = Date.UTC(2027, 0, 1), turno = 0;
  const s = { pedidos: [], caido: false, cortadas: new Set() }; // cortadas: rutas a las que se les corta la conexión
  const lee = (ruta) => {
    if (encima.has(ruta)) return encima.get(ruta);
    const f = path.join(raiz, ruta);
    return f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null;
  };
  const web = http.createServer((q, r) => {
    if (s.caido) return q.socket.destroy();
    const u = new URL(q.url, 'http://x'), cual = turno++ % 2;
    let ruta = decodeURIComponent(u.pathname.slice(1)) || 'index.html';
    if (s.cortadas.has(ruta)) return q.socket.destroy();
    const a = atrasos.find((a) => a.ruta === ruta && a.veces > 0 && (a.servidor ?? cual) === cual && (a.conConsulta || !u.search));
    if (a) a.veces--;
    const cuerpo = a ? a.cuerpo : lee(ruta);
    const anota = (estado, bytes) => s.pedidos.push({ ruta, estado, bytes, consulta: u.search });
    if (cuerpo == null) { r.writeHead(404); r.end('no'); return anota(404, 2); }
    const ext = ruta.split('.').pop(), lm = new Date(fecha + cual * 1000 - (a ? 100000 : 0)).toUTCString();
    const etag = `"${a ? 'viejo-' : ''}${numero}-${cual}-${cuerpo.length.toString(16)}"`;
    const cab = { 'cache-control': 'max-age=600', 'last-modified': lm, etag, 'content-type': TIPOS[ext] || 'application/octet-stream' };
    if (q.headers['if-none-match'] ? q.headers['if-none-match'] === etag : q.headers['if-modified-since'] === lm) {
      r.writeHead(304, cab); r.end(); return anota(304, 0);
    }
    let envio = cuerpo;
    if (COMPRIME.has(ext) && /gzip/.test(q.headers['accept-encoding'] || '')) {
      let z = zips.get(cuerpo.length + ruta + numero + (a ? 'v' : ''));
      if (!z) zips.set(cuerpo.length + ruta + numero + (a ? 'v' : ''), (z = zlib.gzipSync(cuerpo)));
      envio = z; cab['content-encoding'] = 'gzip'; cab.vary = 'Accept-Encoding';
    }
    cab['content-length'] = envio.length;
    r.writeHead(200, cab); r.end(envio); anota(200, envio.length);
  });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  Object.assign(s, {
    url: `http://localhost:${web.address().port}/`,
    lee,
    // cambios: {ruta: Buffer | string | null}. Publica de nuevo: cambian las marcas de todos los archivos.
    publica(cambios = {}) {
      for (const [ruta, c] of Object.entries(cambios)) encima.set(ruta, typeof c === 'string' ? Buffer.from(c) : c);
      numero++; fecha += 3600 * 1000; zips.clear();
    },
    atrasa(ruta, cuerpo, { veces = Infinity, servidor, conConsulta = false } = {}) { atrasos.push({ ruta, cuerpo: Buffer.from(cuerpo), veces, servidor, conConsulta }); },
    alDia() { atrasos.length = 0; },
    bytes(desde = 0) { return s.pedidos.slice(desde).reduce((t, p) => t + p.bytes, 0); },
    cierra() { web.closeAllConnections(); web.close(); },
  });
  return s;
}
