// Postes de hormigón con brazo y luminaria, y sus cables, en las calles de la ciudad. roadside.js entrega los tramos de
// calle de cada celda, en orden; aquí se encadenan los que siguen uno a otro, se camina la calle y se pone un poste cada
// 36 m, siempre en un sitio libre (ni calzada, ni casa, ni torre): si no lo hay, se avanza de a 4 m hasta encontrarlo. Los
// cables van de poste a poste; donde el vano sería demasiado largo, no hay cable. Todo se dibuja con instancias, en trozos
// de 512 m que se apagan fuera de la vista.
// Como en las fotos: arriba la media tensión (solo en algunas calles), al medio la baja tensión, abajo el atado negro de
// telecomunicaciones; acometidas a las casas, rollos colgando y cruces en las esquinas. Donde hay muchas torres juntas el
// tendido va soterrado y quedan solo faroles metálicos; lo mismo al lado de autopistas y vías troncales (en las fotos no hay
// cables ahí). Los hilos que van juntos son un solo haz: una cinta que dibuja cada hilo en el sombreador, sin triángulos de más.
// Supuestos, sorteados con semilla fija por posición: cuántos hilos lleva cada manzana (en 18 fotos con tendido: 7 muy
// cargado, 6 medio y 5 liviano; liviano donde hay 4 torres o más cerca), su flecha y sus acometidas.
import { pideDespues } from './boton.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { CELL } from './overlay.js';
import * as T from './tendido.js'; // el tendido santiaguino; ?tendido=0 lo apaga

const PASO = 36, ANTES = 3, AVANCE = 4, OTRO_LADO = 44, VANO = 62, JUNTO = 14; // m: separación, cuánto antes se empieza a buscar, avance, desde dónde se acepta el lado del frente, vano máximo, poste que se comparte
const TROZO = 512, VE_POSTE = 900, VE_CABLE = 430, VE_HALO = 1500;
const ALTO = 11.4, BAJO = 8.9, BRAZO_Y = 8.05; // m: poste de avenida (con cruceta), de calle, y arranque del brazo
const AVENIDA = 7, ALZA = 1.3; // m de medio ancho desde el que la calle lleva además farol de avenida, y cuánto más alto es
const VANO_CAMPO = 100; // m: vano máximo en calles de campo
const AUTO = 30; // m a la redonda de una autopista o troncal sin cables
const TORRES_R = 200, TORRES_N = 11, ESQUINA = 30; // m y número de torres (5 pisos o más) alrededor desde el que va soterrado; alcance del cruce en esquinas
const TRAFO = 1, ROLLO = 2, FAROL = 4, GRANDE = 8; // marcas del poste (iB.w)
const azar = T.azar;

// --- el poste tipo: x a lo largo de la calle, z hacia la calzada. aT: 0 fijo, 1 altura en fracción del poste, 2 altura desde
// la punta y solo en los altos, 3 transformador, 4 brazo (z en fracción de su largo), 5 luminaria (z desde la punta), 6 su vidrio,
// 7 rollo de cable sobrante
function plantilla() {
  const pos = [], nrm = [], t = [];
  const cara = (a, b, c, d, n, k) => { for (const [v, q] of [a, b, c, a, c, d]) { pos.push(...v); nrm.push(...n); t.push(q === undefined ? k : q); } };
  // Prisma entre dos rectángulos: centro y medios lados abajo (o en el arranque) y arriba (o en la punta).
  const tronco = (y0, a0, b0, y1, a1, b1, k0, k1) => {
    const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4], n = [(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2];
      cara([[p[0] * a0, y0, p[1] * b0], k0], [[q[0] * a0, y0, q[1] * b0], k0], [[q[0] * a1, y1, q[1] * b1], k1], [[p[0] * a1, y1, p[1] * b1], k1], n); }
    cara([[-a1, y1, -b1], k1], [[a1, y1, -b1], k1], [[a1, y1, b1], k1], [[-a1, y1, b1], k1], [0, 1, 0]);
  };
  const caja = (cx, cy, cz, sx, sy, sz, k, dy = 0, abajo = k) => { // dy: cuánto sube entre la cara de atrás y la de adelante
    const X = [cx - sx / 2, cx + sx / 2], Z = [cz - sz / 2, cz + sz / 2], P = (i, j, l) => [[X[i], cy + (j - 0.5) * sy + (l - 0.5) * dy, Z[l]]];
    cara(P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1), [-1, 0, 0], k); cara(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1), [1, 0, 0], k);
    cara(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1), [0, 1, 0], k); cara(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), [0, -1, 0], abajo);
    cara(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0), [0, 0, -1], k); cara(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), [0, 0, 1], k);
  };
  tronco(-0.4, 0.15, 0.19, 1, 0.085, 0.105, 0, 1);
  const aro = (y, h, a, b) => { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const p = e[i], q = e[(i + 1) % 4], P = (o, k) => [[o[0] * a, y + k, o[1] * b], 2.5]; cara(P(p, -h), P(q, -h), P(q, h), P(p, h), [(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2]); } }; // cuatro lados, sin tapas
  if (T.TENDIDO) { aro(6.02, 0.045, 0.125, 0.155); aro(7.45, 0.34, 0.06, 0.2); } // abrazadera del manojo y soporte de la baja tensión
  caja(0, BRAZO_Y + 0.42, 0.5, 0.06, 0.07, 1, 4, 0.84);          // brazo, algo levantado
  caja(0, BRAZO_Y + 0.88, 0.28, 0.26, 0.09, 0.62, 5, 0.04, 6);  // luminaria plana, con el vidrio abajo
  caja(0, -0.28, 0, 0.09, 0.11, 1.9, 2);                        // cruceta de la media tensión
  for (const z of [-0.85, 0, 0.85]) if (T.TENDIDO) { // aisladores: cuatro caras, sin tapas
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const P = (u, v) => [[0.04 * a - 0.04 * b * u, v, z + 0.04 * b + 0.04 * a * u], 2]; cara(P(-1, -0.23), P(1, -0.23), P(1, -0.03), P(-1, -0.03), [a, 0, b]); }
  } else caja(0, -0.13, z, 0.07, 0.2, 0.07, 2);
  caja(0.42, 8.7, 0, 0.56, 1.0, 0.62, 3);                       // transformador, sobre la baja tensión
  for (let i = 0, N = T.TENDIDO ? 6 : 8; i < N; i++) { // rollo: un aro de cable colgando junto al atado de abajo, a lo largo de la calle
    const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, R = 0.42, q = 0.34, P = (g, k) => [[0.55 + Math.cos(g) * k, 5.55 + Math.sin(g) * k, 0.2]];
    cara(P(a, q), P(a, R), P(b, R), P(b, q), [0, 0, 1], 7);
  }
  return { pos, nrm, t };
}
const INST = /* glsl */ `
attribute vec4 iA; // base del poste en la celda, alto
attribute vec4 iB; // hacia la calzada (x, z), largo del brazo, transformador
float marca(float m) { return mod(floor(iB.w / m), 2.0); }
vec3 enPoste(vec3 p) { p.y *= 1.0 + marca(8.0) * ${(ALZA - 1).toFixed(2)}; return iA.xyz + vec3(iB.x * p.z - iB.y * p.x, p.y, iB.y * p.z + iB.x * p.x); }
`;
const POSTE_VERT = /* glsl */ `
${COMMON_VERT}
attribute float aT;
${INST}
varying vec3 vRel, vN, vLoc; varying vec2 vXZ; varying float vT, vMetal, vViejo, vNum;
void main() {
  vec3 p = position; float alto = step(10.0, iA.w); vMetal = marca(4.0);
  if (aT == 1.0) p.y = iA.w; else if (aT == 2.0) p = alto > 0.5 ? p + vec3(0.0, iA.w, 0.0) : vec3(0.0, 1.0, 0.0);
  else if (aT == 3.0) { if (marca(1.0) < 0.5) p = vec3(0.0, 1.0, 0.0); } else if (aT == 4.0) p.z *= iB.z; else if (aT == 7.0) { if (marca(2.0) < 0.5) p = vec3(0.0, 1.0, 0.0); }
  else if (aT >= 5.0) p.z += iB.z - 0.1;
  if (vMetal > 0.5 && (aT == 0.0 || aT == 1.0)) p.xz *= 0.6; // el farol es un fierro delgado
  vViejo = marca(${T.VIEJO}.0); vLoc = p; vNum = fract(sin(dot(iA.xz, vec2(12.99, 78.23))) * 437.58);
  if (vViejo > 0.5 && aT >= 2.0) p = vec3(0.0, 1.0, 0.0); // viejo o soporte: el fuste pelado
  vViejo *= step(iA.w, 9.0); // solo el viejo se ve gastado; el soporte del transformador es de hormigón
  if (marca(${T.DOBLE}.0) > 0.5 && aT == 3.0) p = (p - vec3(0.42, 8.7, 0.0)) * vec3(1.35, 1.15, 1.2) + vec3(0.9, 8.75, 0.0); // el grande, entre los dos postes
  if (marca(${T.INCL}.0) > 0.5) p.x += (marca(${T.INCL_NEG}.0) > 0.5 ? -${T.LADEO} : ${T.LADEO}) * p.y;
  vec3 q = enPoste(p), wp = (modelMatrix * vec4(q, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vT = aT; vN = vec3(iB.x * normal.z - iB.y * normal.x, normal.y, iB.y * normal.z + iB.x * normal.x);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(q, 1.0));
}`;
const NOCHE = /* glsl */ `float noche() { return clamp((9.0 - degrees(asin(clamp(uSunDir.y, -1.0, 1.0)))) / 11.0, 0.0, 1.0); }`; // igual que las ventanas (main.js)
const POSTE_FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN, vLoc; varying vec2 vXZ; varying float vT, vMetal, vViejo, vNum;
${NOCHE}
void main() {
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel), dist = length(vRel);
  vec3 N = normalize(vN), base = vT > 5.5 ? vec3(0.55) : vT > 3.5 ? vec3(0.30, 0.31, 0.32) : vT > 2.5 ? vec3(0.24, 0.26, 0.26) : vT > 2.2 ? vec3(0.20, 0.21, 0.22) : vec3(0.56, 0.53, 0.47);
  if (vViejo > 0.5) base = vec3(0.30, 0.25, 0.19) * (0.85 + 0.3 * vNum);
  // número pintado, hacia la vereda y la calzada: recuadro amarillo o blanco con sus cifras (tres de cada cinco postes)
  if (${T.TENDIDO ? 'true' : 'false'} && vT <= 1.0 && vMetal < 0.5 && vNum < 0.6 && abs(vLoc.y - 2.85) < 0.15 && abs(vLoc.x) < 0.085) {
    base = vNum < 0.4 ? vec3(0.75, 0.55, 0.05) : vec3(0.75);
    vec2 q = vec2((vLoc.x + 0.072) / 0.036, (vLoc.y - 2.77) / 0.032);
    if (q.x > 0.0 && q.x < 4.0 && q.y > 0.0 && q.y < 5.0 && fract(q.x) < 0.75 && fract(sin(dot(floor(q) + vNum * 91.0, vec2(12.99, 4.14))) * 43758.5) < 0.6) base = vec3(0.04);
  }
  vec3 c = base * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.55) * (0.6 + 0.4 * N.y)); // ambiente menos azul, como en las casas
  if (vT > 5.5 && vT < 6.5) c += vec3(1.0, 0.90, 0.74) * 2.5 * noche();
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// El halo de la luminaria encendida: un cuadrado que mira a la cámara, aditivo, solo de noche.
const HALO_VERT = /* glsl */ `
${COMMON_VERT}
uniform float uAlto;
${INST}
varying vec2 vUv2; varying vec3 vRel;
void main() {
  vec3 wp = (modelMatrix * vec4(enPoste(vec3(0.0, ${(BRAZO_Y + 0.80).toFixed(2)}, iB.z + 0.18)), 1.0)).xyz; vRel = wp - cameraPosition; vUv2 = position.xy;
  vec4 v = viewMatrix * vec4(wp, 1.0); v.xy += position.xy * max(0.9, 2.5 * length(vRel) / (projectionMatrix[1][1] * uAlto)); v.z += 0.35;
  gl_Position = logDepth(projectionMatrix * v);
}`;
const HALO_FRAG = /* glsl */ `
${ATMOS_GLSL}
varying vec2 vUv2; varying vec3 vRel;
${NOCHE}
void main() {
  float r = length(vUv2), d = length(vRel); if (r > 1.0) discard;
  float a = (0.55 * pow(1.0 - r, 3.0) + 0.5 * smoothstep(0.22, 0.05, r)) * noche() * (1.0 - smoothstep(700.0, ${VE_HALO}.0, d));
  vec3 paso = applyFog(vec3(1.0), cameraPosition.y, vRel, d) - applyFog(vec3(0.0), cameraPosition.y, vRel, d);
  gl_FragColor = vec4(vec3(1.0, 0.90, 0.74) * a * clamp(paso, 0.0, 1.0), 1.0);
}`;
// Un cable o un haz: cinta que mira a la cámara. iR: radio, flecha, número de hilos y alto del haz (m). Un hilo solo tiene su
// grosor real y nunca menos de un píxel (entonces, más transparente); en un haz cada hilo se dibuja en el fragmento.
const CABLE_VERT = /* glsl */ `
${COMMON_VERT}
uniform float uAlto;
attribute vec3 iP, iQ; attribute vec4 iR; // los dos extremos
varying vec3 vRel; varying float vA, vS, vT, vY, vPx; varying vec4 vR;
void main() {
  float t = position.x; vS = position.y; vT = t; vec3 e = iQ - iP, q = iP + e * t; q.y -= iR.y * 4.0 * t * (1.0 - t); e.y -= iR.y * 4.0 * (1.0 - 2.0 * t);
  vec3 wp = (modelMatrix * vec4(q, 1.0)).xyz; vRel = wp - cameraPosition;
  float px = length(vRel) / (projectionMatrix[1][1] * uAlto), haz = step(1.5, iR.z); vA = clamp(1.6 * iR.x / px, 0.55, 1.0);
  float w = haz > 0.5 ? 0.5 * iR.w + max(iR.x * 1.3, px) + px : max(iR.x, 1.3 * px);
  vec3 lado = normalize(cross(e, vRel) + vec3(0.0, 1e-5, 0.0)); if (haz > 0.5 && lado.y < 0.0) lado = -lado;
  vY = position.y * w; vPx = px; vR = vec4(iR.x, fract(dot(iP + iQ, vec3(0.1731, 0.3179, 0.2417))), iR.z, iR.w);
  wp += lado * vY;
  gl_Position = logDepth(projectionMatrix * viewMatrix * vec4(wp, 1.0));
}`;
const CABLE_FRAG = /* glsl */ `
${ATMOS_GLSL}
varying vec3 vRel; varying float vA, vS, vT, vY, vPx; varying vec4 vR;
void main() {
  float d = length(vRel), a = vA * (1.0 - smoothstep(180.0, 420.0, d));
  if (vR.z < 1.5) a *= 1.0 - smoothstep(0.55, 1.0, abs(vS));
  else {
    float c = 0.0, panza = 4.0 * vT * (1.0 - vT), w = max(vR.x, 0.95 * vPx);
    for (int k = 0; k < 8; k++) {
      if (float(k) >= vR.z) break;
      float h = fract(vR.y * 43.7 + float(k) * 0.618), g = fract(vR.y * 17.3 + float(k) * 0.414);
      // cada hilo con su altura, su propia panza y una leve ondulación: en las fotos no van paralelos
      float y = ((float(k) + 0.5 + (h - 0.5) * 0.9) / vR.z - 0.5) * vR.w + (g - 0.5) * 0.45 * vR.w * panza + 0.035 * sin(6.283 * (vT * (1.0 + 2.0 * h) + g)) * panza;
      c = max(c, clamp((w * (0.75 + 0.5 * g) - abs(vY - y)) / vPx + 0.5, 0.0, 1.0));
    }
    a *= c;
  }
  if (a < 0.02) discard;
  gl_FragColor = vec4(applyFog(0.035 * uAmbient, cameraPosition.y, vRel, d), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const nudo = (x, z) => Math.round(x * 4) + ',' + Math.round(z * 4);

export class Postes {
  constructor(lado) { // lado: Roadside (relieve, comprobación de sitio libre, celdas vecinas)
    this.lado = lado; const u = lado.mat.uniforms; this.alto = { value: 800 };
    const p = plantilla(), at = (a, n) => new THREE.Float32BufferAttribute(a, n);
    this.tpl = { position: at(p.pos, 3), normal: at(p.nrm, 3), aT: at(p.t, 1) };
    this.quad = at([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
    const c = [], N = T.SEGMENTOS; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; c.push(a, -1, 0, b, -1, 0, b, 1, 0, a, -1, 0, b, 1, 0, a, 1, 0); }
    this.cinta = at(c, 3);
    const mat = (uniforms, vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, ...o });
    this.matPoste = mat(u, POSTE_VERT, POSTE_FRAG);
    this.matHalo = mat({ ...u, uAlto: this.alto }, HALO_VERT, HALO_FRAG, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.matCable = mat({ ...u, uAlto: this.alto }, T.TENDIDO ? T.CABLE_VERT(COMMON_VERT) : CABLE_VERT, T.TENDIDO ? T.CABLE_FRAG(ATMOS_GLSL) : CABLE_FRAG, { transparent: true, depthWrite: false });
    this.sol = u.uSunDir;
    // autopistas de OSM, en una rejilla de 64 m; si el archivo no llega, se sigue sin ellas
    this.vias = new Map(); this.listo = false;
    this.cargando = pideDespues(new URL('../data/tendido.json', import.meta.url)).then((r) => r.json()).then((d) => this.anotaVias(d.autopistas)).catch((e) => console.warn('tendido', e)).finally(() => { this.listo = true; });
  }
  anotaVias(lineas) {
    for (const l of lineas) for (let i = 2, x = l[0], z = l[1]; i < l.length; i += 2) {
      const s = [x, z, (x += l[i]), (z += l[i + 1])];
      for (let a = Math.floor((Math.min(s[0], x) - AUTO) / 64); a <= Math.floor((Math.max(s[0], x) + AUTO) / 64); a++) for (let b = Math.floor((Math.min(s[1], z) - AUTO) / 64); b <= Math.floor((Math.max(s[1], z) + AUTO) / 64); b++) {
        const k = a * 65536 + b, c = this.vias.get(k); if (c) c.push(s); else this.vias.set(k, [s]);
      }
    }
    for (const [k, c] of this.vias) this.vias.set(k, c.slice()); // al tamaño justo
  }
  // ¿Este tramo es de una autopista? Cerca de su trazado y en el mismo sentido (las calles que la cruzan sí llevan postes).
  autopista(x, z, tx, tz) {
    for (const [ax, az, bx, bz] of this.vias.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) || []) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 6 && Math.abs(tx * dx + tz * dz) > 0.9 * Math.sqrt(l2)) return true;
    }
    return false;
  }
  // ¿A menos de AUTO metros de una autopista o troncal, en cualquier sentido?
  juntoAuto(x, z) {
    for (const [ax, az, bx, bz] of this.vias.get(Math.floor(x / 64) * 65536 + Math.floor(z / 64)) || []) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < AUTO) return true;
    }
    return false;
  }
  // Un tramo de calle. Si empieza donde terminó el anterior es la misma calle, y se sigue contando desde el último poste.
  // Devuelve false si se acabó el tiempo a medio tramo: se vuelve a llamar con el mismo y sigue donde quedó.
  tramo(J, x0, z0, dx, dz, len, hw, hasta) {
    const E = J.ps || (J.ps = { lista: [], cables: [], mapa: new Map(), nudos: new Map(), pares: new Set(), c: null });
    const tx = dx / len, tz = dz / len;
    let c = E.c;
    if (c && c.medio) c.medio = false;
    else if (!c || Math.abs(c.x - x0) > 0.05 || Math.abs(c.z - z0) > 0.05) {
      if (c) this.cierra(J);
      c = E.c = { p: null, falta: 6, lado: 1, ini: nudo(x0, z0), tx, tz, d0: 0 };
      for (const n of E.nudos.get(c.ini) || []) if (n.fin && n.tx * tx + n.tz * tz > 0.75) { c.p = n.p; c.falta = Math.max(0, n.falta); c.lado = n.lado; c.ini = null; break; }
    }
    let d = c.falta;
    while (d < len) {
      if (performance.now() > hasta) { c.falta = d; c.medio = true; return false; }
      const x = x0 + tx * d, z = z0 + tz * d, p = this.pon(J, x, z, tx, tz, hw, c);
      if (!p) { d += AVANCE; continue; }
      if (c.p) this.tiende(J, c.p, p); else if (c.ini) this.anota(E, c.ini, { fin: false, p, tx: c.tx, tz: c.tz });
      if (p.nuevo) { p.nuevo = false; this.remata(J, p, x, z, tx, tz, hw); }
      c.p = p; c.ini = null; d += PASO - ANTES;
    }
    c.falta = d - len; c.x = x0 + dx; c.z = z0 + dz; c.tx = tx; c.tz = tz;
    return true;
  }
  anota(E, k, n) { const l = E.nudos.get(k); if (l) l.push(n); else E.nudos.set(k, [n]); }
  cierra(J) {
    const E = J.ps, c = E && E.c; if (!c || !c.p) { if (E) E.c = null; return; }
    const k = nudo(c.x, c.z);
    for (const n of E.nudos.get(k) || []) if ((n.tx * c.tx + n.tz * c.tz) * (n.fin ? -1 : 1) > 0.75) { this.tiende(J, c.p, n.p); break; } // sigue en otra vía ya hecha
    this.anota(E, k, { fin: true, p: c.p, falta: c.falta, lado: c.lado, tx: c.tx, tz: c.tz }); E.c = null;
  }
  // Un poste ya puesto a menos de `r` metros, en esta celda o en las vecinas.
  cerca(J, x, z, r) {
    let m = null, md = r;
    const busca = (mapa) => { const i = Math.floor(x / 32), j = Math.floor(z / 32); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const p of mapa.get(a * 65536 + b) || []) { const d = Math.hypot(p.x - x, p.z - z); if (d < md && !p.extra) { md = d; m = p; } } };
    busca(J.ps.mapa);
    if (x - J.x0 < 32 || z - J.z0 < 32 || J.x0 + CELL - x < 32 || J.z0 + CELL - z < 32)
      for (const [k, c] of this.lado.cells) if (k !== J.key && c.postes && Math.abs(c.x0 - J.x0) <= CELL && Math.abs(c.z0 - J.z0) <= CELL) busca(c.postes);
    return m;
  }
  pon(J, x, z, tx, tz, hw, c) {
    const L = this.lado, nx = -tz, nz = tx, E = J.ps;
    const desde = c.p ? Math.hypot(x - c.p.x, z - c.p.z) : 0;
    for (const s of !c.p || desde > OTRO_LADO ? [c.lado, -c.lado] : [c.lado]) {
      const ya = this.cerca(J, x + nx * s * (hw + 0.9), z + nz * s * (hw + 0.9), JUNTO);
      // (un poste ya puesto sirve a las dos calles que se juntan)
      if (ya) return ya === c.p ? null : ya;
      const v = L.veredas && L.veredas.en(x + nx * s * (hw + 0.3), z + nz * s * (hw + 0.3)); // con veredas medidas, a 35 cm – 1 m de la solera
      const sitios = v ? [0.3 - v.s + Math.min(1, Math.max(0.35, v.total * 0.4)), 0.9, 0.55, 1.6] : [0.9, 0.55, 1.6];
      for (const o of sitios) {
        const px = x + nx * s * (hw + o), pz = z + nz * s * (hw + o);
        if (!L._libre(px, pz)) continue;
        const soterrado = this.juntoAuto(px, pz) || this.soterrado(px, pz) || (T.TENDIDO && T.sinCables(px, pz)), ancha = hw >= 3.4;
        // media tensión: en las avenidas y en una parte de las calles (por manzanas de 256 m)
        const mt = !soterrado && ancha && (hw >= 5 || azar(Math.floor(px / 256), Math.floor(pz / 256), 1) < 0.55);
        const marcas = soterrado ? FAROL | (hw >= AVENIDA ? GRANDE : 0) : (T.TENDIDO ? T.marcasPoste(J, px, pz, mt, hw) : mt && azar(px, pz, 2) < 0.14 ? TRAFO : 0) | (azar(px, pz, 3) < 0.13 ? ROLLO : 0);
        const p = { x: px, z: pz, y: L.hf.height(px, pz, true), ax: -nx * s, az: -nz * s, H: mt ? ALTO : BAJO, brazo: ancha ? 2.3 : 1.5, marcas, tx, tz, nuevo: true, campo: this.lado.cls(px, pz) !== 5, torres: this.soterrado(px, pz, 4) };
        const k = Math.floor(px / 32) * 65536 + Math.floor(pz / 32), l = E.mapa.get(k); if (l) l.push(p); else E.mapa.set(k, [p]);
        E.lista.push(p); c.lado = s; J.poles++;
        return p;
      }
    }
    return null;
  }
  // ¿Sector de torres? Ahí (centro, Sanhattan, Providencia) los cables van bajo tierra.
  soterrado(x, z, tope = TORRES_N) {
    const T = this.lado.torres; if (!T) return false;
    let n = 0; const vistas = new Set();
    for (let i = Math.floor((x - TORRES_R) / 64); i <= Math.floor((x + TORRES_R) / 64); i++) for (let j = Math.floor((z - TORRES_R) / 64); j <= Math.floor((z + TORRES_R) / 64); j++)
      for (const t of T.get(i * 65536 + j) || []) if (!vistas.has(t)) { vistas.add(t); if (Math.hypot(t[0] - x, t[1] - z) < TORRES_R && ++n >= tope) return true; }
    return false;
  }
  // Lo que se agrega a un poste recién puesto: el farol del frente en las avenidas, el cruce con la calle que se junta y las acometidas.
  remata(J, p, x, z, tx, tz, hw) {
    const L = this.lado, E = J.ps;
    if (hw >= AVENIDA) {
      const fx = 2 * x - p.x, fz = 2 * z - p.z; // el mismo sitio, reflejado al otro lado de la calzada
      if (L._libre(fx, fz)) { E.lista.push({ x: fx, z: fz, y: L.hf.height(fx, fz, true), ax: -p.ax, az: -p.az, H: BAJO, brazo: 2.6, marcas: FAROL | GRANDE }); J.poles++; }
    }
    if (p.marcas & FAROL) return;
    let q = null, mq = ESQUINA;
    const k0 = Math.floor(p.x / 32), k1 = Math.floor(p.z / 32);
    for (let a = k0 - 1; a <= k0 + 1; a++) for (let b = k1 - 1; b <= k1 + 1; b++) for (const o of E.mapa.get(a * 65536 + b) || []) {
      const d = Math.hypot(o.x - p.x, o.z - p.z); if (o !== p && d > 8 && d < mq && !(o.marcas & FAROL) && Math.abs(o.tx * tx + o.tz * tz) < 0.6) { mq = d; q = o; }
    }
    if (q) this.tiende(J, p, q, true);
    if (T.TENDIDO) { T.adorna(J, L, p, x, z, tx, tz, hw); T.acometidas(J, L, p, tx, tz, hw); }
    const P = L.props; if (!P || !P.buildingNear) return;
    // acometidas: del poste al frente de la casa más cercana, hacia el frente y hacia su lado, un poco más adelante o atrás
    for (const [sentido, desde, hasta, corre] of [[1, 2 * hw + 1.5, 2 * hw + 13, -7], [1, 2 * hw + 1.5, 2 * hw + 13, 7], [-1, 0.5, 11, azar(p.x, p.z, 4) * 12 - 6], [1, 2 * hw + 1.5, 2 * hw + 13, azar(p.x, p.z, 8) * 22 - 11]]) {
      for (let d = desde; d < hasta; d += 1.6) {
        const ex = p.x + p.ax * d * sentido + tx * corre, ez = p.z + p.az * d * sentido + tz * corre;
        if (!P.buildingNear(ex, ez, 0.6, 24)) continue;
        E.cables.push(p.x - J.x0, p.y + 7.2, p.z - J.z0, ex - J.x0, L.hf.height(ex, ez, true) + 2.9, ez - J.z0, T.TENDIDO ? 0.016 : 0.008, 0.12 + 0.3 * azar(ex, ez, 5), 2, 0.22);
        break;
      }
    }
  }
  // Los cables entre dos postes: media tensión (si ambos la tienen), baja tensión y los atados de comunicaciones.
  tiende(J, a, b, cruce) {
    const E = J.ps, d = Math.hypot(a.x - b.x, a.z - b.z); if (a === b || d > (a.campo && b.campo ? VANO_CAMPO : VANO) || d < 3 || (a.marcas | b.marcas) & FAROL) return;
    const ka = Math.round(a.x * 4) + ',' + Math.round(a.z * 4), kb = Math.round(b.x * 4) + ',' + Math.round(b.z * 4), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    if (E.pares.has(k)) return; E.pares.add(k);
    const P = this.lado.props;
    if (P && P.buildingNear) for (const t of [0.25, 0.5, 0.75]) { const e = P.buildingNear(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.3, 30); if (e && e.floors > 2) return; } // no atraviesa edificios
    const f = 0.34 * (Math.min(d, VANO) / PASO) ** 2, mismo = a.ax * b.ax + a.az * b.az < 0 ? -1 : 1, v = azar(a.x + b.x, a.z + b.z, 6);
    const hilo = (h, z, r, q, n = 1, alto = 0, H = 0) => { const [ax, az] = T.ladeo(a, H * a.H + h), [bx, bz] = T.ladeo(b, H * b.H + h); E.cables.push(a.x + a.ax * z + ax - J.x0, a.y + H * a.H + h, a.z + a.az * z + az - J.z0, b.x + b.ax * z * mismo + bx - J.x0, b.y + H * b.H + h, b.z + b.az * z * mismo + bz - J.z0, r, f * q, n, alto); };
    // cuánto tendido hay en la manzana (128 m): 2 muy cargado, 1 medio, 0 liviano
    const u = azar(Math.floor(a.x / 128), Math.floor(a.z / 128), 9), carga = a.torres || b.torres ? 0 : u < 0.39 ? 2 : u < 0.72 ? 1 : 0;
    if (T.TENDIDO) T.telecom(J, this.lado, a, b, a.campo && b.campo ? 0 : carga, v, f, cruce);
    else {
      // telecomunicaciones: el manojo grueso, los hilos que lo acompañan y a veces otro manojo más abajo o más arriba
      hilo(6.0, 0.16, 0.034 + 0.024 * v + 0.012 * carga, 1.3);
      hilo(5.75, -0.16, 0.013, 1.7 + v, [3, 6, 8][carga], [0.45, 0.85, 1.25][carga]);
      if (carga === 2) hilo(5.25, 0.18, 0.02, 2.4 + v, 4, 0.5);
      else if (v > 0.6) hilo(5.3, 0.18, 0.012, 2.6);
    }
    if (cruce) { hilo(7.35, 0.1, 0.01, 1, 3, 0.55); return; }
    // baja tensión: tres a cinco conductores, uno sobre otro
    hilo(7.45, 0.14, T.TENDIDO ? 0.02 : 0.01, 0.9, 3 + carga, [0.6, 0.8, 1.0][carga]);
    if (a.H > 10 && b.H > 10) for (const z of [-0.85, 0, 0.85]) hilo(-0.03, z, T.TENDIDO ? 0.014 : 0.009, 0.8, 1, 0, 1);
  }
  // Reparte lo de la celda en trozos y entrega sus mallas.
  *termina(J, place) { // generador (roadside._finish): cede entre trozos
    const E = J.ps; if (!E) return null; this.cierra(J);
    yield;
    const trozos = new Map(), t = (x, z) => { const k = Math.floor(x / TROZO) + ',' + Math.floor(z / TROZO); let q = trozos.get(k); if (!q) trozos.set(k, (q = { a: [], b: [], c: [] })); return q; };
    for (const p of E.lista) { const q = t(p.x - J.x0, p.z - J.z0); q.a.push(p.x - J.x0, p.y, p.z - J.z0, p.H); q.b.push(p.ax, p.az, p.brazo, p.marcas); }
    const C = E.cables; for (let i = 0; i < C.length; i += 10) { const q = t((C[i] + C[i + 3]) / 2, (C[i + 2] + C[i + 5]) / 2); for (let k = 0; k < 10; k++) q.c.push(C[i + k]); }
    const malla = (at, n, xyz, paso, mat, ve, clase) => {
      const g = new THREE.InstancedBufferGeometry(), caja = new THREE.Box3(), v = new THREE.Vector3(); for (const k in at) g.setAttribute(k, at[k]); g.instanceCount = n;
      g.addEventListener('dispose', () => { for (const k of ['position', 'normal', 'aT']) if (g.attributes[k]) g.deleteAttribute(k); }); // la plantilla es de todos los trozos: no se suelta con uno
      for (let i = 0; i < xyz.length; i += paso) { caja.expandByPoint(v.set(xyz[i], xyz[i + 1], xyz[i + 2])); if (paso === 10) caja.expandByPoint(v.set(xyz[i + 3], xyz[i + 4], xyz[i + 5])); }
      g.boundingSphere = caja.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 16;
      const o = new THREE.Mesh(g, mat); o.visible = false; o.userData = { ve, clase, x: J.x0 + g.boundingSphere.center.x, z: J.z0 + g.boundingSphere.center.z, r: g.boundingSphere.radius }; place(o); o.frustumCulled = true;
    };
    yield;
    for (const { a, b, c } of trozos.values()) {
      yield;
      if (a.length) {
        const iA = new THREE.InstancedBufferAttribute(new Float32Array(a), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(b), 4), n = a.length / 4;
        malla({ ...this.tpl, iA, iB }, n, a, 4, this.matPoste, VE_POSTE, 'poste'); malla({ position: this.quad, iA, iB }, n, a, 4, this.matHalo, VE_HALO, 'halo');
      }
      if (c.length) {
        const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(c), 10), at = (n, o) => new THREE.InterleavedBufferAttribute(ib, n, o);
        malla({ position: this.cinta, iP: at(3, 0), iQ: at(3, 3), iR: at(4, 6) }, c.length / 10, c, 10, this.matCable, VE_CABLE, 'cable');
      }
    }
    return E.mapa;
  }
  // Qué trozos se ven desde aquí; los halos, solo cuando está oscuro.
  mira(camera) {
    this.alto.value = window.innerHeight; const x = camera.position.x, z = camera.position.z, y = camera.position.y, noche = this.sol.value.y < 0.156;
    // Son cientos de trozos: se repasan al moverse o al anochecer, y si no, cada ocho cuadros (lo nuevo entra escondido).
    if (noche === this._noche && ++this._v < 8 && Math.abs(x - this._x) + Math.abs(y - this._y) + Math.abs(z - this._z) < 0.5) return;
    this._v = 0; this._x = x; this._y = y; this._z = z; this._noche = noche;
    this.lado.cells.forEach((c) => { const L = c.objects; for (let i = 0; i < L.length; i++) { const o = L[i], u = o.userData; if (!u.ve) continue; const dx = u.x - x, dz = u.z - z, dy = o.geometry.boundingSphere.center.y - y, R = u.ve + u.r; o.visible = (u.clase !== 'halo' || noche) && dx * dx + dy * dy + dz * dz < R * R; } });
  }
}
