// Mide, sin tarjeta gráfica, lo que cuesta al procesador preparar cada cuadro: órdenes de dibujo, triángulos y
// milisegundos dentro de renderer.render y de cada update. También guarda la imagen de cada lugar para compararla.
// Chromium sin ventana con SwiftShader, 640 × 360, ?q=lo.
//   node tools/pruebas_gpu/ordenes.cjs <carpeta del juego> <salida> [--lugares centro,maipu] [--reps 120] [--freno 4]
//        [--detalle] [--camina] [--sinfotos] [--sintiempos]
// Deja <salida>/medidas.json y un .raw (RGBA) y .png por vista. Compara con: node tools/pruebas_gpu/compara.cjs a b
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const [raiz, salida] = process.argv.slice(2, 4).map((p) => path.resolve(p));
const opcion = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const hay = (n) => process.argv.includes('--' + n);
const LUGARES = { centro: [13849, 43016], maipu: [4263, 47937], arboles: [18388, 37876], barrio: [5449, 24933], florida: [21000, 51000] };
const lugares = opcion('lugares', Object.keys(LUGARES).join(',')).split(','), REPS = +opcion('reps', 120), FRENO = +opcion('freno', 4);
const TIPO = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

function servidor() {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(raiz, path.normalize(p)), (e, d) => {
        if (e) { r.writeHead(404); return r.end(); }
        r.writeHead(200, { 'Content-Type': TIPO[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
      });
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

// ---------- lo que corre dentro de la página ----------
function enPagina() {
  const J = window.__juego, R = J.renderer, P = (window.__P = {});
  R.setAnimationLoop(null);
  J.env.auto = false; J.env.setHour(15);
  // Cámara fija: el jugador no se mueve solo ni la cámara lo persigue.
  P.vista = { x: 0, z: 0, alto: 0 };
  J.player.update = (dt, now, input, io, camera) => {
    const v = P.vista, h = J.hf.height(v.x, v.z, true);
    if (v.alto) { camera.position.set(v.x, h + v.alto, v.z); camera.lookAt(v.x, h, v.z + 160); }
    else { camera.position.set(v.x, h + 2.4, v.z - 5); camera.lookAt(v.x, h + 1.4, v.z + 20); }
    camera.updateMatrixWorld();
    return false;
  };
  const dibuja = R.render.bind(R);
  P.mudo = false; P.t = {}; P.ordenes = 0; P.tris = 0; P.antes = null;
  R.render = (s, c) => {
    if (s !== J.scene) return dibuja(s, c); // lo que pinta texturas (calles, sombras) corre siempre
    if (P.mudo) return;
    P.antes?.();
    const t0 = performance.now(); dibuja(s, c); (P.t.render ||= []).push(performance.now() - t0);
    P.ordenes = R.info.render.calls; P.tris = R.info.render.triangles;
  };
  // Tiempo de cada update: se envuelve el método de cada módulo que el juego deja a mano.
  const mods = { env: J.env, city: J.city, conjuntos: J.conjuntos, infra: J.infra, paisaje: J.paisaje, urban: J.urban, vida: J.vida, npcs: J.npcs, terrain: J.terrain, overlay: J.overlay, zones: J.zones, sat: J.sat, speedfx: J.speedfx, cuadra: J.cuadra, armas: J.armas, plazaNunoa: J.plazaNunoa, roadside: J.roadside, hitos: J.hitos, refugios: J.refugios, cerros: J.cerros, props: J.props, lejos: J.props.lejos, accesos: J.props.accesos, sombras: J.sombras, objetos: J.objetos, teselas: J.teselas, signs: J.signs, comercios: J.comercios, letreros: J.letreros, streetNames: J.streetNames, labels: J.labels, ui: J.ui, cat: J.cat };
  for (const [n, m] of Object.entries(mods)) {
    if (!m || typeof m.update !== 'function') continue;
    const u = m.update;
    m.update = function (...a) { const t0 = performance.now(), r = u.apply(this, a); (P.t[n] ||= []).push(performance.now() - t0); return r; };
  }
  const marco = () => J.frame(performance.now());
  P.marco = marco;
  // Todo lo que puede estar a medio armar o por llegar.
  P.firma = () => {
    let mallas = 0, datos = 0;
    J.scene.traverse((o) => { if (o.geometry && o !== J.vida?.mesh && o !== J.speedfx?.dust) { mallas++; datos += (o.geometry.attributes.position?.count || 0) + (o.count || 0) + (o.geometry.isInstancedBufferGeometry ? Math.min(o.geometry.instanceCount, 1e7) : 0); } });
    const ocupado = (J.zones?.pending || 0) + (J.zones?.queue.length || 0) + (J.zones?.loading.size || 0) + (J.props.jobs?.length || 0) + (J.roadside.job ? 1 : 0) + (J.roadside.postes.listo && J.roadside.conPaso ? 0 : 1) + (J.conjuntos?._cola.length || 0) + (J.cuadra?.L.filter((c) => c.estado === 1).length || 0);
    return { s: `${mallas}:${datos}`, ocupado };
  };
  P.carga = async () => {
    P.mudo = true;
    let ultima = '', quieto = performance.now(); const fin = performance.now() + 180000;
    while (performance.now() < fin) {
      for (let i = 0; i < 10; i++) { marco(); await new Promise((r) => setTimeout(r, 15)); }
      const f = P.firma();
      if (f.s !== ultima || f.ocupado) { ultima = f.s; quieto = performance.now(); } else if (performance.now() - quieto > 6000) break;
    }
    P.mudo = false;
    return { ...P.firma(), agotado: performance.now() >= fin };
  };
  const lienzo = (w, h) => { R.setPixelRatio(1); R.setSize(w, h, false); };
  // Imagen comparable: hora y reloj fijos, sin gente, autos ni animal.
  P.foto = () => {
    lienzo(640, 360); J.terrain.setLodBias(0.86);
    P.antes = () => {
      J.env.uniforms.uTime.value = 100;
      for (const m of [J.vida?.group, J.vida?.mesh, J.cat?.root, J.npcs?.group, J.speedfx?.dust, J.speedfx?.mesh]) if (m) m.visible = false;
    };
    if (J.sombras) { J.sombras.obra = null; J.sombras.cx = NaN; } // las sombras de cerca se rehacen enteras desde esta cámara
    for (let i = 0; i < 3; i++) marco();
    const gl = R.getContext(), px = new Uint8Array(640 * 360 * 4);
    R.render(J.scene, J.camera); gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const png = R.domElement.toDataURL();
    P.antes = null;
    for (const m of [J.vida?.group, J.cat?.root, J.npcs?.group, J.speedfx?.dust]) if (m) m.visible = true;
    let s = ''; for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000));
    return { raw: btoa(s), png, ordenes: P.ordenes, tris: P.tris };
  };
  // Lienzo diminuto: el proceso gráfico no se atrasa y lo medido es solo el procesador.
  P.tiempos = (reps) => {
    lienzo(64, 36);
    const gl = R.getContext(), px = new Uint8Array(4);
    for (let i = 0; i < 20; i++) marco();
    gl.finish(); P.t = {};
    const todo = [];
    for (let i = 0; i < reps; i++) { const t0 = performance.now(); marco(); todo.push(performance.now() - t0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return +b[b.length >> 1].toFixed(3); };
    const out = { cuadro: med(todo), ordenes: P.ordenes, tris: P.tris };
    for (const [n, a] of Object.entries(P.t)) out[n] = med(a);
    lienzo(640, 360);
    return out;
  };
  // Quién pide cada orden: módulo, material y geometría.
  P.detalle = () => {
    const dueños = new Map();
    for (const [n, m] of Object.entries({ props: J.props, conjuntos: J.conjuntos, roadside: J.roadside, veredas: J.roadside.veredas, city: J.city, urban: J.urban, infra: J.infra, paisaje: J.paisaje, terrain: J.terrain, overlay: J.overlay, cuadra: J.cuadra, vida: J.vida, env: J.env, signs: J.signs, comercios: J.comercios, letreros: J.letreros, defensas: J.defensas, objetos: J.objetos, rio: J.rio, cerros: J.cerros, hitos: J.hitos, refugios: J.refugios, plazaNunoa: J.plazaNunoa, armas: J.armas })) {
      if (!m) continue;
      for (const k of ['group', 'mesh', 'malla', 'sky']) if (m[k]?.isObject3D) dueños.set(m[k], n);
    }
    const filas = [], f = R.renderBufferDirect;
    R.renderBufferDirect = function (camera, scene, g, mat, obj, grupo) {
      let o = obj, d = '?'; const cadena = [];
      while (o && o !== J.scene) { cadena.push(o.name || o.type); if (dueños.has(o)) { d = dueños.get(o); break; } o = o.parent; }
      const n = obj.isInstancedMesh ? obj.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, g._maxInstanceCount ?? 1e9) : 1;
      filas.push({ d, mat: mat.id, geo: g.id, obj: obj.id, n, v: g.index ? g.index.count : g.attributes.position.count, ini: g.drawRange.start, largo: Math.min(g.drawRange.count, 1e9), tipo: obj.type, nombre: obj.name, orden: obj.renderOrder, atrib: Object.keys(g.attributes).join(' '), ver: (mat.vertexShader || mat.type).length, frag: (mat.fragmentShader || '').length, fc: obj.frustumCulled });
      return f.call(this, camera, scene, g, mat, obj, grupo);
    };
    lienzo(640, 360); marco();
    R.renderBufferDirect = f;
    // Lo que three.js recorre en cada cuadro.
    let objetos = 0, visibles = 0, grupos = 0;
    J.scene.traverse((o) => { objetos++; if (o.isGroup) grupos++; });
    J.scene.traverseVisible(() => visibles++);
    return { filas, objetos, visibles, grupos, memoria: { ...R.info.memory } };
  };
  // Memoria: búferes de todas las geometrías de la escena.
  P.memoria = () => {
    const vistos = new Set(); let bytes = 0;
    J.scene.traverse((o) => {
      const atr = o.geometry ? [...Object.values(o.geometry.attributes), o.geometry.index] : [];
      for (const a of [...atr, o.instanceMatrix, o.instanceColor, o._matricesTexture?.image, o._indirectTexture?.image]) {
        const d = a?.data?.array || a?.array || a?.data; if (d?.buffer && !vistos.has(d.buffer)) { vistos.add(d.buffer); bytes += d.buffer.byteLength; }
      }
    });
    return { buferes: bytes, geometrias: R.info.memory.geometries, texturas: R.info.memory.textures };
  };
  // Camina 100 m de a 1 m: peor cuadro y peor tiempo de cada parte (lo que se note como tirón).
  P.camina = async () => {
    lienzo(64, 36); const gl = R.getContext(), px = new Uint8Array(4), z0 = P.vista.z, todo = [];
    P.t = {};
    for (let i = 1; i <= 100; i++) {
      P.vista.z = z0 + i; J.player.z = z0 + i;
      for (let k = 0; k < 3; k++) { const t0 = performance.now(); marco(); todo.push(performance.now() - t0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await new Promise((r) => setTimeout(r, 4)); }
    }
    const res = (a) => { const b = [...a].sort((x, y) => x - y); return { max: +b[b.length - 1].toFixed(1), p99: +b[Math.floor(b.length * 0.99)].toFixed(1), med: +b[b.length >> 1].toFixed(2), sobre6: b.filter((x) => x > 6).length }; };
    const out = { cuadro: res(todo) };
    for (const [n, a] of Object.entries(P.t)) out[n] = res(a);
    lienzo(640, 360);
    return out;
  };
}

(async () => {
  fs.mkdirSync(salida, { recursive: true });
  const s = await servidor(), errores = [], res = {};
  const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  for (const nombre of lugares) {
    const [x, z] = LUGARES[nombre];
    const ctx = await nav.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' }), p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_TUNNEL')) errores.push(`${nombre}: ${m.text()}`); });
    p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
    await p.goto(`http://127.0.0.1:${s.address().port}/?q=lo&sw=0`);
    await p.waitForFunction(() => window.__juego, null, { timeout: 240000, polling: 500 });
    await p.evaluate(enPagina);
    const r = (res[nombre] = {});
    await p.evaluate(([x, z]) => { const J = window.__juego; J.start(); window.__P.vista = { x, z, alto: 0 }; J.player.teleport(x, z, 0); }, [x, z]);
    const cdp = await ctx.newCDPSession(p);
    for (const vista of ['calle', ...(nombre === 'centro' ? ['alto'] : [])]) {
      if (vista === 'alto') await p.evaluate(() => { window.__P.vista.alto = 70; });
      const v = (r[vista] = { carga: await p.evaluate(() => window.__P.carga()) });
      if (!hay('sinfotos')) {
        const f = await p.evaluate(() => window.__P.foto());
        fs.writeFileSync(`${salida}/${nombre}_${vista}.raw`, Buffer.from(f.raw, 'base64'));
        fs.writeFileSync(`${salida}/${nombre}_${vista}.png`, Buffer.from(f.png.split(',')[1], 'base64'));
        v.fotoOrdenes = f.ordenes; v.fotoTris = f.tris;
      }
      if (!hay('sintiempos')) {
        v.t = await p.evaluate((n) => window.__P.tiempos(n), REPS);
        if (FRENO > 1) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO }); v.tf = await p.evaluate((n) => window.__P.tiempos(n), Math.ceil(REPS / 2)); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
      }
      if (hay('detalle')) v.detalle = await p.evaluate(() => window.__P.detalle());
      v.memoria = await p.evaluate(() => { window.gc?.(); return { ...window.__P.memoria(), heap: performance.memory.usedJSHeapSize }; });
    }
    if (hay('camina')) {
      await p.evaluate(() => { window.__P.vista.alto = 0; }); await p.evaluate(() => window.__P.carga());
      r.camina = await p.evaluate(() => window.__P.camina());
      await p.evaluate(() => window.__P.carga());
      if (!hay('sinfotos')) { const f = await p.evaluate(() => window.__P.foto()); fs.writeFileSync(`${salida}/${nombre}_caminado.raw`, Buffer.from(f.raw, 'base64')); fs.writeFileSync(`${salida}/${nombre}_caminado.png`, Buffer.from(f.png.split(',')[1], 'base64')); }
    }
    console.log(nombre, JSON.stringify({ ...r, calle: { ...r.calle, detalle: undefined }, alto: r.alto && { ...r.alto, detalle: undefined } }));
    await ctx.close();
    fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify({ ...res, errores }));
  }
  console.log('errores:', errores.length, errores.slice(0, 8));
  await nav.close(); s.close();
})().catch((e) => { console.error(e); process.exit(1); });
