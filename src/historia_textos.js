// Todo lo que se dice en la historia, por misión y escena: [quién, texto, cómo]. cómo: 1 es un mensaje de teléfono, 2 lo piensa.
// El nombre de una línea es misión/escena/número (m1/casa/0): con ese nombre se le pondrá la voz (ver `voz` en historia.js).
// Al corregir un texto, dejarlo en su lugar; las líneas nuevas van al final de su escena.
const YO = 'Juan Chelo', JO = 'Josefina', V = 'El viejo';

export const TEXTOS = {
  m1: {
    casa: [
      ['El Rulo', 'Hermano, hoy no voy a poder. Perdona.', 1],
      [YO, 'No te creo. Justo hoy, si en la tarde me junto con la Josefina.'],
      [JO, '¿Sigue en pie lo de la tarde?', 1],
      [YO, 'Obvio. Tengo todo listo.'],
      ['Fernanda, desde la pieza', 'Juan Chelo, ¿ya te vas al colegio?'],
      [YO, '¡Sí, mamá! Acuérdate de tomarte los remedios.'],
      [YO, 'Me queda el Flaco. En la bici voy y vuelvo antes de que pase la micro.'],
    ],
    ida: [
      [YO, 'Juan Chelo, segundo medio, de la José María Caro. Así me presento yo, con la población incluida.', 2],
      [YO, 'Vivo con mi mamá, los dos solos. Está enferma y dice que no es nada. Siempre dice que no es nada.', 2],
      [YO, 'Yo no soy malo. Tampoco soy santo. Soy de los que la ven, no más.', 2],
      [YO, 'Si a alguien se le cae el teléfono, lo recojo. Que lo devuelva es otra conversación.', 2],
      [YO, 'Y no me vengan con caras. Aquí el que no la ve, se queda mirando.', 2],
    ],
    flaco: [
      ['El Flaco', '¿Y tú? ¿De parte de quién vienes?'],
      [YO, 'Del Rulo. Lo de siempre, y apúrate, que se me va la micro.'],
      ['El Flaco', 'A esta hora andan todos apurados. Toma, y guarda eso.'],
      [YO, 'Vale. Me fui.'],
    ],
    vuelta: [
      [YO, 'A la Josefina la conozco desde primero básico. Me prestó un lápiz y nunca se lo devolví.', 2],
      [YO, 'Diez años sentados cerca. Y hoy me pongo nervioso. Qué plancha.', 2],
      [YO, 'De mi papá en la casa se habla poco. Dicen que soy igual a él. Igual, igual.', 2],
      [YO, 'Un día voy a tener plata. No para ser rico. Bueno, sí, para ser rico.', 2],
    ],
    paradero: [[YO, 'Alcancé. Ahí viene.']],
    micro: [
      [JO, '¿Dónde vienes? Ya tocaron el primer timbre.', 1],
      [YO, 'En la micro. Llego al tiro.'],
      [YO, 'Si me pillan con esto en la mochila, mi mamá me mata.', 2],
      [YO, 'Todos los días lo mismo: la población, la carretera, el colegio. Y la cordillera allá atrás, mirando.', 2],
      [YO, 'Los que viven allá arriba no toman esta micro.', 2],
    ],
    llega: [
      [JO, 'Pensé que no llegabas.'],
      [YO, 'Yo siempre llego.'],
      [JO, '¿Y? ¿Lo trajiste?'],
      [YO, 'En la tarde te cuento. Vamos, que cierran la puerta.'],
    ],
    salida: [
      ['Inspector', 'Juan Chelo. ¿Y ese apuro?'],
      [YO, 'Ninguno, profe. Mi mamá, que me está esperando.'],
      ['Inspector', 'Mándale saludos. Y mañana, a la hora.'],
    ],
    piola: [
      [YO, 'Piola. Caminando, como si nada.', 2],
      [YO, 'La Josefina salió antes. Me espera en la plaza.', 2],
    ],
    cerca: [[YO, 'Ahí está. Ya, tranquilo. Eres fly. Eres fly.', 2]],
    cita: [
      [JO, 'Te demoraste.'],
      [YO, 'Me paró el inspector. Le tuve que dar una entrevista.'],
      [JO, 'Tonto. Siéntate.'],
      [YO, '¿Te acuerdas de primero básico? Me prestaste un lápiz.'],
      [JO, 'Todavía me lo debes.'],
      [YO, 'Te lo voy a pagar con intereses.'],
      [JO, '¿Y tú qué quieres hacer, cuando salgamos?'],
      [YO, 'Plata.'],
      [JO, 'Eso no es hacer algo.'],
      [YO, 'Eso dice la gente que tiene.'],
      [JO, 'En mi casa hay, y créeme que no arregla nada.'],
      [YO, 'Bueno. Entonces te invito yo.'],
      [JO, 'Acompáñame al colegio, mejor. Se me quedó el cuaderno.'],
    ],
    huida: [
      [V, 'No, no, no. Así no era. ¡Así no era!', 2],
      [V, 'Entrar, sacar el bolso, salir. Nadie tenía que gritar.', 2],
      [V, 'Toda la vida arrancando. Uno cree que se acostumbra.', 2],
      [V, 'Antes sabía de quién arrancaba. Y sabía por qué.', 2],
      [V, 'Aguanta, vieja. Aguanta un poco más, camioneta.', 2],
    ],
    choque: [[V, 'La camioneta no da más. A pie. El bolso, el bolso.']],
    cara: [
      [V, 'Ese cabro…', 2],
      [V, 'Esa cara yo la conozco.', 2],
    ],
    bolso: [
      [JO, '¿Quién era ese?'],
      [YO, 'No sé. No me dijo nada.'],
      [JO, 'Juan Chelo. ¿Qué hay en el bolso?'],
      [YO, 'Plata. Es pura plata, Josefina.'],
      [JO, 'Vienen los pacos. Bótalo. ¡Bótalo!'],
      [YO, 'Botarlo no. Para adentro.'],
    ],
    adentro: [
      [JO, 'Yo me quedo aquí y los entretengo. Escóndelo bien.'],
      [YO, 'La bodega de atrás. Ahí no entra nadie desde el año pasado.', 2],
    ],
    bodega: [[YO, 'Atrás de las colchonetas. Listo. Aquí no ha pasado nada.', 2]],
    detencion: [
      ['Carabinero', '¡Quieto ahí! ¡Las manos donde las vea!'],
      ['Carabinera', '¿Dónde está el bolso, caballero?'],
      [V, '…'],
      ['Carabinera', 'Y ustedes, ¿vieron algo?'],
      [JO, 'Nada. Venía a buscar un cuaderno.'],
      [YO, 'Yo tampoco. ¿Qué bolso?'],
    ],
    final: [
      [V, 'Igual a él.', 2],
      [JO, '¿Y ahora qué hacemos?'],
      [YO, 'Ahora, nada. Nos hacemos los locos.'],
    ],
  },
};
