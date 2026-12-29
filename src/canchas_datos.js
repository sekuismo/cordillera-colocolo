// Formato de data/canchas/<zona>.bin (lo escribe tools/lugares/canchas.mjs). Lo leen el juego y las pruebas; no usa nada más.
// gzip de: 'CAN1', u32 cuántos, y por cada cosa: u8 clase, u16 x, u16 z (decímetros dentro de la zona) y lo propio:
//   CANCHA:  u16 rumbo, u16 largo dm, u16 ancho dm, u8 juego, u8 suelo, u8 marcas, u8 alto del cierre dm, u8 postes,
//            [contorno si marcas&POLIGONO], [u8 entrada lado, u8 entrada paño, 4 × (u8 paños, máscara) si marcas&CERCA]
//   PISO:    u16 rumbo, u16 largo dm, u16 ancho dm, u8 suelo, u8 marcas, [contorno si marcas&POLIGONO]
//   PIEZA:   u8 rumbo, u8 tipo, u8 variante
//   PISCINA: u8 rumbo, u8 largo (1/4 m), u8 ancho (1/4 m), u8 forma (0 rectángulo, 1 óvalo)
// Contorno: u8 n, n × (i16, i16) en decímetros desde el centro. El rumbo da el eje largo u = (cos, sin) en (x, z); v = (−sin, cos).
export const ZONA = 4096;
export const CANCHA = 0, PISO = 1, PIEZA = 2, PISCINA = 3;
export const POLIGONO = 2, CERCA = 4, MURETE = 8;
// juego
export const MULTI = 0, FUTBOL = 1, TENIS = 2, PADEL = 3, BASQUET = 4, VOLEY = 5, SKATE = 6, ECUESTRE = 7, LOSA = 8, PINGPONG = 9, PISTA = 10;
// suelo
export const VERDE = 0, ROJO = 1, AZUL = 2, SINTETICO = 3, PASTO = 4, TIERRA = 5, ARCILLA = 6, HORMIGON = 7, ARENA = 8, MAICILLO = 9, CAUCHO = 10, TARTAN = 11;
// piezas
export const TORRE = 0, COLUMPIO = 1, BALANCIN = 2, PASAMANOS = 3, ESCANO = 4, SOMBRA = 5, BARANDA = 6, APARATO = 7;
// media huella de cada pieza (largo, ancho) en metros
export const HUELLA = [[2.6, 1.3], [1.9, 1.0], [1.5, 0.4], [1.6, 0.5], [0.95, 0.35], [2.6, 2.2], [1.5, 0.1], [0.55, 0.55]];
export const PANO = 3; // m: largo de cada paño del cierre
export const ENTRADA = 1.5; // m

// Los lados del rectángulo, en orden: v = −ancho/2, u = +largo/2, v = +ancho/2, u = −largo/2. Cada uno: [u0, v0, u1, v1]
export const lados = (L, W) => [[-L / 2, -W / 2, L / 2, -W / 2], [L / 2, -W / 2, L / 2, W / 2], [L / 2, W / 2, -L / 2, W / 2], [-L / 2, W / 2, -L / 2, -W / 2]];
export const panos = (largo) => Math.max(1, Math.round(largo / PANO));

// Los tramos (en metros locales u, v) del cierre de una cancha, con la entrada abierta.
export function tramosCierre(o) {
  const out = [];
  lados(o.L, o.W).forEach(([u0, v0, u1, v1], l) => {
    const largo = Math.hypot(u1 - u0, v1 - v0), n = panos(largo), M = o.cierre.mask[l];
    for (let k = 0; k < n; k++) {
      if (!M[k]) continue;
      const P = (t) => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t], a = k / n, b = (k + 1) / n;
      if (o.cierre.lado === l && o.cierre.pano === k) {
        const m = (a + b) / 2, h = ENTRADA / 2 / largo;
        if (m - h - a > 0.02) out.push([...P(a), ...P(m - h)]);
        if (b - m - h > 0.02) out.push([...P(m + h), ...P(b)]);
      } else out.push([...P(a), ...P(b)]);
    }
  });
  return out;
}

export function leer(buf, ix, iz) {
  const v = new DataView(buf), out = [];
  if (v.getUint32(0, true) !== 0x314e4143) return out;
  let p = 8;
  const u8 = () => v.getUint8(p++), u16 = () => { p += 2; return v.getUint16(p - 2, true); }, i16 = () => { p += 2; return v.getInt16(p - 2, true); };
  const contorno = () => { const n = u8(), c = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) c[i] = i16() / 10; return c; };
  for (let k = 0, n = v.getUint32(4, true); k < n; k++) {
    const clase = u8(), o = { clase, x: ix * ZONA + u16() / 10, z: iz * ZONA + u16() / 10 };
    if (clase === CANCHA) {
      o.a = (u16() / 65536) * 2 * Math.PI; o.L = u16() / 10; o.W = u16() / 10; o.juego = u8(); o.suelo = u8(); o.marcas = u8(); o.alto = u8() / 10; o.postes = u8();
      if (o.marcas & POLIGONO) o.p = contorno();
      if (o.marcas & CERCA) {
        const lado = u8(), pano = u8(), mask = [];
        for (let l = 0; l < 4; l++) { const m = u8(), M = []; let byte = 0; for (let i = 0; i < m; i++) { if (i % 8 === 0) byte = u8(); M.push((byte >> (i % 8)) & 1); } mask.push(M); }
        o.cierre = { lado, pano, mask };
      }
    } else if (clase === PISO) {
      o.a = (u16() / 65536) * 2 * Math.PI; o.L = u16() / 10; o.W = u16() / 10; o.suelo = u8(); o.marcas = u8();
      if (o.marcas & POLIGONO) o.p = contorno();
    } else if (clase === PIEZA) { o.a = (u8() / 256) * 2 * Math.PI; o.tipo = u8(); o.v = u8(); }
    else { o.a = (u8() / 256) * 2 * Math.PI; o.L = u8() / 4; o.W = u8() / 4; o.forma = u8(); }
    out.push(o);
  }
  return out;
}

// ¿(x, z) está dentro de la cancha o piso, o a menos de m metros?
export function dentro(o, x, z, m = 0) {
  const dx = x - o.x, dz = z - o.z;
  if (o.p) {
    let si = false; const p = o.p;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > dz) !== (p[j + 1] > dz) && dx < ((p[j] - p[i]) * (dz - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) si = !si;
    return si;
  }
  const co = Math.cos(o.a), si = Math.sin(o.a);
  return Math.abs(dx * co + dz * si) <= o.L / 2 + m && Math.abs(dz * co - dx * si) <= o.W / 2 + m;
}
