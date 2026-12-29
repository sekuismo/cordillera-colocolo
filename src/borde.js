// Borde del camino de Puente Alto a San José de Maipo (data/borde_maipo.json): pircas, setos, matas y árboles que se ven desde
// la calzada en fotos libres de Mapillary (CC BY-SA). Vistos: qué hay y de qué lado, cada 100 m. Supuesto: dónde cae cada planta,
// su porte y su especie. Donde no hay foto o se ve campo abierto no se agrega nada.
import { menosDe } from './dist.js';
const TALLO = 1.62, SUELO = 128; // la mata es una copa con el tronco bajo tierra; valor del suelo con pasto en land.patio (255 es patio de ciudad)
const FONDO = [3, 14, 26]; // m tras la línea de propiedad: el pasto llega más o menos hasta las casas

export async function cargarBorde() {
  try { const r = await fetch(new URL('../data/borde_maipo.json', import.meta.url)); if (!r.ok) throw new Error(`HTTP ${r.status}`); return new Borde(await r.json()); } catch (e) { console.warn('borde del camino', e); return null; }
}

class Borde {
  constructor(d) { this.d = d; this.celdas = new Map(); this.linea = new Map(); this.props = null;
    const L = d.linea; for (let i = 0; i < L.length; i += 4) { const x = (L[i] + L[i + 2]) / 20, z = (L[i + 1] + L[i + 3]) / 20, k = Math.floor(x / 16) * 65536 + Math.floor(z / 16); let l = this.linea.get(k); if (!l) this.linea.set(k, (l = [])); l.push(i); }
    this.junto = new Set(); // cuadros de 16 m con un tramo en ellos o al lado: fuera de ahí omite no busca
    for (const k of this.linea.keys()) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.junto.add(k + i * 65536 + j);
  }
  // Pasto en el suelo, entre el camino y las casas. land: cobertura de suelo ya leída (data.js), antes de subirla a la GPU.
  suelo(land, core) {
    const L = this.d.linea, lado = this.d.lado;
    for (let i = 0; i < L.length; i += 4) {
      const ex = L[i + 2] - L[i], ez = L[i + 3] - L[i + 1], l = Math.hypot(ex, ez) || 1, s = lado[i / 4];
      for (const w of FONDO) {
        const x = (L[i] + L[i + 2]) / 20 + ez / l * s * w, z = (L[i + 1] + L[i + 3]) / 20 - ex / l * s * w, k = Math.floor(z / core.sizeZ * land.h) * land.w + Math.floor(x / core.sizeX * land.w), c = land.data[k];
        if (!land.patio[k] && (c <= 6 || c === 9)) land.patio[k] = SUELO;
      }
    }
  }
  _arma(ti, lado) {
    const { arboles: A, matas: M, panos: P, formas } = this.d, F = this.props.porForma, o = new Map(), ralo = this.props.amount < 1;
    const pon = (x, z, r, e, v, y) => { const k = Math.floor(x / lado) * 65536 + Math.floor(z / lado); let l = o.get(k); if (!l) o.set(k, (l = [])); l.push(x, z, r, e, v, y); };
    if (ti !== 8) for (let i = 0; i < A.length; i += 4) {
      const [t, kind] = F.get(formas[A[i + 3]]) || [3, 4], v = (i * 0.6180339) % 1; if (t !== ti || (ralo && v > 0.6)) continue;
      const vk = v * 0.999 + kind, f = (vk * 5.7) % 1, h = A[i + 2] / 10;
      pon(A[i] / 10, A[i + 1] / 10, v * 6.283, t === 6 ? h / (4.9 * (0.9 + f * 0.25)) : h / (2.65 * (0.9 + f * 0.35)), vk, -0.15);
    }
    if (ti === 3) for (let i = 0; i < M.length; i += 4) { const v = M[i + 3] / 100, e = M[i + 2] / 10; if (ralo && v > 0.5) continue; pon(M[i] / 10, M[i + 1] / 10, v * 6.283, e, ((v * 7.3) % 1) * 0.999 + (v < 0.4 ? 1 : v < 0.75 ? 2 : 0), -e * TALLO); }
    if (ti === 8) for (let i = 0; i < P.length; i += 5) pon(P[i] / 10, P[i + 1] / 10, P[i + 2] / 1000, P[i + 3] / 100, (P[i + 4] > 9 ? 9.5 : P[i + 4]) + ((i * 0.6180339) % 1) * (P[i + 4] > 8 ? 0.49 : 0.99), -0.15);
    return o;
  }
  // Para props.js, por celda: [x, y, z, giro, escala o largo, variante].
  matas(ti, ix, iz, lado) {
    let c = this.celdas.get(ti); if (!c) this.celdas.set(ti, (c = this._arma(ti, lado)));
    const l = c.get(ix * 65536 + iz), out = [], { hf, veredas } = this.props; if (!l) return out;
    for (let k = 0; k < l.length; k += 6) {
      let x = l[k], z = l[k + 1]; hf.height(x, z, true); if (hf.lastW > 0.95) continue; // calzada o cauce
      if (veredas) { const p = veredas.en(x, z); if (p) { const d = p.total + (ti === 8 ? 0.15 : 0.8) - p.s; x += p.nx * d; z += p.nz * d; } } // detrás de la vereda
      let y = hf.height(x, z, true);
      if (ti === 8) { const u = l[k + 3] / 2, a = l[k + 2], cx = Math.cos(a) * u, cz = -Math.sin(a) * u; y = Math.min(y, hf.height(x + cx, z + cz, true), hf.height(x - cx, z - cz, true)); }
      out.push(x, y + l[k + 5], z, l[k + 2], l[k + 3], l[k + 4]);
    }
    return out;
  }
  // ¿Aquí la foto muestra pirca, seto o plantas? Ahí no va un cierro sorteado. Los vistos en foto se dibujan igual (props.js).
  omite(x, z) {
    const L = this.d.linea, a = Math.floor(x / 16), b = Math.floor(z / 16);
    if (!this.junto.has(a * 65536 + b)) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.linea.get((a + i) * 65536 + b + j); if (l) for (const k of l) {
      const x0 = L[k] / 10, z0 = L[k + 1] / 10, ex = L[k + 2] / 10 - x0, ez = L[k + 3] / 10 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1)));
      if (menosDe(x - x0 - ex * t, z - z0 - ez * t, 1.6)) return true;
    } }
    return false;
  }
}
