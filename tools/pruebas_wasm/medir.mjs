// Bloques largos del hilo principal: el juego real en Chromium sin tarjeta gráfica (SwiftShader), sin dibujar, con perfil
// de CPU. Aparece en un lugar, camina y lista los bloques de más de 6 ms con la función que los causa.
//   node medir.mjs <repo> <lugar|todos> <salida.json> [--freno 4] [--metros 600] [--vel 12]
// Un bloque: muestras seguidas, sin pausa, bajo una misma llamada de main.js (frame → módulo) o una misma tarea.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const LUGARES = { centro: [-70.6506, -33.4378], maipu: [-70.7580, -33.5110], puentealto: [-70.5756, -33.6117], sanbernardo: [-70.7000, -33.5923] };
const [repo, cual, salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : +r[i + 1]; };
const freno = op('freno', 1), metros = op('metros', 600), vel = op('vel', 12), asig = r.includes('--asignaciones'); // --asignaciones: quién pide la memoria (sin tiempos)

if (cual === 'todos') { // de a dos lugares a la vez
  const nombres = Object.keys(LUGARES), res = {};
  for (let i = 0; i < nombres.length; i += 2) await Promise.all(nombres.slice(i, i + 2).map((n) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, [fileURLToPath(import.meta.url), repo, n, salida + '.' + n, ...r], { stdio: ['ignore', 'inherit', 'inherit'] });
    h.on('close', (c) => { if (c) return mal(new Error(n + ' falló')); res[n] = JSON.parse(fs.readFileSync(salida + '.' + n, 'utf8')); fs.rmSync(salida + '.' + n); ok(); });
  })));
  fs.writeFileSync(salida, JSON.stringify(res));
  const fun = {}, mod = {};
  for (const x of Object.values(res)) { for (const b of x.bloques) { const f = (fun[b.fn] ||= [0, 0, 0]); f[0]++; f[1] += b.ms; f[2] = Math.max(f[2], b.ms); } for (const [m, t] of Object.entries(x.total)) mod[m] = (mod[m] || 0) + t; }
  console.log('bloques de más de 6 ms por función que más pesa (cuántos, suma ms, máximo ms):');
  for (const [f, [n, s, m]] of Object.entries(fun).sort((a, b) => b[1][1] - a[1][1]).slice(0, 30)) console.log(String(n).padStart(5), s.toFixed(0).padStart(7), m.toFixed(0).padStart(5), f);
  const B = Object.values(res).flatMap((x) => x.bloques), s = Object.values(mod).reduce((a, b) => a + b, 0);
  console.log(`total: ${B.length} bloques, ${B.reduce((a, b) => a + b.ms, 0).toFixed(0)} ms en bloques; hilo principal ${s.toFixed(0)} ms`);
  console.log(Object.entries(mod).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([m, t]) => `${m} ${t.toFixed(0)}`).join(' | '));
  process.exit(0);
}

const raiz = path.resolve(repo), TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => {
  const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 800, height: 450 } });
const errores = []; page.on('pageerror', (e) => errores.push(e.message));
page.on('console', (m) => { if (/^(warning|error)$/.test(m.type()) && /zonas|corre|conjuntos|zona /.test(m.text())) errores.push(m.text().slice(0, 200)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?sw=0&q=hi`);
await page.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 300000 });
await page.evaluate(() => { const J = window.__juego; J.renderer.render = () => {}; J.speedfx.post = () => {}; J.start(); });
await page.waitForTimeout(3000);
const cdp = await page.context().newCDPSession(page);
if (freno > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
if (asig) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
else { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
const [lon, lat] = LUGARES[cual];
await page.evaluate(([lon, lat, metros, vel]) => new Promise((ok) => {
  const J = window.__juego, m = J.props.m, p = J.player, x0 = (lon - m.core.west) * m.mPerDegLon, z0 = (m.core.north - lat) * m.mPerDegLat;
  let t0 = null;
  p.update = function medirCamina(dt, now, input, io, camera) {
    t0 ??= performance.now();
    const t = (performance.now() - t0) / 1000, s = Math.min(metros, Math.max(0, t - 8) * vel); // 8 s quieto al aparecer
    p.x = x0 + s; p.z = z0; p.y = J.hf.height(p.x, p.z); p.speed = s > 0 && s < metros ? vel : 0;
    camera.position.set(p.x - 6, p.y + 2.5, p.z); camera.lookAt(p.x + 4, p.y + 1, p.z);
    if (s >= metros && t > 8 + metros / vel + 4) ok();
    return false;
  };
}), [lon, lat, metros, vel]);
if (asig) {
  const { profile: h } = await cdp.send('HeapProfiler.stopSampling'), por = {};
  const corre = (n, de) => { const f = n.callFrame, aqui = f.url.includes('/src/') ? `${f.functionName || '(anónima)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}` : de; por[aqui] = (por[aqui] || 0) + n.selfSize; for (const c of n.children) corre(c, aqui); };
  corre(h.head, '(otros)');
  for (const [f, v] of Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log((v / 1e6).toFixed(1).padStart(8), 'MB', f);
  await b.close(); process.exit(0);
}
const { profile } = await cdp.send('Profiler.stop');
await b.close(); srv.close();

const nodos = new Map(profile.nodes.map((n) => [n.id, n])), padre = new Map();
for (const n of profile.nodes) for (const c of n.children || []) padre.set(c, n.id);
const corto = (f) => `${f.functionName || '(anónima)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
const info = new Map();
function de(id) { // → { clave: llamada de main.js o raíz de la tarea, hoja, propia: primera función del juego desde la hoja }
  let v = info.get(id); if (v) return v;
  const pila = []; for (let i = id; i !== undefined; i = padre.get(i)) pila.push(nodos.get(i).callFrame);
  pila.pop(); // (root)
  const hoja = pila[0];
  let clave = hoja.functionName === '(idle)' ? null : hoja.functionName === '(garbage collector)' ? 'gc' : '(program)';
  if (hoja.url) {
    let k = pila.length - 1; while (k > 0 && !pila[k].url) k--;
    const frame = pila.findIndex((f) => f.functionName === 'frame' && f.url.includes('/main.js'));
    clave = corto(frame > 0 ? pila[frame - 1] : pila[k]);
  }
  const propia = pila.find((f) => f.url.includes('/src/'));
  v = { clave, propia: propia ? corto(propia) : hoja.functionName || '(anónima)' };
  info.set(id, v); return v;
}
const total = {}, bloques = []; let act = null, t = 0;
const cierra = () => { if (act && act.ms > 6) { const f = Object.entries(act.f).sort((a, b) => b[1] - a[1])[0][0]; bloques.push({ modulo: act.clave, fn: f, ms: +act.ms.toFixed(1), gc: +act.gc.toFixed(1), t: +(act.t / 1000).toFixed(2) }); } act = null; };
for (let i = 0; i < profile.samples.length; i++) {
  const v = de(profile.samples[i]), ms = (profile.timeDeltas[i + 1] ?? 0) / 1000; t += ms;
  if (v.clave === null || v.clave === '(program)') { cierra(); if (v.clave) total[v.clave] = (total[v.clave] || 0) + ms; continue; }
  const clave = v.clave === 'gc' ? (act ? act.clave : 'gc') : v.clave;
  total[clave] = (total[clave] || 0) + ms;
  if (!act || act.clave !== clave) { cierra(); act = { clave, ms: 0, gc: 0, t, f: {} }; }
  act.ms += ms; if (v.clave === 'gc') act.gc += ms; else act.f[v.propia] = (act.f[v.propia] || 0) + ms;
  if (v.clave === 'gc') act.f['(recolector)'] = (act.f['(recolector)'] || 0) + ms;
}
cierra();
fs.writeFileSync(salida, JSON.stringify({ bloques, total, errores, freno }));
console.log(cual, bloques.length, 'bloques; máx', Math.max(0, ...bloques.map((x) => x.ms)).toFixed(0), 'ms;', errores.length ? errores.slice(0, 3) : 'sin errores');
process.exit(0);
