// Dónde hay agua de verdad: lagos, lagunas, embalses y lechos (polígonos de `lines.lake`), ríos (`lines.river`) y, donde no
// hay polígonos, lo que la cobertura de suelo marca como agua en terreno plano. Nunca sobre una calzada ni su vereda.
const CELDA = 512, AGUA = 8; // m; clase "agua" de la cobertura de suelo
export class Agua {
  // rios: RiverIndex; calles: StreetIndex; clase(x, z): cobertura de suelo; plano(x, z): el relieve no tiene pendiente.
  constructor({ lagos, rios, calles, clase, plano }) {
    this.l = lagos; this.rios = rios; this.calles = calles; this.clase = clase; this.plano = plano; this.celdas = new Map();
    for (let k = 0; lagos && k < lagos.types.length; k++) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = lagos.offsets[k]; i < lagos.offsets[k + 1]; i++) { const x = lagos.coords[i * 2], z = lagos.coords[i * 2 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let cx = Math.floor(x0 / CELDA); cx <= x1 / CELDA; cx++) for (let cz = Math.floor(z0 / CELDA); cz <= z1 / CELDA; cz++) {
        const q = cx * 65536 + cz; let a = this.celdas.get(q); if (!a) this.celdas.set(q, (a = [])); a.push(k, x0, x1, z0, z1);
      }
    }
  }
  _enPoligono(x, z) {
    const a = this.celdas.get(Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA)); if (!a) return false;
    const c = this.l.coords;
    for (let n = 0; n < a.length; n += 5) {
      if (x < a[n + 1] || x > a[n + 2] || z < a[n + 3] || z > a[n + 4]) continue;
      let dentro = false;
      for (let i = this.l.offsets[a[n]], fin = this.l.offsets[a[n] + 1], j = fin - 1; i < fin; j = i++) {
        const zi = c[i * 2 + 1], zj = c[j * 2 + 1];
        if ((zi > z) !== (zj > z) && x < ((c[j * 2] - c[i * 2]) * (z - zi)) / (zj - zi) + c[i * 2]) dentro = !dentro;
      }
      if (dentro) return true;
    }
    return false;
  }
  hay(x, z) {
    const r = this.rios && this.rios.near(x, z);
    if (!(r && r.d < r.hw) && !this._enPoligono(x, z) && !(this.clase(x, z) === AGUA && this.plano(x, z))) return false;
    return !this.calles.pisa(x, z, 3);
  }
}
