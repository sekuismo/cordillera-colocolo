// Una ficha por lugar emblemático. La posición y el contorno son de OpenStreetMap (data/hitos/); la forma, los colores y las
// alturas son supuestos: cómo se recuerda cada edificio. dudoso: se hizo la versión sobria porque no hay certeza del detalle.
// forma(O, d, s): O, la obra (hitos_formas.js); d, los contornos relativos al lugar; s, versión simple de lejos.
import {
  C, LISO, VENTANAS, VIDRIO, ARCOS, ALTAS, FRANJAS, LAMAS, LADRILLO, SILLAR, HOJAS, COBRE, CELOSIA, TEJA, OJIVAS,
  marco, pared, radial, graderia, marquesina, torreLuz, centroDe, simplifica, adentro, cod,
} from './hitos_formas.js';

const TAU = Math.PI * 2;
const planta = (d, s, tol = 2.5) => (s ? simplifica(d.o, tol) : d.o);

// ---------- estadios ----------
function* estadio(O, d, s, { n = 64, alto, asiento, muro, estMuro = VENTANAS, Hm = 4, accesos = [20, 110, 200, 290], yIn = 1.3, encoge = 1, abre_ = 1 }) {
  const hueco = d.i.reduce((a, b) => (b.length > (a?.length || 0) ? b : a), null);
  const c = centroDe(hueco || d.o), N = s ? 24 : n;
  const hacia = (p, f) => p.map(([x, z], i) => { const k = typeof f === 'function' ? f((i / p.length) * 360) : f; return [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]; });
  const fuera = hacia(radial(d.o, c, N), encoge), dentro = hueco ? hacia(radial(hueco, c, N), abre_) : hacia(fuera, 0.58);
  yield;
  graderia(O, fuera, dentro, { yIn, yOut: alto, color: asiento, muro, estMuro, Hm, accesos: s ? [] : accesos });
  yield;
  return { c, fuera, dentro };
}
const esquinas = (O, a, m = 8) => { // los cuatro puntos fuera del contorno, en las diagonales
  const f = radial(a.p, a.c, 8); return [1, 3, 5, 7].map((i) => { const [x, z] = f[i], l = Math.hypot(x - a.c[0], z - a.c[1]) || 1; return [x + ((x - a.c[0]) / l) * m, z + ((z - a.c[1]) / l) * m]; });
};
// Un nombre colgado por fuera del estadio, mirando hacia el rumbo g: delante de lo que más sobresale en ese ancho.
function nombreEn(O, p, c, g, texto, y, h, col, fondo, ancho) {
  const a = (g * Math.PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), tx = nz, tz = -nx;
  let v = 0; for (const [x, z] of radial(p, c, 360)) { const u = (x - c[0]) * tx + (z - c[1]) * tz, w = (x - c[0]) * nx + (z - c[1]) * nz; if (w > 0 && Math.abs(u) < ancho / 2) v = Math.max(v, w); }
  O.letrero({ p3: (u, yy, w) => [c[0] + tx * u + nx * (v + 0.5 + w), yy, c[1] + tz * u + nz * (v + 0.5 + w)] }, texto, 0, y, 0, h, fondo, col, ancho);
}

export const FICHAS = {
  nacional: {
    n: 'Estadio Nacional', nota: 'Ñuñoa',
    *forma(O, d, s) {
      const sector = (g, k) => (k === 2 ? C.blanco : (g > 60 && g < 120) || (g > 240 && g < 300) ? [0.30, 0.04, 0.035] : Math.floor((g + 15) / 30) % 2 ? [0.04, 0.10, 0.25] : C.hormigonClaro);
      const e = yield* estadio(O, d, s, { n: 72, alto: () => 17, asiento: sector, muro: C.blanco, estMuro: ALTAS, Hm: 8.6, accesos: [0, 90, 180, 270] });
      // la marquesina del poniente, sobre la tribuna, con sus apoyos
      marquesina(O, e.fuera, e.dentro, 232, 312, 24, { cubre: 0.55, sube: 1.2, col: C.blanco, postes: s ? 4 : 2, colPoste: C.blanco });
      // cornisa de arriba del anillo
      if (!s) for (let i = 0; i < e.fuera.length; i++) { const a = e.fuera[i], b = e.fuera[(i + 1) % e.fuera.length]; O.vara([a[0], 18.2, a[1]], [b[0], 18.2, b[1]], 0.45, C.blanco, 3); }
      yield;
      for (const [x, z] of esquinas(O, { p: d.o, c: e.c }, 5)) torreLuz(O, x, z, 48, e.c[0], e.c[1], { col: C.blanco, ancho: 11, simple: s });
      if (!s) {
        nombreEn(O, d.o, e.c, 282, 'ESTADIO NACIONAL', 13.5, 2.4, C.oscuro, C.blanco, 40);
        nombreEn(O, d.o, e.c, 282, 'JULIO MARTÍNEZ PRADANOS', 10.6, 1.1, C.oscuro, C.blanco, 34);
        yield;
        // la reja que rodea la explanada, con sus portones abiertos
        const f = radial(d.o, e.c, 64).map(([x, z]) => { const l = Math.hypot(x - e.c[0], z - e.c[1]); return [x + ((x - e.c[0]) / l) * 8, z + ((z - e.c[1]) / l) * 8]; });
        const libre = f.map(([x, z]) => (Math.hypot(x + d.x0 - 17456, z + d.z0 - 45985) < 7 ? [x + 6, z] : [x, z])); // ahí hay un memorial
        O.reja(libre, 0, 2.6, C.gris, { cerrada: true, huecos: [[0, 0.04], [0.22, 0.28], [0.47, 0.53], [0.72, 0.78], [0.96, 1]] });
      }
    },
  },
  monumental: {
    n: 'Estadio Monumental', nota: 'Macul',
    *forma(O, d, s) {
      // blanco y negro: los costados blancos con su franja negra; las galerías, de cemento con una franja blanca
      const asiento = (g, k) => ((g > 55 && g < 125) || (g > 235 && g < 305) ? (k === 1 ? C.negro : C.blanco) : k === 1 ? C.blanco : C.hormigon);
      const e = yield* estadio(O, d, s, { n: 64, encoge: (g) => (g > 330 || g < 45 ? 0.89 : 0.99), alto: (g) => (g > 60 && g < 120 ? 19 : g > 240 && g < 300 ? 16 : 12), asiento, muro: C.blanco, estMuro: LAMAS, accesos: [0, 70, 180, 250] });
      if (!s) { // la franja negra del borde
        for (let i = 0; i < e.fuera.length; i++) { const a = e.fuera[i], b = e.fuera[(i + 1) % e.fuera.length], g = ((i + 0.5) / e.fuera.length) * 360, y = g > 60 && g < 120 ? 20.2 : g > 240 && g < 300 ? 17.2 : 13.2; O.vara([a[0], y, a[1]], [b[0], y, b[1]], 0.6, C.negro, 3); }
      }
      marquesina(O, e.fuera, e.dentro, 252, 288, 21, { cubre: 0.3, col: C.blanco, borde: C.negro, postes: 3 });
      for (const [x, z] of esquinas(O, { p: d.o, c: e.c }, -5)) torreLuz(O, x, z, 46, e.c[0], e.c[1], { col: C.blanco, ancho: 12, simple: s });
      yield;
      if (!s) {
        nombreEn(O, d.o, e.c, 270, 'ESTADIO MONUMENTAL', 8.5, 2.6, C.blanco, C.negro, 46);
        nombreEn(O, d.o, e.c, 270, 'DAVID ARELLANO', 5.2, 1.5, C.blanco, C.negro, 30);
        nombreEn(O, d.o, e.c, 90, 'ESTADIO MONUMENTAL', 13, 2.6, C.blanco, C.negro, 46);
      }
    },
  },
  santalaura: {
    n: 'Estadio Santa Laura', nota: 'Independencia',
    *forma(O, d, s) {
      const e = yield* estadio(O, d, s, { n: 56, abre_: 1.08, alto: (g) => (g > 225 && g < 315 ? 13 : 9), asiento: (g, k) => (Math.floor(g / 18) % 2 ? C.rojo : C.amarillo), muro: C.hueso, estMuro: ARCOS, Hm: 6 });
      marquesina(O, e.fuera, e.dentro, 232, 308, 16.5, { cubre: 0.7, sube: 2, col: C.rojo, borde: C.amarillo, postes: 2, colPoste: C.hueso });
      for (const [x, z] of esquinas(O, { p: d.o, c: e.c }, -4)) torreLuz(O, x, z, 34, e.c[0], e.c[1], { ancho: 8, simple: s });
      if (!s) nombreEn(O, d.o, e.c, 270, 'SANTA LAURA', 8, 2, C.blanco, C.rojo, 30);
    },
  },
  sancarlos: {
    n: 'Claro Arena · San Carlos de Apoquindo', nota: 'Las Condes', dudoso: true,
    *forma(O, d, s) {
      const e = yield* estadio(O, d, s, { n: 60, alto: () => 15, asiento: (g, k) => (k === 1 ? C.blanco : C.azul), muro: C.grisClaro, estMuro: LAMAS });
      marquesina(O, e.fuera, e.dentro, 0, 360, 20, { cubre: 0.72, sube: 1.8, col: C.blanco, borde: C.azul, postes: 4, colPoste: C.blanco });
    },
  },
  florida: {
    n: 'Estadio Bicentenario de La Florida', nota: '', dudoso: true,
    *forma(O, d, s) {
      const e = yield* estadio(O, d, s, { n: 52, encoge: 0.965, alto: (g) => (g > 225 && g < 315 ? 12 : 8), asiento: (g, k) => (Math.floor(g / 20) % 2 ? C.azul : C.verde), muro: C.hormigonClaro, estMuro: FRANJAS, Hm: 3.5 });
      marquesina(O, e.fuera, e.dentro, 232, 308, 15, { cubre: 0.8, sube: 3, col: C.blanco, postes: 2 });
      for (const [x, z] of esquinas(O, { p: d.o, c: e.c }, -5)) torreLuz(O, x, z, 32, e.c[0], e.c[1], { ancho: 8, simple: s });
      if (!s) nombreEn(O, d.o, e.c, 270, 'ESTADIO BICENTENARIO', 6, 1.6, C.blanco, C.azul, 34);
    },
  },
  velodromo: {
    n: 'Velódromo Sergio Tormen', nota: 'Estadio Nacional',
    *forma(O, d, s) {
      const e = yield* estadio(O, d, s, { n: 52, alto: () => 6.5, asiento: (g, k) => (k === 1 ? C.hormigonClaro : C.hormigon), muro: C.hueso, estMuro: ALTAS, Hm: 5.5, accesos: [90, 270] });
      // la pista peraltada
      const n = e.dentro.length, hacia = ([x, z], f) => [e.c[0] + (x - e.c[0]) * f, e.c[1] + (z - e.c[1]) * f];
      for (let i = 0; i < n; i++) {
        const a = e.dentro[i], b = e.dentro[(i + 1) % n], a1 = hacia(a, 0.8), b1 = hacia(b, 0.8), g = (i / n) * 360;
        if (Math.abs(g - 90) < 8 || Math.abs(g - 270) < 8) continue;
        O.quad([a1[0], 0.08, a1[1]], [b1[0], 0.08, b1[1]], [b[0], 1.25, b[1]], [a[0], 1.25, a[1]], C.ocre);
        const a2 = hacia(a, 0.78), b2 = hacia(b, 0.78); O.quad([a2[0], 0.1, a2[1]], [b2[0], 0.1, b2[1]], [b1[0], 0.1, b1[1]], [a1[0], 0.1, a1[1]], C.celeste);
      }
      for (const [x, z] of esquinas(O, { p: d.o, c: e.c }, -4)) torreLuz(O, x, z, 24, e.c[0], e.c[1], { ancho: 6, simple: s });
    },
  },
  movistar: {
    n: 'Movistar Arena', nota: 'Parque O’Higgins',
    *forma(O, d, s) {
      const disco = d.p.w1095042909, c = centroDe(disco), r = Math.max(...disco.map(([x, z]) => Math.hypot(x - c[0], z - c[1]))), n = s ? 20 : 48;
      // el anillo de abajo sigue el contorno; el tambor y la cúpula rebajada van sobre el círculo
      O.prisma(planta(d, s), 0, 4.2, C.hormigonClaro, { est: VIDRIO, H: 4.2, techo: C.gris });
      O.torno(c[0], c[1], [[r, 4.1], [r, 15]], n, C.blanco, { est: LAMAS });
      O.torno(c[0], c[1], [[r, 15], [r + 2.2, 15.2], [r + 2.2, 16.6], [r - 0.5, 16.8]], n, C.grisClaro);
      yield;
      O.torno(c[0], c[1], [[r - 0.5, 16.8], [r * 0.85, 19.8], [r * 0.62, 22.4], [r * 0.35, 24.1], [0.3, 24.8]], n, C.zinc);
      if (!s) {
        for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, P = (rr, y) => [c[0] + Math.sin(a) * rr, y, c[1] + Math.cos(a) * rr]; O.vara(P(r + 0.7, -O.pie), P(r + 0.7, 15.2), 0.5, C.blanco, 4); O.vara(P(r - 0.5, 16.9), P(r * 0.62, 22.6), 0.18, C.blanco, 3); }
        O.torno(c[0], c[1], [[5, 24.3], [4.6, 26], [0.2, 26.6]], 16, C.blanco);
      }
    },
  },
  // ---------- parques y ciencia ----------
  fantasilandia: {
    n: 'Fantasilandia', nota: 'Parque O’Higgins',
    *forma(O, d, s) {
      // el suelo pavimentado del parque y el cierro, con la entrada al poniente
      O.plano(simplifica(d.o, 4), 0.05, [0.17, 0.15, 0.125]);
      const borde = simplifica(d.o, 2), c0 = centroDe(d.o);
      const entrada = radial(d.o, c0, 360)[270];
      if (!s) {
        for (let i = 0; i < borde.length; i++) {
          const a = borde[i], b = borde[(i + 1) % borde.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 6);
          for (let k = 0; k < n; k++) {
            const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], q = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n];
            if (Math.hypot((p[0] + q[0]) / 2 - entrada[0], (p[1] + q[1]) / 2 - entrada[1]) < 11 || Math.hypot((p[0] + q[0]) / 2 + d.x0 - 12638, (p[1] + q[1]) / 2 + d.z0 - 45543) < 6) continue; // la entrada, y donde pasa una calle
            O.muro(p, q, -O.pie, 2.4, [C.azul, C.amarillo, C.rojo, C.verde][(i + k) % 4], { est: LAMAS });
            O.solidos.push({ s: [p[0], p[1], q[0], q[1]], y: 2.6 });
          }
        }
        // el arco de la entrada
        const F = marco([[entrada[0], entrada[1] - 1], [entrada[0] + 1, entrada[1]], [entrada[0], entrada[1] + 1]], 270, true);
        for (const u of [-10, 10]) { O.caja(F, u - 1.3, u + 1.3, -1.3, 1.3, 0, 8, C.rojo); const [x, z] = F.p(u, 0); O.torno(x, z, [[2, 8], [0.1, 11.5]], 8, C.amarillo); }
        O.letrero(F, 'FANTASILANDIA', 0, 7.2, 1.35, 1.9, C.morado, C.amarillo, 20);
      }
      yield;
      // Montañas rusas sobre su trazado de OSM; las alturas son supuestas (sin dato): suben y bajan a lo largo.
      const colores = [C.rojo, C.amarillo, C.celeste, C.naranja, C.verde, C.morado];
      let k = 0;
      for (const j of d.j) {
        if (j.k !== 'track') continue;
        const col = colores[k % colores.length], fase = k * 1.7; k++;
        const pts = []; let largo = 0;
        for (let i = 1; i < j.p.length; i++) {
          const [ax, az] = j.p[i - 1], [bx, bz] = j.p[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / (s ? 17 : 4.5)));
          for (let q = i === 1 ? 0 : 1; q <= n; q++) pts.push([ax + ((bx - ax) * q) / n, az + ((bz - az) * q) / n, largo + (l * q) / n]);
          largo += l;
        }
        const tope = Math.min(34, 7 + largo * 0.09), y = (u) => 3.2 + (tope - 3.2) * Math.max(0, Math.sin((u / largo) * Math.PI * (largo > 150 ? 3 : 1) + (largo > 150 ? fase * 0.3 : 0))) ** 2 * (1 - 0.45 * (u / largo)) + 1.2 * Math.sin(u * 0.19 + fase);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          O.vara([a[0], y(a[2]), a[1]], [b[0], y(b[2]), b[1]], s ? 0.9 : 0.5, col, 3);
          if (!s) { O.vara([a[0], y(a[2]) - 0.7, a[1]], [b[0], y(b[2]) - 0.7, b[1]], 0.18, C.blanco, 3); if (i % 2) { O.vara([a[0], -O.pie, a[1]], [a[0], y(a[2]) - 0.6, a[1]], 0.2, C.grisClaro, 3); O.solidos.push({ c: [a[0], a[1]], r: 0.25, y: y(a[2]) }); } }
          else if (i % 4 === 1) O.vara([a[0], -O.pie, a[1]], [a[0], y(a[2]), a[1]], 0.45, C.grisClaro, 3);
        }
        yield;
      }
      const juego = (nombre) => d.j.find((j) => j.n === nombre);
      const en = (j) => (j ? centroDe(j.p) : null);
      // la torre de caída
      let p = en(juego('Xtreme Force'));
      if (p) {
        for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) O.vara([p[0] + dx, -O.pie, p[1] + dz], [p[0] + dx * 0.6, 46, p[1] + dz * 0.6], 0.25, C.blanco, 3);
        if (!s) for (let y = 4; y < 46; y += 4) O.torno(p[0], p[1], [[1.6, y], [1.6, y + 0.3]], 4, C.rojo, { giro: Math.PI / 4 });
        O.torno(p[0], p[1], [[3.4, 30], [3.4, 31.6], [1.5, 32]], 10, C.amarillo); O.torno(p[0], p[1], [[1.7, 46], [2.4, 47.5], [0.1, 50]], 8, C.rojo);
        O.solidos.push({ c: p, r: 2, y: 46 });
      }
      // el castillo encantado
      const cas = juego('Castillo Encantado');
      if (cas) {
        const F = marco(cas.p, 90);
        O.prisma(cas.p, 0, 9, C.grisClaro, { est: SILLAR, techo: C.pizarra });
        for (const [u, v, h] of [[-F.W / 2, F.D / 2, 17], [F.W / 2, F.D / 2, 15], [-F.W / 2, -F.D / 2, 14], [F.W / 2, -F.D / 2, 16], [0, F.D / 2, 21]]) {
          const [x, z] = F.p(u, v); O.torno(x, z, [[1.9, -O.pie], [1.9, h - 4]], s ? 4 : 8, C.hueso, { est: ALTAS, H: 4 }); O.torno(x, z, [[2.6, h - 4], [0.05, h + 2]], 8, C.morado);
        }
      }
      yield;
      // carruseles y sillas voladoras
      for (const j of s ? [] : d.j) {
        if (j.k !== 'carousel' && j.k !== 'swing_carousel') continue;
        const [x, z] = centroDe(j.p), alto = j.k === 'carousel' ? 4.6 : 11;
        O.vara([x, -O.pie, z], [x, alto + 1, z], 0.55, C.blanco, 6);
        O.torno(x, z, [[0.3, alto + 3], [5.4, alto], [5.4, alto - 0.9]], 14, C.rojo);
        O.torno(x, z, [[3.2, alto + 1.9], [5.5, alto + 0.05]], 14, C.amarillo, { giro: 0.22 });
        if (!s) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, X = x + Math.sin(a) * 4.6, Z = z + Math.cos(a) * 4.6; O.vara([X, alto - 0.8, Z], [X + Math.sin(a) * (j.k === 'carousel' ? 0 : 1.6), j.k === 'carousel' ? 0.4 : alto - 6, Z + Math.cos(a) * (j.k === 'carousel' ? 0 : 1.6)], 0.07, C.gris, 3); }
        O.solidos.push({ c: [x, z], r: j.k === 'carousel' ? 4.8 : 0.8, y: alto });
      }
      // el barco pirata
      p = en(juego('Barco Pirata'));
      if (p && !s) {
        const [x, z] = p;
        for (const dz of [-3.5, 3.5]) { O.vara([x - 6, -O.pie, z + dz], [x, 13, z + dz], 0.35, C.amarillo); O.vara([x + 6, -O.pie, z + dz], [x, 13, z + dz], 0.35, C.amarillo); }
        const perfil = [[-8, 6.4], [-5, 3.4], [-2, 2.4], [2, 2.4], [5, 3.4], [8, 6.4]];
        for (let i = 1; i < perfil.length; i++) for (const dz of [-2, 2]) O.quad([x + perfil[i - 1][0], perfil[i - 1][1], z + dz], [x + perfil[i][0], perfil[i][1], z + dz], [x + perfil[i][0], perfil[i][1] + 2, z + dz], [x + perfil[i - 1][0], perfil[i - 1][1] + 2, z + dz], C.madera);
        O.vara([x, 13, z - 3.5], [x, 13, z + 3.5], 0.3, C.gris); for (const dz of [-1.8, 1.8]) O.vara([x, 13, z + dz], [x, 5, z + dz], 0.15, C.gris, 3);
      }
      const monga = juego('Monga');
      if (monga) { O.prisma(monga.p, 0, 6, C.ladrilloOscuro, { techo: C.gris }); const F = marco(monga.p, 270); O.letrero(F, 'MONGA', 0, 4.3, F.D / 2 + 0.1, 1.2, C.negro, C.amarillo, 10); }
    },
  },
  planetario: {
    n: 'Planetario', nota: 'USACH',
    *forma(O, d, s) {
      O.prisma(planta(d, s, 1.5), 0, 7.5, C.hueso, { est: FRANJAS, H: 3.7, techo: C.gris });
      const b = d.p.w60776525, c = centroDe(b), r = Math.max(...b.map(([x, z]) => Math.hypot(x - c[0], z - c[1])));
      const n = s ? 14 : 36;
      O.torno(c[0], c[1], [[r + 0.4, 7.4], [r + 0.4, 10]], n, C.blanco);
      yield;
      O.cupula(c[0], c[1], 10, r, r * 0.92, C.zinc, { n, pasos: s ? 4 : 9 });
      if (!s) {
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; let ant = null; for (let k = 0; k <= 8; k++) { const t = (k / 8) * 1.52, p = [c[0] + Math.sin(a) * (r + 0.06) * Math.cos(t), 10 + r * 0.92 * Math.sin(t) + 0.05, c[1] + Math.cos(a) * (r + 0.06) * Math.cos(t)]; if (ant) O.vara(ant, p, 0.09, C.gris, 3); ant = p; } }
        const F = marco(d.o, 0);
        O.letrero(F, 'PLANETARIO', F.W * 0.22, 4.6, F.D / 2 + 0.15, 1.5, C.oscuro, C.blanco, 18);
      }
    },
  },
  historianatural: {
    n: 'Museo de Historia Natural', nota: 'Quinta Normal',
    *forma(O, d, s) {
      const p = planta(d, s, 1.5), F = marco(d.o, 90);
      O.prisma(p, 0, 12.5, C.hueso, { est: ARCOS, H: 6, techo: C.grisClaro, hoyos: s ? [] : d.i, pretil: 0.9 });
      if (!s) { O.faja(p, 5.9, 6.3, 0.35, C.blanco); O.faja(p, 12.3, 12.9, 0.55, C.blanco); O.faja(p, 0, 1.1, 0.2, C.piedra); }
      yield;
      // el pórtico: seis columnas, frontón y escalinata
      const v = F.D / 2;
      O.caja(F, -11, 11, v - 2, v + 0.6, 0, 15.5, C.hueso, { est: ARCOS, H: 7 });
      O.columnas(F, -9.5, 9.5, v + 2.4, 1.3, 12, 6, 0.75, C.blanco, { lados_: s ? 5 : 10 });
      O.caja(F, -11, 11, v + 0.6, v + 3.5, 13.6, 15.5, C.blanco, { solido: false });
      O.fronton(F, -11.6, 11.6, v + 3.6, 15.5, 4.2, 4.5, C.blanco);
      O.escalinata(F, -10.5, 10.5, v + 0.6, 1.3, C.piedra, 0.6);
      if (!s) O.texto(F, 'MUSEO DE HISTORIA NATURAL', 0, 14.5, v + 3.62, 0.85, C.oscuro, 20);
    },
  },
  artequin: {
    n: 'Museo Artequin', nota: 'Pabellón de París de 1889',
    *forma(O, d, s) {
      const F = marco(d.o, 90), hierro = [0.05, 0.16, 0.22], c = centroDe(d.o);
      O.prisma(d.o, 0, 8, hierro, { est: COBRE, H: 4, techo: C.zinc });
      O.faja(d.o, 7.6, 8.5, 0.45, C.oro);
      if (!s) { O.faja(d.o, 3.8, 4.15, 0.25, C.rojo); O.faja(d.o, 0, 0.9, 0.2, C.ladrillo); }
      yield;
      // tambor y cúpula central, y una cupulita en cada esquina
      O.torno(c[0], c[1], [[6.2, 8], [6.2, 11.5]], 8, C.celeste, { est: ALTAS, H: 3.5, giro: TAU / 16 });
      O.cupula(c[0], c[1], 11.5, 6.6, 6.4, C.azul, { n: s ? 8 : 16, linterna: 1.3, colLinterna: C.oro });
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, z] = F.p(u * (F.W / 2 - 3.2), v * (F.D / 2 - 3.2));
        O.torno(x, z, [[2.3, 8], [2.3, 10.2]], 8, C.hueso, { est: ALTAS, H: 2.2 }); O.cupula(x, z, 10.2, 2.6, 2.8, C.rojo, { n: s ? 6 : 10, pasos: 4, linterna: 0.45, colLinterna: C.oro });
      }
      // el portal con arco, de fierro
      const v = F.D / 2;
      O.caja(F, -4.5, 4.5, v - 1, v + 1.2, 0, 10.5, C.hueso, { est: ARCOS, H: 9.5, solido: false });
      O.fronton(F, -5, 5, v + 1.3, 10.5, 2.6, 2, C.oro, C.azul);
      if (!s) O.texto(F, 'ARTEQUIN', 0, 9.9, v + 1.26, 0.8, C.oscuro, 8);
    },
  },
  mac: {
    n: 'Museo de Arte Contemporáneo', nota: 'Quinta Normal',
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 90), v = F.D / 2;
      O.prisma(p, 0, 11, C.crema, { est: ARCOS, H: 5.5, techo: C.grisClaro, pretil: 0.8 });
      if (!s) { O.faja(p, 5.3, 5.7, 0.3, C.blanco); O.faja(p, 10.8, 11.4, 0.5, C.blanco); O.faja(p, 0, 1, 0.2, C.piedra); }
      yield;
      O.caja(F, -8, 8, v - 2, v + 0.5, 0, 13.5, C.hueso, { est: ARCOS, H: 6.5 });
      O.columnas(F, -6.5, 6.5, v + 1.5, 1, 9.6, 4, 0.55, C.blanco, { lados_: s ? 5 : 8 });
      O.fronton(F, -8.4, 8.4, v + 1.9, 13.5, 2.8, 2.6, C.blanco);
      O.escalinata(F, -7, 7, v + 0.5, 1, C.piedra, 0.55);
      if (!s) O.texto(F, 'MUSEO DE ARTE CONTEMPORANEO', 0, 12.2, v + 0.56, 0.75, C.oscuro, 15);
    },
  },
  // ---------- cultura y mercados ----------
  bellasartes: {
    n: 'Museo de Bellas Artes', nota: 'Parque Forestal',
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 82), piedra = C.hueso, v = F.D / 2;
      O.prisma(p, 0, 15, piedra, { est: ARCOS, H: 7, techo: C.gris, pretil: 1.1 });
      O.faja(p, 14.7, 15.6, 0.6, C.blanco);
      if (!s) { O.faja(p, 6.8, 7.3, 0.35, C.blanco); O.faja(p, 0, 1.6, 0.25, C.piedra); }
      yield;
      // el gran arco de la entrada, con sus columnas y el ático
      const [frente] = [Math.max(...d.o.map(([x, z]) => (x - F.cx) * F.nx + (z - F.cz) * F.nz))];
      O.caja(F, -10, 10, frente - 3, frente + 0.3, 0, 19.5, piedra, { solido: false });
      O.fronton(F, -10.6, 10.6, frente + 0.5, 19.5, 3, 2.6, C.blanco);
      // el arco oscuro
      const arco = (r, y0, y1, col, vv) => { const n = s ? 6 : 14; let a = F.p3(-r, y0, vv); O.quad(F.p3(-r, y0, vv), F.p3(r, y0, vv), F.p3(r, y1, vv), F.p3(-r, y1, vv), col); a = null; for (let i = 0; i < n; i++) { const t0 = Math.PI * (i / n), t1 = Math.PI * ((i + 1) / n); O.tri(F.p3(0, y1, vv), F.p3(Math.cos(t0) * r, y1 + Math.sin(t0) * r, vv), F.p3(Math.cos(t1) * r, y1 + Math.sin(t1) * r, vv), col); } return a; };
      arco(5.6, 1.5, 11, C.blanco, frente + 0.36); arco(4.5, 1.5, 11, C.oscuro, frente + 0.42);
      if (!s) { for (const u of [-2.25, 0, 2.25]) O.vara(F.p3(u, 1.5, frente + 0.5), F.p3(u, 11 + Math.sqrt(4.5 ** 2 - u * u), frente + 0.5), 0.12, C.blanco, 3); for (const y of [6, 11]) O.vara(F.p3(-4.5, y, frente + 0.5), F.p3(4.5, y, frente + 0.5), 0.18, C.blanco, 3); }
      O.columnas(F, -8.7, -6.8, frente + 1.3, 1.5, 14, 2, 0.6, C.blanco, { dintel: false, lados_: s ? 5 : 8 });
      O.columnas(F, 6.8, 8.7, frente + 1.3, 1.5, 14, 2, 0.6, C.blanco, { dintel: false, lados_: s ? 5 : 8 });
      O.caja(F, -10, 10, frente + 0.3, frente + 2.2, 14, 16, C.blanco, { solido: false });
      O.escalinata(F, -9, 9, frente + 1, 1.5, C.piedra, 0.6);
      if (!s) O.texto(F, 'MUSEO NACIONAL DE BELLAS ARTES', 0, 17.6, frente + 0.4, 0.9, C.oscuro, 18.5);
      yield;
      // la gran cúpula de fierro y vidrio sobre el hall, y las naves vidriadas
      const [x, z] = F.p(0, v - 27), vidrio = [0.16, 0.27, 0.28];
      O.torno(x, z, [[13.5, 15], [13.5, 19]], s ? 8 : 16, piedra, { est: ALTAS, H: 4 });
      O.cupula(x, z, 19, 13.5, 9.5, vidrio, { n: s ? 10 : 24, pasos: s ? 4 : 7, linterna: 2.2, colLinterna: C.gris, cruz: 0 });
      if (!s) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; let ant = null; for (let k = 0; k <= 6; k++) { const t = (k / 6) * 1.45, q = [x + Math.sin(a) * 13.6 * Math.cos(t), 19 + 9.5 * Math.sin(t) + 0.1, z + Math.cos(a) * 13.6 * Math.cos(t)]; if (ant) O.vara(ant, q, 0.14, C.cobre, 3); ant = q; } }
      O.aguas(F, -9, 9, v - 56, v - 40, 15, 5, vidrio, { eje: 'v', muro: C.gris });
    },
  },
  gam: {
    n: 'Centro Cultural Gabriela Mistral (GAM)', nota: '',
    *forma(O, d, s) {
      const F = marco(d.o, 148), w = F.W / 2, v = F.D / 2, corten = C.corten, rojizo = [0.27, 0.08, 0.03];
      // tres cuerpos de acero oxidado con plazas entremedio, todo bajo el gran techo
      for (const [a, b, h] of [[-w, -w * 0.36, 13], [-w * 0.2, w * 0.3, 15], [w * 0.46, w, 22]]) {
        O.caja(F, a, b, -v + 2, v - 3, 4.6, h, corten, { est: LAMAS, techo: corten });
        O.caja(F, a + 1.5, b - 1.5, -v + 3.5, v - 5, 0, 4.6, C.vidrio, { est: VIDRIO, H: 4.6 });
        yield;
      }
      // el techo que vuela sobre las plazas
      O.caja(F, -w, w * 0.4, -v, v, 17, 19, rojizo, { est: LAMAS, techo: corten, solido: false });
      O.quad(F.p3(-w, 17, v), F.p3(w * 0.4, 17, v), F.p3(w * 0.4, 17, -v), F.p3(-w, 17, -v), corten);
      for (let u = -w + 3; u < w * 0.4; u += s ? 30 : 14) for (const vv of [-v + 1.5, v - 1.5]) { const [x, z] = F.p(u, vv); if (Math.hypot(x + d.x0 - 14824, z + d.z0 - 43163) < 2.5) continue; O.vara([x, -O.pie, z], [x, 17, z], 0.35, corten, s ? 3 : 6); O.solidos.push({ c: [x, z], r: 0.4, y: 17 }); }
      if (!s) { O.letrero(F, 'GAM', w * 0.73, 15.5, v - 2.9, 3.6, corten, C.blanco, 16); }
    },
  },
  memoria: {
    n: 'Museo de la Memoria', nota: 'y los Derechos Humanos',
    *forma(O, d, s) {
      const F = marco(d.o, 182), w = F.W / 2, v = F.D / 2;
      // la barra de vidrio y cobre verde, en el aire, apoyada en sus dos extremos, sobre el espejo de agua
      O.caja(F, -w, w, -v, v, 5.2, 18, [0.09, 0.30, 0.22], { est: COBRE, H: 2.1, techo: C.cobre, solido: false });
      O.quad(F.p3(-w, 5.2, v), F.p3(w, 5.2, v), F.p3(w, 5.2, -v), F.p3(-w, 5.2, -v), [0.05, 0.14, 0.11]);
      if (!s) { O.faja(F.rect(-w, w, -v, v), 5.1, 5.6, 0.2, C.gris); O.faja(F.rect(-w, w, -v, v), 17.7, 18.3, 0.2, C.gris); }
      for (const u of [-w + 6, w - 6]) O.caja(F, u - 3, u + 3, -v + 1.5, v - 1.5, 0, 5.2, C.hormigon);
      yield;
      O.plano(F.rect(-w * 0.62, w * 0.62, -v - 4, v + 4), 0.07, C.agua);
      O.pisos.push({ p: F.rect(-w * 0.62, w * 0.62, -v - 4, v + 4), y: 0.07 });
      if (!s) { O.letrero(F, 'MUSEO DE LA MEMORIA', -w * 0.3, 7.2, v + 0.15, 1.6, C.oscuro, C.blanco, 30); O.letrero(F, 'Y LOS DERECHOS HUMANOS', -w * 0.3, 5.7, v + 0.25, 0.7, C.oscuro, C.blanco, 28); }
    },
  },
  biblioteca: {
    n: 'Biblioteca de Santiago', nota: 'Matucana', dudoso: true,
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 270);
      O.prisma(p, 0, 17, C.hueso, { est: VENTANAS, H: 4, techo: C.gris, pretil: 0.9 });
      if (!s) { O.faja(p, 0, 4, 0.15, C.piedra); O.faja(p, 16.7, 17.5, 0.55, C.blanco); }
      yield;
      // el nombre va en el frente que da a Matucana
      const G = pared(d.o, 270), m = Math.min(13, G.W / 2 - 0.5);
      O.caja(G, -m, m, -1.2, 0.05, 0, 6, C.vidrio, { est: VIDRIO, H: 6, solido: false });
      if (!s) O.letrero(G, 'BIBLIOTECA DE SANTIAGO', 0, 7.4, 0.15, 1.8, C.rojo, C.blanco, G.W - 1);
    },
  },
  cousino: {
    n: 'Palacio Cousiño', nota: 'Dieciocho',
    *forma(O, d, s) {
      const p = planta(d, s, 1), F = marco(d.o, 80), v = F.D / 2;
      O.prisma(p, 0, 11.5, C.hueso, { est: ARCOS, H: 5.4, techo: null });
      if (!s) { O.faja(p, 0, 1.2, 0.25, C.piedra); O.faja(p, 5.4, 5.8, 0.3, C.blanco); }
      O.faja(p, 11.2, 12, 0.6, C.blanco);
      yield;
      // la mansarda de pizarra con sus buhardillas
      O.plano(p, 11.9, C.pizarra);
      O.cuatroAguas(F, -F.W / 2 + 4, F.W / 2 - 4, -F.D / 2 + 6, F.D / 2 - 4, 11.9, 4.6, C.pizarra, { arriba: 3, est: TEJA });
      for (const u of [-12, -6, 0, 6, 12]) { O.caja(F, u - 0.9, u + 0.9, v - 6, v - 4.4, 12, 14.2, C.hueso, { est: ALTAS, H: 2.6, solido: false }); O.fronton(F, u - 1.2, u + 1.2, v - 4.3, 14.2, 0.9, 1.8, C.blanco); }
      O.columnas(F, -4.5, 4.5, v + 1.6, 0.9, 5.2, 4, 0.35, C.blanco, { lados_: s ? 5 : 8 });
      O.caja(F, -5.4, 5.4, v - 1, v + 2.3, 5.9, 6.9, C.blanco, { solido: false });
      O.escalinata(F, -4.5, 4.5, v + 0.5, 0.9, C.piedra, 0.5);
    },
  },
  mercado: {
    n: 'Mercado Central', nota: 'Mapocho',
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 355), crema = [0.62, 0.38, 0.14], fierro = [0.035, 0.075, 0.07];
      // el perímetro de albañilería con sus portales de arco
      O.prisma(p, 0, 9, crema, { est: ARCOS, H: 8.4, techo: C.grisClaro, pretil: 0.7 });
      O.faja(p, 8.7, 9.6, 0.4, C.ladrillo);
      if (!s) O.faja(p, 0, 0.8, 0.2, C.piedra);
      yield;
      // la nave de fierro del centro: techos escalonados y linterna
      const a = d.p.w1185405146, c = centroDe(a), G = marco(a.map(([x, z]) => [x - c[0], z - c[1]]), 355);
      const M = { ...G, p3: (u, y, v) => { const q = G.p(u, v); return [c[0] + q[0], y, c[1] + q[1]]; }, p: (u, v) => { const q = G.p(u, v); return [c[0] + q[0], c[1] + q[1]]; }, rect: (u0, u1, v0, v1) => [M.p(u0, v1), M.p(u1, v1), M.p(u1, v0), M.p(u0, v0)] };
      O.caja(M, -20.5, 20.5, -20.5, 20.5, 9, 12.5, fierro, { est: VIDRIO, H: 3.5, techo: null, solido: false });
      O.cuatroAguas(M, -20.5, 20.5, -20.5, 20.5, 12.5, 6, C.gris, { arriba: 11.5, alero: 1.2, est: TEJA });
      O.caja(M, -9, 9, -9, 9, 18.5, 22, fierro, { est: VIDRIO, H: 3.5, techo: null, solido: false });
      O.cuatroAguas(M, -9, 9, -9, 9, 22, 4.5, C.gris, { arriba: 6, alero: 0.9, est: TEJA });
      O.torno(c[0], c[1], [[3.2, 26.5], [3.2, 29.5]], 8, fierro, { est: ALTAS, H: 3 });
      O.cupula(c[0], c[1], 29.5, 3.6, 3, C.gris, { n: 8, pasos: 4 });
      O.vara([c[0], 32.4, c[1]], [c[0], 35.5, c[1]], 0.18, C.oro);
      if (!s) {
        O.letrero(F, 'MERCADO CENTRAL', 0, 7.1, F.D / 2 + 0.2, 1.5, C.ladrillo, C.blanco, 26);
        for (const u of [-F.W / 2 + 8, F.W / 2 - 8]) O.fronton(F, u - 5, u + 5, F.D / 2 + 0.2, 9.6, 2.4, 1.5, crema, C.ladrillo);
      }
    },
  },
  vega: {
    n: 'La Vega Central', nota: 'Recoleta',
    *forma(O, d, s) {
      const F = marco(d.o, 275), muro = [0.55, 0.36, 0.12], w = F.W / 2, v = F.D / 2;
      O.prisma(planta(d, s, 2), 0, 6.5, muro, { est: ARCOS, H: 6, techo: C.zinc });
      yield;
      // los galpones: techos a dos aguas, uno al lado del otro
      const n = 5, paso = (2 * w) / n;
      for (let i = 0; i < n; i++) {
        const u0 = -w + paso * i, um = u0 + paso / 2;
        // se recorta cada galpón a lo que de verdad hay bajo techo
        let a = -v, b = v;
        while (a < b && !adentro(d.o, ...F.p(um, a + 1))) a += 4;
        while (b > a && !adentro(d.o, ...F.p(um, b - 1))) b -= 4;
        if (b - a < 12) continue;
        O.aguas(F, u0 + 1.5, u0 + paso - 1.5, a + 0.6, b - 0.6, 6.5, 4.6, i % 2 ? C.zinc : [0.24, 0.27, 0.29], { eje: 'v', muro, alero: 0.5 });
      }
      if (!s) { const G = pared(d.o, 275); O.letrero(G, 'LA VEGA CENTRAL', 0, 4.4, 0.25, 1.7, C.verde, C.blanco, G.W - 1); }
    },
  },
  uc: {
    n: 'Casa Central Universidad Católica', nota: 'Alameda',
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 322), color = [0.66, 0.50, 0.26], v = F.D / 2;
      O.prisma(p, 0, 16, color, { est: ARCOS, H: 5.2, techo: C.teja, hoyos: s ? [] : d.i });
      O.faja(p, 15.7, 16.6, 0.6, C.blanco);
      if (!s) { O.faja(p, 0, 1.4, 0.25, C.piedra); O.faja(p, 5.1, 5.5, 0.3, C.blanco); O.faja(p, 10.3, 10.6, 0.2, C.blanco); }
      yield;
      // los pabellones, más altos y con techo en punta
      for (const id of ['w1455212970', 'w1455212971', 'w1455212973']) {
        const q = d.p[id]; if (!q) continue;
        O.prisma(q, 16, 21.5, color, { est: ARCOS, H: 5.2, techo: null, solido: false });
        const c = centroDe(q), rr = Math.max(...q.map(([x, z]) => Math.hypot(x - c[0], z - c[1])));
        O.faja(q, 21.2, 22, 0.5, C.blanco);
        O.torno(c[0], c[1], [[rr, 22], [0.1, 25]], 4, C.teja, { giro: Math.atan2(F.nx, F.nz) + Math.PI / 4 });
      }
      yield;
      // el cuerpo central: columnas, frontón y, arriba, el Cristo de brazos abiertos
      const frente = Math.max(...d.o.map(([x, z]) => Math.abs((x - F.cx) * F.tx + (z - F.cz) * F.tz) < 12 ? (x - F.cx) * F.nx + (z - F.cz) * F.nz : -1e9));
      O.caja(F, -11.5, 11.5, frente - 4, frente + 0.5, 0, 19, color, { est: ARCOS, H: 9, solido: false });
      O.columnas(F, -9.5, 9.5, frente + 1.7, 1, 13.5, 6, 0.65, C.blanco, { lados_: s ? 5 : 10 });
      O.fronton(F, -12, 12, frente + 2.6, 19, 3.6, 3, C.blanco);
      O.caja(F, -3, 3, frente - 4, frente - 0.5, 19, 24, color, { solido: false });
      O.faja(F.rect(-3, 3, frente - 4, frente - 0.5), 23.6, 24.4, 0.35, C.blanco);
      const [x, z] = F.p(0, frente - 2.2), b = 24.4, blanco = [0.82, 0.81, 0.76], e = 1.35;
      O.torno(x, z, [[1.3 * e, b], [0.75 * e, b + 3.6 * e], [0.95 * e, b + 4.9 * e], [0.35 * e, b + 5.4 * e]], s ? 6 : 10, blanco);
      O.torno(x, z, [[0.4 * e, b + 5.3 * e], [0.62 * e, b + 5.9 * e], [0.45 * e, b + 6.5 * e], [0.02, b + 6.8 * e]], 8, blanco);
      for (const lado of [-1, 1]) O.vara(F.p3(lado * 0.7, b + 4.7 * e, frente - 2.2), F.p3(lado * 4.6, b + 4.4 * e, frente - 2.2), 0.55, blanco, 4, 0.3);
      O.escalinata(F, -10.5, 10.5, frente + 0.5, 1, C.piedra, 0.6);
      if (!s) O.texto(F, 'UNIVERSIDAD CATOLICA DE CHILE', 0, 17.2, frente + 0.56, 1.05, C.oscuro, 22);
    },
  },
  caupolican: {
    n: 'Teatro Caupolicán', nota: 'San Diego', dudoso: true,
    *forma(O, d, s) {
      const p = planta(d, s, 0.8), c = centroDe(d.o), r = Math.min(...d.o.map(([x, z]) => Math.hypot(x - c[0], z - c[1])));
      O.prisma(p, 0, 13, C.hueso, { est: ALTAS, H: 13, techo: C.gris, corrido: true });
      O.faja(p, 12.6, 13.6, 0.5, C.rojo);
      O.torno(c[0], c[1], [[r, 13], [r * 0.7, 17], [r * 0.35, 18.8], [0.1, 19.4]], s ? 12 : 24, C.zinc);
      yield;
      const F = marco(d.o, 270), v = F.D / 2;
      O.caja(F, -11, 11, v - 4, v + 0.6, 0, 12, C.rojo, { solido: false });
      O.caja(F, -12, 12, v + 0.6, v + 3, 3.8, 4.8, C.blanco, { solido: false, luz: 0.6 });
      if (!s) { O.letrero(F, 'TEATRO CAUPOLICAN', 0, 8.2, v + 0.75, 1.7, C.oscuro, C.amarillo, 21); O.quad(F.p3(-9, 0, v + 0.66), F.p3(9, 0, v + 0.66), F.p3(9, 3.6, v + 0.66), F.p3(-9, 3.6, v + 0.66), C.vidrio, { luz: 0.2 }); }
    },
  },
  eao: {
    n: 'Escuela de Artes y Oficios', nota: 'USACH', dudoso: true,
    *forma(O, d, s) {
      const p = planta(d, s, 1.2), F = marco(d.o, 0), color = [0.52, 0.30, 0.14];
      O.prisma(p, 0, 11, color, { est: ARCOS, H: 5.3, techo: null, hoyos: s ? [] : d.i });
      O.plano(p, 11, C.teja, { hoyos: s ? [] : d.i });
      O.faja(p, 10.7, 11.6, 0.55, C.hueso); if (!s) { O.faja(p, 0, 1, 0.2, C.piedra); O.faja(p, 5.2, 5.6, 0.25, C.hueso); }
      yield;
      const frente = Math.max(...d.o.map(([x, z]) => (x - F.cx) * F.nx + (z - F.cz) * F.nz));
      O.caja(F, -9, 9, frente - 4, frente + 0.5, 0, 14.5, color, { est: ARCOS, H: 7, solido: false });
      O.fronton(F, -9.6, 9.6, frente + 0.7, 14.5, 3.4, 2.5, C.hueso);
      if (!s) O.texto(F, 'ESCUELA DE ARTES Y OFICIOS', 0, 13.3, frente + 0.56, 0.9, C.blanco, 17);
    },
  },
  cousinomacul: {
    n: 'Viña Cousiño Macul', nota: 'casona', dudoso: true,
    *forma(O, d, s) { yield* casona(O, d, s, [0.62, 0.36, 0.22]); },
  },
  santarita: {
    n: 'Casona de Santa Rita', nota: 'Alto Jahuel', dudoso: true,
    *forma(O, d, s) { yield* casona(O, d, s, [0.55, 0.20, 0.10]); },
  },
};
// Casona colonial: un piso alto, muros pintados, corredor de pilares y techo de teja por cada ala.
function* casona(O, d, s, color) {
  const p = planta(d, s, 1);
  O.prisma(p, 0, 5.2, color, { est: ARCOS, H: 4.6, techo: null });
  O.plano(p, 5.2, C.teja, { est: TEJA });
  O.faja(p, 5.1, 5.6, 0.9, C.teja);
  yield;
  // lomos de teja sobre las alas largas
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 11) continue;
    let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
    if (!adentro(p, (a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + nz)) { nx = -nx; nz = -nz; }
    const q = (t, m, y) => [a[0] + (b[0] - a[0]) * t + nx * m, y, a[1] + (b[1] - a[1]) * t + nz * m];
    O.quad(q(0, 0, 5.6), q(1, 0, 5.6), q(0.93, 4, 7.6), q(0.07, 4, 7.6), C.teja, { k: cod(TEJA), uv: [[0, 0], [L, 0], [L, 4], [0, 4]] });
    O.quad(q(0.07, 4, 7.6), q(0.93, 4, 7.6), q(1, 8, 5.25), q(0, 8, 5.25), C.teja, { k: cod(TEJA), uv: [[0, 0], [L, 0], [L, 4], [0, 4]] });
    O.tri(q(0, 0, 5.6), q(0.07, 4, 7.6), q(0, 8, 5.25), color); O.tri(q(1, 0, 5.6), q(0.93, 4, 7.6), q(1, 8, 5.25), color);
  }
}

// ---------- templos ----------
// Nave con techo a dos aguas sobre un rectángulo del marco, con la cumbrera hacia el fondo.
function nave(O, F, u0, u1, v0, v1, alto, color, techo, { est = ALTAS, H, caballete = 0.32, pretil = 0 } = {}) {
  O.caja(F, u0, u1, v0, v1, 0, alto, color, { est, H: H ?? alto, techo: null });
  O.aguas(F, u0, u1, v0, v1, alto, (u1 - u0) * caballete, techo, { eje: 'v', muro: color, alero: pretil });
}
// Torre cuadrada de lado a, con campanario abierto arriba.
function campanario(O, F, u, v, a, alto, color, { pisos = 3, est = ALTAS, solido = true } = {}) {
  const h = a / 2, y1 = alto - a * 1.1;
  O.caja(F, u - h, u + h, v - h, v + h, 0, y1, color, { est: VENTANAS, H: y1 / pisos, solido });
  O.faja(F.rect(u - h, u + h, v - h, v + h), y1 - 0.4, y1 + 0.3, 0.45, C.blanco);
  O.caja(F, u - h * 0.85, u + h * 0.85, v - h * 0.85, v + h * 0.85, y1 + 0.3, alto, color, { est: ARCOS, H: alto - y1 - 0.3, solido: false });
  O.faja(F.rect(u - h * 0.85, u + h * 0.85, v - h * 0.85, v + h * 0.85), alto - 0.4, alto + 0.3, 0.45, C.blanco);
}
const frenteDe = (d, F, ancho = 1e9) => Math.max(...d.o.map(([x, z]) => (Math.abs((x - F.cx) * F.tx + (z - F.cz) * F.tz) < ancho ? (x - F.cx) * F.nx + (z - F.cz) * F.nz : -1e9)));
const puerta = (O, F, u, v, w, h, col = C.madera) => {
  if (O.simple) return;
  O.quad(F.p3(u - w / 2, 0, v), F.p3(u + w / 2, 0, v), F.p3(u + w / 2, h, v), F.p3(u - w / 2, h, v), col);
  for (let i = 0; i < 6; i++) { const t0 = Math.PI * (i / 6), t1 = Math.PI * ((i + 1) / 6); O.tri(F.p3(u, h, v), F.p3(u + Math.cos(t0) * w / 2, h + Math.sin(t0) * w / 2, v), F.p3(u + Math.cos(t1) * w / 2, h + Math.sin(t1) * w / 2, v), col); }
};
const roseton = (O, F, u, y, v, r, col = C.azul) => {
  if (O.simple) return;
  for (let i = 0; i < 12; i++) { const t0 = (i / 12) * TAU, t1 = ((i + 1) / 12) * TAU, P = (t, rr, vv) => F.p3(u + Math.cos(t) * rr, y + Math.sin(t) * rr, vv); O.tri(F.p3(u, y, v), P(t0, r, v), P(t1, r, v), col, { luz: 0.3 }); O.vara(P(t0, r, v), P(t1, r, v), 0.25, C.blanco, 3); if (i % 2 === 0) O.vara(F.p3(u, y, v + 0.05), P(t0, r, v + 0.05), 0.09, C.blanco, 3); }
};
const agujaPiramide = (O, x, z, y, r, h, col, giro, n = 8) => O.torno(x, z, [[r, y], [0.05, y + h]], n, col, { giro });

Object.assign(FICHAS, {
  sacramentinos: {
    n: 'Iglesia de los Sacramentinos', nota: 'Parque Almagro',
    *forma(O, d, s) {
      const F = marco(d.o, 82), piedra = [0.68, 0.62, 0.47], domo = [0.50, 0.47, 0.40], v = F.D / 2, w = F.W / 2;
      // la cripta alta sobre la que se levanta, y la escalinata del frente
      O.prisma(planta(d, s, 0.8), 0, 5, piedra, { est: ARCOS, H: 4.6, techo: C.hormigonClaro });
      O.faja(planta(d, s, 2), 4.6, 5.4, 0.45, C.blanco);
      O.escalinata(F, -7, 7, v - 5.5, 5, C.piedra, 0.25);
      yield;
      O.caja(F, -w * 0.5, w * 0.5, -v + 8, v - 7, 5, 21, piedra, { est: ARCOS, H: 16, techo: null, solido: false });
      O.aguas(F, -w * 0.5, w * 0.5, -v + 8, v - 7, 21, 5, C.grisClaro, { eje: 'v', muro: piedra });
      O.caja(F, -w * 0.8, w * 0.8, -v + 14, -v + 30, 5, 17, piedra, { est: ARCOS, H: 12, techo: C.grisClaro, solido: false }); // el crucero
      yield;
      // la gran cúpula del crucero, alta y apuntada
      const c = centroDe(d.p.w1373865072), r = 8.2, n = s ? 10 : 20;
      O.torno(c[0], c[1], [[r + 1.2, 17], [r + 1.2, 25]], 8, piedra, { est: ARCOS, H: 8, giro: TAU / 16 });
      O.torno(c[0], c[1], [[r, 25], [r, 32]], n, piedra, { est: ARCOS, H: 7 });
      O.torno(c[0], c[1], [[r + 0.6, 32], [r + 0.6, 33], [r, 33]], n, C.blanco);
      O.cupula(c[0], c[1], 33, r, 13, domo, { n, pasos: s ? 4 : 8, linterna: 1.7, colLinterna: piedra, cruz: 3.5 });
      for (let i = 0; i < 4; i++) { const a = TAU / 8 + (i * TAU) / 4 + Math.atan2(F.nx, F.nz), x = c[0] + Math.sin(a) * (r + 2.6), z = c[1] + Math.cos(a) * (r + 2.6); O.torno(x, z, [[2, 17], [2, 26]], 8, piedra, { est: ALTAS, H: 9 }); O.cupula(x, z, 26, 2.2, 3.4, domo, { n: 8, pasos: 4, linterna: 0.35 }); }
      yield;
      // las dos torres del frente, con sus cupulitas, y el pórtico de tres arcos
      for (const lado of [-1, 1]) {
        const u = lado * 9.5, vv = v - 9;
        campanario(O, F, u, vv, 6, 30, piedra, { pisos: 3, solido: false });
        const [x, z] = F.p(u, vv); O.torno(x, z, [[2.5, 30], [2.5, 32.5]], 8, piedra, { est: ALTAS, H: 2.5 }); O.cupula(x, z, 32.5, 2.9, 4.6, domo, { n: s ? 8 : 12, pasos: 5, linterna: 0.55, colLinterna: piedra, cruz: 1.8 });
      }
      O.caja(F, -6.5, 6.5, v - 9, v - 5.5, 5, 20, piedra, { solido: false });
      O.fronton(F, -7, 7, v - 5.4, 20, 4.5, 2.5, piedra, C.blanco);
      for (const u of [-4, 0, 4]) puerta(O, F, u, v - 5.45, 2.6, u ? 10 : 11.5, C.oscuro);
      if (!s) roseton(O, F, 0, 16.5, v - 5.4, 2.3);
    },
  },
  lourdes: {
    n: 'Basílica de Lourdes', nota: 'Quinta Normal',
    *forma(O, d, s) {
      const F = marco(d.o, 272), muro = [0.55, 0.36, 0.22], domo = [0.13, 0.23, 0.22], v = F.D / 2;
      const p = planta(d, s, 0.8);
      O.prisma(p, 0, 17, muro, { est: ARCOS, H: 8, techo: null });
      O.plano(p, 17, C.gris);
      O.faja(p, 16.5, 17.8, 0.55, C.hueso); if (!s) { O.faja(p, 0, 1.3, 0.25, C.piedra); O.faja(p, 8, 8.6, 0.3, C.hueso); }
      yield;
      const c = centroDe(d.p.w1219608508), r = 10.5, n = s ? 10 : 24;
      O.aguas(F, -8, 8, -v + 16, v - 1, 17, 5, C.gris, { eje: 'v', muro });
      O.torno(c[0], c[1], [[r + 1.5, 17], [r + 1.5, 22]], 8, muro, { giro: TAU / 16 });
      O.torno(c[0], c[1], [[r, 22], [r, 31]], n, muro, { est: ARCOS, H: 9 });
      O.torno(c[0], c[1], [[r + 0.7, 31], [r + 0.7, 32.4], [r, 32.4]], n, C.hueso);
      yield;
      O.cupula(c[0], c[1], 32.4, r, 13, domo, { n, pasos: s ? 5 : 9, linterna: 2.1, colLinterna: C.hueso, cruz: 3.5 });
      if (!s) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; let ant = null; for (let k = 0; k <= 7; k++) { const t = (k / 7) * 1.5, q = [c[0] + Math.sin(a) * (r + 0.08) * Math.cos(t), 32.4 + 13 * Math.sin(t), c[1] + Math.cos(a) * (r + 0.08) * Math.cos(t)]; if (ant) O.vara(ant, q, 0.18, C.hueso, 3); ant = q; } }
      // el frente: cuerpo central con frontón y dos torrecillas
      const fr = frenteDe(d, F, 12);
      O.caja(F, -8.5, 8.5, fr - 3, fr + 0.4, 0, 21, muro, { solido: false });
      O.fronton(F, -9, 9, fr + 0.6, 21, 4.5, 2.5, muro, C.hueso);
      for (const u of [-10.5, 10.5]) { campanario(O, F, u, fr - 2.2, 4.4, 27, muro, { solido: false }); const [x, z] = F.p(u, fr - 2.2); O.cupula(x, z, 27.2, 2.4, 3.2, domo, { n: 8, pasos: 4, linterna: 0.4, cruz: 1.4 }); }
      for (const u of [-5, 0, 5]) puerta(O, F, u, fr + 0.46, 3, u ? 6 : 7.5);
      if (!s) roseton(O, F, 0, 15, fr + 0.46, 2.6);
    },
  },
  salvador: {
    n: 'Basílica del Salvador', nota: 'Huérfanos', dudoso: true,
    *forma(O, d, s) {
      const F = marco(d.o, 355), muro = [0.42, 0.17, 0.09], filete = [0.55, 0.42, 0.26], v = F.D / 2, w = F.W / 2;
      O.prisma(planta(d, s, 0.8), 0, 12, muro, { est: OJIVAS, H: 11, techo: C.gris });
      yield;
      nave(O, F, -8, 8, -v + 7, v - 1, 24, muro, C.pizarra, { est: OJIVAS, caballete: 0.55 });
      if (!s) for (let k = -v + 9; k < v - 8; k += 7) for (const lado of [-1, 1]) { O.caja(F, lado * (w - 4.5) - 0.7, lado * (w - 4.5) + 0.7, k, k + 1.4, 0, 17, muro, { solido: false }); const [x, z] = F.p(lado * (w - 4.5), k + 0.7); agujaPiramide(O, x, z, 17, 1, 3.5, filete, 0, 4); O.vara([x, 17, z], F.p3(lado * 8, 21.5, k + 0.7), 0.35, muro); }
      yield;
      // la fachada de gabletes, con tres portales ojivales, rosetón y pináculos
      const fr = frenteDe(d, F);
      O.caja(F, -10, 10, fr - 3.5, fr, 0, 25, muro, { est: LADRILLO, solido: false });
      O.fronton(F, -10, 10, fr + 0.2, 25, 10, 2, muro, filete);
      for (const u of [-10.5, -5, 5, 10.5]) { const alto = Math.abs(u) > 8 ? 29 : 32; O.caja(F, u - 0.9, u + 0.9, fr - 1.2, fr + 0.8, 0, alto, filete, { solido: false }); const [x, z] = F.p(u, fr - 0.2); agujaPiramide(O, x, z, alto, 1.3, 6, filete, Math.atan2(F.nx, F.nz) + TAU / 8, 4); }
      for (const u of [-7.6, 0, 7.6]) { const b = u ? 3 : 5; puerta(O, F, u, fr + 0.06, b, u ? 6 : 8, C.oscuro); O.fronton(F, u - b * 0.7, u + b * 0.7, fr + 0.5, (u ? 8 : 10.8), u ? 2.6 : 3.8, 0.5, filete, filete); }
      roseton(O, F, 0, 19, fr + 0.1, 3.6, C.morado);
      O.cruz(F.p(0, fr)[0], 35, F.p(0, fr)[1], F.nx, F.nz, 3.5);
    },
  },
  dominicos: {
    n: 'Iglesia de Los Dominicos', nota: 'San Vicente Ferrer',
    *forma(O, d, s) {
      const F = marco(d.o, 253), blanco = [0.74, 0.72, 0.64], cobre = [0.10, 0.34, 0.24], v = F.D / 2;
      // el claustro y las alas, bajos y con teja
      O.prisma(planta(d, s, 1), 0, 6, blanco, { est: ARCOS, H: 5, techo: null });
      O.plano(planta(d, s, 1), 6, C.teja, { est: TEJA });
      O.faja(planta(d, s, 2), 5.8, 6.4, 0.7, C.teja);
      yield;
      const fr = frenteDe(d, F, 14) + 0.7; // el frontis sobresale del claustro
      nave(O, F, -9, 9, fr - 46, fr - 2, 13, blanco, C.teja, { est: ALTAS, caballete: 0.3 });
      // el frontis con frontón y las dos torres blancas con sus cúpulas de cobre
      O.caja(F, -8, 8, fr - 3, fr + 0.3, 0, 14.5, blanco, { solido: false });
      O.fronton(F, -8.4, 8.4, fr + 0.5, 14.5, 4, 2, blanco, C.ocre);
      O.faja(F.rect(-8, 8, fr - 3, fr + 0.3), 9, 9.6, 0.3, C.ocre);
      puerta(O, F, 0, fr + 0.36, 3.6, 5.4);
      for (const u of [-5, 5]) puerta(O, F, u, fr + 0.36, 1.8, 3.6);
      roseton(O, F, 0, 12, fr + 0.36, 1.5, C.oscuro);
      yield;
      for (const lado of [-1, 1]) {
        const u = lado * 11, vv = fr - 2.8;
        O.caja(F, u - 3, u + 3, vv - 3, vv + 3, 0, 17, blanco, { est: ALTAS, H: 8.5, techo: blanco });
        O.faja(F.rect(u - 3, u + 3, vv - 3, vv + 3), 16.6, 17.5, 0.45, C.ocre);
        const [x, z] = F.p(u, vv);
        O.torno(x, z, [[2.7, 17], [2.7, 22]], 8, blanco, { est: ARCOS, H: 5, giro: TAU / 16 });
        O.torno(x, z, [[3.1, 22], [3.1, 22.5], [2.4, 22.7]], 8, C.ocre, { giro: TAU / 16 });
        O.bulbo(x, z, 22.6, 2.5, cobre, s ? 8 : 16);
        O.cruz(x, 29, z, F.nx, F.nz, 2);
      }
    },
  },
  recoletadominica: {
    n: 'Recoleta Dominica', nota: 'Avenida Recoleta',
    *forma(O, d, s) {
      const F = marco(d.o, 292), color = [0.66, 0.54, 0.34], v = F.D / 2, w = F.W / 2;
      const p = planta(d, s, 0.8);
      O.prisma(p, 0, 13, color, { est: ARCOS, H: 9, techo: C.gris });
      O.faja(p, 12.5, 13.6, 0.55, C.blanco); if (!s) O.faja(p, 0, 1.2, 0.2, C.piedra);
      yield;
      nave(O, F, -10, 10, -v + 4, v - 6, 19, color, C.grisClaro, { est: ARCOS, H: 19, caballete: 0.22 });
      // el pórtico de columnas con frontón
      const fr = frenteDe(d, F, 12);
      O.caja(F, -13, 13, fr - 4, fr, 0, 17, color, { est: ARCOS, H: 8, solido: false });
      O.columnas(F, -11, 11, fr + 2.2, 1.2, 14, 6, 0.85, C.blanco, { lados_: s ? 5 : 10 });
      O.fronton(F, -13.4, 13.4, fr + 3.6, 16.2, 4.6, 4, C.blanco);
      O.escalinata(F, -12.5, 12.5, fr + 1, 1.2, C.piedra, 0.6);
      puerta(O, F, 0, fr + 0.06, 3.6, 6);
      yield;
      // el campanario, a un costado, y la cúpula sobre el crucero
      campanario(O, F, -w + 6, v - 10, 7, 34, color, { pisos: 3, solido: false });
      const [x, z] = F.p(-w + 6, v - 10); O.torno(x, z, [[2.6, 34], [2.6, 37.5]], 8, color, { est: ARCOS, H: 3.5 }); O.cupula(x, z, 37.5, 2.9, 3.4, C.grisClaro, { n: 8, linterna: 0.5, cruz: 1.8 });
      const [cx, cz] = F.p(0, -v + 20); O.torno(cx, cz, [[6, 19], [6, 26]], s ? 8 : 16, color, { est: ARCOS, H: 7 }); O.cupula(cx, cz, 26, 6.3, 6, C.zinc, { n: s ? 8 : 18, linterna: 1.2, colLinterna: color, cruz: 2 });
    },
  },
  recoletafranciscana: {
    n: 'Recoleta Franciscana', nota: 'Avenida Recoleta', dudoso: true,
    *forma(O, d, s) {
      const F = marco(d.o, 283), color = [0.60, 0.42, 0.22], v = F.D / 2, w = F.W / 2;
      const p = planta(d, s, 0.8);
      O.prisma(p, 0, 8.5, color, { est: ARCOS, H: 7.5, techo: null, hoyos: s ? [] : d.i });
      O.plano(p, 8.5, C.teja, { est: TEJA, hoyos: s ? [] : d.i });
      O.faja(p, 8.2, 9, 0.5, C.blanco);
      yield;
      // la iglesia, en el costado que da a la calle, con su torre
      const fr = frenteDe(d, F, 16);
      let u = w - 10; while (u > -w && !adentro(d.o, ...F.p(u + 7, fr - 6))) u -= 2;
      nave(O, F, u - 8, u + 8, fr - 40, fr - 0.5, 14, color, C.teja, { est: ARCOS, H: 14, caballete: 0.3 });
      O.fronton(F, u - 8.4, u + 8.4, fr - 0.2, 14, 4.4, 1, color, C.blanco);
      puerta(O, F, u, fr - 0.14, 3.2, 5.5);
      campanario(O, F, u - 9.5, fr - 3.5, 6, 32, color, { pisos: 3, solido: false });
      const [x, z] = F.p(u - 9.5, fr - 3.5); O.torno(x, z, [[2.4, 32], [2.4, 36]], 8, color, { est: ARCOS, H: 4 }); O.cupula(x, z, 36, 2.7, 3, C.cobre, { n: 8, linterna: 0.45, cruz: 1.8 });
    },
  },
  gratitud: {
    n: 'Iglesia de la Gratitud Nacional', nota: 'Alameda', dudoso: true,
    *forma(O, d, s) {
      const F = marco(d.o, 74), color = [0.57, 0.43, 0.24], v = F.D / 2, w = F.W / 2;
      O.prisma(planta(d, s, 0.8), 0, 11, color, { est: ARCOS, H: 10, techo: C.gris });
      yield;
      nave(O, F, -8, 8, -v + 7, v - 4, 18, color, C.pizarra, { est: ARCOS, H: 18, caballete: 0.42 });
      const fr = frenteDe(d, F);
      // torre única al frente, con aguja
      O.caja(F, -w, w, fr - 4, fr - 0.6, 0, 15, color, { est: ARCOS, H: 7, solido: false });
      campanario(O, F, 0, fr - 4, 8, 38, color, { pisos: 4, solido: false });
      const [x, z] = F.p(0, fr - 4); agujaPiramide(O, x, z, 38, 4.2, 13, C.pizarra, Math.atan2(F.nx, F.nz) + TAU / 16);
      O.cruz(x, 50.5, z, F.nx, F.nz, 2.6);
      puerta(O, F, 0, fr + 0.06, 3.6, 6.5, C.oscuro); roseton(O, F, 0, 12, fr + 0.06, 1.8);
      for (const u of [-w + 3.5, w - 3.5]) { puerta(O, F, u, fr - 0.54, 2.2, 4.5); O.fronton(F, u - 4, u + 4, fr - 0.4, 15, 3.5, 1.5, color, C.blanco); }
    },
  },
  benedictino: {
    n: 'Monasterio Benedictino', nota: 'Las Condes',
    *forma(O, d, s) {
      const F = marco(d.o, 200), blanco = [0.76, 0.75, 0.70], v = F.D / 2, w = F.W / 2;
      O.prisma(planta(d, s, 0.8), 0, 6, blanco, { est: ALTAS, H: 5.5, techo: C.hormigonClaro });
      yield;
      // la iglesia: dos cubos blancos encontrados en diagonal, ciegos, con la luz por arriba
      let mejor = null;
      for (let u = -w + 8; u <= w - 8; u += 3) for (let k = -v + 8; k <= v - 8; k += 3) {
        const q = F.rect(u - 8, u + 8, k - 8, k + 8); if (!q.every(([x, z]) => adentro(d.o, x, z))) continue;
        const nota = -u - k; if (!mejor || nota > mejor.nota) mejor = { u, v: k, nota };
      }
      const b = mejor || { u: -w / 2, v: -v / 2 };
      O.caja(F, b.u - 8, b.u + 8, b.v - 8, b.v + 8, 6, 17, blanco, { solido: false });
      let k2 = { u: b.u + 9, v: b.v + 9 }; if (!adentro(d.o, ...F.p(k2.u, k2.v))) k2 = { u: b.u + 9, v: b.v };
      O.caja(F, k2.u - 6, k2.u + 6, k2.v - 6, k2.v + 6, 6, 13.5, blanco, { solido: false });
      for (const [c, a, alto] of [[b, 8, 17], [k2, 6, 13.5]]) { O.quad(F.p3(c.u - a + 1, alto - 2.6, c.v + a + 0.05), F.p3(c.u + a - 4, alto - 2.6, c.v + a + 0.05), F.p3(c.u + a - 4, alto - 1.4, c.v + a + 0.05), F.p3(c.u - a + 1, alto - 1.4, c.v + a + 0.05), C.oscuro); O.caja(F, c.u - 2, c.u + 2, c.v - 2, c.v + 2, alto, alto + 1.4, blanco, { solido: false }); }
      O.cruz(F.p(b.u, b.v)[0], 18.4, F.p(b.u, b.v)[1], F.nx, F.nz, 2.6);
    },
  },
  filomena: {
    n: 'Iglesia de Santa Filomena', nota: 'Recoleta',
    *forma(O, d, s) {
      const F = marco(d.o, 188), muro = [0.31, 0.095, 0.055], filete = [0.60, 0.50, 0.34], v = F.D / 2, w = F.W / 2;
      O.prisma(planta(d, s, 0.8), 0, 12, muro, { est: OJIVAS, H: 11, techo: C.gris });
      yield;
      nave(O, F, -7, 7, -v + 5, v - 3, 18, muro, C.pizarra, { est: OJIVAS, caballete: 0.55 });
      const fr = frenteDe(d, F);
      O.caja(F, -w * 0.62, w * 0.62, fr - 3, fr - 0.2, 0, 16, muro, { est: LADRILLO, solido: false });
      // la torre central, con su aguja
      campanario(O, F, 0, fr - 3, 7, 36, muro, { pisos: 3, solido: false });
      const [x, z] = F.p(0, fr - 3), giro = Math.atan2(F.nx, F.nz) + TAU / 16;
      agujaPiramide(O, x, z, 36, 3.8, 17, C.pizarra, giro);
      for (const lado of [-1, 1]) for (const t of [-1, 1]) { const [px, pz] = F.p(lado * 3.3, fr - 3 + t * 3.3); agujaPiramide(O, px, pz, 35, 0.9, 5.5, filete, giro + TAU / 16, 4); }
      O.cruz(x, 52.5, z, F.nx, F.nz, 2.6);
      puerta(O, F, 0, fr + 0.56, 3.6, 6, C.madera); O.fronton(F, -3, 3, fr + 0.9, 8.6, 3.4, 0.5, filete, filete);
      roseton(O, F, 0, 15.5, fr + 0.56, 2);
      for (const u of [-w * 0.45, w * 0.45]) { puerta(O, F, u, fr - 0.14, 2.2, 4.5); O.fronton(F, u - 3, u + 3, fr, 16, 3.6, 1.2, muro, filete); }
    },
  },
  sanbernardo: {
    n: 'Catedral de San Bernardo', nota: '', dudoso: true,
    *forma(O, d, s) {
      const F = marco(d.o, 196), color = [0.62, 0.44, 0.24], v = F.D / 2, w = F.W / 2;
      O.prisma(planta(d, s, 0.8), 0, 10, color, { est: ARCOS, H: 9, techo: null });
      nave(O, F, -w * 0.55, w * 0.55, -v + 2, v - 5, 14, color, C.teja, { est: ARCOS, H: 14, caballete: 0.28 });
      yield;
      O.plano(planta(d, s, 0.8), 10, C.teja);
      const fr = frenteDe(d, F);
      O.caja(F, -9, 9, fr - 3, fr, 0, 15, color, { est: ARCOS, H: 7, solido: false });
      campanario(O, F, 0, fr - 3.2, 6.4, 27, color, { pisos: 3, solido: false });
      const [x, z] = F.p(0, fr - 3.2); O.cupula(x, z, 27.2, 3.2, 4, C.cobre, { n: s ? 8 : 12, linterna: 0.55, cruz: 2 });
      puerta(O, F, 0, fr + 0.56, 3, 5.5);
      for (const u of [-6, 6]) { puerta(O, F, u, fr + 0.06, 2, 4); O.fronton(F, u - 3.2, u + 3.2, fr + 0.1, 15, 2.4, 1.5, color, C.blanco); }
    },
  },
});

// ---------- torres y conjuntos ----------
Object.assign(FICHAS, {
  consorcio: {
    n: 'Edificio Consorcio', nota: 'El Bosque',
    *forma(O, d, s) {
      const p = d.o, c = centroDe(p);
      // la cara curva del poniente va tapada de enredaderas; la recta, de vidrio
      let u = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), verde = (a[0] + b[0]) / 2 < c[0] + 3;
        O.muro(a, b, -O.pie, 5, C.vidrio, { est: VIDRIO, H: 5 });
        O.muro(a, b, 5, 54, verde ? [0.30, 0.07, 0.035] : [0.07, 0.11, 0.13], { est: verde ? HOJAS : VIDRIO, H: 3.6, u0: u, L: 0 });
        O.muro(a, b, 54, 58, [0.30, 0.07, 0.035], { est: LAMAS });
        u += L;
      }
      yield;
      if (!s) for (let y = 8.6; y < 54; y += 3.6) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a[0] + b[0]) / 2 >= c[0] + 3) continue; const l = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, m = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1; O.vara([a[0] + ((a[0] - c[0]) / l) * 0.6, y, a[1] + ((a[1] - c[1]) / l) * 0.6], [b[0] + ((b[0] - c[0]) / m) * 0.6, y, b[1] + ((b[1] - c[1]) / m) * 0.6], 0.16, C.blanco, 3); }
      O.plano(p, 58, C.gris);
      O.solidos.push({ p, hoyos: [], y: 58 });
    },
  },
  santamaria: {
    n: 'Torre Santa María', nota: '110 m', dudoso: true,
    *forma(O, d, s) {
      const p = d.o, c = centroDe(p), chica = (f) => p.map(([x, z]) => [c[0] + (x - c[0]) * f, c[1] + (z - c[1]) * f]);
      O.prisma(chica(1), 0, 8, C.hormigonClaro, { est: VIDRIO, H: 8, techo: C.gris });
      O.prisma(chica(0.9), 8, 100, [0.55, 0.53, 0.47], { est: FRANJAS, H: 3.1, techo: C.gris, solido: false });
      yield;
      O.faja(chica(0.9), 99.5, 101.5, 0.5, C.blanco);
      O.prisma(chica(0.55), 100, 110, [0.55, 0.53, 0.47], { est: LAMAS, techo: C.gris, solido: false });
      if (!s) for (let i = 0; i < p.length; i++) { const q = chica(0.905), a = q[i]; O.vara([a[0], 8, a[1]], [a[0], 101, a[1]], 0.6, C.blanco, 4); const b = q[(i + 1) % q.length]; for (const f of [1 / 3, 2 / 3]) O.vara([a[0] + (b[0] - a[0]) * f, 8, a[1] + (b[1] - a[1]) * f], [a[0] + (b[0] - a[0]) * f, 100, a[1] + (b[1] - a[1]) * f], 0.28, C.blanco, 3); }
    },
  },
  marriott: {
    n: 'Hotel Marriott', nota: 'Kennedy', dudoso: true,
    *forma(O, d, s) {
      const p = planta(d, s, 1.5), c = centroDe(d.o), chica = (f) => p.map(([x, z]) => [c[0] + (x - c[0]) * f, c[1] + (z - c[1]) * f]), granito = [0.30, 0.13, 0.09];
      O.prisma(chica(1), 0, 14, granito, { est: ARCOS, H: 7, techo: C.gris });
      O.prisma(chica(0.9), 14, 112, granito, { est: VENTANAS, H: 3.3, techo: C.gris, solido: false });
      yield;
      O.faja(chica(0.9), 111, 112.8, 0.5, C.hueso);
      O.prisma(chica(0.66), 112, 121, granito, { est: VENTANAS, H: 3.2, techo: C.gris, solido: false });
      const F = marco(d.o, 180);
      O.torno(c[0], c[1], [[13, 121], [0.2, 134]], 4, C.cobre, { giro: Math.atan2(F.nx, F.nz) + TAU / 8 });
    },
  },
  cepal: {
    n: 'CEPAL', nota: 'Naciones Unidas',
    *forma(O, d, s) {
      const F = marco(d.o, 196), horm = [0.56, 0.54, 0.49], w = F.W / 2, v = F.D / 2;
      // el gran cuadrado de dos pisos levantado sobre pilotes, con su patio
      const patio = F.rect(-w + 17, w - 17, -v + 17, v - 17);
      O.prisma(d.o, 4.2, 12, horm, { est: FRANJAS, H: 3.9, techo: C.hormigonClaro, hoyos: [patio], solido: false });
      O.plano(d.o, 4.2, C.hormigon, { hoyos: [patio] });
      O.faja(d.o, 11.8, 12.8, 1.1, C.blanco); O.faja(d.o, 4.0, 4.8, 0.8, C.blanco);
      for (let u = -w + 3; u <= w - 3; u += s ? 28 : 9.5) for (const vv of [-v + 3, -v + 14, v - 14, v - 3]) for (const [a, b] of [[u, vv], [vv, u]]) {
        if (Math.abs(a) > w - 2 || Math.abs(b) > v - 2) continue;
        const [x, z] = F.p(a, b); O.vara([x, -O.pie, z], [x, 4.2, z], 0.45, horm, s ? 3 : 6); O.solidos.push({ c: [x, z], r: 0.55, y: 4.2 });
      }
      yield;
      // el caracol: un cono truncado con su rampa en espiral, y la sala de techo inclinado
      const [x, z] = F.p(w - 34, -v + 34), n = s ? 10 : 24;
      O.torno(x, z, [[13, -O.pie], [8.5, 17], [6.5, 21]], n, horm, { solido: true });
      O.torno(x, z, [[6.5, 21], [0.1, 21.2]], n, C.gris);
      if (!s) { let ant = null; for (let i = 0; i <= 80; i++) { const t = i / 80, a = t * TAU * 2.6, y = 1 + t * 19, r = 13.4 - 6.4 * t + 0.6, q = [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; if (ant) { O.vara(ant, q, 0.55, C.blanco, 3); } ant = q; } }
      const G = F.rect(-18, 4, -8, 14); O.prisma(G, 0, 8, horm, { techo: null });
      O.aguas(F, -19, 5, -9, 15, 8, 8, C.hormigonClaro, { eje: 'u', muro: horm });
    },
  },
  innovacion: {
    n: 'Centro de Innovación UC', nota: 'Anacleto Angelini',
    *forma(O, d, s) {
      const p = d.p.w1387835690, horm = [0.36, 0.34, 0.30], F = marco(p, 165);
      O.prisma(simplifica(p, 1), 0, 46, horm, { techo: C.hormigon });
      for (const id of ['w1387835693', 'w1387835694']) if (d.p[id]) O.prisma(d.p[id], 0, 8, horm, { est: LAMAS, techo: C.hormigon });
      yield;
      // los grandes vanos hundidos del monolito, distintos en cada cara
      const q = simplifica(p, 1.5), c = centroDe(q);
      let k = 0;
      for (let i = 0; i < q.length; i++) {
        const a = q[i], b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 14) continue;
        let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if ((a[0] - c[0]) * nx + (a[1] - c[1]) * nz < 0) { nx = -nx; nz = -nz; }
        const P = (t, y, m) => [a[0] + (b[0] - a[0]) * t + nx * m, y, a[1] + (b[1] - a[1]) * t + nz * m];
        const vanos = [[[0.12, 0.62, 25, 39], [0.68, 0.9, 6, 20], [0.14, 0.34, 8, 15]], [[0.34, 0.88, 14, 27], [0.1, 0.4, 32, 42], [0.62, 0.9, 34, 41]], [[0.1, 0.42, 5, 33], [0.55, 0.9, 30, 37]], [[0.2, 0.8, 18, 25], [0.55, 0.85, 31, 43], [0.15, 0.4, 7, 14]]][k++ % 4];
        for (const [t0, t1, y0, y1] of vanos) {
          O.quad(P(t0, y0, 0.06), P(t1, y0, 0.06), P(t1, y1, 0.06), P(t0, y1, 0.06), [0.035, 0.05, 0.06], { k: cod(VIDRIO, 3.6), L: (t1 - t0) * L, uv: [[0, y0], [(t1 - t0) * L, y0], [(t1 - t0) * L, y1], [0, y1]] });
          // el marco que sobresale
          for (const [A, B] of [[P(t0, y0, 0.5), P(t1, y0, 0.5)], [P(t0, y1, 0.5), P(t1, y1, 0.5)], [P(t0, y0, 0.5), P(t0, y1, 0.5)], [P(t1, y0, 0.5), P(t1, y1, 0.5)]]) O.vara(A, B, 0.7, C.hormigonClaro, 4);
        }
      }
    },
  },
  caracol: {
    n: 'Caracol Ñuñoa Centro', nota: '', dudoso: true,
    *forma(O, d, s) {
      const p = planta(d, s, 0.8);
      // pisos en espiral: fajas claras que suben de a poco alrededor, sobre vidrio
      O.prisma(p, 0, 15.5, [0.06, 0.09, 0.11], { est: VIDRIO, H: 3.5, techo: C.gris });
      yield;
      let total = 0; const largos = p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); total += l; return l; });
      const c = centroDe(p), afuera = ([x, z]) => { const l = Math.hypot(x - c[0], z - c[1]) || 1; return [x + ((x - c[0]) / l) * 0.6, z + ((z - c[1]) / l) * 0.6]; };
      for (let piso = 0; piso < 4; piso++) {
        let u = 0;
        for (let i = 0; i < p.length; i++) {
          const a = afuera(p[i]), b = afuera(p[(i + 1) % p.length]), y0 = 2.9 + piso * 3.5 + (u / total) * 3.5 - 1.4, y1 = y0 + (largos[i] / total) * 3.5; u += largos[i];
          if (y0 > 13.4) continue;
          O.quad([a[0], y0, a[1]], [b[0], y1, b[1]], [b[0], y1 + 1.2, b[1]], [a[0], y0 + 1.2, a[1]], C.hueso);
        }
      }
      O.faja(p, 15.2, 16.4, 0.7, C.hueso);
      if (!s) { const F = marco(d.o, 270); O.letrero(F, 'CARACOL ÑUÑOA CENTRO', 0, 16.9, F.D / 2 - 1, 1.1, C.oscuro, C.blanco, 20); }
    },
  },
});
