// Misión 3: contar la plata. Mismo formato que historia_m1.js.
const rumbo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

function* muchos(h) {
  const D = h.datos, y = rumbo(D.torre, D.aNucleo[1]), b = h.junto(D.aNucleo[1], y, 0.5, 1.2);
  h.pon(D.torre, y); h.dejaBici(b, rumbo(D.aNucleo[1], D.aNucleo[2])); h.escena(y + 2.4, 3.8);
  yield h.telon();
  yield h.dice('muchos');
  h.objetivo('Toma la bici', b);
  yield h.accion('Subirse a la bici', b, 3.2);
  h.monta(true); h.objetivo('Anda al Elefante Blanco', D.nucleo, D.aNucleo); h.piensa('viaje', 3);
  yield h.accion('Dejar la bici', D.nucleo, 9);
  h.monta(false);
}

function* ernesto(h) {
  const D = h.datos, y = rumbo(D.nucleo, D.aNucleo.at(-3)), er = h.persona('ernesto', D.nucleo, y); er.fijo = true;
  h.cosa('meson', h.junto(D.nucleo, y, 0.95, 0), y); const yo = h.junto(D.nucleo, y, 2.1, 0.2), b = h.junto(yo, y, 2.6, 2.2);
  h.pon(yo, y + Math.PI); h.dejaBici(b, y);
  yield h.telon();
  h.frena([er.x, er.z]);
  yield h.dice('saludo');
  h.objetivo('Compra la máquina', yo);
  yield h.accion('Pagar con el fajo', yo, 3);
  h.frena([er.x, er.z]);
  yield h.dice('cachado');
  h.objetivo('Ernesto espera una respuesta', yo);
  yield h.accion('Decirle que ya', yo, 3);
  h.frena([er.x, er.z]);
  yield h.dice('ya');
  h.objetivo('Vuelve a la torre', D.torre, [...D.aNucleo].reverse());
  yield h.accion('Subirse a la bici', b, 3.4);
}

function* cuenta(h) {
  const D = h.datos, R = [...D.aNucleo].reverse(), y = rumbo(R[2], R[3]); h.pon(R[2], y); h.dejaBici(R[2], y); h.monta(true);
  yield h.telon();
  h.objetivo('Vuelve a la torre', D.torre, R); h.piensa('secreto', 2);
  yield h.accion('Dejar la bici y contar los billetes', D.torre, 9);
  h.monta(false);
  yield h.corte('Tres horas después', () => { h.env.setHour(22.4); const a = rumbo(D.torre, D.aNucleo[1]); h.pon(D.torre, a); h.escena(a + 2.6, 3.6); });
  yield h.dice('cuenta');
}

function* casa(h) {
  const D = h.datos, R = D.alaCasa, y = rumbo(R[0], R[1]), q = R[5], po = h.persona('polito', h.junto(q, rumbo(q, R[6]), 1, 1.5), rumbo(q, R[4])); po.est = 'charla';
  const ent = rumbo(D.casa, R.at(-2)), fe = h.persona('fernanda', h.junto(D.casa, ent, -0.6, 0.6), ent);
  h.pon(R[0], y); h.dejaBici(R[0], y); h.monta(true);
  yield h.telon();
  h.objetivo('Anda a la casa', D.casa, [...R], true); h.piensa('noche', 1);
  yield h.llega([po.x, po.z], 7);
  h.frena([po.x, po.z]);
  yield h.dice('polito');
  yield h.accion('Dejar la bici', D.casa, 7);
  h.monta(false); h.frena([fe.x, fe.z]);
  yield h.dice('mama');
}

export const M3 = {
  id: 'm3', numero: 'Misión 3', n: 'Contar la plata', datos: ['m1', 'm2', 'm3'], epoca: 0.3, gana: 'Ya sabe cuánto hay. No se lo dijo a nadie, y no es lo único que se está guardando.',
  partes: [
    { pasos: muchos, n: 'Demasiados billetes', hora: 16.6 },
    { pasos: ernesto, n: 'Compraventa Ernesto', hora: 17.4 },
    { pasos: cuenta, n: 'La cuenta', hora: 19 },
    { pasos: casa, n: 'Tarde', hora: 22.6 },
  ],
};
