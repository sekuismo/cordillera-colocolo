// El lienzo con los dibujos de calle_viva.js: números, carteles de pocas palabras y genéricas, afiches sin texto, tapas,
// hojas y mallas. Todo se pinta aquí, sin imágenes ni fuentes de fuera. Lo liso y lo que se tiñe va en blanco.
import { SLOT, ATLAS } from './calle_viva_poner.js';

export function lienzo() {
  const C = 64, cv = document.createElement('canvas'); cv.width = ATLAS.W * C; cv.height = ATLAS.H * C;
  const g = cv.getContext('2d');
  let semilla = 7; const azar = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
  const en = (k, f) => { const [c, r, w, h] = SLOT[k]; g.save(); g.beginPath(); g.rect(c * C, r * C, w * C, h * C); g.clip(); g.translate(c * C, r * C); f(w * C, h * C); g.restore(); };
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const texto = (t, x, y, tam, col, ancho) => { g.fillStyle = col; g.font = `900 ${tam}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, ancho); };
  const bola = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
  en('liso', (w, h) => rect(0, 0, w, h, '#fff'));
  for (let i = 0; i < 10; i++) en('d' + i, (w, h) => texto(String(i), w / 2, h / 2 + 3, 62, '#fff', w - 4));
  en('medidor', (w, h) => { // puertita metálica con mirilla, rejilla y chapa
    rect(0, 0, w, h, '#b9bcbc'); g.strokeStyle = '#55585a'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); rect(w / 2 - 1, 5, 2, h - 10, '#55585a');
    rect(11, 14, 15, 11, '#26303a'); rect(38, 14, 15, 11, '#26303a'); for (let y = 36; y < 52; y += 5) { rect(11, y, 15, 2, '#666a6c'); rect(38, y, 15, 2, '#666a6c'); }
  });
  en('buzon', (w, h) => { rect(0, 0, w, h, '#fff'); rect(10, 18, w - 20, 7, '#111'); rect(w / 2 - 4, 40, 8, 8, '#999'); });
  en('timbre', (w, h) => { rect(0, 0, w, h, '#c8cacb'); for (let y = 8; y < 30; y += 6) rect(16, y, 32, 3, '#444'); bola(w / 2, 47, 9, '#333'); bola(w / 2, 47, 5, '#e8e8e8'); });
  en('alarma', (w, h) => { rect(0, 0, w, h, '#fff'); rect(0, h * 0.62, w, h * 0.38, '#c0261c'); bola(w / 2, h * 0.32, 10, '#555'); });
  en('aire', (w, h) => { rect(0, 0, w, h, '#f2f2ee'); g.strokeStyle = '#6a6c6a'; g.lineWidth = 2; for (let r = 6; r <= 24; r += 4.5) { g.beginPath(); g.arc(22, h / 2, r, 0, 6.2832); g.stroke(); } rect(52, 8, 6, 48, '#c9c9c3'); });
  const cartel = (k, fondo, tinta, a, b) => en(k, (w, h) => { rect(0, 0, w, h, fondo); g.strokeStyle = tinta; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12); if (b) { texto(a, w / 2, h * 0.33, 40, tinta, w - 30); texto(b, w / 2, h * 0.7, 40, tinta, w - 30); } else texto(a, w / 2, h / 2, 52, tinta, w - 28); });
  cartel('perro', '#f4f1e8', '#171717', 'CUIDADO CON', 'EL PERRO');
  cartel('noestac', '#f7f7f2', '#b81c14', 'NO', 'ESTACIONAR');
  cartel('arrienda', '#f5d21c', '#16161a', 'SE', 'ARRIENDA');
  cartel('vende', '#f7f7f2', '#b81c14', 'SE', 'VENDE');
  for (const [k, t, fondo, tinta] of [['gasfiter', 'GASFÍTER', '#f4f4ee', '#123a8c'], ['fletes', 'FLETES', '#f2d018', '#111'], ['clases', 'CLASES', '#f4f4ee', '#a81818'], ['electricista', 'ELECTRICISTA', '#e86a12', '#111']])
    en(k, (w, h) => { rect(2, 4, w - 4, h - 8, fondo); texto(t, w / 2, h / 2 + 2, 40, tinta, w - 24); for (const x of [8, w - 8]) bola(x, h / 2, 3, '#222'); });
  // afiches: bloques de color y rayas donde iría la letra
  const rayas = (y0, y1, col) => { for (let y = y0; y < y1; y += 11) rect(14, y, 60 + azar() * 40, 5, col); };
  en('afiche1', (w, h) => { rect(4, 2, w - 8, h - 4, '#e9e4d4'); rect(12, 10, w - 24, 34, '#1d2b55'); bola(w / 2, 70, 24, '#c4341f'); rayas(100, 122, '#222'); });
  en('afiche2', (w, h) => { rect(4, 2, w - 8, h - 4, '#f1d338'); rect(12, 12, w - 24, 16, '#151515'); rect(12, 36, w - 24, 46, '#151515'); bola(46, 59, 14, '#f1d338'); rayas(92, 118, '#151515'); });
  en('roto', (w, h) => { g.fillStyle = '#ddd8c8'; g.beginPath(); g.moveTo(8, 6); for (const [x, y] of [[70, 12], [62, 34], [116, 22], [108, 70], [122, 90], [84, 84], [70, 118], [40, 96], [10, 110], [20, 60]]) g.lineTo(x, y); g.fill(); rect(20, 20, 30, 24, '#7a2a20'); rayas(56, 90, '#4a4a48'); });
  const tapa = (k, redonda) => en(k, (w, h) => {
    const c = w / 2;
    if (redonda) { bola(c, c, 62, '#3b3a37'); bola(c, c, 52, '#54524d'); } else { rect(4, 4, w - 8, h - 8, '#3b3a37'); rect(14, 14, w - 28, h - 28, '#56544f'); }
    g.save(); g.beginPath(); if (redonda) g.arc(c, c, 46, 0, 6.2832); else g.rect(18, 18, w - 36, h - 36); g.clip(); for (let y = 16; y < h; y += 16) for (let x = 16 + (y % 32) / 2; x < w; x += 16) rect(x - 5, y - 3, 10, 6, '#2c2b29'); g.restore();
    bola(c - 24, c, 5, '#181716'); bola(c + 24, c, 5, '#181716');
  });
  tapa('tapa', true); tapa('tapacua', false);
  en('agua', (w, h) => { rect(18, 18, w - 36, h - 36, '#2e3436'); rect(28, 28, w - 56, h - 56, '#5c6468'); rect(46, 58, 36, 12, '#22282a'); });
  en('rejilla', (w, h) => { rect(2, 6, w - 4, h - 12, '#4c4a46'); for (let x = 12; x < w - 12; x += 14) rect(x, 18, 7, h - 36, '#0c0c0c'); });
  en('podo', (w, h) => { rect(0, 0, w, h, '#c79a1c'); g.strokeStyle = '#8a6a10'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); for (let x = 12; x < w; x += 21) for (let y = 12; y < h; y += 21) { bola(x + 1, y + 2, 7, '#8f6d0e'); bola(x, y, 6, '#e6b935'); } });
  const hoja = (x, y, r, a, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * 0.55, a, 0, 6.2832); g.fill(); };
  en('hojas', (w, h) => { for (let i = 0; i < 130; i++) { const a = azar() * 6.28, r = Math.pow(azar(), 0.8) * 56; hoja(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 4 + azar() * 4, azar() * 6, ['#fff', '#d9cda8', '#a89a78', '#f0e2b0'][i % 4]); } });
  en('ligustro', (w, h) => { for (let i = 0; i < 420; i++) { const x = 6 + azar() * (w - 12), tope = 34 - 26 * Math.sin((x / w) * 9) * Math.sin((x / w) * 4), y = tope + 8 + azar() * (h - tope - 14); hoja(x, y, 5 + azar() * 4, azar() * 6, ['#fff', '#c8d0b8', '#98a488', '#e8f0d0'][i % 4]); } });
  en('malla', (w, h) => { rect(0, 0, w, h, '#fff'); for (let y = 0; y < h; y += 4) rect(0, y, w, 1, '#9a9a9a'); for (let x = 3; x < w; x += 8) rect(x, 0, 1, h, '#b0b0b0'); g.clearRect(0, 0, w, 3); for (const x of [6, w / 2, w - 6]) bola(x, 8, 3, '#666'); });
  en('calamina', (w, h) => { rect(0, 0, w, h, '#fff'); for (let x = 0; x < w; x += 12) { rect(x, 0, 4, h, '#a8a8a8'); rect(x + 6, 0, 2, h, '#ececec'); } for (let i = 0; i < 14; i++) rect(azar() * w, h * (0.55 + azar() * 0.45), 3 + azar() * 10, 3 + azar() * 14, 'rgba(120,90,70,0.45)'); });
  en('quebrada', (w, h) => { // el cuadrado de tierra, con las baldosas de alrededor partidas
    g.strokeStyle = '#2a2723'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { const a = i * 0.72 + azar() * 0.4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); g.lineTo(64 + Math.cos(a + 0.12) * 46, 64 + Math.sin(a + 0.12) * 46); g.lineTo(64 + Math.cos(a - 0.05) * (54 + azar() * 9), 64 + Math.sin(a - 0.05) * (54 + azar() * 9)); g.stroke(); }
    rect(32, 32, 64, 64, '#3e3124'); for (let i = 0; i < 260; i++) rect(34 + azar() * 58, 34 + azar() * 58, 3, 3, ['#4d3e2c', '#2f251b', '#6a5a3c', '#54502e'][i % 4]);
  });
  en('carton', (w, h) => { rect(0, 0, w, h, '#fff'); rect(0, h / 2 - 3, w, 5, '#cbbfa8'); rect(w / 2 - 6, 0, 12, h, '#e6dcc4'); g.strokeStyle = '#a89c84'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2); });
  en('ramas', (w, h) => { rect(0, 0, w, h, '#b8b0a0'); g.lineWidth = 2.5; for (let i = 0; i < 260; i++) { const x = azar() * w, y = azar() * h, a = azar() * 6.28; g.strokeStyle = ['#fff', '#6b6354', '#d8cdb4', '#3f382c'][i % 4]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); g.stroke(); } });
  return cv;
}
