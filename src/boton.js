// Lo que no hace falta para el botón de jugar se pide recién cuando aparece: así no le quita red a lo que sí.
// main.js llama a yaHayBoton(). Fuera del juego (Node, páginas de prueba sin botón) no se espera nada.
let listo;
export const alBoton = new Promise((ok) => { listo = ok; if (typeof document === 'undefined' || !document.querySelector('#start')) ok(); });
export const yaHayBoton = () => listo();
export const pideDespues = (url) => alBoton.then(() => fetch(url));
