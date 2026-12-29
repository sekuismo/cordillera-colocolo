// Trabajo del procesador en cada cuadro: el juego real en Chromium por software, frenado, sin dibujar (renderer.render solo
// actualiza las matrices, como haría three.js). Llega a un lugar, espera a que aparezca todo, se queda quieto y camina.
//   node cuadro.mjs <repo> <lugar|todos> <salida.json> [--freno 4] [--metros 300] [--calidad hi|lo]
//        [--perfil]    en vez de medir, lista las funciones que más pesan (quieto y caminando)
//        [--memoria]   lista quién pide la memoria
//   node cuadro.mjs --compara <antes> <despues>   (carpetas con varios .json de «todos»: tabla contra CRITERIO4.md)
// ms por cuadro: suma de las tareas del hilo principal entre un cuadro y el siguiente (traza de Chromium).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LUGARES = { centro: [-70.6506, -33.4378], maipu: [-70.7580, -33.5110], puentealto: [-70.5756, -33.6117], sanbernardo: [-70.7000, -33.5923] };
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * p))] : 0; };

const MEDIDAS = [['camina.med', 'Caminando, mediana ms', 25], ['camina.p95', 'Caminando, p95 ms', 40], ['quieto.med', 'Quieto, mediana ms'], ['quieto.p95', 'Quieto, p95 ms'],
  ['quieto.bytes', 'Quieto, KB por cuadro', 60], ['camina.bytes', 'Caminando, KB por cuadro'], ['aparece', 'Aparece todo, s', -15]];
if (process.argv[2] === '--compara') {
  const lee = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const A = lee(process.argv[3]), B = lee(process.argv[4]), v = (o, k) => k.split('.').reduce((x, p) => x[p], o);
  const lugares = Object.keys(LUGARES).filter((l) => A[0][l] && B[0][l]);
  console.log('| Medida (promedio de los lugares, mediana de las corridas) | Antes | Después | Cambio | Meta |\n|---|---|---|---|---|');
  for (const [k, n, meta] of MEDIDAS) {
    const prom = (R) => lugares.reduce((s, l) => s + med(R.map((r) => v(r[l], k))), 0) / lugares.length;
    const a = prom(A), b = prom(B), c = (100 * (b - a)) / a, ok = meta === undefined ? '' : (meta > 0 ? -c >= meta : c <= -meta) ? 'cumple' : '**no cumple**';
    console.log(`| ${n} | ${a.toFixed(1)} | ${b.toFixed(1)} | ${c > 0 ? '+' : ''}${c.toFixed(0)} % | ${meta === undefined ? '—' : (meta > 0 ? `−${meta} %: ` : `+${-meta} % a lo más: `) + ok} |`);
  }
  console.log('\n| Lugar | ' + MEDIDAS.map((m) => m[1]).join(' | ') + ' |\n|---|' + MEDIDAS.map(() => '---|').join(''));
  for (const l of lugares) console.log(`| ${l} | ` + MEDIDAS.map(([k]) => `${med(A.map((r) => v(r[l], k))).toFixed(1)} → ${med(B.map((r) => v(r[l], k))).toFixed(1)}`).join(' | ') + ' |');
  process.exit(0);
}

const [repo, cual, salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const freno = +op('freno', 4), metros = +op('metros', 300), calidad = op('calidad', 'hi'), perfil = r.includes('--perfil'), memoria = r.includes('--memoria'), VEL = 12;

if (cual === 'todos') { // uno por uno: en paralelo se estorban y el ruido crece
  const res = {};
  for (const n of Object.keys(LUGARES)) await new Promise((ok, mal) => {
    const h = spawn(process.execPath, [fileURLToPath(import.meta.url), repo, n, salida + '.' + n, ...r], { stdio: ['ignore', 'inherit', 'inherit'] });
    h.on('close', (c) => { if (c) return mal(new Error(n + ' falló')); res[n] = JSON.parse(fs.readFileSync(salida + '.' + n, 'utf8')); fs.rmSync(salida + '.' + n); ok(); });
  });
  fs.writeFileSync(salida, JSON.stringify(res));
  process.exit(0);
}

const { chromium } = createRequire(import.meta.url)('playwright');
const raiz = path.resolve(repo), TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => {
  const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); s.end(d); });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 800, height: 450 } });
const errores = []; page.on('pageerror', (e) => errores.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(m.text())) errores.push(m.text().slice(0, 200)); });
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?sw=0&q=${calidad}`);
await page.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 300000 });
await page.evaluate(() => {
  const J = window.__juego; J.renderer.render = (s) => { if (s === J.scene && s.matrixWorldAutoUpdate) s.updateMatrixWorld(); }; J.speedfx.post = () => {}; J.start();
  window.__cuadros = 0; const cuenta = () => { window.__cuadros++; requestAnimationFrame(cuenta); }; requestAnimationFrame(cuenta);
});
await page.waitForTimeout(3000);
const cdp = await page.context().newCDPSession(page);
if (freno > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: freno });
const [lon, lat] = LUGARES[cual];
await page.evaluate(([lon, lat, VEL]) => {
  const J = window.__juego, m = J.props.m, p = J.player, x0 = (lon - m.core.west) * m.mPerDegLon, z0 = (m.core.north - lat) * m.mPerDegLat;
  const C = (window.__camino = { meta: 0, s: 0, t: null });
  p.update = function mide(dt, now, input, io, camera) {
    const t = performance.now(); if (C.t !== null && C.s < C.meta) C.s = Math.min(C.meta, C.s + (VEL * (t - C.t)) / 1000); C.t = t;
    p.x = x0 + C.s; p.z = z0; p.y = J.hf.height(p.x, p.z); p.speed = C.s < C.meta ? VEL : 0;
    camera.position.set(p.x - 6, p.y + 2.5, p.z); camera.lookAt(p.x + 4, p.y + 1, p.z);
    return false;
  };
}, [lon, lat, VEL]);

// Hasta que aparece todo: la escena deja de cambiar y no queda nada en cola.
const aparece = await page.evaluate(async () => {
  const J = window.__juego, t0 = performance.now(); let ultima = '', cambio = t0;
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 500));
    let mallas = 0, datos = 0;
    J.scene.traverse((o) => { if (o.geometry && o !== J.vida?.mesh && o !== J.speedfx?.dust && !J.vida?.group.getObjectById(o.id)) { mallas++; datos += (o.geometry.attributes.position?.count || 0) + (o.count || 0) + (o.geometry.isInstancedBufferGeometry ? Math.min(o.geometry.instanceCount, 1e7) : 0); } });
    const ocupado = (J.zones?.pending || 0) + (J.zones?.queue.length || 0) + (J.zones?.loading.size || 0) + (J.props.jobs?.length || 0) + (J.roadside.job ? 1 : 0) + (J.roadside.postes.listo && J.roadside.conPaso ? 0 : 1) + (J.conjuntos?._cola.length || 0) + (J.cuadra?.L.filter((c) => c.estado === 1).length || 0);
    const s = mallas + ':' + datos, t = performance.now();
    if (s !== ultima || ocupado) { ultima = s; cambio = t; }
    else if (t - cambio > 8000) return { s: +((cambio - t0) / 1000).toFixed(1), firma: s };
    if (t - t0 > 240000) return { s: (cambio - t0) / 1000, firma: s, agotado: true };
  }
});

const camina = (m) => page.evaluate(async (m) => { const C = window.__camino; C.meta += m; while (C.s < C.meta) await new Promise((ok) => setTimeout(ok, 100)); }, m);
const espera = (ms) => page.waitForTimeout(ms);
const tramos = { quieto: () => espera(12000), camina: () => camina(metros) };
const solo = op('solo', ''); // con --perfil o --memoria: un solo tramo

if (perfil || memoria) {
  for (const [nombre, hacer] of Object.entries(tramos).filter(([k]) => !solo || k === solo)) {
    const c0 = await page.evaluate(() => window.__cuadros);
    if (memoria) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    else { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
    await hacer();
    const n = (await page.evaluate(() => window.__cuadros)) - c0, por = {};
    const corto = (f) => `${f.functionName || '(anónima)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
    if (memoria) {
      const { profile: h } = await cdp.send('HeapProfiler.stopSampling');
      const corre = (nodo, de) => { const f = nodo.callFrame, aqui = f.url.includes('/src/') ? corto(f) : de; por[aqui] = (por[aqui] || 0) + nodo.selfSize; for (const c of nodo.children) corre(c, aqui); };
      corre(h.head, '(otros)');
    } else {
      const { profile } = await cdp.send('Profiler.stop'), nodos = new Map(profile.nodes.map((x) => [x.id, x]));
      profile.samples.forEach((id, i) => { const f = nodos.get(id).callFrame; if (f.functionName === '(idle)') return; const k = f.url ? corto(f) : f.functionName; por[k] = (por[k] || 0) + (profile.timeDeltas[i + 1] || 0) / 1000; });
    }
    const tot = Object.values(por).reduce((a, x) => a + x, 0);
    console.log(`== ${cual} ${nombre}: ${n} cuadros, ${memoria ? (tot / n / 1024).toFixed(1) + ' KB' : (tot / n).toFixed(2) + ' ms'} por cuadro`);
    for (const [f, v] of Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log((memoria ? (v / n / 1024).toFixed(2) : (v / n).toFixed(3)).padStart(9), f);
  }
  await b.close(); srv.close(); process.exit(0);
}

const res = { aparece: aparece.s, firma: aparece.firma, freno, calidad };
// En cada tramo, primero los tiempos (sin muestreo de memoria, que también cuesta) y después la memoria, con otro tramo de
// camino. Lo de quieto se mide antes de caminar, con todo ya armado.
async function tiempos(hacer) {
  await b.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] });
  await hacer();
  const ev = JSON.parse((await b.stopTracing()).toString()).traceEvents;
  const cuenta = {}; for (const e of ev) if (e.name === 'FireAnimationFrame') { const k = e.pid + ':' + e.tid; cuenta[k] = (cuenta[k] || 0) + 1; }
  const hilo = Object.entries(cuenta).sort((x, y) => y[1] - x[1])[0][0];
  const del = ev.filter((e) => e.pid + ':' + e.tid === hilo).sort((x, y) => x.ts - y.ts);
  const tareas = del.filter((e) => e.name === 'RunTask' && e.ph === 'X'), cuadros = del.filter((e) => e.name === 'FireAnimationFrame').map((e) => e.ts);
  // cada tarea va al cuadro en que empieza; el cuadro parte en la tarea que dispara requestAnimationFrame
  const cortes = []; let k = 0;
  for (const t of cuadros) { while (k + 1 < tareas.length && tareas[k + 1].ts <= t) k++; if (cortes.at(-1) !== k) cortes.push(k); }
  const ms = []; for (let i = 0; i + 1 < cortes.length; i++) { let s = 0; for (let j = cortes[i]; j < cortes[i + 1]; j++) s += tareas[j].dur || 0; ms.push(s / 1000); }
  return { n: ms.length, med: +med(ms).toFixed(2), p95: +pct(ms, 0.95).toFixed(2), media: +(ms.reduce((a, x) => a + x, 0) / ms.length).toFixed(2), max: +Math.max(...ms).toFixed(1) };
}
async function bytes(hacer) {
  const c0 = await page.evaluate(() => window.__cuadros);
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await hacer();
  const { profile: h } = await cdp.send('HeapProfiler.stopSampling');
  let tot = 0; const corre = (x) => { tot += x.selfSize; x.children.forEach(corre); }; corre(h.head);
  return +(tot / ((await page.evaluate(() => window.__cuadros)) - c0) / 1024).toFixed(1); // KB
}
for (const [nombre, hacer] of Object.entries(tramos)) { res[nombre] = await tiempos(hacer); res[nombre].bytes = await bytes(hacer); }
res.errores = errores;
fs.writeFileSync(salida, JSON.stringify(res));
console.log(cual, JSON.stringify(res));
await b.close(); srv.close(); process.exit(0);
