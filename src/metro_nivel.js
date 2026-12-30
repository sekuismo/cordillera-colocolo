// Estaciones de Metro a nivel en el bandejón de Américo Vespucio: dos con muro alto y techo ondulado (Los Presidentes, San Ramón) y el
// pabellón de techo rojo de Vicuña Mackenna. Miradas y medidas a ojo en fotos libres de la calle (Mapillary, CC BY-SA 4.0: kaart_360,
// 2024) y contra las plantas de OSM. Alturas ±1,5 m, puntas ±5 m. Lo que no se ve desde la calle (andenes, muros de las puntas) es supuesto.
import { Mesher } from './infra.js';
import { cara } from './metro.js';

const VER = 1500, OCULTA = 1700, LISO = 0, PERSIANA = 1;
const TECHO = [30, 29, 27], ANDEN = [70, 69, 66], VIA = [48, 44, 38], NEGRO = [13, 13, 13], ROJO = [88, 16, 10], VIDRIO = [13, 14, 14], CLARO = [150, 149, 144], BASE = [62, 60, 55];
// Marco: centro, dirección, largo y medio ancho. onda: [u, 0..1] del canto del techo en cada lado (w > 0 y w < 0).
export const NIVEL = [
  { n: 'Los Presidentes', x: 20516, z: 47680, r: 1.7426, u0: -74, u1: 64, w: 7.2, muro: [66, 63, 56], bajo: 7.8, sube: 4.6, tajos: true,
    onda: [[[-74, 0.5], [-55, 0.15], [-38, 0.15], [-22, 0.45], [-5, 0.3], [10, 0.8], [25, 1], [40, 0.8], [54, 0.12], [62, 0.2], [64, 0.24]], [[-74, 0.5], [-55, 0.2], [-38, 0.1], [-18, 0.7], [3, 1], [15, 0.7], [27, 0.1], [46, 0.25], [58, 0.1], [64, 0.35]]] },
  { n: 'San Ramón', x: 14521.25, z: 54483.25, r: 0.1718, u0: -54, u1: 54, w: 7, muro: [88, 84, 76], bajo: 9.6, sube: 2.6, brazo: [54, 24, 13],
    onda: [[[-54, 0.75], [-45, 1], [-33, 0.5], [-25, 0.6], [-10, 0], [3, 0.6], [15, 1], [27, 0.6], [38, 0.05], [47, 0.5], [54, 0.3]], [[-54, 0.75], [-45, 1], [-33, 0.5], [-25, 0.6], [-10, 0], [3, 0.6], [15, 1], [27, 0.6], [38, 0.05], [47, 0.5], [54, 0.3]]] },
  { n: 'Vicuña Mackenna', x: 18869.44, z: 52145.63, r: 2.1476, u0: -36, u1: 36, w: 8, pabellon: true },
];
// Curva suave por los nudos.
function valor(K, u) {
  let i = 0; while (i < K.length - 2 && K[i + 1][0] < u) i++;
  const t = Math.max(0, Math.min(1, (u - K[i][0]) / (K[i + 1][0] - K[i][0])));
  return K[i][1] + (K[i + 1][1] - K[i][1]) * t * t * (3 - 2 * t);
}

export class NivelMetro {
  constructor(paisaje) { this.p = paisaje; this.tris = 0; this.L = NIVEL.map((e) => ({ ...e, tx: Math.cos(e.r), tz: Math.sin(e.r), malla: null, cajas: null })); }
  _pt(e, u, w, y) { return [e.x + e.tx * u - e.tz * w, y, e.z + e.tz * u + e.tx * w]; }
  // Suelo parejo entre las dos puntas, pasarelas que cruzan la estación y cajas de choque. Se calcula una vez.
  _base(e) {
    if (e.cajas) return e;
    const p = this.p, s = (u) => { const q = this._pt(e, u, 0, 0); return p._y(q[0], q[2]); }, a = s(e.u0), b = s(e.u1);
    e.suelo = (u) => a + ((b - a) * (u - e.u0)) / (e.u1 - e.u0);
    e.pasos = []; // pasarela del juego que atraviesa: ahí el muro queda por debajo del tablero
    for (const br of p.infra.bridges) {
      let u0 = 1e9, u1 = -1e9, y0 = 1e9; const m = (br.hw || 1) + (br.walk || 0) + 0.8;
      if (!br.pts.some((v, i) => i % 2 === 0 && Math.hypot(v - e.x, br.pts[i + 1] - e.z) < 400)) continue;
      const st = p.infra._profile(br); for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < 6; k++) {
        const f = k / 6, x = st[i].x + (st[i + 1].x - st[i].x) * f - e.x, z = st[i].z + (st[i + 1].z - st[i].z) * f - e.z, u = x * e.tx + z * e.tz, w = z * e.tx - x * e.tz;
        if (Math.abs(w) > e.w + 1 || u < e.u0 - m || u > e.u1 + m) continue;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); y0 = Math.min(y0, st[i].y);
      }
      if (u0 <= u1) e.pasos.push([Math.max(e.u0, u0 - m), Math.min(e.u1, u1 + m), y0 - 0.7]);
    }
    const cortes = [e.u0, ...e.pasos.flatMap(([c, d]) => [c, d]), e.u1].sort((c, d) => c - d); e.cajas = [];
    for (let i = 0; i < cortes.length - 1; i++) {
      const c0 = cortes[i], c1 = cortes[i + 1]; if (c1 - c0 < 0.1) continue;
      const n = Math.ceil((c1 - c0) / 6), l = (c1 - c0) / n;
      for (let j = 0; j < n; j++) { const u = c0 + l * (j + 0.5), q = this._pt(e, u, 0, 0), paso = e.pasos.find((v) => u > v[0] && u < v[1]); e.cajas.push({ x: q[0], z: q[2], tx: e.tx, tz: e.tz, l, a: e.w * 2, y0: e.suelo(u) - 2, top: paso ? paso[2] : this._alto(e, u, 1) }); }
    }
    return e;
  }
  _alto(e, u, k) { return e.suelo(u) + (e.pabellon ? 7.4 - ((u - e.u0) / (e.u1 - e.u0)) * 2.4 : e.bajo + 1.3 + e.sube * valor(e.onda[k > 0 ? 0 : 1], u)); } // canto del techo
  _junto(x, z) { return this.L.filter((e) => Math.abs((x - e.x) * e.tx + (z - e.z) * e.tz) < 90 && Math.abs((z - e.z) * e.tx - (x - e.x) * e.tz) < 14); }
  // Mismo trato que un viaducto en Paisaje.choque: solo cuentan las cajas.
  cerca(x, z) { return this._junto(x, z).map((e) => ({ d: 1e9, hw: 0, y: 0, s: 0, P: { pilas: this._base(e).cajas, est: [], T: 0 } })); }
  techoEn(x, z) { let y = -Infinity; for (const e of this.L) if (Math.abs((x - e.x) * e.tx + (z - e.z) * e.tz) < 90 && Math.abs((z - e.z) * e.tx - (x - e.x) * e.tz) < 14) for (const c of this._base(e).cajas) if (Math.abs((x - c.x) * c.tx + (z - c.z) * c.tz) <= c.l / 2 && Math.abs((z - c.z) * c.tx - (x - c.x) * c.tz) <= c.a / 2) y = Math.max(y, c.top + 0.05); return y; }

  _ondulada(M, e) {
    const pt = (u, w, y) => this._pt(e, u, w, y), nk = (k) => [-e.tz * k, 0, e.tx * k], arriba = [0, 1, 0], abajo = [0, -1, 0], g = e.suelo;
    const U = [e.u0, ...e.pasos.flatMap((p) => [p[0], p[1]]), e.u1].sort((a, b) => a - b), S = [];
    for (let i = 0; i < U.length - 1; i++) { const n = Math.max(1, Math.ceil((U[i + 1] - U[i]) / 3)); for (let j = 0; j < n; j++) S.push([U[i] + ((U[i + 1] - U[i]) * j) / n, U[i] + ((U[i + 1] - U[i]) * (j + 1)) / n]); }
    for (const k of [1, -1]) {
      const alto = (u) => this._alto(e, u, k), W = e.w * k, sucio = e.muro.map((c) => Math.round(c * 0.62));
      for (const [a, b] of S) {
        const paso = e.pasos.find((p) => (a + b) / 2 > p[0] && (a + b) / 2 < p[1]), ta = paso ? paso[2] : alto(a) - 1.3, tb = paso ? paso[2] : alto(b) - 1.3;
        cara(M, pt(a, W, g(a) - 2), pt(b, W, g(b) - 2), pt(b, W, tb), pt(a, W, ta), e.muro, nk(k), undefined, undefined, undefined, [sucio, sucio, e.muro, e.muro]); // muro por fuera, más oscuro abajo, por dentro y canto
        cara(M, pt(a, W - 0.4 * k, g(a)), pt(b, W - 0.4 * k, g(b)), pt(b, W - 0.4 * k, tb), pt(a, W - 0.4 * k, ta), e.muro, nk(-k));
        cara(M, pt(a, W, ta), pt(b, W, tb), pt(b, W - 0.4 * k, tb), pt(a, W - 0.4 * k, ta), BASE, arriba);
        const ya = alto(a), yb = alto(b), e0 = W + 1.1 * k, e1 = 2.6 * k; // techo: vuela un poco hacia afuera y deja libre la vía
        if (paso && Math.min(ya, yb) < paso[2] + 3.6) continue;
        cara(M, pt(a, e0, ya), pt(b, e0, yb), pt(b, e1, yb + 0.9), pt(a, e1, ya + 0.9), TECHO, arriba);
        cara(M, pt(a, e0, ya - 0.55), pt(b, e0, yb - 0.55), pt(b, e1, yb + 0.6), pt(a, e1, ya + 0.6), NEGRO, abajo, undefined, undefined, undefined, null, [PERSIANA, a, b, 0, 5]);
        cara(M, pt(a, e0, ya - 0.55), pt(b, e0, yb - 0.55), pt(b, e0, yb), pt(a, e0, ya), TECHO, nk(k));
      }
      // Tajos chicos en fila, o ventanas de celosía y brazos de fierro
      const hueco = (u, y0, ancho, h, corre, dib) => cara(M, pt(u, W + 0.03 * k, y0), pt(u + ancho, W + 0.03 * k, y0), pt(u + ancho + corre, W + 0.03 * k, y0 + h), pt(u + corre, W + 0.03 * k, y0 + h), NEGRO, nk(k), undefined, undefined, undefined, null, [dib, 0, ancho, 0, h]);
      const libre = (u) => u > e.u0 + 1 && u < e.u1 - 2 && !e.pasos.some((p) => u > p[0] - 2 && u < p[1] + 1);
      if (e.tajos) { for (let u = e.u0 + 3, i = 0; u < e.u1; u += 2.4, i++) if (libre(u)) hueco(u, alto(u) - 2.6 - (i % 3) * 0.2, 0.22, 0.55, 0.16, LISO); } else {
        for (let u = e.u0 + 4, i = 0; u < e.u1; u += 5.6, i++) if (libre(u)) { const y = alto(u) - 1.3; if (i % 3 === 0) hueco(u, y - 4.4, 1, 3.2, 0, PERSIANA); else hueco(u, y - 2.8, 0.7, 1.6 + (i % 2), 0, PERSIANA); hueco(u + 0.2, y - 6, 0.7, 1, 0, PERSIANA); if (i % 2) hueco(u, y - 7.6, 0.8, 1, 0, PERSIANA); }
        for (let u = e.u0 + 1.4; u < e.u1; u += 4.8) if (libre(u)) { const y = alto(u), q = [[u, 0.1], [u + 0.28, 0.1]]; // brazo inclinado del muro al alero
          for (const [v, s] of [[u, -1], [u + 0.28, 1]]) cara(M, pt(v, W, y - 3.2), pt(v, W + 0.35 * k, y - 3.2), pt(v, W + 1.05 * k, y - 0.5), pt(v, W, y - 0.9), e.brazo, [e.tx * s, 0, e.tz * s]);
          cara(M, pt(q[0][0], W + 0.35 * k, y - 3.2), pt(q[1][0], W + 0.35 * k, y - 3.2), pt(q[1][0], W + 1.05 * k, y - 0.5), pt(q[0][0], W + 1.05 * k, y - 0.5), e.brazo, nk(k)); }
      }
      cara(M, pt(e.u0, W - 0.4 * k, g(e.u0) + 1.1), pt(e.u1, W - 0.4 * k, g(e.u1) + 1.1), pt(e.u1, 3 * k, g(e.u1) + 1.1), pt(e.u0, 3 * k, g(e.u0) + 1.1), ANDEN, arriba);
      cara(M, pt(e.u0, 3 * k, g(e.u0)), pt(e.u1, 3 * k, g(e.u1)), pt(e.u1, 3 * k, g(e.u1) + 1.1), pt(e.u0, 3 * k, g(e.u0) + 1.1), ANDEN, nk(-k));
    }
    cara(M, pt(e.u0, -3, g(e.u0) + 0.12), pt(e.u1, -3, g(e.u1) + 0.12), pt(e.u1, 3, g(e.u1) + 0.12), pt(e.u0, 3, g(e.u0) + 0.12), VIA, arriba);
    for (const [u, s] of [[e.u0, -1], [e.u1, 1]]) for (const [y0, y1, color] of [[-2, 2.8, e.muro]]) for (const v of [0, 0.3]) cara(M, pt(u - v * s, -e.w, g(u) + y0), pt(u - v * s, e.w, g(u) + y0), pt(u - v * s, e.w, g(u) + y1), pt(u - v * s, -e.w, g(u) + y1), color, v ? [-e.tx * s, 0, -e.tz * s] : [e.tx * s, 0, e.tz * s]); // cierre bajo de las puntas
  }
  _pabellon(M, e) { // techo rojo inclinado en voladizo sobre cuerpo de vidrio oscuro, más alto hacia la avenida
    const pt = (u, w, y) => this._pt(e, u, w, y), nk = (k) => [-e.tz * k, 0, e.tx * k], g = e.suelo, y = (u) => this._alto(e, u, 1), v0 = e.u0 + 5, v1 = e.u1 - 1, wi = e.w - 1.6, tu = (s) => [e.tx * s, 0, e.tz * s];
    const { u0, u1, w } = e;
    cara(M, pt(u0, -w, y(u0)), pt(u1, -w, y(u1)), pt(u1, w, y(u1)), pt(u0, w, y(u0)), ROJO, [0, 1, 0]);
    cara(M, pt(u0 + 1.5, -wi, y(u0) - 1.3), pt(u1, -wi, y(u1) - 1.1), pt(u1, wi, y(u1) - 1.1), pt(u0 + 1.5, wi, y(u0) - 1.3), ROJO, [0, -1, 0]);
    for (const k of [1, -1]) { // canto rojo inclinado hacia adentro
      cara(M, pt(u0, k * w, y(u0)), pt(u1, k * w, y(u1)), pt(u1, k * wi, y(u1) - 1.1), pt(u0 + 1.5, k * wi, y(u0) - 1.3), ROJO, nk(k));
      cara(M, pt(v0, k * wi, g(v0) - 2), pt(v1, k * wi, g(v1) - 2), pt(v1, k * wi, g(v1) + 1), pt(v0, k * wi, g(v0) + 1), BASE, nk(k));
      cara(M, pt(v0, k * wi, g(v0) + 1), pt(v1, k * wi, g(v1) + 1), pt(v1, k * wi, y(v1) - 1.1), pt(v0, k * wi, y(v0) - 1.2), VIDRIO, nk(k));
      for (let u = v0; u <= v1 + 0.1; u += 3.35) M.box(...pt(u, k * (wi + 0.05), g(u) + 1), e.tx, e.tz, 0.07, 0.07, y(u) - g(u) - 2.2, BASE);
      cara(M, pt(v0, k * (wi + 0.06), g(v0) + 3.4), pt(v1, k * (wi + 0.06), g(v1) + 3), pt(v1, k * (wi + 0.06), g(v1) + 3.15), pt(v0, k * (wi + 0.06), g(v0) + 3.55), BASE, nk(k));
      for (const u of [u0 + 1.8]) M.box(...pt(u, k * (wi - 0.6), g(u) - 1), e.tx, e.tz, 0.16, 0.16, y(u) - g(u) - 0.2, CLARO);
    }
    cara(M, pt(u0, -w, y(u0)), pt(u0, w, y(u0)), pt(u0 + 1.5, wi, y(u0) - 1.3), pt(u0 + 1.5, -wi, y(u0) - 1.3), ROJO, tu(-1)); cara(M, pt(u1, -w, y(u1)), pt(u1, w, y(u1)), pt(u1, wi, y(u1) - 1.1), pt(u1, -wi, y(u1) - 1.1), ROJO, tu(1));
    for (const [u, s] of [[v0, -1], [v1, 1]]) {
      cara(M, pt(u, -wi, g(u) - 2), pt(u, wi, g(u) - 2), pt(u, wi, y(u) - 1.1), pt(u, -wi, y(u) - 1.1), VIDRIO, tu(s));
      for (let i = 0; i <= 4; i++) M.box(...pt(u + 0.05 * s, -wi + (i * wi) / 2, g(u)), e.tx, e.tz, 0.07, 0.07, y(u) - g(u) - 1.2, BASE);
      cara(M, pt(u + 0.08 * s, -wi, g(u) + 2.5), pt(u + 0.08 * s, wi, g(u) + 2.5), pt(u + 0.08 * s, wi, g(u) + 2.75), pt(u + 0.08 * s, -wi, g(u) + 2.75), BASE, tu(s));
    }
  }
  update(cam) {
    for (const e of this.L) {
      const d = Math.hypot(cam.x - e.x, cam.z - e.z);
      if (!e.malla) { if (d < VER) { this._base(e); const M = new Mesher(e.x, e.z); if (e.pabellon) this._pabellon(M, e); else this._ondulada(M, e); e.malla = this.p._place(M, e.x, e.z); this.tris += e.malla.tris; return; } continue; }
      for (const o of e.malla.objects) o.visible = d < OCULTA;
    }
  }
}
