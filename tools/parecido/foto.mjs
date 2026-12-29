// Una foto de Mapillary, clasificada con los mismos rayos que la vista del juego. Usa los objetos que Mapillary ya detectó en la foto
// (polígonos en teselas vectoriales, 4096 de lado, desde la esquina de arriba a la izquierda): aquí no se analiza ninguna imagen.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { CLASES, NADA, NX, NY, rayos } from './comun.mjs';

const C = Object.fromEntries(CLASES.map((n, i) => [n, i]));
const REGLAS = [
  [/^nature--sky/, C.cielo], [/^construction--structure--building/, C.edificio], [/^construction--barrier--(fence|wall|guard-rail|other-barrier|acoustic|temporary)/, C.cierro],
  [/^nature--vegetation/, C.vegetacion], [/^construction--flat--(sidewalk|curb|pedestrian-area)|^construction--barrier--curb/, C.vereda],
  [/^construction--flat--|^marking--|^object--(manhole|catch-basin)/, C.calzada], [/^nature--(terrain|sand|mountain|snow)/, C.terreno],
];
export const claseDe = (valor) => REGLAS.find(([r]) => r.test(valor))?.[1] ?? NADA;

// Vector eje-ángulo → matriz (filas) que lleva del mundo (este, norte, arriba) a la cámara (derecha, abajo, adelante).
export function matriz([x, y, z]) {
  const t = Math.hypot(x, y, z) || 1e-12, a = x / t, b = y / t, c = z / t, s = Math.sin(t), k = Math.cos(t), q = 1 - k;
  return [k + a * a * q, a * b * q - c * s, a * c * q + b * s, b * a * q + c * s, k + b * b * q, b * c * q - a * s, c * a * q - b * s, c * b * q + a * s, k + c * c * q];
}
// Hacia dónde mira la foto, en grados desde el norte.
export const rumboDe = (m) => { const R = matriz(m.computed_rotation); return ((Math.atan2(R[6], R[7]) * 180) / Math.PI + 360) % 360; };

// Punto de la foto (0 a 1) que corresponde a un rayo del mundo, o null si queda fuera.
export function proyecta(m, R, e, n, a) {
  const x = R[0] * e + R[1] * n + R[2] * a, y = R[3] * e + R[4] * n + R[5] * a, z = R[6] * e + R[7] * n + R[8] * a;
  if (m.camera_type === 'spherical' || m.camera_type === 'equirectangular') return [Math.atan2(x, z) / (2 * Math.PI) + 0.5, 0.5 + Math.atan2(y, Math.hypot(x, z)) / Math.PI];
  const [f, k1 = 0, k2 = 0] = m.camera_parameters || []; if (!f) return null;
  let u, v;
  if (m.camera_type === 'fisheye') { const l = Math.hypot(x, y), t = Math.atan2(l, z), d = t * (1 + t * t * (k1 + t * t * k2)); if (t > 1.5) return null; u = l ? (f * d * x) / l : 0; v = l ? (f * d * y) / l : 0; }
  else { if (z < 0.05) return null; const p = x / z, q = y / z, r = p * p + q * q, d = 1 + r * (k1 + r * k2); if (1 + r * (3 * k1 + 5 * r * k2) <= 0) return null; u = f * p * d; v = f * q * d; } // pasado ese radio la fórmula se devuelve
  const L = Math.max(m.width, m.height); u = 0.5 + (u * L) / m.width; v = 0.5 + (v * L) / m.height;
  return u >= 0 && u < 1 && v >= 0 && v < 1 ? [u, v] : null;
}

export function poligonos(detecciones) {
  const L = [];
  for (const d of detecciones) {
    const tesela = new VectorTile(new PbfReader(Buffer.from(d.geometry, 'base64')));
    for (const capa of Object.values(tesela.layers)) for (let i = 0; i < capa.length; i++) {
      const anillos = capa.feature(i).loadGeometry().map((r) => r.map((p) => [p.x / capa.extent, p.y / capa.extent]));
      let area = 0, x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (const r of anillos) for (let j = 0, k = r.length - 1; j < r.length; k = j++) { area += (r[k][0] * r[j][1] - r[j][0] * r[k][1]) / 2; x0 = Math.min(x0, r[j][0]); x1 = Math.max(x1, r[j][0]); y0 = Math.min(y0, r[j][1]); y1 = Math.max(y1, r[j][1]); }
      L.push({ clase: claseDe(d.value), anillos, area: Math.abs(area), x0, y0, x1, y1 });
    }
  }
  return L.sort((a, b) => a.area - b.area); // donde se enciman, manda el más chico: un auto delante de la calzada
}
const dentro = (anillos, x, y) => { let c = false; for (const r of anillos) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

export function celdasDe(meta, detecciones, rumbo) {
  const P = poligonos(detecciones), R = matriz(meta.computed_rotation), V = rayos(rumbo), s = new Uint8Array(NX * NY).fill(NADA);
  for (let k = 0; k < s.length; k++) {
    const p = proyecta(meta, R, V[k * 3], V[k * 3 + 1], V[k * 3 + 2]); if (!p) continue;
    const o = P.find((q) => p[0] >= q.x0 && p[0] <= q.x1 && p[1] >= q.y0 && p[1] <= q.y1 && dentro(q.anillos, p[0], p[1])); if (o) s[k] = o.clase;
  }
  return s;
}
