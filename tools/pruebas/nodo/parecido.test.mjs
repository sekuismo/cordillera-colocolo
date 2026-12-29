// El puntaje de parecido (tools/parecido): la vista común, la proyección a la foto y las cuentas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASES, NADA, NX, NY, aTexto, deTexto, puntaje, rayos } from '../../parecido/comun.mjs';
import { PbfWriter } from 'pbf';
import { celdasDe, claseDe, matriz, proyecta, rumboDe } from '../../parecido/foto.mjs';

// Rotación de una cámara derecha que mira hacia `rumbo`: filas derecha, abajo, adelante en (este, norte, arriba) → eje-ángulo.
function mira(rumbo) {
  const a = (rumbo * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a), R = [c, -s, 0, 0, 0, -1, s, c, 0], t = Math.acos((R[0] + R[4] + R[8] - 1) / 2), k = t / (2 * Math.sin(t));
  return [(R[7] - R[5]) * k, (R[2] - R[6]) * k, (R[3] - R[1]) * k];
}
test('el centro de la vista cae en el centro de la foto, normal o de 360°, y la derecha a la derecha', () => {
  for (const rumbo of [10, 95, 230, 340]) for (const camera_type of ['perspective', 'spherical', 'fisheye']) {
    const m = { camera_type, camera_parameters: [0.6, 0, 0], width: 4000, height: 3000, computed_rotation: mira(rumbo) }, R = matriz(m.computed_rotation), a = (rumbo * Math.PI) / 180;
    assert.ok(Math.abs(((rumboDe(m) - rumbo + 540) % 360) - 180) < 1e-6);
    const [u, v] = proyecta(m, R, Math.sin(a), Math.cos(a), 0); assert.ok(Math.abs(u - 0.5) < 1e-9 && Math.abs(v - 0.5) < 1e-9);
    const V = rayos(rumbo), der = (NY / 2) * NX + Math.round(NX * 0.6), arr = Math.round(NY * 0.4) * NX + NX / 2;
    assert.ok(proyecta(m, R, V[der * 3], V[der * 3 + 1], V[der * 3 + 2])[0] > 0.5); assert.ok(proyecta(m, R, V[arr * 3], V[arr * 3 + 1], V[arr * 3 + 2])[1] < 0.5);
  }
});
test('lo que queda detrás de una foto normal no se compara', () => {
  const m = { camera_type: 'perspective', camera_parameters: [0.8, 0, 0], width: 4000, height: 3000, computed_rotation: mira(40) };
  assert.equal(proyecta(m, matriz(m.computed_rotation), -Math.sin(0.7), -Math.cos(0.7), 0), null);
});
test('clases de Mapillary', () => {
  assert.equal(CLASES[claseDe('construction--barrier--fence')], 'cierro'); assert.equal(CLASES[claseDe('construction--flat--sidewalk')], 'vereda');
  assert.equal(CLASES[claseDe('marking--discrete--crosswalk-zebra')], 'calzada'); assert.equal(claseDe('object--vehicle--car'), NADA);
});
test('puntaje: iguales 100, todo distinto 0, y lo que no se compara no cuenta', () => {
  assert.equal(puntaje([0, 1, 2, 3], [0, 1, 2, 3]).total, 100); assert.equal(puntaje([0, 0], [1, 1]).total, 0);
  assert.equal(puntaje([0, 1, NADA, 3], [0, 1, 2, NADA]).total, 100); assert.equal(puntaje([NADA], [0]), null);
  const p = puntaje([0, 1], [1, 0]); assert.equal(p.cantidad, 100); assert.equal(p.lugar, 0);
});
test('las celdas vuelven iguales del texto', () => { const c = [0, 0, 5, 255, 255, 1]; assert.deepEqual([...deTexto(aTexto(c))], c); });

// Una detección como las de Mapillary: un rectángulo (0 a 1, y hacia abajo) en una tesela vectorial, en base64.
function deteccion(value, x0, y0, x1, y1) {
  const zz = (n) => (n << 1) ^ (n >> 31), E = 4096, w = Math.round((x1 - x0) * E), h = Math.round((y1 - y0) * E), t = new PbfWriter();
  t.writeMessage(3, (_, c) => {
    c.writeVarintField(15, 2); c.writeStringField(1, 'mpy-or'); c.writeVarintField(5, E);
    c.writeMessage(2, (_, f) => { f.writeVarintField(3, 3); f.writePackedVarint(4, [9, zz(Math.round(x0 * E)), zz(Math.round(y0 * E)), 26, zz(w), 0, 0, zz(h), zz(-w), 0, 15]); });
  });
  return { value, geometry: Buffer.from(t.finish()).toString('base64') };
}
test('las detecciones caen en su lugar y manda la más chica', () => {
  const m = { camera_type: 'perspective', camera_parameters: [0.5, 0, 0], width: 4000, height: 3000, computed_rotation: mira(120) };
  const s = celdasDe(m, [deteccion('nature--sky', 0, 0, 1, 0.5), deteccion('construction--flat--road', 0, 0.5, 1, 1), deteccion('construction--structure--building', 0, 0.3, 0.3, 0.5), deteccion('object--vehicle--car', 0.6, 0.6, 0.8, 0.8)], 120);
  const en = (u, v) => s[Math.floor(v * NY) * NX + Math.floor(u * NX)]; // con ese foco la vista y la foto coinciden
  assert.equal(CLASES[en(0.5, 0.1)], 'cielo'); assert.equal(CLASES[en(0.1, 0.4)], 'edificio'); assert.equal(CLASES[en(0.3, 0.9)], 'calzada'); assert.equal(en(0.7, 0.7), NADA);
});
