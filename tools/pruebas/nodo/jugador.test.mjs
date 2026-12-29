// El jugador real (player.js) cuadro a cuadro: no atraviesa muros, no se hunde y respeta el borde.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { azar, monta } from '../comun/repo.mjs';

const J = await monta(), { hf, manifest, props, urban, THREE, xz } = J, { Player, ANIMALS } = J.N;
const DT = 1 / 60, camara = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1e5);

function jugador(animal, x, z, yaw, nivel = 1, terreno = hf) {
  const p = new Player(terreno, manifest); p.free = true;
  p.setAnimal(ANIMALS[animal]);
  p.camYaw = yaw; p.teleport(x, z, yaw); p.level = nivel;
  return p;
}
// Avanza mirando fijo hacia `yaw` (lastLook alto: la cámara no se acomoda sola). yaw = atan2(dx, dz).
function anda(p, yaw, segundos, cada, mando = {}) {
  for (let i = 0; i < segundos / DT; i++) {
    p.camYaw = yaw;
    p.update(DT, i * DT + 10, { move: { x: 0, y: 1 }, boost: false, jumpHeld: false, descend: false, lastLook: 1e9, pointers: new Map(), ...mando }, { lookX: 0, lookY: 0, zoom: 0, jump: mando.salta?.(i) || false }, camara);
    cada?.(i);
  }
}

test('no se hunde en el suelo: ciudad, cerros y cordillera, a las cinco marchas', () => {
  const r = azar(7), malos = [];
  for (const [lat, lon] of [[-33.4405, -70.65091], [-33.4253, -70.6333], [-33.4546, -70.5176], [-33.64038, -70.3529], [-33.35, -70.3]]) {
    const [x, z] = xz(lat, lon);
    for (let nivel = 0; nivel < 5; nivel++) {
      const p = jugador('colocolo', x, z, 0, nivel), yaw = r() * Math.PI * 2;
      // A alta velocidad el juego sigue un perfil suavizado, siempre sobre el terreno.
      anda(p, yaw, 6, () => { const h = hf.height(p.x, p.z); if (!(p.y >= h - 0.05)) malos.push(`marcha ${nivel} en (${p.x | 0}, ${p.z | 0}): ${(h - p.y).toFixed(2)} m bajo tierra`); }, { salta: (i) => i % 150 === 75 });
    }
  }
  assert.deepEqual(malos.slice(0, 5), []);
});

test('respeta el borde del mundo por los cuatro lados', () => {
  const B = 1700, max = { x: manifest.core.sizeX - B, z: manifest.core.sizeZ - B }, medio = { x: 50000, z: 60000 };
  for (const [x, z, yaw] of [[B + 300, medio.z, -Math.PI / 2], [max.x - 300, medio.z, Math.PI / 2], [medio.x, B + 300, Math.PI], [medio.x, max.z - 300, 0]]) {
    const p = jugador('puma', x, z, yaw, 4);
    anda(p, yaw, 12);
    assert.ok(p.x >= B && p.x <= max.x && p.z >= B && p.z <= max.z, `salió: (${p.x | 0}, ${p.z | 0})`);
    assert.ok(p.atEdge, `no llegó al borde yendo hacia ${yaw.toFixed(2)}: (${p.x | 0}, ${p.z | 0})`);
  }
});

// Un suelo plano para las pruebas de muros: así lo único que ataja es el muro.
const plano = { height: () => 100, slope2: () => 0.01, normal: (x, z, o) => o.set(0, 1, 0) };
const AT = [60000, 60000]; // lejos de todo lo demás

test('no atraviesa una casa (props.collide), al paso, trote ni carrera', () => {
  const t = props.types[5], clave = Math.floor(AT[0] / t.cell) * 65536 + Math.floor(AT[1] / t.cell);
  const casa = new Float32Array([AT[0], 100, AT[1], 0.3, -(100 * 1000 + 80), 2]); // caja de 10 x 8 m girada 0,3 rad
  t.cache.set(clave, casa);
  try {
    const dentro = (p) => { const c = Math.cos(0.3), s = Math.sin(0.3), ox = p.x - AT[0], oz = p.z - AT[1]; return Math.abs(c * ox - s * oz) < 5 && Math.abs(s * ox + c * oz) < 4; };
    for (const animal of ['colocolo', 'puma', 'condor']) for (const nivel of [0, 1, 2]) for (let a = 0; a < 8; a++) {
      const yaw = (a / 8) * Math.PI * 2 + 0.1, p = jugador(animal, AT[0] - Math.sin(yaw) * 14, AT[1] - Math.cos(yaw) * 14, yaw, nivel, plano);
      p.collide = (x, z) => props.collide(x, z);
      let min = 1e9;
      anda(p, yaw, nivel ? 4 : 8, () => { min = Math.min(min, Math.hypot(p.x - AT[0], p.z - AT[1])); assert.ok(!dentro(p), `${animal}, marcha ${nivel}, rumbo ${a}: quedó dentro de la casa`); });
      assert.ok(min < 10, `${animal}, marcha ${nivel}, rumbo ${a}: ni se acercó (${min.toFixed(1)} m)`);
    }
  } finally { t.cache.delete(clave); }
});

test('no atraviesa un cierro (props.chocaCierro y barreCierro), ni en Turbo ni en Híper', () => {
  const t = props.types[8], clave = Math.floor(AT[0] / t.cell) * 65536 + Math.floor(AT[1] / t.cell);
  t.cache.set(clave, new Float32Array([AT[0], 100, AT[1], 0, 60, 0])); // muro de 60 m a lo largo de x
  try {
    for (const nivel of [0, 1, 2, 3, 4]) for (const dx of [-12, 0, 17]) {
      const p = jugador('puma', AT[0] + dx, AT[1] - 15, 0, nivel, plano);
      p.collide = (x, z, y) => props.chocaCierro(x, z, y);
      p.airWalls = (x, z, y, nx, nz) => props.barreCierro(x, z, y, nx, nz);
      anda(p, 0, nivel ? 4 : 9, () => assert.ok(p.z < AT[1], `marcha ${nivel}: cruzó el muro (z pasa por ${(p.z - AT[1]).toFixed(2)})`));
      assert.ok(p.z > AT[1] - 3, `marcha ${nivel}: no llegó al muro (${(AT[1] - p.z).toFixed(1)} m antes)`);
    }
  } finally { t.cache.delete(clave); }
});

test('no entra en los edificios reales del centro (urban.js)', () => {
  const [cx, cz] = xz(-33.4395, -70.6509), r = azar(9);
  let pruebas = 0;
  for (let i = 0; i < 4000 && pruebas < 60; i++) {
    const x = cx + (r() - 0.5) * 700, z = cz + (r() - 0.5) * 700, yaw = r() * Math.PI * 2;
    // Parte en la calle, con un edificio a 10 m por delante.
    if (!urban.dentro(x, z) || !urban.via(x, z) || urban.techo(x, z) > -Infinity) continue;
    if (!(urban.techo(x + Math.sin(yaw) * 10, z + Math.cos(yaw) * 10) > urban.suelo(x, z) + 3)) continue;
    pruebas++;
    const nivel = pruebas % 5, p = jugador('colocolo', x, z, yaw, nivel);
    p.collide = (a, b, y) => urban.collide(a, b, y);
    p.airWalls = (a, b, y, c, d, e) => urban.vuela(a, b, y, c, d, e);
    p.roofAt = (a, b) => urban.techo(a, b);
    anda(p, yaw, 2.5, () => assert.ok(!(urban.techo(p.x, p.z) > p.y + 1), `marcha ${nivel} desde (${x.toFixed(1)}, ${z.toFixed(1)}) rumbo ${yaw.toFixed(2)}: dentro de un edificio en (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`));
  }
  assert.ok(pruebas >= 40, `solo ${pruebas} casos`);
});
