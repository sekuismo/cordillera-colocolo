// El sonido del lugar (se carga al empezar a jugar; ?sonido=0 no lo carga). Junta: los sonidos generados (worker.js), las
// voces (motor.js), qué suena (director.js), lo que se lee del juego (mundo.js) y las pisadas al ritmo de la animación.
// Sale por el canal de ambiente de audio.js: respeta el volumen de efectos y "Silenciar", y se detiene con la pausa.
import { Motor } from './motor.js';
import { Director } from './director.js';
import { Mundo } from './mundo.js';

// peso de cada animal: [volumen, tono, garras]
const PESO = { colocolo: [0.22, 1.25], puma: [0.55, 0.72], condor: [0.34, 0.95] };

export class Ambiente {
  constructor(J) {
    this.J = J; this.mundo = new Mundo(J); this.motor = null; this.director = null; this.worker = null; this.cola = [];
    this.tic = 0; this.apoyo = [false, false, false, false]; this.ultPaso = 0; this.nPaso = 0; this.enSuelo = true; this.ultMata = 0;
    this.stats = { ms: [], pasos: 0, suelo: '' }; this.mira = null;
    this._o = { t: 0, vol: 0, tono: 1, prio: 0 };
  }
  // Se arma en tres cuadros o más: el motor, las voces de a cuatro y el worker.
  _arma() {
    const a = this.J.audio;
    if (!this.motor) { this.motor = new Motor(a.ctx, a.ambVol); return false; }
    if (!this.motor.prepara(4)) return false;
    this.director = new Director(this.motor);
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => this.cola.push(data);
    this.worker.onerror = (e) => console.warn('[sonido]', e.message);
    return true;
  }
  // Suelo bajo las patas.
  suelo() {
    const J = this.J, p = J.player, M = this.mundo;
    // el juego toma por agua todo suelo muy llano: en la ciudad no suena a chapoteo
    if (p.swimming && M.E.ciudad < 0.3 && !(J.veredas && J.veredas.cota(p.x, p.z) > -Infinity)) return 'agua';
    if (p.y > J.env.snowLine + 120) return 'nieve';
    if (p.roofAt) { const r = p.roofAt(p.x, p.z); if (r > -Infinity && Math.abs(p.y - r) < 0.6 && r > J.hf.height(p.x, p.z) + 1.5) return 'techo'; }
    if (p.onDeck && p.y > J.hf.height(p.x, p.z) + 1.2) return 'asfalto';
    const centro = J.urban && J.urban.dentro(p.x, p.z);
    if (centro) return J.urban.via(p.x, p.z) ? 'asfalto' : 'baldosa';
    if (J.veredas && J.veredas.cota(p.x, p.z) > -Infinity) return 'baldosa';
    const s = J.props.streets.nearest(p.x, p.z, 16);
    if (s && s.d < s.hw) return M.huella ? 'tierra' : 'asfalto';
    if (M.enPlaza || (J.plazas && J.plazas.ocupado(p.x, p.z))) return 'pasto';
    if (M.huella || M.E.ciudad > 0.3) return 'tierra';
    return p.y > 2000 ? 'tierra' : 'pasto';
  }
  _pisada(t, fuerza) {
    const J = this.J, p = J.player, [vol, tono] = PESO[p.animal.id] || PESO.colocolo;
    const s = this.suelo(); this.stats.suelo = s; this.stats.pasos++;
    const o = this._o; o.t = t; o.vol = vol * fuerza; o.tono = tono * (0.9 + ((this.nPaso * 0.618) % 1) * 0.22); o.prio = 8;
    this.motor.pon(`paso_${s}${this.nPaso++ % 3}`, o);
  }
  _patas(t) {
    const J = this.J, p = J.player, cat = J.cat(), L = cat.legs;
    const anda = p.grounded && !p.flying && p.speed > 0.4 && p.speed < 36;
    let toca = false;
    for (let i = 0; i < L.length; i++) { const ap = !!L[i].ap; if (ap && !this.apoyo[i]) toca = true; this.apoyo[i] = ap; }
    if (toca && anda && t - this.ultPaso > 0.045) { this.ultPaso = t; this._pisada(t, Math.min(1, 0.55 + p.speed / 14) * (p.speed > 26 ? (36 - p.speed) / 10 : 1)); }
    // aterrizaje: se suma el suelo al golpe que ya sonaba
    if (p.grounded && !this.enSuelo) { this.ultPaso = t; this._pisada(t, 2); this._pisada(t + 0.035, 1.3); }
    this.enSuelo = p.grounded;
    // roce de matas (los arbustos de props.js)
    if (anda && p.speed > 1 && t - this.ultMata > 0.45) {
      const T = J.props.types[2], C = T.cell, c = T.cache.get(Math.floor(p.x / C) * 65536 + Math.floor(p.z / C));
      if (c) for (let k = 0; k < c.length; k += 6) if (Math.abs(c[k] - p.x) < 0.8 && Math.abs(c[k + 2] - p.z) < 0.8 && Math.abs(c[k + 1] - p.y) < 1) {
        this.ultMata = t; const o = this._o; o.t = t; o.vol = 0.28; o.tono = 0.9 + (k % 5) * 0.05; o.prio = 7; this.motor.pon('mata', o); break;
      }
    }
  }
  update(dt, camera, activo) {
    const a = this.J.audio;
    if (!a.ready) return;
    const t0 = performance.now();
    if (!this.worker) { this._arma(); this.stats.ms.push(performance.now() - t0); return; }
    const t = a.ctx.currentTime + 0.012, M = this.motor;
    // de a un sonido por cuadro, para no juntar copias
    if (this.cola.length) { const d = this.cola.shift(); M.carga(d.nombre, d.datos, d.sr); if (M.buffers.has('paso_asfalto0') && M.buffers.has('paso_techo2')) a.sinPasos = true; }
    this.mundo.cuadro(dt);
    if (activo) {
      this._patas(t);
      if ((this.tic -= dt) <= 0) {
        const paso = 0.066 - this.tic; this.tic = 0.066;
        const L = a.ctx.listener; camera.getWorldDirection(this.mira || (this.mira = camera.position.clone()));
        const fx = this.mira.x, fz = this.mira.z, l = Math.hypot(fx, fz) || 1; // mismo oyente que las voces (npcs.js)
        if (L.forwardX) { L.forwardX.value = fx / l; L.forwardY.value = 0; L.forwardZ.value = fz / l; } else L.setOrientation(fx / l, 0, fz / l, 0, 1, 0);
        const p = this.J.player;
        this.mundo.lee(Math.min(0.3, paso), p.x, p.y + 0.5, p.z);
        this.director.paso(t, Math.min(0.3, paso), this.mundo.E);
      }
    }
    const ms = this.stats.ms; ms.push(performance.now() - t0); if (ms.length > 4000) ms.shift();
  }
}
