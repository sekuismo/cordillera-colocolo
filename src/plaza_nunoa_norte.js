// Plaza Ñuñoa, al norte de Irarrázaval: pileta con surtidores, letras PLAZA ÑUÑOA, palmas, prados, bustos, bancos y anclajes de bicicletas.
// Sitios y contornos: © colaboradores de OpenStreetMap (plaza_nunoa_norte_datos.js). Formas y colores: fotos de Wikimedia Commons
// (Rjcastillo 2023, Carlos Figueroa Rojas 2024, Rodrigo Fernández 2015) y de kaart_1 y kaart_3 en Mapillary (2024).
// Estimado: hacia dónde miran los bustos, seis faroles, alto y especie de los árboles que ninguna foto muestra de cerca.
import * as THREE from 'three';
import { Malla, VERT, PlazaArmas } from './plaza_armas.js';
import { PlazaNunoa, fragPlaza, caja, dist } from './plaza_nunoa.js';
import { BORDE, PRADOS, JARDINERAS, ESCANOS, FAROLES, BASUREROS, ARBOLES } from './plaza_nunoa_norte_datos.js';

const OX = 19105, OZ = 45001.6, CERCA = 700, VISIBLE = 1500;
const X0 = -20, Z0 = -170, AN = 88, LA = 118, NX = 352, NZ = 472;
const PILETA = [24, -117.4], BLANCO = [0.8, 0.79, 0.76], HORMIGON = [0.36, 0.355, 0.34], SOLERA = [0.2, 0.175, 0.16], LADRILLO = [0.36, 0.235, 0.155], NEGRO = [0.02, 0.02, 0.022], BRONCE = [0.04, 0.115, 0.085], NARANJO = [0.45, 0.085, 0.012], VERDE = [0.02, 0.075, 0.05];
// Franjas de piedra oscura en torno a la pileta y por el eje; baldosa gris con rojas en la vereda de Irarrázaval.
const FRANJAS = /* glsl */ `
    float rf = length(vL - vec2(${PILETA[0]}.0, ${PILETA[1]})), eje = abs(vL.x - 24.0), fz = abs(fract((vL.y + 66.0) / 8.0) - 0.5) * 8.0;
    float fj = min(min(abs(rf - 11.6), abs(rf - 15.5)) + step(16.5, rf) * 9.0, min(eje + step(rf, 9.7) * 9.0 + step(vL.y, -152.0) * 9.0, fz + step(6.5, eje) * 9.0 + step(rf, 17.0) * 9.0));
    ado = mix(ado, vec3(0.10, 0.10, 0.105) * (1.0 - 0.4 * junta(vL, vec2(0.12), 0.008, px)), 1.0 - smoothstep(0.2, 0.2 + px, fj));
    vec2 bl = floor(vL / vec2(0.8, 0.4)); vec3 bal = mix(vec3(0.27, 0.255, 0.235), vec3(0.30, 0.10, 0.075), step(0.975, h2(bl)) * 0.7) * (1.0 - 0.3 * junta(vL, vec2(0.4), 0.006, px)) * (0.86 + 0.24 * m);
    ado = mix(ado, bal, smoothstep(-66.6, -66.4, vL.y + vL.x * 0.02));`;
// Letras de palo grueso: cada trazo es un cuadrilátero [x, y] en una celda de 0,72 × 1.
const A = 0.2, LETRAS = {
  P: [[0, 0, A, 0, A, 1, 0, 1], [A, 0.83, 0.55, 0.83, 0.55, 1, A, 1], [A, 0.36, 0.55, 0.36, 0.55, 0.53, A, 0.53], [0.5, 0.36, 0.72, 0.5, 0.72, 0.86, 0.5, 1]],
  L: [[0, 0, A, 0, A, 1, 0, 1], [A, 0, 0.62, 0, 0.62, 0.18, A, 0.18]],
  A: [[0, 0, 0.21, 0, 0.45, 1, 0.27, 1], [0.51, 0, 0.72, 0, 0.45, 1, 0.27, 1], [0.17, 0.2, 0.55, 0.2, 0.51, 0.36, 0.21, 0.36]],
  Z: [[0, 0.82, 0.7, 0.82, 0.7, 1, 0, 1], [0, 0, 0.7, 0, 0.7, 0.18, 0, 0.18], [0, 0.18, 0.26, 0.18, 0.7, 0.82, 0.44, 0.82]],
  N: [[0, 0, 0.19, 0, 0.19, 1, 0, 1], [0.67, 0, 0.86, 0, 0.86, 1, 0.67, 1], [0.62, 0, 0.86, 0, 0.24, 1, 0, 1]],
  U: [[0, 0.2, A, 0.2, A, 1, 0, 1], [0.52, 0.2, 0.72, 0.2, 0.72, 1, 0.52, 1], [0.14, 0, 0.58, 0, 0.72, 0.2, 0, 0.2]],
  O: [[0, 0.22, A, 0.22, A, 0.78, 0, 0.78], [0.52, 0.22, 0.72, 0.22, 0.72, 0.78, 0.52, 0.78], [0.18, 0, 0.54, 0, 0.72, 0.22, 0, 0.22], [0, 0.78, 0.72, 0.78, 0.54, 1, 0.18, 1]],
  '~': [[0.17, 1.04, 0.3, 1.1, 0.3, 1.24, 0.17, 1.16], [0.3, 1.1, 0.56, 1.05, 0.56, 1.18, 0.3, 1.24], [0.56, 1.05, 0.69, 1.12, 0.69, 1.24, 0.56, 1.18]],
};

const PROPIAS = new Set(['ciruelo', 'cedro', 'secuoya']), DESPEJADO = [[-36, -19, -184, -60], [-52, -19, -68, -48], [64, 100, -66, -46], [62, 76, -147, -114]]; // [x0, x1, z0, z1]
const despejado = (x, z) => DESPEJADO.some(([a, b, c, e]) => x > OX + a && x < OX + b && z > OZ + c && z < OZ + e);

class Norte extends PlazaNunoa {
  cerca(x, z) { return x > OX - 18 && x < OX + 66 && z > OZ - 167 && z < OZ - 54; }
  dentro(x, z) { return this.cerca(x, z) && dist(BORDE, x - OX, z - OZ) < 0; }
  sinVereda(x, z) { return this.dentro(x, z) || (x > OX - 29 && x < OX - 19 && z > OZ - 183.4 && z < OZ - 62.5); } // aquí la orilla la ponen este módulo y washington_nunoa
  filtra(d, formas) { // salen los árboles y arbustos genéricos de la plaza y los de las veredas que las fotos muestran despejadas; entran los de OSM
    if (!(OX >= d.x0 && OX < d.x0 + 4096 && OZ - 110 >= d.z0 && OZ - 110 < d.z0 + 4096)) return d;
    const id = (f) => formas.findIndex((q) => q.id === f) + 1, A = d.trees, C = d.bld, T = new Float32Array(A.length + ARBOLES.length * 4), B = new Float32Array(C.length); let n = 0, m = 0; // tipados: sin listas para el recolector
    for (let k = 0; k < A.length; k += 4) if (!this.dentro(A[k], A[k + 1]) && !despejado(A[k], A[k + 1])) { T[n++] = A[k]; T[n++] = A[k + 1]; T[n++] = A[k + 2]; T[n++] = A[k + 3]; }
    for (const [x, z, h, f] of ARBOLES) if (!PROPIAS.has(f)) { T[n++] = OX + x; T[n++] = OZ + z; T[n++] = h; T[n++] = id(f) ? -id(f) : 2; }
    for (let k = 0; k < C.length; k += 6) if (!this.dentro(C[k], C[k + 1])) for (let i = 0; i < 6; i++) B[m++] = C[k + i];
    return { ...d, bld: B.slice(0, m), trees: T.slice(0, n) };
  }
  piso(x, z) { return this.dentro(x, z) ? this.hf.height(x, z, true) + 0.05 : -Infinity; }
  update(camera, elev) {
    this.noche.value = 1 - Math.min(1, Math.max(0, (elev + 5) / 7)); const d = Math.hypot(camera.position.x - OX - 23, camera.position.z - OZ + 110);
    if (!this.lista && d < CERCA) { this.pasos ??= this._pasos(); const t = performance.now(); while (performance.now() - t < 4 && !(this.lista = this.pasos.next().done)); }
    this.group.visible = d < VISIBLE; if (this.fina) this.fina.visible = d < 260;
  }
  *_plano() { // distancias (±1 m): prados (r), plaza (g) y jardineras (a), como en la mitad sur
    const D = new Uint8Array(NX * NZ * 4).fill(255), px = AN / NX, pz = LA / NZ;
    for (const [k, L] of [[1, [BORDE]], [0, PRADOS], [3, JARDINERAS]]) for (const P of L) {
      const [a, b, c, d] = caja(P);
      for (let j = Math.max(0, Math.floor((c - 1 - Z0) / pz)); j < Math.min(NZ, (d + 1 - Z0) / pz); j++) {
        if (j % 4 === 0) yield;
        for (let i = Math.max(0, Math.floor((a - 1 - X0) / px)); i < Math.min(NX, (b + 1 - X0) / px); i++) { const q = (j * NX + i) * 4 + k; if (D[q] > 0) D[q] = Math.min(D[q], Math.max(0, Math.min(255, (dist(P, X0 + (i + 0.5) * px, Z0 + (j + 0.5) * pz) * 0.5 + 0.5) * 255))); }
      }
    }
    const t = new THREE.DataTexture(D, NX, NZ); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  *_pasos() {
    const hf = this.hf, y0 = hf.height(OX, OZ, true), L = this.liviana, h = (x, z) => hf.height(OX + x, OZ + z, true) - y0 + 0.05; this.u.uPlano.value = yield* this._plano();
    const lejos = [1e4, 1e4, 1], frag = fragPlaza({ X0, Z0, AN, LA, PILETA: lejos, CANCHA: lejos, JUEGOS: lejos }, FRANJAS);
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: frag, vertexColors: true, side: THREE.DoubleSide });
    let sem = 23; const az = () => ((sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296), G = new Malla(), F = new Malla();
    const cara = (M, P, n, c, tipo = 0) => { // cara de cuatro puntos con normal dada
      const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]), g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) P = [...P].reverse();
      M.quad(P, n.map((v) => v / l), c, [[tipo, 0, 0], [tipo, 1, 0], [tipo, 1, 1], [tipo, 0, 1]]);
    };
    const mata = (M, x, z, r, alto, c, n, flor = null) => { const y = h(x, z); for (let i = 0; i < n; i++) { const a = az() * 6.283, q = Math.sqrt(az()) * r, e = r * (0.4 + 0.25 * az()), k = 0.7 + 0.6 * az(), b = az() * 6.283, cc = flor && az() < 0.3 ? flor : c; M.hoja([x + Math.sin(a) * q, y + alto * (0.3 + 0.55 * az()), z + Math.cos(a) * q], [Math.cos(b) * e, 0, Math.sin(b) * e], [0, e, 0], [Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6], cc.map((v) => v * k)); } };
    { // suelo en celdas de 1,5 m que siguen el relieve
      const T = [1, 0, 0], P = 1.5, H = new Map(), alto = (i, j) => { const k = i * 1000 + j; let v = H.get(k); if (v === undefined) H.set(k, (v = h(i * P, j * P))); return v; };
      for (let j = -111; j < -36; j++) { yield; for (let i = -12; i < 43; i++) {
        if (dist(BORDE, (i + 0.5) * P, (j + 0.5) * P) > 1.1) continue; const a = alto(i, j), b = alto(i, j + 1), c = alto(i + 1, j + 1), d = alto(i + 1, j), n = new THREE.Vector3(a - d, P, a - b).normalize().toArray();
        G.quad([[i * P, a, j * P], [i * P, b, (j + 1) * P], [(i + 1) * P, c, (j + 1) * P], [(i + 1) * P, d, j * P]], n, [1, 1, 1], [T, T, T, T]);
      } }
    }
    const solera = (P, ancho, alto, color) => { for (let i = 0; i < P.length; i++) {
      const [ax, az_] = P[i], [bx, bz] = P[(i + 1) % P.length], l = Math.hypot(bx - ax, bz - az_); if (l < 0.05) continue; let nx = (bz - az_) / l, nz = -(bx - ax) / l; if (dist(P, (ax + bx) / 2 + nx * 0.05, (az_ + bz) / 2 + nz * 0.05) < 0) { nx = -nx; nz = -nz; }
      const c = typeof color === 'function' ? color((ax + bx) / 2, (az_ + bz) / 2) : color, n = Math.max(1, Math.round(l / 6)); // tramos de 6 m: la solera sigue el relieve
      for (let k = 0; k < n; k++) { const px = ax + ((bx - ax) * k) / n, pz = az_ + ((bz - az_) * k) / n, qx = ax + ((bx - ax) * (k + 1)) / n, qz = az_ + ((bz - az_) * (k + 1)) / n, ya = h(px, pz), yb = h(qx, qz), V = (x, z, y, o, v) => [x - nx * o, y + v, z - nz * o];
        cara(G, [V(px, pz, ya, 0, -0.1), V(qx, qz, yb, 0, -0.1), V(qx, qz, yb, 0, alto), V(px, pz, ya, 0, alto)], [nx, 0, nz], c); cara(G, [V(px, pz, ya, 0, alto), V(qx, qz, yb, 0, alto), V(qx, qz, yb, ancho, alto), V(px, pz, ya, ancho, alto)], [0, 1, 0], c); cara(G, [V(px, pz, ya, ancho, alto), V(qx, qz, yb, ancho, alto), V(qx, qz, yb, ancho, 0), V(px, pz, ya, ancho, 0)], [-nx, 0, -nz], c); }
    } };
    for (const P of PRADOS.slice(0, -1)) solera(P, 0.17, 0.18, SOLERA); solera(JARDINERAS[0], 0.14, 0.2, SOLERA); solera(BORDE, 0.16, 0.06, (x) => (x > 56 || x < -13 ? [0.5, 0.3, 0.045] : HORMIGON)); yield;
    for (let i = 0; i < (L ? 12 : 26); i++) mata(F, 24 + (az() - 0.5) * 2, -136.6 + (az() - 0.5) * 7, 0.4, 0.6, [0.05, 0.085, 0.025], 3, [0.5, 0.05, 0.06]);
    { // pileta: dos gradas de ladrillo claro, agua y surtidores; alrededor, pasto y reja negra
      const [x, z] = PILETA, y = h(x, z), n = L ? 32 : 48, agua = [0.6, 0.68, 0.7];
      G.torno(x, y, z, [[7.0, -0.2], [7.0, 0.22], [6.72, 0.22], [6.72, 0.42], [6.3, 0.42], [6.3, 0.1]], n, LADRILLO); G.torno(x, y + 0.3, z, [[6.3, 0], [0.01, 0]], n, [0.3, 0.42, 0.38], 2); this.redondos.push([x, z, 7.0, 0.6]);
      for (const [a, b, t] of [[0, 0, 4.6], [0.7, 0.2, 3.3], [-0.6, 0.4, 3.4], [0.1, -0.7, 3.1], [-0.3, 0.75, 2.7]]) { G.torno(x + a, y + 0.3, z + b, [[0.05, 0], [0.07, t * 0.5], [0.16, t * 0.85], [0.01, t]], 6, agua); F.caja(x + a, y + 0.25, z + b, 0.12, 0.3, 0.12, 0, NEGRO); for (let i = 0; i < (L ? 7 : 16); i++) { const q = az(), e = 0.12 + 0.28 * q, o = az() * 6.283, s = 0.1 + 0.5 * q; F.hoja([x + a + Math.sin(o) * s, y + 0.4 + t * (1 - q * 0.9) * 0.95, z + b + Math.cos(o) * s], [Math.cos(o) * e * 0.5, 0, Math.sin(o) * e * 0.5], [0, e * 1.6, 0], [0, 1, 0.2], agua); } }
      const N = 26, p = (k) => [x + Math.sin((k / N) * 6.2832) * 8.3, z + Math.cos((k / N) * 6.2832) * 8.3];
      for (let k = 0; k < N; k++) { const a = p(k), b = p(k + 1), g = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nn = [Math.sin(((k + 0.5) / N) * 6.2832), 0, Math.cos(((k + 0.5) / N) * 6.2832)];
        F.caja(a[0], y - 0.05, a[1], 0.05, 1.05, 0.05, g, NEGRO); for (const v of [0.18, 0.92]) F.caja(mx, y + v, mz, l, 0.035, 0.035, g, NEGRO); for (const [s, t] of [[a, b], [b, a]]) cara(F, [[s[0], y + 0.2, s[1]], [s[0], y + 0.24, s[1]], [t[0], y + 0.94, t[1]], [t[0], y + 0.9, t[1]]], nn, NEGRO); this.muros.push([...a, ...b, 0.05, 1.1]); }
      // PLAZA ÑUÑOA: letras blancas de 1,15 m en arco, mirando al sur
      const T = 'PLAZA~NU~NOA', R = 9.3, E = 1.15, G0 = 0.32; let u = 0; const S = []; for (let i = 0; i < T.length; i++) { if (T[i] === '~') continue; if (i === 6) u += 0.35; const w = T[i] === 'L' ? 0.62 : T[i] === 'N' ? 0.86 : 0.72; S.push([T[i], u, T[i - 1] === '~']); u += w + 0.17; } u -= 0.17;
      for (const [t, s, tilde] of S) { const a = ((s + 0.36 - u / 2) * E) / R, c = Math.cos(a), si = Math.sin(a), cx = x + si * R, cz = z + c * R, yl = h(cx, cz) + 0.02, V = (q, v, o) => [cx + c * (q - 0.36) * E + si * o, yl + v * E, cz - si * (q - 0.36) * E + c * o];
        for (const K of [...LETRAS[t], ...(tilde ? LETRAS['~'] : [])]) { const Q = [0, 2, 4, 6].map((i) => [K[i], K[i + 1]]); for (const [o, d] of [[G0 / 2, 1], [-G0 / 2, -1]]) cara(G, Q.map(([a1, b1]) => V(a1, b1, o)), [si * d, 0, c * d], BLANCO); for (let i = 0; i < 4; i++) { const [a1, b1] = Q[i], [a2, b2] = Q[(i + 1) % 4], ex = a2 - a1, ey = b2 - b1; cara(G, [V(a1, b1, G0 / 2), V(a2, b2, G0 / 2), V(a2, b2, -G0 / 2), V(a1, b1, -G0 / 2)], [ey * c, -ex, -ey * si], BLANCO); } }
        this.muros.push([...V(0.1, 0, 0).filter((_, i) => i !== 1), ...V(0.62, 0, 0).filter((_, i) => i !== 1), 0.16, 1.4]);
      }
    }
    yield;
    for (const [x, z] of [[20.7, -72.3], [26.8, -72.3]]) { // bustos de bronce verde sobre pedestal blanco de tres piedras, con placa sin texto
      const y = h(x, z), P = [[0.24, 0], [0.33, 0.05], [0.38, 0.2], [0.33, 0.32], [0.15, 0.4], [0.105, 0.44], [0.1, 0.54]], Q = [[0.08, 0], [0.125, 0.05], [0.155, 0.14], [0.165, 0.24], [0.15, 0.33], [0.1, 0.4], [0.01, 0.43]], n = L ? 10 : 16;
      G.caja(x, y - 0.05, z, 2.2, 0.09, 2.2, 0, [0.17, 0.12, 0.11]); for (let k = 0; k < 3; k++) G.caja(x, y + k * 0.6, z, 0.88 - (k % 2) * 0.02, 0.585, 0.78, 0, BLANCO); G.caja(x, y + 1.27, z + 0.4, 0.7, 0.45, 0.02, 0, [0.13, 0.075, 0.035]);
      G.torno(x, y + 1.78, z, P, n, BRONCE, 0, (a, i) => [-P[i][0] * 0.45 * Math.cos(a) ** 2, 0]); G.torno(x, y + 2.24, z, Q, n, BRONCE, 0, (a, i) => [Q[i][0] * 0.1 * Math.cos(a) ** 2, 0]); G.caja(x, y + 2.4, z + 0.18, 0.04, 0.09, 0.06, 0, BRONCE); this.redondos.push([x, z, 0.55, 2.6]);
      for (const s of [-1.5, 1.5]) mata(F, x + s, z - 0.6, 0.45, 1.0, [0.05, 0.085, 0.028], L ? 7 : 12, [0.5, 0.05, 0.04]);
    }
    { // anclajes naranjos de bicicletas en la orilla oriente, con su poste (kaart_3, 2024); sin marca
      const cx = (z) => 60.0 - (z + 65) * 0.0237; for (let i = 0; i < 16; i++) { const z = -113.2 - i * 1.12, x = cx(z), y = h(x, z); F.caja(x, y - 0.05, z, 0.62, 0.12, 0.3, 0, NARANJO); F.caja(x + 0.14, y, z, 0.24, 0.82, 0.2, 0, NARANJO); F.caja(x + 0.14, y + 0.8, z, 0.3, 0.1, 0.24, 0, [0.06, 0.06, 0.065]); } this.muros.push([cx(-113), -113, cx(-130.2), -130.2, 0.2, 0.95]);
      const x = cx(-111.6), y = h(x, -111.6); G.caja(x, y - 0.05, -111.6, 0.55, 2.3, 0.3, 0, [0.55, 0.2, 0.012]); G.caja(x - 0.28, y + 1.0, -111.6, 0.02, 0.5, 0.2, 0, NEGRO); this.redondos.push([x, -111.6, 0.35, 2.3]);
      const k = h(2.8, -66.6); G.caja(2.8, k - 0.05, -66.6, 2.2, 2.4, 1.7, 0.02, VERDE); G.caja(2.8, k + 1.0, -65.73, 1.7, 0.8, 0.03, 0.02, NEGRO); G.caja(2.8, k + 2.35, -66.4, 2.6, 0.12, 2.4, 0.02, [0.03, 0.11, 0.075]); this.redondos.push([2.8, -66.6, 1.1, 3]); // kiosco verde
    }
    for (const [x, z, r] of [[13, -159.6, 1.1], [36, -159.8, 1.1], [9, -160.5, 0.9], [42, -160.6, 0.9], [-5.3, -98.6, 0.9], [-0.5, -93.6, 0.9], [-1.4, -95.4, 0.9], [38, -80, 0.8], [6, -92, 0.8], [46, -106, 0.9], [-2, -138, 1], [48, -134, 1]]) mata(G, x, z, r, r * 1.6, [0.045, 0.078, 0.025], L ? 14 : 24);
    yield;
    let n = 0;
    for (const [x, z, a, t] of ESCANOS) { this._escano(F, x, h(x, z), z, a, t); if (++n % 12 === 0) yield; }
    for (const [x, z, t] of FAROLES) { this._farol(F, x, h(x, z), z, t); if (++n % 8 === 0) yield; }
    for (const [x, z] of BASUREROS) { const y = h(x, z); F.caja(x, y - 0.05, z, 0.5, 1.15, 0.35, 0, [0.62, 0.62, 0.6]); F.caja(x, y + 0.25, z, 0.42, 0.7, 0.37, 0, [0.03, 0.2, 0.12]); this.redondos.push([x, z, 0.25, 1.1]); }
    for (const [x, z, alto, f] of ARBOLES) if (PROPIAS.has(f)) { yield; const k = G.col.length; PlazaArmas.prototype._arbol.call(this, G, x, h(x, z) - 0.1, z, alto, f, az); for (let i = k; i < G.col.length; i++) G.col[i] *= f === 'ciruelo' ? 0.32 : 0.8; }
    yield;
    for (const M of [G, F]) { const m = M.malla(mat); m.position.set(OX, y0, OZ); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m); if (M === F) this.fina = m; }
    this.triangulos = [G.pos.length / 9, F.pos.length / 9];
  }
}

// Las dos mitades de la plaza con la misma cara hacia el juego.
export class PlazasNunoa {
  constructor(o) { this.partes = [new PlazaNunoa(o), new Norte(o)]; this.group = new THREE.Group(); this.group.add(...this.partes.map((p) => p.group)); }
  dentro(x, z) { return this.partes.some((p) => p.dentro(x, z)) || despejado(x, z); } // para props.js: aquí no se siembra nada
  filtra(d, formas) { return this.partes.reduce((q, p) => p.filtra(q, formas), d); }
  choca(x, z, y) { for (const p of this.partes) [x, z] = p.choca(x, z, y); return [x, z]; }
  piso(x, z) { return Math.max(...this.partes.map((p) => p.piso(x, z))); }
  despejado(x, z) { return despejado(x, z); } // sin hileras genéricas
  sinVereda(x, z) { return this.partes[1].sinVereda(x, z); }
  update(camera, elev) { for (const p of this.partes) p.update(camera, elev); }
}
