// El atlas de altura_viva.js: dibujitos pintados en un lienzo (ropa, mallas, plantas, carteles sin marca, equipos). 512 × 512,
// en 8 × 8 casillas. El blanco (casilla 0) es para lo que va de color liso.
export const PX = 512, CASILLA = 64;
// [columna, fila, ancho, alto] en casillas
export const S = {
  liso: [0, 0, 1, 1], ropa1: [1, 0, 2, 1], ropa2: [3, 0, 2, 1], ropa3: [5, 0, 2, 1], malla: [7, 0, 1, 1],
  reja: [0, 1, 1, 1], planta1: [1, 1, 1, 1], planta2: [2, 1, 1, 1], bici: [3, 1, 2, 1], clima: [5, 1, 1, 1], plato: [6, 1, 1, 1], rejilla: [7, 1, 1, 1],
  vende: [0, 2, 2, 1], arrienda: [2, 2, 2, 1], bandera: [4, 2, 2, 1], cortina: [6, 2, 1, 1], marco: [7, 2, 1, 1],
  toldo: [0, 3, 1, 1], medidores: [1, 3, 2, 1], solar: [3, 3, 1, 1], acceso: [4, 3, 2, 2], porton: [6, 3, 2, 1],
  mural1: [0, 4, 2, 2], mural2: [2, 4, 2, 2], lucarna: [6, 4, 1, 1], lona: [7, 4, 1, 1],
  cifra: [0, 6, 1, 1], // 0 a 7 en la fila 6; 8 y 9 en la 7
};
export const cifra = (d) => [d % 8, 6 + Math.floor(d / 8), 1, 1];

export function pintaAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d');
  let semilla = 7; const rnd = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
  const en = (n, f) => { const [x, y, w, h] = S[n]; g.save(); g.translate(x * CASILLA, y * CASILLA); g.beginPath(); g.rect(0, 0, w * CASILLA, h * CASILLA); g.clip(); f(w * CASILLA, h * CASILLA); g.restore(); };
  const r = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const circ = (col, x, y, q) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); };
  const linea = (col, e, ...p) => { g.strokeStyle = col; g.lineWidth = e; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  r('#fff', 0, 0, CASILLA, CASILLA);
  // ropa colgada: un cordel y prendas
  const ROPA = [['#c8323c', '#e8e4da', '#2f5d9e', '#e8e4da', '#3b3b44'], ['#e8e4da', '#e59ab0', '#e8e4da', '#3f7a4a', '#d9a63a'], ['#6c8fc4', '#e8e4da', '#8b4a6e', '#2b2b30', '#d8d2c4']];
  for (let k = 0; k < 3; k++) en('ropa' + (k + 1), (w) => {
    r('#777', 0, 3, w, 3);
    let x = 3;
    for (let i = 0; x < w - 16; i++) {
      const col = ROPA[k][i % 5], tipo = (i + k) % 3, a = tipo === 2 ? 34 : 20 + rnd() * 8;
      if (tipo === 0) { r(col, x + 4, 5, a - 8, 34 + rnd() * 10); r(col, x, 5, 5, 16); r(col, x + a - 5, 5, 5, 16); } // polera
      else if (tipo === 1) { r(col, x, 5, a, 12); r(col, x, 5, a * 0.42, 46); r(col, x + a * 0.58, 5, a * 0.42, 46); } // pantalón
      else { r(col, x, 5, a, 40 + rnd() * 14); r('rgba(0,0,0,.18)', x + a * 0.5, 5, 2, 40); } // toalla o sábana
      x += a + 3 + rnd() * 5;
    }
  });
  en('malla', (w) => { for (let x = 0; x <= w; x += 16) { r('#fff', x - 1, 0, 2, w); r('#fff', 0, x - 1, w, 2); } });
  en('reja', (w) => { for (let x = 4; x < w; x += 12) r('#fff', x, 0, 4, w); r('#fff', 0, 0, w, 5); r('#fff', 0, w - 6, w, 5); r('#fff', 0, w * 0.5, w, 4); });
  for (const [n, verdes] of [['planta1', ['#2f6b2a', '#3f8a35', '#275720']], ['planta2', ['#41762c', '#2e5a33', '#6a8f3a']]]) en(n, (w) => {
    r('#9c4a2c', w * 0.3, w * 0.7, w * 0.4, w * 0.3);
    for (let i = 0; i < 46; i++) circ(verdes[i % 3], w * 0.5 + (rnd() - 0.5) * w * 0.62, w * 0.44 + (rnd() - 0.5) * w * 0.55, 5 + rnd() * 5);
    if (n === 'planta1') for (let i = 0; i < 8; i++) circ('#c43b46', w * (0.25 + rnd() * 0.5), w * (0.25 + rnd() * 0.35), 3);
  });
  en('bici', () => { g.strokeStyle = '#1c1c1e'; g.lineWidth = 5; for (const x of [26, 100]) { g.beginPath(); g.arc(x, 40, 21, 0, 7); g.stroke(); } linea('#b02a2a', 6, 26, 40, 52, 16, 88, 16, 66, 42, 26, 40); linea('#b02a2a', 6, 52, 12, 66, 42); linea('#b02a2a', 6, 100, 40, 84, 8); linea('#1c1c1e', 5, 78, 6, 94, 6); linea('#1c1c1e', 6, 44, 11, 60, 11); });
  en('clima', (w) => { r('#dedcd4', 2, 8, w - 4, w - 16); circ('#54565a', w * 0.4, w * 0.5, 17); for (let y = 20; y < 46; y += 5) r('#cfcdc6', 8, y, 36, 2); r('#9a9a96', w - 14, 14, 8, 34); r('#3a3a3a', 6, w - 9, 8, 6); r('#3a3a3a', w - 14, w - 9, 8, 6); });
  en('plato', (w) => { circ('#c9cbcd', w / 2, w * 0.45, 24); circ('#aeb1b4', w / 2 + 3, w * 0.47, 18); linea('#55575a', 4, w / 2, w * 0.45, w * 0.82, w * 0.62); circ('#3a3c3f', w * 0.82, w * 0.62, 5); linea('#55575a', 5, w / 2, w * 0.6, w / 2, w); });
  en('rejilla', (w) => { r('#b9bab6', 0, 0, w, w); for (let y = 6; y < w; y += 9) r('#4d4f52', 5, y, w - 10, 4); });
  const cartel = (n, fondo, t1, t2) => en(n, (w, h) => { r(fondo, 0, 6, w, h - 12); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(3, 9, w - 6, h - 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 19px sans-serif'; g.fillText(t1, w / 2, 24, w - 12); g.fillText(t2, w / 2, 44, w - 12); });
  cartel('vende', '#b8202a', 'SE', 'VENDE'); cartel('arrienda', '#1d4f9a', 'SE', 'ARRIENDA');
  en('bandera', (w, h) => { r('#f2f2f0', 0, 8, w, h - 16); r('#c4212c', 0, h / 2, w, h / 2 - 8); r('#173a82', 0, 8, 42, h / 2 - 8); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 4.5 : 11; g.lineTo(21 + Math.cos(a) * q, 20 + Math.sin(a) * q); } g.fill(); });
  en('cortina', (w) => { for (let x = 0; x < w; x += 2) { const v = 185 + Math.round(60 * Math.sin(x * 0.55) + 8 * rnd()); r(`rgb(${v},${v},${v})`, x, 0, 2, w); } });
  en('marco', (w) => { for (const x of [0, w / 3 - 2, (2 * w) / 3 - 2, w - 5]) r('#fff', x, 0, 5, w); r('#fff', 0, 0, w, 5); r('#fff', 0, w - 5, w, 5); r('#fff', 0, w * 0.3, w, 3); linea('rgb(215,225,232)', 2, 8, 30, 18, 14); linea('rgb(215,225,232)', 2, 30, 56, 39, 40); });
  en('toldo', (w) => { for (let x = 0; x < w; x += 16) { r('#fff', x, 0, 8, w); r('#b9b9b9', x + 8, 0, 8, w); } });
  en('medidores', (w, h) => { r('#8d8f8c', 0, 6, w, h - 8); for (let i = 0; i < 6; i++) { const x = 4 + i * 20; r('#d6d6d0', x, 12, 16, 30); circ('#33363a', x + 8, 24, 5); r('#33363a', x + 3, 34, 10, 4); r('#55585a', x + 6, 42, 4, h - 44); } });
  en('solar', (w) => { r('#c4c6c8', 0, 0, w, w); r('#15243f', 3, 3, w - 6, w - 6); for (let x = 3; x < w; x += 14) { r('#4c5f80', x, 3, 1.5, w - 6); r('#4c5f80', 3, x, w - 6, 1.5); } });
  en('acceso', (w, h) => { r('#2c2d30', 0, 0, w, h); r('#ffd99a', 7, 10, w - 14, h - 10); for (const x of [7, 40, 62, 84, w - 11]) r('#3a3b3f', x, 10, 4, h - 10); r('#3a3b3f', 7, 40, w - 14, 4); r('#7a5a38', 12, 92, 28, 36); r('#2a2a2c', 24, 74, 10, 12); circ('#2a2a2c', 29, 69, 7); r('#c9ced2', 66, 72, 3, 22); });
  en('porton', (w, h) => { r('#3c3f44', 0, 0, w, h); for (let y = 5; y < h; y += 8) r('#23252a', 2, y, w - 4, 3); r('#d9b21e', 0, 0, 5, h); r('#d9b21e', w - 5, 0, 5, h); });
  const mural = (n, fondo, cols) => en(n, (w, h) => { r(fondo, 0, 0, w, h); for (let i = 0; i < 16; i++) { const x = rnd() * w, y = rnd() * h; if (i % 3 === 0) circ(cols[i % cols.length], x, y, 8 + rnd() * 18); else { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + rnd() * 40, y + (rnd() - 0.5) * 30); g.lineTo(x + (rnd() - 0.5) * 30, y + 20 + rnd() * 34); g.fill(); } } });
  mural('mural1', '#2f6f8f', ['#e8b23a', '#c4432f', '#e9e3d2', '#3f8a5a', '#1d2f4f']); mural('mural2', '#b4552d', ['#f0d9a0', '#24626e', '#7a2e4e', '#e9e3d2', '#d98a2b']);
  en('lucarna', (w) => { r('#dfe8ea', 0, 0, w, w); for (let x = 0; x < w; x += 12) r('#a9b8bc', x, 0, 3, w); r('#77848a', 0, 0, w, 4); r('#77848a', 0, w - 4, w, 4); });
  en('lona', (w) => { r('#fff', 0, 0, w, w); for (let x = 0; x < w; x += 8) r('#cfcfcf', x, 0, 2, w); });
  for (let d = 0; d < 10; d++) { const [x, y] = cifra(d); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 56px sans-serif'; g.fillText(String(d), x * CASILLA + 32, y * CASILLA + 35, 52); }
  return c;
}
