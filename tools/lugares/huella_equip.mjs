// Criterio 9: arma cada zona con datos dos veces con el código real del juego, sin y con los edificios, y compara casas y cierros.
//   node tools/lugares/huella_equip.mjs . [salida.json]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';
import { casaDe, dentro, aBorde } from './geom.mjs';

const [repo, salida] = process.argv.slice(2).map((p) => path.resolve(p));
const J = await montar({ repo });
const { Equipamiento } = await import(pathToFileURL(path.join(repo, 'src/equipamiento.js')).href);
const E = new Equipamiento({ hf: J.hf, manifest: J.manifest, env: {}, shadowTex: null, calles: J.props.streets, liviano: false });
await E.indice;
const hay = new Set(fs.readdirSync(path.join(repo, 'data/zones/bin')).map((f) => f.slice(0, -4))), zonas = [...E.hay].filter((k) => hay.has(k));
const filas = (a) => { const s = new Map(); for (let i = 0; i < (a?.length || 0); i += 5) s.set([a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]].join(), i); return s; };
const antes = new Map();
for (const k of zonas) { const z = await J.zona(k, { cierros: true, crudo: true }); antes.set(k, { c: z.datos, r: z.rejas, sha: z.sha }); }
for (const k of zonas) await E.zona(k);
if (!process.env.IGUAL) E.engancha(J.props); // IGUAL=1: dos pasadas sin edificios, para ver cuánto varía el arnés solo
const T = { zonas: zonas.length, zonasConCasasMenos: 0, casasMenos: 0, casasNuevas: 0, casasMenosSinEdificio: 0, cierrosMenos: 0, cierrosNuevos: 0, cierrosMenosLejos: 0, otrosCambios: 0 };
for (const k of zonas) {
  const a = antes.get(k), z = await J.zona(k, { cierros: true, crudo: true });
  for (const n of ['arbol', 'alto', 'palma', 'conjunto', 'choque']) if (a.sha[n] !== z.sha[n]) T.otrosCambios++;
  const ca = filas(a.c), cb = filas(z.datos); let n = 0;
  for (const [f, i] of ca) if (!cb.has(f)) {
    n++; const h = casaDe(a.c, i);
    // independiente de la lista: la casa tiene que estar de verdad debajo de un edificio nuevo
    let en = 0, t = 0; if (h) for (let u = -0.9; u <= 0.91; u += 0.2) for (let v = -0.9; v <= 0.91; v += 0.2, t++) if (E.edificio(h.x + h.co * u * h.hl + h.si * v * h.ha, h.z - h.si * u * h.hl + h.co * v * h.ha, 0.2)) en++;
    if (!h || (!E.edificio(h.x, h.z, 0.2) && en / t < 0.15)) T.casasMenosSinEdificio++;
  }
  for (const f of cb.keys()) if (!ca.has(f)) T.casasNuevas++;
  T.casasMenos += n; if (n) T.zonasConCasasMenos++;
  const ra = filas(a.r), rb = filas(z.rejas);
  for (const [f, i] of ra) if (!rb.has(f)) { T.cierrosMenos++; if (!E.abre(a.r[i], a.r[i + 1], a.r[i + 2], a.r[i + 3])) T.cierrosMenosLejos++; }
  for (const f of rb.keys()) if (!ra.has(f)) T.cierrosNuevos++;
}
console.log(JSON.stringify(T, null, 1));
if (salida) fs.writeFileSync(salida, JSON.stringify(T));
process.exit(0);
