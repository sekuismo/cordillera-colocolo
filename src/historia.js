// Modo historia: se entra desde su botón en el menú y se juega como Juan Chelo, a pie, en bici y en micro. El modo libre no cambia:
// al entrar se anota cómo estaba (animal, marcha, hora, estación) y al salir se deja igual. Se baja recién al apretar el botón.
// Aquí va lo común a todas las misiones: quién se mueve, los diálogos, el objetivo, el reloj, el mapa chico, perder y volver a intentar.
// Cada misión son varias partes (historia_m1.js) y lo que se dice va en historia_textos.js. El avance se guarda en una clave propia.
import * as THREE from 'three';
import { M1 } from './historia_m1.js';
import { M2 } from './historia_m2.js';
import { M3 } from './historia_m3.js';
import { M4 } from './historia_m4.js';
import { Guia, Sigilo } from './historia_sigilo.js';
import { TEXTOS } from './historia_textos.js';
import { QUIEN, persona, material, cosa, auto, Bici, Micro, POSE } from './historia_cosas.js';
import { Personaje, TIENE_CUERPO } from './personaje.js';

const STORE = 'cordillera:historia:v1', $ = (s) => document.querySelector(s), MISIONES = [M1, M2, M3, M4], DATOS = {};
const ROPA = { juanchelo_calle: 1, juanchelo_nuevo: 2 }; // qué lleva puesto (personaje.js); si no, el uniforme
const LICEO = 'Liceo Arturo Cóndor'; // nombre inventado: en la historia, el colegio de verdad no aparece con el suyo
const enAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mts = (m) => (m < 950 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
const seg = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Lo mismo que lee player.js de un animal. persona: no hace piruetas; cuerpo: ancho para no chocar con la gente.
const COMUN = { persona: true, cuerpo: 0.55, scale: 2.35, airJumps: 0, climb: 1.1, slip: 1.3, hard: 99, crash: 99, lethal: 999, stam: { run: 0, climb: 0, rec: 1 }, ability: { n: '', d: '', cd: 0, dur: 0 }, corto: 'Juan Chelo', n: 'Juan Chelo' };
const APIE = { ...COMUN, id: 'juanchelo', speeds: [1.5, 3.4, 5.6, 5.6, 5.6], jump: 5.6, camDist: 4.6, largo: 0.3, mov: { giro: 9, arranque: 2, freno: 2, aire: 0.4 } };
const ENBICI = { ...COMUN, id: 'enbici', ruedas: true, speeds: [3, 5.8, 9, 9, 9], jump: 4.2, camDist: 5.6, largo: 0.62, mov: { giro: 3.4, arranque: 0.8, freno: 1.6, aire: 0.2 } };

// Camioneta: maneja como la bici, más ancha y más rápida. rapido: la velocidad al apurarse (Mayúsculas, o su botón en el teléfono).
const MANEJA = { ...COMUN, id: 'maneja', ruedas: true, cuerpo: 0.95, speeds: [5, 9, 13, 13, 13], jump: 0, camDist: 8.5, largo: 0.9, mov: { giro: 2.6, arranque: 0.55, freno: 1.3, aire: 0.2 } };
const RAPIDO = new Map([[ENBICI, [9, 14, 'Pedalear fuerte']], [MANEJA, [13, 20, 'Acelerar a fondo']]]);

const HTML = `<div id="h-mision" role="status"><b id="h-objetivo"></b><span id="h-datos"></span><span id="h-reloj"></span><span id="h-ojo" hidden><i></i></span></div>
<button id="h-accion" hidden><kbd>F</kbd><b></b></button><button id="h-salta" hidden>Saltar el viaje</button><button id="h-fuerte" aria-pressed="false" hidden><kbd>Shift</kbd><b></b></button>
<div id="h-dice" hidden><div aria-live="polite"><b></b><p></p></div><button aria-label="Seguir">▶</button></div>`;
const FUERA = `<div id="h-telon" hidden><span></span><b></b></div><div id="h-titulo" aria-hidden="true" hidden><b>Santiago<br>Salvaje</b></div>
<div id="h-fin" role="dialog" aria-modal="true" aria-labelledby="h-fin-t" hidden><div><h2 id="h-fin-t"></h2><p></p><button data-h="otra"></button><button data-h="nuevo" hidden>Empezar de nuevo</button><button data-h="menu">Volver al menú</button><nav aria-label="Elegir misión" hidden></nav></div></div>
<div id="h-tienda" role="dialog" aria-modal="true" aria-labelledby="h-tienda-t" hidden><div><h2 id="h-tienda-t"></h2><p aria-live="polite"></p><div id="h-fajo"><span>El fajo</span><i><b></b></i></div><ul></ul><button data-sale></button></div></div>`;

export class Historia {
  constructor(j) {
    Object.assign(this, j); // ui, labels, player, input, audio, env, hf, vida, props, equip, zones, scene, camera, manifest, shadows, pone
    this.pasado = { hechas: [], mejor: {} }; try { Object.assign(this.pasado, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* sin almacenamiento: se juega igual */ }
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('../css/historia.css', import.meta.url).href; document.head.appendChild(css); this.css = new Promise((r) => { css.onload = css.onerror = r; });
    $('#hud').insertAdjacentHTML('beforeend', HTML); $('#hud').insertAdjacentHTML('afterend', FUERA);
    $('#h-accion').addEventListener('click', () => { this.accionar(); $('#c').focus(); }); $('#h-dice').addEventListener('click', () => { this.pasaDialogo(); $('#c').focus(); });
    $('#h-salta').addEventListener('click', () => { this.saltaViaje(); $('#c').focus(); });
    $('#h-fin').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const h = b.dataset.h; if (h === 'menu') this.ui.alMenu(); else if (h === 'nuevo') this.empieza(this.mision, 0); else if (b.dataset.m) this.empieza(MISIONES[+b.dataset.m], 0); else if (this.prox) this.empieza(this.prox, 0); else this.empieza(this.mision, this.otra, this.perdio); });
    $('#h-tienda').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this._compra(b); });
    $('#h-fuerte').addEventListener('click', () => { this.fuerte = !this.fuerte; $('#c').focus(); });
    // Enter hace lo mismo que F. Con el control: X es la acción y A sigue los diálogos y elige.
    const { input } = this; input.on('Enter', () => { if (this.activa && document.activeElement?.tagName !== 'BUTTON') this.boton(); });
    const enFin = (f, k) => { const antes = input.handlers[k]; input.on(k, () => { if (this.activa && this._panel()) f(); else if (this.activa && k === 'PadA' && this.lineas) this.pasaDialogo(); else antes?.(); }); };
    const mueve = (d) => { const l = [...this._panel().querySelectorAll('button:not([hidden], :disabled)')], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); };
    enFin(() => (this._panel().contains(document.activeElement) ? document.activeElement : this._panel().querySelector('button:not([hidden], :disabled)')).click(), 'PadA'); enFin(() => mueve(1), 'PadDown'); enFin(() => mueve(-1), 'PadUp');
    this.yo = persona('juanchelo'); this.actores = { juanchelo: this.yo }; const luz = { env: this.env.uniforms, shadowTex: this.shadows.tex, manifest: this.manifest }; this.bici = new Bici(luz); this.mat = material(luz); this.cosas = {};
    this.mia = new THREE.Group(); // main.js le pone y le saca la visibilidad en primera persona
    this.modelo = { root: this.mia, shade: { value: 1 }, update: (dt, t, s) => this._cuerpo(dt, s) };
    this.lienzo = document.createElement('canvas'); this.lienzo.width = this.lienzo.height = 900; this.activa = false; this.dt = 0;
    this.mudo = { move: { x: 0, y: 0 }, boost: false, jumpHeld: false, descend: false, lastLook: 0, pointers: input.pointers };
  }

  _panel() { return ['#h-fin', '#h-tienda'].map($).find((e) => !e.hidden); }

  // ---------- entrar y salir ----------
  entra() {
    const { player: p, env, vida, ui } = this;
    this.antes = { animal: p.animal.id, nivel: p.level, libre: p.free, zoom: p.camDist / p.animal.camDist, pitch: p.camPitch, hora: env.hour, epoca: env.year, sola: env.auto, vida: vida.activa };
    this.activa = true; ui.historia = this; ui.started = true; document.body.classList.add('historia'); ui.queue.length = 0; ui.closeCard();
    p.free = true; p.tope = 2; env.auto = false; env.forceStorm = false; env.despejado = true; for (const k in this.labels.enabled) if (k !== 'calles') this.labels.setLayer(k, false); // solo los nombres de las calles
    if (!vida.activa) vida.pon(true);
    vida.elenco.push(this.yo); this.scene.add(this.bici.root); this.guia = new Guia(this); this._liceo(true);
    // Si dejó una misión a medias, pregunta si sigue desde ahí.
    const va = this.pasado.va, m = va && MISIONES.find((q) => q.id === va[0]); this.mision = m || MISIONES[0];
    if (m && va[1] < m.partes.length && (va[1] > 0 || m !== MISIONES[0])) { this._limpia(); this.pone(this.modelo, APIE); this.bici.root.visible = false; this._letrero(m.numero, ''); this.otra = va[1]; this.perdio = false; this.prox = null; this._fin(m.numero, `Quedaste en «${m.partes[va[1]].n}».`, 'Seguir desde ahí', va[1] > 0, true); }
    else if (this.pasado.hechas.length) { this._limpia(); this.pone(this.modelo, APIE); this.bici.root.visible = false; this._letrero('Modo historia', ''); this.prox = MISIONES[0]; this._fin('Modo historia', 'La historia de Juan Chelo, desde el principio o desde la misión que quieras.', 'Empezar', false, true); } else this.empieza(this.mision, 0);
  }
  sale() {
    const { player: p, env, vida, ui, antes: a } = this; this._limpia(); this.activa = false; ui.historia = null; document.body.classList.remove('historia');
    vida.elenco.length = 0; for (const c of this.cuerpos?.values() || []) c.root.visible = false; this.scene.remove(this.bici.root); this.guia.quita(); this._liceo(false); $('#h-telon').hidden = $('#h-fin').hidden = $('#h-tienda').hidden = true;
    p.tope = 4; p.free = a.libre; this.pone(null, a.animal); p.camDist = p.animal.camDist * a.zoom; p.camPitch = a.pitch; ui.setLevel(a.nivel, false);
    env.setHour(a.hora); env.setYear(a.epoca); env.auto = a.sola; env.despejado = false; for (const c of document.querySelectorAll('[data-layer]')) if (c.dataset.layer in this.labels.enabled) this.labels.setLayer(c.dataset.layer, c.checked);
    if (!a.vida) vida.pon(false); this.faro = null;
  }
  // El colegio de la historia usa un edificio real de la zona, pero con otro nombre en el letrero.
  async _liceo(on) {
    const e = this.equip; if (!e) return; await e.indice; await e.zona('2_12'); if (on !== this.activa) return; let n = 0;
    for (const l of e.celdas.values()) for (const o of l) { if (!o.n || Math.hypot(o.x - 12115, o.z - 50570) > 140) continue; const v = on ? LICEO : o.verdadero; if (on && !o.verdadero) o.verdadero = o.n; if (v && o.n !== v) { o.n = v; o.cerca = o.lejos = o.paso = null; n++; } }
    if (n) { e.obra = null; e.cambios++; }
  }
  _letrero(chico, grande) { const T = $('#h-telon'); T.querySelector('span').textContent = chico; T.querySelector('b').textContent = grande; T.hidden = false; T.classList.remove('sale'); clearTimeout(this._tt); }
  _abre() { const T = $('#h-telon'); T.classList.add('sale'); clearTimeout(this._tt); this._tt = setTimeout(() => { T.hidden = true; }, 700); }
  _cargando() { const Z = this.zones; return Z && (Z.loading.size || Z.queue.length || this.props.jobs?.length); }
  async empieza(mision, parte = 0, repite = false) {
    this._limpia(); this.mision = mision; this.parte = parte; this.repite = !!repite; this.prox = null; $('#h-fin').hidden = true; const vez = (this.vez = {}), P = mision.partes[parte];
    this._letrero(mision.numero, P.n); this.personaje('juanchelo'); this.bici.root.visible = false;
    this.env.setHour(P.hora); this.env.setYear(mision.epoca); this.montado = false; this.pone(this.modelo, APIE); this.ui.setLevel(2, false);
    try { this.datos = Object.assign({}, ...(await Promise.all(mision.datos.map((f) => (DATOS[f] ||= fetch(new URL(`../data/historia/${f}.json`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch((e) => { delete DATOS[f]; throw e; })))))); await this.css; }
    catch (e) { console.warn('[historia]', e); if (this.activa && this.vez === vez) this.ui.alMenu(); return; }
    if (!this.activa || this.vez !== vez) return; // salió o empezó de nuevo mientras bajaba
    this.guion = P.pasos(this); this._sigue();
  }
  _limpia() {
    this.guion = this.espera = this.lineas = this.meta = this.ruta = this.faro = this.viaje = this.llamada = null; this.cola = this.tomaV = this.banco = this.siren = this.golpe = this.hilo = null; this.sigilo?.quita(); this.sigilo = this.caza = null; $('#h-ojo').hidden = $('#h-tienda').hidden = true; this.fuerte = false; this.quieto = false; this.queda = null; this.gira = null; this.fueViaje = false; this.t = 0;
    this.vida.elenco.length = this.activa ? 1 : 0; this.vida.autos.propios.length = 0; this.bus = this.patru = this.coche = null; this.oculto = false; for (const k in this.cosas) this.quitaCosa(k); $('#h-titulo').hidden = true; $('#h-fuerte').hidden = true; document.body.classList.remove('toma'); clearTimeout(this._tt);
    for (const s of ['#h-accion', '#h-dice', '#h-salta']) $(s).hidden = true; $('#h-objetivo').textContent = $('#h-datos').textContent = $('#h-reloj').textContent = ''; $('#h-reloj').className = ''; document.body.classList.remove('viaje');
  }
  _sigue() {
    const r = this.guion.next(); if (!r.done) { this.espera = r.value; return; }
    if (this.parte + 1 >= this.mision.partes.length) return this._gana();
    this.pasado.va = [this.mision.id, this.parte + 1]; this._anota(); this.empieza(this.mision, this.parte + 1);
  }
  _anota() { try { localStorage.setItem(STORE, JSON.stringify(this.pasado)); } catch { /* sin almacenamiento */ } }

  // ---------- lo que usan las misiones ----------
  junto(p, yaw, adelante, derecha) { return [p[0] + Math.sin(yaw) * adelante - Math.cos(yaw) * derecha, p[1] + Math.cos(yaw) * adelante + Math.sin(yaw) * derecha]; }
  suelo(x, z) { return Math.max(this.hf.height(x, z), this.props.veredas?.cota(x, z) ?? -Infinity); }
  persona(id, p, yaw) { const g = persona(id, p[0], p[1], yaw); this.vida.elenco.push(g); return g; }
  pon(p, yaw) { this.player.teleport(p[0], p[1], yaw); this.player.camPitch = 0.16; }
  dejaBici(p, yaw) { this.bici.deja(p[0], this.suelo(p[0], p[1]), p[1], yaw); this.biciEn = p; }
  escena(yaw, d) { this.player.camYaw = yaw; this.player.camPitch = 0.05; this.player.camDist = d; this.gira = null; this.trasEscena = true; }
  // Pantalla negra con el título hasta que lo de alrededor esté puesto (a lo más 15 s).
  telon() {
    this.quieto = true; const Z = this.zones, t0 = performance.now(); // con el reloj de verdad: en un equipo lento no espera de más
    return () => { const t = (performance.now() - t0) / 1000; if (t < 2.2 || (t < 15 && Z && (this._cargando() || t < 3.5))) return false; this._abre(); this.quieto = false; return true; };
  }
  // Corte: se va a negro, pasa `hace` y vuelve cuando el lugar está puesto.
  corte(texto, hace) {
    const t0 = performance.now(); let hecho = false; this._letrero('', ''); $('#h-telon span').textContent = texto; this.quieto = true; this.cola = null;
    return () => { const t = (performance.now() - t0) / 1000; if (!hecho) { if (t < 0.8) return false; hecho = true; hace(); this.quieto = true; return false; } if (t < 2.4 || (t < 14 && this._cargando())) return false; this._abre(); this.quieto = false; return true; };
  }
  // Se va a negro de golpe, sin letras, y se queda así `s` segundos.
  negro(s, hace) { this._letrero('', ''); this.cola = null; this.quieto = true; this.tomaV = null; document.body.classList.remove('toma'); hace(); return this.pausa(s); }
  pausa(s) { return () => (s -= this.dt) <= 0; }
  cerca(p, r) { return dist([this.player.x, this.player.z], p) < r; }
  libera() { this.quieto = false; this.mira = null; }
  marcha(n) { this.ui.setLevel(n, false); }
  // Quién se mueve: Juan Chelo u otro.
  personaje(id) { const g = (this.actores[id] ||= persona(id)); g.pose = undefined; this.yo = this.vida.elenco[0] = g; }
  // Un auto. quieto: solo queda puesto ahí; si no, lo maneja el jugador.
  maneja(mod, p, yaw, quieto = false) {
    const g = (this.coche = auto(this.vida, mod, p[0], p[1], yaw)); g.y = this.suelo(p[0], p[1]); g.manda = g.mio = !quieto; if (quieto) { g.v = 0; g.chocado = true; return; }
    this.pone(this.modelo, MANEJA); this.ui.setLevel(2, false); this.pon(p, yaw); this.player.camPitch = 0.2;
  }
  // El choque: se pierde el control y el auto queda contra el poste.
  choca(p, yaw) { const g = this.coche; this.quieto = true; this.golpe = 0.7; g.manda = false; g.x = p[0]; g.z = p[1]; g.fx = Math.sin(yaw); g.fz = Math.cos(yaw); g.y = this.suelo(g.x, g.z); g.v = 0; g.chocado = true; this.player.vx = this.player.vz = 0; this.pon(p, yaw); this.audio.play('boom'); this.audio.play('tumble'); this.cola = null; }
  dejaAuto() { const g = this.coche, y = Math.atan2(g.fx, g.fz); g.mio = false; this.pone(this.modelo, APIE); this.ui.setLevel(2, false); this.pon(this.junto([g.x, g.z], y, 0.3, -1.9), y); this.quieto = false; }
  patrulla(linea, desde) { this.patru = new Micro(this.vida, linea, 'patrulla'); this.patru.pon(Math.max(6, desde)); this.balizas(this.patru.g); return this.patru; }
  balizas(g) { this.luces = g; for (const k of ['roja', 'azul']) this.cosa(k, [g.x, g.z], 0); }
  sirena(fuerza) { this.siren = fuerza ? { f: fuerza, t: 0 } : null; }
  // Cosas sueltas (historia_cosas.js): el bolso, un escaño.
  cosa(nombre, p, yaw = 0) { const m = (this.cosas[nombre] ||= cosa(nombre, this.mat)); if (!m.parent) this.scene.add(m); m.visible = true; m.lleva = m.vuela = null; if (p) { m.position.set(p[0], this.suelo(p[0], p[1]), p[1]); m.rotation.set(0, yaw, 0); } return m; }
  // Alguien que va detrás de uno, por donde uno pasó: `a` metros más atrás. atrapa: si llega, se pierde.
  sigue(g, a, v, atrapa = false) { this.hilo = [[g.x, g.z]]; g.tras = { a, v }; g.va = null; g.fijo = true; if (atrapa) this.caza = g; }
  sueltaA(g, P, v) { g.tras = null; if (this.caza === g) this.caza = null; if (P) this.camina(g, P, v); }
  piola(guardias) { this.sigilo = new Sigilo(this, guardias); $('#h-ojo').hidden = false; return this.sigilo; }
  finPiola() { this.sigilo?.quita(); this.sigilo = null; $('#h-ojo').hidden = true; }
  // Una tienda: [{ id, n, d, dice }]. Se sale con todo lo de `falta` comprado. No se dice cuánta plata queda; el fajo se va achicando.
  tienda(titulo, lista, falta, fin) {
    const T = $('#h-tienda'); this.quieto = true; this.cola = null; this.compras = new Set(); this.oferta = { lista, falta }; T.querySelector('h2').textContent = titulo; T.querySelector('p').textContent = 'Elige a qué tienda entrar.'; T.querySelector('ul').innerHTML = lista.map((o) => `<li><button data-c="${o.id}"><b>${o.n}</b><span>${o.d}</span></button></li>`).join('');
    const S = T.querySelector('[data-sale]'); S.textContent = fin; S.disabled = true; T.querySelector('#h-fajo b').style.width = '100%'; T.hidden = false; this.ui.toggle(null); T.querySelector('li button').focus({ preventScroll: true }); return () => T.hidden;
  }
  _compra(b) {
    const T = $('#h-tienda'), { lista, falta } = this.oferta; if (b.dataset.sale !== undefined) { T.hidden = true; this.quieto = false; $('#c').focus(); return; }
    const o = lista.find((q) => q.id === b.dataset.c); if (this.compras.has(o.id)) return; this.compras.add(o.id); b.setAttribute('aria-disabled', true); b.classList.add('ya'); this.audio.play('gear'); this.audio.play('ui');
    T.querySelector('p').textContent = o.dice; T.querySelector('#h-fajo b').style.width = `${Math.max(6, 100 - this.compras.size * 15)}%`; T.querySelector('[data-sale]').disabled = !falta.every((k) => this.compras.has(k));
  }
  sacude(s) { this.golpe = s; this.audio.play('tumble'); }
  quitaCosa(nombre) { const m = this.cosas[nombre]; if (m) { m.visible = false; m.lleva = m.vuela = null; m.parent?.remove(m); } }
  // quien: alguien del elenco; si no, Juan Chelo. El bolso va en la mano; las mochilas de camping, a la espalda.
  lleva(nombre = 'bolso', quien = null) { const m = this.cosa(nombre); m.vuela = null; m.lleva = quien || true; }
  tira(p) { const m = this.cosas.bolso, q = this.player; m.lleva = null; m.vuela = { a: [q.x, q.y + 1, q.z], b: [p[0], this.suelo(p[0], p[1]), p[1]], t: 0 }; this.audio.play('jump'); }
  sienta(p, yaw) { this.pon(p, yaw); this.quieto = true; this.mira = null; this.banco = { p, yaw }; }
  // Espera a toparse con alguien del camino. Si uno se fue por otro lado y ya está por llegar, ese alguien aparece detrás.
  topa(g, r, meta) { return () => { const p = [this.player.x, this.player.z]; if (dist(p, [g.x, g.z]) < r) return true; if (dist(p, meta) > 14) return false; const q = this.junto(p, this.player.heading, -3.2, 0.6); g.x = q[0]; g.z = q[1]; g.va = null; return true; }; }
  camina(g, P, v) { g.va = { P: P.slice(), v }; }
  // Lo que va pensando mientras anda: de a una, con aire entre medio, sin detener nada. Se corta al empezar un diálogo.
  piensa(escena, en = 0) { this.cola = this._lineas(escena); this.aire = en; }
  // Cámara de cine: de un punto a otro ([x, z, alto sobre el suelo]), mirando a otro. Termina sola; la siguiente la reemplaza.
  toma(o) { let y = null; const al = (p) => new THREE.Vector3(p[0], (y ??= this.suelo(o.mira[0], o.mira[1])) + p[2], p[1]); const v = (this.tomaV = { de: al(o.de), a: al(o.a), m0: al(o.mira), m1: al(o.miraA || o.mira), seg: o.seg, fov: o.fov || 55, t: 0 }); this.quieto = true; this.objetivoFuera(); document.body.classList.add('toma'); return () => v.t >= v.seg; }
  objetivoFuera() { this.meta = this.ruta = this.faro = null; for (const s of ['#h-objetivo', '#h-datos', '#h-reloj']) $(s).textContent = ''; }
  titulo(en) { this.tituloEn = en; }
  // fina: un paso angosto, se sigue punto por punto en vez de buscar el más cercano (que puede estar al otro lado de una reja).
  _pasa(a, b) { const n = Math.ceil(dist(a, b) / 0.4), P = this.player; for (let i = 1; i < n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, c = P.collide(x, z, this.hf.height(x, z)); if (Math.hypot(c[0] - x, c[1] - z) > 0.05) return false; } return true; } // si se llega derecho, sin muros en medio
  // fina: un camino entre muros, que se sigue punto a punto desde el más cercano al que se llega derecho.
  objetivo(texto, p, ruta = null, fina = false) { this.fina = 0; if (fina) { const y = [this.player.x, this.player.z]; let k = -1; ruta.forEach((q, i) => { if ((k < 0 || dist(y, q) < dist(y, ruta[k])) && this._pasa(y, q)) k = i; }); this.fina = Math.max(k, 0) + 1; } $('#h-objetivo').textContent = texto; this.meta = p; this.ruta = ruta; this.t = 0; this.faro = p && { x: p[0], z: p[1], y: this.suelo(p[0], p[1]) }; this.ui.miniTick = 0; this.ui._mv = 99; this.audio.play('ui'); }
  llega(p, r) { return () => dist([this.player.x, this.player.z], p) < r; }
  accion(texto, p, r) {
    let hecho = false; const B = $('#h-accion'); B.querySelector('b').textContent = texto; B.querySelector('kbd').textContent = this.ui.mando === 'control' ? 'X' : 'F'; this.llamada = null;
    return () => { const cerca = dist([this.player.x, this.player.z], p) < r; B.hidden = !cerca || !!(this.lineas && this.parado); this.llamada = cerca ? () => { hecho = true; } : null; if (!hecho) return false; B.hidden = true; this.llamada = null; this.audio.play('ui'); return true; };
  }
  _lineas(escena) { return TEXTOS[this.mision.id][escena].map((l, i) => ({ quien: l[0], dice: l[1], fono: l[2] === 1, piensa: l[2] === 2, voz: `${this.mision.id}/${escena}/${i}` })); }
  dice(escena, quieto = true) { this.cola = null; this._habla(this._lineas(escena), quieto); return () => !this.lineas; }
  reloj(s, texto) { this.queda = s; this.textoReloj = texto; }
  paraReloj() { this.sobra = this.queda; this.queda = null; $('#h-reloj').textContent = ''; }
  monta(si) {
    const p = this.player, x = p.x, z = p.z; this.montado = si; this.fuerte = false; const zoom = p.camDist / p.animal.camDist; this.pone(this.modelo, si ? ENBICI : APIE); p.camDist = p.animal.camDist * Math.min(1.4, Math.max(0.8, zoom)); this.ui.setLevel(2, false);
    if (si) { const b = this.biciEn; this.pon(b, this.bici.yaw); } else this.dejaBici([x - Math.cos(p.heading) * 0.9, z + Math.sin(p.heading) * 0.9], p.heading);
  }
  frena(p) { this.quieto = true; this.mira = p; this.gira = Math.atan2(p[0] - this.player.x, p[1] - this.player.z) + 0.75; } // se detiene, lo mira, y la cámara se abre para ver a los dos
  micro(linea, tipo = null, ruta = undefined) { this.bus = new Micro(this.vida, linea, tipo, ruta); if (tipo) this.bus.g.pres = 1; return this.bus; }
  sube(m, hasta) { this.oculto = true; this.viaje = { m, hasta, d: 14 }; this.fueViaje = false; $('#h-salta').hidden = false; document.body.classList.add('viaje'); this.player.camPitch = 0.2; this.faro = null; }
  baja(p, yaw) { this.oculto = false; this.viaje = null; $('#h-salta').hidden = true; document.body.classList.remove('viaje'); this.pone(this.modelo, APIE); this.ui.setLevel(2, false); this.pon(p, yaw); }
  saltaViaje() { const v = this.viaje; if (!v || this.salto || v.hasta - v.m.g.s < 60) return; $('#h-salta').hidden = true; const T = $('#h-telon'); this.salto = true; T.querySelector('span').textContent = ''; T.querySelector('b').textContent = ''; T.hidden = false; T.classList.remove('sale'); v.m.pon(Math.max(v.m.g.s, v.hasta - 55)); const t0 = performance.now();
    this.tapa = () => { const t = (performance.now() - t0) / 1000; if (t < 1 || (t < 12 && this._cargando())) return; this._abre(); this.tapa = null; this.salto = false; }; }

  // ---------- diálogos ----------
  _habla(lineas, quieto) { this.lineas = lineas; this.li = -1; this.parado = quieto; if (quieto) this.quieto = true; this.pasaDialogo(); }
  pasaDialogo() {
    if (!this.lineas) return; const caja = $('#h-dice'), l = this.lineas[++this.li];
    if (!l) { this.lineas = null; caja.hidden = true; if (this.parado) { this.quieto = !!this.banco; this.mira = null; if (this.trasEscena) { this.trasEscena = false; this.gira = this.player.heading; } } return; }
    caja.hidden = false; caja.classList.toggle('fono', l.fono); caja.classList.toggle('piensa', l.piensa); caja.querySelector('b').textContent = l.fono ? `Mensaje de ${l.quien}` : l.quien; caja.querySelector('p').textContent = l.dice; if (l.fono) this.audio.play('ui');
    this.lee = this.voz?.(l.voz) || 1.8 + l.dice.length * 0.062; // cuando haya voces: `voz` la hace sonar y devuelve cuánto dura
  }
  boton() { const T = $('#h-telon'); if (this._panel() || (!T.hidden && !T.classList.contains('sale'))) return; if (this.lineas && (this.parado || !this.llamada)) this.pasaDialogo(); else this.accionar(); }
  accionar() { this.llamada?.(); }

  // ---------- terminar ----------
  _fin(titulo, texto, otra, nuevo = false, elige = false) {
    const F = $('#h-fin'); F.querySelector('[data-h="nuevo"]').hidden = !nuevo; this.quieto = true; this.espera = this.lineas = this.faro = null; this.cola = this.siren = null; $('#h-dice').hidden = $('#h-accion').hidden = true; F.querySelector('h2').textContent = titulo; F.querySelector('p').textContent = texto; F.querySelector('[data-h="otra"]').textContent = otra; const L = F.querySelector('nav'), h = this.pasado.hechas, hay = MISIONES.filter((m, i) => !i || h.includes(m.id) || h.includes(MISIONES[i - 1].id)); L.hidden = !elige || hay.length < 2; L.innerHTML = '<span>Elegir misión</span>' + hay.map((m, i) => `<button data-m="${i}"><b>${i + 1}</b>${m.n}</button>`).join('');
    F.hidden = false; this.ui.toggle(null); F.querySelector('button').focus({ preventScroll: true });
  }
  _pierde() { this.perdio = true; this.prox = null; this.finPiola(); this.caza = null; this.otra = this.parte; this.queda = null; $('#h-reloj').textContent = ''; this.audio.play('error'); this._fin(...this.mision.partes[this.parte].pierde, 'Reintentar'); }
  _gana() {
    this.perdio = false; this.otra = 0; const m = this.mision, d = this.pasado, sig = (this.prox = MISIONES[MISIONES.indexOf(m) + 1] || null); if (!d.hechas.includes(m.id)) d.hechas.push(m.id);
    if (sig) d.va = [sig.id, 0]; else delete d.va; this._anota(); if (!m.fin) this.audio.play('summit'); this._fin(m.fin || 'Misión cumplida', m.gana, sig ? `Seguir: ${sig.n}` : 'Jugarla de nuevo', false, true);
  }

  // ---------- cada cuadro ----------
  // En vez de player.update. Devuelve true en primera persona.
  mueve(dt, io, camera) {
    const p = this.player, { input } = this; this.dt = dt; this.camara = camera.position;
    if (this.viaje) return this._viaja(dt, io, camera);
    let quien = input; const R = RAPIDO.get(p.animal); if (R) p.animal.speeds[2] = !this.quieto && (this.fuerte || input.boost) ? R[1] : R[0];
    if (this.banco) { p.x = this.banco.p[0]; p.z = this.banco.p[1]; p.vx = p.vz = 0; p.heading = this.banco.yaw; }
    if (this.quieto) {
      quien = this.mudo; quien.lastLook = input.lastLook; io.jump = false; input.auto = false;
      if (this.mira && p.speed < 1) p.heading += enAngulo(Math.atan2(this.mira[0] - p.x, this.mira[1] - p.z) - p.heading) * (1 - Math.exp(-dt * 6));
    }
    if (this.gira !== null) { const e = enAngulo(this.gira - p.camYaw); p.camYaw += e * (1 - Math.exp(-dt * 5)); p.camPitch += (0.16 - p.camPitch) * (1 - Math.exp(-dt * 5)); p.camDist += (p.animal.camDist - p.camDist) * (1 - Math.exp(-dt * 5)); if (Math.abs(e) < 0.03 || io.lookX) this.gira = null; }
    if (this.tomaV) { io.lookX = io.lookY = 0; }
    const fp = p.update(dt, performance.now() / 1000, quien, io, camera);
    if (this.golpe > 0) { this.golpe -= dt; const a = this.golpe * 0.35; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; camera.updateMatrixWorld(); }
    const T = this.tomaV; if (!T) return fp; T.t += dt; const k = Math.min(1, T.t / T.seg), s = k * k * (3 - 2 * k);
    camera.position.lerpVectors(T.de, T.a, s); camera.lookAt(this.tmp ? this.tmp.lerpVectors(T.m0, T.m1, s) : (this.tmp = T.m0.clone())); const f = 55 + (T.fov - 55) * s; if (Math.abs(camera.fov - f) > 0.02) { camera.fov = p.fov = f; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); return false;
  }
  // Arriba de la micro la cámara la sigue por fuera; se puede mirar alrededor y acercarse.
  _viaja(dt, io, camera) {
    const p = this.player, v = this.viaje, g = v.m.g; if (v.m.avanza(dt, v.hasta, camera.position)) this.fueViaje = true;
    p.x = g.x; p.z = g.z; p.y = p.camY = g.y; p.vx = g.fx * g.v; p.vz = g.fz * g.v; p.vy = 0; p.speed = g.v; p.heading = Math.atan2(g.fx, g.fz); p.grounded = true; p.flying = p.swimming = false; p.rush = p.kick = p.slide = 0; p.normal.set(0, 1, 0);
    p.camYaw -= io.lookX * 0.0042; p.camPitch = THREE.MathUtils.clamp(p.camPitch + io.lookY * 0.0036, -0.1, 1.2); v.d = THREE.MathUtils.clamp(v.d * Math.exp(io.zoom * 0.18), 9, 40);
    if (performance.now() / 1000 - this.input.lastLook > 2.5 && !this.input.pointers.size) p.camYaw += enAngulo(p.heading - p.camYaw) * (1 - Math.exp(-dt * 1.1));
    const cp = Math.cos(p.camPitch), sn = Math.sin(p.camPitch), lx = Math.sin(p.camYaw) * cp, lz = Math.cos(p.camYaw) * cp, y0 = g.y + 2.6;
    const libre = p._alcance(g.x, y0, g.z, -lx * v.d, sn * v.d, -lz * v.d, v.d, 0.45, false), d = Math.max(7.5, Math.min(v.d, libre)); v.br = v.br === undefined ? d : v.br + (d - v.br) * (1 - Math.exp(-dt * (d < v.br ? 10 : 2)));
    camera.position.set(g.x - lx * v.br, Math.max(y0 + sn * v.br, this.hf.height(g.x - lx * v.br, g.z - lz * v.br) + 0.5), g.z - lz * v.br); camera.lookAt(g.x + lx * 4, y0 - sn * 4, g.z + lz * 4);
    if (Math.abs(camera.fov - p.baseFov) > 0.05) { camera.fov = p.fov = p.baseFov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); return false;
  }
  // El cuerpo de Juan Chelo (personaje.js), y la bici si va arriba.
  _cuerpo(dt, s) {
    const g = this.yo, p = this.player, c = this.coche, C = (this.chelo ||= this._llega()), mio = g.id.startsWith('juanchelo'); g.pres = this.oculto || !this.mia.visible || c?.mio ? 0 : 1; g.x = s.x; g.y = s.y; g.z = s.z; g.yaw = s.heading; g.v = s.speed; g.sol = this.vida._sol(s.x, s.y + 1, s.z);
    g.propio = mio && C.listo; if (!mio || !g.pres) C.root.visible = false; else C.viste(ROPA[g.id] || 0, g.q.mochila && !this.cosas.mochilon?.lleva);
    if (c?.manda) { const y = this.vida.autos._y(s.x, s.z, Math.sin(s.heading), Math.cos(s.heading), c.y); c.x = s.x; c.z = s.z; c.fx = Math.sin(s.heading); c.fz = Math.cos(s.heading); c.y += (Math.max(y, s.y - 0.4) - c.y) * (1 - Math.exp(-dt * 12)); c.freno += ((s.speed < c.v - 0.05 ? 1 : 0) - c.freno) * Math.min(1, dt * 8); c.v = s.speed; c.wx = p.vx; c.wz = p.vz; c.andado += s.speed * dt; c.sol = g.sol; return; }
    const l = this.lineas?.[this.li], e = { x: s.x, y: s.y, z: s.z, yaw: s.heading, v: s.speed, aire: !!s.airborne, sol: g.sol, visible: g.pres > 0, habla: !!l && !l.piensa && !l.fono && l.quien === QUIEN.juanchelo.nombre, conversa: this.quieto, mira: this.quieto ? this.mira : null, sentado: !!this.banco };
    if (this.montado) {
      const f = [Math.sin(s.heading), Math.cos(s.heading)], pend = s.airborne ? 0 : Math.atan2(this.suelo(s.x + f[0] * 0.5, s.z + f[1] * 0.5) - this.suelo(s.x - f[0] * 0.5, s.z - f[1] * 0.5), 1);
      this.pend = (this.pend || 0) + (Math.max(-0.25, Math.min(0.25, pend)) - (this.pend || 0)) * (1 - Math.exp(-dt * 8));
      const gira = dt > 0 ? enAngulo(s.heading - (this.rumbo ?? s.heading)) / dt : 0; this.rumbo = s.heading; this.vuelca = (this.vuelca || 0) + (Math.max(-0.34, Math.min(0.34, -Math.atan((gira * s.speed) / 9.8) * 0.7)) - (this.vuelca || 0)) * (1 - Math.exp(-dt * 6)); // se inclina hacia adentro de la curva
      this.bici.anda(dt, s.x, s.y, s.z, s.heading, s.speed, !this.quieto && Math.hypot(this.input.move.x, this.input.move.y) > 0.1, this.vuelca, this.pend); this.bici.root.visible = this.mia.visible || p.firstPerson;
      g.pose = POSE.pedalea; g.fase = this.bici.pedal; g.ciclo = 0; C.paso(dt, { ...e, bici: { pedal: this.bici.pedal, pend: this.pend, inclina: this.vuelca, partes: this.bici.root.children } }); return;
    }
    this.rumbo = s.heading; this.vuelca = 0; const fono = !!(l?.fono || this.lineas?.[this.li + 1]?.fono); if (g.propio) { C.paso(dt, { ...e, fono }); g.fase = C.fase * 6.283185; return; }
    // El viejo, o Juan Chelo mientras baja su cuerpo: van con la figura de la gente.
    g.pose = this.banco ? POSE.sentado : fono ? POSE.fono : undefined; g.est = this.quieto && !g.pose ? 'charla' : null; g.q.lean = 0.03 + 0.03 * Math.max(0, s.speed - 1.5);
    if (g.q.telefono !== (g.pose === POSE.fono)) { g.q.telefono = !g.q.telefono; g.q.v = null; } // saca o guarda el teléfono
    if (s.airborne) { g.ciclo += (1.6 - g.ciclo) * (1 - Math.exp(-dt * 7)); return; }
    g.ciclo += (g.alto * (Math.min(1, s.speed / 0.35) * 0.5 + 0.69 * s.speed) - g.ciclo) * (1 - Math.exp(-dt * 7)); g.fase = (g.fase + (s.speed * dt * 6.28319) / Math.max(0.3, g.ciclo)) % 6.283185;
  }
  _llega(quien = 'juanchelo', padre = this.mia) { const c = new Personaje({ quien, env: this.env.uniforms, uNoche: this.vida.uNoche, suelo: (x, z) => this.suelo(x, z), liviano: this.vida.viva?.liviano }); padre.add(c.root); c.carga().catch((e) => console.warn('[historia] el cuerpo de ' + quien, e)); return c; }
  // Quienes tienen cuerpo propio además de quien se juega. Lejos, o mientras baja, van con la figura de la gente.
  _otros(dt) {
    const T = (this.cuerpos ||= new Map()), cam = this.camera.position, f = this.camera.getWorldDirection(this._ver ||= new THREE.Vector3()), l = this.lineas?.[this.li], p = this.player;
    for (const c of T.values()) c.usado = false;
    for (const g of this.vida.elenco) {
      if (g === this.yo || !TIENE_CUERPO(g.id)) continue; let C = T.get(g.id); if (!C) T.set(g.id, (C = this._llega(g.id, this.scene))); if (C.usado) continue;
      const x = g.x - cam.x, y = g.y + 0.9 - cam.y, z = g.z - cam.z, d = Math.hypot(x, y, z); g.propio = C.listo && d < (g.propio ? 60 : 50); if (!g.propio) continue; C.usado = true;
      const habla = !!l && !l.piensa && !l.fono && l.quien === g.nombre, sentado = g.pose === POSE.sentado, cerca = Math.hypot(p.x - g.x, p.z - g.z) < 6;
      C.viste(0, g.q.mochila && this.cosas.mochilon2?.lleva !== g); // con la de camping puesta, deja la del colegio
      C.paso(dt, { x: g.x, y: g.y, z: g.z, yaw: g.yaw, v: g.v, sol: g.sol, visible: g.pres > 0 && d > 0.6 && (d < 5 || (x * f.x + y * f.y + z * f.z) / d > 0.2), habla, sentado, conversa: g.est === 'charla' || (this.quieto && cerca), mira: cerca && !this.oculto ? [p.x, p.z] : null });
    }
    for (const c of T.values()) if (!c.usado) c.root.visible = false;
  }
  update(dt) {
    const p = this.player;
    for (const g of this.vida.elenco) if (g !== this.yo && !this._paso(g, dt)) { // los demás se quedan en su lugar y miran a quien llega
      g.y = this.suelo(g.x, g.z); g.sol = this.vida._sol(g.x, g.y + 1, g.z); const cerca = !this.oculto && !g.fijo && g.pose !== POSE.sentado && g.est !== 'charla' && Math.hypot(p.x - g.x, p.z - g.z) < 6; g.yaw += enAngulo((cerca ? Math.atan2(p.x - g.x, p.z - g.z) : g.cara) - g.yaw) * (1 - Math.exp(-dt * 5));
      const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz); if (!this.viaje && d < 0.5 && d > 1e-3) { p.x = g.x + (dx / d) * 0.5; p.z = g.z + (dz / d) * 0.5; }
    }
    this._otros(dt); this.tapa?.();
    if (this.lineas && $('#h-telon').hidden && (this.lee -= dt) <= 0) this.pasaDialogo();
    if (this.cola && !this.lineas && $('#h-telon').hidden && (this.aire -= dt) <= 0) { const l = this.cola.shift(); this.aire = 1.6; if (l) this._habla([l], false); else this.cola = null; }
    if (this.siren && (this.siren.t -= dt) <= 0) { this.siren.t = 1.6; this.audio.play('sirena', { gain: this.siren.f }); }
    if (this.tituloEn > 0 && (this.tituloEn -= dt) <= 0) { const E = $('#h-titulo'); E.hidden = false; E.classList.remove('va'); void E.offsetWidth; E.classList.add('va'); this.audio.play('summit'); }
    this._mueveCosas(dt); const R = RAPIDO.get(p.animal), F = $('#h-fuerte'), va = !!R && !this.quieto; if (F.hidden === va) F.hidden = !va; if (va) { this.pinta('#h-fuerte b', R[2]); const on = this.fuerte || this.input.boost; F.classList.toggle('on', on); F.setAttribute('aria-pressed', on); }
    if (this.queda !== null && this.espera && !(this.lineas && this.parado) && (this.queda -= dt) <= 0) return this._pierde();
    if (this.bus && !this.viaje && this.fueViaje && Math.hypot(this.bus.g.x - p.x, this.bus.g.z - p.z) > 45) { this.bus.quita(); this.bus = null; }
    if (this.sigilo && !this.quieto && $('#h-telon').hidden) { const S = this.sigilo, lleno = S.update(dt), E = $('#h-ojo'); E.firstChild.style.width = `${Math.round(S.nivel * 100)}%`; E.classList.toggle('ve', !!S.visto); if (lleno) return this._pierde(); }
    if (this.hilo) { const u = this.hilo.at(-1); if (Math.hypot(u[0] - p.x, u[1] - p.z) > 0.6) { this.hilo.push([p.x, p.z]); if (this.hilo.length > 400) this.hilo.shift(); } }
    if (this.caza && !this.quieto && Math.hypot(this.caza.x - p.x, this.caza.z - p.z) < 1.15) return this._pierde();
    if (this.espera && this.espera()) this._sigue();
    if ((this.t -= dt) > 0) return; this.t = 0.2;
    const anda = this.meta && this.ruta && !this.quieto && !this.viaje; if (!anda) this.guia.m.visible = false;
    if (this.meta) { const m = this._resta(); if (anda && this.coche?.manda) this._despeja(!$('#h-telon').hidden); if (anda) { const v = RAPIDO.has(p.animal); this.guia.pinta([[p.x, p.z], ...this.ruta.slice(this.desde), this.meta], v ? 6 : 3, v ? 0.8 : 0.4); } this.pinta('#h-datos', `${mts(m)}${this.ui.streetNames?.current ? ' · ' + this.ui.streetNames.current : ''}`); }
    if (this.queda !== null) { this.pinta('#h-reloj', `${this.textoReloj} ${seg(Math.ceil(this.queda))}`); $('#h-reloj').classList.toggle('poco', this.queda < 60); }
  }
  // Arrancando en auto, la pista que sigue queda sin tacos: se sacan los autos lejos adelante, antes de que se vean bien. `ya`: también los de al lado.
  _despeja(ya) {
    const p = this.player, R = this.ruta.slice(this.desde), A = this.vida.autos; let l = Math.hypot(R[0][0] - p.x, R[0][1] - p.z);
    for (let i = 1; i < R.length && l < 260; i++) {
      const a = R[i - 1], b = R[i], ux = b[0] - a[0], uz = b[1] - a[1], s = Math.hypot(ux, uz); l += s; if (s < 1e-3 || (!ya && l < 80)) continue;
      for (let k = A.lista.length - 1; k >= 0; k--) { const g = A.lista[k], t = Math.max(0, Math.min(1, ((g.x - a[0]) * ux + (g.z - a[1]) * uz) / (s * s))); if (Math.hypot(g.x - a[0] - ux * t, g.z - a[1] - uz * t) < 4.5 && (ya || Math.hypot(g.x - p.x, g.z - p.z) > 70)) A._saca(k); }
    }
  }
  // Alguien que camina por su recorrido. Devuelve true mientras camina.
  _paso(g, dt) {
    if (g.tras) { // va por el hilo que dejó el jugador
      const H = this.hilo, T = g.tras, p = this.player; let k = 0, m = Infinity; for (let i = 0; i < H.length; i++) { const d = Math.hypot(H[i][0] - g.x, H[i][1] - g.z); if (d <= m) { m = d; k = i; } } let l = Math.hypot(p.x - H.at(-1)[0], p.z - H.at(-1)[1]); for (let i = k + 1; i < H.length; i++) l += dist(H[i], H[i - 1]);
      const falta = l - T.a; if (falta < 0.15 || this.quieto) { g.v = 0; g.ciclo *= Math.exp(-dt * 7); g.y = this.suelo(g.x, g.z); g.yaw += enAngulo(Math.atan2(p.x - g.x, p.z - g.z) - g.yaw) * (1 - Math.exp(-dt * 5)); return true; }
      g.va = { P: [H[Math.min(H.length - 1, k + 1)], H[Math.min(H.length - 1, k + 2)]], v: Math.min(T.v, 1 + falta * 1.4) };
    }
    const c = g.va; if (!c) return false; const q = c.P[0], dx = q[0] - g.x, dz = q[1] - g.z, d = Math.hypot(dx, dz), m = c.v * dt;
    if (d <= m) { c.P.shift(); if (!c.P.length) { g.va = null; g.v = 0; g.ciclo = 0; g.cara = g.yaw; } return true; }
    g.x += (dx / d) * m; g.z += (dz / d) * m; g.y = this.suelo(g.x, g.z); g.yaw += enAngulo(Math.atan2(dx, dz) - g.yaw) * (1 - Math.exp(-dt * 8)); g.sol = this.vida._sol(g.x, g.y + 1, g.z); g.v = c.v;
    g.ciclo += (g.alto * (0.5 + 0.69 * c.v) - g.ciclo) * (1 - Math.exp(-dt * 7)); g.fase = (g.fase + (m * 6.28319) / Math.max(0.3, g.ciclo)) % 6.283185; return true;
  }
  _mueveCosas(dt) {
    const p = this.player, b = this.cosas.bolso, v = b?.vuela;
    for (const [k, atras, alto] of [['mochilon', -0.24, 0.82], ['mochilon2', -0.24, 0.79], ['bolsas', 0, 0.3]]) {
      const m = this.cosas[k], q = m?.lleva; if (!q) continue; const g = q === true ? { x: p.x, y: p.y, z: p.z, yaw: p.heading, fase: this.yo.fase, v: p.speed } : q, u = this.junto([g.x, g.z], g.yaw, atras, 0), an = Math.min(1, g.v / 2);
      m.position.set(u[0], g.y + alto + 0.02 * Math.sin(g.fase * 2) * an, u[1]); m.rotation.set(k === 'bolsas' ? 0.08 * Math.sin(g.fase) * an : 0.05, g.yaw, 0); m.visible = q === true ? this.mia.visible && !this.oculto : q.pres > 0;
    }
    if (b?.lleva) { const q = this.junto([p.x, p.z], p.heading, 0.04, 0.36); b.position.set(q[0], p.y + 0.34 + 0.03 * Math.sin(this.yo.fase * 2) * Math.min(1, p.speed), q[1]); b.rotation.set(0.12 * Math.sin(this.yo.fase) * Math.min(1, p.speed / 3), p.heading, 0); b.visible = this.mia.visible && !this.oculto; }
    if (v) { v.t = Math.min(1, v.t + dt / 1.05); b.position.set(v.a[0] + (v.b[0] - v.a[0]) * v.t, v.a[1] + (v.b[1] - v.a[1]) * v.t + 9 * v.t * (1 - v.t), v.a[2] + (v.b[2] - v.a[2]) * v.t); b.rotation.set(v.t * 5, b.rotation.y, 0); if (v.t >= 1) { b.vuela = null; b.rotation.set(0, b.rotation.y, 0); this.audio.play('land'); } }
    const g = this.luces; if (g && this.cosas.roja?.parent) { const t = performance.now() % 700; for (const [k, on] of [['roja', t < 350], ['azul', t >= 350]]) { const m = this.cosas[k]; m.visible = on; m.position.set(g.x - g.fx * 0.15, g.y + 1.83, g.z - g.fz * 0.15); m.rotation.y = Math.atan2(g.fx, g.fz); } }
  }
  pinta(s, t) { const e = $(s); if (e.textContent !== t) e.textContent = t; }
  // Metros que faltan por el recorrido; lejos de él, en línea recta. Deja anotado desde qué punto sigue, para el mapa chico.
  _resta() {
    const R = this.ruta, y = [this.player.x, this.player.z]; this.desde = 0;
    if (R && this.fina) { while (this.fina <= R.length && (dist(y, R[this.fina - 1]) < 1.7 || (this.fina < R.length && dist(y, R[this.fina]) < dist(R[this.fina], R[this.fina - 1]) * 0.8))) this.fina++; const k = (this.desde = Math.min(this.fina - 1, R.length)); let a = y, l = 0; for (let i = k; i < R.length; i++) { l += dist(a, R[i]); a = R[i]; } return l + dist(a, this.meta); }
    if (!R) return dist(y, this.meta); if (dist(y, this.meta) < 25) { this.desde = R.length; return dist(y, this.meta); }
    let k = 1, m = Infinity, falta = 0;
    for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((y[0] - a[0]) * ex + (y[1] - a[1]) * ez) / (ex * ex + ez * ez || 1e-6))), d = Math.hypot(y[0] - a[0] - ex * t, y[1] - a[1] - ez * t); if (d < m) { m = d; k = i; falta = (1 - t) * Math.hypot(ex, ez); } }
    this.desde = k; if (m > 120) return dist(y, this.meta); let l = m + falta; for (let i = k + 1; i < R.length; i++) l += dist(R[i], R[i - 1]); return l + dist(R.at(-1), this.meta);
  }

  // ---------- mapa chico: las calles de alrededor, el recorrido y la meta ----------
  _calles(x, z) {
    const N = 900, E = N / 1800, S = this.props.streets, g = this.lienzo.getContext('2d'), x0 = x - 900, z0 = z - 900; this.cx = x; this.cz = z; g.fillStyle = '#20282c'; g.fillRect(0, 0, N, N); g.lineCap = 'round'; g.strokeStyle = '#7d8a8e';
    for (let bz = Math.floor(z0 / 2048); bz <= Math.floor((z0 + 1800) / 2048); bz++) for (let bx = Math.floor(x0 / 2048); bx <= Math.floor((x0 + 1800) / 2048); bx++) {
      const q = S._grid(bx, bz); if (!q) continue; const v = new Set(); for (const l of q.map.values()) for (const i of l) v.add(i);
      const an = new Map(); for (const i of v) { const w = Math.max(1.6, Math.round(q.wc[i * 2] * 2 * E)); let l = an.get(w); if (!l) an.set(w, (l = [])); l.push(i); }
      for (const [w, l] of an) { g.lineWidth = w; g.beginPath(); for (const i of l) { g.moveTo((q.seg[i * 4] - x0) * E, (q.seg[i * 4 + 1] - z0) * E); g.lineTo((q.seg[i * 4 + 2] - x0) * E, (q.seg[i * 4 + 3] - z0) * E); } g.stroke(); }
    }
  }
  mini(cv, flecha) {
    const g = cv.getContext('2d'), W = cv.width, p = this.player, span = this.viaje ? 1100 : 620, e = W / span, X = (x) => (x - p.x) * e + W / 2, Z = (z) => (z - p.z) * e + W / 2;
    if (this.cx === undefined || Math.abs(p.x - this.cx) > 300 || Math.abs(p.z - this.cz) > 300) this._calles(p.x, p.z);
    const E = 0.5; g.fillStyle = '#20282c'; g.fillRect(0, 0, W, W); g.drawImage(this.lienzo, (p.x - span / 2 - this.cx + 900) * E, (p.z - span / 2 - this.cz + 900) * E, span * E, span * E, 0, 0, W, W);
    if (this.ruta) { g.beginPath(); g.moveTo(W / 2, W / 2); for (let i = this.desde || 0; i < this.ruta.length; i++) g.lineTo(X(this.ruta[i][0]), Z(this.ruta[i][1])); g.lineJoin = g.lineCap = 'round'; g.lineWidth = 15; g.strokeStyle = '#1c1407'; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#ffc83d'; g.stroke(); }
    if (this.meta) { const b = 20, x = Math.min(W - b, Math.max(b, X(this.meta[0]))), y = Math.min(W - b, Math.max(b, Z(this.meta[1]))); g.beginPath(); g.arc(x, y, 13, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#d6452b'; g.stroke(); }
    flecha(g, W / 2, W / 2, p.heading, 21);
  }
}
