// Lugares del modo historia y el Costanera Center, con el mismo formato que hitos_fichas.js. La planta es de OpenStreetMap; las formas,
// alturas y colores son supuestos, salvo las alturas del Costanera Center, que vienen en el mapa.
import { C, VENTANAS, VIDRIO, FRANJAS, LAMAS, CELOSIA, marco, pared, simplifica, centroDe } from './hitos_formas.js';

const TAU = Math.PI * 2;
// Un muro como marco: u a lo largo desde la mitad de a-b, v hacia afuera (el lado contrario a `centro`).
function muroDe(a, b, centro) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2; let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
  if ((cx - centro[0]) * nx + (cz - centro[1]) * nz < 0) { nx = -nx; nz = -nz; }
  const tx = nz, tz = -nx, F = { cx, cz, nx, nz, tx, tz, W: L, D: 0, p: (u, v) => [cx + tx * u + nx * v, cz + tz * u + nz * v], p3: (u, y, v) => [cx + tx * u + nx * v, y, cz + tz * u + nz * v] };
  F.rect = (u0, u1, v0, v1) => [F.p(u0, v1), F.p(u1, v1), F.p(u1, v0), F.p(u0, v0)]; return F;
}
// Copa de agua de hormigón: fuste, cono invertido, estanque y techo de poca pendiente. az: hacia dónde mira la puerta.
function* copa(O, s, { fuste, alto, copa: R, H, az }) {
  const n = s ? 10 : 28, horm = [0.40, 0.38, 0.335], sucio = [0.31, 0.295, 0.26], y1 = alto, y2 = alto + (R - fuste) * 0.75, y3 = y2 + H;
  O.torno(0, 0, [[fuste * 1.12, -O.pie], [fuste * 1.12, 0.6], [fuste, 0.9], [fuste, y1]], n, horm, { solido: true });
  O.torno(0, 0, [[fuste, y1], [R, y2]], n, sucio);
  O.torno(0, 0, [[R, y2], [R, y3]], n, horm);
  O.torno(0, 0, [[R + 0.35, y3], [R + 0.35, y3 + 0.45], [R * 0.2, y3 + R * 0.24]], n, [0.47, 0.455, 0.41]);
  O.torno(0, 0, [[R * 0.2, y3 + R * 0.24], [R * 0.2, y3 + R * 0.24 + 1.1], [0.02, y3 + R * 0.24 + 1.5]], s ? 6 : 12, sucio);
  if (s) return;
  yield;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; O.vara([Math.sin(a) * fuste, 0.6, Math.cos(a) * fuste], [Math.sin(a) * fuste, y1, Math.cos(a) * fuste], 0.13, sucio, 3); O.vara([Math.sin(a) * R, y2, Math.cos(a) * R], [Math.sin(a) * R, y3, Math.cos(a) * R], 0.12, sucio, 3); }
  for (const y of [y2 + 0.1, y2 + H / 2, y3 - 0.2]) O.torno(0, 0, [[R + 0.1, y - 0.14], [R + 0.1, y + 0.14]], n, sucio);
  const a = (az * Math.PI) / 180, d = [Math.sin(a), -Math.cos(a)], t = [d[1], -d[0]], P = (u, y, v) => [d[0] * v + t[0] * u, y, d[1] * v + t[1] * u];
  O.quad(P(-0.6, 0, fuste * 1.13), P(0.6, 0, fuste * 1.13), P(0.6, 2.2, fuste * 1.13), P(-0.6, 2.2, fuste * 1.13), [0.05, 0.10, 0.13]); // la puerta de fierro
  O.quad(P(-1.1, 2.35, fuste), P(1.1, 2.35, fuste), P(1.1, 2.3, fuste + 1.1), P(-1.1, 2.3, fuste + 1.1), sucio);
  for (let y = 6; y < y1 - 2; y += 5.5) O.quad(P(-0.3, y, fuste + 0.03), P(0.3, y, fuste + 0.03), P(0.3, y + 1.3, fuste + 0.03), P(-0.3, y + 1.3, fuste + 0.03), C.oscuro); // tragaluces de la escalera
  yield;
  const E = (u, y, v) => { const b = a + 2.1; return [Math.sin(b) * v + Math.cos(b) * u, y, -Math.cos(b) * v + Math.sin(b) * u]; }; // escala de gato con su jaula
  for (const u of [-0.25, 0.25]) O.vara(E(u, 2.5, fuste + 0.22), E(u, y1, fuste + 0.22), 0.035, C.fierro, 3);
  for (let y = 2.6; y < y1; y += 0.45) O.vara(E(-0.25, y, fuste + 0.22), E(0.25, y, fuste + 0.22), 0.02, C.fierro, 3);
  for (let i = 0; i < 24; i++) { const g = (i / 24) * TAU, h = ((i + 1) / 24) * TAU, q = (e, y) => [Math.sin(e) * (R + 0.25), y, Math.cos(e) * (R + 0.25)]; O.vara(q(g, y3 + 0.4), q(g, y3 + 1.4), 0.03, C.fierro, 3); O.vara(q(g, y3 + 1.4), q(h, y3 + 1.4), 0.03, C.fierro, 3); }
}

// ---------- bocas de Metro ----------
// Según fotos de Mapillary de 2024: escalera abierta entre parapetos de hormigón por paños, o reja blanca, y ascensor gris con techo volado.
// Dónde están la escalera y el ascensor, de OpenStreetMap; medidas, a ojo (±0,5 m). Hacia qué lado baja cada una es supuesto, menos en Lo Ovalle
// poniente. El terreno no se puede abrir: la bajada es un piso pintado en peldaños cada vez más oscuros, y no se entra.
const ejeDe = (p) => { // marco de un rectángulo con u a lo largo; u crece desde el primer lado corto
  const [a, b, c] = p, L = Math.hypot(b[0] - a[0], b[1] - a[1]), W = Math.hypot(c[0] - b[0], c[1] - b[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = (c[0] - b[0]) / W, nz = (c[1] - b[1]) / W, cx = (a[0] + c[0]) / 2, cz = (a[1] + c[1]) / 2;
  const q = (u, v) => [cx + tx * u + nx * v, cz + tz * u + nz * v];
  return { L, W, p: q, p3: (u, y, v) => { const [x, z] = q(u, v); return [x, y, z]; }, rect: (u0, u1, v0, v1) => [q(u0, v1), q(u1, v1), q(u1, v0), q(u0, v0)] };
};
function boca(O, p, s, { abre = 1, reja = false }) { // abre: por qué punta se entra
  const F = ejeDe(p), l = F.L / 2, w = F.W / 2, horm = [0.33, 0.325, 0.30], junta = [0.17, 0.165, 0.155], g = Math.max(...[-l, 0, l].map((u) => O.suelo(...F.p(u, 0)))), y = g + 0.1, n = 14;
  for (let i = 0; i < n; i++) { const a = -l + (2 * l * i) / n, b = a + (2 * l) / n, k = abre > 0 ? (n - 1 - i) / n : i / n, t = 0.2 * (1 - k) ** 2 + 0.006; O.quad(F.p3(a, y, w - 0.1), F.p3(b, y, w - 0.1), F.p3(b, y, 0.1 - w), F.p3(a, y, 0.1 - w), [t, t * 0.97, t * 0.9]); if (k < 0.75) O.quad(F.p3(a, y + 0.01, w - 0.1), F.p3(a + 0.07, y + 0.01, w - 0.1), F.p3(a + 0.07, y + 0.01, 0.1 - w), F.p3(a, y + 0.01, 0.1 - w), [t * 2.4, t * 2, t * 0.6]); }
  O.solidos.push({ p: F.rect(-l + (abre < 0 ? 0.8 : 0), l - (abre > 0 ? 0.8 : 0), -w, w), hoyos: [], y: g + 1.1 });
  const fondo = -abre * l;
  if (reja) { const blanco = [0.52, 0.52, 0.50]; O.reja([F.p(-fondo, -w), F.p(fondo, -w), F.p(fondo, w), F.p(-fondo, w)], g, 2.2, blanco, { choca: false }); for (const v of [-w, w]) for (let u = -l; u <= l + 0.1; u += F.L / 6) O.vara(F.p3(u, g - 0.2, v), F.p3(u, g + 2.25, v), 0.04, blanco); return; }
  for (const v of [-w, w]) O.caja(F, -l, l, v - 0.1, v + 0.1, g - 0.6, g + 1.2, horm, { solido: false });
  O.caja(F, fondo - 0.1, fondo + 0.1, -w, w, g - 0.6, g + 1.2, horm, { solido: false });
  if (s) return;
  for (const v of [-w - 0.11, w + 0.11]) for (let u = -l + 1.2; u < l - 0.3; u += 1.2) O.quad(F.p3(u, g, v), F.p3(u + 0.03, g, v), F.p3(u + 0.03, g + 1.2, v), F.p3(u, g + 1.2, v), junta);
  for (const v of [0.25 - w, w - 0.25]) O.vara(F.p3(-l, g + 0.95, v), F.p3(l, g + 0.95, v), 0.03, [0.3, 0.3, 0.31]);
}
function ascensor(O, p, s, alto) {
  const F = ejeDe(p), w = 1.05, g = O.suelo(...F.p(0, 0)), gris = [0.045, 0.048, 0.053], metal = [0.24, 0.24, 0.235];
  O.caja(F, -w, w, -w, w, g - 0.5, g + alto, gris);
  for (const [y, v] of [[alto - 0.75, 0.42], [alto, 0.62]]) O.caja(F, -w - v, w + v, -w - v, w + v, g + y, g + y + 0.16, gris, { solido: false });
  for (const v of [-w - 0.03, w + 0.03]) for (const [a, b, col] of [[0.05, alto - 0.8, metal], [alto * 0.56, alto * 0.66, [0.50, 0.22, 0.05]], [0.1, 2.1, [0.38, 0.38, 0.36]]]) { const e = b === 2.1 ? 0.55 : 0.78, q = v + Math.sign(v) * (col === metal ? 0 : 0.02); O.quad(F.p3(-e, g + a, q), F.p3(e, g + a, q), F.p3(e, g + b, q), F.p3(-e, g + b, q), col, { luz: col === metal ? 0 : 0.1 }); }
}
// Baranda de fierro en la solera: a `d` metros de c hacia la avenida, de a a b metros a lo largo de Gran Avenida (al sur, positivo).
function baranda(O, d, c, lado, a, b, col) {
  const P = (u) => [c[0] - d.x0 + 0.9732 * lado - 0.23 * u, c[1] - d.z0 + 0.23 * lado + 0.9732 * u];
  for (let u = a; u < b; u += 2) { const p = P(u), q = P(Math.min(b, u + 2)), g = O.suelo(...p); O.reja([p, q], g, 1.05, col); for (const h of [0.98, 1.05]) O.vara([p[0], g + h, p[1]], [q[0], g + h, q[1]], 0.03, col, 3); O.vara([p[0], g - 0.2, p[1]], [p[0], g + 1.08, p[1]], 0.04, col, 4); }
}
const FIERRO_NEGRO = [0.018, 0.02, 0.022], FIERRO_VERDE = [0.02, 0.05, 0.04];

export const HISTORIA = {
  bocadepartamental: { n: 'Metro Departamental', nota: 'Línea 2', dudoso: true, *forma(O, d, s) { for (const id of ['dep_o', 'dep_p']) { boca(O, d.p[id], s, {}); yield; } } },
  bocanino: {
    n: 'Metro Ciudad del Niño', nota: 'Línea 2', dudoso: true,
    *forma(O, d, s) { boca(O, d.p.nino_o, s, {}); boca(O, d.p.nino_p, s, {}); yield; ascensor(O, d.p.nino_asc, s, 3.6); if (!s) { baranda(O, d, [13303.5, 50977.9], -2.4, -14, 10, FIERRO_NEGRO); baranda(O, d, [13264.4, 50982.7], 6.5, -12, 4, FIERRO_NEGRO); } },
  },
  bocaovalle: {
    n: 'Metro Lo Ovalle', nota: 'Línea 2', dudoso: true,
    *forma(O, d, s) { boca(O, d.p.ova_o, s, { abre: -1 }); boca(O, d.p.ova_p, s, { abre: -1, reja: true }); yield; ascensor(O, d.p.ova_asc, s, 4.3); if (!s) baranda(O, d, [13103.1, 51829], -3.2, -6, 18, FIERRO_VERDE); },
  },
  // Metro Lo Valledor (Línea 6): explanada con gradas hacia la vuelta de las micros, pabellón bajo gris de techo volado, ascensor y el poste
  // con los tres rombos, como en una foto de Mapillary de 2024. La planta es de OpenStreetMap; altos y fondo, supuestos.
  metrovalledor: {
    n: 'Metro Lo Valledor', nota: 'Línea 6', dudoso: true,
    *forma(O, d, s) {
      const F = { p: (x, z) => [x - d.x0, z - d.z0], p3: (x, y, z) => [x - d.x0, y, z - d.z0], rect: (a, b, e, g) => [[a - d.x0, g - d.z0], [b - d.x0, g - d.z0], [b - d.x0, e - d.z0], [a - d.x0, e - d.z0]] };
      const X = 11004.4, X1 = 11036.4, Z0 = 47431, Z1 = 47480, horm = [0.30, 0.29, 0.27], gris = [0.085, 0.09, 0.097], techo = [0.27, 0.275, 0.275], alt = (x, z) => O.suelo(...F.p(x, z));
      let y = -1e9, pie = 1e9; for (let x = X; x <= X1; x += 4) for (let z = Z0; z <= Z1; z += 7) y = Math.max(y, alt(x, z)); for (let z = Z0; z <= Z1; z += 7) pie = Math.min(pie, alt(X - 3.2, z)); y += 0.06;
      const losa = F.rect(X, X1, Z0, Z1); O.prisma(losa, pie - 0.3, y, horm, { solido: false, techo: [0.25, 0.245, 0.23] }); O.pisos.push({ p: losa, y });
      const n = Math.max(3, Math.round((y - pie) / 0.165)); // las gradas, de lado a lado
      for (let i = 1; i < n; i++) { const h = y - ((y - pie) * i) / n, a = X - i * 0.36, r = F.rect(a, a + 0.36, Z0 + 4, Z1 - 2); O.prisma(r, pie - 0.3, h, i % 2 ? horm : [0.27, 0.26, 0.24], { solido: false }); O.pisos.push({ p: r, y: h }); }
      yield;
      for (let x = 10994.5; x < 11002; x += 2) for (let z = Z0 + 2; z < Z1; z += 2) { const V = (i, k) => { const X_ = Math.min(x + i, 11002), g = alt(X_, z + k); return F.p3(X_, g + 0.08, z + k); }; O.quad(V(0, 2), V(2, 2), V(2, 0), V(0, 0), [0.17, 0.165, 0.155]); } // la vereda al pie, siguiendo el suelo
      const A = 11012.3, B = 11035.6, C0 = 47433, C1 = 47447.3, H = y + 3.5; // el pabellón
      O.caja(F, A, B, C0, C1, y, H, gris); O.caja(F, A - 1.6, B + 0.3, C0 - 0.3, C1 + 1.6, H, H + 0.45, techo, { solido: false });
      O.quad(F.p3(A - 0.04, y, C0 + 1.5), F.p3(A - 0.04, y, C1 - 1.5), F.p3(A - 0.04, y + 2.8, C1 - 1.5), F.p3(A - 0.04, y + 2.8, C0 + 1.5), [0.02, 0.022, 0.025], { luz: 0.1 });
      O.quad(F.p3(A + 5, y, C1 + 0.04), F.p3(B - 2, y, C1 + 0.04), F.p3(B - 2, y + 2.8, C1 + 0.04), F.p3(A + 5, y + 2.8, C1 + 0.04), C.vidrio, { k: VIDRIO + 32 * 6, L: 16, luz: 0.2, uv: [[0, 0], [16, 0], [16, 2.8], [0, 2.8]] });
      O.caja(F, 11013.2, 11015.6, 47449, 47451.4, y, y + 3.1, gris); O.caja(F, 11012.9, 11015.9, 47448.7, 47451.7, y + 3.1, y + 3.3, techo, { solido: false });
      if (s) return;
      yield;
      const blanco = [0.55, 0.55, 0.53], rojo = [0.42, 0.015, 0.02];
      for (const z of [47444, 47456, 47468]) { const x = X - (n - 1) * 0.36; O.vara(F.p3(X + 0.3, y + 0.95, z), F.p3(x, pie + 0.95, z), 0.035, blanco); for (const [a, b] of [[X + 0.3, y], [x, pie]]) O.vara(F.p3(a, b, z), F.p3(a, b + 0.95, z), 0.035, blanco); }
      { // el poste: disco blanco con los tres rombos rojos, por las dos caras
        const x = 11008, z = 47475, h = y + 4.1; O.vara(F.p3(x, y, z), F.p3(x, h - 0.7, z), 0.07, rojo, 6); O.solidos.push({ c: F.p(x, z), r: 0.12, y: h });
        for (const e of [-1, 1]) { const D = (u, v, k) => F.p3(x + e * k, h + v, z + e * u); for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU; O.tri(D(0, 0, 0.05), D(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0.05), D(Math.cos(b) * 0.75, Math.sin(b) * 0.75, 0.05), blanco, { luz: 0.3 }); } for (const u of [-0.32, 0, 0.32]) O.quad(D(u - 0.17, 0, 0.07), D(u, -0.32, 0.07), D(u + 0.17, 0, 0.07), D(u, 0.32, 0.07), rojo, { luz: 0.3 }); }
      }
    },
  },
  copadavila: { n: 'Copa de agua', nota: 'Pedro Aguirre Cerda', dudoso: true, *forma(O, d, s) { yield* copa(O, s, { fuste: 3, alto: 19, copa: 5.6, H: 6.5, az: 115 }); } },
  copasantaolga: { n: 'Copa de Agua Santa Olga', nota: 'Lo Espejo', dudoso: true, *forma(O, d, s) { yield* copa(O, s, { fuste: 4, alto: 24, copa: 9, H: 8, az: 90 }); } },
  palestro: {
    n: 'Plaza Mario Palestro', nota: 'Pedro Aguirre Cerda',
    *forma(O, d, s) {
      const F = marco(d.o, 105), w = F.W / 2 - 0.4, v = F.D / 2 - 0.4, y = 0.1, losa = F.rect(-w, w, -v, v);
      O.prisma(losa, 0, y, [0.36, 0.35, 0.32], { solido: false }); O.pisos.push({ p: losa, y });
      if (s) return;
      // el sendero claro y los tres pisos de caucho con sus juegos siguen el terreno
      const piso = (p, col, alza) => { const c = centroDe(p), h = ([x, z]) => [x, O.suelo(x, z) + alza, z]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = 6; for (let k = 0; k < n; k++) { const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = q(k / n), w = q((k + 1) / n), m = (r) => [(r[0] + c[0]) / 2, (r[1] + c[1]) / 2]; O.quad(h(u), h(w), h(m(w)), h(m(u)), col); O.quad(h(m(u)), h(m(w)), h(c), h(c), col); } } };
      for (const id of ['palestro_e']) piso(d.p[id], [0.33, 0.30, 0.245], 0.07);
      for (const id of ['palestro_j1', 'palestro_j2', 'palestro_j3']) piso(d.p[id], [0.44, 0.17, 0.05], 0.09);
      yield;
      { // resbalín, columpios y pasamanos
        const lugar = (id) => { const c = centroDe(d.p[id]), g = O.suelo(c[0], c[1]) + 0.09; return (x, y, z) => [c[0] + x, g + y, c[1] + z]; }, rojo = [0.42, 0.04, 0.03], azul = [0.03, 0.13, 0.36], amarillo = [0.60, 0.40, 0.03];
        const postes = (P, l) => { for (const [x, z, h] of l) { const q = P(x, 0, z); O.vara(q, P(x, h, z), 0.05, azul); O.solidos.push({ c: [q[0], q[2]], r: 0.1, y: h }); } };
        let P = lugar('palestro_j1'); postes(P, [[-0.5, -1.4, 2.6], [0.5, -1.4, 2.6], [-0.5, -0.4, 2.6], [0.5, -0.4, 2.6]]);
        O.quad(P(-0.5, 1.4, -1.4), P(0.5, 1.4, -1.4), P(0.5, 1.4, -0.4), P(-0.5, 1.4, -0.4), amarillo); O.quad(P(-0.35, 1.4, -0.4), P(0.35, 1.4, -0.4), P(0.35, 0.25, 1.8), P(-0.35, 0.25, 1.8), rojo);
        for (const x of [-0.35, 0.35]) O.vara(P(x, 1.6, -0.4), P(x, 0.45, 1.8), 0.05, rojo); O.quad(P(-0.7, 2.5, -1.6), P(0.7, 2.5, -1.6), P(0.7, 3, -0.9), P(-0.7, 3, -0.9), rojo); O.quad(P(-0.7, 3, -0.9), P(0.7, 3, -0.9), P(0.7, 2.5, -0.2), P(-0.7, 2.5, -0.2), rojo);
        for (let y = 0.3; y < 1.4; y += 0.3) O.vara(P(-0.5, y, -1.4), P(0.5, y, -1.4), 0.025, amarillo);
        P = lugar('palestro_j3'); for (const x of [-1.9, 1.9]) for (const z of [-0.8, 0.8]) O.vara(P(x, 0, z), P(x, 2.3, 0), 0.05, azul); O.vara(P(-1.9, 2.3, 0), P(1.9, 2.3, 0), 0.05, azul);
        for (const x of [-0.95, 0.95]) { for (const e of [-0.22, 0.22]) O.vara(P(x + e, 0.5, 0), P(x + e, 2.3, 0), 0.015, C.fierro, 3); O.quad(P(x - 0.25, 0.5, -0.13), P(x + 0.25, 0.5, -0.13), P(x + 0.25, 0.5, 0.13), P(x - 0.25, 0.5, 0.13), rojo); }
        P = lugar('palestro_j2'); postes(P, [[-1.5, -0.4, 2], [-1.5, 0.4, 2], [1.5, -0.4, 2], [1.5, 0.4, 2]]);
        for (const z of [-0.4, 0.4]) O.vara(P(-1.5, 2, z), P(1.5, 2, z), 0.04, rojo); for (let x = -1.5; x <= 1.5; x += 0.33) O.vara(P(x, 2, -0.4), P(x, 2, 0.4), 0.025, amarillo);
      }
      yield;
      const raya = (a, b, e, g) => O.quad(F.p3(a, y + 0.015, e), F.p3(b, y + 0.015, e), F.p3(b, y + 0.015, g), F.p3(a, y + 0.015, g), C.blanco), m = w - 0.8, k = v - 0.8;
      O.quad(F.p3(-m, y + 0.008, -k), F.p3(m, y + 0.008, -k), F.p3(m, y + 0.008, k), F.p3(-m, y + 0.008, k), [0.06, 0.17, 0.14]);
      for (const e of [-k, k]) raya(-m, m, e - 0.04, e + 0.04); for (const e of [-m, 0, m]) raya(e - 0.04, e + 0.04, -k, k);
      for (const g of [-1, 1]) {
        raya(g * m - g * 5.8 - 0.04, g * m - g * 5.8 + 0.04, -2.4, 2.4); for (const e of [-2.4, 2.4]) raya(Math.min(g * m, g * (m - 5.8)), Math.max(g * m, g * (m - 5.8)), e - 0.04, e + 0.04);
        for (const e of [-1.5, 1.5]) O.vara(F.p3(g * m, y, e), F.p3(g * m, 2.1, e), 0.05, C.blanco); O.vara(F.p3(g * m, 2.1, -1.5), F.p3(g * m, 2.1, 1.5), 0.05, C.blanco);
        const pie = F.p(g * (m + 0.5), 0); O.vara(F.p3(g * (m + 0.5), 0, 0), F.p3(g * (m + 0.5), 3.2, 0), 0.08, C.celeste); O.solidos.push({ c: pie, r: 0.12, y: 3.2 }); O.vara(F.p3(g * (m + 0.5), 3.2, 0), F.p3(g * (m - 0.6), 3.3, 0), 0.06, C.celeste);
        O.quad(F.p3(g * (m - 0.6), 2.9, -0.9), F.p3(g * (m - 0.6), 2.9, 0.9), F.p3(g * (m - 0.6), 3.95, 0.9), F.p3(g * (m - 0.6), 3.95, -0.9), C.blanco);
      }
    },
  },
  // Gran Avenida 5986, frente a la boca oriente de Ciudad del Niño: locales abajo y cuatro pisos de departamentos (SII: 1993, 63 roles). La fachada
  // está medida en seis panorámicas de Mapillary de 2025 (±1 m) y los letreros son los que se leen ahí y en fotos de 2024. El cuerpo de atrás
  // asoma en las fotos, pero su fondo es supuesto, para que calcen los metros del SII. El dibujo del grafiti del portón es propio.
  ga5986: {
    n: 'Gran Avenida 5986', nota: 'departamentos y locales', dudoso: true,
    *forma(O, d, s) {
      const F = marco(d.o, 270), w = F.W / 2, v = F.D / 2, B = marco(d.p.ga5986_f, 270), crema = [0.45, 0.39, 0.265], rojo = [0.19, 0.036, 0.025], granate = [0.075, 0.011, 0.011], tabla = [0.095, 0.017, 0.014], cristal = [0.075, 0.088, 0.10], marcoV = [0.42, 0.42, 0.40], zinc = [0.25, 0.27, 0.28], hondo = [0.018, 0.017, 0.016], tubo = [0.42, 0.50, 0.53], Y = 13.1;
      const U = (u) => u - w; // u desde la esquina norte, como se midió en las fotos
      const pano = (a, b, y0, y1, q, col, o) => O.quad(F.p3(U(a), y0, v + q), F.p3(U(b), y0, v + q), F.p3(U(b), y1, v + q), F.p3(U(a), y1, v + q), col, o);
      const bloque = (a, b, y0, y1, q, r, col) => O.caja(F, U(a), U(b), v + q, v + r, y0, y1, col, { solido: false });
      O.prisma(d.o, 0, Y, crema, { techo: zinc }); O.prisma(d.p.ga5986_f, 0, Y, crema, { est: VENTANAS, H: 2.45, techo: zinc });
      O.aguas(F, -w, w, -v, v, Y, 1.2, zinc, { muro: crema, alero: 0.35 }); O.aguas(B, -B.W / 2, B.W / 2, -B.D / 2, B.D / 2, Y, 1.5, zinc, { muro: crema, alero: 0.35 }); O.faja(d.o, Y - 0.35, Y + 0.02, 0.36, rojo);
      yield;
      // tres frontones con el arco crema adentro
      for (const [a, b, h] of [[4.9, 8.3, 1.9], [12.2, 16.55, 2.5], [16.55, 20.9, 2.5]]) {
        const m = (a + b) / 2, q = 0.95, r = (b - a) / 2 - 0.55, n = s ? 4 : 10, G = { p: (x, z) => F.p(U(x), z), p3: (x, y, z) => F.p3(U(x), y, z) };
        O.aguas(G, a, b, v - 3, v + q, Y, h, rojo, { eje: 'v', muro: rojo, alero: 0.12 });
        for (let i = 0; i < n; i++) { const f = (t) => { const e = (t / n) * Math.PI; return F.p3(U(m) - Math.cos(e) * r, Y - 0.25 + Math.sin(e) * h * 0.62, v + q + 0.03); }; O.tri(F.p3(U(m), Y - 0.25, v + q + 0.03), f(i), f(i + 1), crema); }
        bloque(a, b, Y - 0.25, Y + 0.02, 0, q, rojo);
      }
      // balcones: losa y antepecho rojos, baranda en cruz; atrás, ventanal
      for (const [a, b, medio] of [[4.9, 8.3, 0], [12.7, 20.2, 1]]) for (let k = 0; k < 4; k++) {
        const y = 3.55 + 2.45 * k; // el primero va sin balcón
        if (medio) { pano(a + 0.3, a + 2.7, y + 0.4, y + 2, 0.03, cristal); pano(a + 2.9, a + 4.5, y + 0.2, y + 1.3, 0.05, tabla); pano(a + 2.9, a + 4.5, y + 1.3, y + 2, 0.03, cristal); pano(b - 2.8, b - 0.2, y + 0.4, y + 2, 0.03, cristal); }
        else pano(a + 0.3, b - 0.3, y + 0.4, y + 2, 0.03, cristal);
        if (!s) for (const u of medio ? [a + 0.3, a + 1.5, a + 2.7, b - 2.8, b - 1.5, b - 0.2] : [a + 0.3, (a + b) / 2, b - 0.3]) O.vara(F.p3(U(u), y + 0.4, v + 0.05), F.p3(U(u), y + 2, v + 0.05), 0.035, marcoV);
        if (!k) continue;
        bloque(a, b, y - 0.45, y + 0.1, 0, 0.95, rojo);
        if (s) continue;
        const tramos = medio ? [[a, a + 2.8], [b - 2.9, b]] : [[a, b]];
        for (const [e, f] of tramos) { for (const h of [0.25, 0.95]) O.vara(F.p3(U(e), y + h, v + 0.9), F.p3(U(f), y + h, v + 0.9), 0.035, rojo); const n = Math.round((f - e) / 0.95), t = (f - e) / n; for (let i = 0; i < n; i++) { const p = e + t * i; O.vara(F.p3(U(p), y + 0.1, v + 0.9), F.p3(U(p), y + 0.95, v + 0.9), 0.03, rojo); O.vara(F.p3(U(p), y + 0.25, v + 0.9), F.p3(U(p + t), y + 0.95, v + 0.9), 0.022, rojo); O.vara(F.p3(U(p), y + 0.95, v + 0.9), F.p3(U(p + t), y + 0.25, v + 0.9), 0.022, rojo); } }
        if (medio) bloque(a + 2.9, a + 4.5, y + 0.1, y + 1.15, 0.8, 0.9, tabla);
        for (const u of [a + 0.04, b - 0.04]) O.vara(F.p3(U(u), y + 0.1, v + 0.9), F.p3(U(u), y + 2, v + 0.9), 0.04, rojo);
      }
      yield;
      // ventanas de los paños crema, con la celosía de tabla roja del medio
      for (let k = 0; k < 4; k++) { const y = 4.15 + 2.45 * k;
        for (const [a, b] of [[2.6, 3.8], [21.1, 21.8], [22.3, 23.6]]) { pano(a - 0.06, b + 0.06, y - 0.06, y + 1.16, 0.02, marcoV); pano(a, b, y, y + 1.1, 0.04, cristal); if (b - a > 1 && !s) O.vara(F.p3(U((a + b) / 2), y, v + 0.06), F.p3(U((a + b) / 2), y + 1.1, v + 0.06), 0.03, marcoV); }
        pano(9.5, 10.75, y - 0.1, y + 1.2, 0.02, marcoV); pano(9.56, 10.7, y - 0.04, y + 1.14, 0.04, cristal); pano(10.85, 12.15, y + 0.55, y + 1.14, 0.04, cristal); pano(10.85, 12.15, y - 0.1, y + 0.55, 0.05, tabla);
        const N = (e, a, b, c) => O.quad(F.p3(e, y, a), F.p3(e, y, b), F.p3(e, y + 1.1, b), F.p3(e, y + 1.1, a), c); N(-w - 0.03, -0.9, 0, cristal); if (!s) N(-w - 0.03, -2.3, -2, cristal); // el costado norte
      }
      { // el cuerpo con ventanales y frontón que sale atrás, por el norte
        const a = -B.W / 2 - 1, y1 = Y - 0.6, z = B.D / 2 - 0.2; O.caja(B, a, -B.W / 2, z - 3, z, 3.2, y1, rojo, { solido: false }); O.aguas(B, a, -B.W / 2 + 1, z - 3, z, y1, 1.6, rojo, { muro: rojo, alero: 0.1 });
        for (let k = 0; k < 4; k++) { const y = 4.1 + 2.3 * k; O.quad(B.p3(a - 0.03, y, z - 2.8), B.p3(a - 0.03, y, z - 0.2), B.p3(a - 0.03, y + 1.4, z - 0.2), B.p3(a - 0.03, y + 1.4, z - 2.8), cristal); }
      }
      { const q = d.p.ga5986_t; O.prisma(q, 0, 3.6, [0.10, 0.105, 0.11], { techo: zinc }); O.faja(q, 3.1, 3.7, 0.12, [0.055, 0.058, 0.062]); const T = marco(q, 190); O.quad(T.p3(-T.W / 2 + 1, 0.1, T.D / 2 + 0.03), T.p3(T.W / 2 - 1.5, 0.1, T.D / 2 + 0.03), T.p3(T.W / 2 - 1.5, 2.7, T.D / 2 + 0.03), T.p3(-T.W / 2 + 1, 2.7, T.D / 2 + 0.03), cristal); } // la tienda de la Shell, de OpenStreetMap: baja y gris en las fotos; el ventanal es supuesto
      for (const u of [4.8, 8.4, 20.95]) O.vara(F.p3(U(u), 0.2, v + 0.09), F.p3(U(u), Y, v + 0.09), 0.06, tubo, 4); // bajadas de agua
      yield;
      // primer piso: zócalo granate, locales abiertos y el portón
      pano(0, 25.1, -0.6, 2.75, 0.02, granate); O.quad(F.p3(-w - 0.02, -0.6, -v), F.p3(-w - 0.02, -0.6, v), F.p3(-w - 0.02, 2.75, v), F.p3(-w - 0.02, 2.75, -v), granate);
      for (const [a, b] of [[0.35, 3.7], [4.95, 7.9], [9.3, 12], [12.5, 15.3], [15.8, 17.7], [18, 20]]) { const g = O.suelo(...F.p(U((a + b) / 2), v + 0.3)); pano(a, b, g, 2.5, 0.04, hondo, { luz: 0.06 }); if (!s) for (const u of [a, (a + b) / 2, b]) O.vara(F.p3(U(u), g, v + 0.07), F.p3(U(u), 2.5, v + 0.07), 0.04, [0.20, 0.16, 0.11]); }
      pano(21.2, 24.9, -0.2, 2.5, 0.05, [0.085, 0.02, 0.017]);
      const toldo = (a, b, col) => { O.quad(F.p3(U(a), 2.35, v + 1.25), F.p3(U(b), 2.35, v + 1.25), F.p3(U(b), 2.85, v + 0.06), F.p3(U(a), 2.85, v + 0.06), col); pano(a, b, 2.02, 2.36, 1.25, col); };
      const loc = [0.40, 0.012, 0.022]; toldo(0.1, 3.9, loc); toldo(4.6, 7.9, loc); toldo(12.2, 15.4, [0.02, 0.035, 0.11]); toldo(15.7, 20.1, loc);
      pano(0.1, 1.7, 3.2, 4.9, 0.14, loc); pano(5.1, 7.9, 3.15, 3.85, 0.1, loc); pano(9.1, 12.1, 2.62, 3, 0.1, [0.24, 0.075, 0.055]); pano(13.3, 14.5, 3.05, 3.95, 0.12, [0.60, 0.60, 0.52]); pano(14.9, 18, 3, 3.95, 0.12, [0.17, 0.062, 0.026]); pano(18.05, 18.8, 3, 3.95, 0.12, [0.45, 0.28, 0.04]); pano(18.85, 20, 3, 3.95, 0.12, [0.55, 0.44, 0.03]);
      if (s) return;
      const T = (t, u, y, q, h, col, ancho) => O.texto(F, t, U(u), y, v + q, h, col, ancho, 0.2), azul = [0.03, 0.12, 0.30], letraRoja = [0.62, 0.10, 0.05];
      T('COCA-COLA', 0.9, 4.2, 0.17, 0.26, C.blanco, 1.2); T('MINIMARKET', 0.9, 3.58, 0.17, 0.1, C.blanco, 1.2); T('ESQUINA DE MARCE', 0.9, 3.36, 0.17, 0.15, C.blanco, 1.4); T('ESQUINA DE MARCE', 2, 2.1, 1.28, 0.18, C.blanco, 2.6); T('ESQUINA DE MARCE', 6.25, 2.1, 1.28, 0.18, C.blanco, 2.6); T('CONFITERIA HELADERIA', 6.5, 3.4, 0.13, 0.2, C.blanco, 2.2);
      T('SALON', 9.95, 2.69, 0.13, 0.24, [0.52, 0.40, 0.33], 1); T('FRANCISCO', 11.3, 2.69, 0.13, 0.24, [0.52, 0.40, 0.33], 1.35); T('CASA', 14.05, 3.6, 0.15, 0.18, azul, 0.7); T('ABERTURA', 14.05, 3.35, 0.15, 0.18, azul, 0.8); O.vara(F.p3(U(13.52), 3.25, v + 0.15), F.p3(U(13.52), 3.75, v + 0.15), 0.035, azul); O.vara(F.p3(U(13.52), 3.66, v + 0.15), F.p3(U(13.52), 3.84, v + 0.15), 0.09, azul, 5);
      T('CHAPAS LLAVES', 13.8, 2.08, 1.28, 0.23, C.blanco, 3); T('LIBRERIA JUGUETERIA', 16.45, 3.65, 0.15, 0.2, letraRoja, 2.8); T('M & S', 16.45, 3.33, 0.15, 0.26, letraRoja, 1); T('REGALOS', 16.45, 3.08, 0.15, 0.15, letraRoja, 1); T('RHEIN', 19.42, 3.22, 0.15, 0.22, C.negro, 0.95); T('LIBRERIA', 17.9, 2.08, 1.28, 0.23, C.blanco, 2);
      yield;
      for (const [u, y] of [[8.75, 3.75], [10.3, 4.02], [12.3, 3.75], [3.95, 5.1]]) { bloque(u - 0.38, u + 0.38, y - 0.28, y + 0.28, 0.06, 0.4, [0.48, 0.48, 0.46]); O.quad(F.p3(U(u - 0.28), y - 0.22, v + 0.41), F.p3(U(u + 0.14), y - 0.22, v + 0.41), F.p3(U(u + 0.14), y + 0.22, v + 0.41), F.p3(U(u - 0.28), y + 0.22, v + 0.41), [0.12, 0.12, 0.12]); } // equipos de aire
      const raya = (p, col) => { for (let i = 1; i < p.length; i++) O.vara(F.p3(U(p[i - 1][0]), p[i - 1][1], v + 0.07), F.p3(U(p[i][0]), p[i][1], v + 0.07), 0.022, col, 3); }; // rayados
      const firma = (u, y, an, al, n) => { const p = []; for (let i = 0; i <= n * 8; i++) { const t = i / 8, e = t * Math.PI * 2; p.push([u + (an * t) / n + Math.sin(e) * an * 0.09, y + al * (0.5 - 0.42 * Math.cos(e) * (0.75 + 0.25 * Math.sin(t * 2.3)))]); } raya(p, [0.42, 0.42, 0.40]); };
      firma(21.5, 0.6, 3, 1.35, 6); firma(22.2, 1.75, 1.6, 0.5, 5); firma(8.05, 0.6, 1, 1, 2); firma(12.05, 0.5, 0.35, 0.7, 2); firma(20.1, 0.5, 0.7, 0.9, 2);
      baranda(O, d, [13303.5, 50977.9], -2.4, 10, 31, FIERRO_VERDE);
      { // un puesto de ropa con lonas azules, junto a la esquina: está en las fotos de 2024 y 2025; hay más, que aquí no caben
        const a = -4, b = -0.5, g = O.suelo(...F.p(U(-2.2), v + 1.2)), L = (x, y, z) => F.p3(U(x), g + y, v + z), lona = [0.02, 0.10, 0.42], K = [0.5, 2.1];
        O.solidos.push({ p: F.rect(U(a), U(b), v + K[0], v + K[1]), hoyos: [], y: g + 2.3 }); O.quad(L(a - 0.1, 2.3, K[1] + 0.3), L(b + 0.1, 2.3, K[1] + 0.3), L(b + 0.1, 2.45, K[0] - 0.1), L(a - 0.1, 2.45, K[0] - 0.1), lona);
        O.quad(L(a, 0.2, K[1]), L(-2.4, 0.2, K[1]), L(-2.4, 1.3, K[1]), L(a, 1.3, K[1]), [0.42, 0.02, 0.025]); O.quad(L(a, 1.3, K[1]), L(-2.4, 1.3, K[1]), L(-2.4, 2.3, K[1]), L(a, 2.3, K[1]), [0.03, 0.17, 0.42]);
        O.quad(L(-2.4, 1, K[1] + 0.1), L(b, 0.95, K[1] + 0.15), L(b + 0.1, 2.3, K[1] + 0.3), L(-2.4, 2.3, K[1] + 0.3), lona);
        for (const e of [a, b]) O.quad(L(e, 0.7, K[0]), L(e, 0.7, K[1]), L(e, 2.4, K[1]), L(e, 2.4, K[0]), lona); O.quad(L(a, 0.2, K[0]), L(b, 0.2, K[0]), L(b, 2.4, K[0]), L(a, 2.4, K[0]), lona);
        [[-2.2, [0.45, 0.45, 0.42]], [-1.85, [0.05, 0.05, 0.06]], [-1.5, [0.42, 0.03, 0.05]], [-1.15, [0.12, 0.30, 0.28]], [-0.8, [0.50, 0.42, 0.12]]].forEach(([u, col]) => O.quad(L(u, 0.4, K[1] - 0.05), L(u + 0.3, 0.4, K[1] - 0.05), L(u + 0.3, 1, K[1] - 0.05), L(u, 1, K[1] - 0.05), col));
      }
    },
  },
  // Metro Presidente Pedro Aguirre Cerda (Línea 6): caja gris baja con la entrada metida en la esquina, reja negra y toldos de ambulantes en
  // la vereda, como en dos fotos de Mapillary. La planta y la reja son de OpenStreetMap; el alto (±0,5 m) y el fondo son supuestos.
  metropac: {
    n: 'Metro Presidente Pedro Aguirre Cerda', nota: 'Línea 6', dudoso: true,
    *forma(O, d, s) {
      const P = (x, z) => [x - d.x0, z - d.z0], F = { p: P, p3: (x, y, z) => [x - d.x0, y, z - d.z0], rect: (a, b, e, g) => [P(a, g), P(b, g), P(b, e), P(a, e)] };
      const gris = [0.175, 0.18, 0.18], canto = [0.125, 0.13, 0.132], hondo = [0.018, 0.02, 0.022], fierro = [0.016, 0.017, 0.019], X0 = 12498.5, X1 = 12517.2, Z0 = 47500.5, Z1 = 47534.1, U = X1 - 7.5, W = Z1 - 8;
      O.caja(F, X0, X1, Z0, W, 0, 3.5, gris); O.caja(F, X0, U, W, Z1, 0, 3.5, gris); O.caja(F, X0 - 0.15, X1 + 0.15, Z0 - 0.15, Z1 + 0.15, 3.4, 5, canto, { solido: false });
      O.caja(F, X1 - 0.7, X1 - 0.1, Z1 - 0.7, Z1 - 0.1, 0, 3.4, canto);
      for (const [a, b, c] of [[P(U + 0.4, W + 0.04), P(X1 - 0.8, W + 0.04), 1], [P(U + 0.04, W + 0.4), P(U + 0.04, Z1 - 0.6), 1]]) O.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 3, b[1]], [a[0], 3, a[1]], hondo); // la bajada, a oscuras
      for (const [a, b, e, g] of [[X1, 12524, 47495.5, 47533.6], [12490.8, X1, 47494, Z0], [12490.8, X0, Z0, 47534.6], [U, X1, W, 47534.6]]) { // el patio pavimentado, siguiendo el suelo
        const n = Math.ceil((b - a) / 2), m = Math.ceil((g - e) / 2), V = (i, k) => { const q = P(a + (b - a) * i / n, e + (g - e) * k / m); return [q[0], O.suelo(q[0], q[1]) + 0.07, q[1]]; };
        for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) O.quad(V(i, k + 1), V(i + 1, k + 1), V(i + 1, k), V(i, k), [0.17, 0.165, 0.155]);
      } // sin letrero en la caja: el nombre va en el poste de la vereda
      yield;
      O.reja([P(12517, 47534.7), P(12490.9, 47534.8), P(12490.3, 47493.7), P(12521.8, 47493), P(12524.6, 47495.8), P(12524.2, 47526.5)], 0, 2.6, fierro);
      if (s) return;
      for (const [x, z, col] of [[12527.2, 47529.2, [0.055, 0.075, 0.05]], [12527, 47524.6, [0.16, 0.165, 0.17]], [12518.8, 47537.6, [0.055, 0.075, 0.05]]]) { // toldos plegables y su mesa con cajas
        const y = O.suelo(...P(x, z)), T = { p: F.p, rect: F.rect, p3: (a, h, b) => [a - d.x0, h + y, b - d.z0] };
        for (const a of [-1.4, 1.4]) for (const b of [-1.4, 1.4]) O.vara(T.p3(x + a, 0, z + b), T.p3(x + a, 2.15, z + b), 0.03, C.grisClaro);
        O.cuatroAguas(T, x - 1.45, x + 1.45, z - 1.45, z + 1.45, 2.05, 0.85, col, { alero: 0.08 });
        for (const e of [-1.5, 1.5]) { O.quad(T.p3(x - 1.5, 1.8, z + e), T.p3(x + 1.5, 1.8, z + e), T.p3(x + 1.5, 2.08, z + e), T.p3(x - 1.5, 2.08, z + e), col); O.quad(T.p3(x + e, 1.8, z - 1.5), T.p3(x + e, 1.8, z + 1.5), T.p3(x + e, 2.08, z + 1.5), T.p3(x + e, 2.08, z - 1.5), col); }
        O.caja(F, x - 1.1, x + 0.2, z - 1, z + 1, y + 0.7, y + 0.78, [0.30, 0.06, 0.05], { solido: false }); O.solidos.push({ p: F.rect(x - 1.1, x + 0.2, z - 1, z + 1), hoyos: [], y: y + 0.8 });
        for (const [a, b, c, h] of [[-0.8, -0.6, 0.35, 0.3], [-0.3, 0.1, 0.4, 0.22], [-0.8, 0.6, 0.3, 0.34]]) O.caja(F, x + a, x + a + c, z + b, z + b + c, y + 0.78, y + 0.78 + h, [0.42, 0.40, 0.36], { solido: false });
        for (const b of [-0.8, 0.8]) O.vara(T.p3(x - 0.45, 0, z + b), T.p3(x - 0.45, 0.7, z + b), 0.05, fierro);
      }
    },
  },
  // El ex Hospital Ochagavía, «el Elefante Blanco», hoy oficinas y locales. Como se ve en las fotos de su recuperación y de sus oficinas en
  // arriendo: placa de acero corten, torre A de 10 pisos (por Ángel Guarello, escalera fucsia) y B de 9 (por La Marina, morada), en hormigón
  // a la vista con cajones de vidrio, y al medio la torre de ascensores de corten con el logo. Pisos, de su ficha; medidas, a ojo.
  ochagavia: {
    n: 'Núcleo Ochagavía', nota: 'el Elefante Blanco', dudoso: true,
    *forma(O, d, s) {
      const corten = [0.088, 0.041, 0.027], oscuro = [0.052, 0.027, 0.019], horm = [0.46, 0.45, 0.42], sucio = [0.30, 0.29, 0.265], cristal = [0.075, 0.12, 0.13], opaco = [0.40, 0.46, 0.46], Y = 12, c = centroDe(d.o);
      O.prisma(d.o, 0, 4, [0.05, 0.055, 0.055], { est: VIDRIO, H: 4, techo: null }); O.prisma(d.o, 4, Y, corten, { est: LAMAS, techo: [0.33, 0.32, 0.29], solido: false }); // primer piso de locales; la terraza es de gravilla
      O.solidos.at(-1).y = Y; O.faja(d.o, 3.8, 4.4, 0.25, horm); O.faja(d.o, Y - 0.3, Y + 0.7, 0.2, horm);
      const cA = centroDe(d.p.och_t2), cB = centroDe(d.p.och_t1), medio = [(cA[0] + cB[0]) / 2, (cA[1] + cB[1]) / 2];
      for (const [id, H, color] of [['och_t2', 33.4, [0.50, 0.022, 0.085]], ['och_t1', 30, [0.085, 0.055, 0.30]]]) {
        const p = d.p[id], F = marco(p, 300), w = F.W / 2, v = F.D / 2, P = 3.5;
        O.prisma(p, Y, H, cristal, { est: VIDRIO, H: P, techo: horm, solido: false });
        for (let y = Y + P; y < H - 1; y += P) O.faja(p, y - 0.45, y + 0.35, 0.18, horm);
        O.faja(p, Y, Y + 0.8, 0.2, sucio); O.faja(p, H, H + 0.45, 1.5, horm); // la losa del techo vuela sobre el último piso, que es todo vidrio
        yield;
        if (!s) for (const e of [-1, 1]) { // cajones de vidrio opaco, uno por medio, por los cuatro lados
          for (let u = -w + 2.4; u <= w - 2; u += 5.2) { O.caja(F, u - 1.05, u + 1.05, e > 0 ? v : -v - 1, e > 0 ? v + 1 : -v, Y + 1.4, H - P - 0.2, opaco, { est: VIDRIO, H: P, techo: horm, solido: false }); }
          for (let k = -v + 2.4; k <= v - 2; k += 5.2) O.caja(F, e > 0 ? w : -w - 1, e > 0 ? w + 1 : -w, k - 1.05, k + 1.05, Y + 1.4, H - P - 0.2, opaco, { est: VIDRIO, H: P, techo: horm, solido: false });
        }
        yield;
        // la escalera de hormigón, por fuera, en la esquina que da a la terraza: un antepecho de color en cada piso
        const dx = medio[0] - F.cx, dz = medio[1] - F.cz, eu = dx * F.tx + dz * F.tz > 0 ? 1 : -1, ev = dx * F.nx + dz * F.nz > 0 ? 1 : -1, largo = Math.abs(dx * F.tx + dz * F.tz) > Math.abs(dx * F.nx + dz * F.nz);
        const caja = (a, b, q, r, y0, y1, col) => { // a, b: a lo largo del muro desde la esquina; q, r: hacia afuera
          const lado = largo ? [eu * (w + q), eu * (w + r), ev * (v - a), ev * (v - b)] : [eu * (w - a), eu * (w - b), ev * (v + q), ev * (v + r)];
          O.caja(F, Math.min(lado[0], lado[1]), Math.max(lado[0], lado[1]), Math.min(lado[2], lado[3]), Math.max(lado[2], lado[3]), y0, y1, col, { solido: false });
        };
        const punto = (a, q, y) => (largo ? F.p3(eu * (w + q), y, ev * (v - a)) : F.p3(eu * (w - a), y, ev * (v + q)));
        caja(-0.6, 9.4, 0.02, 0.15, Y, H - 0.4, oscuro);
        for (let y = Y + 1, n = 0; y < H - 2; y += P, n++) {
          caja(-0.4, 9, 2.7, 3.0, y, y + 1.25, color); caja(-0.4, 0, 1.2, 3.0, y, y + 1.25, color); caja(8.6, 9, 1.2, 3.0, y, y + 1.25, color); caja(-0.4, 9, 1.2, 2.7, y - 0.05, y + 0.12, sucio);
          if (!s) { O.vara(punto(1.5, 0, y - 0.35), punto(1.5, 3.3, y - 0.35), 0.24, sucio, 4); O.vara(punto(7.2, 0, y - 0.35), punto(7.2, 3.3, y - 0.35), 0.24, sucio, 4); if (y + P < H - 2) O.vara(n % 2 ? punto(1, 1.4, y + 0.1) : punto(8, 1.4, y + 0.1), n % 2 ? punto(8, 1.4, y + P) : punto(1, 1.4, y + P), 0.32, sucio, 4); }
        }
        yield;
      }
      { // torre de ascensores: dos hojas de corten con una franja de persianas entre medio y un costado de hormigón
        const F = marco(d.p.och_t1, 300), q = [medio[0] - F.cx, medio[1] - F.cz], u = q[0] * F.tx + q[1] * F.tz, v = q[0] * F.nx + q[1] * F.nz, H = 41;
        O.caja(F, u - 4, u + 4, v - 6.5, v + 6.5, Y - 0.2, H, corten, { techo: horm, solido: false }); O.caja(F, u - 3.6, u + 3.6, v - 9.6, v - 6.5, Y - 0.2, H - 1.2, horm, { solido: false });
        for (const e of [-1, 1]) { const x = u + e * 4; O.caja(F, Math.min(x, x + e * 0.12), Math.max(x, x + e * 0.12), v - 1.1, v + 1.1, Y, H - 2.4, oscuro, { est: LAMAS, solido: false }); for (const g of [-1.25, 1.25]) O.caja(F, Math.min(x, x + e * 0.4), Math.max(x, x + e * 0.4), v + g - 0.14, v + g + 0.14, Y, H + 0.4, horm, { solido: false }); }
        if (!s) for (let y = Y + 2.4; y < H - 6; y += 3.5) for (const e of [-1, 1]) { const x = u + e * 3.62; O.quad(F.p3(x, y, v - 8.6), F.p3(x, y, v - 7.6), F.p3(x, y + 1, v - 7.6), F.p3(x, y + 1, v - 8.6), C.oscuro); }
        yield;
        // el logo, en la cara que mira a Club Hípico: cuatro barras de color y el nombre
        const L = marco([F.p(u - 4, v - 6.5), F.p(u + 4, v - 6.5), F.p(u + 4, v + 6.5), F.p(u - 4, v + 6.5)], 300), z = L.D / 2 + 0.14;
        for (const [k, col, y0, y1] of [[-1.35, [0.42, 0.10, 0.36], 34.6, 37], [-0.45, [0.05, 0.36, 0.48], 33.8, 36.2], [0.45, [0.22, 0.46, 0.10], 34.2, 36.8], [1.35, [0.72, 0.26, 0.05], 35.2, 39]]) O.quad(L.p3(k - 0.42, y0, z), L.p3(k + 0.42, y0, z), L.p3(k + 0.42, y1, z), L.p3(k - 0.42, y1, z), col, { luz: 0.15 });
        O.texto(L, 'NÚCLEO', 0, 32.4, z, 1.1, C.blanco, L.W - 1.2, 0.3); O.texto(L, 'OCHAGAVÍA', 0, 31.2, z, 0.85, C.blanco, L.W - 1.2, 0.3);
      }
      yield;
      // la entrada: el patio que se mete en la placa por Club Hípico
      const q = (x, z) => d.o.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? p : m)), ox = 12281.4 - d.x0, oz = 49035.4 - d.z0;
      const F = muroDe(q(11.5 + ox, -41.3 + oz), q(2.5 + ox, -24.6 + oz), [60 + ox, 0 + oz]), w = F.W / 2;
      O.quad(F.p3(-w + 0.5, 0, 0.08), F.p3(w - 0.5, 0, 0.08), F.p3(w - 0.5, 3.8, 0.08), F.p3(-w + 0.5, 3.8, 0.08), C.vidrio, { k: VIDRIO + 32 * 9, L: F.W, luz: 0.4, uv: [[0, 0], [F.W, 0], [F.W, 3.8], [0, 3.8]] });
      O.caja(F, -w + 0.3, w - 0.3, 0, 3.4, 4.2, 4.7, C.negro, { solido: false });
      O.texto(F, 'NÚCLEO OCHAGAVÍA', 0, 6.6, 0.4, 1.1, C.blanco, w * 2 - 2, 0.3);
      if (!s) for (const u of [-w + 1, w - 1]) { const [x, z] = F.p(u, 3.1); O.vara([x, -O.pie, z], [x, 4.2, z], 0.18, C.grisClaro, 8); O.solidos.push({ c: [x, z], r: 0.2, y: 4.2 }); }
    },
  },
  // Mall, tres torres y la Gran Torre. Alturas de OpenStreetMap: 30, 36 y 41 m la placa; 45, 50, 109 y 300 m las torres.
  costanera: {
    n: 'Costanera Center', nota: 'Gran Torre, 300 m',
    *forma(O, d, s) {
      const piedra = [0.50, 0.49, 0.46], cristal = [0.05, 0.075, 0.09], P = (id) => simplifica(d.p[id], s ? 2 : 0.6), mall = s ? simplifica(d.o, 2.5) : d.o;
      O.prisma(mall, 0, 7, cristal, { est: VIDRIO, H: 7, techo: null }); O.prisma(mall, 7, 24, piedra, { est: LAMAS, techo: null, solido: false }); O.prisma(mall, 24, 30, cristal, { est: VIDRIO, H: 3, techo: C.hormigonClaro, solido: false });
      O.solidos.at(-1).y = 30; O.faja(mall, 6.7, 7.5, 0.7, C.blanco); O.faja(mall, 29.7, 30.6, 0.5, C.blanco);
      yield;
      O.prisma(P('cc_p41'), 30, 41, piedra, { est: LAMAS, techo: C.hormigonClaro, solido: false }); O.prisma(P('cc_p36'), 30, 36, [0.03, 0.16, 0.20], { est: VIDRIO, H: 3, techo: [0.03, 0.18, 0.23], solido: false }); // el lucernario turquesa
      for (const [id, h] of [['cc_t1', 45], ['cc_t3', 50], ['cc_t4', 109]]) { O.prisma(P(id), 0, h, cristal, { est: VIDRIO, H: 3.8, techo: C.grisClaro }); O.faja(P(id), h - 0.4, h + 1.2, 0.3, C.grisClaro); yield; }
      // la Gran Torre: se afina de a poco y termina en una corona calada
      const T = simplifica(d.p.cc_torre, s ? 1.2 : 0.4), c = centroDe(T), a = (f) => T.map(([x, z]) => [c[0] + (x - c[0]) * f, c[1] + (z - c[1]) * f]);
      const cuerpo = (y0, f0, y1, f1, col, est, H) => { const p = a(f0), q = a(f1); let u = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length, l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]); O.quad([p[i][0], y0, p[i][1]], [p[j][0], y0, p[j][1]], [q[j][0], y1, q[j][1]], [q[i][0], y1, q[i][1]], col, { k: est + 32 * Math.round(H * 2), L: 60, uv: [[u, y0], [u + l, y0], [u + l, y1], [u, y1]] }); u += l; } };
      cuerpo(-O.pie, 1, 90, 0.98, [0.055, 0.085, 0.105], VIDRIO, 4); cuerpo(90, 0.98, 180, 0.92, [0.055, 0.085, 0.105], VIDRIO, 4); cuerpo(180, 0.92, 262, 0.81, [0.055, 0.085, 0.105], VIDRIO, 4);
      O.plano(a(0.8), 262, C.gris); cuerpo(262, 0.81, 288, 0.70, C.grisClaro, s ? LAMAS : CELOSIA, 0); cuerpo(288, 0.70, 300, 0.60, C.grisClaro, s ? LAMAS : CELOSIA, 0);
      O.solidos.push({ p: T, hoyos: [], y: 262 });
      if (!s) for (let i = 0; i < T.length; i++) { const f = [[1, 0], [0.98, 90], [0.92, 180], [0.81, 262], [0.7, 288], [0.6, 300]].map(([k, y]) => { const q = a(k)[i]; return [q[0], y, q[1]]; }); for (let k = 1; k < f.length; k++) O.vara(f[k - 1], f[k], 0.22, C.grisClaro, 3); }
      yield;
      // la entrada del nororiente, donde paran las micros
      const q = (x, z) => d.o.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? p : m)), ox = 17932 - d.x0, oz = 40811 - d.z0;
      const F = muroDe(q(24 + ox, -113 + oz), q(67 + ox, -89 + oz), [ox, oz]);
      O.caja(F, -11, 11, 0, 1.2, 0, 17, cristal, { est: VIDRIO, H: 4, techo: C.blanco }); O.caja(F, -12, 12, 0, 6, 5.2, 5.8, C.blanco, { solido: false });
      const g = O.suelo(...F.p(0, 1.6));
      O.quad(F.p3(-5, g, 1.28), F.p3(5, g, 1.28), F.p3(5, g + 3.2, 1.28), F.p3(-5, g + 3.2, 1.28), [0.16, 0.15, 0.12], { luz: 0.6 }); // las puertas, con la luz de adentro
      O.letrero(F, 'COSTANERA CENTER', 0, 12.6, 1.4, 1.7, C.blanco, C.oscuro, 21);
      if (!s) { for (const u of [-3, -1, 1, 3]) O.vara(F.p3(u, g, 1.35), F.p3(u, g + 3.2, 1.35), 0.05, C.grisClaro); for (const u of [-11, 11]) { const [x, z] = F.p(u, 5.5); O.vara([x, -O.pie, z], [x, 5.2, z], 0.2, C.blanco, 8); O.solidos.push({ c: [x, z], r: 0.22, y: 5.2 }); } }
    },
  },
};
