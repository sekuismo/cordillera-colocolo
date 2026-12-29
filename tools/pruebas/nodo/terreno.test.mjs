// El campo de alturas real (heightfield.js), con el DEM y el tallado de caminos y cauces.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { azar, monta } from '../comun/repo.mjs';

const J = await monta(), { hf, manifest: m, xz } = J;

test('alturas conocidas (con holgura de 25 m)', () => {
  for (const [n, lat, lon, alto] of [['Plaza de Armas', -33.43773, -70.65081, 565], ['cumbre del San Cristóbal', -33.4253, -70.6333, 850], ['plaza de San José de Maipo', -33.64038, -70.3529, 965]]) {
    const h = hf.height(...xz(lat, lon), true);
    assert.ok(Math.abs(h - alto) < 25, `${n}: ${h.toFixed(1)} m, se esperaba cerca de ${alto}`);
  }
});

test('todo el núcleo y sus bordes dan alturas finitas y con sentido', () => {
  const r = azar(2);
  for (let i = 0; i < 40000; i++) {
    const x = -3000 + r() * (m.core.sizeX + 6000), z = -3000 + r() * (m.core.sizeZ + 6000), h = hf.height(x, z, i < 4000);
    assert.ok(Number.isFinite(h) && h > -50 && h < 7000, `(${x | 0}, ${z | 0}): ${h}`);
  }
});

test('sin escalones donde el núcleo se funde con el contexto', () => {
  const r = azar(3);
  for (let i = 0; i < 3000; i++) {
    // cruces de las líneas x = 0 y x = 1500, donde parte y termina la mezcla
    const z = 2000 + r() * (m.core.sizeZ - 4000);
    for (const x of [0, 1500]) assert.ok(Math.abs(hf.base(x + 0.5, z) - hf.base(x - 0.5, z)) < 4, `escalón en x=${x}, z=${z | 0}`);
  }
});

test('bounds() encierra las alturas de su cuadrado', () => {
  const r = azar(4), b = [0, 0];
  for (let i = 0; i < 300; i++) {
    const size = 64 << (i % 6), x0 = r() * (m.core.sizeX - size), z0 = r() * (m.core.sizeZ - size);
    hf.bounds(x0, z0, size, b);
    for (let k = 0; k < 40; k++) {
      const x = x0 + r() * size, z = z0 + r() * size, h = hf.height(x, z, true);
      assert.ok(h >= b[0] - 0.01 && h <= b[1] + 0.01, `(${x | 0}, ${z | 0}) ${h.toFixed(1)} fuera de [${b[0].toFixed(1)}, ${b[1].toFixed(1)}] con lado ${size}`);
    }
  }
});

test('un cerro tapa la vista y el aire libre no', () => {
  const [ax, az] = xz(-33.4253, -70.66), [bx, bz] = xz(-33.4253, -70.61); // a lado y lado del San Cristóbal
  assert.equal(hf.visible(ax, hf.height(ax, az) + 2, az, bx, hf.height(bx, bz) + 2, bz), false);
  assert.equal(hf.visible(ax, 1500, az, bx, 1500, bz), true);
});
