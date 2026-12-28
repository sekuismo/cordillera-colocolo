// Carteles: el nombre real de cada local, servicio o lugar (OpenStreetMap, data/zones/pois/, armado por
// tools/build_pois.mjs), puesto como letrero en la fachada del edificio donde está y mirando a su calle. Si ahí no
// hay edificio cargado, va en un poste al borde de la vereda (nunca en la calzada ni en el agua) y se lee por los dos lados.
// Todos los carteles cercanos se pintan en un solo lienzo (una casilla por cartel) y se dibujan con una sola malla
// instanciada: cuesta una textura y una llamada de dibujo.
import * as THREE from 'three';
import { cartelRefugio } from './refugios.js';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

const ZONE = 4096, COLS = 8, ROWS = 16, CW = 256, CH = 64, MAX = COLS * ROWS, REACH = 230;
// Colores de tablero y de letra según el tipo (ver build_pois.mjs); el comercio sortea entre varios, como en la calle.
const STYLE = [
  [['#f4f1e6', '#b3261e'], ['#f2c531', '#1c1b17'], ['#1f4e8c', '#ffffff'], ['#2f6b3a', '#fdfbf2'], ['#c0392b', '#fff6d8'], ['#1c1c1c', '#f2c531'], ['#ffffff', '#1f3b73']],
  [['#7a1f1a', '#f6e7c1'], ['#f3e6c4', '#5a2d0c'], ['#22343a', '#f0d28a'], ['#e8dcc0', '#8c1c13']],
  [['#16407a', '#ffffff'], ['#0f5c3a', '#ffffff'], ['#ffffff', '#16407a']],
  [['#1d5c3f', '#ffffff'], ['#f4f1e6', '#1d3f6e']],
  [['#efe6cf', '#4a2c14'], ['#4a2c14', '#efe6cf']],
  [['#5b3a1e', '#f3e3bd'], ['#2c4a34', '#f1e9cf']],
  [['#3a3d42', '#f2f2f2'], ['#e9e6dc', '#2a2a2a']],
];

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // posición relativa al ancla (xyz) y giro en Y
attribute vec3 iSC;   // ancho, alto (m) y casilla del lienzo
uniform vec3 uCamRel;
varying vec2 vUv;
varying float vPlaca; // 1: placa baja o tablero de poste, con el texto por los dos lados
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w), x = position.x * iSC.x;
  vec3 wp = vec3(c * x, position.y * iSC.y, -s * x) + iPR.xyz;
  vN = vec3(s, 0.0, c); vRel = wp - uCamRel;
  vPlaca = step(iSC.y, 0.46);
  vUv = (vec2(mod(iSC.z, ${COLS}.0), floor(iSC.z / ${COLS}.0)) + vec2(uv.x, 1.0 - uv.y)) / vec2(${COLS}.0, ${ROWS}.0);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
// Postes de los carteles sin edificio: una caja por cartel, con la misma luz (el tablero es liso y va en gris).
const VERT_P = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;   // pie del poste relativo al ancla (xyz) y giro en Y
attribute float iH;
uniform vec3 uCamRel;
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w);
  vec3 p = position * vec3(0.07, iH, 0.07), wp = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPR.xyz;
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z); vRel = wp - uCamRel;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const FRAG_P = /* glsl */ `
${ATMOS_GLSL}
uniform float uCamY;
varying vec3 vRel, vN;
void main() {
  vec3 c = vec3(0.10, 0.10, 0.11) * (uSunColor * max(dot(normalize(vN), uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform sampler2D tMap;
uniform float uCamY;
varying vec2 vUv;
varying float vPlaca;
varying vec3 vRel, vN;
void main() {
  vec2 q = vUv;
  if (vPlaca > 0.5) {
    if (length(vRel) < 0.9) discard; // con la cámara encima no tapa la vista
    if (!gl_FrontFacing) q.x = (2.0 * floor(q.x * ${COLS}.0) + 1.0) / ${COLS}.0 - q.x; // el reverso también se lee
  }
  vec3 col = texture2D(tMap, q).rgb, N = normalize(vN);
  if (!gl_FrontFacing) { if (vPlaca < 0.5) col = vec3(0.10); N = -N; } // por detrás, la plancha: nunca el texto al revés
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const VECINO = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [4.2, 4.2], [4.2, -4.2], [-4.2, 4.2], [-4.2, -4.2]]; // un letrero con edificio encima o a 6 m no es placa de plaza
export class Signs {
  constructor({ env, hf, props }) {
    this.hf = hf; this.props = props; this.index = null; this.zones = new Map(); this.extra = []; // extra: carteles puestos a mano (pueblos.js)
    this.cv = document.createElement('canvas'); this.cv.width = COLS * CW; this.cv.height = ROWS * CH;
    this.g = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.anisotropy = 8;
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv); geo.setIndex(q.index);
    this.iPR = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.iSC = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    geo.setAttribute('iPR', this.iPR); geo.setAttribute('iSC', this.iSC); geo.instanceCount = 0;
    this.uniforms = { ...env, tMap: { value: this.tex }, uCamRel: { value: new THREE.Vector3() }, uCamY: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    const gp = new THREE.InstancedBufferGeometry(), bx = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    gp.setAttribute('position', bx.attributes.position); gp.setAttribute('normal', bx.attributes.normal); gp.setIndex(bx.index);
    this.pPR = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.pH = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    gp.setAttribute('iPR', this.pPR); gp.setAttribute('iH', this.pH); gp.instanceCount = 0;
    this.postes = new THREE.Mesh(gp, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT_P, fragmentShader: FRAG_P }));
    this.postes.frustumCulled = false; this.mesh.add(this.postes); // hijo del tablero: misma ancla y misma visibilidad
    this.tick = 0; this.sig = ''; this.zv = -1; this.labels = []; // labels: los mismos nombres, para quien quiera listarlos
    fetch(new URL('../data/zones/pois/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => { this.index = new Set(l); }).catch(() => { this.index = new Set(); });
  }
  _load(key, ix, iz) {
    this.zones.set(key, null);
    fetch(new URL(`../data/zones/pois/${key}.json`, import.meta.url)).then((r) => r.json()).then((list) => {
      if (this.zones.has(key)) this.zones.set(key, list.map(([n, k, x, z]) => ({ n, k, x: x + ix * ZONE, z: z + iz * ZONE })));
    }).catch(() => { this.zones.delete(key); });
  }
  update(dt, px, pz, camera) {
    this.uniforms.uCamRel.value.copy(camera.position).sub(this.mesh.position); this.uniforms.uCamY.value = camera.position.y;
    if ((this.tick -= dt) > 0 || !this.index) return;
    this.tick = 1;
    const cx = Math.floor(px / ZONE), cz = Math.floor(pz / ZONE);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iz = cz + dz, key = ix + '_' + iz;
      if (Math.max(ix * ZONE - px, px - (ix + 1) * ZONE, iz * ZONE - pz, pz - (iz + 1) * ZONE) < REACH + 60 && this.index.has(key) && !this.zones.has(key)) this._load(key, ix, iz);
    }
    for (const key of this.zones.keys()) { const [ix, iz] = key.split('_').map(Number); if (Math.abs(ix - cx) > 1 || Math.abs(iz - cz) > 1) this.zones.delete(key); }
    const near = [];
    const take = (s) => { if (Math.hypot(s.x - 16588, s.z - 42099) < 1) return; if (this.omite && this.omite(s.x, s.z)) return; const d = Math.hypot(s.x - px, s.z - pz); if (d < REACH) near.push({ s, d }); };
    for (const s of this.extra) take(s);
    // Los de OSM que caen encima de un cartel relevado a mano se omiten: es el mismo local, y manda lo leído en la calle.
    const mine = near.map((o) => o.s);
    for (const z of this.zones.values()) if (z) for (const s of z) { if (!mine.some((e) => Math.abs(e.x - s.x) < 16 && Math.abs(e.z - s.z) < 16)) take(s); }
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, MAX);
    // Solo se rehace si cambió el conjunto de carteles a la vista o si llegaron edificios nuevos donde apoyarlos.
    const sig = near.map((o) => o.s.n + (o.s.x | 0)).join('|'), zv = this.props.zoneVersion || 0;
    if (sig === this.sig && zv === this.zv) return;
    this.sig = sig; this.zv = zv;
    this._build(near.map((o) => o.s), px, pz);
  }
  // ¿Se puede plantar un poste aquí? Ni calzada, ni agua, ni dentro de un edificio.
  _seco(x, z) {
    if (this.ocupado && this.ocupado(x, z)) return false; // obras de los cerros (cumbre.js)
    const P = this.props, st = P.streets && P.streets.nearest(x, z, 30); if (st && st.d < st.hw + 0.5) return false;
    const u = P.urban && P.urban._en(x, z); if (u && u._capa(x - u.x0, z - u.z0) === 5) return false; // pileta
    if (P._cls(x, z) === 8) return false; // agua en la cobertura de suelo
    const rv = P.river && P.river.near(x, z); if (rv && rv.d < rv.hw * 1.1 + 1) return false;
    if (P.urban && (P.urban.dentro(x, z) ? !P.urban.libre(x, z, 0.3) : P.urban.edificioEn(x, z))) return false;
    return !(P.buildingNear && P.buildingNear(x, z, 0.3));
  }
  // ¿Cabe el tablero entero, de punta a punta, sin meterse en un muro?
  _holgado(x, z, yaw, w) {
    const P = this.props, U = P.urban, c = Math.cos(yaw), s = Math.sin(yaw), casa = P.buildingNear && P.buildingNear(x, z, w / 2 + 0.2);
    for (let t = -w / 2 - 0.1; t < w / 2 + 0.2; t += 0.2) for (const f of [-0.15, 0.15]) { const qx = x + c * t + s * f, qz = z - s * t + c * f; if ((U && U.edificioEn(qx, qz)) || (casa && P.buildingNear(qx, qz, 0.05))) return false; }
    return true;
  }
  // Lugar sin edificio: al borde de la vereda de su calle, del lado en que está el lugar; si no hay calle cerca, ahí
  // mismo. Devuelve { x, z, yaw } o null si no hay dónde (mejor sin cartel que uno en el aire).
  _alBorde(s, puestos, w) {
    const o = this.props.streets && this.props.streets.nearest(s.x, s.z, 40), st = o && { ...o }, cabe = (x, z, yaw) => !puestos.some((q) => Math.hypot(q.x - x, q.z - z) < 6) && this._seco(x, z) && this._holgado(x, z, yaw, w);
    if (st) {
      const { nx, nz, tx, tz, hw } = st, ex = s.x - st.px, ez = s.z - st.pz, yaw = Math.atan2(-nx, -nz);
      for (let d = hw + 1.4; d < hw + 7; d += 0.9) for (const t of [0, 2.5, -2.5, 5, -5, 9, -9, 14, -14]) { const x = ex + nx * d + tx * t, z = ez + nz * d + tz * t; if (cabe(x, z, yaw)) return { x, z, yaw }; }
      return null; // la vereda ya está llena de carteles (locales al interior de un centro comercial)
    }
    for (let d = 0; d < 26; d += 2) for (let a = 0; a < (d ? 12 : 1); a++) { const x = s.x + Math.cos(a * 0.5236) * d, z = s.z + Math.sin(a * 0.5236) * d; for (const yaw of [0, Math.PI / 2]) if (cabe(x, z, yaw)) return { x, z, yaw }; }
    return null;
  }
  _build(list, px, pz) {
    const g = this.g, P = this.iPR.array, S = this.iSC.array, streets = this.props.streets;
    this.mesh.position.set(Math.round(px), 0, Math.round(pz)); // ancla: los carteles van relativos a ella
    const ax = this.mesh.position.x, az = this.mesh.position.z;
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    let n = 0, np = 0; const puestos = [], tablas = [];
    // ¿Choca con un tablero ya puesto? Se recorre el ancho del nuevo y se mide a cada tablero que comparta altura.
    const choca = (x, y, z, yaw, w, h) => tablas.some((q) => {
      if (Math.abs(q.y - y) >= (q.h + h) / 2 + 0.05 || Math.hypot(q.x - x, q.z - z) > (q.w + w) / 2 + 0.3) return false;
      const c = Math.cos(yaw), si = -Math.sin(yaw), qc = Math.cos(q.yaw), qs = -Math.sin(q.yaw);
      for (let i = 0; i <= 12; i++) { const t = (i / 12 - 0.5) * w, ox = x + c * t - q.x, oz = z + si * t - q.z, k = Math.max(-q.w / 2, Math.min(q.w / 2, ox * qc + oz * qs)); if (Math.hypot(ox - qc * k, oz - qs * k) < 0.25) return true; }
      return false;
    });
    const pon = (x, y, z, yaw, w, h) => { tablas.push({ x, y, z, yaw, w, h }); P[n * 4] = x - ax; P[n * 4 + 1] = y; P[n * 4 + 2] = z - az; P[n * 4 + 3] = yaw; S[n * 3] = w; S[n * 3 + 1] = h; S[n * 3 + 2] = n; n++; };
    for (const s of [...list].sort((a, b) => a.x - b.x || a.z - b.z)) { // orden fijo: al caminar no cambia cuál queda
      const U = this.props.urban, W = Math.min(6.4, Math.max(2.3, s.n.length * 0.27)), uf = U && U.dentro(s.x, s.z) ? U.fachada(s.x, s.z, W) : null; if (uf && uf.no) continue; // fachada que en la realidad no lleva letreros
      // --- tablero: color según el tipo, letra que se achica hasta caber
      const h = [...s.n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), st = STYLE[s.k] || STYLE[6], [bg, fg] = s.col || st[h % st.length];
      const X = (n % COLS) * CW, Y = Math.floor(n / COLS) * CH, text = s.k === 2 || (h & 3) === 0 ? s.n.toUpperCase() : s.n;
      g.fillStyle = bg; g.fillRect(X, Y, CW, CH);
      g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(X + 4, Y + 4, CW - 8, CH - 8); g.globalAlpha = 1;
      let fs = 34; g.font = `700 ${fs}px "Arial Narrow", "Roboto Condensed", system-ui, sans-serif`;
      while (fs > 13 && g.measureText(text).width > CW - 26) { fs -= 2; g.font = `700 ${fs}px "Arial Narrow", "Roboto Condensed", system-ui, sans-serif`; }
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, X + CW / 2, Y + CH / 2 + 1, CW - 20);
      // --- dónde va: en la fachada que da a la calle del edificio más cercano; si no hay, en un poste junto a la vereda
      const w = Math.min(6.4, Math.max(2.3, text.length * 0.27)), hgt = w * (CH / CW);
      let x = s.x, z = s.z, y = 2.5, yaw = 0;
      if (uf) { // no más ancho que su muro; si el sitio está ocupado, un piso de letreros más arriba o no va
        const w1 = Math.min(w, uf.L - 0.2), h1 = w1 * (CH / CW), y1 = [0, 1].map((r) => uf.y + r * (h1 + 0.1)).find((v) => !choca(uf.x, v, uf.z, uf.yaw, w1, h1));
        if (y1 !== undefined) pon(uf.x, y1, uf.z, uf.yaw, w1, h1);
        continue;
      }
      const rf = cartelRefugio(this.refugios, this.hf, s.x, s.z, w);
      if (rf) {
        P[n * 4] = rf.x - ax; P[n * 4 + 1] = rf.y; P[n * 4 + 2] = rf.z - az; P[n * 4 + 3] = rf.yaw;
        S[n * 3] = w; S[n * 3 + 1] = hgt; S[n * 3 + 2] = n; n++; continue;
      }
      const b = (this.muro && this.muro(s.x, s.z)) || (this.props.buildingNear ? this.props.buildingNear(s.x, s.z, 9) : null), road = (b && b.calle) || (streets && streets.nearest(b ? b.x : s.x, b ? b.z : s.z, 40)); // `calle`: frente de una ficha a más de 40 m de su calle
      if (road && road.d > 0.5) {
        const ux = road.px / road.d, uz = road.pz / road.d; // de la calle hacia el edificio
        yaw = Math.atan2(-ux, -uz);
        if (b) { // pegado al muro que mira a la calle, sin pasar de su largo ni del alero; si no queda sitio, no va
          const c = Math.cos(b.rot), si = Math.sin(b.rot);
          const [nx, nz, fondo, largo] = [[c, -si, b.L, b.W], [-c, si, b.L, b.W], [si, c, b.W, b.L], [-si, -c, b.W, b.L]].sort((p, q) => (p[0] * ux + p[1] * uz) - (q[0] * ux + q[1] * uz))[0];
          const w1 = Math.min(w, 3, largo - 0.3); if (w1 < 1.2) continue;
          const h1 = w1 * (CH / CW), alto = b.floors * 2.9 + 0.3 + (b.floors < 2.5 ? (((b.semilla * 7.31) % 1) - 0.35) * 0.9 : 0); // como en el sombreador de props.js
          const suelo = this.hf.height(b.x, b.z, true), y1 = Math.min(suelo - 0.5 + alto - h1 / 2 - 0.06, suelo + 2.75);
          const fx = b.x + nx * (fondo / 2 + 0.14), fz = b.z + nz * (fondo / 2 + 0.14), tx = nz, tz = -nx, libre = (largo - w1) / 2 - 0.1;
          const t0 = Math.max(-libre, Math.min(libre, (s.x - fx) * tx + (s.z - fz) * tz)), giro = Math.atan2(nx, nz);
          for (let i = 0; i < 80; i++) {
            const t = t0 + ((i + 1) >> 1) * (i & 1 ? -0.3 : 0.3); if (Math.abs(t) > Math.max(libre, 0) + 0.01) continue;
            if (!choca(fx + tx * t, y1, fz + tz * t, giro, w1, h1)) { pon(fx + tx * t, y1, fz + tz * t, giro, w1, h1); break; }
          }
          continue;
        }
      } else if (b) { yaw = b.rot; y = 2.75; }
      else if (U && U.dentro(s.x, s.z) && !VECINO.some(([i, k]) => U.edificioEn(s.x + i, s.z + k))) { // en plena plaza, sin fachada, edificio ni calle cerca: placa baja apoyada en el suelo, no un tablero en el aire que tape el cielo
        const w1 = Math.min(w, 1), o = (U.seco && U.seco(s.x, s.z)) || [s.x, s.z];
        P[n * 4] = o[0] - ax; P[n * 4 + 1] = U.suelo(o[0], o[1]) + w1 / 8 + 0.04; P[n * 4 + 2] = o[1] - az; P[n * 4 + 3] = 0;
        S[n * 3] = w1; S[n * 3 + 1] = w1 / 4; S[n * 3 + 2] = n; n++; continue;
      }
      if (!b) { // sin fachada: poste y tablero encima
        const w1 = Math.min(w, 1.8), q = this._alBorde(s, puestos, w1); if (!q) continue; // la casilla la ocupa el siguiente
        puestos.push(q); const y0 = this.hf.height(q.x, q.z, true);
        this.pPR.array.set([q.x - ax, y0 - 0.2, q.z - az, q.yaw], np * 4); this.pH.array[np++] = 2.25;
        P[n * 4] = q.x - ax; P[n * 4 + 1] = y0 + 2.05 + w1 / 8; P[n * 4 + 2] = q.z - az; P[n * 4 + 3] = q.yaw;
        S[n * 3] = w1; S[n * 3 + 1] = w1 / 4; S[n * 3 + 2] = n; n++; continue;
      }
      const yf = this.hf.height(x, z, true) + y; if (!choca(x, yf, z, yaw, w, hgt)) pon(x, yf, z, yaw, w, hgt);
    }
    this.iPR.needsUpdate = this.iSC.needsUpdate = true; this.tex.needsUpdate = true;
    this.pPR.needsUpdate = this.pH.needsUpdate = true; this.postes.geometry.instanceCount = np;
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
  }
}
