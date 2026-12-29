// Hoteles y torres de los centros de esquí con el color, el techo y la forma que se ven en fotos de licencia libre
// (la foto de cada uno va en `foto`: número de página de Wikimedia Commons). La huella es la del juego. Los altos son
// metros sobre el suelo del centro de la huella, estimados contando pisos de 3,1 m en la foto; hacia abajo el muro llega
// hasta el suelo de la esquina más baja. Valen solo para los edificios de esta lista: el resto sigue como estaba.
// u es el eje del largo L (rumbo = byte·π/256) y v el del ancho W. Cada parte es un cuerpo de planta lu × lv corrido
// (du, dv), con un perfil de techo [t, alto] que corre por `corre` ('u' o 'v') y se repite a lo largo del otro eje.
const ROJO = [0.17, 0.036, 0.030], LADRILLO = [0.145, 0.048, 0.032], MADERA = [0.165, 0.095, 0.055], TRONCO = [0.055, 0.034, 0.022], CREMA = [0.55, 0.53, 0.47], BLANCO = [0.62, 0.61, 0.58];
const PARDO = [0.13, 0.10, 0.08], GRIS = [0.17, 0.175, 0.17], CLARO = [0.45, 0.41, 0.30], NEGRO = [0.045, 0.04, 0.034], AMARILLO = [0.36, 0.25, 0.05];
const dosAguas = (ancho, alero, cumbre) => [[-ancho / 2, alero], [0, cumbre], [ancho / 2, alero]], plano = (ancho, h) => [[-ancho / 2, h], [ancho / 2, h]];
const simple = (o) => ({ ...o, partes: [{ du: 0, dv: 0, lu: o.L, lv: o.W, corre: 'v', perfil: o.cumbre ? dosAguas(o.W, o.alero, o.cumbre) : plano(o.W, o.alero) }] });

export const CENTROS = [
  // --- Valle Nevado
  { n: 'Hotel Valle Nevado, torre oeste', foto: '17293819, 145777638', lat: -33.35365, lon: -70.24892, L: 19, W: 48, h: 165, muro: ROJO, techo: ROJO, // techo en V: baja desde el poniente y vuelve a subir al oriente
    partes: [{ du: 0, dv: 0, lu: 19, lv: 48, corre: 'v', perfil: [[-24, 14], [-11.5, 7], [24, 20]], ventanas: true }] },
  simple({ n: 'Hotel Valle Nevado, zócalo', foto: '17293819, 145777647', lat: -33.35321, lon: -70.24866, L: 104, W: 53, h: 164, muro: ROJO, techo: GRIS, alero: 6.2 }),
  { n: 'Torre oriente bajo el hotel', foto: '53887694, 145777638', lat: -33.35355, lon: -70.24811, L: 15.5, W: 33.5, h: 180, muro: ROJO, techo: CLARO, franjas: { az: 215, n: 5, ancho: 1, color: [0.14, 0.045, 0.03] },
    partes: [{ du: 0, dv: 0, lu: 15.5, lv: 33.5, corre: 'v', perfil: [[-16.75, 20], [-11, 20], [-11, 16], [16.75, 16]], ventanas: true }] },
  { n: 'Hotel de madera frente al estacionamiento', foto: '55281347, 55231856, 25263951', lat: -33.35456, lon: -70.24888, L: 21.5, W: 42, h: 161, muro: LADRILLO, techo: PARDO, franjas: { az: 15, n: 1, ancho: 0.9, color: AMARILLO, solo: 0 },
    partes: [{ du: 0, dv: -10.5, lu: 21.5, lv: 21, corre: 'v', perfil: plano(21, 10), techo: CLARO }, { du: 0, dv: 10.5, lu: 21.5, lv: 21, corre: 'u', perfil: [[-10.75, 9], [4, 15], [10.75, 11.5]] }] },
  ...[[-33.35488, -70.24948, 37, 13.5, 125, 21], [-33.35541, -70.24953, 36.5, 14, 131, 21], [-33.35623, -70.24952, 48.5, 15.5, 130, 20], [-33.35738, -70.24951, 39, 13, 129, 14.5]].map(([lat, lon, L, W, h, alero], i) =>
    simple({ n: 'Edificio poniente ' + (i + 1), foto: '17293819, 25263951, 55231856', lat, lon, L, W, h, muro: CREMA, muro2: MADERA, corte: alero - 8.5, techo: GRIS, alero, cumbre: alero + 4.5, vuelo: 1.1, balcones: { az: 270, n: 3, color: MADERA }, chimeneas: 3 })),
  simple({ n: 'Edificio gris de techo pardo', foto: '55281347, 55231856', lat: -33.35521, lon: -70.2488, L: 37, W: 15.5, h: 130, muro: [0.36, 0.34, 0.31], techo: PARDO, alero: 12.5, cumbre: 17, vuelo: 1 }),
  simple({ n: 'Edificio crema oriente', foto: '55281347, 55231856', lat: -33.35593, lon: -70.2487, L: 47, W: 15, h: 109, muro: CREMA, techo: PARDO, alero: 19, cumbre: 23.5, vuelo: 1, balcones: { az: 90, n: 5, color: PARDO } }),
  ...[[-33.35806, -70.24978, 31.5, 26], [-33.35841, -70.25, 32.5, 24.5]].map(([lat, lon, L, W], i) =>
    simple({ n: 'Torre sur ' + (i + 1), foto: '55231856, 55281347', lat, lon, L, W, h: 165, muro: CREMA, muro2: [0.27, 0.29, 0.25], corte: 13, techo: PARDO, alero: 22, cumbre: 28, vuelo: 1 })),
  simple({ n: 'Galpón rojo del estacionamiento', foto: '55231856, 25263951', lat: -33.35451, lon: -70.24941, L: 29, W: 7.5, h: 143, muro: LADRILLO, techo: GRIS, alero: 3.2, cumbre: 5.6, vuelo: 0.6 }),
  simple({ n: 'Galpón rojo sur', foto: '55231856', lat: -33.35679, lon: -70.24903, L: 20.5, W: 36.5, h: 38, muro: ROJO, techo: GRIS, alero: 5, cumbre: 11, vuelo: 0.6 }),
  // --- El Colorado: asignados ajustando la cámara de la foto 2536729 a las huellas (error máximo 38 px de 1.280)
  simple({ n: 'Torre rosada', foto: '2536729', lat: -33.34712, lon: -70.2919, L: 17.5, W: 15, h: 248, muro: [0.50, 0.41, 0.36], techo: [0.24, 0.20, 0.18], alero: 29, cumbre: 32.5, vuelo: 0.9, balcones: { az: 265, n: 2, color: [0.24, 0.08, 0.06] }, chimeneas: 2 }),
  simple({ n: 'Torre parda', foto: '2536729', lat: -33.34684, lon: -70.29193, L: 18, W: 17, h: 2, muro: [0.30, 0.24, 0.165], techo: [0.22, 0.18, 0.15], alero: 26, cumbre: 29.5, vuelo: 0.9, balcones: { az: 265, n: 2, color: [0.24, 0.10, 0.07] }, chimeneas: 2 }),
  simple({ n: 'Edificio de balcones pardos', foto: '2536729', lat: -33.34658, lon: -70.29187, L: 17.5, W: 14.5, h: 130, muro: [0.33, 0.26, 0.17], techo: PARDO, alero: 22.5, balcones: { az: 265, n: 3, color: TRONCO } }),
  simple({ n: 'Edificio ocre escalonado', foto: '2536729', lat: -33.34634, lon: -70.29186, L: 27.5, W: 17.5, h: 3, muro: [0.38, 0.28, 0.12], techo: PARDO, chimeneas: 2, alero: 19, cumbre: 24, vuelo: 0.6, balcones: { az: 200, n: 2, color: PARDO } }),
  simple({ n: 'Bloque pardo rojizo', foto: '2536729', lat: -33.34612, lon: -70.29184, L: 17.5, W: 20, h: 129, muro: [0.12, 0.045, 0.035], techo: NEGRO, alero: 23, franjas: { az: 200, n: 2, ancho: 1.6, color: [0.42, 0.33, 0.16] } }),
  simple({ n: 'Edificio negro y amarillo', foto: '2536729', lat: -33.34702, lon: -70.29115, L: 20.5, W: 26, h: 247, muro: NEGRO, techo: NEGRO, alero: 22, vuelo: 1.3, franjas: { az: 265, n: 3, ancho: 2.2, color: AMARILLO }, chimeneas: 2 }),
  simple({ n: 'Chalet blanco de balcones', foto: '2536729', lat: -33.34737, lon: -70.29167, L: 18.5, W: 12, h: 125, muro: BLANCO, techo: [0.15, 0.09, 0.05], alero: 15, cumbre: 19, vuelo: 1.8, balcones: { az: 265, n: 3, color: [0.22, 0.13, 0.065] } }),
  ...[[-33.346799, -70.29247, 14, 11, 127], [-33.346817, -70.292265, 13.5, 10.5, 115], [-33.346977, -70.292382, 12, 11, 124], [-33.347125, -70.292495, 14.5, 11, 125], [-33.347138, -70.292257, 14, 11, 127]].map(([lat, lon, L, W, h], i) =>
    simple({ n: 'Casas rojas ' + (i + 1), foto: '2536729', lat, lon, L, W, h, muro: [0.19, 0.026, 0.032], techo: GRIS, alero: 9.3, cumbre: 11.3, vuelo: 0.4, balcones: { az: 265, n: 2, color: [0.07, 0.03, 0.03] } })),
  // --- La Parva: foto 108210572, con cámara georreferenciada
  ...[[-33.33306, -70.28746, 23, 11.5, 182, 14.5], [-33.33296, -70.28714, 20.5, 11, 185, 14.5], [-33.33289, -70.2868, 21.5, 12.5, 195, 11.5], [-33.33342, -70.28756, 27, 14.5, 162, 14.5]].map(([lat, lon, L, W, h, alero], i) =>
    simple({ n: 'Edificio blanco del Alpha ' + (i + 1), foto: '108210572', lat, lon, L, W, h, muro: BLANCO, techo: GRIS, alero, cumbre: alero + 2.6, vuelo: 0.9, balcones: { az: 300, n: 2, color: [0.23, 0.115, 0.055] }, chimeneas: 2 })),
  // --- Farellones
  simple({ n: 'Refugio Uno', foto: '104513836', lat: -33.354859, lon: -70.31807, L: 25, W: 23, h: 184, muro: BLANCO, muro2: TRONCO, corte: 2.6, techo: [0.11, 0.07, 0.05], alero: 5.4, cumbre: 9.4, vuelo: 1.8 }),
];

const PISO = 3.1;
// B: el Builder de city.js; X, Z: de grados a metros; (ax, az): el ancla de la malla; suelo(x, z): cota del terreno.
export function dibujarCentro(B, e, { X, Z, ax, az, suelo }) {
  const x = X(e.lon), z = Z(e.lat), a = (e.h * Math.PI) / 256, u = [Math.cos(a), Math.sin(a)], v = [-Math.sin(a), Math.cos(a)], y0 = suelo(x, z);
  const punto = (p, q, y) => [x - ax + u[0] * p + v[0] * q, y, z - az + u[1] * p + v[1] * q];
  const cara = (P, U, V, n, color, tipo) => { for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) { B.pos.push(...P[k]); B.nrm.push(...n); B.col.push(...color); B.info.push(U[k], V[k], tipo); } };
  let tope = 0; const bloques = []; // los mismos cuerpos, para que choquen (Solidos)
  for (const p of e.partes) {
    const pu = p.lu / 2, pv = p.lv / 2; let bajo = y0;
    for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const q = punto(p.du + i * pu, p.dv + j * pv, 0); bajo = Math.min(bajo, suelo(q[0] + ax, q[2] + az)); }
    const T = p.perfil, alero = y0 + Math.min(...T.map((t) => t[1])), piso0 = alero - Math.ceil((alero - bajo + 1) / PISO) * PISO; // los pisos se cuentan desde el alero
    // Ejes de la parte: t recorre el perfil, s es el largo sobre el que se repite.
    const enV = p.corre === 'v', S = enV ? pu : pv, P = (t, s, y) => (enV ? punto(p.du + s, p.dv + t, y) : punto(p.du + t, p.dv + s, y));
    const nt = enV ? v : u, ns = enV ? u : v, corte = e.muro2 ? y0 + e.corte : Infinity, alt = (y) => y - piso0;
    const muro = (A, C, n, ya0, ya1, yb0, yb1, len, color, tipo) => // muro entre dos puntos (t, s), de ya0..yb0 (abajo) a ya1..yb1 (arriba)
      cara([P(...A, ya0), P(...C, yb0), P(...C, yb1), P(...A, ya1)], [len[0], len[1], len[1], len[0]], [ya0, yb0, yb1, ya1].map(alt), n, color, tipo);
    const pano = (A, C, n, h1, h2, len, tipoAlto) => { // un paño: tramo bajo, tramo alto de otro color y lo que pasa del alero
      const c = Math.min(corte, alero);
      muro(A, C, n, piso0, c, piso0, c, len, e.muro, 0);
      if (c < alero) muro(A, C, n, c, alero, c, alero, len, e.muro2, 0);
      if (h1 > alero || h2 > alero) muro(A, C, n, alero, h1, alero, h2, len, e.muro2 || e.muro, tipoAlto);
    };
    for (const s of [-1, 1]) for (let i = 0; i < T.length - 1; i++) if (T[i + 1][0] > T[i][0])
      pano([T[i][0], s * S], [T[i + 1][0], s * S], [ns[0] * s, 0, ns[1] * s], y0 + T[i][1], y0 + T[i + 1][1], [T[i][0] + 60, T[i + 1][0] + 60], p.ventanas ? 0 : 2);
    for (const [t, s] of [[T[0], -1], [T[T.length - 1], 1]]) pano([t[0], -S], [t[0], S], [nt[0] * s, 0, nt[1] * s], y0 + t[1], y0 + t[1], [60 - S, 60 + S], 0);
    const vuelo = e.vuelo || 0, techo = p.techo || e.techo;
    { // un bloque por tramo continuo del techo: donde el perfil da un salto hay un muro
      const o = punto(p.du, p.dv, 0);
      for (let i = 0, j = 1; j <= T.length; j++) if (j === T.length || T[j][0] - T[j - 1][0] < 0.01) {
        if (j - i > 1) bloques.push({ x: o[0] + ax, z: o[2] + az, nt, ns, S, vuelo, izq: i === 0 ? vuelo : 0, der: j === T.length ? vuelo : 0, T: T.slice(i, j).map(([t, h]) => [t, y0 + h + 0.05]) });
        i = j;
      }
    }
    for (let i = 0; i < T.length - 1; i++) {
      let [t0, h0] = T[i], [t1, h1] = T[i + 1]; const dt = t1 - t0;
      if (dt < 0.01) { const s = h1 > h0 ? -1 : 1; muro([t0, -S], [t0, S], [nt[0] * s, 0, nt[1] * s], y0 + Math.min(h0, h1), y0 + Math.max(h0, h1), y0 + Math.min(h0, h1), y0 + Math.max(h0, h1), [60 - S, 60 + S], e.muro, 2); continue; }
      const m = (h1 - h0) / dt, l = Math.hypot(1, m), n = [(-nt[0] * m) / l, 1 / l, (-nt[1] * m) / l];
      if (i === 0) { t0 -= vuelo; h0 -= m * vuelo; } if (i === T.length - 2) { t1 += vuelo; h1 += m * vuelo; }
      cara([P(t0, -S - vuelo, y0 + h0 + 0.05), P(t1, -S - vuelo, y0 + h1 + 0.05), P(t1, S + vuelo, y0 + h1 + 0.05), P(t0, S + vuelo, y0 + h0 + 0.05)], [0, 0, 0, 0], [0, 0, 0, 0], n, techo, 2);
    }
    tope = Math.max(tope, ...T.map((t) => t[1]));
    // Balcones y franjas en la fachada que mira al rumbo pedido (0 = norte, 90 = oriente).
    for (const [d, esFranja] of [[e.balcones, false], [e.franjas, true]]) {
      if (!d || (d.solo !== undefined && e.partes[d.solo] !== p)) continue;
      const g = (d.az * Math.PI) / 180, dir = [Math.sin(g), -Math.cos(g)];
      const F = [[u, v, pu, pv, 1], [u, v, pu, pv, -1], [v, u, pv, pu, 1], [v, u, pv, pu, -1]].map(([n, l, dn, dl, s]) => ({ n: [n[0] * s, n[1] * s], l, dn, dl, eje: n === u, s, c: (n[0] * dir[0] + n[1] * dir[1]) * s })).sort((q, r) => r.c - q.c)[0];
      const Q = (l, o, y) => { const w = F.s * (F.dn + o); return F.eje ? punto(p.du + w, p.dv + l, y) : punto(p.du + l, p.dv + w, y); };
      const caja = (l, medio, fondo, ya, yb) => {
        const N = [F.n[0], 0, F.n[1]], O = [0, 0, 0, 0];
        cara([Q(l - medio, fondo, ya), Q(l + medio, fondo, ya), Q(l + medio, fondo, yb), Q(l - medio, fondo, yb)], O, O, N, d.color, 2);
        for (const s of [-1, 1]) cara([Q(l + s * medio, 0, ya), Q(l + s * medio, fondo, ya), Q(l + s * medio, fondo, yb), Q(l + s * medio, 0, yb)], O, O, [F.l[0] * s, 0, F.l[1] * s], d.color, 2);
        cara([Q(l - medio, 0, yb), Q(l + medio, 0, yb), Q(l + medio, fondo, yb), Q(l - medio, fondo, yb)], O, O, [0, 1, 0], d.color, 2);
      };
      for (let i = 0; i < d.n; i++) {
        const l = ((i + 0.5) / d.n - 0.5) * 2 * F.dl;
        if (esFranja) caja(l, d.ancho / 2, 0.35, piso0, alero); else for (let y = piso0 + PISO * 2; y < alero - 1; y += PISO) if (y > bajo + 2) caja(l, 1.6, 1.3, y, y + 1);
      }
    }
  }
  for (let i = 0; i < (e.chimeneas || 0); i++) { // sobre la cumbrera
    const p = e.partes[0], q = punto(((i + 0.5) / e.chimeneas - 0.5) * p.lu * 0.8, p.lv * 0.12, 0), h = Math.max(...p.perfil.map((t) => t[1]));
    B.box(q[0], y0 + h - 1.2, q[2], 1, 1, 2.6, -a, [0.09, 0.07, 0.06], 2, [0.05, 0.05, 0.05]);
  }
  return { x, z, tope: y0 + tope, r: Math.max(e.L, e.W) * 0.6, bloques };
}

// Choque de esos edificios, y de todas las torres de city.js, con la forma que se dibuja. Mismas reglas que los de la ciudad (urban.js): a menos de 0,9 m
// bajo el techo ya no hay muro, y desde 1,3 m más abajo se sube a él. El alero no ataja al que pasa por debajo.
const NADA = [];
export class Solidos {
  // `base`: otro Solidos ya armado, que va primero; su grilla se copia en vez de rehacerla (no se le toca ninguna lista).
  constructor(bloques, base = null) {
    this.b = base ? [...base.b, ...bloques] : bloques;
    for (const b of bloques) { b.t0 = b.T[0][0]; b.t1 = b.T[b.T.length - 1][0]; b.R = Math.hypot(Math.max(-b.t0, b.t1), b.S) + 3; }
    this.celdas = new Map(base?.celdas); this.mias = base ? new Set() : null; // cada bloque, en todas las celdas de 64 m que toca: son miles y se consulta en cada cuadro
    this._anota(bloques);
  }
  // Lo que llega o se va después, sin rehacer la grilla (rehacerla tomaba decenas de ms). Queda igual que armada de una vez.
  agrega(bloques) {
    for (const b of bloques) { b.t0 = b.T[0][0]; b.t1 = b.T[b.T.length - 1][0]; b.R = Math.hypot(Math.max(-b.t0, b.t1), b.S) + 3; this.b.push(b); }
    this._anota(bloques);
  }
  saca(fuera) { // Set de bloques
    if (!fuera.size) return;
    this.b = this.b.filter((b) => !fuera.has(b));
    const tocadas = new Set(); for (const b of fuera) for (let i = Math.floor((b.x - b.R) / 64); i <= Math.floor((b.x + b.R) / 64); i++) for (let j = Math.floor((b.z - b.R) / 64); j <= Math.floor((b.z + b.R) / 64); j++) tocadas.add(i * 65536 + j);
    for (const k of tocadas) { const l = this.celdas.get(k); if (!l) continue; const q = l.filter((b) => !fuera.has(b)); if (q.length < l.length) { this.celdas.set(k, q); this.mias?.add(k); } }
  }
  _anota(bloques) {
    const mias = this.mias;
    for (const b of bloques) for (let i = Math.floor((b.x - b.R) / 64); i <= Math.floor((b.x + b.R) / 64); i++) for (let j = Math.floor((b.z - b.R) / 64); j <= Math.floor((b.z + b.R) / 64); j++) {
      const k = i * 65536 + j; let l = this.celdas.get(k);
      if (mias && !mias.has(k)) { mias.add(k); this.celdas.set(k, (l = l ? l.slice() : [])); } else if (!l) this.celdas.set(k, (l = []));
      l.push(b);
    }
  }
  _cerca(x, z) { return this.celdas.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) || NADA; }
  _alto(b, t) { // cota del techo; los extremos siguen con su pendiente (alero)
    const T = b.T; let i = 0; while (i < T.length - 2 && T[i + 1][0] < t) i++;
    return T[i][1] + ((T[i + 1][1] - T[i][1]) * (t - T[i][0])) / (T[i + 1][0] - T[i][0]);
  }
  _en(x, z, y, r) { // bloques que a la altura y tienen muro a menos de r de (x, z)
    const out = [];
    for (const b of this._cerca(x, z)) {
      const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > b.R * b.R) continue;
      const t = dx * b.nt[0] + dz * b.nt[1], s = dx * b.ns[0] + dz * b.ns[1];
      if (t > b.t0 - r && t < b.t1 + r && Math.abs(s) < b.S + r && y < this._alto(b, Math.max(b.t0, Math.min(b.t1, t))) - 0.9) out.push([b, t, s]);
    }
    return out;
  }
  // Techo en (x, z). Dentro de los muros vale siempre; en el alero, solo para quien ya está a su altura.
  techo(x, z, y = Infinity) {
    let m = -Infinity;
    for (const b of this._cerca(x, z)) {
      const dx = x - b.x, dz = z - b.z, t = dx * b.nt[0] + dz * b.nt[1], s = Math.abs(dx * b.ns[0] + dz * b.ns[1]);
      if (t < b.t0 - b.izq || t > b.t1 + b.der || s > b.S + b.vuelo) continue;
      const h = this._alto(b, t); if (h > m && ((t >= b.t0 && t <= b.t1 && s <= b.S) || y > h - 1.3)) m = h;
    }
    return m;
  }
  // Saca (x, z), a la altura y, por el muro más cercano que dé a un lugar libre. null si no toca nada.
  choque(x, z, y, r = 0.38) {
    const x0 = x, z0 = z, q = r + 0.001;
    for (let k = 0, D = this._en(x, z, y, r); D.length; k++) {
      if (k === 4) { // rincón entre dos edificios: el punto libre más cercano
        for (let d = 0.4; d < 60; d += 0.4) for (let a = 0; a < 24; a++) { const px = x0 + Math.cos(a * 0.2618) * d, pz = z0 + Math.sin(a * 0.2618) * d; if (!this._en(px, pz, y, r).length) { x = px; z = pz; d = 60; break; } }
        break;
      }
      let best = null;
      for (const [b, t, s] of D) for (const [n, d] of [[b.nt, b.t0 - q - t], [b.nt, b.t1 + q - t], [b.ns, -b.S - q - s], [b.ns, b.S + q - s]]) {
        const px = x + n[0] * d, pz = z + n[1] * d, c = Math.abs(d) + (this._en(px, pz, y, r).length ? 1000 : 0); // primero, las salidas libres
        if (!best || c < best.c) best = { c, x: px, z: pz };
      }
      x = best.x; z = best.z; D = this._en(x, z, y, r);
    }
    const d = Math.hypot(x - x0, z - z0); return d > 0 ? { x, z, nx: (x - x0) / d, nz: (z - z0) / d } : null;
  }
  // El mismo choque para el que vuela o va muy rápido: de a 40 cm, para no saltarse un muro.
  vuela(x, z, y, qx, qz, r = 0.8) {
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4)), dx = (qx - x) / n, dz = (qz - z) / n; let hit = null;
    for (let i = 0; i < n; i++) {
      const c = this.choque(x + dx, z + dz, y, r); if (!c) { x += dx; z += dz; continue; }
      hit = c; if (Math.hypot(c.x - x, c.z - z) > 1.7 && !this._en(x, z, y, 0.05).length) break; // rincón sin salida: se queda donde cabía
      x = c.x; z = c.z;
    }
    return hit && { x, z, nx: hit.nx, nz: hit.nz };
  }
}
