// Misión 2: sacar la plata del colegio y llevarla a la torre de agua. Mismo formato que historia_m1.js.
const rumbo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const SENA = [12104.5, 50589.4]; // la esquina desde donde Josefina lo alcanza a ver

function* vuelta(h) {
  const D = h.datos, mira = rumbo(D.sube, D.micro[60]), po = h.persona('polito', h.junto(D.sube, mira, 3.2, 1.6), mira + Math.PI);
  h.pon(D.sube, mira);
  yield h.telon();
  yield h.dice('mensaje');
  h.frena([po.x, po.z]);
  yield h.dice('polito');
  h.camina(po, [h.junto(D.sube, mira, 14, 2.4), h.junto(D.sube, mira, 40, 3)], 1.3);
  const m = h.micro(D.micro); m.pon(Math.max(6, D.parada - 60));
  h.objetivo('Espera la micro', D.sube);
  yield () => m.avanza(h.dt, D.parada - 2, h.camara);
  yield h.accion('Subirse a la micro', D.sube, 16);
  h.sube(m, m.L - 5);
  h.objetivo('Vas en la micro', D.colegio, D.micro); h.piensa('micro', 3);
  yield () => h.fueViaje;
  const puerta = rumbo(D.colegio, [12115.25, 50569.45]), jo = h.persona('josefina', h.junto(D.colegio, puerta, 1.3, 1.1), puerta + Math.PI);
  h.baja(D.baja, rumbo(D.baja, D.alColegio[1]));
  h.objetivo('Júntate con la Josefina en la puerta', D.colegio, D.alColegio);
  yield h.llega(D.colegio, 4.5);
  h.frena([jo.x, jo.z]);
  yield h.dice('plan');
}

function* sigilo(h) {
  const D = h.datos, sale = rumbo(D.salir[0], D.salir[1]);
  const jo = h.persona('josefina', [12106, 50614.5], -0.4), ins = h.persona('inspector', [12121, 50580], 0), pro = h.persona('profesor', [12090, 50584], Math.PI);
  h.pon(D.salir[0], sale); h.lleva();
  yield h.telon();
  if (!h.repite) yield h.dice('adentro');
  const S = h.piola([{ g: ins, P: [[12113.5, 50606], [12121, 50580]], v: 1.2, espera: 2.5 }, { g: pro, P: [[12090, 50606], [12090, 50584]], v: 1.1, espera: 2.8, alcance: 9 }]);
  h.marcha(1); h.objetivo('Llega a la esquina sin que te vean', SENA, D.salir.slice(0, 5), true); h.piensa('esquina', 1);
  yield h.accion('Hacerle la seña a la Josefina', SENA, 2.6);
  S.distrae(ins, [[12110.5, 50611.5]], 26); h.camina(jo, [[12109, 50614.5]], 1.4); h.piensa('sena', 0.2);
  h.objetivo('Sal por el portón mientras lo distrae', D.colegio, D.salir.slice(4), true);
  yield h.llega(D.colegio, 2.4);
  h.finPiola();
  yield h.dice('afuera');
}

function* robo(h) {
  const D = h.datos, R = D.alParaderoColegio, sale = rumbo(R[0], R[1]), t = h.persona('cogotero', h.junto(R[0], sale, -11, 1.4), sale), jo = h.persona('josefina', h.junto(R.at(-1), rumbo(R.at(-1), R.at(-2)), -2.4, 0.4), rumbo(R.at(-1), R.at(-2)));
  h.pon(R[0], sale); h.lleva();
  yield h.telon();
  h.marcha(1); h.objetivo('Camina hasta el paradero', R.at(-1), R, true); h.piensa('calle', 0.3); h.camina(t, [R[0], R[1]], 1.9);
  yield () => h.player.z > R[0][1] + 17;
  h.frena([t.x, t.z]);
  yield h.dice('cogotero');
  h.libera(); h.gira = sale; h.marcha(2); h.sigue(t, 0, 4.9, true);
  h.objetivo('¡Corre! Que no te quite el bolso', R.at(-1), R, true);
  yield h.llega(R.at(-1), 9);
  h.sueltaA(t, [h.junto([t.x, t.z], sale, -14, 0), R[0]], 2.4); h.frena([jo.x, jo.z]);
  yield h.dice('salvado');
  h.objetivo('Pasa los billetes a las mochilas', [jo.x, jo.z]);
  yield h.accion('Pasar los billetes, detrás del paradero', [jo.x, jo.z], 5);
  yield h.corte('Diez minutos después', () => { h.quitaCosa('bolso'); });
}

function* escondite(h) {
  const D = h.datos, R = D.aTorre, sale = rumbo(R[0], R[1]), jo = h.persona('josefina', h.junto(R[0], sale, -1.3, 1), sale), ve = h.persona('vecina', [11981.5, 50741.6], 1);
  h.pon(R[0], sale); h.lleva('mochilon'); h.lleva('mochilon2', jo);
  yield h.telon();
  yield h.dice('mochileros');
  h.marcha(1); h.sigue(jo, 1.7, 5.2); h.objetivo('Lleva las mochilas a la torre de agua', D.torre, R, true); h.piensa('torre', 1.5);
  yield h.llega([ve.x, ve.z], 4.2);
  h.frena([ve.x, ve.z]);
  yield h.dice('vecina');
  yield h.accion('Abrir con la llave del tío', D.torre, 2.8);
  yield h.corte('Las mochilas quedan adentro, con llave', () => { h.quitaCosa('mochilon'); h.quitaCosa('mochilon2'); h.sueltaA(jo); jo.fijo = false; const y = rumbo(D.torre, D.afuera), q = h.junto(D.afuera, y, 1.6, 0.4); jo.x = q[0]; jo.z = q[1]; jo.cara = y + Math.PI; h.pon(D.afuera, y); });
  h.frena([jo.x, jo.z]);
  yield h.dice('trato');
}

export const M2 = {
  id: 'm2', numero: 'Misión 2', n: 'Sacar la plata', datos: ['m1', 'm2'], epoca: 0.3, gana: 'La plata está en la torre de agua y solo dos personas lo saben. Quedaron en no tocarla.',
  partes: [
    { pasos: vuelta, n: 'Al otro día', hora: 7.7 },
    { pasos: sigilo, n: 'Pasar piola', hora: 13.2, pierde: ['Te pillaron', 'Te hicieron abrir el bolso ahí mismo, al medio del patio.'] },
    { pasos: robo, n: 'En la calle', hora: 13.4, pierde: ['Te quitaron el bolso', 'Se fue corriendo con toda la plata.'] },
    { pasos: escondite, n: 'La torre de agua', hora: 13.8 },
  ],
};
