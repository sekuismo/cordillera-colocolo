// Láminas en un estudio de fondo liso, con el sombreador y la luz del juego.   node tools/gente/laminas.mjs carpeta
import fs from 'node:fs';
import { abre } from './comun.mjs';

const sal = process.argv[2] || new URL('./laminas', import.meta.url).pathname;
fs.mkdirSync(sal, { recursive: true });
const J = await abre({ puerto: 8220 });
await J.pag.addScriptTag({ path: new URL('./estudio.js', import.meta.url).pathname });
await J.pag.evaluate(() => window.__estudio.prepara());
const guarda = async (n, f) => fs.writeFileSync(`${sal}/${n}.jpg`, Buffer.from((await J.pag.evaluate(f)).split(',')[1], 'base64'));
await guarda('lamina24', async () => { // frente, lado y espalda a 3 m
  const E = window.__estudio, G = E.elenco(), T = [];
  for (let i = 0; i < 24; i++) for (let v = 0; v < 3; v++) T[Math.floor(i / 8) * 24 + v * 8 + (i % 8)] = E.foto([{ g: G[i], x: 0, z: 0, yaw: [0, Math.PI / 2, Math.PI][v] }], [0, 1.0, 3], [0, 0.95, 0], 37, 180, 360);
  return E.lamina(T, 8, 180, 360);
});
await guarda('paso', async () => { // ocho cuadros del paso, de costado
  const E = window.__estudio, G = E.elenco(), T = [];
  for (const i of [0, 3, 6]) for (let k = 0; k < 8; k++) T.push(E.foto([{ g: G[i], x: 0, z: 0, yaw: Math.PI / 2, fase: (k / 8) * 2 * Math.PI, ciclo: 1.35 * G[i].alto, v: 1.3 }], [0, 1.0, 3], [0, 0.95, 0], 37, 200, 360));
  return E.lamina(T, 8, 200, 360);
});
await guarda('caras', async () => {
  const E = window.__estudio, G = E.elenco(), T = [];
  for (const i of [0, 1, 2, 3, 4, 5, 7, 9]) T.push(E.foto([{ g: G[i], x: 0, z: 0, yaw: [0.35, -0.35][i % 2] }], [0, 1.45, 1.1], [0, 1.45, 0], 40, 320, 360));
  return E.lamina(T, 4, 320, 360);
});
await guarda('oficios', async () => {
  const E = window.__estudio, T = [];
  const de = (i, rol, mas = {}) => { const g = E.persona({ s: 7 + i * 977, mujer: i % 2 === 0, nino: false, alto: i % 2 ? 1.0 : 0.95, ancho: 1.0, oficio: false, q: { rol, mochila: false, cartera: false, bolsa: false, telefono: false, cruza: false, ...mas } }); return g; };
  const viste = (g, chaleco) => { g.q.c[7] = (g.q.c[7] & ~(3 << 10)) | (chaleco << 10); return g; };
  const casos = [
    ['guardia', viste(de(1, 'guardia'), 3)], ['barrendero', viste(de(2, 'barrendero', { jockey: true }), 1)], ['maestro', viste(de(3, 'maestro', { casco: true }), 2)], ['reparto', de(4, 'reparto', { casco: true })],
    ['bici', de(5, 'reparto', { bici: true, casco: true })], ['paño', de(6, 'vendedor', { carro: false })], ['carrito', de(8, 'vendedor', { carro: true })], ['coche', de(9, 'coche')], ['perro', de(10, 'perro')], ['bastón', de(11, 'baston', { edad: 'mayor', lean: 0.22 })],
  ];
  for (const [, g] of casos) T.push(E.foto([{ g, x: 0, z: 0, yaw: 0.9 }], [0, 1.5, 3.6], [0, 0.85, 0], 37, 320, 360));
  // sentada, conversación de tres, pareja, niño de la mano
  const s = de(12, null); T.push(E.foto([{ g: s, x: 0, z: 0, yaw: 1.1, est: 'banca' }], [0, 1.3, 3.2], [0, 0.75, 0], 37, 320, 360));
  const trio = [13, 14, 15].map((i) => de(i, null)); T.push(E.foto(trio.map((g, k) => ({ g, x: Math.sin(k * 2.094) * 0.55, z: Math.cos(k * 2.094) * 0.55, yaw: k * 2.094 + Math.PI, est: 'charla' })), [0.3, 1.6, 3.6], [0, 0.9, 0], 37, 320, 360));
  const adulto = de(17, null), nino = E.persona({ s: 4321, mujer: true, nino: true, alto: 0.68, ancho: 0.92, q: { mochila: false, bolsa: false, cartera: false } });
  T.push(E.foto([{ g: adulto, x: -0.23, z: 0, yaw: 0, mano: 1, ciclo: 0.9, fase: 1, v: 0.8 }, { g: nino, x: 0.23, z: -0.1, yaw: 0, mano: -1, ciclo: 0.6, fase: 2, v: 0.8 }], [0, 1.2, 3.4], [0, 0.8, 0], 37, 320, 360));
  const fono = de(18, null, { telefono: true }); T.push(E.foto([{ g: fono, x: 0, z: 0, yaw: 0.8 }], [0, 1.4, 3], [0, 0.95, 0], 37, 320, 360));
  // lejos (25 y 60 m, ampliados)
  const G = E.elenco().slice(0, 10);
  T.push(E.foto(G.map((g, k) => ({ g, x: (k - 4.5) * 0.7, z: -22, yaw: 0.4, ciclo: 1.2, fase: k, v: 1 })), [0, 1.6, 3], [0, 0.9, -22], 17, 320, 360));
  T.push(E.foto(G.map((g, k) => ({ g, x: (k - 4.5) * 0.9, z: -57, yaw: 0.4, ciclo: 1.2, fase: k, v: 1 })), [0, 1.6, 3], [0, 0.9, -57], 8, 320, 360));
  return E.lamina(T, 4, 320, 360);
});
console.log(J.avisos);
await J.cierra();
