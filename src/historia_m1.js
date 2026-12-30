// Misión 1, en cinco partes. Cada parte es un generador que arma su escena desde cero, así se puede reintentar o seguir desde ahí.
// Cada `yield` espera a que se cumpla algo: que se lea un diálogo, que se llegue a un lugar, que se apriete la acción.
// Los lugares y recorridos salen de data/historia/m1.json (tools/historia/rutas.mjs); lo que se dice, de historia_textos.js.
const rumbo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const PLAZO = 360, ESCAPE = 125, ESCONDE = 75; // s: hasta que pasa la micro, hasta que alcanzan al viejo, hasta que llega la patrulla
// Adentro del colegio, medido en el juego: por dónde cae el bolso, el paso entre los edificios y la puerta de la bodega.
const REJA = [12134.6, 50561.2], CAE = [12126.2, 50557.8], PUERTA = [12124.4, 50573.6], PATIO = [12125.6, 50567.4], BODEGA = [12073.6, 50600.2], A_BODEGA = [PATIO, PUERTA, [12118, 50583], [12108.5, 50589.3], [12095, 50601], BODEGA];

function* manana(h) {
  const D = h.datos, vuelta = [...D.ida].reverse(), sale = rumbo(D.casa, D.ida[2]);
  const flaco = h.persona('flaco', D.tranza, rumbo(D.tranza, D.ida.at(-2))); flaco.pose = 5;
  const puerta = rumbo(D.colegio, [12115.25, 50569.45]), jo = h.persona('josefina', h.junto(D.colegio, puerta, 1.3, 1.1), puerta + Math.PI);
  h.persona('alumno1', h.junto(D.colegio, puerta, 4.6, -2.3), puerta + 1.2).est = 'charla'; h.persona('alumna2', h.junto(D.colegio, puerta, 5.4, -1.7), puerta - 1.9).est = 'charla';
  h.pon(D.casa, sale); const b = h.junto(D.casa, sale, 1.6, 1.4); h.dejaBici(b, sale);
  yield h.telon();

  if (!h.repite) { h.escena(sale + 2.5, 3.6); yield h.dice('casa'); }
  h.objetivo('Toma la bici', b);
  yield h.accion('Subirse a la bici', b, 3.2);
  h.monta(true); h.reloj(PLAZO, 'La micro pasa en');
  h.objetivo('Anda donde el Flaco', D.tranza, D.ida); h.piensa('ida', 3);
  yield h.llega(D.tranza, 7);
  h.frena(D.tranza);
  yield h.dice('flaco');
  h.objetivo('Vuelve a la casa a dejar la bici', D.casa, vuelta); h.piensa('vuelta', 2);
  yield h.accion('Dejar la bici', D.casa, 9);
  h.monta(false);
  h.objetivo('Corre al paradero', D.sube, D.alParadero);
  yield h.llega(D.sube, 6);
  h.paraReloj();

  // La micro llega al paradero, se sube y viaja.
  const m = h.micro(D.micro);
  h.objetivo('Espera la micro', D.sube);
  yield h.dice('paradero', false);
  yield () => m.avanza(h.dt, D.parada - 2, h.camara);
  yield h.accion('Subirse a la micro', D.sube, 16);
  h.sube(m, m.L - 5);
  h.objetivo('Vas en la micro', D.colegio, D.micro); h.piensa('micro', 6);
  yield () => h.fueViaje;
  h.baja(D.baja, rumbo(D.baja, D.alColegio[1]));
  h.objetivo('Entra al colegio', D.colegio, D.alColegio);
  yield h.llega(D.colegio, 4.5);
  h.frena([jo.x, jo.z]);
  yield h.dice('llega');
}

function* cita(h) {
  const D = h.datos, sale = rumbo(D.colegio, D.hastaEsquina[1]), ins = h.persona('inspector', h.junto(D.colegio, sale, 5.5, -1.6), sale + 2.4);
  h.persona('alumno1', h.junto(D.colegio, sale, -3, 2.2), sale + 1).est = 'charla'; h.persona('alumna2', h.junto(D.colegio, sale, -3.6, 1.3), sale - 2).est = 'charla';
  h.pon(D.colegio, sale);
  yield h.telon();
  h.objetivo('Sal piola: camina, no corras', D.esquina, D.hastaEsquina); h.piensa('piola', 0.6); h.marcha(1);
  let visto = false; const lejos = h.llega(D.esquina, 7);
  yield () => lejos() || (!visto && h.player.speed > 4 && h.cerca([ins.x, ins.z], 26) && (visto = true));
  if (visto) { h.frena([ins.x, ins.z]); yield h.dice('salida'); h.marcha(1); yield lejos; }
  // Unas cuadras después, en la plaza.
  const banca = D.plaza, mira = rumbo(banca, D.llegaPlaza), lado = (s) => h.junto(banca, mira, 0.04, s); let jo;
  yield h.corte('Unas cuadras después', () => { ins.pres = 0; h.pon(D.llegaPlaza, rumbo(D.llegaPlaza, banca)); h.cosa('banca', banca, mira); jo = h.persona('josefina', lado(0.42), mira); jo.pose = 4; h.marcha(1); });
  h.objetivo('Anda donde la Josefina', banca); h.piensa('cerca', 1.5);
  yield h.llega(banca, 3.2);
  h.sienta(lado(-0.42), mira); h.escena(mira + Math.PI + 0.5, 3.6);
  yield h.dice('cita');
}

function* huida(h) {
  const D = h.datos, sale = rumbo(D.huida[0], D.huida[3]), aqui = rumbo(D.choque, D.colegio);
  const jo = h.persona('josefina', h.junto(D.colegio, aqui, -9, 0.6), aqui + Math.PI - 0.5), el = h.persona('juanchelo', h.junto(D.colegio, aqui, -9.4, -0.7), aqui + Math.PI + 0.4); jo.est = 'charla';
  h.personaje('viejo'); h.maneja('camioneta', D.huida[0], sale);
  yield h.telon();
  h.reloj(ESCAPE, 'Te alcanzan en'); h.sirena(0.35);
  h.objetivo('Arranca: sigue hasta la caletera', D.huida.at(-1), D.huida); h.piensa('huida', 1);
  yield h.llega(D.huida.at(-1), 15);
  h.paraReloj(); h.choca(D.choque, rumbo(D.huida.at(-20), D.huida.at(-1)) - 0.5);
  yield h.pausa(1.4);
  h.dejaAuto(); h.cosa('bolso'); h.lleva();
  yield h.dice('choque');
  h.reloj(45, 'Te alcanzan en'); h.sirena(0.6);
  h.objetivo('Corre con el bolso', D.colegio, [...D.hastaEsquina].reverse());
  yield h.llega([el.x, el.z], 9);
  h.paraReloj(); h.frena([el.x, el.z]);
  yield h.dice('cara');
  h.objetivo('Pásale el bolso al cabro', [el.x, el.z]);
  yield h.accion('Pasarle el bolso', [el.x, el.z], 3.4);
}

function* bolso(h) {
  const D = h.datos, aqui = rumbo(D.choque, D.colegio), yo = h.junto(D.colegio, aqui, -9.4, -0.7);
  const jo = h.persona('josefina', h.junto(D.colegio, aqui, -9, 0.6), aqui + Math.PI - 0.5), viejo = h.persona('viejo', h.junto(yo, aqui + Math.PI, 1.4, 0.2), aqui);
  h.personaje('juanchelo'); h.pon(yo, aqui + Math.PI); h.cosa('bolso'); h.lleva(); h.maneja('camioneta', D.choque, rumbo(D.huida.at(-20), D.huida.at(-1)) - 0.5, true);
  yield h.telon();
  h.camina(viejo, [h.junto(D.colegio, aqui, 6, -2.4), D.alColegio[1]], 3.6); // sigue corriendo hacia el otro lado
  h.sirena(0.3); h.escena(aqui + 0.7, 4);
  yield h.dice('bolso');
  h.objetivo('Tira el bolso para adentro', REJA);
  yield h.accion('Tirar el bolso por encima', REJA, 3);
  h.frena(CAE); h.tira(CAE);
  yield h.pausa(1.3);
  h.libera(); h.piensa('adentro', 0.4); h.sirena(0.5); h.reloj(ESCONDE, 'La patrulla llega en');
  h.objetivo('Entra a buscar el bolso', CAE, [D.colegio, PUERTA, PATIO, CAE], true);
  yield h.accion('Recoger el bolso', CAE, 2.6);
  h.lleva();
  h.objetivo('Escóndelo en la bodega de atrás', BODEGA, A_BODEGA, true);
  yield h.accion('Esconder el bolso', BODEGA, 3);
  h.paraReloj(); h.quitaCosa('bolso');
  yield h.dice('bodega', false);
  h.objetivo('Vuelve con la Josefina, como si nada', [jo.x, jo.z], [...A_BODEGA].reverse().slice(0, -1).concat([D.colegio]), true);
  // mientras tanto llega la patrulla
  const p = h.patrulla(D.patrulla, D.patrulla.length > 300 ? 260 : 0), vuelve = h.llega([jo.x, jo.z], 4);
  yield () => { p.avanza(h.dt, p.L - 6, h.camara); return vuelve(); };
}

function* detencion(h) {
  const D = h.datos, aqui = rumbo(D.choque, D.colegio), yo = h.junto(D.colegio, aqui, -9.4, -0.7), p = h.patrulla(D.patrulla, 0); p.pon(p.L - 6); h.balizas(p.g);
  const jo = h.persona('josefina', h.junto(D.colegio, aqui, -9, 0.6), aqui + 0.4), G = [p.g.x, p.g.z], u = Math.atan2(p.g.fx, p.g.fz), der = (a, s) => h.junto(G, u, a, s);
  const viejo = h.persona('viejo', der(1.4, 2.1), u + 1.4), c1 = h.persona('carabinero', der(0.7, 2.7), u + 0.6), c2 = h.persona('carabinera', der(2.4, 2.6), u + 2.3); viejo.fijo = c1.fijo = c2.fijo = true; viejo.pose = 5; jo.fijo = true;
  h.personaje('juanchelo'); h.pon(yo, aqui); h.maneja('camioneta', D.choque, rumbo(D.huida.at(-20), D.huida.at(-1)) - 0.5, true);
  yield h.telon();
  h.toma({ de: [...der(-3.2, 5.2), 1.7], a: [...der(-2.4, 4.8), 1.65], mira: [...der(1.4, 2.2), 1.25], seg: 9 });
  yield h.dice('detencion');
  h.toma({ de: [...h.junto(yo, aqui, 3.4, -1.6), 1.6], a: [...h.junto(yo, aqui, 2.9, -1.4), 1.6], mira: [...yo, 1.3], seg: 8 });
  h.camina(viejo, [der(0.2, 1.3)], 1.1);
  yield h.dice('final');
  viejo.pres = c1.pres = c2.pres = 0;
  // La cámara sube desde el colegio hasta que se ve la ciudad, con la cordillera atrás.
  h.sirena(0); h.titulo(3.2);
  yield h.toma({ de: [12092, 50592, 7], a: [11930, 50640, 235], mira: [12140, 50565, 6], miraA: [16500, 49500, 330], seg: 13, fov: 40 });
  yield h.pausa(1.2);
}

export const M1 = {
  id: 'm1', numero: 'Misión 1', n: 'Antes de clases', datos: 'm1.json', epoca: 0.3, gana: 'La plata quedó escondida en el colegio y nadie vio nada. O eso cree Juan Chelo.',
  partes: [
    { pasos: manana, n: 'Antes de clases', hora: 7.6, pierde: ['Se te fue la micro', 'Sin esa micro no alcanzas a llegar al colegio.'] },
    { pasos: cita, n: 'La cita', hora: 16.2 },
    { pasos: huida, n: 'La huida', hora: 17, pierde: ['Te alcanzaron', 'El viejo no llegó ni a la caletera.'] },
    { pasos: bolso, n: 'El bolso', hora: 17.1, pierde: ['Te vieron con el bolso', 'La patrulla llegó antes de que lo escondieras.'] },
    { pasos: detencion, n: 'Como si nada', hora: 17.4 },
  ],
};
