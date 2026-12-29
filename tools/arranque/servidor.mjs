// Servidor de medición: HTTP/2, gzip en los tipos de texto (como GitHub Pages) y red frenada aquí mismo (ancho de banda
// compartido por todos los pedidos y latencia por pedido), para que los workers también queden frenados.
import http from 'node:http';
import http2 from 'node:http2';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const COMPRIME = new Set(['.html', '.js', '.mjs', '.json', '.css', '.wasm', '.svg']);
const gz = new Map();

function certificado() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cert-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', path.join(d, 'k'), '-out', path.join(d, 'c')], { stdio: 'ignore' });
  const r = { key: fs.readFileSync(path.join(d, 'k')), cert: fs.readFileSync(path.join(d, 'c')) };
  fs.rmSync(d, { recursive: true, force: true });
  return r;
}

// mbps: 0 = sin frenar. plano: HTTP/1.1 sin TLS (para probar el service worker).
export function servir(raiz, { puerto = 0, mbps = 0, latencia = 0, plano = false } = {}) {
  const log = [], cola = [];
  let reloj = null, resto = 0, antes = 0;
  const bombea = () => {
    if (reloj) return;
    antes = performance.now();
    reloj = setInterval(() => {
      const ahora = performance.now(); resto += (mbps * 125 * (ahora - antes)); antes = ahora;
      while (cola.length && resto >= 1) { // turno redondo en trozos de 8 KB
        const t = cola.shift(), n = Math.min(8192, t.datos.length - t.o, Math.floor(resto));
        if (t.res.destroyed || t.res.writableEnded) continue;
        t.res.write(t.datos.subarray(t.o, t.o + n)); t.o += n; resto -= n;
        if (t.o < t.datos.length) cola.push(t); else { t.res.end(); t.fin(); }
      }
      if (!cola.length) { clearInterval(reloj); reloj = null; resto = 0; }
    }, 5);
  };
  const atiende = (req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html', t0 = performance.now();
    const f = path.join(raiz, p), ext = path.extname(p);
    let datos;
    try { if (!f.startsWith(path.resolve(raiz))) throw new Error('fuera'); datos = fs.readFileSync(f); } catch { log.push({ p, estado: 404, bytes: 0, t0, t1: t0 }); res.writeHead(404); res.end(); return; }
    const cab = { 'content-type': TIPOS[ext] || 'application/octet-stream', 'cache-control': 'max-age=600' };
    if (COMPRIME.has(ext)) {
      const k = f + ':' + datos.length + ':' + fs.statSync(f).mtimeMs;
      datos = gz.get(k) || gz.set(k, zlib.gzipSync(datos, { level: 6 })).get(k);
      cab['content-encoding'] = 'gzip';
    }
    cab['content-length'] = datos.length;
    const e = { p, estado: 200, bytes: datos.length, t0, t1: null }; log.push(e);
    setTimeout(() => {
      if (res.destroyed) return;
      res.writeHead(200, cab);
      const fin = () => { e.t1 = performance.now(); };
      if (!mbps) { res.end(datos); fin(); return; }
      cola.push({ res, datos, o: 0, fin }); bombea();
    }, latencia);
  };
  const s = plano ? http.createServer(atiende) : http2.createSecureServer({ ...certificado(), allowHTTP1: true }, atiende);
  const sesiones = new Set(); s.on('session', (x) => { sesiones.add(x); x.on('close', () => sesiones.delete(x)); });
  return new Promise((ok) => s.listen(puerto, '127.0.0.1', () => ok({
    log, url: `${plano ? 'http' : 'https'}://localhost:${s.address().port}/`,
    cierra: () => { for (const x of sesiones) x.destroy(); s.closeAllConnections?.(); s.close(); clearInterval(reloj); },
  })));
}
