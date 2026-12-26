// Superficie del agua en los cauces entre muros (Mapocho y canal San Carlos). Es una lámina propia, apenas sobre el lecho tallado,
// que se arma por celdas junto con los muros de infra.js. Se dibuja antes que el terreno: lo que tapa ya no se sombrea debajo.
// Coordenadas de cauce: s = metros aguas abajo por el eje (sin cortes entre tramos), l = metros hacia el lado de la normal.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { BANQUETA, MURO_RIO } from './carve.js';

const CELDA = 256, PASO = 3, NADA = 1e4;
// Gradas del Mapocho al poniente del puente Patronato, en metros aguas abajo de ese puente. Distancias estimadas en una foto libre de
// 2017 (Commons, Felipe Restrepo Acosta) con la altura del ojo y el horizonte: ±10 m. No se agregan otras: no hay foto que las ubique.
const GRADAS = { x: 14334, z: 42561, d: [82, 103, 128, 169] };

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 aS, aM, aB;
attribute vec3 aP;
attribute vec2 aT;
uniform vec4 uCaudal; // nivel del río y del canal (m sobre el lecho), avance del agua (m), cuánto café
varying vec4 vS, vM, vB;
varying vec3 vP, vRel;
varying vec2 vT;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += aS.w > 0.5 ? uCaudal.x : uCaudal.y;
  vRel = w.xyz - cameraPosition; vS = aS; vM = aM; vB = aB; vP = aP; vT = aT;
  gl_Position = logDepth(projectionMatrix * viewMatrix * w);
}
`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform sampler2D uNoise, uShadow;
uniform vec4 uCaudal;
uniform vec2 uCoreSize;
varying vec4 vS, vM, vB; // s, l, semiancho del agua, 1 = río | alto de muro a cada lado, distancia a él, medio largo de la cepa | sombra de puente: s0, s1, alto, sesgo
varying vec3 vP, vRel;   // cepa más cercana (s, l) y grada más cercana (s)
varying vec2 vT;         // sentido del agua en el mundo
void main() {
  float dist = length(vRel), s = vS.x, l = vS.y, hw = vS.z;
  vec3 V = vRel / dist;
  // Dos capas de ruido estiradas a lo largo y arrastradas aguas abajo; la fina corre más rápido.
  vec4 a = texture2D(uNoise, vec2((s - uCaudal.z) / 46.0, l / 21.0)), b = texture2D(uNoise, vec2((s - uCaudal.z * 1.5) / 9.0 + 0.37, l / 5.2 + 0.13 * a.x));
  float borde = hw - abs(l), centro = smoothstep(0.0, 0.35 * hw, borde), fuerza = vS.w > 0.5 ? 0.55 + 0.45 * uCaudal.w : 0.3;
  // Gradas: el agua se hunde en una franja oscura y revienta detrás.
  float dg = s - vP.z + 1.6 * a.w + 0.7 * b.w, hoyo = smoothstep(-6.0, -2.5, dg) * (1.0 - smoothstep(0.2, 1.4, dg)), salto = smoothstep(0.4, 1.6, dg) * exp(-max(dg - 3.0, 0.0) / 8.0);
  // Cepas (alargadas en el sentido del río): cojín de espuma en la punta y estela en V por los lados.
  vec2 dp = vec2(s - vP.x + vM.w, l - vP.y); float cojin = 1.0 - smoothstep(0.4, 1.3, length(vec2(dp.x + 1.0, dp.y * 0.55)) - 0.9);
  float estela = step(0.0, dp.x) * exp(-max(dp.x - 2.0 * vM.w, 0.0) / 7.0) * (1.0 - smoothstep(0.35, 1.1, abs(abs(dp.y) - 1.2 - dp.x * 0.09)));
  float cresta = a.w * 0.62 + b.w * 0.75;
  float espuma = smoothstep(0.60, 0.92, cresta + 0.12 * fuerza * centro) * fuerza * 0.75;
  espuma = max(espuma, salto * smoothstep(-0.55, 0.15, b.w + 0.5 * a.w));
  espuma = max(espuma, max(cojin, estela) * smoothstep(-0.45, 0.2, b.w));
  espuma = max(espuma, (1.0 - smoothstep(0.1, 0.6, borde + 0.5 * b.w)) * 0.35);
  // Normal: pendientes del ruido llevadas del cauce al mundo.
  vec2 g = (a.yz * vec2(0.0040, 0.0070) + b.yz * vec2(0.0045, 0.0070)) * (0.45 + 0.55 * fuerza), T = normalize(vT), L = vec2(-T.y, T.x);
  vec3 N = normalize(vec3(-(T * g.x + L * g.y), 1.0).xzy);
  // Sombra del relieve, de los muros y del puente más cercano, según el sol.
  vec2 uvC = (cameraPosition.xz + vRel.xz) / uCoreSize; float sol = textureLod(uShadow, uvC, 0.0).r;
  vec2 k = vec2(dot(uSunDir.xz, T), dot(uSunDir.xz, L)) / max(uSunDir.y, 0.04);
  float muro = k.y > 0.0 ? vM.y : vM.x, lejos = vM.z + (k.y > 0.0 ? -l : l);
  sol *= smoothstep(-0.4, 0.4, lejos - muro * abs(k.y));
  float q = s - l * vB.w + (k.x - k.y * vB.w) * vB.z, ancho = 0.4 + 0.05 * vB.z; // punto del tablero que tapa el sol
  float tapa = smoothstep(vB.x - ancho, vB.x + ancho, q) * (1.0 - smoothstep(vB.y - ancho, vB.y + ancho, q));
  sol *= 1.0 - tapa;
  float bajo = smoothstep(vB.x - 1.0, vB.x + 2.0, s - l * vB.w) * (1.0 - smoothstep(vB.y - 2.0, vB.y + 1.0, s - l * vB.w)); // techo encima
  // Agua turbia: café con leche en el deshielo, más gris y oscura con poca agua.
  vec3 agua = mix(vec3(0.082, 0.068, 0.046), vec3(0.116, 0.087, 0.055), uCaudal.w) * (0.92 + 0.28 * a.w + 0.34 * b.w) * (1.0 - 0.6 * hoyo);
  vec3 amb = mix(vec3(dot(uAmbient, vec3(0.333))), uAmbient, 0.15) * (1.0 - 0.65 * bajo);
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 c = agua * (uSunColor * ndl * sol + amb);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 R = reflect(V, N); R.y = abs(R.y) + 0.02;
  // El agua revuelta refleja poco, y al ras lo que se ve es el muro, no el cielo.
  vec3 cielo = skyColor(normalize(R)); cielo = mix(vec3(dot(cielo, vec3(0.333))), cielo, 0.45);
  c = mix(c, cielo * (1.0 - 0.8 * bajo) * mix(0.35, 1.0, smoothstep(0.02, 0.30, R.y)), min(fres * 0.45, 0.22) * (1.0 - 0.6 * hoyo));
  c = mix(c, vec3(0.62, 0.58, 0.50) * (uSunColor * (0.25 + 0.6 * ndl) * sol + amb), clamp(espuma, 0.0, 1.0) * 0.82);
  c += uSunColor * pow(max(dot(R, uSunDir), 0.0), 90.0) * 0.7 * sol * (1.0 - espuma);
  c = applyFog(c, cameraPosition.y, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Caudal relativo (0 = estiaje, 1 = deshielo) para una fracción de año que parte el 21 de diciembre. Sigue la forma del promedio
// mensual del Mapocho en Los Almendros (boletín DGA, junio de 2021): mínimo a mediados de abril y máximo a mediados de noviembre.
export function caudal(anio) {
  const MIN = 0.315, MAX = 0.9, t = (((anio - MIN) % 1) + 1) % 1, sube = MAX - MIN;
  return 0.5 - 0.5 * Math.cos(Math.PI * (t < sube ? t / sube : 1 + (t - sube) / (1 - sube)));
}

export class Rio {
  constructor({ hf, env, infra, noise, shadowTex, manifest }) {
    this.hf = hf; this.infra = infra; this.group = new THREE.Group(); this.celdas = new Map(); this.avance = 0; this.t = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...env, uNoise: { value: noise }, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uCaudal: { value: new THREE.Vector4(0.3, 0.3, 0, 0.5) } } });
    this.gradas = [];
    for (const c of infra.cadenas) { let best = 12, s0 = null; for (const m of c) { const d = Math.hypot(m.a.x - GRADAS.x, m.a.z - GRADAS.z); if (m.rio && d < best) { best = d; s0 = m.a.s; } } if (s0 !== null) this.gradas.push({ c, s: GRADAS.d.map((d) => s0 + d) }); }
    for (const c of infra.cadenas) for (const m of c) m.cadena = c;
  }
  // Puentes que cruzan cerca de un trozo: franja de sombra [s0, s1] en el eje, alto del tablero y sesgo.
  _puente(m, lista) {
    const dx = m.b.x - m.a.x, dz = m.b.z - m.a.z, L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L, out = [];
    for (const b of lista) for (let i = 0; i < b.pts.length - 2; i += 2) {
      const ex = b.pts[i + 2] - b.pts[i], ez = b.pts[i + 3] - b.pts[i + 1], E = Math.hypot(ex, ez); if (E < 0.1) continue;
      const cu = (ex * tx + ez * tz) / E, cn = (-ex * tz + ez * tx) / E; if (Math.abs(cn) < 0.4) continue; // va a lo largo del cauce
      const det = dx * ez - dz * ex, wx = b.pts[i] - m.a.x, wz = b.pts[i + 1] - m.a.z, u = (wx * ez - wz * ex) / det, v = (wx * dz - wz * dx) / det;
      if (v < -0.05 || v > 1.05 || Math.abs(u * L) > 45) continue;
      const st = this.infra._profile(b), px = m.a.x + dx * u, pz = m.a.z + dz * u; let q = st[0]; for (const e of st) if (Math.hypot(e.x - px, e.z - pz) < Math.hypot(q.x - px, q.z - pz)) q = e;
      const s = m.a.s + u * L, w = (b.hw + b.walk + 0.2) / Math.abs(cn), y = q.y - 0.8 - this.hf.height(px, pz, true); if (y > 1.2) out.push([s - w, s + w, y, cu / cn]);
    }
    if (!out.length) return [NADA, NADA + 1, 0, 0];
    const mid = (m.a.s + m.b.s) / 2, lejos = (o) => Math.max(0, o[0] - mid, mid - o[1]); out.sort((p, q) => lejos(p) - lejos(q));
    const r = out[0]; for (const o of out) if (o !== r && o[0] - r[1] < 5 && r[0] - o[1] < 5) { r[0] = Math.min(r[0], o[0]); r[1] = Math.max(r[1], o[1]); } // puentes pegados: una sola sombra
    return r;
  }
  _celda(key) {
    const i = Math.floor(key / 8192), ax = (i + 0.5) * CELDA, az = (key - i * 8192 + 0.5) * CELDA, hf = this.hf, pos = [], aS = [], aM = [], aB = [], aP = [], aT = [], ix = [];
    const cerca = this.infra.bridges.filter((b) => Math.hypot(b.pts[0] - ax, b.pts[1] - az) < 500 || Math.hypot(b.pts[b.pts.length - 2] - ax, b.pts[b.pts.length - 1] - az) < 500), cepas = cerca.flatMap((b) => this.infra._cepas(b));
    for (const m of this.infra.muros.get(key)) {
      const L = m.b.s - m.a.s, mid = (m.a.s + m.b.s) / 2, tx = (m.b.x - m.a.x) / L, tz = (m.b.z - m.a.z) / L, extra = m.rio ? 0.15 - BANQUETA : 0.45, P = this._puente(m, cerca);
      let cep = [NADA, 0, 0], dc = 30; for (const q of cepas) { const wx = q.x - m.a.x, wz = q.z - m.a.z, u = wx * tx + wz * tz, v = -wx * tz + wz * tx, d = Math.abs(m.a.s + u - mid); if (Math.abs(v) < m.a.hw && d < dc) { dc = d; cep = [m.a.s + u, v, q.largo]; } }
      let gr = -NADA; for (const g of this.gradas) if (g.c === m.cadena) for (const s of g.s) if (Math.abs(s - mid) < Math.abs(gr - mid)) gr = s;
      if (Math.abs(gr - mid) > 30) gr = NADA; // aguas arriba de una grada inexistente no pasa nada
      const n = Math.max(2, Math.ceil((2 * m.a.hw) / PASO)), v0 = pos.length / 3;
      for (const p of [m.a, m.b]) {
        const w = p.hw + extra, y = this.infra._lecho(p), alto = (lado) => { const e = p.hw + MURO_RIO + 0.6; return Math.max(0, hf.height(p.x + p.nx * lado * e, p.z + p.nz * lado * e, true) - y - 0.3); }, [izq, der] = (p.altos ??= [alto(-1), alto(1)]); // la estación la comparten dos trozos
        for (let j = 0; j <= n; j++) {
          const l = w * ((2 * j) / n - 1); pos.push(p.x + p.nx * l - ax, y, p.z + p.nz * l - az);
          aS.push(p.s, l, w, m.rio ? 1 : 0); aM.push(izq, der, p.hw + (m.rio ? 0.8 : 1), cep[2]); aB.push(...P); aP.push(cep[0], cep[1], gr); aT.push(tx, tz);
        }
      }
      for (let j = 0; j < n; j++) { const a = v0 + j, b = a + n + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(), at = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
    at('position', pos, 3); at('aS', aS, 4); at('aM', aM, 4); at('aB', aB, 4); at('aP', aP, 3); at('aT', aT, 2); g.setIndex(ix); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
    const o = new THREE.Mesh(g, this.mat); o.position.set(ax, 0, az); o.updateMatrixWorld(); o.matrixAutoUpdate = false; o.renderOrder = -5; this.group.add(o); return o;
  }
  // Por cuadro: avanza la corriente y arma a lo más una celda. Más allá de ~600 m el cauce no está tallado y no hay nada que cubrir.
  update(camera, dt, anio, tormenta) {
    const q = Math.min(1, caudal(anio) + 0.35 * tormenta), u = this.mat.uniforms.uCaudal.value, cam = camera.position; // un temporal lo hace crecer
    this.avance = (this.avance + dt * (1.1 + 1.7 * q)) % 23460; // múltiplo de los dos períodos: la corriente no salta al dar la vuelta
    u.set(0.36 + 0.3 * q, 0.34 + 0.2 * q, this.avance, q);
    const cx = Math.floor(cam.x / CELDA), cz = Math.floor(cam.z / CELDA), lejos = (k) => { const i = Math.floor(k / 8192); return Math.hypot((i + 0.5) * CELDA - cam.x, (k - i * 8192 + 0.5) * CELDA - cam.z); };
    let best = null, bd = 800;
    for (let i = cx - 4; i <= cx + 4; i++) for (let j = cz - 4; j <= cz + 4; j++) { const k = i * 8192 + j; if (this.infra.muros.has(k) && !this.celdas.has(k) && lejos(k) < bd) { bd = lejos(k); best = k; } }
    if (best !== null) this.celdas.set(best, this._celda(best));
    for (const [k, o] of this.celdas) if (lejos(k) > 1200) { if (o) { this.group.remove(o); o.geometry.dispose(); } this.celdas.delete(k); }
  }
}
