// Lugares del modo historia y el Costanera Center, con el mismo formato que hitos_fichas.js. La planta es de OpenStreetMap; las formas,
// alturas y colores son supuestos, salvo las alturas del Costanera Center, que vienen en el mapa.
import { C, VIDRIO, FRANJAS, LAMAS, CELOSIA, marco, pared, simplifica, centroDe } from './hitos_formas.js';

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

export const HISTORIA = {
  copadavila: { n: 'Copa de agua', nota: 'Pedro Aguirre Cerda', dudoso: true, *forma(O, d, s) { yield* copa(O, s, { fuste: 3, alto: 19, copa: 5.6, H: 6.5, az: 115 }); } },
  copasantaolga: { n: 'Copa de Agua Santa Olga', nota: 'Lo Espejo', dudoso: true, *forma(O, d, s) { yield* copa(O, s, { fuste: 4, alto: 24, copa: 9, H: 8, az: 90 }); } },
  palestro: {
    n: 'Plaza Mario Palestro', nota: 'Pedro Aguirre Cerda',
    *forma(O, d, s) {
      const F = marco(d.o, 105), w = F.W / 2 - 0.4, v = F.D / 2 - 0.4, y = 0.1, losa = F.rect(-w, w, -v, v);
      O.prisma(losa, 0, y, [0.36, 0.35, 0.32], { solido: false }); O.pisos.push({ p: losa, y });
      if (s) return;
      // los senderos claros y los tres pisos de caucho con sus juegos siguen el terreno
      const piso = (p, col, alza) => { const c = centroDe(p), h = ([x, z]) => [x, O.suelo(x, z) + alza, z]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = 6; for (let k = 0; k < n; k++) { const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = q(k / n), w = q((k + 1) / n), m = (r) => [(r[0] + c[0]) / 2, (r[1] + c[1]) / 2]; O.quad(h(u), h(w), h(m(w)), h(m(u)), col); O.quad(h(m(u)), h(m(w)), h(c), h(c), col); } } };
      for (const id of ['palestro_n', 'palestro_e']) piso(d.p[id], [0.33, 0.30, 0.245], 0.07);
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
  // El ex Hospital Ochagavía, «el Elefante Blanco»: una placa larga y dos bloques altos, hoy oficinas y locales.
  ochagavia: {
    n: 'Núcleo Ochagavía', nota: 'el Elefante Blanco', dudoso: true,
    *forma(O, d, s) {
      const claro = [0.54, 0.54, 0.52], c = centroDe(d.o);
      O.prisma(d.o, 0, 12, claro, { est: FRANJAS, H: 4, techo: C.gris }); O.faja(d.o, 11.7, 13, 0.35, C.blanco);
      for (const [i, id] of ['och_t1', 'och_t2'].entries()) {
        const t = d.p[id], F = marco(t, 300), w = F.W / 2, v = F.D / 2, techo = i ? C.blanco : C.gris;
        O.prisma(t, 12, 36, claro, { est: FRANJAS, H: 3.43, techo, solido: false }); O.faja(t, 35.6, 37, 0.4, C.blanco);
        yield;
        if (i) O.cuatroAguas(F, -w, w, -v, v, 37, 3.2, C.blanco, { arriba: 7 }); // el techo blanco con su lucarna, como se ve desde el aire
        O.caja(F, -6, 6, -6, 6, i ? 39 : 36, i ? 41.2 : 38.4, C.vidrio, { est: VIDRIO, H: 2.4, techo: C.vidrio, solido: false });
        if (!s) for (const e of [-1, 1]) for (let u = -w + 0.6; u <= w; u += 7.1) O.vara(F.p3(u, 12, e * (v + 0.25)), F.p3(u, 36, e * (v + 0.25)), 0.28, C.blanco, 4); // pilares a la vista
      }
      yield;
      // la entrada: el patio que se mete en la placa por Club Hípico
      const q = (x, z) => d.o.reduce((m, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(m[0] - x, m[1] - z) ? p : m)), ox = 12281.4 - d.x0, oz = 49035.4 - d.z0;
      const F = muroDe(q(11.5 + ox, -41.3 + oz), q(2.5 + ox, -24.6 + oz), [60 + ox, 0 + oz]), w = F.W / 2;
      O.quad(F.p3(-w + 0.5, 0, 0.08), F.p3(w - 0.5, 0, 0.08), F.p3(w - 0.5, 4.2, 0.08), F.p3(-w + 0.5, 4.2, 0.08), C.vidrio, { k: VIDRIO + 32 * 9, L: F.W, luz: 0.4, uv: [[0, 0], [F.W, 0], [F.W, 4.2], [0, 4.2]] });
      O.caja(F, -w + 0.3, w - 0.3, 0, 3.4, 4.2, 4.7, C.blanco, { solido: false });
      O.letrero(F, 'NÚCLEO OCHAGAVÍA', 0, 6.3, 0.3, 1.1, C.gris, C.blanco, w * 2 - 1);
      if (!s) for (const u of [-w + 1, w - 1]) { const [x, z] = F.p(u, 3.1); O.vara([x, -O.pie, z], [x, 4.2, z], 0.18, C.grisClaro, 8); O.solidos.push({ c: [x, z], r: 0.2, y: 4.2 }); }
      const G = pared(d.o, 300); O.texto(G, 'NÚCLEO OCHAGAVÍA', 0, 9.2, 0.5, 1.9, C.oscuro, 34, 0.45);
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
