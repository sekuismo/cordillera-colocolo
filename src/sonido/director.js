// Qué suena según dónde y cuándo se está. No sabe del juego: recibe una `escena` (pesos por ambiente y puntos del mundo)
// que llena mundo.js en el juego, o las pruebas a mano. Cuánto suena cada cosa, cada cuánto y a qué hora es SUPUESTO.
import { azar } from './sintesis.js';

export const AMBIENTES = ['avenida', 'pasaje', 'feria', 'parque', 'rio', 'metro', 'autopista', 'obra', 'colegio', 'cerro', 'cordillera'];
export const AUTOS = 4;

export function escenaVacia() {
  const e = {
    x: 0, y: 0, z: 0, hora: 12, dia: 2, bruma: 0, lluvia: 0, encierro: 0, ciudad: 0,
    peso: {}, punto: {}, autos: Array.from({ length: AUTOS }, () => ({ id: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, micro: false, en: false })),
    iglesia: { en: false, x: 0, y: 0, z: 0 }, pileta: { en: false, x: 0, y: 0, z: 0 }, barrera: { en: false, x: 0, y: 0, z: 0 }, tren: { en: false, x: 0, y: 0, z: 0 },
    aire: { en: false, x: 0, y: 0, z: 0 }, calle: { en: false, x: 0, y: 0, z: 0, tx: 1, tz: 0 }, via: { en: false, x: 0, y: 0, z: 0, tx: 1, tz: 0 }, perros: [], sucesos: [],
  };
  for (const a of AMBIENTES) { e.peso[a] = 0; e.punto[a] = { x: 0, y: 0, z: 0 }; }
  return e;
}

// Fondo en bucle de cada ambiente: [sonido, volumen, ¿tiene dirección?]
const FONDOS = {
  avenida: [['motores', 0.34, 1]], autopista: [['autopista', 0.3, 1]], feria: [['murmullo', 0.3, 1]], colegio: [['recreo', 0.3, 1]], obra: [['camion', 0.2, 1]],
  rio: [['rio', 0.34, 1]], parque: [['hojas', 0.12, 0]], cerro: [['ventolera', 0.17, 0]], cordillera: [['ventolera', 0.24, 0]], pasaje: [['ciudad', 0.1, 0]],
};
const dia = (h) => h >= 7 && h < 20.5;
// Sucesos: [ambiente, sonidos, cada cuántos segundos (min, max), volumen, distancia (min, max), altura, cuándo]
const SUCESOS = [
  ['avenida', ['bocina'], 9, 30, 0.32, 30, 90, 1],
  ['pasaje', ['perro1', 'perro2', 'perro3'], 5, 16, 0.5, 15, 70, 0.6, null, 'responde'],
  ['pasaje', ['paloma'], 8, 24, 0.22, 5, 18, 3, dia],
  ['pasaje', ['tordo'], 7, 22, 0.26, 8, 30, 4, dia],
  ['pasaje', ['chincol'], 6, 18, 0.24, 8, 30, 3, dia],
  ['feria', ['cajon1', 'cajon2', 'cajon3'], 0.8, 3.2, 0.34, 4, 30, 0.8],
  ['parque', ['chincol', 'tordo'], 3, 9, 0.26, 8, 35, 3, dia],
  ['parque', ['paloma'], 6, 15, 0.26, 4, 16, 0.3, dia],
  ['parque', ['aleteo'], 18, 50, 0.3, 4, 15, 1, dia],
  ['obra', ['martillo'], 2.5, 7, 0.55, 0, 12, 4, (h) => h >= 8 && h < 18],
  ['obra', ['sierra'], 8, 20, 0.34, 0, 12, 2, (h) => h >= 8 && h < 18],
  ['obra', ['reversa'], 14, 40, 0.26, 0, 20, 1, (h) => h >= 8 && h < 18],
  ['cerro', ['queltehue'], 9, 28, 0.34, 25, 110, 1],
  ['cerro', ['tiuque'], 14, 40, 0.34, 25, 90, 12, dia],
  ['cerro', ['chincol'], 8, 20, 0.2, 10, 40, 1, dia],
  ['cordillera', ['condor'], 16, 45, 0.4, 8, 30, 25, dia],
  ['cordillera', ['tiuque'], 35, 90, 0.2, 40, 120, 20, dia],
];
const corteA = (d, bruma) => Math.max(500, 15000 * Math.exp(-d / 110) / (1 + 1.5 * bruma));
const caida = (d, ref) => ref / (ref + Math.max(0, d - ref * 0.3));

export class Director {
  constructor(motor) {
    this.M = motor; this.fondos = new Map(); this.autos = new Array(AUTOS).fill(null); this.fijas = new Map();
    this.prox = SUCESOS.map(() => -1); this.moviles = []; this.celda = NaN; this.r = azar(1);
    this.esp = { sirena: -1, alarma: -1, gas: -1, afilador: -1, parlante: -1, metro: -1 };
    this.campanadas = 0; this.proxCampana = 0; this.proxTanda = -1; this.horaAnt = null; this.recreoAnt = false;
    this._o = { t: 0, vol: 0, tono: 1, bucle: false, prio: 0, pos: true, x: 0, y: 0, z: 0, corte: 16000 };
  }
  // Pone un sonido en el punto (x, y, z) del mundo; con ref, el volumen cae con la distancia.
  _en(E, t, nombre, x, y, z, vol, ref, prio = 1, tono = 1, bucle = false) {
    const o = this._o, d = Math.hypot(x - E.x, y - E.y, z - E.z);
    o.t = t; o.vol = vol * (ref ? caida(d, ref) : 1); o.tono = tono; o.bucle = bucle; o.prio = prio; o.pos = true; o.x = x - E.x; o.y = y - E.y; o.z = z - E.z; o.corte = corteA(d, E.bruma);
    return this.M.pon(nombre, o);
  }
  // Una fuente en bucle que sigue a un punto de la escena (`en` dice si existe).
  _fija(E, t, clave, nombre, P, vol, ref, alcance, prio, activa = true) {
    let f = this.fijas.get(clave);
    const d = P.en ? Math.hypot(P.x - E.x, P.y - E.y, P.z - E.z) : Infinity, si = activa && d < alcance;
    if (f && f.voz.id !== f.id) { this.fijas.delete(clave); f = null; } // le quitaron la voz
    if (si && !f) { const voz = this._en(E, t, nombre, P.x, P.y, P.z, vol, ref, prio, 1, true); if (voz) this.fijas.set(clave, { voz, id: voz.id }); }
    else if (!si && f) { this.M.suelta(f.voz, t, 0.8); this.fijas.delete(clave); }
    else if (si) this.M.mueve(f.voz, t, vol * caida(d, ref) * Math.min(1, (alcance - d) / (alcance * 0.25)), corteA(d, E.bruma), P.x - E.x, P.y - E.y, P.z - E.z);
  }
  // Fuente que se mueve sola (sirena, camión del gas, afilador, tren): dura `dur` s.
  _movil(E, t, nombre, x, y, z, vx, vz, dur, vol, ref, cada = 0) {
    this.moviles.push({ nombre, x, y, z, vx, vz, t0: t, fin: t + dur, vol, ref, cada, prox: t, voz: null, id: 0 });
  }

  paso(t, dt, E) {
    const M = this.M;
    // la semilla depende del lugar (cuadros de 200 m) y de la hora: lo mismo da lo mismo
    const celda = (Math.floor(E.x / 200) * 4096 + Math.floor(E.z / 200)) * 32 + Math.floor(E.hora);
    if (celda !== this.celda) { this.celda = celda; this.r = azar(Math.imul(celda | 0, 2654435761)); }
    const r = this.r, noche = E.hora < 7 || E.hora >= 21;

    M.sorda.frequency.setTargetAtTime(18000 / (1 + 4 * E.bruma), t, 1);
    M.eco.gain.setTargetAtTime(E.encierro, t, 0.5);

    // fondos
    for (const amb of AMBIENTES) {
      const l = FONDOS[amb]; if (!l) continue;
      const w = E.peso[amb], P = E.punto[amb];
      for (const [nombre, vol, dir] of l) {
        const k = amb + nombre; let f = this.fondos.get(k);
        if (f && f.voz.id !== f.id) { this.fondos.delete(k); f = null; }
        const v = vol * w * (noche && amb === 'avenida' ? 0.6 : 1);
        if (!f && w > 0.04) {
          const voz = dir ? this._en(E, t, nombre, P.x, P.y, P.z, v, 0, 3, 1, true) : M.pon(nombre, { t, vol: v, bucle: true, prio: 3 });
          if (voz) this.fondos.set(k, { voz, id: voz.id });
        } else if (f && w < 0.02) { M.suelta(f.voz, t, 1.5); this.fondos.delete(k); }
        else if (f) M.mueve(f.voz, t, v, 14000 / (1 + 2 * E.bruma), P.x - E.x, P.y - E.y, P.z - E.z);
      }
    }

    // sucesos
    for (let i = 0; i < SUCESOS.length; i++) {
      const [amb, lista, a, b, vol, d0, d1, alto, cuando, extra] = SUCESOS[i], w = E.peso[amb];
      if (w < 0.15 || (cuando && !cuando(E.hora))) { this.prox[i] = -1; continue; }
      if (this.prox[i] < 0) this.prox[i] = t + a * r() * 0.8 + 0.2;
      if (t < this.prox[i]) continue;
      this.prox[i] = t + a + r() * (b - a);
      const P = E.punto[amb];
      const ang = r() * 6.283, d = d0 + r() * (d1 - d0), x = (amb === 'obra' || amb === 'feria' ? P.x : E.x) + Math.cos(ang) * d, z = (amb === 'obra' || amb === 'feria' ? P.z : E.z) + Math.sin(ang) * d;
      const nombre = lista[(r() * lista.length) | 0];
      this._en(E, t, nombre, x, E.y + alto, z, vol * w * (0.7 + 0.3 * r()), 20, 1, 0.93 + r() * 0.14);
      if (extra === 'responde' && r() < 0.7) { // otro perro contesta desde otro lado
        const a2 = ang + 2 + r() * 2, d2 = d0 + r() * (d1 - d0) + 20;
        this._en(E, t + 0.8 + r() * 1.2, lista[(r() * lista.length) | 0], E.x + Math.cos(a2) * d2, E.y + 0.6, E.z + Math.sin(a2) * d2, vol * w * 0.7, 20, 1, 0.9 + r() * 0.2);
      }
    }

    this._autos(t, E);
    this._fija(E, t, 'pileta', 'pileta', E.pileta, 0.34, 8, 60, 2);
    this._fija(E, t, 'aire', 'aire', E.aire, 0.12, 3, 16, 1);
    this._fija(E, t, 'barrera', 'barrera', E.barrera, 0.5, 20, 260, 6);
    this._fija(E, t, 'tren', 'tren', E.tren, 0.55, 25, 400, 5);

    // campanas: tantas como marca el reloj. La hora del juego no avanza sola: suenan al llegar cerca de una iglesia, al
    // cambiar la hora y después cada 4 a 6 minutos (SUPUESTO)
    const h = Math.floor(E.hora), cambio = this.horaAnt !== null && h !== this.horaAnt;
    this.horaAnt = h;
    if (!E.iglesia.en) this.proxTanda = -1;
    else {
      if (this.proxTanda < 0) this.proxTanda = t + 4 + r() * 8;
      if ((cambio || t >= this.proxTanda) && !this.campanadas && h >= 8 && h <= 21) { this.campanadas = h % 12 || 12; this.proxCampana = t + 0.1; this.proxTanda = t + 240 + r() * 120; }
    }
    if (this.campanadas && t >= this.proxCampana && E.iglesia.en) {
      this._en(E, t, 'campana', E.iglesia.x, E.iglesia.y, E.iglesia.z, 0.55, 60, 5);
      this.campanadas--; this.proxCampana = t + 2.1;
    }
    // recreo: el timbre al empezar
    const recreo = E.peso.colegio > 0.3;
    if (recreo && !this.recreoAnt) { const P = E.punto.colegio; this._en(E, t, 'timbre', P.x, P.y + 3, P.z, 0.3, 30, 4); }
    this.recreoAnt = recreo;

    // sucesos del mundo (la micro que para, las palomas que se espantan)
    for (let s; (s = E.sucesos.pop());) this._en(E, t, s.nombre, s.x, s.y, s.z, s.vol, s.ref, 4);
    // perros que se ven en la vereda
    if (E.perros.length && r() < dt / 9) { const p = E.perros[(r() * E.perros.length) | 0]; this._en(E, t, ['perro1', 'perro2', 'perro3'][(r() * 3) | 0], p.x, p.y + 0.5, p.z, 0.45, 12, 2); }

    this._especiales(t, E, r);
    this._muevelos(t, E);
  }

  _autos(t, E) {
    for (let i = 0; i < AUTOS; i++) {
      const a = E.autos[i]; let s = this.autos[i];
      if (s && (s.voz.id !== s.id || !a.en || s.auto !== a.id)) { if (s.voz.id === s.id) this.M.suelta(s.voz, t, 0.5); this.autos[i] = s = null; }
      if (!a.en) continue;
      const dx = a.x - E.x, dy = a.y - E.y, dz = a.z - E.z, d = Math.hypot(dx, dy, dz) || 1, v = Math.hypot(a.vx, a.vz);
      // Doppler: la velocidad con que se aleja cambia el tono
      const tono = (343 / (343 + (dx * a.vx + dz * a.vz) / d)) * (0.75 + Math.min(0.6, v / 24));
      const vol = (a.micro ? 0.5 : 0.32) * caida(d, 7) * (0.35 + Math.min(1, v / 9)) * Math.min(1, Math.max(0, (75 - d) / 20));
      if (!s) { const voz = this._en(E, t, a.micro ? 'micro' : 'auto', a.x, a.y, a.z, vol, 0, 2, tono, true); if (voz) this.autos[i] = { voz, id: voz.id, auto: a.id }; }
      else this.M.mueve(s.voz, t, vol, corteA(d, E.bruma), dx, dy, dz, tono);
    }
  }

  _especiales(t, E, r) {
    const S = this.esp, turno = (k, a, b, si) => {
      if (!si) { S[k] = -1; return false; }
      if (S[k] < 0) S[k] = t + a * (0.15 + r() * 0.85);
      if (t < S[k]) return false;
      S[k] = t + a + r() * (b - a); return true;
    };
    const urbano = E.ciudad > 0.3, de = dia(E.hora), calle = E.calle, barrio = E.peso.pasaje > 0.5 && calle.en;
    if (turno('sirena', 90, 260, urbano)) { // lejos, cruzando
      const a = r() * 6.283, d = 220 + r() * 200, v = 16 + r() * 8;
      this._movil(E, t, 'sirena', E.x + Math.cos(a) * d, E.y + 2, E.z + Math.sin(a) * d, -Math.sin(a) * v, Math.cos(a) * v, 14 + r() * 8, 0.4, 90);
    }
    if (turno('alarma', 150, 500, urbano && calle.en)) this._en(E, t, 'alarma', calle.x + (r() - 0.5) * 80, calle.y + 1, calle.z + (r() - 0.5) * 80, 0.35, 15, 2);
    if (turno('gas', 70, 200, barrio && E.hora >= 9 && E.hora < 19)) { // el camión avanza despacio por la calle, golpeando
      const s = r() < 0.5 ? -1 : 1, x = calle.x - calle.tx * s * 45, z = calle.z - calle.tz * s * 45;
      this._movil(E, t, 'camion', x, calle.y + 1, z, calle.tx * s * 3, calle.tz * s * 3, 30, 0.3, 10);
      this._movil(E, t, 'gas', x, calle.y + 1.5, z, calle.tx * s * 3, calle.tz * s * 3, 30, 0.55, 18, 4.2);
    }
    if (turno('afilador', 110, 300, barrio && E.hora >= 10 && E.hora < 19)) {
      const s = r() < 0.5 ? -1 : 1;
      this._movil(E, t, 'afilador', calle.x - calle.tx * s * 35, calle.y + 1.2, calle.z - calle.tz * s * 35, calle.tx * s * 1.1, calle.tz * s * 1.1, 34, 0.42, 18, 8);
    }
    if (turno('parlante', 40, 120, barrio && (E.hora >= 12 || E.hora < 1))) {
      const a = r() * 6.283, d = 30 + r() * 50;
      this._movil(E, t, 'parlante', E.x + Math.cos(a) * d, E.y + 2, E.z + Math.sin(a) * d, 0, 0, 14 + r() * 14, 0.3, 20, 4.8);
    }
    const via = E.via; // el Metro por el viaducto, de un lado al otro (el juego no dibuja el tren)
    if (turno('metro', 45, 110, E.peso.metro > 0.2 && via.en && (E.hora >= 6 && E.hora < 23))) {
      const s = r() < 0.5 ? -1 : 1, v = 15;
      this._movil(E, t, 'tren', via.x - via.tx * s * 180, via.y, via.z - via.tz * s * 180, via.tx * s * v, via.tz * s * v, 360 / v, 0.6, 22);
    }
  }

  _muevelos(t, E) {
    const L = this.moviles;
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i];
      if (t >= m.fin || Math.hypot(m.x + m.vx * (t - m.t0) - E.x, m.z + m.vz * (t - m.t0) - E.z) > 700) {
        if (m.voz && !m.cada && m.voz.id === m.id) this.M.suelta(m.voz, t, 1);
        L[i] = L[L.length - 1]; L.pop(); continue;
      }
      const x = m.x + m.vx * (t - m.t0), z = m.z + m.vz * (t - m.t0), dx = x - E.x, dz = z - E.z, dy = m.y - E.y, d = Math.hypot(dx, dy, dz) || 1;
      const tono = 343 / (343 + (dx * m.vx + dz * m.vz) / d), orilla = Math.min(1, (t - m.t0 + 0.1) / 2, (m.fin - t) / 2);
      const vol = m.vol * caida(d, m.ref) * (m.cada ? 1 : orilla);
      const viva = m.voz && m.voz.id === m.id && m.voz.fin > t;
      if (m.cada) { // golpes o melodías que se repiten cada tanto
        if (t >= m.prox) { m.prox = t + m.cada; m.voz = this._en(E, t, m.nombre, x, m.y, z, m.vol, m.ref, 4, tono); m.id = m.voz?.id; }
        else if (viva) this.M.mueve(m.voz, t, vol, corteA(d, E.bruma), dx, dy, dz, tono);
      } else if (!viva) { m.voz = this._en(E, t, m.nombre, x, m.y, z, vol, 0, 4, tono, true); m.id = m.voz?.id; }
      else this.M.mueve(m.voz, t, vol, corteA(d, E.bruma), dx, dy, dz, tono);
    }
  }
}
