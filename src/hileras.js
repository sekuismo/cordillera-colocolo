// Hileras de árboles en las veredas. Los datos solo traen los árboles que se distinguen desde arriba, y en la calle quedan
// ralos. Aquí se completa cada lado de cuadra con casas: un árbol cada 7 a 9 m, de la misma especie en la cuadra, donde no
// haya ya uno medido, dejando libres las esquinas y los portones. Es una regla, no un catastro: acierta en la hilera, no
// en cada árbol.
const BORDE = 2.0, ESQUINA = 5, APARTE = 5.5; // m: de la calzada al tronco (pasada la berma; con veredas, mover() lo lleva a la franja); libre hasta otra calle; hasta un árbol medido
// Árboles por metro de frente vistos en fotos libres de 20 cuadras (investigacion/fuentes_visuales/observado.csv; el conteo es
// orientativo): [x, z, radio en m, árboles por m]. El radio aproxima la comuna.
const VISTO = [[17150, 40600, 1100, 0.105], [15100, 42400, 700, 0.081], [17500, 42600, 2300, 0.089], [19000, 45300, 3200, 0.045], [20500, 61500, 5500, 0.030]], RESTO = 0.045;
const azar = (a, b, k) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// portones: metros a lo largo del tramo que deben quedar libres (cierros.js). ciudad(x, z) y hayArbol(x, z, r) → sí o no.
// pon(x, z, forma, alto, azar) por cada árbol; la forma es un id de data/arboles_formas.json.
export function hilera({ t, lado, casas }, portones, calles, ciudad, hayArbol, pon) {
  const pasaje = t.hw < 2.3, avenida = t.hw >= 4.6; if (t.len < 6 || !casas.length) return;
  const d = lado * (t.hw + BORDE), X = (u) => t.x0 + t.tx * u - t.tz * d, Z = (u) => t.z0 + t.tz * u + t.tx * d;
  if (!ciudad(X(t.len / 2), Z(t.len / 2))) return;
  // La cuadra decide si es arbolada y con qué; una calle larga son varios tramos y todos caen en el mismo cuadro de 160 m.
  const ci = Math.floor((t.x0 + t.tx * t.len / 2) / 160), cj = Math.floor((t.z0 + t.tz * t.len / 2) / 160), rumbo = Math.abs(t.tx) > 0.7 ? 1 : 0;
  const c = (k) => azar(ci * 2 + rumbo, cj, 60 + k), tupida = c(0) < 0.5, paso = pasaje ? 9 : 7 + 2 * c(3);
  const visto = (VISTO.find((q) => Math.hypot(t.x0 - q[0], t.z0 - q[1]) < q[2]) || [0, 0, 0, RESTO])[3] * paso * (avenida ? 1.3 : pasaje ? 0.4 : 1), hay = Math.min(0.95, visto * (tupida ? 1.55 : 0.45)); // unas cuadras tupidas y otras casi sin árboles, con ese promedio
  const e = c(1), forma = avenida ? (e < 0.55 ? 'platano' : e < 0.85 ? 'caduco_medio' : 'siempreverde_urbano') : e < 0.7 ? 'caduco_medio' : e < 0.88 ? 'siempreverde_urbano' : 'liquidambar';
  const alto = pasaje ? 4.2 : avenida ? 9.5 + 3 * c(2) : 7 + 2.5 * c(2);
  const cruces = calles.cruces(t, d, ESQUINA), corta = (x, z) => cruces.some((q) => { const w = Math.max(0, Math.min(q.len, (x - q.x0) * q.tx + (z - q.z0) * q.tz)); return Math.hypot(x - q.x0 - q.tx * w, z - q.z0 - q.tz * w) < q.hw + (Math.abs(q.tx * t.tx + q.tz * t.tz) > 0.94 ? 0.7 : ESQUINA); }); // el tramo que sigue de la misma calle no es una esquina
  const fase = (t.x0 * t.tx + t.z0 * t.tz) % paso; // contados a lo largo de la calle, no del tramo
  for (let u = ((paso - fase) % paso + paso) % paso; u < t.len; u += paso) {
    let w = u; const cerca = portones.find((p) => Math.abs(p - w) < 2.3); if (cerca !== undefined) w = cerca + (w < cerca ? -2.3 : 2.3);
    if (w < 0 || w > t.len || portones.some((p) => Math.abs(p - w) < 2.2)) continue;
    const x = X(w), z = Z(w), a = Math.round(x * 4), b = Math.round(z * 4); if (azar(a, b, 71) > hay) continue;
    if (casas.some((h) => h.a < w + 0.5 && h.b > w - 0.5 && h.hueco < 0)) continue; // la fachada llega hasta el árbol
    if (corta(x, z) || hayArbol(x, z, APARTE)) continue;
    const encima = casas.some((h) => h.a < w + 1 && h.b > w - 1 && h.hueco < 0.6), otra = azar(a, b, 72) < 0.15;
    pon(x, z, otra ? 'caduco_medio' : forma, alto * (0.8 + 0.4 * azar(a, b, 73)) * (encima ? 0.75 : 1), azar(a, b, 74));
  }
}
