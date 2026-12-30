// El letrero de cada micro: un recorrido que de verdad pasa por ahí y en ese sentido (data/recorridos.json, del GTFS de DTPM, hecho por
// tools/recorridos/recorridos.py). Se pintan de a uno en una lámina de casillas; la 0 lleva el nombre del sistema, que va en la carrocería.
import * as THREE from 'three';
import { pideDespues } from './boton.js';
const COLS = 2, FILAS = 32, CW = 512, CH = 64, LETRA = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif';
export class Recorridos {
  constructor() {
    this.lienzo = document.createElement('canvas'); this.lienzo.width = COLS * CW; this.lienzo.height = FILAS * CH; this.cx = this.lienzo.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.lienzo); this.tex.anisotropy = 4;
    this.puestos = new Map(); this.uso = new Float64Array(COLS * FILAS); this.d = null; this.t = 0;
    const c = this.cx; c.fillStyle = '#000'; c.fillRect(0, 0, this.lienzo.width, this.lienzo.height); c.fillStyle = '#fff'; c.textBaseline = 'middle';
    c.font = '700 60px "Trebuchet MS", Arial, sans-serif'; c.fillText('Red', 6, 33, 116); c.font = '400 25px "Trebuchet MS", Arial, sans-serif'; c.fillText('Metropolitana', 132, 20); c.fillText('de Movilidad', 132, 46);
    pideDespues(new URL('../data/recorridos.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((d) => { this.d = d; }).catch((e) => console.warn('recorridos', e));
  }
  // 'recorrido|destino' para una micro en (x, z) que va hacia (fx, fz); s: su sorteo fijo. null si por ahí no pasa ninguna.
  elige(x, z, fx, fz, s) {
    if (!this.d) return undefined;
    const i = Math.floor(x / 512), j = Math.floor(z / 512), va = Math.atan2(fz, fx) / (Math.PI / 4), hay = [], mismo = [];
    for (const r of [0, 1]) {
      for (let a = i - r; a <= i + r; a++) for (let b = j - r; b <= j + r; b++) for (const q of this.d.c[a + '_' + b] || []) { hay.push(q >> 3); const e = Math.abs((((q & 7) - va) % 8 + 12) % 8 - 4); if (e <= 1.3) mismo.push(q >> 3); }
      if (mismo.length) break;
    }
    const l = mismo.length ? mismo : hay; return l.length ? this.d.l[l[Math.floor(s * l.length) % l.length]] : null;
  }
  // La casilla (1 a 63) donde está pintado ese letrero; 0 si no hay lugar.
  casilla(ruta) {
    if (!ruta) return 0; const ya = this.puestos.get(ruta); this.t++;
    if (ya) { this.uso[ya] = this.t; return ya; }
    let k = 1; for (let n = 2; n < this.uso.length; n++) if (this.uso[n] < this.uso[k]) k = n;
    for (const [r, n] of this.puestos) if (n === k) this.puestos.delete(r);
    this.puestos.set(ruta, k); this.uso[k] = this.t;
    const c = this.cx, [n, h] = ruta.split('|'), x = (k % COLS) * CW, y = Math.floor(k / COLS) * CH, txt = `${n} ${h.replace('© ', '')}`.toUpperCase();
    c.save(); c.beginPath(); c.rect(x, y, CW, CH); c.clip(); c.fillStyle = '#000'; c.fillRect(x, y, CW, CH); c.translate(x + 8, y + CH / 2 + 2); c.scale(1.2, 1); c.fillStyle = '#fff'; c.font = `700 52px ${LETRA}`; c.fillText(txt, 0, 0, (CW - 16) / 1.2); c.restore();
    this.tex.needsUpdate = true; return k;
  }
}
// En el sombreador de la flota (autos2.js): u y v de 0 a 1 dentro de la casilla k.
export const RUTAS_GLSL = /* glsl */ `
uniform sampler2D uRutas;
float letrero(float k, float u, float v) { return textureLod(uRutas, vec2((mod(k, ${COLS}.0) + clamp(u, 0.004, 0.996)) / ${COLS}.0, 1.0 - (floor(k / ${COLS}.0 + 0.001) + 1.0 - clamp(v, 0.03, 0.97)) / ${FILAS}.0), 0.0).r; }`;
