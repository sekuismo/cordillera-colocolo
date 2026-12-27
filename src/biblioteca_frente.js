// Fachada de la Biblioteca Nacional hacia la Alameda, sobre los muros que ya existen en centro.json. Proporciones tomadas a ojo
// de fotos de Mapillary (CC BY-SA 4.0); los otros tres lados quedan como estaban. Metros: s a lo largo del frente, desde el
// extremo poniente; y sobre la base; d hacia la calle.
export function bibliotecaFrente(m, base, tono, suelo = base) {
  const ax = 1159.2, az = 945.1, bx = 1225.2, bz = 928.6, L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
  const piedra = tono('B2A995'), clara = tono('C6BFAC'), sombra = tono('8D8573'), honda = tono('756E60'), basa = tono('9A927F');
  const vidrio = tono('454E52'), marco = tono('A9A595'), madera = tono('3B3029'), techo = tono('949B90'), filete = tono('6F766D');
  const P = (s, y, d) => [ax + tx * s + nx * d, base + y, az + tz * s + nz * d];
  const face = (q, c, n = [nx, 0, nz]) => { for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) m.v(...v, n, 0, 0, 0, 0, 12, ...c); };
  const rect = (a, b, y, h, d, c) => face([P(a, y, d), P(b, y, d), P(b, y + h, d), P(a, y + h, d)], c);
  // bloque saliente: frente, cara de arriba, de abajo y los dos costados
  const bloque = (a, b, y, h, d0, d, c) => {
    rect(a, b, y, h, d, c);
    face([P(a, y + h, d), P(b, y + h, d), P(b, y + h, d0), P(a, y + h, d0)], c, [0, 1, 0]);
    face([P(a, y, d0), P(b, y, d0), P(b, y, d), P(a, y, d)], sombra, [0, -1, 0]);
    face([P(a, y, d0), P(a, y, d), P(a, y + h, d), P(a, y + h, d0)], c, [-tx, 0, -tz]);
    face([P(b, y, d), P(b, y, d0), P(b, y + h, d0), P(b, y + h, d)], c, [tx, 0, tz]);
  };
  const arco = (s, y, rx, ry, d, c, k = 14) => { const q = [P(s + rx, y, d)]; for (let i = 1; i <= k; i++) { const a = (Math.PI * i) / k; q.push(P(s + rx * Math.cos(a), y + ry * Math.sin(a), d)); } face(q, c); };
  const ovalo = (s, y, rx, ry, d, c) => { const q = []; for (let i = 0; i < 18; i++) { const a = (i * Math.PI) / 9; q.push(P(s + rx * Math.cos(a), y + ry * Math.sin(a), d)); } face(q, c); };
  const columna = (s, y0, y1, r, d) => {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5, b = ((i + 1) * Math.PI) / 5, h = (a + b) / 2, n = [tx * Math.sin(h) + nx * Math.cos(h), 0, tz * Math.sin(h) + nz * Math.cos(h)];
      const V = (g, y, k) => P(s + r * k * Math.sin(g), y, d + r * k * Math.cos(g));
      face([V(a, y0, 1), V(b, y0, 1), V(b, y1, 0.86), V(a, y1, 0.86)], clara, n);
    }
    bloque(s - r - 0.12, s + r + 0.12, y0 - 0.3, 0.3, d - r - 0.1, d + r + 0.1, piedra);
    bloque(s - r - 0.16, s + r + 0.16, y1, 0.65, d - r - 0.1, d + r + 0.14, piedra); // capitel
  };
  // cubierta curva (mansarda abovedada): perfil de elipse rebajada, extruido hacia atrás
  const domo = (s, y, medio, alto, d0, d1) => {
    const k = 14, p = (i) => { const a = Math.PI - (Math.PI * i) / k, c = Math.cos(a), h = Math.sin(a); return [s + medio * Math.sign(c) * Math.abs(c) ** 0.75, y + alto * h ** 0.6]; };
    for (const [d, n] of [[d1, [nx, 0, nz]], [d0, [-nx, 0, -nz]]]) { const q = []; for (let i = 0; i <= k; i++) { const [u, v] = p(i); q.push(P(u, v, d)); } face(d === d1 ? q.reverse() : q, techo, n); }
    for (let i = 0; i < k; i++) {
      const [u, v] = p(i), [w, z] = p(i + 1), l = Math.hypot(w - u, z - v), ex = -(z - v) / l, ey = (w - u) / l;
      face([P(u, v, d1), P(w, z, d1), P(w, z, d0), P(u, v, d0)], techo, [tx * ex, ey, tz * ex]);
      face([P(u, v, d1 + 0.06), P(w, z, d1 + 0.06), P(w, z - 0.28, d1 + 0.06), P(u, v - 0.28, d1 + 0.06)], filete);
    }
  };
  const ojo = (s, y, rx, ry, d) => { ovalo(s, y, rx + 0.4, ry + 0.4, d, clara); ovalo(s, y, rx, ry, d + 0.06, vidrio); };
  const ventana = (s, w, y0, y1, d, enArco) => {
    rect(s - w / 2 - 0.28, s + w / 2 + 0.28, y0 - 0.25, y1 - y0 + 0.25, d, clara);
    if (enArco) arco(s, y1, w / 2 + 0.28, w / 2 + 0.28, d, clara);
    rect(s - w / 2, s + w / 2, y0, y1 - y0, d + 0.06, vidrio);
    if (enArco) arco(s, y1, w / 2, w / 2, d + 0.06, vidrio);
    for (const x of [-w / 6, w / 6]) rect(s + x - 0.04, s + x + 0.04, y0, y1 - y0 + (enArco ? w * 0.4 : 0), d + 0.1, marco);
    rect(s - w / 2, s + w / 2, y0 + (y1 - y0) * 0.66, 0.08, d + 0.1, marco);
  };
  const baranda = (a, b, y, d) => { bloque(a, b, y, 0.18, d - 0.3, d, clara); bloque(a, b, y + 0.85, 0.16, d - 0.3, d, clara); for (let x = a + 0.25; x < b - 0.15; x += 0.42) rect(x, x + 0.17, y + 0.18, 0.67, d - 0.05, clara); };
  const escudo = (s, y, d) => { ovalo(s, y, 0.55, 0.65, d, sombra); ovalo(s, y, 0.3, 0.4, d + 0.05, clara); for (const u of [-1, 1]) ovalo(s + u * 0.75, y - 0.15, 0.35, 0.22, d + 0.03, sombra); };

  const C = 33.9, M = 10.8, dc = 0.68; // cuerpo central adelantado: centro, medio ancho y plano
  // ---------- paramentos: cubren las ventanas genéricas de este frente ----------
  for (const [a, b, d] of [[0, C - M, 0.14], [C - M, C + M, dc], [C + M, L, 0.14]]) {
    rect(a, b, -2, 21, d, piedra);
    const s_ = d > 0.5 ? 0.1 : 0.2; // en el cuerpo central casi a ras: ahí se choca con el muro
    bloque(a, b, -2, 4.3, d, d + s_, basa); // zócalo almohadillado
    for (const y of [0.55, 1.15, 1.75]) rect(a, b, y, 0.06, d + s_ + 0.03, honda);
    bloque(a, b, 2.3, 0.3, d, d + s_ + 0.04, clara);
  }
  for (const u of [-1, 1]) face([P(C + u * M, -2, 0.14), P(C + u * M, -2, dc), P(C + u * M, 19, dc), P(C + u * M, 19, 0.14)], sombra, [u * tx, 0, u * tz]);
  // ---------- alas: tres ventanales en arco entre columnas, y el pabellón con frontón en cada extremo ----------
  for (const [ini, dir] of [[C - M, -1], [C + M, 1]]) {
    const borde = dir < 0 ? 0 : L, largo = Math.abs(borde - ini), pab = 7.6, mod = (largo - pab) / 3, S = (u) => ini + dir * u; // u: desde el cuerpo central hacia afuera
    const R = (u0, u1, f) => f(Math.min(S(u0), S(u1)), Math.max(S(u0), S(u1)));
    for (let k = 0; k < 3; k++) {
      const s = S(mod * (k + 0.5));
      ventana(s, 2.3, 3.3, 6.0, 0.2, false); ventana(s, 2.3, 9.1, 10.9, 0.2, true);
      escudo(s, 7.55, 0.22); rect(s - 1.4, s + 1.4, 6.45, 0.16, 0.24, clara); rect(s - 1.4, s + 1.4, 8.55, 0.16, 0.24, clara);
    }
    for (let k = 0; k <= 3; k++) { const s = S(mod * k + (k ? 0 : 0.6)); bloque(s - 0.62, s + 0.62, 2.6, 1.3, 0.14, 0.9, basa); columna(s, 4.2, 12.1, 0.42, 0.62); }
    // pabellón extremo, algo saliente
    R(largo - pab, largo, (a, b) => { bloque(a, b, 2.6, 10.15, 0.14, 0.45, piedra); });
    const sp = S(largo - pab / 2);
    ventana(sp, 2.2, 3.3, 6.0, 0.5, false); ventana(sp, 2.2, 9.1, 10.9, 0.5, true); escudo(sp, 7.55, 0.52);
    for (const u of [-1, 1]) for (const e of [2.15, 3.25]) { bloque(sp + u * e - 0.45, sp + u * e + 0.45, 2.6, 1.3, 0.45, 1.15, basa); columna(sp + u * e, 4.2, 12.1, 0.36, 0.9); }
    // ático del ala: ventanas chicas y balaustrada
    R(0, largo - pab, (a, b) => { baranda(a, b, 15.3, 0.6); bloque(a, b, 18.5, 0.45, 0.14, 0.5, clara); });
    for (let k = 0; k < 3; k++) { const s = S(mod * (k + 0.5)); rect(s - 1.15, s + 1.15, 16.55, 1.5, 0.2, clara); rect(s - 0.9, s + 0.9, 16.75, 1.1, 0.26, vidrio); }
    for (let k = 1; k <= 3; k++) { const s = S(mod * k); bloque(s - 0.5, s + 0.5, 15.0, 3.5, 0.14, 0.62, piedra); }
    // frontón y remate curvo del pabellón
    R(largo - pab, largo, (a, b) => {
      bloque(a, b, 15.0, 0.35, 0.14, 0.95, clara);
      face([P(a, 15.35, 0.8), P(b, 15.35, 0.8), P((a + b) / 2, 17.35, 0.8)], sombra);
      for (const [p, q] of [[a, (a + b) / 2], [(a + b) / 2, b]]) { const y0 = p === a ? 15.35 : 17.35, y1 = p === a ? 17.35 : 15.35; face([P(p, y0, 1.0), P(q, y1, 1.0), P(q, y1 + 0.38, 1.0), P(p, y0 + 0.38, 1.0)], clara); face([P(p, y0 + 0.38, 1.0), P(q, y1 + 0.38, 1.0), P(q, y1 + 0.38, 0.14), P(p, y0 + 0.38, 0.14)], clara, [0, 1, 0]); }
      bloque(a + 0.4, b - 0.4, 17.4, 1.5, -0.2, 0.3, piedra);
    });
    domo(sp, 18.9, 3.1, 2.7, -5.5, 0.35); ojo(sp, 20.2, 0.55, 0.55, 0.46);
    for (const u of [-3.45, 3.45]) bloque(sp + u - 0.3, sp + u + 0.3, 18.9, 1.0, -0.3, 0.35, clara);
  }
  // ---------- cuerpo central: seis columnas, puertas en arco, ático con paneles y la gran cubierta curva ----------
  rect(C - 7.6, C + 7.6, 2.6, 10.15, dc + 0.04, sombra);
  // escalinata: peldaños bajos, solo dibujo (el choque sigue siendo el muro)
  for (let i = 0; i < 4; i++) bloque(C - 7.6 + i * 0.12, C + 7.6 - i * 0.12, suelo - base - 0.8, 0.96 - i * 0.04, dc, dc + 1.3 + i * 0.34, i % 2 ? basa : clara);
  // puerta principal y las dos laterales en arco
  rect(C - 1.35, C + 1.35, 0, 5.4, dc + 0.16, clara); rect(C - 1.05, C + 1.05, 0, 5.1, dc + 0.2, madera); rect(C - 0.04, C + 0.04, 0, 5.1, dc + 0.23, honda);
  for (const u of [-4.8, 4.8]) { rect(C + u - 1.15, C + u + 1.15, 0, 4.7, dc + 0.16, clara); arco(C + u, 4.7, 1.15, 1.15, dc + 0.16, clara); rect(C + u - 0.88, C + u + 0.88, 0, 4.7, dc + 0.2, madera); arco(C + u, 4.7, 0.88, 0.88, dc + 0.2, madera); }
  for (const [u, w] of [[0, 2.5], [-4.8, 1.9], [4.8, 1.9]]) { ventana(C + u, w, 8.7, 11.3, dc + 0.12, false); escudo(C + u, 7.3, dc + 0.16); }
  for (const e of [2.15, 3.35, 6.6]) for (const u of [-1, 1]) { bloque(C + u * e - 0.66, C + u * e + 0.66, -0.3, 3.0, dc, dc + 1.0, basa); columna(C + u * e, 3.0, 12.1, 0.52, dc + 0.55); }
  for (const u of [-1, 1]) { bloque(C + u * 9.1 - 0.95, C + u * 9.1 + 0.95, 2.6, 10.15, dc, dc + 0.45, piedra); rect(C + u * 9.1 - 0.2, C + u * 9.1 + 0.2, 7.2, 1.1, dc + 0.5, honda); }
  // ---------- entablamento corrido con dentículos ----------
  for (const [a, b, d] of [[0, C - M, 0.14], [C - M, C + M, dc + 0.9], [C + M, L, 0.14]]) {
    bloque(a, b, 12.75, 0.55, d, d + 0.55, clara); rect(a, b, 13.3, 0.75, d + 0.45, piedra); bloque(a, b, 14.05, 0.3, d, d + 0.75, sombra); bloque(a, b, 14.35, 0.55, d, d + 1.0, clara);
    for (let x = a + 0.2; x < b - 0.2; x += 0.6) rect(x, x + 0.25, 13.8, 0.25, d + 0.6, honda);
  }
  // ático central
  bloque(C - M + 0.3, C + M - 0.3, 14.9, 3.9, -0.3, dc + 0.25, piedra);
  for (const [u, w] of [[0, 5.0], [-5.1, 3.6], [5.1, 3.6], [-8.7, 1.8], [8.7, 1.8]]) { rect(C + u - w / 2, C + u + w / 2, 15.6, 2.3, dc + 0.3, sombra); rect(C + u - w / 2 + 0.25, C + u + w / 2 - 0.25, 15.85, 1.8, dc + 0.36, clara); }
  for (const e of [2.9, 7.3, 10.1]) for (const u of [-1, 1]) bloque(C + u * e - 0.28, C + u * e + 0.28, 14.9, 3.9, dc, dc + 0.55, clara);
  bloque(C - M, C + M, 18.8, 0.5, -0.3, dc + 0.8, clara);
  domo(C, 19.3, 7.4, 4.9, -7, dc + 0.2);
  ojo(C, 22.0, 1.15, 0.85, dc + 0.34); for (const u of [-4.3, 4.3]) ojo(C + u, 21.3, 0.62, 0.62, dc + 0.34);
  bloque(C - 2.6, C + 2.6, 24.15, 0.4, -4, dc, filete);
  for (const u of [-9.3, 9.3]) { bloque(C + u - 0.75, C + u + 0.75, 19.3, 0.7, -0.3, dc + 0.4, piedra); ovalo(C + u, 20.7, 0.62, 0.85, dc + 0.3, clara); }
}
