// El lienzo de la vida de barrio (src/barrio.js): palabras de rubro y dibujos chicos, sin marcas. Las posiciones vienen de
// barrio_poner.js. Lo que se tiñe va en blanco; lo que trae su color se usa con blanco.
import { LUGAR, AW, AH, TILES } from './barrio_poner.js';

const ANGOSTA = '"Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif', GRUESA = '"Arial Black", "Roboto Black", Arial, sans-serif', MANO = '"Comic Sans MS", "Chalkboard SE", "Segoe Print", cursive';

export function lienzo() {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d', { willReadFrequently: true });
  let semilla = 11; const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const caja = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disco = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const linea = (c, gr, ...p) => { g.strokeStyle = c; g.lineWidth = gr; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const texto = (t, x, y, alto, ancho, c, letra = GRUESA, peso = 900) => {
    let a = alto; g.font = `${peso} ${a}px ${letra}`; const w = g.measureText(t).width; if (w > ancho) g.font = `${peso} ${Math.floor(a * ancho / w)}px ${letra}`;
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y);
  };
  const fruta = (x, y, w, h, colores, r) => { caja('#3b2a18', x, y, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < w / (r * 1.8); i++) { const c = colores[Math.floor(i / 3) % colores.length], px = x + r + i * r * 1.8 + (j % 2) * r * 0.7, py = y + r + j * (h - 2 * r) / 3; disco(c, px, py, r); disco('rgba(255,255,255,0.35)', px - r * 0.3, py - r * 0.3, r * 0.25); } };
  const DIBUJO = {
    liso: (w, h) => caja('#ffffff', 0, 0, w, h),
    abierto: (w, h) => { caja('#0c0d10', 0, 0, w, h); g.strokeStyle = '#2bd0ff'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); texto('ABIERTO', w / 2, h / 2 + 2, 30, w - 20, '#ff3b30'); },
    cortina: (w, h) => { caja('#d6d8da', 0, 0, w, h); for (let y = 0; y < h; y += 8) { caja('#8b8e92', 0, y, w, 2); caja('#f4f5f6', 0, y + 3, w, 2); } for (let i = 0; i < 60; i++) caja('rgba(70,60,50,0.12)', azar() * w, azar() * h, 2 + azar() * 4, 3 + azar() * 16); },
    rayas: (w, h) => { for (let x = 0; x < w; x += 16) { caja('#ffffff', x, 0, 8, h); caja('#8a867c', x + 8, 0, 8, h); } },
    vitrina: (w, h) => { caja('#e9d9ae', 0, 0, w, h); for (const fy of [42, 82, 122]) { caja('#6b5330', 0, fy, w, 4); for (let px = 6; px < w - 8;) { const a = 7 + azar() * 12, b = 12 + azar() * 22; caja(['#c8452c', '#e8b93a', '#3f8f4f', '#3567b0', '#f6f2e6', '#d9722a', '#7a3a5a'][Math.floor(azar() * 7)], px, fy - b, a, b); px += a + 2; } } for (let x = 0; x <= w; x += w / 3) caja('#3a3430', x - 2, 0, 4, h); },
    reja: (w, h) => { for (let x = 6; x < w; x += 16) caja('#ffffff', x, 0, 4, h); for (const y of [2, h / 2, h - 6]) caja('#ffffff', 0, y, w, 5); },
    frutas: (w, h) => fruta(0, 0, w, h, ['#e8861a', '#c62a22', '#e9c31e', '#7da52c'], 11),
    verduras: (w, h) => fruta(0, 0, w, h, ['#3f7a2a', '#c94a1e', '#d9d4b0', '#6e2a55'], 12),
    cajon: (w, h) => { caja('#a77b4c', 0, 0, w, h); for (const y of [0, 24, 48]) { caja('#c79a66', 0, y, w, 16); caja('#6d4a28', 0, y + 16, w, 3); } for (const x of [0, w / 2 - 4, w - 8]) caja('#7c5730', x, 0, 8, h); },
    bici: () => { for (const x of [55, 200]) { g.strokeStyle = '#1a1a1c'; g.lineWidth = 9; g.beginPath(); g.arc(x, 105, 48, 0, 7); g.stroke(); g.lineWidth = 1.5; for (let a = 0; a < 6.2; a += 0.52) linea('#7a7d80', 1.5, [x, 105], [x + Math.cos(a) * 44, 105 + Math.sin(a) * 44]); }
      linea('#ffffff', 9, [55, 105], [105, 105], [85, 45], [168, 50], [105, 105]); linea('#ffffff', 9, [55, 105], [85, 45]); linea('#ffffff', 9, [200, 105], [163, 30]); linea('#222', 8, [68, 38], [100, 38]); linea('#222', 6, [163, 30], [185, 22]); disco('#333', 105, 105, 11); },
    hojas: (w, h) => { for (let i = 0; i < 170; i++) { const a = azar() * 6.28, r = Math.sqrt(azar()) * 52; g.fillStyle = ['#2f5a24', '#47752e', '#6a9440', '#24481c'][i % 4]; g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, h / 2 - 6 + Math.sin(a) * r, 10, 5, a * 2, 0, 7); g.fill(); } linea('#4a3a20', 6, [w / 2, h], [w / 2, h / 2]); },
    flores: (w, h) => { DIBUJO.hojas(w, h); for (let i = 0; i < 38; i++) { const a = azar() * 6.28, r = Math.sqrt(azar()) * 46, x = w / 2 + Math.cos(a) * r, y = h / 2 - 16 + Math.sin(a) * r * 0.8; disco(['#e8322e', '#f4c81e', '#f08ac0', '#ffffff', '#8a4fd0', '#f2751c'][i % 6], x, y, 7); disco('#5a3a10', x, y, 2); } },
    ropa0: () => { linea('#ddd', 3, [20, 12], [32, 4], [44, 12]); g.fillStyle = '#fff'; g.beginPath(); for (const p of [[18, 12], [46, 12], [64, 32], [54, 44], [48, 38], [50, 100], [14, 100], [16, 38], [10, 44], [0, 32]]) g.lineTo(...p); g.fill(); caja('rgba(0,0,0,0.25)', 30, 12, 4, 88); },
    ropa1: () => { g.fillStyle = '#fff'; g.beginPath(); for (const p of [[14, 6], [50, 6], [58, 124], [37, 124], [32, 44], [27, 124], [6, 124]]) g.lineTo(...p); g.fill(); caja('rgba(0,0,0,0.25)', 14, 16, 36, 3); },
    ropa2: () => { g.fillStyle = '#fff'; g.beginPath(); for (const p of [[22, 6], [42, 6], [44, 36], [62, 118], [2, 118], [20, 36]]) g.lineTo(...p); g.fill(); for (let y = 52; y < 116; y += 16) caja('rgba(0,0,0,0.2)', 10, y, 44, 4); },
    revistas: (w, h) => { caja('#23262a', 0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = 4 + i * 31, y = 4 + j * 31; caja(['#f4f1e8', '#e8c11e', '#c8322a', '#2a6fb0', '#f08ac0', '#3f8f4f'][Math.floor(azar() * 6)], x, y, 27, 27); caja('#1b1b1d', x + 3, y + 4, 21, 5); caja('rgba(255,255,255,0.7)', x + 5 + azar() * 6, y + 13, 14, 10); } },
    bebidas: (w, h) => { caja('#cfe4ea', 0, 0, w, h); for (let j = 0; j < 4; j++) { const y = 44 + j * 46; for (let i = 0; i < 6; i++) { const c = ['#c8322a', '#e8861a', '#2a8a4a', '#2a5fb0', '#4a2a18', '#f2d21e'][(i + j * 2) % 6], x = 10 + i * 19; caja(c, x, y - 32, 13, 30); caja(c, x + 3, y - 40, 7, 9); caja('#f4f4f4', x, y - 22, 13, 8); } caja('#7a8a90', 0, y, w, 4); } g.strokeStyle = '#8a9498'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); },
    helados: (w, h) => { caja('#f2f4f6', 0, 0, w, h); caja('#d33a4a', 0, 0, w, 14); for (let i = 0; i < 4; i++) { const x = 20 + i * 30; caja('#c99a5a', x - 2, 46, 4, 12); disco(['#f08ac0', '#f4d21e', '#8ad0b0', '#7a4a2a'][i], x, 36, 11); caja(['#f08ac0', '#f4d21e', '#8ad0b0', '#7a4a2a'][i], x - 11, 36, 22, 10); } },
    neumatico: (w) => { disco('#141416', w / 2, w / 2, 31); disco('#2c2c2e', w / 2, w / 2, 22); disco('#0a0a0b', w / 2, w / 2, 15); },
    pano: (w, h) => { caja('#e8e4da', 0, 0, w, h); for (let x = 0; x < w; x += 20) caja('rgba(120,110,90,0.25)', x, 0, 6, h); },
    saco: (w, h) => { caja('#c4ae7e', 0, 0, w, h); for (let y = 0; y < h; y += 5) caja('rgba(90,70,30,0.18)', 0, y, w, 2); caja('#8a3a2a', 14, 24, 36, 5); caja('#8a3a2a', 20, 34, 24, 4); linea('#7a6438', 3, [0, 6], [w, 6]); },
    colchon: (w, h) => { caja('#f4f2ee', 0, 0, w, h); for (let y = 10; y < h; y += 18) for (let x = 10; x < w; x += 18) disco('#b8b4ac', x, y, 3); g.strokeStyle = '#9a96a0'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); },
    giga0: (w, h) => { caja('#8fc0e0', 0, 0, w, h); disco('#f6d860', 200, 40, 22); for (const [c, y, a] of [['#8a9ab0', 70, 40], ['#4f6f5a', 110, 24]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + (x % 64 ? -a : a * 0.3) * azar()); g.lineTo(w, h); g.fill(); } },
    giga1: (w, h) => { caja('#f2e6c8', 0, 0, w, h); disco('#d8552e', 70, 80, 56); disco('#f4b41e', 150, 60, 36); caja('#2a5a8a', 120, 96, 110, 40); disco('#3a8a6a', 215, 45, 24); },
    giga2: (w, h) => { caja('#23305a', 0, 0, w, h); for (let i = 0; i < 9; i++) { g.fillStyle = ['#e8486a', '#f4b41e', '#48c0c8', '#f2f0ea'][i % 4]; g.beginPath(); g.ellipse(30 + azar() * 200, 20 + azar() * 120, 14 + azar() * 30, 8 + azar() * 14, azar() * 3, 0, 7); g.fill(); } },
  };
  for (let n = 0; n < 3; n++) DIBUJO['rayado' + n] = () => { // firma de spray: letras sueltas, puntudas y montadas, con su raya
    let x = 18;
    for (let l = 0; l < 4 + n; l++) {
      const an = 196 / (4 + n), p = [[x, 92 - azar() * 14], [x + an * azar() * 0.6, 26 + azar() * 24], [x + an * (0.5 + azar() * 0.6), 60 + azar() * 40], [x + an * (0.8 + azar() * 0.5), 30 + azar() * 30]];
      if (azar() < 0.5) p.push([x + an * 0.3, 55 + azar() * 20]);
      linea('#ffffff', 7, ...p); x += an * 1.05;
    }
    linea('#ffffff', 5, [14, 108 - n * 4], [150, 100], [236, 82 + n * 8]); linea('#ffffff', 4, [226, 76 + n * 8], [240, 81 + n * 8], [230, 94 + n * 6]);
  };
  for (const [nombre] of TILES) {
    const [x, y, w, h] = LUGAR[nombre], k = nombre.slice(2);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
    if (nombre.startsWith('p:')) texto(k, w / 2, h / 2 + 3, 50, w - 8, '#ffffff'); // letras pintadas, se tiñen
    else if (nombre.startsWith('z:')) { // pizarra
      caja('#8a5a32', 0, 0, w, h); caja('#1d2420', 7, 7, w - 14, h - 14);
      const l = k.split('|'); l.forEach((t, i) => texto(t, w / 2, h / 2 + (i - (l.length - 1) / 2) * 44, 38, w - 24, i ? '#ffe27a' : '#f4f4ee', MANO, 700));
      for (let i = 0; i < 30; i++) caja('rgba(255,255,255,0.07)', 10 + azar() * (w - 24), 10 + azar() * (h - 24), 6, 1);
    } else if (nombre.startsWith('c:')) { // caja de luz
      const [fo, le] = [['#f4f2ea', '#b3201f'], ['#1d4f9c', '#ffffff'], ['#f2c313', '#161616'], ['#b81f24', '#ffffff']][(k.length + k.charCodeAt(0)) % 4];
      caja(fo, 0, 0, w, h); g.strokeStyle = le; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); texto(k, w / 2, h / 2 + 3, 40, w - 26, le, ANGOSTA);
    } else DIBUJO[nombre](w, h);
    g.restore();
  }
  return cv;
}
