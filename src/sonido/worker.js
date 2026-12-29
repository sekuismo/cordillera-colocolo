// Genera los sonidos fuera del hilo principal y los entrega de a uno.
import { NOMBRES, genera, impulso, SR } from './sintesis.js';

postMessage({ nombre: '_impulso', sr: SR, datos: impulso() });
for (const nombre of NOMBRES) { const datos = genera(nombre); postMessage({ nombre, sr: SR, datos }, [datos.buffer]); }
