// El tendido como en Santiago, encima de postes.js: manojo negro grueso y desordenado, mufas, cajas, rollos y colas
// colgando, tirantes, transformadores, postes viejos o inclinados, números pintados, más acometidas y barrios soterrados.
// No agrega órdenes de dibujo: todo sale por las mismas instancias de postes y cables. Casi todo es una «cinta» (un cable)
// y el número de hilos negativo dice qué es. ?tendido=0 deja todo como antes. Todo lo de aquí es supuesto.
export const TENDIDO = typeof location === 'undefined' || new URLSearchParams(location.search).get('tendido') !== '0';
export const VIEJO = 16, INCL = 32, INCL_NEG = 64, DOBLE = 128; // marcas nuevas del poste (iB.w)
export const LADEO = 0.032; // m de lado por metro de alto de un poste inclinado
export const SEGMENTOS = TENDIDO ? 4 : 6; // tramos de cada cinta: 4 bastan para la flecha y pagan las cintas nuevas
const MANOJO = -1, MUFA = -2, CAJA = -3, ROLLO_AIRE = -4;

export const azar = (x, z, n) => { let h = (Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663) ^ Math.imul(n, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h >>> 8) / 16777216; };

// Sectores que se ven sin cables: [lat, lon, radio en m]. Círculos puestos a ojo (supuesto).
const SIN_CABLES = [
  [-33.4425, -70.6540, 480], // centro cívico
  [-33.4150, -70.6010, 650], // El Golf
  [-33.3975, -70.5940, 800], // Vitacura: Nueva Costanera y Alonso de Córdova
  [-33.3880, -70.5720, 900], // Vitacura oriente y Santa María de Manquehue
  [-33.3640, -70.5150, 1100], // La Dehesa, lo nuevo
  [-33.2850, -70.6650, 2200], // Chicureo y Piedra Roja
].map(([la, lo, r]) => [(lo + 70.8) * 92700, (-33.05 - la) * 110922, r * r]);
export function sinCables(x, z) {
  for (const [a, b, r2] of SIN_CABLES) if ((x - a) * (x - a) + (z - b) * (z - b) < r2) return true;
  return false;
}

// Cuánto se corre hacia el lado un punto del poste p a la altura h (solo los inclinados).
export function ladeo(p, h) {
  const s = p.marcas & INCL ? (p.marcas & INCL_NEG ? -LADEO : LADEO) * h : 0;
  return [-p.az * s, p.ax * s];
}

// Árbol grande (de más de unos 8 m) a menos de 2,5 m: ahí no se cuelga nada nuevo.
function copaGrande(P, x, z) {
  const m = P && P.real && P.real[3]; if (!m) return false;
  const D = P.types[3].cell, i = Math.floor(x / D), j = Math.floor(z / D);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const l = m.get((i + a) * 65536 + j + b); if (!l) continue;
    for (let k = 0; k < l.length; k += 5) if (l[k + 3] > 1.7 && (l[k] - x) * (l[k] - x) + (l[k + 1] - z) * (l[k + 1] - z) < 6.25) return true;
  }
  return false;
}

// Un vano entre dos postes: el punto a fracción t del cable que va de A a B con flecha f.
const punto = (A, B, f, t, dy = 0) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - f * 4 * t * (1 - t) + dy, A[2] + (B[2] - A[2]) * t];
const pon = (J, P, Q, r, f, n, alto) => J.ps.cables.push(P[0] - J.x0, P[1], P[2] - J.z0, Q[0] - J.x0, Q[1], Q[2] - J.z0, r, f, n, alto);

// El atado de telecomunicaciones de un vano y lo que cuelga de él. carga: 0 liviano, 1 medio, 2 muy cargado.
export function telecom(J, lado, a, b, carga, v, f, cruce) {
  const P = lado.props, d = Math.hypot(a.x - b.x, a.z - b.z), mismo = a.ax * b.ax + a.az * b.az < 0 ? -1 : 1;
  const s = (k) => azar(a.x + b.x, a.z + b.z, k);
  const punta = (p, z, h, m) => { const [lx, lz] = ladeo(p, h); return [p.x + p.ax * z * m + lx, p.y + h, p.z + p.az * z * m + lz]; };
  const A = punta(a, 0.17, 6.0, 1), B = punta(b, 0.17, 6.0 + 0.3 * (s(20) - 0.5), mismo), fm = f * (1.1 + 0.8 * s(21));
  // el manojo grueso y los hilos sueltos, cada uno con su panza
  const r = [0.11, 0.145, 0.175][carga] + 0.035 * v;
  pon(J, A, B, cruce ? r * 0.65 : r, fm, MANOJO, [0.9, 1.2, 1.5][carga]);
  const C = punta(a, -0.17, 5.65, 1), D = punta(b, -0.17, 5.6 + 0.35 * s(22), mismo);
  pon(J, C, D, 0.022, f * (1.7 + v), [2, 4, 6][carga], [0.4, 0.75, 1.1][carga]);
  if (carga > 0 || v > 0.55) { // otro manojo más abajo, con otra catenaria
    const E = punta(a, 0.2, 5.25, 1), F = punta(b, 0.2, 5.15 + 0.3 * s(23), mismo);
    pon(J, E, F, r * 0.6, f * (2.0 + s(24)), MANOJO, 0.6);
  }
  if (cruce || d < 9) return;
  const medio = punto(A, B, fm, 0.5);
  if (copaGrande(P, medio[0], medio[2])) return;
  const p = [0.22, 0.45, 0.72][carga];
  // mufa: un bulto negro alargado colgado del manojo, cerca de un poste
  if (s(25) < p) { const t = s(26) < 0.5 ? 0.07 + 0.16 * s(27) : 0.77 + 0.16 * s(27), largo = (0.45 + 0.4 * s(28)) / d; pon(J, punto(A, B, fm, t, -r - 0.05), punto(A, B, fm, t + largo, -r - 0.05), 0.075, 0, MUFA, 0); }
  // rollo de fibra sobrante
  if (s(29) < p * 0.6) { const t = s(30) < 0.5 ? 0.1 + 0.12 * s(31) : 0.78 + 0.12 * s(31), R = 0.26 + 0.18 * s(32), dt = R / d; pon(J, punto(A, B, fm, t - dt, -R - r * 0.5), punto(A, B, fm, t + dt, -R - r * 0.5), R, 0, ROLLO_AIRE, 0); }
  // amplificador o caja de distribución aérea
  if (s(33) < p * 0.25) { const t = 0.05 + 0.08 * s(34); pon(J, punto(A, B, fm, t, -0.2), punto(A, B, fm, t + 0.42 / d, -0.2), 0.11, 0, CAJA, 0.35); }
  // colas cortadas y cables sueltos que cuelgan más que el resto
  for (let k = 0; k < carga + (s(35) < 0.4 ? 1 : 0); k++) {
    if (s(36 + k) > 0.55) continue;
    const t = 0.04 + 0.9 * s(40 + k), largo = 0.5 + 1.1 * s(44 + k), q = punto(A, B, fm, t);
    pon(J, q, [q[0] + (s(48 + k) - 0.5) * 0.5, q[1] - largo, q[2] + (s(52 + k) - 0.5) * 0.5], 0.012, 0, 1, 0);
  }
  if (carga > 0 && s(56) < 0.3) pon(J, C, punto(C, D, f * 2, 0.35 + 0.3 * s(57)), 0.0155, 0.45 + 0.5 * s(58), 1, 0); // uno que se soltó
}

// ¿Cabe aquí otro poste (o el ancla de un tirante)? Las reglas de siempre y 0,9 m libres hasta la casa.
function cabe(lado, x, z) { return lado._libre(x, z) && !(lado.props && lado.props.buildingNear && lado.props.buildingNear(x, z, 0.9, 30)); }

// Lo que se agrega a un poste recién puesto (no a los faroles de fierro).
export function adorna(J, lado, p, x, z, tx, tz, hw) {
  const E = J.ps, s = (k) => azar(p.x, p.z, k);
  const suelo = (px, pz) => lado.hf.height(px, pz, true);
  // tirante: un cable desde arriba del poste al suelo, a lo largo de la vereda, con su funda amarilla
  if (s(60) < 0.11) {
    const sg = s(61) < 0.5 ? -1 : 1, ex = p.x + tx * sg * 2.4, ez = p.z + tz * sg * 2.4;
    if (cabe(lado, ex, ez) && cabe(lado, (p.x + ex) / 2, (p.z + ez) / 2)) {
      const [lx, lz] = ladeo(p, p.H - 1.6), A = [p.x + lx, p.y + p.H - 1.6, p.z + lz], B = [ex, suelo(ex, ez), ez];
      pon(J, A, B, 0.012, 0, 1, 0); pon(J, punto(A, B, 0, 0.72), B, 0.035, 0, CAJA, 1);
    }
  }
  // caja de empalme o medidor, del lado de la casa (sobre las cajas chicas de la calle)
  if (s(62) < 0.2) { const c = [p.x - p.ax * 0.22, p.y + 4.5 + s(63), p.z - p.az * 0.22]; pon(J, c, [c[0], c[1] + 0.35 + 0.25 * s(64), c[2]], 0.12 + 0.06 * s(65), 0, CAJA, s(66) < 0.5 ? 0.35 : 0.75); }
  // ferretería: ménsula del manojo, hacia la calzada
  if (s(67) < 0.3) pon(J, [p.x, p.y + 6.05, p.z], [p.x + p.ax * 0.3, p.y + 6.05, p.z + p.az * 0.3], 0.03, 0, CAJA, 0.2);
  const otro = (dist, marcas, H) => {
    const sg = s(68) < 0.5 ? -1 : 1;
    for (const k of [sg, -sg]) {
      const ex = p.x + tx * k * dist, ez = p.z + tz * k * dist;
      if (!cabe(lado, ex, ez)) continue;
      const q = { x: ex, z: ez, y: suelo(ex, ez), ax: p.ax, az: p.az, H, brazo: 1.5, marcas, extra: true };
      E.lista.push(q); const c = Math.floor(ex / 32) * 65536 + Math.floor(ez / 32), l = E.mapa.get(c); if (l) l.push(q); else E.mapa.set(c, [q]); J.poles++;
      return q;
    }
    return null;
  };
  // transformador sobre dos postes, en calle ancha
  if (p.marcas & DOBLE) {
    const q = otro(1.7, VIEJO, p.H - 1);
    if (!q) p.marcas &= ~DOBLE;
    else { const y = p.y + 8.1; pon(J, [p.x, y, p.z], [q.x, y, q.z], 0.07, 0, CAJA, 0.3); pon(J, [(p.x + q.x) / 2, y + 0.05, (p.z + q.z) / 2], [(p.x + q.x) / 2, y + 1.15, (p.z + q.z) / 2], 0.42, 0, CAJA, 0.45); }
  } else if (s(69) < 0.035 && !p.campo) otro(0.55, VIEJO, 6.6 + 1.4 * s(70)); // el poste viejo, que nadie sacó
}

// Marcas de un poste nuevo: transformador (a lo más 2 por manzana de 128 m) e inclinación.
export function marcasPoste(J, px, pz, mt, hw) {
  const E = J.ps, k = Math.floor(px / 128) * 65536 + Math.floor(pz / 128), n = (E.trafos || (E.trafos = new Map())).get(k) || 0;
  let m = 0;
  if (mt && n < 2 && azar(px, pz, 2) < 0.22) { E.trafos.set(k, n + 1); m |= 1; if (hw >= 5 && azar(px, pz, 71) < 0.5) m |= DOBLE; }
  if (!(m & DOBLE) && azar(px, pz, 72) < 0.07) m |= INCL | (azar(px, pz, 73) < 0.5 ? INCL_NEG : 0);
  return m;
}

// Las casas a menos de 45 m de un poste, juntadas una sola vez: buildingNear en cada punto era lo más caro del armado.
function casasCerca(P, x, z) {
  const C = P.types[5].cell, n = Math.ceil(40 / C), i = Math.floor(x / C), j = Math.floor(z / C), out = [];
  for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
    const l = P.real[5].get((i + a) * 65536 + j + b); if (!l) continue;
    for (let k = 0; k < l.length; k += 5) {
      const q = -l[k + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, r = 45 + (L + W) / 2;
      if (Math.abs(l[k] - x) > r || Math.abs(l[k + 1] - z) > r) continue;
      const g = l[k + 2] % (2 * Math.PI);
      out.push(l[k], l[k + 1], Math.cos(g), Math.sin(g), L / 2, W / 2, Math.floor(l[k + 4]));
    }
  }
  return out;
}
// ¿Cae (x, z) a menos de m metros de alguna? Devuelve los pisos de la más alta, o 0.
function pisos(H, x, z, m) {
  let n = 0;
  for (let k = 0; k < H.length; k += 7) {
    const ox = x - H[k], oz = z - H[k + 1];
    if (Math.abs(H[k + 2] * ox - H[k + 3] * oz) < H[k + 4] + m && Math.abs(H[k + 3] * ox + H[k + 2] * oz) < H[k + 5] + m && H[k + 6] > n) n = H[k + 6];
  }
  return n;
}

// Más casas con su cable del poste al alero, sin pasar por encima de otra casa, un árbol grande ni bajo un tablero.
export function acometidas(J, lado, p, tx, tz, hw) {
  const P = lado.props; if (!P || !P.real) return;
  let H = null;
  for (let n = 0; n < 3; n++) {
    const sentido = n === 1 ? -1 : 1, desde = sentido > 0 ? 2 * hw + 1.5 : 0.8, hasta = sentido > 0 ? 2 * hw + 13 : 11, corre = azar(p.x, p.z, 80 + n) * 28 - 14;
    if (azar(p.x, p.z, 84 + n) > 0.75) continue;
    H ||= casasCerca(P, p.x, p.z);
    for (let d = desde; d < hasta; d += 1.6) {
      const ex = p.x + p.ax * d * sentido + tx * corre, ez = p.z + p.az * d * sentido + tz * corre;
      if (!pisos(H, ex, ez, 0.6)) continue;
      const A = [p.x, p.y + 6.6 + 0.7 * azar(ex, ez, 88), p.z], B = [ex, lado.hf.height(ex, ez, true) + 2.9, ez], f = 0.1 + 0.45 * azar(ex, ez, 89);
      if (libreVano(lado, H, A, B, f)) pon(J, A, B, 0.016, f, 1, 0);
      break;
    }
  }
}
function libreVano(lado, H, A, B, f) {
  const M = punto(A, B, f, 0.5);
  if (lado.tapa && lado.tapa(M[0], M[2], 8)) return false;
  for (let t = 0.1; t < 0.71; t += 0.05) {
    const q = punto(A, B, f, t), n = pisos(H, q[0], q[2], 0.05);
    if (n && q[1] - lado.hf.height(q[0], q[2], true) < 2.7 * n + 0.8) return false;
  }
  return !copaGrande(lado.props, M[0], M[2]);
}

// ---------- sombreadores ----------
export const CABLE_VERT = (COMMON_VERT) => /* glsl */ `
${COMMON_VERT}
uniform float uAlto;
attribute vec3 iP, iQ; attribute vec4 iR;
varying vec3 vRel; varying float vA, vS, vT, vY, vPx, vW, vL; varying vec4 vR;
void main() {
  float t = position.x; vS = position.y; vT = t; vec3 e = iQ - iP, q = iP + e * t; vL = length(e); q.y -= iR.y * 4.0 * t * (1.0 - t); e.y -= iR.y * 4.0 * (1.0 - 2.0 * t);
  vec3 wp = (modelMatrix * vec4(q, 1.0)).xyz; vRel = wp - cameraPosition;
  float d = length(vRel), px = d / (projectionMatrix[1][1] * uAlto), n = iR.z, w;
  vA = clamp(1.6 * iR.x / px, 0.55, 1.0);
  if (n > 1.5) w = 0.5 * iR.w + max(iR.x * 1.3, px) + px;
  else if (n > 0.0) w = max(iR.x, 1.3 * px);
  else if (n > -1.5) w = 0.5 * iR.w + 2.0 * iR.x + 2.0 * px; // manojo
  else w = d > 170.0 ? 0.0 : iR.x + px;                      // lo que cuelga no se dibuja de lejos
  vec3 lado = normalize(cross(e, vRel) + vec3(0.0, 1e-5, 0.0)); if (lado.y < 0.0 && (n > 1.5 || n < 0.0)) lado = -lado;
  vY = position.y * w; vPx = px; vW = w; vR = vec4(iR.x, fract(dot(iP + iQ, vec3(0.1731, 0.3179, 0.2417))), n, iR.w);
  wp += lado * vY;
  gl_Position = logDepth(projectionMatrix * viewMatrix * vec4(wp, 1.0));
}`;
export const CABLE_FRAG = (ATMOS_GLSL) => /* glsl */ `
${ATMOS_GLSL}
varying vec3 vRel; varying float vA, vS, vT, vY, vPx, vW, vL; varying vec4 vR;
float raya(float dist, float ancho) { return clamp((ancho - dist) / vPx + 0.5, 0.0, 1.0); }
void main() {
  float d = length(vRel), a = vA * (1.0 - smoothstep(180.0, 420.0, d)), n = vR.z, c = 0.0, panza = 4.0 * vT * (1.0 - vT);
  vec3 tinte = vec3(0.035);
  if (n > 1.5) {
    float w = max(vR.x, 0.95 * vPx);
    for (int k = 0; k < 8; k++) {
      if (float(k) >= n) break;
      float h = fract(vR.y * 43.7 + float(k) * 0.618), g = fract(vR.y * 17.3 + float(k) * 0.414);
      float y = ((float(k) + 0.5 + (h - 0.5) * 0.9) / n - 0.5) * vR.w + (g - 0.5) * 0.45 * vR.w * panza + 0.035 * sin(6.283 * (vT * (1.0 + 2.0 * h) + g)) * panza;
      c = max(c, raya(abs(vY - y), w * (0.75 + 0.5 * g)));
    }
  } else if (n > 0.0) c = 1.0 - smoothstep(0.55, 1.0, abs(vS));
  else if (n > -1.5) {
    // manojo: un centro grueso de ancho desparejo y cuatro cables que se le separan y cuelgan cada uno a su modo
    float s = vR.y * 61.0, m = vT * vL;
    float grueso = vR.x * 0.68 * (0.9 + 0.22 * sin(m * 1.9 + s) + 0.18 * sin(m * 5.3 + s * 2.0));
    c = raya(abs(vY), max(grueso * 0.5, 0.9 * vPx));
    for (int k = 0; k < 3; k++) { // tres cables gordos trenzados a la mala: entre ellos se cuela el cielo
      float g = fract(vR.y * 71.3 + float(k) * 0.618);
      c = max(c, raya(abs(vY - grueso * 0.75 * sin(m * (0.55 + 0.9 * g) + g * 6.3 + float(k) * 2.1)), max(grueso * 0.3, 0.5 * vPx)));
    }
    // de cerca se ven los huecos entre cable y cable (sin esto, mirado a lo largo, parecía una bandera negra)
    for (int k = 0; k < 2; k++) {
      float g = fract(vR.y * 37.7 + float(k) * 0.618), y = grueso * ((float(k) - 0.5) * 0.7 + 0.45 * sin(m * (1.1 + 1.3 * g) + g * 6.3));
      c *= 1.0 - 0.9 * raya(abs(vY - y), grueso * 0.11) * smoothstep(2.0, 4.0, grueso / vPx);
    }
    for (int k = 0; k < 6; k++) {
      float h = fract(vR.y * 29.1 + float(k) * 0.618), g = fract(vR.y * 53.9 + float(k) * 0.381);
      float y = (h - 0.5) * 2.4 * vR.x + panza * (h - 0.68) * vR.w * 0.68 + 0.04 * sin(m * (0.7 + g) + g * 6.3);
      c = max(c, raya(abs(vY - y), max(0.013 + 0.011 * g, 0.55 * vPx)));
    }
  } else if (n > -2.5) { // mufa: cápsula de puntas redondas, con dos zunchos
    float u = min(vT, 1.0 - vT) * vL, r = vR.x * sqrt(clamp(u / vR.x, 0.0, 1.0));
    c = raya(abs(vY), r); a = 1.0 - smoothstep(120.0, 170.0, d);
    tinte = vec3(0.05 + 0.12 * step(abs(abs(vT - 0.5) - 0.3), 0.035) + 0.05 * clamp(vY / vR.x, 0.0, 1.0));
  } else if (n > -3.5) { // caja o tambor; alto del haz: su claridad (1 = funda amarilla)
    c = raya(abs(vY), vR.x); a = 1.0 - smoothstep(120.0, 170.0, d);
    tinte = vR.w > 0.9 ? vec3(1.6, 1.1, 0.06) : vec3(vR.w) * (0.75 + 0.35 * clamp(vY / vR.x, -1.0, 1.0));
  } else { // rollo: tres vueltas de cable
    vec2 q = vec2((vT - 0.5) * 2.0 * vR.x, vY);
    for (int k = 0; k < 3; k++) {
      float h = fract(vR.y * 31.7 + float(k) * 0.618);
      c = max(c, raya(abs(length(q - vec2(h - 0.5, 0.5 - h) * 0.12) - vR.x * (0.8 + 0.14 * h)), max(0.014, 0.55 * vPx)));
    }
    a = 1.0 - smoothstep(120.0, 170.0, d);
  }
  a *= c;
  if (a < 0.02) discard;
  gl_FragColor = vec4(applyFog(tinte * uAmbient, cameraPosition.y, vRel, d), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
