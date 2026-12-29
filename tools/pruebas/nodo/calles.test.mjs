// streets.nearest y streets.pisa contra la cuenta a mano sobre los mismos tramos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { azar, monta } from '../comun/repo.mjs';

const J = await monta(), { props, xz } = J, S = props.streets;

// Todos los tramos con ancho de calle a menos de 700 m, sin la grilla del índice.
function tramosCerca(cx, cz) {
  const T = [];
  for (const c of S.cells.values()) {
    const g = c.mesh.geometry, s = g.attributes.iSeg.array, w = g.attributes.iWC.array;
    for (let i = 0; i < g.instanceCount; i++) {
      if (w[i * 2 + 1] > 1.5 || w[i * 2] < 1.5 || Math.hypot(s[i * 4] - cx, s[i * 4 + 1] - cz) > 700) continue;
      T.push([s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3], w[i * 2]]);
    }
  }
  return T;
}
const dist = (x, z, [x0, z0, x1, z1]) => { const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1e-6))); return Math.hypot(x - x0 - ex * t, z - z0 - ez * t); };

for (const [n, lat, lon] of [['centro', -33.4405, -70.65091], ['Maipú', -33.5103, -70.7573], ['Puente Alto', -33.6095, -70.5757], ['Ñuñoa', -33.45565, -70.59395]]) {
  test(`nearest en ${n}: la misma calle que a fuerza bruta`, () => {
    const [cx, cz] = xz(lat, lon), T = tramosCerca(cx, cz), r = azar(5);
    assert.ok(T.length > 50, `solo ${T.length} tramos`);
    let halladas = 0;
    for (let i = 0; i < 600; i++) {
      const x = cx + (r() - 0.5) * 500, z = cz + (r() - 0.5) * 500, max = 24;
      const real = Math.min(...T.map((t) => dist(x, z, t))), o = S.nearest(x, z, max);
      if (real >= max + 0.01) { assert.equal(o, null, `(${x | 0}, ${z | 0}): halló una a ${o?.d} y la más cercana está a ${real}`); continue; }
      if (real > max - 0.01) continue;
      assert.ok(o, `(${x | 0}, ${z | 0}): no halló la calle a ${real.toFixed(2)} m`); halladas++;
      assert.ok(Math.abs(o.d - real) < 0.01, `(${x | 0}, ${z | 0}): dio ${o.d} y es ${real}`);
      assert.ok(Math.abs(Math.hypot(o.tx, o.tz) - 1) < 1e-6 && Math.abs(Math.hypot(o.nx, o.nz) - 1) < 1e-6);
      assert.equal(S.pisa(x, z), T.some((t) => dist(x, z, t) < t[4]), `pisa(${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
    assert.ok(halladas > 100, `solo ${halladas} puntos con calle`);
  });
}
