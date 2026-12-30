// Santiago visto desde los cerros: el skyline (los edificios reales de 5 pisos o más, data/skyline.json, sobre su huella
// real; ver tools/build_zones.mjs) y los hitos reconocibles, modelados a su tamaño real. Todo va en una sola malla estática
// que se dibuja a cualquier distancia: desde el cerro de Ramón, la Costanera son unos 30 píxeles de alto.
import { menosDe } from './dist.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { CENTROS, dibujarCentro, Solidos } from './centros_ski.js';
import { tipoDe, levanta, TIPOS_GLSL } from './fachadas_tipos.js';
import { APARTE } from './san_jose.js';

export const HITOS = [
  { id: 'costanera', n: 'Gran Torre Costanera', nota: '300 m', lat: -33.4170, lon: -70.6065 },
  { id: 'titanium', n: 'Torre Titanium', nota: '194 m', lat: -33.41317, lon: -70.60377 }, // OSM way 462463899
  { id: 'entel', n: 'Torre Entel', nota: '127 m', lat: -33.444671, lon: -70.656068 }, // OSM: -33.444650, -70.656077; corrida 2,4 m para no meterse en el edificio al que está adosada
  { id: 'telefonica', n: 'Torre Telefónica', nota: '143 m', lat: -33.43703, lon: -70.63225 }, // OSM way 39928382
  { id: 'moneda', n: 'Palacio de La Moneda', nota: '', lat: -33.4430, lon: -70.6537 },
  { id: 'estadio', n: 'Estadio Nacional', nota: '', lat: -33.4645, lon: -70.6106 },
  { id: 'bahai', n: 'Templo Bahá’í', nota: '', lat: -33.47638, lon: -70.51172 }, // OSM way 268450155
  { id: 'virgen', n: 'Virgen del San Cristóbal', nota: '', lat: -33.425299, lon: -70.633165 },
  { id: 'votivo', n: 'Templo Votivo de Maipú', nota: '88 m', lat: -33.5108, lon: -70.76616 }, // OSM way 175940910
];

// Caras que no se mandan (ver _caras): cuánto se puede mover la cámara, en planta y en altura, sin rehacer las listas (m).
const PASO = 25, PASO_Y = 2, PASO_MAX = 400, PASO_Y_MAX = 100; // volando crecen: rehacerlas toma unos 3 ms y así son a lo más dos por segundo
const CUPO = 6000; // triángulos que caben en la lista de lo que está al lado
const CERCA = 35; // m: las caras a menos de esto (más PASO) se dibujan aparte, con la profundidad por píxel (ver COMMON_VERT)
const BAJO_BASE = 800; // m: hasta aquí, desde más abajo de su base un edificio (en ladera) podría mostrar el interior

// Huellas en L o con patio que, hechas rectángulo, pisan una calle de autos (Américo Vespucio, La Dehesa, Pérez Freire…): se ven, pero no chocan, para no taparla.
const PISAN_CALLE = new Set(['3177,48918', '3169,48979', '12874,46696', '12433,44693', '14823,43628', '13982,47053', '14025,47048', '14096,38604', '15972,54709', '16236,41764', '16101,41806', '17672,41282', '26358,34099']);

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
attribute vec3 aInfo; // u a lo largo del muro (m), altura sobre la base (m), tipo: 0 hormigón, 1 vidrio, 2 liso; de 2048 en adelante, un tipo de fachadas_tipos.js (u va en paños)
uniform vec3 uAnchorRel;
varying vec3 vRel, vN, vCol, vInfo;
flat varying float vCod;
void main() {
  vCod = aInfo.z;
  vRel = position + uAnchorRel; vN = normal; vCol = color; vInfo = aInfo;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform float uCamY, uNight;
varying vec3 vRel, vN, vCol, vInfo;
flat varying float vCod;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${TIPOS_GLSL}
void main() {
  HONDURA
  vec3 N = normalize(vN);
  float dist = length(vRel);
  vec3 V = vRel / dist, col = vCol;
  float wall = step(abs(N.y), 0.5), lit = 0.0, sol = 1.0;
  if (vCod > 1000.0) fachadaTipo(vInfo.xy, vCod, V, normalize(vN), col, N, sol, lit);
  else if (vCod < 1.5) {
    // Fachada: pisos de 3,1 m y módulos de 3 m. Hormigón: ventanas recortadas en el muro, cada una con su cortina o su
    // reflejo; vidrio: muro cortina de perfiles delgados que refleja el cielo. La planta baja es zócalo. De lejos se promedia sola.
    vec2 cell = vec2(vInfo.x / 3.0, vInfo.y / 3.1), f = fract(cell);
    float aa = clamp(1.0 - fwidth(cell.y) * 1.5, 0.0, 1.0), glass = step(0.5, vInfo.z), rnd = hash(floor(cell));
    float fres = 0.25 + 0.75 * pow(1.0 - max(dot(-V, N), 0.0), 3.0), upper = step(3.4, vInfo.y);
    vec3 refl = skyColor(reflect(V, N));
    float punched = step(0.36, f.y) * step(f.y, 0.84) * step(0.16, f.x) * step(f.x, 0.84);
    float win = mix(punched, step(0.07, f.y) * step(0.04, f.x), glass) * wall * upper;
    vec3 pane = mix(col * 0.3 + refl * 0.22 * fres, refl * (0.28 + 0.5 * fres) + col * 0.4, glass) * (0.75 + 0.5 * rnd);
    col *= (1.0 - 0.3 * (1.0 - upper) * wall) * (0.93 + 0.14 * hash(floor(vInfo.xy / vec2(15.0, 3.1)) + 7.0)); // zócalo y paños desiguales
    col = mix(col, pane, win * mix(0.5, 1.0, aa));
    lit = step(0.62, rnd) * win; // al caer la tarde se prenden algunas
  }
  // Nieve en los techos: misma regla que las casas (props.js).
  col = mix(col, vec3(0.62, 0.66, 0.72), 0.85 * smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + uCamY) * smoothstep(0.5, 0.8, N.y));
  float ndl = max(dot(N, uSunDir), 0.0) * sol * sombraDe(vRel + N * 0.8);
  // Las caras sin sol directo reciben luz del cielo (azulada) más el rebote cálido del suelo iluminado.
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.45) * (0.6 + 0.4 * N.y);
  vec3 c = col * (uSunColor * ndl + amb + uSunColor * vec3(1.0, 0.92, 0.8) * 0.11 * max(uSunDir.y, 0.0) * (1.0 - 0.5 * N.y));
  c += vec3(1.0, 0.72, 0.38) * lit * uNight * 0.9;
  c = applyFog(c, uCamY, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Builder {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.info = []; }
  quad(a, b, c, d, n, color, kind, u0, u1, v0, v1) { // a,b abajo; d,c arriba (sentido antihorario visto desde fuera)
    const P = [a, b, c, a, c, d], U = [u0, u1, u1, u0, u1, u0], V = [v0, v0, v1, v0, v1, v1];
    for (let i = 0; i < 6; i++) { this.pos.push(...P[i]); this.nrm.push(...n); this.col.push(...color); this.info.push(U[i], V[i], kind); }
  }
  // Prisma de base poligonal (n lados) que puede afinarse hacia arriba. rot en radianes; (sx, sz) estira la planta.
  prism(x, y, z, r0, r1, h, n, rot, color, kind, sx = 1, sz = 1, roof = color) {
    const co = Math.cos(rot), si = Math.sin(rot);
    const ring = (r, yy) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / n, lx = Math.sin(a) * r * sx, lz = Math.cos(a) * r * sz;
      return [x + lx * co + lz * si, yy, z - lx * si + lz * co];
    });
    const lo = ring(r0, y), hi = ring(r1, y + h);
    let u = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = lo[j][0] - lo[i][0], ez = lo[j][2] - lo[i][2], len = Math.hypot(ex, ez);
      const nn = new THREE.Vector3(ez, (r0 - r1) / h * len, -ex).normalize();
      // la normal debe apuntar hacia afuera del eje
      if (nn.x * (lo[i][0] + lo[j][0] - 2 * x) + nn.z * (lo[i][2] + lo[j][2] - 2 * z) < 0) nn.multiplyScalar(-1);
      this.quad(lo[i], lo[j], hi[j], hi[i], [nn.x, nn.y, nn.z], color, kind, u, u + len, 0, h);
      u += len;
    }
    for (let i = 1; i < n - 1; i++) for (const p of [hi[0], hi[i], hi[i + 1]]) { this.pos.push(...p); this.nrm.push(0, 1, 0); this.col.push(...roof); this.info.push(0, 0, 2); }
  }
  box(x, y, z, w, d, h, rot, color, kind, roof) { this.prism(x, y, z, Math.SQRT1_2, Math.SQRT1_2, h, 4, rot, color, kind, w, d, roof); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 3));
    return g;
  }
}

export class City {
  constructor({ hf, manifest, env, skyline, urban, sinEstadio }) {
    const m = manifest, X = (lon) => (lon - m.core.west) * m.mPerDegLon, Z = (lat) => (m.core.north - lat) * m.mPerDegLat;
    const ax = (this.ax = X(-70.63)), az = (this.az = Z(-33.45)); // ancla: los vértices van relativos al centro de Santiago
    const B = new Builder(), ground = (x, z) => hf.base(x, z) - 1.5;
    let seed = 20261120; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const CONCRETE = [[0.36, 0.34, 0.31], [0.30, 0.29, 0.28], [0.40, 0.37, 0.32], [0.27, 0.25, 0.23]], GLASS = [[0.10, 0.15, 0.19], [0.13, 0.17, 0.18], [0.09, 0.12, 0.16]], ROOF = [0.16, 0.16, 0.17];

    // --- skyline: cada edificio alto sobre su huella real, con sus pisos (OSM) o un estimado en los barrios de torres
    this.towers = []; this.edificios = []; // lo que se dibuja de cada torre, para altura_viva.js
    const centros = CENTROS.map((e) => dibujarCentro(B, e, { X, Z, ax, az, suelo: (x, z) => hf.base(x, z) }));
    for (const c of centros) this.towers.push(c.x, c.z, c.r);
    this.abiertos = B.pos.length / 3; // hasta aquí, centros de esquí: aleros y balcones abiertos que se ven por los dos lados
    const bloques = centros.flatMap((c) => c.bloques); // para que no se atraviesen (main.js)
    for (const [x, z, L, W, a, floors] of skyline || []) {
      if (urban && urban.dentro(x, z)) continue; // ahí los edificios los dibuja urban.js, con su huella completa
      if (HITOS.some((k) => Math.hypot(X(k.lon) - x, Z(k.lat) - z) < 45)) continue; // los hitos tienen su propio modelo
      if (centros.some((c) => Math.hypot(c.x - x, c.z - z) < 3)) continue; // hoteles y torres de los centros de esquí: centros_ski.js
      const r = ((Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0) / 4294967296, isGlass = floors > 12 && r < 0.45;
      const T = tipoDe(x, z, L, W, floors); let azotea = null; // fachada según su tipo
      // box() usa (w, d) como semiejes del cuadrado unitario girado: la huella va con su rumbo real.
      if (T) azotea = levanta(B, x - ax, ground(x, z), z - az, L, W, floors, -a / 1000, T);
      else B.box(x - ax, ground(x, z), z - az, L, W, floors * 3.1 + 1.5, -a / 1000, (isGlass ? GLASS : CONCRETE)[Math.floor(r * 97) % (isGlass ? 3 : 4)], isGlass ? 1 : 0, ROOF);
      this.towers.push(x, z, Math.max(L, W) * 0.6);
      if (T) this.edificios.push({ x, z, L, W, giro: -a / 1000, pisos: floors, y0: ground(x, z), T, azotea: azotea && { x: azotea.x + ax, z: azotea.z + az, l: azotea.l, w: azotea.w, y: azotea.y } });
      if (PISAN_CALLE.has(x + ',' + z)) continue;
      const co = Math.cos(a / 1000), si = Math.sin(a / 1000), y = ground(x, z) + floors * 3.1 + 1.5; // la misma caja, para chocar y posarse
      bloques.push({ x, z, nt: [co, si], ns: [-si, co], S: W / 2, vuelo: 0, izq: 0, der: 0, T: [[-L / 2, y], [L / 2, y]] });
      if (azotea) bloques.push({ x: azotea.x + ax, z: azotea.z + az, nt: [co, si], ns: [-si, co], S: azotea.w / 2, vuelo: 0, izq: 0, der: 0, T: [[-azotea.l / 2, azotea.y], [azotea.l / 2, azotea.y]] });
    }

    // Dónde hay torres, en cajas de a lo más 8 km: con un solo punto de referencia se escondían las de otras ciudades (Rancagua).
    const cajas = new Map();
    for (let i = 0; i < this.towers.length; i += 3) {
      const x = this.towers[i], z = this.towers[i + 1], k = Math.floor(x / 8000) * 4096 + Math.floor(z / 8000), c = cajas.get(k);
      if (!c) cajas.set(k, [x, z, x, z]); else { c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], z); c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], z); }
    }
    this.cajas = [...cajas.values()];

    // --- hitos, a escala real
    const at = (id) => { const h = HITOS.find((k) => k.id === id), x = X(h.lon), z = Z(h.lat); return [x - ax, ground(x, z), z - az, h, x, z]; };
    // Hitos puestos sobre su huella de OSM. Cuerpo de (w, d) metros con el eje w a `az` grados (0 = oriente, 90 = sur) y centro a
    // (du, dv) del punto del hito. Llega hasta el terreno más bajo de sus esquinas y choca igual que se ve (Solidos).
    this.huellas = []; // plantas que no pueden compartir lugar con las casas de la zona (sinCasas, main.js)
    const cuerpo = (id, du, dv, w, d, alto, az, color, tipo, { desde = 0, choca = true, casas = true, techo = ROOF } = {}) => {
      const [hx, y, hz, , mx, mz] = at(id), a = (az * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), nt = [co, si], ns = [-si, co], cx = mx + du, cz = mz + dv;
      let y0 = y + desde;
      if (!desde) for (const i of [-1, 1]) for (const j of [-1, 1]) y0 = Math.min(y0, ground(cx + (co * w * i - si * d * j) / 2, cz + (si * w * i + co * d * j) / 2));
      B.box(hx + du, y0, hz + dv, w, d, y + alto - y0, -a, color, tipo, techo);
      if (choca) bloques.push({ x: cx, z: cz, nt, ns, S: d / 2, vuelo: 0, izq: 0, der: 0, T: [[-w / 2, y + alto], [w / 2, y + alto]] });
      if (casas && !desde) this.huellas.push({ x: cx, z: cz, tx: co, tz: si, largo: w / 2, ancho: d / 2 });
    };
    let [x, y, z, h] = at('costanera'); // torre de vidrio que se afina: 300 m, la más alta de Sudamérica (con hitos.js, la dibuja él)
    if (!sinEstadio) B.prism(x, y, z, 33, 23, 262, 4, 0.5, [0.11, 0.17, 0.22], 1); if (!sinEstadio) B.prism(x, y + 262, z, 23, 17, 38, 4, 0.5, [0.16, 0.22, 0.27], 1); h.top = y + 300;
    [x, y, z, h] = at('titanium'); B.prism(x, y, z, 31, 31, 190, 10, -1.85, [0.09, 0.13, 0.19], 1, 1, 0.69); h.top = y + 194;
    [x, y, z, h] = at('entel'); // fuste de hormigón, plataformas de antenas y mástil
    B.prism(x, y, z, 6.5, 5.5, 88, 12, 0, [0.42, 0.41, 0.39], 2); B.prism(x, y + 88, z, 11, 11, 14, 12, 0, [0.30, 0.30, 0.31], 0); B.prism(x, y + 102, z, 4.5, 3, 14, 12, 0, [0.42, 0.41, 0.39], 2); B.prism(x, y + 116, z, 0.9, 0.5, 11, 6, 0, [0.5, 0.15, 0.12], 2); h.top = y + 127;
    [x, y, z, h] = at('telefonica'); // el "celular" de Plaza Baquedano: las partes de OSM con su alto (torre 122 y 143 m, cuerpo bajo 38 m)
    const PLACA = [0.30, 0.32, 0.35];
    cuerpo('telefonica', -36.1, 3.1, 51.3, 29.3, 122, 158, PLACA, 2); cuerpo('telefonica', -37, 0.9, 47, 24, 143, 158, PLACA, 2, { casas: false });
    cuerpo('telefonica', -41.7, -10.8, 34, 1.4, 137, 158, [0.10, 0.14, 0.19], 1, { desde: 8, choca: false }); // vidrio que mira al río
    cuerpo('telefonica', 19.9, -19.2, 69.5, 37.9, 38, 158, PLACA, 0);
    cuerpo('telefonica', 13.7, 9.8, 102.7, 20.8, 7.7, 158, [0.36, 0.36, 0.37], 0); // OSM no da alto: dos pisos, supuesto
    cuerpo('telefonica', -44.5, 35.7, 24.7, 16.6, 20.1, 158, PLACA, 0); h.top = y + 143; h.wx = X(h.lon) - 36.1; h.wz = Z(h.lat) + 3.1; // el nombre va sobre la torre
    [x, y, z, h] = at('moneda'); if (!(urban && urban.dentro(X(h.lon), Z(h.lat)))) B.box(x, y, z, 112, 96, 15, 0.07, [0.52, 0.50, 0.45], 0, [0.30, 0.29, 0.27]); h.top = y + 15;
    [x, y, z, h] = at('estadio'); // coliseo elíptico: graderías como anillo de prismas y la cancha al centro (con hitos.js, lo dibuja él)
    if (!sinEstadio) for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; B.box(x + Math.sin(a) * 118, y, z + Math.cos(a) * 142, 30, 26, 22, a, [0.40, 0.39, 0.37], 2, [0.30, 0.30, 0.32]); }
    if (!sinEstadio) B.box(x, y + 1.6, z, 70, 106, 0.4, 0, [0.07, 0.17, 0.05], 2, [0.07, 0.17, 0.05]);
    h.top = y + 22;
    [x, y, z, h] = at('bahai'); { // nueve velas: 32 m de planta en OSM, unos 30 de alto; panza baja y remate cerrado, como en las fotos
      const P = [[0, 13], [3, 14.6], [9, 16.3], [15, 15.6], [21, 12.6], [26, 8], [30, 2.6], [31, 0.3]], cx = X(h.lon), cz = Z(h.lat); let y0 = y;
      for (let i = 0; i < 9; i++) y0 = Math.min(y0, ground(cx + Math.sin(i * 0.698) * 15, cz + Math.cos(i * 0.698) * 15));
      for (let i = 1; i < P.length; i++) { const b = i === 1 ? y0 : y + P[i - 1][0]; B.prism(x, b, z, P[i - 1][1], P[i][1], y + P[i][0] - b, 9, 0, [0.62, 0.62, 0.60], 2); }
      const alto = (r) => { let i = 3; while (i < P.length - 1 && P[i][1] > r) i++; const [h0, r0] = P[i - 1], [h1, r1] = P[i]; return y + h0 + (h1 - h0) * Math.min(1, Math.max(0, (r0 - r) / (r0 - r1))); };
      for (let i = -8; i < 8; i++) { const s = (i + 0.5) * 2, L = Math.sqrt(Math.max(0, 16.2 ** 2 - s * s)), T = []; for (let k = 0; k <= 10; k++) { const t = L * (k / 5 - 1); T.push([t, alto(Math.hypot(s, t))]); } bloques.push({ x: cx, z: cz + s, nt: [1, 0], ns: [0, 1], S: 1, vuelo: 0, izq: 0, der: 0, T }); }
      this.huellas.push({ x: cx, z: cz, tx: 1, tz: 0, largo: 14, ancho: 14 }); h.top = y + 31;
    }
    {
      // Virgen de la Inmaculada Concepción (1908): estatua de 14 m sobre pedestal de 8,3 m, en su planta de OSM. La cota 857 es la de su
      // terraza en el relieve fino (cerros.js); el pedestal baja más, porque de lejos solo está el DEM.
      const hh = HITOS.find((k) => k.id === 'virgen'), vx = X(hh.lon) - ax, vz = Z(hh.lat) - az, y0 = Math.max(857, hf.base(X(hh.lon), Z(hh.lat))), P = [0.60, 0.58, 0.53], E = [0.74, 0.74, 0.72], y = y0 + 8.3;
      B.prism(vx, y0 - 9, vz, 4.2, 3.6, 10.2, 12, 0, P, 2); B.prism(vx, y0 + 1.2, vz, 3.1, 2.5, 6.3, 12, 0, P, 2); B.prism(vx, y0 + 7.5, vz, 2.9, 2.9, 0.8, 12, 0, P, 2);
      B.prism(vx, y, vz, 1.95, 1.35, 5.6, 12, 0, E, 2, 1, 0.85); B.prism(vx, y + 5.6, vz, 1.35, 1.5, 3.6, 12, 0, E, 2, 1, 0.75); B.prism(vx, y + 9.2, vz, 1.5, 0.6, 1.9, 12, 0, E, 2, 1, 0.7); B.prism(vx, y + 11.1, vz, 0.62, 0.78, 1.2, 10, 0, E, 2); B.prism(vx, y + 12.3, vz, 0.78, 0.2, 1.1, 10, 0, E, 2);
      for (const s of [-1, 1]) { B.box(vx + s * 1.9, y + 7.9, vz + 0.5, 1.7, 0.75, 0.75, 0, E, 2); B.box(vx + s * 2.8, y + 8.1, vz + 0.95, 0.75, 1.1, 0.6, 0, E, 2); B.box(vx + s * 1.75, y + 5.2, vz + 0.4, 0.9, 0.7, 3, 0, E, 2); } // brazos abiertos y manto
      hh.top = y + 14;
    }
    [x, y, z, h] = at('votivo'); { // la fachada mira al oriente; anchos y altos escalados de las fotos de frente, el fondo de la nave es supuesto
      const PIEDRA = [0.56, 0.50, 0.40], V = (...p) => cuerpo('votivo', ...p), techo = [0.36, 0.35, 0.33];
      V(13, 0, 24, 62, 19, -2, PIEDRA, 2, { techo }); V(-8, 1, 58, 42, 26, -2, PIEDRA, 2, { techo }); V(10, 0, 22, 50, 35, -2, PIEDRA, 2, { techo }); V(13, 0, 25, 37, 41, -2, PIEDRA, 2, { techo });
      V(15, 0, 24, 28, 66, -2, PIEDRA, 2, { techo }); V(27.2, -0.4, 0.8, 12.5, 57, -2, [0.30, 0.29, 0.27], 2, { desde: 24, choca: false }); // vitral
      V(15, 0, 13.5, 13.5, 78, -2, PIEDRA, 2, { techo: [0.22, 0.27, 0.25] });
      B.prism(x + 15, y + 78, z, 7, 1.2, 5, 8, 0, [0.22, 0.27, 0.25], 2); B.box(x + 15, y + 83, z, 0.5, 0.5, 5, 0.04, [0.2, 0.2, 0.2], 2); B.box(x + 15, y + 85.6, z, 0.5, 3, 0.5, 0.04, [0.2, 0.2, 0.2], 2);
      this.huellas.push({ x: X(h.lon) + 95, z: Z(h.lat), tx: 1, tz: 0, largo: 52, ancho: 42 }); // la explanada: en las fotos no hay casas frente al templo
      h.top = y + 88; h.wx = X(h.lon) + 15;
    }
    // El edificio de tres pisos de San José lo dibuja props.js; aquí gana techo y muros también para el que vuela.
    for (const [x, z, L, W, r, p] of APARTE) if (p > 2) { const co = Math.cos(r), si = Math.sin(r), y = hf.base(x, z) - 0.2 + p * 2.9; bloques.push({ x, z, nt: [co, si], ns: [-si, co], S: W / 2, vuelo: 0, izq: 0, der: 0, T: [[-L / 2, y], [L / 2, y]] }); }
    this.solidos = new Solidos(bloques);
    for (const k of HITOS) { k.x = k.wx ?? X(k.lon); k.z = k.wz ?? Z(k.lat); }

    this.uniforms = { ...env, uAnchorRel: { value: new THREE.Vector3() }, uCamY: { value: 0 }, uNight: { value: 0 } };
    this.mesh = new THREE.Mesh(B.geometry(), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.position.set(ax, 0, az); this.mesh.updateMatrixWorld(); this._trozos();
    this.tris = B.pos.length / 9;
  }
  // Los mismos triángulos repartidos en cuadros de 8 km. Comparten los búferes: cada cuadro es una malla con su lista de vértices, y se dibuja solo si se ve.
  // La lista apunta una sola vez a los vértices repetidos (las dos esquinas que comparten los triángulos de cada cara), así la
  // tarjeta los calcula una vez: un tercio menos de vértices, la misma imagen.
  _trozos() {
    const g = this.mesh.geometry, P = g.attributes.position, L = 8000, por = new Map(), v = new THREE.Vector3();
    const datos = Object.values(g.attributes).map((a) => a.array), igual = new Uint32Array(P.count); // el primer vértice idéntico a cada uno
    for (let i = 0; i < P.count; i++) {
      igual[i] = i;
      for (let j = i - 1; j >= 0 && j >= i - 6; j--) if (datos.every((a) => a[3 * i] === a[3 * j] && a[3 * i + 1] === a[3 * j + 1] && a[3 * i + 2] === a[3 * j + 2])) { igual[i] = igual[j]; break; }
    }
    for (let i = 0; i < P.count; i += 3) { const k = Math.floor(P.getX(i) / L) * 4096 + Math.floor(P.getZ(i) / L); let l = por.get(k); if (!l) por.set(k, (l = [])); l.push(igual[i], igual[i + 1], igual[i + 2]); }
    for (const l of por.values()) {
      const q = new THREE.BufferGeometry(), caja = new THREE.Box3(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
      for (const i of l) caja.expandByPoint(v.fromBufferAttribute(P, i));
      q.boundingSphere = caja.getBoundingSphere(new THREE.Sphere()); q.setIndex(new THREE.BufferAttribute(new Uint32Array(l), 1));
      q.index.setUsage(THREE.DynamicDrawUsage);
      const m = new THREE.Mesh(q, this.mesh.material); this.mesh.add(m); m.updateMatrixWorld(); m.matrixAutoUpdate = false;
      m.userData = { todo: new Uint32Array(l), planos: this._planos(P.array, g.attributes.normal.array, l) };
    }
    this.trozos = [...this.mesh.children]; this.cerca = null;
    this.desde = new THREE.Vector3(0, -1e9, 0); // dónde estaba la cámara al armar las listas
    this.paso = PASO; this.pasoY = PASO_Y; this._hecha = -1e9;
    g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1e9, 0), 0); // la malla completa queda de dueña de los datos (sombras.js los lee) y no se dibuja
  }
  // El material de lo que está al lado: main.js lo compila sin esperarlo y después lo pone.
  profunda() { return (this._honda ||= new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })); }
  ponProfunda() {
    const g = new THREE.BufferGeometry(), A = this.mesh.geometry.attributes; for (const k in A) g.setAttribute(k, A[k]);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(CUPO * 3), 1)); g.index.setUsage(THREE.DynamicDrawUsage); g.setDrawRange(0, 0);
    const m = (this.cerca = new THREE.Mesh(g, this.profunda())); m.frustumCulled = false; m.visible = false; this.mesh.add(m); m.updateMatrixWorld(); m.matrixAutoUpdate = false;
    this.desde.y = -1e9; // se arman de nuevo las listas
  }
  // Por cada triángulo: su plano (normal hacia afuera y distancia), la altura de su punto más bajo, un punto en planta y hasta dónde llega desde él.
  _planos(P, N, l) {
    const out = new Float32Array((l.length / 3) * 8);
    for (let t = 0, o = 0; t < l.length; t += 3, o += 8) {
      const a = 3 * l[t], b = 3 * l[t + 1], c = 3 * l[t + 2];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const m = (Math.hypot(nx, ny, nz) || 1) * (nx * N[a] + ny * N[a + 1] + nz * N[a + 2] < 0 ? -1 : 1);
      nx /= m; ny /= m; nz /= m;
      out[o] = nx; out[o + 1] = ny; out[o + 2] = nz; out[o + 3] = nx * P[a] + ny * P[a + 1] + nz * P[a + 2];
      out[o + 4] = l[t] < this.abiertos ? Infinity : Math.min(P[a + 1], P[b + 1], P[c + 1]);
      out[o + 5] = P[a]; out[o + 6] = P[a + 2]; out[o + 7] = Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz));
    }
    return out;
  }
  // No se mandan las caras que miran para el otro lado. Los edificios son cerrados salvo por abajo, así que desde
  // fuera una cara de espaldas siempre queda tapada: por las de frente o, mirando desde más abajo de la base, por el
  // terreno (lo que de cerca no está asegurado en una ladera, y ahí se mandan igual).
  // Los márgenes hacen que la lista siga sirviendo mientras la cámara se mueva menos que paso y pasoY.
  _caras(c) {
    const x = c.x - this.ax, y = c.y, z = c.z - this.az, { paso, pasoY, cerca } = this, lejos = -(paso + pasoY);
    const R = cerca && paso <= PASO ? CERCA + PASO : -1e9, junto = cerca && cerca.geometry.index.array; let nj = 0; // viajando rápido no hay nada al lado
    for (const m of this.trozos) {
      const { todo, planos } = m.userData, idx = m.geometry.index, a = idx.array;
      let n = 0;
      for (let t = 0, o = 0; t < todo.length; t += 3, o += 8) {
        const base = planos[o + 4];
        if (planos[o] * x + planos[o + 1] * y + planos[o + 2] * z - planos[o + 3] < lejos && base < Infinity
          && (y > base + pasoY || Math.abs(planos[o + 5] - x) + Math.abs(planos[o + 6] - z) > BAJO_BASE + paso)) continue;
        if (R > 0 && nj < CUPO * 3 && menosDe(planos[o + 5] - x, planos[o + 6] - z, R + planos[o + 7]) && Math.abs(planos[o] * x + planos[o + 1] * y + planos[o + 2] * z - planos[o + 3]) < R) { junto[nj++] = todo[t]; junto[nj++] = todo[t + 1]; junto[nj++] = todo[t + 2]; continue; }
        a[n++] = todo[t]; a[n++] = todo[t + 1]; a[n++] = todo[t + 2];
      }
      m.geometry.setDrawRange(0, n); m.visible = n > 0;
      idx.clearUpdateRanges(); idx.addUpdateRange(0, n); idx.needsUpdate = true;
    }
    if (cerca) { const idx = cerca.geometry.index; cerca.geometry.setDrawRange(0, nj); cerca.visible = nj > 0; idx.clearUpdateRanges(); idx.addUpdateRange(0, nj); idx.needsUpdate = true; }
    this.desde.copy(c);
  }
  update(camera, sunElevation) {
    this.uniforms.uAnchorRel.value.set(this.ax - camera.position.x, -camera.position.y, this.az - camera.position.z);
    this.uniforms.uCamY.value = camera.position.y;
    this.uniforms.uNight.value = Math.min(1, Math.max(0, (9 - sunElevation) / 11));
    // A más de 60 km las torres son subpíxel: no vale la pena mandarlas a la GPU. La malla es una sola, así que se dibuja
    // si la cámara está a menos de eso del centro de Santiago (donde están los hitos) o de cualquier grupo de torres.
    const { x, z } = camera.position;
    this.mesh.visible = Math.hypot(x - this.ax, z - this.az) < 60000
      || this.cajas.some(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < 60000);
    if (!this.mesh.visible) return;
    const d = this.desde, h = Math.hypot(x - d.x, z - d.z), v = Math.abs(camera.position.y - d.y), ahora = performance.now(), seg = Math.max(0.02, (ahora - this._hecha) / 1000);
    if (h > this.paso || v > this.pasoY || (seg > 1 && (this.paso > PASO || this.pasoY > PASO_Y))) { // medio segundo de viaje; al detenerse, vuelven a lo justo
      this.paso = Math.min(PASO_MAX, Math.max(PASO, (h / seg) * 0.5)); this.pasoY = Math.min(PASO_Y_MAX, Math.max(PASO_Y, (v / seg) * 0.5)); this._hecha = ahora;
      this._caras(camera.position);
    }
  }
}
