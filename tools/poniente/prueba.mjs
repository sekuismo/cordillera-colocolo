// node captura.mjs <puerto> <carpeta_juego> <salida> id id ...   carpeta_juego puede ser una lista con comas: gana la primera que tenga el archivo. Una carga, varias vistas. Cupo segun NAVEGADORES.md. Sin red externa (Esri apagado).
import { spawn, spawnSync } from 'node:child_process'; import http from 'node:http'; import { readFileSync, writeFileSync, mkdirSync, rmSync, mkdtempSync, statSync, readdirSync } from 'node:fs';
import { tmpdir, freemem } from 'node:os'; import { join, dirname, extname } from 'node:path'; import { fileURLToPath } from 'node:url';
const A = join(process.env.SV, 'auditoria'), INV = join(A, '..', '..', '..'), zz = (ms) => new Promise((r) => setTimeout(r, ms));
const [ps, salida] = process.argv.slice(2), PS = +ps, PD = PS + 1000, juego = process.env.JUEGO, pedidos = [];
let AJ = {}; try { AJ = JSON.parse(readFileSync(join(INV, 'auditoria_foto/datos/ajustes.json'))); } catch {}
const TIPOS = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
const pausa = () => { try { return Date.now() - statSync(join(INV, 'PAUSA_PUBLICAR')).mtimeMs < 600000; } catch { return false; } };
let turno, cupo, ch, srv, perfil; const consola = [];
const cierra = () => { if (ch) spawnSync('taskkill', ['/PID', String(ch.pid), '/T', '/F'], { stdio: 'ignore' }); srv?.close(); srv?.closeAllConnections(); if (perfil) try { rmSync(perfil, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {} if (turno) rmSync(turno, { recursive: true, force: true }); ch = srv = perfil = turno = null; };
process.on('exit', cierra); for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => process.exit(130));
const t00 = Date.now();
while (!turno) { if (!pausa() && freemem() > 6 * 2 ** 30) for (const i of [5, 6, 7, 8, 1, 2, 3, 4]) { const d = join(INV, 'navegador_' + i); try { mkdirSync(d); turno = d; cupo = i; break; } catch {} } if (!turno) { if (Date.now() - t00 > 1500000) { console.log('sin cupo'); process.exit(3); } await zz(250); } }
writeFileSync(join(turno, 'turno.txt'), `segunda vuelta auditoria foto\n${new Date().toISOString()}\nPID ${process.pid}\n`);
setTimeout(() => { console.log('LIMITE'); process.exit(2); }, 400000);
try {
  srv = http.createServer((q, s) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; pedidos.push(p); if (p.includes('..')) { s.writeHead(403); return s.end(); }
    if (p === '/src/config.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end("export const ESRI_KEY = '';\n"); }
    try { let b; for (const r of juego.split(',')) try { b = readFileSync(join(A, r, p)); break; } catch {} if (!b) throw 0; s.writeHead(200, { 'content-type': TIPOS[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
  await new Promise((ok, mal) => srv.once('error', mal).listen(PS, '127.0.0.1', ok));
  for (const v of readdirSync(tmpdir())) if (/^audf-\w{6}$/.test(v)) try { if (Date.now() - statSync(join(tmpdir(), v)).mtimeMs > 3.6e6) rmSync(join(tmpdir(), v), { recursive: true, force: true }); } catch {} // perfiles de corridas viejas: llenaban el disco
  perfil = mkdtempSync(join(tmpdir(), 'audf-'));
  ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=d3d11', '--enable-gpu', ...(cupo > 4 ? ['--force_high_performance_gpu'] : []), '--mute-audio', '--window-size=1200,800', '--remote-debugging-port=' + PD, `--user-data-dir=${perfil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let pag; for (let i = 0; i < 80 && !pag; i++) { await zz(250); pag = await fetch('http://127.0.0.1:' + PD + '/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(pag.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let n = 0; const pend = new Map();
  const cdp = (method, params = {}) => new Promise((s, m) => { pend.set(++n, [s, m]); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = ({ data }) => { const d = JSON.parse(data), p = d.params; if (d.id) { const [s, m] = pend.get(d.id); pend.delete(d.id); return d.error ? m(new Error(d.error.message)) : s(d.result); }
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(p.type)) consola.push(p.args.map((a) => a.value ?? a.description).join(' ').slice(0, 250)); if (d.method === 'Runtime.exceptionThrown') consola.push('EXC ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).slice(0, 400)); };
  const js = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  const abre = async (q) => { await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PS + '/?q=hi' + q }); await zz(1500);
    for (let i = 0; !(await js(`!!window.__juego && !document.querySelector('#start').hidden`).catch(() => false)); i++) { if (i > 500) throw new Error('no cargo ' + consola.join('|')); await zz(250); } };
  const R = {}, pon = () => pedidos.filter((p) => p.includes('/data/poniente/'));
  await abre('&poniente=0'); await js(`__juego.start()`); await zz(3000);
  R.apagado = { pedidos_poniente: pon().length, minX: await js(`__juego.player.minX`), x_al_pedir_menos_5000: await js(`(__juego.player.teleport(-5000, 61451, 0), __juego.player.x)`) };
  await cdp('Page.navigate', { url: 'about:blank' }); await zz(500); await cdp('Storage.clearDataForOrigin', { origin: 'http://127.0.0.1:' + PS, storageTypes: 'all' });
  pedidos.length = 0; consola.length = 0;
  await abre(''); R.antes_de_jugar = pon(); await js(`__juego.start()`); await zz(1500);
  await js(`(async () => { const J = __juego; J.env.auto = false; J.env.stormOn = false; J.env.storm = 0; J.env.setHour(13); await J.props.poniente.carga(); })()`);
  R.capa = await js(`__juego.props.poniente.stats`);
  R.escalon = await js(`(() => { const h = __juego.hf; let base = 0, alto = 0, n = 0; for (let z = 57344; z <= 73728; z += 10, n++) { base = Math.max(base, Math.abs(h.base(-0.5, z) - h.base(0.5, z))); alto = Math.max(alto, Math.abs(h.height(-0.5, z, true) - h.height(0.5, z, true))); } return { n, base_m: base, con_detalle_y_tallado_m: alto }; })()`);
  R.salto_en_x0_m = await js(`(() => { const h = __juego.hf; let m = 0; for (let z = 57344; z <= 73728; z += 10) m = Math.max(m, Math.abs(h.height(-0.001, z, true) - h.height(0.001, z, true))); return m; })()`);
  // camina por una calle que cruza x = 0, apuntando siempre unos metros adelante, con la tecla W
  const C = JSON.parse(readFileSync(process.env.CAMINO));
  await js(`__juego.player.teleport(${C[0][0]}, ${C[0][1]}, 0)`); await zz(8000);
  const pos = () => js(`(() => { const p = __juego.player; return [p.x, p.y - __juego.hf.height(p.x, p.z), p.y, p.z]; })()`);
  const tecla = (type) => cdp('Input.dispatchKeyEvent', { type, key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
  const camino = [await pos()]; let k = 0; const t1 = Date.now(); await tecla('keyDown');
  while (Date.now() - t1 < 150000 && k < C.length - 1) {
    const [x, , , z] = camino.at(-1); while (k < C.length - 1 && Math.hypot(C[k][0] - x, C[k][1] - z) < 6) k++;
    await js(`__juego.player.camYaw = ${Math.atan2(C[k][0] - x, C[k][1] - z)}`); await zz(150); camino.push(await pos());
  }
  await tecla('keyUp');
  R.camina = { desde: camino[0][0], hasta: camino.at(-1)[0], segundos: (Date.now() - t1) / 1000, mayor_salto_de_y_entre_muestras: Math.max(...camino.slice(1).map((c, i) => Math.abs(c[2] - camino[i][2]))) };
  R.zonas = {};
  for (let j = 14; j <= 17; j++) for (let i = -4; i <= -1; i++) {
    R.zonas[i + '_' + j] = await js(`(async () => { const J = __juego; J.player.teleport(${i} * 4096 + 2048, ${j} * 4096 + 2048, 0); const t0 = Date.now(); await new Promise((r) => setTimeout(r, 1500));
      while (Date.now() - t0 < 40000 && (!J.props.zoneCells.has('${i}_${j}') || J.zones.loading.size || J.props.jobs.length)) { J.props._work(60); await new Promise((r) => setTimeout(r, 60)); }
      const cuenta = (t) => { let n = 0; for (const l of J.props.real[t].values()) for (let k = 0; k < l.length; k += 5) if (Math.floor(l[k] / 4096) === ${i} && Math.floor(l[k + 1] / 4096) === ${j}) n++; return n; };
      return { casas: cuenta(5), arboles: cuenta(3) + cuenta(6), cierros: cuenta(8), ms: Date.now() - t0, x: Math.round(J.player.x) }; })()`);
  }
  R.consola = [...new Set(consola)]; R.pedidos_poniente = pon().length;
  writeFileSync(salida, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R));
} catch (e) { console.log('FALLA', e.message, [...new Set(consola)].slice(0, 6)); process.exitCode = 1; } finally { cierra(); process.exit(); }
