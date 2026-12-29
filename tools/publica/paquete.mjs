// Junta los módulos del juego en src/juego.paq.js y deja index.html pidiéndolo. Se corre SOLO al publicar, sobre la copia que
// se va a subir: en el repo se sigue programando con los módulos sueltos y sin build.
//   node tools/publica/paquete.mjs [carpeta]     (por omisión, la del repo). Después: node tools/publica/archivos.mjs
// Cada módulo queda envuelto en su propia función (no se renombra nada) y en orden de dependencias. Los que se piden con
// import() quedan adentro pero se evalúan recién al pedirlos, así no hay dos copias de ningún módulo. Se quitan las líneas
// que son solo comentario. Los workers siguen usando los módulos sueltos. No necesita instalar nada.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (!vm.SourceTextModule) { // para preguntarle a Node qué exporta cada módulo
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
const raiz = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SALIDA = 'src/juego.paq.js';
const IMPORTA = /^import\s+(?:([\w$*{}\s,]+?)\s+from\s+)?['"]([^'"]+)['"]\s*;?/gm;
const DE_OTRO = /^export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;?/gm;
const DINAMICO = /\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g;

const mods = new Map(), externos = new Map(); // ruta → módulo; vendor → cláusulas
const ruta = (desde, de) => path.posix.join(path.posix.dirname(desde), de);
const id = (f) => '$m_' + f.replace(/^src\//, '').replace(/\.js$/, '').replace(/\W/g, '_');
const lee = (f) => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n').replace(/^[ \t]*\/\/.*\n/gm, '');

async function carga(f) {
  if (mods.has(f)) return mods.get(f);
  const texto = lee(f), m = { f, texto, deps: [], dinamicos: [] };
  mods.set(f, m);
  for (const x of [...texto.matchAll(IMPORTA), ...texto.matchAll(DE_OTRO)]) if (x[2].startsWith('.')) { const d = ruta(f, x[2]); if (!d.startsWith('vendor/')) m.deps.push(d); }
  for (const x of texto.matchAll(DINAMICO)) { const d = ruta(f, x[1]); if (!d.startsWith('vendor/')) m.dinamicos.push(d); }
  const v = new vm.SourceTextModule(texto, { identifier: f });
  const falso = new Map();
  await v.link((esp) => { // módulos de mentira con los nombres que este pide
    if (falso.has(esp)) return falso.get(esp);
    const nombres = new Set();
    for (const x of [...texto.matchAll(IMPORTA), ...texto.matchAll(DE_OTRO)]) if (x[2] === esp && x[1]) {
      if (/^[\w$]+\s*(,|$)/.test(x[1])) nombres.add('default');
      const llaves = x[0].match(/\{([^}]*)\}/); if (llaves) for (const n of llaves[1].split(',')) { const q = n.trim().split(/\s+as\s+/)[0]; if (q) nombres.add(q); }
    }
    const s = new vm.SyntheticModule([...nombres], () => {}); falso.set(esp, s); return s;
  });
  m.exporta = Object.getOwnPropertyNames(v.namespace);
  if (/^export\s+(let|var)\b|^export\s*\*/m.test(texto)) throw new Error(`${f}: «export let» y «export *» no se pueden empaquetar`);
  for (const d of [...m.deps, ...m.dinamicos]) await carga(d);
  return m;
}

const clausula = (c, de) => c.replace(/^([\w$]+)$/, (_, n) => `const ${n} = ${de}.default;`).replace(/^\*\s+as\s+([\w$]+)$/, (_, n) => `const ${n} = ${de};`) .replace(/^\{([\s\S]*)\}$/, (_, l) => `const {${l.replace(/([\w$]+)\s+as\s+([\w$]+)/g, '$1: $2')}} = ${de};`);

function cuerpo(m) {
  let t = m.texto;
  const reexporta = [];
  t = t.replace(DE_OTRO, (_, l, de) => { const d = ruta(m.f, de); reexporta.push(clausula(`{${l}}`, id(d))); return ''; });
  t = t.replace(IMPORTA, (todo, c, de) => {
    if (!de.startsWith('.') || ruta(m.f, de).startsWith('vendor/')) { if (c) externos.set(c + ' ' + de, [c, de.startsWith('.') ? './' + path.posix.relative('src', ruta(m.f, de)) : de]); return ''; }
    if (!c) return '';
    const d = ruta(m.f, de);
    if (orden.indexOf(d) < orden.indexOf(m.f)) return clausula(c.trim(), id(d));
    const l = clausula(c.trim(), id(d)).replace(/^const /, '').replace(/;$/, ''), nombres = l.slice(0, l.lastIndexOf('=')).trim();
    if (!nombres.startsWith('{') || nombres.includes(':')) throw new Error(`${m.f}: import en ciclo que no es de la forma { a, b }`);
    tarde.add(d);
    return `let ${nombres.slice(1, -1)}; $tarde_${id(d)}.push(() => (${l}));`;
  });
  t = t.replace(/^export default\s+/m, 'const $default = ');
  t = t.replace(/^export\s*\{[^}]*\}\s*;?/gm, '').replace(/^export\s+(?=(async\s+)?function\b|class\b|const\b)/gm, '');
  t = t.replace(DINAMICO, (todo, de) => { const d = ruta(m.f, de); return d.startsWith('vendor/') ? `import('./${path.posix.relative('src', d)}')` : `Promise.resolve().then(() => ${id(d)}$())`; });
  if (path.posix.dirname(m.f) !== 'src') t = t.replace(/\bimport\.meta\.url\b/g, `new URL('./${path.posix.relative('src', m.f)}', import.meta.url).href`);
  return [...reexporta, t].join('\n');
}

await carga('src/main.js');
const orden = [], visto = new Map();
const visita = (f) => {
  if (visto.get(f) === 2) return;
  if (visto.get(f) === 1) return; // ciclo (vida.js y sus piezas): se sigue en el mismo orden que el navegador
  visto.set(f, 1); for (const d of mods.get(f).deps) visita(d); visto.set(f, 2); orden.push(f);
};
// Lo estático de main.js va directo; lo que solo se alcanza con import() queda como función que se evalúa al pedirla.
const directos = new Set();
const marca = (f) => { if (!directos.has(f)) { directos.add(f); mods.get(f).deps.forEach(marca); } };
marca('src/main.js');
for (const f of mods.keys()) visita(f);
const partes = [], tarde = new Set();
for (const f of orden) {
  const m = mods.get(f), sale = `return { ${m.exporta.map((n) => (n === 'default' ? 'default: $default' : n)).join(', ')} };`;
  if (directos.has(f)) partes.push(`// ${f}\nconst ${id(f)} = (() => {\n${cuerpo(m)}\n${sale}\n})();\nconst ${id(f)}$ = () => ${id(f)};`);
  else partes.push(`// ${f} (al pedirlo)\nlet ${id(f)};\nconst ${id(f)}$ = () => ${id(f)} || (${id(f)} = (() => {\n${m.deps.filter((d) => !directos.has(d)).map((d) => `${id(d)}$();`).join(' ')}\n${cuerpo(m)}\n${sale}\n})());`);
}
for (const d of tarde) {
  const i = partes.findIndex((p) => p.startsWith(`// ${d}`));
  if (!directos.has(d)) throw new Error(`${d}: ciclo en un módulo que se evalúa al pedirlo`);
  partes[i] += `\n$tarde_${id(d)}.forEach((f) => f());`;
  partes.unshift(`const $tarde_${id(d)} = [];`);
}
const cab = [...externos.values()].map(([c, de]) => `import ${c} from '${de}';`);
const salida = `// Generado por tools/publica/paquete.mjs: no editar.\n${[...new Set(cab)].join('\n')}\n${partes.join('\n')}\n`;
new vm.SourceTextModule(salida); // que al menos se deje leer
fs.writeFileSync(path.join(raiz, SALIDA), salida);

// index.html: pide el paquete y precarga solo lo que queda.
const html = path.join(raiz, 'index.html');
let h = fs.readFileSync(html, 'utf8');
h = h.replace(/(<script type="module" src=")\.\/src\/main\.js(")/, `$1./${SALIDA}$2`);
h = h.replace(/<link rel="modulepreload" href="\.\/src\/[^"]*">\r?\n/g, '').replace(/(<link rel="modulepreload" href="\.\/vendor\/three[^"]*">)/, `$1\n<link rel="modulepreload" href="./${SALIDA}">`);
if (!h.includes(`src="./${SALIDA}"`)) throw new Error('index.html no tiene el <script type="module" src="./src/main.js">');
fs.writeFileSync(html, h);
console.log(`${orden.length} módulos en ${SALIDA} (${(salida.length / 1000).toFixed(0)} KB)`);
