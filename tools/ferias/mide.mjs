// Órdenes de dibujo, triángulos y milisegundos de armado.  node tools/ferias/mide.mjs salida.json [--q hi|lo] [--sin] [--camina]
// Cada vista se mide dos veces en la misma página: con ferias y apagándolas (malla, gente extra y calle cortada).
// 12 vistas: el pasillo de 10 ferias, una desde lejos y una sin ninguna feria cerca. --camina: tiempos de ferias.update.
import fs from 'node:fs';
import { abre } from './navegador.mjs';
import { ferias, vistas, diaDe, en } from './vistas.mjs';

const [salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const todas = ferias(), por = (id) => todas.find((q) => q.id === id);
const J = await abre(+process.env.PUERTO || 8160, { q: op('q', 'hi'), extra: r.includes('--sin') ? '&ferias=0' : '' });
const V = [37, 55, 81, 136, 152, 265, 295, 336, 383, 407].map((id) => ({ n: id + ' pasillo', q: por(id), v: vistas(por(id)).pasillo }));
V.push({ n: '225 lejos', q: por(225), v: vistas(por(225)).lejos });
const lejos = (x, z) => todas.every((q) => Math.hypot(q.x - x, q.z - z) - q.R > 900);
const s = por(37); let x = s.x, z = s.z; for (let k = 1; !lejos(x, z); k++) x = s.x + k * 250;
V.push({ n: 'sin feria', q: null, v: { pies: [x, z], ojo: [x, 1.7, z], mira: [x + 20, 1.5, z] } });
const out = { vistas: [] };
if (!r.includes('--camina')) for (const { n, q, v } of V) {
  await J.va({ ...v, hora: q ? Math.min(q.h1 - 1, Math.max(q.h0 + 1, 11.5)) : 11.5, dia: q ? diaDe(q) : 0 });
  const mide = async (si) => {
    await J.pag.evaluate((si) => {
      const G = window.__juego, V = G.vida, f = G.ferias, c = G.camera;
      f.group.visible = si; V.ferias = V.autos.ferias = si ? f : null;
      V.gente.length = 0; V.cuadros.clear(); V.ult = null; V.obra = null; V.quieto = ''; V.ax = NaN;
      G.scene.visible = false; for (let k = 0; k < 150; k++) G.cuadro(); G.scene.visible = true;
    }, si);
    return J.pag.evaluate(() => {
      const G = window.__juego, i = G.renderer.info; i.autoReset = false; G.cuadro(); i.reset(); G.cuadro(); const o = { ordenes: i.render.calls, triangulos: i.render.triangles, mios: G.ferias.group.visible ? G.ferias.stats.tris : 0, gente: G.vida.gente.length, sinLugar: G.ferias.falto ? 1 : 0, llena: +(G.ferias.malla.tope / G.ferias.malla.max).toFixed(2) }; i.autoReset = true; return o;
    });
  };
  for (let k = q ? 1 : 4; k > 0; k--) await mide(true);
  const con = await mide(true);
  // las órdenes propias: se esconde solo la malla de las ferias
  const solas = await J.pag.evaluate(() => { const G = window.__juego, i = G.renderer.info; i.autoReset = false; const n = () => { i.reset(); G.cuadro(); return i.render.calls; }; const d = []; for (let k = 0; k < 5; k++) { G.ferias.group.visible = true; const a = n(); G.ferias.group.visible = false; d.push(a - n()); } G.ferias.group.visible = true; i.autoReset = true; return d.sort((p, q) => p - q)[2]; });
  const sin = await mide(false);
  const m = { propias: solas, ordenes: [sin.ordenes, con.ordenes], triangulos: [sin.triangulos, con.triangulos], nuevos: con.triangulos - sin.triangulos, malla: con.mios, gente: [sin.gente, con.gente], llena: con.llena, sinLugar: con.sinLugar };
  out.vistas.push({ n, ...m }); console.log(n, JSON.stringify(m));
  await mide(true);
}
else {
  const ms = [];
  for (const id of [55, 152, 407]) {
    const q = por(id);
    await J.va({ ...vistas(q).pasillo, hora: 11.5, dia: diaDe(q) });
    const P = []; for (let m = 0; m < Math.min(260, q.f.ranuras.length * 3 - 5); m += 0.25) { const a = en(q, m); P.push([a.x, a.z, a.ux, a.uz]); }
    const t = await J.pag.evaluate((P) => {
      const G = window.__juego, f = G.ferias; G.scene.visible = false; f.stats.cuadros = []; const y = G.vista[1];
      for (const [x, z, ux, uz] of P) { G.player.teleport(x, z, Math.atan2(ux, uz)); G.vista = [x, y, z, x + ux * 10, y - 0.4, z + uz * 10]; G.cuadro(); }
      G.scene.visible = true; return f.stats.cuadros;
    }, P);
    ms.push(...t);
  }
  ms.sort((a, b) => a - b); const p = (k) => +ms[Math.min(ms.length - 1, Math.floor(ms.length * k))].toFixed(2);
  out.armado = { cuadros: ms.length, mediana: p(0.5), p95: p(0.95), p99: p(0.99), peor: p(1) }; console.log(JSON.stringify(out.armado));
}
out.avisos = [...new Set(J.avisos)]; console.log('avisos:', out.avisos.slice(0, 5));
fs.writeFileSync(salida, JSON.stringify(out));
await J.cierra();
