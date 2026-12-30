// Misión 4: Juan Chelo se vuelve loco. Mismo formato que historia_m1.js. El disparo no se ve: se va a negro y se le quita el control.
const rumbo = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const TIENDAS = [
  { id: 'ropa', n: 'La Percha', d: 'Polerón, jeans, jockey', dice: 'Me lo llevo puesto. La ropa vieja, bótela.' },
  { id: 'zapatillas', n: 'Suela', d: 'Zapatillas de edición limitada', dice: '¿Las blancas o las rojas? Las dos.' },
  { id: 'fono', n: 'Señal', d: 'El teléfono nuevo, el más caro', dice: 'No, en cuotas no. Al contado.' },
  { id: 'audifonos', n: 'Bajo Cero', d: 'Audífonos', dice: 'Con estos no se escucha nada. Ni a uno mismo.' },
  { id: 'reloj', n: 'Minutero', d: 'Un reloj que brilla', dice: 'Ni siquiera sé leer la hora con punteros.' },
  { id: 'collar', n: 'Aurora', d: 'Un collar, para la Josefina', dice: 'Me va a preguntar de dónde salió. Ya se me va a ocurrir algo.' },
  { id: 'mama', n: 'Buen Descanso', d: 'Un chal, para la mamá', dice: 'Para que no pase frío. Ella no pregunta. O pregunta poco.' },
];

function* uber(h) {
  const D = h.datos, y = rumbo(D.casa, D.uber[1]);
  h.personaje('juanchelo_calle'); h.pon(D.casa, y); h.escena(y + 2.5, 3.8);
  yield h.telon();
  yield h.dice('sabado');
  h.objetivo('Pide un Uber', D.casa);
  yield h.accion('Pedir el Uber', D.casa, 12);
  let m; yield h.corte('Cuatro minutos después', () => { m = h.micro(D.uber, 'sedan'); h.pon(D.casa, y); });
  h.objetivo('Súbete al auto', [m.g.x, m.g.z]);
  yield h.accion('Subirse', [m.g.x, m.g.z], 7);
  h.sube(m, m.L - 5); h.objetivo('Vas al Costanera Center', D.mall, D.uber); h.piensa('viaje', 3);
  yield () => h.fueViaje;
}

function* mall(h) {
  const D = h.datos, y = rumbo(D.bajaMall, D.mall);
  h.personaje('juanchelo_calle'); h.pon(D.bajaMall, y);
  yield h.telon();
  h.objetivo('Entra al mall', D.mall); h.piensa('llegada', 0.6);
  yield h.accion('Entrar', D.mall, 4);
  yield h.corte('Costanera Center', () => { h.player.vx = h.player.vz = 0; });
  yield h.tienda('Costanera Center', TIENDAS, ['ropa', 'fono', 'zapatillas'], 'Listo, vámonos');
  yield h.corte('Harto rato después', () => { h.env.setHour(20.2); h.personaje('juanchelo_nuevo'); h.lleva('bolsas'); h.pon(D.mall, y + Math.PI); h.escena(y + 0.5, 3.8); });
  yield h.dice(h.compras.has('collar') ? 'cargado' : 'cargado2');
}

function* micro(h) {
  const D = h.datos, y = rumbo(D.mall, D.paradero);
  h.personaje('juanchelo_nuevo'); h.lleva('bolsas'); h.pon(D.mall, y);
  yield h.telon();
  h.objetivo('Anda al paradero', D.paradero); h.piensa('paradero', 0.5);
  yield h.llega(D.paradero, 3.5);
  const m = h.micro(D.vuelta, null, 'H05|Jose Maria Caro'); h.objetivo('Espera la micro', D.paradero);
  yield () => m.avanza(h.dt, D.parada - 2, h.camara);
  yield h.accion('Subirse a la micro', D.paradero, 16);
  h.sube(m, m.L - 5); h.objetivo('Vuelves a la población', D.baja, D.vuelta); h.piensa('micro', 3);
  yield () => h.fueViaje;
}

function* polito(h) {
  const D = h.datos, R = D.alaCasa, y = rumbo(R[0], R[1]), q = R[12], a = rumbo(q, R[11]), po = h.persona('polito', h.junto(q, a, -2, 0.8), a);
  h.personaje('juanchelo_nuevo'); h.lleva('bolsas'); h.pon(R[0], y);
  yield h.telon();
  h.marcha(1); h.objetivo('Camina a la casa', D.casa, R, true); h.piensa('noche', 0.8);
  yield h.topa(po, 8, D.casa);
  h.frena([po.x, po.z]); h.camina(po, [h.junto([h.player.x, h.player.z], rumbo([h.player.x, h.player.z], [po.x, po.z]), 1.1, 0)], 1.8);
  yield h.dice('encuentro');
  const el = [po.x, po.z]; h.frena(el); po.cara = rumbo(el, [h.player.x, h.player.z]);
  for (const s of [0.5, 0.35, 0.6]) { h.sacude(s); h.objetivoFuera(); po.v = 0; yield h.pausa(0.75); }
  yield h.dice('golpes');
  // Desde aquí el jugador ya no decide nada.
  const yo = [h.player.x, h.player.z], b = rumbo(yo, [po.x, po.z]);
  h.toma({ de: [...h.junto(yo, b, 1.5, 1.5), 1.75], a: [...h.junto(yo, b, 0.95, 0.75), 1.62], mira: [...yo, 1.5], seg: 7, fov: 38 });
  yield h.dice('cuchillo');
  yield h.negro(4.6, () => { h.audio.play('disparo'); po.pres = 0; h.quitaCosa('bolsas'); });
}

function* arranca(h) {
  const D = h.datos, R = [...D.alaCasa.slice(0, 9)].reverse(), y = rumbo(R[0], R[1]);
  h.personaje('juanchelo_nuevo'); h.pon(R[0], y);
  yield h.telon();
  h.objetivo('Arranca', R.at(-1), R, true); h.piensa('arranca', 0.2);
  yield h.llega(R.at(-1), 5);
  const p = [h.player.x, h.player.z], u = h.player.heading;
  h.toma({ de: [...h.junto(p, u, -4, 1.5), 2.2], a: [...h.junto(p, u, -30, 6), 46], mira: [...p, 1.2], miraA: [...h.junto(p, u, 260, 0), 30], seg: 11, fov: 48 });
  yield h.dice('final');
  yield h.pausa(4);
}

export const M4 = {
  id: 'm4', numero: 'Misión 4', n: 'Se vuelve loco', datos: ['m1', 'm3', 'm4'], epoca: 0.3, fin: 'Juan Chelo arrancó', gana: 'No miró para atrás. Esta historia continuará.',
  partes: [
    { pasos: uber, n: 'El sábado', hora: 11.2 },
    { pasos: mall, n: 'Al contado', hora: 12.4 },
    { pasos: micro, n: 'La vuelta', hora: 20.4 },
    { pasos: polito, n: 'Llegando a la casa', hora: 21.8 },
    { pasos: arranca, n: 'Arrancar', hora: 21.9 },
  ],
};
