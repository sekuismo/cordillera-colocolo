// 12 lugares de la ciudad, con la figura nueva o la de antes: captura, órdenes de dibujo, triángulos, CPU, muros y choques.
//   node tools/gente/vistas.mjs carpeta nueva|antes nombre[,nombre…]   (la «antes» usa las cámaras que dejó la «nueva»)
import fs from 'node:fs';
import { abre } from './comun.mjs';

const LUGARES = { // [lon, lat, hora]
  ahumada: [-70.65045, -33.43980, 13], plaza_armas: [-70.65040, -33.43775, 11], alameda: [-70.65050, -33.44370, 17], huerfanos: [-70.65200, -33.44010, 12],
  providencia: [-70.61500, -33.42680, 18], nunoa: [-70.59430, -33.45560, 19], florida: [-70.59820, -33.51880, 12], puente_alto: [-70.57560, -33.60950, 16],
  barrio: [-70.59700, -33.45600, 10], paradero: [-70.61100, -33.42560, 8], san_jose: [-70.35250, -33.64060, 15], noche: [-70.63450, -33.43300, 22],
};
const [sal, cual, nombres] = process.argv.slice(2), nueva = cual === 'nueva';
fs.mkdirSync(sal, { recursive: true });
const J = await abre({ puerto: 8300 + (process.pid % 600), q: `q=${process.env.Q || 'hi'}` + (nueva ? '' : '&gente=0'), w: 960, h: 540 });
for (const nombre of nombres.split(',')) {
  const t0 = Date.now(), [lon, lat, hora] = LUGARES[nombre];
  await J.pag.evaluate(([lon, lat, hora]) => {
    const J = window.__juego, m = J.vida.zonas[0], C = window.__m || (window.__m = null); void C; void m;
    return fetch('/data/manifest.json').then((r) => r.json()).then((M) => { const x = (lon - M.core.west) * M.mPerDegLon, z = (M.core.north - lat) * M.mPerDegLat; J.player.teleport(x, z, 0); J.env.setHour(hora); });
  }, [lon, lat, hora]);
  let antes = '', iguales = 0;
  for (let i = 0; i < 70 && iguales < 4; i++) {
    const firma = await J.pag.evaluate(() => { const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 4; k++) J.frame(); J.scene.visible = true; let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } }); return n + '/' + v + '/' + J.vida.gente.length + '/' + J.vida.cuadros.size; });
    await J.pag.waitForTimeout(250);
    iguales = J.pend() <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const camF = `${sal}/camara_${nombre}.json`, dada = !nueva && fs.existsSync(camF) ? JSON.parse(fs.readFileSync(camF, 'utf8')) : null;
  const r = await J.pag.evaluate(([dada, nueva]) => {
    const J = window.__juego, V = J.vida, c = J.camera, P = J.player, px = P.x, pz = P.z;
    const paso = (dt) => { c.updateMatrixWorld(); V.update(dt, c, P, J.env.elevation); };
    c.position.set(px, P.y + 1.65, pz); c.lookAt(px, P.y + 1.4, pz - 10); c.updateMatrixWorld();
    // Se vuelve a poblar desde cero para que las dos versiones partan iguales, y se deja andar 25 s.
    V._vacia(); for (let i = 0; i < 40; i++) paso(0.02); for (let i = 0; i < 375; i++) paso(1 / 15);
    let cam = dada;
    if (!cam) { // a la altura del suelo, unos metros antes de la gente, mirando hacia donde se ve más
      let m = -1;
      for (const o of V.gente) for (let a = 0; a < 12; a++) {
        const t = a * 0.5236, fx = Math.sin(t), fz = Math.cos(t), x = o.x - fx * 5, z = o.z - fz * 5;
        if (!V._en(x, z) || V._tramo(x, z, fx, fz, 14) < 8 || Math.hypot(o.x - px, o.z - pz) > 45) continue;
        let n = 0; for (const g of V.gente) { const dx = g.x - x, dz = g.z - z, d = Math.hypot(dx, dz); if (d > 2.8 && d < 25 && (dx * fx + dz * fz) / d > 0.88 && V._tramo(x, z, dx / d, dz / d, d) >= d - 0.6) n += 1 / (1 + d / 7); if (d < 2) n -= 1; }
        if (n > m) { m = n; cam = { x, y: V._suelo(x, z) + 1.65, z, fx, fz }; }
      }
      cam = cam || { x: px, y: V._suelo(px, pz) + 1.65, z: pz, fx: 0, fz: -1 };
    }
    const mira = () => { c.position.set(cam.x, cam.y, cam.z); c.lookAt(cam.x + cam.fx * 10, cam.y - 0.9, cam.z + cam.fz * 10); c.updateMatrixWorld(); };
    mira();
    // muros y unas con otras, 20 s más
    let fuera = 0, pares = 0, muestras = 0, gente = 0; const quienes = {};
    for (let i = 0; i < 300; i++) { paso(1 / 15); if (i % 10) continue; muestras++; const G = V.gente.filter((g) => g.pres > 0.5); gente += G.length;
      for (let a = 0; a < G.length; a++) { const g = G[a]; if (g.est !== 'banca' && !g.fuera && V.cuadros.get(Math.floor(g.x / 64) * 65536 + Math.floor(g.z / 64))?.pasa && !V._en(g.x, g.z)) fuera++;
        for (let b = a + 1; b < G.length; b++) if (Math.abs(g.x - G[b].x) < 0.35 && Math.abs(g.z - G[b].z) < 0.35 && Math.hypot(g.x - G[b].x, g.z - G[b].z) < 0.35) { pares++; const de = (o) => (o.guia ? 'niño' : o.hijo ? 'adulto' : o.est || (o.q && o.q.rol) || (o.v < 0.1 ? 'quieto' : 'anda')); const k = [de(g), de(G[b])].sort().join('+'); quienes[k] = (quienes[k] || 0) + 1; } } }
    const ms = []; for (let i = 0; i < 200; i++) { const t = performance.now(); paso(1 / 60); ms.push(performance.now() - t); }
    ms.sort((a, b) => a - b); const t1 = performance.now(); for (let i = 0; i < 1000; i++) paso(1 / 60); const media = (performance.now() - t1) / 1000;
    // triángulos: en la vista y con las 180 puestas (todas, sin recortar por el campo visual)
    J.env.update(c, 10, 0); paso(1e-4);
    const viejos = (M) => M.mesh.geometry.instanceCount * M.mesh.geometry.index.count / 3;
    const tri = V.viva ? V.viva.tri : viejos(V.finas) + viejos(V.gruesas);
    let tri180, viejaVista = tri, vieja180; if (V.viva) viejaVista = V.viva.vieja;
    if (V.viva) { V.viva.empieza(0, cam.x, cam.z); for (const g of V.gente) { const x = g.x - cam.x, y = g.y - cam.y, z = g.z - cam.z; V.viva.pon(g, x, y, z, Math.hypot(x, y + 0.9, z), 1, 0); } V.viva.cierra(); tri180 = V.viva.tri; vieja180 = V.viva.vieja; paso(1e-4); }
    else tri180 = V.gente.reduce((s, g) => s + (Math.hypot(g.x - cam.x, g.y + 0.9 - cam.y, g.z - cam.z) < 32 ? 700 : 124), 0);
    J.cat.root.visible = false; J.city.update(c, J.env.elevation); J.infra?.update(c); J.urban?.update(c, J.env.elevation); J.objetos?.update(c);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position); J.terrain.update(c); J.props.update(c, 0); paso(1e-4);
    J.renderer.info.autoReset = true; J.renderer.render(J.scene, c);
    const calls = J.renderer.info.render.calls, total = J.renderer.info.render.triangles, png = J.renderer.domElement.toDataURL('image/jpeg', 0.85);
    // cuántas de esas órdenes son de la gente: se vuelve a dibujar sin sus mallas
    const mallas = (V.viva ? [V.viva.mesh] : [V.finas.mesh, V.gruesas.mesh]).filter((o) => o.visible); for (const o of mallas) o.visible = false;
    J.renderer.render(J.scene, c); const callsGente = calls - J.renderer.info.render.calls; for (const o of mallas) o.visible = true;
    // personas distintas entre las 60 más cercanas
    let distintas = null;
    if (V.viva) distintas = new Set(V.gente.slice().sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z)).slice(0, 60).map((g) => { const L = g.q; return [L.sexo, L.edad, L.grueso > 0.008 ? 'g' : L.grueso < -0.006 ? 'd' : 'm', L.corte, L.mono, L.jockey, L.casco, L.c.slice(0, 3).join(), L.c[7], L.mochila, L.bolsa, L.pierna > 0.5].join('|'); })).size;
    const roles = {}; if (V.viva) for (const g of V.gente) { const k = g.q.rol || (g.est === 'banca' ? 'sentado' : g.est === 'charla' ? 'conversando' : g.est === 'espera' ? 'esperando' : g.guia ? 'niño de la mano' : null); if (k) roles[k] = (roles[k] || 0) + 1; }
    return { cam, png, m: { n: V.gente.length, calls, callsGente, total, tri, tri180, viejaVista, vieja180: vieja180 || tri180, ms: +media.toFixed(3), msMax: +ms[199].toFixed(2), fuera: +(fuera / muestras).toFixed(2), pares: +(pares / muestras).toFixed(2), gente: Math.round(gente / muestras), quienes, distintas, armado: V.viva ? +V.viva.ms.toFixed(1) : 0, roles } };
  }, [dada, nueva]);
  if (nueva) fs.writeFileSync(camF, JSON.stringify(r.cam));
  fs.writeFileSync(`${sal}/${nombre}_${cual}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
  fs.writeFileSync(`${sal}/${nombre}_${cual}.json`, JSON.stringify({ ...r.m, cam: r.cam, hora, avisos: J.avisos }));
  console.log(cual, nombre, ((Date.now() - t0) / 1000).toFixed(0) + ' s', JSON.stringify(r.m), J.avisos.slice(0, 3));
}
await J.cierra();
