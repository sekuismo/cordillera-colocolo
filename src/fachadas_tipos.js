// Siete tipos de edificio alto de Santiago, definidos mirando 115 edificios de 5 pisos o más en fotos libres de Providencia y Ñuñoa.
// Todo se resuelve en el sombreador de city.js: balcones, vanos y pilotis son huecos con fondo calculado, sin geometría ni llamadas nuevas.
//   0 torre clara con columna de balcones · 1 ladrillo con balcones blancos · 2 losas blancas corridas · 3 bloque de los 60 a 80, ventana
//   corrida y planta libre · 4 oficinas · 5 block de vivienda social · 6 gris contemporáneo, balcones corridos de lado. La placa comercial es
//   un pie posible para cualquiera. Donde hay foto manda la foto; el resto es un reparto por comuna, altura y tamaño, no un dato de cada edificio.
import { COMUNAS, PLACAS, VISTAS } from './fachadas_datos.js';

const COLOR = [[0.70, 0.69, 0.65], [0.62, 0.55, 0.42], [0.48, 0.41, 0.32], [0.40, 0.39, 0.37], [0.075, 0.076, 0.08], [0.29, 0.15, 0.09], [0.125, 0.08, 0.065], [0.26, 0.165, 0.13], [0.48, 0.33, 0.28], [0.37, 0.31, 0.21], [0.24, 0.215, 0.19]];
const TONOS = [[0, 0, 1, 1, 2, 10], [5, 5, 6, 6, 7], [0, 0, 0, 1, 1, 2, 9], [0, 1, 2, 3, 3], [0, 3, 2, 4, 8], [1, 1, 2, 8, 0], [4, 10, 10, 3]];
const MODULO = [3.4, 3.6, 4.2, 3.6, 4.4, 3.0, 3.8]; // ancho de cada paño, m
// Peso de cada tipo por tramo de altura: [Providencia, Ñuñoa]
const PESOS = [
  [5, [[2, 14, 30, 26, 8, 14, 6], [2, 16, 16, 18, 4, 36, 8]]],
  [8, [[4, 20, 38, 18, 10, 2, 8], [8, 34, 20, 14, 6, 4, 14]]],
  [12, [[12, 28, 38, 4, 11, 0, 7], [26, 38, 16, 2, 4, 0, 14]]],
  [99, [[30, 24, 22, 0, 15, 0, 9], [50, 24, 6, 0, 3, 0, 17]]],
];
const dentro = (x, z, o) => { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [ax, az] = o[i], [bx, bz] = o[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
const placas = new Set(); for (let i = 0; i < PLACAS.length; i += 2) placas.add(PLACAS[i] + ',' + PLACAS[i + 1]);
const vistas = new Map(); for (let i = 0; i < VISTAS.length; i += 4) vistas.set(VISTAS[i] + ',' + VISTAS[i + 1], [VISTAS[i + 2], VISTAS[i + 3]]);

// Tipo, color, semilla y pie de un edificio, o null si está fuera de las dos comunas.
export function tipoDe(x, z, L, W, pisos) {
  const com = COMUNAS.findIndex((o) => dentro(x, z, o)); if (com < 0) return null;
  let h = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0; const r = () => ((h = (Math.imul(h ^ (h >>> 15), 2246822519) + 3266489917) >>> 0) / 4294967296);
  r(); const v = vistas.get(x + ',' + z), placa = placas.has(x + ',' + z), a = Math.min(L, W), b = Math.max(L, W);
  let t, c; const semilla = Math.floor(r() * 32), u = r(), w = r();
  if (v) [t, c] = v;
  else {
    const p = PESOS.find((e) => pisos <= e[0])[1][com].slice();
    if (a > 26 && pisos < 13) { p[4] += 45; p[5] = 0; } // planta ancha y baja: oficinas o institución
    if (pisos === 5 && a < 14 && b > 24) p[5] *= 2.5; else if (a > 16) p[5] = 0; // el block social es angosto y largo
    if (placa) { p[4] += 12; p[5] *= 0.3; }
    let s = u * p.reduce((m, e) => m + e, 0); t = 0; while (t < 6 && s >= p[t]) s -= p[t++];
    c = TONOS[t][Math.floor(w * TONOS[t].length)];
  }
  return { t, c, color: COLOR[c], semilla, placa };
}

// Muros, techo y sala de máquinas. (x, y, z) es el centro de la base relativo al ancla; giro como en Builder.box. Devuelve la caja de la azotea.
export function levanta(B, x, y, z, L, W, pisos, giro, T) {
  const co = Math.cos(giro), si = Math.sin(giro), H = pisos * 3.1 + 1.5, q = (u, v, h) => [x + u * co + v * si, y + h, z - u * si + v * co];
  const E = [[L / 2, W / 2], [L / 2, -W / 2], [-L / 2, -W / 2], [-L / 2, W / 2]], corto = Math.min(L, W) / Math.max(L, W) < 0.75, claro = T.c === 4 || T.c === 6 ? [0.15, 0.15, 0.15] : [0.23, 0.22, 0.21];
  for (let i = 0; i < 4; i++) {
    const a = E[i], b = E[(i + 1) % 4], largo = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.max(1, Math.round(largo / MODULO[T.t]), Math.ceil(largo / 6.3));
    const testero = corto && largo < Math.max(L, W) - 0.01 ? 1 : 0, ex = q(...a, 0), ey = q(...b, 0), nx = (a[0] + b[0]) / 2 / largo, nz = (a[1] + b[1]) / 2 / largo, m = Math.hypot(nx, nz) || 1;
    // Todo en un número: tipo, testero, placa, semilla, ancho del paño (5 cm) y pisos
    const cod = T.t + 8 * testero + 16 * (T.placa ? 1 : 0) + 32 * T.semilla + 1024 * Math.min(127, Math.round(largo / n * 20)) + 131072 * Math.min(63, pisos);
    B.quad(ex, ey, q(...b, H), q(...a, H), [(nx * co + nz * si) / m, 0, (nz * co - nx * si) / m], T.color, cod, 0, n, 0, H);
  }
  B.quad(q(...E[3], H), q(...E[0], H), q(...E[1], H), q(...E[2], H), [0, 1, 0], claro, 2, 0, 0, 0, 0);
  if (Math.min(L, W) < 8) return null;
  // Caja de escala, ascensor y estanque: corrida del centro, dentro de la planta
  const l = Math.min(L * 0.36, 11), w = Math.min(W * 0.45, 7), d = (T.semilla % 5 - 2) * 0.09 * L, h = pisos > 8 ? 4.4 : 2.8, p = q(d, 0, 0);
  B.box(p[0], y + H, p[2], l, w, h, giro, T.color.map((e) => e * 0.85), 2, claro);
  return { x: p[0], z: p[2], l, w, y: y + H + h };
}

export const TIPOS_GLSL = /* glsl */ `
float franja(float a, float b, float v, float w) { return smoothstep(a - w, a + w, v) - smoothstep(b - w, b + w, v); }
// Entra: metros sobre el muro, dirección de la vista y sol en ejes del muro (a lo largo, arriba, hacia afuera). Cambia color, normal, sol y luces.
void fachadaTipo(vec2 uv, float cod, vec3 V, vec3 Nm, inout vec3 col, inout vec3 N, inout float sol, inout float lit) {
  float c = floor(cod + 0.5), tipo = mod(c, 8.0); c = floor(c / 8.0);
  float testero = mod(c, 2.0); c = floor(c / 2.0);
  float placa = mod(c, 2.0); c = floor(c / 2.0);
  float sem = mod(c, 32.0); c = floor(c / 32.0);
  float bw = mod(c, 128.0) * 0.05, pisos = floor(c / 128.0);
  float v = uv.y - 1.5, k = floor(v / 3.1), y = v - k * 3.1, i = floor(uv.x), x = (uv.x - i) * bw;
  float wx = max(fwidth(uv.x) * bw, 0.004), wy = max(fwidth(uv.y), 0.004), w = max(wx, wy);
  float lejos = smoothstep(0.35, 1.1, max(wy / 1.6, wx / bw * 1.6));
  float s1 = fract(sem * 0.618), s2 = fract(sem * 0.381 + 0.2), h = hash(vec2(i + sem * 7.0, k + 3.0)), hc = hash(vec2(i, sem));
  vec3 T = vec3(Nm.z, 0.0, -Nm.x), d = vec3(dot(V, T), V.y, -dot(V, Nm)), sT = vec3(dot(uSunDir, T), uSunDir.y, dot(uSunDir, Nm));
  vec3 muro = col, claro = vec3(0.66, 0.65, 0.61), acento = s1 < 0.4 ? vec3(0.29, 0.15, 0.10) : s1 < 0.7 ? vec3(0.24, 0.22, 0.20) : col * 0.72;
  // Vano (o), hueco (caja b), fondo D, baranda (alto y tipo: 0 muro, 1 vidrio, 2 fierro) y cuánto del fondo es ventana
  vec4 o = vec4(0.0), b; float D = 0.14, bar = 0.0, bt = 0.0, vid = 1.0, cierra = 0.0; bool caja = false;
  if (k < 0.0) { muro *= 0.6; }
  else if (k < 0.5) {
    if (placa > 0.5) { // vitrinas con su franja lisa encima, sin letrero
      o = vec4(0.14, 0.3, bw - 0.14, 2.45); D = 0.35;
      float g = hash(vec2(floor(i / 2.0), sem + 5.0));
      muro = y > 2.45 ? (g < 0.35 ? vec3(0.09) : g < 0.6 ? claro : g < 0.75 ? vec3(0.28, 0.07, 0.05) : g < 0.87 ? vec3(0.06, 0.10, 0.20) : col) : vec3(0.16, 0.155, 0.15);
    } else if (tipo == 3.0 || (tipo == 2.0 && s2 < 0.6) || (tipo == 6.0 && s2 < 0.4)) { // planta libre sobre pilares
      if (testero < 0.5 || s1 < 0.5) { o = vec4(0.22, 0.0, bw - 0.22, 2.7); D = 3.6; vid = 0.35; caja = true; }
    } else { muro = mix(muro, vec3(0.20, 0.19, 0.18), step(0.5, s2)); if (h < 0.7 && testero < 0.5) o = vec4(0.5, tipo == 5.0 ? 0.95 : 0.35, bw - 0.5, 2.35); }
  } else if (tipo == 0.0) {
    float m = mod(i + sem, 4.0);
    if (m < 0.5) { o = vec4(0.12, 0.0, bw - 0.12, 2.8); D = 1.5; bar = 1.0; bt = s2 < 0.45 ? 0.0 : 1.0; caja = true; }
    else if (m < 2.5) { o = vec4(0.16, 0.8, bw - 0.16, 2.45); if (x > 0.16 && x < bw - 0.16) muro *= 0.84; } // antepecho algo más oscuro entre pilastras
    else { o = vec4(bw * 0.5 - 0.45, 1.1, bw * 0.5 + 0.45, 2.3); muro = mix(muro, acento, step(0.3, s2)); }
    muro = mix(muro, claro, m < 0.5 ? 0.5 : 0.0);
  } else if (tipo == 1.0) {
    float fila = v / 0.085, ang = (uv.x * bw) / 0.27 + 0.5 * mod(floor(fila), 2.0), cerca = 1.0 - smoothstep(0.012, 0.04, w);
    muro *= 0.9 + 0.2 * hash(vec2(floor(i / 3.0), k)) * 0.5 + cerca * (0.16 * hash(vec2(floor(ang), floor(fila))) - 0.08);
    muro = mix(muro, vec3(0.36, 0.33, 0.29), 0.45 * cerca * max(step(fract(fila), 0.14), step(fract(ang), 0.045)));
    float m = mod(i + floor(sem / 2.0), 3.0);
    if (testero > 0.5) { if (i == 1.0) o = vec4(bw * 0.5 - 0.5, 1.1, bw * 0.5 + 0.5, 2.3); else if (i == 0.0 && s1 < 0.6) { o = vec4(0.0, 0.0, bw - 0.3, 2.85); D = 1.4; bar = 1.0; caja = true; } }
    else if (m < 1.5) { o = vec4(m < 0.5 ? 0.25 : 0.0, 0.0, m < 0.5 ? bw : bw - 0.25, 2.85); D = 1.45; bar = 0.95; bt = s2 < 0.7 ? 0.0 : 2.0; caja = true; cierra = step(h, 0.18); if (y > 2.85) muro = claro; }
    else o = vec4(0.8, 0.95, bw - 0.8, 2.35);
  } else if (tipo == 2.0) {
    if (testero > 0.5 && s1 < 0.55) { if (mod(i, 2.0) == 1.0) o = vec4(bw * 0.5 - 0.35, 1.0, bw * 0.5 + 0.35, 2.3); }
    else {
      float m = mod(i + sem, 3.0), g = hash(vec2(floor((i + sem) / 3.0), sem));
      o = vec4(m < 0.5 ? 0.18 : 0.0, 0.0, m > 1.5 ? bw - 0.18 : bw, 2.78); D = 1.5; bar = s2 < 0.75 ? 1.0 : 0.95; bt = s2 < 0.75 ? 0.0 : 1.0; caja = true; cierra = step(h, 0.3);
      if (y > 2.78) muro = mix(muro, claro, 0.5);
    }
  } else if (tipo == 3.0) {
    if (testero < 0.5) { o = vec4(0.12, 0.95, bw - 0.12, 2.5); if (y < 0.95 && x > 0.12 && x < bw - 0.12) muro = s1 < 0.3 ? vec3(0.46, 0.38, 0.20) : s1 < 0.55 ? vec3(0.22, 0.27, 0.30) : muro * 0.8; }
    else if (i == 0.0 && s2 < 0.5) o = vec4(bw * 0.5 - 0.4, 1.0, bw * 0.5 + 0.4, 2.2);
  } else if (tipo == 4.0) {
    if (s1 < 0.4) o = vec4(0.28, 0.45, bw - 0.28, 2.85);
    else if (s1 < 0.7) { float lado = step(0.5, hash(vec2(i, k + sem))); o = vec4(lado * bw * 0.5 + 0.06, 0.12, bw * (0.5 + lado * 0.5) - 0.06, 3.0); }
    else o = vec4(0.0, 0.9, bw, 2.45);
    D = 0.2;
  } else if (tipo == 5.0) {
    float m = mod(i + sem, 4.0);
    if (testero > 0.5) { muro = mix(muro, acento, s2 < 0.5 ? 0.6 : 0.0); }
    else if (m < 0.5) { o = vec4(0.35, 0.95, bw - 0.35, 3.1); D = 1.8; vid = 0.0; caja = true; }
    else if (m < 1.5) o = vec4(bw * 0.5 - 0.3, 1.3, bw * 0.5 + 0.3, 2.1);
    else o = vec4(0.7, 0.95, bw - 0.7, 2.2);
  } else {
    float m = mod(i + step(0.5, hash(vec2(k, sem))) + sem, 3.0);
    if (testero > 0.5 && s1 < 0.5) { if (i == 1.0) o = vec4(bw * 0.5 - 0.35, 0.4, bw * 0.5 + 0.35, 2.5); }
    else if (m < 1.5) { o = vec4(0.1, 0.0, bw - 0.1, 2.75); D = 1.5; bar = 1.0; bt = 1.0; caja = true; if (y > 2.75) muro = mix(muro, claro, 0.7); }
    else { o = vec4(0.5, 0.25, bw - 0.5, 2.5); if (s2 < 0.2 && h < 0.12) muro = vec3(0.42, 0.36, 0.08); }
  }
  if (v > pisos * 3.1 - 0.28) { o = vec4(0.0); muro = tipo == 4.0 ? muro : mix(muro, claro, 0.6); } // remate
  float area = max(0.0, o.z - o.x) * max(0.0, o.w - max(o.y, bt < 0.5 ? bar : 0.0)) / (bw * 3.1);
  muro *= 0.96 + 0.08 * hash(vec2(floor(i / 5.0), k + 7.0)); muro *= 1.0 - 0.10 * smoothstep(0.35, 0.0, abs(fract(uv.x * bw / 2.3 + 0.37 * k) - 0.5)) * hash(vec2(floor(uv.x * bw / 2.3), sem)) * step(0.0, v); // chorreaduras
  if (area < 0.001) { col = muro; return; }
  vec3 refl = skyColor(reflect(V, Nm)); refl = mix(vec3(dot(refl, vec3(0.3, 0.5, 0.2))), refl, tipo == 4.0 ? 0.7 : 0.35); // enfrente hay árboles y edificios, no solo cielo
  float fres = 0.12 + 0.88 * pow(1.0 - max(d.z, 0.0), 4.0);
  vec3 vidrio = refl * (tipo == 4.0 ? 0.42 + 0.4 * fres : 0.10 + 0.5 * fres);
  vec3 medio = mix(muro, (caja ? muro * 0.22 : vec3(0.05)) + vidrio * 0.6, area);
  float enc = step(0.62, h);
  if (lejos > 0.99) { col = medio; lit = enc * area * 0.8; return; }
  if (cierra > 0.5) D = 0.1; // terraza cerrada con ventanal
  // Rayo dentro del hueco: fondo, costados, cielo o piso; y si el sol llega hasta ahí
  b = vec4(o.x, max(o.y, caja ? 0.12 : o.y), o.z, o.w);
  if (caja && o.x == 0.0) b.x = -bw; if (caja && o.z == bw) b.z = 2.0 * bw;
  vec3 dd = vec3(abs(d.x) < 1e-4 ? 1e-4 : d.x, abs(d.y) < 1e-4 ? 1e-4 : d.y, max(d.z, 1e-3));
  float tz = D / dd.z, tx = ((dd.x > 0.0 ? b.z : b.x) - x) / dd.x, ty = ((dd.y > 0.0 ? b.w : b.y) - y) / dd.y, t = min(tz, min(tx, ty));
  vec3 q = vec3(x, y, 0.0) + dd * t, Nq = Nm, in_ = muro; float luz = 0.0, ao = mix(1.0, 0.55, clamp(q.z / 1.4, 0.0, 1.0));
  if (t == tz) {
    float mx = fract(q.x / (bw * 0.5)) * bw * 0.5, alto = caja && cierra < 0.5 ? 2.25 : o.w, an = bw * 0.5;
    float pieza = floor(q.x / (caja ? bw : an)), hp = hash(vec2(i + pieza + sem, k * 3.0 + 1.0));
    float marco = 1.0 - franja(0.05, an - 0.05, mx, wx) * step(q.y, alto - 0.06) * step(b.y + 0.05, q.y);
    float ven = vid >= 1.0 ? 1.0 : step(hash(vec2(pieza, sem)), vid); ven *= step(q.y, alto) * (caja && cierra < 0.5 ? step(0.16, fract(q.x / bw)) : 1.0);
    float cort = step(0.5, hp) * step(0.2 + 0.3 * h, fract(q.x / an + hp)) * (tipo == 4.0 || k < 0.5 ? 0.25 : 1.0);
    vec3 dentroV = mix(vec3(0.035, 0.037, 0.04), vec3(0.34, 0.32, 0.29), cort);
    in_ = mix(muro * 0.9, mix(dentroV + vidrio, tipo == 0.0 || tipo == 2.0 || tipo == 4.0 ? vec3(0.30) : vec3(0.10, 0.09, 0.085), marco * 0.85), ven);
    luz = ven * (1.0 - marco) * enc;
  } else if (t == tx) { Nq = T * -sign(dd.x); in_ = muro * 0.95; }
  else { Nq = vec3(0.0, -sign(dd.y), 0.0); in_ = dd.y > 0.0 ? claro * 0.85 : vec3(0.26, 0.24, 0.22); }
  float s = 0.0;
  if (sT.z > 0.01) { vec2 e = q.xy + sT.xy * (q.z / sT.z); s = franja(b.x, b.z, e.x, 0.04) * franja(bt < 0.5 ? max(o.y, bar) : o.y, o.w, e.y, 0.04); if (bt > 1.5 && e.y < bar) s *= 0.6; }
  float m = franja(o.x, o.z, x, wx * 0.7) * franja(o.y, o.w, y, wy * 0.7), barra = bar > 0.0 && cierra < 0.5 ? 1.0 - smoothstep(bar - wy, bar + wy, y) : 0.0;
  if (o.x == 0.0 || o.z == bw) m = franja(o.x > 0.0 ? o.x : -1.0, o.z < bw ? o.z : bw + 1.0, x, wx * 0.7) * franja(o.y, o.w, y, wy * 0.7);
  if (cierra > 0.5 && y < bar && bt < 0.5) m = 0.0;
  vec3 frente = tipo == 1.0 || tipo == 2.0 ? mix(muro, claro, tipo == 1.0 ? 0.9 : 0.35) : muro;
  float tapa = m * barra;
  if (bt > 0.5 && bt < 1.5) { in_ = mix(in_, vidrio + vec3(0.05, 0.065, 0.06), tapa * 0.45); in_ = mix(in_, vec3(0.32), tapa * step(bar - 0.05, y)); tapa = 0.0; }
  else if (bt > 1.5) { float rej = max(step(fract(x / 0.12), 0.18), step(bar - 0.06, y)); tapa *= mix(rej, 0.25, smoothstep(0.02, 0.08, wx)); frente = vec3(0.05); }
  float hueco = m * (1.0 - tapa);
  vec3 cerca = mix(mix(muro, frente, tapa), in_ * mix(1.0, ao, step(0.3, D)), hueco);
  col = mix(cerca, medio, lejos); sol = mix(1.0, s, hueco * (1.0 - lejos)); lit = mix(luz * hueco, enc * area * 0.8, lejos);
  N = normalize(mix(Nm, Nq, step(0.5, hueco) * (1.0 - lejos)));
}`;
