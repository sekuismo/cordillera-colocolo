// Caída que enseña: cuánto caíste, cuánto se aguanta, qué hacer distinto, y cómo pasar a modo paseo. No alarga la vuelta al juego.
const $ = (s) => document.querySelector(s), GRAVEDAD = 22; // la misma de player.js: altura a plomo que da el golpe fatal = v² / 2g
export class Caida {
  constructor({ ui, input, player }) {
    Object.assign(this, { ui, input, player }); this.pend = null;
    $('#death-text').insertAdjacentHTML('afterend', '<span id="death-limite"></span><span id="death-consejo"></span><button id="death-paseo"></button>');
    $('#death em').textContent = 'Vuelves enseguida al último lugar seguro.';
    const death = ui.death.bind(ui), mapa = input.handlers.KeyM;
    ui.death = (texto, m) => { if (texto === null) this._vuelve(); else this._cae(texto, m); death(texto); };
    $('#death-paseo').addEventListener('click', () => this.paseo());
    input.on('KeyM', () => { if (player.dead > 0 && !player.free) this.paseo(); else mapa(); }); // muerto no se abre el mapa: M (Y en el control) sirve para esto
  }
  _cae(texto, m) {
    const A = this.player.animal, tope = Math.round(A.lethal ** 2 / (2 * GRAVEDAD)), k = this.ui.mando, n = this.ui.progress?.data.muertes || 0;
    const saltar = { teclado: 'Espacio', tactil: 'Saltar', control: 'A' }[k];
    const limite = A.fly ? `Un ${A.corto.toLowerCase()} no aguanta un golpe de más de ${Math.round(A.lethal * 3.6)} km/h.` : m < tope * 0.95 ? `Fueron menos de los ${tope} m que aguanta un ${A.corto.toLowerCase()}, pero también cuenta la velocidad que traías.` : `Un ${A.corto.toLowerCase()} aguanta cerca de ${tope} m a plomo.`;
    const consejos = A.fly ? [`Llega bajo y planeando, y aletea con ${saltar} antes de tocar el suelo.`, 'Para bajar mucho, hazlo en círculos anchos en vez de en picada.']
      : ['Baja en zigzag: caer sobre una ladera inclinada golpea menos que caer en plano.', 'Antes de saltar, acércate despacio al borde y mira hacia abajo.', 'Si vas a caer, busca agua: amortigua el golpe.'];
    const consejo = consejos[Math.max(0, n - 1) % consejos.length];
    $('#death-limite').textContent = limite; $('#death-consejo').textContent = consejo;
    const b = $('#death-paseo'); b.hidden = this.player.free; b.disabled = false; b.textContent = `Cambiar a modo paseo${{ teclado: ' (M)', tactil: '', control: ' (Y)' }[k]}`;
    // Las primeras veces, lo mismo queda en una ficha al volver, para leerlo con calma mientras se juega.
    this.pend = n <= 3 ? { tag: 'Caída fatal', title: texto.replace(/\.$/, ''), text: `${limite} ${consejo}`, foot: 'En modo paseo no hay cansancio ni caídas fatales. Se cambia también en Ajustes.', accion: ['Cambiar a modo paseo', () => { this.paseo(); this.ui.closeCard(); }] } : null;
  }
  _vuelve() { const c = this.pend; this.pend = null; if (c && !this.player.free) this.ui.showCard(c); }
  paseo() {
    const l = $('#libre'); if (!l.checked) { l.checked = true; l.dispatchEvent(new Event('change', { bubbles: true })); }
    const b = $('#death-paseo'); b.textContent = 'Modo paseo activado'; b.disabled = true; this.pend = null;
  }
}
