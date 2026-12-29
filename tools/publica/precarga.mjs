// Escribe en index.html la lista de precargas, para que el navegador pida todo junto y no en cadena.
//   node tools/publica/precarga.mjs              reescribe el bloque de index.html y después archivos.json (archivos.mjs)
//   node tools/publica/precarga.mjs --comprueba  no escribe; sale con 1 si el bloque está atrasado
// No necesita instalar nada. Si el bloque queda atrasado el juego funciona igual: solo abre un poco más lento.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { archivos } from './archivos.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INICIO = '<!-- precarga:inicio (lo escribe tools/publica/precarga.mjs; no editar a mano) -->', FIN = '<!-- precarga:fin -->';
// Módulos que se piden con import() mientras carga el inicio. Teselas (?teselas=1) va apagado y no se precarga.
const DINAMICOS = ['src/cuadra_foto.js', 'vendor/loaders/GLTFLoader.js'];

// Recorre los import estáticos desde main.js, por niveles.
const vistos = new Set(['vendor/three.module.min.js']), cola = ['src/main.js', ...DINAMICOS];
for (const f of cola) vistos.add(f);
for (let i = 0; i < cola.length; i++) {
  const texto = fs.readFileSync(path.join(raiz, cola[i]), 'utf8');
  for (const m of texto.matchAll(/^\s*(?:import|export)\s+(?:[^'"();]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)) {
    const f = path.posix.join(path.posix.dirname(cola[i]), m[1]);
    if (!vistos.has(f)) { vistos.add(f); cola.push(f); }
  }
}
// Datos chicos que main.js espera uno detrás de otro: pedidos desde el principio no suman una ida y vuelta cada uno.
const DATOS = ['particiones.json', 'conjuntos/indice.json', 'corre/villas.json', 'correccion/altos.json', 'correccion/indice.json', 'veredas/indice.json'].filter((f) => fs.existsSync(path.join(raiz, 'data', f)));
const lineas = [...[...vistos].map((f) => `<link rel="modulepreload" href="./${f}">`), ...DATOS.map((f) => `<link rel="preload" href="./data/${f}" as="fetch" crossorigin fetchpriority="low">`)];

const ruta = path.join(raiz, 'index.html'), antes = fs.readFileSync(ruta, 'utf8');
const a = antes.indexOf(INICIO), b = antes.indexOf(FIN);
if (a < 0 || b < a) { console.error('index.html no tiene las marcas de precarga'); process.exit(2); }
const despues = antes.slice(0, a) + [INICIO, ...lineas, ''].join(antes.includes('\r\n') ? '\r\n' : '\n') + antes.slice(b);
if (process.argv.includes('--comprueba')) {
  console.log(despues === antes ? 'precarga al día' : 'precarga atrasada: corre node tools/publica/precarga.mjs');
  process.exit(archivos({ comprueba: true }) && despues === antes ? 0 : 1);
}
fs.writeFileSync(ruta, despues);
console.log(`${lineas.length} precargas en index.html`);
archivos(); // al final: index.html ya quedó como se va a publicar
