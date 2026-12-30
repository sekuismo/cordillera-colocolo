// Misión 1. Cada `yield` espera a que se cumpla algo: que se lea un diálogo, que se llegue a un lugar, que se apriete la acción.
// Los lugares y recorridos salen de data/historia/m1.json (tools/historia/rutas.mjs).
const YO = 'Juan Chelo', rumbo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

export const M1 = { id: 'm1', numero: 'Misión 1', n: 'Antes de clases', datos: 'm1.json', hora: 7.6, epoca: 0.3, pierde: ['Se te fue la micro', 'Sin esa micro no alcanzas a llegar al colegio.'], gana: 'Llegaste justo a la hora.' };
const PLAZO = 360; // segundos desde que toma la bici hasta que pasa la micro

export function* pasos(h) {
  const D = h.datos, vuelta = [...D.ida].reverse(), sale = rumbo(D.casa, D.ida[2]);
  const flaco = h.persona('flaco', D.tranza, rumbo(D.tranza, D.ida.at(-2))); flaco.pose = 5;
  const puerta = rumbo(D.colegio, [12115.25, 50569.45]), jo = h.persona('josefina', h.junto(D.colegio, puerta, 1.3, 1.1), puerta + Math.PI);
  h.persona('alumno1', h.junto(D.colegio, puerta, 4.6, -2.3), puerta + 1.2).est = 'charla'; h.persona('alumna2', h.junto(D.colegio, puerta, 5.4, -1.7), puerta - 1.9).est = 'charla';
  h.pon(D.casa, sale); const b = h.junto(D.casa, sale, 1.6, 1.4); h.dejaBici(b, sale);
  yield h.telon();

  if (!h.repite) {
    h.escena(sale + 2.5, 3.6);
    yield h.dice([
      ['El Rulo', 'Hermano, hoy no voy a poder. Perdona.', 1],
      [YO, 'No te creo. Justo hoy, si en la tarde me junto con la Josefina.'],
      ['Josefina', '¿Sigue en pie lo de la tarde?', 1],
      [YO, 'Obvio. Tengo todo listo.'],
      ['Fernanda, desde la pieza', 'Juan Chelo, ¿ya te vas al colegio?'],
      [YO, '¡Sí, mamá! Acuérdate de tomarte los remedios.'],
      [YO, 'Me queda el Flaco. En la bici voy y vuelvo antes de que pase la micro.'],
    ]);
  }
  h.objetivo('Toma la bici', b);
  yield h.accion('Subirse a la bici', b, 3.2);
  h.monta(true); h.reloj(PLAZO, 'La micro pasa en');
  h.objetivo('Anda donde el Flaco', D.tranza, D.ida);
  yield h.llega(D.tranza, 7);
  h.frena(D.tranza);
  yield h.dice([
    ['El Flaco', '¿Y tú? ¿De parte de quién vienes?'],
    [YO, 'Del Rulo. Lo de siempre, y apúrate, que se me va la micro.'],
    ['El Flaco', 'A esta hora andan todos apurados. Toma, y guarda eso.'],
    [YO, 'Vale. Me fui.'],
  ]);
  h.objetivo('Vuelve a la casa a dejar la bici', D.casa, vuelta);
  yield h.accion('Dejar la bici', D.casa, 9);
  h.monta(false);
  h.objetivo('Corre al paradero', D.sube, D.alParadero);
  yield h.llega(D.sube, 6);
  h.paraReloj();

  // La micro llega al paradero, se sube y viaja.
  const m = h.micro(D.micro);
  h.objetivo('Espera la micro', D.sube);
  yield h.dice([[YO, 'Alcancé. Ahí viene.']], false);
  yield () => m.avanza(h.dt, D.parada - 2, h.camara);
  yield h.accion('Subirse a la micro', D.sube, 16);
  h.sube(m, m.L - 5);
  h.objetivo('Vas en la micro', D.colegio, D.micro);
  h.charla([
    ['Josefina', '¿Dónde vienes? Ya tocaron el primer timbre.', 1],
    [YO, 'En la micro. Llego al tiro.'],
    [YO, 'Si me pillan con esto en la mochila, mi mamá me mata.'],
  ], 6);
  yield () => h.fueViaje;
  h.baja(D.baja, rumbo(D.baja, D.alColegio[1]));
  h.objetivo('Entra al colegio', D.colegio, D.alColegio);
  yield h.llega(D.colegio, 4.5);
  h.frena([jo.x, jo.z]);
  yield h.dice([
    ['Josefina', 'Pensé que no llegabas.'],
    [YO, 'Yo siempre llego.'],
    ['Josefina', '¿Y? ¿Lo trajiste?'],
    [YO, 'En la tarde te cuento. Vamos, que cierran la puerta.'],
  ]);
}
