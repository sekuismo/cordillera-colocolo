// Accesos de auto: la losa de hormigón que va del portón a la calzada, sobre la franja de tierra o pasto, con su chaflán en la solera.
// En fotos de calle, 7 de 9 portones con franja al frente la tienen: se ponen 8 de cada 10, por sorteo fijo. La cantidad es medida;
// en qué casa va, no. Se arman por baldosa de vereda (veredas.js), cuando ya están los cierros de esa zona.
import * as THREE from 'three';

const T = 256, ALTO = 0.15, PARTE = 0.8, SOBRE = 0.015, RAMPA = 0.3, DESNIVEL = 0.2;
const junto = (borde, suelo) => Math.max(suelo, Math.min(borde, suelo + DESNIVEL)); // igual que en veredas.js
const suerte = (x, z) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export class Accesos {
  constructor({ veredas, props, urban }) { this.v = veredas; this.p = props; this.urban = urban; this.mallas = new Map(); this.n = 0; }
  // Una baldosa por cuadro, y solo si la zona ya tiene sus cierros.
  update() {
    const V = this.v, P = this.p, S = P.zoneSize;
    for (const [k, m] of this.mallas) if (V.mallas.get(k) !== m.de) { if (m.malla) { V.group.remove(m.malla); m.malla.geometry.dispose(); } this.mallas.delete(k); }
    for (const [k, q] of V.mallas) {
      if (!q.malla || this.mallas.has(k)) continue;
      const z = Math.floor(q.x / S) + '_' + Math.floor(q.z / S); if (!P.zoneCells.has(z) || P.jobs.some((j) => j.key === z)) continue;
      this.mallas.set(k, { de: q, malla: this._arma(q.x - T / 2, q.z - T / 2) }); return;
    }
  }
  // ¿Hay un tronco en ese paso?
  _tronco(x, z, tx, tz, nx, nz, ancho, fondo) {
    for (const ti of [3, 6, 9]) {
      const C = this.p.types[ti].cell, i = Math.floor(x / C), j = Math.floor(z / C);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = this.p.real[ti].get((i + a) * 65536 + j + b); if (l) for (let k = 0; k < l.length; k += 5) { const ox = l[k] - x, oz = l[k + 1] - z, s = ox * nx + oz * nz; if (s > -0.5 && s < fondo && Math.abs(ox * tx + oz * tz) < ancho) return true; } }
    }
    return false;
  }
  _arma(x0, z0) {
    const P = this.p, V = this.v, hf = P.hf, C = P.types[8].cell, pos = [], nrm = [], tipo = [], eje = [];
    for (let i = Math.floor(x0 / C); i <= Math.floor((x0 + T) / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor((z0 + T) / C); j++) {
      const l = P.real[8].get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const x = l[k], z = l[k + 1], tipoCierro = Math.floor(l[k + 4]);
        if (tipoCierro < 3 || tipoCierro > 5 || l[k + 3] < 2 || x < x0 || x >= x0 + T || z < z0 || z >= z0 + T || suerte(x, z) >= PARTE) continue; // 3 a 5: portones; los de menos de 2 m son puertas
        const p = V.en(x, z); if (!p || p.pav || p.franja < 0.5) continue;
        if ((P.teselas && P.teselas.enTesela(x, z)) || (this.urban && this.urban.dentro(x, z)) || (V.omite && V.omite(x, z))) continue;
        const { nx, nz, franja } = p, tx = -nz, tz = nx, bx = x - nx * p.s, bz = z - nz * p.s, m = l[k + 3] / 2 + 0.15; // b: en el borde de la calzada
        const cabe = [-1, 1].every((g) => { const q = V.en(bx + tx * g * (m + 0.4) + nx * franja * 0.5, bz + tz * g * (m + 0.4) + nz * franja * 0.5); return q && !q.pav && q.nx * nx + q.nz * nz > 0.95 && Math.abs(q.franja - franja) < 0.6; });
        if (!cabe || this._tronco(bx, bz, tx, tz, nx, nz, m + 0.35, p.total)) continue;
        // filas desde la calzada hasta la vereda: primero el chaflán que tapa la solera; se abre un poco hacia la calle
        const filas = [[-RAMPA, 0.02, m + 0.45], [0, ALTO, m + 0.4]]; for (let n = Math.max(1, Math.ceil(franja)), a = 1; a <= n; a++) filas.push([franja * a / n, ALTO, m + 0.4 * (1 - a / n)]);
        const punto = ([s, alto, w], g) => { const X = bx + tx * w * g, Z = bz + tz * w * g, borde = hf.height(X, Z, true), qx = X + nx * s, qz = Z + nz * s; return [qx, (s > 0 ? junto(borde, hf.height(qx, qz, true)) : borde) + alto + SOBRE, qz, w * g + 40, s + 40]; };
        const G = filas.map((f) => [-1, 0, 1].map((g) => punto(f, g)));
        for (let a = 1; a < G.length; a++) for (let b = 1; b < 3; b++) {
          const q = [G[a - 1][b - 1], G[a][b - 1], G[a][b], G[a - 1][b]], N = a === 1 ? [-nx * 0.4, 0.917, -nz * 0.4] : [0, 1, 0];
          for (const o of [0, 1, 2, 0, 2, 3]) { const e = q[o]; pos.push(e[0] - x0, e[1], e[2] - z0); nrm.push(...N); tipo.push(1, 0); eje.push(e[3], e[4]); }
        }
        this.n++;
      }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); for (const [n, a, c] of [['position', pos, 3], ['normal', nrm, 3], ['tipo', tipo, 2], ['eje', eje, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, c));
    g.computeBoundingSphere(); const m = new THREE.Mesh(g, V.mat); m.position.set(x0, 0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; V.group.add(m); return m;
  }
}
