// Vida de barrio: qué va en cada local y su geometría. Sin three ni lienzo, para revisarlo en Node (tools/barrio/revisa.mjs).
// Dónde hay un local, un paradero o una boca de Metro sale de OpenStreetMap; todo lo demás es supuesto (sorteo fijo por lugar).

// ---------- el atlas: nombres y tamaños; las posiciones se calculan aquí y barrio_atlas.js dibuja en ellas ----------
export const PINTADAS = ['ALMACÉN', 'BEBIDAS', 'HELADOS', 'PAN', 'RECARGA', 'BOTILLERÍA', 'HIELO', 'PANADERÍA', 'VERDULERÍA', 'FERRETERÍA', 'VULCANIZACIÓN', 'TALLER', 'BAZAR', 'LIBRERÍA', 'CARNICERÍA', 'COMIDAS', 'PELUQUERÍA', 'ROPA', 'COLCHONES', 'MUEBLES', 'REPUESTOS', 'FUENTE DE SODA', 'SANDWICH', 'EMPANADAS'];
export const PIZARRAS = ['HOY|CAZUELA', 'PAN|AMASADO', 'COLACIONES', 'COMPLETOS|ITALIANOS', 'SOPAIPILLAS', 'PASTEL DE|CHOCLO', 'HUEVOS|DE CAMPO', 'EMPANADAS|DE PINO', 'HELADOS|ARTESANALES', 'CAFÉ|DE GRANO', 'FOTOCOPIAS', 'CORTE|DE PELO', 'CAMBIO|DE ACEITE', 'OFERTA', 'MOTE CON|HUESILLO', 'BEBIDAS|FRÍAS'];
export const CAJAS = ['PAN', 'BEBIDAS', 'HELADOS', 'CAFÉ', 'LLAVES', 'VULCA', 'COMIDAS', 'SCHOP', 'PELO', 'COPIAS'];
export const TILES = [['liso', 32, 32],
  ...PINTADAS.map((t) => ['p:' + t, 256, 64]), ...PIZARRAS.map((t) => ['z:' + t, 128, 160]), ...CAJAS.map((t) => ['c:' + t, 128, 128]),
  ['abierto', 128, 48], ['cortina', 128, 128], ['rayas', 128, 64], ['vitrina', 256, 128], ['reja', 128, 128], ['frutas', 128, 64], ['verduras', 128, 64],
  ['cajon', 128, 64], ['ropa0', 64, 128], ['ropa1', 64, 128], ['ropa2', 64, 128], ['bici', 256, 160], ['hojas', 128, 128], ['flores', 128, 128], ['revistas', 128, 128],
  ['rayado0', 256, 128], ['rayado1', 256, 128], ['rayado2', 256, 128], ['bebidas', 128, 192], ['helados', 128, 64], ['neumatico', 64, 64], ['pano', 128, 64],
  ['giga0', 256, 160], ['giga1', 256, 160], ['giga2', 256, 160], ['saco', 64, 64], ['colchon', 64, 128]];
export const AW = 1024, AH = 2048;
export const LUGAR = {}; // nombre → [x, y, w, h] en el lienzo
{ let x = 0, y = 0, alto = 0; for (const [n, w, h] of TILES) { if (x + w > AW) { x = 0; y += alto; alto = 0; } LUGAR[n] = [x, y, w, h]; x += w; alto = Math.max(alto, h); } if (y + alto > AH) throw new Error('el atlas del barrio no cabe'); }

export const PASO_V = 16; // x y z, nx ny nz, u v, r g b, hora0 hora1, lejos, sesgo, luz
const MURO = 0.988;       // lo pegado al muro se adelanta en profundidad (comercios.js usa 0,991)
export const PASILLO = 1.2; // m libres que deja lo de la vereda

export function azar(x, z, sal) { let h = Math.imul(Math.round(x * 2), 73856093) ^ Math.imul(Math.round(z * 2), 19349663) ^ Math.imul(sal + 101, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }

// ---------- malla ----------
export class Malla {
  constructor(x0 = 0, z0 = 0) { this.x0 = x0; this.z0 = z0; this.v = []; this.cosas = []; this.choques = []; this.h0 = 0; this.h1 = 24; this.lejos = 90; this.sesgo = 1; this.luz = 0; }
  // p: cuatro puntos [x, y, z] del mundo, desde abajo a la izquierda y en contra del reloj visto de frente
  quad(p, tile, col, rx = 1, ry = 1) {
    const [tx, ty, tw, th] = LUGAR[tile], u0 = (tx + 0.5) / AW, u1 = (tx + 0.5 + (tw - 1) * rx) / AW, v1 = (ty + 0.5) / AH, v0 = (ty + 0.5 + (th - 1) * ry) / AH;
    const a = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], b = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]];
    let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v.push(p[i][0] - this.x0, p[i][1], p[i][2] - this.z0, nx, ny, nz, uv[i][0], uv[i][1], col[0], col[1], col[2], this.h0, this.h1, this.lejos, this.sesgo, this.luz);
  }
}

// Marco de un frente: a a lo largo del muro (hacia la derecha de quien mira), y en cota, o hacia la calle.
export function marco(x, z, nx, nz) {
  const tx = nz, tz = -nx;
  return { x, z, nx, nz, tx, tz, p: (a, y, o) => [x + tx * a + nx * o, y, z + tz * a + nz * o], xz: (a, o) => [x + tx * a + nx * o, z + tz * a + nz * o] };
}
const BLANCO = [1, 1, 1];
const lin = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => Math.pow(c, 2.2)); };
const C = Object.fromEntries(Object.entries({
  madera: '#9a6b3f', maderaOsc: '#5b3d24', fierro: '#3a3d40', galv: '#a8acae', negro: '#17181a', blanco: '#eeece6', crema: '#e6dcc0', rojo: '#b3261e', azul: '#1f4e8c', verde: '#2f6b3a',
  amarillo: '#e8b212', naranja: '#d9661c', gris: '#77797a', saco: '#b9a374', barro: '#a3522f', hoja: '#3f6b30', goma: '#1d1d1e', metal: '#8a8f93', piel: '#b98564', celeste: '#4d9fc4', morado: '#6b3a70', luz: '#ffe2a8',
}).map(([k, v]) => [k, lin(v)]));
export const COLOR = C;

// Plano vertical mirando a (Nx, Nz): se lee bien desde ese lado.
export function cara(M, cx, y, cz, Nx, Nz, w, h, tile, col = BLANCO, rx = 1, ry = 1) {
  const ux = Nz * w / 2, uz = -Nx * w / 2;
  M.quad([[cx - ux, y - h / 2, cz - uz], [cx + ux, y - h / 2, cz + uz], [cx + ux, y + h / 2, cz + uz], [cx - ux, y + h / 2, cz - uz]], tile, col, rx, ry);
}
// Caja en el marco F: centro (a, o), base y0, ancho w a lo largo del muro, alto h y fondo d.
export function caja(M, F, a, y0, o, w, h, d, col, frente = 'liso', colF = col) {
  const a0 = a - w / 2, a1 = a + w / 2, o0 = o - d / 2, o1 = o + d / 2, y1 = y0 + h, P = F.p;
  M.quad([P(a0, y0, o1), P(a1, y0, o1), P(a1, y1, o1), P(a0, y1, o1)], frente, colF);
  M.quad([P(a1, y0, o0), P(a0, y0, o0), P(a0, y1, o0), P(a1, y1, o0)], 'liso', col);
  M.quad([P(a1, y0, o1), P(a1, y0, o0), P(a1, y1, o0), P(a1, y1, o1)], 'liso', col);
  M.quad([P(a0, y0, o0), P(a0, y0, o1), P(a0, y1, o1), P(a0, y1, o0)], 'liso', col);
  M.quad([P(a0, y1, o1), P(a1, y1, o1), P(a1, y1, o0), P(a0, y1, o0)], 'liso', col);
}
// Barra entre dos puntos (a, y, o): dos planos cruzados.
function barra(M, F, p, q, g, col) {
  const A = F.p(...p), B = F.p(...q), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], vert = Math.abs(d[1]) > 0.7 * Math.hypot(...d);
  for (const k of vert ? [[F.tx, 0, F.tz], [F.nx, 0, F.nz]] : [[0, 1, 0], [-d[2] / (Math.hypot(d[0], d[2]) || 1), 0, d[0] / (Math.hypot(d[0], d[2]) || 1)]]) {
    const e = k.map((v) => v * g / 2);
    M.quad([[A[0] - e[0], A[1] - e[1], A[2] - e[2]], [B[0] - e[0], B[1] - e[1], B[2] - e[2]], [B[0] + e[0], B[1] + e[1], B[2] + e[2]], [A[0] + e[0], A[1] + e[1], A[2] + e[2]]], 'liso', col);
  }
}
function cilindro(M, F, a, y0, o, r, h, col, n = 6, r1 = r) {
  const at = (i, y, rr) => F.p(a + Math.cos(i * 6.2832 / n) * rr, y, o + Math.sin(i * 6.2832 / n) * rr);
  for (let i = 0; i < n; i++) { M.quad([at(i + 1, y0, r), at(i, y0, r), at(i, y0 + h, r1), at(i + 1, y0 + h, r1)], 'liso', col); }
  for (let i = 0; i < n; i += 2) M.quad([at(i, y0 + h, r1), at(i + 1, y0 + h, r1), at(i + 2, y0 + h, r1), F.p(a, y0 + h, o)], 'liso', col);
}

// ---------- cosas de vereda: cada una recibe (M, F, a, y, o, h) con o = centro respecto del muro ----------
// [ancho a lo largo del muro, fondo, dibujo]
export const COSAS = {
  frutas: [1.5, 0.55, (M, F, a, y, o, k) => {
    for (const [f, alto, fondo] of [[0, 0.42, 0.16], [1, 0.72, -0.1]]) {
      caja(M, F, a, y, o + fondo - 0.02, 1.46, alto - 0.2, 0.22, C.maderaOsc);
      for (let i = 0; i < 3; i++) {
        const c = a - 0.49 + i * 0.49, z = o + fondo; caja(M, F, c, y + alto - 0.2, z, 0.46, 0.16, 0.26, C.madera, 'cajon', BLANCO);
        M.lejos = 60; M.quad([F.p(c - 0.21, y + alto - 0.02, z + 0.14), F.p(c + 0.21, y + alto - 0.02, z + 0.14), F.p(c + 0.21, y + alto + 0.12, z - 0.12), F.p(c - 0.21, y + alto + 0.12, z - 0.12)], (i + f + (k > 0.5)) % 2 ? 'frutas' : 'verduras', BLANCO); M.lejos = 90;
      }
    }
  }],
  gas: [1.2, 0.36, (M, F, a, y, o, k) => {
    for (let i = 0; i < 3; i++) { const c = a - 0.38 + i * 0.38, col = [C.gris, C.azul, C.naranja][(i + Math.floor(k * 3)) % 3]; cilindro(M, F, c, y + 0.03, o, 0.16, 0.62, col, 7); cilindro(M, F, c, y + 0.65, o, 0.16, 0.1, col, 7, 0.07); M.lejos = 40; cilindro(M, F, c, y + 0.75, o, 0.085, 0.09, C.fierro, 5); M.lejos = 90; }
  }],
  sacos: [1.1, 0.42, (M, F, a, y, o) => {
    for (const [c, h0, w] of [[-0.3, 0, 0.5], [0.25, 0, 0.52], [-0.04, 0.34, 0.48]]) { caja(M, F, a + c, y + h0, o, w, 0.34, 0.36, C.saco, 'saco', BLANCO); }
  }],
  ropa: [1.6, 0.45, (M, F, a, y, o, k) => {
    for (const s of [-0.75, 0.75]) barra(M, F, [a + s, y, o], [a + s, y + 1.65, o], 0.05, C.galv);
    barra(M, F, [a - 0.76, y + 1.65, o], [a + 0.76, y + 1.65, o], 0.05, C.galv);
    const cols = [C.rojo, C.azul, C.crema, C.negro, C.verde, C.morado, C.celeste, C.amarillo];
    for (let i = 0; i < 6; i++) { const s = a - 0.6 + i * 0.24, col = cols[(i * 3 + Math.floor(k * 8)) % 8]; M.quad([F.p(s - 0.1, y + 0.6, o + 0.17), F.p(s + 0.14, y + 0.6, o - 0.17), F.p(s + 0.14, y + 1.66, o - 0.17), F.p(s - 0.1, y + 1.66, o + 0.17)], 'ropa' + ((i + Math.floor(k * 3)) % 3), col); }
  }],
  neumaticos: [1.35, 0.6, (M, F, a, y, o, k) => {
    for (const [c, n] of [[-0.34, 3 + Math.floor(k * 2)], [0.34, 2]]) {
      for (let i = 0; i < n; i++) cilindro(M, F, a + c, y + i * 0.21, o, 0.29, 0.19, C.goma, 8);
      M.lejos = 60; const t = y + n * 0.21 - 0.012; M.quad([F.p(a + c - 0.19, t, o + 0.19), F.p(a + c + 0.19, t, o + 0.19), F.p(a + c + 0.19, t, o - 0.19), F.p(a + c - 0.19, t, o - 0.19)], 'neumatico', BLANCO); M.lejos = 90;
    }
  }],
  plantas: [1.3, 0.46, (M, F, a, y, o, k) => {
    for (const [c, r, h] of [[-0.45, 0.16, 0.8], [0, 0.2, 1.05], [0.45, 0.14, 0.62]]) {
      cilindro(M, F, a + c, y, o, r * 0.75, 0.28, C.barro, 6, r);
      for (const [dx, dz] of [[0.22, 0.04], [0.04, 0.2]]) M.quad([F.p(a + c - dx, y + 0.24, o - dz), F.p(a + c + dx, y + 0.24, o + dz), F.p(a + c + dx, y + h, o + dz), F.p(a + c - dx, y + h, o - dz)], k > 0.6 ? 'flores' : 'hojas', BLANCO);
    }
  }],
  colchones: [1.7, 0.42, (M, F, a, y, o, k) => {
    for (let i = 0; i < 2; i++) { const c = a - 0.42 + i * 0.86; M.quad([F.p(c - 0.38, y, o + 0.18 - i * 0.02), F.p(c + 0.38, y, o + 0.18 - i * 0.02), F.p(c + 0.38, y + 1.75, o - 0.14), F.p(c - 0.38, y + 1.75, o - 0.14)], 'colchon', [C.blanco, C.crema, C.celeste][(i + Math.floor(k * 3)) % 3]); }
  }],
  bici: [1.75, 0.3, (M, F, a, y, o) => { cara(M, ...F.p(a, y + 0.55, o + 0.04), F.nx, F.nz, 1.7, 1.06, 'bici', C.rojo); cara(M, ...F.p(a + 0.18, y + 0.52, o - 0.1), F.nx, F.nz, 1.55, 0.97, 'bici', C.azul); }],
  escala: [1.2, 0.42, (M, F, a, y, o, k) => {
    for (const s of [-0.5, -0.12]) barra(M, F, [a + s, y, o + 0.18], [a + s, y + 2.0, o - 0.14], 0.055, C.galv);
    for (let i = 1; i < 7; i++) barra(M, F, [a - 0.5, y + i * 0.28, o + 0.18 - i * 0.045], [a - 0.12, y + i * 0.28, o + 0.18 - i * 0.045], 0.04, C.galv);
    cilindro(M, F, a + 0.28, y, o, 0.19, 0.5, k < 0.5 ? C.azul : C.negro, 8);
    for (let i = 0; i < 4; i++) barra(M, F, [a + 0.44 + i * 0.045, y, o], [a + 0.4 + i * 0.07, y + 1.2 + 0.1 * i, o - 0.08], 0.03, C.maderaOsc);
  }],
  mesas: [1.7, 0.66, (M, F, a, y, o, k) => {
    const silla = k < 0.5 ? C.rojo : C.blanco, mantel = k < 0.33 ? C.crema : k < 0.66 ? C.verde : C.rojo;
    caja(M, F, a, y + 0.72, o, 0.62, 0.04, 0.62, mantel); barra(M, F, [a, y, o], [a, y + 0.72, o], 0.07, C.fierro); caja(M, F, a, y, o, 0.36, 0.03, 0.36, C.fierro);
    for (const s of [-1, 1]) {
      const c = a + s * 0.6; caja(M, F, c, y + 0.43, o, 0.38, 0.05, 0.4, silla); caja(M, F, c + s * 0.18, y + 0.48, o, 0.04, 0.42, 0.38, silla);
      for (const da of [-0.16, 0.16]) for (const dz of [-0.17, 0.17]) barra(M, F, [c + da, y, o + dz], [c + da, y + 0.43, o + dz], 0.035, C.fierro);
    }
    M.lejos = 40; cilindro(M, F, a + 0.1, y + 0.76, o - 0.05, 0.035, 0.2, C.verde, 5); M.lejos = 90;
  }],
  heladera: [0.75, 0.62, (M, F, a, y, o, k) => {
    const col = k < 0.55 ? C.rojo : k < 0.8 ? C.blanco : C.azul; caja(M, F, a, y, o, 0.7, 1.85, 0.56, col);
    cara(M, ...F.p(a, y + 0.93, o + 0.29), F.nx, F.nz, 0.6, 1.45, 'bebidas'); M.luz = 1; cara(M, ...F.p(a, y + 1.75, o + 0.29), F.nx, F.nz, 0.6, 0.14, 'liso', C.blanco); M.luz = 0;
  }],
  helados: [1.05, 0.62, (M, F, a, y, o) => { caja(M, F, a, y, o, 1.0, 0.82, 0.58, C.blanco, 'helados', BLANCO); caja(M, F, a, y + 0.82, o, 1.02, 0.07, 0.6, C.celeste); }],
  banca: [1.5, 0.45, (M, F, a, y, o) => {
    caja(M, F, a, y + 0.42, o + 0.03, 1.45, 0.05, 0.34, C.madera); caja(M, F, a, y + 0.62, o - 0.16, 1.45, 0.26, 0.04, C.madera);
    for (const s of [-0.62, 0.62]) { caja(M, F, a + s, y, o + 0.03, 0.06, 0.42, 0.34, C.fierro); barra(M, F, [a + s, y + 0.42, o - 0.16], [a + s, y + 0.86, o - 0.16], 0.05, C.fierro); }
  }],
  basurero: [0.55, 0.45, (M, F, a, y, o, k) => { cilindro(M, F, a, y + 0.05, o, 0.19, 0.72, k < 0.5 ? C.verde : C.azul, 8, 0.23); cilindro(M, F, a, y + 0.77, o, 0.24, 0.07, C.fierro, 8, 0.2); }],
};
// Pizarra de dos hojas (paloma): se lee caminando por la vereda, en los dos sentidos.
export function pizarra(M, F, a, y, o, texto) {
  const t = 'z:' + texto;
  for (const s of [-1, 1]) {
    const c = a + s * 0.19, c1 = a + s * 0.02, x0 = o - 0.26, x1 = o + 0.26; // hoja inclinada
    const q = [F.p(c, y, s > 0 ? x1 : x0), F.p(c, y, s > 0 ? x0 : x1), F.p(c1, y + 0.95, s > 0 ? x0 : x1), F.p(c1, y + 0.95, s > 0 ? x1 : x0)];
    M.quad(q, t, BLANCO);
  }
}
export const PIZARRA = [0.45, 0.55]; // ancho a lo largo y fondo

// ---------- rubros ----------
// [abre, cierra] y si cierra el domingo
const HORARIO = { 0: [10, 20, 0], 1: [8.5, 21.5, 0], 2: [11, 24, 0], 3: [7, 21, 0], 4: [9, 21.5, 0], 5: [12, 23, 0], 6: [10, 21, 0], 7: [11, 23.5, 0], 8: [18, 2, 0], 9: [9, 19, 1], 10: [9, 19, 1], 11: [10, 20, 1], 12: [10.5, 20, 0], 13: [9, 14, 1], 14: [8.5, 22, 0], 15: [0, 24, 0], 16: [9, 19.5, 1], 17: [9.5, 20, 0] };
export function horario(s, domingo) {
  const [a, c, dom] = HORARIO[s.r] || HORARIO[0]; if (a === 0 && c === 24) return { abre: 0, cierra: 24 };
  if (dom && domingo) return { abre: 0, cierra: 0, cerrado: true };
  const d = Math.round((azar(s.x, s.z, 1) - 0.5) * 4) / 4;
  return { abre: a + d, cierra: (c + d) % 24 };
}
export function subrubro(n, r) {
  return /verdul|frut|feria/i.test(n) ? 'verduleria' : /\bgas\b|lipigas|abastible|gasco/i.test(n) ? 'gas' : /vulcaniz|neum[aá]t|llanta/i.test(n) ? 'vulca' : /bicicl|\bbike/i.test(n) ? 'bicis'
    : /colch[oó]n|muebl/i.test(n) ? 'colchones' : /flor|vivero|jard[ií]n|plantas/i.test(n) ? 'flores' : /carnicer/i.test(n) ? 'carniceria' : /fuente de soda|picada|cocin|colaci|donde /i.test(n) ? 'picada' : r === 9 ? 'taller' : null;
}
const MERCA = { verduleria: ['frutas'], gas: ['gas'], vulca: ['neumaticos'], bicis: ['bici'], colchones: ['colchones'], flores: ['plantas'], taller: ['neumaticos', 'escala', 'bici'] };
function mercaderia(s, sub, k) {
  if (sub && MERCA[sub]) return MERCA[sub];
  switch (s.r) {
    case 1: return k < 0.45 ? ['frutas', 'gas', 'heladera'] : k < 0.7 ? ['heladera', 'sacos', 'helados'] : ['frutas', 'sacos', 'heladera'];
    case 2: return ['heladera'];
    case 3: return k < 0.4 ? ['helados', 'heladera'] : ['heladera'];
    case 5: case 7: case 8: return ['mesas', 'mesas'];
    case 6: return ['mesas', 'helados'];
    case 10: return ['escala', 'sacos', 'gas'];
    case 12: return ['ropa', 'ropa'];
    case 17: return /librer/i.test(s.n) ? [] : /bazar|paqueter/i.test(s.n) ? ['ropa'] : [];
    case 0: return k < 0.1 ? ['plantas'] : [];
    default: return [];
  }
}
function textos(s, sub) {
  if (sub === 'verduleria') return ['HUEVOS|DE CAMPO', 'OFERTA']; if (sub === 'vulca') return []; if (sub === 'picada') return ['HOY|CAZUELA', 'COLACIONES', 'PASTEL DE|CHOCLO'];
  return ({ 1: ['PAN|AMASADO', 'HUEVOS|DE CAMPO', 'BEBIDAS|FRÍAS'], 3: ['PAN|AMASADO', 'EMPANADAS|DE PINO'], 5: ['HOY|CAZUELA', 'COLACIONES', 'PASTEL DE|CHOCLO'], 6: ['HELADOS|ARTESANALES', 'CAFÉ|DE GRANO'], 7: ['COMPLETOS|ITALIANOS', 'SOPAIPILLAS', 'COLACIONES'], 8: ['BEBIDAS|FRÍAS'], 9: ['CAMBIO|DE ACEITE'], 11: ['CORTE|DE PELO'], 12: ['OFERTA'], 17: ['FOTOCOPIAS'] })[s.r] || [];
}
const PINTA_DE = { 1: ['ALMACÉN', 'BEBIDAS', 'PAN', 'HELADOS', 'RECARGA'], 2: ['BOTILLERÍA', 'BEBIDAS', 'HIELO'], 3: ['PANADERÍA', 'PAN', 'EMPANADAS'], 5: ['COMIDAS'], 6: ['HELADOS'], 7: ['SANDWICH'], 9: ['TALLER', 'REPUESTOS'], 10: ['FERRETERÍA'], 11: ['PELUQUERÍA'], 12: ['ROPA'], 17: ['BAZAR', 'LIBRERÍA'] };
export function pintadas(s, sub) {
  return sub === 'verduleria' ? ['VERDULERÍA'] : sub === 'vulca' ? ['VULCANIZACIÓN'] : sub === 'carniceria' ? ['CARNICERÍA'] : sub === 'colchones' ? ['COLCHONES', 'MUEBLES'] : sub === 'picada' ? ['FUENTE DE SODA', 'SANDWICH'] : PINTA_DE[s.r] || [];
}
const CAJA_DE = { 1: 'BEBIDAS', 2: 'BEBIDAS', 3: 'PAN', 5: 'COMIDAS', 6: 'HELADOS', 7: 'COMIDAS', 8: 'SCHOP', 10: 'LLAVES', 11: 'PELO', 17: 'COPIAS' };

// ---------- la vereda delante de un frente ----------
// Metros desde el muro hasta la calzada, mirando en tres puntos del frente (6 si no se llega).
export function hondo(E, F, a0, a1) {
  let d = 6;
  for (const a of [a0, (a0 + a1) / 2, a1]) for (let t = 0.2; t < d; t += 0.2) { const [x, z] = F.xz(a, t); if (E.pisa(x, z)) { d = t; break; } }
  return d;
}
// ¿Cabe algo de ancho w y fondo d centrado en (a, o)? Sin muro, cierro, árbol ni calzada encima, y con suelo parejo.
export function cabe(E, F, a, o, w, d, g) {
  if (o + d / 2 + PASILLO > hondo(E, F, a - w / 2, a + w / 2)) return false;
  for (const i of [-0.5, 0, 0.5]) {
    const [x1, z1] = F.xz(a + i * w, o + d / 2), [x0, z0] = F.xz(a + i * w, 0.02), [xm, zm] = F.xz(a + i * w, o), [xi, zi] = F.xz(a + i * w, o - d / 2);
    if (E.enCasa(x1, z1, 0.02) || E.enCasa(xi, zi, -0.02) || E.pisa(x1, z1) || E.pisa(xm, zm) || E.enCasa(xm, zm, 0.02) || E.excluido(xm, zm) || E.cruzaCierro(x0, z0, x1, z1)) return false;
    if (Math.abs(E.suelo(xm, zm) - g) > 0.45) return false;
  }
  const [x, z] = F.xz(a, o); return !E.estorba(x, z, Math.min(w, d) / 2);
}
function pone(M, E, F, tipo, a, o, k) {
  const [w, d, dibuja] = COSAS[tipo], [x, z] = F.xz(a, o), y = E.suelo(x, z);
  const v0 = M.v.length; dibuja(M, F, a, y, o, k);
  M.cosas.push({ t: tipo, x, z, y, F, a, o, w, d, a_: 'vereda', v0, v1: M.v.length });
  if (w > 0.4 || d > 0.4) { const n = Math.max(1, Math.round(w / d)); for (let i = 0; i < n; i++) { const [px, pz] = F.xz(a - w / 2 + (i + 0.5) * (w / n), o); M.choques.push(px, y, pz, Math.max(w / n, d) / 2, M.h0, M.h1); } }
}

// ---------- un local ----------
// s: { x, z, r, n }. f: frente { x, z (centro, sobre el muro), nx, nz, w, g (suelo), tope (m sobre g), vidrio (hay frente de
// comercios.js), bandera, toldo (ya los tiene), libre: [a0, a1] del muro que no es de otro local }.
export function local(M, E, s, f, domingo) {
  const F = marco(f.x, f.z, f.nx, f.nz), k = (i) => azar(s.x, s.z, i), sub = subrubro(s.n, s.r), H = horario(s, domingo);
  if (!E.enCasa(...F.xz(0, -0.3), 0.05)) return false; // sin muro detrás no se pone nada
  const w = Math.min(f.w, 7), g = f.g, tope = f.tope, W = w / 2, abre = H.abre, cierra = H.cierra, siempre = abre === 0 && cierra === 24;
  const horas = (h0, h1) => { M.h0 = (h0 + 24) % 24; M.h1 = h1 === 24 ? 24 : (h1 + 24) % 24; };
  const abierto = () => (siempre ? ((M.h0 = 0), (M.h1 = 24)) : horas(abre, cierra));
  const muro = (o) => { M.sesgo = MURO; return o; };
  const marca = (t, a, y, o, extra) => M.cosas.push({ t, x: F.xz(a, o)[0], z: F.xz(a, o)[1], y, F, a, o, a_: 'muro', ...extra });
  const cubre = (a0, a1, y0, y1, o, tile, col, rx, ry) => M.quad([F.p(a0, y0, o), F.p(a1, y0, o), F.p(a1, y1, o), F.p(a0, y1, o)], tile, col, rx, ry);
  const calzada = hondo(E, F, -W, W);

  // Cortina: a medio subir al abrir y al cerrar; abajo y rayada el resto
  if (tope >= 1.9 && !siempre && s.r !== 14 && s.r !== 13 && !f.cerrado) {
    const col = [C.galv, C.galv, C.gris, C.azul, C.verde, C.crema][Math.floor(k(2) * 6)], a0 = -W + 0.09, a1 = W - 0.09, panos = Math.max(1, Math.round((a1 - a0) / 2.6)), ancho = (a1 - a0) / panos;
    muro(); M.lejos = 90;
    const tramo = (y0) => { for (let i = 0; i < panos; i++) cubre(a0 + i * ancho + 0.02, a0 + (i + 1) * ancho - 0.02, g + y0, g + tope - 0.05, 0.115, 'cortina', col, 1, Math.min(1, (tope - y0) / 2.4)); caja(M, F, 0, g + tope - 0.09, 0.14, a1 - a0, 0.09, 0.05, C.fierro); };
    if (H.cerrado) { M.h0 = 0; M.h1 = 24; tramo(0.04); }
    else { horas(cierra + 0.5, abre - 0.7); tramo(0.04); horas(abre - 0.7, abre); tramo(1.15); horas(cierra, cierra + 0.5); tramo(1.15); }
    if (k(3) < 0.6) { // rayados sobre la cortina bajada
      M.lejos = 60; if (H.cerrado) { M.h0 = 0; M.h1 = 24; } else horas(cierra + 0.5, abre - 0.7);
      const n = Math.max(1, Math.floor((a1 - a0) / 1.5));
      for (let i = 0; i < n; i++) if (k(30 + i) < 0.75) { const c = a0 + (i + 0.5) * (a1 - a0) / n, q = Math.min(1.9, (a1 - a0) / n) * 0.95, h = q / 2, y = g + 0.45 + k(40 + i) * 0.7; cubre(c - q / 2, c + q / 2, y, y + h, 0.125, 'rayado' + Math.floor(k(50 + i) * 3), [C.negro, C.negro, C.blanco, C.rojo, C.celeste, C.morado][Math.floor(k(60 + i) * 6)]); }
      M.lejos = 90;
    }
    marca('cortina', 0, g + 1.2, 0.115);
  }
  if (!H.cerrado && !f.cerrado) {
    abierto(); muro(); M.lejos = 90;
    // vitrina iluminada y tubo LED bajo el letrero: solo se ven de noche
    if (tope >= 2 && W > 0.8 && s.r !== 13) {
      M.luz = 2;
      cubre(-W + 0.16, W - 0.16, g + 0.55, g + Math.min(tope - 0.2, 2.3), f.vidrio ? 0.095 : 0.07, 'vitrina', k(4) < 0.5 ? C.luz : C.blanco, Math.min(1, w / 3.4));
      cubre(-W + 0.1, W - 0.1, g + tope - 0.13, g + tope - 0.08, 0.15, 'liso', k(5) < 0.7 ? C.blanco : k(5) < 0.85 ? C.celeste : C.rojo);
      M.luz = 0; marca('luz', 0, g + 1.4, 0.095);
    }
    const aA = (k(7) < 0.5 ? -1 : 1) * (W - 0.55);
    if (tope >= 2 && k(6) < 0.45 && s.r !== 13 && s.r !== 14 && f.vidrio && E.enCasa(...F.xz(aA, -0.3), 0.05)) { const a = aA; M.luz = 1; M.lejos = 45; cubre(a - 0.34, a + 0.34, g + 1.55, g + 1.81, 0.13, 'abierto', BLANCO); M.luz = 0; M.lejos = 90; marca('abierto', a, g + 1.68, 0.13); }
  }
  // toldo, liso o a rayas, donde el local no trae el suyo
  if (!f.toldo && f.vidrio && tope >= 2.35 && calzada > 1.2 && [1, 2, 3, 5, 6, 7, 12].includes(s.r) && k(8) < 0.42) {
    M.h0 = 0; M.h1 = 24; M.sesgo = 1; M.lejos = 90;
    const col = [C.rojo, C.verde, C.azul, C.naranja, C.amarillo, C.morado][Math.floor(k(9) * 6)], sale = Math.min(0.85, calzada - 0.3), y1 = g + tope - 0.02, y0 = y1 - 0.34, rayas = k(10) < 0.5;
    if (y0 - 0.14 >= g + 1.95) {
      const tile = rayas ? 'rayas' : 'liso', r = rayas ? Math.min(1, w / 3) : 1;
      M.quad([F.p(-W + 0.05, y0, sale), F.p(W - 0.05, y0, sale), F.p(W - 0.05, y1, 0.14), F.p(-W + 0.05, y1, 0.14)], tile, col, r);
      cubre(-W + 0.05, W - 0.05, y0 - 0.14, y0, sale, tile, col, r);
      for (const e of [-W + 0.05, W - 0.05]) M.quad([F.p(e, y0 - 0.1, sale), F.p(e, y0, sale), F.p(e, y1, 0.14), F.p(e, y1 - 0.05, 0.14)], 'liso', col);
      marca('toldo', 0, y0, 0.14);
    }
  }
  // caja de luz perpendicular al muro, con la palabra del rubro
  const palabra = sub === 'vulca' ? 'VULCA' : CAJA_DE[s.r];
  if (palabra && !f.bandera && tope >= 2.55 && calzada > 0.9 && k(11) < 0.4 && E.enCasa(...F.xz((k(12) < 0.5 ? -1 : 1) * (W - 0.04), -0.14), 0.05)) {
    const lado = k(12) < 0.5 ? -1 : 1, a = lado * (W - 0.04), y = g + tope - 0.3, o = 0.46;
    M.sesgo = 1; M.h0 = 0; M.h1 = 24; caja(M, F, a, y - 0.27, o, 0.1, 0.54, 0.54, C.fierro); barra(M, F, [a, y + 0.2, 0], [a, y + 0.2, o - 0.27], 0.04, C.fierro);
    abierto(); M.luz = 1;
    if (!H.cerrado) for (const d of [-1, 1]) cara(M, ...F.p(a + d * 0.058, y, o), F.tx * d, F.tz * d, 0.5, 0.5, 'c:' + palabra);
    if (!siempre) { M.luz = 0; if (H.cerrado) { M.h0 = 0; M.h1 = 24; } else horas(cierra, abre); for (const d of [-1, 1]) cara(M, ...F.p(a + d * 0.058, y, o), F.tx * d, F.tz * d, 0.5, 0.5, 'c:' + palabra); }
    M.luz = 0; marca('cajaluz', a, y, o);
  }
  M.sesgo = 1; M.luz = 0; M.lejos = 90;

  // Reja de atención en los almacenes y botillerías de esquina: barrotes con ventanilla
  const esquina = f.esquina, deBarrio = s.r === 1 || s.r === 2 || s.r === 3 || sub === 'verduleria';
  if (esquina && deBarrio && tope >= 2 && !H.cerrado) {
    abierto(); muro(); const a0 = -W + 0.14, a1 = W - 0.14, y1 = g + tope - 0.15, va = k(13) < 0.5 ? -0.3 : 0.3, col = k(14) < 0.6 ? C.negro : C.blanco;
    for (const [p, q, y0, y2] of [[a0, va - 0.3, 0.75, null], [va + 0.3, a1, 0.75, null], [va - 0.3, va + 0.3, 1.55, null], [va - 0.3, va + 0.3, 0.75, 1.05]]) if (q - p > 0.1) cubre(p, q, g + y0, y2 ? g + y2 : y1, 0.14, 'reja', col, Math.min(1, (q - p) / 1.2), Math.min(1, ((y2 ? y2 : tope - 0.15) - y0) / 1.2));
    caja(M, F, va, g + 1.0, 0.17, 0.62, 0.05, 0.12, C.madera); marca('reja', va, g + 1.2, 0.14);
    M.sesgo = 1;
  }

  // Lo de la vereda, a los lados de la puerta
  const usado = [], libre = (a0, a1) => usado.every(([p, q]) => a1 <= p || a0 >= q);
  const busca = (tipo, fondoExtra = 0) => {
    const [aw, d] = COSAS[tipo] || PIZARRA, o = 0.06 + d / 2 + fondoExtra, lim = W + 0.15 - aw / 2, lado = k(15) < 0.5 ? -1 : 1;
    if (aw > w + 0.3) return null;
    for (const t of [lim, -lim, lim - 0.5, -lim + 0.5, lim - 1.1, -lim + 1.1]) {
      const a = t * lado; if (Math.abs(a) > Math.max(lim, 0) + 0.01 || (w > 3 && Math.abs(a) < 0.45 + aw / 2 && aw < 1)) continue;
      if (!libre(a - aw / 2, a + aw / 2) || !cabe(E, F, a, o, aw, d, g)) continue;
      return [a, o, aw];
    }
    return null;
  };
  if (!H.cerrado && s.r !== 13 && s.r !== 4 && s.r !== 14 && s.r !== 15 && s.r !== 16) {
    abierto();
    const lista = mercaderia(s, sub, k(16)), max = w > 4.2 ? 3 : w > 2.6 ? 2 : 1;
    let n = 0;
    for (const [i, tipo] of lista.entries()) {
      if (n >= max || (i > 0 && k(70 + i) < 0.25)) continue;
      const q = busca(tipo); if (!q) continue;
      usado.push([q[0] - q[2] / 2 - 0.05, q[0] + q[2] / 2 + 0.05]); pone(M, E, F, tipo, q[0], q[1], k(17 + i)); n++;
    }
    const t = textos(s, sub);
    if (t.length && k(18) < 0.7) {
      const q = busca('pizarra'); if (q) {
        const [x, z] = F.xz(q[0], q[1]), y = E.suelo(x, z), v0 = M.v.length;
        usado.push([q[0] - 0.3, q[0] + 0.3]); pizarra(M, F, q[0], y, q[1], t[Math.floor(k(19) * t.length)]);
        M.cosas.push({ t: 'pizarra', x, z, y, F, a: q[0], o: q[1], w: PIZARRA[0], d: PIZARRA[1], a_: 'vereda', v0, v1: M.v.length }); M.choques.push(x, y, z, 0.27, M.h0, M.h1);
      }
    }
  }
  if (esquina && deBarrio) { // banca y basurero afuera, todo el día
    M.h0 = 0; M.h1 = 24;
    for (const tipo of ['banca', 'basurero']) { const q = busca(tipo); if (q) { usado.push([q[0] - q[2] / 2, q[0] + q[2] / 2]); pone(M, E, F, tipo, q[0], q[1], k(20)); } }
  }
  // Muro pintado con el rubro: al costado del frente si el muro sigue libre, y en el costado de la esquina
  const P = pintadas(s, sub);
  if (P.length && (esquina ? deBarrio || sub || s.r === 10 : [1, 9, 10].includes(s.r) && k(21) < 0.3)) {
    const tinta = [C.rojo, C.azul, C.negro, C.verde][Math.floor(k(22) * 4)], fondo = k(23) < 0.6 ? C.crema : k(23) < 0.8 ? C.amarillo : C.blanco;
    M.h0 = 0; M.h1 = 24; M.sesgo = MURO; M.lejos = 90; M.luz = 0;
    const letrero = (G, a0, a1, y0, alto, texto) => {
      G.quad([a0, y0, a1, y0 + alto], 'liso', fondo);
      const tw = Math.min(a1 - a0 - 0.08, alto * 3.6); G.quad([(a0 + a1 - tw) / 2, y0 + (alto - tw / 4) / 2, (a0 + a1 + tw) / 2, y0 + (alto + tw / 4) / 2], 'p:' + texto, tinta, 0.006);
    };
    const plano = (FF) => ({ quad: ([a0, y0, a1, y1], tile, col, sale = 0) => M.quad([FF.p(a0, y0, 0.05 + sale), FF.p(a1, y0, 0.05 + sale), FF.p(a1, y1, 0.05 + sale), FF.p(a0, y1, 0.05 + sale)], tile, col) });
    // costado que da a la otra calle
    if (esquina) {
      const lado = esquina; let borde = 0; while (borde < 12 && E.enCasa(...F.xz(lado * (borde + 0.2), -0.3), 0.02)) borde += 0.2;
      if (borde < 12) {
        const [x, z] = F.xz(lado * (borde + 0.02), 0), S = marco(x, z, F.tx * lado, F.tz * lado);
        let largo = 0; const paso = (d) => E.enCasa(x - F.tx * lado * 0.25 - F.nx * d, z - F.tz * lado * 0.25 - F.nz * d, 0.02) && !E.enCasa(x + F.tx * lado * 0.35 - F.nx * d, z + F.tz * lado * 0.35 - F.nz * d, 0.02);
        while (largo < 7 && paso(largo + 0.4)) largo += 0.25;
        if (largo > 2) {
          const sg = -(S.tx * F.nx + S.tz * F.nz) > 0 ? 1 : -1; // hacia el fondo de la casa, en coordenadas del costado
          const n = Math.min(3, Math.floor((largo - 0.3) / 1.9)) || 1, an = Math.min(2.3, (largo - 0.4) / n), y = E.suelo(x + F.tx * lado * 0.4, z + F.tz * lado * 0.4);
          for (let i = 0; i < n; i++) {
            const c = sg * (0.3 + an * (i + 0.5)), alto = Math.min(0.85, an / 2.6), G = plano(S);
            letrero(G, c - an / 2 + 0.06, c + an / 2 - 0.06, y + 0.3, alto, P[(i + Math.floor(k(24) * P.length)) % P.length]);
            marca('pintado', 0, y + 0.7, 0.05, { F: S, a: c, x: S.xz(c, 0.05)[0], z: S.xz(c, 0.05)[1] });
          }
        }
      }
    }
    // al costado del frente, sobre el muro de la calle
    for (const lado of [1, -1]) {
      const a0 = lado > 0 ? W + 0.2 : -W - 1.8, a1 = a0 + 1.6;
      if (f.libre && (a0 < f.libre[0] || a1 > f.libre[1])) continue;
      if (![a0, (a0 + a1) / 2, a1].every((a) => E.enCasa(...F.xz(a, -0.25), 0.02) && !E.enCasa(...F.xz(a, 0.3), 0.02))) continue;
      const G = plano(F), alto = 0.5, m = Math.min(P.length, 3), ini = Math.floor(k(25) * P.length);
      for (let i = 0; i < m; i++) letrero(G, a0, a1, g + 0.35 + i * (alto + 0.06), alto, P[(ini + i) % P.length]);
      marca('pintado', (a0 + a1) / 2, g + 1, 0.05); break;
    }
    M.sesgo = 1;
  }
  return true;
}

// ---------- letrero grande en el muro medianero y gigantografía de dibujos ----------
// F: marco sobre el muro medianero (n hacia afuera); ancho libre, y0..y1 sobre el vecino.
export function medianero(M, s, F, ancho, y0, y1, giga) {
  const k = (i) => azar(s.x, s.z, 80 + i), sub = subrubro(s.n, s.r), P = pintadas(s, sub); if (!giga && !P.length) return false;
  const cubre = (a0, a1, b0, b1, sale, tile, col) => M.quad([F.p(a0, b0, sale), F.p(a1, b0, sale), F.p(a1, b1, sale), F.p(a0, b1, sale)], tile, col);
  M.h0 = 0; M.h1 = 24; M.sesgo = MURO; M.lejos = 90; M.luz = 0;
  const w = Math.min(ancho - 0.4, giga ? 5 : 5.5), h = Math.min(y1 - y0 - 0.2, giga ? w * 0.62 : w * 0.5), ym = (y0 + y1) / 2;
  if (w < 2.4 || h < 1.1) return false;
  if (giga) {
    caja(M, F, 0, ym - h / 2 - 0.08, 0.04, w + 0.16, h + 0.16, 0.04, C.fierro);
    cubre(-w / 2, w / 2, ym - h / 2, ym + h / 2, 0.09, k(1) < 0.3 ? 'liso' : 'giga' + Math.floor(k(2) * 3), k(1) < 0.3 ? C.blanco : BLANCO);
  } else {
    const fondo = [C.crema, C.blanco, C.amarillo, C.rojo, C.azul][Math.floor(k(3) * 5)].map((c) => c * 0.62), tinta = (k(3) < 0.6 ? [C.rojo, C.azul, C.negro][Math.floor(k(4) * 3)] : C.blanco).map((c) => c * 0.75);
    cubre(-w / 2, w / 2, ym - h / 2, ym + h / 2, 0.05, 'liso', fondo);
    const n = Math.min(P.length, h > 1.9 ? 3 : h > 1.3 ? 2 : 1), alto = h / n;
    for (let i = 0; i < n; i++) { const tw = Math.min(w - 0.2, alto * (i ? 2.9 : 3.8)), y = ym + h / 2 - alto * (i + 0.5); M.sesgo = MURO - 0.002; cubre(-tw / 2, tw / 2, y - tw / 8, y + tw / 8, 0.055, 'p:' + P[i], tinta); M.sesgo = MURO; }
    // pintura descascarada: manchas del color del muro
    for (let i = 0; i < 6; i++) { const a = (k(10 + i) - 0.5) * (w - 0.5), y = ym + (k(20 + i) - 0.5) * (h - 0.4), r = 0.12 + k(30 + i) * 0.22; M.sesgo = MURO - 0.004; cubre(a - r, a + r, y - r * 0.6, y + r * 0.6, 0.06, 'rayado' + (i % 3), fondo.map((c) => c * 1.35 + 0.02)); }
  }
  M.sesgo = 1; M.cosas.push({ t: giga ? 'giga' : 'medianero', x: F.x, z: F.z, y: ym, F, a: 0, o: 0.05, a_: 'muro' });
  return true;
}

// ---------- tótem de strip center, caracol o galería ----------
// F: marco a la orilla de la vereda, con n hacia la calle; rubros: palabras.
export function totem(M, F, y, palabras, k) {
  const C0 = [C.azul, C.rojo, C.verde, C.fierro][Math.floor(k * 4)], alto = 0.62 + palabras.length * 0.42;
  M.h0 = 0; M.h1 = 24; M.sesgo = 1; M.lejos = 90; M.luz = 0;
  barra(M, F, [-0.45, y, 0], [-0.45, y + 2.2, 0], 0.1, C.galv); barra(M, F, [0.45, y, 0], [0.45, y + 2.2, 0], 0.1, C.galv);
  caja(M, F, 0, y + 2.2, 0, 1.4, alto, 0.22, C0);
  for (const d of [-1, 1]) for (const [i, p] of palabras.entries()) {
    const yy = y + 2.2 + alto - 0.5 - i * 0.42; M.luz = 1;
    cara(M, ...F.p(0, yy, d * 0.115), F.nx * d, F.nz * d, 1.28, 0.36, 'liso', C.blanco); M.luz = 0;
    cara(M, ...F.p(0, yy, d * 0.122), F.nx * d, F.nz * d, 1.26, 0.31, 'p:' + p, C0.map((c) => c * 0.8));
  }
  M.cosas.push({ t: 'totem', x: F.x, z: F.z, y, F, a: 0, o: 0, w: 1.0, d: 0.22, a_: 'suelto' }); M.choques.push(F.x + F.tx * 0.45, y, F.z + F.tz * 0.45, 0.1, 0, 24, F.x - F.tx * 0.45, y, F.z - F.tz * 0.45, 0.1, 0, 24);
}

// ---------- carros, kioscos y vendedores, donde hay mucha gente ----------
function persona(M, F, a, y, o, k, sentado) {
  const pol = [C.azul, C.rojo, C.verde, C.gris, C.celeste, C.crema][Math.floor(k * 6)], manga = pol.map((c) => c * 0.7), alto = sentado ? 0.45 : 0.82;
  for (const s of [-0.1, 0.1]) { caja(M, F, a + s, y, o, 0.11, alto, 0.14, C.fierro); caja(M, F, a + s, y, o + 0.05, 0.12, 0.07, 0.24, C.negro); if (sentado) caja(M, F, a + s, y + alto - 0.12, o + 0.18, 0.11, 0.12, 0.36, C.fierro); }
  caja(M, F, a, y + alto, o, 0.34, 0.54, 0.2, pol);
  for (const s of [-0.22, 0.22]) { caja(M, F, a + s, y + alto + 0.16, o, 0.075, 0.36, 0.1, manga); caja(M, F, a + s, y + alto - 0.06, o + 0.03, 0.06, 0.24, 0.07, C.piel); }
  cilindro(M, F, a, y + alto + 0.54, o, 0.05, 0.07, C.piel, 5); cilindro(M, F, a, y + alto + 0.6, o, 0.1, 0.2, C.piel, 7, 0.095); cilindro(M, F, a, y + alto + 0.76, o, 0.11, 0.08, C.negro, 7, 0.06);
}
function quitasol(M, F, a, y, o, col) {
  barra(M, F, [a, y + 0.9, o], [a, y + 2.35, o], 0.05, C.galv);
  const at = (i, r, h) => F.p(a + Math.cos(i * 0.7854) * r, y + h, o + Math.sin(i * 0.7854) * r);
  for (let i = 0; i < 8; i++) M.quad([at(i, 0.8, 2.12), at(i + 1, 0.8, 2.12), at(i + 1, 0.03, 2.45), at(i, 0.03, 2.45)], 'liso', i % 2 ? col : C.blanco);
}
// [ancho, fondo, horas, dibujo(M, F, y, k)]: el frente (n del marco) mira al paso de la gente
export const PUESTOS = {
  sopaipillas: [1.9, 0.75, [[6.8, 10.5], [16.5, 22]], (M, F, y, k) => {
    caja(M, F, 0, y + 0.45, 0, 1.15, 0.5, 0.62, C.metal); caja(M, F, 0, y + 0.95, 0, 1.2, 0.05, 0.68, C.galv);
    for (const s of [-0.45, 0.45]) cilindro(M, F, s, y, 0.05, 0.18, 0.4, C.goma, 8);
    cilindro(M, F, -0.2, y + 1.0, 0, 0.24, 0.12, C.negro, 9); for (let i = 0; i < 7; i++) cilindro(M, F, 0.2 + (i % 3) * 0.14, y + 1.0 + Math.floor(i / 3) * 0.05, -0.08 + (i % 2) * 0.16, 0.075, 0.03, C.amarillo, 6);
    cara(M, ...F.p(0, y + 0.72, 0.32), F.nx, F.nz, 0.62, 0.62, 'z:SOPAIPILLAS'); quitasol(M, F, 0.35, y, -0.15, C.rojo); persona(M, F, -0.8, y, -0.15, k);
  }],
  mote: [1.9, 0.75, [[11.5, 20]], (M, F, y, k) => {
    caja(M, F, 0, y + 0.45, 0, 1.15, 0.5, 0.62, C.celeste); caja(M, F, 0, y + 0.95, 0, 1.2, 0.05, 0.68, C.blanco);
    for (const s of [-0.45, 0.45]) cilindro(M, F, s, y, 0.05, 0.18, 0.4, C.goma, 8);
    for (const s of [-0.3, 0.1]) { cilindro(M, F, s, y + 1.0, -0.05, 0.16, 0.36, C.naranja, 9); cilindro(M, F, s, y + 1.36, -0.05, 0.17, 0.05, C.galv, 9); }
    for (let i = 0; i < 4; i++) cilindro(M, F, 0.3 + (i % 2) * 0.1, y + 1.0, 0.12 - Math.floor(i / 2) * 0.12, 0.04, 0.13, C.crema, 6);
    cara(M, ...F.p(0, y + 0.72, 0.32), F.nx, F.nz, 0.62, 0.62, 'z:MOTE CON|HUESILLO'); quitasol(M, F, 0.35, y, -0.15, C.verde); persona(M, F, -0.8, y, -0.15, k);
  }],
  completos: [2.1, 0.8, [[18.5, 1]], (M, F, y, k) => {
    caja(M, F, 0, y + 0.35, 0, 1.45, 0.7, 0.66, C.galv); caja(M, F, 0, y + 1.05, 0.02, 1.5, 0.05, 0.72, C.blanco);
    for (const s of [-0.55, 0.55]) cilindro(M, F, s, y, 0.05, 0.16, 0.32, C.goma, 8);
    for (const s of [-0.68, 0.68]) barra(M, F, [s, y + 1.1, -0.25], [s, y + 2.05, -0.25], 0.05, C.galv);
    caja(M, F, 0, y + 2.02, -0.02, 1.55, 0.08, 0.8, C.rojo); M.luz = 1; cara(M, ...F.p(0, y + 1.88, 0.3), F.nx, F.nz, 1.4, 0.26, 'liso', C.luz); M.luz = 0; cara(M, ...F.p(0, y + 1.88, 0.31), F.nx, F.nz, 1.0, 0.25, 'p:SANDWICH', C.negro);
    cara(M, ...F.p(0, y + 0.72, 0.34), F.nx, F.nz, 0.55, 0.66, 'z:COMPLETOS|ITALIANOS'); persona(M, F, -0.92, y, -0.1, k);
  }],
  kiosco: [2.2, 1.1, [[0, 24]], (M, F, y, k) => {
    const col = k < 0.6 ? C.verde : C.fierro; caja(M, F, 0, y, -0.1, 1.85, 2.15, 0.8, col); caja(M, F, 0, y + 2.15, 0, 2.15, 0.12, 1.1, col.map((c) => c * 0.7));
    const h0 = M.h0, h1 = M.h1; M.h0 = 7; M.h1 = 20.5;
    cara(M, ...F.p(0, y + 1.25, 0.315), F.nx, F.nz, 1.65, 1.05, 'revistas'); for (const s of [-1, 1]) cara(M, ...F.p(s * 0.94, y + 1.2, -0.1), F.tx * s, F.tz * s, 0.65, 1.1, 'revistas');
    caja(M, F, 0, y + 0.6, 0.38, 1.75, 0.06, 0.2, C.galv); persona(M, F, -1.0, y, 0.3, 0.3);
    M.h0 = 20.5; M.h1 = 7; cara(M, ...F.p(0, y + 1.2, 0.315), F.nx, F.nz, 1.65, 1.25, 'cortina', C.gris); M.h0 = h0; M.h1 = h1;
  }],
  flores: [1.9, 0.85, [[8.5, 20]], (M, F, y, k) => {
    for (let fila = 0; fila < 2; fila++) for (let i = 0; i < 4; i++) {
      const a = -0.55 + i * 0.37 + fila * 0.1, o = 0.22 - fila * 0.34, h = fila * 0.3; if (fila) caja(M, F, a, y, o, 0.3, h, 0.3, C.maderaOsc);
      cilindro(M, F, a, y + h, o, 0.11, 0.34, i % 2 ? C.negro : C.galv, 7, 0.14);
      for (const [dx, dz] of [[0.2, 0.03], [0.03, 0.18]]) M.quad([F.p(a - dx, y + h + 0.3, o - dz), F.p(a + dx, y + h + 0.3, o + dz), F.p(a + dx, y + h + 0.78, o + dz), F.p(a - dx, y + h + 0.78, o - dz)], 'flores', BLANCO);
    }
    quitasol(M, F, 0.5, y, -0.25, C.verde); persona(M, F, -0.85, y, -0.1, k);
  }],
  lustrabotas: [1.2, 0.8, [[9, 18]], (M, F, y, k) => {
    caja(M, F, -0.2, y, -0.1, 0.55, 0.55, 0.5, C.maderaOsc); caja(M, F, -0.2, y + 0.55, -0.32, 0.55, 0.7, 0.07, C.maderaOsc);
    persona(M, F, -0.2, y + 0.1, -0.1, k, true); caja(M, F, 0.28, y, 0.18, 0.32, 0.3, 0.24, C.madera); persona(M, F, 0.3, y - 0.2, 0.2, 0.7, true); quitasol(M, F, -0.45, y, -0.2, C.azul);
  }],
  pano: [1.7, 0.85, [[10, 19.5]], (M, F, y, k) => {
    M.quad([F.p(-0.55, y + 0.015, 0.36), F.p(0.75, y + 0.015, 0.36), F.p(0.75, y + 0.015, -0.3), F.p(-0.55, y + 0.015, -0.3)], 'pano', [C.blanco, C.celeste, C.crema][Math.floor(k * 3)]);
    for (let i = 0; i < 12; i++) caja(M, F, -0.42 + (i % 4) * 0.33, y + 0.016, -0.18 + Math.floor(i / 4) * 0.22, 0.11 + 0.06 * azar(i, k * 99, 5), 0.02 + 0.05 * azar(i, k * 99, 3), 0.09, [C.rojo, C.azul, C.negro, C.amarillo, C.blanco, C.morado][(i * 5) % 6]);
    persona(M, F, -0.72, y, -0.2, k);
  }],
};
export function puesto(M, E, F, tipo, k) {
  const [w, d, horas, dibuja] = PUESTOS[tipo], y = E.suelo(F.x, F.z), v0 = M.v.length;
  M.sesgo = 1; M.lejos = 90; M.luz = 0;
  for (const [h0, h1] of horas) {
    M.h0 = h0; M.h1 = h1; dibuja(M, F, y, k);
    for (let i = 0; i < 3; i++) M.choques.push(F.x + F.tx * (i - 1) * w / 3, y, F.z + F.tz * (i - 1) * w / 3, Math.min(d, w / 3 + 0.1) / 2 + 0.05, h0, h1);
  }
  M.cosas.push({ t: tipo, x: F.x, z: F.z, y, F, a: 0, o: 0, w, d, a_: 'suelto', v0, v1: M.v.length });
}
