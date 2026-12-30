// La introducción: una cinemática de Santiago montada sobre una canción (intro_guion.js): la ciudad, su gente, Juan Chelo y Josefina. Se ve sola la primera vez
// que se aprieta Jugar o Modo historia, porque los navegadores no dejan sonar nada antes de un clic, y después desde el menú.
// El reloj es el de la canción: si el equipo se atrasa se pierden cuadros, no el calce. Sin canción, manda el tiempo del juego.
// Antes de partir se arma todo en negro (_ensaya): el mapa de los sectores, sus casas y árboles, y una pasada por cada toma, para que
// en cámara no aparezca nada de golpe.
// Mientras corre, main.js no mueve al animal: aquí se pone la cámara, y player.x/z dice alrededor de dónde cargar la ciudad.
import * as THREE from 'three';
import { TOMAS, CORTES, FIN, PISTA, EPOCA, FONDO, FUNDE, ZONAS, SECTORES } from './intro_guion.js';
import { Personaje } from './personaje.js';
import { Bici, cosa, material } from './historia_cosas.js';
import { turno } from './turno.js';

const $ = (s) => document.querySelector(s), RAD = Math.PI / 180;
const lerp = (a, b, k) => a + (b - a) * k, suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HTML = `<div id="cine" role="dialog" aria-label="Introducción" hidden><canvas id="cine-antes" width="16" height="9"></canvas><div id="cine-negro"></div><div id="cine-titulo" aria-live="polite"></div><div id="cine-carga" hidden><i></i></div><div id="cine-sombra"></div><button id="cine-salta">Saltar</button></div>`;

export class Intro {
  constructor(j) {
    Object.assign(this, j); // player, env, zones, props, hf, camera, audio, manifest, pone, prepara, input, renderer, speedfx, sat, roadside, ocupado, scene, vida, shadows
    this.activa = false; this.t = 0; this.i = -1; this.conAnimal = false; this.tope = 60000; this.tallados = new Map(); this.corte = 0;
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('../css/intro.css', import.meta.url).href; document.head.appendChild(css); this.css = new Promise((r) => { css.onload = css.onerror = r; });
    document.body.insertAdjacentHTML('beforeend', HTML); this.el = $('#cine'); this.negro = $('#cine-negro'); this.letra = $('#cine-titulo'); this.carga = $('#cine-carga'); this.sombra = $('#cine-sombra'); this.previa = $('#cine-antes'); this.lienzo = this.previa.getContext('2d', { alpha: false }); this.cuerpos = {};
    $('#cine-salta').addEventListener('click', () => this.salta());
    this.el.addEventListener('pointermove', () => { this.el.classList.add('mueve'); clearTimeout(this._tm); this._tm = setTimeout(() => this.el.classList.remove('mueve'), 1500); });
    addEventListener('keydown', (e) => { // en captura: ningún atajo del juego debe enterarse
      if (!this.activa || e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return;
      e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && ['Escape', 'Enter', 'Space'].includes(e.code)) this.salta();
    }, true);
    this.tomas = TOMAS.map((t, i) => this._toma(t, CORTES[i], CORTES[i + 1]));
    this._v = new THREE.Vector3(); this._n = new THREE.Vector3(0, 1, 0);
  }
  _piso(x, z) { return Math.max(this.hf.height(x, z), this.props.veredas?.cota(x, z) ?? -Infinity); }

  // --- Juan Chelo y Josefina, con los mismos cuerpos del modo historia
  _llama() {
    if (this.reparto) return this.reparto; const { env, vida } = this;
    this.reparto = Promise.all([...new Set(TOMAS.flatMap((t) => (t.quienes || []).map((q) => q.id)))].map((id) => {
      const c = new Personaje({ quien: id, env: env.uniforms, uNoche: vida.uNoche, suelo: (x, z) => this._piso(x, z), liviano: vida.viva?.liviano }); c.root.visible = false;
      return c.carga().then(() => { this.cuerpos[id] = c; this.scene.add(c.root); }, (e) => console.warn('[intro] el cuerpo de ' + id, e)); // sin su cuerpo, la toma queda con el puro lugar
    }));
    const luz = { env: env.uniforms, shadowTex: this.shadows.tex, manifest: this.manifest }; this.bici = new Bici(luz); this.banca = cosa('banca', material(luz)); for (const m of [this.bici.root, this.banca]) { m.visible = false; this.scene.add(m); }
    return this.reparto;
  }
  _guarda() { for (const c of Object.values(this.cuerpos)) c.root.visible = false; if (this.bici) this.bici.root.visible = this.banca.visible = false; }
  _actua(T, kt) { // cada uno en su lugar de la toma: el paso sale de lo que avanzan
    this._guarda(); if (!T.quienes) return; const dt = Math.max(0, Math.min(0.1, this.t - (this.tA ?? this.t))); this.tA = this.t;
    if (T.banca) { const [x, z] = T.banca; this.banca.position.set(x, this._piso(x, z), z); this.banca.rotation.set(0, T.quienes[0].yaw * RAD, 0); this.banca.visible = true; }
    for (const q of T.quienes) {
      const c = this.cuerpos[q.id]; if (!c) continue; const D = T.fin - T.ini, dx = q.a ? q.a[0] - q.de[0] : 0, dz = q.a ? q.a[1] - q.de[1] : 0, x = q.a ? q.de[0] + dx * kt : q.p[0], z = q.a ? q.de[1] + dz * kt : q.p[1], yaw = q.a ? Math.atan2(dx, dz) : q.yaw * RAD, v = q.a ? Math.hypot(dx, dz) / D : 0, y = this._piso(x, z);
      const e = { x, y, z, yaw, v, sol: this.vida._sol(x, y + 1, z), visible: true, sentado: !!q.sentado, conversa: !!q.conversa, habla: !!q.habla }; c.viste(0, !q.sentado);
      if (q.bici) { const s = Math.sin(yaw) * 0.5, w = Math.cos(yaw) * 0.5, pend = Math.atan2(this._piso(x + s, z + w) - this._piso(x - s, z - w), 1); this.bici.anda(dt, x, y, z, yaw, v, true, 0, pend); this.bici.root.visible = true; e.bici = { pedal: this.bici.pedal, pend, inclina: 0, partes: this.bici.root.children }; }
      if (this.nueva) for (let n = 0; n < 20; n++) c.paso(0.05, e); c.paso(dt, e); // al entrar ya viene andando
    }
    this.nueva = false;
  }

  // --- el fundido: justo antes de cambiar de toma se guarda la imagen, y encima de la nueva se va apagando
  retrata() { // la llama main.js apenas dibuja el cuadro
    if (!this.activa || !this.parte || this.i >= this.tomas.length - 1 || CORTES[this.i + 1] - this.t > 0.12) return;
    const c = this.renderer.domElement, w = Math.min(1280, c.width), h = Math.round((w * c.height) / c.width), L = this.previa; if (L.width !== w || L.height !== h) { L.width = w; L.height = h; }
    this.lienzo.drawImage(c, 0, 0, w, h); this.guardada = this.i;
  }
  // Una toma con sus alturas (sobre el suelo de cada punto).
  _toma(t, ini, fin) {
    const P = ([x, z, h]) => new THREE.Vector3(x, this.hf.base(x, z) + h, z), [cx, cz] = SECTORES[t.s], T = { ...t, ini, fin, centro: { x: cx, z: cz }, arriba: !t.animal && !t.quienes && (t.gira ? Math.min(...t.gira.h) : Math.min(t.de[2], t.a[2])) >= 100 };
    if (t.animal?.camina) { const [q0, q1] = t.animal.camina, L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); return { ...T, q0, q1, L, f: [(q1[0] - q0[0]) / L, (q1[1] - q0[1]) / L] }; }
    if (t.sigue) { const { de: q0, a: q1 } = t.quienes[0], L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); return { ...T, q0, q1, L, f: [(q1[0] - q0[0]) / L, (q1[1] - q0[1]) / L] }; }
    if (t.gira) { const [x, z] = t.gira.c; return { ...T, c: P([x, z, 0]) }; }
    const ve = Array.isArray(t.ve[0]) ? t.ve.map(P) : [P(t.ve), P(t.ve)]; return { ...T, p0: P(t.de), p1: P(t.a), v0: ve[0], v1: ve[1] };
  }
  // Cuánto del camino lleva la cámara (0 a 1) a los t segundos: a paso parejo, porque las tomas se funden; en la subida acelera.
  _avance(T, t) { const k = Math.min(1, Math.max(0, (t - T.ini) / (T.fin - T.ini))); return T.sube ? 0.35 * k + 0.65 * k ** 2.2 : k; }
  // Dónde está la cámara y a dónde mira en la parte k (0 a 1) de una toma.
  _pose(T, k, pos, ve) {
    if (T.q0) {
      const s = T.sigue || T.animal.sigue, [fx, fz] = T.f, x = lerp(T.q0[0], T.q1[0], k), z = lerp(T.q0[1], T.q1[1], k), y = this._piso(x, z), b = lerp(s.atras[0], s.atras[1], k), l = lerp(s.lado[0], s.lado[1], k);
      pos.set(x - fx * b - fz * l, y + lerp(s.alto[0], s.alto[1], k), z - fz * b + fx * l); ve.set(x + fx * s.ve[0], y + s.ve[1], z + fz * s.ve[0]); pos.y = Math.max(pos.y, this.hf.height(pos.x, pos.z) + 0.25); return;
    }
    if (T.gira) {
      const { g, r: R, h } = T.gira, a = lerp(g[0], g[1], k) * RAD, r = lerp(R[0], R[1], k);
      pos.set(T.c.x + Math.sin(a) * r, T.c.y + lerp(h[0], h[1], k), T.c.z - Math.cos(a) * r); ve.set(T.c.x, T.c.y + T.gira.ve, T.c.z);
    } else { pos.lerpVectors(T.p0, T.p1, k); ve.lerpVectors(T.v0, T.v1, suave(0, 1, k)); }
    pos.y = Math.max(pos.y, this.hf.base(pos.x, pos.z) + 1.2);
  }

  // --- bajar antes de que haga falta
  async baja() { // con el menú ya listo: la canción y el mapa de los sectores quedan en la memoria del navegador
    if (this.bajada) return; await this._pista();
    if (!navigator.connection?.saveData && !this.activa) { this._mapa(true); this.props.prisa = 6; } // el mapa de los sectores se va repartiendo mientras se mira el menú
  }
  _pista() { // una sola bajada a la vez; si falló, la próxima vez se intenta de nuevo
    return (this.bajada ||= (async () => {
      if (PISTA) try { const r = await fetch(new URL('../data/musica/' + PISTA.archivo, import.meta.url)); if (!r.ok) throw new Error('HTTP ' + r.status); this.pista ||= await r.arrayBuffer(); }
      catch (e) { console.warn('[intro] sin canción:', e); this.bajada = null; }
    })());
  }
  // La canción lista para sonar. Si se apretó Jugar antes de que terminara de bajar, la introducción la espera detrás del telón (mueve).
  async _cancion() {
    const vez = (this.vez = {}), { ctx } = this.audio; this.sinCancion = false; let buf = null;
    try { if (!this.pista) await this._pista(); if (!this.pista) await this._pista(); if (this.pista && ctx) buf = await ctx.decodeAudioData(this.pista.slice(0)); } catch (e) { console.warn('[intro] canción', e); }
    if (this.vez === vez && this.activa) { this.buf = buf; this.sinCancion = !buf; }
  }
  // Zonas de datos que tocan los sectores (9 de las 18 que rodean a ZONAS): con ellas se arman las casas y los árboles.
  _mapa(si) {
    const Z = this.zones; if (!Z) return; Z.fija = si ? ZONAS[0] : null; Z.otra = si ? ZONAS[1] : null; Z.solo = null; Z._v = 99; if (!si) return;
    for (const [x, z] of Object.values(SECTORES)) this.roadside.veredas?._pide(x, z); // sin sus veredas, los postes se armarían dos veces
    const S = Z.size, R = 700; Z.solo = new Set(); for (const [x, z] of Object.values(SECTORES)) for (const a of [-R, R]) for (const b of [-R, R]) { const i = Math.floor((x + a) / S), j = Math.floor((z + b) / S); if (Z.hasBin.has(`${i}_${j}`) && ZONAS.some((q) => Math.abs(Math.floor(q.x / S) - i) < 2 && Math.abs(Math.floor(q.z / S) - j) < 2)) Z.solo.add(`${i}_${j}`); }
  }

  // --- el ensayo: se resuelve de a un paso por cuadro, detrás del telón negro
  _listas() { // las zonas de los sectores, bajadas y repartidas
    const { zones: Z, props: P } = this; if (!Z) return true; if (Z.loading.size || this.roadside.veredas?.bajando) return false;
    for (const k of Z.solo) if (!Z.bins.has(k)) return false;
    return !P.jobs?.some((q) => !q.lotes);
  }
  *_ensaya() {
    const P = this.props, L = this.tomas, sect = Object.keys(SECTORES), pasos = sect.length + L.length; let n = 0; const va = () => (this.carga.firstChild.style.transform = `scaleX(${(0.3 + (0.7 * ++n) / pasos).toFixed(3)})`);
    this.carga.firstChild.style.transform = 'scaleX(.08)'; this._pon(0); while (!this._listas()) yield;
    P.otra = P.centro; // con esto props.js no bota las casas de un sector al pasar a otro
    for (const s of sect) { const [x, z] = SECTORES[s]; P.centro = { x, z }; this._donde(P.centro); do yield; while (P.faltan || this.ocupado()); va(); }
    for (const T of [...L].sort((a, b) => sect.indexOf(a.s) - sect.indexOf(b.s))) { // y cada toma, para que lo que se arma según la cámara también esté
      const i = L.indexOf(T); this._pon(i); for (const k of T.fin - T.ini > 1 ? [0.95, 0.02] : [0.02]) { for (let q = 0; q < 3; q++) { this.t = lerp(T.ini, T.fin, k); this._cuadro(); this.corte = 600; this.tardo = 0; yield; if (this.tardo < 600) break; } } va();
    }
    this._pon(0); this.t = 0; for (let q = 0; q < 4 || this.ocupado(); q++) { this._cuadro(); this.corte = 600; yield; }
  }

  // --- partir y terminar
  // Se resuelve cuando terminó o la saltaron. Queda el telón negro puesto: lo saca quien sigue, con abre().
  async ve() {
    const { player: p, env, audio } = this; await this.css;
    this.antes = { animal: p.animal.id, x: p.x, z: p.z, yaw: p.heading, dist: p.camDist, pitch: p.camPitch, hora: env.hour, epoca: env.year, sola: env.auto, despejado: env.despejado };
    this.activa = true; this.t = 0; this.i = -1; this.parte = false; this.t0 = performance.now(); this.fin = FIN;
    document.body.classList.add('cine'); this.el.hidden = false; this.negro.style.opacity = 1; this.letra.style.opacity = this.sombra.style.opacity = 0; $('#cine-salta').hidden = false;
    env.auto = false; env.forceStorm = false; env.despejado = true; env.storm = 0; env.setYear(EPOCA); audio.sinMusica = true;
    for (const T of this.tomas) if (T.animal) this.prepara(T.animal.id);
    this.carga.hidden = false; this.ensayo = this._ensaya(); this._mapa(true); turno.apuro = 12; this.props.prisa = 80; this.roadside.guarda = true; this.satOn = !!this.sat?.on; this.sat?.setEnabled(false); // la foto fina llega de a pedazos por internet: aquí basta la propia
    audio.fondo(0);
    this._cancion(); this.listos = false; this._llama().finally(() => { this.listos = true; });
    return new Promise((r) => { this.lista = r; if (!this.activa) r(); });
  }
  salta() { if (this.activa) this._termina(); }
  _termina() {
    const { player: p, env, audio, antes: a } = this; this.activa = false; this.vida.group.visible = this.vida.activa !== false; this._calla(0.5); this._guarda(); this.previa.style.opacity = 0; audio.sinMusica = false; audio.fondo(1); turno.apuro = 0; this.carga.hidden = true; 
    try { localStorage.setItem('cordillera:intro:v1', '1'); } catch { /* sin almacenamiento */ }
    this.negro.style.opacity = 1; this.letra.style.opacity = this.sombra.style.opacity = 0; $('#cine-salta').hidden = true;
    this.pone(null, a.animal); p.teleport(a.x, a.z, a.yaw); p.camDist = a.dist; p.camPitch = a.pitch; p.vx = p.vy = p.vz = p.speed = 0;
    env.setYear(a.epoca); env.setHour(a.hora); env.auto = a.sola; env.despejado = a.despejado; this.props.centro = this.props.otra = null; this.props.prisa = 0; this._mapa(false); this.ensayo = null; this.roadside.guarda = false; this.tallados.clear(); this.corte = 0; if (this.satOn) this.sat.setEnabled(true); this.buf = null;
    this.lista?.(); this.lista = null;
  }
  // Saca el telón cuando lo de alrededor está puesto (a lo más en `max` segundos).
  abre(max = 8) {
    const t0 = performance.now(), Z = this.zones, mira = () => {
      const t = (performance.now() - t0) / 1000; if (max && (t < 0.7 || (t < max && Z && (Z.loading.size || t < 1.5)))) return setTimeout(mira, 100);
      this.negro.style.transition = this.el.style.transition = 'opacity .6s'; this.el.style.opacity = 0;
      setTimeout(() => { this.el.hidden = true; this.negro.style.transition = this.el.style.transition = this.el.style.opacity = ''; document.body.classList.remove('cine'); }, max ? 600 : 0);
    }; mira();
  }

  // --- la canción
  _suena() {
    const { ctx, master, vol } = this.audio; if (!this.buf || !ctx || !master) return;
    const g = (this.gana = ctx.createGain()), V = PISTA?.vuelta && this.buf.duration > PISTA.vuelta.en ? PISTA.vuelta : null; g.gain.value = Math.min(1, vol.music * 2) * (PISTA?.nivel ?? 1); g.connect(master);
    const toca = (t, desde) => { const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = this.buf; s.connect(v); v.connect(g); s.start(t, desde); return [s, v.gain]; };
    this.ini = ctx.currentTime + 0.05; this.larga = this.buf.duration; const [s, v] = toca(this.ini, 0); this.son = [s];
    if (V) { // la vuelta: la misma canción otra vez desde antes, en el pulso exacto, mientras la primera se apaga
      const t = this.ini + V.en; v.setValueAtTime(1, t); v.linearRampToValueAtTime(0, t + 0.12); s.stop(t + 0.15); this.son.push(toca(t, V.a)[0]); this.larga += V.en - V.a;
    }
  }
  _calla(seg) { if (!this.son) return; const t = this.audio.ctx.currentTime; this.gana.gain.setTargetAtTime(0, t, seg / 4); for (const s of this.son) try { s.stop(t + seg); } catch { /* ya había terminado */ } this.son = null; }
  _reloj(dt) { // el de la canción mientras suena; si no, el del juego
    const c = this.audio.ctx; if (this.son && c.state === 'running' && c.currentTime - this.ini < this.larga) this.t = Math.max(this.t, c.currentTime - this.ini);
    else if (!this.son || c.state === 'running') this.t += dt;
  }

  // --- cada cuadro. dt: segundos de verdad (sin el tope de main.js), para no atrasarse en un equipo lento.
  mueve(dt) {
    if (!this.parte) { // en negro hasta que todo está puesto, a lo más `tope` ms
      if (performance.now() - this.t0 < this.tope && (!this.ensayo.next().done || !this.listos || (!this.buf && !this.sinCancion))) return;
      this.parte = true; this.t = 0; this.i = -1; this.carga.hidden = true; turno.apuro = 0; this.audio.fondo(FONDO); this._suena(); this._entra(0); this._cuadro(); return;
    }
    this._reloj(Math.min(dt, 0.5)); if (this.t >= this.fin) return this._termina();
    let i = this.i; while (i < this.tomas.length - 1 && this.t >= CORTES[i + 1]) i++; if (i !== this.i) this._entra(i);
    this._cuadro();
    if (this.input._pad?.()?.buttons.some((b, n) => (n < 2 || n === 9) && b.pressed)) this.salta(); // A, B o Start
  }
  _donde(c) { const p = this.player; p.x = c.x; p.z = c.z; p.y = this.hf.height(p.x, p.z); }
  _pon(i) { const T = this.tomas[(this.i = i)], a = T.animal; this.nueva = true; this.tA = undefined; this.vida.group.visible = this.gente = !!T.gente; /* sin gente nadie la mueve, y quedaba flotando delante de la cámara */ this.alto = T.arriba; this.conAnimal = !!a; if (a) this.pone(null, a.id); this.horaT = 0; this.props.centro = T.centro; }
  _entra(i) {
    this.funde = this.parte && this.guardada === i - 1 ? CORTES[i] : -9; this.guardada = -1; this._pon(i); this.props.prisa = 1000; this.corte = 160; // en el cuadro del corte se cambia de sector entero: ya está todo calculado
    const w = this.tomas[i].titulo, n = this.letra; n.textContent = ''; n.className = '';
    if (w) { if (w.s) { const s = document.createElement('small'); s.textContent = w.s; n.append(s); } for (const [k, x] of (w.centro ? w.t.split(' ') : [w.t]).entries()) { if (k) n.append(document.createElement('br')); n.append(x); } n.className = (w.centro ? 'centro enorme ' : '') + (w.centro && w.t.includes(' ') ? 'dos' : ''); }
  }
  // Lo que se oye debajo de la canción según la toma (main.js se lo pasa a audio.js): viento en la altura, pájaros de día, grillos de noche
  // y agua en el río. Nada de pasos ni aleteos.
  oye(snd) { const T = this.tomas[Math.max(0, this.i)]; snd.speed = snd.flap = snd.rush = snd.slide = 0; snd.flying = snd.swimming = false; snd.altitude = this.camera.position.y; snd.water = T.agua || 0; }
  _cuadro() {
    const T = this.tomas[this.i], { camera: c, player: p, env, hf } = this, v = this._v, dura = T.fin - T.ini, s = this.t - T.ini, k = this._avance(T, this.t), kt = s / dura;
    this._pose(T, k, c.position, v); c.up.set(0, 1, 0); c.lookAt(v); if (T.rueda) c.rotateZ(lerp(T.rueda[0], T.rueda[1], suave(0, 1, k)) * RAD);
    c.rotateX(0.0007 * Math.sin(this.t * 1.7)); c.rotateY(0.0009 * Math.sin(this.t * 1.1 + 2)); this.speedfx.golpe = 0; // apenas un pulso, como cámara en mano
    // En pantallas angostas se abre el ángulo, para que quepa casi lo mismo de ancho.
    const f = lerp(T.fov[0], T.fov[1], k), fov = Math.min(80, Math.max(f, (2 * Math.atan((Math.tan((f * RAD) / 2) * 1.25) / c.aspect)) / RAD)); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    if ((this.horaT -= 1) <= 0) { this.horaT = 8; env.setHour(lerp(T.hora[0], T.hora[1], kt)); }
    this._actua(T, kt); const F = this.parte ? 1 - suave(0, FUNDE, this.t - this.funde) : 0; this.previa.style.opacity = F.toFixed(3);
    // El animal, o solo el sector alrededor del cual se dibuja.
    const a = T.animal; p.vx = p.vy = p.vz = p.speed = 0; p.grounded = true; p.flying = false; p.normal.copy(this._n);
    if (a?.delante) { // vuela delante de la cámara
      const e = c.matrixWorld.elements, l = lerp(a.lado[0], a.lado[1], k), h = lerp(a.alto[0], a.alto[1], k) + 0.12 * Math.sin(s * 0.9);
      p.x = c.position.x - e[8] * a.delante + e[0] * l; p.z = c.position.z - e[10] * a.delante + e[2] * l; p.y = c.position.y - e[9] * a.delante + h; p.heading = Math.atan2(-e[8], -e[10]) + 0.5; p.speed = 22; p.grounded = false; p.flying = true; p.flap = 0; p._turn = 0.2;
    } else if (a) {
      const { q0, q1, L } = T; p.x = lerp(q0[0], q1[0], k); p.z = lerp(q0[1], q1[1], k); p.y = hf.height(p.x, p.z); p.heading = Math.atan2(q1[0] - q0[0], q1[1] - q0[1]); p.speed = L / dura; p._turn = p.flap = 0;
      const d = 0.6; p.normal.set(hf.height(p.x - d, p.z) - hf.height(p.x + d, p.z), 2 * d, hf.height(p.x, p.z - d) - hf.height(p.x, p.z + d)).normalize();
    } else { this._donde(T.centro); p.flap = p._turn = 0; }
    // Las tomas se funden (arriba). El telón solo se usa al partir y al final.
    const o = !this.i ? 1 - suave(0, 1.2, s) : T.negro ? suave(dura - T.negro, dura - T.negro * 0.4, s) : 0; this.negro.style.opacity = this.parte ? o.toFixed(3) : 1;
    if (this.parte && s > 0.1) this.props.prisa = 0;
    const w = T.titulo; if (!w || !this.parte) { this.letra.style.opacity = this.sombra.style.opacity = 0; return; }
    const y = s - w.en * dura, sale = w.sale >= 1 ? 1 : 1 - suave(w.sale * dura - 0.8, w.sale * dura, s), op = suave(0, w.lento ? 1.6 : 0.8, y) * sale; // aparece de a poco y avanza apenas
    this.letra.style.opacity = op.toFixed(3); this.sombra.style.opacity = (op * 0.8).toFixed(3); this.letra.style.transform = `scale(${(1 + 0.012 * Math.max(0, y)).toFixed(4)})`;
  }
}
