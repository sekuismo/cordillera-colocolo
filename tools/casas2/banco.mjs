// Fotos del banco: node tools/casas2/banco.mjs carpeta 'nombre=consulta' ...
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, ...vistas] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const s = await servir(8141, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: +process.env.ANCHO || 1280, height: +process.env.ALTO || 420 } });
const avisos = [];
pag.on('pageerror', (e) => avisos.push(e.message)); pag.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') avisos.push(m.text().slice(0, 1500)); });
for (const v of vistas) {
  const i = v.indexOf('='), nombre = v.slice(0, i), consulta = v.slice(i + 1);
  await pag.goto(`http://127.0.0.1:8141/tools/casas2/banco.html?${consulta}`);
  await pag.waitForFunction(() => window.listo !== undefined, null, { timeout: 120000 }).catch(() => avisos.push('no terminó ' + nombre));
  await pag.screenshot({ path: `${dir}/${nombre}.jpg`, quality: 80, type: 'jpeg' });
}
console.log('avisos:', [...new Set(avisos)].slice(0, 6));
await nav.close(); s.close();
