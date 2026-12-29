// Las voces del sonido del lugar: a lo más VOCES a la vez, cada una con ganancia, filtro (distancia y bruma) y, si tiene
// posición, un PannerNode que solo pone la dirección (el volumen con la distancia se calcula aquí). El oyente está en el
// origen: las posiciones son relativas, porque las del mundo no caben en precisión simple. Sirve con cualquier
// BaseAudioContext (el del juego o uno OfflineAudioContext).

export const VOCES = 24;

export class Motor {
  constructor(ctx, destino) {
    this.ctx = ctx; this.buffers = new Map();
    this.sorda = ctx.createBiquadFilter(); this.sorda.type = 'lowpass'; this.sorda.frequency.value = 18000; this.sorda.Q.value = 0.3; this.sorda.connect(destino);
    this.bus = ctx.createGain(); this.bus.connect(this.sorda);
    this.eco = ctx.createGain(); this.eco.gain.value = 0; this.conv = ctx.createConvolver(); this.conv.normalize = false;
    this.vuelta = ctx.createGain(); this.vuelta.gain.value = 0.55; this.bus.connect(this.eco); this.eco.connect(this.conv); this.conv.connect(this.vuelta); this.vuelta.connect(this.sorda);
    this.voces = [];
    this.maximo = 0; this.negadas = 0; this.cuenta = 0;
  }
  // Crea hasta n voces más (de a pocas por cuadro, al partir). Devuelve true cuando están todas.
  prepara(n = VOCES) {
    const c = this.ctx;
    for (; n > 0 && this.voces.length < VOCES; n--) {
      const g = c.createGain(), f = c.createBiquadFilter(), p = c.createPanner();
      g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 16000; f.Q.value = 0.3; p.panningModel = 'equalpower'; p.rolloffFactor = 0;
      g.connect(f);
      this.voces.push({ g, f, p, puesto: false, src: null, fin: 0, prio: 0, id: 0, bucle: false });
    }
    return this.voces.length === VOCES;
  }
  carga(nombre, datos, sr) {
    if (nombre === '_impulso' && sr !== this.ctx.sampleRate) { // la reverberación exige la frecuencia del contexto
      const n = Math.round((datos.length * this.ctx.sampleRate) / sr), d = new Float32Array(n);
      for (let i = 0; i < n; i++) { const u = (i * sr) / this.ctx.sampleRate, k = u | 0; d[i] = datos[k] + ((datos[k + 1] || 0) - datos[k]) * (u - k); }
      datos = d; sr = this.ctx.sampleRate;
    }
    if (nombre === '_impulso') { // energía 1: la cola no suma más que lo que entra
      let e = 0; for (const v of datos) e += v * v; const k = 1 / Math.sqrt(e || 1); for (let i = 0; i < datos.length; i++) datos[i] *= k;
    }
    const b = this.ctx.createBuffer(1, datos.length, sr); b.copyToChannel(datos, 0);
    if (nombre === '_impulso') this.conv.buffer = b; else this.buffers.set(nombre, b);
  }
  _libre(t, prio) {
    let peor = null;
    for (const v of this.voces) {
      if (v.fin <= t) return v;
      if (v.prio < prio && (!peor || v.prio < peor.prio || (v.prio === peor.prio && v.fin < peor.fin))) peor = v;
    }
    if (peor) { try { peor.src.stop(t); } catch (e) { /* ya terminó */ } }
    return peor;
  }
  suenan(t) { let n = 0; for (const v of this.voces) if (v.fin > t) n++; return n; }
  // Toca `nombre`. o: { t, vol, tono, bucle, prio, pos (bool), x, y, z, corte }. Devuelve la voz o null.
  pon(nombre, o) {
    const buf = this.buffers.get(nombre); if (!buf || !(o.vol > 0.0004 || o.bucle)) return null;
    const c = this.ctx, t = o.t, v = this._libre(t, o.prio || 0);
    if (!v) { this.negadas++; return null; }
    if (v.src) { try { v.src.disconnect(); } catch (e) { /* nada */ } }
    const s = c.createBufferSource(), tono = o.tono || 1;
    s.buffer = buf; s.loop = !!o.bucle; s.playbackRate.setValueAtTime(tono, t); s.connect(v.g);
    v.src = s; v.bucle = !!o.bucle; v.prio = o.prio || 0; v.id = ++this.cuenta;
    v.fin = o.bucle ? Infinity : t + buf.duration / tono + 0.02;
    v.f.disconnect(); v.p.disconnect();
    if (o.pos) { v.f.connect(v.p); v.p.connect(this.bus); this._lugar(v.p, o.x, o.y, o.z, t, 0); } else v.f.connect(this.bus);
    v.puesto = !!o.pos;
    v.g.gain.cancelScheduledValues(t);
    if (o.bucle) { v.g.gain.setValueAtTime(0, t); v.g.gain.setTargetAtTime(o.vol, t, 0.4); } else v.g.gain.setValueAtTime(o.vol, t);
    v.f.frequency.cancelScheduledValues(t); v.f.frequency.setValueAtTime(o.corte || 16000, t);
    s.start(t, o.bucle ? (v.id * 0.713) % buf.duration : 0);
    const n = this.suenan(t); if (n > this.maximo) this.maximo = n;
    return v;
  }
  _lugar(p, x, y, z, t, suave) {
    if (!p.positionX) { p.setPosition(x, y, z); return; }
    if (suave) { p.positionX.setTargetAtTime(x, t, suave); p.positionY.setTargetAtTime(y, t, suave); p.positionZ.setTargetAtTime(z, t, suave); }
    else { p.positionX.setValueAtTime(x, t); p.positionY.setValueAtTime(y, t); p.positionZ.setValueAtTime(z, t); }
  }
  mueve(v, t, vol, corte, x, y, z, tono) {
    v.g.gain.setTargetAtTime(vol, t, 0.12); v.f.frequency.setTargetAtTime(corte, t, 0.15);
    if (v.puesto) this._lugar(v.p, x, y, z, t, 0.07);
    if (tono) v.src.playbackRate.setTargetAtTime(tono, t, 0.1);
  }
  suelta(v, t, cola = 0.5) {
    v.g.gain.setTargetAtTime(0, t, cola / 4); v.fin = t + cola; v.bucle = false; v.prio = -1;
    try { v.src.stop(t + cola); } catch (e) { /* ya terminó */ }
  }
  calla(t) { for (const v of this.voces) if (v.fin > t) this.suelta(v, t, 0.05); }
}
