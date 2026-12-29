// Mide los sombreadores del suelo, los edificios del centro y la ciudad lejana sin tarjeta gráfica (Chromium con SwiftShader).
// Compara lo que hay en el árbol de trabajo con otro commit, en la misma página y con la cámara quieta.
//   node tools/pruebas_gpu/medir.mjs [--ref origin/main] [--solo terreno,centro,ciudad] [--lugares centro,maipu]
//        [--horas 15,19.5,22] [--alturas 2,120] [--rondas 5] [--sin-tiempo] [--salida archivo.json]
//        [--calidad lo|hi] [--foto-falsa] (textura de ruido en lugar de la foto satelital) [--capturas carpeta]
// SwiftShader corre los sombreadores en el procesador: los tiempos solo sirven para comparar entre sí.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const REF = arg('ref', 'origin/main'), RONDAS = +arg('rondas', 5), W = 640, H = 360, PUERTO = +arg('puerto', 8123);
const OBJETOS = arg('solo', 'terreno,centro,ciudad').split(',');
const HORAS = arg('horas', '15,19.5,22').split(',').map(Number), ALTURAS = arg('alturas', '2,120').split(',').map(Number);
const SIN_TIEMPO = process.argv.includes('--sin-tiempo'), SAT = process.argv.includes('--foto-falsa');
// En metros del juego, o por latitud y longitud. yaw: hacia dónde mira la cámara.
const LUGARES = {
  centro: { x: 13849, z: 43016 }, maipu: { x: 4263, z: 47937 }, arboles: { x: 18388, z: 37876 }, barrio: { x: 5449, z: 24933 },
  cerro: { x: 15450, z: 41630 }, cajon: { lat: -33.6403, lon: -70.3523 }, nieve: { lat: -33.354, lon: -70.312, anio: 0.55 }, rural: { lat: -33.80, lon: -70.70 },
};
const elegidos = arg('lugares', Object.keys(LUGARES).join(',')).split(',');

const servidor = await servir(PUERTO, REF);
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('console', (m) => { if (['warning', 'error'].includes(m.type())) avisos.push(m.text()); });
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${arg('calidad', 'lo')}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.addScriptTag({ path: new URL('./en_pagina.js', import.meta.url).pathname });
await pag.evaluate(({ W, H, SAT }) => window.__medir.prepara(W, H, SAT), { W, H, SAT });
console.log('juego listo');

const salida = { ref: REF, resolucion: `${W}x${H}`, casos: [] };
for (const nombre of elegidos) {
  const L = LUGARES[nombre];
  await pag.evaluate((L) => window.__medir.viaja(L), L);
  // Cargar: cuadros del juego (sin pintar la escena) hasta que no queden pedidos y todo lleve un rato igual.
  let antes = '', iguales = 0;
  for (let i = 0; i < 400 && iguales < 12; i++) {
    const firma = await pag.evaluate(() => window.__medir.carga());
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  console.log('lugar', nombre, 'cargado', antes);
  for (const altura of ALTURAS) for (const hora of HORAS) for (const objeto of OBJETOS) {
    const tiempo = !SIN_TIEMPO && hora === HORAS[0];
    const r = await pag.evaluate((o) => window.__medir.caso(o), { objeto, altura, hora, anio: L.anio ?? 0.04, rondas: tiempo ? RONDAS : 0 });
    if (!r) continue; // el objeto no se ve desde ahí
    if (r.png) { fs.writeFileSync(`${arg('capturas', '.')}/dif_${nombre}_${altura}_${hora}_${objeto}.png`, Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; }
    salida.casos.push({ lugar: nombre, altura, hora, objeto, ...r });
    console.log(nombre, altura + 'm', hora + 'h', objeto, JSON.stringify(r));
    if (arg('salida')) fs.writeFileSync(arg('salida'), JSON.stringify(salida, null, 1));
  }
}
salida.avisos = [...new Set(avisos)];
console.log('avisos:', salida.avisos.length ? salida.avisos : 'ninguno');
if (arg('salida')) fs.writeFileSync(arg('salida'), JSON.stringify(salida, null, 1));
await nav.close(); servidor.close();
