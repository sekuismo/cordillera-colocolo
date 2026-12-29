// Muros y cierros con la identidad de Santiago: pintura, rayados, murales y púas. Todo es dibujo (props.js, TYPE 8): no cambia
// ningún paño ni su semilla. Proporciones contadas a ojo en 144 fotos de calle: el muro de frente de casa casi no se raya, el
// muro largo sin casa sí (cerca de la mitad). Cuál muro lleva qué es sorteo. Las letras y trazos son inventados: no dicen nada.
import * as THREE from 'three';

const FIJO = 32 * Math.PI, VUELTAS = 128 * Math.PI; // VUELTAS: se suma al giro que va a la GPU; no lo gira

// ---------- qué es cada paño ----------
// c: paños de una celda (x, y, z, giro, largo, semilla); casas: props.real[5] (x, z, giro, medidas, semilla por celda de C m);
// vistos: semillas de los paños que se vieron en foto (las anota props.js al ponerlos).
// Devuelve lo que se suma al giro de cada uno: 0 muro largo, 1 frente de casa, 2 visto en foto (queda como está).
export function marcaMuros(c, casas, ix, iz, C, vistos) {
  const cerca = [], x0 = ix * C - 14, x1 = (ix + 1) * C + 14, z0 = iz * C - 14, z1 = (iz + 1) * C + 14, m = Math.ceil(30 / C);
  for (let i = ix - m; i <= ix + m; i++) for (let j = iz - m; j <= iz + m; j++) {
    const l = casas && casas.get(i * 65536 + j); if (!l) continue;
    for (let k = 0; k < l.length; k += 5) {
      const q = -l[k + 3]; if (q <= 0) continue;
      const L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, x = l[k], z = l[k + 1];
      if (x < x0 - 10 || x > x1 + 10 || z < z0 - 10 || z > z1 + 10) continue;
      if (L * W < 400) cerca.push(x, z, Math.cos(l[k + 2]), Math.sin(l[k + 2]), L / 2, W / 2);
    }
  }
  const out = new Float32Array(c.length / 6);
  for (let n = 0; n < out.length; n++) {
    const x = c[n * 6], z = c[n * 6 + 2], fijo = c[n * 6 + 3] > FIJO / 2; let clase = 0, mejor = 8;
    for (let k = 0; k < cerca.length; k += 6) {
      const ox = x - cerca[k], oz = z - cerca[k + 1], co = cerca[k + 2], si = cerca[k + 3];
      const d = Math.hypot(Math.max(Math.abs(co * ox - si * oz) - cerca[k + 4], 0), Math.max(Math.abs(si * ox + co * oz) - cerca[k + 5], 0));
      if (d < mejor) { mejor = d; clase = fijo ? 0 : 1; } // la línea de OSM (fija) es muro largo aunque haya casa
    }
    if (vistos && vistos.has(Math.fround(c[n * 6 + 5]))) clase = 2;
    out[n] = clase * VUELTAS;
  }
  return out;
}

// ---------- la pintura, dibujada una vez ----------
// Lienzo de 1024 x 512: cuatro franjas de 16 m de largo por 2,2 m de alto (se repiten): dos de firmas, una de letras gordas y un mural.
const W = 1024, H = 128;
export function rayas() {
  if (typeof document === 'undefined') return { value: null };
  const lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = H * 4;
  const g = lienzo.getContext('2d'); let s = 1234567;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), entre = (a, b) => a + (b - a) * r(), uno = (l) => l[Math.floor(r() * l.length)];
  g.lineCap = g.lineJoin = 'round';
  const trazo = (p, ancho, color) => {
    g.strokeStyle = color; g.lineWidth = ancho; g.beginPath(); g.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(p[p.length - 1][0], p[p.length - 1][1]); g.stroke();
  };
  // Firma de una línea: un garabato que avanza, con palos altos y bucles, y a veces una raya por debajo.
  const firma = (x, y, largo, alto, color, ancho) => {
    const p = [], n = 9 + Math.floor(r() * 9);
    for (let i = 0; i <= n; i++) p.push([x + (largo * i) / n + entre(-7, 7), y - (i % 2 ? alto * entre(0.55, 1) : alto * entre(0, 0.3))]);
    trazo(p, ancho, color);
    for (let i = 0; i < 2; i++) { const a = x + entre(0, largo); trazo([[a, y - alto * entre(0.8, 1.25)], [a + entre(-8, 8), y - alto * 0.5], [a + entre(-10, 14), y + entre(-4, 6)]], ancho, color); }
    if (r() < 0.45) trazo([[x - 4, y + 5], [x + largo * 0.6, y + entre(3, 10)], [x + largo + 10, y - entre(0, 9)]], ancho, color);
  };
  const tinta = () => { const u = r(); return u < 0.62 ? '#17161a' : u < 0.74 ? '#e8e6e0' : u < 0.84 ? '#8e1c1c' : u < 0.93 ? '#1d3f8c' : '#a9adb2'; };
  for (let fila = 0; fila < 2; fila++) for (let c = 0; c < 4; c++) { // celdas de 4 m: ninguna firma cruza a la otra
    const x0 = c * 256, pie = fila * H + H, n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const largo = entre(55, 125), alto = entre(22, 46), x = x0 + 14 + ((228 - largo) * (i + r() * 0.5)) / n, y = pie - entre(14, 66);
      firma(x, y, largo, alto, tinta(), entre(3.2, 5));
    }
  }
  // Letras gordas: esqueletos inventados, engrosados, con borde y brillo.
  const LETRAS = [['#c9ccd1', '#17161a'], ['#e9e6dc', '#17161a'], ['#e3b414', '#17161a'], ['#c92d5a', '#1a1030'], ['#2479c4', '#e9e6dc'], ['#3f9a4a', '#122414'], ['#c9ccd1', '#8e1c1c']];
  for (let c = 0; c < 4; c++) {
    const x0 = c * 256, y0 = 2 * H, [relleno, borde] = uno(LETRAS), n = 3 + Math.floor(r() * 2), paso = 196 / n, alto = entre(62, 92), pie = y0 + H - entre(10, 22);
    // Cada letra: un camino por 6 de los 9 puntos de una grilla de 3 x 3, con trazos rectos; no forma ninguna palabra.
    const letras = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + 34 + i * paso, inclina = entre(0, 0.25), libres = [0, 1, 2, 3, 4, 5, 6, 7, 8], p = [];
      let q = uno([0, 3, 6]);
      for (let k = 0; k < 6; k++) {
        libres.splice(libres.indexOf(q), 1);
        const fx = q % 3, fy = Math.floor(q / 3), y = pie - (alto * fy) / 2 + entre(-5, 5);
        p.push([x + fx * paso * 0.46 + (pie - y) * inclina + entre(-4, 4), y]);
        const junto = libres.filter((j) => Math.abs((j % 3) - fx) < 2 && Math.abs(Math.floor(j / 3) - fy) < 2); q = uno(junto.length ? junto : libres);
      }
      letras.push(p);
    }
    const recto = (p, ancho, color) => { g.strokeStyle = color; g.lineWidth = ancho; g.lineCap = 'square'; g.lineJoin = 'miter'; g.miterLimit = 2; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.lineCap = g.lineJoin = 'round'; };
    for (const p of letras) { recto(p, 19, borde); recto(p, 12, relleno); recto(p.slice(0, 3).map(([x, y]) => [x - 2, y - 3]), 2.5, '#f4f2ee'); }
    for (let i = 0; i < 2; i++) firma(x0 + entre(10, 170), y0 + H - entre(6, 30), entre(40, 75), entre(14, 24), tinta(), 3);
  }
  // Mural: fondo de color, manchas grandes, ondas y hojas. Se repite cada 16 m.
  const y0 = 3 * H, envuelto = (f) => { for (const d of [-W, 0, W]) { g.save(); g.translate(d, 0); f(); g.restore(); } };
  g.save(); g.beginPath(); g.rect(0, y0 + 7, W, H - 9); g.clip();
  const fondos = ['#1c5c8e', '#1f7a72', '#6d2f6b', '#b4532a', '#27408b', '#2f6b3a'];
  for (let i = 0; i < 6; i++) { g.fillStyle = fondos[i]; g.fillRect((i * W) / 6, y0, W / 6 + 1, H); }
  const COLOR = ['#e8b21e', '#d9462b', '#ece7da', '#38a3a5', '#e07a9a', '#7ab648', '#24202c', '#f08a24'];
  for (let i = 0; i < 46; i++) {
    const x = entre(0, W), y = y0 + entre(10, H), a = entre(18, 62), b = entre(10, 38), giro = entre(0, 3.14), color = uno(COLOR);
    envuelto(() => { g.fillStyle = color; g.beginPath(); g.moveTo(x - a * Math.cos(giro), y - a * Math.sin(giro)); g.quadraticCurveTo(x + b * Math.sin(giro) * 2, y - b * Math.cos(giro) * 2, x + a * Math.cos(giro), y + a * Math.sin(giro)); g.quadraticCurveTo(x - b * Math.sin(giro), y + b * Math.cos(giro), x - a * Math.cos(giro), y - a * Math.sin(giro)); g.fill(); });
  }
  for (let i = 0; i < 9; i++) {
    const x = entre(0, W), y = y0 + entre(20, H - 10), color = uno(COLOR), rad = entre(9, 26);
    envuelto(() => { g.fillStyle = color; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); g.fillStyle = '#1b1822'; g.beginPath(); g.arc(x + rad * 0.2, y, rad * 0.34, 0, 7); g.fill(); });
  }
  for (let i = 0; i < 14; i++) { const x = entre(0, W), y = y0 + entre(16, H - 8), color = uno(COLOR), p = []; for (let k = 0; k < 6; k++) p.push([x + k * 24, y + (k % 2 ? -1 : 1) * entre(6, 20)]); envuelto(() => trazo(p, entre(3, 7), color)); }
  g.restore();
  const t = new THREE.CanvasTexture(lienzo);
  t.premultiplyAlpha = true; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return { value: t };
}

// ---------- sombreador ----------
export const MUROS_VARY = /* glsl */ `
#if TYPE == 8
flat varying float vClase; // 0: muro largo; 1: frente de casa; 2: visto en foto
varying float vCorre;      // metros a lo largo del muro, seguidos de un paño al otro
#endif`;

export const MUROS_VERT = /* glsl */ `
  #if TYPE == 8
    vClase = floor((iPR.w + 201.0619) / 402.1239);
    vCorre = dot(uAnchor + wp.xz, vec2(vN.z, -vN.x));
  #endif`;

export const MUROS_FRAG = /* glsl */ `
#if TYPE == 8
uniform sampler2D uRayas;
float azarM(float a, float b) { vec3 p = fract(vec3(a, b, a) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
// Color de un muro que no se vio en foto: blanco o crema 24 de cada 100, pintado 26, oscuro 6, ladrillo 7, el resto gris como antes.
vec3 pintura(float v, float tono) {
  float u = fract(v * 91.7 + 0.13);
  if (u < 0.16) return vec3(0.55, 0.545, 0.51);
  if (u < 0.24) return vec3(0.56, 0.47, 0.29);
  if (u < 0.31) return vec3(0.23, 0.042, 0.028);
  if (u < 0.34) return vec3(0.30, 0.10, 0.05);
  if (u < 0.41) return vec3(0.40, 0.27, 0.085);
  if (u < 0.44) return vec3(0.060, 0.19, 0.095);
  if (u < 0.48) return vec3(0.040, 0.105, 0.25);
  if (u < 0.50) return vec3(0.44, 0.19, 0.15);
  if (u < 0.56) return vec3(0.042, 0.043, 0.048);
  if (u < 0.63) return vec3(0.20, 0.072, 0.042);
  return tono < 0.4 ? vec3(0.33, 0.325, 0.305) : tono < 0.75 ? vec3(0.255, 0.252, 0.245) : vec3(0.36, 0.31, 0.225);
}
// Rayados sobre col. u: metros a lo largo; hg: alto; casa: frente de casa; soloFirmas: portón o zócalo; pu, pv: metros por píxel.
vec3 rayado(vec3 col, vec3 muro, float u, float hg, float v, float casa, bool soloFirmas, float pu, float pv) {
  float semilla = floor(v * 4096.0), tramo = floor(u / 32.0), g = azarM(tramo, semilla);
  if (g >= (casa > 0.5 ? 0.08 : 0.50)) { // sin rayar: a veces, un parche de pintura de otro tono donde taparon uno
    float c = floor(u / 3.2), h = azarM(c, semilla + 7.0);
    if (casa < 0.5 && h < 0.04 && abs(fract(u / 3.2) - 0.5) < 0.18 + h * 6.0 && hg > 0.25 && hg < 0.9 + h * 20.0) col = col * 0.55 + muro * 0.25 + 0.09;
    return col;
  }
  float e = azarM(tramo + 71.0, semilla + 3.0), estilo = casa > 0.5 || soloFirmas ? 0.0 : e;
  if (estilo < 0.80 && azarM(floor(u / 8.0), semilla + 11.0) > 0.75) return col;
  float fila = estilo < 0.45 ? step(0.5, fract(e * 17.0 + floor(u / 16.0) * 0.5)) : estilo < 0.80 ? 2.0 : 3.0;
  float alto = hg / 2.2; if (alto > 0.995) return col;
  vec4 s = textureGrad(uRayas, vec2(u / 16.0 + floor(fract(v * 37.0) * 4.0) * 0.25, (3.0 - fila + clamp(alto, 0.008, 0.992)) * 0.25), vec2(pu / 16.0, 0.0), vec2(0.0, pv / 8.8));
  float f = 0.82 + 0.16 * azarM(semilla, 29.0); // la pintura, algo gastada
  return col * (1.0 - s.a * f) + s.rgb * f;
}
// Alambre sobre el muro: concertina (rollo) o hilos con sus fierros. y: metros sobre el canto del muro.
bool puas(float al, float y, float v, float pu, float pv, float lejos) {
  if (y < 0.0 || y > 0.25) return false;
  float w = max(0.006, pu * 0.5), wy = max(0.006, pv * 0.55);
  if (fract(v * 19.7) < 0.65) {
    if (lejos > 45.0) return abs(y - 0.10) < wy;
    float c = (fract(al / 0.13) - 0.5) * 0.13;
    return abs(length(vec2(c, y - 0.11)) - 0.10) < w || abs(length(vec2(c + 0.13, y - 0.11)) - 0.10) < w || abs(length(vec2(c - 0.13, y - 0.11)) - 0.10) < w;
  }
  return abs(y - 0.08) < wy || abs(y - 0.19) < wy || (abs(fract(al / 1.3) - 0.5) * 1.3 < w * 2.0 && y < 0.22);
}
#endif`;
