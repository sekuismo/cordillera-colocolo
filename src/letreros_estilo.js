// Cómo se ve cada letrero de local según su rubro (etiquetas de OpenStreetMap, data/letreros_rubro.bin; si no viene, por el nombre):
// caja luminosa, lona impresa, pintado en el muro, tablero con letra con remate o plancha simple. A las cadenas que OpenStreetMap
// nombra se les ponen sus colores habituales y el nombre en letra común, sin logotipos. Qué colores lleva cada rubro y qué local
// tiene bandera o toldo es supuesto: sorteo fijo por el lugar, en proporciones contadas en 29 frentes vistos en foto.

// 1 almacén · 2 botillería · 3 panadería · 4 farmacia · 5 restaurante · 6 café o heladería · 7 comida rápida · 8 bar · 9 taller
// 10 ferretería · 11 belleza · 12 ropa · 13 banco · 14 supermercado · 15 bencinera · 16 salud · 17 bazar y librería · 0 otro
const POR_NOMBRE = [[4, /farmacia/i], [2, /botiller|licor/i], [3, /panader|pasteler|amasander/i], [9, /taller|vulcaniz|mec[aá]nic|neum[aá]tic|lubric|repuesto|automotri|desabolla|frenos/i], [10, /ferreter|maderas|pintur|vidrier/i],
  [1, /almac[eé]n|minimarket|mini ?market|verduler|carnicer|provisiones|emporio/i], [14, /supermercado/i], [6, /caf[eé]|helader/i], [7, /sandwich|pizza|burger|sushi|completo|pollo|empanada|chur/i], [5, /restaur|parrill|picada|cocin/i],
  [8, /\bbar\b|pub\b|schop/i], [11, /peluquer|barber|belleza|est[eé]tica|u[ñn]as/i], [12, /boutique|ropa|moda|calzado|zapat/i], [13, /\bbanco\b/i], [17, /bazar|librer|paqueter|cotill/i], [16, /dental|cl[ií]nica|veterin|[oó]ptica|m[eé]dic/i]];
export const rubroDe = ({ n, k, r }) => r || (k <= 2 ? (POR_NOMBRE.find(([, re]) => re.test(n)) || [k === 1 ? 5 : 0])[0] : 0);

// [nombre, rubros en que vale (vacío: cualquiera), fondo, letra, franja]
const CADENAS = [[/cruz verde/i, [4], '#0b7a40', '#ffffff'], [/salco ?brand/i, [4], '#1d3f92', '#ffffff', '#d3202b'], [/(farmacias?) ahumada/i, [4], '#f4f4f0', '#1d3f92', '#d3202b'], [/(dr\.?|doctor) ?simi/i, [4, 16], '#f4f4f0', '#1d4fa0', '#d3202b'],
  [/\bl[ií]der\b/i, [14, 1], '#1b57b0', '#ffffff', '#f7c417'], [/unimarc|santa isabel/i, [14, 1], '#cf1f2a', '#ffffff'], [/\bjumbo\b/i, [14], '#12803b', '#ffffff'], [/\btottus\b/i, [14, 1], '#4c962b', '#ffffff'], [/\ba ?cuenta\b/i, [14], '#f5c518', '#b51218'], [/\boxxo\b/i, [1, 14], '#d0202a', '#ffffff', '#f5b400'],
  [/\bcopec\b/i, [15, 1], '#f4f4f0', '#153f8c', '#d3202b'], [/\bshell\b/i, [15], '#f7c600', '#c0161d', '#c0161d'], [/petrobras/i, [15], '#0b7a3b', '#ffd400'],
  [/banco ?estado/i, [13], '#ee6c1c', '#ffffff'], [/santander/i, [13], '#d20a11', '#ffffff'], [/banco de chile|banco edwards/i, [13], '#0c2a5c', '#ffffff'], [/\bbci\b/i, [13], '#f4f4f0', '#14285c'], [/scotiabank/i, [13], '#d61f28', '#ffffff'], [/\bita[uú]\b/i, [13], '#e86c00', '#ffffff'],
  [/starbucks/i, [6], '#0b5c3b', '#ffffff'], [/mc ?donald/i, [7, 5, 6], '#a9151b', '#ffc72c'], [/\bdoggis\b|\bkfc\b/i, [7, 5], '#c3102c', '#ffffff'], [/casta[ñn]o/i, [3, 6, 7], '#f2c200', '#1c1b17'],
  [/chilexpress/i, [], '#fbcf0a', '#1c1b17'], [/sodimac/i, [10], '#1a4c99', '#ffffff', '#d3202b'], [/\bripley\b/i, [], '#56277f', '#ffffff']];

// Colores sorteados por estilo: [fondo, letra, franja]
const PALETA = {
  lona: [['#c81e1e', '#ffffff', '#f4c20d'], ['#f4c20d', '#161616', '#c81e1e'], ['#f4f3ee', '#c01a1a', '#1d4f9c'], ['#0f6b35', '#ffffff', '#f4c20d'], ['#1c56a5', '#ffffff', '#e8e6df'], ['#f4f3ee', '#12703a', '#c81e1e'], ['#e8641b', '#ffffff', '#1c1b17']],
  caja: [['#f4f4f0', '#1d3f7a'], ['#f4f4f0', '#b3201f'], ['#1d4f9c', '#ffffff'], ['#b81f24', '#ffffff'], ['#12703a', '#ffffff'], ['#18191b', '#f4f4f0']],
  pintado: [['#e9e5da', '#a8201a'], ['#e9e5da', '#1d3f7a'], ['#e7b416', '#161616'], ['#e7b416', '#a8201a'], ['#1f4e8c', '#f2f0ea'], ['#8e241d', '#f2e9d0']],
  madera: [['#231c17', '#ecd9a8'], ['#4a1c17', '#f3e6c4'], ['#1d2f27', '#eadfbb'], ['#1b1b1d', '#f4f1e8'], ['#efe6cf', '#4a2c14']],
  plancha: [['#f4f3ee', '#b3261e'], ['#f4f3ee', '#1f3b73'], ['#181818', '#f4f4f0'], ['#181818', '#f2c531'], ['#f2c531', '#1c1b17'], ['#1f4e8c', '#ffffff'], ['#2f6b3a', '#fdfbf2'], ['#c0392b', '#fff6d8'], ['#6b2f6e', '#ffffff'], ['#0f7c80', '#ffffff']],
};
const ANGOSTA = '"Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif', GRUESA = '"Arial Black", "Roboto Black", "Arial", sans-serif', REMATE = 'Georgia, "Times New Roman", "Noto Serif", serif', REDONDA = '"Trebuchet MS", Verdana, Roboto, sans-serif', ALTA = 'Impact, "Oswald", "Roboto Condensed", sans-serif-condensed, sans-serif';
const TELAS = ['#b3231b', '#1f5c38', '#1d4a8c', '#d99a12', '#23262e', '#7a1f2a', '#d3631a'];

export function hash(x, z, sal) { let h = Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663) ^ Math.imul(sal, 83492791); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }

// Colores anotados al leer las fotos (data/letreros_foto.bin guarda el número). El mismo orden que tools/letreros/foto.py.
export const COLORES = ['#f2f1ec', '#17181a', '#8a8d90', '#c3161c', '#e8691a', '#f2c313', '#12803b', '#14472c', '#2ba6d6', '#1d55b8', '#12285a', '#5b2a86', '#d9548c', '#6b4226', '#e9dfc2', '#12857f', '#b97a7f'];
// El letrero tal como se vio en la foto del local (s.f); lo que no se vio ahí (toldo, bandera), no se pone.
function deFoto(s) {
  const f = s.f, tipo = ['caja', 'lona', 'pintado', 'madera', 'corporeas'][f.tipo], u = hash(s.x, s.z, 3);
  const letra = tipo === 'madera' ? (u < 0.5 ? REMATE : REDONDA) : tipo === 'pintado' ? (u < 0.5 ? ALTA : GRUESA) : tipo === 'corporeas' ? REDONDA : u < 0.5 ? GRUESA : u < 0.75 ? ANGOSTA : REDONDA;
  return {
    tipo, r: rubroDe(s), cadena: false, bg: COLORES[tipo === 'corporeas' && f.muro >= 0 ? f.muro : f.bg], fg: COLORES[f.fg], franja: null, lum: tipo === 'caja',
    letra, peso: letra === ALTA ? 400 : letra === GRUESA ? 900 : 700, mayus: tipo !== 'madera', u: 0.9, ancho: false,
    bandera: f.bandera, toldo: f.toldo >= 0 ? { color: COLORES[f.toldo], rayas: f.rayas } : null, img: f.img, // img: el letrero real, en el atlas de signs.js
  };
}

// Estilo de un local (k <= 2). `lum`: caja que de noche se enciende.
export function estiloDe(s) {
  if (s.f) return deFoto(s);
  const r = rubroDe(s), c = CADENAS.find(([re, rs]) => re.test(s.n) && (!rs.length || !s.r || rs.includes(s.r)));
  const u = (i) => hash(s.x, s.z, i);
  const tipo = c || r === 4 || r === 13 || r === 14 || r === 15 ? 'caja' : r === 1 || r === 2 || r === 3 || r === 7 || r === 17 ? 'lona' : r === 9 || r === 10 ? 'pintado' : r === 5 || r === 6 || r === 8 ? (u(1) < 0.65 ? 'madera' : 'lona') : (u(1) < 0.2 ? 'caja' : 'plancha');
  const P = PALETA[tipo], propio = r === 4 ? [['#f4f4f0', '#12703a'], ['#12703a', '#ffffff']] : r === 13 ? [['#14407a', '#ffffff']] : null;
  const col = s.col || (c ? c.slice(2) : (propio || P)[Math.floor(u(2) * (propio || P).length)]);
  const letra = c ? (u(3) < 0.5 ? GRUESA : REDONDA) : tipo === 'lona' ? [GRUESA, GRUESA, ANGOSTA, ALTA][Math.floor(u(3) * 4)] : tipo === 'pintado' ? [ALTA, GRUESA][Math.floor(u(3) * 2)] : tipo === 'madera' ? REMATE : [ANGOSTA, GRUESA, REDONDA, ALTA, REMATE, REDONDA][Math.floor(u(3) * 6)];
  return {
    tipo, r, cadena: !!c, bg: col[0], fg: col[1], franja: col[2] || null, lum: tipo === 'caja',
    letra, peso: letra === ALTA ? 400 : letra === GRUESA ? 900 : 700, mayus: tipo === 'lona' || tipo === 'pintado' || u(4) < (tipo === 'madera' ? 0.2 : 0.4), u: u(5),
    // proporciones contadas en 29 frentes con letrero: bandera 7, toldo 6
    bandera: u(6) < 0.27 && r !== 4 && r !== 6, // farmacias y cafés ya traen su banderín (comercios.js)
    toldo: !c && (r === 1 || r === 2 || r === 3 || r === 5 || r === 6 || r === 7 || r === 8) && u(7) < 0.28 ? { color: tipo === 'madera' ? '#2a2420' : TELAS[Math.floor(u(8) * TELAS.length)], rayas: tipo !== 'madera' && u(9) < 0.45 } : null,
    ancho: u(10) < 0.3, // franja: el letrero toma casi todo el frente
  };
}

// Fondo y letra en una casilla: A x CH unidades, ya escaladas para que las letras no se deformen. Devuelve el tamaño de letra.
export function pintaLetrero(g, A, CH, e, text) {
  const t = e.mayus ? text.toUpperCase() : text, F = (f) => `${e.peso} ${f}px ${e.letra}`;
  g.fillStyle = e.bg; g.fillRect(0, 0, A, CH);
  let alto = CH, x0 = 0, x1 = A;
  if (e.tipo === 'caja') {
    const d = g.createLinearGradient(0, 0, 0, CH); d.addColorStop(0, 'rgba(255,255,255,0.10)'); d.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = d; g.fillRect(0, 0, A, CH);
    if (e.franja) { g.fillStyle = e.franja; g.fillRect(0, CH - 11, A, 7); alto = CH - 11; }
    g.strokeStyle = '#8d9195'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, A - 3, CH - 3); // el marco de aluminio de la caja
  } else if (e.tipo === 'lona') {
    for (let i = 1; i < 6; i++) { g.fillStyle = i & 1 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'; g.fillRect((A * (i + e.u * 0.6)) / 6, 0, 3, CH); } // arrugas de la tela
    if (e.franja && A > 130 && e.u < 0.4) { x0 = Math.min(40, A * 0.16); g.fillStyle = e.franja; g.fillRect(0, 0, x0, CH); }
    else if (e.franja && e.u < 0.8) { alto = CH - 12; g.fillStyle = e.franja; g.fillRect(0, alto, A, 12); }
    g.fillStyle = 'rgba(40,40,40,0.55)'; for (const x of [3, A - 6]) for (const y of [3, CH - 6]) g.fillRect(x, y, 3, 3); // ojetillos
  } else if (e.tipo === 'pintado') {
    let h = (e.u * 4294967296) >>> 0; const az = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 70; i++) { g.fillStyle = az() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)'; g.fillRect(az() * A, az() * CH, 3 + az() * 18, 2 + az() * 7); }
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(60,50,40,0.16)'; g.fillRect(az() * A, CH * (0.55 + 0.3 * az()), 1.5, CH); } // chorreos de mugre
  } else if (e.tipo === 'corporeas') { g.fillStyle = 'rgba(0,0,0,0.04)'; g.fillRect(0, CH - 4, A, 4); }
  else if (e.tipo === 'madera') { g.strokeStyle = e.fg; g.globalAlpha = 0.6; g.lineWidth = 2; g.strokeRect(5, 5, A - 10, CH - 10); g.globalAlpha = 1; }
  else if (e.u < 0.25 && A > 150) { g.fillStyle = e.fg; g.fillRect(A - 12, 0, 12, CH); g.fillRect(0, 0, 12, CH); x0 = 12; x1 = A - 12; }
  const W = x1 - x0, mide = (l, tope) => { let f = tope; for (; f > 9; f--) { g.font = F(f); if (l.every((q) => g.measureText(q).width <= W * 0.9)) break; } return f; };
  // en una línea si caben letras grandes; si no, en dos, cortado donde queden más parejas
  const pal = t.split(' '); let lineas = [t], f = mide(lineas, Math.min(42, alto - 14));
  if (f < 27 && pal.length > 1) for (let i = 1; i < pal.length; i++) { const l = [pal.slice(0, i).join(' '), pal.slice(i).join(' ')], v = mide(l, Math.min(27, (alto - 6) / 2)); if (v > f) { f = v; lineas = l; } }
  g.font = F(f); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (e.tipo === 'corporeas') { g.fillStyle = 'rgba(0,0,0,0.35)'; lineas.forEach((q, i) => g.fillText(q, x0 + W / 2 + 2, alto / 2 + 3 + (i - (lineas.length - 1) / 2) * f * 1.04, W * 0.94)); } // la sombra de las letras sueltas
  g.fillStyle = e.fg;
  lineas.forEach((q, i) => g.fillText(q, x0 + W / 2, alto / 2 + 1 + (i - (lineas.length - 1) / 2) * f * 1.04, W * 0.94));
  return f;
}
