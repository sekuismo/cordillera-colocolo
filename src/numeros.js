// Números de casa reales (data/numeros/<i>_<j>.bin, zonas de 4096 m; licencias en data/numeros/LICENCIA.txt). Sin three, para
// revisarlo en Node. Cada dirección trae posición (1 m), número y hacia dónde queda su calle. Se baja solo lo cercano, al
// andar la calle; la lectura va por tramos. Sin archivos no hay placas: nunca se inventa un número.
import { turno } from './turno.js';

const G = 16, PASO = 800, PLAZO = 2; // m de cada casilla; direcciones por tramo; ms por cuadro
const LEJOS = 14, ATRAS = -2, MISMA = 0.7; // m del portón; cuánto puede quedar hacia la calle; coseno mínimo entre frentes

export class Numeros {
  constructor(base = new URL('../data/numeros/', import.meta.url)) {
    this.base = base; this.indice = null; this.hay = null; this.zonas = new Map(); this.cola = []; this.obra = null; this.listas = 0; this.faltan = 0;
    this.de = new Map(); this.usada = new Map(); // portón → su dirección y al revés
  }
  pide(x, z, R) {
    this.indice ||= fetch(new URL('indice.json', this.base)).then((r) => (r.ok ? r.json() : null)).then((i) => { if (i) { this.lado = i.zona; this.hay = new Set(i.zonas); } }).catch(() => {});
    if (!this.hay) return;
    const S = this.lado;
    for (let i = Math.floor((x - R) / S); i <= Math.floor((x + R) / S); i++) for (let j = Math.floor((z - R) / S); j <= Math.floor((z + R) / S); j++) {
      const k = i + '_' + j; if (!this.hay.has(k) || this.zonas.has(k)) continue;
      const zona = { k, i, j, lista: false }; this.zonas.set(k, zona); this.faltan++;
      fetch(new URL(k + '.bin', this.base)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
        .then((b) => { zona.datos = new Uint8Array(b); this.cola.push(zona); }).catch((e) => { if (--this.faltan <= 0) this.listas++; console.warn('[numeros]', k, e); });
    }
    if (this.zonas.size > 9) for (const [k, q] of this.zonas) { // las que quedaron lejos se sueltan
      if (q.lista && Math.hypot((q.i + 0.5) * S - x, (q.j + 0.5) * S - z) > 2 * S) this.zonas.delete(k);
    }
  }
  // Un rato de lectura, si hay algo por leer. Se llama en cada cuadro.
  paso() {
    if (!this.obra) { const q = this.cola.shift(); if (!q) return; this.obra = this._lee(q); }
    const fin = performance.now() + turno.pide('numeros', PLAZO);
    let r; do r = this.obra.next(); while (!r.done && performance.now() < fin);
    if (r.done) { this.obra = null; if (--this.faltan <= 0) this.listas++; } // se avisa una vez, cuando llegó todo lo pedido
  }
  // Dos listas seguidas (INE y OpenStreetMap), cada una por columnas: x, z y número en diferencias, frente y ceros a la izquierda.
  *_lee(q) {
    const b = q.datos, dv = new DataView(b.buffer), cuantas = [dv.getUint32(0, true), dv.getUint32(4, true)], n = cuantas[0] + cuantas[1];
    const x = new Uint16Array(n), z = new Uint16Array(n), num = new Uint32Array(n), dir = new Uint8Array(n), ceros = new Uint8Array(n);
    let p = 8, base = 0;
    for (const m of cuantas) {
      for (const col of [x, z, num]) {
        let ant = 0;
        for (let i = 0; i < m; i++) {
          let v = 0, s = 0, c; do { c = b[p++]; v |= (c & 127) << s; s += 7; } while (c & 128);
          ant += v & 1 ? -(v + 1) / 2 : v / 2; col[base + i] = ant;
          if (i % PASO === PASO - 1) yield;
        }
      }
      for (let i = 0, ant = 0; i < m; i++) dir[base + i] = ant = (ant + b[p++]) & 63;
      ceros.set(b.subarray(p, p + m), base); p += m; base += m;
      yield;
    }
    // Casillas en tablas parejas y no en listas sueltas: decenas de miles de listas por zona hacían que el navegador se
    // detuviera a limpiar memoria. orden[ini[c] .. ini[c + 1]) son las direcciones de la casilla c.
    const nc = Math.ceil(this.lado / G), ini = new Uint32Array(nc * nc + 1), cual = new Uint32Array(n), orden = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const c = Math.min(nc - 1, Math.floor(x[i] / G)) * nc + Math.min(nc - 1, Math.floor(z[i] / G)); cual[i] = c; ini[c + 1]++;
      if (i % PASO === PASO - 1) yield;
    }
    for (let c = 0; c < nc * nc; c++) ini[c + 1] += ini[c];
    yield;
    const pos = ini.slice();
    for (let i = 0; i < n; i++) { orden[pos[cual[i]]++] = i; if (i % PASO === PASO - 1) yield; }
    Object.assign(q, { x, z, num, dir, ceros, nc, ini, orden, x0: q.i * this.lado, z0: q.j * this.lado, datos: null, lista: true });
  }
  // Direcciones que le sirven a un portón (o a una torre: lejos) en (x, z) que mira hacia (nx, nz): [costo, id, texto].
  cerca(x, z, nx, nz, lejos = LEJOS) {
    const l = [];
    for (let i = Math.floor((x - lejos) / G); i <= Math.floor((x + lejos) / G); i++) for (let j = Math.floor((z - lejos) / G); j <= Math.floor((z + lejos) / G); j++) {
      const zi = Math.floor((i + 0.5) * G / this.lado), zj = Math.floor((j + 0.5) * G / this.lado), q = this.zonas.get(zi + '_' + zj);
      if (!q || !q.lista) continue;
      const c = (i - zi * q.nc) * q.nc + j - zj * q.nc;
      for (let m = q.ini[c]; m < q.ini[c + 1]; m++) {
        const k = q.orden[m];
        const dx = q.x0 + q.x[k] - x, dz = q.z0 + q.z[k] - z, d = Math.hypot(dx, dz); if (d >= lejos) continue;
        const a = q.dir[k] * Math.PI / 32, hondo = -(dx * nx + dz * nz);
        if (hondo < ATRAS || Math.cos(a) * nx + Math.sin(a) * nz < MISMA) continue;
        l.push([Math.abs(dx * nz - dz * nx) + 0.35 * Math.abs(hondo), q.k + ':' + k, '0'.repeat(q.ceros[k]) + q.num[k]]);
      }
    }
    return l;
  }
  // portones: [{ x, z, nx, nz }]. Devuelve el número de cada uno (o nada). Los pares más cercanos se arman primero y cada
  // dirección sirve a un solo portón; quedan anotados solo los primeros `mios`, el resto está para que no se los quiten.
  reparte(portones, mios = portones.length) {
    const res = new Array(portones.length), pares = [], ya = new Set(), llave = (f) => Math.round(f.x * 20) + '_' + Math.round(f.z * 20);
    if (!this.hay) return res;
    portones.forEach((f, i) => {
      const antes = this.de.get(llave(f));
      if (antes) { res[i] = antes.t; return; }
      for (const [c, id, t] of this.cerca(f.x, f.z, f.nx, f.nz)) if (!this.usada.has(id)) pares.push([c, i, id, t]);
    });
    pares.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, i, id, t] of pares) {
      if (res[i] !== undefined || ya.has(id)) continue;
      res[i] = t; ya.add(id);
      if (i < mios) { const k = llave(portones[i]); this.de.set(k, { t, id }); this.usada.set(id, k); }
    }
    return res;
  }
  // Se rehace todo (llegaron zonas u otras cosas): se reparte de nuevo.
  olvida() { this.de.clear(); this.usada.clear(); }
}
