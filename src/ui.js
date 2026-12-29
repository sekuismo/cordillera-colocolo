// Interfaz: HUD, fichas educativas, guía, mapa con viaje rápido y capas.
import { LUGARES, PISOS, ESTACIONES, TORMENTA } from './lugares.js';
import { ANIMALS, ANIMAL_IDS } from './animals.js';
import { SEASONS } from './env.js';
import { SPEEDS } from './player.js';
import { COLECCIONES } from './cumbres.js';

const $ = (s) => document.querySelector(s);
const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const STORE = 'cordillera:v1';

export class UI {
  constructor({ manifest, player, labels, terrain, env, input, quality, border, audio, onAnimal, sat, streetNames }) {
    Object.assign(this, { m: manifest, player, labels, terrain, env, input, quality, border, audio, onAnimal, sat, streetNames });
    this.saved = { seen: [], pisos: [], layers: {}, hour: 9.5, year: 0.04, auto: true, epocas: [], tormenta: false, animal: 'colocolo', vol: { music: 0.7, sfx: 0.8 }, mute: false, sat: true, estilo: 0, mejor: 0, libre: false };
    try { Object.assign(this.saved, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* almacenamiento bloqueado: se juega igual */ }
    this.seen = new Set(this.saved.seen); this.pisos = new Set(this.saved.pisos);
    this.lugares = LUGARES.map((l) => ({ ...l, x: (l.lon - manifest.core.west) * manifest.mPerDegLon, z: (manifest.core.north - l.lat) * manifest.mPerDegLat, ...(l.llega && { lx: (l.llega[1] - manifest.core.west) * manifest.mPerDegLon, lz: (manifest.core.north - l.llega[0]) * manifest.mPerDegLat }) }));
    this.info = true; this.queue = []; this.cardTimer = 0; this.inside = new Set();
    this.country = 'cl'; this.tick = 0; this.hudTick = 0; this.miniTick = 0; this._mv = 0; this.edgeToast = 0; this.target = null;

    // --- paneles
    document.querySelectorAll('#menu button').forEach((b) => b.addEventListener('click', () => this.toggle(b.dataset.panel)));
    document.querySelectorAll('.panel .close').forEach((b) => b.addEventListener('click', () => this.toggle(null)));
    addEventListener('keydown', (e) => { if (e.code !== 'Escape') return; document.activeElement?.blur(); if (document.body.classList.contains('photo')) return this.photo(false); this.toggle(null); this.closeCard(); }); // en modo foto solo sale de la foto: la ficha queda, igual que con P
    // Con el foco en una casilla o un deslizador, el juego ignora las teclas. Si se usó con el mouse o el dedo, se suelta al
    // terminar; quien navega con Tab (clic sin puntero: detail 0) conserva el foco.
    addEventListener('click', (e) => { if (e.detail > 0 && e.target.closest?.('.panel')) setTimeout(() => { if (document.activeElement?.tagName === 'INPUT') document.activeElement.blur(); }, 0); });
    input.on('KeyM', () => this.toggle('mapa'));
    input.on('KeyH', () => this.toggle('ayuda'));
    input.on('PadB', () => { this.toggle(null); this.closeCard(); });
    input.on('KeyP', () => this.photo(!document.body.classList.contains('photo')));
    input.on('GearUp', () => this.setLevel(Math.min(SPEEDS.length - 1, player.level + 1)));
    input.on('GearDown', () => this.setLevel(Math.max(0, player.level - 1)));
    input.on('PadOn', () => this.toast('Control conectado: revisa los botones en la ayuda (Start)', 3600));
    input.on('PadOff', () => this.toast('Control desconectado'));

    // --- animal: tarjetas en la portada y selector en Ajustes
    const cards = $('#animals'), seg = $('#animal-seg');
    for (const id of ANIMAL_IDS) {
      const a = ANIMALS[id], c = document.createElement('button'); c.className = 'animal'; c.type = 'button'; c.dataset.id = id;
      c.innerHTML = '<b></b><em></em><ul></ul>';
      c.querySelector('b').textContent = a.n; c.querySelector('em').textContent = a.lema;
      for (const s of a.stats) { const li = document.createElement('li'); li.textContent = s; c.querySelector('ul').appendChild(li); }
      c.addEventListener('click', () => this.pickAnimal(id)); cards.appendChild(c);
      const b = document.createElement('button'); b.dataset.id = id; b.textContent = a.corto; b.addEventListener('click', () => this.pickAnimal(id)); seg.appendChild(b);
    }
    input.on('KeyT', () => this.cycleAnimal(1));
    $('#ability').addEventListener('click', () => input.handlers.KeyQ?.());
    const db = $('#down');
    db.addEventListener('pointerdown', (e) => { e.preventDefault(); input.touchDown = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) db.addEventListener(ev, () => { input.touchDown = false; });

    // --- sonido
    const vm = $('#vol-music'), vs = $('#vol-sfx'), mute = $('#mute');
    const applyVol = () => { audio.setVolume({ music: +vm.value, sfx: +vs.value }); audio.setMuted(mute.checked); };
    vm.value = this.saved.vol.music; vs.value = this.saved.vol.sfx; mute.checked = !!this.saved.mute; applyVol();
    for (const el of [vm, vs, mute]) el.addEventListener('input', () => { this.saved.vol = { music: +vm.value, sfx: +vs.value }; this.saved.mute = mute.checked; applyVol(); this.save(); });
    input.on('KeyK', () => { mute.checked = !mute.checked; mute.dispatchEvent(new Event('input')); this.toast(mute.checked ? 'Sonido apagado' : 'Sonido encendido'); });
    input.on('KeyN', () => { const on = !Object.values(labels.enabled).some(Boolean); for (const g of ['cumbres', 'localidades', 'agua', 'lugares', 'relieve', 'vias', 'calles']) this.setLayer(g, on); this.toast(on ? 'Nombres visibles' : 'Nombres ocultos'); });

    // --- imagen de alta resolución (Esri): se puede apagar; la atribución es obligatoria mientras se muestre
    const satBox = $('#sat');
    if (sat) { satBox.checked = this.saved.sat !== false; sat.setEnabled(satBox.checked); satBox.addEventListener('change', () => { sat.setEnabled(satBox.checked); this.saved.sat = satBox.checked; this.save(); }); }
    else satBox.closest('label').hidden = true;
    this.combo = 0; this.lastTrick = -99;
    // --- dificultad: el modo paseo apaga el cansancio, las caídas fatales y las restricciones de viaje
    const libre = $('#libre'); libre.checked = !!this.saved.libre; document.body.classList.toggle('libre', libre.checked);
    libre.addEventListener('change', () => { this.saved.libre = libre.checked; player.free = libre.checked; document.body.classList.toggle('libre', libre.checked); this.save(); this.toast(libre.checked ? 'Modo paseo: sin esfuerzo ni peligro' : 'Modo montaña: la cordillera vuelve a cobrar'); });
    // --- capas
    document.querySelectorAll('[data-layer]').forEach((c) => {
      const k = c.dataset.layer; if (k in this.saved.layers) c.checked = this.saved.layers[k];
      this.setLayer(k, c.checked, false);
      c.addEventListener('change', () => this.setLayer(k, c.checked));
    });
    const hora = $('#hora'), setHour = (h, save = true) => {
      env.setHour(h); const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
      $('#hora-out').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${h < 7 ? 'amanecer' : h < 11.5 ? 'mañana' : h < 14.5 ? 'mediodía' : h < 17.6 ? 'tarde' : 'atardecer'}`;
      if (save) { this.saved.hour = h; this.save(); }
    };
    hora.value = this.saved.hour; setHour(+hora.value, false);
    hora.addEventListener('input', () => setHour(+hora.value));

    // --- estaciones
    this.epocas = new Set(this.saved.epocas); this.seasonDelay = 45; this.wasStorm = false;
    const epoca = (this.epoca = $('#epoca')), auto = $('#epoca-auto'), storm = $('#tormenta');
    env.year = this.saved.year; env.auto = auto.checked = this.saved.auto; env.setYear(env.year);
    epoca.addEventListener('input', () => { env.auto = auto.checked = false; env.setYear(+epoca.value); this.saved.auto = false; this.saved.year = env.year; this.save(); });
    auto.addEventListener('change', () => { env.auto = this.saved.auto = auto.checked; this.save(); });
    storm.addEventListener('click', () => {
      if (env.winter < 0.25) return this.toast('En verano casi no entran frentes: prueba en otoño o invierno', 3200);
      env.forceStorm = !env.forceStorm; storm.classList.toggle('on', env.forceStorm);
      storm.textContent = env.forceStorm ? 'Dejar que pase la tormenta' : 'Provocar una tormenta';
    });
    const aa = $('#aa'); aa.checked = !!quality.antialias;
    aa.addEventListener('change', () => { this.saved.aa = aa.checked; this.save(); location.reload(); }); // el suavizado se fija al crear el contexto WebGL
    // Pantalla completa: en Android además fija la orientación horizontal. iOS Safari en iPhone no lo permite, y ahí el botón no aparece.
    const fs = $('#fullscreen'), root = document.documentElement;
    if (root.requestFullscreen) {
      fs.hidden = false;
      fs.addEventListener('click', async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else { await root.requestFullscreen({ navigationUI: 'hide' }); try { await screen.orientation.lock('landscape'); } catch { /* escritorio o navegador que no deja fijar la orientación */ } }
        } catch { this.toast('Este navegador no permite pantalla completa'); }
      });
      document.addEventListener('fullscreenchange', () => { fs.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
    }
    document.querySelectorAll('#calidad button').forEach((b) => {
      b.classList.toggle('on', b.dataset.q === quality.tier);
      b.addEventListener('click', () => { if (b.dataset.q !== quality.tier) { const u = new URL(location.href); u.searchParams.set('q', b.dataset.q); location.href = u; } });
    });

    // --- marchas y salto
    this.levelBtns = [...document.querySelectorAll('#speed-levels button')];
    this.levelBtns.forEach((b, i) => { b.addEventListener('click', () => this.setLevel(i)); input.on('Digit' + (i + 1), () => this.setLevel(i)); });
    this.setLevel(player.level, false);
    const jb = $('#jump');
    jb.addEventListener('pointerdown', (e) => { e.preventDefault(); input.jump = true; input.touchJump = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jb.addEventListener(ev, () => { input.touchJump = false; });
    input.on('KeyV', () => { player.firstPerson = !player.firstPerson; this.toast(player.firstPerson ? 'Primera persona' : 'Tercera persona'); });

    // --- ficha
    $('#card-close').addEventListener('click', () => this.closeCard());

    // --- guía
    const list = $('#guia-list');
    for (const l of this.lugares) {
      const li = document.createElement('li'); li.dataset.id = l.id;
      li.innerHTML = `<div><b></b><small></small></div><button>Ir</button>`;
      li.querySelector('b').textContent = l.n; li.querySelector('small').textContent = l.t;
      li.addEventListener('click', (e) => {
        if (e.target.tagName === 'BUTTON') { if (this.saved.libre || this.seen.has(l.id)) this.travel(l.x, l.z, l.n); else this.toast('Aún no conoces ese lugar: hay que llegar por tus medios', 3000); return; }
        this.queue.length = 0; this.showCard({ tag: l.t, title: l.n, text: l.d, foot: this.seen.has(l.id) ? 'Ya estuviste aquí' : 'Aún no lo visitas' }, true);
        if (matchMedia('(max-width: 820px)').matches) this.toggle(null);
      });
      list.appendChild(li); l.li = li;
    }
    this.refreshGuide();

    // --- mapas
    this.mapImg = new Image(); this.mapImg.src = new URL('../data/' + manifest.map, import.meta.url).href;
    this.mini = $('#mini'); this.mini.addEventListener('click', () => this.toggle('mapa'));
    this.big = $('#bigmap');
    this.big.addEventListener('pointerdown', (e) => {
      const r = this.big.getBoundingClientRect();
      this.target = { x: ((e.clientX - r.left) / r.width) * manifest.core.sizeX, z: ((e.clientY - r.top) / r.height) * manifest.core.sizeZ };
      // En modo montaña solo se viaja a lo conocido: el toque se ajusta al destino permitido más cercano, si hay uno.
      let name = null;
      if (!this.saved.libre) {
        const t = this.progress && this.progress.travelTarget(this.target.x, this.target.z, Math.max(1600, (22 / r.width) * manifest.core.sizeX)); // al menos 22 px alrededor del toque: antes, en un teléfono, eran 4
        if (!t) { this.target = null; $('#map-go').hidden = true; $('#map-hint').textContent = 'Ahí no has estado: solo puedes viajar a lugares que ya conoces o a un pueblo.'; this.drawBig(); return; }
        this.target = { x: t.x, z: t.z, name: t.name }; name = t.name;
      }
      const near = labels.nearest(this.target.x, this.target.z);
      const km = Math.hypot(this.target.x - player.x, this.target.z - player.z) / 1000;
      $('#map-hint').textContent = `${name || (near ? near.name : 'Punto en la cordillera')} · a ${km.toFixed(km < 10 ? 1 : 0)} km`;
      $('#map-go').hidden = false; this.drawBig();
    });
    $('#map-go').addEventListener('click', () => { if (this.target) this.travel(this.target.x, this.target.z, this.target.name); });

    // --- brújula
    const tape = $('#compass-tape'), names = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    for (let d = 0; d <= 720; d += 45) {
      const s = document.createElement('span'), n = names[(((d - 180) / 45) % 8 + 8) % 8];
      s.textContent = n; s.style.left = d * 2 + 'px'; if (n.length === 1) s.className = 'card';
      tape.appendChild(s);
    }
    this.tape = tape;
  }

  save() {
    this.saved.seen = [...this.seen]; this.saved.pisos = [...this.pisos];
    try { localStorage.setItem(STORE, JSON.stringify(this.saved)); } catch { /* sin almacenamiento */ }
  }
  setLayer(k, on, save = true) {
    const c = document.querySelector(`[data-layer="${k}"]`); if (c) c.checked = on;
    if (k === 'caminos') this.terrain.uniforms.uShow.value.x = on ? 1 : 0;
    else if (k === 'limite') this.terrain.uniforms.uShow.value.y = on ? 1 : 0;
    else if (k === 'info') { this.info = on; if (!on) { this.queue.length = 0; this.closeCard(); } }
    else this.labels.setLayer(k, on);
    if (save) { this.saved.layers[k] = on; this.save(); }
  }
  setLevel(i, announce = true) {
    const p = this.player, v = (p.flying ? p.animal.air : p.animal.speeds)[i];
    p.level = i; this.levelBtns.forEach((b, k) => b.classList.toggle('on', k === i));
    if (announce) { this.toast(`${SPEEDS[i].name} · ${Math.round(v * 3.6)} km/h`); this.audio.play('gear'); }
  }
  cycleAnimal(d) { this.pickAnimal(ANIMAL_IDS[(ANIMAL_IDS.indexOf(this.player.animal.id) + d + ANIMAL_IDS.length) % ANIMAL_IDS.length]); }
  pickAnimal(id, announce = true) {
    const a = ANIMALS[id] || ANIMALS.colocolo;
    this.onAnimal(a.id); this.saved.animal = a.id; this.save();
    for (const b of document.querySelectorAll('#animals .animal, #animal-seg button')) b.classList.toggle('on', b.dataset.id === a.id);
    $('#start').textContent = `Comenzar como ${a.corto.toLowerCase()}`;
    $('#ability-name').textContent = a.ability.n; $('#ability').title = a.ability.d;
    $('#down').textContent = a.fly ? 'Bajar' : 'Truco';
    document.body.dataset.animal = a.id;
    if (announce) this.audio.play('ui');
    if (announce && this.started) {
      this.toast(`Ahora eres un ${a.n.toLowerCase()}`, 2600); this.queue.length = 0;
      this.showCard({ tag: a.sci, title: a.n, text: a.d, foot: `Habilidad (Q): ${a.ability.n}` }, true);
    }
  }
  toggle(name) {
    for (const p of document.querySelectorAll('.panel')) p.hidden = name === null || p.id !== 'panel-' + name || !p.hidden;
    const open = document.querySelector('.panel:not([hidden])');
    document.querySelectorAll('#menu button').forEach((b) => b.classList.toggle('on', !!open && open.id === 'panel-' + b.dataset.panel));
    if (open) this.audio.play('ui');
    if (open && open.id === 'panel-mapa') { this.target = null; $('#map-go').hidden = true; $('#map-hint').textContent = this.saved.libre ? 'Toca cualquier punto del mapa para viajar ahí.' : 'Toca un lugar que ya conozcas, o un pueblo, para viajar ahí.'; this.drawBig(); }
    if (open && open.id === 'panel-guia') this.refreshProgress();
  }
  // Modo foto: esconde toda la interfaz. Al entrar dice por un momento cómo salir.
  photo(on) {
    document.body.classList.toggle('photo', on); if (on) this.toggle(null);
    const c = $('#foto-salir'); c.textContent = on ? 'Modo foto: vuelve con P o Escape' : ''; c.hidden = !on;
    clearTimeout(this._tf); if (on) this._tf = setTimeout(() => { c.hidden = true; }, 2600);
  }
  toast(text, ms = 2200) {
    const t = $('#toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), Math.max(ms, 1200 + text.length * 55)); // tiempo para leerlo
  }
  // Pirueta bien aterrizada: nombre, puntos y combo (encadenar otra antes de 8 s multiplica).
  trick({ flips, halves, air }) {
    const now = performance.now() / 1000, parts = [];
    this.combo = now - this.lastTrick < 8 ? this.combo + 1 : 1; this.lastTrick = now;
    const nf = Math.abs(flips), nh = Math.abs(halves);
    if (nf) parts.push((nf > 1 ? ['', '', 'Doble mortal', 'Triple mortal'][nf] || nf + ' mortales' : 'Mortal') + (flips > 0 ? ' adelante' : ' atrás'));
    if (nh) parts.push('Giro ' + nh * 180);
    const pts = Math.round(((nf * 500 + nh * 200) * (1 + air * 0.25) * this.combo) / 10) * 10;
    this.saved.estilo += pts; if (pts > this.saved.mejor) this.saved.mejor = pts; this.save();
    this.toast(`${parts.join(' + ')} · +${fmt(pts)}${this.combo > 1 ? ' · combo ×' + this.combo : ''}`, 2600);
  }
  bail(text) { this.combo = 0; this.toast(text, 1800); }
  // Pantalla de caída fatal (text = null la quita).
  death(text) { const el = $('#death'); if (text === null) { el.hidden = true; return; } $('#death-text').textContent = text; el.hidden = true; void el.offsetWidth; el.hidden = false; this.combo = 0; this.toggle(null); }
  // Resumen de lo conquistado, arriba en la Guía: mapa visto, cumbres y secretos (los secretos, solo los ya encontrados).
  refreshProgress() {
    const P = this.progress; if (!P) return;
    const cs = Object.entries(P.data.cumbres).sort((a, b) => b[1][0] - a[1][0]);
    const S = this.senderos;
    $('#progreso').textContent = `Has visto el ${P.pct.toFixed(P.pct < 10 ? 1 : 0).replace('.', ',')} % del mapa · ${cs.length} de ${P.cumbres.length} cumbres · ${S && S.total ? S.done + ' de ' + S.total + ' senderos · ' : ''}${P.found.size} de ${P.secretos.length} secretos · ${fmt(P.data.desnivel)} m subidos${P.data.muertes ? ' · ' + P.data.muertes + (P.data.muertes === 1 ? ' caída fatal' : ' caídas fatales') : ''}`;
    const ul = $('#logros'); ul.textContent = '';
    const add = (cls, name, note) => { const li = document.createElement('li'); li.className = cls; li.appendChild(document.createElement('b')).textContent = name; li.appendChild(document.createElement('small')).textContent = note; ul.appendChild(li); };
    // Colecciones: completas con su sello; las empezadas con cuánto falta. Las no empezadas no se listan (no es una lista de tareas).
    for (const c of COLECCIONES) {
      const n = c.c.filter((x) => P.data.cumbres[x]).length;
      if (P.data.sellos && P.data.sellos[c.id]) add('sello', c.n, 'sello · colección completa');
      else if (n) add('col', c.n, `${n} de ${c.c.length} · faltan ${c.c.filter((x) => !P.data.cumbres[x]).join(', ')}`);
    }
    for (const s of P.secretos) if (P.found.has(s.id)) add('sec', s.n, 'secreto · ' + s.cat);
    if (S) for (const s of S.doneList()) add('sen', s.name, `sendero · ${(s.len / 1000).toFixed(1).replace('.', ',')} km · +${fmt(s.up)} m`);
    for (const [name, pts] of Object.entries(P.data.miradores || {})) add('mir', 'Mirador de ' + name, `desafío · ${pts} de 300 puntos`);
    for (const [name, v] of cs.slice(0, 12)) add('cum', name, fmt(v[0]) + ' m');
    if (cs.length > 12) add('cum', `… y ${cs.length - 12} cumbres más`, '');
  }
  travel(x, z, name) {
    const p = this.player;
    p.teleport(x, z, Math.atan2(x - p.x, z - p.z));
    this.toggle(null); this.inside.clear(); this.audio.play('travel');
    this.toast(name ? `Llegaste a ${name}` : 'Viaje rápido', 2600);
  }

  // --- fichas
  showCard(c, now = false) {
    if (!now && (!this.info || this.card)) { if (this.info && this.queue.length < 3) this.queue.push(c); return; }
    this.card = c; this.cardAge = 0; this.bienvenida = false;
    $('#card-tag').textContent = c.tag; $('#card-title').textContent = c.title; $('#card-text').textContent = c.text; $('#card-foot').textContent = c.foot || '';
    if (c.accion) { const b = document.createElement('button'); b.className = 'wide-btn'; b.textContent = c.accion[0]; b.addEventListener('click', c.accion[1]); $('#card-foot').appendChild(b); }
    const el = $('#card'); el.hidden = true; void el.offsetWidth; el.hidden = false;
    this.cardTimer = 9 + c.text.length * 0.055; // tiempo de lectura proporcional al texto
  }
  // Un hallazgo no borra una ficha recién abierta: espera su turno, a lo más 8 segundos.
  relevar(c) {
    this.queue.length = 0;
    if (!this.card || this.cardAge >= 8) return this.showCard(c, true);
    this.queue.push(c); this.cardTimer = Math.min(this.cardTimer, 8 - this.cardAge);
  }
  closeCard() { this.bienvenida = false; this.card = null; $('#card').hidden = true; this.cardTimer = 0; }
  refreshGuide() {
    for (const l of this.lugares) l.li.classList.toggle('seen', this.seen.has(l.id));
    $('#guia-count').textContent = `${this.seen.size}/${this.lugares.length}`;
  }
  // Qué tiene en la mano quien juega: decide qué botones nombran los textos.
  get mando() { return this.input.pads > 0 ? 'control' : matchMedia('(pointer: coarse)').matches ? 'tactil' : 'teclado'; }
  intro() {
    const a = this.player.animal; this.started = true;
    // Primera partida: cómo moverse y qué hacer. Los hallazgos del punto de partida esperan a que esta ficha se cierre.
    if (!this.saved.bienvenida && !this.seen.size) {
      const k = this.mando, vuela = !!a.fly;
      const mover = { teclado: 'Muévete con W A S D o las flechas. Arrastra el mouse para mirar.', tactil: 'Mueve el pulgar en el lado izquierdo de la pantalla para caminar. Arrastra en el derecho para mirar.', control: 'Muévete con el stick izquierdo y mira con el derecho.' }[k];
      const boton = { teclado: 'Espacio', tactil: 'Saltar', control: 'A' }[k], hab = { teclado: 'Q', tactil: `el botón ${a.ability.n}`, control: 'X' }[k], bajar = { teclado: 'C', tactil: 'Bajar', control: 'B' }[k];
      const saltar = vuela ? `Despega con ${boton} y mantenlo apretado para subir; con ${bajar} bajas.` : `Salta con ${k === 'tactil' ? 'el botón Saltar' : boton}.`;
      const meta = a.id === 'colocolo' ? `Aprieta ${hab} y una columna de luz te muestra el próximo lugar por descubrir.` : 'Arriba a la izquierda dice cuál es el próximo lugar por descubrir y hacia dónde queda.';
      this.showCard({ tag: 'Primeros pasos', title: `Eres un ${a.n.toLowerCase()}`, text: `${mover}\n${saltar}\n${meta}`, foot: 'El resto de los controles está en «?».' }, true);
      this.bienvenida = true; this.saved.bienvenida = true; this.save();
      return;
    }
    this.showCard({ tag: a.sci, title: `Eres un ${a.n.toLowerCase()}`, text: a.d, foot: 'Cambia de animal con T o en Ajustes, donde también se apagan estas fichas.' }, true);
  }

  // ¿De qué lado del límite está el punto? Rayo hacia el oeste: cruces impares = Argentina.
  _country(x, z) {
    const b = this.border; if (!b) return 'cl';
    let n = 0; const c = b.coords;
    for (let k = 0; k < b.types.length; k++) for (let i = b.offsets[k]; i < b.offsets[k + 1] - 1; i++) {
      const z0 = c[i * 2 + 1], z1 = c[i * 2 + 3];
      if ((z0 > z) !== (z1 > z) && c[i * 2] + ((z - z0) / (z1 - z0)) * (c[i * 2 + 2] - c[i * 2]) < x) n++;
    }
    return n & 1 ? 'ar' : 'cl';
  }

  update(dt, camera) {
    const p = this.player, m = this.m;
    // brújula (cada frame)
    const bearing = ((Math.atan2(Math.sin(p.camYaw), -Math.cos(p.camYaw)) * 180) / Math.PI + 360) % 360;
    // El ancho se lee poco (leerlo después de escribir obliga a recalcular la página) y la cinta se escribe solo si cambia.
    if (this.hudTick - dt <= 0 || !this._ancho) this._ancho = this.tape.parentElement.clientWidth;
    const cinta = Math.round((this._ancho / 2 - (bearing + 180) * 2) * 10);
    if (cinta !== this._cinta) { this._cinta = cinta; this.tape.style.transform = `translateX(${(cinta / 10).toFixed(1)}px)`; }

    // En pantallas chicas el desafío del mirador esconde la ficha: mientras tanto no se le pasa el tiempo.
    const tapada = this.card && (document.body.classList.contains('quiz') || document.body.classList.contains('photo')) && !$('#card').clientHeight; // oculta: su reloj espera
    if (this.card && !tapada) this.cardAge += dt;
    if (this.card && !tapada && this.cardTimer > 0 && (this.cardTimer -= dt) <= 0) this.closeCard();
    if (!this.card && this.queue.length) this.showCard(this.queue.shift(), true);

    if ((this.hudTick -= dt) <= 0) {
      this.hudTick = 0.2;
      const lat = m.core.north - p.z / m.mPerDegLat, lon = m.core.west + p.x / m.mPerDegLon;
      const near = this.labels.nearest(p.x, p.z);
      $('#place-name').textContent = near ? near.name : this.country === 'ar' ? 'Cordillera de Mendoza' : 'Cordillera de Santiago';
      $('#place-street').textContent = (this.streetNames && this.streetNames.current) || '';
      $('#place-meta').textContent = `${fmt(p.y)} m s. n. m. · ${Math.abs(lat).toFixed(3).replace('.', ',')}° S ${Math.abs(lon).toFixed(3).replace('.', ',')}° O`;
      const env = this.env, temp = Math.round(env.temperature(p.y)), line = fmt(Math.round(env.snowLine / 50) * 50);
      const sky = env.storm > 0.4 ? (env.snowingHere ? 'nevando' : `lloviendo (nieva sobre ${fmt(Math.round(env.fallLine / 50) * 50)} m)`) : `nieve sobre ${line} m`;
      $('#place-clima').textContent = `${SEASONS[env.season]} · ${temp} °C · ${sky}`;
      $('#epoca-out').textContent = `${SEASONS[env.season]} · ${env.month}`;
      if (env.auto) { this.epoca.value = env.year; this.saved.year = env.year; }
      if (!env.forceStorm && $('#tormenta').classList.contains('on')) { $('#tormenta').classList.remove('on'); $('#tormenta').textContent = 'Provocar una tormenta'; }
      $('#kmh').textContent = `${fmt(p.speed * 3.6)} km/h${document.body.classList.contains('despejada') ? '' : ` · ${(p.odo / 1000).toFixed(p.odo < 1e5 ? 1 : 0).replace('.', ',')} km${this.saved.estilo ? ' · estilo ' + fmt(this.saved.estilo) : ' recorridos'}`}`;
      const at = $('#attrib'), showAt = !!(this.sat && this.sat.covered); if (at.hidden === showAt) at.hidden = !showAt;
      // Próximo lugar sin visitar, con rumbo y distancia: ayuda a dimensionar cuánto falta de verdad.
      let nextL = null, nd = Infinity;
      for (const l of this.lugares) { if (this.seen.has(l.id)) continue; const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < nd) { nd = d; nextL = l; } }
      const etapa = this.recorrido && this.recorrido.meta; // con el recorrido en marcha, la meta es la etapa
      if (etapa) { nextL = etapa; nd = Math.hypot(etapa.x - p.x, etapa.z - p.z); }
      if (nextL) {
        const brg = ((Math.atan2(nextL.x - p.x, -(nextL.z - p.z)) * 180) / Math.PI + 360) % 360, dir = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(brg / 45) % 8];
        const eta = p.speed > 1 ? nd / p.speed : 0;
        $('#place-next').textContent = `${etapa ? etapa.rotulo : 'Próximo: '}${nextL.n} · ${etapa && nd < 950 ? Math.round(nd / 10) * 10 + ' m' : (nd / 1000).toFixed(nd < 1e4 ? 1 : 0).replace('.', ',') + ' km'} al ${dir}${eta > 5 ? ` · ${eta > 5400 ? (eta / 3600).toFixed(1).replace('.', ',') + ' h' : eta > 90 ? Math.round(eta / 60) + ' min' : Math.round(eta) + ' s'}` : ''}`;
      } else $('#place-next').textContent = '';
      this.nextPlace = nextL;
      // Recarga de la habilidad: el botón se va destapando.
      const st = $('#stam'); st.firstElementChild.style.width = (p.stamina * 100).toFixed(0) + '%'; st.classList.toggle('low', p.stamina < 0.35 && !p.exhausted); st.classList.toggle('out', p.exhausted);
      const cd = Math.max(0, p.abilityReady - performance.now() / 1000), ab = $('#ability');
      ab.classList.toggle('wait', cd > 0); ab.style.setProperty('--cd', (cd / p.animal.ability.cd).toFixed(3));
    }
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.3;
      for (const l of this.lugares) {
        const inside = Math.hypot(l.x - p.x, l.z - p.z) < l.r;
        if (inside && !this.inside.has(l.id)) {
          const first = !this.seen.has(l.id);
          this.showCard({ tag: l.t, title: l.n, text: l.d, foot: first ? `Lugar ${this.seen.size + 1} de ${this.lugares.length} descubierto` : '' });
          if (first) { this.seen.add(l.id); this.refreshGuide(); this.save(); this.audio.play('discover'); }
        }
        inside ? this.inside.add(l.id) : this.inside.delete(l.id);
      }
      if (this.recorrido) this.recorrido.update(0.3);
      const piso = PISOS.findIndex((s) => p.y >= s.min && p.y < s.max);
      if (piso >= 0 && !this.pisos.has(piso) && p.speed < 80) {
        this.pisos.add(piso); this.save();
        this.showCard({ tag: `Piso de vegetación · ${fmt(PISOS[piso].min)}–${PISOS[piso].max > 8000 ? '6.570' : fmt(PISOS[piso].max)} m`, title: PISOS[piso].n, text: PISOS[piso].d });
      }
      // Estaciones y clima: ficha la primera vez que llega cada estación y en la primera tormenta.
      const env = this.env;
      if ((this.seasonDelay -= 0.3) <= 0 && !this.epocas.has(env.season)) {
        this.epocas.add(env.season); this.saved.epocas = [...this.epocas]; this.save();
        this.showCard({ tag: `Estación · ${env.month}`, title: ESTACIONES[env.season].n, text: ESTACIONES[env.season].d });
      }
      const stormy = env.storm > 0.5;
      if (stormy !== this.wasStorm) {
        this.wasStorm = stormy;
        if (stormy) {
          this.toast(`Entra un frente: isoterma 0 °C a ${fmt(Math.round(env.iso0 / 50) * 50)} m`, 4200);
          if (!this.saved.tormenta) { this.saved.tormenta = true; this.save(); this.showCard({ tag: TORMENTA.t, title: TORMENTA.n, text: TORMENTA.d }); }
        } else this.toast('Pasó el frente: mira hasta dónde bajó la nieve', 3600);
      }
      const c = this._country(p.x, p.z);
      if (c !== this.country) { this.country = c; this.toast(c === 'ar' ? 'Cruzaste el límite: estás en Argentina' : 'De vuelta en Chile', 3600); }
      if (p.atEdge && (this.edgeToast -= 0.3) <= 0) { this.edgeToast = 4; this.toast('Fin del área explorable'); }
    }
    if ((this.miniTick -= dt) <= 0) {
      this.miniTick = 0.12;
      // El minimapa es el mismo mientras no se avance ni se gire: entonces se redibuja una vez por segundo.
      const a = Math.round(p.x / 8), b = Math.round(p.z / 8), c = Math.round(p.heading * 30);
      if (a !== this._ma || b !== this._mb || c !== this._mc || ++this._mv >= 8) { this._ma = a; this._mb = b; this._mc = c; this._mv = 0; this.drawMini(); }
      if (!$('#panel-mapa').hidden) this.drawBig(); }
  }

  _arrow(g, x, y, heading, s) {
    g.save(); g.translate(x, y); g.rotate(Math.PI - heading);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.38); g.lineTo(-s * 0.72, s * 0.8); g.closePath();
    g.fillStyle = '#e8b25c'; g.strokeStyle = '#1c1407'; g.lineWidth = s * 0.16; g.fill(); g.stroke(); g.restore();
  }
  drawMini() {
    const cv = this.mini, g = cv.getContext('2d'), img = this.mapImg, p = this.player, m = this.m;
    if (!img.complete || !img.naturalWidth) return;
    const span = 16000, W = cv.width; // metros visibles a lo ancho
    const sx = (v) => (v / m.core.sizeX) * img.naturalWidth, sz = (v) => (v / m.core.sizeZ) * img.naturalHeight;
    g.fillStyle = '#1a1f22'; g.fillRect(0, 0, W, W);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx(p.x - span / 2), sz(p.z - span / 2), sx(span), sz(span), 0, 0, W, W);
    if (this.progress && !this.saved.libre) this.progress.drawFog(g, p.x - span / 2, p.z - span / 2, span, span, 0, 0, W, W);
    for (const l of this.lugares) {
      const x = ((l.x - p.x) / span + 0.5) * W, y = ((l.z - p.z) / span + 0.5) * W;
      if (x < 0 || y < 0 || x > W || y > W) continue;
      g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = this.seen.has(l.id) ? '#e8b25c' : 'rgba(255,255,255,.9)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#1c1407'; g.stroke();
    }
    this._arrow(g, W / 2, W / 2, p.heading, 17);
  }
  drawBig() {
    const cv = this.big, img = this.mapImg, p = this.player, m = this.m;
    if (!img.complete || !img.naturalWidth) return;
    if (cv.width !== 818) { cv.width = 818; cv.height = Math.round((818 * img.naturalHeight) / img.naturalWidth); } // tamaño fijo: los marcadores y textos están pensados para él
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, X = (v) => (v / m.core.sizeX) * W, Z = (v) => (v / m.core.sizeZ) * H;
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
    if (this.progress && !this.saved.libre) this.progress.drawFog(g, 0, 0, m.core.sizeX, m.core.sizeZ, 0, 0, W, H);
    const b = this.border;
    if (b) { // límite internacional
      g.beginPath();
      for (let k = 0; k < b.types.length; k++) for (let i = b.offsets[k]; i < b.offsets[k + 1]; i++) i === b.offsets[k] ? g.moveTo(X(b.coords[i * 2]), Z(b.coords[i * 2 + 1])) : g.lineTo(X(b.coords[i * 2]), Z(b.coords[i * 2 + 1]));
      g.strokeStyle = 'rgba(255,90,70,.9)'; g.lineWidth = 2.5; g.setLineDash([9, 6]); g.stroke(); g.setLineDash([]);
    }
    const u = W / (cv.clientWidth || W); // unidades del lienzo por píxel de pantalla: los textos se leen igual en un teléfono
    g.textBaseline = 'middle';
    for (const l of this.lugares) {
      g.beginPath(); g.arc(X(l.x), Z(l.z), 6, 0, 7); g.fillStyle = this.seen.has(l.id) ? '#e8b25c' : 'rgba(255,255,255,.92)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1c1407'; g.stroke();
    }
    // Nombres, de lo más a lo menos importante; el que se encima con otro no se escribe. Los lugares por descubrir van sin nombre.
    const puestos = [], rotulo = (t, x, y, px, color, dy = 0) => {
      g.font = `600 ${(px * u).toFixed(1)}px system-ui, sans-serif`;
      const w = g.measureText(t).width / 2 + 3 * u, h = px * 0.75 * u, cx = Math.min(W - w, Math.max(w, x)), cy = Math.min(H - h, Math.max(h, y + dy * u));
      for (const [a, b, c, d] of puestos) if (Math.abs(a - cx) < w + c && Math.abs(b - cy) < h + d) return false;
      puestos.push([cx, cy, w, h]); g.textAlign = 'center'; g.lineWidth = 3 * u; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = color;
      g.strokeText(t, cx, cy); g.fillText(t, cx, cy); return true;
    };
    puestos.push([X(p.x), Z(p.z), 9 * u, 9 * u]); // la flecha del jugador
    const meta = this.nextPlace;
    if (meta) { g.beginPath(); g.arc(X(meta.x), Z(meta.z), 9 * u, 0, 7); g.strokeStyle = '#e8b25c'; g.lineWidth = 2.5 * u; g.stroke(); rotulo(meta.n, X(meta.x), Z(meta.z), 12, '#f3c969', 17); }
    rotulo('CHILE', 0.3 * W, 0.06 * H, 11, 'rgba(255,255,255,.8)'); rotulo('ARGENTINA', 0.86 * W, 0.5 * H, 11, 'rgba(255,255,255,.8)');
    for (const l of this.lugares) if (this.seen.has(l.id)) rotulo(l.n, X(l.x), Z(l.z), 11, '#f3c969', 13);
    const peso = (it) => (['San José de Maipo', 'Providencia', 'Ñuñoa', 'La Florida', 'Puente Alto'].includes(it.name) ? 0.5 : it.rank); // las comunas del recorrido principal, antes que las demás
    this.pueblos ??= this.labels.items.filter((it) => !it.far && it.group === 'localidades' && it.rank <= 2 && it.x > 0 && it.z > 0 && it.x < m.core.sizeX && it.z < m.core.sizeZ).sort((a, b2) => peso(a) - peso(b2));
    for (const it of this.pueblos) if (!this.lugares.some((l) => l.n === it.name && this.seen.has(l.id)) && (rotulo(it.name, X(it.x), Z(it.z), it.rank ? 11 : 12.5, '#cdeaf3', -11) || (peso(it) <= 1 && rotulo(it.name, X(it.x), Z(it.z), 11, '#cdeaf3', 12)))) {
      const s = 3.5 * u; g.fillStyle = '#9fd8ea'; g.strokeStyle = '#1c1407'; g.lineWidth = u; g.fillRect(X(it.x) - s, Z(it.z) - s, 2 * s, 2 * s); g.strokeRect(X(it.x) - s, Z(it.z) - s, 2 * s, 2 * s);
    }
    if (this.target) {
      const x = X(this.target.x), y = Z(this.target.z);
      g.beginPath(); g.arc(x, y, 13, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.moveTo(X(p.x), Z(p.z)); g.lineTo(x, y); g.setLineDash([6, 6]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
    }
    this._arrow(g, X(p.x), Z(p.z), p.heading, 15);
  }
}
