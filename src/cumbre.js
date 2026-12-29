// Cumbre del San Cristóbal: lo que rodea a la Virgen. Gradas con jardineras del anfiteatro, altar techado, iglesia, café Tudor,
// quioscos de la Terraza Bellavista, las siete cruces del Camino de las Siete Palabras, el calvario blanco, las campanas, faroles,
// banderas y los árboles y palmas del plano. Plantas y trazados: OpenStreetMap (ODbL). Formas y colores: fotos libres de Wikimedia
// Commons y Mapillary (CC BY y CC BY-SA). Sin foto, y por lo tanto supuestos y simples: salón de retiro,
// acogida, baños, oficina del parque y central de transmisiones.
// Se dibuja en las mallas de cerros.js (C: Cerros; M: se ve hasta 1500 m; F: detalle, hasta 420 m), que además da choque y pisos.
const HORMIGON = [0.29, 0.255, 0.21], LOSA = [0.36, 0.33, 0.28], PIEDRA = [0.2, 0.188, 0.17], PIEDRA2 = [0.15, 0.14, 0.127], CLARA = [0.42, 0.37, 0.31], BLANCO = [0.62, 0.62, 0.6], HUESO = [0.5, 0.47, 0.4];
const TEJA = [0.09, 0.06, 0.047], ZINC = [0.15, 0.147, 0.138], SOMBRA = [0.022, 0.022, 0.024], VIDRIO = [0.035, 0.045, 0.06], NEGRO = [0.02, 0.02, 0.021], MADERA = [0.13, 0.06, 0.028], BRONCE = [0.07, 0.055, 0.035], CAMPANA = [0.16, 0.115, 0.06];
const BANCA = [0.015, 0.2, 0.09], SETO = [0.045, 0.095, 0.022], TOLDO = [0.42, 0.39, 0.31], AZUL = [0.1, 0.13, 0.34], ROJO = [0.36, 0.03, 0.025];

// Gradas: cada seto del plano marca una jardinera, de poniente a oriente [x, z, x, z].
const GRADAS = [[15430.3, 41694, 15443.7, 41698.7], [15431.6, 41691.4, 15444.5, 41695.7], [15433, 41688.8, 15445.3, 41692.8], [15434.6, 41685.8, 15445.9, 41689.9], [15435.8, 41683, 15447, 41686.9], [15436.7, 41680.1, 15447.9, 41683.7], [15450.6, 41684.7, 15459, 41686.5], [15449.7, 41687.7, 15458.4, 41689.6], [15448.8, 41690.9, 15457.9, 41692.8], [15448, 41693.7, 15457.3, 41695.8], [15447.3, 41696.5, 15456.7, 41698.6], [15446.5, 41699.5, 15455.9, 41701.5], [15459, 41702.2, 15471.5, 41702.6], [15459.5, 41699.2, 15471.8, 41699.6], [15460.1, 41695.9, 15471.6, 41696.4], [15460.7, 41692.9, 15471.5, 41693.5], [15461.2, 41690, 15471.7, 41690.6], [15461.8, 41687.1, 15471.8, 41687.8], [15439.4, 41675.1, 15448.3, 41678], [15441.1, 41672.3, 15449.4, 41674.4], [15453.1, 41675.2, 15460.8, 41676.8], [15453.9, 41671.8, 15461.4, 41673.4], [15454.6, 41668.4, 15462, 41669.9], [15455.1, 41665.7, 15462.6, 41667.2], [15455.8, 41662.7, 15463.1, 41664.2], [15465.9, 41664.5, 15473.9, 41664.6], [15465.5, 41667.4, 15473.6, 41667.4], [15464.8, 41670.3, 15473.2, 41670.4], [15464.3, 41673.6, 15473, 41673.5], [15463.7, 41677, 15472.7, 41677]];
// Setos recortados [puntos, ancho, alto].
const SETOS = [[[[15463.6, 41681.1], [15471, 41681.3]], 1.5, 1.25], [[[15452.6, 41679.1], [15459.2, 41680.6]], 1.5, 0.9], [[[15466.2, 41661.2], [15473.2, 41661.3]], 0.9, 0.9], [[[15457, 41659.9], [15464.2, 41661.3]], 0.8, 0.8], [[[15441.6, 41723.7], [15451.6, 41726.5]], 0.9, 1]];
// Muros de contención y pretiles del plano [puntos, color, alto sobre el suelo, grosor].
const PRETILES = [[[[15462.7, 41628], [15457.9, 41630.6], [15454.7, 41633.4], [15452.8, 41636], [15449, 41641.3], [15449, 41643.8], [15450.6, 41645.8], [15452.9, 41651.8], [15452.7, 41659.3]], HORMIGON, 0.75],
  [[[15447.7, 41664], [15446.6, 41664.5], [15440.5, 41662.3]], CLARA, 0.7], [[[15415.6, 41669.3], [15414.1, 41669.8], [15412.5, 41672.4]], CLARA, 0.7],
  [[[15455.7, 41637.7], [15459.6, 41640.5], [15463.9, 41641.8], [15469, 41641.7], [15474.3, 41638.8]], HORMIGON, 0.12],
  [[[15488.4, 41699.4], [15494.2, 41696.2], [15494.3, 41695], [15504.3, 41687.5], [15507.8, 41684.4], [15513.9, 41678.2], [15513.2, 41677.2], [15517.6, 41671.4], [15528.6, 41651.2], [15527, 41650.3]], HORMIGON, 0.95],
  [[[15477.3, 41693], [15478.5, 41692.6], [15494.2, 41686.1], [15501.3, 41681.6], [15502, 41682.6], [15504.8, 41680.9], [15518.8, 41657.2]], HORMIGON, 0.95],
  [[[15479.6, 41682.6], [15486.7, 41679.7], [15495.7, 41669.3]], PIEDRA, 0.6, 1], [[[15475.4, 41677.6], [15478.5, 41674.7], [15479.2, 41667.8], [15480.4, 41665.6]], PIEDRA, 0.4, 1]];
// Siete Palabras, en su orden: [x, z, mira hacia x, z, brazo, pie]. Los colores resumen la pintura de cada cruz, sin copiarla.
const CRUCES = [[15474, 41702, 15468, 41707, [0.05, 0.08, 0.2], [0.17, 0.05, 0.08]], [15493.6, 41695.6, 15488, 41697.5, [0.4, 0.4, 0.38], [0.28, 0.28, 0.27]], [15513.3, 41678.4, 15508, 41680, [0.1, 0.2, 0.38], [0.3, 0.2, 0.12]], [15527.6, 41651, 15523, 41657, [0.03, 0.045, 0.06], [0.05, 0.16, 0.23]],
  [15510.6, 41667.6, 15516, 41668, [0.27, 0.07, 0.035], [0.05, 0.19, 0.27]], [15501.8, 41681.9, 15498, 41685, [0.09, 0.1, 0.12], [0.06, 0.06, 0.065]], [15478, 41692.4, 15474, 41696, [0.045, 0.11, 0.3], [0.27, 0.03, 0.035]]];
const FAROLES = [[15455.3, 41701.4], [15459.9, 41699.3], [15450.2, 41687.9], [15458, 41689.5], [15462.4, 41687.2], [15455, 41672], [15464.8, 41673.6], [15436.8, 41710.8], [15457, 41709.7], [15457, 41649], [15477.6, 41680.6]];
// Árboles [x, z, alto, forma]: los nodos del plano; la especie sale de él o de las fotos y, si no se sabe, es la corriente.
const ARBOLES = [[15470, 41709.6, 9, 'palma_datilera'], [15470.5, 41674.7, 12, 'palma_datilera'], [15450.3, 41665.4, 17, 'palma_abanico'], [15455.6, 41651, 12, 'palma_abanico'], [15475.4, 41677, 13, 'conifera_cono'], [15478.1, 41672.6, 12, 'conifera_cono'], [15481.9, 41664.7, 6, 'caduco_medio'],
  [15482.6, 41686.9, 6, 'esclerofilo_redondo'], [15467.2, 41695.8, 4, 'caduco_medio'], [15434.8, 41680.5, 6, 'siempreverde_urbano'], [15428.5, 41679.4, 6, 'siempreverde_urbano'], [15435.8, 41671.1, 6, 'esclerofilo_redondo'], [15429.5, 41690.9, 6, 'esclerofilo_redondo'], [15436.5, 41662.9, 5, 'siempreverde_urbano'],
  [15492.1, 41692.3, 4, 'caduco_medio'], [15503.8, 41668.6, 7, 'siempreverde_urbano'], [15507.8, 41663.3, 7, 'siempreverde_urbano'], [15510.9, 41659.2, 7, 'conifera_cono'], [15514, 41669.7, 6, 'pimiento'], [15515.6, 41666.1, 6, 'pimiento'], [15520.3, 41673.4, 6, 'pimiento'], [15528.2, 41662.4, 6, 'pimiento'], [15532.3, 41667.2, 6, 'siempreverde_urbano'],
  [15419, 41749.5, 8, 'palma_datilera'], [15399, 41715.5, 9, 'palma_datilera'], [15424, 41744, 7, 'palma_datilera'], [15379, 41712, 12, 'conifera_cono'], [15418.5, 41727.5, 13, 'conifera_cono'], [15422, 41731, 12, 'conifera_cono']];
// Matorral de las laderas [polígono, cuántos]: se ve tupido en las fotos; dónde cae cada mata es supuesto. Queda bajo la vista de la cumbre.
const MATAS = [[[[15454, 41646], [15474, 41646], [15474, 41659], [15455, 41658]], 76, 0.85], [[[15438, 41644], [15448, 41645], [15450, 41659], [15440, 41661], [15434, 41659]], 38], [[[15476, 41646], [15484, 41642], [15487, 41650], [15479, 41657]], 11, 1.3],
  [[[15404, 41707], [15434, 41719], [15430, 41729], [15412, 41729], [15402, 41718]], 17, 1.5], [[[15456, 41735], [15500, 41730], [15508, 41733], [15480, 41747], [15450, 41746]], 17, 1.5], [[[15414, 41731], [15427, 41735.7], [15424, 41745], [15417, 41742]], 6, 1.4], [[[15480, 41687], [15497, 41673], [15505, 41673], [15500, 41680]], 5, 1.3]];
// Edificios sin foto suficiente: [planta, alto, muro, techo, alero, puerta (lado, posición de 0 a 1), piso].
const EDIFICIOS = [
  [[[15490.1, 41721.4], [15487.4, 41714.7], [15503.3, 41708.3], [15506, 41715]], 3, CLARA, TEJA, 0.5, [1, 0.5]], // Salón de retiro
  [[[15496.1, 41706.2], [15494, 41701.4], [15504.2, 41696.8], [15506.4, 41701.6]], 2.9, HUESO, ZINC, 0.4, [1, 0.5]], // Acogida al Peregrino
  [[[15436.4, 41730.9], [15444.7, 41734.4], [15442.9, 41738.7], [15434.6, 41735.1]], 2.8, PIEDRA, ZINC, 0.4, [2, 0.3]], // baños
  [[[15448, 41736], [15450, 41737.5], [15452.5, 41734.2], [15450.5, 41732.7]], 2.6, [0.05, 0.14, 0.09], TOLDO, 0.6, [3, 0.5]], // quiosco del santuario
  [[[15461.3, 41762.8], [15463.5, 41748.5], [15458, 41747.3], [15455.7, 41761.6]], 3, PIEDRA, ZINC, 0.5, [2, 0.5], 823.3], // ParqueMet
  [[[15483.1, 41628], [15487.6, 41632], [15495.3, 41623.4], [15501.6, 41629], [15505, 41625.3], [15494.2, 41615.7]], 3, [0.3, 0.29, 0.26], ZINC, 0.3, [1, 0.5]],
  [[[15518.1, 41538.8], [15507.4, 41552.7], [15507.8, 41561.6], [15518.7, 41568.8], [15526.6, 41561], [15530.3, 41546.9]], 4.2, [0.3, 0.29, 0.26], ZINC, 0.2, [2, 0.5]], // Central de Transmisiones
  [[[15536, 41518], [15548.5, 41518], [15548.5, 41525], [15536, 41525]], 2.8, MADERA, TEJA, 0.6, [2, 0.5]],
];
// Terraza de la Virgen (foto aérea libre y arcos del plano, todos con el mismo centro): peldaños en abanico, de la planta alta al piso de la reja.
const VX = 15465.6, VZ = 41629.1, ALTA = 857, BAJA = 853.01, PELDANO = 0.19, HUELLA = 0.27, OESTE = -1.152, ESTE = 0.646;
const FILO = Array.from({ length: 21 }, (_, k) => (k < 9 ? 5.3 + HUELLA * k : 8.36 + HUELLA * (k - 9))); // radio de cada contrahuella; entre la 9 y la 10, el descanso
const JARDINERAS = [[5.5, -0.92, -0.59, 855.9, 856.95], [5.5, 0.12, 0.46, 855.9, 856.95], [8.6, -1.01, -0.45, 854, 855.6], [8.6, -0.12, 0.5, 854, 855.6]]; // radio, ángulos, pie y borde
const bajoPeldano = (r) => { let k = 0; while (k < 21 && FILO[k] < r) k++; if (!k) return ALTA; if (k === 21) return BAJA; return ALTA - PELDANO * (k + (r - FILO[k - 1]) / (FILO[k] - FILO[k - 1]) * (k === 9 ? 0 : 1)); };
const LIBRERIA = [[15472.2, 41713.6], [15474.9, 41709], [15474.7, 41707.8], [15480.4, 41707.6], [15481.9, 41718.2], [15475.6, 41718.6], [15474.9, 41716.3]], ADMIN = [[15465.2, 41721.5], [15466.5, 41727.7], [15478.3, 41725.3], [15477, 41719]];
const azar = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const dentro = (g, x, z) => { let r = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) if ((g[i][1] > z) !== (g[j][1] > z) && x < ((g[j][0] - g[i][0]) * (z - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0]) r = !r; return r; };
const alTramo = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); };

const ESCALERA = 2.7, IGLESIA = 210926507, SUELO_IGLESIA = 843;
const FILA = [[15393.2, 41720], [15398.4, 41726.2], [15404.3, 41731.6], [15410.6, 41739.6]], PARQUEMET = [[15461.3, 41762.8], [15463.5, 41748.5], [15458, 41747.3], [15455.7, 41761.6]];
// Ajustes del relieve fino: la iglesia queda al nivel de la Plaza Vasca (tres peldaños; estaba 3,5 m más arriba, tras un barranco), los
// quioscos y la oficina del parque al de su terraza, y se empareja el suelo frente al primer muro de las gradas.
export function nivelaCumbre(c) {
  const t = c.terrazas.find((q) => q.id === IGLESIA), r = c.r; if (!t || !r) return; const g = t.g, borde = (x, z) => { let m = 99; for (let i = 1; i < g.length; i++) m = Math.min(m, alTramo(x, z, g[i], g[(i + 1) % g.length])); return m; }; t.y = SUELO_IGLESIA;
  for (const v of c.vias) if (v.t === 'steps' && v.p.every(([x, z]) => x > 15436 && x < 15474.5 && z > 41658 && z < 41706)) v.w = ESCALERA; // las escaleras llenan el paso entre jardineras
  c.vias = c.vias.filter((v) => !v.p.every(([x, z]) => Math.hypot(x - VX, z - VZ) < 11.6)); { const v = c.terrazas.find((q) => q.id === 1330806606); if (v) v.y = ALTA; } // los peldaños sueltos del plano dan paso al abanico
  for (let z = 41612; z < 41645; z++) for (let x = 15450; x < 15482; x++) { const dx = x - VX, dz = z - VZ, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), k = (z - r.z0) * r.w + x - r.x0; if (d < 4.3) { if (d < 3.6 || r.y[k] > ALTA) r.y[k] = ALTA; } if (d > 13 || d < 3.2) continue; const y = Math.min(bajoPeldano(d), bajoPeldano(d + 0.35)) - 0.05, fuera = Math.max(OESTE - a, a - ESTE); if (d > 11.2 ? fuera < 0.14 : fuera < 0.03) r.y[k] = y; else if (fuera < 0.3) r.y[k] = Math.min(r.y[k], y + 0.1); }
  const pie = [GRADAS[0], GRADAS[11], GRADAS[12]], bajo = c.terrazas.find((q) => q.id === 624232423)?.y ?? 838.83;
  for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
    const x = r.x0 + i, z = r.z0 + j, k = j * r.w + i;
    if (x > 15478 && x < 15512 && z > 41638 && z < 41672) { if (dentro(g, x, z)) { if (borde(x, z) > 1.3) r.y[k] = SUELO_IGLESIA; } else if (alTramo(x, z, g[0], g[1]) < 3) r.y[k] = Math.min(r.y[k], 842.5); }
    else if (x < 15417 && z > 41714 && z < 41744) { if (r.y[k] > 821.07 && FILA.some((p, q) => { if (!q) return false; const o = FILA[q - 1], L = Math.hypot(p[0] - o[0], p[1] - o[1]), ux = (p[0] - o[0]) / L, uz = (p[1] - o[1]) / L, t = (x - o[0]) * ux + (z - o[1]) * uz, e = (z - o[1]) * ux - (x - o[0]) * uz; return t > -1.5 && t < L + 1.5 && e > -2.6 && e < 6; })) r.y[k] = 821.07; }
    else if (x > 15455 && z > 41747 && z < 41763 && x < 15464) { if (dentro(PARQUEMET, x, z)) r.y[k] = 823.24; }
    else if (x > 15428 && x < 15474 && z > 41693 && z < 41706) for (const [ax, az, bx, bz] of pie) { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, q = (x - ax) * ux + (z - az) * uz, e = (z - az) * ux - (x - ax) * uz; if (q > -0.3 && q < L + 0.3 && e > -0.45 && e < 4.5 && r.y[k] > bajo) r.y[k] = bajo; }
  }
}
// ¿Hay aquí algo de la cumbre? Los letreros con poste (signs.js) buscan el lugar libre más cercano, como junto a cualquier edificio.
const PLANTAS = [...EDIFICIOS.map((e) => e[0]), LIBRERIA, ADMIN, [[15484.1, 41660.6], [15494.6, 41668.3], [15518, 41646], [15510.7, 41640.6], [15495.2, 41642.7]], [[15430, 41760.2], [15433.6, 41750.4], [15443.2, 41753.9], [15439.6, 41763.7]], [[15437.3, 41742], [15439.5, 41741], [15441.7, 41746], [15439.5, 41746.9]], [[15454.3, 41708.8], [15452.5, 41715], [15438.1, 41710.5], [15440, 41703.4]], [[15424.6, 41776.6], [15431.7, 41763.9], [15437.6, 41767.1], [15430.5, 41779.9]]];
const BULTOS = [[VX, VZ, 5], [15487.5, 41603.5, 6], [15470, 41712, 2.5], [15436.2, 41663.6, 3], [15442, 41665.6, 3.6], [15415.4, 41675, 1.8], [15437, 41722, 2.4], [15428, 41694, 3.4], [15481.9, 41664.7, 2.4], ...CRUCES.map((q) => [q[0], q[1], 2]), ...FAROLES.map((q) => [q[0], q[1], 1.1])];
export function ocupadoCumbre(x, z) {
  if (x < 15370 || x > 15560 || z < 41510 || z > 41790) return false; const M = 2, tira = (P, m) => P.some((p, i) => i && alTramo(x, z, P[i - 1], p) < m);
  return PLANTAS.some((g) => dentro(g, x, z) || tira([...g, g[0]], g === LIBRERIA ? 1.1 : M)) || (Math.hypot(x - VX, z - VZ) < 13 && Math.atan2(x - VX, z - VZ) > OESTE - 0.12 && Math.atan2(x - VX, z - VZ) < ESTE + 0.12) || BULTOS.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2]) || GRADAS.some((g) => alTramo(x, z, [g[0], g[1]], [g[2], g[3]]) < 1.7) || SETOS.some(([P, w]) => tira(P, w / 2 + 1)) || PRETILES.some(([P]) => tira(P, 1.2)) || tira(FILA, 3.6);
}
// Suma los árboles del plano a la zona del mapa que los contiene, salvo donde ya hay uno.
let formas = null;
export async function cargaCumbre() { try { formas = (await (await fetch(new URL('../data/arboles_formas.json', import.meta.url))).json()).formas.map((f) => f.id); } catch { formas = null; } }
export function plantaCumbre(d, c) {
  if (!formas || !c || d.x0 > 15600 || d.z0 > 41800 || d.x0 + 4096 < 15300 || d.z0 + 4096 < 41500) return d;
  // Solo los árboles que están donde se planta (con holgura): preguntar por cada uno de la zona tomaba más de 100 ms.
  const A = d.trees, junto = []; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of ARBOLES) { x0 = Math.min(x0, x - 3); x1 = Math.max(x1, x + 3); z0 = Math.min(z0, z - 3); z1 = Math.max(z1, z + 3); }
  for (let k = 0; k < A.length; k += 4) if (A[k] > x0 && A[k] < x1 && A[k + 1] > z0 && A[k + 1] < z1) junto.push(k);
  const T = [], cerca = (x, z, r) => { for (const k of junto) if (Math.hypot(A[k] - x, A[k + 1] - z) < r) return true; for (let k = 0; k < T.length; k += 4) if (Math.hypot(T[k] - x, T[k + 1] - z) < r) return true; return false; };
  const pon = (x, z, h, f, r) => { if (x >= d.x0 && x < d.x0 + 4096 && z >= d.z0 && z < d.z0 + 4096 && !cerca(x, z, r)) T.push(x, z, h, -(formas.indexOf(f) + 1)); };
  for (const [x, z, h, f] of ARBOLES) pon(x, z, h, f, 2.5);
  const t = new Float32Array(d.trees.length + T.length); t.set(d.trees); t.set(T, d.trees.length); return { ...d, trees: t };
}

// Arbustos de la cumbre: las copas con hojas y las palmeras del juego, chicas y con el tronco bajo tierra, para que quede solo el follaje.
// Son pocas a propósito: con ellas (unos 150 triángulos cada una) el cerro sigue bajo 96.000. props.js los pide por celda; tipo 3, copa, y 9, palmera. [x, y, z, giro, escala, variante]
let porCelda = null;
export function matasCumbre(C, ti, ix, iz, lado) {
  const x0 = ix * lado, z0 = iz * lado; if (x0 > 15560 || z0 > 41790 || x0 + lado < 15370 || z0 + lado < 41510) return [];
  if (!porCelda) {
    const c = C.D.san_cristobal; porCelda = new Map(); if (!c) return []; let n = 0;
    const pon = (x, z, e, t = 3, y = C.y(x, z)) => { const k = t + '_' + Math.floor(x / lado) + '_' + Math.floor(z / lado), v = azar(++n); if (!porCelda.has(k)) porCelda.set(k, []); porCelda.get(k).push(x, y - e * (t === 9 ? 1.35 : 1.62), z, azar(n + 3) * 6.283, e, azar(n + 700) * 0.999 + (t === 9 ? 2 : v < 0.45 ? 1 : v < 0.8 ? 2 : 8)); };
    const paso = (x, z, m) => c.vias.some((v) => v.p.some((p, i) => i && alTramo(x, z, v.p[i - 1], p) < v.w / 2 + m)) || PRETILES.some(([P]) => P.some((p, i) => i && alTramo(x, z, P[i - 1], p) < 0.8));
    for (const [ax, az, bx, bz] of GRADAS) { // en la jardinera, detrás del seto
      const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, alto = 0.12 + Math.max(...[1 / 6, 0.5, 5 / 6].map((q) => C.y(ax + ux * L * q + uz * 1.4, az + uz * L * q - ux * 1.4))); for (let t = 0.8 + 2 * azar(n + 20); t < L - 0.4; t += 3.8 + 1.6 * azar(n + 40)) { const e = -0.75 - 0.35 * azar(n + 60), x = ax + ux * t - uz * e, z = az + uz * t + ux * e; pon(x, z, 0.4 + 0.22 * azar(n + 80), 3, alto); }
    }
    for (const [r, a0, a1, , y1] of JARDINERAS) { // al pie de la Virgen
      const L = (a1 - a0) * (r + 0.4), m = Math.round(L / 0.95); for (let i = 0; i < m; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / m, q = r + 0.34 + 0.12 * azar(n + 20); pon(VX + Math.sin(a) * q, VZ + Math.cos(a) * q, 0.24 + 0.1 * azar(n + 80), 3, y1 - 0.02); }
    }
    for (const [g, cuantas, tope = 1] of MATAS) {
      const X = g.map((p) => p[0]), Z = g.map((p) => p[1]), a = Math.min(...X), b = Math.min(...Z), w = Math.max(...X) - a, l = Math.max(...Z) - b;
      for (let k = 0, puestas = 0; k < cuantas * 9 && puestas < cuantas; k++) { const x = a + azar(k + cuantas * 131) * w, z = b + azar(k + cuantas * 131 + 5000) * l, e = (0.55 + 0.45 * azar(k + 9000)) * tope; if (!dentro(g, x, z) || paso(x, z, e)) continue; const palma = puestas++ % 12 === 5; pon(x, z, palma ? e * 1.25 : e, palma ? 9 : 3); }
    }
  }
  return porCelda.get(ti + '_' + ix + '_' + iz) || [];
}

// Se arma por partes, una por cuadro, para que no se note al llegar.
export function* armaCumbre(C, M, F, c) {
  const Y = (x, z) => C.y(x, z), giro = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]), tono = (k, q) => k.map((v) => v * q);
  const tramo = (a, b, fn) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); fn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, L, giro(a, b), (b[0] - a[0]) / L, (b[1] - a[1]) / L); };

  // ---------- anfiteatro ----------
  let fila = 0;
  for (const [ax, az, bx, bz] of GRADAS) { if (fila++ % 6 === 5) yield; tramo([ax, az], [bx, bz], (x, z, L, yaw, ux, uz) => { // (-uz, ux): hacia abajo, al altar
    const en = (t, e) => [x + ux * t - uz * e, z + uz * t + ux * e], cota = (e) => [-L / 3, 0, L / 3].map((t) => Y(...en(t, e))), alto = Math.max(...cota(-1.4)) + 0.22, bajo = Math.min(...cota(1.5)), [cx, cz] = en(0, 0.05);
    M.box(cx, bajo - 0.6, cz, L, alto - bajo + 0.45, 1, yaw, HORMIGON); { const [lx, lz] = en(0, 0.42); F.box(lx, alto - 0.17, lz, L + 0.12, 0.19, 0.34, yaw, LOSA); }
    C._solido(ax + ux * 0.5, az + uz * 0.5, bx - ux * 0.5, bz - uz * 0.5, 0.5, bajo - 1, alto); // sus puntas son redondas: así no angostan la escalera
    { const n = Math.max(2, Math.round(L / 1.6)); for (let i = 0; i < n; i++) { const [px, pz] = en(((i + 0.5) / n - 0.5) * L, -0.22); F.box(px, alto - 0.1, pz, L / n - 0.02, 0.34 + 0.07 * azar(fila * 9 + i), 0.44, yaw, tono(SETO, 0.85 + 0.3 * azar(fila * 5 + i))); } }
    const [qx, qz] = en(0, 0.86), q = Math.max(...cota(0.95)); F.box(qx, q + 0.38, qz, L * 0.86, 0.06, 0.32, yaw, BANCA); for (const t of [-0.36, 0, 0.36]) { const [px, pz] = en(t * L, 0.86); F.box(px, q - 0.2, pz, 0.12, 0.58, 0.26, yaw, HORMIGON); }
  }); }
  yield;
  for (const [P, w, h] of SETOS) for (let i = 1; i < P.length; i++) tramo(P[i - 1], P[i], (x, z, L, yaw, ux, uz) => {
    const n = Math.ceil(L / 1.1); for (let k = 0; k < n; k++) { const t = ((k + 0.5) / n - 0.5) * L, px = x + ux * t, pz = z + uz * t; M.box(px, Y(px, pz) - 0.5, pz, L / n + 0.05, h + 0.5 + 0.08 * azar(k + x), w * (0.95 + 0.1 * azar(k + z)), yaw, tono(SETO, 0.85 + 0.35 * azar(k * 3 + x))); }
    const a = P[i - 1], b = P[i], y = Y(x, z); C._solido(a[0], a[1], b[0], b[1], w / 2, y - 2, y + h);
  });
  for (const [P, k, h, ancho = 0.3] of PRETILES) for (let i = 1; i < P.length; i++) { // por tramos cortos, para que sigan la pendiente
    const a = P[i - 1], b = P[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)), en = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let q = 0; q < n; q++) tramo(en(q / n), en((q + 1) / n), (x, z, L, yaw, ux, uz) => { const e = ancho > 0.5 ? 1.8 : 1, A = Y(x - uz * e, z + ux * e), B = Y(x + uz * e, z - ux * e), hi = Math.min(Math.max(A, B), Math.min(A, B) + (ancho > 0.5 ? 5 : 2.5)) + h; M.box(x, Math.min(A, B) - 0.8, z, L + 0.08, hi - Math.min(A, B) + 0.8, ancho, yaw, k); const p = en(q / n), r = en((q + 1) / n); C._solido(p[0], p[1], r[0], r[1], ancho / 2, Math.min(A, B) - 1, hi); });
  }
  yield;
  // Altar Mayor: tarima, techo blanco inclinado hacia las gradas y, detrás, el piso bajo que da a la ladera.
  M.marco(15446.2, 41709.4, -0.311, () => {
    const y = 838.83, w = M.f.w; F.f = M.f;
    M.box(0, y - 5, 0.4, 15.4, 5.6, 6, 0, HUESO); M.box(0, y + 0.6, 0.4, 15.5, 0.05, 6.1, 0, LOSA); M.box(0, y - 0.5, -2.95, 11, 0.9, 0.7, 0, LOSA); M.box(0, y - 0.5, -3.5, 11.6, 0.7, 0.7, 0, LOSA);
    C._losa(M, 0, 0.4, 15.4, 6, y + 0.65); C._losa(M, 0, -2.95, 11, 0.7, y + 0.4); C._losa(M, 0, -3.5, 11.6, 0.7, y + 0.2);
    M.box(0, y + 0.6, 3.2, 14.6, 2.7, 0.25, 0, PIEDRA2); for (let i = 0; i < 9; i++) F.box(-6.4 + i * 1.6, y - 2.1, 3.42, 0.5, 1.3, 0.1, 0, SOMBRA);
    M.box(0, y + 4.55, 0.4, 16.4, 0.2, 8, 0, BLANCO); for (const s of [-1, 1]) M.box(s * 8.1, y + 4.1, 0.4, 0.2, 0.6, 8, 0, BLANCO);
    { const X = 8.3, a = [-X, y + 5.5, -4.1], b = [X, y + 5.5, -4.1], e = [X - 0.7, y + 4.15, -3.5], g = [-X + 0.7, y + 4.15, -3.5], q = (p) => { const [x, z] = w(p[0], p[2]); return [x, p[1], z]; }; M.quad(q(a), q(b), q(e), q(g), BLANCO); M.quad(q(a), q(b), q([X, y + 4.7, 4.4]), q([-X, y + 4.7, 4.4]), BLANCO, true); }
    for (const x of [-6.6, -2.4, 2.4, 6.6]) { M.box(x, y + 0.6, -2.3, 0.16, 3.95, 0.16, 0, BLANCO); C._cajaSolida(M, x, -2.3, 0.2, 0.2, y - 1, y + 4); }
    F.box(0, y + 0.65, 0.6, 2.6, 0.95, 0.9, 0, BLANCO); F.box(0, y + 1.6, 0.6, 2.9, 0.12, 1.1, 0, HUESO); F.box(-3.6, y + 0.65, -0.6, 0.6, 1.15, 0.5, 0, HUESO); C._cajaSolida(M, 0, 0.6, 2.6, 0.9, y - 1, y + 1.7); C._cajaSolida(M, 0, 3.2, 14.6, 0.25, y - 5, y + 3.3);
    F.f = null;
  });
  for (const p of FAROLES) farol(...p);
  function farol(x, z) { const y = Y(x, z); F.cono(x, y, z, 0.09, 0.05, 3.3, 6, NEGRO); F.box(x, y + 3.2, z, 0.75, 0.06, 0.06, 0.3, NEGRO); for (const s of [-1, 1]) { const px = x + Math.cos(0.3) * 0.36 * s, pz = z - Math.sin(0.3) * 0.36 * s; F.cono(px, y + 3.25, pz, 0.1, 0.19, 0.16, 8, BLANCO, false); F.cupula(px, y + 3.41, pz, 0.19, 0.19, 8, BLANCO); } C._solido(x, z, x + 0.01, z, 0.08, y - 1, y + 3.3); }

  yield;
  // ---------- Virgen: pedestal, luna y pliegues sobre el cuerpo simple de city.js ----------
  {
    const x = VX, z = VZ, y = Math.max(ALTA, C.hf.base(x, z)), n = 56, torno = (perfil, k, onda = 0, sz = 1) => { const P = (i, [h, r, w = r]) => { const a = (i / n) * 6.2832, q = 1 + onda * Math.cos(a * 13) + onda * 0.6 * Math.sin(a * 5); return [x + Math.sin(a) * r * q, y + h, z + Math.cos(a) * w * q * sz]; }; for (let j = 1; j < perfil.length; j++) for (let i = 0; i < n; i++) M.quad(P(i, perfil[j - 1]), P(i + 1, perfil[j - 1]), P(i + 1, perfil[j]), P(i, perfil[j]), k); };
    torno([[-2, 4.35], [0, 4.3], [0.5, 4.15], [6.5, 3.35], [6.6, 3.6], [6.9, 3.65], [7, 3.95], [7.5, 4.05], [7.6, 3.6], [8.05, 3.5], [8.1, 3], [8.7, 2.7], [9.1, 2]], BLANCO);
    M.marco(x, z, 0, () => { M.box(0, y, 3.95, 2.1, 3.6, 0.6, 0, SOMBRA); for (const [a, h, w, l] of [[-0.98, 0, 0.14, 3.1], [0.98, 0, 0.14, 3.1], [0, 0, 0.12, 2.5], [0, 2.42, 1.9, 0.14], [0, 3, 2.1, 0.14]]) F.box(x + a, y + h, z + 4.4, w, l, 0.08, 0, [0.34, 0.15, 0.03]); M.arco(0, y, 3.95, 2.9, 0.8, y + 4.3, 2, y + 2.7, 0.95, 0, BLANCO, 16); });
    torno([[8.6, 2.6, 2.25], [9.6, 2.4, 2.05], [12, 2.45, 2], [14.5, 2.5, 1.85], [16.6, 2.4, 1.7], [18.2, 2.05, 1.5], [19.2, 1.55, 1.2], [19.8, 0.8, 0.8]], BLANCO, 0.075);
    torno([[19.9, 0.62], [20.4, 0.86], [21.2, 0.95], [21.9, 0.85], [22.4, 0.5], [22.6, 0.05]], BLANCO);
    for (const s of [-1, 1]) {
      const T = [[1.1, 18.8, 0.2, 0.75], [2.2, 17.7, 0.6, 0.7], [3.1, 17.4, 1.3, 0.5], [3.8, 17.7, 1.9, 0.24], [4.4, 18, 2.3, 0.2], [4.8, 18.1, 2.5, 0.08]]; // brazo abierto, y la manga que cuelga de él
      for (let j = 1; j < T.length; j++) { const [a, b] = [T[j - 1], T[j]]; for (let i = 0; i < 8; i++) { const P = ([px, py, pz, r], q) => { const t = (q / 8) * 6.2832; return [x + s * px, y + py + Math.cos(t) * r, z + pz + Math.sin(t) * r]; }; M.quad(P(a, i), P(a, i + 1), P(b, i + 1), P(b, i), BLANCO); } }
      const m = [[1.6, 18, 0.35], [2.5, 17.4, 0.85], [3.4, 17.2, 1.5]], e = [[2, 11.6, 0.3], [2.75, 12.3, 0.7], [3.25, 14.4, 1.35]], W = ([a, b, g], o) => [x + s * a, y + b, z + g + o];
      for (const o of [-0.45, 0.3]) for (let j = 1; j < 3; j++) M.quad(W(m[j - 1], o), W(m[j], o), W(e[j], o * 0.5), W(e[j - 1], o * 0.5), BLANCO); for (let j = 1; j < 3; j++) M.quad(W(e[j - 1], -0.22), W(e[j], -0.22), W(e[j], 0.15), W(e[j - 1], 0.15), BLANCO); M.quad(W(m[2], -0.45), W(m[2], 0.3), W(e[2], 0.15), W(e[2], -0.22), BLANCO);
      for (let j = 0; j < 5; j++) { const a = 0.15 + j * 0.27, b = a + 0.27, R = 2.75, g = (t, q) => [x + s * Math.sin(t) * R * 1.05, y + 11.2 - Math.cos(t) * R, z + 0.5 + q], r0 = 0.42 * (1 - j / 5), r1 = 0.42 * (1 - (j + 1) / 5); for (const [u, v] of [[-1, 1], [1, -1]]) M.quad(g(a, u * r0), g(b, u * r1), g(b, v * r1), g(a, v * r0), BLANCO); const h = (p, q) => [p[0], p[1] - q, p[2]]; M.quad(h(g(a, r0), r0), h(g(b, r1), r1), g(b, r1), g(a, r0), BLANCO); } // cuernos de la luna
    }
  }
  yield;
  // ---------- terraza de la Virgen ----------
  {
    const en = (r, a) => [VX + Math.sin(a) * r, VZ + Math.cos(a) * r], P = (r, a, y) => { const [x, z] = en(r, a); return [x, y, z]; }, n = 16, GRIS = [0.25, 0.235, 0.205], CANTO = [0.13, 0.122, 0.108], NARIZ = [0.31, 0.295, 0.26], REJA = [0.007, 0.035, 0.021];
    const arco = (r0, r1, a0, a1, m, y0, y1, k, tapa = true) => { for (let i = 0; i < m; i++) { const a = a0 + ((a1 - a0) * i) / m, b = a0 + ((a1 - a0) * (i + 1)) / m; if (tapa) F.quad(P(r0, a, y1), P(r1, a, y1), P(r1, b, y1), P(r0, b, y1), k, true); if (y1 > y0) F.quad(P(r1, a, y0), P(r1, b, y0), P(r1, b, y1), P(r1, a, y1), tapa ? tono(k, 0.8) : k); } };
    arco(4.1, FILO[0], OESTE, ESTE, n, 0, 0, GRIS, false);
    for (let k = 0; k <= 21; k++) { const y = ALTA - PELDANO * k, r0 = k ? FILO[k - 1] : 4.1, r1 = k < 21 ? FILO[k] : 13; for (let i = 0; i < n; i++) { const q = k < 21 ? [OESTE, ESTE] : [OESTE - 0.1, ESTE + 0.1], a = q[0] + ((q[1] - q[0]) * i) / n, b = q[0] + ((q[1] - q[0]) * (i + 1)) / n, m = k < 21 ? 1 : 2; for (let j = 0; j < m; j++) { const u = r0 + ((r1 - r0) * j) / m, v = r0 + ((r1 - r0) * (j + 1)) / m; F.quad(P(u, a, y), P(v, a, y), P(v, b, y), P(u, b, y), GRIS, true); } if (k < 21) { F.quad(P(r1, a, y - PELDANO), P(r1, b, y - PELDANO), P(r1, b, y - 0.05), P(r1, a, y - 0.05), CANTO); F.quad(P(r1, a, y - 0.05), P(r1, b, y - 0.05), P(r1, b, y), P(r1, a, y), NARIZ); } } }
    for (let i = 0; i < 12; i++) { const a = OESTE + ((ESTE - OESTE) * (i + 0.5)) / 12, w = (ESTE - OESTE) / 24; for (const [r0, r1, y0, y1] of [[4.4, 5.2, ALTA, ALTA], [5.2, 7.46, ALTA, ALTA - PELDANO * 9 + 0.1], [7.46, 8.3, ALTA - PELDANO * 9, ALTA - PELDANO * 9], [8.3, 11.45, ALTA - PELDANO * 9, BAJA]]) { const p = en(r0, a), q = en(r1, a); C._tramo(p[0], p[1], y0, q[0], q[1], y1, r1 * w + 0.05); } } // se suben como una rampa
    // jardineras curvas de hormigón, dos arriba y dos abajo
    for (const [r, a0, a1, y0, y1] of JARDINERAS) {
      const m = Math.ceil((a1 - a0) / 0.1), w = 0.8; arco(r, r + w, a0, a1, m, y0, y1, HORMIGON); for (const a of [a0, a1]) F.quad(P(r, a, y0), P(r + w, a, y0), P(r + w, a, y1), P(r, a, y1), HORMIGON);
      for (let i = 0; i < m; i++) { const s = en(r + w / 2, a0 + ((a1 - a0) * i) / m), t = en(r + w / 2, a0 + ((a1 - a0) * (i + 1)) / m); C._solido(s[0], s[1], t[0], t[1], w / 2, y0 - 1, y1 + 0.3); }
    }
    // balaustradas blancas de paneles calados a los dos lados
    for (const a of [OESTE, ESTE]) {
      const giroB = a - Math.PI / 2, H = (r) => bajoPeldano(r), pilar = [4.7, 7.95, 11.55]; for (const r of pilar) { const [x, z] = en(r, a), y = H(r); M.box(x, y - 0.8, z, 0.42, 2, 0.42, giroB, BLANCO); M.box(x, y + 1.2, z, 0.56, 0.12, 0.56, giroB, BLANCO); }
      const viga = (r0, r1, h0, h1, e) => { const lado = (r, s) => [VX + Math.sin(a) * r + Math.cos(a) * s * e, VZ + Math.cos(a) * r - Math.sin(a) * s * e], q = (r, s, h) => { const [x, z] = lado(r, s); return [x, H(r) + h, z]; }; for (const s of [-1, 1]) M.quad(q(r0, s, h0), q(r1, s, h0), q(r1, s, h1), q(r0, s, h1), BLANCO); M.quad(q(r0, -1, h1), q(r1, -1, h1), q(r1, 1, h1), q(r0, 1, h1), BLANCO, true); };
      for (const [r0, r1] of [[4.7, 7.46], [8.36, 11.4]]) { viga(r0, r1, -0.5, 0.36, 0.13); viga(r0, r1, 0.78, 1, 0.13); const m = 4; for (let i = 1; i < m; i++) { const r = r0 + ((r1 - r0) * i) / m, [x, z] = en(r, a); F.box(x, H(r) + 0.3, z, 0.26, 0.52, 0.2, giroB, BLANCO); } }
      viga(7.46, 8.36, -0.5, 0.36, 0.13); viga(7.46, 8.36, 0.78, 1, 0.13);
      for (let r = 4.4; r < 11.5; r += 1.42) C._solido(...en(r, a), ...en(r + 1.42, a), 0.13, H(r + 1.42) - 1, H(r) + 1.05);
    }
    // reja verde del borde y postes de focos
    { const a0 = -0.855, a1 = 0.731, m = 14, r = 12.85; for (let i = 0; i < m; i++) { const a = a0 + ((a1 - a0) * i) / m, b = a0 + ((a1 - a0) * (i + 1)) / m; tramo(en(r, a), en(r, b), (x, z, L, yaw, ux, uz) => { F.box(x, BAJA + 1.02, z, L + 0.03, 0.06, 0.07, yaw, REJA); F.box(x, BAJA + 0.12, z, L + 0.03, 0.05, 0.05, yaw, REJA); for (let k = 0; k < 5; k++) { const t = (k / 5 - 0.5) * L; F.box(x + ux * t, BAJA, z + uz * t, k ? 0.03 : 0.07, 1.04, 0.03, yaw, REJA); } }); C._solido(...en(r, a), ...en(r, b), 0.1, BAJA - 1, BAJA + 1.08); } }
    for (const [r, a, giroF] of [[12.5, -0.62, 0.4], [10.6, 0.3, -0.3], [12.7, -0.93, 0.5]]) { const [x, z] = en(r, a), y = Y(x, z); F.cono(x, y - 0.2, z, 0.07, 0.05, 6.2, 6, REJA); F.box(x, y + 5.7, z, 1, 0.07, 0.07, giroF, NEGRO); for (const s of [-0.42, 0.42]) F.box(x + Math.cos(giroF) * s, y + 5.75, z - Math.sin(giroF) * s, 0.36, 0.3, 0.22, giroF, NEGRO); C._solido(x, z, x + 0.01, z, 0.07, y - 1, y + 6); }
  }
  // Caseta de equipos con antenas, al norte de la Virgen: se ve en la foto aérea; su planta exacta es supuesta.
  M.marco(15487.5, 41603.5, 0.28, () => { F.f = M.f; const VERDE = [0.155, 0.17, 0.115], CHAPA = [0.2, 0.27, 0.24], g = Math.max(...[[-3, -3], [3, 3], [-3, 3], [3, -3]].map((q) => Y(...M.f.w(...q)))), y = g + 0.3;
    M.box(0, y - 5, 0, 6.6, 9, 6, 0, VERDE); M.box(0, y + 4, 0, 6.9, 0.2, 6.3, 0, tono(ZINC, 0.7)); M.box(-1.6, y - 5, -6, 3.4, 9.8, 6, 0, CHAPA); for (let i = 0; i < 9; i++) F.box(-3.34, y + 0.9, -8.6 + i * 0.65, 0.08, 3.8, 0.22, 0, tono(CHAPA, 1.35)); C._cajaSolida(M, 0, 0, 6.6, 6, y - 5, y + 4.2); C._cajaSolida(M, -1.6, -6, 3.4, 6, y - 5, y + 4.8);
    F.box(-3.33, y, 1.2, 0.08, 2.3, 1.2, 0, [0.5, 0.42, 0.27]); F.box(-4, y - 0.15, 1.2, 1.4, 0.15, 3, 0, [0.2, 0.08, 0.045]); for (const z of [-0.3, 1.2, 2.7]) F.box(-4.65, y, z, 0.05, 1, 0.05, 0, NEGRO); F.box(-4.65, y + 1, 1.2, 0.05, 0.05, 3, 0, NEGRO); F.cono(0.2, y + 4.2, 1.6, 0.32, 0.32, 1.3, 8, ZINC); F.box(0.2, y + 5.4, 1.2, 0.6, 0.5, 1.1, 0, ZINC);
    M.box(-0.8, y + 4.8, -5.4, 5.4, 0.12, 7, 0, [0.16, 0.13, 0.05]); for (const s of [-3.4, 1.8]) { F.box(s, y + 5.9, -5.4, 0.05, 0.05, 7, 0, NEGRO); for (let i = 0; i < 5; i++) F.box(s, y + 4.9, -8.8 + i * 1.7, 0.05, 1, 0.05, 0, NEGRO); }
    for (const [x, z, h, r, k] of [[-3, -8, 9, 0.05, BLANCO], [-2, -6.5, 7, 0.09, CHAPA], [-1, -5, 7.5, 0.13, NEGRO], [0.4, -7, 5, 0.05, ZINC], [1.6, -3.5, 6, 0.04, CHAPA], [3.9, 1, 13, 0.06, BLANCO]]) M.cono(x, y + (x > 3.5 ? -3 : 4.8), z, r, r, h, 5, k); for (const [x, z, h] of [[-2.4, -7, 1.8], [-3.7, -8, 0.9], [-1.4, -3, 0.7]]) { F.box(x, y + 4.8 + h, z, 0.12, 0.75, 0.75, 0, HUESO); F.box(x, y + 4.8 + h - 0.1, z, 0.14, 0.95, 0.4, 0, HUESO); } F.f = null; });
  yield;
  // ---------- iglesia Maternidad Divina de María: fachada de piedra, portada escalonada, nicho y espadaña a la derecha ----------
  { const t = c.terrazas.find((q) => q.id === IGLESIA); if (t) {
    const y = t.y, H = 8.2, k = 4.8; M.muro(t.g, y - 5, y + 6.2, PIEDRA);
    M.marco(15498.5, 41652, 0.935, () => { F.f = M.f; const X = -15.75;
      M.techo(0, y + H, 0, 30.6, 14, k, 0, TEJA, PIEDRA); C._aguas(M, 0, 0, 30.6, 14, y + H, k); for (const s of [-1, 1]) M.box(0, y + 5.8, s * 6.45, 30.4, H - 5.8, 0.7, 0, PIEDRA); M.box(15, y - 4, 0, 0.7, H + 4, 13.4, 0, PIEDRA); M.box(-15.3, y - 1, 0, 0.9, H + 1, 13.7, 0, PIEDRA);
      { const q = (z, h) => { const [a, b] = M.f.w(-15.75, z); return [a, y + h, b]; }; M.tri(q(-6.8, H), q(6.8, H), q(0, H + k), PIEDRA); for (const s of [-1, 1]) for (let i = 0; i < 24; i++) F.box(-15.7, y + H + k * (i + 0.5) / 24 - 0.05, s * 7 * (1 - (i + 0.5) / 24), 0.5, 0.24, 0.31, 0, TEJA); }
      // espadaña
      M.arco(-15.3, y + H - 0.5, 4.75, 3.6, 0.95, y + 13.2, 1.1, y + 11.2, 0.55, Math.PI / 2, PIEDRA); M.box(-15.3, y + H - 0.5, 4.75, 0.9, 2, 3.6, 0, PIEDRA); { const g = M.f, [a, b] = g.w(-15.3, 4.75); M.f = null; M.techo(a, y + 13.2, b, 1.5, 4.2, 1.05, 0.935, TEJA, PIEDRA); M.f = g; } F.cono(-15.3, y + 10.75, 4.75, 0.34, 0.16, 0.6, 8, CAMPANA); F.box(-15.3, y + 14.2, 4.75, 0.07, 1.2, 0.07, 0, NEGRO); F.box(-15.3, y + 14.85, 4.75, 0.07, 0.07, 0.7, 0, NEGRO);
      // portada: jambas y gradas de piedra clara, tímpano y puerta de madera abierta
      for (const [a, h] of [[5, 2.9], [4.5, 3.6], [3.9, 4.3], [3.1, 4.9], [2.1, 5.3]]) M.box(X, y, 0, 0.36, h, a, 0, CLARA); F.arco(X - 0.12, y, 0, 3.7, 0.3, y + 4.75, 3, y + 2.9, 1.5, Math.PI / 2, tono(CLARA, 1.12)); F.box(X - 0.16, y + 2.85, 0, 0.12, 1.3, 2.4, 0, tono(CLARA, 0.8)); F.cono(X - 0.24, y + 3, 0, 0.36, 0.16, 1.15, 7, HUESO);
      M.box(X - 0.14, y, 0, 0.16, 2.8, 2.9, 0, SOMBRA); for (const s of [-1, 1]) F.box(X - 0.3, y, s * 1.42, 0.4, 2.8, 0.16, 0, MADERA); F.box(X - 0.3, y + 2.72, 0, 0.4, 0.2, 3, 0, MADERA);
      // nicho con la Virgen, ventanas en arco
      F.box(X + 0.02, y + 5.6, 0, 0.16, 2.3, 1.15, 0, SOMBRA); F.cono(X - 0.12, y + 5.55, 0, 0.3, 0.15, 1.8, 7, BLANCO); F.cupula(X - 0.12, y + 7.3, 0, 0.17, 0.3, 7, BLANCO); F.box(X - 0.12, y + 5.3, 0, 0.5, 0.25, 1.5, 0, CLARA); F.arco(X - 0.02, y + 5.6, 0, 1.6, 0.24, y + 8.3, 1.1, y + 7.4, 0.5, Math.PI / 2, CLARA);
      for (const [s, h] of [[2.55, 5], [4.45, 4.4], [-2.9, 5], [-4.8, 4.4]]) { F.box(X + 0.03, y + h, s, 0.16, 1.55, 0.72, 0, VIDRIO); F.cupula(X + 0.03, y + h + 1.5, s, 0.36, 0.36, 8, VIDRIO); F.box(X, y + h - 0.12, s, 0.3, 0.12, 0.95, 0, PIEDRA2); }
      for (let i = 0; i < 3; i++) { F.box(X - 0.75 - i * 0.4, 842, 0, 1.5, y - 842 - i * 0.17, 5.4 + i * 0.5, 0, CLARA); C._losa(M, X - 0.75 - i * 0.4, 0, 1.5, 5.4 + i * 0.5, y - i * 0.17); }
      for (const s of [-2.75, 2.75]) { F.box(X - 0.7, 842, s, 0.7, 1.2, 0.7, 0, CLARA); F.cono(X - 0.7, 843.2, s, 0.34, 0.2, 1.5, 8, BRONCE); F.cupula(X - 0.7, 844.65, s, 0.2, 0.3, 8, BRONCE); } // santa Teresa de los Andes y san Alberto Hurtado
      for (let i = 0; i < 70; i++) { const h = 0.3 + azar(i + 50) * 7, e = (azar(i + 90) - 0.5) * 12.8; if (Math.abs(e) < 3 || (Math.abs(e) < 5.6 && h > 3.8 && h < 7)) continue; F.box(X - 0.02, y + h, e, 0.08, 0.3, 0.55, 0, tono(PIEDRA, azar(i) < 0.5 ? 1.3 : 0.78)); } // sillares más claros y más oscuros
      F.f = null; });
    C._poli(t.g, y - 5, y + 6.2);
    M.muro([[15509.4, 41652.5], [15511.3, 41654], [15517.5, 41645.7], [15510.9, 41640.8], [15508.2, 41643.9]], 836, y + 3.4, PIEDRA); M.plano([[15509.4, 41652.5], [15511.3, 41654], [15517.5, 41645.7], [15510.9, 41640.8], [15508.2, 41643.9]], y + 3.4, ZINC);
    // Plaza Vasca: banca curva contra el muro y el roble con su reja
    for (let i = 0; i < 5; i++) { const a = [15476.4 + i * 1.35, 41664.4 - i * 0.85 + (i - 2) ** 2 * 0.16]; F.box(a[0] + 1.4, Y(a[0] + 1.4, a[1] + 1.5) - 0.1, a[1] + 1.5, 1.5, 0.55, 0.5, 0.55, CLARA); }
    for (const [dx, dz, w] of [[0, 1.2, 0], [0, -1.2, 0], [1.2, 0, 1], [-1.2, 0, 1]]) { const gy = Y(15481.9 + dx, 41664.7 + dz); F.box(15481.9 + dx, gy + 0.75, 41664.7 + dz, 2.4, 0.05, 0.05, w * 1.5708, [0.02, 0.09, 0.07]); for (let i = 0; i < 9; i++) { const o = -1.2 + i * 0.3; F.box(15481.9 + dx + (w ? 0 : o), gy, 41664.7 + dz + (w ? o : 0), 0.03, 0.78, 0.03, 0, [0.02, 0.09, 0.07]); } }
  } }
  yield;
  // ---------- café Tudor (1925): piedra, ojivas blancas, techo de zinc y chimenea ----------
  { const t = c.terrazas.find((q) => q.id === 480865299); if (t) { const y = t.y, H = 4.4, B = [0.46, 0.45, 0.42]; M.muro(t.g, y - 5, y + H, PIEDRA);
    M.marco(15436.7, 41757, -0.36, () => { F.f = M.f; const L = 10.2, A = 10.3;
      M.techo(0, y + H, 0, A + 0.5, L + 0.5, 3.3, Math.PI / 2, ZINC, PIEDRA); C._aguas(M, 0, 0, A, L, y + H, 3.3, true);
      for (const s of [-1, 1]) for (const e of [-1, 1]) { M.box(s * 5, y - 5, e * 5, 0.7, H + 5.4, 0.7, 0, B); F.box(s * 5, y + H + 0.4, e * 5, 0.95, 0.25, 0.95, 0, B); F.cono(s * 5, y + H + 0.65, e * 5, 0.36, 0.2, 0.6, 6, PIEDRA2); F.cupula(s * 5 + 0.1, y + H + 1.2, e * 5, 0.24, 0.3, 6, PIEDRA2); }
      { // frontones de borde recto: cornisa clara inclinada, de la esquina a la cumbrera
        const p = (a, h, e) => { const [u, v] = M.f.w(a, e); return [u, y + H + h, v]; }, h = 3.3;
        for (const e of [-1, 1]) for (const s of [-1, 1]) { const z0 = e * 4.95, z1 = e * 5.4, a = [s * 5.35, -0.15], b = [0, h - 0.02], T = 0.42, cara = (z) => { const q = [p(a[0], a[1], z), p(b[0], b[1], z), p(b[0], b[1] + T, z), p(a[0], a[1] + T, z)]; return q; }, A1 = cara(z1), A0 = cara(z0); for (const [A, m] of [[A1, e * s > 0], [A0, e * s < 0]]) { if (m) M.quad(A[0], A[1], A[2], A[3], B); else M.quad(A[3], A[2], A[1], A[0], B); } M.quad(A0[3], A0[2], A1[2], A1[3], B, true); }
      }
      M.box(0, y + H + 2.7, -5.1, 1.5, 2.2, 0.9, 0, B); F.box(0, y + H + 3.1, -5.58, 0.8, 1.4, 0.05, 0, tono(B, 0.6));
      // Ventana en ojiva: marco claro y vidrio, con la punta lisa. En la cara que mira a (nx, nz) del marco local; t a lo largo.
      const ojiva = (nx, nz, d, t, w, y0, alto) => { const q = (a, h, o) => { const [u, v] = M.f.w(nx * (d + o) - nz * (t + a), nz * (d + o) + nx * (t + a)); return [u, y0 + h, v]; };
        const hoja = (w2, h0, h1, o, k) => { const hw = w2 / 2, r = h1 - w2 * 0.95, L = [[hw, h0]]; for (let i = 0; i <= 5; i++) { const g = (i / 5) * 1.047; L.push([-hw + w2 * Math.cos(g), r + w2 * 1.097 * Math.sin(g)]); } for (let i = 5; i >= 0; i--) L.push([-L[i + 1][0], L[i + 1][1]]); L.push([-hw, h0]); for (let i = 1; i < L.length - 1; i++) F.tri(q(L[0][0], L[0][1], o), q(L[i + 1][0], L[i + 1][1], o), q(L[i][0], L[i][1], o), k); };
        hoja(w, 0, alto, 0.1, B); hoja(w - 0.34, 0.2, alto - 0.3, 0.16, VIDRIO); };
      for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) ojiva(s, 0, 5.05, i * 1.06 - 1, 1.1, y + 1.0, 2.75);
      for (let i = -2; i <= 2; i++) ojiva(0, 1, 5.12, i * 1.06, 1.1, y + 1.0, 2.75 + (2 - Math.abs(i)) * 0.45);
      ojiva(0, -1, 5.12, 0, 1.3, y + H - 0.6, 2.1);
      for (const s of [-1, 1]) F.box(s * 5.12, y + 0.86, -s, 0.3, 0.16, 5.6, 0, B);
      F.box(0, y, -5.2, 1.5, 2.4, 0.3, 0, SOMBRA); F.box(-5.15, y - 3.4, 2.2, 0.2, 2.2, 1.2, 0, MADERA); F.box(0, y + 0.95, 5.24, 5.4, 0.16, 0.3, 0, B);
      F.f = null; });
    C._poli(t.g, y - 5, y + H);
    // terraza del café, al norte: caseta negra y quitasoles
    M.marco(15439.5, 41744, -1.15, () => { F.f = M.f; const g = Y(...M.f.w(0, 1.4)); M.box(0, g - 1.5, 0, 5.1, 4.3, 2.4, 0, NEGRO); for (let i = 0; i < 16; i++) F.box(-1.6 + i * 0.2, g + 1.75, 1.45, 0.2, 0.32, 0.6, 0, i % 2 ? NEGRO : BLANCO); F.box(1.5, g + 1, 1.22, 1.3, 0.75, 0.06, 0, VIDRIO); for (const a of [0.85, 1.28, 1.72, 2.15]) F.box(a, g + 1, 1.25, 0.05, 0.75, 0.05, 0, NEGRO); F.box(-0.6, g, 1.22, 0.9, 1.7, 0.05, 0, [0.04, 0.04, 0.042]); C._cajaSolida(M, 0, 0, 5.1, 2.4, g - 1.5, g + 2.8); F.f = null; }); quitasol(15433.6, 41743.6, 2.3, TOLDO); quitasol(15436, 41746.4, 2.1, TOLDO);
  } }
  function quitasol(x, z, r, k) { const y = Y(x, z); F.cono(x, y, z, 0.05, 0.05, 2.7, 5, ZINC); F.cono(x, y + 2.25, z, r, 0.05, 0.6, 4, k); F.cono(x, y + 2.1, z, r, r, 0.16, 4, tono(k, 0.85), false); C._solido(x, z, x + 0.01, z, 0.05, y - 1, y + 2.4); }
  yield;
  // ---------- Terraza Bellavista: fila de quioscos con lucarnas verdes, quitasoles y bancas curvas ----------
  {
    const P = FILA, OCRE = [0.36, 0.2, 0.05], LIMA = [0.27, 0.36, 0.13], COSAS = [[0.35, 0.05, 0.05], [0.06, 0.1, 0.3], [0.4, 0.38, 0.33], [0.05, 0.05, 0.06], [0.3, 0.2, 0.05], [0.05, 0.2, 0.18]];
    for (let i = 1; i < P.length; i++) tramo(P[i - 1], P[i], (x, z, L, yaw, ux, uz) => { const y = 821.15, en = (t, e) => [x + ux * t - uz * e, z + uz * t + ux * e], [bx, bz] = en(0, -1.5), [vx, vz] = en(0, -0.2);
      M.box(bx, y - 1, bz, L + 0.3, 3.8, 0.4, yaw, [0.03, 0.05, 0.035]); M.box(vx, y + 2.65, vz, L + 0.7, 0.14, 4.4, yaw, HUESO); { const [a, b] = en(0, 2); F.box(a, y + 2.55, b, L + 0.7, 0.3, 0.12, yaw, OCRE); } const [tx, tz] = en(L * 0.1, -0.6); M.box(tx, y + 2.79, tz, L * 0.36, 0.62, 1.7, yaw, LIMA); const [rx, rz] = en(-L * 0.4, -0.6); M.box(rx, y + 2.79, rz, L * 0.18, 0.5, 1.7, yaw, LIMA);
      const n = Math.max(2, Math.round(L / 2.6)); for (let k = 0; k <= n; k++) { const [a, b] = en((k / n - 0.5) * L, -0.2); M.box(a, y - 1, b, 0.16, 3.65, 2.7, yaw, [0.035, 0.055, 0.04]); }
      for (let k = 0; k < n * 5; k++) { const [a, b] = en(((k + 0.5) / (n * 5) - 0.5) * L, -1.2 + 0.9 * azar(k + x)); F.box(a, y + 0.1 + 0.9 * azar(k + z), b, L / (n * 5) * 0.8, 0.7 + 0.6 * azar(k * 2), 0.16, yaw, COSAS[Math.floor(azar(k * 5 + x) * 6)]); }
      { const [a, b] = en(0, 0.75); F.box(a, y - 0.2, b, L * 0.8, 1.05, 0.45, yaw, [0.05, 0.075, 0.055]); }
      const p = en(-L / 2, -0.4), q = en(L / 2, -0.4); C._solido(p[0], p[1], q[0], q[1], 1.3, y - 2, y + 2.8); });
    for (const [x, z, r, k] of [[15391.3, 41727.4, 1.6, TOLDO], [15395.8, 41732.6, 1.5, TOLDO], [15398.4, 41735.6, 1.5, AZUL], [15404, 41741.8, 1.8, NEGRO], [15406.2, 41745.2, 1.8, NEGRO], [15408.8, 41749, 1.8, NEGRO]]) quitasol(x, z, r, k);
    for (const [x, z, a0, a1, R] of [[15393, 41738, 0.4, 2.2, 3], [15400.5, 41750, 3.4, 5.2, 3], [15386, 41729, 3.6, 5, 2.6]]) for (let i = 0; i < 7; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / 7, bx = x + Math.sin(a) * R, bz = z + Math.cos(a) * R, y = 821.12; F.box(bx, y, bz, (R * (a1 - a0)) / 7 + 0.12, 0.48, 0.6, a, LOSA); }
    bandera(15383, 41727, 10, 0);
  }
  function bandera(x, z, h, cual) { const y = Y(x, z), k = -0.35; F.cono(x, y, z, 0.07, 0.04, h, 6, BLANCO); C._solido(x, z, x + 0.01, z, 0.08, y - 1, y + h); const tela = (a, b, s, t, col) => { F.box(x + Math.cos(k) * (a + s / 2), y + h - 0.2 - b - t, z - Math.sin(k) * (a + s / 2), s, t, 0.04, k, col); };
    if (cual) { tela(0.05, 0, 0.75, 1.5, [0.55, 0.42, 0.03]); tela(0.8, 0, 0.75, 1.5, BLANCO); } else { tela(0.05, 0, 0.75, 0.75, [0.01, 0.045, 0.24]); tela(0.8, 0, 1.45, 0.75, BLANCO); tela(0.05, 0.75, 2.2, 0.75, ROJO); } }
  bandera(15456, 41638.4, 9, 0); bandera(15474.4, 41639.4, 9, 1);

  yield;
  // ---------- cruces, calvario, columbario, estatuas y campanas ----------
  for (const [x, z, tx, tz, brazo, pie] of CRUCES) { const yaw = Math.atan2(tx - x, tz - z), y = Y(x + Math.sin(yaw) * 0.8, z + Math.cos(yaw) * 0.8) + 0.25; F.box(x, y - 0.6, z, 0.9, 0.62, 0.55, yaw, HORMIGON); F.box(x, y, z, 0.52, 1.5, 0.34, yaw, pie); F.box(x, y + 1.5, z, 0.52, 1.9, 0.34, yaw, tono(brazo.map((v, i) => (v * 2 + pie[i]) / 3), 1)); F.box(x, y + 2.3, z, 2.2, 0.55, 0.35, yaw, brazo); C._solido(x, z, x + 0.01, z, 0.3, y - 1.5, y + 3.4); }
  const santo = (x, y, z, h, k) => { F.cono(x, y, z, h * 0.17, h * 0.13, h * 0.5, 8, k, false); F.cono(x, y + h * 0.5, z, h * 0.15, h * 0.1, h * 0.34, 8, k); F.cupula(x, y + h * 0.83, z, h * 0.075, h * 0.17, 8, k); C._solido(x, z, x + 0.01, z, 0.3, y - 1.5, y + h); };
  { const x = 15436.2, z = 41663.6, y = Y(x, z), yaw = 0.35, e = (a) => [x + Math.cos(yaw) * a, z - Math.sin(yaw) * a]; F.box(x, y - 0.5, z, 3.6, 0.9, 1, yaw, PIEDRA2); F.box(x, y + 0.3, z, 0.42, 5.2, 0.36, yaw, BLANCO); F.box(x, y + 4.35, z, 2.9, 0.42, 0.36, yaw, BLANCO); const [fx, fz] = [x + Math.sin(yaw) * 0.32, z + Math.cos(yaw) * 0.32]; F.cono(fx, y + 1.9, fz, 0.13, 0.26, 1.5, 7, BLANCO); F.box(fx, y + 3.3, fz, 0.6, 0.75, 0.3, yaw, BLANCO); F.cupula(fx, y + 4.1, fz, 0.17, 0.32, 7, BLANCO); F.box(fx, y + 4.25, fz, 2.3, 0.18, 0.16, yaw, BLANCO); for (const a of [-1.35, 1.35]) { const [px, pz] = e(a); santo(px, y + 0.4, pz, 2.5, BLANCO); } C._solido(...e(-1.8), ...e(1.8), 0.5, y - 2, y + 5); }
  F.box(15442, Y(15442, 41665.6) - 0.5, 41665.6, 6.5, 1.6, 1.3, -0.35, CLARA); { const y = Y(15442, 41665.6); C._solido(15439.2, 41664.6, 15444.8, 41666.6, 0.65, y - 2, y + 1.1); }
  { const y = Y(15415.4, 41675); F.box(15415.4, y - 0.5, 41675, 1.2, 1.5, 1.2, 0, CLARA); santo(15415.4, y + 1, 41675, 2.7, BRONCE); F.box(15416.1, y + 2.9, 41675.3, 1.3, 0.2, 0.2, -0.3, BRONCE); F.cono(15414.6, y + 1.1, 41675.2, 0.04, 0.04, 3, 5, BRONCE); }
  { const y = Y(15437, 41722); F.box(15437, y - 0.6, 41722, 2.8, 1.3, 1.6, -0.31, PIEDRA2); for (const [a, h, b] of [[-0.8, 1.5, 0], [0.05, 1.7, -0.3], [0.9, 1.6, 0.1], [0.1, 1, 0.5]]) santo(15437 + a, y + 0.6, 41722 + b, h, BLANCO); F.box(15437.1, y + 1.5, 41721.6, 2.1, 0.22, 0.2, 0.5, BLANCO); }
  { const x = 15428, z = 41694, y = Y(x, z), ya = -0.31; M.marco(x, z, ya, () => { F.f = M.f; M.techo(0, y + 3.2, 0, 5.4, 2.8, 0.7, 0, ZINC, ZINC); for (const a of [-2.4, -0.8, 0.8, 2.4]) for (const e of [-1, 1]) F.box(a, y, e, 0.1, 3.25, 0.1, 0, BLANCO); F.box(0, y + 2.6, 0, 5, 0.12, 0.12, 0, NEGRO); for (const [a, r] of [[-1.6, 0.48], [0, 0.6], [1.6, 0.36]]) { F.cono(a, y + 2.5 - r * 1.8, 0, r, r * 0.55, r * 1.5, 10, CAMPANA); F.cupula(a, y + 2.5 - r * 0.3, 0, r * 0.55, r * 0.35, 10, CAMPANA); } C._cajaSolida(M, 0, 0, 5, 2, y - 1, y + 3); F.f = null; }); }
  yield;
  // ---------- Librería Arzobispado: techo crema de dos aguas muy desiguales, frente de vidrio oscuro en cuadrícula y machones de piedra ----------
  {
    const y = 838.5, CREMA = [0.42, 0.36, 0.17], RED = [0.05, 0.043, 0.036], GRISP = [0.24, 0.235, 0.215], O = [15474.7, 41707.8], D = [0.14, 0.99]; // cumbrera: punto y dirección; hacia el oriente baja hasta casi el suelo
    const e = (p) => (p[0] - O[0]) * D[1] - (p[1] - O[1]) * D[0], alto = (p) => { const q = e(p); return y + 6.2 - (q > 0 ? 0.64 * q : -0.55 * q); }, corta = (a, b) => { const p = e(a), q = e(b); if (p * q >= -1e-3 || Math.min(Math.abs(p), Math.abs(q)) < 0.05) return [a, b]; const t = p / (p - q); return [a, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b]; };
    LIBRERIA.forEach((a0, i) => { const T = corta(a0, LIBRERIA[(i + 1) % 7]); for (let j = 1; j < T.length; j++) { const a = T[j - 1], b = T[j], frente = i < 3, L = Math.hypot(b[0] - a[0], b[1] - a[1]); M.quad([a[0], 834.5, a[1]], [b[0], 834.5, b[1]], [b[0], frente ? alto(b) : Math.min(y + 2.6, alto(b)), b[1]], [a[0], frente ? alto(a) : Math.min(y + 2.6, alto(a)), a[1]], frente ? VIDRIO : GRISP); if (!frente) M.quad([a[0], y + 2.6, a[1]], [b[0], y + 2.6, b[1]], [b[0], Math.max(y + 2.6, alto(b)), b[1]], [a[0], Math.max(y + 2.6, alto(a)), a[1]], CLARA);
      if (frente) tramo(a, b, (x, z, l, yaw, ux, uz) => { const n = Math.round(L / 0.62), en = (t, o) => [x + ux * t + uz * o, z + uz * t - ux * o], s = Math.sign((VX - x) * uz - (VZ - z) * ux) || 1; for (let k = 0; k <= n; k++) { const t = (k / n - 0.5) * L, p = en(t, 0.06 * s); F.box(p[0], y - 0.6, p[1], k % 3 ? 0.05 : 0.14, alto(p) - y + 0.6, 0.08, yaw, RED); } for (let h = 0.55; h < 6; h += 0.62) { let t0 = null, t1 = null; for (let k = 0; k <= 20; k++) { const t = (k / 20 - 0.5) * L; if (alto(en(t, 0)) > y + h) { if (t0 === null) t0 = t; t1 = t; } } if (t0 !== null && t1 - t0 > 0.3) { const p = en((t0 + t1) / 2, 0.06 * s); F.box(p[0], y + h, p[1], t1 - t0, 0.05, 0.07, yaw, RED); } }
        if (i === 0) { const p = en(L * 0.12, 0.1 * s); F.box(p[0], y - 0.4, p[1], 1.7, 2.6, 0.12, yaw, SOMBRA); F.box(p[0], y + 2.2, p[1], 2.3, 0.75, 0.16, yaw, MADERA); const q = en(-L / 2 + 0.55, 0.25 * s); M.box(q[0], y - 2, q[1], 1.1, 5.1, 0.7, yaw, GRISP); }
        else if (i === 2) { const p = en(L / 2 - 1.1, 0.25 * s); M.box(p[0], y - 2, p[1], 2.2, 4.2, 0.7, yaw, GRISP); } }); } });
    { // techo: los dos paños con alero, su canto y las juntas de la plancha
      const w = (s, t) => { const p = [O[0] + D[0] * t + D[1] * s, O[1] + D[1] * t - D[0] * s]; return [p[0], alto(p) + 0.05, p[1]]; }, baja = (p, d) => [p[0], p[1] - d, p[2]];
      for (const V of [[[0, -0.9], [6.4, -0.9], [6.4, 11.3], [0, 11.3]], [[0, -0.9], [0, 11.3], [-1.2, 11.3], [-1.6, 9.2], [-3.6, 6.4], [-3.4, 4.9]]]) { const Q = V.map((q) => w(...q)); for (let i = 1; i < Q.length - 1; i++) { M.tri(baja(Q[0], -0.22), baja(Q[i], -0.22), baja(Q[i + 1], -0.22), CREMA, true); M.tri(Q[0], Q[i], Q[i + 1], SOMBRA); } for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; M.quad(a, b, baja(b, -0.22), baja(a, -0.22), RED); } }
      for (let i = 0; i < 24; i++) { const a = w(0, -0.8 + i * 0.52), b = w(6.35, -0.8 + i * 0.52); F.quad(baja(a, -0.25), baja(b, -0.25), [b[0] + D[0] * 0.06, b[1] + 0.25, b[2] + D[1] * 0.06], [a[0] + D[0] * 0.06, a[1] + 0.25, a[2] + D[1] * 0.06], tono(CREMA, 0.72), true); }
    }
    C._poli(LIBRERIA, 833, y + 2.6);
  }
  // Administración Pastoral: la foto muestra el paño norte del techo, rojizo, y el muro crema bajo él; lo demás es supuesto.
  { const y = Math.max(...ADMIN.slice(0, 1).concat([ADMIN[3]]).map((p) => Y(...p))), CREMA = [0.46, 0.4, 0.29], ROJIZO = [0.115, 0.032, 0.026]; M.muro(ADMIN, y - 4, y + 2.7, CREMA); C._poli(ADMIN, y - 5, y + 2.7);
    M.marco(15471.75, 41723.4, 0.2, () => { F.f = M.f; M.techo(0, y + 2.6, 0, 13.2, 7.6, 1.7, 0, ROJIZO, CREMA); F.box(0, y + 2.52, -3.75, 13.2, 0.16, 0.1, 0, HUESO); F.box(0, y + 2.52, 3.75, 13.2, 0.16, 0.1, 0, HUESO); F.box(-2, y, -3.18, 1.1, 2.1, 0.1, 0, MADERA); for (const a of [-4.4, 1, 3.8]) F.box(a, y + 1, -3.18, 1.4, 1.1, 0.1, 0, VIDRIO); F.f = null; }); }
  // Caseta clara con puerta de madera, al oriente del altar
  M.marco(15456.6, 41711.4, -0.31, () => { F.f = M.f; const g = Y(...M.f.w(0, -1)); M.box(0, g - 1, 0, 2.1, 3.3, 1.9, 0, HUESO); M.box(0, g + 2.3, 0, 2.5, 0.14, 2.3, 0, CLARA); F.box(-0.3, g, -0.97, 0.85, 1.95, 0.06, 0, [0.12, 0.045, 0.02]); C._cajaSolida(M, 0, 0, 2.1, 1.9, g - 1, g + 2.4); F.f = null; });
  // ---------- edificios sin foto suficiente: planta del plano, un piso y color neutro ----------
  const simple = (g, h, k, techo, alero, puerta, piso) => { // puerta: [lado, posición 0 a 1]
    const cx = g.reduce((s, p) => s + p[0], 0) / g.length, cz = g.reduce((s, p) => s + p[1], 0) / g.length, S = g.map((p) => Y(...p)), y = piso || Math.max(...S), lo = Math.min(...S), n = g.length;
    M.muro(g, lo - 1, y + h, k); const v = g.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x + ((x - cx) / l) * alero, z + ((z - cz) / l) * alero]; }); M.muro(v, y + h, y + h + 0.28, techo); M.plano(v, y + h + 0.28, techo); M.plano(v, y + h, tono(techo, 0.6)); C._poli(g, lo - 2, y + h); C.planas.push([v, y + h + 0.28]);
    for (let i = 0; i < n; i++) tramo(g[i], g[(i + 1) % n], (x, z, L, yaw, ux, uz) => { if (L < 2.5) return; const m = Math.max(1, Math.floor(L / 2.6)); for (let q = 0; q < m; q++) { const t = ((q + 0.5) / m - 0.5) * L, p = puerta && puerta[0] === i && q === Math.floor(puerta[1] * m); F.box(x + ux * t, p ? y : y + 1.05, z + uz * t, p ? 1.1 : 1.3, p ? 2.2 : 1.1, 0.1, yaw, p ? MADERA : VIDRIO); } });
  };
  for (const e of EDIFICIOS) simple(...e);
  for (const [x, z, r, h] of [[15532.6, 41621.7, 5.6, 5], [15505.5, 41596.7, 2.9, 5]]) { const y = Y(x, z); M.cono(x, y - 2, z, r, r, h + 2, 20, [0.33, 0.33, 0.31]); C._poli(C._aro(x, z, r, 14), y - 3, y + h); C._disco(x, z, r, y + h); } // estanques
}
