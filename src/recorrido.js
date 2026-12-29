// Recorrido por Santiago en nueve etapas, y lugar desde donde parte cada partida.
// Guarda lo suyo en una clave propia: el progreso y los ajustes de siempre no se tocan.
const STORE = 'cordillera:recorrido:v1';
const $ = (s) => document.querySelector(s);
const km = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 1e4 ? 1 : 0).replace('.', ',')} km`);
const LEJOS = 2500; // m: desde aquí se sugiere volar o viajar por el mapa
// Dónde parte una partida. yaw: hacia dónde mira el animal.
const PLAZA = { lat: -33.43773, lon: -70.65081, yaw: -1.824 };   // piso de la plaza, de frente a la Catedral
const MAHUIDA = { lat: -33.4546, lon: -70.5176, yaw: 1.75 };           // al pie de la Sierra de Ramón, mirando al oriente
// r: a cuántos metros se da por cumplida. Donde hay un lugar reconocible construido, el punto queda frente a él.
export const ETAPAS = [
  { n: 'Plaza de Armas', c: 'la Catedral', lat: -33.43762, lon: -70.65117, r: 14, t: 'Pedro de Valdivia fundó Santiago en 1541, y las calles se trazaron a partir de esta plaza. La Catedral que tienes al frente se empezó a construir en 1748.' },
  { n: 'Paseo Ahumada', lat: -33.4405, lon: -70.65091, r: 45, t: 'Se convirtió en paseo peatonal a partir de 1977. Une la Plaza de Armas con la Alameda, en pleno centro.' },
  { n: 'Bellavista', c: 'la calle Pío Nono', lat: -33.43275, lon: -70.63584, r: 70, t: 'Barrio entre el río Mapocho y el cerro San Cristóbal. Aquí está La Chascona, una de las casas de Pablo Neruda.' },
  { n: 'Cerro San Cristóbal', lat: -33.4253, lon: -70.6333, r: 90, t: 'Un cerro isla: roca que sobresale del valle, unos 300 m sobre la ciudad. La Virgen de la cumbre es de 1908.' },
  { n: 'Providencia', c: 'la iglesia de la Divina Providencia', lat: -33.42723, lon: -70.61656, r: 60, t: 'Comuna desde 1897. Su nombre viene de las Hermanas de la Providencia, que tenían aquí su casa.' },
  { n: 'Ñuñoa', c: 'la Plaza Ñuñoa', lat: -33.45565, lon: -70.59395, r: 70, t: 'El nombre viene del mapudungun y suele traducirse como lugar de ñuños, una planta.' },
  { n: 'La Florida', lat: -33.5195, lon: -70.5995, r: 420, t: 'Hasta hace pocas décadas era campo y viñas. Hoy es una de las comunas más pobladas de Santiago, al pie de la cordillera.' },
  { n: 'Puente Alto', c: 'la Plaza de Puente Alto', lat: -33.6095, lon: -70.5757, r: 70, t: 'La comuna más poblada del país. Desde aquí salía el tren que subía por el Cajón del Maipo hasta El Volcán.' },
  { n: 'San José de Maipo', c: 'la Plaza de San José de Maipo', lat: -33.64038, lon: -70.3529, r: 70, t: 'Fundado en 1792 por la minería de la plata. Desde aquí el Cajón se angosta y empieza la alta montaña.' },
];
const T = ETAPAS.length;

export class Recorrido {
  constructor({ ui, player, hf, audio, input }) {
    Object.assign(this, { ui, player, hf, audio, input });
    const m = ui.m;
    this.xz = (p) => [(p.lon - m.core.west) * m.mPerDegLon, (m.core.north - p.lat) * m.mPerDegLat];
    for (const e of ETAPAS) [e.x, e.z] = this.xz(e);
    // hechas y saltadas: números de etapa. pos: última posición en suelo firme [x, z, yaw].
    this.d = { activo: false, etapa: 0, hechas: [], saltadas: [], completo: false, pos: null };
    try { Object.assign(this.d, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* sin almacenamiento: se juega igual */ }
    const d = this.d; if (!Array.isArray(d.hechas)) d.hechas = []; if (!Array.isArray(d.saltadas)) d.saltadas = [];
    if (!(Number.isInteger(d.etapa) && d.etapa >= 0 && d.etapa < T)) d.etapa = 0;
    if (!(Array.isArray(d.pos) && d.pos.length === 3 && d.pos.every(Number.isFinite))) d.pos = null;
    this.tick = 0; this.tGuarda = 4;
    this._portada(); this._guia(); this._refresca();
    const guarda = () => { if (ui.started) { this._anota(); this.save(); } };
    addEventListener('pagehide', guarda); document.addEventListener('visibilitychange', () => { if (document.hidden) guarda(); });
  }
  save() { try { localStorage.setItem(STORE, JSON.stringify(this.d)); } catch { /* sin almacenamiento */ } }

  // --- portada: dónde empezar
  _portada() {
    const ui = this.ui, d = this.d, antigua = ui.seen.size > 0 || !!ui.saved.bienvenida || !!d.pos;
    const ops = [];
    if (d.pos) { const c = ui.labels.nearest(d.pos[0], d.pos[1]); ops.push({ id: 'sigue', n: 'Seguir donde quedaste', t: c ? `Cerca de ${c.name}` : 'Tu última posición' }); }
    ops.push({ id: 'plaza', n: 'Plaza de Armas', t: d.etapa > 0 && !d.completo ? `Recorrido: etapa ${d.etapa + 1} de ${T}` : `Recorrido de ${T} etapas` }, { id: 'mahuida', n: 'Parque Mahuida', t: 'Al pie de la cordillera' });
    this.ops = ops; const caja = $('#partida');
    for (const o of ops) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.id = o.id;
      b.appendChild(document.createElement('b')).textContent = o.n; b.appendChild(document.createElement('small')).textContent = o.t;
      b.addEventListener('click', () => { this.elige(o.id); this.audio.play('ui'); }); caja.appendChild(b);
    }
    // Quien ya jugaba parte donde siempre; una partida nueva, en la Plaza.
    this.elige(d.pos ? 'sigue' : antigua ? 'mahuida' : 'plaza');
    const otro = (s) => { if (!ui.started) { const i = ops.findIndex((o) => o.id === this.inicio); this.elige(ops[(i + s + ops.length) % ops.length].id); this.audio.play('ui'); } };
    this.input.on('PadUp', () => otro(-1)); this.input.on('PadDown', () => otro(1));
    addEventListener('keydown', (e) => { if (e.code === 'ArrowUp') otro(-1); else if (e.code === 'ArrowDown') otro(1); });
  }
  elige(id) {
    this.inicio = id;
    for (const b of document.querySelectorAll('#partida button')) { b.classList.toggle('on', b.dataset.id === id); b.setAttribute('aria-pressed', b.dataset.id === id); }
    if (id === 'sigue') this.player.teleport(...this.d.pos);
    else { const p = id === 'plaza' ? PLAZA : MAHUIDA; this.player.teleport(...this.xz(p), p.yaw); }
    this.yaw = this.player.heading;
  }
  // Al apretar Comenzar.
  comienza() {
    this.player.camYaw = this.yaw;
    if (this.inicio === 'plaza') { if (this.d.completo) this._cero(); this.d.activo = true; this.save(); this._refresca(); }
  }
  // Frase para la ficha de bienvenida, o ficha aparte para quien ya la vio.
  presenta() {
    if (!this.d.activo) return;
    if (this.ui.bienvenida) { if (this.d.etapa === 0) { this.ui.card.text += `\nTu primera etapa: camina hasta la Catedral, al frente.`; $('#card-text').textContent = this.ui.card.text; } }
    else this._ficha('Recorrido por Santiago');
  }

  // --- etapas
  get meta() { const d = this.d; if (!d.activo) return null; const e = ETAPAS[d.etapa]; return { n: e.c || e.n, x: e.x, z: e.z, rotulo: (this.chica ||= matchMedia('(max-width: 820px), (max-height: 500px)')).matches ? `${d.etapa + 1}/${T} ` : `Etapa ${d.etapa + 1} de ${T}: ` }; }
  _dist() { const e = ETAPAS[this.d.etapa]; return Math.hypot(e.x - this.player.x, e.z - this.player.z); }
  // «Sigue: Ñuñoa, a 3,3 km», y si queda lejos, cómo acortar el viaje.
  sigue() {
    const e = ETAPAS[this.d.etapa], m = this._dist(), k = this.ui.mando;
    const mapa = { teclado: 'el mapa (M)', tactil: 'el Mapa', control: 'el mapa (Y)' }[k], animal = { teclado: 'cambia a cóndor (T)', tactil: 'cambia a cóndor en Ajustes', control: 'cambia a cóndor (Select)' }[k];
    return `Sigue: ${e.c || e.n}, a ${km(m)}.` + (m > LEJOS ? ` Es lejos: ${this.player.animal.fly ? 'vuela' : animal} o viaja con ${mapa}.` : '');
  }
  _ficha(titulo, texto) {
    const d = this.d; this.ui.relevar({ tag: `Recorrido · etapa ${d.etapa + 1} de ${T}`, title: titulo, text: texto || this.sigue(), foot: 'En la Guía puedes saltar etapas o dejar el recorrido y retomarlo después.' });
  }
  _cero() { Object.assign(this.d, { etapa: 0, hechas: [], saltadas: [], completo: false }); }
  // Desde la Guía: parte de cero en la Plaza de Armas. No toca lugares, cumbres ni nada de lo ya ganado.
  inicia() {
    if (this.player.dead > 0) return;
    this._cero(); this.d.activo = true; this.player.teleport(...this.xz(PLAZA), PLAZA.yaw);
    this.ui.toggle(null); this.ui.inside.clear(); this.audio.play('travel'); this.save(); this._refresca(); this.ui.closeCard(); this._ficha('Recorrido por Santiago', 'Nueve etapas, desde la Plaza de Armas hasta San José de Maipo.\n' + this.sigue());
  }
  retoma() { this.d.activo = true; this.save(); this._refresca(); this.ui.toggle(null); this._ficha(`Vas a ${ETAPAS[this.d.etapa].c || ETAPAS[this.d.etapa].n}`); }
  deja() { this.ui.queue.length = 0; this.ui.closeCard(); this.d.activo = false; this.save(); this._refresca(); this.ui.toast('Recorrido en pausa: lo retomas cuando quieras desde la Guía', 3200); }
  salta() {
    this.ui.queue.length = 0; this.ui.closeCard();
    const d = this.d, n = ETAPAS[d.etapa].n; if (!d.saltadas.includes(d.etapa)) d.saltadas.push(d.etapa);
    this._pasa(); if (d.activo) this.ui.toast(`Saltaste ${n}. ${this.sigue()}`, 3200);
  }
  _pasa(texto = '') {
    const d = this.d; if (d.etapa < T - 1) d.etapa++; else { d.activo = false; d.completo = true; }
    this.save(); this._refresca();
    if (d.completo) this.ui.relevar({ tag: `Recorrido · ${d.hechas.length} de ${T} etapas`, title: d.hechas.length === T ? 'Recorrido completo' : 'Fin del recorrido', text: texto + 'De la Plaza de Armas al Cajón del Maipo. Desde aquí la cordillera queda abierta: arriba a la izquierda sigue apareciendo el próximo lugar por descubrir.', foot: 'Puedes repetirlo desde la Guía.' });
  }
  _llega() {
    const d = this.d, i = d.etapa, e = ETAPAS[i]; if (!d.hechas.includes(i)) d.hechas.push(i);
    this.audio.play('discover'); this._pasa(e.t + '\n');
    if (!d.completo) this.ui.relevar({ tag: `Etapa ${i + 1} de ${T} lista`, title: e.n, text: `${e.t}\n${this.sigue()}` });
  }
  _anota() { const p = this.player; if (!(p.dead > 0) && !p.swimming && (p.flying || (p.grounded && !p.onDeck && !(p.tumble > 0)))) this.d.pos = [+p.x.toFixed(1), +p.z.toFixed(1), +p.heading.toFixed(2)]; }
  update(dt) {
    if ((this.tGuarda -= dt) <= 0) { this.tGuarda = 4; this._anota(); this.save(); }
    if (!this.d.activo || (this.tick -= dt) > 0) return;
    this.tick = 0.4;
    if (!(this.player.dead > 0) && this._dist() < ETAPAS[this.d.etapa].r) this._llega();
  }

  // --- Guía y puntos de avance
  _guia() {
    const caja = $('#recorrido'), boton = (t, f) => { const b = document.createElement('button'); b.className = 'wide-btn'; b.textContent = t; b.addEventListener('click', f); return b; };
    caja.innerHTML = '<h3>Recorrido por Santiago</h3><p class="note"></p><ol></ol><div class="fila"></div>';
    this.lis = ETAPAS.map((e) => { const li = document.createElement('li'); li.textContent = e.n; caja.querySelector('ol').appendChild(li); return li; });
    this.b = { inicia: boton('', () => this.inicia()), retoma: boton('Retomar', () => this.retoma()), salta: boton('Saltar etapa', () => this.salta()), deja: boton('Dejar por ahora', () => this.deja()) };
    caja.querySelector('.fila').append(this.b.retoma, this.b.salta, this.b.deja, this.b.inicia);
    const r = $('#place-ruta'); this.puntos = ETAPAS.map(() => r.appendChild(document.createElement('i')));
    for (const [t, f] of [['Saltar', () => this.salta()], ['Dejar', () => this.deja()]]) { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', (e) => { f(); if (e.detail > 0) b.blur(); }); r.appendChild(b); }
  }
  _refresca() {
    this.ui.hudTick = -1;
    const d = this.d, empezado = d.etapa > 0 || d.hechas.length + d.saltadas.length > 0 || d.activo, B = this.b;
    const clase = (i) => (d.hechas.includes(i) ? 'hecha' : d.saltadas.includes(i) ? 'saltada' : i === d.etapa && !d.completo && empezado ? 'actual' : '');
    this.lis.forEach((li, i) => { li.className = clase(i); }); this.puntos.forEach((p, i) => { p.className = clase(i); });
    $('#place-ruta').hidden = !d.activo; document.body.classList.toggle('ruta', d.activo);
    $('#recorrido .note').textContent = d.completo ? `Llegaste a ${d.hechas.length} de ${T} etapas.` : d.activo ? `Vas en la etapa ${d.etapa + 1} de ${T}.` : empezado ? `Quedaste en la etapa ${d.etapa + 1} de ${T}.` : `${T} etapas, de la Plaza de Armas a San José de Maipo. Te lleva a la Plaza y no cambia nada de lo que ya descubriste.`;
    B.retoma.hidden = d.activo || d.completo || !empezado; B.salta.hidden = B.deja.hidden = !d.activo;
    B.inicia.textContent = d.completo ? 'Hacerlo de nuevo' : empezado ? 'Empezar de nuevo' : 'Iniciar el recorrido';
  }
}
