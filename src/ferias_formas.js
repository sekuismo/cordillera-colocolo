// Las formas de la feria libre. Nada de esto es del catastro: rubros, colores, medidas y la mercadería son supuestos, sin marcas.
// Un molde es una lista de vértices [x, y, z, nx, ny, nz, r, g, b, sol]: x a lo largo de la calle, z desde el centro del puesto
// hacia atrás (−z mira al pasillo). r = −1 y −2 son los dos colores del toldo, que se ponen al armar. sol: cuánto sol le llega.
export const PASO_MOLDE = 10;

const lin = (hex) => [0, 2, 4].map((i) => { const c = ((parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4; return 0.6 * c + 0.1 * c * c * c; });
const C = Object.fromEntries(Object.entries({
  fierro: '8A9098', madera: '8A6A44', madera2: 'A98757', carton: 'B08A5C', paño: '2E5A3A', blanco: 'DCDAD2', hielo: 'D8E6EC', negro: '1E1F22', vidrio: '5A6E78',
  tomate: 'D63A24', tomate2: 'E4632A', lechuga: '79B63C', lechuga2: '9CCB52', italiano: '3F7A2C', choclo: 'B9C45A', choclo2: 'E9CF4E', papa: 'B9925C', cebolla: 'C98E3E', zanahoria: 'E8741E',
  pimenton: 'C9261E', pimenton2: '3E8A30', pepino: '2F6B33', poroto: '5C9A38', sandia: '2F6E34', sandia2: '1E4A26', pulpa: 'D8323A', melon: 'D9C27A', durazno: 'F09A3C', durazno2: 'E2602E',
  uva: '5A2A5C', uva2: 'A9B84A', platano: 'EBC52C', naranja: 'F28C18', ciruela: '6E2440', damasco: 'F2A828', huevo: 'D9B08C', pescado: '9FAAB2', salmon: 'E07A5A',
  aji: '8C1C12', nuez: '8A5A30', pasa: '3E2418', oregano: '6E7A34', curry: 'C99018', aceituna: '26221A', aceituna2: '6E7428', queso: 'EBD27A',
  ropa1: '2B3E63', ropa2: '8C2F3A', ropa3: 'D8D2C4', ropa4: '3C6E58', ropa5: '1F2124', ropa6: 'C9885A', azul: '1F62B8', verde: '2C8C4A', rojo: 'C02A22', amarillo: 'E8B820', morado: '6B3A8C',
  maceta: 'A8502E', hoja: '3C7A2A', hoja2: '6A9A34', hojaSeca: '8A7A36', flor: 'D8447A', piel: 'B5876A', piel2: '9A6A4A', pelo: '241A14', delantal: 'D8D4C8', goma: '17181A', agua: '2A3338',
}).map(([k, v]) => [k, lin(v)]));
export const TOLDOS = ['2F7A46', '1F5FA8', 'C22E26', 'E06E1C', 'E2B21E', '1E8C8C', '2B4C8C', 'B8B4A6'].map(lin);
export const BLANCO_SUCIO = lin('D6D2C4');
const T1 = [-1, 0, 0], T2 = [-2, 0, 0];

// ---------- piezas ----------
function tri(M, a, b, c, col, sol = 1) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  M.push(a[0], a[1], a[2], nx, ny, nz, col[0], col[1], col[2], sol, b[0], b[1], b[2], nx, ny, nz, col[0], col[1], col[2], sol, c[0], c[1], c[2], nx, ny, nz, col[0], col[1], col[2], sol);
}
const quad = (M, a, b, c, d, col, sol) => { tri(M, a, b, c, col, sol); tri(M, a, c, d, col, sol); };
// caja sin la cara de abajo; giro opcional en planta
function caja(M, x, y, z, sx, sy, sz, col, sol, giro = 0) {
  const co = Math.cos(giro), si = Math.sin(giro), p = (i, j, k) => { const a = (i * sx) / 2, b = (k * sz) / 2; return [x + a * co - b * si, y + j * sy, z + a * si + b * co]; };
  quad(M, p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), col, sol); quad(M, p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), col, sol);
  quad(M, p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), col, sol); quad(M, p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), col, sol);
  quad(M, p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), col, sol);
}
// una fruta: octaedro (8 caras); en un cerro (tapa) las 4 de abajo no se ven y no van
function bola(M, x, y, z, rx, ry, rz, col, sol, giro = 0, tapa = false) {
  const c = Math.cos(giro), s = Math.sin(giro), E = [[x + rx * c, y, z + rx * s], [x - rz * s, y, z + rz * c], [x - rx * c, y, z - rx * s], [x + rz * s, y, z - rz * c]], a = [x, y + ry, z], b = [x, y - ry, z];
  for (let i = 0; i < 4; i++) { tri(M, E[i], a, E[(i + 1) % 4], col, sol); if (!tapa) tri(M, E[(i + 1) % 4], b, E[i], col, sol * 0.75); }
}
// más redonda, para lo grande: dos anillos de seis
function melon(M, x, y, z, rx, ry, rz, col, col2, sol, giro = 0) {
  const c = Math.cos(giro), s = Math.sin(giro), P = (i, h, k) => { const t = (i / 6) * 6.2832, a = Math.cos(t) * rx * k, b = Math.sin(t) * rz * k; return [x + a * c - b * s, y + h * ry, z + a * s + b * c]; };
  for (let i = 0; i < 6; i++) {
    const k = i % 2 ? col : col2;
    quad(M, P(i, -0.5, 0.87), P(i, 0.5, 0.87), P(i + 1, 0.5, 0.87), P(i + 1, -0.5, 0.87), k, sol * 0.9);
    tri(M, P(i, 0.5, 0.87), [x, y + ry, z], P(i + 1, 0.5, 0.87), k, sol);
  }
}
function palo(M, x, y, z, h, r, col, sol) { // poste cuadrado
  quad(M, [x - r, y, z - r], [x + r, y, z - r], [x + r, y + h, z - r], [x - r, y + h, z - r], col, sol); quad(M, [x + r, y, z + r], [x - r, y, z + r], [x - r, y + h, z + r], [x + r, y + h, z + r], col, sol);
  quad(M, [x - r, y, z + r], [x - r, y, z - r], [x - r, y + h, z - r], [x - r, y + h, z + r], col, sol); quad(M, [x + r, y, z - r], [x + r, y, z + r], [x + r, y + h, z + r], [x + r, y + h, z - r], col, sol);
}
const azar = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

// ---------- el puesto ----------
export const ANCHO_TOLDO = 1.49;
// Fierros. 0: dos aguas; 1: plano inclinado.
function fierros(M, forma) {
  const f = forma ? [2.55, 2.25] : [2.3, 2.34];
  for (const x of [-1.38, 1.38]) {
    palo(M, x, 0, -0.92, f[0], 0.022, C.fierro, 0.8); palo(M, x, 0, 0.95, f[1], 0.022, C.fierro, 0.6);
    if (!forma) palo(M, x, 0, 0, 2.66, 0.022, C.fierro, 0.6);
  }
}
// Toldo rayado (o liso: los dos colores iguales al armar), con la caída de adelante y la cortina de atrás.
function toldo(M, forma) {
  const W = ANCHO_TOLDO, A = forma ? [[-1.38, 2.55], [1.12, 2.24]] : [[-1.36, 2.3], [0, 2.7], [1.12, 2.34]];
  for (let i = 0; i < 6; i++) {
    const x0 = -W + (i * W) / 3, x1 = x0 + W / 3, col = i % 2 ? T2 : T1;
    for (let k = 0; k + 1 < A.length; k++) quad(M, [x0, A[k][1], A[k][0]], [x1, A[k][1], A[k][0]], [x1, A[k + 1][1], A[k + 1][0]], [x0, A[k + 1][1], A[k + 1][0]], col, 1);
    const [z, y] = A[0], m = (x0 + x1) / 2; // caída festoneada
    quad(M, [x0, y, z], [x1, y, z], [x1, y - 0.12, z], [x0, y - 0.12, z], col, 1); tri(M, [x0, y - 0.12, z], [x1, y - 0.12, z], [m, y - 0.2, z], col, 1);
  }
  const [z, y] = A[A.length - 1];
  quad(M, [-W, y, z], [W, y, z], [W, y - 0.75, z + 0.05], [-W, y - 0.75, z + 0.05], T1, 0.8);
}
// El mesón: tablones a 0,8 m en pendiente hacia el pasillo, caballetes y un faldón.
function meson(M) {
  quad(M, [-1.42, 0.8, -0.98], [1.42, 0.8, -0.98], [1.42, 0.98, -0.12], [-1.42, 0.98, -0.12], C.madera, 0.5);
  quad(M, [-1.42, 0.74, -0.98], [1.42, 0.74, -0.98], [1.42, 0.8, -0.98], [-1.42, 0.8, -0.98], C.madera2, 0.75);
  quad(M, [-1.4, 0.3, -0.95], [1.4, 0.3, -0.95], [1.4, 0.74, -0.95], [-1.4, 0.74, -0.95], C.paño, 0.55);
  for (const x of [-1.3, 0, 1.3]) { palo(M, x, 0, -0.9, 0.78, 0.025, C.fierro, 0.4); palo(M, x, 0, -0.2, 0.93, 0.025, C.fierro, 0.4); }
}
const alto = (z) => 0.8 + ((z + 0.98) / 0.86) * 0.18; // tabla del mesón

// ---------- la mercadería: un tercio del mesón (0,94 m de ancho), centrada en x = 0 ----------
// Un cerro de fruta: capas cada vez más chicas, en cajón o a granel.
function cerro(M, r, cols, rx, ry, rz, fino) {
  const sx = rx * 2 * 0.95, sz = rz * 2 * 0.95, w = 0.88, d = 0.8, z0 = -0.95;
  caja(M, 0, 0.8, z0 + 0.015, w, 0.07, 0.03, C.madera2, 0.7);
  for (const x of [-w / 2, w / 2]) quad(M, [x, 0.8, z0], [x, 0.98, -0.14], [x, 1.07, -0.14], [x, 0.89, z0], C.madera2, 0.6);
  const paso = fino ? 1 : 1.45;
  for (let capa = 0; capa < 3; capa++) {
    const nx = Math.max(1, Math.round((w - capa * 0.22) / (sx * paso))), nz = Math.max(1, Math.round((d - capa * 0.24) / (sz * paso)));
    if (capa === 2 && !fino) break;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = ((i + 0.5) / nx - 0.5) * (w - capa * 0.22) + (r() - 0.5) * sx * 0.3, z = z0 + 0.05 + capa * 0.14 + ((j + 0.5) / nz) * (d - capa * 0.24);
      bola(M, x, alto(z) + ry * 0.7 + capa * ry * 1.35, z, rx * paso * 1.08, ry * paso, rz * paso * 1.08, cols[(r() * cols.length) | 0], 0.55 + capa * 0.1, r() * 6.28, true);
    }
  }
}
function sacos(M, r, col, rx, fino) { // papas y cebollas: sacos abiertos en el suelo y lo de arriba a la vista
  for (let i = 0; i < 2; i++) {
    const x = -0.24 + i * 0.48, z = -0.62 + r() * 0.1;
    caja(M, x, 0, z, 0.4, 0.62, 0.4, i ? C.carton : C.madera2, 0.55, r() * 0.5 - 0.25);
    for (let n = 0; n < (fino ? 14 : 6); n++) bola(M, x + (r() - 0.5) * 0.32, 0.64 + r() * 0.09 + (n > 9 ? 0.07 : 0), z + (r() - 0.5) * 0.3, rx, rx * 0.8, rx * 0.9, col, 0.7, r() * 6.28, true);
  }
  for (let i = 0; i < 2; i++) caja(M, -0.2 + i * 0.4, 0, 0.0, 0.36, 0.5 + r() * 0.2, 0.34, C.carton, 0.4, r() - 0.5); // sacos cerrados atrás
}
function ruma(M, r, sandia, fino) { // sandías o melones en ruma en el suelo, con una partida arriba de un cajón
  const col = sandia ? C.sandia : C.melon, col2 = sandia ? C.sandia2 : C.melon, rx = sandia ? 0.21 : 0.12, ry = sandia ? 0.14 : 0.1, rz = sandia ? 0.14 : 0.1, nx = sandia ? 2 : 4, nz = sandia ? 3 : 4;
  for (let capa = 0; capa < (sandia ? 3 : 3); capa++) for (let i = 0; i < nx - (capa > 1 ? 1 : 0); i++) for (let j = 0; j < nz - capa; j++) {
    if (!fino && capa === 1 && j % 2) continue;
    melon(M, (i - (nx - 1 - (capa > 1 ? 1 : 0)) / 2) * rx * 2.05, ry + capa * ry * 1.6, -0.9 + capa * rz * 0.9 + j * rz * 1.95, rx, ry, rz, col, col2, 0.6 + capa * 0.12, (r() - 0.5) * 0.4);
  }
  if (sandia) { // la calada, para mostrar lo roja
    const y = 3 * ry * 1.6 + 0.02;
    tri(M, [-0.11, y, -0.5], [0.11, y, -0.5], [0, y + 0.1, -0.47], C.pulpa, 1); tri(M, [-0.13, y - 0.01, -0.5], [0.13, y - 0.01, -0.5], [0, y - 0.04, -0.5], C.sandia, 1);
  }
}
const PRODUCTOS = {
  // nombre del cartel, precio y cómo se ve
  TOMATE: ['$1.200 KG', (M, r, f) => cerro(M, r, [C.tomate, C.tomate, C.tomate2], 0.047, 0.042, 0.047, f)],
  LECHUGA: ['$800 C/U', (M, r, f) => cerro(M, r, [C.lechuga, C.lechuga2], 0.1, 0.07, 0.1, f)],
  'ZAPALLO ITALIANO': ['3 X $1.000', (M, r, f) => cerro(M, r, [C.italiano], 0.11, 0.04, 0.04, f)],
  CHOCLO: ['5 X $2.000', (M, r, f) => cerro(M, r, [C.choclo, C.choclo, C.choclo2], 0.12, 0.038, 0.038, f)],
  PAPA: ['$900 KG', (M, r, f) => sacos(M, r, C.papa, 0.055, f)],
  CEBOLLA: ['$800 KG', (M, r, f) => sacos(M, r, C.cebolla, 0.058, f)],
  ZANAHORIA: ['$700 KG', (M, r, f) => cerro(M, r, [C.zanahoria], 0.09, 0.03, 0.03, f)],
  PIMENTON: ['3 X $1.000', (M, r, f) => cerro(M, r, [C.pimenton, C.pimenton2, C.pimenton], 0.052, 0.055, 0.052, f)],
  PEPINO: ['3 X $1.000', (M, r, f) => cerro(M, r, [C.pepino], 0.1, 0.035, 0.035, f)],
  'POROTO VERDE': ['$2.000 KG', (M, r, f) => cerro(M, r, [C.poroto, C.italiano], 0.07, 0.028, 0.028, f)],
  SANDIA: ['$3.000 C/U', (M, r, f) => ruma(M, r, true, f)],
  MELON: ['$1.500 C/U', (M, r, f) => ruma(M, r, false, f)],
  DURAZNO: ['$1.500 KG', (M, r, f) => cerro(M, r, [C.durazno, C.durazno, C.durazno2], 0.05, 0.047, 0.05, f)],
  UVA: ['$2.000 KG', (M, r, f) => cerro(M, r, [C.uva, C.uva, C.uva2], 0.055, 0.045, 0.065, f)],
  NARANJA: ['$1.200 KG', (M, r, f) => cerro(M, r, [C.naranja], 0.052, 0.05, 0.052, f)],
  DAMASCO: ['$1.800 KG', (M, r, f) => cerro(M, r, [C.damasco, C.durazno], 0.04, 0.038, 0.04, f)],
  CIRUELA: ['$1.500 KG', (M, r, f) => cerro(M, r, [C.ciruela, C.pimenton], 0.038, 0.036, 0.038, f)],
  PLATANO: ['$1.300 KG', (M, r, f) => { // cajones y racimos colgados del fierro
    cerro(M, r, [C.platano], 0.11, 0.035, 0.035, f);
    for (const x of [-0.3, 0, 0.3]) { palo(M, x, 1.78, -0.88, 0.5, 0.006, C.fierro, 0.8); for (let i = 0; i < 6; i++) bola(M, x + (r() - 0.5) * 0.13, 1.6 + i * 0.04 + r() * 0.05, -0.88 + (r() - 0.5) * 0.1, 0.035, 0.11, 0.035, C.platano, 0.9, r() * 6); }
  }],
  HUEVOS: ['$6.500 BANDEJA', (M, r, f) => { for (let p = 0; p < 3; p++) { const x = -0.3 + p * 0.3, n = 2 + ((r() * 4) | 0); caja(M, x, 0.84, -0.6, 0.28, n * 0.06, 0.52, C.carton, 0.6); for (let i = 0; i < 4; i++) for (let j = 0; j < (f ? 6 : 3); j++) bola(M, x - 0.1 + i * 0.065, 0.87 + n * 0.06, -0.82 + j * (f ? 0.085 : 0.17), 0.024, 0.032, 0.024, C.huevo, 0.75); } }],
  PESCADO: ['$6.000 KG', (M, r, f) => { // el carro blanco con hielo
    caja(M, 0, 0.55, -0.55, 0.92, 0.45, 0.8, C.blanco, 0.85); caja(M, 0, 1.0, -0.55, 0.82, 0.05, 0.7, C.hielo, 0.8);
    for (let i = 0; i < (f ? 9 : 5); i++) bola(M, -0.3 + (i % 3) * 0.3, 1.09, -0.77 + ((i / 3) | 0) * 0.22, 0.13, 0.035, 0.05, i % 4 ? C.pescado : C.salmon, 0.85, (r() - 0.5) * 0.6);
    for (const x of [-0.38, 0.38]) caja(M, x, 0, -0.55, 0.08, 0.55, 0.7, C.fierro, 0.4);
  }],
  'FRUTOS SECOS': ['$2.500 1/4', (M, r, f) => sacosChicos(M, r, [C.nuez, C.pasa, C.damasco, C.carton], f)],
  'ALIÑOS': ['$500 BOLSA', (M, r, f) => sacosChicos(M, r, [C.aji, C.oregano, C.curry, C.nuez], f)],
  ACEITUNAS: ['$1.000 1/4', (M, r, f) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -0.3 + i * 0.3, z = -0.72 + j * 0.34, y = alto(z); caja(M, x, y, z, 0.24, 0.24, 0.24, C.blanco, 0.75, 0.785); for (let n = 0; n < (f ? 7 : 3); n++) bola(M, x + (r() - 0.5) * 0.14, y + 0.26, z + (r() - 0.5) * 0.14, 0.035, 0.028, 0.035, (i + j) % 2 ? C.aceituna : C.aceituna2, 0.7); } }],
  QUESO: ['$7.000 KG', (M, r) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) melon(M, -0.3 + i * 0.3, alto(-0.7 + j * 0.32) + 0.07, -0.7 + j * 0.32, 0.13, 0.07, 0.13, C.queso, C.queso, 0.7); caja(M, 0, 0.98, -0.2, 0.86, 0.3, 0.12, C.vidrio, 0.6); }],
  'ROPA': ['$1.000 C/U', (M, r) => { // colgada y doblada
    const R = [C.ropa1, C.ropa2, C.ropa3, C.ropa4, C.ropa5, C.ropa6];
    palo(M, -0.46, 1.0, -0.55, 1.1, 0.012, C.fierro, 0.6); palo(M, 0.46, 1.0, -0.55, 1.1, 0.012, C.fierro, 0.6); caja(M, 0, 2.08, -0.55, 0.96, 0.025, 0.025, C.fierro, 0.8);
    for (let i = 0; i < 5; i++) { const x = -0.36 + i * 0.18, c = R[(r() * 6) | 0], y = 1.35 + r() * 0.15; quad(M, [x - 0.11, y, -0.5 - i % 2 * 0.06], [x + 0.11, y, -0.55], [x + 0.13, 2.06, -0.55], [x - 0.13, 2.06, -0.55], c, 0.8); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) caja(M, -0.3 + i * 0.3, alto(-0.72 + j * 0.34), -0.72 + j * 0.34, 0.26, 0.05 + r() * 0.12, 0.3, R[(r() * 6) | 0], 0.6);
  }],
  DETERGENTE: ['$3.500 C/U', (M, r, f) => envases(M, r, [C.azul, C.verde, C.blanco, C.morado, C.rojo], f)],
  ABARROTES: ['2 X $1.500', (M, r, f) => envases(M, r, [C.amarillo, C.rojo, C.carton, C.blanco, C.nuez], f)],
  PLANTAS: ['$2.000 C/U', (M, r, f) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = -0.3 + i * 0.3 + (r() - 0.5) * 0.06, z = -0.95 + j * 0.34, y = j === 0 ? 0 : alto(z); caja(M, x, y, z, 0.16, 0.16, 0.16, C.maceta, 0.7); bola(M, x, y + 0.27, z, 0.13, 0.14 + r() * 0.08, 0.13, r() < 0.5 ? C.hoja : C.hoja2, 0.85, r() * 6); if (f && r() < 0.3) bola(M, x, y + 0.42, z, 0.05, 0.05, 0.05, C.flor, 0.9); } }],
  'CACHUREOS': ['', (M, r, f) => cachureos(M, r, f)],
};
function sacosChicos(M, r, cols, fino) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -0.3 + i * 0.3, z = -0.74 + j * 0.34, y = alto(z), col = cols[(i + j * 2 + ((r() * 2) | 0)) % cols.length];
    caja(M, x, y, z, 0.26, 0.18, 0.28, C.carton, 0.65); bola(M, x, y + 0.19, z, 0.14, fino ? 0.09 : 0.07, 0.15, col, 0.75, 0.785);
  }
}
function envases(M, r, cols, fino) {
  for (let fila = 0; fila < 2; fila++) for (let i = 0; i < (fino ? 6 : 3); i++) {
    const w = fino ? 0.14 : 0.28, x = -0.42 + (i + 0.5) * w, z = -0.7 + fila * 0.36, h = 0.18 + r() * 0.16;
    caja(M, x, alto(z), z, w * 0.8, h, 0.14, cols[(r() * cols.length) | 0], 0.7);
  }
}
function cachureos(M, r, fino) { // en el suelo, sobre un paño
  quad(M, [-0.46, 0.015, -0.98], [0.46, 0.015, -0.98], [0.46, 0.015, 0.1], [-0.46, 0.015, 0.1], C.ropa1, 0.8);
  const col = [C.negro, C.blanco, C.rojo, C.azul, C.amarillo, C.madera, C.pescado, C.verde];
  for (let i = 0; i < (fino ? 16 : 8); i++) caja(M, (r() - 0.5) * 0.76, 0.02, -0.9 + r() * 0.9, 0.06 + r() * 0.18, 0.03 + r() * r() * 0.3, 0.05 + r() * 0.14, col[(r() * col.length) | 0], 0.8, r() * 3);
}
export const PRECIO = (n) => PRODUCTOS[n][0];
export const VERDURAS = ['TOMATE', 'LECHUGA', 'ZAPALLO ITALIANO', 'CHOCLO', 'PAPA', 'CEBOLLA', 'ZANAHORIA', 'PIMENTON', 'PEPINO', 'POROTO VERDE'];
export const FRUTAS = ['SANDIA', 'MELON', 'DURAZNO', 'UVA', 'PLATANO', 'NARANJA', 'DAMASCO', 'CIRUELA'];
export const NOMBRES = Object.keys(PRODUCTOS);

// ---------- lo demás ----------
function persona(M, v) { // el feriante, detrás del mesón
  const piel = v & 1 ? C.piel : C.piel2, polera = [C.ropa1, C.ropa2, C.ropa4, C.ropa5, C.blanco, C.azul][v % 6], x = (v % 3 - 1) * 0.55, z = 0.42;
  for (const s of [-0.09, 0.09]) caja(M, x + s, 0, z, 0.13, 0.88, 0.16, C.ropa5, 0.4);
  caja(M, x, 0.88, z, 0.4, 0.6, 0.22, polera, 0.55); quad(M, [x - 0.15, 0.55, z - 0.12], [x + 0.15, 0.55, z - 0.12], [x + 0.13, 1.3, z - 0.12], [x - 0.13, 1.3, z - 0.12], v & 2 ? C.delantal : C.paño, 0.55);
  for (const s of [-0.26, 0.26]) { caja(M, x + s, 0.92, z, 0.09, 0.53, 0.11, polera, 0.55); caja(M, x + s, 0.8, z - 0.04, 0.07, 0.13, 0.09, piel, 0.55); }
  melon(M, x, 1.62, z, 0.125, 0.14, 0.12, piel, piel, 0.7); melon(M, x, 1.71, z + 0.02, 0.135, 0.09, 0.13, v & 4 ? C.pelo : polera, v & 4 ? C.pelo : polera, 0.8);
}
function balanza(M) { // colgada del fierro
  palo(M, 1.0, 1.75, -0.9, 0.55, 0.006, C.fierro, 0.8); caja(M, 1.0, 1.55, -0.9, 0.16, 0.2, 0.07, C.blanco, 0.85); caja(M, 1.0, 1.28, -0.9, 0.28, 0.035, 0.24, C.pescado, 0.8);
  for (const s of [-0.12, 0.12]) palo(M, 1.0 + s, 1.31, -0.9, 0.25, 0.004, C.fierro, 0.8);
}
function cajones(M, r, n) { // apilados junto al puesto, de madera y plástico
  const col = [C.madera2, C.madera, C.verde, C.rojo, C.azul, C.negro];
  for (let p = 0; p < 2; p++) { const x = (p ? 1.0 : -0.9) + (r() - 0.5) * 0.3, c = col[(r() * col.length) | 0]; for (let i = 0; i < n - p; i++) caja(M, x, i * 0.19, 0.72, 0.5, 0.17, 0.34, c, 0.45, (r() - 0.5) * 0.3); }
}
function hojas(M, r, n, rotos, pasillo) { // hojas y basura en el suelo del pasillo (z de −1 − pasillo a −1)
  const col = [C.lechuga, C.hoja2, C.hojaSeca, C.italiano, C.carton, C.blanco];
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 3, z = -1.0 - r() * r() * pasillo, a = r() * 6.28, s = 0.03 + r() * 0.07, co = Math.cos(a) * s, si = Math.sin(a) * s, c = col[(r() * r() * col.length) | 0];
    tri(M, [x - co, 0.025, z - si], [x + si * 0.6, 0.03, z - co * 0.6], [x + co, 0.025, z + si], c, 1);
  }
  if (rotos) { // cajones rotos y agua
    for (let i = 0; i < 2; i++) caja(M, (r() - 0.5) * 2.4, 0, -0.6 + r() * 1.2, 0.45, 0.05 + r() * 0.14, 0.3, C.madera2, 1, r() * 3);
    if (r() < 0.6) { const x = (r() - 0.5) * 2, z = -1 - r() * 0.8, P = (i) => { const a = (i / 7) * 6.2832, k = 0.3 + r() * 0.45; return [x + Math.cos(a) * k, 0.018, z + Math.sin(a) * k * 0.6]; }; const V = [0, 1, 2, 3, 4, 5, 6].map(P); for (let i = 0; i < 7; i++) tri(M, [x, 0.018, z], V[i], V[(i + 1) % 7], C.agua, 1); }
  }
}
function carro(M, r) { // carro de compras de dos ruedas con bolso cuadriculado, parado frente al puesto
  const x = 1.15, z = -1.12, a = [C.rojo, C.azul, C.verde, C.morado][(r() * 4) | 0];
  for (const s of [-0.15, 0.15]) { caja(M, x + s, 0, z, 0.04, 0.16, 0.16, C.goma, 0.8); palo(M, x + s, 0.1, z + 0.08, 0.9, 0.012, C.fierro, 0.8); }
  caja(M, x, 0.18, z, 0.3, 0.46, 0.2, a, 0.9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { const u = x - 0.15 + i * 0.1, v = 0.18 + j * 0.115; quad(M, [u, v, z - 0.102], [u + 0.1, v, z - 0.102], [u + 0.1, v + 0.115, z - 0.102], [u, v + 0.115, z - 0.102], C.negro, 0.9); }
  caja(M, x, 0.98, z + 0.08, 0.34, 0.025, 0.025, C.fierro, 0.9);
  bola(M, x, 0.68, z, 0.12, 0.09, 0.1, C.lechuga, 0.9);
}
function camioneta(M, v) { // de feriante, a lo largo de la calle: blanca casi siempre
  const col = [C.blanco, C.blanco, C.blanco, C.pescado, C.rojo, C.azul, C.negro, C.blanco][v % 8], furgon = v % 3 === 0;
  caja(M, 1.45, 0.45, 0, 1.6, 0.6, 1.75, col, 1); caja(M, 1.15, 1.05, 0, 1.0, 0.68, 1.7, col, 1); // cabina y capó
  for (const z of [-0.86, 0.86]) quad(M, [0.75, 1.15, z], [1.58, 1.15, z], [1.5, 1.63, z], [0.75, 1.63, z], C.vidrio, 1);
  quad(M, [1.66, 1.12, -0.76], [1.66, 1.12, 0.76], [1.655, 1.66, 0.76], [1.655, 1.66, -0.76], C.vidrio, 1);
  caja(M, -0.8, 0.45, 0, 2.9, 0.14, 1.75, C.negro, 0.7);
  if (furgon) caja(M, -0.8, 0.59, 0, 2.85, 1.5, 1.8, v & 1 ? C.blanco : col, 1);
  else {
    caja(M, -0.8, 0.59, -0.85, 2.9, 0.4, 0.06, col, 1); caja(M, -0.8, 0.59, 0.85, 2.9, 0.4, 0.06, col, 1); caja(M, -2.22, 0.59, 0, 0.06, 0.4, 1.75, col, 1);
    for (let i = 0; i < 5; i++) caja(M, -1.9 + i * 0.52, 0.59, (i % 2 - 0.5) * 0.5, 0.46, 0.3 + (i % 3) * 0.2, 0.7, i % 2 ? C.madera2 : C.verde, 0.8, i * 0.2);
  }
  for (const x of [-1.5, 1.6]) for (const z of [-0.82, 0.82]) caja(M, x, 0, z, 0.62, 0.62, 0.2, C.goma, 0.6);
}

// ---------- moldes guardados ----------
const guardados = new Map();
function molde(clave, hacer) { let m = guardados.get(clave); if (!m) { const M = []; hacer(M); guardados.set(clave, (m = Float32Array.from(M))); } return m; }
export const FIERROS = (forma) => molde('f' + forma, (M) => fierros(M, forma));
export const TOLDO = (forma) => molde('t' + forma, (M) => toldo(M, forma));
export const MESON = () => molde('m', meson);
export const PRODUCTO = (nombre, v, fino) => molde(`p${nombre}${v}${fino}`, (M) => PRODUCTOS[nombre][1](M, azar(nombre.length * 977 + nombre.charCodeAt(1) * 31 + v * 7919), fino));
export const PERSONA = (v) => molde('q' + v, (M) => persona(M, v));
export const BALANZA = () => molde('b', balanza);
export const CAJONES = (v, n) => molde(`c${v}${n}`, (M) => cajones(M, azar(v * 131 + 5), n));
export const HOJAS = (v, n, rotos, pasillo) => molde(`h${v}_${n}_${rotos}_${pasillo}`, (M) => hojas(M, azar(v * 613 + 11), n, rotos, pasillo));
export const CARRO = (v) => molde('r' + v, (M) => carro(M, azar(v * 71 + 3)));
export const CAMIONETA = (v) => molde('k' + v, (M) => camioneta(M, v));
// De lejos: el techo de color y un cajón con el color de lo que vende.
const TAPA = { TOMATE: C.tomate, LECHUGA: C.lechuga, 'ZAPALLO ITALIANO': C.italiano, CHOCLO: C.choclo, PAPA: C.papa, CEBOLLA: C.cebolla, ZANAHORIA: C.zanahoria, PIMENTON: C.pimenton, PEPINO: C.pepino, 'POROTO VERDE': C.poroto, SANDIA: C.sandia, MELON: C.melon, DURAZNO: C.durazno, UVA: C.uva, PLATANO: C.platano, NARANJA: C.naranja, DAMASCO: C.damasco, CIRUELA: C.ciruela, HUEVOS: C.carton, PESCADO: C.blanco, 'FRUTOS SECOS': C.nuez, 'ALIÑOS': C.aji, ACEITUNAS: C.aceituna2, QUESO: C.queso, ROPA: C.ropa1, DETERGENTE: C.azul, ABARROTES: C.amarillo, PLANTAS: C.hoja, CACHUREOS: C.ropa5 };
export const LEJOS = (forma, nombre) => molde(`l${forma}${nombre}`, (M) => {
  const W = ANCHO_TOLDO, A = forma ? [[-1.38, 2.5], [1.12, 2.2]] : [[-1.36, 2.24], [0, 2.7], [1.12, 2.32]];
  for (let k = 0; k + 1 < A.length; k++) quad(M, [-W, A[k][1], A[k][0]], [W, A[k][1], A[k][0]], [W, A[k + 1][1], A[k + 1][0]], [-W, A[k + 1][1], A[k + 1][0]], k ? T2 : T1, 1);
  quad(M, [-1.4, 0, -0.9], [1.4, 0, -0.9], [1.4, 0.85, -0.9], [-1.4, 0.85, -0.9], C.madera, 0.6);
  quad(M, [-1.4, 0.85, -0.9], [1.4, 0.85, -0.9], [1.4, 1.1, -0.1], [-1.4, 1.1, -0.1], TAPA[nombre], 0.7);
});
export const CAMIONETA_LEJOS = (v) => molde('j' + v, (M) => { const col = [C.blanco, C.blanco, C.blanco, C.pescado, C.rojo, C.azul, C.negro, C.blanco][v % 8]; caja(M, 1.3, 0.3, 0, 1.9, 1.35, 1.75, col, 1); caja(M, -0.8, 0.3, 0, 2.9, v % 3 === 0 ? 1.75 : 0.7, 1.75, col, 1); });
// Cajones en el suelo, antes de armar.
export const BULTOS = (v) => molde('u' + v, (M) => { const r = azar(v * 41 + 9); for (let i = 0; i < 5; i++) caja(M, (r() - 0.5) * 2.2, i > 2 ? 0.19 : 0, (r() - 0.5) * 1.2, 0.5, 0.18, 0.34, i % 2 ? C.madera2 : C.verde, 1, r() * 3); for (let i = 0; i < 4; i++) palo(M, -1.0 + i * 0.07, 0.02, -0.2, 0.04, 1.1, C.fierro, 1); });
// El poste de cada punta del lienzo.
export const POSTE = () => molde('s', (M) => palo(M, 0, 0, 0, 3.02, 0.025, C.fierro, 1));
