// Pantalla despejada: qué datos quedan fijos y de qué tamaño es la letra. Guarda lo suyo aparte de los demás ajustes.
const STORE = 'cordillera:pantalla:v1', TAMANOS = [1, 1.15, 1.3];
export class Pantalla {
  constructor() {
    const d = (this.d = { datos: false, letra: 1 }), $ = (s) => document.querySelector(s);
    try { Object.assign(d, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* sin almacenamiento */ }
    if (!TAMANOS.includes(d.letra)) d.letra = 1;
    const save = () => { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch { /* sin almacenamiento */ } };
    const datos = $('#datos'), botones = [...document.querySelectorAll('#letra button')];
    // Alto real del recuadro del lugar y del aviso: en el teléfono vertical, lo que va debajo se acomoda a ellos (ver index.html).
    const lugar = $('#place'), aviso = $('#toast'), pone = (n, v) => { if (v > 0) document.documentElement.style.setProperty(n, Math.ceil(v) + 'px'); };
    const mide = () => { pone('--lugar', lugar.getBoundingClientRect().bottom); pone('--aviso', aviso.getBoundingClientRect().height); };
    if (window.ResizeObserver) { const o = new ResizeObserver(mide); o.observe(lugar); o.observe(aviso); }
    const aplica = () => {
      document.body.classList.toggle('despejada', !d.datos); document.body.classList.toggle('letra-grande', d.letra > 1);
      document.documentElement.style.setProperty('--letra', d.letra); datos.checked = !!d.datos;
      botones.forEach((b, i) => { b.classList.toggle('on', TAMANOS[i] === d.letra); b.setAttribute('aria-pressed', TAMANOS[i] === d.letra); });
      mide();
    };
    datos.addEventListener('change', () => { d.datos = datos.checked; aplica(); save(); });
    botones.forEach((b, i) => b.addEventListener('click', () => { d.letra = TAMANOS[i]; aplica(); save(); }));
    aplica();
    // Ampliar con dos dedos sobre fichas y paneles es del navegador; sobre el paisaje, el pellizco mueve la cámara. Con la
    // pantalla ya ampliada, el pellizco sirve en todas partes: si no, no habría cómo volver.
    const v = window.visualViewport; if (v) v.addEventListener('resize', () => document.body.classList.toggle('ampliada', v.scale > 1.01));
  }
}
