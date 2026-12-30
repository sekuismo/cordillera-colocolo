// Casas de uno y dos pisos con local a la calle: fachada plana con antetecho, colores y cortinas (data/frentes_local.bin).
// Qué casa es sale de datos: tiene un comercio o comida de OpenStreetMap, o el SII la registra como comercio y tiene otros dos cerca
// (en 24 fotos de calle nuevas, 20 de esas se ven como local). La proporción de colores está contada en 50 locales con foto; el color
// de cada uno y qué vano lleva cortina, vitrina o puerta son sorteo fijo.
// Archivo (gzip): u16 zonas; por zona i8 i, i8 j, u16 n, n u32 (centro en 1/16 m, como data/epoca) y n bytes: caras que se ven desde la calle
// (0 +x, 1 -x, 2 +z, 3 -z; 4 a 7, esquina: +x+z, +x-z, -x+z, -x-z; 8 y 9, dos opuestas: x, z; 10, tres o cuatro) + 16 si solo está en el SII.
import { pideDespues } from './boton.js';
export class FrentesLocal {
  constructor(size, zonas) { this.size = size; this.zonas = zonas; this.lotes = new Map(); /* locales de las casas separadas por sitio (loteo.js) */ }
  static async carga(size) {
    try {
      const r = await pideDespues(new URL('../data/frentes_local.bin', import.meta.url)); if (!r.ok) return null;
      const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(b), zonas = new Map(); let o = 2;
      for (let q = dv.getUint16(0, true); q > 0; q--) {
        const n = dv.getUint16(o + 2, true), llave = dv.getInt8(o) + '_' + dv.getInt8(o + 1); o += 4;
        zonas.set(llave, { k: new Uint32Array(b.slice(o, o + n * 4)), c: new Uint8Array(b, o + n * 4, n) }); o += n * 5;
      }
      return new FrentesLocal(size, zonas);
    } catch (e) { console.warn('frentes_local', e); return null; }
  }
  // Caras (0 a 10) de la casa con centro en (x, z), tal como viene en la zona; -1 si no es local.
  cara(x, z) {
    const S = this.size, i = Math.floor(x / S), j = Math.floor(z / S), d = this.zonas.get(i + '_' + j), l = this.lotes.get(i + '_' + j);
    if (l) { const c = l.get(Math.round((x - i * S) * 16) * 65536 + Math.round((z - j * S) * 16)); if (c !== undefined) return c; }
    if (!d) return -1;
    const q = ((Math.round((x - i * S) * 16) << 16) | Math.round((z - j * S) * 16)) >>> 0, k = d.k;
    let a = 0, b = k.length - 1;
    while (a <= b) { const m = (a + b) >> 1; if (k[m] < q) a = m + 1; else if (k[m] > q) b = m - 1; else return d.c[m] & 15; }
    return -1;
  }
}
export const MARCA = 19, CARAS = 11; // tipo de casa con que viaja la cara 0 en las vueltas del giro (props.js): va de 19 a 29, y de 30 a 40 si su color se vio en una foto. Hasta 42 cabe sin perder precisión
// Antetecho: metros que el muro sube sobre el alto de la casa. v: pisos + semilla, como lo guarda props.js.
export const antetecho = (v) => 0.65 + 0.5 * ((v * 5.7) % 1);
export const esLocal = (giro) => Math.floor(0.02 - giro / (2 * Math.PI)) >= 200 * (10 + MARCA);
// Vanos iguales de una cara de L metros: tramos de unos 7 m (un local cada uno) partidos en vanos de unos 3 m.
export const vanosDe = (L) => { const n = Math.max(1, Math.floor(L / 7 + 0.501)); return n * Math.max(1, Math.floor(L / n / 3.1 + 0.501)); };

export const LOCAL_VERT = /* glsl */ `
bool caraLocal(float c, vec3 n) { // ¿esta cara de la casa da a la calle?
  if (c > 9.5) return abs(n.y) < 0.5;
  return n.x > 0.5 ? c == 0.0 || c == 4.0 || c == 5.0 || c == 8.0 : n.x < -0.5 ? c == 1.0 || c == 6.0 || c == 7.0 || c == 8.0 : n.z > 0.5 ? c == 2.0 || c == 4.0 || c == 6.0 || c == 9.0 : n.z < -0.5 && (c == 3.0 || c == 5.0 || c == 7.0 || c == 9.0);
}`;
// a: metros a lo largo del muro desde su centro; y: metros sobre el suelo; L: largo de la cara, 0 si no da a la calle; tw: alto 0..1.
export const LOCAL_GLSL = /* glsl */ `
vec3 colorLocal(float s) { // proporción contada en 50 locales con foto de calle
  return s < 0.27 ? vec3(0.68, 0.67, 0.64) : s < 0.35 ? vec3(0.60, 0.52, 0.36) : s < 0.49 ? vec3(0.215, 0.026, 0.025) : s < 0.55 ? vec3(0.27, 0.125, 0.08)
    : s < 0.66 ? vec3(0.55, 0.36, 0.075) : s < 0.77 ? vec3(0.052, 0.052, 0.057) : s < 0.82 ? vec3(0.27, 0.27, 0.27) : s < 0.87 ? vec3(0.05, 0.12, 0.27)
    : s < 0.91 ? vec3(0.17, 0.40, 0.44) : s < 0.96 ? vec3(0.50, 0.19, 0.28) : vec3(0.085, 0.20, 0.10);
}
// Medianera o fondo: pintado, de hormigón o de ladrillo a la vista, manchado y con ventanas chicas, más seguidas en el segundo piso.
vec3 medianera(vec3 propio, float a, float y, float tw, float fl, float v, float ax, float ay, float speck, float cerca) {
  float s2 = fract(v * 29.77), s3 = fract(v * 53.13);
  vec3 m = s2 < 0.3 ? mix(propio, vec3(0.42, 0.41, 0.38), 0.35) : s2 < 0.86 ? vec3(0.36, 0.35, 0.32) : vec3(0.22, 0.115, 0.08) * (1.0 - 0.25 * cerca * step(fract(y / 0.09), 0.16));
  m *= (0.84 + 0.1 * tw) * (0.9 + 0.18 * speck) * (0.72 + 0.4 * vnoise(vec3(a * 0.45, y * 0.35, v * 30.0)));
  float qa = a / 4.3 + s3 * 7.0, pa = y > 3.05 ? 1.0 : 0.0, ya = y - 3.05 * pa, xa = (fract(qa) - 0.5) * 4.3, hay = pa < fl - 0.5 && azarC(floor(qa) * 3.3 + pa * 7.1 + v * 19.0) < 0.35 + 0.45 * pa ? 1.0 : 0.0;
  float va = tramo(-0.5, 0.5, xa, ax) * tramo(1.25, 2.15, ya, ay) * hay, ma = tramo(-0.57, 0.57, xa, ax) * tramo(1.18, 2.22, ya, ay) * hay;
  m = mix(m, vec3(0.45, 0.44, 0.42), clamp(ma - va, 0.0, 1.0));
  m = mix(m, mix(vec3(0.03, 0.04, 0.05), vec3(0.12, 0.15, 0.19), smoothstep(1.2, 2.2, ya)), va); return m;
}
// ap, at: fwidth de y y de tw, calculados afuera: una derivada aquí dentro obliga a Direct3D a dibujar esta fachada en todas las casas.
vec3 fachadaLocal(float a, float y, float L, float tw, float fl, float v, float aw, float ap, float at, float speck, bool visto, vec3 base) {
  L = floor(L * 10.0 + 0.5) * 0.1; // viene interpolado: sin redondear, un largo justo en el límite cambia de vanos en cada píxel
  float ay = ap * 0.8 + 1e-3, ax = aw * 0.8, cerca = 1.0 - smoothstep(0.03, 0.14, aw), s = fract(v * 17.31), s2 = fract(v * 29.77), s3 = fract(v * 53.13);
  float n = max(1.0, floor(L / 7.0 + 0.501)), t = clamp(a / max(L, 1.0) + 0.5, 0.0, 0.9999) * n, it = L > 0.5 ? floor(t) : 0.0, w = max(L, 1.0) / n, h = azarC(it * 5.3 + floor(v * 61.0));
  vec3 propio = visto ? base : colorLocal(s), wc = propio;
  if (L < 0.5) wc = medianera(propio, a, y, tw, fl, v, ax, ay, speck, cerca); else { // una sola salida: con dos, ANGLE avisa de una variable sin valor
  vec3 muro = it > 0.5 && h < 0.6 ? colorLocal(fract(s + it * 0.381966)) : propio; // en un frente largo, varios locales: 6 de cada 10 con su propio color
  wc = muro * (0.9 + 0.1 * tw) * (0.92 + 0.16 * speck) * (cerca > 0.0 ? mix(0.96, 0.86 + 0.2 * vnoise(vec3(a * 0.7, y * 0.9, v * 50.0)), cerca) : 0.96); // pintura gastada, solo de cerca
  float r = azarC(it * 3.7 + v * 47.0), pisoAlto = 3.05;
  if (r < 0.4) wc = mix(wc, dot(muro, vec3(0.33)) > 0.3 ? colorLocal(0.35 + 0.65 * fract(r * 7.3)) * 0.8 : muro * 0.5, 1.0 - smoothstep(0.85 - ay, 0.85 + ay, y)); // zócalo de otro color
  if (r > 0.45) wc = mix(wc, (dot(muro, vec3(0.33)) > 0.3 ? colorLocal(0.35 + 0.65 * fract(r * 5.1)) : colorLocal(fract(r * 3.9) * 0.35)) * 0.92, tramo(2.62, pisoAlto + 0.12, y, ay)); // franja sobre los vanos
  // Vanos del primer piso
  float m = max(1.0, floor(w / 3.1 + 0.501)), q = fract(t) * m, ib = floor(q), bw = w / m, x = (fract(q) - 0.5) * bw, k = azarC(ib * 3.1 + it * 7.7 + v * 78.233), k2 = fract(k * 13.7);
  float hw = bw * 0.5 - 0.28, y0 = -0.6, y1 = 2.5; bool cortina = k < 0.5, vitrina = !cortina && k < 0.73, puerta = !cortina && !vitrina && k < 0.88;
  if (puerta) { hw = 0.48; y1 = 2.15; } else if (!cortina && !vitrina) { hw = min(hw, 0.75); y0 = 1.0; y1 = 2.1; }
  float hueco = tramo(-hw, hw, x, ax) * tramo(y0, y1, y, ay), cerco = tramo(-hw - 0.07, hw + 0.07, x, ax) * tramo(y0 - 0.07, y1 + 0.07, y, ay);
  wc = mix(wc, muro * 0.45, clamp(cerco - hueco, 0.0, 1.0));
  vec3 vidrio = mix(vec3(0.028, 0.036, 0.045), vec3(0.14, 0.18, 0.22), smoothstep(0.4, 2.5, y) * 0.7), c = vidrio;
  if (cortina) { // metálica, bajada: lisa o pintada
    c = k2 < 0.55 ? vec3(0.34, 0.345, 0.34) : k2 < 0.7 ? vec3(0.06, 0.12, 0.24) : k2 < 0.82 ? vec3(0.10, 0.10, 0.105) : muro * 0.7;
    c *= mix(0.9, 0.72 + 0.4 * abs(fract(y / 0.11) - 0.5) * 2.0, cerca) * (0.9 + 0.2 * speck); c *= 1.0 - 0.45 * tramo(2.28, 2.33, y, ay);
    if (k2 * 7.0 - floor(k2 * 7.0) < 0.42 && cerca > 0.0) { // rayados: en las fotos, cerca de cuatro de cada diez
      float b = tramo(0.45, 1.75, y, 0.05) * tramo(-hw + 0.12, hw - 0.12, x, 0.05), px = 0.02 + ax, f = vnoise(vec3(x * 3.3 + k * 40.0, y * 2.6, k * 9.0)), e = vnoise(vec3(x * 6.1 + k * 17.0, y * 4.3 + 5.0, k * 5.0));
      vec3 tinta = fract(k * 31.0) < 0.5 ? vec3(0.03) : colorLocal(0.35 + 0.65 * fract(k * 57.0)); // trazos, no letras
      if (fract(k * 23.0) < 0.5) c = mix(c, mix(vec3(0.5), colorLocal(fract(k * 71.0)), 0.6) * 0.75, smoothstep(0.42, 0.46, f) * b * 0.8 * cerca);
      c = mix(c, tinta, max(1.0 - smoothstep(0.03, 0.03 + px * 3.0, abs(f - 0.44)), 0.8 - 0.8 * smoothstep(0.02, 0.02 + px * 4.0, abs(e - 0.5))) * b * 0.85 * cerca);
    }
  } else if (vitrina) {
    float cu = floor(x / 0.42), fi = floor(y / 0.36), z = azarC(cu + fi * 7.0 + k * 91.0); // mercadería detrás del vidrio
    if (z > 0.5 && y > 0.35 && y < 2.0) c = mix(c, mix(vec3(0.13), colorLocal(fract(z * 9.7)) * 0.3, 0.55), cerca * 0.75 * tramo(0.12, 0.88, fract(x / 0.42), 0.05 + ax) * tramo(0.1, 0.85, fract(y / 0.36), 0.05 + ay));
    float hoja = max(1.0 - smoothstep(0.02, 0.04 + ax, abs(abs(x) - hw * 0.33)), 1.0 - smoothstep(0.02, 0.04 + ay, abs(y - 2.12))); c = mix(c, vec3(0.42, 0.42, 0.41), hoja * cerca);
  } else if (puerta) c = (k2 < 0.5 ? vec3(0.05, 0.05, 0.055) : k2 < 0.75 ? vec3(0.14, 0.075, 0.045) : muro * 0.4) * (0.85 + 0.3 * azarC(floor(x / 0.16)));
  else c = mix(vidrio, vec3(0.03), 0.8 * cerca * max(step(fract(x / 0.13), 0.17), step(abs(y - 1.55), 0.03)));
  wc = mix(wc, c, hueco);
  if (fl > 1.5) { // segundo piso: ventanas corridas
    float m2 = max(1.0, floor(w / 2.9 + 0.501)), q2 = fract(t) * m2, x2 = (fract(q2) - 0.5) * w / m2, h2 = min(0.75, w / m2 * 0.5 - 0.35), u = azarC(floor(q2) * 2.3 + it * 9.1 + v * 33.0);
    float vn = tramo(-h2, h2, x2, ax) * tramo(4.0, 5.2, y, ay), mc = tramo(-h2 - 0.08, h2 + 0.08, x2, ax) * tramo(3.92, 5.28, y, ay);
    vec3 g = mix(mix(vec3(0.03, 0.04, 0.05), vec3(0.15, 0.19, 0.24), smoothstep(4.0, 5.2, y) * 0.8), vec3(0.40, 0.39, 0.34), step(0.6, u) * 0.6); g = mix(g, vec3(0.5), (1.0 - smoothstep(0.02, 0.035 + ax, abs(x2))) * cerca);
    wc = mix(wc, dot(muro, vec3(0.33)) > 0.3 ? muro * 0.6 : vec3(0.55), clamp(mc - vn, 0.0, 1.0)); wc = mix(wc, g, vn);
    wc *= 1.0 - 0.3 * tramo(3.2, 3.3, y, ay);
  }
  wc = mix(wc, muro * 1.12 + 0.02, smoothstep(0.968, 0.974 + at, tw)); wc *= 1.0 - 0.35 * tramo(0.95, 0.965, tw, at + 1e-4); // remate del antetecho
  if (n > 1.5) wc *= 1.0 - 0.4 * (1.0 - smoothstep(0.03, 0.06 + aw, min(fract(t), 1.0 - fract(t)) * w)); // junta entre un local y otro
  wc *= 0.78 + 0.22 * smoothstep(-0.1, 0.45, y); // el pie, sucio
  }
  return wc;
}`;
