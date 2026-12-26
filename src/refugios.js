// Refugios de montaña que ninguna huella trae (o que la huella dibuja como una caja cualquiera). El punto es el de
// OpenStreetMap. Vistos en fotos libres: Plantat (piedra, techo de zinc de una sola agua) y el domo del Provincia; el del
// San Ramón es un domo según las guías. Agostini es de madera (Andeshandbook). Medidas a ojo; el resto, forma supuesta.
// Cada uno es una malla chica que se arma a menos de 5 km y se suelta al alejarse.
import { Mesher } from './hitos_pueblo.js';
import * as THREE from 'three';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';

const LONA = [0.46, 0.46, 0.44], MADERA = [0.20, 0.13, 0.08], PIEDRA = [0.24, 0.21, 0.19], OSCURO = [0.05, 0.04, 0.035], AZUL = [0.20, 0.29, 0.36], ZINC = [0.34, 0.35, 0.36], AMBAR = [0.42, 0.24, 0.07];
// hito: reemplaza la caja genérica que hay en ese punto (ver Relevados)
export const REFUGIOS = [
  { n: 'Provincia', lat: -33.426767, lon: -70.434319, tipo: 'domo', d: 7.5, hito: 'domo' },
  { n: 'San Ramón', lat: -33.481265, lon: -70.432228, tipo: 'domo', d: 6, hito: 'domo' },
  { n: 'Unidos por la cumbre', lat: -33.326807, lon: -70.283304, tipo: 'domo', d: 6, hito: 'domo' },
  { n: 'Plantat', lat: -33.801341, lon: -69.966417, tipo: 'piedra', l: 8, a: 5.5, giro: 0.5 },
  { n: 'Agostini', lat: -33.252453, lon: -70.219104, tipo: 'madera', l: 4, a: 3, giro: 0.3 },
  { n: 'Federación', lat: -33.261807, lon: -70.230566, tipo: 'madera', l: 5, a: 3.5, giro: -0.4 },
  { n: 'Glaciar Echaurren', lat: -33.575803, lon: -70.127951, tipo: 'madera', l: 6, a: 4, giro: 0.2 },
  { n: 'Volcán Tupungato', lat: -33.35283, lon: -69.888117, tipo: 'madera', l: 6, a: 4, giro: 0 },
];

// Dónde va el cartel de un refugio: parado al lado, del costado más alto, para que la construcción no lo tape.
// (x, z) es el punto del cartel y w su ancho. Devuelve { x, y, z, yaw } o null si ahí no hay refugio.
export function cartelRefugio(list, hf, x, z, w) {
  const r = list && list.find((q) => Math.hypot(q.x - x, q.z - z) < 12); if (!r) return null;
  const yaw = r.giro || 0, tx = Math.cos(yaw), tz = -Math.sin(yaw), lado = (r.d || r.l) / 2 + w / 2 + 1; let best = null;
  for (const s of [1, -1]) {
    const cx = r.x + tx * lado * s, cz = r.z + tz * lado * s, y = Math.max(...[-0.5, 0, 0.5].map((k) => hf.height(cx + tx * w * k, cz + tz * w * k, true)));
    if (!best || y > best.y) best = { x: cx, y, z: cz, yaw };
  }
  best.y += 1.9; return best;
}

export class Refugios {
  constructor({ hf, env, shadowTex, manifest }) {
    this.hf = hf; this.group = new THREE.Group();
    this.list = REFUGIOS.map((r) => ({ ...r, x: (r.lon - manifest.core.west) * manifest.mPerDegLon, z: (manifest.core.north - r.lat) * manifest.mPerDegLat, mesh: null }));
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } }, vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide });
  }
  update(px, pz) {
    for (const r of this.list) {
      const d = Math.hypot(px - r.x, pz - r.z);
      if (!r.mesh && d < 5000) { const M = new Mesher(r.x, r.z); this['_' + r.tipo](M, r); this.group.add((r.mesh = M.mesh(this.mat))); r.mesh.frustumCulled = true; }
      else if (r.mesh && d > 6000) { this.group.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh = null; }
    }
  }
  _base(r, L, W) { // piso: el punto más alto bajo la planta, para que el cerro no entre por el suelo
    let y = -Infinity; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) y = Math.max(y, this.hf.height(r.x + a * L / 2, r.z + b * W / 2, true)); return y;
  }
  _domo(M, r) { // geodésico de lona sobre tarima, con ventanas triangulares arriba
    const R = r.d / 2, y = this._base(r, R, R), N = 10, P = (k, a, e) => { const t = ((k + a) / N) * Math.PI * 2; return [r.x + Math.sin(t) * Math.cos(e) * R, y + 0.3 + Math.sin(e) * R * 0.98, r.z + Math.cos(t) * Math.cos(e) * R]; };
    for (const g of [0, 0.785]) M.box(r.x, y - 1.6, r.z, r.d * 0.74, 1.9, r.d * 0.74, g, PIEDRA);
    const E = [0, 0.45, 0.95, Math.PI / 2];
    for (let k = 0; k < N; k++) for (let f = 0; f < 3; f++) {
      const s0 = (f % 2) / 2, s1 = ((f + 1) % 2) / 2, a = P(k, s0, E[f]), b = P(k + 1, s0, E[f]), c = P(k + (s1 > s0 ? 0 : 1), s1, E[f + 1]);
      M.tri(a, b, c, f === 2 && k % 3 === 0 ? AMBAR : LONA);
      if (f < 2) M.tri(b, P(k + (s1 > s0 ? 1 : 2), s1, E[f + 1]), c, LONA);
    }
    M.box(r.x, y + 0.3, r.z + R * 0.93, 1.0, 1.7, 0.5, 0, MADERA);
  }
  _piedra(M, r) { // muros de piedra y techo de zinc azul de una sola agua
    const y = this._base(r, r.l * 0.7, r.a * 0.7), c = Math.cos(r.giro), s = Math.sin(r.giro), P = (a, h, b) => [r.x + c * a + s * b, y + h, r.z - s * a + c * b], l = r.l / 2, w = r.a / 2;
    M.box(r.x, y - 2, r.z, r.l, 4.1, r.a, r.giro, PIEDRA);
    for (const e of [-l, l]) M.tri(P(e, 2.1, -w), P(e, 2.1, w), P(e, 3.0, -w), PIEDRA);
    M.quad(P(-l, 2.1, -w), P(l, 2.1, -w), P(l, 3.0, -w), P(-l, 3.0, -w), PIEDRA);
    M.quad(P(-l - 0.4, 3.12, -w - 0.3), P(l + 0.4, 3.12, -w - 0.3), P(l + 0.4, 2.1, w + 0.4), P(-l - 0.4, 2.1, w + 0.4), AZUL);
    const cara = (a, h, sx, sy, col) => { const q = P(a, 0, w + 0.03); M.box(q[0], y + h, q[2], sx, sy, 0.1, r.giro, col); };
    cara(0.6, 0, 1, 1.9, OSCURO); cara(-2, 0.9, 1.1, 0.8, OSCURO); cara(2.6, 0.9, 1.1, 0.8, OSCURO);
  }
  _madera(M, r) { // caseta de tablas con techo de zinc a dos aguas
    const y = this._base(r, r.l * 0.7, r.a * 0.7), c = Math.cos(r.giro), s = Math.sin(r.giro);
    M.box(r.x, y - 1.5, r.z, r.l, 3.6, r.a, r.giro, MADERA); M.gable(r.x, y + 2.1, r.z, r.l + 0.4, r.a + 0.5, 0.9, r.giro, ZINC, MADERA);
    M.box(r.x + s * (r.a / 2 + 0.03), y, r.z + c * (r.a / 2 + 0.03), 0.8, 1.7, 0.1, r.giro, OSCURO);
  }
}
