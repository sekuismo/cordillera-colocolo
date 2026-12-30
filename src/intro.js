// La introducción: vistas de Santiago con títulos grandes, al ritmo de una canción (intro_guion.js). Se ve sola la primera vez
// que se aprieta Jugar o Modo historia, porque los navegadores no dejan sonar nada antes de un clic, y después desde el menú.
// El reloj es el de la canción: si el equipo se atrasa se pierden cuadros, no el calce. Sin canción, manda el tiempo del juego.
// Mientras corre, main.js no mueve al animal: aquí se pone la cámara, y player.x/z dice alrededor de dónde cargar la ciudad.
import * as THREE from 'three';
import { TOMAS, CORTES, PISTA, EPOCA } from './intro_guion.js';
import { rutaZona } from './poniente.js';

const $ = (s) => document.querySelector(s), RAD = Math.PI / 180;
const lerp = (a, b, k) => a + (b - a) * k, suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HTML = `<div id="cine" role="dialog" aria-label="Introducción" hidden><div id="cine-negro"></div><div id="cine-titulo" aria-live="polite"></div><div id="cine-sombra"></div><button id="cine-salta">Saltar</button></div>`;

export class Intro {
  constructor(j) {
    Object.assign(this, j); // player, env, zones, props, hf, camera, audio, manifest, pone, prepara, input
    this.activa = false; this.t = 0; this.i = -1; this.conAnimal = false; this.pedidas = new Set();
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('../css/intro.css', import.meta.url).href; document.head.appendChild(css); this.css = new Promise((r) => { css.onload = css.onerror = r; });
    document.body.insertAdjacentHTML('beforeend', HTML); this.el = $('#cine'); this.negro = $('#cine-negro'); this.letra = $('#cine-titulo'); this.sombra = $('#cine-sombra');
    $('#cine-salta').addEventListener('click', () => this.salta());
    this.el.addEventListener('pointermove', () => { this.el.classList.add('mueve'); clearTimeout(this._tm); this._tm = setTimeout(() => this.el.classList.remove('mueve'), 1500); });
    addEventListener('keydown', (e) => { // en captura: ningún atajo del juego debe enterarse
      if (!this.activa || e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return;
      e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && ['Escape', 'Enter', 'Space'].includes(e.code)) this.salta();
    }, true);
    const m = this.manifest; this.xz = ([lat, lon]) => [(lon - m.core.west) * m.mPerDegLon, (m.core.north - lat) * m.mPerDegLat];
    this.tomas = TOMAS.map((t) => this._toma(t));
    // Alrededor de qué punto se arman las casas y los árboles de cada toma: uno solo, a medio camino. Las tomas lejanas no los necesitan y
    // adelantan los de la próxima que sí.
    this.tomas.forEach((T) => { const [x, z] = this._foco(T, 0.45); T.centro = { x, z }; }); for (let i = this.tomas.length - 2; i >= 0; i--) if (this.tomas[i].lejos) this.tomas[i].centro = this.tomas[i + 1].centro;
    this._v = new THREE.Vector3(); this._n = new THREE.Vector3(0, 1, 0);
  }
  // Una toma con sus puntos en metros. Las alturas son sobre el suelo de cada punto.
  _toma(t) {
    const P = ([lat, lon, h]) => { const [x, z] = this.xz([lat, lon]); return new THREE.Vector3(x, this.hf.base(x, z) + h, z); };
    if (t.animal?.camina) { const [q0, q1] = t.animal.camina.map((c) => this.xz(c)), L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); return { ...t, q0, q1, L, f: [(q1[0] - q0[0]) / L, (q1[1] - q0[1]) / L] }; }
    if (t.gira) { const [x, z] = this.xz(t.gira.c), y = this.hf.base(x, z); return { ...t, c: new THREE.Vector3(x, y, z) }; }
    const ve = Array.isArray(t.ve[0]) ? t.ve.map(P) : [P(t.ve), P(t.ve)]; return { ...t, p0: P(t.de), p1: P(t.a), v0: ve[0], v1: ve[1] };
  }
  // Dónde está la cámara y a dónde mira en la parte k (0 a 1) de una toma.
  _pose(T, k, pos, ve) {
    if (T.q0) {
      const s = T.animal.sigue, [fx, fz] = T.f, x = lerp(T.q0[0], T.q1[0], k), z = lerp(T.q0[1], T.q1[1], k), y = this.hf.height(x, z), b = lerp(s.atras[0], s.atras[1], k), l = lerp(s.lado[0], s.lado[1], k);
      pos.set(x - fx * b - fz * l, y + lerp(s.alto[0], s.alto[1], k), z - fz * b + fx * l); ve.set(x + fx * s.ve[0], y + s.ve[1], z + fz * s.ve[0]); pos.y = Math.max(pos.y, this.hf.height(pos.x, pos.z) + 0.25); return;
    }
    if (T.gira) {
      const g = T.gira, a = lerp(g.rumbo[0], g.rumbo[1], k) * RAD, r = lerp(g.r[0], g.r[1], k);
      pos.set(T.c.x + Math.sin(a) * r, T.c.y + lerp(g.alto[0], g.alto[1], k), T.c.z - Math.cos(a) * r); ve.set(T.c.x, T.c.y + g.ve, T.c.z);
    } else { pos.lerpVectors(T.p0, T.p1, k); ve.lerpVectors(T.v0, T.v1, suave(0, 1, k)); }
    pos.y = Math.max(pos.y, this.hf.base(pos.x, pos.z) + 1.2);
  }
  // Alrededor de qué punto se carga la ciudad: un poco delante de la cámara.
  _foco(T, k) { const p = new THREE.Vector3(), v = new THREE.Vector3(); this._pose(T, k, p, v); const d = Math.hypot(v.x - p.x, v.z - p.z) || 1, f = Math.min(350, d) / d; return [p.x + (v.x - p.x) * f, p.z + (v.z - p.z) * f]; }

  // --- bajar antes de que haga falta
  async baja() { // la canción: se pide con el menú ya listo
    if (!PISTA || this.pista !== undefined) return; this.pista = null;
    try { const r = await fetch(new URL('../data/musica/' + PISTA.archivo, import.meta.url)); if (!r.ok) throw new Error('HTTP ' + r.status); this.pista = await r.arrayBuffer(); }
    catch (e) { console.warn('[intro] sin canción:', e); }
  }
  _adelanta(T) { // las zonas de la toma que viene quedan en la memoria del navegador, así el corte llega con la ciudad puesta
    const Z = this.zones; if (!T || !Z || navigator.connection?.saveData) return;
    const [x, z] = this._foco(T, 0), S = Z.size, ci = Math.floor(x / S), cj = Math.floor(z / S), l = [];
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (const [hay, tipo, ext] of [[Z.hasBin, 'bin', 'bin'], [Z.hasImg, 'img', 'webp']]) {
      const key = i + '_' + j, u = rutaZona(tipo, `${key}.${ext}`); if (hay.has(key) && !Z.bins.has(key) && !this.pedidas.has(u)) { this.pedidas.add(u); l.push(u); }
    }
    const otra = async () => { for (let u; this.activa && (u = l.shift());) await fetch(new URL(u, import.meta.url), { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {}); };
    otra(); otra();
  }

  // --- partir y terminar
  // Se resuelve cuando terminó o la saltaron. Queda el telón negro puesto: lo saca quien sigue, con abre().
  async ve() {
    const { player: p, env, audio } = this; await this.css;
    this.antes = { animal: p.animal.id, x: p.x, z: p.z, yaw: p.heading, dist: p.camDist, pitch: p.camPitch, hora: env.hour, epoca: env.year, sola: env.auto, despejado: env.despejado };
    this.activa = true; this.t = 0; this.i = -1; this.parte = false; this.t0 = performance.now(); this.fin = CORTES[CORTES.length - 1];
    document.body.classList.add('cine'); this.el.hidden = false; this.negro.style.opacity = 1; this.letra.style.opacity = this.sombra.style.opacity = 0; $('#cine-salta').hidden = false;
    env.auto = false; env.forceStorm = false; env.despejado = true; env.storm = 0; env.setYear(EPOCA); audio.sinMusica = true;
    for (const T of this.tomas) if (T.animal) this.prepara(T.animal.id);
    this._entra(0);
    if (this.pista instanceof ArrayBuffer && audio.ctx) { const b = this.pista; try { this.buf = await audio.ctx.decodeAudioData(b.slice(0)); } catch (e) { console.warn('[intro] canción', e); } }
    return new Promise((r) => { this.lista = r; if (!this.activa) r(); });
  }
  salta() { if (this.activa) this._termina(); }
  _termina() {
    const { player: p, env, audio, antes: a } = this; this.activa = false; this._calla(0.5); audio.sinMusica = false;
    try { localStorage.setItem('cordillera:intro:v1', '1'); } catch { /* sin almacenamiento */ }
    this.negro.style.opacity = 1; this.letra.style.opacity = this.sombra.style.opacity = 0; $('#cine-salta').hidden = true;
    this.pone(null, a.animal); p.teleport(a.x, a.z, a.yaw); p.camDist = a.dist; p.camPitch = a.pitch; p.vx = p.vy = p.vz = p.speed = 0;
    env.setYear(a.epoca); env.setHour(a.hora); env.auto = a.sola; env.despejado = a.despejado; this.props.centro = this.props.otra = this.props.lejana = null; this.props.prisa = 0; if (this.zones) this.zones.otra = null; this.pedidas.clear(); this.buf = null;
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
    if (!this.parte) { // en negro hasta que la primera vista esté puesta, a lo más 6 s
      const t = (performance.now() - this.t0) / 1000, Z = this.zones; this._cuadro(0);
      if (t < 1 || (t < 6 && (Z?.loading.size || (this.pista && !this.buf)))) return;
      this.parte = true; this._suena(); return;
    }
    this._reloj(Math.min(dt, 0.5)); if (this.t >= this.fin) return this._termina();
    let i = this.i; while (i < this.tomas.length - 1 && this.t >= CORTES[i + 1]) i++; if (i !== this.i) this._entra(i);
    this._cuadro((this.t - CORTES[i]) / (CORTES[i + 1] - CORTES[i]));
    if (this.input._pad?.()?.buttons.some((b, n) => (n < 2 || n === 9) && b.pressed)) this.salta(); // A, B o Start
  }
  _entra(i) {
    const T = this.tomas[(this.i = i)], a = T.animal; this.conAnimal = !!a; if (a) this.pone(null, a.id); this.horaT = 0;
    const n = this.letra, w = T.titulo; n.textContent = ''; n.className = '';
    if (w) { if (w.s) { const s = document.createElement('small'); s.textContent = w.s; n.append(s); } for (const [k, x] of (w.enorme ? w.t.split(' ') : [w.t]).entries()) { if (k) n.append(document.createElement('br')); n.append(x); } n.className = (w.lugar === 'centro' ? 'centro ' : '') + (w.enorme ? 'enorme ' : '') + (w.enorme && w.t.includes(' ') ? 'dos' : ''); }
    this.props.centro = T.centro; this.props.otra = (this.tomas.slice(i + 1).find((q) => q.centro !== T.centro) || T).centro; this.props.lejana = (this.tomas.slice(i + 1).find((q) => Math.hypot(q.centro.x - T.centro.x, q.centro.z - T.centro.z) > 4000) || T).centro; // la próxima en otro sector: se baja con más tiempo
    if (this.zones) { this.zones.otra = this.props.lejana; this.zones._v = 99; } this._adelanta(this.tomas[i + 1]);
  }
  _cuadro(k) {
    const T = this.tomas[this.i], { camera: c, player: p, env, hf } = this, v = this._v, dura = CORTES[this.i + 1] - CORTES[this.i], s = k * dura;
    this._pose(T, k, c.position, v); c.up.set(0, 1, 0); c.lookAt(v);
    // En pantallas angostas se abre el ángulo, para que quepa casi lo mismo de ancho.
    const f = lerp(T.fov[0], T.fov[1], k), fov = Math.min(78, Math.max(f, (2 * Math.atan((Math.tan((f * RAD) / 2) * 1.25) / c.aspect)) / RAD)); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    if ((this.horaT -= 1) <= 0) { this.horaT = 8; env.setHour(lerp(T.hora[0], T.hora[1], k)); }
    // El animal, o solo el punto alrededor del cual se carga.
    const a = T.animal; p.vx = p.vy = p.vz = p.speed = 0; p.grounded = true; p.flying = false; p.normal.copy(this._n);
    if (a?.delante) { // vuela delante de la cámara
      const e = c.matrixWorld.elements, l = lerp(a.lado[0], a.lado[1], k), h = lerp(a.alto[0], a.alto[1], k) + 0.25 * Math.sin(s * 0.9);
      p.x = c.position.x - e[8] * a.delante + e[0] * l; p.z = c.position.z - e[10] * a.delante + e[2] * l; p.y = c.position.y - e[9] * a.delante + h; p.heading = Math.atan2(-e[8], -e[10]) + 0.25 * Math.sin(s * 0.5); p.speed = a.v; p.grounded = false; p.flying = true; p.flap = 0.6 * suave(0.5, 0.9, Math.sin(s * 0.8 + 0.6)); p._turn = 0.25 * Math.cos(s * 0.5);
    } else if (a) {
      const { q0, q1, L } = T; p.x = lerp(q0[0], q1[0], k); p.z = lerp(q0[1], q1[1], k); p.y = hf.height(p.x, p.z); p.heading = Math.atan2(q1[0] - q0[0], q1[1] - q0[1]); p.speed = L / dura; p._turn = p.flap = 0;
      const d = 0.6; p.normal.set(hf.height(p.x - d, p.z) - hf.height(p.x + d, p.z), 2 * d, hf.height(p.x, p.z - d) - hf.height(p.x, p.z + d)).normalize();
    } else { [p.x, p.z] = this._foco(T, k); p.y = hf.height(p.x, p.z); p.flap = p._turn = 0; }
    // Telón: abre al partir la toma y cierra antes del corte.
    const primera = this.i === 0, n = T.negro ?? 0.35, sube = primera ? 2.2 : T.golpe ? 0.08 : 0.35; this.negro.style.opacity = this.parte ? Math.max(1 - suave(0, sube, s), suave(dura - n - 0.35, dura - n * 0.4, s)).toFixed(3) : 1;
    this.props.prisa = s < 0.8 ? 16 : 6; // justo tras el corte, en negro, se arma más rápido
    const w = T.titulo; if (!w) { this.sombra.style.opacity = 0; return; }
    const o = suave(w.en, w.en + 0.55 / dura, k) * (w.sale >= 1 ? 1 : 1 - suave(w.sale - 0.6 / dura, w.sale, k)), z = 1 + 0.07 * (k - w.en) + 0.1 * (1 - suave(w.en, w.en + 0.8 / dura, k));
    this.letra.style.opacity = this.parte ? o.toFixed(3) : 0; this.sombra.style.opacity = o.toFixed(3); this.letra.style.transform = `scale(${z.toFixed(4)})`;
  }
}
