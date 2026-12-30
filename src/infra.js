// Obras humanas a escala real, tal como están mapeadas en OSM: puentes (con tablero transitable), torres y cables de
// alta tensión, tuberías a la vista de las centrales y andariveles. El pipeline solo entrega los trazados
// (data/infra.json); la geometría se arma aquí, por celdas de 4 km y solo cerca de la cámara, porque depende de la
// altura exacta del terreno. Lo fino y lejano (cables, celosías) va además como líneas de 1 px que no parpadean.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { MURO_RIO, BANQUETA, ALTO_BANQUETA, RETIRO } from './carve.js';
import { Elevados } from './puentes.js';

const CHUNK = 4096, BUILD = 5500, DROP = 8000, HASH = 128, MURO = 256;
const PASO_MS = 3; // ms por cuadro para armar puentes, torres y tubos
const ENTERO = [[0, 1]];
const PUENTES = typeof location === 'undefined' || new URLSearchParams(location.search).get('puentes') !== '0'; // pasos sobre nivel (puentes.js)
// Colores en espacio lineal (0–255): el asfalto es el mismo de los caminos pintados sobre el terreno.
const CONCRETE = [74, 72, 67], ASPHALT = [17, 17, 19], STEEL = [52, 54, 56], WOOD = [46, 31, 18], RAIL = [26, 28, 29], PIPE = [40, 50, 43], MAST = [20, 28, 25];
// Muros del Mapocho según fotos libres de 2016 y 2017 (Commons): mampostería parda, banqueta de hormigón con canto claro, coronación
// y baranda oscura; hiedra solo en el tramo del puente Patronato, que es donde se ve. LINING: revestimiento de los canales.
const STONE = [44, 38, 30], CANTO = [92, 88, 78], REPISA = [58, 55, 48], REJA = [7, 8, 9], HIEDRA = [9, 15, 5], LINING = [60, 58, 53];
const CON_HIEDRA = { x: 14334, z: 42561, r: 200 };

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
attribute vec4 aInfo; // dos coordenadas en metros (según el tipo), tipo de superficie, semiancho de la calzada
varying vec3 vRel, vN, vCol;
varying vec4 vInfo;
varying vec2 vXZ;
#ifdef HONDO
varying float vW;
#endif
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vCol = color; vInfo = aInfo; vXZ = wp.xz;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = logDepth(p);
#ifdef HONDO
  // La profundidad va por píxel (abajo): por vértice, un triángulo que pasa por detrás de la cámara se recortaba y desde
  // arriba de un paso sobre nivel se veía a través del tablero.
  vW = p.w; gl_Position.z = 0.0;
#endif
#ifdef MURO
  // De lejos la malla del terreno es más gruesa y asomaba en dientes por el muro: se le da hasta 1,5 m de ventaja.
  gl_Position.z = (log2(max(1e-6, 1.0 + p.w - min(1.5, 0.005 * p.w))) * uLogF - 1.0) * p.w;
#endif
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow, uNoise;
varying vec3 vRel, vN, vCol;
varying vec4 vInfo;
varying vec2 vXZ;
#ifdef HONDO
uniform float uLogF;
varying float vW;
#endif
void main() {
#ifdef HONDO
  gl_FragDepth = log2(max(1e-6, 1.0 + vW)) * uLogF * 0.5;
#endif
  // La sombra del relieve se lee por píxel: estas mallas tienen muchos vértices y casi ningún píxel.
  float vShade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  float dist = length(vRel), kind = vInfo.z;
  vec3 col = vCol;
  if (kind > 0.5 && kind < 1.5) {
    // Calzada: líneas de borde blancas y eje amarillo continuo (en la cordillera casi no hay dónde adelantar).
    float fw = fwidth(vInfo.x), fade = 1.0 - smoothstep(0.2, 0.55, fw);
    float edge = 1.0 - smoothstep(0.07, 0.07 + fw, abs(abs(vInfo.x) - (vInfo.w - 0.45)));
    float axis = (1.0 - smoothstep(0.1, 0.1 + fw, abs(vInfo.x))) * step(3.4, vInfo.w) * step(vInfo.w, 5.0);
    col = mix(col, vec3(0.50, 0.50, 0.47), edge * fade * 0.8);
    col = mix(col, vec3(0.62, 0.44, 0.05), axis * fade * 0.9);
  } else if (kind > 1.5 && kind < 2.5) {
    // Baranda: pasamanos, zócalo, larguero y parantes; el resto es aire. De lejos se deja opaca para que no centellee.
    float bars = step(fract(vInfo.x / 1.6), 0.07) + step(0.9, vInfo.y) + step(vInfo.y, 0.1) + step(abs(vInfo.y - 0.5), 0.05);
    if (bars < 0.5 && fwidth(vInfo.y) < 0.35) discard;
  } else if (kind > 3.5 && kind < 4.5) {
    // Baranda vial del Cajón del Maipo: tres barras blancas sobre postes rojo-anaranjado, cada 2 m.
    float post = step(fract(vInfo.x / 2.0), 0.06), bar = step(abs(vInfo.y - 0.94), 0.05) + step(abs(vInfo.y - 0.62), 0.045) + step(abs(vInfo.y - 0.3), 0.045);
    if (post + bar < 0.5 && fwidth(vInfo.y) < 0.35) discard;
    col = post > 0.5 ? vec3(0.42, 0.10, 0.045) : vec3(0.60, 0.60, 0.58);
  } else if (kind > 7.5 && kind < 8.5) {
    // Baranda de pasarela: barrotes cada 14 cm, pasamanos y zócalo.
    float bars = step(fract(vInfo.x / 0.14), 0.22) + step(0.9, vInfo.y) + step(vInfo.y, 0.08);
    if (bars < 0.5 && fwidth(vInfo.x) < 0.07) discard;
  } else if (kind > 8.5) {
    // Escalera: huellas con el canto oscuro cada 17 cm de subida (y = cota).
    float paso = fract(vInfo.y / 0.17), cerca = 1.0 - smoothstep(0.2, 0.6, fwidth(vInfo.y / 0.17));
    col *= mix(0.85, paso < 0.3 ? 0.4 : 1.15, cerca);
  } else if (kind > 6.5) {
    // Hiedra que cuelga del muro (y = metros desde el borde, negativo hacia abajo): largo irregular y manchas de hoja.
    vec4 n = texture2D(uNoise, vInfo.xy / vec2(83.0, 29.0)), h = texture2D(uNoise, vInfo.xy / 3.1); // matas anchas y hojas de ~30 cm; de costado la hoja se funde, para que no quede en flecos
    float hoja = 1.0 - smoothstep(0.04, 0.25, fwidth(vInfo.x));
    if (-vInfo.y > 2.9 + 1.5 * n.w + 0.4 * h.w * hoja) discard;
    col *= clamp(0.85 + 0.75 * h.w * hoja + 0.35 * n.w, 0.25, 1.7) * (1.0 + 0.09 * vInfo.y);
  } else if (kind > 5.5) {
    // Mampostería: piedras irregulares en hiladas de unos 45 cm, con mortero más claro; de lejos queda el tono medio.
    float fila = floor(vInfo.y / 0.45), r0 = fract(sin(fila * 57.3) * 4375.5), u = vInfo.x / (0.5 + 0.25 * r0) + r0 * 7.0, a = fract(sin(dot(vec2(floor(u), fila), vec2(12.99, 78.23))) * 43758.55);
    vec2 q = abs(fract(vec2(u, vInfo.y / 0.45)) - 0.5); float cerca = 1.0 - smoothstep(0.1, 0.45, fwidth(u)), junta = smoothstep(0.4, 0.47, max(q.x, q.y));
    col *= mix(1.0, (0.65 + 0.7 * a) * (1.0 - junta) + 1.5 * junta, cerca);
    col *= 0.8 + 0.25 * fract(sin(floor(vInfo.x / 5.0) * 33.1) * 437.5); // manchas de agua
  } else if (kind > 4.5) {
    // Cercha: cordones arriba y abajo, montantes cada 2,4 m y una diagonal por paño, alternada.
    float fx = fract(vInfo.x / 2.4), h = vInfo.y / max(vInfo.w, 0.5);
    float chord = step(h, 0.1) + step(0.9, h), vert = step(fx, 0.05) + step(0.95, fx);
    float diag = step(abs((mod(floor(vInfo.x / 2.4), 2.0) < 0.5 ? fx : 1.0 - fx) - h), 0.06);
    if (chord + vert + diag < 0.5 && fwidth(vInfo.y) < 0.6) discard;
  }
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 c = col * (uSunColor * ndl * vShade + uAmbient * (0.6 + 0.4 * N.y));
  c += col * (dot(uSunColor, vec3(0.333)) * 0.13 + dot(uAmbient, vec3(0.333)) * 0.3) * max(-N.y, 0.0); // bajo un tablero llega la luz que rebota en la calle
  if (kind > 2.5 && kind < 5.5) c += uSunColor * pow(max(dot(reflect(vRel / dist, N), uSunDir), 0.0), 22.0) * 0.22 * vShade; // acero pintado
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const LINE_VERT = /* glsl */ `
${COMMON_VERT}
attribute float aFade; // distancia (m) a la que la línea termina de desvanecerse
varying vec3 vRel;
varying float vFade;
void main() {
  vRel = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; vFade = aFade;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const LINE_FRAG = /* glsl */ `
${ATMOS_GLSL}
varying vec3 vRel;
varying float vFade;
void main() {
  float dist = length(vRel), a = 1.0 - smoothstep(0.45, 1.0, dist / vFade);
  if (a < 0.02) discard;
  vec3 c = applyFog(vec3(0.085, 0.09, 0.095) * (uSunColor * 0.5 + uAmbient), cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, a * 0.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Acumula triángulos (relativos al ancla de la celda) y segmentos de línea.
export class Mesher {
  constructor(ax, az) { this.ax = ax; this.az = az; this.pos = []; this.nrm = []; this.col = []; this.info = []; this.lp = []; this.lf = []; }
  // a→b→c→d en orden; (u, v) van a: (u0, v0), b: (u1, v0), c: (u1, v1), d: (u0, v1)
  quad(a, b, c, d, color, kind = 0, u0 = 0, u1 = 0, v0 = 0, v1 = 0, hw = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const P = [a, b, c, a, c, d], U = [u0, u1, u1, u0, u1, u0], V = [v0, v0, v1, v0, v1, v1];
    for (let i = 0; i < 6; i++) { this.pos.push(P[i][0] - this.ax, P[i][1], P[i][2] - this.az); this.nrm.push(nx, ny, nz); this.col.push(color[0], color[1], color[2]); this.info.push(U[i], V[i], kind, hw); }
  }
  // Caja orientada: (tx, tz) es su eje largo en planta.
  box(cx, y0, cz, tx, tz, halfAlong, halfAcross, h, color, kind = 0) {
    const nx = -tz, nz = tx, c = (sa, sn, y) => [cx + tx * halfAlong * sa + nx * halfAcross * sn, y, cz + tz * halfAlong * sa + nz * halfAcross * sn], y1 = y0 + h;
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [a0, n0] = ring[i], [a1, n1] = ring[(i + 1) % 4]; this.quad(c(a0, n0, y0), c(a1, n1, y0), c(a1, n1, y1), c(a0, n0, y1), color, kind); }
    this.quad(c(-1, -1, y1), c(1, -1, y1), c(1, 1, y1), c(-1, 1, y1), color, kind);
  }
  // Cinta plana de ancho w entre dos puntos, mirando hacia `f` (para perfiles de celosía: una cara basta).
  ribbon(p, q, w, f, color, kind = 0) {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
    let sx = dy * f[2] - dz * f[1], sy = dz * f[0] - dx * f[2], sz = dx * f[1] - dy * f[0]; const l = (Math.hypot(sx, sy, sz) || 1) / (w / 2); sx /= l; sy /= l; sz /= l;
    this.quad([p[0] - sx, p[1] - sy, p[2] - sz], [p[0] + sx, p[1] + sy, p[2] + sz], [q[0] + sx, q[1] + sy, q[2] + sz], [q[0] - sx, q[1] - sy, q[2] - sz], color, kind);
  }
  // Tubo de 8 caras con normales suaves a lo largo de una polilínea 3D.
  tube(pts, r, color, kind) {
    const N = 8; let prev = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let sx = -tz, sz = tx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl; // lateral horizontal
      const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty;                       // "arriba" perpendicular al eje (lateral × tangente)
      const ring = [];
      for (let k = 0; k < N; k++) { const an = (k / N) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), n = [sx * c + ux * s, uy * s, sz * c + uz * s]; ring.push({ n, p: [pts[i][0] + n[0] * r, pts[i][1] + n[1] * r, pts[i][2] + n[2] * r] }); }
      if (prev) for (let k = 0; k < N; k++) {
        const j = (k + 1) % N;
        for (const v of [prev[k], ring[k], ring[j], prev[k], ring[j], prev[j]]) { this.pos.push(v.p[0] - this.ax, v.p[1], v.p[2] - this.az); this.nrm.push(v.n[0], v.n[1], v.n[2]); this.col.push(color[0], color[1], color[2]); this.info.push(0, 0, kind, 0); }
      }
      prev = ring;
    }
  }
  line(p, q, fade) { this.lp.push(p[0] - this.ax, p[1], p[2] - this.az, q[0] - this.ax, q[1], q[2] - this.az); this.lf.push(fade, fade); }
  // Cable colgante entre dos puntos: parábola con flecha `sag` al centro.
  wire(p, q, sag, fade, n = 6) {
    let a = p;
    for (let i = 1; i <= n; i++) { const t = i / n, b = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * sag * t * (1 - t), p[2] + (q[2] - p[2]) * t]; this.line(a, b, fade); a = b; }
  }
}

// Puentes con medidas o fotos libres. El resto lleva el modelo común del Cajón del Maipo (baranda de barras blancas sobre
// postes rojos, como en El Toyo y El Manzano). En el Cajón el borde depende del ancho de la calzada, que es un criterio general;
// fuera de él es de 1,05 m.
// Fuentes: ariellopez en Mapillary (CC BY-SA 4.0), Nelson Pérez en Wikimedia Commons, inventario y proyectos de puentes del MOP.
//   jersey: barrera de hormigón tipo New Jersey al borde de la calzada · truss: cerchas metálicas a los costados (color) de
//   alto th · walk: ancho de vereda (m) · hw: semiancho de la calzada · losa: pasarela peatonal sobre losa, sin mástiles ni cables
const GALV = [98, 100, 102], SIDEWALK = [86, 84, 78];
const BRIDGE_STYLES = [
  { lat: -33.58064, lon: -70.40812, jersey: true, hw: 4.5, walk: 1.25 },              // El Manzano: foto y MOP (calzada 9, total 11,5)
  { lat: -33.68497, lon: -70.33851, jersey: true, walk: 0 },                          // al norte de El Melocotón: foto
  { lat: -33.73409, lon: -70.30112, truss: GALV, th: 2.1, walk: 0, hw: 3.65 },        // San Alfonso, mecano: foto (alto a ojo) y MOP (calzada 7,3)
  { lat: -33.76824, lon: -70.27401, walk: 0.65, hw: 2.0 },                            // El Ingenio: MOP (calzada 4, total 5,3); sin foto libre
  { lat: -33.67890, lon: -70.34201, walk: 1.05, hw: 3.05 },                           // El Toyo: foto y MOP (calzada 6,1)
  { lat: -33.82649, lon: -70.06451, walk: 0, hw: 1.6 },                               // Baños Morales: MOP (calzada 3,15)
  { lat: -33.59337, lon: -70.37020, losa: true },                                     // pasarela del río Colorado: sin foto libre, va como losa con baranda
];
// Borde a cada lado de la calzada (m). En el Cajón, por semiancho: medianas de 83 fichas de puentes del MOP.
const borde = (hw, lat, lon) => (lat > -33.57 || lon < -70.45 ? 1.05 : hw < 3 ? 0.5 : hw < 3.75 ? 0.92 : 1.32);

// Andariveles por tipo: alto del cable, brazo, separación entre postes, asiento cada tantos metros, lados y casetas (m).
const TECHO = [30, 32, 36], CABINA = [70, 18, 14], ASIENTO = [22, 24, 28], DOS = [1, -1], LIFTS = [
  { alto: 13, brazo: 2.9, vano: 110, poste: 0.45, cada: 45, lados: DOS, caseta: [9, 5, 6.5] },   // cabinas
  { alto: 9.5, brazo: 2.4, vano: 80, poste: 0.32, cada: 20, lados: DOS, caseta: [5, 3.2, 5.5] }, // sillas
  { alto: 6.5, brazo: 1.2, vano: 65, portico: true, cada: 16, lados: DOS, caseta: [1.6, 1.4, 2.8] }, // arrastre: percha, ancla
  { alto: 1, brazo: 0, vano: 60, cada: 0, lados: [1] },                                          // cuerda baja, cinta: solo el cable
  { alto: 9, brazo: 2.4, vano: 90, poste: 0.3, cada: 0, lados: DOS, caseta: [3, 2.5, 4] },        // montacargas
  { alto: 4, brazo: 0, vano: 1e9, poste: 0.15, cada: 0, lados: [1] },                              // tirolesa: un solo vano
  { alto: 18, brazo: 2.9, vano: 1e9, poste: 0.65, total: 121, cada: 56, lados: DOS, color: [105, 108, 112], cabina: [185, 188, 192] }, // Bicentenario
];
// Teleférico Bicentenario (OSM way 1290509258), en marcha blanca: torres, cables, cabinas blancas y tres estaciones ya se ven.
// Apoyos en los nodos de OSM: 19 torres (cifra de MOP Concesiones), las 3 estaciones y el punto de quiebre (2 apoyos).
// Los apoyos que pisaban calle o edificio del juego van corridos menos de 10 m (salvo dos estaciones, que no se resuelven así).
// Supuestos: torres de 18 m (no encontré una altura verificable), su grosor y el tamaño y forma de las estaciones.
const BICENTENARIO = [169328,377634,169584,377963,170097,378606,171623,380258,173420,382166,175322,384262,176722,385777,176815,385878,177289,386390,177671,386673,177576,386978,177699,388929,177825,390927,177937,392697,177969,393212,178079,394958,178252,397701,178370,399562,178565,402809,178748,405553,178941,405875,179740,406412,180314,406752,180767,406852], ESTACIONES = [0, 9, 23];
const unpack = (flat) => { const p = new Float64Array(flat.length); for (let i = 0; i < flat.length; i++) p[i] = flat[i] / 10; return p; };
const cellKey = (x, z, size) => Math.floor(x / size) * 8192 + Math.floor(z / size);

export class Infra {
  constructor({ hf, manifest, env, data, shadowTex, cauces, calles, noise, agua }) {
    this.calles = calles; this.hf = hf; this.group = new THREE.Group(); this.chunks = new Map(); this.features = new Map(); this.stats = { tris: 0, chunks: 0 }; this._tick = 1;
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uNoise: { value: noise } };
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: PUENTES ? { HONDO: 1 } : {} }); this.matMuro = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: { MURO: 1 } });
    this.lineMat = new THREE.ShaderMaterial({ uniforms: { ...env }, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false });
    const feat = (x, z) => { const k = cellKey(x, z, CHUNK); let f = this.features.get(k); if (!f) this.features.set(k, (f = { bridges: [], towers: [], pipes: [], lifts: [] })); return f; };

    // --- puentes: además de dibujarse, se pueden pisar; por eso llevan un índice espacial propio
    this.bridges = data.bridges.map(([w, flat]) => ({ foot: w < 0, hw: Math.abs(w) / 20, pts: unpack(flat), st: null, style: null, walk: 0 }));
    for (const b of this.bridges) { // ¿es uno de los relevados? (su punto medio a menos de 12 m)
      const n = b.pts.length / 2, mx = (b.pts[0] + b.pts[n * 2 - 2]) / 2, mz = (b.pts[1] + b.pts[n * 2 - 1]) / 2;
      for (const s of BRIDGE_STYLES) if (Math.hypot((s.lon - manifest.core.west) * manifest.mPerDegLon - mx, (manifest.core.north - s.lat) * manifest.mPerDegLat - mz) < 12 && b.foot === !!s.losa) b.style = s;
      if (b.style && b.style.hw) b.hw = b.style.hw;
      b.walk = b.foot ? 0 : b.style && b.style.walk !== undefined ? b.style.walk : borde(b.hw, manifest.core.north - mz / manifest.mPerDegLat, manifest.core.west + mx / manifest.mPerDegLon);
    }
    // Juntas: puntos que comparten dos o más puentes (un viaducto dibujado por tramos). Si caen sobre un cauce entre muros, su
    // cota sale de los estribos y no del fondo.
    this.juntas = new Map();
    for (const b of this.bridges) for (const i of [0, b.pts.length - 2]) { const k = this._kj(b.pts[i], b.pts[i + 1]); if (!this.juntas.has(k)) this.juntas.set(k, []); this.juntas.get(k).push(b); }
    this.cadenas = []; this.muros = new Map(); this.muroChunks = new Map(); // el tallado solo existe a menos de 512 m: los muros van en celdas chicas
    if (cauces) this._cauces(cauces);
    this.hash = new Map();
    for (const b of this.bridges) {
      const p = b.pts, n = p.length / 2; let last = -1;
      feat((p[0] + p[n * 2 - 2]) / 2, (p[1] + p[n * 2 - 1]) / 2).bridges.push(b);
      for (let i = 0; i < n - 1; i++) {
        const steps = Math.max(1, Math.ceil(Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]) / 32));
        for (let s = 0; s <= steps; s++) {
          const k = cellKey(p[i * 2] + ((p[i * 2 + 2] - p[i * 2]) * s) / steps, p[i * 2 + 1] + ((p[i * 2 + 3] - p[i * 2 + 1]) * s) / steps, HASH);
          if (k === last) continue; last = k;
          const list = this.hash.get(k); if (!list) this.hash.set(k, [b]); else if (!list.includes(b)) list.push(b);
        }
      }
    }
    this.HASH = HASH;
    this.solidos = new Map(); // muros, barandas y pilares de los elevados ya dibujados, por celdas de 16 m
    this._base = (o) => o.base || (o.base = this._perfilBase(o));
    this.elevados = PUENTES && calles && calles.tramos ? new Elevados(this, calles, agua || [], manifest) : null;
    // --- alta tensión: cada vértice de la línea es una torre; se orienta según la bisectriz del trazado
    for (const [kv, flat] of data.power) {
      const p = unpack(flat), H = kv >= 400 ? 46 : kv >= 200 ? 38 : kv > 0 && kv < 100 ? 24 : 30, line = [];
      for (let i = 0; i < p.length; i += 2) { const q = line[line.length - 1]; if (!q || Math.hypot(p[i] - q.x, p[i + 1] - q.z) > 45) line.push({ x: p[i], z: p[i + 1], H, y: null, dx: 0, dz: 1, next: null }); }
      for (let i = 0; i < line.length; i++) {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], t = line[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        t.dx = (b.x - a.x) / l; t.dz = (b.z - a.z) / l; t.next = line[i + 1] || null;
        feat(t.x, t.z).towers.push(t);
      }
    }
    for (const flat of data.pipes) { const p = unpack(flat); feat(p[0], p[1]).pipes.push(p); }
    data.lifts.forEach((flat, i) => {
      const bi = Math.hypot(flat[0] - 169262, flat[1] - 377705) < 1000; // extremo norte, en Huechuraba (a menos de 100 m)
      if (bi) this.estaciones = ESTACIONES.map((k) => { const n = BICENTENARIO.length / 2, a = k < n - 1 ? k : k - 1, dx = BICENTENARIO[2 * a + 2] - BICENTENARIO[2 * a], dz = BICENTENARIO[2 * a + 3] - BICENTENARIO[2 * a + 1], d = Math.hypot(dx, dz); return { x: BICENTENARIO[2 * k] / 10, z: BICENTENARIO[2 * k + 1] / 10, tx: dx / d, tz: dz / d, largo: 19, ancho: 7 }; });
      const p = unpack(bi ? BICENTENARIO : flat); [p.tipo, p.plazas] = bi ? [6, 10] : (data.liftKinds && data.liftKinds[i]) || [1, 2]; feat(p[0], p[1]).lifts.push(p);
    });
    this.labels = data.labels.map(([name, note, kind, x, z, rank]) => ({ name, note, kind, group: 'vias', x, z, rank, lift: kind === 'puente' ? 9 : 5 }));
  }

  _kj(x, z) { return Math.round(x * 2) * 4194304 + Math.round(z * 2); }
  // Cota de un extremo del tablero.
  _apoyo(x, z) {
    const hf = this.hf, h = hf.height(x, z, true), k = this._kj(x, z), c = hf.carve && hf.carve.query(x, z, {});
    if (!c || c.w * c.D > -0.8 || (hf.urban && hf.urban.dentro(x, z)) || this.juntas.get(k).length < 2) return h;
    let s = 0, w = 0; // promedio de los estribos alcanzables, pesados por cercanía
    const visto = new Set([k]), cola = [[k, 0]];
    while (cola.length && visto.size < 24) {
      const [q, d] = cola.shift();
      for (const b of this.juntas.get(q)) {
        const p = b.pts, n = p.length, a = this._kj(p[0], p[1]) === q, ex = a ? p[n - 2] : p[0], ez = a ? p[n - 1] : p[1], e = this._kj(ex, ez); if (visto.has(e)) continue; visto.add(e);
        let L = d; for (let i = 2; i < n; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
        const t = hf.carve.query(ex, ez, {});
        if (this.juntas.get(e).length > 1 && t.w * t.D < -0.8) { cola.push([e, L]); continue; }
        s += hf.height(ex, ez, true) / L; w += 1 / L;
      }
    }
    return w ? Math.max(h, s / w) : h;
  }

  // Saca un punto del cauce entre muros (agua, lecho y banqueta): para que la gente y los vehículos de vida.js no aparezcan ahí.
  // Sobre un puente no toca; en el talud tampoco donde pasa una calle.
  cauce(x, z) {
    let antes; for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { const k = cellKey(x + i * 40, z + j * 40, MURO), l = this.muros.get(k); if (!l || antes === k) continue; antes = k; for (const t of l) {
      const { a, b } = t, dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1e-9))), px = a.x + dx * u, pz = a.z + dz * u, d = Math.hypot(x - px, z - pz), hw = a.hw + (b.hw - a.hw) * u, R = hw + (t.rio ? MURO_RIO : 2.5) + 0.3;
      if (d >= R || this.deckAt(x, z) > -Infinity || (d > hw + 0.5 && this.calles && this.calles.pisa(x, z, 0.3))) continue;
      return d > 0.05 ? [px + ((x - px) / d) * R, pz + ((z - pz) / d) * R] : [x + a.nx * R, z + a.nz * R];
    } }
    return [x, z];
  }
  // Revestimiento de los cauces entre muros (aguas.json): sigue el talud tallado, en trozos de hasta 4 m. Los tramos seguidos se unen
  // en cadenas: así comparten la estación del empalme y el muro no se abre donde cambia el ancho.
  _cauces(c) {
    const feat = (x, z) => { const k = cellKey(x, z, MURO); let l = this.muros.get(k); if (!l) this.muros.set(k, (l = [])); return l; };
    const P = c.coords, vale = (k) => !c.tapado[k] && c.muro[k], clave = (i, m) => m + ':' + this._kj(P[i * 2], P[i * 2 + 1]), desde = new Map(), llega = new Set(); this.cadenas = [];
    c.types.forEach((t, k) => { if (vale(k)) { desde.set(clave(c.offsets[k], c.muro[k]), k); llega.add(clave(c.offsets[k + 1] - 1, c.muro[k])); } });
    const visto = new Set(), arma = (k0) => {
      const p = [], cad = []; let rio = c.muro[k0] === 1; // p: [x, z, semiancho del tramo que sigue]
      for (let k = k0; k !== undefined && !visto.has(k); k = desde.get(clave(c.offsets[k + 1] - 1, c.muro[k]))) { visto.add(k); for (let i = c.offsets[k]; i < c.offsets[k + 1]; i++) { const q = p[p.length - 1], x = P[i * 2], z = P[i * 2 + 1]; if (q && Math.hypot(q[0] - x, q[1] - z) < 0.3) q[2] = c.types[k] / 20; else p.push([x, z, c.types[k] / 20]); } }
      const n = p.length; if (n < 2) return; const S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      const nor = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [-z / l, x / l]; });
      // Semiancho en un empalme: cerca del menor, para que el muro no quede detrás del terreno; de ahí al de cada tramo en 8 m.
      const emp = p.map((q, i) => { if (i === 0) return q[2]; if (i === n - 1) return p[i - 1][2]; const a = p[i - 1][2], b = q[2]; return Math.min(a, b) + 0.3 * Math.abs(a - b); });
      let a = null; for (let i = 0; i < n - 1; i++) {
        const d = S[i + 1] - S[i], m = Math.max(1, Math.ceil(d / 4)), w = p[i][2];
        const en = (t) => { const x = nor[i][0] + (nor[i + 1][0] - nor[i][0]) * t, z = nor[i][1] + (nor[i + 1][1] - nor[i][1]) * t, l = Math.hypot(x, z) || 1, r = Math.min(8, d / 2), u = t * d; return { x: p[i][0] + (p[i + 1][0] - p[i][0]) * t, z: p[i][1] + (p[i + 1][1] - p[i][1]) * t, nx: x / l, nz: z / l, s: S[i] + u, hw: w + (emp[i] - w) * Math.max(0, 1 - u / r) + (emp[i + 1] - w) * Math.max(0, 1 - (d - u) / r) }; };
        if (!a) a = en(0); for (let j = 0; j < m; j++) { const b = en((j + 1) / m), t = { a, b, rio }; feat(a.x, a.z).push(t); cad.push(t); a = b; }
      }
      // Lo dibujado se empareja, siempre hacia el agua: cada orilla se mide desde el eje promediado en ±45 m (bajo los puentes el eje se
      // corre cerca de 1 m), toma el menor de ±40 m (±12 m en el canal) y se suaviza. Sin resaltes al pie de los puentes. `falta`: lo que el cauce mide de más.
      const est = [cad[0].a, ...cad.map((t) => t.b)], N = est.length, R0 = rio ? 40 : 12;
      const cerca = (i, R, f) => { f(i, 0); for (const d of [-1, 1]) for (let j = i + d; j >= 0 && j < N; j += d) { const e = Math.abs(est[j].s - est[i].s); if (e > R) break; f(j, e); } };
      const eje = est.map((q, i) => { const R = rio ? Math.min(45, q.s - est[0].s, est[N - 1].s - q.s) : 0; let x = 0, z = 0, w = 0; cerca(i, R, (j, e) => { const k = 1 - e / (R + 1); x += est[j].x * k; z += est[j].z * k; w += k; }); return { x: x / w, z: z / w }; });
      if (rio) eje.forEach((q, i) => { const a = eje[Math.max(0, i - 1)], b = eje[Math.min(N - 1, i + 1)], x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1; est[i].nx = -z / l; est[i].nz = x / l; });
      const orilla = (lado) => { const v = est.map((q, i) => q.hw + lado * ((q.x - eje[i].x) * q.nx + (q.z - eje[i].z) * q.nz)), m = v.map((o, i) => { cerca(i, R0, (j) => { o = Math.min(o, v[j]); }); return o; }); return v.map((o, i) => { let t = 0, n = 0; cerca(i, R0, (j, e) => { const k = 1 - e / (R0 + 1); t += m[j] * k; n += k; }); return [Math.max(o - 2, Math.min(o, t / n)), o]; }); }; // a lo más 2 m: detrás del muro dibujado el suelo real sigue bajando
      const der = orilla(1), izq = orilla(-1);
      est.forEach((q, i) => { const c = (der[i][0] - izq[i][0]) / 2; q.falta = Math.max(der[i][1] - der[i][0], izq[i][1] - izq[i][0]); q.hw = (der[i][0] + izq[i][0]) / 2; q.x = eje[i].x + q.nx * c; q.z = eje[i].z + q.nz * c; q.i = i; q.est = est; });
      this.cadenas.push(cad);
    };
    c.types.forEach((t, k) => { if (vale(k) && !llega.has(clave(c.offsets[k], c.muro[k]))) arma(k); });
    c.types.forEach((t, k) => { if (vale(k) && !visto.has(k)) arma(k); });
  }
  // Los puentes que cruzan el Mapocho central de lado a lado son de un solo vano (Patronato, Loreto, Mac-Iver y La Paz en las fotos).
  _sinCepas(b) {
    if (b.L > 60) return false; const p = b.pts, n = p.length, x = (p[0] + p[n - 2]) / 2, z = (p[1] + p[n - 1]) / 2;
    for (const [i, j] of [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]]) for (const m of this.muros.get(cellKey(x + i, z + j, MURO)) || []) if (m.rio && Math.hypot(m.a.x - x, m.a.z - z) < 12) return true;
    return false;
  }
  // Cota del lecho en una estación, promediada en ±30 m con más peso al centro: la talla tiembla unos 30 cm entre estaciones y de lejos se nota.
  _lecho(p) {
    if (p.y !== undefined) return p.y; let s = 0, n = 0; const R = 30, c = (q) => (q.c ??= this.hf.height(q.x, q.z, true));
    for (let k = 0; k <= 30; k++) { const a = p.est[p.i - k], b = p.est[p.i + k]; if (!a || !b || p.s - a.s > R || b.s - p.s > R) break; const w = 1 - Math.max(p.s - a.s, b.s - p.s) / (R + 1); s += (c(a) + c(b)) * w; n += 2 * w; } // simétrico: no corre la pendiente
    return (p.y = s / n);
  }
  _muro(M, m) {
    const hf = this.hf, col = LINING;
    for (const side of [1, -1]) {
      // Se calcula una vez por estación (la comparten dos trozos). El talud mide lo mismo que en carve.js; cada punto toma la
      // cota medio metro más afuera, para que el terreno (una grilla de 1 m) no asome por el muro.
      const seccion = (p) => {
        const key = side > 0 ? 'der' : 'izq'; if (p[key]) return p[key];
        const x = p.x + p.nx * side * p.hw, z = p.z + p.nz * side * p.hw, h = (e) => hf.height(x + p.nx * side * e, z + p.nz * side * e, true), y0 = m.rio ? this._lecho(p) + ALTO_BANQUETA : h(-1); // la banqueta va a nivel: sigue el lecho y no el borde
        const bw = m.rio ? MURO_RIO : Math.min(8, 1.2 + 0.5 * Math.abs(hf.base(x, z) - y0)), o = [[x - p.nx * side * 0.5, y0 - 0.4, z - p.nz * side * 0.5]];
        let y = y0; const tope = m.rio ? Math.max(y0, h(bw + 0.6 + p.falta)) : 0;
        const calle = (e) => !!this.calles && this.calles.pisa(x + p.nx * side * e, z + p.nz * side * e, 0.3);
        for (let i = 0; i < 4; i++) {
          const e = -0.2 + ((bw + 0.2) * i) / 3; y = m.rio ? y0 + ((tope - y0) * i) / 3 : Math.max(y, h(e + 0.6)); /* el muro de piedra es un plano */ if (!m.rio && calle(e)) y = Math.min(y, h(e) + 0.1); // una calle encima del talud: el muro queda a ras (el de piedra ya llega solo hasta la calle)
          o.push([x + p.nx * side * e, y + 0.12, z + p.nz * side * e]);
        }
        o.calle = calle(bw) || calle(bw + 0.4);
        if (m.rio) { // vereda detrás del muro (tapa el retiro del terreno) y coronación pareja: el DEM ondula cada 34 m y el muro real no
          o.vereda = [bw, bw + RETIRO + 1 + p.falta].map((e, i) => [x + p.nx * side * e, (i ? h(e) : Math.max(h(e), o[4][1] - 0.12)) + 0.06, z + p.nz * side * e]);
          let s = 0; for (const t of [-24, -12, 12, 24]) s += hf.height(x + p.nx * side * (bw + 3) - p.nz * t, z + p.nz * side * (bw + 3) + p.nx * t, true) / 4;
          o.alza = o.calle || hf.carve._bridgeGap(o[4][0], o[4][2]) < 4 ? 0 : Math.max(0, Math.min(0.9, s + 0.1 - o[4][1])); o[4][1] += o.alza;
        }
        for (const v of o) { const d = this.deckAt(v[0], v[2]); if (d > -1e8 && v[1] > d - 0.05) v[1] = d - 0.05; } // bajo un puente no pasa del tablero
        return (p[key] = o);
      };
      const A = seccion(m.a), B = seccion(m.b);
      if (Math.max(A[4][1] - A[0][1], B[4][1] - B[0][1]) < 0.9) continue; // sin desnivel no hay muro
      if (!m.rio) { for (let i = 0; i < 4; i++) M.quad(A[i], B[i], B[i + 1], A[i + 1], col); continue; }
      this._muroRio(M, m, side, A, B);
    }
  }
  // El Mapocho: canto y repisa de la banqueta, muro de piedra, coronación y baranda.
  _muroRio(M, m, side, A, B) {
    const hf = this.hf, en = (p, e, y) => [p.x + p.nx * side * (p.hw + e), y, p.z + p.nz * side * (p.hw + e)], u0 = m.a.s, u1 = m.b.s, ya = A[0][1] + 0.4, yb = B[0][1] + 0.4; // cota de la repisa
    const r = -BANQUETA - 0.05, up = (p, x, z, y, d) => [p[0] + x * d, p[1] + y, p[2] + z * d];
    M.quad(en(m.a, r, ya - ALTO_BANQUETA - 0.5), en(m.b, r, yb - ALTO_BANQUETA - 0.5), en(m.b, r, yb + 0.12), en(m.a, r, ya + 0.12), CANTO);
    M.quad(en(m.a, r, ya + 0.12), en(m.b, r, yb + 0.12), en(m.b, r + 0.35, yb + 0.12), en(m.a, r + 0.35, ya + 0.12), CANTO);
    M.quad(en(m.a, r + 0.35, ya + 0.07), en(m.b, r + 0.35, yb + 0.07), en(m.b, 0, yb + 0.07), en(m.a, 0, ya + 0.07), REPISA);
    let v = 0;
    for (let i = 0; i < 4; i++) { const w = v + Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1], A[i + 1][2] - A[i][2]); M.quad(A[i], B[i], B[i + 1], A[i + 1], STONE, 6, u0, u1, v, w); v = w; }
    const pa = A[4], pb = B[4], gap = Math.min(hf.carve._bridgeGap(pa[0], pa[2]), hf.carve._bridgeGap(pb[0], pb[2])), nx = m.a.nx * side, nz = m.a.nz * side, mx = m.b.nx * side, mz = m.b.nz * side;
    M.quad(A.vereda[0], B.vereda[0], B.vereda[1], A.vereda[1], A.calle || B.calle ? ASPHALT : REPISA);
    if (gap > 5 && Math.hypot(pa[0] - CON_HIEDRA.x, pa[2] - CON_HIEDRA.z) < CON_HIEDRA.r && v > 2.5) { // cuelga desde el borde; el sombreador recorta el borde de abajo
      const c = (P, t, p) => { const k = t * 4, i = Math.min(3, Math.floor(k)), f = k - i, w = (j) => P[i][j] + (P[i + 1][j] - P[i][j]) * f; return [w(0) - p.nx * side * 0.3, w(1) + 0.05, w(2) - p.nz * side * 0.3]; };
      for (const [t0, t1] of [[0.25, 0.5], [0.5, 0.75], [0.75, 1]]) M.quad(c(A, t0, m.a), c(B, t0, m.b), c(B, t1, m.b), c(A, t1, m.a), HIEDRA, 7, u0, u1, (t0 - 1) * v, (t1 - 1) * v);
      M.quad(c(A, 1, m.a), c(B, 1, m.b), up(pb, mx, mz, 0.3, 0.1), up(pa, nx, nz, 0.3, 0.1), HIEDRA, 7, u0, u1, 0, 0.4);
    }
    if (gap < 1.5 || A.calle || B.calle) return; // ni en los puentes ni sobre una calzada
    const H = 0.25, W = 0.45;
    M.quad(up(pa, nx, nz, -0.1, 0), up(pb, mx, mz, -0.1, 0), up(pb, mx, mz, H, 0), up(pa, nx, nz, H, 0), CANTO);
    M.quad(up(pa, nx, nz, H, 0), up(pb, mx, mz, H, 0), up(pb, mx, mz, H, W), up(pa, nx, nz, H, W), CANTO);
    M.quad(up(pa, nx, nz, -0.6 - A.alza, W), up(pb, mx, mz, -0.6 - B.alza, W), up(pb, mx, mz, H, W), up(pa, nx, nz, H, W), CANTO);
    M.quad(up(pa, nx, nz, H, 0.2), up(pb, mx, mz, H, 0.2), up(pb, mx, mz, 1.2, 0.2), up(pa, nx, nz, 1.2, 0.2), REJA, 2, u0, u1, 0, 1);
  }

  // Perfil de un puente: estaciones cada ≤ 6 m con la cota de la calzada. Los extremos calzan con el terreno (ahí llega
  // el camino pintado) y entre medio el tablero va recto con una leve contraflecha; nunca queda bajo el suelo.
  _profile(b) {
    if (b.st) return b.st;
    if (!this.elevados) return (b.st = this._perfilBase(b));
    this.elevados.resolver(b, this._base); // los que cruzan calzadas suben (puentes.js)
    return b.st;
  }
  _perfilBase(b) {
    const hf = this.hf, p = b.pts, n = p.length / 2, st = [];
    let s = 0;
    for (let i = 0; i < n - 1; i++) {
      const x0 = p[i * 2], z0 = p[i * 2 + 1], dx = p[i * 2 + 2] - x0, dz = p[i * 2 + 3] - z0, d = Math.hypot(dx, dz); if (d < 0.05) continue;
      const k = Math.max(1, Math.ceil(d / 6));
      for (let j = 0; j < k; j++) st.push({ x: x0 + (dx * j) / k, z: z0 + (dz * j) / k, s: s + (d * j) / k, tx: dx / d, tz: dz / d, y: 0, g: 0 });
      s += d;
      if (i === n - 2) st.push({ x: x0 + dx, z: z0 + dz, s, tx: dx / d, tz: dz / d, y: 0, g: 0 });
    }
    for (let i = 1; i < st.length - 1; i++) { // en los quiebres, la sección va por la bisectriz
      const a = st[i - 1], c = st[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; st[i].bx = (c.x - a.x) / l; st[i].bz = (c.z - a.z) / l;
    }
    for (const q of st) { if (q.bx !== undefined) { q.tx = q.bx; q.tz = q.bz; } }
    const L = s, h0 = this._apoyo(p[0], p[1]), h1 = this._apoyo(p[n * 2 - 2], p[n * 2 - 1]);
    const rise = b.foot ? Math.min(0.5, L * 0.008) : Math.min(1.6, Math.max(0.15, L * 0.016));
    for (const q of st) {
      const nx = -q.tz, nz = q.tx, gc = hf.height(q.x, q.z, true), ga = hf.height(q.x + nx * b.hw, q.z + nz * b.hw, true), gb = hf.height(q.x - nx * b.hw, q.z - nz * b.hw, true);
      // En los extremos manda la cota del eje (ahí empalma el camino); hacia adentro, el borde más alto de la sección.
      const t = q.s / L, inner = Math.min(1, q.s / 8, (L - q.s) / 8);
      q.y = Math.max(h0 + (h1 - h0) * t + rise * Math.sin(Math.PI * t), gc + (Math.max(gc, ga, gb) - gc + 0.35) * inner) + 0.14;
      q.g = Math.min(gc, ga, gb);
    }
    for (const q of st) q.s ??= 0;
    b.L = L;
    return st;
  }

  // Cota de la calzada del puente que pasa por (x, z), o -Infinity si no hay ninguno.
  // Para los tableros elevados: con (dx, dz) solo cuentan para quien va a lo largo (lo que pasa por debajo no se sube), y
  // con `tope` no cuenta el que queda más arriba que eso (quien va por el tablero de abajo se queda en él). En ellos vale el
  // tramo más cercano: el más alto de los que alcanzan hacía un escalón en cada pendiente.
  deckAt(x, z, dx, dz, tope = Infinity) {
    let best = -Infinity, alto = -Infinity, dif = Infinity; // alto: el tablero elevado que le toca
    const cx = Math.floor(x / HASH), cz = Math.floor(z / HASH);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const list = this.hash.get((cx + i) * 8192 + cz + j); if (!list) continue;
      for (const b of list) {
        if (b._q === this._tick) continue; b._q = this._tick;
        const st = this._profile(b), lim = (b.hw + b.walk + 0.25) ** 2;
        if (dx !== undefined && b.foot && b.elev) continue; // los vehículos no se suben a las pasarelas
        // Para quien pregunta desde una cota (tope), la nota de cada tramo: de los que quedan a un paso de ella manda el eje más
        // cercano (si no, el que venía subiendo se iba quedando en el plano); si ninguno, el más parecido. Vale entre tableros
        // (calzadas gemelas, rampas que se juntan) y dentro del mismo (escaleras dobladas). Sin tope, el más cercano.
        let cerca = lim, mio = -Infinity, nota = Infinity;
        for (let k = 0; k < st.length - 1; k++) {
          const a = st[k], c = st[k + 1], ex = c.x - a.x, ez = c.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6)));
          const px = x - a.x - ex * t, pz = z - a.z - ez * t, d2 = px * px + pz * pz;
          if (d2 > lim) continue;
          if (b.elev && (k === 0 || k === st.length - 2)) { // un elevado no sigue más allá de sus puntas
            const l2 = ex * ex + ez * ez || 1e-6, u = ((x - a.x) * ex + (z - a.z) * ez) / Math.sqrt(l2);
            if ((k === 0 && u < -0.4) || (k === st.length - 2 && u > Math.sqrt(l2) + 0.4)) continue;
          }
          const y = a.y + (c.y - a.y) * t;
          if (!b.elev) { best = Math.max(best, y); continue; }
          if (dx !== undefined && Math.abs(ex * dx + ez * dz) < 0.8 * Math.sqrt((ex * ex + ez * ez) * (dx * dx + dz * dz))) continue;
          if (tope === Infinity) { if (d2 <= cerca) { cerca = d2; mio = y; } continue; }
          if (y > tope) continue;
          const salto = Math.abs(y - tope + 1.3), n = salto <= 0.35 ? salto + Math.sqrt(d2) : 100 + salto;
          if (n < nota) { nota = n; mio = y; }
        }
        if (mio === -Infinity) continue;
        if (tope === Infinity) alto = Math.max(alto, mio);
        else if (nota < dif) { dif = nota; alto = mio; }
      }
    }
    this._tick = (this._tick | 0) + 1;
    // Quien va por un tablero elevado sigue en él: no lo saca de ahí un puente bajo que pase por encima o al lado.
    if (tope !== Infinity && alto > -Infinity && (best > tope || Math.abs(alto - tope + 1.3) <= 0.35)) return alto;
    return Math.max(best, alto);
  }

  // ---- lo que cortan los pasos sobre nivel ----
  // Por cuadros de 256 m: los tramos y pilares de los elevados que pasan por ahí. La primera vez se calculan todos los puentes
  // que podrían llegar (sus accesos se alejan del trazado), así la respuesta no depende de lo que ya esté calculado.
  _cuadro(x, z) {
    const C = 256, i = Math.floor(x / C), j = Math.floor(z / C), k = i * 8192 + j;
    this._alcance();
    let c = this.cuadros.get(k); if (c !== undefined) return c;
    c = null;
    for (const b of this.alcance.get(k) || []) {
      this._profile(b); if (!b.elev) continue;
      const st = b.st, m = b.hw + b.walk + 8;
      for (let n = 0; n + 1 < st.length; n++) {
        const a = st[n], d = st[n + 1];
        if (Math.max(a.x, d.x) < i * C - m || Math.min(a.x, d.x) > (i + 1) * C + m || Math.max(a.z, d.z) < j * C - m || Math.min(a.z, d.z) > (j + 1) * C + m) continue;
        (c ||= { tramos: [], pilas: [] }).tramos.push({ b, a, c: d });
      }
      for (const q of b.elev.pilas) if (q.x > i * C - 8 && q.x < (i + 1) * C + 8 && q.z > j * C - 8 && q.z < (j + 1) * C + 8) (c ||= { tramos: [], pilas: [] }).pilas.push(q);
    }
    this.cuadros.set(k, c);
    return c;
  }
  // Qué puentes podrían llegar a cada cuadro de 256 m, con sus accesos. Sale solo de los trazados.
  _alcance() {
    if (this.alcance) return this.alcance;
    const C = 256; this.alcance = new Map(); this.cuadros = new Map();
    for (const b of this.bridges) {
      const p = b.pts, m = b.foot ? 80 : 650; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let n = 0; n < p.length; n += 2) { x0 = Math.min(x0, p[n]); x1 = Math.max(x1, p[n]); z0 = Math.min(z0, p[n + 1]); z1 = Math.max(z1, p[n + 1]); }
      for (let u = Math.floor((x0 - m) / C); u <= Math.floor((x1 + m) / C); u++) for (let v = Math.floor((z0 - m) / C); v <= Math.floor((z1 + m) / C); v++) { const q = u * 8192 + v, l = this.alcance.get(q); if (l) l.push(b); else this.alcance.set(q, [b]); }
    }
    return this.alcance;
  }
  // Los elevados con los que b se puede juntar: los que tienen un tramo cerca, de lado y de alto. Por pasos.
  *_vecinos(b) {
    if (b.vecinos) return;
    const C = 256, A = this._alcance(), celdas = new Set(), otros = new Set();
    for (let i = 0; i + 1 < b.st.length; i++) {
      const a = b.st[i], c = b.st[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 64));
      for (let j = 0; j <= n; j++) celdas.add(Math.floor((a.x + ((c.x - a.x) * j) / n) / C) * 8192 + Math.floor((a.z + ((c.z - a.z) * j) / n) / C));
    }
    for (const k of celdas) for (const o of A.get(k) || []) if (o !== b) otros.add(o);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const q of b.st) { x0 = Math.min(x0, q.x); z0 = Math.min(z0, q.z); x1 = Math.max(x1, q.x); z1 = Math.max(z1, q.z); }
    const out = [];
    for (const o of otros) {
      if (!o.st) yield* this.elevados.perfil(o, this._base);
      if (!o.elev) continue;
      const m = o.hw + b.hw + 2;
      if (o.st.some((q, i) => { const r = o.st[i + 1]; return r && Math.max(q.x, r.x) > x0 - m && Math.min(q.x, r.x) < x1 + m && Math.max(q.z, r.z) > z0 - m && Math.min(q.z, r.z) < z1 + m; })) out.push(o);
    }
    b.vecinos = out.sort((a, c) => a.id - c.id);
  }

  // ¿Un tablero, un relleno o un pilar corta algo de `alto` m parado en (x, z), de radio r?
  corta(x, z, r, alto) {
    if (!this.elevados) return false;
    const c = this._cuadro(x, z); if (!c) return false;
    let g;
    for (const { b, a, c: d } of c.tramos) {
      const lim = b.hw + b.walk + r, ex = d.x - a.x, ez = d.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6)));
      const px = x - a.x - ex * t, pz = z - a.z - ez * t; if (px * px + pz * pz > lim * lim) continue;
      g ??= this.hf.height(x, z, true);
      const y = a.y + (d.y - a.y) * t; if (y - b.elev.T >= g + alto) continue;
      // al nivel del suelo sobre el trazado de siempre no cambia nada: solo cuenta lo que se levantó o el acceso nuevo
      if (y - g > 0.6 || !this._enTraza(b, a.x + ex * t, a.z + ez * t)) return true;
    }
    return c.pilas.some((q) => Math.abs((x - q.x) * q.tx + (z - q.z) * q.tz) < q.la + r && Math.abs((z - q.z) * q.tx - (x - q.x) * q.tz) < q.an + r);
  }
  _enTraza(b, x, z) {
    const p = b.pts;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], t = Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / (ex * ex + ez * ez || 1e-9)));
      if (Math.hypot(x - p[k] - ex * t, z - p[k + 1] - ez * t) < 0.6) return true;
    }
    return false;
  }
  // Una casa o un paño de cierro: rectángulo de semilados hx (a lo largo, rumbo `giro`) y hz. ¿Algo lo corta?
  cortaRect(x, z, giro, hx, hz, alto) {
    if (!this.elevados) return false;
    const R = Math.hypot(hx, hz);
    if (!this._cuadro(x, z) && !this._cuadro(x - R, z - R) && !this._cuadro(x + R, z + R) && !this._cuadro(x - R, z + R) && !this._cuadro(x + R, z - R)) return false;
    const co = Math.cos(giro), si = Math.sin(giro), nx = Math.max(1, Math.ceil((2 * hx) / 1.8)), nz = Math.max(1, Math.ceil((2 * hz) / 1.8));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = -hx + (2 * hx * i) / nx, w = -hz + (2 * hz * j) / nz;
      if (this.corta(x + co * u + si * w, z - si * u + co * w, 0, alto)) return true;
    }
    return false;
  }
  // ¿Queda (x, z) bajo un tablero elevado, o en él, a menos de `alto` m del suelo? Para no plantar ahí postes ni letreros.
  tapa(x, z, alto = 12) { return this.corta(x, z, 0.5, alto); }

  // ---- choques de los pasos sobre nivel ----
  _pared(ax, az, bx, bz, lo0, lo1, hi0, hi1, b, que) {
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return;
    this._anotaSolido({ pared: true, b, que, ax, az, tx: (bx - ax) / l, tz: (bz - az) / l, l, lo0, lo1, hi0, hi1, x: (ax + bx) / 2, z: (az + bz) / 2 }, l / 2);
  }
  _anotaSolido(o, r) {
    const C = 16;
    for (let i = Math.floor((o.x - r - 1) / C); i <= Math.floor((o.x + r + 1) / C); i++) for (let j = Math.floor((o.z - r - 1) / C); j <= Math.floor((o.z + r + 1) / C); j++) {
      const k = i * 65536 + j, l = this.solidos.get(k); if (l) l.push(o); else this.solidos.set(k, [o]);
    }
  }
  // Saca (x, z), a la altura y, de pilares, muros y barandas. (px, pz): dónde estaba; una pared solo devuelve hacia ese lado,
  // así nadie queda atrapado. Devuelve null si no toca nada.
  choque(x, z, y, px, pz, r = 0.32) {
    const l = this.solidos.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)); if (!l) return null;
    let hit = null;
    for (const o of l) {
      if (!o.pared) {
        const u = (x - o.x) * o.tx + (z - o.z) * o.tz, w = (z - o.z) * o.tx - (x - o.x) * o.tz, eu = o.la + r - Math.abs(u), ew = o.an + r - Math.abs(w);
        if (eu <= 0 || ew <= 0 || y > o.y1 - 0.3 || y < o.y0 - 2) continue;
        const nx = eu < ew ? o.tx * Math.sign(u || 1) : -o.tz * Math.sign(w || 1), nz = eu < ew ? o.tz * Math.sign(u || 1) : o.tx * Math.sign(w || 1), e = Math.min(eu, ew);
        x += nx * e; z += nz * e; hit = { x, z, nx, nz }; continue;
      }
      const t = (x - o.ax) * o.tx + (z - o.az) * o.tz; if (t < 0 || t > o.l) continue;
      const f = t / o.l; if (y < o.lo0 + (o.lo1 - o.lo0) * f || y > o.hi0 + (o.hi1 - o.hi0) * f) continue;
      const s1 = (z - o.az) * o.tx - (x - o.ax) * o.tz, s0 = (pz - o.az) * o.tx - (px - o.ax) * o.tz;
      if (Math.abs(s0) < 0.01 || Math.abs(s0) > 2.5) continue;
      const lado = Math.sign(s0), lejos = Math.min(r, Math.abs(s0)); // si ya estaba pegado, no lo corre de un tirón
      if (s1 * lado >= lejos) continue;
      if (o.que === 'baranda' && this._adentro(x, z, y)) continue;
      const e = lejos - s1 * lado, nx = -o.tz * lado, nz = o.tx * lado;
      x += nx * e; z += nz * e; hit = { x, z, nx, nz };
    }
    return hit;
  }
  vuela(x, z, y, qx, qz, r = 0.6) { // el mismo choque barrido de a 40 cm, para el que vuela o va muy rápido
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4));
    let px = x, pz = z;
    for (let i = 1; i <= n; i++) { const cx = x + ((qx - x) * i) / n, cz = z + ((qz - z) * i) / n, c = this.choque(cx, cz, y, px, pz, r); if (c) return c; px = cx; pz = cz; }
    return null;
  }

  // ¿Asomaría por otra parte más baja del mismo tablero? (escaleras devueltas y accesos en lazo)
  _atraviesaPropio(b, k) {
    const st = b.st;
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z, t = Math.max(0, Math.min(1, ((k.x - a.x) * ex + (k.z - a.z) * ez) / (ex * ex + ez * ez || 1e-6))), y = a.y + (c.y - a.y) * t;
      if (y < k.top - 0.3 && y > k.y0 + 0.3 && Math.hypot(k.x - a.x - ex * t, k.z - a.z - ez * t) < b.hw + Math.max(k.la, k.an) + 0.3) return true;
    }
    return false;
  }

  // ¿Este pilar (o su cabezal) asomaría por el tablero de otro puente? Entonces no se dibuja.
  _atraviesa(b, k) {
    const puntos = [[k.x, k.z]];
    if (k.viga) for (const s of [-0.9, 0, 0.9]) puntos.push([k.cx - k.tz * s * b.hw, k.cz + k.tx * s * b.hw]);
    const cx = Math.floor(k.x / HASH), cz = Math.floor(k.z / HASH);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const o of this.hash.get((cx + dx) * 8192 + cz + dz) || []) {
      if (o === b) continue;
      const st = this._profile(o), lim = o.hw + o.walk + 0.3;
      for (let i = 0; i < st.length - 1; i++) {
        const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z;
        for (const [x, z] of puntos) {
          const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6)));
          const px = x - a.x - ex * t, pz = z - a.z - ez * t;
          if (px * px + pz * pz > lim * lim * 1.000001 || Math.hypot(px, pz) > lim) continue; // igual que antes, sin hypot (deja basura) salvo en el filo
          const y = a.y + (c.y - a.y) * t;
          if (y > k.y0 + 1.8 && y - 1 < k.top + (k.viga ? 0.55 : 0)) return true;
        }
      }
    }
    return false;
  }

  _juntos(b) { if (!b.vecinos) { const it = this._vecinos(b); while (!it.next().done); } return b.vecinos; }
  // ¿Cae (x, z), a la cota y, dentro de la calzada de otro tablero elevado? Ahí no van barandas ni muros: se juntan.
  _entre(a, c, t) {
    if (t <= 0) return a; if (t >= 1) return c;
    const l = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, y: a.y + (c.y - a.y) * t, s: a.s + (c.s - a.s) * t, tx: (c.x - a.x) / l, tz: (c.z - a.z) / l, m: 1 };
  }
  // Partes [desde, hasta] (de 0 a 1) del costado de a-c que no caen dentro de otra calzada.
  _fuera(b, a, c, off, i) {
    const n = Math.max(1, Math.ceil((c.s - a.s) / 2)), out = [];
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, m = this._entre(a, c, t);
      if (this._enOtro(b, m.x - m.tz * off, m.z + m.tx * off, m.y, i)) continue;
      const u = out[out.length - 1];
      if (u && u[1] >= j / n - 1e-6) u[1] = (j + 1) / n; else out.push([j / n, (j + 1) / n]);
    }
    return out;
  }
  // ¿Pasa cerca del tramo a-c otra calzada elevada (de otro puente o de otra parte de este) a una altura parecida?
  _hayJunta(b, a, c, ow) {
    const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), z0 = Math.min(a.z, c.z), z1 = Math.max(a.z, c.z), y0 = Math.min(a.y, c.y) - 2, y1 = Math.max(a.y, c.y) + 1.1;
    const toca = (p, q, m) => Math.min(p.x, q.x) - m < x1 && Math.max(p.x, q.x) + m > x0 && Math.min(p.z, q.z) - m < z1 && Math.max(p.z, q.z) + m > z0 && Math.min(p.y, q.y) < y1 && Math.max(p.y, q.y) > y0;
    for (const o of this._juntos(b)) { const st = this._profile(o); if (!o.elev) continue; for (let i = 0; i < st.length - 1; i++) if (toca(st[i], st[i + 1], o.hw + ow)) return true; }
    for (let i = 0; i < b.st.length - 1; i++) { const p = b.st[i], q = b.st[i + 1]; if (Math.max(p.s, q.s) < a.s - 3 * ow || Math.min(p.s, q.s) > c.s + 3 * ow) { if (toca(p, q, 2 * ow)) return true; } }
    return false;
  }
  // ¿Cae (x, z), a la cota y, dentro de la calzada de otro tablero elevado o de otra parte del mismo (lejos del tramo n)?
  _enOtro(b, x, z, y, n) {
    for (const o of [b, ...this._juntos(b)]) {
      const st = this._profile(o), lim = o.hw - 0.25; if (!o.elev) continue;
      for (let i = 0; i < st.length - 1; i++) {
        if (o === b && Math.abs(i - n) < 2) continue;
        const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z, l2 = ex * ex + ez * ez || 1e-6, t = ((x - a.x) * ex + (z - a.z) * ez) / l2;
        const px = x - a.x - ex * t, pz = z - a.z - ez * t;
        if (t < 0 || t > 1 || px * px + pz * pz > lim * lim * 1.000001 || Math.hypot(px, pz) >= lim) continue;
        const alto = a.y + (c.y - a.y) * t - y; // la baranda (hasta 0,9 sobre su tablero) asomaría por esta calzada
        if (alto > -2.0 && alto < 1.1) return true;
      }
    }
    return false;
  }
  // ¿Queda (x, z) bien adentro de alguna calzada elevada a la altura y? Ahí una baranda no ataja (empalmes).
  _adentro(x, z, y) {
    const cx = Math.floor(x / HASH), cz = Math.floor(z / HASH);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const o of this.hash.get((cx + dx) * 8192 + cz + dz) || []) {
      const st = o.st; if (!o.elev) continue;
      const lim = o.hw - 0.45;
      for (let i = 0; i < st.length - 1; i++) {
        const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z, l2 = ex * ex + ez * ez || 1e-6, t = ((x - a.x) * ex + (z - a.z) * ez) / l2;
        if (t >= 0 && t <= 1 && Math.hypot(x - a.x - ex * t, z - a.z - ez * t) < lim && Math.abs(a.y + (c.y - a.y) * t - y) < 0.6) return true;
      }
    }
    return false;
  }

  // Paso sobre nivel: tablero con vigas, barandas, muros en los rellenos bajos y pilares (todo en la misma malla).
  *_elevado(M, b) { // por pasos: los viaductos largos no caben en uno
    const st = b.st, hf = this.hf, { T, escalera, pilas } = b.elev, foot = b.foot, hw = b.hw, ow = hw + b.walk;
    const pt = (q, side, dy = 0, off = hw) => [q.x - q.tz * side * off * q.m, q.y + dy, q.z + q.tx * side * off * q.m];
    const suelo = (p) => hf.height(p[0], p[2], true);
    const choca = !b.choques; // lo que se dibuja es lo que choca; se anota una sola vez
    if (choca) b.choques = true;
    for (let i = 0; i < st.length - 1; i++) {
      if (i && i % 6 === 0) yield;
      const a = st[i], c = st[i + 1], gradas = foot && escalera && Math.abs(c.y - a.y) > 0.2 * (c.s - a.s);
      if (gradas) M.quad(pt(a, 1), pt(a, -1), pt(c, -1), pt(c, 1), CONCRETE, 9, hw, -hw, a.y, c.y);
      else M.quad(pt(a, 1), pt(a, -1), pt(c, -1), pt(c, 1), foot ? CONCRETE : ASPHALT, foot ? 0 : 1, hw, -hw, a.s, c.s, hw);
      const losa = foot ? T : 0.45;
      M.quad(pt(a, 1, -losa, ow), pt(c, 1, -losa, ow), pt(c, -1, -losa, ow), pt(a, -1, -losa, ow), CONCRETE);
      // barandas; donde el tablero se junta con otro (o consigo mismo) se cortan los trozos (de 2 m) que caen adentro
      const junta = this._hayJunta(b, a, c, ow);
      for (const side of [1, -1]) for (const [t0, t1] of junta ? this._fuera(b, a, c, side * ow, i) : ENTERO) {
        const d = this._entre(a, c, t0), e = this._entre(a, c, t1);
        if (choca) { const off = foot ? hw : hw + 0.2, A = pt(d, side, 0, off), C = pt(e, side, 0, off); this._pared(A[0], A[2], C[0], C[2], d.y - 0.4, e.y - 0.4, d.y + 0.95, e.y + 0.95, b, 'baranda'); }
        if (foot) {
          M.quad(pt(d, side, -losa, ow), pt(e, side, -losa, ow), pt(e, side, 0, ow), pt(d, side, 0, ow), STEEL);
          M.quad(pt(d, side), pt(e, side), pt(e, side, 1.1), pt(d, side, 1.1), STEEL, 8, d.s, e.s, 0, 1); continue;
        }
        // canto de la losa y barrera de hormigón en una cara, su cara interior y, debajo, una viga por lado
        M.quad(pt(d, side, -losa, ow), pt(e, side, -losa, ow), pt(e, side, 0.9, ow), pt(d, side, 0.9, ow), CONCRETE);
        M.quad(pt(d, side), pt(e, side), pt(e, side, 0.9, ow), pt(d, side, 0.9, ow), SIDEWALK);
        M.quad(pt(d, side, -T, hw * 0.62), pt(e, side, -T, hw * 0.62), pt(e, side, -losa, hw * 0.62), pt(d, side, -losa, hw * 0.62), SIDEWALK);
      }
      if (!foot) { // donde el relleno es bajo, muros de contención hasta el suelo (no sobre una calzada que cruce)
        const ha = a.y - T - a.g, hc = c.y - T - c.g;
        if (Math.min(ha, hc) < 2.2 && Math.max(ha, hc) > -0.7) for (const side of [1, -1]) {
          const A = pt(a, side, -0.45, ow - 0.05), C = pt(c, side, -0.45, ow - 0.05);
          if (this._enOtro(b, (A[0] + C[0]) / 2, (A[2] + C[2]) / 2, (a.y + c.y) / 2)) continue;
          if (this.elevados.enAgua((A[0] + C[0]) / 2, (A[2] + C[2]) / 2, 1.8)) continue; // el cauce y sus muros quedan libres
          M.quad([A[0], suelo(A) - 0.5, A[2]], [C[0], suelo(C) - 0.5, C[2]], C, A, CONCRETE);
          // el muro ataja a quien queda más de medio metro bajo el tablero (desde más arriba se sube)
          const sa = suelo(A), sc = suelo(C);
          if (choca && Math.max(a.y - 0.5 - sa, c.y - 0.5 - sc) > 0.1) this._pared(A[0], A[2], C[0], C[2], sa - 1, sc - 1, a.y - 0.5, c.y - 0.5, b, "muro");
        }
      }
    }
    for (const q of [st[0], st[st.length - 1]]) M.quad(pt(q, 1, -T, ow), pt(q, -1, -T, ow), pt(q, -1, 0, ow), pt(q, 1, 0, ow), CONCRETE);
    for (const k of pilas) {
      if (this._atraviesa(b, k) || this._atraviesaPropio(b, k)) continue;
      if (choca) this._anotaSolido({ b, x: k.x, z: k.z, tx: k.tx, tz: k.tz, la: k.la, an: k.an, y0: k.y0, y1: k.top }, Math.max(k.la, k.an) * 1.5);
      M.box(k.x, k.y0, k.z, k.tx, k.tz, k.la, k.an, k.top - k.y0, CONCRETE);
      if (k.viga) M.box(k.cx, k.top - 0.15, k.cz, k.tx, k.tz, 0.55, hw * 0.9, 0.7, CONCRETE); // cabezal sobre las columnas
    }
  }

  _bridge(M, b) {
    const st = this._profile(b); if (b.elev) return this._elevado(M, b); // un generador: lo recorre _arma
    const hw = b.hw, foot = b.foot, T = foot ? 0.3 : Math.min(2.2, Math.max(0.9, b.L / 26)), S = b.style || {};
    const ow = hw + b.walk; // borde exterior del tablero: la calzada más la vereda
    const pt = (q, side, dy = 0, off = hw) => [q.x - q.tz * side * off, q.y + dy, q.z + q.tx * side * off];
    const top = S.losa ? CONCRETE : foot ? WOOD : ASPHALT, body = S.losa ? CONCRETE : foot ? RAIL : S.truss || CONCRETE;
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], c = st[i + 1];
      M.quad(pt(a, 1), pt(a, -1), pt(c, -1), pt(c, 1), top, foot ? 0 : 1, hw, -hw, a.s, c.s, hw);                // calzada
      M.quad(pt(a, 1, -T, ow), pt(c, 1, -T, ow), pt(c, -1, -T, ow), pt(a, -1, -T, ow), body);                              // fondo
      for (const side of [1, -1]) {
        M.quad(pt(a, side, -T, ow), pt(c, side, -T, ow), pt(c, side, 0, ow), pt(a, side, 0, ow), body);                      // costado de la viga
        if (foot) { M.quad(pt(a, side), pt(c, side), pt(c, side, 1.1), pt(a, side, 1.1), RAIL, 2, a.s, c.s, 0, 1); continue; } // baranda de pasarela
        const up = b.walk > 0 ? 0.18 : 0;
        if (b.walk > 0) { // vereda: solera y losa, 18 cm sobre la calzada
          M.quad(pt(a, side), pt(c, side), pt(c, side, up), pt(a, side, up), CONCRETE);
          M.quad(pt(a, side, up), pt(c, side, up), pt(c, side, up, ow), pt(a, side, up, ow), SIDEWALK);
        }
        if (S.jersey) { // barrera de hormigón al borde de la calzada (la vereda queda por fuera)
          M.quad(pt(a, side, 0, hw - 0.28), pt(c, side, 0, hw - 0.28), pt(c, side, 0.82, hw - 0.12), pt(a, side, 0.82, hw - 0.12), CONCRETE);
          M.quad(pt(a, side, 0.82, hw - 0.12), pt(c, side, 0.82, hw - 0.12), pt(c, side, 0.82, hw + 0.06), pt(a, side, 0.82, hw + 0.06), CONCRETE);
          M.quad(pt(a, side, up, hw + 0.2), pt(c, side, up, hw + 0.2), pt(c, side, 0.82, hw + 0.06), pt(a, side, 0.82, hw + 0.06), CONCRETE);
        }
        if (S.truss) M.quad(pt(a, side, 0, ow + 0.1), pt(c, side, 0, ow + 0.1), pt(c, side, S.th, ow + 0.1), pt(a, side, S.th, ow + 0.1), S.truss, 5, a.s, c.s, 0, S.th, S.th); // cercha
        else if (b.walk > 0 || !S.jersey) M.quad(pt(a, side, up, ow), pt(c, side, up, ow), pt(c, side, up + 1.1, ow), pt(a, side, up + 1.1, ow), STEEL, 4, a.s, c.s, 0, 1); // baranda blanca y roja
      }
    }
    for (const q of [st[0], st[st.length - 1]]) M.quad(pt(q, 1, -T, ow), pt(q, -1, -T, ow), pt(q, -1, 0, ow), pt(q, 1, 0, ow), body); // tapas
    if (foot && !S.losa) {
      // Pasarela colgante: mástiles en los extremos y dos cables portantes que bajan casi hasta la baranda al centro.
      if (b.L < 28) return;
      const a = st[0], c = st[st.length - 1], mh = Math.min(7, 2.5 + b.L * 0.045);
      for (const q of [a, c]) for (const side of [1, -1]) { const m = pt(q, side); M.box(m[0], q.g - 1, m[2], q.tx, q.tz, 0.14, 0.14, q.y - q.g + 1 + mh, RAIL); }
      for (const side of [1, -1]) {
        const p = pt(a, side, mh), q = pt(c, side, mh), mid = (a.y + c.y) / 2 + mh, low = st[st.length >> 1].y + 1.25;
        M.wire(p, q, Math.max(0.3, mid - low), 2500, 10);
        for (let i = 2; i < st.length - 2; i += 2) { const t = st[i].s / b.L, h = pt(st[i], side, 1.1); M.line(h, [h[0], p[1] + (q[1] - p[1]) * t - 4 * Math.max(0.3, mid - low) * t * (1 - t), h[2]], 700); }
      }
      return;
    }
    for (const { q, h, junta } of this._cepas(b)) {
      M.box(q.x, q.g - 1.5, q.z, q.tx, q.tz, 0.7, Math.max(1.2, hw * 0.62), h + 1.5, CONCRETE);
      if (!junta) M.box(q.x, q.y - T - 0.7, q.z, q.tx, q.tz, 0.9, hw * 0.92, 0.7, CONCRETE);
    }
  }
  // Cepas: una cada ~24 m, donde el tablero queda de verdad en el aire. También las usa rio.js para la espuma.
  _cepas(b) {
    const st = this._profile(b); if (b.elev) return [];
    const S = b.style || {}, T = b.foot ? 0.3 : Math.min(2.2, Math.max(0.9, b.L / 26)), out = []; if (b.foot && !S.losa) return out; // las pasarelas colgantes no llevan
    // Junta de un viaducto en pleno cauce: también lleva cepa (la pone el primero de los puentes que se unen).
    for (const [q, k] of [[st[0], this._kj(b.pts[0], b.pts[1])], [st[st.length - 1], this._kj(b.pts[b.pts.length - 2], b.pts[b.pts.length - 1])]]) {
      const l = this.juntas.get(k), h = q.y - T - q.g; if (l.length > 1 && l[0] === b && h >= 0.8) out.push({ q, x: q.x, z: q.z, h, junta: true });
    }
    const piers = this._sinCepas(b) ? 0 : Math.round(b.L / 24) - 1;
    for (let k = 1; k <= piers; k++) {
      const s = (b.L * k) / (piers + 1); let q = st[0]; for (const c of st) if (Math.abs(c.s - s) < Math.abs(q.s - s)) q = c;
      const h = q.y - T - q.g; if (h >= 2.2) out.push({ q, x: q.x, z: q.z, h, junta: false });
    }
    for (const c of out) c.largo = Math.max(1.2, b.hw * 0.62); // medio largo de la cepa, en el sentido del río
    return out;
  }

  // Torre de celosía de doble circuito: cuatro montantes que se cierran hacia arriba, diagonales y tres crucetas.
  _tower(M, t) {
    const hf = this.hf; if (t.y === null) t.y = hf.height(t.x, t.z, true);
    const { x, z, H, dx, dz } = t, y = t.y, nx = -dz, nz = dx, b = H * 0.1, tp = 0.5;
    const corner = (k, f) => { const w = b + (tp - b) * Math.min(1, f / 0.7), ln = (k & 1 ? 1 : -1) * w, ld = (k & 2 ? 1 : -1) * w; return [x + nx * ln + dx * ld, y + H * f - (f === 0 ? 1 : 0), z + nz * ln + dz * ld]; };
    for (let k = 0; k < 4; k++) {
      const f = [(k & 1 ? 1 : -1) * nx + (k & 2 ? 1 : -1) * dx, 0, (k & 1 ? 1 : -1) * nz + (k & 2 ? 1 : -1) * dz];
      M.ribbon(corner(k, 0), corner(k, 0.7), 0.3, f, STEEL); M.ribbon(corner(k, 0.7), corner(k, 1), 0.24, f, STEEL);
      M.line(corner(k, 0), corner(k, 0.7), 6500); M.line(corner(k, 0.7), corner(k, 1), 6500);
    }
    const faces = [[0, 1, [dx, 0, dz]], [1, 3, [nx, 0, nz]], [3, 2, [dx, 0, dz]], [2, 0, [nx, 0, nz]]], LV = 6;
    for (const [a, c, f] of faces) for (let m = 0; m < LV; m++) M.ribbon(corner(m % 2 ? a : c, (m / LV) * 0.7), corner(m % 2 ? c : a, ((m + 1) / LV) * 0.7), 0.14, f, STEEL);
    for (const [f, len] of ARMS) for (const side of [1, -1]) {
      const tip = [x + nx * side * H * len, y + H * f, z + nz * side * H * len], root = [x + nx * side * tp, y + H * f, z + nz * side * tp], low = [root[0], root[1] - H * 0.05, root[2]];
      M.ribbon(root, tip, 0.22, [dx, 0, dz], STEEL); M.ribbon(low, tip, 0.16, [dx, 0, dz], STEEL);
      M.line(root, tip, 6500);
    }
    M.ribbon([x, y + H, z], [x, y + H + 2, z], 0.2, [dx, 0, dz], STEEL);
    // Cables hasta la torre siguiente: seis conductores (colgando de sus aisladores) y el cable de guardia arriba.
    const u = t.next; if (!u) return;
    if (u.y === null) u.y = hf.height(u.x, u.z, true);
    const span = Math.hypot(u.x - x, u.z - z), sag = Math.min(16, span * 0.032), flip = dx * u.dx + dz * u.dz < 0 ? -1 : 1;
    for (const [f, len] of ARMS) for (const side of [1, -1])
      M.wire([x + nx * side * H * len, y + H * f - 1.6, z + nz * side * H * len], [u.x - u.dz * side * flip * u.H * len, u.y + u.H * f - 1.6, u.z + u.dx * side * flip * u.H * len], sag, 3200);
    M.wire([x, y + H + 2, z], [u.x, u.y + u.H + 2, u.z], sag * 0.8, 3200);
  }

  // Tubería a la vista (las de presión de las centrales): sigue la ladera sobre machones de hormigón.
  _pipe(M, p) {
    const hf = this.hf, R = 0.85, pts = [];
    for (let i = 0; i < p.length - 2; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], d = Math.hypot(dx, dz), k = Math.max(1, Math.ceil(d / 9));
      for (let j = i === 0 ? 0 : 1; j <= k; j++) { const x = p[i] + (dx * j) / k, z = p[i + 1] + (dz * j) / k; pts.push([x, hf.height(x, z, true) + R + 0.35, z]); }
    }
    for (let i = 1; i < pts.length - 1; i++) pts[i][1] = Math.max(pts[i][1], (pts[i - 1][1] + pts[i + 1][1]) / 2); // sin quiebres hacia abajo: es un tubo rígido
    M.tube(pts, R, PIPE, 3);
    for (let i = 0; i < pts.length; i += 2) {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
      M.box(pts[i][0], pts[i][1] - R - 2, pts[i][2], (c[0] - a[0]) / l, (c[2] - a[2]) / l, 0.5, R + 0.3, R + 2, CONCRETE);
    }
  }

  // Andarivel: pilones en T cada ~75 m, dos cables y una caseta en cada extremo.
  // Andariveles según su tipo en OpenStreetMap (infra.json, liftKinds): cabina, silla, arrastre, cuerda baja, montacargas.
  // Alto de los postes, separación y asientos o cabinas son los usuales de cada tipo; las plazas vienen de OSM.
  _lift(M, p) {
    const hf = this.hf, T = LIFTS[p.tipo] || LIFTS[1], HM = T.alto, B = T.brazo, masts = [];
    for (let i = 0; i < p.length - 2; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], d = Math.hypot(dx, dz), k = Math.max(1, Math.round(d / T.vano));
      for (let j = i === 0 ? 0 : 1; j <= k; j++) { const x = p[i] + (dx * j) / k, z = p[i + 1] + (dz * j) / k; const piso = hf.height(x, z, true), est = p.tipo === 6 && ESTACIONES.includes(masts.length);
        masts.push({ x, z, piso, est, y: est ? piso + 11.3 - HM : piso, tx: dx / d, tz: dz / d }); } // en la estación el cable baja al andén
    }
    let falta = T.cada / 2; // metros hasta el próximo asiento
    const largo = masts.reduce((s, m, i) => (i ? s + Math.hypot(m.x - masts[i - 1].x, m.z - masts[i - 1].z) : 0), 0);
    let hecho = 0; // metros de línea ya recorridos (solo para los de cantidad fija)
    masts.forEach((m, i) => {
      const end = i === 0 || i === masts.length - 1, at = (s, h) => [m.x - m.tz * s, m.y + h, m.z + m.tx * s];
      if (end && T.caseta) M.box(m.x, m.y - 1, m.z, m.tx, m.tz, T.caseta[0], T.caseta[1], T.caseta[2], [96, 92, 86]);
      if (T.portico) { // arrastre: pórtico de celosía con las patas abiertas
        for (const s of [1, -1]) M.ribbon(at(s * 2.6, -1), at(s * 1.6, HM), 0.22, [m.tx, 0, m.tz], MAST);
        M.ribbon(at(-1.9, HM - 0.2), at(1.9, HM - 0.2), 0.3, [m.tx, 0, m.tz], MAST); M.line(at(-1.7, HM - 1), at(1.7, HM - 1), 1500);
      } else if (m.est) this._estacion(M, m);
      else if (HM > 1) { M.box(m.x, m.y - 1, m.z, m.tx, m.tz, T.poste, T.poste, HM + 1, T.color || MAST); M.box(m.x, m.y + HM - 0.4, m.z, m.tx, m.tz, 0.25, B + 0.2, 0.4, T.color || MAST); }
      const n = masts[i + 1]; if (!n) return;
      const span = Math.hypot(n.x - m.x, n.z - m.z), sag = span * 0.015, ux = (n.x - m.x) / span, uz = (n.z - m.z) / span;
      for (const side of T.lados) M.wire([m.x - m.tz * side * B, m.y + HM - 0.5, m.z + m.tx * side * B], [n.x - n.tz * side * B, n.y + HM - 0.5, n.z + n.tx * side * B], sag, 3200, 4);
      if (!T.cada) return;
      const cuelga = (d, side) => { const t = d / span, cy = m.y + (n.y - m.y) * t + HM - 0.5 - 4 * sag * t * (1 - t); this._asiento(M, p, m.x + ux * d - uz * side * B, cy, m.z + uz * d + ux * side * B, ux * side, uz * side); };
      if (T.total) { // circuito cerrado: ida por un cable y vuelta por el otro, repartidas a distancia pareja
        for (let k = 0; k < T.total; k++) { const q = ((k + 0.5) * 2 * largo) / T.total, side = q <= largo ? 1 : -1, d = Math.min(side > 0 ? q : 2 * largo - q, largo - 0.01) - hecho; if (d >= 0 && d < span) cuelga(d, side); }
        hecho += span; return;
      }
      for (; falta < span; falta += T.cada) for (const side of T.lados) cuelga(falta, side);
      falta -= span;
    });
  }
  // Estación elevada, en volumen simple: columnas, andén, pies derechos y cubierta oscura en dos escalones.
  _estacion(M, m) {
    const caja = (a, s, y, la, an, h, color) => M.box(m.x + m.tx * a - m.tz * s, m.piso + y, m.z + m.tz * a + m.tx * s, m.tx, m.tz, la, an, h, color);
    for (const a of [-12, 12]) for (const s of [-3, 3]) caja(a, s, -1, 0.8, 0.8, 6.8, CONCRETE);
    caja(0, 0, 5.8, 18, 5.5, 0.7, CONCRETE);
    for (const a of [-16, 0, 16]) for (const s of [-5.2, 5.2]) caja(a, s, 6.5, 0.2, 0.2, 4.8, STEEL);
    caja(0, 0, 11.3, 18, 6, 1.4, TECHO); caja(0, 0, 12.7, 17, 3.8, 1, TECHO);
  }
  // Un asiento, cabina o percha colgando del cable en (x, y, z); (ux, uz) es hacia donde avanza.
  _asiento(M, p, x, y, z, ux, uz) {
    const P = (a, h, s) => [x + ux * a - uz * s, y + h, z + uz * a + ux * s];
    const blanca = LIFTS[p.tipo] && LIFTS[p.tipo].cabina;
    if (p.tipo === 0 || blanca) { M.line(P(0, 0, 0), P(0, -1.6, 0), 1200); M.box(x, y - 3.8, z, ux, uz, 0.95, 0.85, 2.2, blanca || CABINA); return; }
    if (p.tipo === 2) { M.line(P(0, 0, 0), P(-0.6, -2.6, 0), 500); return; }
    const w = 0.28 * p.plazas;
    M.line(P(0, 0, 0), P(0, -1.9, 0), 900);
    M.quad(P(0.5, -2.7, -w), P(0.5, -2.7, w), P(0, -2.75, w), P(0, -2.75, -w), ASIENTO); M.quad(P(0, -2.75, -w), P(0, -2.75, w), P(-0.15, -1.9, w), P(-0.15, -1.9, -w), ASIENTO);
  }

  _malla(M) { const it = this._mallaPasos(M); for (;;) { const p = it.next(); if (p.done) return p.value; } }
  // Un atributo por paso: en las celdas grandes, pasar todo de una vez se sale del cuadro.
  *_mallaPasos(M) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); yield;
    g.setAttribute('normal', new THREE.Float32BufferAttribute(M.nrm, 3)); yield;
    g.setAttribute('color', new THREE.Uint8BufferAttribute(M.col, 3, true)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(M.info, 4)); yield;
    g.computeBoundingSphere(); return g;
  }
  _build(key, f) { const it = this._arma(key, f); for (;;) { const p = it.next(); if (p.done) return p.value; } }
  // Lo mismo por pasos: un puente (su perfil o su malla) o una torre a la vez, para que update() lo reparta entre cuadros.
  *_arma(key, f) {
    const cx = Math.floor(key / 8192), cz = key - cx * 8192, ax = (cx + 0.5) * CHUNK, az = (cz + 0.5) * CHUNK, M = new Mesher(ax, az);
    for (const b of f.bridges) if (!b.st) { if (this.elevados) yield* this.elevados.perfil(b, this._base); this._profile(b); yield; }
    // los que se pueden montar sobre cada uno: sus perfiles también van antes de dibujarlo
    if (this.elevados) for (const b of f.bridges) if (b.elev) { yield* this._vecinos(b); yield; }
    for (const b of f.bridges) { const g = this._bridge(M, b); if (g) yield* g; yield; }
    for (const t of f.towers) { this._tower(M, t); yield; }
    for (const p of f.pipes) { this._pipe(M, p); yield; }
    for (const p of f.lifts) { this._lift(M, p); yield; }
    const c = { objects: [], tris: M.pos.length / 9 };
    const place = (o) => { o.position.set(ax, 0, az); o.updateMatrixWorld(); o.matrixAutoUpdate = false; this.group.add(o); c.objects.push(o); };
    if (M.pos.length) place(new THREE.Mesh(yield* this._mallaPasos(M), this.mat));
    if (M.lp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(M.lp, 3)); g.setAttribute('aFade', new THREE.Float32BufferAttribute(M.lf, 1));
      g.computeBoundingSphere(); place(new THREE.LineSegments(g, this.lineMat));
    }
    this.stats.tris += c.tris; this.stats.chunks++;
    return c;
  }

  // Muros de los cauces: de a una celda por cuadro, la más cercana primero.
  _verMuros(cam) {
    const cx = Math.floor(cam.x / MURO), cz = Math.floor(cam.z / MURO), lejos = (k) => { const i = Math.floor(k / 8192); return Math.hypot((i + 0.5) * MURO - cam.x, (k - i * 8192 + 0.5) * MURO - cam.z); };
    let best = null, bd = 800;
    for (let i = cx - 4; i <= cx + 4; i++) for (let j = cz - 4; j <= cz + 4; j++) { const k = i * 8192 + j; if (this.muros.has(k) && !this.muroChunks.has(k) && lejos(k) < bd) { bd = lejos(k); best = k; } }
    if (best !== null) {
      const i = Math.floor(best / 8192), ax = (i + 0.5) * MURO, az = (best - i * 8192 + 0.5) * MURO, M = new Mesher(ax, az); let o = null;
      for (const m of this.muros.get(best)) this._muro(M, m);
      if (M.pos.length) { o = new THREE.Mesh(this._malla(M), this.matMuro); o.position.set(ax, 0, az); o.updateMatrixWorld(); o.matrixAutoUpdate = false; this.group.add(o); }
      this.muroChunks.set(best, o);
    }
    for (const [k, o] of this.muroChunks) if (lejos(k) > 1200) { if (o) { this.group.remove(o); o.geometry.dispose(); } this.muroChunks.delete(k); }
  }

  // Por cuadro: arma (de a una y por pasos, hasta PASO_MS) las celdas cercanas que faltan y suelta las que quedaron lejos.
  update(camera) {
    const cam = camera.position, cx = Math.floor(cam.x / CHUNK), cz = Math.floor(cam.z / CHUNK), R = Math.ceil(BUILD / CHUNK);
    this._verMuros(cam);
    let best = null, bd = BUILD;
    if (!this.armando) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const key = (cx + dx) * 8192 + cz + dz; if (this.chunks.has(key) || !this.features.has(key)) continue;
      const d = Math.hypot((cx + dx + 0.5) * CHUNK - cam.x, (cz + dz + 0.5) * CHUNK - cam.z);
      if (d < bd) { bd = d; best = key; }
    }
    if (best !== null) this.armando = { key: best, it: this._arma(best, this.features.get(best)) };
    if (this.armando) {
      const t0 = performance.now(); let p;
      do p = this.armando.it.next(); while (!p.done && performance.now() - t0 < PASO_MS);
      if (p.done) { this.chunks.set(this.armando.key, p.value); this.armando = null; }
    }
    for (const [key, c] of this.chunks) {
      const kx = Math.floor(key / 8192), kz = key - kx * 8192;
      if (Math.hypot((kx + 0.5) * CHUNK - cam.x, (kz + 0.5) * CHUNK - cam.z) < DROP) continue;
      for (const o of c.objects) { this.group.remove(o); o.geometry.dispose(); }
      this.stats.tris -= c.tris; this.stats.chunks--; this.chunks.delete(key);
    }
  }
}
// Crucetas: [altura, semilargo], ambas como fracción de la altura de la torre.
const ARMS = [[0.72, 0.17], [0.85, 0.21], [0.97, 0.16]];
