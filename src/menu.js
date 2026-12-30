// Menú de inicio. Se carga antes que el resto del juego: aparece de inmediato y se puede usar mientras el mundo baja por detrás.
// Lo elegido aquí (animal y lugar) lo recogen ui.js y recorrido.js cuando están listos; si alguien aprieta Jugar antes, parte solo.
import { ANIMALS, ANIMAL_IDS } from './animals.js';

const $ = (s) => document.querySelector(s);
const lee = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
const vuelta = (l, i, d) => l[(i + d + l.length) % l.length];

class Menu {
  constructor() {
    const ui = lee('cordillera:v1'), rec = lee('cordillera:recorrido:v1');
    this.ui = null; this.listo = false; this.espera = false; this.modo = 'libre'; // 'historia': lo que parte al terminar de cargar
    this.animal = ANIMALS[ui.animal] ? ui.animal : 'colocolo';
    this.lugares = [...(Array.isArray(rec.pos) ? [{ id: 'sigue', n: 'Donde quedaste' }] : []), { id: 'plaza', n: 'Plaza de Armas' }, { id: 'mahuida', n: 'Parque Mahuida' }];
    this.lugar = Array.isArray(rec.pos) ? 'sigue' : ui.seen?.length || ui.bienvenida ? 'mahuida' : 'plaza'; // quien ya jugaba parte donde siempre
    this.alAnimal = this.alLugar = this.alHistoria = this.alIntro = null; // los ponen ui.js y recorrido.js

    for (const [id, f] of [['#elige-animal', (d) => this.pasaAnimal(d)], ['#elige-lugar', (d) => this.pasaLugar(d)]])
      $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); f(b ? +b.dataset.d : 1); });
    $('#antes').addEventListener('click', (e) => { this.modo = 'libre'; this._espera(true, !e.detail); });
    $('#historia').addEventListener('click', (e) => { this.modo = 'historia'; this.listo ? this.alHistoria?.() : this._espera(true, !e.detail); });
    $('#ver-intro').addEventListener('click', () => this.alIntro?.());
    $('#espera-vuelve').addEventListener('click', (e) => this._espera(false, !e.detail));
    for (const b of document.querySelectorAll('#opciones [data-abre], #ver-creditos')) b.addEventListener('click', () => this.panel(b.dataset.abre));
    // Mientras no está ui.js, los paneles se cierran desde aquí.
    for (const b of document.querySelectorAll('.panel .close')) b.addEventListener('click', () => { if (!this.ui) this.panel(null); });
    addEventListener('keydown', (e) => this._tecla(e));
    this.pinta();
  }
  get abierto() { return document.body.classList.contains('en-menu'); }
  get principal() { return this.listo ? $('#start') : $('#antes'); }

  pasaAnimal(d) { this.animal = vuelta(ANIMAL_IDS, ANIMAL_IDS.indexOf(this.animal), d); this.pinta(); this.alAnimal?.(this.animal); }
  pasaLugar(d) { this.lugar = vuelta(this.lugares, this.lugares.findIndex((l) => l.id === this.lugar), d).id; this.pinta(); this.alLugar?.(this.lugar); }
  pinta() {
    const a = ANIMALS[this.animal], l = this.lugares.find((x) => x.id === this.lugar) || this.lugares[0];
    for (const [id, n, t] of [['#elige-animal', a.n, a.lema], ['#elige-lugar', l.n, l.t || '']]) {
      const e = $(id); e.querySelector('b').textContent = n; e.querySelector('small').textContent = t; e.setAttribute('aria-valuetext', t ? `${n}. ${t}` : n);
    }
    $('#start').textContent = $('#antes').textContent = l.id === 'sigue' ? 'Continuar' : 'Jugar';
  }
  panel(n) {
    if (this.ui) return this.ui.toggle(n);
    for (const p of document.querySelectorAll('.panel')) p.hidden = n === null || p.id !== 'panel-' + n || !p.hidden;
  }

  // ¿La introducción (intro.js) sale sola? Solo la primera vez. ?intro=1 la muestra siempre y ?intro=0 nunca. No sale en un navegador
  // manejado por un programa (las pruebas y capturas de tools/) ni si la persona pidió menos movimiento.
  tocaIntro() {
    const q = new URLSearchParams(location.search).get('intro'); if (q) return q !== '0';
    if (navigator.webdriver || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try { return !localStorage.getItem('cordillera:intro:v1'); } catch { return false; }
  }

  // --- carga
  avance(f) { const p = Math.round(f * 100); $('#bar i').style.width = p + '%'; $('#status').textContent = `Cargando Santiago… ${p} %`; }
  falla(texto) { this._espera(false); $('#antes').disabled = $('#historia').disabled = true; $('#carga').classList.add('falla'); $('#status').textContent = texto; }
  _espera(si, foco = false) { this.espera = si; $('#intro').classList.toggle('espera', si); if (foco) (si ? $('#espera-vuelve') : this.modo === 'historia' ? $('#historia') : $('#antes')).focus({ preventScroll: true }); }
  // El juego está andando detrás del menú. Devuelve true si ya habían apretado Jugar.
  queda(ui) {
    this.ui = ui; this.listo = true; const foco = document.activeElement === $('#antes');
    $('#antes').hidden = true; $('#start').hidden = false; $('#abre-ajustes').disabled = $('#ver-intro').disabled = false;
    if (foco) $('#start').focus({ preventScroll: true });
    return this.espera;
  }
  abre() { document.body.classList.add('en-menu'); $('#intro').classList.remove('gone', 'espera'); this.espera = false; this.pinta(); document.activeElement?.blur(); }
  cierra() { document.body.classList.remove('en-menu'); $('#intro').classList.add('gone'); }

  // --- teclado y control: arriba y abajo recorren, izquierda y derecha cambian, Enter o A eligen
  _lista() { return [...document.querySelectorAll('#opciones > button, #opciones > .elige')].filter((x) => x.offsetWidth && !x.disabled); }
  mueve(d) { const l = this._lista(), i = l.indexOf(document.activeElement); l[i < 0 ? 0 : (i + d + l.length) % l.length]?.focus(); }
  lado(d) { document.activeElement?.id === 'elige-lugar' ? this.pasaLugar(d) : this.pasaAnimal(d); }
  elige() { const a = document.activeElement, l = this._lista(); if (this.espera) return; (l.includes(a) ? a : this.principal).click(); }
  _tecla(e) {
    if (!this.abierto || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.panel:not([hidden])')) { if (e.code === 'Escape' && !this.ui) this.panel(null); return; }
    if (this.espera) { if (e.code === 'Escape') this._espera(false, true); return; }
    const f = { ArrowUp: () => this.mueve(-1), ArrowDown: () => this.mueve(1), ArrowLeft: () => this.lado(-1), ArrowRight: () => this.lado(1) }[e.code];
    if (f) { e.preventDefault(); f(); } else if (e.code === 'Enter' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); this.elige(); }
  }
}
export const menu = typeof document === 'undefined' ? { avance() {} } : new Menu(); // sin página: los arneses de tools/ corren main.js por tramos en Node
