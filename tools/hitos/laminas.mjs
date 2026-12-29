// Láminas de cada lugar desde el visor (Chromium por software): de frente, en escorzo y de lejos.
//   python3 tools/serve.py 8123 &   node tools/hitos/laminas.mjs carpeta [id,id…]
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [salida = 'laminas', solo] = process.argv.slice(2);
// rumbo del frente (desde dónde se mira), distancia y alto de la mirada
export const VISTAS = {
  nacional: [280, 230, 8], monumental: [270, 230, 8], santalaura: [270, 150, 7], sancarlos: [300, 190, 8], florida: [270, 140, 6], velodromo: [90, 150, 4], movistar: [290, 140, 10],
  fantasilandia: [270, 230, 12], planetario: [0, 60, 9], historianatural: [90, 85, 9], artequin: [90, 36, 7], mac: [90, 62, 7], bellasartes: [82, 85, 11], gam: [148, 105, 9], memoria: [182, 70, 9], biblioteca: [270, 100, 8], cousino: [80, 52, 7],
  mercado: [355, 90, 11], vega: [275, 120, 6], uc: [322, 105, 13], caupolican: [270, 65, 7], eao: [0, 90, 7], cousinomacul: [200, 90, 4], santarita: [200, 100, 4],
  sacramentinos: [82, 95, 22], lourdes: [272, 100, 20], salvador: [355, 90, 17], dominicos: [253, 95, 13], recoletadominica: [292, 100, 14], recoletafranciscana: [283, 95, 14], gratitud: [74, 80, 20], benedictino: [200, 75, 9], filomena: [188, 85, 20], sanbernardo: [196, 75, 12],
  consorcio: [270, 90, 25], santamaria: [200, 160, 45], marriott: [180, 190, 55], cepal: [196, 150, 9], innovacion: [165, 100, 20], caracol: [270, 60, 8],
};
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 400 } });
pag.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pag.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 600)); });
await pag.goto(`http://localhost:${process.env.PUERTO || 8123}/tools/hitos/visor.html`);
await pag.waitForFunction(() => window.listo, null, { timeout: 120000 });
fs.mkdirSync(salida, { recursive: true });
for (const [id, [rumbo, d, mira]] of Object.entries(VISTAS)) {
  if (solo && !solo.split(',').includes(id)) continue;
  const tomas = { frente: [rumbo, d, 1.7, mira], escorzo: [rumbo + 38, d * 1.15, d * 0.3, mira * 0.7], lejos: [rumbo - 25, Math.max(450, d * 3), 70, mira, true] };
  for (const [n, a] of Object.entries(tomas)) {
    const url = await pag.evaluate(([id, a]) => window.ver(id, ...a), [id, a]);
    fs.writeFileSync(`${salida}/${id}_${n}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
}
await nav.close();
