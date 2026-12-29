// El dibujo de cada cartel en su casilla. Formas de la señalización chilena; colores y armado de las placas, supuestos.
// Sin escudos, logos ni marcas. Las casillas son de 256 × 128 (una señal cuadrada usa la mitad izquierda) o de 512 × 128.
const LETRA = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';
const caja = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
// Escribe el texto entero, en una o dos líneas, con la letra más grande que quepa. Nunca se corta.
export function texto(g, t, x, y, w, h, color, fam = LETRA) {
  const mide = (s, px) => { g.font = `700 ${px}px ${fam}`; return g.measureText(s).width; };
  const p = t.split(/\s+/), opciones = [[t]];
  for (let i = 1; i < p.length; i++) opciones.push([p.slice(0, i).join(' '), p.slice(i).join(' ')]);
  let mejor = null, px = 0;
  for (const o of opciones) { const tope = h / (o.length * 1.08), a = Math.max(...o.map((s) => mide(s, 100))), q = Math.min(tope, (w / a) * 100); if (q > px) { px = q; mejor = o; } }
  g.font = `700 ${px}px ${fam}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  mejor.forEach((s, i) => g.fillText(s, x + w / 2, y + h / 2 + (i - (mejor.length - 1) / 2) * px * 1.06 + px * 0.04, w));
}
// [fondo, letra, filete, tipografía]. 0 colegio, 1 jardín, 2 salud, 3 policía, 4 bomberos, 5 municipal, 6 templo,
// 7 universidad, 8 sede vecinal, 9 deporte, 10 justicia.
const ESTILOS = [['#efe6cc', '#14315e', '#14315e'], ['#f6d34a', '#155a33', '#c0392b'], ['#f7f7f3', '#10488a', '#1a8fc4'], ['#14503a', '#ffffff', '#ffffff'], ['#a51916', '#ffffff', '#f2d27a'], ['#1c4477', '#ffffff', '#ffffff'],
  ['#d9ccae', '#3a2416', '#7a5a36', SERIF], ['#2e3238', '#f2f0ea', '#b9b4a6'], ['#f3f2ec', '#1d6b3c', '#1d6b3c'], ['#1f5f9e', '#ffffff', '#f2a81d'], ['#2b251c', '#e3c678', '#a98d4c', SERIF]];
const LIENZOS = [['#f4f3ee', '#b3211d'], ['#f5d538', '#171512'], ['#1f66a8', '#ffffff']];
const persona = (g, x, y, s) => { // un caminante negro de alto s, con los pies en (x, y)
  g.fillStyle = g.strokeStyle = '#141414'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(x + s * 0.02, y - s * 0.86, s * 0.11, 0, 7); g.fill();
  const t = (w, ...p) => { g.lineWidth = w * s; g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s))); g.stroke(); };
  t(0.17, [0, -0.66], [-0.02, -0.42]); t(0.1, [-0.02, -0.4], [0.16, -0.22], [0.2, -0.02]); t(0.1, [-0.03, -0.4], [-0.1, -0.18], [-0.24, -0.02]); t(0.07, [0.02, -0.66], [0.18, -0.52], [0.28, -0.5]); t(0.07, [-0.03, -0.66], [-0.18, -0.55], [-0.2, -0.42]);
};
const disco = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export const PINTA = [
  (g) => { // PARE
    const oct = (r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); };
    oct(68, '#f4f2ee'); oct(63, '#c81f25'); texto(g, 'PARE', 12, 36, 104, 56, '#f4f2ee');
  },
  (g) => { // ceda el paso
    const tri = (m, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(2 + m * 1.73, 2 + m); g.lineTo(126 - m * 1.73, 2 + m); g.lineTo(64, 126 - m * 2); g.fill(); }; tri(0, '#c81f25'); tri(14, '#f4f2ee');
  },
  (g) => { // zona de escuela (rombo amarillo con dos escolares) y 30 debajo; de pie, 128 × 256
    const rombo = (r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(64, 64 - r); g.lineTo(64 + r, 64); g.lineTo(64, 64 + r); g.lineTo(64 - r, 64); g.fill(); };
    rombo(64, '#111111'); rombo(59, '#f7c518'); persona(g, 50, 96, 60); persona(g, 84, 96, 46);
    disco(g, 64, 192, 62, '#c81f25'); disco(g, 64, 192, 49, '#f4f2ee'); texto(g, '30', 24, 160, 80, 66, '#141414');
  },
  (g) => { // paso peatonal
    caja(g, 0, 0, 128, 128, 8, '#f4f2ee'); caja(g, 4, 4, 120, 120, 6, '#1457a8');
    g.fillStyle = '#f4f2ee'; g.beginPath(); g.moveTo(64, 14); g.lineTo(118, 108); g.lineTo(10, 108); g.fill();
    persona(g, 62, 96, 58); g.fillStyle = '#141414'; for (let i = 0; i < 5; i++) g.fillRect(32 + i * 14, 99, 8, 6);
  },
  (g) => { // no estacionar
    disco(g, 64, 64, 63, '#f4f2ee'); disco(g, 64, 64, 60, '#c81f25'); disco(g, 64, 64, 47, '#f4f2ee'); texto(g, 'E', 34, 32, 60, 66, '#141414');
    g.strokeStyle = '#c81f25'; g.lineWidth = 12; g.beginPath(); g.moveTo(29, 29); g.lineTo(99, 99); g.stroke();
  },
  (g, W, e, t) => { // placa de institución: muro pintado o placa, según el tipo
    const [fo, le, fi, fam] = ESTILOS[e] || ESTILOS[5];
    caja(g, 0, 0, W, 128, 4, fo); g.strokeStyle = fi; g.lineWidth = 4; g.strokeRect(7, 7, W - 14, 114);
    if (e === 2) { g.fillStyle = fi; g.fillRect(9, 9, W - 18, 12); texto(g, t, 14, 26, W - 28, 90, le, fam); } else texto(g, t, 14, 13, W - 28, 102, le, fam);
  },
  (g, W, e, t) => { // lienzo amarrado por las puntas
    const [fo, le] = LIENZOS[e % 3];
    caja(g, 0, 0, W, 128, 2, fo); for (const [x, y] of [[9, 9], [W - 9, 9], [9, 119], [W - 9, 119]]) disco(g, x, y, 4, '#55504a');
    texto(g, t, 20, 14, W - 40, 100, le);
  },
  (g, W) => { // obra: franjas y aviso genérico
    caja(g, 0, 0, W, 128, 3, '#f7c518'); g.save(); g.beginPath(); g.rect(0, 0, W, 24); g.clip(); g.fillStyle = '#171512'; for (let x = -24; x < W; x += 32) { g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 24, 0); g.lineTo(x + 40, 0); g.lineTo(x + 16, 24); g.fill(); } g.restore();
    texto(g, 'PRECAUCIÓN', 10, 28, W - 20, 50, '#171512'); texto(g, 'OBRAS EN CONSTRUCCIÓN', 10, 80, W - 20, 40, '#171512');
  },
  (g, W, e) => { // caminero: dibujos inventados, sin marcas
    const C = [['#0f4c81', '#f2c14e', '#ffffff'], ['#d1495b', '#ffe8c2', '#2b2d42'], ['#2a9d8f', '#e9f5db', '#264653'], ['#f4a261', '#fff8e7', '#7a3b10'], ['#3d348b', '#f7b801', '#f8f7ff'], ['#e9e4d6', '#2f5d50', '#c2472f']][e % 6];
    caja(g, 0, 0, W, 128, 2, '#f4f2ee'); g.fillStyle = C[0]; g.fillRect(5, 5, W - 10, 118);
    if (e % 3 === 0) { disco(g, W * 0.74, 62, 40, C[1]); g.fillStyle = C[2]; g.fillRect(20, 34, W * 0.42, 20); g.fillRect(20, 68, W * 0.3, 12); }
    else if (e % 3 === 1) { g.fillStyle = C[1]; g.beginPath(); g.moveTo(5, 123); g.lineTo(W * 0.3, 44); g.lineTo(W * 0.48, 90); g.lineTo(W * 0.68, 30); g.lineTo(W - 5, 123); g.fill(); disco(g, W * 0.16, 36, 18, C[2]); }
    else { for (let i = 0; i < 3; i++) caja(g, 22 + i * 46, 30 + (i % 2) * 16, 36, 66, 8, i === 1 ? C[2] : C[1]); g.fillStyle = C[1]; g.fillRect(W * 0.66, 50, W * 0.26, 26); }
  },
];
