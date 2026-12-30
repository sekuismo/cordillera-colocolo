// Modo historia: se entra desde su botón en el menú y se juega como Juan Chelo, a pie, en bici y en micro. El modo libre no cambia:
// al entrar se anota cómo estaba (animal, marcha, hora, estación) y al salir se deja igual. Se baja recién al apretar el botón.
// Aquí va lo común a todas las misiones: quién se mueve, los diálogos, el objetivo, el reloj, el mapa chico, perder y volver a intentar.
// Cada misión es un generador (historia_m1.js). El avance se guarda en una clave propia.
import * as THREE from 'three';
import { M1, pasos as pasosM1 } from './historia_m1.js';
import { persona, Bici, Micro, POSE } from './historia_cosas.js';
import { Personaje, TIENE_CUERPO } from './personaje.js';

const STORE = 'cordillera:historia:v1', $ = (s) => document.querySelector(s), MISIONES = [{ ...M1, pasos: pasosM1 }];
const LICEO = 'Liceo Arturo Cóndor'; // nombre inventado: en la historia, el colegio de verdad no aparece con el suyo
const enAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mts = (m) => (m < 950 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
const seg = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Lo mismo que lee player.js de un animal. persona: no hace piruetas; cuerpo: ancho para no chocar con la gente.
const COMUN = { persona: true, cuerpo: 0.55, scale: 2.35, airJumps: 0, climb: 1.1, slip: 1.3, hard: 99, crash: 99, lethal: 999, stam: { run: 0, climb: 0, rec: 1 }, ability: { n: '', d: '', cd: 0, dur: 0 }, corto: 'Juan Chelo', n: 'Juan Chelo' };
const APIE = { ...COMUN, id: 'juanchelo', speeds: [1.5, 3.4, 5.6, 5.6, 5.6], jump: 5.6, camDist: 4.6, largo: 0.3, mov: { giro: 9, arranque: 2, freno: 2, aire: 0.4 } };
const ENBICI = { ...COMUN, id: 'enbici', ruedas: true, speeds: [3, 5.8, 9, 9, 9], jump: 4.2, camDist: 5.6, largo: 0.62, mov: { giro: 3.4, arranque: 0.8, freno: 1.6, aire: 0.2 } };

const HTML = `<div id="h-mision" role="status"><b id="h-objetivo"></b><span id="h-datos"></span><span id="h-reloj"></span></div>
<button id="h-accion" hidden><kbd>F</kbd><b></b></button><button id="h-salta" hidden>Saltar el viaje</button>
<div id="h-dice" hidden><div aria-live="polite"><b></b><p></p></div><button aria-label="Seguir">▶</button></div>`;
const FUERA = `<div id="h-telon" hidden><span></span><b></b></div>
<div id="h-fin" role="dialog" aria-modal="true" aria-labelledby="h-fin-t" hidden><div><h2 id="h-fin-t"></h2><p></p><button data-h="otra"></button><button data-h="menu">Volver al menú</button></div></div>`;

export class Historia {
  constructor(j) {
    Object.assign(this, j); // ui, labels, player, input, audio, env, hf, vida, props, equip, zones, scene, camera, manifest, shadows, pone
    this.pasado = { hechas: [], mejor: {} }; try { Object.assign(this.pasado, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* sin almacenamiento: se juega igual */ }
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('../css/historia.css', import.meta.url).href; document.head.appendChild(css); this.css = new Promise((r) => { css.onload = css.onerror = r; });
    $('#hud').insertAdjacentHTML('beforeend', HTML); $('#hud').insertAdjacentHTML('afterend', FUERA);
    $('#h-accion').addEventListener('click', () => { this.accionar(); $('#c').focus(); }); $('#h-dice').addEventListener('click', () => { this.pasaDialogo(); $('#c').focus(); });
    $('#h-salta').addEventListener('click', () => { this.saltaViaje(); $('#c').focus(); });
    $('#h-fin').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.h === 'menu') this.ui.alMenu(); else this.empieza(this.mision, this.perdio); });
    // Enter hace lo mismo que F. Con el control: X es la acción y A sigue los diálogos y elige.
    const { input } = this; input.on('Enter', () => { if (this.activa && document.activeElement?.tagName !== 'BUTTON') this.boton(); });
    const enFin = (f, k) => { const antes = input.handlers[k]; input.on(k, () => { if (this.activa && !$('#h-fin').hidden) f(); else if (this.activa && k === 'PadA' && this.lineas) this.pasaDialogo(); else antes?.(); }); };
    const mueve = (d) => { const l = [...document.querySelectorAll('#h-fin button')], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); };
    enFin(() => (document.activeElement.closest?.('#h-fin') ? document.activeElement : $('#h-fin button')).click(), 'PadA'); enFin(() => mueve(1), 'PadDown'); enFin(() => mueve(-1), 'PadUp');
    this.yo = persona('juanchelo'); this.bici = new Bici({ env: this.env.uniforms, shadowTex: this.shadows.tex, manifest: this.manifest });
    this.mia = new THREE.Group(); // main.js le pone y le saca la visibilidad en primera persona
    this.modelo = { root: this.mia, shade: { value: 1 }, update: (dt, t, s) => this._cuerpo(dt, s) };
    this.lienzo = document.createElement('canvas'); this.lienzo.width = this.lienzo.height = 900; this.activa = false; this.dt = 0;
    this.mudo = { move: { x: 0, y: 0 }, boost: false, jumpHeld: false, descend: false, lastLook: 0, pointers: input.pointers };
  }

  // ---------- entrar y salir ----------
  entra() {
    const { player: p, env, vida, ui } = this;
    this.antes = { animal: p.animal.id, nivel: p.level, libre: p.free, zoom: p.camDist / p.animal.camDist, pitch: p.camPitch, hora: env.hour, epoca: env.year, sola: env.auto, vida: vida.activa };
    this.activa = true; ui.historia = this; ui.started = true; document.body.classList.add('historia'); ui.queue.length = 0; ui.closeCard();
    p.free = true; p.tope = 2; env.auto = false; env.forceStorm = false; env.despejado = true; for (const k in this.labels.enabled) if (k !== 'calles') this.labels.setLayer(k, false); // solo los nombres de las calles
    if (!vida.activa) vida.pon(true);
    vida.elenco.push(this.yo); this.scene.add(this.bici.root); this._liceo(true);
    this.empieza(MISIONES[0], false);
  }
  sale() {
    const { player: p, env, vida, ui, antes: a } = this; this._limpia(); this.activa = false; ui.historia = null; document.body.classList.remove('historia');
    vida.elenco.length = 0; for (const c of this.cuerpos?.values() || []) c.root.visible = false; this.scene.remove(this.bici.root); this._liceo(false); $('#h-telon').hidden = $('#h-fin').hidden = true;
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
  async empieza(mision, repite) {
    this._limpia(); this.mision = mision; this.repite = !!repite; $('#h-fin').hidden = true; const vez = (this.vez = {});
    const T = $('#h-telon'); T.querySelector('span').textContent = mision.numero; T.querySelector('b').textContent = mision.n; T.hidden = false; T.classList.remove('sale');
    this.env.setHour(mision.hora); this.env.setYear(mision.epoca); this.montado = false; this.pone(this.modelo, APIE); this.ui.setLevel(2, false);
    try { this.datos = mision.d ||= await fetch(new URL('../data/historia/' + mision.datos, import.meta.url)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); await this.css; }
    catch (e) { console.warn('[historia]', e); if (this.activa && this.vez === vez) this.ui.alMenu(); return; }
    if (!this.activa || this.vez !== vez) return; // salió o empezó de nuevo mientras bajaba
    this.guion = mision.pasos(this); this._sigue();
  }
  _limpia() {
    this.guion = this.espera = this.lineas = this.meta = this.ruta = this.faro = this.viaje = this.llamada = null; this.luego = null; this.quieto = false; this.queda = null; this.gira = null; this.fueViaje = false; this.t = 0;
    this.vida.elenco.length = this.activa ? 1 : 0; this.bus?.quita(); this.bus = null; this.oculto = false; clearTimeout(this._tt);
    for (const s of ['#h-accion', '#h-dice', '#h-salta']) $(s).hidden = true; $('#h-objetivo').textContent = $('#h-datos').textContent = $('#h-reloj').textContent = ''; $('#h-reloj').className = ''; document.body.classList.remove('viaje');
  }
  _sigue() { const r = this.guion.next(); if (r.done) this._gana(); else { this.espera = r.value; } }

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
    return () => { const t = (performance.now() - t0) / 1000; if (t < 2.2 || (t < 15 && Z && (Z.loading.size || Z.queue.length || t < 3.5))) return false; const T = $('#h-telon'); T.classList.add('sale'); this._tt = setTimeout(() => { T.hidden = true; }, 700); this.quieto = false; return true; };
  }
  objetivo(texto, p, ruta = null) { $('#h-objetivo').textContent = texto; this.meta = p; this.ruta = ruta; this.t = 0; this.faro = p && { x: p[0], z: p[1], y: this.suelo(p[0], p[1]) }; this.ui.miniTick = 0; this.ui._mv = 99; this.audio.play('ui'); }
  llega(p, r) { return () => dist([this.player.x, this.player.z], p) < r; }
  accion(texto, p, r) {
    let hecho = false; const B = $('#h-accion'); B.querySelector('b').textContent = texto; B.querySelector('kbd').textContent = this.ui.mando === 'control' ? 'X' : 'F'; this.llamada = null;
    return () => { const cerca = dist([this.player.x, this.player.z], p) < r; B.hidden = !cerca || !!this.lineas; this.llamada = cerca ? () => { hecho = true; } : null; if (!hecho) return false; B.hidden = true; this.llamada = null; this.audio.play('ui'); return true; };
  }
  dice(lineas, quieto = true) { this._habla(lineas, quieto); return () => !this.lineas; }
  charla(lineas, en) { this.luego = { lineas, en }; } // más rato, sin detener nada
  reloj(s, texto) { this.queda = s; this.textoReloj = texto; }
  paraReloj() { this.sobra = this.queda; this.queda = null; $('#h-reloj').textContent = ''; }
  monta(si) {
    const p = this.player, x = p.x, z = p.z; this.montado = si; const zoom = p.camDist / p.animal.camDist; this.pone(this.modelo, si ? ENBICI : APIE); p.camDist = p.animal.camDist * Math.min(1.4, Math.max(0.8, zoom)); this.ui.setLevel(2, false);
    if (si) { const b = this.biciEn; this.pon(b, this.bici.yaw); } else this.dejaBici([x - Math.cos(p.heading) * 0.9, z + Math.sin(p.heading) * 0.9], p.heading);
  }
  frena(p) { this.quieto = true; this.mira = p; this.gira = Math.atan2(p[0] - this.player.x, p[1] - this.player.z) + 0.75; } // se detiene, lo mira, y la cámara se abre para ver a los dos
  micro(linea) { this.bus = new Micro(this.vida, linea); return this.bus; }
  sube(m, hasta) { this.oculto = true; this.viaje = { m, hasta, d: 14 }; this.fueViaje = false; $('#h-salta').hidden = false; document.body.classList.add('viaje'); this.player.camPitch = 0.2; this.faro = null; }
  baja(p, yaw) { this.oculto = false; this.viaje = null; $('#h-salta').hidden = true; document.body.classList.remove('viaje'); this.pone(this.modelo, APIE); this.ui.setLevel(2, false); this.pon(p, yaw); }
  saltaViaje() { const v = this.viaje; if (!v || this.salto) return; const T = $('#h-telon'); this.salto = true; T.querySelector('span').textContent = ''; T.querySelector('b').textContent = ''; T.hidden = false; T.classList.remove('sale'); v.m.pon(Math.max(v.m.g.s, v.hasta - 55)); const t0 = performance.now();
    this.tapa = () => { const Z = this.zones, t = (performance.now() - t0) / 1000; if (t < 1 || (t < 12 && Z && (Z.loading.size || Z.queue.length))) return; T.classList.add('sale'); this._tt = setTimeout(() => { T.hidden = true; }, 700); this.tapa = null; this.salto = false; }; }

  // ---------- diálogos ----------
  _habla(lineas, quieto) { this.lineas = lineas; this.li = -1; this.parado = quieto; if (quieto) this.quieto = true; this.pasaDialogo(); }
  pasaDialogo() {
    if (!this.lineas) return; const caja = $('#h-dice'), l = this.lineas[++this.li];
    if (!l) { this.lineas = null; caja.hidden = true; if (this.parado) { this.quieto = false; this.mira = null; if (this.trasEscena) { this.trasEscena = false; this.gira = this.player.heading; } } return; }
    caja.hidden = false; caja.classList.toggle('fono', !!l[2]); caja.querySelector('b').textContent = l[2] ? `Mensaje de ${l[0]}` : l[0]; caja.querySelector('p').textContent = l[1]; this.lee = 1.8 + l[1].length * 0.062; if (l[2]) this.audio.play('ui');
  }
  boton() { const T = $('#h-telon'); if (!$('#h-fin').hidden || (!T.hidden && !T.classList.contains('sale'))) return; if (this.lineas) this.pasaDialogo(); else this.accionar(); }
  accionar() { this.llamada?.(); }

  // ---------- terminar ----------
  _fin(titulo, texto, otra) {
    const F = $('#h-fin'); this.quieto = true; this.espera = this.lineas = this.faro = null; this.luego = null; $('#h-dice').hidden = $('#h-accion').hidden = true; F.querySelector('h2').textContent = titulo; F.querySelector('p').textContent = texto; F.querySelector('[data-h="otra"]').textContent = otra; F.hidden = false; this.ui.toggle(null); F.querySelector('button').focus({ preventScroll: true });
  }
  _pierde() { this.perdio = true; this.queda = null; $('#h-reloj').textContent = ''; this.audio.play('error'); this._fin(...this.mision.pierde, 'Reintentar'); }
  _gana() {
    this.perdio = false; const m = this.mision, d = this.pasado, s = Math.floor(this.sobra || 0); if (!d.hechas.includes(m.id)) d.hechas.push(m.id); d.mejor[m.id] = Math.max(d.mejor[m.id] || 0, s); try { localStorage.setItem(STORE, JSON.stringify(d)); } catch { /* sin almacenamiento */ }
    this.audio.play('summit'); this._fin('Misión cumplida', `${m.gana} Alcanzaste la micro con ${seg(s)} de sobra. La próxima misión todavía se está haciendo.`, 'Jugarla de nuevo');
  }

  // ---------- cada cuadro ----------
  // En vez de player.update. Devuelve true en primera persona.
  mueve(dt, io, camera) {
    const p = this.player, { input } = this; this.dt = dt; this.camara = camera.position;
    if (this.viaje) return this._viaja(dt, io, camera);
    let quien = input;
    if (this.quieto) {
      quien = this.mudo; quien.lastLook = input.lastLook; io.jump = false; input.auto = false;
      if (this.mira && p.speed < 1) p.heading += enAngulo(Math.atan2(this.mira[0] - p.x, this.mira[1] - p.z) - p.heading) * (1 - Math.exp(-dt * 6));
    }
    if (this.gira !== null) { const e = enAngulo(this.gira - p.camYaw); p.camYaw += e * (1 - Math.exp(-dt * 5)); p.camPitch += (0.16 - p.camPitch) * (1 - Math.exp(-dt * 5)); p.camDist += (p.animal.camDist - p.camDist) * (1 - Math.exp(-dt * 5)); if (Math.abs(e) < 0.03 || io.lookX) this.gira = null; }
    return p.update(dt, performance.now() / 1000, quien, io, camera);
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
    const g = this.yo, p = this.player, C = (this.chelo ||= this._llega()); g.pres = this.oculto || !this.mia.visible ? 0 : 1; g.x = s.x; g.y = s.y; g.z = s.z; g.yaw = s.heading; g.v = s.speed; g.sol = this.vida._sol(s.x, s.y + 1, s.z); g.propio = C.listo;
    const l = this.lineas?.[this.li], habla = l?.[0] === this.yo.nombre, e = { x: s.x, y: s.y, z: s.z, yaw: s.heading, v: s.speed, aire: !!s.airborne, sol: g.sol, visible: g.pres > 0, habla, conversa: this.quieto, mira: this.quieto ? this.mira : null };
    if (this.montado) {
      const f = [Math.sin(s.heading), Math.cos(s.heading)], pend = s.airborne ? 0 : Math.atan2(this.suelo(s.x + f[0] * 0.5, s.z + f[1] * 0.5) - this.suelo(s.x - f[0] * 0.5, s.z - f[1] * 0.5), 1);
      this.pend = (this.pend || 0) + (Math.max(-0.25, Math.min(0.25, pend)) - (this.pend || 0)) * (1 - Math.exp(-dt * 8));
      const gira = dt > 0 ? enAngulo(s.heading - (this.rumbo ?? s.heading)) / dt : 0; this.rumbo = s.heading; this.vuelca = (this.vuelca || 0) + (Math.max(-0.34, Math.min(0.34, -Math.atan((gira * s.speed) / 9.8) * 0.7)) - (this.vuelca || 0)) * (1 - Math.exp(-dt * 6)); // se inclina hacia adentro de la curva
      this.bici.anda(dt, s.x, s.y, s.z, s.heading, s.speed, !this.quieto && Math.hypot(this.input.move.x, this.input.move.y) > 0.1, this.vuelca, this.pend); this.bici.root.visible = this.mia.visible || p.firstPerson;
      g.pose = POSE.pedalea; g.fase = this.bici.pedal; g.ciclo = 0; C.paso(dt, { ...e, bici: { pedal: this.bici.pedal, pend: this.pend, inclina: this.vuelca, partes: this.bici.root.children } }); return;
    }
    this.rumbo = s.heading; this.vuelca = 0; const fono = !!(l?.[2] || (this.lineas && this.lineas[this.li + 1]?.[2])); C.paso(dt, { ...e, fono }); if (C.listo) return;
    // Mientras baja su cuerpo, o si no se pudo bajar, va con la figura de la gente.
    g.pose = fono ? POSE.fono : undefined; g.est = this.quieto && !g.pose ? 'charla' : null; g.q.lean = 0.03 + 0.03 * Math.max(0, s.speed - 1.5);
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
      const habla = !!l && (l.quien ?? l[0]) === g.nombre, cerca = Math.hypot(p.x - g.x, p.z - g.z) < 6;
      C.paso(dt, { x: g.x, y: g.y, z: g.z, yaw: g.yaw, v: g.v, sol: g.sol, visible: g.pres > 0 && d > 0.6 && (d < 5 || (x * f.x + y * f.y + z * f.z) / d > 0.2), habla, conversa: this.quieto && cerca, mira: cerca && !this.oculto ? [p.x, p.z] : null });
    }
    for (const c of T.values()) if (!c.usado) c.root.visible = false;
  }
  update(dt) {
    const p = this.player;
    for (const g of this.vida.elenco) if (g !== this.yo) { // los demás se quedan en su lugar y miran a quien llega
      g.y = this.suelo(g.x, g.z); g.sol = this.vida._sol(g.x, g.y + 1, g.z); const cerca = !this.oculto && g.est !== 'charla' && Math.hypot(p.x - g.x, p.z - g.z) < 6; g.yaw += enAngulo((cerca ? Math.atan2(p.x - g.x, p.z - g.z) : g.cara) - g.yaw) * (1 - Math.exp(-dt * 5));
      const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz); if (!this.viaje && d < 0.5 && d > 1e-3) { p.x = g.x + (dx / d) * 0.5; p.z = g.z + (dz / d) * 0.5; }
    }
    this._otros(dt); this.tapa?.();
    if (this.lineas && $('#h-telon').hidden && (this.lee -= dt) <= 0) this.pasaDialogo();
    if (this.luego && !this.lineas && (this.luego.en -= dt) <= 0) { this._habla(this.luego.lineas, false); this.luego = null; }
    if (this.queda !== null && this.espera && !(this.lineas && this.parado) && (this.queda -= dt) <= 0) return this._pierde();
    if (this.bus && !this.viaje && this.fueViaje && Math.hypot(this.bus.g.x - p.x, this.bus.g.z - p.z) > 45) { this.bus.quita(); this.bus = null; }
    if (this.espera && this.espera()) this._sigue();
    if ((this.t -= dt) > 0) return; this.t = 0.2;
    if (this.meta) { const m = this._resta(); this.pinta('#h-datos', `${mts(m)}${this.ui.streetNames?.current ? ' · ' + this.ui.streetNames.current : ''}`); }
    if (this.queda !== null) { this.pinta('#h-reloj', `${this.textoReloj} ${seg(Math.ceil(this.queda))}`); $('#h-reloj').classList.toggle('poco', this.queda < 60); }
  }
  pinta(s, t) { const e = $(s); if (e.textContent !== t) e.textContent = t; }
  // Metros que faltan por el recorrido; lejos de él, en línea recta. Deja anotado desde qué punto sigue, para el mapa chico.
  _resta() {
    const R = this.ruta, y = [this.player.x, this.player.z]; this.desde = 0; if (!R) return dist(y, this.meta); if (dist(y, this.meta) < 25) { this.desde = R.length; return dist(y, this.meta); }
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
