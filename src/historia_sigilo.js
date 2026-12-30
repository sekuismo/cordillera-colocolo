// Lo que la historia pinta en el suelo: las flechas del camino (Guia) y lo que ven los demás (Sigilo).
// Pasar piola: gente que hace su ronda y mira. Lo que ve cada uno se pinta en el suelo, recortado por los muros; estar ahí sube la
// sospecha, más rápido de cerca y corriendo. Correr al lado de alguien lo hace darse vuelta. Al llenarse, se pierde (historia.js).
import * as THREE from 'three';

const RAYOS = 18, PASO = 0.55, enAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Flechas en el suelo que muestran por dónde sigue el camino, los próximos metros.
const FLECHAS = 14;
export class Guia {
  constructor(h) {
    this.h = h; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLECHAS * 18), 3)); g.setAttribute('lejos', new THREE.BufferAttribute(new Float32Array(FLECHAS * 6), 1)); const I = [];
    for (let i = 0; i < FLECHAS; i++) for (const k of [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4]) I.push(i * 6 + k); g.setIndex(I); // punta y dos brazos
    this.m = new THREE.Mesh(g, mirada(h.env.uniforms.uLogF)); this.m.material.uniforms.uFuerza.value = 0.8; this.m.frustumCulled = false; this.m.renderOrder = 3; this.m.name = 'guia'; this.m.visible = false; h.scene.add(this.m);
  }
  // P: lo que queda del camino, desde el jugador. paso: metros entre flechas; ancho: medio ancho de cada una.
  pinta(P, paso, ancho) {
    const a = this.m.geometry.attributes, { h } = this; let n = 0, falta = paso * 1.2;
    for (let i = 1; i < P.length && n < FLECHAS; i++) {
      const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-3) continue; const ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l; let s = falta;
      for (; s < l && n < FLECHAS; s += paso, n++) { const x = p[0] + ux * s, z = p[1] + uz * s, y = h.suelo(x, z) + 0.13; let k = n * 6; for (const at of [0, -ancho * 0.75]) for (const la of [-1, 0, 1]) { const ad = at - Math.abs(la) * ancho * 0.8; a.position.setXYZ(k, x + ux * ad - uz * la * ancho, y, z + uz * ad + ux * la * ancho); a.lejos.setX(k++, n / FLECHAS); } }
      falta = s - l;
    }
    this.m.geometry.setDrawRange(0, n * 12); a.position.needsUpdate = a.lejos.needsUpdate = true; this.m.visible = n > 0;
  }
  quita() { this.m.parent?.remove(this.m); this.m.geometry.dispose(); this.m.material.dispose(); }
}
// El juego usa profundidad logarítmica propia: el material también la escribe.
export const mirada = (uLogF) => new THREE.ShaderMaterial({ uniforms: { uLogF, uColor: { value: new THREE.Color(1, 0.62, 0.05) }, uFuerza: { value: 0.3 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'attribute float lejos; varying float vD, vL; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); vD = 1.0 + gl_Position.w; vL = lejos; }',
  fragmentShader: 'uniform vec3 uColor; uniform float uFuerza, uLogF; varying float vD, vL; void main() { gl_FragDepth = log2(max(1e-6, vD)) * uLogF * 0.5; gl_FragColor = vec4(uColor, uFuerza * (1.0 - 0.55 * vL)); }' });
export class Sigilo {
  // guardias: [{ g: persona, P: puntos de su ronda, v: rapidez, espera: s en cada punta, alcance: m, medio: rad a cada lado }]
  constructor(h, guardias) {
    this.h = h; this.nivel = 0; this.turno = 0; this.visto = null; this.G = guardias.map((o) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYOS + 2) * 3), 3)); const I = []; for (let i = 1; i <= RAYOS; i++) I.push(0, i, i + 1); geo.setIndex(I); const L = new Float32Array(RAYOS + 2).fill(1); L[0] = 0; geo.setAttribute('lejos', new THREE.BufferAttribute(L, 1));
      const m = new THREE.Mesh(geo, mirada(h.env.uniforms.uLogF)); m.frustumCulled = false; m.renderOrder = 3; m.name = 'mirada'; h.scene.add(m);
      o.g.fijo = true; return { v: 1.15, espera: 2.2, alcance: 11, medio: 0.55, i: 0, t: 1, ...o, m };
    });
  }
  // Se va por P y se queda s segundos mirando para allá; después vuelve a su ronda.
  distrae(g, P, s) { const o = this.G.find((q) => q.g === g); o.fuera = s; o.g.va = { P: P.slice(), v: 2 }; }
  _choca(x, z) { const y = this.h.hf.height(x, z), c = this.h.player.collide(x, z, y); return Math.hypot(c[0] - x, c[1] - z) > 0.02; }
  _alcance(g, a, l) { const s = Math.sin(a), c = Math.cos(a); for (let d = PASO; d < l; d += PASO) if (this._choca(g.x + s * d, g.z + c * d)) return d; return l; }
  _pinta(o) {
    const g = o.g, p = o.m.geometry.attributes.position, { h } = this; p.setXYZ(0, g.x, g.y + 0.14, g.z);
    for (let i = 0; i <= RAYOS; i++) { const a = g.yaw - o.medio + (2 * o.medio * i) / RAYOS, l = this._alcance(g, a, o.alcance), x = g.x + Math.sin(a) * l, z = g.z + Math.cos(a) * l; p.setXYZ(i + 1, x, h.suelo(x, z) + 0.14, z); }
    p.needsUpdate = true; o.m.visible = true;
  }
  update(dt) {
    const { h } = this, p = h.player; let sube = 0; this.visto = null;
    this.G.forEach((o, k) => {
      const g = o.g; if (!g.va) {
        if (o.fuera > 0) { o.fuera -= dt; if (o.fuera <= 0) { o.i = 0; g.va = { P: [o.P[0]], v: o.v }; } }
        else if (o.oye > 0) { o.oye -= dt; g.yaw += enAngulo(o.hacia - g.yaw) * (1 - Math.exp(-dt * 4)); } else if ((o.t -= dt) <= 0) { o.i = (o.i + 1) % o.P.length; o.t = o.espera; g.va = { P: [o.P[o.i]], v: o.v }; }
      }
      const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), corre = p.speed > 4;
      if (corre && d < 6.5 && !(o.fuera > 0)) { o.oye = 2; o.hacia = a; if (g.va) { g.va = null; o.i = (o.i + o.P.length - 1) % o.P.length; o.t = 0; } }
      const ve = d < 1.2 || (d < o.alcance && Math.abs(enAngulo(a - g.yaw)) < o.medio && this._alcance(g, a, d - 0.6) >= d - 0.6);
      if (ve) { sube = Math.max(sube, (0.3 + 1.1 * (1 - d / o.alcance)) * (corre ? 1.6 : 1)); this.visto = g; }
      if ((this.turno + k) % 4 === 0) this._pinta(o); const U = o.m.material.uniforms; U.uColor.value.setRGB(1, ve ? 0.12 : 0.62, 0.05); U.uFuerza.value = ve ? 0.7 : 0.5;
    });
    this.turno++; this.nivel = Math.max(0, Math.min(1, this.nivel + (sube || -0.16) * dt)); return this.nivel >= 1;
  }
  quita() { for (const o of this.G) { o.m.parent?.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); o.g.va = null; } }
}
