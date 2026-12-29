// Detalles chicos que hacen que una calle se sienta de Santiago: número de casa, medidores, buzón y timbre, carteles chicos,
// malla de sombra y ligustrina en los cierros; aire acondicionado, calefont, cañerías y alarmas en los muros; tapas,
// maceteros, neumáticos, bolsas y conos en la vereda; afiches en los postes; nidos en las palmeras. ?calle=0 lo apaga.
// Dónde va cada cosa: calle_viva_poner.js; los dibujos: calle_viva_atlas.js. Todo va en una sola malla (una orden de dibujo)
// que se arma por celdas de 15 m, de a poco, hasta 60 m de la cámara (30 en calidad liviana).
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { cargaGrupos } from './casas_vivas.js';
import { casetas } from './barreras.js';
import { enPaso } from './paso.js';
import { turno } from './turno.js';
import { Numeros } from './numeros.js';
import { lienzo } from './calle_viva_atlas.js';
import * as V from './calle_viva_poner.js';

const RADIO = 60, VERTICES = [180000, 60000], PASO = 6, PLAZO = 1.4; // m; tope de la malla (alta, liviana); m caminados para rehacer; ms por cuadro
const F = V.PASO_VERTICE;

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color; attribute float lejos;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLejos;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vN = normal; vUv = uv; vLejos = lejos;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uAtlas; uniform float uK, uSacar;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLejos;
void main() {
  HONDURA
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < 0.5 || length(vRel) > abs(vLejos) * uK || (vLejos < 0.0 && uSacar < 0.5)) discard;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel + N * 0.25);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.55);
  vec3 c = vCol * t.rgb * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.9 + 0.2 * N.y));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class CalleViva {
  // excluye(x, z): donde no va nada (edificios de uso público, vías, ferias, canchas y lo hecho a mano).
  constructor({ hf, env, shadowTex, manifest, props, veredas, roadside, objetos, excluye, liviano }) {
    Object.assign(this, { hf, env, props, veredas, roadside, objetos, excluye });
    this.aires = new Map(); this.radio = liviano ? RADIO / 2 : RADIO; this.max = VERTICES[liviano ? 1 : 0];
    this.PA = [(-70.6505 - manifest.core.west) * manifest.mPerDegLon, (manifest.core.north + 33.4378) * manifest.mPerDegLat]; // Plaza de Armas
    const vacio = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); vacio.needsUpdate = true;
    this.uniforms = { ...env.uniforms, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uAtlas: { value: vacio }, uK: { value: liviano ? 0.5 : 1 }, uSacar: { value: 0 } };
    const geo = new THREE.BufferGeometry();
    this.datos = new THREE.InterleavedBuffer(new Float32Array(this.max * F), F); this.datos.setUsage(THREE.DynamicDrawUsage);
    for (const [n, s, o] of [['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['color', 3, 8], ['lejos', 1, 11]]) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.datos, s, o));
    geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.add(this.malla);
    this.atras = new Float32Array(this.max * F);
    this.celdas = new Map(); this.propias = new Map(); this.obra = null; this.cx = this.cz = 1e9; this.sello = ''; this.cuando = 0;
    this.numeros = new Numeros(); this.locales = new Map(); this.zonasPoi = new Map(); this.indice = null; this.grupo = null; this.postes = new Map(); this.stats = { tris: 0, cosas: 0, ms: 0, peor: 0 };
    cargaGrupos().then((g) => { this.grupo = g; }).catch((e) => console.warn('[calle]', e));
  }

  // Los puntos con nombre (locales), para la silla del cuidador de autos.
  _pide(x, z) {
    const P = 4096, R = this.radio + 30, lee = (f) => fetch(new URL(`../data/zones/pois/${f}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    this.indice ||= lee('index').then((l) => { this.hay = new Set(l); });
    if (!this.hay) return;
    for (let i = Math.floor((x - R) / P); i <= Math.floor((x + R) / P); i++) for (let j = Math.floor((z - R) / P); j <= Math.floor((z + R) / P); j++) {
      const k = i + '_' + j; if (!this.hay.has(k) || this.zonasPoi.has(k)) continue;
      this.zonasPoi.set(k, false);
      lee(k).then((l) => { for (const [, t, a, b] of l) { if (t > 2) continue; const X = a + i * P, Z = b + j * P, c = Math.floor(X / 32) + ',' + Math.floor(Z / 32); let q = this.locales.get(c); if (!q) this.locales.set(c, (q = [])); q.push([X, Z]); } this.zonasPoi.set(k, true); this.sello = ''; });
    }
  }

  // Celda del juego ya armada, o armada igual que en el juego y guardada aparte.
  _celda(ti, ix, iz) {
    const k = ix * 65536 + iz, c = this.props.types[ti].cache.get(k); if (c) return c;
    let n = this.propias.get(ti + ':' + k); if (!n) this.propias.set(ti + ':' + k, (n = this.props._realCell(ti, ix, iz))); return n;
  }

  // Todo lo de la celda (ix, iz) de 15 m. Generador: cede entre parte y parte.
  *_arma(ix, iz) {
    const P = this.props, C = P.types[8].cell, x0 = ix * C, z0 = iz * C, mia = (x, z) => x >= x0 && x < x0 + C && z >= z0 && z < z0 + C;
    const M = new V.Malla(x0, z0), S = P.streets, W = this.veredas, T = P.teselas, self = this;
    const casas = [], vecinas = [], arboles = [], portones = [], postes = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { // a dos celdas: hay casas de más de 30 m
      const c = this._celda(5, ix + i, iz + j);
      yield;
      for (let k = 0; k < c.length; k += 6) { const sc = c[k + 4]; if (sc >= 0) continue; const q = -sc, g = c[k + 3]; casas.push([c[k], c[k + 2], Math.cos(g), Math.sin(g), Math.floor(q / 1000) * 0.05, (q % 1000) * 0.05]); }
    }
    yield;
    for (const ti of [3, 6, 9]) {
      const D = P.types[ti].cell;
      for (let i = Math.floor((x0 - 5) / D); i <= Math.floor((x0 + C + 5) / D); i++) for (let j = Math.floor((z0 - 5) / D); j <= Math.floor((z0 + C + 5) / D); j++) {
        const c = this._celda(ti, i, j); for (let k = 0; k < c.length; k += 6) if (!(ti === 3 && P.mata0 !== undefined && c[k + 5] >= P.mata0)) arboles.push([c[k], c[k + 2], ti, c[k + 1], c[k + 4]]);
      }
      yield;
    }
    for (const l of this.postes.get(Math.floor(x0 / 64) * 65536 + Math.floor(z0 / 64)) || []) postes.push(l);
    const calle = (x, z) => (S ? S.nearest(x, z, 25) : null);
    const puestos = new Map(), N = this.numeros;
    const E = {
      aire: (q) => { this.aires.set(q[0] + ',' + q[2], q); if (this.aires.size > 300) this.aires.delete(this.aires.keys().next().value); }, // para src/sonido/
      PA: this.PA, calle, numero: (f) => (puestos.has(f) ? puestos.get(f) : N.reparte([f])[0]),
      alto: (x, z) => this.hf.height(x, z, true), solera: (x, z) => this.hf.height(x, z, true),
      cota: (x, z) => (W ? W.cota(x, z) : -Infinity),
      enCalle: (x, z, r) => !!(S && S.pisa(x, z, r)),
      excluido: (x, z) => !!(P.sinArbol?.(x, z) || P.sinMatas?.(x, z) || P._enVia?.(x, z) || this.excluye?.(x, z) || T?.enTesela(x, z) || (P.urban && P.urban.dentro(x, z))),
      enCasa: (x, z, h, r = 0.05) => casas.some(([a, b, co, si, lx, lz]) => (!h || a !== h.x || b !== h.z) && Math.abs(co * (x - a) - si * (z - b)) < lx + r && Math.abs(si * (x - a) + co * (z - b)) < lz + r),
      estorba: (x, z, r) => enPaso(x, z) != null
        || arboles.some((a) => Math.hypot(a[0] - x, a[1] - z) < r + 0.55)
        || postes.some((p) => Math.hypot(p.x - x, p.z - z) < r + 0.35)
        || portones.some((f) => { const u = (x - f.x) * f.rx + (z - f.z) * f.rz, v = (x - f.x) * f.nx + (z - f.z) * f.nz; return Math.abs(u) < f.largo / 2 + 0.3 + r && v > -0.5 && v < 9; }) // por ahí entra el auto
        || self._objeto(x, z, r),
      comercio: (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of self.locales.get((Math.floor(x / 32) + i) + ',' + (Math.floor(z / 32) + j)) || []) if (Math.hypot(a - x, b - z) < 14) return true; return false; },
    };
    const sector = (x, z) => { const grupo = this.grupo(x, z); return { grupo, antiguo: grupo !== 0 && Math.hypot(x - this.PA[0], z - this.PA[1]) < 9000 }; };
    // cierros: los míos se visten; los de las celdas vecinas solo dicen dónde entra un auto
    const mios = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this._celda(8, ix + i, iz + j);
      for (let k = 0; k < c.length; k += 6) {
        const porton = Math.floor(c[k + 5]) >= 3 && Math.floor(c[k + 5]) <= 5; if (!porton && (i || j)) continue;
        const f = V.cara([c[k], c[k + 1], c[k + 2], c[k + 3], c[k + 4], c[k + 5]], calle); if (!f) continue;
        if (porton && !f.fijo && f.largo >= 2) portones.push(f);
        if (!i && !j) mios.push(f);
      }
      yield;
    }
    const libre = (f) => !E.excluido(f.x + f.nx * 0.4, f.z + f.nz * 0.4), piden = (l) => l.filter((f) => V.conNumero(f, this.grupo(f.x, f.z)) && libre(f));
    const propios = piden(mios), todos = propios.concat(piden(portones.filter((f) => !mios.includes(f))));
    N.reparte(todos, propios.length).forEach((n, i) => puestos.set(todos[i], n));
    for (const f of mios) if (libre(f)) V.enCierro(M, f, this.grupo(f.x, f.z), E);
    yield;
    const c5 = this._celda(5, ix, iz);
    for (let k = 0; k < c5.length; k += 6) {
      const h = V.casa(c5, k); if (!h || T?.ocupa(h.x, h.z, h.L, h.W, h.giro)) continue;
      const s = S && S.nearest(h.x, h.z, 30); if (!s) continue;
      const f = V.frenteCasa(h, -s.nx, -s.nz), m = f.en(0, 0, 0.3);
      if (!E.excluido(m[0], m[2])) V.enCasa(M, h, f, this.grupo(h.x, h.z), E);
    }
    yield;
    if (W) {
      const G = 16, vistos = new Set();
      for (let i = Math.floor(x0 / G); i <= Math.floor((x0 + C) / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor((z0 + C) / G); j++) for (const q of W.rejilla.get(i * 65536 + j) || []) {
        if (vistos.has(q)) continue; vistos.add(q);
        const x = (q[0][0] + q[1][0]) / 2, z = (q[0][1] + q[1][1]) / 2;
        if (!mia(x, z) || W.omite?.(x, z)) continue;
        V.enVereda(M, q, sector(x, z), E); V.enEsquina(M, q, E);
        yield;
      }
      for (const [x, z, ti] of arboles) if (ti !== 9 && mia(x, z) && W.en(x, z)) V.enArbol(M, x, z, sector(x, z), E);
    }
    for (const [x, z, ti, y, sc] of arboles) if (ti === 9 && mia(x, z)) { const g = this.grupo(x, z); if (g === 0 || z > this.PA[1] + 6000) V.enPalma(M, x, y, z, sc); }
    for (const p of postes) if (mia(p.x, p.z)) V.enPoste(M, p, sector(p.x, p.z));
    const B = casetas();
    for (const e of (B && B.get(Math.floor(x0 / 256) * 65536 + Math.floor(z0 / 256))) || []) if (e.f & 4 && mia(e.x, e.z)) V.enCaseta(M, e, E);
    // nada entra en una casa ni se mete a la calzada (la rejilla del sumidero asoma 33 cm a propósito)
    M.depura((x, z, c) => E.enCasa(x, z, null, -0.05) || (c.a !== 'solera' && !!(S && S.pisa(x, z, -0.35))));
    return { v: Float32Array.from(M.v), cosas: M.cosas.length, choques: M.choques, x0, z0, M: this.guarda ? M : null };
  }
  _objeto(x, z, r) { // basureros, bancas, quioscos, semáforos y grifos de objetos_calle.js
    const O = this.objetos; if (!O) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = O.celdas.get((Math.floor(x / 128) + i) * 65536 + Math.floor(z / 128) + j); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) if (l[q + 2] < 9 && Math.hypot(l[q] - x, l[q + 1] - z) < r + 0.9) return true;
    }
    return false;
  }
  _juntaPostes() {
    this.postes.clear();
    for (const c of this.roadside.cells.values()) if (c.postes) for (const l of c.postes.values()) for (const p of l) {
      // en la casilla propia y en las vecinas a menos de 2 m, para el que mira desde el borde
      for (let i = Math.floor((p.x - 17) / 64); i <= Math.floor((p.x + 2) / 64); i++) for (let j = Math.floor((p.z - 17) / 64); j <= Math.floor((p.z + 2) / 64); j++) { const k = i * 65536 + j; let q = this.postes.get(k); if (!q) this.postes.set(k, (q = [])); q.push(p); }
    }
  }

  // Una pasada por las celdas cercanas, de adentro hacia afuera: arma las que falten y las junta en la malla.
  *_pasada(x, z) {
    const C = this.props.types[8].cell, R = Math.ceil(this.radio / C), cx = Math.floor(x / C), cz = Math.floor(z / C), l = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot((cx + dx + 0.5) * C - x, (cz + dz + 0.5) * C - z); if (d < this.radio + 8) l.push([d, cx + dx, cz + dz]); }
    l.sort((a, b) => a[0] - b[0]);
    let n = 0, cosas = 0;
    const A = this.atras, puestas = [];
    for (const [, ix, iz] of l) {
      const k = ix * 65536 + iz, c8 = this._celda(8, ix, iz), c5 = this._celda(5, ix, iz);
      let G = this.celdas.get(k);
      if (!G || G.sello !== this.sello || G.c8 !== c8 || G.c5 !== c5) { G = yield* this._arma(ix, iz); Object.assign(G, { sello: this.sello, c8, c5 }); this.celdas.set(k, G); }
      const nv = G.v.length / F; if (n + nv > this.max) break;
      A.set(G.v, n * F);
      const ox = G.x0 - x, oz = G.z0 - z;
      for (let i = n * F, fin = (n + nv) * F; i < fin; i += F) { A[i] += ox; A[i + 2] += oz; }
      n += nv; cosas += G.cosas; puestas.push(G);
      yield;
    }
    return { n, x, z, cosas, puestas };
  }

  update(camera) {
    const P = this.props; if (!this.grupo || !P.real || !P.zoneCells) return;
    if (!this.atlas) { // recién al jugar: nada nuevo antes del botón
      this.atlas = new THREE.CanvasTexture(lienzo()); this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.anisotropy = 4; this.uniforms.uAtlas.value = this.atlas;
    }
    this.uniforms.uSacar.value = this.env.hour >= 19.5 || this.env.hour < 8 ? 1 : 0;
    const x = camera.position.x, z = camera.position.z, ahora = performance.now();
    this._pide(x, z); this.numeros.pide(x, z, this.radio + 30); this.numeros.paso();
    if (!this.obra) {
      if (Math.hypot(x - this.cx, z - this.cz) < PASO && ahora - this.cuando < 1500) return;
      // lo armado vale mientras no lleguen zonas, veredas, postes ni objetos nuevos
      const W = this.veredas; let listas = 0; if (W) for (const q of W.zonas.values()) if (q.lista) listas++;
      let postes = 0; for (const c of this.roadside.cells.values()) if (c.postes) postes += c.poles || 0;
      const sello = [P.zoneVersion || 0, listas, postes, this.objetos?.zonas.size || 0, this.locales.size, casetas() ? 1 : 0, this.numeros.listas].join('/');
      if (sello !== this.sello) { this.sello = sello; this.propias.clear(); this.numeros.olvida(); this._juntaPostes(); }
      else if (Math.hypot(x - this.cx, z - this.cz) < PASO && ahora - this.cuando < 4000) return;
      if (this.propias.size > 3000) this.propias.clear();
      if (this.celdas.size > 600) this.celdas.clear();
      this.cx = x; this.cz = z;
      this.obra = this._pasada(x, z);
      return;
    }
    const fin = ahora + turno.pide('calle', PLAZO);
    let r;
    do r = this.obra.next(); while (!r.done && performance.now() < fin);
    this.stats.peor = Math.max(this.stats.peor, performance.now() - ahora);
    if (r.done) this._sube(r.value);
  }
  _sube(O) {
    this.malla.position.set(O.x, 0, O.z); this.malla.updateMatrixWorld();
    const d = this.datos; d.array.set(this.atras.subarray(0, O.n * F)); d.clearUpdateRanges(); d.addUpdateRange(0, O.n * F); d.needsUpdate = true;
    this.malla.geometry.setDrawRange(0, O.n); this.malla.visible = O.n > 0;
    this.puestas = O.puestas; this.stats.tris = O.n / 3; this.stats.cosas = O.cosas;
    this.cuando = performance.now(); this.obra = null;
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese lo que está parado en la vereda (más de 40 cm).
  choca(x, z, y, r = 0.33) {
    const p = [x, z], sacar = this.uniforms.uSacar.value > 0.5;
    for (const G of this.puestas || []) {
      const c = G.choques; if (!c.length || x < G.x0 - 2 || x > G.x0 + 17 || z < G.z0 - 2 || z > G.z0 + 17) continue;
      for (let i = 0; i < c.length; i += 5) {
        const h = c[i + 4]; if (h < 0 && !sacar) continue;
        if (y > c[i + 1] + Math.abs(h) || y < c[i + 1] - 1.5) continue;
        const dx = p[0] - c[i], dz = p[1] - c[i + 2], d = Math.hypot(dx, dz), lim = r + c[i + 3];
        if (d < lim && d > 1e-4) { p[0] += dx / d * (lim - d); p[1] += dz / d * (lim - d); }
      }
    }
    return p;
  }
}
