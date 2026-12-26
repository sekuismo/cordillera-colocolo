// Cerros con obra humana que se recorren a pie: el Santa Lucía (terraza Neptuno, terraza Caupolicán con su portada, castillo
// Hidalgo, ermita, escalinatas y torreón de la cumbre) y la cumbre del San Cristóbal (santuario, anfiteatro, iglesia,
// funicular apoyado en su viaducto). El suelo, con terrazas y peñones a 1 m, sale de data/cerros.bin y lo mezcla carve.js;
// los trazados (data/cerros.json) vienen de OpenStreetMap vía tools/build_cerros.py. Los edificios se arman a mano con
// su planta de OSM y las proporciones de las fotos. Todo va en una malla por cerro, que se arma al acercarse.
import * as THREE from 'three';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';
import { Solidos } from './centros_ski.js';

const CREMA = [0.42, 0.345, 0.215], CREMA2 = [0.33, 0.265, 0.165], OCRE = [0.347, 0.205, 0.037], PIEDRA = [0.167, 0.149, 0.13], ROSA = [0.236, 0.167, 0.143], SOMBRA = [0.03, 0.03, 0.03];
const LADRILLO = [0.198, 0.074, 0.043], LADRILLO2 = [0.149, 0.053, 0.031], ROJO = [0.236, 0.037, 0.025], AMARILLO = [0.372, 0.285, 0.124], MAICILLO = [0.223, 0.18, 0.124], ADOQUIN = [0.149, 0.13, 0.118], ASFALTO = [0.075, 0.075, 0.078];
const AGUA = [0.062, 0.149, 0.149], BRONCE = [0.05, 0.05, 0.04], BLANCO = [0.446, 0.446, 0.428], GRIS = [0.124, 0.124, 0.121], TEJA = [0.081, 0.046, 0.031], MADERA = [0.074, 0.043, 0.025], RIEL = [0.1, 0.09, 0.085], VERDE = [0.02, 0.11, 0.05];
const ROCA = [0.155, 0.124, 0.096], MONTE = [0.085, 0.105, 0.045];
const VER = 1500, CERCA = 420; // m: hasta dónde se dibuja cada cerro; más cerca, el suelo tallado ya está cargado

// Carga los datos; sin ellos el juego sigue igual que antes.
export async function cargarCerros() {
  try {
    const [j, b] = await Promise.all(['cerros.json', 'cerros.bin'].map((f) => fetch(new URL('../data/' + f, import.meta.url))));
    if (!j.ok || !b.ok) return null;
    const D = await j.json(), buf = await b.arrayBuffer(), relieves = [];
    for (const [id, c] of Object.entries(D)) {
      const [x0, z0, w, h] = c.caja, n = w * h, q = new Uint16Array(buf.slice(c.desde, c.desde + n * 2)), y = new Float32Array(n);
      let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { const v = (y[i] = c.y0 + q[i] / 50); if (v < lo) lo = v; if (v > hi) hi = v; }
      c.r = { id, x0, z0, w, h, lo, hi, y, p: new Uint8Array(buf.slice(c.desde + n * 2, c.desde + n * 3)), o: new Uint8Array(buf.slice(c.desde + n * 3, c.desde + n * 4)) };
      relieves.push(c.r);
    }
    return { D, relieves, filtraZona: (d) => filtra(D, d) };
  } catch (e) { console.warn('[cerros]', e); return null; }
}
const dentro = (g, x, z) => { let r = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) if ((g[i][1] > z) !== (g[j][1] > z) && x < ((g[j][0] - g[i][0]) * (z - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0]) r = !r; return r; };
// Fuera de lo que aquí se construye no quedan casas genéricas ni árboles encima.
function filtra(D, d) {
  const L = Object.values(D).filter((c) => c.caja[0] < d.x0 + 4096 && c.caja[1] < d.z0 + 4096 && c.caja[0] + c.caja[2] > d.x0 && c.caja[1] + c.caja[3] > d.z0);
  const F = D.san_cristobal && D.san_cristobal.funicular; if (!L.length && !F) return d;
  const libre = (x, z, m) => { // m = 9: edificios, que además sobran en todo el parque
    for (const c of L) { if (m === 9 && c.parque && dentro(c.parque, x, z)) return false; const i = Math.round(x - c.caja[0]), j = Math.round(z - c.caja[1]); if (i >= 0 && j >= 0 && i < c.caja[2] && j < c.caja[3]) for (const g of c.quita) if (dentro(g, x, z)) return false; }
    if (F && x > 15190 && x < 15460 && z > 41740 && z < 42180) for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); if (Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < m) return false; }
    return true;
  };
  const pasa = (a, n, m) => { const r = []; for (let k = 0; k < a.length; k += n) if (libre(a[k], a[k + 1], m)) for (let i = 0; i < n; i++) r.push(a[k + i]); return new Float32Array(r); };
  return { ...d, bld: pasa(d.bld, 6, 9), trees: pasa(d.trees, 4, 4.2) };
}

class Malla {
  constructor(ax, az) { this.ax = ax; this.az = az; this.pos = []; this.nrm = []; this.col = []; this.f = null; }
  tri(a, b, c, k, piso = false) { // piso: la normal siempre hacia arriba
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (piso && ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const p of [a, b, c]) { this.pos.push(p[0] - this.ax, p[1], p[2] - this.az); this.nrm.push(nx, ny, nz); this.col.push(k[0], k[1], k[2]); }
  }
  quad(a, b, c, d, k, piso) { this.tri(a, b, c, k, piso); this.tri(a, c, d, k, piso); }
  // Caja apoyada en y0; (cx, cz) y giro en el mundo, o en el marco local activo (this.f).
  box(cx, y0, cz, sx, sy, sz, yaw, k) {
    if (this.f) { [cx, cz] = this.f.w(cx, cz); yaw += this.f.yaw; }
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, y, z) => [cx + c * x + s * z, y, cz - s * x + c * z], hx = sx / 2, hz = sz / 2, y1 = y0 + sy, e = [[-hx, -hz], [-hx, hz], [hx, hz], [hx, -hz]];
    for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4]; this.quad(P(a[0], y0, a[1]), P(b[0], y0, b[1]), P(b[0], y1, b[1]), P(a[0], y1, a[1]), k); }
    this.quad(P(-hx, y1, -hz), P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), k);
  }
  // Tronco de cono: columnas, tambores, cúpulas por anillos y torreones.
  cono(cx, y0, cz, r0, r1, h, n, k, tapa = true) {
    if (this.f) [cx, cz] = this.f.w(cx, cz);
    const a = (i) => (i / n) * Math.PI * 2, P = (i, r, y) => [cx + Math.sin(a(i)) * r, y, cz + Math.cos(a(i)) * r];
    for (let i = 0; i < n; i++) {
      if (r1 > 0.01) this.quad(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y0 + h), P(i, r1, y0 + h), k); else this.tri(P(i, r0, y0), P(i + 1, r0, y0), [cx, y0 + h, cz], k);
      if (tapa && r1 > 0.01) this.tri(P(i, r1, y0 + h), P(i + 1, r1, y0 + h), [cx, y0 + h, cz], k);
    }
  }
  cupula(cx, y0, cz, r, h, n, k) { const m = 6; for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI / 2, b = ((i + 1) / m) * Math.PI / 2; this.cono(cx, y0 + Math.sin(a) * h, cz, Math.cos(a) * r, i === m - 1 ? 0 : Math.cos(b) * r, (Math.sin(b) - Math.sin(a)) * h, n, k, false); } }
  techo(cx, y0, cz, sx, sz, h, yaw, k, fin = k) {
    if (this.f) { [cx, cz] = this.f.w(cx, cz); yaw += this.f.yaw; }
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (x, y, z) => [cx + c * x + s * z, y, cz - s * x + c * z], X = sx / 2, Z = sz / 2;
    this.quad(P(-X, y0, -Z), P(-X, y0 + h, 0), P(X, y0 + h, 0), P(X, y0, -Z), k); this.quad(P(-X, y0, Z), P(X, y0, Z), P(X, y0 + h, 0), P(-X, y0 + h, 0), k);
    this.tri(P(-X, y0, -Z), P(-X, y0, Z), P(-X, y0 + h, 0), fin); this.tri(P(X, y0, -Z), P(X, y0 + h, 0), P(X, y0, Z), fin);
  }
  // Muro con vano en arco, a lo largo del eje local x: vano de ancho a, arranque en yi, clave en yi + f; muro de y0 a y1.
  arco(cx, y0, cz, L, e, y1, a, yi, f, yaw, k, m = 8) {
    const lado = (L - a) / 2, c = Math.cos(yaw), s = Math.sin(yaw), en = (x) => [cx + c * x, cz - s * x];
    if (lado > 0.05) for (const q of [-1, 1]) { const [x, z] = en(q * (a + lado) / 2); this.box(x, y0, z, lado, y1 - y0, e, yaw, k); }
    for (let i = 0; i < m; i++) { const u = ((i + 0.5) / m - 0.5) * 2, y = yi + f * Math.sqrt(1 - u * u), [x, z] = en(u * a / 2); this.box(x, y, z, a / m + 0.01, Math.max(0.05, y1 - y), e, yaw, k); }
  }
  marco(cx, cz, yaw, fn) { const c = Math.cos(yaw), s = Math.sin(yaw), prev = this.f; this.f = { yaw, w: (x, z) => [cx + c * x + s * z, cz - s * x + c * z] }; fn(); this.f = prev; }
  plano(g, y, k) { const V = g.map(([x, z]) => new THREE.Vector2(x, z)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V, [])) { const p = [a, c, b].map((i) => [g[i][0], y, g[i][1]]); this._parte(p[0], p[1], p[2], k); } }
  // La profundidad logarítmica se calcula por vértice: un piso de triángulos grandes quedaría bajo el suelo. Se parte hasta 1,6 m.
  _parte(a, b, c, k) {
    const L = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), ab = L(a, b), bc = L(b, c), ca = L(c, a), m = Math.max(ab, bc, ca), M = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    if (m < 1.6) this.tri(a, b, c, k, true); else if (m === ab) { const q = M(a, b); this._parte(a, q, c, k); this._parte(q, b, c, k); } else if (m === bc) { const q = M(b, c); this._parte(a, b, q, k); this._parte(a, q, c, k); } else { const q = M(c, a); this._parte(a, b, q, k); this._parte(q, b, c, k); }
  }
  muro(g, y0, y1, k) { for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length]; this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], k); } }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, mat); m.position.set(this.ax, 0, this.az); m.updateMatrixWorld(); m.matrixAutoUpdate = false; g.computeBoundingSphere();
    return m;
  }
}

// La sombra lleva la misma luz de rebote que las fachadas de city.js; sin ella la piedra a la sombra queda casi negra.
const FRAG = SOLID_FRAG.replace('uAmbient * (0.6 + 0.4 * N.y)', `mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.45) * (0.68 + 0.32 * N.y)
    + uSunColor * vec3(1.0, 0.92, 0.8) * 0.13 * max(uSunDir.y, 0.0) * (1.0 - 0.45 * N.y)`);

export class Cerros {
  constructor({ hf, env, shadowTex, manifest, obras }) {
    this.hf = hf; this.D = obras.D; this.group = new THREE.Group(); this.stats = {}; this.solidos = []; this.pisos = []; this.bloques = []; this.planas = []; this._S = null;
    const u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SOLID_VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.partes = Object.entries(this.D).map(([id, c]) => ({ id, c, cx: c.caja[0] + c.caja[2] / 2, cz: c.caja[1] + c.caja[3] / 2, g: null }));
  }
  update(camera) {
    const { x, z } = camera.position;
    for (const p of this.partes) {
      const d = Math.hypot(x - p.cx, z - p.cz), ver = d < VER;
      if (ver && !p.g) { this._arma(p); return; } // uno por cuadro
      if (!p.g) continue;
      p.g.visible = ver; p.fino.visible = d < CERCA;
    }
  }
  _arma(p) {
    const t0 = performance.now(), M = new Malla(p.cx, p.cz), F = new Malla(p.cx, p.cz), c = p.c; p.g = new THREE.Group();
    if (p.id === 'santa_lucia') this._santaLucia(M, F, c); else if (p.id === 'san_cristobal') this._sanCristobal(M, F, c); else this._piscina(M, c);
    this._trazados(M, F, c); this._peña(M, c.r);
    p.g.add(M.mesh(this.mat), (p.fino = F.mesh(this.mat))); this.group.add(p.g);
    this.stats[p.id] = { tri: (M.pos.length + F.pos.length) / 9, ms: +(performance.now() - t0).toFixed(1) };
  }
  y(x, z) { return this.hf.height(x, z, true); }

  // Caminos, peldaños, terrazas y muros, tal como vienen en el plano.
  _trazados(M, F, c) {
    for (const v of c.vias) {
      const P = v.p, k = v.t === 'service' ? ASFALTO : v.s === 'sett' || v.s === 'paving_stones' ? ADOQUIN : MAICILLO, w = v.w / 2;
      if (v.t === 'steps') { this._escalera(F, v, c.r); continue; }
      if (P.length < 2) continue;
      let ant = null;
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, fila = [];
        for (const s of [-1, 0, 1]) { const x = P[i][0] + nx * w * s, z = P[i][1] + nz * w * s; fila.push([x, this.y(x, z) + (v.t === 'service' ? 0.05 : 0.07), z]); }
        if (ant) for (let s = 0; s < 2; s++) F.quad(ant[s], ant[s + 1], fila[s + 1], fila[s], k, true);
        ant = fila;
      }
    }
    for (const t of c.terrazas) if (t.st) F.plano(t.g, t.y + 0.08, t.st === 'neptuno' ? ADOQUIN : MAICILLO);
    for (const [ax, az, bx, bz, y, lo, st] of c.muros) {
      const L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax), x = (ax + bx) / 2, z = (az + bz) / 2, k = st === 'neptuno' ? OCRE : st === 'ladrillo' ? LADRILLO : PIEDRA;
      M.box(x, lo - 0.8, z, L + 0.1, y - lo + 0.8, 0.5, yaw, k);
      if (st === 'neptuno') this._baranda(F, ax, y, az, bx, y, bz);
      else if (st === 'ladrillo') { M.box(x, y, z, L + 0.1, 0.45, 0.5, yaw, LADRILLO2); M.box(x, y + 0.45, z, L * 0.55, 0.55, 0.52, yaw, ROJO); M.box(x, y + 1.0, z, L * 0.6, 0.12, 0.6, yaw, AMARILLO); }
      else M.box(x, y, z, L + 0.1, 0.75, 0.5, yaw, k);
      this._solido(ax, az, bx, bz, 0.35, lo - 1, y + 0.9);
    }
  }
  _escalera(F, v, R) {
    const en = (x, z) => { const i = Math.round(x - R.x0), j = Math.round(z - R.z0); return i >= 0 && j >= 0 && i < R.w && j < R.h && R.p[j * R.w + i] > 250; };
    const P = v.p.map((q) => (en(q[0], q[1]) ? q : [q[0], q[1], this.y(q[0], q[1])])), w = v.w, nept = !!v.nept; let resto = 0; // fuera del relieve fino manda el suelo del juego
    for (let i = 1; i < P.length; i++) {
      const [ax, az, ay] = P[i - 1], [bx, bz, by] = P[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const yaw = Math.atan2(-(bz - az), bx - ax), paso = Math.max(0.3, Math.min(0.9, 0.16 / Math.max(0.05, Math.abs(by - ay) / L)));
      for (let s = resto; s < L; s += paso) { const t = s / L, y0 = ay + (by - ay) * t, x = ax + (bx - ax) * t, z = az + (bz - az) * t, ox = (-(bz - az) / L) * w * 0.45, oz = ((bx - ax) / L) * w * 0.45, y = Math.min(y0 + 0.35, Math.max(y0, this.y(x + ox, z + oz) + 0.02, this.y(x - ox, z - oz) + 0.02)); /* el peldaño no se mete en la ladera */ F.box(x, y - 0.35, z, paso * 0.98, 0.45, w, yaw, nept ? CREMA2 : PIEDRA); resto = s + paso - L; }
      if (Math.abs(by - ay) / L > 0.75) for (let q = 0, m = Math.ceil(L / 0.4); q < m; q++) { // más empinada de lo que el gato sube: se pisa como un puente pegado al suelo, sin límite de pendiente
        const [a, b] = [q / m, (q + 1) / m].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]); this._tramo(a[0], a[1], this.y(a[0], a[1]) + 0.2, b[0], b[1], this.y(b[0], b[1]) + 0.2, w / 2);
      }
      const nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2;
      if (nept) for (const s of [-1, 1]) this._baranda(F, ax + nx * s, ay, az + nz * s, bx + nx * s, by, bz + nz * s);
      // La baranda detiene, salvo donde el otro tramo pasa por encima de ella (esquinas y descansos).
      if (nept) for (const s of [-1, 1]) for (let q = 0, m = Math.max(1, Math.round(L / 0.5)); q < m; q++) {
        const u = (v) => [ax + (bx - ax) * v + nx * s, az + (bz - az) * v + nz * s], a = u(q / m), b = u((q + 1) / m), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
        const libre = P.every((p, k) => { if (!k || k === i) return true; const o = P[k - 1], ex = p[0] - o[0], ez = p[1] - o[1], t = Math.max(0, Math.min(1, ((cx - o[0]) * ex + (cz - o[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(cx - o[0] - ex * t, cz - o[1] - ez * t) > w * 0.44; });
        if (libre) this._solido(a[0], a[1], b[0], b[1], 0.12, Math.min(ay, by) - 0.6, Math.max(ay, by) + 1.3);
      }
    }
  }
  // Balaustrada de la terraza Neptuno: zócalo, balaústres y pasamanos.
  _baranda(F, ax, ay, az, bx, by, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.33)), nx = -(bz - az) / (L || 1) * 0.13, nz = (bx - ax) / (L || 1) * 0.13;
    const viga = (h0, h1, k) => { const A = [ax + nx, ay + h0, az + nz], B = [bx + nx, by + h0, bz + nz], C = [bx - nx, by + h0, bz - nz], D = [ax - nx, ay + h0, az - nz], up = (p) => [p[0], p[1] + h1 - h0, p[2]]; F.quad(A, B, up(B), up(A), k); F.quad(C, D, up(D), up(C), k); F.quad(up(A), up(B), up(C), up(D), k); };
    viga(0, 0.22, CREMA2); viga(0.82, 0.98, CREMA);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; F.box(ax + (bx - ax) * t, ay + (by - ay) * t + 0.2, az + (bz - az) * t, 0.13, 0.64, 0.13, 0, CREMA); }
  }
  // De lejos el relieve fino no está cargado y el DEM no llega a la cumbre: esta cáscara dibuja lo que sobresale. De cerca queda bajo el suelo.
  _peña(M, r) {
    const p = 3, alto = (i, j) => { const k = Math.min(r.h - 1, j) * r.w + Math.min(r.w - 1, i); return [r.y[k], r.y[k] - this.hf.base(r.x0 + i, r.z0 + j), r.p[k]]; };
    for (let j = 0; j + p < r.h; j += p) for (let i = 0; i + p < r.w; i += p) {
      const q = [[i, j], [i, j + p], [i + p, j + p], [i + p, j]].map(([a, b]) => [a, b, ...alto(a, b)]); if (Math.min(...q.map((v) => v[3])) < 0.8 || q.some((v) => v[4] < 250)) continue;
      const P = q.map((v) => [r.x0 + v[0], v[2] - 1.1, r.z0 + v[1]]), emp = Math.max(...q.map((v) => v[2])) - Math.min(...q.map((v) => v[2])); M.quad(P[0], P[1], P[2], P[3], emp > 2.6 ? ROCA : MONTE);
    }
  }

  // ---------- Santa Lucía ----------
  _santaLucia(M, F, c) {
    const T = (id) => c.terrazas.find((t) => t.id === id);
    this._neptuno(M, F); this._hidalgo(M, T(579064353)); this._ermita(M, T(1148286262)); this._cumbre(M); this._portada(M, T(1148286264));
    // Pileta redonda de la explanada y estatuas.
    const y = this.y(14463.7, 43461.7); M.cono(14463.7, y - 0.2, 43461.7, 4.7, 4.7, 0.6, 20, PIEDRA, false); M.cono(14463.7, y - 0.2, 43461.7, 4.4, 4.4, 0.45, 20, AGUA);
    const q = this.y(14481, 43324); M.box(14481, q - 0.3, 43324, 1.6, 2.6, 1.6, 0.7, PIEDRA); M.cono(14481, q + 2.3, 43324, 0.65, 0.35, 1.9, 8, GRIS); M.cono(14481, q + 4.2, 43324, 0.28, 0.1, 0.6, 7, GRIS); // arzobispo Vicuña
    this._solido(14480.6, 43324, 14481.4, 43324, 0.6, q - 1, q + 5);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, b = ((i + 1) / 16) * 6.2832; this._solido(14463.7 + Math.sin(a) * 4.6, 43461.7 + Math.cos(a) * 4.6, 14463.7 + Math.sin(b) * 4.6, 43461.7 + Math.cos(b) * 4.6, 0.15, y - 1, y + 0.9); } // borde de la pileta
  }
  _neptuno(M, F) {
    // Pabellón de 15,2 × 5 m sobre la planta que deja libre la terraza (OSM), con frente a la Alameda.
    M.marco(14473, 43435.4, -0.363, () => {
      const y0 = 568.3, y = 574.0, A = 3.5, D = 5;
      M.box(0, y0 - 1, 0, 15.2, y - y0 + 1, D, 0, OCRE);                                     // basamento ocre
      for (const s of [-5.4, 5.4]) { M.box(s, y0 + 0.5, D / 2, 3.2, 2.4, 0.12, 0, SOMBRA); for (let i = -4; i < 5; i++) M.box(s + i * 0.35, y0 + 0.5, D / 2 + 0.06, 0.07, 2.4, 0.08, 0, CREMA); }
      M.box(0, y - 0.45, 0, 15.7, 0.5, D + 0.5, 0, CREMA);
      for (const [cx, L, a, yi, f] of [[0, 5.6, A, 3.4, 1.6], [-5.2, 4.8, 2.2, 2.9, 1.1], [5.2, 4.8, 2.2, 2.9, 1.1]]) for (const s of [-1, 1]) M.arco(cx, y, s * (D / 2 - 0.35), L, 0.7, y + 6, a, y + yi, f, 0, s > 0 ? CREMA : OCRE); // tres arcos por cara
      for (const s of [-1, 1]) M.arco(s * 7.25, y, 0, D, 0.7, y + 6, 2.2, y + 2.9, 1.1, Math.PI / 2, CREMA);
      for (const s of [-1, 1]) for (const k of [2.35, 3.15]) for (const z of [-1, 1]) { const X = s * k, Z = z * (D / 2 + 0.35); M.box(X, y, Z, 0.75, 0.9, 0.75, 0, CREMA2); M.cono(X, y + 0.9, Z, 0.29, 0.25, 4.3, 10, CREMA); M.box(X, y + 5.2, Z, 0.75, 0.8, 0.75, 0, CREMA2); } // columnas pareadas
      M.box(0, y + 6, 0, 15.6, 0.9, D + 0.4, 0, CREMA2); M.box(0, y + 6.9, 0, 16.2, 0.35, D + 1, 0, CREMA);
      M.box(0, y + 6, 0, 7.6, 0.95, D + 1.6, 0, CREMA2); M.box(0, y + 6.95, 0, 8.2, 0.4, D + 2.1, 0, CREMA);
      M.box(0, y + 7.2, 0, 14.6, 0.8, D - 0.2, 0, CREMA2); M.box(0, y + 7.2, 0, 7.4, 1.9, D + 0.8, 0, CREMA); M.box(0, y + 9.1, 0, 7.9, 0.3, D + 1.2, 0, CREMA2);
      M.cono(0, y + 9.4, 0, 2.7, 2.6, 0.7, 20, CREMA2); M.cupula(0, y + 10.1, 0, 2.5, 2.3, 20, CREMA); M.cono(0, y + 12.3, 0, 0.35, 0.08, 0.9, 8, CREMA2);
      M.box(0, y + 9.3, D / 2 + 0.4, 2.2, 1.6, 0.4, 0, CREMA2);                                // escudo del frontón
      for (const X of [-7.2, 7.2, -3.3, 3.3]) { const yy = Math.abs(X) > 4 ? y + 8 : y + 9.4; M.box(X, yy, D / 2 - 0.3, 0.7, 0.5, 0.7, 0, CREMA); M.cono(X, yy + 0.5, D / 2 - 0.3, 0.22, 0.45, 0.7, 8, CREMA2); M.cono(X, yy + 1.2, D / 2 - 0.3, 0.4, 0.05, 0.6, 8, CREMA); }
      // Fuente: tambor de pilastras ocres, taza, Neptuno y la pila baja.
      const z = 5.6; M.cono(0, y0 - 0.2, z, 5.1, 5.1, 0.75, 24, CREMA2, false); M.cono(0, y0 - 0.2, z, 4.8, 4.8, 0.55, 24, AGUA);
      M.cono(0, y0, z, 2.6, 2.6, 3.2, 20, [0.36, 0.40, 0.37]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; M.box(Math.sin(a) * 2.6, y0, z + Math.cos(a) * 2.6, 0.4, 3.2, 0.35, a, OCRE); }
      M.cono(0, y0 + 3.2, z, 2.7, 3.1, 0.5, 20, CREMA2); M.cono(0, y0 + 3.7, z, 1.1, 0.8, 0.9, 12, CREMA2); M.cono(0, y0 + 4.6, z, 0.9, 1.9, 0.4, 16, CREMA); M.cono(0, y0 + 5.0, z, 0.55, 0.3, 1.1, 8, BRONCE); M.cono(0, y0 + 6.1, z, 0.22, 0.12, 0.4, 7, BRONCE); M.box(0.55, y0 + 4.9, z, 0.06, 2.1, 0.06, 0, BRONCE);
      this._cajaSolida(M, 0, z, 9.4, 9.4, y0 - 1, y0 + 3.4); this._cajaSolida(M, 0, 0, 15.2, D, y0 - 1, y - 0.3); { const [ax, az] = M.f.w(-7, D / 2 - 0.7), [bx, bz] = M.f.w(7, D / 2 - 0.7); this._solido(ax, az, bx, bz, 0.3, y - 0.3, y + 1); } M.box(0, y, D / 2 - 0.2, 14.8, 0.16, 0.3, 0, CREMA); M.box(0, y + 0.85, D / 2 - 0.2, 14.8, 0.14, 0.3, 0, CREMA); for (let i = -20; i <= 20; i++) M.box(i * 0.35, y + 0.16, D / 2 - 0.2, 0.13, 0.7, 0.13, 0, CREMA);

      for (const X of [-7.1, -2.75, 2.75, 7.1]) this._cajaSolida(M, X, 0, 1.0, D + 0.8, y - 0.3, y + 6);
      this._cajaSolida(M, 0, 0, 15.6, D + 0.4, y + 4.8, y + 6.75); // arquitrabe y cornisa
      this._losa(M, 0, 0, 16.2, D + 1, y + 7.25); this._losa(M, 0, 0, 7.9, D + 1.2, y + 9.4);
      for (const [dz, r, h] of [[0, 1.8, y + 12], [z, 2.9, y0 + 3.7], [z, 0.9, y0 + 6.5]]) this._disco(...M.f.w(0, dz), r, h); // cúpula, taza y estatua
    });
  }
  _torreon(M, x, y, z, r, h, k = LADRILLO) { // torreón almenado de ladrillo
    this._disco(x, z, r * 1.1, y + h + 1.4);
    M.cono(x, y - 1.5, z, r * 1.06, r, h + 1.5, 14, k); M.cono(x, y + h * 0.45, z, r * 1.05, r * 1.05, 0.25, 14, LADRILLO2);
    M.cono(x, y + h, z, r, r * 1.18, 0.7, 14, LADRILLO2); M.cono(x, y + h + 0.7, z, r * 1.18, r * 1.18, 0.7, 14, k);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; M.box(x + Math.sin(a) * r * 1.08, y + h + 1.4, z + Math.cos(a) * r * 1.08, r * 0.42, 0.8, 0.3, a, k); }
  }
  _portada(M, t) {
    // Portada Española: dos torreones y un vano ojival, en el nodo 10683710628 de OpenStreetMap, de través al camino que pasa por él.
    if (!t) return; const y = t.y;
    M.marco(14462.2, 43380, 2.02, () => {
      M.arco(0, y - 0.5, 0, 5.2, 1.8, y + 9.6, 3, y + 6.2, 2.2, 0, LADRILLO); M.box(0, y + 3.9, 0, 3.2, 1.7, 1.2, 0, LADRILLO2); M.box(0, y + 5.6, -0.3, 3.0, 3.0, 0.5, 0, ROJO);
      for (const s of [-1, 1]) { this._torreonLocal(M, s * 4.6, y, 0, 2.7, 8.2); M.box(s * 4.6, y, -2.72, 1.1, 2.3, 0.14, 0, SOMBRA); M.box(s * 4.6, y + 4, -2.72, 0.9, 2.6, 0.14, 0, SOMBRA); M.box(s * 4.6, y, 2.72, 1.1, 2.3, 0.14, 0, SOMBRA); M.box(s * 4.6, y + 4, 2.72, 0.9, 2.6, 0.14, 0, SOMBRA); this._cajaSolida(M, s * 4.4, 0, 5.6, 5.4, y - 4, y + 9); M.box(s * 4.6, y - 4, 0, 5.2, 2.8, 5.2, 0, LADRILLO2); /* zócalo: de ese lado el suelo baja */ }
      for (let i = -2; i <= 2; i++) M.box(i * 1.05, y + 9.6, 0, 0.6, 0.9, 1.8, 0, LADRILLO);
      this._losa(M, 0, 0, 5.2, 1.8, y + 9.6); this._solido(...M.f.w(-1.6, 0), ...M.f.w(1.6, 0), 0.9, y + 8.2, y + 9.1);
    });
  }
  _torreonLocal(M, x, y, z, r, h) { const [a, b] = M.f.w(x, z), f = M.f; M.f = null; this._torreon(M, a, y, b, r, h); M.f = f; }
  _hidalgo(M, t) {
    // Castillo Hidalgo: muros de ladrillo sobre la planta de OSM, almenas, vanos y el torreón redondo de la esquina.
    if (!t) return; const g = t.g, y = t.y, H = 5.6, n = g.length;
    M.muro(g, y - 9, y + H, LADRILLO); M.plano(g, y + H - 0.9, PIEDRA); M.muro(g, y + H - 1.25, y + H - 1.0, LADRILLO2);
    for (let i = 0; i < n; i++) {
      const a = g[i], b = g[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.6) continue;
      const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), m = Math.max(1, Math.round(L / 1.7)), v = Math.floor(L / 4.2);
      for (let q = 0; q < m; q++) { const s = (q + 0.5) / m; M.box(a[0] + (b[0] - a[0]) * s, y + H, a[1] + (b[1] - a[1]) * s, 0.95, 0.75, 0.6, yaw, ROJO); M.box(a[0] + (b[0] - a[0]) * s, y + H + 0.75, a[1] + (b[1] - a[1]) * s, 1.05, 0.12, 0.7, yaw, AMARILLO); }
      for (let q = 0; q < v; q++) { const s = (q + 0.5) / v, x = a[0] + (b[0] - a[0]) * s, z = a[1] + (b[1] - a[1]) * s; M.box(x, y + 1.1, z, 1.15, 2.2, 0.24, yaw, SOMBRA); M.box(x, y + 3.3, z, 1.55, 0.3, 0.34, yaw, PIEDRA); }
    }
    for (const [x, z, r, h] of [[14516.7, 43184.6, 2.3, 8.2], [14543.5, 43239, 1.7, 7.4]]) { this._torreon(M, x, y, z, r, h); this._poli(this._aro(x, z, r - 0.4, 8), y - 1.5, y + h + 0.9); }
    this._poli(g, y - 9, y + H); this.planas.push([g, y + H - 0.9]);
  }
  _ermita(M, t) {
    // Ermita (tumba de Vicuña Mackenna): nave de piedra rosada de 10,1 × 5,4 m y aguja sobre el frente.
    if (!t) return; const y = t.y, yaw = Math.atan2(-(43335.76 - 43328.76), 14481.14 - 14488.62);
    M.marco(14483.05, 43330.3, yaw, () => {
      M.box(0, y - 4, 0, 10.2, 8.2, 5.4, 0, ROSA); M.techo(0, y + 4.2, 0, 10.5, 5.8, 2.5, 0, TEJA, ROSA);
      for (const s of [-3, 0, 3]) for (const z of [-2.72, 2.72]) M.box(s, y + 1.2, z, 0.8, 2.2, 0.1, 0, SOMBRA);
      M.box(-5.12, y, 0, 0.1, 2.5, 1.5, 0, SOMBRA); M.box(-5.12, y + 3.6, 0, 0.1, 1.1, 1.1, 0, SOMBRA);
      M.box(-4, y + 5.4, 0, 1.9, 3.2, 1.9, 0, ROSA); for (const s of [-1, 1]) { M.box(-4 + s * 0.97, y + 6.4, 0, 0.06, 1.5, 0.9, 0, SOMBRA); M.box(-4, y + 6.4, s * 0.97, 0.9, 1.5, 0.06, 0, SOMBRA); }
      M.cono(-4, y + 8.6, 0, 1.45, 0.05, 4.4, 8, ROSA); M.box(-4, y + 12.9, 0, 0.1, 1, 0.1, 0, BRONCE);
      this._aguas(M, 0, 0, 10.5, 5.8, y + 4.2, 2.5); { const [a, b] = M.f.w(-4, 0); this._poli(this._aro(a, b, 0.7, 8), y + 4, y + 12.4); this._disco(a, b, 1.2, y + 12.9); }
    });
    this._poli(t.g, y - 4, y + 4.6);
  }
  _cumbre(M) {
    // Mirador de la cumbre: pretil almenado alrededor del último peldaño (la cota 629 es del piso) y asta.
    const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = 14514.9 + Math.sin(a) * 3.3, z = 43293 + Math.cos(a) * 3.3; if (x < 14512.6 && z > 43292.6) continue; M.box(x, 621, z, 1.75, 8.7, 0.45, a, LADRILLO2); M.box(x, 629.7, z, 1.0, 0.45, 0.5, a, ROJO); M.box(x, 630.15, z, 1.1, 0.1, 0.6, a, AMARILLO); this._solido(x - Math.cos(a) * 0.87, z + Math.sin(a) * 0.87, x + Math.cos(a) * 0.87, z - Math.sin(a) * 0.87, 0.2, 615, 630.25); }
    M.cono(14521.5, 618, 43286.5, 0.09, 0.05, 20, 6, GRIS); this._solido(14521.45, 43286.5, 14521.55, 43286.5, 0.08, 617, 638);
  }

  // ---------- San Cristóbal ----------
  _sanCristobal(M, F, c) {
    // Pedestal y estatua de la Virgen (se dibujan en city.js, con estas mismas cotas): se posa en la repisa o en la cabeza.
    const vx = 15467, vz = 41630.3, y0 = Math.max(858, this.hf.base(vx, vz));
    this._poli(this._aro(vx, vz, 4, 16), 845, y0 + 7.8); this._poli(this._aro(vx, vz, 1.3, 8), y0 + 7.8, y0 + 21.2);
    this._disco(vx, vz, 2.9, y0 + 8.3); this._disco(vx, vz, 1.3, y0 + 21.7);
    this._iglesia(M, c.terrazas.find((t) => t.id === 210926507)); this._funicular(M, c.funicular); this._tudor(M, c.terrazas.find((t) => t.id === 480865299));
  }
  _iglesia(M, t) {
    if (!t) return; const y = t.y, H = 6.5; M.muro(t.g, y - 4, y + H, GRIS); // Maternidad Divina de María: piedra gris, dos aguas y espadaña
    M.marco(15498.5, 41652, 0.935, () => {
      this._aguas(M, 0, 0, 31.4, 13.8, y + H - 0.1, 4); M.techo(0, y + H - 0.1, 0, 31.4, 13.8, 4, 0, TEJA, GRIS); M.box(-15.3, y - 1, 0, 0.9, H + 1, 13, 0, GRIS);
      M.box(-15.85, y, 0, 0.12, 3.6, 2.4, 0, SOMBRA); M.box(-15.95, y + 3.6, 0, 0.2, 1.2, 3, 0, ROSA); M.box(-15.85, y + 5.6, 0, 0.12, 2.4, 1.1, 0, ROSA); M.box(-15.95, y + 5.8, 0, 0.14, 1.9, 0.5, 0, BLANCO);
      M.arco(-15.3, y + H, -4.8, 2.6, 0.9, y + H + 5, 1, y + H + 2.8, 0.6, Math.PI / 2, GRIS); M.techo(-15.3, y + H + 5, -4.8, 1.5, 3.2, 0.9, 0, TEJA, GRIS);
      for (const s of [3.2, 4.6]) M.box(-15.85, y + 4, s, 0.12, 1.7, 0.7, 0, SOMBRA);
    });
    this._poli(t.g, y - 4, y + H);
  }
  _tudor(M, t) {
    if (!t) return; const y = t.y; M.muro(t.g, y - 3, y + 3.6, [0.5, 0.46, 0.38]); // Café Tudor (1925): entramado a la vista
    M.marco(15436.7, 41757, 0.38, () => { this._aguas(M, 0, 0, 11.5, 12.4, y + 3.6, 3.6, true); M.techo(0, y + 3.6, 0, 11.5, 12.4, 3.6, Math.PI / 2, TEJA, [0.5, 0.46, 0.38]); for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { M.box(s * 5.05, y, i * 2.3, 0.14, 3.6, 0.2, 0, MADERA); M.box(i * 2, y, s * 5.3, 0.2, 3.6, 0.14, 0, MADERA); } });
    this._poli(t.g, y - 3, y + 3.6);
  }
  _funicular(M, L) {
    if (!L) return; // [x, z, cota del riel, cota del suelo], cada 4 m: lo arma tools/build_cerros.py
    // El suelo exacto trae cortes de caminos y ruido que el DEM no tiene: se levanta lo justo para que el riel nunca se entierre.
    const A = 1.9, piso = L.map(([x, z]) => Math.max(...[-1.9, 0, 1.9].flatMap((a) => [-1.9, 0, 1.9].map((b) => this.y(x + a, z + b)))) + 0.15), alto = L.map((p, i) => Math.max(p[2], piso[i]));
    for (let k = 0; k < 60; k++) for (let i = 1; i < alto.length - 1; i++) alto[i] = Math.max(piso[i], (alto[i - 1] + alto[i + 1]) / 2);
    L = L.map((p, i) => [p[0], p[1], alto[i], p[3]]);
    const l2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, via = (P, w, riel) => { // plataforma con muros de albañilería hasta el suelo, durmientes y rieles
      let ant = null, s = 0;
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, p = P[i], o = (q, y) => [p[0] + nx * q, y, p[1] + nz * q];
        const pie = Math.min(this.y(p[0] + nx * w, p[1] + nz * w), this.y(p[0] - nx * w, p[1] - nz * w), p[3]) - 1.2, f = [o(-w, pie), o(-w, p[2]), o(w, p[2]), o(w, pie), ...[-0.55, -0.45, 0.45, 0.55].map((q) => o(q, p[2] + 0.2)), ...[-0.55, 0.55].map((q) => o(q, p[2])), o(-w, p[2] + 0.35), o(-w + 0.35, p[2] + 0.35), o(w - 0.35, p[2] + 0.35), o(w, p[2] + 0.35), o(-w + 0.35, p[2]), o(w - 0.35, p[2])];
        if (ant) { for (const [i0, i1, k] of [[0, 1, PIEDRA], [1, 2, GRIS], [3, 2, PIEDRA], [1, 10, PIEDRA], [10, 11, GRIS], [11, 14, PIEDRA], [2, 13, PIEDRA], [13, 12, GRIS], [12, 15, PIEDRA], [4, 5, RIEL], [6, 7, RIEL], [8, 4, RIEL], [9, 7, RIEL]]) M.quad(ant[i0], ant[i1], f[i1], f[i0], k); }
        ant = f; s += l;
        if (i && riel) { const q = P[i - 1]; for (const e of [-w, w]) this._solido(q[0] - ((P[i][1] - q[1]) / l2(q, p)) * e, q[1] + ((p[0] - q[0]) / l2(q, p)) * e, p[0] - ((p[1] - q[1]) / l2(q, p)) * e, p[1] + ((p[0] - q[0]) / l2(q, p)) * e, 0.15, Math.min(pie - 3, q[2] - 8), Math.min(q[2], p[2]) + 0.1); this._tramo(q[0], q[1], q[2] + 0.2, p[0], p[1], p[2] + 0.2, w); }
        if (i) { const q = P[i - 1], yaw = Math.atan2(-(p[1] - q[1]), p[0] - q[0]); for (let e = 0; e < 5; e++) { const t = e / 5; M.box(q[0] + (p[0] - q[0]) * t, q[2] + (p[2] - q[2]) * t - 0.04, q[1] + (p[1] - q[1]) * t, 0.2, 0.08, 1.7, yaw, MADERA); } }
        if (riel && i % 5 === 2) for (const q of [-1, 1]) { const [x, y, z] = o(q * (w - 0.17), p[2] + 0.35); M.box(x, y, z, 0.08, 1.1, 0.08, 0, [0.22, 0.07, 0.03]); }
      }
    };
    via(L, A, true);
    // Dos carros verdes de techo blanco curvo, detenidos en el cruce, uno en cada vía.
    const m = L.reduce((b, p, i) => (Math.hypot(p[0] - 15333, p[1] - 41943) < Math.hypot(L[b][0] - 15333, L[b][1] - 41943) ? i : b), 0), a = L[m - 1], b = L[m + 1], p = L[m], yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), inc = (b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    M.marco(p[0], p[1], yaw, () => { this._tramo(...M.f.w(-4.3, 0), p[2] - inc * 4.3 + 3, ...M.f.w(4.3, 0), p[2] + inc * 4.3 + 3, 1.15); for (let k = -2; k <= 2; k++) { const x = k * 1.7, y = p[2] + inc * x + 0.35; M.box(x, y, 0, 1.72, 1.15, 2.1, 0, VERDE); M.box(x, y + 1.15, 0, 1.72, 0.08, 2.14, 0, AMARILLO); for (const s of [-1, 1]) M.box(x - 0.8, y + 1.2, s, 0.1, 1.15, 0.1, 0, VERDE); M.box(x, y + 2.35, 0, 1.76, 0.16, 2.3, 0, BLANCO); M.box(x, y + 2.5, 0, 1.76, 0.14, 1.4, 0, BLANCO); } });
    // Estaciones: Pío Nono, castillete de piedra con portal en arco; Cumbre, galpón de madera a dos aguas sobre piedra.
    const u = L[0], v = L[3], g = Math.atan2(-(v[1] - u[1]), v[0] - u[0]), yp = this.y(u[0], u[1]);
    M.marco(u[0], u[1], g, () => {
      for (const s of [-1, 1]) { M.box(-4, yp - 6, s * 4.6, 13, 13, 3.6, 0, ROSA); for (let i = -2; i <= 2; i++) { M.box(-4 + i * 2.5, yp + 7, s * 6.2, 1.2, 0.8, 0.5, 0, ROSA); M.box(-4 + i * 2.5, yp + 3.2, s * 6.42, 0.8, 1.8, 0.1, 0, SOMBRA); } this._cajaSolida(M, -4, s * 4.6, 13, 3.6, yp - 6, yp + 6.5); this._losa(M, -4, s * 4.6, 13, 3.6, yp + 7); }
      this._losa(M, -10.2, 0, 0.9, 12.8, yp + 8.2); this._aguas(M, -3.6, 0, 12.4, 6.4, yp + 6.8, 1.8);
      M.arco(-10.2, yp - 6, 0, 12.8, 0.9, yp + 8.2, 4.4, yp + 3.4, 2.2, Math.PI / 2, ROSA); for (let i = -4; i <= 4; i++) M.box(-10.2, yp + 8.2, i * 1.45, 0.9, 0.8, 0.8, 0, ROSA); M.techo(-3.6, yp + 6.8, 0, 12.4, 6.4, 1.8, 0, TEJA);
    });
    const w = L[L.length - 1], q = L[L.length - 3], h = Math.atan2(-(w[1] - q[1]), w[0] - q[0]);
    M.marco(w[0], w[1], h, () => { for (const s of [-1, 1]) { M.box(3, w[2] - 5, s * 3.6, 13, 6.2, 1.2, 0, PIEDRA); for (let i = -2; i <= 2; i++) M.box(3 + i * 3, w[2] + 1.2, s * 3.6, 0.3, 2.6, 0.3, 0, MADERA); this._cajaSolida(M, 3, s * 3.6, 13, 1.2, w[2] - 5, w[2] + 3); } M.box(9.3, w[2] - 5, 0, 0.6, 8.8, 7.4, 0, PIEDRA); M.techo(3, w[2] + 3.8, 0, 15, 9.6, 2.6, 0, MADERA, MADERA); this._aguas(M, 3, 0, 15, 9.6, w[2] + 3.8, 2.6); });
  }
  _piscina(M, c) {
    for (const g of c.agua || []) { const q = c.quita[0], H = g.y + 0.07, m = (i, t) => [g.g[i][0] + (q[i][0] - g.g[i][0]) * t, H, g.g[i][1] + (q[i][1] - g.g[i][1]) * t]; M.plano(g.g, g.y - 0.12, [0.03, 0.17, 0.25]); for (let i = 0; i < g.g.length; i++) { const e = (i + 1) % g.g.length, a = g.g[i], b = g.g[e], L = Math.hypot(b[0] - a[0], b[1] - a[1]); M.quad(m(i, 0), m(e, 0), m(e, 0.5), m(i, 0.5), PIEDRA, true); if (L > 0.3) M.box((a[0] + b[0]) / 2, g.y - 0.2, (a[1] + b[1]) / 2, L + 0.3, 0.42, 0.7, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), BLANCO); } }
  }

  // ---------- techos y lo que se pisa ----------
  // Los rectángulos (planos, inclinados o a dos aguas) usan el mismo Solidos.techo de los hoteles de la nieve; las plantas irregulares, su polígono.
  _bloque(x, z, ux, uz, T, S) { this.bloques.push({ x, z, nt: [ux, uz], ns: [-uz, ux], T, S, izq: 0, der: 0, vuelo: 0 }); this._S = null; }
  _tramo(ax, az, ay, bx, bz, by, S) { const L = Math.hypot(bx - ax, bz - az); if (L > 0.05) this._bloque((ax + bx) / 2, (az + bz) / 2, (bx - ax) / L, (bz - az) / L, [[-L / 2, ay], [L / 2, by]], S); }
  _losa(M, x, z, sx, sz, y) { const [ax, az] = M.f.w(x - sx / 2, z), [bx, bz] = M.f.w(x + sx / 2, z); this._tramo(ax, az, y, bx, bz, y, sz / 2); }
  _aguas(M, x, z, sx, sz, y, h, girado = false) { // como M.techo: cumbrera a lo largo de x (girado: a lo largo de z)
    const c = M.f.w(x, z), q = girado ? M.f.w(x + 1, z) : M.f.w(x, z + 1);
    this._bloque(c[0], c[1], q[0] - c[0], q[1] - c[1], [[-sz / 2, y], [0, y + h], [sz / 2, y]], sx / 2);
  }
  _aro(x, z, r, n = 12) { return Array.from({ length: n }, (_, i) => [x + Math.sin((i / n) * 6.2832) * r, z + Math.cos((i / n) * 6.2832) * r]); }
  _disco(x, z, r, y) { this.planas.push([this._aro(x, z, r), y]); }
  techo(x, z, y = Infinity) {
    let m = (this._S ||= new Solidos(this.bloques)).techo(x, z, y);
    for (const [g, h] of this.planas) if (h > m && dentro(g, x, z)) m = h;
    return m;
  }

  // ---------- choque ----------
  _solido(ax, az, bx, bz, r, y0, y1) { this.solidos.push([ax, az, bx, bz, r, y0, y1]); this._grilla = null; }
  _poli(g, y0, y1) { for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length]; this._solido(a[0], a[1], b[0], b[1], 0.5, y0, y1); } }
  _cajaSolida(M, x, z, sx, sz, y0, y1) { const X = sx / 2, Z = sz / 2; this._poli([[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([a, b]) => M.f.w(x + a, z + b)), y0, y1); }
  // El mismo choque para el que vuela o va muy rápido: de a 40 cm, para no saltarse un muro.
  vuela(x, z, y, qx, qz) {
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4)), dx = (qx - x) / n, dz = (qz - z) / n;
    for (let i = 0; i < n; i++) {
      const px = x + dx, pz = z + dz, c = this.collide(px, pz, y); if (c[0] === px && c[1] === pz) { x = px; z = pz; continue; }
      const d = Math.hypot(c[0] - px, c[1] - pz) || 1; return { x: c[0], z: c[1], nx: (c[0] - px) / d, nz: (c[1] - pz) / d };
    }
    return null;
  }
  // Empuja fuera de muros y edificios (segmentos con grosor), a la altura de quien camina.
  collide(x, z, y) {
    if (!this.solidos.length) return [x, z];
    if (!this._grilla) { const G = (this._grilla = new Map()); for (const s of this.solidos) for (let i = Math.floor((Math.min(s[0], s[2]) - 1.5) / 16); i <= Math.floor((Math.max(s[0], s[2]) + 1.5) / 16); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - 1.5) / 16); j <= Math.floor((Math.max(s[1], s[3]) + 1.5) / 16); j++) { const k = i * 65536 + j; if (!G.has(k)) G.set(k, []); G.get(k).push(s); } }
    const L = this._grilla.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)); if (!L) return [x, z];
    for (const [ax, az, bx, bz, r, y0, y1] of L) {
      if (y > y1 - 0.4 || y < y0) continue;
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = x - ax - ex * t, dz = z - az - ez * t, d = Math.hypot(dx, dz), m = r + 0.3;
      if (d < m && d > 1e-6) { x += (dx / d) * (m - d); z += (dz / d) * (m - d); }
    }
    return [x, z];
  }
}
