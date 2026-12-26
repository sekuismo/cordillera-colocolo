// ¿Cae (x, z) sobre una pista de esquí pisada? Para que props.js no ponga rocas ni matas encima.
const C = 8; // m
export function pistaSki(l) {
  if (!l) return null;
  const S = new Set();
  for (let k = 0; k < l.types.length; k++) for (let i = l.offsets[k], hw = l.types[k] / 20; i < l.offsets[k + 1] - 1; i++) {
    const x0 = l.coords[i * 2], z0 = l.coords[i * 2 + 1], dx = l.coords[i * 2 + 2] - x0, dz = l.coords[i * 2 + 3] - z0, n = Math.ceil(Math.hypot(dx, dz) / 5) || 1;
    for (let s = 0; s <= n; s++) {
      const x = x0 + (dx * s) / n, z = z0 + (dz * s) / n;
      for (let cz = Math.floor((z - hw) / C); cz <= Math.floor((z + hw) / C); cz++) for (let cx = Math.floor((x - hw) / C); cx <= Math.floor((x + hw) / C); cx++)
        if (Math.hypot((cx + 0.5) * C - x, (cz + 0.5) * C - z) < hw + 2) S.add(cx * 65536 + cz);
    }
  }
  return (x, z) => S.has(Math.floor(x / C) * 65536 + Math.floor(z / C));
}
