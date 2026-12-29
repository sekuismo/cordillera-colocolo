// Galpones y bodegas: lo que el mapa marca como industrial se dibujaba como una casa larguísima. Aquí va su fachada (albañilería
// abajo, plancha acanalada arriba, portón y ventanas altas) y su techo de zinc de poca pendiente. Todo se resuelve en el sombreador
// de las casas (props.js, TYPE 5): mismas mallas, sin triángulos ni llamadas de dibujo nuevas; la planta, el giro y el choque no cambian.
// data/galpones.bin (gzip, ver tools/calles/galpones.py): qué construcciones son, por el suelo o edificio industrial de OpenStreetMap
// y, en las de 1.200 m2 o más, el destino del SII. En 23 fotos sin usar antes, 16 eran galpón. Colores, portones y ventanas son sorteo.
const P = 4096;
export async function cargaGalpones() {
  try {
    const r = await fetch(new URL('../data/galpones.bin', import.meta.url)); if (!r.ok) return null;
    const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), zonas = new Map(); let o = 0;
    const u = () => { let v = 0, s = 1, q; do { q = b[o++]; v += (q & 127) * s; s *= 128; } while (q > 127); return v; };
    for (let n = u(); n > 0; n--) { const i = u(), j = u(), m = u(), k = new Set(); let a = 0; for (let e = 0; e < m; e++) k.add(a += u()); zonas.set(i + '_' + j, k); }
    // Con centro (x, z) tal como viene en la zona, en cuartos de metro.
    return (x, z) => { const i = Math.floor(x / P), j = Math.floor(z / P), d = zonas.get(i + '_' + j); return !!d && d.has(Math.round((x - i * P) * 4) * 65536 + Math.round((z - j * P) * 4)); };
  } catch (e) { console.warn('[galpones]', e); return null; }
}

// Vertex shader: alto del muro y pendiente del techo (la cumbrera sube 1,4 * roofK metros).
export const GALPON_VERT = /* glsl */ `
attribute float iTipo; // 1: galpón
flat varying float vG; // alto del muro sobre el piso (m); 0 si no es galpón
void altoGalpon(float L, float Wd, float v, inout float H, inout float roofK) {
  H = max(H, mix(3.6, 6.4, clamp((L * Wd - 200.0) / 1600.0, 0.0, 1.0)) + (fract(v * 7.31) - 0.5) * 1.1); roofK = min(2.4, Wd * 0.07) / 1.4;
}`;

// Fragment shader. a: metros a lo largo del muro desde su centro; y: metros sobre el piso; H: alto del muro; Lf: largo de esta cara;
// aw, ay: metros por píxel a lo largo y en vertical.
export const GALPON_GLSL = /* glsl */ `
float banda(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
float azarG(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 murosGalpon(float s) { // vistos en fotos: blanco y gris, azul, ocre, rojo, verde
  return s < 0.24 ? vec3(0.56, 0.56, 0.54) : s < 0.46 ? vec3(0.31, 0.32, 0.33) : s < 0.56 ? vec3(0.09, 0.15, 0.27) : s < 0.70 ? vec3(0.45, 0.37, 0.22)
    : s < 0.78 ? vec3(0.30, 0.09, 0.06) : s < 0.84 ? vec3(0.11, 0.22, 0.15) : s < 0.92 ? vec3(0.12, 0.125, 0.13) : vec3(0.50, 0.45, 0.33);
}
vec3 galpon(float a, float y, float H, float v, float Lf, float aw, float ay, float speck, inout vec3 roof, vec4 sat) {
  float ax = aw * 0.8 + 1e-3, cerca = 1.0 - smoothstep(0.04, 0.16, aw), s = fract(v * 17.31), s2 = fract(v * 29.77), s3 = fract(v * 53.13);
  ay += 1e-3;
  vec3 wc;
  vec3 plancha = murosGalpon(s), base = s2 < 0.45 ? vec3(0.42, 0.41, 0.38) : s2 < 0.7 ? plancha * 0.8 : s2 < 0.85 ? vec3(0.27, 0.13, 0.085) : vec3(0.55, 0.53, 0.48);
  gMuro = plancha; // para el hastial
  float zb = s3 < 0.22 ? 0.0 : min(H - 1.2, 2.1 + 0.6 * fract(v * 7.7));
  float onda = 1.0 + cerca * (0.13 * sin(a * 24.0) * (1.0 - smoothstep(0.03, 0.08, aw)) - 0.08 * step(fract(a / 1.1), 0.05));
  wc = y > zb ? plancha * onda * (0.94 + 0.1 * speck) : base * (0.86 + 0.26 * speck) * (1.0 - 0.2 * cerca * step(fract(a / 3.2), 0.06));
  wc *= 1.0 - 0.3 * banda(zb - 0.04, zb + 0.06, y, ay) * step(0.1, zb);
  if (fract(v * 37.1) < 0.3) wc = mix(wc, fract(v * 11.9) < 0.5 ? vec3(0.34, 0.05, 0.035) : vec3(0.05, 0.11, 0.30), smoothstep(H - 0.75 - ay, H - 0.75 + ay, y)); // franja de color bajo el techo
  if (fract(v * 61.7) < 0.45) { // tira de ventanas altas
    float x = fract(a / 3.6 + s) * 3.6, win = banda(0.5, 2.7, x, ax) * banda(H - 1.7, H - 0.95, y, ay);
    wc = mix(wc, mix(vec3(0.10, 0.13, 0.16), vec3(0.42, 0.44, 0.43), step(0.5, fract(v * 5.9))) * (1.0 - 0.5 * cerca * step(fract(x / 0.55), 0.07)), win);
  }
  if (Lf > 6.0) { // uno o dos portones metálicos por cara, y una puerta chica al lado
    float n = max(1.0, floor(Lf / 30.0 + 0.5)), an = Lf / n, t = clamp(a / Lf + 0.5, 0.0, 0.9999) * n, it = floor(t), h = azarG(it * 5.1 + floor(v * 83.0));
    float ancho = min(an - 2.6, 3.4 + 1.6 * h), x = (t - it) * an - an * 0.5 - (fract(h * 7.3) - 0.5) * max(0.0, an - ancho - 2.8), alto = min(H - 0.5, 3.4 + 0.8 * fract(h * 3.1));
    float d = banda(-ancho * 0.5, ancho * 0.5, x, ax) * (1.0 - smoothstep(alto - ay, alto + ay, y)), m = banda(-ancho * 0.5 - 0.12, ancho * 0.5 + 0.12, x, ax) * (1.0 - smoothstep(alto + 0.12 - ay, alto + 0.12 + ay, y));
    float c = fract(h * 11.7); vec3 hoja = c < 0.35 ? vec3(0.10, 0.11, 0.12) : c < 0.55 ? vec3(0.06, 0.11, 0.22) : c < 0.7 ? vec3(0.07, 0.16, 0.10) : c < 0.82 ? vec3(0.22, 0.07, 0.045) : vec3(0.35, 0.36, 0.36);
    hoja *= 1.0 - cerca * (0.25 * step(fract(y / 0.34), 0.1) + 0.45 * (1.0 - smoothstep(0.02, 0.05 + aw, abs(x))));
    wc = mix(wc, wc * 0.55, clamp(m - d, 0.0, 1.0)); wc = mix(wc, hoja, d);
    wc = mix(wc, hoja * 0.7, banda(ancho * 0.5 + 0.45, ancho * 0.5 + 1.35, x, ax) * (1.0 - smoothstep(2.1 - ay, 2.1 + ay, y)));
  }
  wc *= 0.8 + 0.2 * smoothstep(0.0, 0.6, y);
  float r = fract(v * 43.3);
  roof = r < 0.55 ? vec3(0.31, 0.32, 0.33) : r < 0.72 ? vec3(0.45, 0.45, 0.43) : r < 0.88 ? vec3(0.22, 0.14, 0.095) : r < 0.94 ? vec3(0.24, 0.07, 0.05) : vec3(0.08, 0.13, 0.12);
  roof = mix(roof, sat.rgb * 0.62, sat.a * 0.8) * (1.0 + 0.07 * sin(a * 9.0) * (1.0 - smoothstep(0.08, 0.2, aw)));
  roof = mix(roof, vec3(0.55, 0.57, 0.55), banda(0.0, 0.9, mod(a + s * 7.0, 7.0), ax) * 0.55 * step(s2, 0.5)); // planchas traslúcidas
  return wc;
}`;
