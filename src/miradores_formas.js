// Las piezas de un mirador (sin three.js, para revisarlas en Node): baranda, banca y atril sin texto. La posición es la del
// mapa; el diseño es SUPUESTO. Cada mirador: [x, z, rumbo de la vista en grados (0 = norte, crece al este), piezas].
// piezas: bits 0 a 3 = paños de baranda, 16 = banca, 32 = atril.
export const MADERA = [0.085, 0.05, 0.028], METAL = [0.075, 0.078, 0.08], PANEL = [0.20, 0.19, 0.16];
export const PANO = 2.1, ADELANTE = 3.2; // m

// Rectángulos en planta que ocupa cada pieza: [x, z, ux, uz (eje largo), medio largo, medio ancho, pieza].
export function plantas([x, z, rumbo, bits]) {
  const a = (rumbo * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), lx = -fz, lz = fx, P = [];
  const en = (adel, lado) => [x + fx * adel + lx * lado, z + fz * adel + lz * lado];
  for (let i = 0; i < 4; i++) if (bits & (1 << i)) P.push([...en(ADELANTE, (i - 1.5) * PANO), lx, lz, PANO / 2, 0.12, 1 << i]);
  if (bits & 16) P.push([...en(-1.2, -1.2), lx, lz, 0.9, 0.3, 16]);
  if (bits & 32) P.push([...en(1.6, 3.2), lx, lz, 0.45, 0.25, 32]);
  return P;
}

// Agrega las cajas del mirador a los arreglos (posiciones relativas a ax, az). y(x, z): la altura del suelo.
export function piezas(m, y, ax, az, pos, nrm, col) {
  function caja(cx, cz, y0, y1, ux, uz, l, w, k, dy = 0) { // dy: cuánto sube el extremo +u respecto del -u
    const vx = -uz, vz = ux, P = (i, j, h) => [cx + ux * l * i + vx * w * j - ax, (h ? y1 : y0) + (dy * i) / 2, cz + uz * l * i + vz * w * j - az];
    const cara = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nrm.push(...n); col.push(...k); } };
    cara(P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1), [vx, 0, vz]); cara(P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1), [-vx, 0, -vz]);
    cara(P(1, 1, 0), P(1, -1, 0), P(1, -1, 1), P(1, 1, 1), [ux, 0, uz]); cara(P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1), [-ux, 0, -uz]);
    cara(P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1), [0, 1, 0]);
  }
  for (const [x, z, ux, uz, l, , pieza] of plantas(m)) {
    if (pieza < 16) { // paño de baranda: dos postes y dos travesaños que siguen el suelo
      const y0 = y(x - ux * l, z - uz * l), y1 = y(x + ux * l, z + uz * l), ym = (y0 + y1) / 2;
      for (const s of [-1, 1]) { const px = x + ux * l * s, pz = z + uz * l * s, h = s < 0 ? y0 : y1; caja(px, pz, h - 0.3, h + 1.05, ux, uz, 0.05, 0.05, MADERA); }
      for (const h of [0.55, 0.98]) caja(x, z, ym + h, ym + h + 0.09, ux, uz, l, 0.035, MADERA, y1 - y0);
    } else if (pieza === 16) { // banca mirando la vista
      const h = y(x, z);
      for (const s of [-1, 1]) caja(x + ux * 0.75 * s, z + uz * 0.75 * s, h - 0.2, h + 0.42, ux, uz, 0.05, 0.22, METAL);
      caja(x, z, h + 0.42, h + 0.48, ux, uz, 0.9, 0.24, MADERA);
      const fx = uz, fz = -ux; // hacia la vista
      caja(x - fx * 0.24, z - fz * 0.24, h + 0.62, h + 0.9, ux, uz, 0.9, 0.035, MADERA);
    } else { // atril informativo, sin texto ni marca
      const h = y(x, z);
      caja(x, z, h - 0.2, h + 0.95, ux, uz, 0.04, 0.04, METAL);
      caja(x, z, h + 0.95, h + 1.02, ux, uz, 0.45, 0.25, METAL); caja(x, z, h + 1.02, h + 1.035, ux, uz, 0.41, 0.21, PANEL);
    }
  }
}
