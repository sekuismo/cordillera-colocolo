// Formato de data/plazas/<zona>.bin (lo escribe tools/plazas/arma.mjs; lo leen el juego y las pruebas; no usa nada más).
// Contornos, senderos y nombres: © colaboradores de OpenStreetMap (ODbL).
// gzip de: 'PLZ2', varint cuántos lugares, y por cada uno (varint: entero con 7 bits por byte; z: con signo, en zigzag):
//   u8 clase, u8 marcas, [varint largo + nombre UTF-8 si NOMBRE]
//   z x, z z del origen (cuartos de metro desde la esquina de la zona)
//   contorno: varint n, n × (z dx, z dz), cada uno desde el anterior
//   líneas (senderos, calles, agua, setos del mapa): varint n, n × (u8 tipo, u8 ancho dm, contorno)
//   cosas que vienen del mapa (letrero, techos, baños…): varint n, n × (u8 tipo, z dx, z dz, u8 rumbo, u8 variante, [varint largo dm, varint ancho dm])
//   respuestas: varint n, ceil(n / 8) bytes. Un bit por cada «¿cabe aquí?» de plazas_armado.js, en su orden.
export const ZONA = 4096, Q = 4; // m, unidades por metro
// clase de lugar
export const PLAZA = 0, PARQUE = 1;
// marcas
export const NOMBRE = 1, SUPUESTO = 2, SIN_SUELO = 4, CON_MURO = 8, CON_REJA = 16, ADENTRO = 32; // ADENTRO: está dentro de otro lugar
export const verdor = (o) => (o.marcas >> 6) / 3; // 0 seca … 1 regada: lo verde que se ve en la foto satelital (tools/plazas/verdor.py)
// líneas
export const SENDEROS = [0, 1, 2, 3]; // maicillo, pastelón, adocreto y asfalto
export const MAICILLO = 0, PASTELON = 1, ADOCRETO = 2, ASFALTO = 3, MURO = 4, REJA = 5, SETO = 6, BOLARDOS = 7, AGUA = 8, HOYO = 9; // HOYO: ahí este lugar no pinta suelo (cementerio u otro lugar adentro)
// cosas
export const FAROL = 0, BANCA = 1, BASURERO = 2, ARBUSTO = 3, MACETERO = 4, MEDIDOR = 5, LETRERO = 6, BEBEDERO = 8, MESA = 9, CIRCULO = 10;
// desde aquí llevan largo y ancho (rectángulo centrado, con el largo en la dirección del rumbo)
export const ESCANO = 20, TECHO = 21, BANO = 22, CANTERO = 23;
export const conMedidas = (t) => t >= ESCANO;

export function leer(buf, ix, iz) {
  const b = new Uint8Array(buf), out = [];
  if (b[0] !== 80 || b[1] !== 76 || b[2] !== 90 || b[3] !== 50) return out;
  let p = 4;
  const u8 = () => b[p++];
  const u = () => { let r = 0, s = 1, q; do { q = b[p++]; r += (q & 127) * s; s *= 128; } while (q > 127); return r; };
  const z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const texto = new TextDecoder(), x0 = ix * ZONA, z0 = iz * ZONA;
  for (let k = 0, n = u(); k < n; k++) {
    const o = { clase: u8(), marcas: u8(), nombre: '' };
    if (o.marcas & NOMBRE) { const l = u(); o.nombre = texto.decode(b.subarray(p, p + l)); p += l; }
    const ox = z(), oz = z();
    const puntos = () => { const m = u(), P = new Float64Array(m * 2); let x = ox, y = oz; for (let i = 0; i < m; i++) { x += z(); y += z(); P[i * 2] = x0 + x / Q; P[i * 2 + 1] = z0 + y / Q; } return P; };
    o.p = puntos();
    o.lineas = []; for (let i = 0, m = u(); i < m; i++) { const tipo = u8(), ancho = u8() / 10; o.lineas.push({ tipo, ancho, p: puntos() }); }
    o.cosas = []; for (let i = 0, m = u(); i < m; i++) { const t = u8(), x = x0 + (ox + z()) / Q, y = z0 + (oz + z()) / Q; const c = { t, x, z: y, a: (u8() / 256) * 2 * Math.PI, v: u8(), L: 0, W: 0 }; if (conMedidas(t)) { c.L = u() / 10; c.W = u() / 10; } o.cosas.push(c); }
    { const m = u(); o.bits = b.subarray(p, p + Math.ceil(m / 8)); o.nbits = m; p += Math.ceil(m / 8); }
    let a = Infinity, c = Infinity, d = -Infinity, e = -Infinity; for (let i = 0; i < o.p.length; i += 2) { a = Math.min(a, o.p[i]); d = Math.max(d, o.p[i]); c = Math.min(c, o.p[i + 1]); e = Math.max(e, o.p[i + 1]); }
    o.x0 = a; o.x1 = d; o.z0 = c; o.z1 = e;
    out.push(o);
  }
  return out;
}

// Un número fijo entre 0 y 1 para cada lugar.
export const azar = (x, z, k = 0) => {
  let h = (Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// materiales del sombreador (plazas.js los pinta, plazas_formas.js los pone)
export const MAT = { LISO: 0, PASTO: 1, MAICILLO: 2, PASTELON: 3, ADOCRETO: 4, ASFALTO: 5, PARQUE: 6, AGUA: 7, REJA: 8, MURO: 9, VIDRIO: 10, FLORES: 11, HOJAS: 12, CIRCULO: 13, MADERA: 14 };
