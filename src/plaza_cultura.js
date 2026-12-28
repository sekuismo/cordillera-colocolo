// Piso frente a la Estación Mapocho (Plaza de la Cultura) y de la explanada de atrás. La plaza es de adoquín gris con fajas
// claras en diagonal: una losa corrida y, al lado, una escalera de losas. Contorno de la plaza: way 122150897, © colaboradores
// de OpenStreetMap (ODbL). El dibujo se leyó rectificando fotos de Wikimedia Commons de Carlos Figueroa (CC BY-SA 4.0); el de
// la explanada (losas rosadas con fajas pálidas), de una de Falk2 (CC BY-SA 4.0). El largo de la explanada y dónde cae cada
// faja fuera de esas fotos son estimados. La vereda ancha del Mercado Central, de piedra gris oscura en hiladas, se leyó en
// fotos de usachino (CC BY-SA 3.0); llega hasta la calzada del juego. Mismo sistema que plaza_san_jose.js: va sobre el relieve.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

// Marco de cada piso: o es el origen y u la dirección de s; d va hacia adentro del edificio (igual que en cuadra.js).
const ESTACION = { o: [13547.3, 42443.3], u: [0.27515, -0.9614] }, MERCADO = { o: [13836.9, 42529.8], u: [-0.99929, 0.0377] };
const local = (m, x, z) => { const a = x - m.o[0], b = z - m.o[1]; return [a * m.u[0] + b * m.u[1], a * m.u[1] - b * m.u[0]]; };
const mundo = (m, s, d) => [m.o[0] + s * m.u[0] + d * m.u[1], m.o[1] + s * m.u[1] - d * m.u[0]];
const PLAZA = [[13563.7, 42381.1], [13564, 42379.8], [13565.8, 42373.4], [13614.8, 42386.6], [13605.6, 42420], [13603.9, 42426.2], [13601.1, 42434.4], [13598.8, 42440], [13596.3, 42444.2], [13592.6, 42447.9], [13588.3, 42451.1], [13584.7, 42452.8], [13581, 42453.8], [13576.4, 42453.8], [13570.9, 42453.1], [13545.1, 42445.9], [13545.8, 42443.6], [13563.7, 42381.1]].slice(0, -1).map((p) => local(ESTACION, ...p));
const ATRAS = [[10, 157.6], [54, 149.2], [54, 232], [10, 232]];           // explanada de atrás, estimada en la foto
const COSTADO = [[61.5, -4], [70, -4], [70, 150], [54, 150], [54, 92], [61.5, 90]]; // paso entre la nave y el río: sin matas
const FRENTE = [[-26, -6.5], [-13.9, -12.6], [3.9, -15.9], [22.8, -19.4], [38.2, -23], [47.9, -24.9], [70, -29.2], [70, -6.4], [66.1, -6.4], [66.1, 3.9], [57.3, 3.9], [57.3, 2.1], [55.2, 0], [2.2, 0], [0.2, 2.3], [0.3, 12.5], [-9.2, 12.6], [-9.2, 13.8], [-22.7, 14], [-26, 14]];
const PISOS = [{ P: PLAZA, m: ESTACION }, { P: ATRAS, m: ESTACION }, { P: FRENTE, m: MERCADO }]; // en el orden de los tres dibujos del shader
const ALTO = 0.07, PASO = 1.5, MALLA = 0.75; // m sobre el relieve, celda de alturas y celda dibujada
const dentro = (P, x, z) => {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < P[i][0] + ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1])) d = !d;
  return d;
};
// Recorta un polígono convexo (una celda) contra otro: aquí, contra cada borde de una pieza convexa.
const recorta = (C, P, signo) => {
  for (let i = 0, j = P.length - 1; i < P.length && C.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i], f = (p) => signo * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)), S = [];
    for (let k = 0, m = C.length - 1; k < C.length; m = k++) {
      const a = f(C[m]), b = f(C[k]); if ((a < 0) !== (b < 0)) { const t = a / (a - b); S.push([C[m][0] + (C[k][0] - C[m][0]) * t, C[m][1] + (C[k][1] - C[m][1]) * t]); }
      if (b >= 0) S.push(C[k]);
    }
    C = S;
  }
  return C;
};
const area = (P) => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 sdt; // s, d y qué piso: 0 plaza, 1 explanada, 2 vereda del Mercado
varying vec3 vRel, vN, vSdt;
varying vec2 vXZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vN = normal; vXZ = wp.xz; vSdt = sdt;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Profundidad 6 cm más cerca: va por vértice y, junto a la cámara, el relieve de abajo le ganaba por el tamaño de sus triángulos.
  gl_Position.z = (log2(max(1e-6, 0.94 + gl_Position.w)) * uLogF - 1.0) * gl_Position.w;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN, vSdt;
varying vec2 vXZ;
float azar(vec2 p) { p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
float franja(float v, float a, float b) { float w = max(fwidth(v), 0.001); return smoothstep(a - w * 0.5, a + w * 0.5, v) * (1.0 - smoothstep(b - w * 0.5, b + w * 0.5, v)); }
// junta de una trama trabada de celdas \`l\`; se desvanece cuando ya no cabe en un píxel
float junta(vec2 q, vec2 ancho) {
  vec2 f = fwidth(q); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 h = 0.5 - abs(fract(q) - 0.5);
  return max(1.0 - smoothstep(ancho.x, ancho.x + f.x, h.x), 1.0 - smoothstep(ancho.y, ancho.y + f.y, h.y)) * (1.0 - smoothstep(0.2, 0.7, max(f.x, f.y)));
}
void main() {
  float dist = length(vRel), mancha = ruido(vXZ * 0.09) - 0.5, grano = ruido(vXZ * 1.7) - 0.5;
  vec2 p = vSdt.xy; vec3 alb;
  if (vSdt.z < 0.5) {
    // adoquín de 10 x 10 cm
    vec2 q = p / 0.105, f = fwidth(q); float lejos = smoothstep(0.3, 0.9, max(f.x, f.y));
    float tono = mix(azar(floor(vec2(q.x + 0.5 * mod(floor(q.y), 2.0), q.y))), 0.5, lejos);
    alb = vec3(0.228, 0.232, 0.232) * (0.84 + 0.32 * tono) * (1.0 - 0.42 * junta(q, vec2(0.07)) - 0.05 * lejos);
    // fajas a 17 grados de la normal al frente, cada 8,5 m: losa corrida de 1,3 m y escalera de losas de 1,7 m
    vec2 g = vec2(0.956 * p.x + 0.292 * p.y, -0.292 * p.x + 0.956 * p.y);
    float u = mod(g.x + 2.0, 8.5), pel = g.y / 1.55;
    float losa = franja(u, 0.0, 1.25), esc = franja(u, 1.5, 3.1) * mix(franja(fract(pel), 0.08, 0.92), 0.84, smoothstep(0.2, 0.6, fwidth(pel)));
    // la faja que las cruza en el otro sentido
    float w = dot(p - vec2(29.0, -28.0), vec2(0.57, 0.82)); losa = max(losa, franja(mod(w + 0.65, 24.0), 0.0, 1.3));
    float pieza = azar(floor(vec2(u / 1.6, g.y / 0.8)));
    vec3 clara = vec3(0.385, 0.385, 0.37) * (0.95 + 0.1 * pieza);
    alb = mix(alb, clara, max(losa * 0.72, esc));
    // borde de pastelón acanalado, beige gris, junto a las gradas
    float borde = franja(p.y, -9.4, -7.0); alb = mix(alb, vec3(0.30, 0.28, 0.25) * (1.0 - 0.2 * junta(p / vec2(0.8, 0.4), vec2(0.015, 0.03))), borde);
  } else if (vSdt.z > 1.5) {
    // hiladas de piedra de 40 cm, de lado a lado del frente, con piezas de 60 cm
    vec2 q = vec2(p.x / 0.6, p.y / 0.4);
    alb = vec3(0.150, 0.146, 0.142) * (0.88 + 0.24 * mix(azar(floor(vec2(q.x + 0.5 * mod(floor(q.y), 2.0), q.y))), 0.5, smoothstep(0.3, 0.9, max(fwidth(q.x), fwidth(q.y))))) * (1.0 - 0.45 * junta(q, vec2(0.02, 0.035)));
  } else {
    alb = vec3(0.47, 0.375, 0.33) * (0.95 + 0.1 * azar(floor(p / 0.6))) * (1.0 - 0.2 * junta(p / 0.6, vec2(0.02)));
    float dd = p.y - 157.0; vec2 k = vec2(p.x - 32.0, dd);
    float faja = max(franja(mod(dd, 9.0), 0.0, 0.9), max(franja(mod(abs(k.x) + 0.35 * dd, 11.0), 0.0, 0.9), 0.0));
    alb = mix(alb, vec3(0.55, 0.51, 0.45), faja);
  }
  alb *= 1.0 + 0.16 * mancha + 0.12 * grano;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel); vec3 N = normalize(vN);
  vec3 c = alb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + uAmbient * (0.55 + 0.45 * N.y));
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, dist), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class PlazaCultura {
  // sigue: el otro piso construido (San José de Maipo); props.js pregunta a uno solo y este le pasa lo que no es suyo.
  constructor({ hf, env, shadowTex, manifest, sigue }) {
    this.hf = hf; this.sigue = sigue; this.group = new THREE.Group(); this.built = false;
    this.uniforms = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
  }
  _en(x, z) { return x > 13290 && x < 13880 && z > 42260 && z < 42570; }
  _piso(x, z) { return this._en(x, z) ? PISOS.find((q) => dentro(q.P, ...local(q.m, x, z))) : undefined; }
  orilla(x, z) { return !!this._piso(x, z) || this.sigue.orilla(x, z); }
  pisado(x, z) { if (!this._en(x, z)) return this.sigue.pisado(x, z); return !!this._piso(x, z) || dentro(COSTADO, ...local(ESTACION, x, z)); }
  // El relieve tiene arrugas más finas que una celda y asomaban por el adoquín: cada nudo toma lo más alto que haya a 1,5 m.
  _nudo(m, i, j) {
    const Y = (m.Y ||= new Map()), guarda = (k, f) => { let y = Y.get(k); if (y === undefined) Y.set(k, (y = f())); return y; };
    return guarda((i + 500) * 2048 + j + 500, () => {
      let t = -Infinity;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = i * 2 + a, q = j * 2 + b; t = Math.max(t, guarda(-((p + 1000) * 4096 + q + 1000), () => this.hf.height(...mundo(m, (p * PASO) / 2, (q * PASO) / 2), true))); }
      return t + ALTO;
    });
  }
  _alto(m, s, d) { const a = s / PASO, b = d / PASO, i = Math.floor(a + 1e-6), j = Math.floor(b + 1e-6), u = a - i, v = b - j; return (this._nudo(m, i, j) * (1 - u) + this._nudo(m, i + 1, j) * u) * (1 - v) + (this._nudo(m, i, j + 1) * (1 - u) + this._nudo(m, i + 1, j + 1) * u) * v; }
  cota(x, z) { const q = this._piso(x, z); return q ? this._alto(q.m, ...local(q.m, x, z)) : -Infinity; }
  update(px, pz) {
    if (this.built || Math.hypot(px - 13600, pz - 42420) > 1500) return;
    this.built = true;
    const pos = [], nrm = [], sdt = [], O = ESTACION.o;
    const pon = ([s, d], t) => { const m = PISOS[t].m, [x, z] = mundo(m, s, d); pos.push(x - O[0], this._alto(m, s, d), z - O[1]); nrm.push(0, 1, 0); sdt.push(s, d, t); };
    const triangulos = (P) => THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), []).map((t) => t.map((i) => P[i]));
    PISOS.forEach(({ P }, t) => {
      for (const T of triangulos(P)) { // cada triángulo del contorno, partido en celdas para que siga el relieve
        const S = T.map((p) => p[0]), D = T.map((p) => p[1]), signo = Math.sign(area(T));
        for (let i = Math.floor(Math.min(...S) / MALLA); i * MALLA < Math.max(...S); i++) for (let j = Math.floor(Math.min(...D) / MALLA); j * MALLA < Math.max(...D); j++) {
          const a = i * MALLA, b = j * MALLA, C = recorta([[a, b], [a + MALLA, b], [a + MALLA, b + MALLA], [a, b + MALLA]], T, signo);
          for (let k = 2; k < C.length; k++) { pon(C[0], t); pon(C[k - 1], t); pon(C[k], t); }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('sdt', new THREE.Float32BufferAttribute(sdt, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    m.position.set(O[0], 0, O[1]); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m);
  }
}
