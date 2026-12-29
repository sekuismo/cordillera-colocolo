// La vida de barrio alrededor de los locales que ya están: cortinas y vitrinas según la hora, mercadería, mesas y pizarras en
// la vereda, rejas y muros pintados en las esquinas, carros y kioscos junto a paraderos, Metro y hospitales, tótems y letreros
// en medianeros. ?barrio=0 lo apaga. Qué va en cada lugar: barrio_poner.js; los dibujos: barrio_atlas.js. Todo es una sola malla
// (una orden de dibujo) que se arma de a poco, local por local, hasta 90 m de la cámara (45 en calidad liviana). La hora no
// rehace nada: cada vértice trae entre qué horas se ve.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { rubroDe, estiloDe } from './letreros_estilo.js';
import { turno } from './turno.js';
import { lienzo } from './barrio_atlas.js';
import * as B from './barrio_poner.js';

const RADIO = [90, 45], VERTICES = [120000, 45000], PLAZO = 1, PASO = 6; // m, tope de la malla (alta, liviana), ms por cuadro, m caminados
const F = B.PASO_V, ZONA = 4096;
const DE_COMERCIOS = { farmacia: 4, cafe: 6, libreria: 17, restaurante: 5, bar: 8, comida: 7, panaderia: 3, almacen: 1, vestuario: 12, banco: 13, belleza: 11, ferreteria: 10 };

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color; attribute vec2 horas; attribute vec3 modo; // modo: hasta dónde se ve (m), cuánto se adelanta, luz
uniform float uHora, uNoche, uK;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLejos, vLuz;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vN = normal; vUv = uv; vLejos = modo.x * uK; vLuz = modo.z;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
  vHondo = 1.0 + gl_Position.w * modo.y;
  bool esta = horas.x <= horas.y ? uHora >= horas.x && uHora < horas.y : uHora >= horas.x || uHora < horas.y;
  if (!esta || (modo.z > 1.5 && uNoche < 0.02)) gl_Position = vec4(0.0, 0.0, -2.0, 1.0); // a esta hora no está
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uAtlas; uniform float uNoche;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vLejos, vLuz;
void main() {
  HONDURA
  vec4 t = texture2D(uAtlas, vUv);
  if (t.a < 0.5 || length(vRel) > vLejos) discard;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel + N * 0.25);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.55);
  vec3 base = vCol * t.rgb, c = base * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.9 + 0.2 * N.y));
  if (vLuz > 1.5) c = mix(c, base * 0.8, uNoche); else if (vLuz > 0.5) c += base * (0.15 + 0.7 * uNoche);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Barrio {
  // excluye(x, z): donde no va nada (edificios de uso público, vías, ferias, canchas, estacionamientos y lo hecho a mano).
  constructor({ hf, env, shadowTex, manifest, props, veredas, signs, comercios, letreros, objetos, roadside, calle, excluye, dia, liviano }) {
    Object.assign(this, { hf, env, props, veredas, signs, comercios, letreros, objetos, roadside, calle, excluye });
    const q = liviano ? 1 : 0; this.radio = RADIO[q]; this.max = VERTICES[q];
    this.dia = dia === null || dia === undefined || dia === '' || !(+dia >= 0 && +dia <= 6) ? new Date().getDay() : Math.floor(+dia);
    const vacio = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); vacio.needsUpdate = true;
    this.uniforms = { ...env.uniforms, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uAtlas: { value: vacio }, uHora: { value: 12 }, uNoche: { value: 0 }, uK: { value: liviano ? 0.5 : 1 } };
    const geo = new THREE.BufferGeometry();
    this.datos = new THREE.InterleavedBuffer(new Float32Array(this.max * F), F); this.datos.setUsage(THREE.DynamicDrawUsage);
    for (const [n, s, o] of [['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['color', 3, 8], ['horas', 2, 11], ['modo', 3, 13]]) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.datos, s, o));
    geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.name = 'barrio'; this.group.add(this.malla);
    this.atras = new Float32Array(this.max * F);
    this.cache = new Map(); this.obra = null; this.cx = this.cz = 1e9; this.cuando = 0; this.sello = ''; this.hora = null; this.puestas = []; this.stats = { tris: 0, locales: 0, peor: 0, cuadros: [] };
  }

  // ---------- el mundo alrededor de un lugar ----------
  _entorno() {
    const P = this.props, U = P.urban, W = this.veredas, S = P.streets, C8 = P.types[8].cell;
    const celda = (ti, i, j) => { const k = i * 65536 + j, c = P.types[ti].cache.get(k); if (c) return c; let n = this.propias.get(ti + ':' + k); if (!n) this.propias.set(ti + ':' + k, (n = P._realCell(ti, i, j))); return n; };
    const torre = (x, z, r) => {
      const T = this.comercios && this.comercios.torres; if (!T) return false;
      for (let i = Math.floor((x - 45) / 64); i <= Math.floor((x + 45) / 64); i++) for (let j = Math.floor((z - 45) / 64); j <= Math.floor((z + 45) / 64); j++) for (const b of T.get(i * 65536 + j) || []) {
        const c = Math.cos(b.rot), s = Math.sin(b.rot), ox = x - b.x, oz = z - b.z; if (Math.abs(c * ox - s * oz) < b.L / 2 + r && Math.abs(s * ox + c * oz) < b.W / 2 + r) return true;
      }
      return false;
    };
    const enCasa = (x, z, r = 0.05) => !!((U && U.edificioEn(x, z)) || (P.buildingNear && P.buildingNear(x, z, r, 24)) || torre(x, z, r));
    const pisa = (x, z, m = 0) => (U && U.dentro(x, z) ? U.via(x, z) : !!(S && S.pisa(x, z, m)));
    return {
      enCasa, pisa,
      calle: (x, z) => (S ? S.nearest(x, z, 40) : null),
      suelo: (x, z) => (U && U.dentro(x, z) ? U.suelo(x, z) : Math.max(this.hf.height(x, z, true), W ? W.cota(x, z) : -Infinity)),
      excluido: (x, z) => !!(P._enVia?.(x, z) || this.excluye?.(x, z)),
      cruzaCierro: (ax, az, bx, bz) => {
        const rx = bx - ax, rz = bz - az;
        for (let i = Math.floor((Math.min(ax, bx) - 6) / C8); i <= Math.floor((Math.max(ax, bx) + 6) / C8); i++) for (let j = Math.floor((Math.min(az, bz) - 6) / C8); j <= Math.floor((Math.max(az, bz) + 6) / C8); j++) {
          const l = celda(8, i, j);
          for (let k = 0; k < l.length; k += 6) {
            const c = Math.cos(l[k + 3]), s = Math.sin(l[k + 3]), h = l[k + 4] / 2, px = l[k] - c * h, pz = l[k + 2] + s * h, ex = c * 2 * h, ez = -s * 2 * h, den = rx * ez - rz * ex;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((px - ax) * ez - (pz - az) * ex) / den, u = ((px - ax) * rz - (pz - az) * rx) / den;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
          }
        }
        return false;
      },
      estorba: (x, z, r) => {
        for (const ti of [3, 6, 9]) { const D = P.types[ti].cell; for (let i = Math.floor((x - 2) / D); i <= Math.floor((x + 2) / D); i++) for (let j = Math.floor((z - 2) / D); j <= Math.floor((z + 2) / D); j++) { const l = celda(ti, i, j); for (let k = 0; k < l.length; k += 6) if (!(ti === 3 && P.mata0 !== undefined && l[k + 5] >= P.mata0) && Math.hypot(l[k] - x, l[k + 2] - z) < r + 0.45) return true; } }
        for (const p of this.postes.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32)) || []) if (Math.hypot(p.x - x, p.z - z) < r + 0.3) return true;
        // maceteros, sillas, conos y demás de calle_viva.js
        for (const G of this.calle?.puestas || []) { const c = G.choques; if (!c.length || x < G.x0 - 2 || x > G.x0 + 17 || z < G.z0 - 2 || z > G.z0 + 17) continue; for (let i = 0; i < c.length; i += 5) if (Math.hypot(c[i] - x, c[i + 2] - z) < r + c[i + 3]) return true; }
        const O = this.objetos;
        if (O) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = O.celdas.get((Math.floor(x / 128) + i) * 65536 + Math.floor(z / 128) + j); if (l) for (let q = 0; q < l.length; q += 5) if (l[q + 2] < 9 && Math.hypot(l[q] - x, l[q + 1] - z) < r + 0.9) return true; }
        return false;
      },
    };
  }
  *_juntaPostes() { // de a poco: en el centro son miles
    this.postes = new Map(); let n = 0;
    const pon = (p) => { for (let i = Math.floor((p.x - 1.5) / 32); i <= Math.floor((p.x + 1.5) / 32); i++) for (let j = Math.floor((p.z - 1.5) / 32); j <= Math.floor((p.z + 1.5) / 32); j++) { const k = i * 65536 + j; let q = this.postes.get(k); if (!q) this.postes.set(k, (q = [])); q.push(p); } };
    for (const c of this.roadside?.cells.values() || []) if (c.postes) for (const l of c.postes.values()) { for (const p of l) pon(p); if (!(++n & 31)) yield; }
    for (const o of this.letreros?.lista || []) if (o.p) pon(o.p);
  }

  // ---------- los locales: su frente, sacado de lo que ya se dibuja ----------
  _locales(x, z) {
    const R = this.radio + 4, out = [], de = new Map(), cerca = (a, b) => Math.abs(a - x) < R && Math.abs(b - z) < R && Math.hypot(a - x, b - z) < R;
    const G = this.signs, m = G.mesh.visible ? Math.min(G.mesh.geometry.instanceCount, G.quien.length) : 0, A = G.mesh.geometry.attributes, O = G.mesh.position;
    for (let i = 0; i < m; i++) {
      const s = G.quien[i]; if (s.k > 2 || de.has(s)) continue;
      const yaw = A.iPR.array[i * 4 + 3], nx = Math.sin(yaw), nz = Math.cos(yaw), h = A.iSC.array[i * 3 + 1], sale = G.fondos[i] ?? 0.1;
      if (h <= 0.46) continue; // placa o poste: no está en un muro
      de.set(s, { s, x: A.iPR.array[i * 4] + O.x - nx * sale, z: A.iPR.array[i * 4 + 2] + O.z - nz * sale, nx, nz, w: A.iSC.array[i * 3], y: A.iPR.array[i * 4 + 1] - h / 2 });
    }
    for (const p of this.comercios?.puestos || []) {
      if (!p.frente || !p.s) continue;
      const s = p.s, propio = de.get(s);
      de.set(s, { s, x: p.x, z: p.z, nx: p.nx, nz: p.nz, w: p.w, g: p.suelo, tope: p.tope, vidrio: true, cerrado: p.cerrado, y: propio?.y });
    }
    const frentes = [...de.values()].filter((e) => e.vidrio);
    for (const e of de.values()) {
      if (!cerca(e.x, e.z) || (!e.vidrio && frentes.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < (o.w + 1) / 2))) continue;
      if (out.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < Math.min(o.w, e.w) * 0.6 + 0.3 && o.nx * e.nx + o.nz * e.nz > 0.7)) continue; // dos locales en el mismo vano
      out.push(e);
    }
    return out;
  }
  // Frente completo de un local: suelo, alto libre, si es de esquina y cuánto muro queda a los lados.
  _frente(E, e, todos) {
    const s = e.s, str = typeof s.k === 'string';
    const q = { x: s.x, z: s.z, n: s.n || '', r: str ? DE_COMERCIOS[s.k] || 0 : rubroDe(s), k: str ? 0 : s.k };
    const M = B.marco(e.x, e.z, e.nx, e.nz), [ax, az] = M.xz(0, 0.4), g = e.g ?? E.suelo(ax, az);
    let tope = e.tope ?? Math.min(2.6, e.y - g - 0.05);
    if (e.y !== undefined) tope = Math.min(tope, e.y - g - 0.04); // nada tapa el letrero
    const w = Math.max(1.8, Math.min(e.vidrio ? 7 : 3.2, e.w));
    const libre = [-12, 12];
    for (const o of todos) {
      if (o === e || o.nx * e.nx + o.nz * e.nz < 0.9) continue;
      const a = (o.x - e.x) * M.tx + (o.z - e.z) * M.tz, b = (o.x - e.x) * e.nx + (o.z - e.z) * e.nz; if (Math.abs(b) > 1) continue;
      if (a > 0) libre[1] = Math.min(libre[1], a - Math.max(1.8, o.w) / 2); else libre[0] = Math.max(libre[0], a + Math.max(1.8, o.w) / 2);
    }
    // ¿Hay otra calle cruzada hacia un costado, a pocos metros? Entonces es de esquina.
    let esquina = 0, mejor = 1e9;
    const S = this.props.streets;
    if (S) for (const t of S.tramos(e.x, e.z, 24)) {
      if (Math.abs(t.tx * M.tx + t.tz * M.tz) > 0.5 || t.hw < 2) continue;
      const u = Math.max(0, Math.min(t.len, (e.x - e.nx * 3 - t.x0) * t.tx + (e.z - e.nz * 3 - t.z0) * t.tz)), px = t.x0 + t.tx * u - e.x, pz = t.z0 + t.tz * u - e.z;
      const a = px * M.tx + pz * M.tz, d = Math.abs(a) - t.hw - w / 2;
      if (d > -1.5 && d < 8 && d < mejor && Math.abs(px * e.nx + pz * e.nz + 3) < 8) { mejor = d; esquina = Math.sign(a); }
    }
    const est = !str && s.k <= 2 ? estiloDe(s) : null;
    const comercio = str ? s : null;
    return { q, f: { x: e.x, z: e.z, nx: e.nx, nz: e.nz, w, g, tope, vidrio: !!e.vidrio, cerrado: !!e.cerrado, bandera: !!est?.bandera || ['farmacia', 'cafe'].includes(comercio?.k), toldo: !!est?.toldo || (comercio?.tela ?? -1) >= 0, esquina, libre } };
  }

  // Letrero grande o gigantografía en el costado de la casa del local, si sobresale sobre la del lado.
  _medianero(M, E, q, f) {
    const P = this.props, st = E.calle(f.x, f.z); if (!st || st.hw < 4 || B.azar(q.x, q.z, 71) > 0.55) return;
    const F0 = B.marco(f.x, f.z, f.nx, f.nz), [ix, iz] = F0.xz(0, -0.5), c = P.buildingNear?.(ix, iz, 0.1, 30); if (!c || c.floors < 2 || (P.urban && P.urban.dentro(f.x, f.z))) return;
    const alto = (b) => b.floors * 2.9 + 0.3 + (b.floors < 2.5 ? (((b.semilla * 7.31) % 1) - 0.35) * 0.9 : 0), pie = (b) => this.hf.height(b.x, b.z, true) - 0.5;
    const techo = pie(c) + alto(c);
    for (const lado of B.azar(q.x, q.z, 72) < 0.5 ? [1, -1] : [-1, 1]) {
      let a = 0; while (a < 14 && E.enCasa(...F0.xz(lado * (a + 0.25), -0.4), 0.02)) { const [px, pz] = F0.xz(lado * (a + 0.25), -0.4), b = P.buildingNear?.(px, pz, 0.05, 30); if (!b || b.x !== c.x || b.z !== c.z) break; a += 0.25; }
      if (a >= 14) continue;
      const nx = F0.tx * lado, nz = F0.tz * lado, [bx, bz] = F0.xz(lado * a, 0);
      // largo del costado hacia el fondo, y lo más alto que haya al lado
      let largo = 0, vecino = f.g;
      const dentro = (d) => { const px = bx - f.nx * d, pz = bz - f.nz * d; return E.enCasa(px - nx * 0.4, pz - nz * 0.4, 0.02) && !E.enCasa(px + nx * 0.25, pz + nz * 0.25, 0.02); };
      while (largo < 9 && dentro(largo + 0.4)) largo += 0.4;
      if (largo < 3) continue;
      for (let d = 0.3; d < largo; d += 0.8) for (const h of [0.5, 2]) {
        const px = bx - f.nx * d + nx * h, pz = bz - f.nz * d + nz * h, b = P.buildingNear?.(px, pz, 0.05, 30);
        if (b) vecino = Math.max(vecino, pie(b) + alto(b)); else if (E.enCasa(px, pz, 0.02)) vecino = 1e9;
      }
      const y0 = Math.max(f.g + 2.6, vecino + 0.15), y1 = techo - 0.1; if (y1 - y0 < 1.3) continue;
      const S = B.marco(bx - f.nx * (largo / 2 + 0.1) + nx * 0.02, bz - f.nz * (largo / 2 + 0.1) + nz * 0.02, nx, nz);
      if (B.medianero(M, q, S, largo, y0, y1, st.hw >= 5.5 && B.azar(q.x, q.z, 73) < 0.35)) return;
    }
  }

  // Tótem de un grupo de locales metidos hacia adentro (strip center) o de un caracol o galería.
  _totem(M, E, e, q, f, todos) {
    const galeria = /caracol|galer[ií]a|strip ?center/i.test(q.n), st = E.calle(f.x, f.z); if (!st) return;
    const fondo = st.d - st.hw;
    let grupo = [];
    if (!galeria) {
      if (fondo < 9 || fondo > 30) return;
      grupo = todos.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) < 26 && o.nx * e.nx + o.nz * e.nz > 0.8);
      if (grupo.length < 3 || grupo.some((o) => B.azar(o.s.x, o.s.z, 74) > B.azar(e.s.x, e.s.z, 74))) return; // uno por grupo
    }
    const palabras = [...new Set((galeria ? todos.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) < 30) : grupo).map((o) => { const r = typeof o.s.k === 'string' ? DE_COMERCIOS[o.s.k] || 0 : rubroDe(o.s), l = B.pintadas({ ...o.s, r }, B.subrubro(o.s.n || '', r)); return l[0]; }).filter(Boolean))].slice(0, 4);
    if (!palabras.length) return;
    const F0 = B.marco(f.x, f.z, f.nx, f.nz), o = galeria ? 0.3 : fondo - 3.4;
    if (galeria && B.hondo(E, F0, -1, 1) < 1.6) return;
    for (const a of [f.w / 2 + 0.9, -f.w / 2 - 0.9, f.w / 2 + 2.5, -f.w / 2 - 2.5]) {
      const [x, z] = F0.xz(a, o);
      const pts = [-0.7, 0, 0.7].map((k) => F0.xz(a + (galeria ? k : 0), o + (galeria ? 0 : k)));
      if (pts.some(([px, pz]) => E.enCasa(px, pz, 0.1) || E.pisa(px, pz, 1.2) || E.excluido(px, pz)) || E.estorba(x, z, 0.8)) continue;
      // caracol: pegado al muro y de perfil; strip center: a la orilla, mirando a lo largo de la calle
      const S = B.marco(x, z, f.nx, f.nz);
      B.totem(M, S, E.suelo(x, z), palabras, B.azar(q.x, q.z, 75)); return;
    }
  }

  // Lo de un local (generador de una sola pieza): guardado mientras no cambie su frente.
  _arma(E, e, todos, domingo) {
    const { q, f } = this._frente(E, e, todos);
    const M = new B.Malla(f.x, f.z);
    if (B.local(M, E, q, f, domingo)) { this._medianero(M, E, q, f); this._totem(M, E, e, q, f, todos); }
    return { v: Float32Array.from(M.v), x0: M.x0, z0: M.z0, cosas: M.cosas.length, choques: M.choques, M: this.guarda ? M : null, q, f };
  }

  // ---------- paraderos, bocas de Metro y hospitales ----------
  _puntos(x, z) {
    const R = this.radio + 12, o = [];
    for (const l of this.letreros?.zones.values() || []) if (l) for (const q of l) {
      if ((q.k !== 3 && q.k !== 4) || Math.abs(q.x - x) > R || Math.abs(q.z - z) > R) continue;
      const rutas = q.k === 3 ? String(q.d).split('|')[2]?.split(';').filter(Boolean).length || 0 : 0;
      if (q.k === 4) o.push({ x: q.x, z: q.z, t: 'metro' }); else if (rutas >= 4) o.push({ x: q.x, z: q.z, t: 'paradero' });
    }
    for (const l of this.signs.zones.values()) if (l) for (const s of l) if (s.k === 2 && /^hospital/i.test(s.n) && Math.abs(s.x - x) < R + 30 && Math.abs(s.z - z) < R + 30) o.push({ x: s.x, z: s.z, t: 'hospital' });
    return o.sort((a, b) => a.x - b.x || a.z - b.z);
  }
  // Los puestos de un punto, buscados en la vereda de alrededor. ya: los de puntos vecinos, para no amontonar.
  *_puestos(M, E, p, ya) {
    const k = (i) => B.azar(p.x, p.z, 90 + i), MENU = { metro: ['kiosco', 'sopaipillas', 'mote', 'pano', 'flores', 'lustrabotas'], paradero: ['sopaipillas', 'kiosco', 'pano', 'completos', 'mote'], hospital: ['flores', 'sopaipillas', 'mote', 'completos'] }[p.t];
    let cuantos = p.t === 'paradero' ? (k(0) < 0.5 ? 1 : 0) : 2;
    const ini = Math.floor(k(1) * MENU.length), W = this.veredas, U = this.props.urban;
    for (let i = 0; i < MENU.length && cuantos > 0; i++) {
      const tipo = MENU[(ini + i) % MENU.length], [w, d] = B.PUESTOS[tipo];
      if (tipo === 'kiosco' && this._hayQuiosco(p.x, p.z)) continue;
      let hecho = false;
      for (let r = 3; r <= (p.t === 'hospital' ? 45 : 18) && !hecho; r += 1.5) for (let j = 0; j < 14 && !hecho; j++) {
        if (j % 7 === 0) yield;
        const g = (j / 14 + k(2 + i)) * 6.2832, x = p.x + Math.cos(g) * r, z = p.z + Math.sin(g) * r;
        const st = E.calle(x, z); if (!st || st.d < st.hw) continue;
        if (!(U && U.dentro(x, z)) && !(W && W.en(x, z))) continue;
        // el puesto queda junto a la solera, de espaldas a la calle
        const nx = st.nx, nz = st.nz, dc = st.hw + 0.45 + d / 2, cx = x - st.px + nx * dc, cz = z - st.pz + nz * dc, S = B.marco(cx, cz, nx, nz), gy = E.suelo(cx, cz);
        if (ya.some((q) => Math.hypot(q[0] - cx, q[1] - cz) < 9)) continue;
        let mal = false;
        for (const a of [-w / 2 - 0.2, -w / 4, 0, w / 4, w / 2 + 0.2]) {
          for (const o of [-d / 2, 0, d / 2, d / 2 + 0.6, d / 2 + B.PASILLO]) { const [px, pz] = S.xz(a, o); if (E.pisa(px, pz, 0.1) || E.enCasa(px, pz, 0.1) || (o <= d / 2 && (E.excluido(px, pz) || Math.abs(E.suelo(px, pz) - gy) > 0.35))) { mal = true; break; } }
          const [bx, bz] = S.xz(a, -d / 2), [fx, fz] = S.xz(a, d / 2 + B.PASILLO); if (mal || E.cruzaCierro(bx, bz, fx, fz) || E.estorba(...S.xz(a, 0), 0.35)) { mal = true; break; }
        }
        if (mal) continue;
        B.puesto(M, E, S, tipo, k(3 + i)); ya.push([cx, cz]); hecho = true; cuantos--;
      }
    }
  }
  _hayQuiosco(x, z) {
    const O = this.objetos; if (!O) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = O.celdas.get((Math.floor(x / 128) + i) * 65536 + Math.floor(z / 128) + j); if (l) for (let q = 0; q < l.length; q += 5) if (l[q + 2] === 8 && Math.hypot(l[q] - x, l[q + 1] - z) < 45) return true; }
    return false;
  }

  // ---------- una pasada: arma lo que falta y lo junta en la malla ----------
  *_pasada(x, z) {
    if (!this.postes || this.postesDe !== this.sello) { yield* this._juntaPostes(); this.postesDe = this.sello; yield; }
    const E = this._entorno(), todos = this._locales(x, z), domingo = this.dia === 0, sello = this.sello + (domingo ? 'd' : '');
    todos.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    yield;
    const piezas = [];
    for (const e of todos) {
      const k = `${e.x.toFixed(1)},${e.z.toFixed(1)},${e.w.toFixed(1)},${(e.tope ?? e.y ?? 0).toFixed(1)}`;
      let G = this.cache.get(k);
      // se rehace a los 30 s: canchas, estacionamientos y edificios públicos llegan después y pueden pedir ese suelo
      if (!G || G.sello !== sello || performance.now() > G.vence) { G = this._arma(E, e, todos, domingo); G.sello = sello; G.vence = performance.now() + 30000; this.cache.set(k, G); yield; }
      piezas.push(G);
    }
    const ya = [];
    for (const p of this._puntos(x, z)) {
      const k = 'p' + p.x.toFixed(1) + ',' + p.z.toFixed(1);
      let G = this.cache.get(k);
      if (!G || G.sello !== sello || performance.now() > G.vence) {
        const M = new B.Malla(p.x, p.z), antes = ya.length; yield* this._puestos(M, E, p, ya);
        G = { v: Float32Array.from(M.v), x0: M.x0, z0: M.z0, cosas: M.cosas.length, choques: M.choques, M: this.guarda ? M : null, sitios: ya.slice(antes), sello, vence: performance.now() + 30000, p };
        this.cache.set(k, G); yield;
      } else ya.push(...G.sitios);
      piezas.push(G);
    }
    let n = 0; const A = this.atras, puestas = [];
    for (const G of piezas) {
      const nv = G.v.length / F; if (!nv) continue; if (n + nv > this.max) break;
      A.set(G.v, n * F);
      const ox = G.x0 - x, oz = G.z0 - z;
      for (let i = n * F, fin = (n + nv) * F; i < fin; i += F) { A[i] += ox; A[i + 2] += oz; }
      n += nv; puestas.push(G);
      if (puestas.length % 12 === 0) yield;
    }
    return { n, x, z, puestas, locales: todos.length };
  }

  update(camera) {
    const P = this.props; if (!P.real || !P.zoneCells) return;
    if (!this.atlas) { // recién al jugar: nada nuevo antes del botón
      this.atlas = new THREE.CanvasTexture(lienzo()); this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.flipY = false; this.atlas.anisotropy = 8; this.uniforms.uAtlas.value = this.atlas;
    }
    const h = this.env.hour, u = this.uniforms;
    if (this.hora !== null && h < this.hora - 12) this.dia = (this.dia + 1) % 7; // pasó la medianoche, como en las ferias
    this.hora = h; u.uHora.value = h; u.uNoche.value = THREE.MathUtils.smoothstep(-u.uSunDir.value.y, -0.1, 0.05);
    const x = camera.position.x, z = camera.position.z, t0 = performance.now();
    if (!this.obra) {
      const lejos = Math.hypot(x - this.cx, z - this.cz);
      if (lejos < PASO && t0 - this.cuando < 1500) return;
      // lo armado vale mientras no lleguen casas, veredas, postes ni objetos nuevos
      const W = this.veredas; let listas = 0; if (W) for (const q of W.zonas.values()) if (q.lista) listas++;
      let postes = 0; for (const c of this.roadside?.cells.values() || []) if (c.postes) postes += c.poles || 0;
      const sello = [P.zoneVersion || 0, listas, postes, this.objetos?.zonas.size || 0].join('/');
      const juego = [sello, this.comercios?.nv, this.signs.mesh.position.x, this.signs.mesh.position.z, this.comercios?.sig, this.letreros?.zones.size, this.dia].join('/');
      if (lejos < PASO && juego === this.juego && t0 - this.cuando < 6000) return;
      this.juego = juego;
      if (sello !== this.sello || !this.propias) { this.sello = sello; this.propias = new Map(); }
      if (this.propias.size > 3000) this.propias.clear();
      if (this.cache.size > 900) this.cache.clear();
      this.cx = x; this.cz = z;
      this.obra = this._pasada(x, z);
      return;
    }
    const fin = t0 + turno.pide('barrio', PLAZO);
    let r;
    do r = this.obra.next(); while (!r.done && performance.now() < fin);
    if (r.done) this._sube(r.value);
    const dt = performance.now() - t0; this.stats.peor = Math.max(this.stats.peor, dt); if (this.stats.cuadros.length < 4000) this.stats.cuadros.push(dt);
  }
  _sube(O) {
    this.malla.position.set(O.x, 0, O.z); this.malla.updateMatrixWorld();
    const d = this.datos; d.array.set(this.atras.subarray(0, O.n * F)); d.clearUpdateRanges(); d.addUpdateRange(0, O.n * F); d.needsUpdate = true;
    this.malla.geometry.setDrawRange(0, O.n); this.malla.visible = O.n > 0;
    this.puestas = O.puestas; this.stats.tris = O.n / 3; this.stats.locales = O.locales;
    this.cuando = performance.now(); this.obra = null;
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese lo que está a esa hora en la vereda.
  choca(x, z, y, r = 0.33) {
    const p = [x, z], h = this.env.hour;
    for (const G of this.puestas) {
      const c = G.choques; if (!c.length || Math.abs(x - G.x0) > 60 || Math.abs(z - G.z0) > 60) continue;
      for (let i = 0; i < c.length; i += 6) {
        const h0 = c[i + 4], h1 = c[i + 5]; if (!(h0 <= h1 ? h >= h0 && h < h1 : h >= h0 || h < h1)) continue;
        if (y > c[i + 1] + 1.2 || y < c[i + 1] - 1.5) continue;
        const dx = p[0] - c[i], dz = p[1] - c[i + 2], d = Math.hypot(dx, dz), lim = r + c[i + 3];
        if (d < lim && d > 1e-4) { p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d); }
      }
    }
    return p;
  }
}
