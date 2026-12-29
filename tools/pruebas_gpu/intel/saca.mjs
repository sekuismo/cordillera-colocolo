// node saca.mjs <repo> <salida> [flags]: guarda los programas GLSL que compila el juego, uno por archivo
import { createRequire } from 'node:module'; import fs from 'node:fs';
const [dir, sal, flags = ''] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)('playwright');
const { servir } = await import(dir + '/tools/pruebas_gpu/servidor.mjs'); const pt = 9000 + Math.floor(Math.random() * 900); await servir(pt, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 320, height: 200 }, serviceWorkers: 'block' });
pag.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pag.on('console', (m) => { if (m.type() === 'error' && /THREE/.test(m.text())) console.log(m.text().slice(0, 900)); });
await pag.route(/arcgisonline|arcgis\.com/, (q) => q.abort());
await pag.addInitScript(() => { const P = WebGL2RenderingContext.prototype, a = P.shaderSource, l = P.linkProgram, S = new WeakMap(); window.__prog = []; P.shaderSource = function (s, t) { S.set(s, t); return a.call(this, s, t); }; P.linkProgram = function (p) { const o = this.getAttachedShaders(p).map((s) => [this.getShaderParameter(s, this.SHADER_TYPE), S.get(s)]); window.__prog.push(o); return l.call(this, p); }; });
await pag.goto(`http://localhost:${pt}/?q=hi&sw=0${flags}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 300000, polling: 500 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.player.teleport(18770.2, 44586.3, 0); J.scene.visible = false; });
for (let i = 0; i < 25; i++) { await pag.evaluate(() => { for (let k = 0; k < 4; k++) window.__juego.frame(); }); await pag.waitForTimeout(200); }
await pag.evaluate(() => { const J = window.__juego; J.scene.visible = true; J.renderer.compile(J.scene, J.camera); });
const pr = await pag.evaluate(() => window.__prog);
fs.mkdirSync(sal, { recursive: true });
pr.forEach((o, i) => { for (const [t, s] of o) fs.writeFileSync(`${sal}/${String(i).padStart(3, '0')}.${t === 35633 ? 'vert' : 'frag'}`, s); });
console.log(sal, pr.length); process.exit(0);
