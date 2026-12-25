// Índice común de muros: las teselas cargadas comparten una sola tabla de muros en coordenadas del mundo, y los choques se
// resuelven una vez contra todos, en lugar de tesela por tesela. Reutiliza collide y vuela de Urban sin cambiarlos.
// Uso: const m = crearMuros(Urban); m.agrega(zona) al terminar de armar una tesela; m.quita(zona) antes de soltarla.
const C = 8, K = 65536; // celda en m; clave = fila * K + columna (el mapa tiene 17.332 filas y 13.905 columnas)
export function crearMuros(Urban) {
  const m = Object.create(Urban.prototype);
  Object.assign(m, { x0: 0, z0: 0, x1: 0, z1: 0, W: 0, H: 0, asoma: Infinity, cima: -Infinity, b: [], libres: [], zonas: new Map(), segs: new Map() });
  m._alcance = () => true;
  m.agrega = (u) => {
    if (m.zonas.has(u)) return; const id = u.b.map((b) => { const k = m.libres.length ? m.libres.pop() : m.b.length; m.b[k] = b; return k; }), visto = new Map(), celdas = [];
    for (const l of u.segs.values()) for (const s of l) if (!visto.has(s)) {
      const ax = s.ax + u.x0, az = s.az + u.z0, t = { ...s, ax, az, e: id[s.e] }; visto.set(s, t);
      // Todas las celdas de la caja del muro que su recta toca, con holgura (Urban muestrea cada 4 m y puede saltarse una esquina de celda).
      const bx = ax + s.dx * s.L, bz = az + s.dz * s.L, i0 = Math.floor(Math.min(ax, bx) / C), i1 = Math.floor(Math.max(ax, bx) / C), j0 = Math.floor(Math.min(az, bz) / C), j1 = Math.floor(Math.max(az, bz) / C);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (Math.abs(((i + 0.5) * C - ax) * s.nx + ((j + 0.5) * C - az) * s.nz) > C * 0.7072) continue;
        const k = j * K + i, q = m.segs.get(k); q ? q.push(t) : m.segs.set(k, [t]); celdas.push(k);
      }
    }
    m.zonas.set(u, { id, celdas: new Set(celdas), propios: new Set(id) }); m._cima();
  };
  m.quita = (u) => {
    const z = m.zonas.get(u); if (!z) return; m.zonas.delete(u);
    for (const k of z.celdas) { const q = m.segs.get(k).filter((s) => !z.propios.has(s.e)); q.length ? m.segs.set(k, q) : m.segs.delete(k); }
    for (const k of z.id) { m.b[k] = undefined; m.libres.push(k); } m._cima();
  };
  m._cima = () => { m.cima = -Infinity; m.x0 = 0; for (const u of m.zonas.keys()) m.cima = Math.max(m.cima, u.cima); };
  m._edif = (x, z) => { let r = 0, t = -Infinity; for (const [u, q] of m.zonas) { const lx = x - u.x0, lz = z - u.z0; if (!u._alcance(lx, lz)) continue; const e = u._edif(lx, lz); if (e && u.b[e - 1].techo > t) { t = u.b[e - 1].techo; r = q.id[e - 1] + 1; } } return r; };
  m._cerca = (x, z, max, f) => {
    let best = null, bd = max; const n = Math.ceil(max / C), ci = Math.floor(x / C), cj = Math.floor(z / C);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { const l = m.segs.get(j * K + i); if (l) for (const s of l) {
      const t = Math.max(0, Math.min(s.L, (x - s.ax) * s.dx + (z - s.az) * s.dz)); if (f && !f(s, s.y0 + ((s.y1 - s.y0) * t) / s.L)) continue; // cota del borde superior ahí, como en Urban._cerca
      const px = s.ax + s.dx * t, pz = s.az + s.dz * t, d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; best = { d, x: px, z: pz, nx: s.nx, nz: s.nz, s }; } } }
    return best;
  };
  return m;
}
// UrbanSet con el índice: solo cambian los choques; lo demás sigue igual.
export function conMuros(set, Urban) { const m = crearMuros(Urban); for (const u of set.zonas) m.agrega(u); set.muros = m; set.collide = (x, z, y, r) => m.collide(x, z, y, r); set.vuela = (x, z, y, a, b, r) => m.vuela(x, z, y, a, b, r); return set; }
