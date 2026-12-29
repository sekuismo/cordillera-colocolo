// Rejas, muros y cercos que OpenStreetMap tiene como líneas (data/rejas/<zona>.bin, tools/cierres/rejas.py). El lugar es dato;
// el dibujo casi siempre es supuesto. Orden de mando: visto en foto, luego OSM, luego lo sorteado: donde va una reja de OSM se
// quita el cierro inventado que corre al lado, y donde hay un cierro visto en foto se quita la reja de OSM. Delante de un local
// abierto a la calle tampoco va: taparía su vitrina.
import { frente } from './cierros.js';
import { cierroVisto } from './cierros_vistos.js';

const G = 16, CERCA = 4, PARALELO = Math.cos(Math.PI / 6); // m; 30 grados
let indice = null;
const pide = fetch(new URL('../data/rejas/indice.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (indice = new Set(l)));
export const hayRejas = (zona) => !indice || indice.has(zona); // sin índice todavía, se pregunta igual
export async function rejas(zona) {
  if (!(await pide).has(zona)) return null;
  const r = await fetch(new URL(`../data/rejas/${zona}.bin`, import.meta.url)).catch(() => null);
  return r && r.ok ? new DataView(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : null;
}

// Tramos en una rejilla; junto(): ¿hay uno paralelo a CERCA metros o menos de la mayor parte del paño?
function rejilla() {
  const m = new Map(), llave = (i, j) => i * 65536 + j;
  return {
    pon(ax, az, bx, bz) {
      const l = Math.hypot(bx - ax, bz - az); if (!l) return; const s = [ax, az, (bx - ax) / l, (bz - az) / l, l];
      for (let i = Math.floor((Math.min(ax, bx) - CERCA) / G); i <= Math.floor((Math.max(ax, bx) + CERCA) / G); i++) for (let j = Math.floor((Math.min(az, bz) - CERCA) / G); j <= Math.floor((Math.max(az, bz) + CERCA) / G); j++) { let c = m.get(llave(i, j)); if (!c) m.set(llave(i, j), (c = [])); c.push(s); }
    },
    junto(x, z, giro, largo) {
      const ux = Math.cos(giro), uz = -Math.sin(giro); let van = 0;
      for (let k = -1; k <= 1; k++) { // tres puntos del paño; sin desarmar arreglos: se pregunta por cada paño
        const f = k * 0.35, px = x + ux * largo * f, pz = z + uz * largo * f, c = m.get(llave(Math.floor(px / G), Math.floor(pz / G))); if (!c) continue;
        for (let n = 0; n < c.length; n++) {
          const s = c[n], ax = s[0], az = s[1], dx = s[2], dz = s[3];
          if (Math.abs(dx * ux + dz * uz) < PARALELO) continue;
          const t = Math.max(0, Math.min(s[4], (px - ax) * dx + (pz - az) * dz)), ex = px - ax - dx * t, ez = pz - az - dz * t, d2 = ex * ex + ez * ez;
          if (d2 <= CERCA * CERCA * 1.000001 && (d2 < CERCA * CERCA * 0.999999 || Math.hypot(ex, ez) <= CERCA)) { van++; break; }
        }
      }
      return van >= 2;
    },
  };
}

// b: los tramos de la zona. casas, centros: como en props.js (siete y dos números por casa).
// Es un generador, para repartir el trabajo en varios cuadros; al terminar entrega el objeto.
export function* reparte(b, x0, z0, casas, centros) {
  const osm = rejilla(), vistos = rejilla(), sin = []; // sin: casas vistas en foto sin cierro: ahí no va
  for (let o = 0; o + 10 <= b.byteLength; o += 10) { if (o % 640 === 0) yield; const P = (k) => b.getUint16(o + k, true) / 8 - 2048; osm.pon(x0 + P(0), z0 + P(2), x0 + P(4), z0 + P(6)); }
  const abiertos = new Map(), celda = (x, z) => Math.floor(x / 32) * 65536 + Math.floor(z / 32); // locales sin cierro, por celda de 32 m
  for (let n = 0; n * 7 < casas.length; n++) {
    if (n % 256 === 0) yield;
    const k = n * 7, x = casas[k], z = casas[k + 1], giro = casas[k + 2], L = casas[k + 3], W = casas[k + 4], cierre = casas[k + 5];
    if (cierroVisto(centros[n * 2], centros[n * 2 + 1]) === 'ninguno') sin.push(x, z, Math.hypot(L, W) / 2 + 5);
    else if (cierre === 'ninguno') {
      const r = Math.hypot(L, W) / 2 + CERCA, q = [x, z, Math.cos(giro), Math.sin(giro), L / 2, W / 2];
      for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++) for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) { const k = i * 65536 + j; if (!abiertos.has(k)) abiertos.set(k, []); abiertos.get(k).push(q); }
    }
  }
  const anteLocal = (x, z) => (abiertos.get(celda(x, z)) || []).some(([a, b, c, s, l, w]) => Math.hypot(Math.max(Math.abs(c * (x - a) - s * (z - b)) - l, 0), Math.max(Math.abs(s * (x - a) + c * (z - b)) - w, 0)) < CERCA);
  return {
    n: b.byteLength / 10, i: 0,
    visto: (x, z, giro, largo) => vistos.pon(x - Math.cos(giro) * largo / 2, z + Math.sin(giro) * largo / 2, x + Math.cos(giro) * largo / 2, z - Math.sin(giro) * largo / 2),
    tapa: (x, z, giro, largo) => osm.junto(x, z, giro, largo), // un cierro inventado queda tapado por la reja de OSM
    // Los paños del tramo k, sin los que repiten algo visto en foto.
    tramo(k, pon) {
      frente(b, k, x0, z0, (x, z, giro, largo, v) => {
        if (vistos.junto(x, z, giro, largo)) return;
        if (anteLocal(x, z)) return;
        for (let s = 0; s < sin.length; s += 3) if (Math.hypot(x - sin[s], z - sin[s + 1]) < sin[s + 2]) return;
        pon(x, z, giro, largo, v);
      });
    },
  };
}
