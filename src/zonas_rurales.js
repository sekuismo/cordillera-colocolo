// Zonas rurales (data/zonas_rurales.json): contorno y opciones de cierre, techo, muro, álamos y suelo.
// Lo leen el sorteo de materiales, el de cierros y el de árboles. No toca hitos ni edificios relevados a mano.
const TECHO_ZINC = 1; // índice en materiales.json "materiales": teja, zinc, …
let TAB = [];
let MAPA = { techo_color: {}, muro_tono: {} };

const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const saca = (pesos, u) => {
  const k = Object.keys(pesos); let t = 0; for (const n of k) t += pesos[n];
  u *= t || 1; for (const n of k) { if (u < pesos[n]) return n; u -= pesos[n]; }
  return k[k.length - 1];
};
function xz(lat, lon, o) { return [(lon - o.west) * o.mPerDegLon, (o.north - lat) * o.mPerDegLat]; }
function enAnillo(an, x, z) {
  let c = false;
  for (let i = 0, j = an.length - 1; i < an.length; j = i++) {
    const p = an[i], q = an[j], ax = p[0], az = p[1], bx = q[0], bz = q[1];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c;
  }
  return c;
}
function enContorno(C, x, z) {
  for (const an of C.anillos) if (enAnillo(an, x, z)) return true;
  for (const { puntos: p, ancho } of C.lineas) for (let i = 0; i + 1 < p.length; i++) {
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], den = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / den));
    if (Math.hypot(x - p[i][0] - dx * t, z - p[i][1] - dz * t) < ancho) return true;
  }
  return false;
}

export function setZonasRurales(j) {
  TAB = []; MAPA = { techo_color: j.techo_color || {}, muro_tono: j.muro_tono || {} };
  const o = j.origen;
  for (const z of j.zonas || []) {
    const c = z.contorno || {}, anillos = [], lineas = [];
    for (const an of c.anillos || []) anillos.push(an.map(([lat, lon]) => xz(lat, lon, o)));
    for (const ln of c.lineas || []) lineas.push({ ancho: ln.ancho_m, puntos: ln.puntos.map(([lat, lon]) => xz(lat, lon, o)) });
    // Caja de todo el contorno (las líneas, ensanchadas), con 1 m de holgura: casi todos los puntos quedan fuera.
    const caja = [Infinity, -Infinity, Infinity, -Infinity], suma = (p, a) => { caja[0] = Math.min(caja[0], p[0] - a - 1); caja[1] = Math.max(caja[1], p[0] + a + 1); caja[2] = Math.min(caja[2], p[1] - a - 1); caja[3] = Math.max(caja[3], p[1] + a + 1); };
    for (const an of anillos) for (const p of an) suma(p, 0);
    for (const l of lineas) for (const p of l.puntos) suma(p, l.ancho);
    TAB.push({ ...z, C: { anillos, lineas, caja } });
  }
}

export function zonaRural(x, z) {
  for (let i = 0; i < TAB.length; i++) { const C = TAB[i].C, c = C.caja; if (x >= c[0] && x <= c[1] && z >= c[2] && z <= c[3] && enContorno(C, x, z)) return TAB[i]; }
  return null;
}

// Cajas xz de zonas con tinte de suelo (textura de terreno). El shader las usa con borde suave.
export function cajasSuelo() {
  const out = [];
  for (const zona of TAB) {
    if (!zona.suelo || !zona.suelo.tinte) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const an of zona.C.anillos) for (const p of an) {
      if (p[0] < x0) x0 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > z1) z1 = p[1];
    }
    for (const ln of zona.C.lineas) for (const p of ln.puntos) {
      const a = ln.ancho;
      if (p[0] - a < x0) x0 = p[0] - a; if (p[1] - a < z0) z0 = p[1] - a;
      if (p[0] + a > x1) x1 = p[0] + a; if (p[1] + a > z1) z1 = p[1] + a;
    }
    if (x0 < x1) out.push({ id: zona.id, x0, z0, x1, z1 });
  }
  return out;
}

export function cierreRural(x, z) {
  const zona = zonaRural(x, z); if (!zona || !zona.cierre) return undefined;
  const n = saca(zona.cierre, azar(x, z, 47));
  return n === 'palo' ? 'madera' : n === 'alambre' ? 'alambre' : 'ninguno';
}

export function casaRural(x, z, { tono = -1 } = {}) {
  const zona = zonaRural(x, z); if (!zona || !zona.casa) return null;
  const techoNom = zona.techo ? saca(zona.techo, azar(x, z, 21)) : 'zinc_gris';
  const muroNom = zona.muro ? saca(zona.muro, azar(x, z, 24)) : 'estuco';
  const color = MAPA.techo_color[techoNom] ?? 2, muro = MAPA.muro_tono[muroNom] ?? 1;
  return { tipo: 'casa', techo: TECHO_ZINC, color, tono: tono >= 0 ? tono : muro, tabla: muroNom !== 'estuco' && muroNom !== 'blanco' };
}

setZonasRurales(JSON.parse('{\n  "nota": "Zonas rurales con contorno y opciones de cierre, techo, muro, álamos y suelo. El código que hoy decide esos rasgos las lee; sirve para otras localidades. No se regeneran binarios. El pueblo de San José de Maipo no entra: está relevado a mano.",\n  "origen": {\n    "west": -70.8,\n    "north": -33.05,\n    "mPerDegLon": 92700,\n    "mPerDegLat": 110922\n  },\n  "techo_color": {\n    "zinc_gris": 2,\n    "zinc_verde": 5,\n    "zinc_celeste": 5,\n    "zinc_oxido": 3,\n    "zinc_rojo": 4\n  },\n  "muro_tono": {\n    "azul": 12,\n    "rojo": 8,\n    "celeste": 7,\n    "blanco": 0,\n    "madera": 14,\n    "estuco": 1\n  },\n  "zonas": [\n    {\n      "id": "el_volcan",\n      "casa": true,\n      "cierre": { "ninguno": 0.72, "palo": 0.18, "alambre": 0.1 },\n      "techo": { "zinc_gris": 0.7, "zinc_verde": 0.1, "zinc_celeste": 0.08, "zinc_oxido": 0.12 },\n      "muro": { "azul": 0.18, "rojo": 0.16, "celeste": 0.14, "blanco": 0.16, "madera": 0.14, "estuco": 0.22 },\n      "alamos": { "densidad": 0.34, "alto_m": [12, 20], "copa_m": [2.2, 3.6], "grupo": [2, 6] },\n      "suelo": { "arbusto": 0.18, "pasto": 0.12, "piedra": 1.15 },\n      "contorno": {\n        "anillos": [[\n          [-33.808, -70.185],\n          [-33.808, -70.152],\n          [-33.822, -70.152],\n          [-33.822, -70.185]\n        ]]\n      }\n    },\n    {\n      "id": "banos_morales",\n      "casa": true,\n      "cierre": { "ninguno": 0.7, "palo": 0.2, "alambre": 0.1 },\n      "techo": { "zinc_gris": 0.62, "zinc_verde": 0.16, "zinc_celeste": 0.08, "zinc_oxido": 0.14 },\n      "muro": { "azul": 0.2, "rojo": 0.18, "celeste": 0.16, "blanco": 0.14, "madera": 0.12, "estuco": 0.2 },\n      "alamos": { "densidad": 0.78, "alto_m": [12, 20], "copa_m": [2.4, 4.0], "grupo": [2, 4] },\n      "suelo": { "arbusto": 0.1, "pasto": 0.04, "piedra": 1.4 },\n      "contorno": {\n        "anillos": [[\n          [-33.818, -70.074],\n          [-33.818, -70.050],\n          [-33.832, -70.050],\n          [-33.832, -70.074]\n        ]]\n      }\n    },\n    {\n      "id": "ruta_lo_valdes",\n      "casa": true,\n      "cierre": { "ninguno": 0.55, "palo": 0.35, "alambre": 0.1 },\n      "techo": { "zinc_gris": 0.72, "zinc_verde": 0.08, "zinc_celeste": 0.06, "zinc_oxido": 0.14 },\n      "muro": { "azul": 0.12, "rojo": 0.12, "celeste": 0.1, "blanco": 0.18, "madera": 0.22, "estuco": 0.26 },\n      "alamos": { "densidad": 0.16, "alto_m": [10, 18] },\n      "suelo": { "arbusto": 0.3 },\n      "contorno": {\n        "lineas": [\n          {\n            "ancho_m": 320,\n            "puntos": [\n              [-33.8235, -70.065],\n              [-33.830, -70.058],\n              [-33.8364, -70.0512],\n              [-33.842, -70.046]\n            ]\n          }\n        ]\n      }\n    },\n    {\n      "id": "san_gabriel",\n      "casa": false,\n      "cierre": { "ninguno": 0.75, "palo": 0.18, "alambre": 0.07 },\n      "contorno": {\n        "anillos": [[\n          [-33.775, -70.254],\n          [-33.775, -70.226],\n          [-33.792, -70.226],\n          [-33.792, -70.254]\n        ]]\n      }\n    },\n    {\n      "id": "san_alfonso",\n      "casa": false,\n      "cierre": { "ninguno": 0.75, "palo": 0.18, "alambre": 0.07 },\n      "contorno": {\n        "anillos": [[\n          [-33.722, -70.318],\n          [-33.722, -70.292],\n          [-33.738, -70.292],\n          [-33.738, -70.318]\n        ]]\n      }\n    }\n  ]\n}\n'));
