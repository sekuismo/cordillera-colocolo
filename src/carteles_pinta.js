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
const trazo = (g, p, c = '#141414', w = 11) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const flecha = (g, p, c = '#141414') => { const [ax, ay] = p[p.length - 2], [bx, by] = p[p.length - 1], l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l;
  trazo(g, p, c); g.fillStyle = c; g.beginPath(); g.moveTo(bx + ux * 9, by + uy * 9); g.lineTo(bx - ux * 13 - uy * 17, by - uy * 13 + ux * 17); g.lineTo(bx - ux * 13 + uy * 17, by - uy * 13 - ux * 17); g.fill(); };
const prohibe = (g) => { disco(g, 64, 64, 63, '#f4f2ee'); disco(g, 64, 64, 60, '#c81f25'); disco(g, 64, 64, 47, '#f4f2ee'); };
const azul = (g) => { disco(g, 64, 64, 63, '#f4f2ee'); disco(g, 64, 64, 60, '#1457a8'); };
const raya = (g, s = -1) => trazo(g, s > 0 ? [[29, 29], [99, 99]] : [[31, 31], [97, 97]], '#c81f25', 10);
const quiebre = (g, s) => flecha(g, [[64 - s * 14, 96], [64 - s * 14, 56], [64 + s * 18, 56]]);
const rombo = (g, dentro) => { for (const [r, c] of [[64, '#141414'], [60, '#f7c518']]) { g.fillStyle = c; g.beginPath(); g.moveTo(64, 64 - r); g.lineTo(64 + r, 64); g.lineTo(64, 64 + r); g.lineTo(64 - r, 64); g.fill(); } dentro(); };
export const PINTA = [
  (g) => { // PARE
    const oct = (r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); };
    oct(68, '#f4f2ee'); oct(63, '#c81f25'); texto(g, 'PARE', 12, 36, 104, 56, '#f4f2ee');
  },
  (g) => { // ceda el paso
    const tri = (m, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(2 + m * 1.73, 2 + m); g.lineTo(126 - m * 1.73, 2 + m); g.lineTo(64, 126 - m * 2); g.fill(); }; tri(0, '#c81f25'); tri(14, '#f4f2ee');
  },
  (g) => rombo(g, () => { persona(g, 52, 96, 56); persona(g, 82, 96, 44); }), // niños
  (g) => rombo(g, () => { persona(g, 62, 88, 52); g.fillStyle = '#141414'; for (let i = 0; i < 4; i++) g.fillRect(38 + i * 15, 91, 8, 9); }), // paso peatonal
  (g) => { prohibe(g); texto(g, 'E', 34, 32, 60, 66, '#141414'); raya(g, 1); }, // no estacionar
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
  (g, W, e) => { prohibe(g); texto(g, String(e), 27, 30, 74, 70, '#141414'); }, // velocidad máxima
  (g) => { prohibe(g); quiebre(g, -1); raya(g); }, // no virar a la izquierda
  (g) => { prohibe(g); quiebre(g, 1); raya(g); },
  (g) => { prohibe(g); flecha(g, [[64, 100], [64, 34]]); raya(g); }, // no seguir derecho
  (g) => { prohibe(g); flecha(g, [[82, 98], [82, 52], [68, 38], [50, 42], [46, 56], [46, 80]]); raya(g); }, // no virar en U
  (g) => { prohibe(g); flecha(g, [[30, 64], [98, 64]]); }, // viraje obligado a la derecha
  (g) => { prohibe(g); flecha(g, [[98, 64], [30, 64]]); },
  (g) => { azul(g); flecha(g, [[40, 40], [90, 90]], '#f4f2ee'); }, // paso obligado por la derecha
  (g) => { azul(g); flecha(g, [[88, 40], [38, 90]], '#f4f2ee'); },
  (g) => { azul(g); flecha(g, [[64, 30], [28, 90]], '#f4f2ee'); flecha(g, [[64, 30], [100, 90]], '#f4f2ee'); },
  (g) => { prohibe(g); texto(g, 'E', 38, 36, 52, 56, '#141414'); raya(g, 1); raya(g, -1); }, // no detenerse
  (g) => { caja(g, 0, 32, 128, 192, 6, '#171512'); caja(g, 3, 35, 122, 186, 5, '#f4f2ee'); g.save(); g.translate(16, 46); g.scale(0.75, 0.75); prohibe(g); texto(g, 'E', 34, 32, 60, 66, '#141414'); raya(g, 1); g.restore(); g.fillStyle = '#4a4844'; for (const [y, w] of [[160, 92], [178, 76], [196, 88]]) g.fillRect(64 - w / 2, y, w, 7); }, // no estacionar con placa (el texto, sugerido)
  (g) => rombo(g, () => { g.fillStyle = '#141414'; g.beginPath(); g.moveTo(24, 78); g.lineTo(42, 78); g.quadraticCurveTo(64, 46, 86, 78); g.lineTo(104, 78); g.lineTo(104, 88); g.lineTo(24, 88); g.fill(); }), // resalto
  (g) => rombo(g, () => { g.fillStyle = '#141414'; g.beginPath(); g.moveTo(24, 76); g.quadraticCurveTo(37, 56, 50, 76); g.quadraticCurveTo(64, 56, 78, 76); g.quadraticCurveTo(91, 56, 104, 76); g.lineTo(104, 87); g.lineTo(24, 87); g.fill(); }),
  (g) => rombo(g, () => { caja(g, 50, 26, 28, 76, 6, '#141414'); ['#d8262c', '#f2a81d', '#1f9a4d'].forEach((c, i) => disco(g, 64, 41 + i * 23, 9, c)); }), // semáforo próximo
  (g) => rombo(g, () => flecha(g, [[54, 100], [54, 70], [60, 54], [82, 40]])),
  (g) => rombo(g, () => flecha(g, [[74, 100], [74, 70], [68, 54], [46, 40]])),
  (g) => rombo(g, () => { trazo(g, [[46, 100], [46, 28]]); trazo(g, [[86, 100], [86, 76], [70, 56], [70, 28]]); }), // se angosta por la derecha
  (g) => rombo(g, () => { trazo(g, [[82, 100], [82, 28]]); trazo(g, [[42, 100], [42, 76], [58, 56], [58, 28]]); }),
  () => {},
  (g) => { prohibe(g); for (const [x, c] of [[32, '#c81f25'], [68, '#141414']]) { caja(g, x, 50, 28, 24, 8, c); caja(g, x - 2, 62, 32, 18, 4, c); g.fillStyle = c; g.fillRect(x, 78, 7, 8); g.fillRect(x + 21, 78, 7, 8); } }, // no adelantar
];
