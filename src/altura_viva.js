// Lo que se ve en los edificios y en sus techos: salas de máquinas, estanques, ductos, antenas, antepechos, ropa, plantas,
// mallas, toldos, carteles, el acceso y lo que los blocks le han agregado al primer piso. ?altura=0 lo apaga.
// Dos mallas y nada más: la de lejos (volúmenes de los techos, hasta 1,5 km) y la de cerca (todo lo demás). Cada una es un
// búfer de tamaño fijo repartido en páginas; los cuadros del mapa se arman de a poco al caminar y ocupan las que necesiten.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { turno } from './turno.js';
import { pintaAtlas } from './altura_viva_atlas.js';
import { Pluma, techo, fachadas, primerPiso, LEJOS } from './altura_viva_piezas.js';
import { deTorre, deCasa, deFicha, deVilla, deUrbano, deMall } from './altura_viva_edificios.js';

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 aN, aCol;
attribute vec2 aUv;
uniform vec3 uAnchorRel;
varying vec3 vRel, vN, vCol; varying vec2 vUv;
flat varying float vBrillo, vLim;
void main() {
  vRel = position + uAnchorRel; vN = aN.xyz; vCol = aCol.rgb; vUv = aUv; vBrillo = floor(aN.w * 127.0 + 0.5);
  float pegado = step(7.5, vBrillo); vBrillo -= 8.0 * pegado;
  vLim = aCol.a * aCol.a * 4161600.0; // (255 · 8)²: cada pieza tiene su distancia
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // La profundidad va un poco adelantada: el muro de atrás la interpola por vértice y sin esto se come lo que está pegado.
  float w = max(0.05, gl_Position.w * (0.999 - 0.004 * pegado) - 0.03);
  #ifdef PROFUNDO
    vHondo = 1.0 + w; gl_Position.z = 0.0;
  #else
    gl_Position.z = (log2(1.0 + w) * uLogF - 1.0) * gl_Position.w;
  #endif
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform float uCamY, uNight;
uniform sampler2D uAtlas;
varying vec3 vRel, vN, vCol; varying vec2 vUv;
flat varying float vBrillo, vLim;
void main() {
  if (dot(vRel, vRel) > vLim) discard; // en el píxel: colapsar vértices sueltos estiraba las piezas a caballo del límite
  HONDURA
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < 0.45) discard;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  float dist = length(vRel);
  vec3 col = t.rgb * vCol;
  col = mix(col, vec3(0.62, 0.66, 0.72), 0.85 * smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + uCamY) * smoothstep(0.5, 0.8, N.y));
  float ndl = max(dot(N, uSunDir), 0.0) * sombraDe(vRel + N * 0.8);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.45) * (0.6 + 0.4 * N.y);
  vec3 c = col * (uSunColor * ndl + amb + uSunColor * vec3(1.0, 0.92, 0.8) * 0.11 * max(uSunDir.y, 0.0) * (1.0 - 0.5 * N.y));
  if (vBrillo > 0.5) { // 1 número, 2 baliza, 3 agua, 4 acceso iluminado
    if (vBrillo < 1.5) c += col * uNight * 0.6;
    else if (vBrillo < 2.5) c += vec3(1.0, 0.02, 0.01) * (0.05 + uNight * (0.45 + 0.9 * step(0.45, fract(uTime * 0.6))));
    else if (vBrillo < 3.5) c += col * uNight * 0.25;
    else c += t.rgb * vec3(1.0, 0.8, 0.55) * step(0.35, t.r - t.b) * uNight * 0.85;
  }
  c = applyFog(c, uCamY, vRel, dist);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Un búfer fijo repartido en páginas. Cada cuadro del mapa toma las que necesita; las que sobran quedan en cero.
const PAGINA = 768;
class Paginas {
  constructor(maximo, material) {
    this.n = Math.floor(maximo / PAGINA); this.libres = Array.from({ length: this.n }, (_, i) => this.n - 1 - i); this.tope = 0; this.usadas = new Uint8Array(this.n);
    const V = this.n * PAGINA, g = (this.geo = new THREE.BufferGeometry());
    const at = (nombre, T, s, norm) => { const a = new THREE.BufferAttribute(new T(V * s), s, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nombre, a); return a; };
    this.at = [at('position', Float32Array, 3), at('aN', Int8Array, 4, true), at('aCol', Uint8Array, 4, true), at('aUv', Uint16Array, 2, true)];
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false;
  }
  // Escribe los vértices de una pluma; devuelve las páginas tomadas (puede quedar corto si no hay lugar).
  pon(pluma) {
    const fuentes = [pluma.pos, pluma.nrm, pluma.col, pluma.uv], total = pluma.n, tomadas = [];
    for (let v0 = 0; v0 < total && this.libres.length; v0 += PAGINA) {
      const p = this.libres.pop(), m = Math.min(PAGINA, total - v0); tomadas.push(p); this.usadas[p] = 1;
      this.at.forEach((a, k) => {
        const s = a.itemSize, ini = p * PAGINA * s, f = fuentes[k], arr = a.array;
        for (let i = 0; i < m * s; i++) arr[ini + i] = f[v0 * s + i];
        arr.fill(0, ini + m * s, ini + PAGINA * s);
      });
      this._sube(p);
    }
    this._rango(); return tomadas;
  }
  suelta(tomadas) {
    for (const p of tomadas) { const a = this.at[0]; a.array.fill(0, p * PAGINA * 3, (p + 1) * PAGINA * 3); a.addUpdateRange(p * PAGINA * 3, PAGINA * 3); a.needsUpdate = true; this.usadas[p] = 0; this.libres.push(p); }
    if (tomadas.length) { this.libres.sort((x, y) => y - x); this._rango(); }
  }
  _sube(p) { for (const a of this.at) { a.addUpdateRange(p * PAGINA * a.itemSize, PAGINA * a.itemSize); a.needsUpdate = true; } }
  _rango() { let t = this.n; while (t > 0 && !this.usadas[t - 1]) t--; this.geo.setDrawRange(0, t * PAGINA); this.mesh.visible = t > 0; }
  get tris() { let s = 0; for (const u of this.usadas) s += u; return s * PAGINA / 3; }
}

const LADO_C = 64, LADO_L = 192; // m: cuadros de la malla de cerca y de la de lejos
const llave = (x, z, L) => Math.floor(x / L) * 65536 + Math.floor(z / L);

export class AlturaViva {
  // fuera(x, z): suelo que ocupa otra cosa (canchas, monumentos, ferias...). Todo lo demás es opcional.
  constructor({ hf, manifest, env, props, city, conjuntos, urban, equip, cuadra, fuera, numeros, liviano = false }) {
    Object.assign(this, { hf, props, city, conjuntos, urban, equip, cuadra, fuera, numeros, liviano }); // numeros(): direcciones reales (numeros.js) o nada
    const ax = (this.ax = (-70.63 - manifest.core.west) * manifest.mPerDegLon), az = (this.az = (manifest.core.north + 33.45) * manifest.mPerDegLat);
    this.radio = liviano ? { lejos: 600, cerca: 160, balcon: 60, piso: 110 } : { lejos: 1500, cerca: 250, balcon: 120, piso: 200 };
    this.uniforms = { ...env, uAnchorRel: { value: new THREE.Vector3() }, uCamY: { value: 0 }, uNight: { value: 0 }, uAtlas: { value: null } };
    const mat = (defines) => new THREE.ShaderMaterial({ uniforms: this.uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.cercaP = new Paginas(liviano ? 66000 : 180000, mat({ PROFUNDO: 1 }));
    this.lejosP = new Paginas(liviano ? 54000 : 270000, mat({}));
    this.group = new THREE.Group(); this.group.name = 'altura';
    for (const p of [this.cercaP, this.lejosP]) { p.mesh.position.set(ax, 0, az); p.mesh.updateMatrix(); this.group.add(p.mesh); }
    this.fijos = new Map(); this.ndeCiudad = -1; // edificios que no cambian al caminar, por cuadro de 192 m
    this.cuadros = { c: new Map(), l: new Map() }; this.cola = []; this.tarea = null; this.marca = ''; this.x = this.z = 1e9;
    this.stats = { peor: 0, ms: [], edificios: 0 };
  }

  _anota(r) { if (!r) return; const k = llave(r.x, r.z, LADO_L); let l = this.fijos.get(k); if (!l) this.fijos.set(k, (l = [])); l.push(r); this.stats.edificios++; }
  // Las torres de city.js y los edificios del centro: se anotan una vez, de a poco.
  *_indexa() {
    let n = 0;
    for (const e of this.city.edificios) { if (!this.cuadra?.tapa(e.x, e.z)) this._anota(deTorre(e)); if (++n % 300 === 0) yield; }
    for (const u of this.urban?.zonas || []) for (const b of u.b) {
      if (b.oculto || b.alto < 8 || b.nombre) continue; // los con nombre son monumentos o edificios hechos a mano
      this._anota(deUrbano(u, b)); if (++n % 100 === 0) yield;
    }
  }

  // Los edificios cuyo centro cae en el cuadro [x0, x0 + L) × [z0, z0 + L), de todas las fuentes.
  edificiosEn(x0, z0, L) {
    const o = [], x1 = x0 + L, z1 = z0 + L, en = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
    for (let i = Math.floor(x0 / LADO_L); i <= Math.floor((x1 - 1) / LADO_L); i++) for (let j = Math.floor(z0 / LADO_L); j <= Math.floor((z1 - 1) / LADO_L); j++) for (const r of this.fijos.get(i * 65536 + j) || []) if (en(r.x, r.z)) o.push(r);
    for (const ed of this.conjuntos?.ed || []) if (en(ed.x, ed.z)) { if (ed.altura) o.push(deFicha(ed)); else if (ed.T) o.push(deVilla(ed)); }
    const P = this.props, S = P?.zoneSize;
    if (P?.real && !P.jobs.some((j) => !j.lotes && j.data.x0 < x1 && j.data.x0 + S > x0 && j.data.z0 < z1 && j.data.z0 + S > z0)) {
      const C = P.types[5].cell, m = P.real[5];
      for (let i = Math.floor(x0 / C); i <= Math.floor((x1 - 1e-3) / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor((z1 - 1e-3) / C); j++) {
        const l = m.get(i * 65536 + j); if (!l) continue;
        for (let k = 0; k < l.length; k += 5) {
          const x = l[k], z = l[k + 1], alto = l[k + 4]; if (!en(x, z)) continue;
          const galpon = !!P.galpones?.has(Math.fround(x) + ',' + Math.fround(z));
          if (!galpon && alto < 3) continue;
          if (this.cuadra?.tapa(x, z) || this.equip?.edificio(x, z, 0)) continue;
          const r = deCasa(x, z, l[k + 2], l[k + 3], alto, galpon, this.hf); if (r) o.push(r);
        }
      }
    }
    if (this.equip?.celdas) for (const l of this.equip.celdas.values()) for (const ob of l) if (ob.cls === 5 && en(ob.x, ob.z) && !this.equip.omite?.(ob)) { const r = deMall(ob, this.hf); if (r) o.push(r); }
    return o;
  }

  // Metros desde el borde de la calzada más cercana (Infinity si no hay ninguna cerca).
  calle(x, z) { const s = this.props?.streets?.nearest(x, z, 30); return s ? s.d - s.hw : Infinity; }
  // ¿Se puede poner algo en el suelo en (x, z)? margen: desde la calzada. r: el edificio dueño.
  libre(x, z, margen, r) {
    if (this.calle(x, z) < margen) return false;
    if (this.urban?.dentro(x, z) || this.cuadra?.tapa(x, z) || this.equip?.edificio(x, z, 0.8) || this.fuera?.(x, z)) return false;
    if (this.props?.vias?.some((v) => v.casa(x, z, 0, 0.6, 0.6))) return false;
    if (this.conjuntos?.en(x, z, 0.2) && !this._propio(x, z, r)) return false;
    // dentro de una casa o de otro edificio
    for (const c of this._vecinas(r)) {
      const dx = x - c[0], dz = z - c[1];
      if (Math.abs(c[2] * dx - c[3] * dz) < c[4] && Math.abs(c[3] * dx + c[2] * dz) < c[5]) return false;
    }
    const S = this.city?.solidos;
    return !(S && S.techo(x, z, 1e5) > -Infinity && !this._propio(x, z, r));
  }
  // Las casas que alcanzan el suelo alrededor del edificio r: se juntan una vez y sirven para todos sus puntos.
  _vecinas(r) {
    if (this._vr === r) return this._vl;
    const l_ = (this._vl = []), P = this.props; this._vr = r;
    if (!P?.real) return l_;
    const C = P.types[5].cell, m = P.real[5], lejos = Math.max(r.L, r.W) / 2 + 8, n = Math.ceil((lejos + 80) / C), i0 = Math.floor(r.x / C), j0 = Math.floor(r.z / C); // un galpón largo puede tener el centro a 80 m
    for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
      const l = m.get(i * 65536 + j); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const q = -l[k + 3]; if (q <= 0) continue;
        const L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1;
        if (Math.hypot(l[k] - r.x, l[k + 1] - r.z) < lejos + (L + W) / 2) l_.push([l[k], l[k + 1], Math.cos(l[k + 2]), Math.sin(l[k + 2]), L / 2 + 0.15, W / 2 + 0.15]);
      }
    }
    return l_;
  }
  _propio(x, z, r) { const co = Math.cos(r.giro), si = Math.sin(r.giro), dx = x - r.x, dz = z - r.z; return Math.abs(co * dx - si * dz) < r.L / 2 + 0.6 && Math.abs(si * dx + co * dz) < r.W / 2 + 0.6; }

  // Arma un cuadro: cede después de cada edificio.
  *_arma(q) {
    const L = q.lejos ? LADO_L : LADO_C, desde = q.lejos ? Math.floor(q.d / 200) * 200 : 0, P = new Pluma(q.lejos, this.ax, this.az, desde), eds = this.edificiosEn(q.i * L, q.j * L, L);
    const ctx = { hf: this.hf, balcon: this.radio.balcon, septiembre: this.mes === 8, libre: (x, z, m, r) => this.libre(x, z, m, r), calle: (x, z) => this.calle(x, z),
      numero: (x, z, nx, nz) => { const N = this.numeros?.(); if (!N?.hay) return ''; let m = null; for (const q of N.cerca(x, z, nx, nz, 28)) if (!m || q[0] < m[0]) m = q; return m ? m[2] : ''; } };
    const cerca = !q.lejos && q.d < this.radio.balcon + 50, piso = !q.lejos && q.d < this.radio.piso + 20;
    for (const r of eds) {
      techo(P, r);
      if (cerca && r.base !== undefined) fachadas(P, r, ctx);
      if (piso) primerPiso(P, r, ctx);
      yield;
    }
    // se suelta lo viejo recién al tener lo nuevo: no parpadea
    const M = q.lejos ? this.lejosP : this.cercaP, mapa = this.cuadros[q.lejos ? 'l' : 'c'], viejo = mapa.get(q.k);
    if (viejo) M.suelta(viejo.paginas);
    mapa.set(q.k, { paginas: M.pon(P), marca: this.marca, cerca, piso, desde });
  }

  // Qué cuadros hacen falta donde está la cámara, los más cercanos primero.
  _planea(x, z) {
    this.cola.length = 0;
    for (const lejos of [false, true]) {
      const L = lejos ? LADO_L : LADO_C, R = lejos ? this.radio.lejos : this.radio.cerca, mapa = this.cuadros[lejos ? 'l' : 'c'], M = lejos ? this.lejosP : this.cercaP, quiero = new Set();
      const n = Math.ceil(R / L) + 1, i0 = Math.floor(x / L), j0 = Math.floor(z / L);
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
        const d = Math.hypot(Math.max(i * L - x, 0, x - (i + 1) * L), Math.max(j * L - z, 0, z - (j + 1) * L));
        if (d > R) continue;
        const k = i * 65536 + j; quiero.add(k);
        const c = mapa.get(k), cerca = !lejos && d < this.radio.balcon + 50, piso = !lejos && d < this.radio.piso + 20;
        if (!c || c.marca !== this.marca || (cerca && !c.cerca) || (piso && !c.piso) || (lejos && d < c.desde - 60)) this.cola.push({ i, j, k, lejos, d });
      }
      for (const [k, c] of mapa) if (!quiero.has(k)) { M.suelta(c.paginas); mapa.delete(k); }
    }
    this.cola.sort((a, b) => a.d - b.d || a.lejos - b.lejos);
    this.tarea = null;
  }

  // Si las páginas se acaban, se sueltan los cuadros más lejanos que el que se va a armar.
  _lugar(q) {
    const M = q.lejos ? this.lejosP : this.cercaP, mapa = this.cuadros[q.lejos ? 'l' : 'c'], L = q.lejos ? LADO_L : LADO_C;
    if (M.libres.length > 24) return true;
    let peor = null, pd = q.d + L;
    for (const [k, c] of mapa) { const i = Math.floor((k + 32768) / 65536), j = k - i * 65536, d = Math.hypot((i + 0.5) * L - this.x, (j + 0.5) * L - this.z); if (c.paginas.length && d > pd) { pd = d; peor = k; } }
    if (peor === null) return M.libres.length > 2;
    M.suelta(mapa.get(peor).paginas); mapa.delete(peor); return true;
  }

  update(camera, env) {
    const c = camera.position, U = this.uniforms;
    U.uAnchorRel.value.set(this.ax - c.x, -c.y, this.az - c.z); U.uCamY.value = c.y;
    U.uNight.value = Math.min(1, Math.max(0, (9 - env.elevation) / 11));
    const t0 = performance.now();
    if (!U.uAtlas.value) { // el primer cuadro solo pinta el atlas
      const t = new THREE.CanvasTexture(pintaAtlas()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = true; U.uAtlas.value = t; return;
    }
    if (this.ndeCiudad < 0) { this.indice ||= this._indexa(); if (this.indice.next().done) { this.ndeCiudad = this.city.edificios.length; this.indice = null; } return; }
    this.mes = Math.floor(env.year * 12) % 12; this.numeros?.()?.pide(c.x, c.z, this.radio.piso + 40);
    // lo que llega con las zonas o las villas obliga a rehacer (lo viejo sigue a la vista mientras tanto)
    const marca = `${this.props?.zoneVersion || 0}|${this.conjuntos?.version || 0}|${this.equip?.celdas.size || 0}|${this.mes === 8}|${this.numeros?.()?.listas || 0}`;
    if (marca !== this.marca && t0 > (this.pausa || 0)) { this.marca = marca; this.pausa = t0 + 1500; this.x = 1e9; }
    if (Math.abs(c.x - this.x) + Math.abs(c.z - this.z) > (this.liviano ? 24 : 16)) { this.x = c.x; this.z = c.z; this._planea(c.x, c.z); }
    if (!this.tarea && !this.cola.length) return;
    const fin = t0 + turno.pide('altura', 1.0, this.cola.length && this.cola[0].d < 60 ? 2 : 1);
    while (performance.now() < fin) {
      if (!this.tarea) { const q = this.cola.shift(); if (!q) break; if (!this._lugar(q)) continue; this.tarea = this._arma(q); }
      if (this.tarea.next().done) this.tarea = null;
    }
    const ms = performance.now() - t0; this.stats.peor = Math.max(this.stats.peor, ms); if (this.stats.ms.length < 4000) this.stats.ms.push(ms);
  }
  get pendiente() { return !this.uniforms.uAtlas.value || this.ndeCiudad < 0 || !!this.tarea || this.cola.length > 0; }
}
