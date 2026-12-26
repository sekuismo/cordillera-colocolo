// Pausa: Escape, Start o el botón ❚❚. Detiene mundo, animal, clima, sonido y voces, y al volver nada da un salto.
// El reloj del juego es performance.now(): lo leen el cronómetro del cuadro, las esperas de las habilidades, el olfato, los
// ascensos y las voces. En pausa se congela ahí mismo y al seguir continúa desde donde quedó, así nadie más tiene que saberlo.
const $ = (s) => document.querySelector(s), real = performance.now.bind(performance);
let atraso = 0, fijo = null, cuadro0 = null; // cuadro0: durante un redibujo en pausa el tiempo sí corre, para los trabajos con plazo en ms
performance.now = () => (fijo === null ? real() - atraso : cuadro0 === null ? fijo : fijo + real() - cuadro0);

export class Pausa {
  constructor({ ui, input, player, audio }) {
    Object.assign(this, { ui, input, player, audio });
    this.activa = false; this.porPanel = false; this.ficha = false; this.redibuja = 0; this.rep = {}; this.t0 = 0;
    const el = (this.el = $('#pausa')); this.caja = el.firstElementChild;
    $('#pausar').addEventListener('click', () => this.pausa());
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.abre) ui.toggle(b.dataset.abre); else this.sigue(); });
    input.on('Pausa', () => (this.activa ? this.atras(true) : this.pausa()));
    input.on('PadOn', () => ui.toast('Control conectado: los botones están en Pausa (Start), Controles', 3600));
    // Va en captura: decide antes que los atajos del juego, que en pausa no deben enterarse de ninguna tecla.
    addEventListener('keydown', (e) => this._tecla(e), true);
    // Con control, un panel abierto detiene el juego, y así la cruceta sirve para recorrerlo.
    const toggle = ui.toggle.bind(ui), showCard = ui.showCard.bind(ui), closeCard = ui.closeCard.bind(ui), teleport = player.teleport.bind(player), intro = ui.intro.bind(ui);
    ui.toggle = (n) => { toggle(n); const p = this.panel; if (p && input.dePad && !this.activa && ui.started) { this.pausa(); this.porPanel = true; } if (this.activa) { if (!p && this.porPanel && !this.ficha) this.sigue(); else this._muestra(); } };
    ui.showCard = (c, now) => { showCard(c, now); if (this.activa && now) { this.ficha = true; this._muestra(); } }; // leer un lugar desde la Guía
    ui.closeCard = () => { closeCard(); if (this.ficha) { this.ficha = false; this._muestra(); } };
    player.teleport = (...a) => { this.sigue(); teleport(...a); }; // viajar es seguir jugando
    ui.intro = () => { intro(); if (ui.bienvenida && !$('#menu [data-panel=ayuda]').offsetWidth) $('#card-foot').textContent = 'El resto de los controles está en Pausa (❚❚).'; };
    for (const t of ['input', 'change', 'click']) document.addEventListener(t, () => this._pide());
    addEventListener('resize', () => this._pide());
  }
  get panel() { return document.querySelector('.panel:not([hidden])'); }
  _pide() { if (this.activa) this.redibuja = real() + 900; } // un ajuste (la hora, los nombres) se ve de inmediato, con el mundo quieto

  pausa() {
    if (this.activa || !this.ui.started) return;
    if (document.body.classList.contains('photo')) return this._foto();
    this.activa = true; this.vuelve = null; this.porPanel = false; this.ficha = false; fijo = performance.now();
    this._suelta(); try { this.audio.ctx?.suspend(); } catch { /* sin sonido */ }
    document.body.classList.add('pausa'); this._muestra();
  }
  sigue() {
    if (!this.activa) return;
    this.activa = false; this.ficha = false; atraso = real() - fijo; fijo = cuadro0 = null;
    this.ui.toggle(null); this._suelta(); try { this.audio.ctx?.resume(); } catch { /* sin sonido */ }
    document.body.classList.remove('pausa'); this.el.hidden = true; document.activeElement?.blur(); $('#c').focus();
  }
  // Un paso atrás: ficha, panel, menú, juego. Start sale siempre al juego.
  atras(todo = false) { if (todo) this.sigue(); else if (this.ficha) this.ui.closeCard(); else if (this.panel) this.ui.toggle(null); else this.sigue(); }
  _foto() { if (this.ui.photo) this.ui.photo(false); else document.body.classList.remove('photo'); }
  _muestra() {
    if (!this.activa) return;
    document.body.classList.toggle('pausa-ficha', this.ficha); const otra = !!this.panel || this.ficha;
    this.el.hidden = false; this.el.classList.toggle('claro', otra); this.caja.hidden = otra; this._pide();
    this._foco(otra ? null : this.vuelve?.offsetWidth ? this.vuelve : this.caja.querySelector('button'));
  }
  // Suelta teclas, joystick y botones: lo apretado al pausar no sigue apretado al volver.
  _suelta() {
    const i = this.input; i.keys.clear(); i.pointers.clear(); i.jump = i.touchJump = i.touchDown = i.jumpHeld = i.descend = i.boost = false; i.lookX = i.lookY = i.zoom = 0;
    i.joy = null; i.joyVec.x = i.joyVec.y = 0; i.stickEl.classList.remove('on'); i.knob.style.transform = '';
  }
  _tecla(e) {
    if (!this.ui.started) return;
    const esc = e.code === 'Escape';
    if (!this.activa) {
      if (!esc || e.repeat || this.panel) return; // con un panel abierto, Escape lo cierra, como siempre
      e.stopImmediatePropagation(); this.pausa(); return;
    }
    if (e.code === 'Tab' || e.ctrlKey || e.metaKey) return;
    e.stopImmediatePropagation();
    if (esc && !e.repeat) this.atras();
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.code]; if (d) { e.preventDefault(); this._mueve(d); }
  }

  // --- recorrer con la cruceta, el stick o las flechas
  _lista() { return [...(this.ficha ? $('#card') : this.panel || this.caja).querySelectorAll('button, input')].filter((x) => x.offsetWidth && !x.disabled && !(this.panel && x.classList.contains('close'))); }
  _foco(x) {
    this.sel?.classList.remove('foco'); this.sel = x || null; if (!x) return;
    x.classList.add('foco'); x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'nearest' }); if (this.caja.contains(x)) this.vuelve = x;
  }
  _mueve(d) {
    const l = this._lista(), a = document.activeElement, i = l.indexOf(a), c = this.panel?.querySelector('.body');
    if (!l.length) { c?.scrollBy(0, d * 90); return; }
    this._foco(l[i < 0 ? (d > 0 ? 0 : l.length - 1) : Math.min(l.length - 1, Math.max(0, i + d))]);
    if (i === 0 && d < 0 && c) this.panel.scrollTo(0, 0), c.scrollTo(0, 0);
  }
  _lado(d) {
    const a = document.activeElement;
    if (a?.type === 'range') { const paso = Math.max(+a.step || 0, (a.max - a.min) / 20); a.value = +a.value + d * paso; a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); } else this._mueve(d);
  }
  // En el mapa, la cruceta salta al destino permitido más cercano en esa dirección, y A viaja.
  _mapa(dx, dz) {
    const u = this.ui, m = u.m.core, desde = u.target || this.player, big = $('#bigmap'), r = big.getBoundingClientRect();
    const L = u.labels.items.filter((t) => !t.far && t.group === 'localidades' && t.rank <= 2 && t.x > 0 && t.z > 0 && t.x < m.sizeX && t.z < m.sizeZ).concat(u.lugares.filter((l) => u.seen.has(l.id)));
    let mejor = null, bc = Infinity;
    for (const t of L) { const x = t.x - desde.x, z = t.z - desde.z, a = x * dx + z * dz, b = Math.abs(x * dz - z * dx); if (a < 400 || b > a * 1.2) continue; const c = a + b * 2; if (c < bc) { bc = c; mejor = t; } }
    if (mejor) big.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + (mejor.x / m.sizeX) * r.width, clientY: r.top + (mejor.z / m.sizeZ) * r.height }));
  }
  _control() {
    const g = this.input._pad(); if (!g) return;
    const b = g.buttons, P = this.input.padPrev, ax = g.axes, t = real(), down = (i) => !!b[i] && (b[i].pressed || b[i].value > 0.5);
    const nuevo = (i) => down(i) && !P[i], dir = { arriba: down(12) || ax[1] < -0.6, abajo: down(13) || ax[1] > 0.6, izq: down(14) || ax[0] < -0.6, der: down(15) || ax[0] > 0.6 };
    const va = {}; for (const k in dir) { if (!dir[k]) this.rep[k] = 0; else if (!this.rep[k] || t > this.rep[k]) { va[k] = true; this.rep[k] = t + (this.rep[k] ? 130 : 420); } } // mantener apretado repite
    const A = nuevo(0), B = nuevo(1), S = nuevo(9), Y = nuevo(3);
    for (let i = 0; i < 16 && i < b.length; i++) P[i] = down(i); // el juego no debe ver estos botones al volver
    if (S) return this.atras(true); if (B) return this.atras();
    if (Y) return this.ui.toggle('mapa');
    const enMapa = this.panel?.id === 'panel-mapa', c = this.panel?.querySelector('.body');
    if (Math.abs(ax[3] || 0) > 0.3 && c) for (const e of [c, this.panel]) e.scrollBy(0, ax[3] * 14);
    if (va.arriba || va.abajo) enMapa ? this._mapa(0, va.arriba ? -1 : 1) : this._mueve(va.arriba ? -1 : 1);
    if (va.izq || va.der) enMapa ? this._mapa(va.izq ? -1 : 1, 0) : this._lado(va.izq ? -1 : 1);
    if (A) { const a = enMapa ? $('#map-go') : this._lista().includes(document.activeElement) ? document.activeElement : null; if (a && a.offsetWidth) a.click(); }
  }
  // Al comienzo de cada cuadro. Devuelve false si el cuadro no debe correr.
  corre() {
    if (!this.activa) return true;
    this._control(); if (!this.activa) return true;
    if (real() > this.redibuja) return false;
    cuadro0 = real(); queueMicrotask(() => { cuadro0 = null; }); return true;
  }
}
