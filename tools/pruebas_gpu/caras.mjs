// Prueba el descarte de caras de city.js: pone la cámara en muchos puntos (en tierra, en el aire y corrida dentro de los
// márgenes con que la lista sigue sirviendo) y compara con la ciudad completa. También mide cuánto tarda rehacer las listas.
//   node tools/pruebas_gpu/caras.mjs
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const servidor = await servir(8123, 'origin/main');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
pag.on('pageerror', (e) => console.log(e.message));
await pag.goto('http://localhost:8123/?q=lo&sw=0');
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
console.log(await pag.evaluate(() => {
  const J = window.__juego, city = J.city, cam = J.camera, gl = J.renderer.getContext();
  J.renderer.setAnimationLoop(null); J.renderer.setPixelRatio(1); J.renderer.setSize(640, 360, false);
  cam.aspect = 16 / 9; cam.fov = 60; cam.updateProjectionMatrix(); J.env.auto = false; J.env.setHour(15);
  for (const o of J.scene.children) o.visible = o === city.mesh;
  const lee = () => { J.renderer.render(J.scene, cam); const p = new Uint8Array(640 * 360 * 4); gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const completa = () => { for (const m of city.mesh.children) { const t = m.userData.todo, g = m.geometry; g.index.array.set(t); g.setDrawRange(0, t.length); g.index.clearUpdateRanges(); g.index.needsUpdate = true; m.visible = true; } };
  // Para saber qué cara se ve en cada píxel: rojo si está de espaldas.
  const orig = city.mesh.material, marca = new orig.constructor({ uniforms: orig.uniforms, vertexShader: orig.vertexShader, side: orig.side, fragmentShader: 'void main() { gl_FragColor = vec4(gl_FrontFacing ? 0.0 : 1.0, 1.0, 0.0, 1.0); }' });
  const marcas = () => { for (const m of city.mesh.children) m.material = marca; const p = lee(); for (const m of city.mesh.children) m.material = orig; return p; };
  let deFrente = 0;
  let s = 12345; const azar = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  // Dentro de un edificio hoy se ven sus paredes por dentro y ahora no: el juego no deja la cámara ahí, así que esos puntos se saltan.
  const dentro = (x, z, y) => city.solidos.b.some((b) => { const dx = x - b.x, dz = z - b.z, t = dx * b.nt[0] + dz * b.nt[1], s = dx * b.ns[0] + dz * b.ns[1]; return Math.abs(s) < b.S + 1 && t > b.T[0][0] - 1 && t < b.T[b.T.length - 1][0] + 1 && y < Math.max(...b.T.map((p) => p[1])) + 1; });
  let adentro = 0, vistas = 0, con = 0, total = 0, peor = 0, ms = 0, n = 0;
  for (const [cx, cz] of [[13849, 43016], [18388, 37876], [15450, 41630], [23000, 36000], [20000, 33000]]) for (let k = 0; k < 40; k++) {
    const x = cx + (azar() - 0.5) * 1500, z = cz + (azar() - 0.5) * 1500, alto = [2, 2, 8, 40, 150, 600][k % 6];
    const y = J.hf.height(x, z) + alto, giro = azar() * 6.283, cabeceo = alto > 20 ? -0.4 : azar() * 0.5 - 0.1;
    city.desde.set(0, -1e9, 0); cam.position.set(x, y, z); const t0 = performance.now(); city._caras(cam.position); ms += performance.now() - t0; n++;
    // La cámara se corre casi todo lo que permite la lista sin rehacerse.
    const a = azar() * 6.283; cam.position.set(x + Math.cos(a) * 24, y + (k & 1 ? 1.9 : -1.9), z + Math.sin(a) * 24);
    cam.rotation.set(cabeceo, giro, 0, 'YXZ'); cam.updateMatrixWorld(); J.env.update(cam, 10, 0); city.uniforms.uAnchorRel.value.set(city.ax - cam.position.x, -cam.position.y, city.az - cam.position.z); city.uniforms.uCamY.value = cam.position.y;
    if (dentro(cam.position.x, cam.position.z, cam.position.y)) { adentro++; continue; }
    const nueva = lee(), mn = marcas(); completa(); const base = lee(), mb = marcas();
    let d = 0; for (let i = 0; i < base.length; i += 4) if (Math.max(Math.abs(base[i] - nueva[i]), Math.abs(base[i + 1] - nueva[i + 1]), Math.abs(base[i + 2] - nueva[i + 2])) > 2) { d++; if (!(mb[i] === 255 && mn[i] === 0)) deFrente++; }
    vistas++; if (d) con++; total += d; peor = Math.max(peor, d);
  }
  return `vistas desde fuera ${vistas} (${adentro} saltadas por caer dentro de un edificio), con alguna diferencia ${con}, píxeles distintos en total ${total}, peor vista ${peor} de ${640 * 360} (${((100 * peor) / 230400).toFixed(3)} %); píxeles distintos que NO eran una cara de espaldas tapando a una de frente: ${deFrente}; rehacer las listas ${(ms / n).toFixed(2)} ms`;
}));
await nav.close(); servidor.close();
