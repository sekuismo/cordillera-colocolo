// Tipo de vivienda, material de techo y color de muro de un edificio, según dónde está (data/materiales.json y .bin).
// Son reglas por zona: la mezcla de la cuadra queda como en el Censo 2024, pero cada casa puede no acertar.
// No depende de three ni del resto del juego: sirve igual en el hilo principal, en un Worker o en Node.
//
//   const M = await cargarMateriales();                       // null si faltan los datos: se dibuja como antes
//   const m = M.en(x, z, { area, pisos, tono });              // metros del mundo; pisos 0 si no se sabe; tono si ya se conoce
//   m.tipo 'casa' | 'depto' | 'nave' · m.techo (material) · m.color (índice de M.colores) · m.tono (índice de PAREDES)
export async function cargarMateriales(base = new URL('../data/', import.meta.url)) {
  try {
    const [j, b] = await Promise.all(['materiales.json', 'materiales.bin'].map((f) => fetch(new URL(f, base)).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r; })));
    return new Materiales(await j.json(), new Uint8Array(await new Response(b.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  } catch (e) { console.warn('[materiales] sin datos:', e); return null; }
}
const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const saca = (pesos, u) => { let t = 0; for (const p of pesos) t += p; u *= t; let i = 0; while (i < pesos.length - 1 && u >= pesos[i]) u -= pesos[i++]; return i; };

export class Materiales {
  constructor(reglas, celdas) { // celdas: cinco planos de nx × nz (ver "grilla" en el json)
    this.r = reglas; this.g = reglas.grilla; this.c = celdas; this.colores = reglas.colores_techo.map((c) => c.rgb);
    if (celdas.length !== this.g.nx * this.g.nz * 5) throw new Error('materiales.bin no calza con su grilla');
  }
  // Datos de la celda: mezcla de techos y de muros de las casas (de 0 a 15 cada uno) y m² desde los que un edificio es de departamentos (0: ninguno).
  celda(x, z) {
    const { lado, x0, z0, nx, nz } = this.g, i = Math.floor((x - x0) / lado), j = Math.floor((z - z0) / lado); if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
    const k = j * nx + i, n = nx * nz, c = this.c, a = c[k], b = c[k + n], d = c[k + 2 * n], e = c[k + 3 * n]; if (!(a | b)) return null;
    return { techo: [a & 15, a >> 4, b & 15, b >> 4], muro: [d & 15, d >> 4, e & 15, e >> 4], depto: c[k + 4 * n] * 10 };
  }
  en(x, z, { area = 0, pisos = 0, tono = -1 } = {}) {
    const R = this.r, q = this.celda(x, z), depto = pisos >= R.tipo.depto_pisos || !!(q && q.depto && area >= q.depto), tipo = depto ? 'depto' : area >= R.tipo.nave_m2 ? 'nave' : 'casa';
    const techo = saca(depto ? R.techo.depto : tipo === 'nave' ? R.techo.nave : q ? q.techo : R.techo.sin_dato, azar(x, z, 21)), color = saca(tipo === 'nave' ? R.color_nave : R.color_por_material[techo], azar(x, z, 22));
    if (tono < 0 && R.muro) { // casas: de los tonos comunes a los de pueblo, según cuánto adobe y madera declara la zona
      const m = q ? q.muro : [1, 0, 0, 0], a = (m[2] + m[3]) / Math.max(1, m[0] + m[1] + m[2] + m[3]);
      tono = saca(depto ? R.muro.depto : azar(x, z, 23) < a ? R.muro.pueblo : R.muro.comun, azar(x, z, 24));
    }
    return { tipo, techo, color, tono };
  }
}
