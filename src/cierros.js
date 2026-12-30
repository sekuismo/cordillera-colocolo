// Cierros de antejardín: rejas, muros y tablas en el borde de la propiedad, continuos de casa a casa a lo largo de cada
// cuadra. Las casas se anotan por tramo y lado de calle (anotar) y, cuando están todas las de la zona, cada lado se
// divide en módulos de 2,6 m (cuadra): el frente de cada casa lleva su portón y una puerta de calle entreabierta, el
// hueco hasta la casa vecina se cierra, y no hay cierro donde la fachada ya está en la línea, donde un edificio la tapa
// ni donde pasa otra calle. Lo que choca (choque, barre) son los mismos paños que se dibujan.
import { tonoCierro } from './cierros_color.js';
import { cierroVisto } from './cierros_vistos.js';
import { SECTOR } from './casas_fichas.js';
import { menosDe } from './dist.js';

export const MODULO = 2.6, RETIRO = 2.6; // m: módulo entre pilares; de la calzada a la línea de propiedad, pasada la berma (carve.js). Con veredas, mover() la lleva al fondo
const UNE = 14, PUNTA = 1.6, LIBRE = 0.7, FONDO = 15, LEJOS = 26, ANTEJARDIN = 2.7; // m: hueco entre casas que se cierra; vuelta en la punta; antejardín mínimo y máximo; máximo si el cierro se vio en foto
// Dibujo de cada paño (props.js, TYPE 8): va en la parte entera de la semilla.
const REJA = 0, MURO = 1, TABLA = 2, PORTON_REJA = 3, PORTON_PLANCHA = 4, PORTON_TABLA = 5, MURO_REJA = 6, ALAMBRE = 7, SETO = 8, PIRCA = 9;
const ESTILO = { reja: REJA, pandereta: MURO, muro: MURO, muro_reja: MURO_REJA, madera: TABLA, alambre: ALAMBRE, seto: SETO, pirca: PIRCA }; // relevados a mano (pueblos.js), vistos en foto y zonas rurales
const azar = (a, b, k) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Lo observado en fotos libres de 20 cuadras (investigacion/fuentes_visuales/observado.csv, 135 cierros a la vista), por comuna:
// [x, z, radio en m, rejas, muros bajos con reja, muros]. El resto usa el total. Tablas no se vio ninguna en esas cuadras,
// pero sí en otras de La Florida: quedan en 4 %. El radio aproxima la comuna.
const VISTO = [
  [17150, 40600, 1100, 9, 9, 8],    // Pedro de Valdivia Norte, al pie del San Cristóbal
  [17500, 42600, 2300, 19, 5, 10],  // Providencia
  [19000, 45300, 3200, 25, 4, 5],   // Ñuñoa
  [20500, 61500, 5500, 11, 0, 9],   // Puente Alto
];
const TODO = [0, 0, 0, 55, 11, 26], TABLAS = 0.04; // el resto, con lo leído en 126 frentes de casas al azar de toda la región (28-12-2026)
// La mayoría de las rejas no deja ver: llevan plancha, lamas o malla detrás de los barrotes. Solo donde el cierro no se vio en foto.
const TAPADA = 0.7, TAPADA_BAJO = 0.3, TABLAS_TODO = 0.13, SETOS = 0.07;
export const alto = (v) => (v >= 9.5 ? 1.65 : v >= 9 ? 1.05 : Math.floor(v) === 7 ? 1.12 : v >= 1 && v < 2 ? 2.15 : 1.95) + 0.1 * ((v % 1) * 3.7 % 1); // m, igual que en el dibujo; 7 es cerco de alambre bajo y 9, pirca, baja o alta (borde.js)
// El sector de la historia, con lo leído en 152 cierros de sus calles (30-12-2026): portones y tablas en un tercio, rejas, muros bajos con reja y
// muros. TONOS_S: color de rejas y de tablas en la misma proporción (hasta, tono): negro, gris, blanco y café; y café rojizo, negro y café.
const HISTORIA = [0, 0, 0, 37, 38, 20], TABLAS_S = 0.336, SETOS_S = 0.04, TAPADA_S = 0.35, enSector = (x, z) => x > SECTOR[0] && z > SECTOR[1] && x < SECTOR[2] && z < SECTOR[3];
const TONOS_S = { fierro: [[0.55, 0.35], [0.68, 0.77], [0.91, 0.93], [1, 0.97]], tabla: [[0.4, 1.04], [0.7, 1.03], [1, 0.25]] };
function mezcla(x, z, u) {
  const aqui = enSector(x, z), m = aqui ? HISTORIA : VISTO.find((q) => Math.hypot(x - q[0], z - q[1]) < q[2]) || TODO, t = aqui ? TABLAS_S : m === TODO ? TABLAS_TODO : TABLAS, s = aqui ? SETOS_S : m === TODO ? SETOS : 0;
  if (u < t) return TABLA; if (u < t + s) return SETO;
  const k = (u - t - s) / (1 - t - s) * (m[3] + m[4] + m[5]);
  return k < m[3] ? REJA : k < m[3] + m[4] ? MURO_REJA : MURO;
}

// Anota una casa en cada calle a la que da. tapa: edificio que no lleva cierro, pero que tampoco se cruza con uno. Si ninguna le
// queda a FONDO y su cierro se vio en foto, va solo frente a ella en la calle más cercana, hasta LEJOS y saltando lo que tapa otro
// edificio. todas: las casas de la zona, de a siete números, como las junta props.js.
// ox, oz: centro original de la huella, con el que se sortea y se busca su cierro (la casa puede haberse corrido, ver corre.js).
export function anotar(lotes, calles, x, z, rot, L, W, cierre, tapa, todas, ox = x, oz = z) {
  if (anota(lotes, calles, x, z, rot, L, W, cierre, tapa, FONDO, ox, oz) || !todas || cierre === 'ninguno' || (enSector(x, z) ? tapa : !cierre || cierroVisto(ox, oz) !== cierre)) return; // en el sector de la historia, toda casa: sus bermas pasan de 15 m
  const solo = new Map(); if (!anota(solo, calles, x, z, rot, L, W, cierre, tapa, LEJOS, ox, oz)) return;
  let m = null; for (const g of solo.values()) if (!m || g.casas[0].hueco < m.casas[0].hueco) m = g;
  for (const [k, g] of solo) {
    const { t, lado } = g, h = g.casas[0]; if (h.hueco > m.casas[0].hueco + 2 || Math.abs(t.tx * m.t.tx + t.tz * m.t.tz) < 0.9) continue; // la misma calle puede venir en varios tramos
    h.sombra = [];
    for (let n = 0; n < todas.length; n += 7) {
      const ox = todas[n] - t.x0, oz = todas[n + 1] - t.z0, u = ox * t.tx + oz * t.tz, v = lado * (-ox * t.tz + oz * t.tx) - t.hw - RETIRO; if (v < -8 || v > h.hueco + 8 || u < h.a - 40 || u > h.b + 40 || (todas[n] === x && todas[n + 1] === z)) continue;
      const c = Math.cos(todas[n + 2]), s = Math.sin(todas[n + 2]), l = Math.abs(t.tx * c - t.tz * s) * todas[n + 3] / 2 + Math.abs(t.tx * s + t.tz * c) * todas[n + 4] / 2, f = Math.abs(t.tz * c + t.tx * s) * todas[n + 3] / 2 + Math.abs(t.tx * c - t.tz * s) * todas[n + 4] / 2;
      if (v - f < h.hueco - 0.5) h.sombra.push(u - l - 1, u + l + 1);
    }
    const q = lotes.get(k); if (q) q.casas.push(h); else lotes.set(k, g);
  }
}
function anota(lotes, calles, x, z, rot, L, W, cierre, tapa, FONDO, cx, cz) {
  let van = 0;
  const c = Math.cos(rot), s = Math.sin(rot), radio = Math.hypot(L, W) / 2, alcance = Math.min(60, radio + FONDO + 9);
  for (const t of calles.tramos(x, z, alcance)) {
    const ox = x - t.x0, oz = z - t.z0, u = ox * t.tx + oz * t.tz, v = -ox * t.tz + oz * t.tx, lado = v < 0 ? -1 : 1;
    const largo = Math.abs(t.tx * c - t.tz * s) * L / 2 + Math.abs(t.tx * s + t.tz * c) * W / 2, fondo = Math.abs(t.tz * c + t.tx * s) * L / 2 + Math.abs(t.tx * c - t.tz * s) * W / 2;
    const a = Math.max(0, u - largo), b = Math.min(t.len, u + largo), hueco = Math.abs(v) - fondo - t.hw - RETIRO;
    if (b - a < 1 || hueco > FONDO || hueco < -2 * fondo) continue;
    // Entre la línea y la casa no puede haber otra calle (el bandejón de una avenida no es un antejardín).
    const m = (a + b) / 2; let otra = false;
    for (let h = 0.4; h < hueco && !otra; h += 2) { const d = lado * (t.hw + RETIRO + h); otra = calles.pisa(t.x0 + t.tx * m - t.tz * d, t.z0 + t.tz * m + t.tx * d); }
    if (otra) continue;
    const k = t.k + (lado < 0 ? 0 : 1); let g = lotes.get(k);
    if (!g) lotes.set(k, (g = { t, lado, casas: [] }));
    van++; g.casas.push({ a, b, hueco, cierre, tapa: tapa || cierre === 'ninguno', x: Math.round(cx * 4), z: Math.round(cz * 4) });
  }
  return van;
}

// Arma un lado de un tramo: pon(x, z, giro, largo, semilla) por cada paño. calles: StreetIndex. Devuelve dónde quedaron los
// portones, en metros a lo largo del tramo.
export function cuadra({ t, lado, casas }, calles, pon) {
  casas.sort((p, q) => p.a - q.a); let mirado = false; const pone = pon; pon = (...a) => pone(...a, mirado); // mirado: el cierro de esa casa se vio en foto
  const n = Math.max(1, Math.round(t.len / MODULO)), M = t.len / n, d = lado * (t.hw + RETIRO), giro = Math.atan2(-t.tz, t.tx);
  const X0 = (u, w = 0) => t.x0 + t.tx * u - t.tz * (d + lado * w), Z0 = (u, w = 0) => t.z0 + t.tz * u + t.tx * (d + lado * w);
  const cruces = calles.cruces(t, d, 1.0), corta = (x, z) => { // ¿cae sobre otra calle? Sin closures por cruce: se pregunta tres veces por módulo
    for (let k = 0; k < cruces.length; k++) {
      const q = cruces[k], px = x - q.x0, pz = z - q.z0, e = Math.max(0, Math.min(q.len, px * q.tx + pz * q.tz)), dx = px - q.tx * e, dz = pz - q.tz * e, r = q.hw + 1.0;
      if (dx * dx + dz * dz <= r * r * 1.000001 && menosDe(dx, dz, r)) return true;
    }
    return false;
  };
  const dueno = new Array(n).fill(null), portones = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * M; let antes = null, luego = null, tapado = false, mejor = null;
    for (const h of casas) {
      if (h.sombra) { if (h.a <= u && h.b >= u && !mejor && !h.sombra.some((s, k) => k % 2 === 0 && s < u && h.sombra[k + 1] > u)) mejor = h; continue; } // lejos: solo su frente, sin cerrar huecos
      const libre = h.cierre && !h.tapa ? 0.5 : LIBRE;
      if (h.a - M * 0.5 < u && h.b + M * 0.5 > u && (h.tapa || h.hueco < libre)) { if (h.a < u + M * 0.3 && h.b > u - M * 0.3) { tapado = true; break; } }
      if (h.a <= u && h.b >= u) { if (!mejor || h.hueco < mejor.hueco) mejor = h; }
      else if (h.b < u) { if (!antes || h.b > antes.b) antes = h; }
      else if (!luego || h.a < luego.a) luego = h;
    }
    if (tapado || (cruces.length && (corta(X0(u), Z0(u)) || corta(X0(i * M), Z0(i * M)) || corta(X0((i + 1) * M), Z0((i + 1) * M))))) continue;
    if (!mejor) {
      const p = antes ? u - antes.b : Infinity, q = luego ? luego.a - u : Infinity;
      if (p + q > UNE && Math.min(p, q) > PUNTA) continue;
      mejor = p < q ? antes : luego;
      if (mejor.cierre === 'ninguno') continue; // junto a un local o a una casa vista sin cierro, su mitad del hueco queda abierta
    }
    dueno[i] = mejor;
  }
  // En el sector de la historia la reja va en la línea de la propiedad, a un antejardín de la casa: lo que sobra hasta la calzada es berma.
  // Entre vecinos que casi calzan, la misma línea.
  let antesW = 0; const atras = (h) => { if (!enSector(t.x0, t.z0) || h.tapa) return 0; const w = Math.max(0, h.hueco - ANTEJARDIN); return (antesW = Math.abs(w - antesW) < 1.4 && antesW < h.hueco - 0.9 ? antesW : w); };
  const deCuadra = azar(Math.round(t.x0 / 90), Math.round(t.z0 / 90), 41); // en una misma población los cierros se parecen
  for (let i = 0; i < n;) {
    const h = dueno[i]; if (!h) { i++; continue; } mirado = !!cierroVisto(h.x / 4, h.z / 4); const w = (h.w = atras(h)), X = (u) => X0(u, w), Z = (u) => Z0(u, w);
    let j = i; while (j < n && dueno[j] === h) j++;
    if (enSector(t.x0, t.z0) && j - i === 1 && !dueno[i - 1] && !dueno[j]) { i = j; continue; } // un paño suelto en una esquina no cierra nada
    const r = (k) => azar(h.x, h.z, k), e = r(42) < 0.55 ? deCuadra : r(43), m = j - i, aqui = enSector(t.x0, t.z0);
    const estilo = ESTILO[h.cierre] ?? (h.tapa ? MURO : mezcla(t.x0, t.z0, e));
    let visto = h.cierre && h.cierre !== 'seto' && tonoCierro(h.x / 4, h.z / 4);
    if (aqui && !visto && estilo !== MURO && estilo !== SETO) { const u = r(51); visto = TONOS_S[estilo === TABLA ? 'tabla' : 'fierro'].find((q) => u < q[0])[1]; }
    let v = h.cierre === 'pirca' ? 0.5 + r(44) * 0.49 : visto > 1 ? 0.998 + (visto * 100 - 100.5) * 0.0005 : visto ? (Math.floor(r(44) * 7) + visto) / 7.31 : r(44) * 0.998; // props.js saca el color de fract(v * 7.31)
    if ((estilo === REJA || estilo === MURO_REJA) && v < 0.998) { // la segunda mitad de cada 1/500 de la semilla dice que va tapada (props.js y sombras.js)
      const tapada = !h.cierre && (r(47) < 0.55 ? azar(Math.round(t.x0 / 90), Math.round(t.z0 / 90), 48) : r(49)) < (aqui ? TAPADA_S : estilo === REJA ? TAPADA : TAPADA_BAJO);
      v = (Math.min(498, Math.round(v * 500 - 0.25)) + (tapada ? 0.75 : 0.25)) / 500;
    }
    // El portón va hacia un costado del frente, con la puerta de calle al lado; una casa tapada o un paño suelto no llevan.
    const conPorton = m >= 3 && !h.tapa, porton = conPorton ? i + (r(45) < 0.5 ? 0 : m - 1) : -1, puerta = conPorton ? (porton === i ? i + 1 : j - 2) : -1;
    const p = r(46), dePorton = estilo === REJA || estilo === MURO_REJA || estilo === SETO ? (p < 0.7 ? PORTON_REJA : PORTON_PLANCHA) : estilo === MURO ? (p < 0.6 ? PORTON_PLANCHA : PORTON_TABLA) : PORTON_TABLA;
    for (let k = i; k < j;) {
      if (k === porton) { portones.push((k + 0.5) * M); pon(X((k + 0.5) * M), Z((k + 0.5) * M), giro, M, dePorton + v); k++; continue; }
      if (k === puerta && h.hueco > 1.3) { // un vano de 1 m: la hoja queda abierta hacia adentro y se puede pasar
        const u0 = k * M, w = M - 1.05, al = porton === i ? 0 : 1.05, eje = u0 + (porton === i ? M - 0.04 : 0.04), abre = giro + lado * (porton === i ? 1.75 : 1.39);
        pon(X(u0 + al + w / 2), Z(u0 + al + w / 2), giro, w, estilo + v);
        const ux = Math.cos(abre), uz = -Math.sin(abre), hacia = (ux * -t.tz + uz * t.tx) * lado > 0 ? 1 : -1;
        pon(X(eje) + ux * hacia * 0.5, Z(eje) + uz * hacia * 0.5, abre, 0.98, (estilo === REJA || estilo === MURO_REJA ? PORTON_REJA : PORTON_TABLA) + v);
        k++; continue;
      }
      let q = k + 1; if (q < j && q !== porton && q !== puerta) q++;
      pon(X((k + q) / 2 * M), Z((k + q) / 2 * M), giro, (q - k) * M, estilo + v); k = q;
    }
    i = j;
  }
  return portones;
}

// Plantas de cada frente, contadas en ~85 frentes de casa vistos en foto: arbustos detrás del cierro y plantas en la franja de
// la vereda. La cantidad es medida; en qué casa va cada una, sorteo fijo. planta(x, z, haciaAdentro, alto, clase + semilla):
// clase 4 parte en la línea del cierro y 5 a 70 cm de la calzada; props.js las acomoda cuando hay vereda.
const JARDIN = 0.34, EN_FRANJA = 0.17;
export function jardin({ t, lado, casas }, portones, planta) {
  const nx = -t.tz * lado, nz = t.tx * lado, giro = Math.atan2(nz, nx), pone = (u, d, alto, v) => planta(t.x0 + t.tx * u + nx * d, t.z0 + t.tz * u + nz * d, giro, alto, v);
  for (const h of casas) {
    if (h.sombra || cierroVisto(h.x / 4, h.z / 4)) continue; // lo visto en foto queda como está
    const r = (k) => azar(h.x, h.z, k), a = Math.max(0.6, h.a), b = Math.min(t.len - 0.6, h.b); if (b - a < 1.5) continue;
    for (let clase = 4, k0 = 61; clase <= 5; clase++, k0 += 10) { // 4: detrás del cierro; 5: en la franja
      if (r(k0) >= (clase === 5 ? EN_FRANJA : h.tapa || h.cierre === 'ninguno' || h.hueco < 1.7 ? 0 : JARDIN)) continue;
      for (let i = 0, n = 1 + Math.floor(r(k0 + 1) * 3); i < n; i++) {
        const s = r(k0 + 3 + i * 2); let u, m = 0; do u = a + (b - a) * (0.06 + 0.88 * r(k0 + 2 + i * 2 + m * 100)); while (portones.some((p) => Math.abs(p - u) < 1.5) && ++m < 5); if (m > 4) continue; // ni ante el portón ni ante la puerta: busca otro lugar del frente
        pone(u, clase === 4 ? t.hw + RETIRO + (h.w || 0) : t.hw + 0.7, clase === 4 ? 1.3 + 1.7 * s : 0.5 + 1.1 * s * s, clase + s * 0.999);
      }
    }
  }
}

// Frente de cuadra sin casa (sitio eriazo, colegio, industria, patio trasero): data/cierres_cuadra/<zona>.bin, hecho por
// tools/cierres/genera.py, que se salta plazas, parques, canchas, esquinas, pasajes y campo. Diez bytes por tramo: las dos
// puntas en octavos de metro desde (x0 - 2048, z0 - 2048), el dibujo y el tono. n: el tramo que toca.
export function frente(b, n, x0, z0, pon) {
  const o = n * 10, P = (k) => b.getUint16(o + k, true) / 8 - 2048, ax = x0 + P(0), az = z0 + P(2), dx = x0 + P(4) - ax, dz = z0 + P(6) - az;
  const largo = Math.hypot(dx, dz), m = Math.max(1, Math.round(largo / MODULO)), giro = Math.atan2(-dz, dx), semilla = b.getUint8(o + 8) + b.getUint8(o + 9) / 256 * 0.998;
  for (let k = 0; k < m; k += 2) { const q = Math.min(m, k + 2), u = (k + q) / 2 / m; pon(ax + dx * u, az + dz * u, giro, (q - k) * largo / m, semilla); }
}

// c: paños de una celda ya puesta, de a seis números (x, y, z, giro, largo, semilla), como los guarda props.js.
// Corrige (p[0], p[1]) para que un cuerpo de radio r quede fuera; quien va por encima del cierro pasa.
export function choque(c, p, y, r) {
  let n = null;
  for (let i = 0; i < c.length; i += 6) {
    const ox = p[0] - c[i], oz = p[1] - c[i + 2], lejos = c[i + 4] / 2 + r + 0.01; if (ox * ox + oz * oz > lejos * lejos) continue; // no alcanza a tocarlo: ni se calcula
    if (y > c[i + 1] + 0.15 + alto(c[i + 5])) continue;
    const co = Math.cos(c[i + 3]), si = Math.sin(c[i + 3]), lx = co * ox - si * oz, lz = si * ox + co * oz, h = c[i + 4] / 2;
    const ex = lx - Math.max(-h, Math.min(h, lx)), d = Math.hypot(ex, lz); if (d >= r) continue;
    const a = d > 1e-4 ? ex / d : 0, b = d > 1e-4 ? lz / d : 1, nx = co * a + si * b, nz = -si * a + co * b;
    p[0] += nx * (r - d); p[1] += nz * (r - d); n = [nx, nz];
  }
  return n;
}
// Primer paño que cruza el trayecto (x, z) → (qx, qz): { f: fracción recorrida, nx, nz } mejor que `antes`, o `antes`.
export function barre(c, x, z, y, qx, qz, antes) {
  const mx = (x + qx) / 2, mz = (z + qz) / 2, medio = Math.sqrt((qx - x) * (qx - x) + (qz - z) * (qz - z)) / 2 + 0.06;
  for (let i = 0; i < c.length; i += 6) {
    const ux = mx - c[i], uz = mz - c[i + 2], lejos = medio + c[i + 4] / 2; if (ux * ux + uz * uz > lejos * lejos) continue; // el trayecto no llega al paño
    if (y > c[i + 1] + 0.15 + alto(c[i + 5])) continue;
    const co = Math.cos(c[i + 3]), si = Math.sin(c[i + 3]), z0 = si * (x - c[i]) + co * (z - c[i + 2]), z1 = si * (qx - c[i]) + co * (qz - c[i + 2]);
    if (z0 * z1 > 0 || z0 === z1) continue;
    const f = z0 / (z0 - z1), lx = co * (x + (qx - x) * f - c[i]) - si * (z + (qz - z) * f - c[i + 2]);
    if (Math.abs(lx) <= c[i + 4] / 2 + 0.05 && (!antes || f < antes.f)) { const g = z0 < 0 ? -1 : 1; antes = { f, nx: si * g, nz: co * g }; }
  }
  return antes;
}
