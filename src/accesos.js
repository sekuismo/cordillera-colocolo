// Accesos de auto: la losa de hormigón que va del portón a la calzada, sobre la franja de tierra o pasto, con su chaflán en la solera.
// En fotos de calle, 7 de 9 portones con franja al frente la tienen: se ponen 8 de cada 10, por sorteo fijo. La cantidad es medida;
// en qué casa va, no. Se arman por baldosa de vereda (veredas.js), cuando ya están los cierros de esa zona.
import * as THREE from 'three';
import { bocas, PROPIO } from './entradas.js';

const T = 256, ALTO = 0.15, PARTE = 0.8, SOBRE = 0.015, RAMPA = 0.3, DESNIVEL = 0.2;
const BOCA = 0.022; // la losa de una calle interior va un pelo sobre la de un portón, por si se enciman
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
      if (bocas(Math.floor(q.x / S) + '_' + Math.floor(q.z / S)) === undefined) continue; // aún no llegan las entradas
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
  // curva(c): cuánto se corre la solera, hacia adentro, a c metros del centro (calles en curva).
  // Losa sobre la grilla de filas [metros desde la calzada, alto, medio ancho], desde (bx, bz) en el borde de la calzada.
  _losa(pos, nrm, tipo, eje, x0, z0, bx, bz, nx, nz, sesgo, filas, sobre, cortes = 2, curva = null) {
    const hf = this.p.hf, tx = -nz, tz = nx;
    const punto = ([s, alto, w], g) => { const c = w * g + sesgo * Math.max(0, s), v = curva ? curva(c) : 0, X = bx + tx * c + nx * v, Z = bz + tz * c + nz * v, borde = hf.height(X, Z, true), qx = X + nx * s, qz = Z + nz * s; return [qx, (s > 0 ? junto(borde, hf.height(qx, qz, true)) : borde) + alto + sobre, qz, w * g + 40, s + 40]; };
    const G = filas.map((f) => Array.from({ length: cortes + 1 }, (_, k) => punto(f, k * 2 / cortes - 1)));
    for (let a = 1; a < G.length; a++) for (let b = 1; b <= cortes; b++) {
      const q = [G[a - 1][b - 1], G[a][b - 1], G[a][b], G[a - 1][b]], N = a === 1 ? [-nx * 0.4, 0.917, -nz * 0.4] : [0, 1, 0];
      for (const o of [0, 1, 2, 0, 2, 3]) { const e = q[o]; pos.push(e[0] - x0, e[1], e[2] - z0); nrm.push(...N); tipo.push(1, 0); eje.push(e[3], e[4]); }
    }
  }
  _arma(x0, z0) {
    const P = this.p, V = this.v, hf = P.hf, C = P.types[8].cell, pos = [], nrm = [], tipo = [], eje = [];
    for (let i = Math.floor(x0 / C); i <= Math.floor((x0 + T) / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor((z0 + T) / C); j++) {
      const l = P.real[8].get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const x = l[k], z = l[k + 1], tipoCierro = Math.floor(l[k + 4]);
        if (tipoCierro < 3 || tipoCierro > 5 || l[k + 2] < PROPIO / 2 || l[k + 3] < 2 || x < x0 || x >= x0 + T || z < z0 || z >= z0 + T || suerte(x, z) >= PARTE) continue; // 3 a 5: portones; los de menos de 2 m son puertas
        const p = V.en(x, z); if (!p || p.pav || p.franja < 0.5) continue;
        if ((P.teselas && P.teselas.enTesela(x, z)) || (this.urban && this.urban.dentro(x, z)) || (V.omite && V.omite(x, z))) continue;
        const { nx, nz, franja } = p, tx = -nz, tz = nx, bx = x - nx * p.s, bz = z - nz * p.s, m = l[k + 3] / 2 + 0.15; // b: en el borde de la calzada
        const cabe = [-1, 1].every((g) => { const q = V.en(bx + tx * g * (m + 0.4) + nx * franja * 0.5, bz + tz * g * (m + 0.4) + nz * franja * 0.5); return q && !q.pav && q.nx * nx + q.nz * nz > 0.95 && Math.abs(q.franja - franja) < 0.6; });
        if (!cabe || this._tronco(bx, bz, tx, tz, nx, nz, m + 0.35, p.total)) continue;
        // filas desde la calzada hasta la vereda: primero el chaflán que tapa la solera; se abre un poco hacia la calle
        const filas = [[-RAMPA, 0.02, m + 0.45], [0, ALTO, m + 0.4]]; for (let n = Math.max(1, Math.ceil(franja)), a = 1; a <= n; a++) filas.push([franja * a / n, ALTO, m + 0.4 * (1 - a / n)]);
        this._losa(pos, nrm, tipo, eje, x0, z0, bx, bz, nx, nz, 0, filas, SOBRE);
        this.n++;
      }
    }
    // Bocas de calles interiores: losa del ancho de la vía que cruza solera, franja y vereda, siguiendo el rumbo de la vía.
    const S = P.zoneSize;
    for (const e of bocas(Math.floor((x0 + T / 2) / S) + '_' + Math.floor((z0 + T / 2) / S))) {
      if (e.x < x0 || e.x >= x0 + T || e.z < z0 || e.z >= z0 + T) continue;
      let p = null; for (const r of [0.6, 0.2, 1.2, 2]) if ((p = V.en(e.x + e.dx * r, e.z + e.dz * r))) { p.x = e.x + e.dx * r; p.z = e.z + e.dz * r; break; }
      if (!p) continue;
      const { nx, nz, total } = p, co = e.dx * nx + e.dz * nz; if (co < 0.6) continue;
      if ((P.teselas && P.teselas.enTesela(p.x, p.z)) || (this.urban && this.urban.dentro(p.x, p.z)) || (V.omite && V.omite(p.x, p.z))) continue;
      // en el borde de la calzada, donde la vía lo cruza; sesgo: cuánto se corre hacia el lado por cada metro hacia adentro
      const tx = -nz, tz = nx, cruza = (e.dx * tx + e.dz * tz) / co, recta = co < 0.85, sesgo = recta ? 0 : cruza; // muy en diagonal: losa derecha, centrada donde la vía cruza la vereda
      const lado = cruza * ((recta ? total / 2 : 0) - p.s), bx = p.x - nx * p.s + tx * lado, bz = p.z - nz * p.s + tz * lado, m = recta ? e.hw * 1.1 : e.hw / co; // m: medio ancho medido a lo largo de la solera
      const filas = [[-RAMPA, 0.02, m + 0.5], [0, ALTO, m + 0.4]]; for (let n = Math.max(1, Math.ceil(total)), a = 1; a <= n; a++) filas.push([total * a / n, ALTO, m]);
      const visto = new Map(), curva = (c) => { // dónde va de verdad la solera a ese lado, mirando la vereda
        const k = Math.round(c * 4); let v = visto.get(k); if (v !== undefined) return v; v = 0;
        for (const d of [0.4, 1, -0.2, 1.8, -0.8, 2.6]) { const q = V.en(bx + tx * c + nx * d, bz + tz * c + nz * d), a = q ? q.nx * nx + q.nz * nz : 0; if (a > 0.7) { v = Math.max(-1.5, Math.min(1.5, d - q.s / a)); break; } }
        visto.set(k, v); return v;
      };
      this._losa(pos, nrm, tipo, eje, x0, z0, bx, bz, nx, nz, sesgo, filas, BOCA, 2 * Math.ceil(m / 1.1), curva); // ancha: cortes cada ~1 m, o la solera asoma
      this.n++;
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); for (const [n, a, c] of [['position', pos, 3], ['normal', nrm, 3], ['tipo', tipo, 2], ['eje', eje, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, c));
    g.computeBoundingSphere(); const m = new THREE.Mesh(g, V.mat); m.position.set(x0, 0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; V.group.add(m); return m;
  }
}
