// Especies de árbol con dato (opcionales): la tabla de formas (data/arboles_formas.json) y, por zona urbana, qué forma
// es cada árbol (data/urban/<zona>_especies.json, de tools/build_arboles.py). Se reconocen por su posición, así que no
// dependen del orden de la zona ni obligan a tocar urban.js.
import { ajustaPueblo } from './san_jose.js';
import { primeros } from './dist.js';
import { ARBOLADO, formasArbolado } from './arbolado.js';
import { cargaGrupos } from './casas_vivas.js';
export async function cargarEspecies(manifest) {
  const base = new URL('../data/', import.meta.url);
  const leer = (f) => fetch(new URL(f, base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let formas = (await leer('arboles_formas.json'))?.formas || []; const porPos = new Map();
  if (ARBOLADO && formas.length) { formas = formasArbolado(formas); formas.grupo = await cargaGrupos().catch(() => null); } // grupo de comunas de cada lugar
  const listas = [].concat(manifest.urban || []).map((f) => f.replace('.json', '_especies.json')).concat('arboles_observados.json');
  for (const z of await Promise.all(listas.map(leer))) {
    if (!z) continue;
    for (let i = 0; i < z.arboles.length; i += 3) {
      const e = formas.findIndex((f) => f.id === z.formas[z.arboles[i + 2]]) + 1;
      if (e) porPos.set(z.arboles[i] + ',' + z.arboles[i + 1], e);
    }
  }
  // En los datos de una zona del mapa, el 4º valor de un árbol (radio de copa, que no se usa) pasa a ser -especie.
  const xs = primeros(porPos.keys());
  const marcar = (d) => {
    const T = d.trees;
    for (let k = 0; k < T.length; k += 4) { const x = Math.round(T[k] * 20); if (!xs.has(x)) continue; const e = porPos.get(x + ',' + Math.round(T[k + 1] * 20)); if (e) T[k + 3] = -e; }
    return ajustaPueblo(d, manifest, formas); // el centro de San José de Maipo trae sus propios árboles y casas
  };
  return { formas, marcar, reglas: await leer('arboles_reglas.json') }; // reglas: opcionales (props.js)
}
