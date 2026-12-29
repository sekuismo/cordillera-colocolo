// Las ferias libres, en su calle, el día y a la hora que corresponde (data/ferias/, tools/ferias/arma.mjs).
// Lugar, días, horario y cantidad de puestos: Catastro de Ferias Libres 2025 (Sercotec). Calles: OpenStreetMap, ODbL.
// Los rubros, colores, formas y precios son supuestos; no hay marcas. ?ferias=0 las apaga y ?dia=0..6 (0 = domingo) elige el día.
//
// Dos llamadas de dibujo: los puestos, camionetas y basura (una malla) y los carteles, lienzos y la sombra bajo los toldos (otra).
// Se arman por bloques de 4 ranuras por lado, de a un puesto por vez: cerca con detalle y de lejos solo techo y cajón.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { Trozos } from './canchas.js';
import { turno } from './turno.js';
import { leer, ranura, sorteo, punto, PASO, FRENTE, FONDO, ATRAS, IZQ, DER, P_IZQ, C_IZQ, CRUCE } from './ferias_datos.js';
import * as M from './ferias_formas.js';

const BLOQUE = 4, PLAZO = 2, MOVER = 4, LEJOS_ORIGEN = 1500, CELDA = 32; // ranuras, ms por cuadro, m caminados para revisar y para cambiar el origen
// [alta, liviana]: m con detalle, m hasta donde se ven, tope de triángulos de cerca y en total, triángulos estimados por puesto cercano
const CERCA = [45, 34], LEJOS = [260, 130], T_CERCA = [58000, 17000], T_TODO = [74000, 26000], ESTIMA = [1300, 850];
const PIDE = 700; // m: a cuánto se pide el archivo de una zona
const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 color; // color (raíz) y cuánto sol llega
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vSol;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color.rgb * color.rgb; vSol = color.a; vN = normal;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vSol;
void main() {
  HONDURA
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel) * vSol;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  // la lona deja pasar algo de sol: el revés del toldo no queda negro
  vec3 c = vCol * (uSunColor * (max(dot(N, uSunDir), 0.0) * shade + max(-dot(N, uSunDir), 0.0) * 0.22 * shade) + amb * (0.95 + 0.25 * N.y) * (0.72 + 0.28 * vSol));
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const T_VERT = /* glsl */ `
${COMMON_VERT}
attribute vec2 aUv;
varying vec3 vRel; varying vec2 vUv;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vUv = aUv;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const T_FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform sampler2D uLetras;
varying vec3 vRel; varying vec2 vUv;
void main() {
  HONDURA
  vec4 t = texture2D(uLetras, vUv);
  if (t.a < 0.02) discard;
  vec3 c = t.rgb * t.rgb * (uSunColor * 0.45 * max(uSunDir.y, 0.0) + uAmbient * 1.05);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, t.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- el lienzo con las letras: 32 carteles de precio (uno es la sombra) y 4 lienzos con el nombre ----------
const AW = 1024, AH = 512, CW = 128, CH = 80, SOMBRA = 31, FLUOR = ['#f4ee2a', '#ff9a1e', '#8ef02c', '#ff5c9a'];
function cartel(g, i, nombre, precio) {
  const x = (i % 8) * CW, y = Math.floor(i / 8) * CH;
  g.fillStyle = FLUOR[i % 4]; g.fillRect(x + 1, y + 1, CW - 2, CH - 2);
  g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const letra = 'px "Comic Sans MS", "Chalkboard SE", "Segoe Print", cursive';
  const escribe = (t, cy, alto) => { let a = alto; g.font = 'bold ' + a + letra; const w = g.measureText(t).width; if (w > CW - 10) g.font = 'bold ' + Math.floor(a * (CW - 10) / w) + letra; g.fillText(t, x + CW / 2, cy); };
  escribe(nombre.replace('SANDIA', 'SANDÍA').replace('MELON', 'MELÓN').replace('PIMENTON', 'PIMENTÓN').replace('PLATANO', 'PLÁTANO'), y + 22, 24);
  escribe(precio, y + 55, 34);
}
function* atlas() {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d');
  for (let i = 0; i < M.NOMBRES.length; i++) { const n = M.NOMBRES[i]; if (M.PRECIO(n)) { cartel(g, i, n, M.PRECIO(n)); yield; } }
  const x = (SOMBRA % 8) * CW, y = Math.floor(SOMBRA / 8) * CH; // sombra: borde suave
  for (let k = 0; k < 10; k++) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x + 4 + k * 3, y + 4 + k * 2, CW - 8 - k * 6, CH - 8 - k * 4); }
  return { cv, g };
}

export class Ferias {
  constructor({ hf, manifest, env, shadowTex, liviano, dia, infra }) {
    const q = liviano ? 1 : 0; this.hf = hf; this.env = env; this.infra = infra; this.fino = liviano ? 0 : 1;
    this.rCerca = CERCA[q]; this.rLejos = LEJOS[q]; this.tCerca = T_CERCA[q]; this.tTodo = T_TODO[q]; this.estima = ESTIMA[q];
    const uniforms = { ...env.uniforms, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uLetras: { value: null } };
    this.uniforms = uniforms;
    const solido = new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const texto = new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: T_VERT, fragmentShader: T_FRAG, side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.malla = new Trozos(Math.round(this.tTodo * 3.6), [['position', 3, Float32Array], ['normal', 3, Int8Array, true], ['color', 4, Uint8Array, true]], solido);
    this.letras = new Trozos(liviano ? 3600 : 8400, [['position', 3, Float32Array], ['aUv', 2, Float32Array]], texto);
    this.letras.malla.renderOrder = 3;
    this.group = new THREE.Group(); this.group.name = 'ferias'; this.group.add(this.malla.malla, this.letras.malla);
    this.dia = dia === null || dia === undefined || dia === '' || !(+dia >= 0 && +dia <= 6) ? new Date().getDay() : Math.floor(+dia);
    this.lista = []; this.zonas = new Map(); this.activas = []; this.cola = []; this.obra = null; this.hechos = new Set();
    this.version = 0; this.cx = this.cz = this.ox = this.oz = 1e9; this.hora = null; this.clave = ''; this.cambio = false; this.celdas = new Map();
    this.stats = { ferias: 0, bloques: 0, tris: 0, peor: 0, cuadros: [] };
    this.alCambiar = null; // cuando cambia qué ferias hay hoy
    // Borradores donde se arma un bloque antes de copiarlo a las mallas: no se pide memoria nueva al armar.
    this.P = new Float32Array(120000); this.Nn = new Int8Array(120000); this.Co = new Uint8Array(160000); this.TP = new Float32Array(3000); this.TU = new Float32Array(2000); this.n = this.nt = 0;
    this.listo = fetch(new URL('../data/ferias/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => {
      this.lista = l.map(([id, x, z, R, d, h0, h1, nombre, zona]) => ({ id, x, z, R, d, h0: h0 / 4, h1: h1 / 4, nombre, zona, f: null, bloques: null }));
      this.cambio = true;
    });
  }

  // ---------- qué feria hay ----------
  rotulo(q) { return /^(feria|persa)\b/i.test(q.nombre) ? q.nombre : 'Feria ' + q.nombre; }
  hoy(q) { return !!(q.d & (1 << this.dia)); }
  _activa(q, h) { return this.hoy(q) && h >= q.h0 - 1.5 && h < q.h1 + 2; }   // puesta, armándose, levantando o con la basura
  _cerrada(q, h) { return this.hoy(q) && h >= q.h0 - 1.5 && h < q.h1 + 1; }  // sin tránsito
  get semana() { return SEMANA[this.dia]; }

  // En qué está un puesto: 0 cajones en el suelo, 1 los fierros, 2 con toldo y mesón, 3 puesto; 4 ya se fue.
  _etapa(q, k, lado, h) {
    if (h >= q.h0 && h < q.h1) return 3;
    const r = sorteo(q.id, k, lado, 5);
    if (h < q.h0) return Math.max(0, Math.min(3, Math.floor(((h - (q.h0 - 1.5)) / 1.5) * 4.6 - r * 1.5)));
    if (h >= q.h1 + 1) return 4;
    const e = 3 - Math.max(0, Math.floor((h - q.h1) * 4.6 - r * 1.5));
    return e <= 0 ? 4 : e;
  }

  // ---------- datos ----------
  _pide(zona) {
    if (this.zonas.has(zona)) return;
    this.zonas.set(zona, fetch(new URL(`../data/ferias/${zona}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => {
        const porId = new Map(this.lista.map((q) => [q.id, q]));
        for (const f of leer(b)) { const q = porId.get(f.id); if (q) this._carga(q, f); }
        this.cambio = true;
      }).catch((e) => { console.warn('[ferias]', zona, e); this.zonas.delete(zona); }));
  }
  _carga(q, f) {
    q.f = f; q.cuadros = new Map(); q.bloques = [];
    let k0 = -1, k1 = -1;
    for (let k = 0; k < f.ranuras.length; k++) if (f.ranuras[k] & 3) { if (k0 < 0) k0 = k; k1 = k; }
    q.k0 = Math.max(0, k0); q.k1 = k1;
    for (let k = 0; k < f.ranuras.length; k += BLOQUE) for (const lado of [IZQ, DER]) {
      let hay = false; for (let i = k; i < k + BLOQUE && i < f.ranuras.length; i++) if (f.ranuras[i] & (P_IZQ << lado) || !(f.ranuras[i] & CRUCE)) hay = true;
      if (!hay) continue;
      const c = ranura(f, k + 1.5, lado);
      q.bloques.push({ q, k, lado, x: c.x, z: c.z, d: 0, lod: -1, quiere: -1, firma: '', pide: '', o: -1, n: 0, ot: -1, nt: 0, enCola: false });
    }
  }
  // El cuadro de una ranura (se calcula una vez).
  _cuadro(q, k, lado) {
    const key = k * 2 + lado; let c = q.cuadros.get(key);
    if (!c) {
      c = ranura(q.f, k, lado);
      c.tapado = !!(this.infra && this.infra.corta(c.x, c.z, 1.4, 3)); // bajo un paso sobre nivel no cabe el toldo
      q.cuadros.set(key, c);
    }
    return c;
  }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.lista.length) return;
    const t0 = performance.now(), x = camera.position.x, z = camera.position.z, h = this.env.hour;
    if (this.hora !== null && h < this.hora - 12) { this.dia = (this.dia + 1) % 7; this.cambio = true; if (this.alCambiar) this.alCambiar(); } // pasó la medianoche
    this.hora = h;
    const paso = Math.floor(h * 12); // de a cinco minutos de juego: cambia la etapa de los puestos
    if (paso !== this.paso) { this.paso = paso; this.cambio = true; }
    if (this.env.season !== this.estacion) { this.estacion = this.env.season; this.cambio = true; }
    if (this.falto && !this.obra && !this.cola.length && (this.reintento = (this.reintento || 0) + 1) > 30) { this.falto = false; this.reintento = 0; this.cambio = true; }
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER) this._revisa(x, z, h);
    else if (this.obra || this.cola.length) this._avanza(t0 + turno.pide('ferias', PLAZO, this.cola.length && this.cola[this.cola.length - 1].d < 80 ? 2 : 1));
    else return;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
    if (this.stats.cuadros.length < 4000) this.stats.cuadros.push(t);
  }

  _revisa(x, z, h) {
    this.cx = x; this.cz = z; this.cambio = false;
    const activas = [];
    let clave = '';
    for (const q of this.lista) {
      if (Math.abs(q.x - x) - q.R > PIDE || Math.abs(q.z - z) - q.R > PIDE || !this._activa(q, h)) continue;
      if (!q.f) { this._pide(q.zona); continue; }
      activas.push(q);
      if (this._cerrada(q, h)) clave += q.id + ',';
    }
    this.activas = activas; this.stats.ferias = activas.length;
    if (clave !== this.clave) { this.clave = clave; this._calzadas(h); this.version++; }
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se arma otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const b of this.hechos) { b.o = b.ot = -1; b.n = b.nt = 0; b.firma = ''; b.lod = -1; }
      this.hechos.clear(); this.obra = null; this.malla.vacia(); this.letras.vacia();
      for (const m of [this.malla.malla, this.letras.malla]) { m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix); }
    }
    // Qué bloques se ven y con cuánto detalle: de cerca a lejos, hasta el tope de triángulos.
    const V = [];
    for (const q of activas) for (const b of q.bloques) { b.d = Math.hypot(b.x - x, b.z - z); if (b.d < this.rLejos + 20) V.push(b); else b.quiere = -1; }
    V.sort((a, b) => a.d - b.d);
    let cerca = 0;
    for (const b of V) {
      let lod = b.d < this.rLejos + (b.lod >= 0 ? 12 : 0) ? 1 : -1;
      if (lod >= 0 && b.d < this.rCerca + (b.lod === 0 ? 8 : 0)) {
        let n = 0; for (let k = b.k; k < b.k + BLOQUE && k < b.q.f.ranuras.length; k++) if (b.q.f.ranuras[k] & (P_IZQ << b.lado)) n++;
        if (cerca + n * this.estima <= this.tCerca) { lod = 0; cerca += n * this.estima; }
      }
      b.quiere = lod;
    }
    // lo que sobra se suelta; lo que falta o cambió va a la cola
    for (const b of this.hechos) if (b.quiere < 0 || !this.activas.includes(b.q) || b.d > this.rLejos + 20) this._suelta(b);
    const cola = [];
    for (const b of V) {
      if (b.quiere < 0) continue;
      let firma = b.quiere + ':' + (this.estacion === 0 ? 'v' : 'i');
      for (let k = b.k; k < b.k + BLOQUE && k < b.q.f.ranuras.length; k++) firma += this._etapa(b.q, k, b.lado, h);
      b.pide = firma;
      if (firma !== b.firma) cola.push(b);
    }
    this.stats.bloques = this.hechos.size; this.stats.tris = this.malla.tope / 3;
    // Se saca del final: primero los que bajan de detalle (desocupan la malla) y después lo demás, de cerca a lejos.
    const baja = (b) => b.lod === 0 && b.quiere === 1;
    this.cola = cola.filter((b) => !baja(b)).reverse().concat(cola.filter(baja).reverse());
  }
  _suelta(b) {
    if (b.n) this.malla.suelta(b.o, b.n);
    if (b.nt) this.letras.suelta(b.ot, b.nt);
    b.o = b.ot = -1; b.n = b.nt = 0; b.firma = ''; b.lod = -1; this.hechos.delete(b);
  }

  _avanza(fin) {
    do {
      if (!this.obra) {
        if (!this.cola.length) break;
        const b = this.cola.pop(); this.obra = this._arma(b);
      }
      if (this.obra.next().done) this.obra = null;
    } while (performance.now() < fin);
    this.stats.bloques = this.hechos.size; this.stats.tris = this.malla.tope / 3;
  }

  // ---------- armar ----------
  // Un molde puesto en el cuadro c del puesto (con x corrido), con los colores del toldo y el suelo en pendiente.
  _pon(m, c, dx = 0, col1 = null, col2 = null) {
    const P = this.P, N = this.Nn, C = this.Co; let n = this.n;
    if (n + m.length / 10 > P.length / 3) return;
    const { ux, uz, nx, nz } = c, x0 = c.x - this.ox, z0 = c.z - this.oz;
    for (let i = 0; i < m.length; i += 10, n++) {
      const a = m[i] + dx, y = m[i + 1], b = m[i + 2], o = n * 3, q = n * 4;
      P[o] = x0 + ux * a + nx * b; P[o + 1] = c.y + c.su * a + c.sn * b + y; P[o + 2] = z0 + uz * a + nz * b;
      N[o] = (ux * m[i + 3] + nx * m[i + 5]) * 127; N[o + 1] = m[i + 4] * 127; N[o + 2] = (uz * m[i + 3] + nz * m[i + 5]) * 127;
      let r = m[i + 6], g = m[i + 7], v = m[i + 8];
      if (r < 0) { const t = r < -1.5 ? col2 : col1; r = t[0]; g = t[1]; v = t[2]; }
      C[q] = Math.sqrt(r) * 255; C[q + 1] = Math.sqrt(g) * 255; C[q + 2] = Math.sqrt(v) * 255; C[q + 3] = m[i + 9] * 255;
    }
    this.n = n;
  }
  // Un cuadrado con letras: cuatro puntos en (a, y, b) del puesto y la celda del lienzo.
  _placa(c, p, u0, v0, u1, v1) {
    const P = this.TP, U = this.TU; let n = this.nt;
    if (n + 6 > P.length / 3) return;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [a, y, b] = p[i];
      P[n * 3] = c.x - this.ox + c.ux * a + c.nx * b; P[n * 3 + 1] = c.y + c.su * a + c.sn * b + y; P[n * 3 + 2] = c.z - this.oz + c.uz * a + c.nz * b;
      U[n * 2] = i === 1 || i === 2 ? u1 : u0; U[n * 2 + 1] = 1 - (i >= 2 ? v0 : v1); n++;
    }
    this.nt = n;
  }
  _suelo(c) {
    if (c.y !== undefined) return;
    const hf = this.hf; c.y = hf.height(c.x, c.z, true);
    c.su = Math.max(-0.2, Math.min(0.2, (hf.height(c.x + c.ux * 1.4, c.z + c.uz * 1.4, true) - hf.height(c.x - c.ux * 1.4, c.z - c.uz * 1.4, true)) / 2.8));
    c.sn = Math.max(-0.2, Math.min(0.2, (hf.height(c.x + c.nx, c.z + c.nz, true) - hf.height(c.x - c.nx, c.z - c.nz, true)) / 2));
  }

  // Qué vende un puesto: tres productos y si lleva mesón. Los cachureos y la ropa van en la cola de la feria.
  _rubro(q, k, lado) {
    const r = sorteo(q.id, k, lado, 1), s = sorteo(q.id, k, lado, 2), largo = q.k1 - q.k0;
    const cola = largo > 20 && (q.id & 1 ? k - q.k0 : q.k1 - k) < Math.max(3, largo * 0.07);
    if (cola) return r < 0.55 ? { p: ['CACHUREOS', 'CACHUREOS', 'CACHUREOS'], suelo: true } : r < 0.85 ? { p: ['ROPA', 'ROPA', 'ROPA'], meson: true } : { p: ['PLANTAS', 'PLANTAS', 'PLANTAS'], meson: true };
    const tres = (L) => { const i = Math.floor(s * L.length); return [L[i], L[(i + 1 + Math.floor(sorteo(q.id, k, lado, 3) * 3)) % L.length], L[(i + 5) % L.length]]; };
    if (r < 0.42) return s < 0.14 ? { p: ['PAPA', 'CEBOLLA', 'PAPA'] } : { p: tres(M.VERDURAS.filter((n) => n !== 'PAPA' && n !== 'CEBOLLA')), meson: true, pesa: true };
    if (r < 0.69) {
      if (this.estacion === 0 && s < 0.3) return { p: s < 0.2 ? ['SANDIA', 'MELON', 'SANDIA'] : ['MELON', 'SANDIA', 'MELON'], pesa: true };
      return { p: tres(M.FRUTAS.filter((n) => n !== 'SANDIA' && n !== 'MELON')), meson: true, pesa: true };
    }
    if (r < 0.74) return { p: ['HUEVOS', 'HUEVOS', 'HUEVOS'], meson: true };
    if (r < 0.775) return { p: ['PESCADO', null, 'PESCADO'], pesa: true };
    if (r < 0.83) return { p: ['FRUTOS SECOS', 'ALIÑOS', 'FRUTOS SECOS'], meson: true, pesa: true };
    if (r < 0.86) return { p: ['ACEITUNAS', 'ACEITUNAS', 'QUESO'], meson: true };
    if (r < 0.89) return { p: ['QUESO', 'HUEVOS', 'QUESO'], meson: true };
    if (r < 0.925) return { p: ['ROPA', 'ROPA', 'ROPA'], meson: true };
    if (r < 0.97) return { p: ['DETERGENTE', 'ABARROTES', 'DETERGENTE'], meson: true };
    return { p: ['PLANTAS', 'PLANTAS', 'PLANTAS'], meson: true };
  }

  _puesto(q, k, lado, lod, h) {
    const bits = q.f.ranuras[k], esq = bits & CRUCE, etapa = this._etapa(q, k, lado, h), id = q.id;
    const c = this._cuadro(q, k, lado);
    const pasillo = Math.round(Math.max(0.8, q.f.off - 1) * 10) / 10, v = Math.floor(sorteo(id, k, lado, 4) * 8);
    if (!(bits & (P_IZQ << lado)) || c.tapado) { // sin puesto: solo lo que se bota
      if (lod === 0 && !esq && (etapa >= 3)) { this._suelo(c); this._pon(M.HOJAS(v, 5, false, pasillo), c); }
      return;
    }
    this._suelo(c);
    const R = this._rubro(q, k, lado), color = M.TOLDOS[Math.floor(sorteo(id, k, lado, 6) * M.TOLDOS.length)], t = sorteo(id, k, lado, 7);
    const col2 = t < 0.62 ? M.BLANCO_SUCIO : color, forma = sorteo(id, k, lado, 8) < 0.45 ? 1 : 0;
    const camion = bits & (C_IZQ << lado) && h < q.h1 + 1 ? this._cuadroCamion(c) : null;
    if (etapa === 4) { // ya levantaron: hojas, cajones rotos y agua
      if (lod === 0) this._pon(M.HOJAS(v, 22, true, pasillo), c);
      return;
    }
    if (lod === 1) {
      if (etapa >= 2 && R.p[0] !== 'CACHUREOS') {
        this._pon(M.LEJOS(forma, R.p[0]), c, 0, color, col2);
        this._sombra(c);
      }
      if (camion) this._pon(M.CAMIONETA_LEJOS(v), camion);
      return;
    }
    if (camion) this._pon(M.CAMIONETA(Math.floor(sorteo(id, k, lado, 10) * 8)), camion);
    this._pon(M.HOJAS(v, etapa === 3 && h < q.h1 ? 8 : 18, false, pasillo), c);
    if (etapa === 0) { this._pon(M.BULTOS(v), c); return; }
    const toldo = R.p[0] !== 'CACHUREOS';
    if (toldo) this._pon(M.FIERROS(forma), c);
    if (etapa === 1) { this._pon(M.BULTOS(v), c); return; }
    if (toldo) { this._pon(M.TOLDO(forma), c, 0, color, col2); this._sombra(c); }
    if (R.meson) this._pon(M.MESON(), c);
    if (etapa === 2) { this._pon(M.BULTOS(v), c); if (v & 1) this._pon(M.PERSONA(v), c); return; }
    for (let i = 0; i < 3; i++) {
      const nombre = R.p[i]; if (!nombre) continue;
      const dx = (i - 1) * 0.94;
      this._pon(M.PRODUCTO(nombre, Math.floor(sorteo(id, k, lado, 11 + i) * 3), this.fino), c, dx);
      if (M.PRECIO(nombre) && sorteo(id, k, lado, 14 + i) < 0.7) { // cartel de cartón, parado adelante
        const j = M.NOMBRES.indexOf(nombre), x = (j % 8) * CW, y = Math.floor(j / 8) * CH, a = dx + (sorteo(id, k, lado, 17 + i) - 0.5) * 0.3;
        const y0 = nombre === 'PESCADO' ? 1.12 : nombre === 'SANDIA' || nombre === 'MELON' ? 0.55 : 0.93, z = nombre === 'SANDIA' || nombre === 'MELON' ? -1.08 : -1.02;
        // a la derecha de quien mira desde el pasillo
        const s = lado === IZQ ? 1 : -1;
        this._placa(c, [[a - s * 0.21, y0, z], [a + s * 0.21, y0, z], [a + s * 0.21, y0 + 0.26, z + 0.02], [a - s * 0.21, y0 + 0.26, z + 0.02]], x / AW, y / AH, (x + CW) / AW, (y + CH) / AH);
      }
    }
    if (v !== 7 && v !== 2) this._pon(M.PERSONA(v), c);
    if (R.pesa && t < 0.7) this._pon(M.BALANZA(), c);
    if (sorteo(id, k, lado, 21) < 0.55) this._pon(M.CAJONES(v, 2 + (v % 3)), c);
    if (sorteo(id, k, lado, 22) < 0.1) this._pon(M.CARRO(v), c);
  }
  _cuadroCamion(c) {
    if (!c.cam) {
      c.cam = { x: c.x + c.nx * ATRAS, z: c.z + c.nz * ATRAS, ux: c.ux, uz: c.uz, nx: c.nx, nz: c.nz };
      this._suelo(c.cam);
    }
    return c.cam;
  }
  _sombra(c) {
    const x = (SOMBRA % 8) * CW, y = Math.floor(SOMBRA / 8) * CH;
    this._placa(c, [[-1.55, 0.05, -1.42], [1.55, 0.05, -1.42], [1.55, 0.05, 1.2], [-1.55, 0.05, 1.2]], x / AW, y / AH, (x + CW) / AW, (y + CH) / AH);
  }
  // El lienzo con el nombre, colgado sobre el pasillo en cada punta.
  _lienzo(q, k, lod, h) {
    const borde = k === q.k0 ? 0 : 1, f = q.f, m = (k + borde) * PASO;
    const a = punto(f, m - 1), b = punto(f, m + 1), o = punto(f, m), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, c = { x: o[0], z: o[1], ux: -uz, uz: ux, nx: ux, nz: uz }; // a cruza la calle
    this._suelo(c);
    const w = Math.max(1.05, f.off - 1.0);
    for (const s of [-w, w]) this._pon(M.POSTE(), c, s);
    const i = this._ranuraLienzo(q), x = (i % 2) * 512, y = 320 + Math.floor(i / 2) * 96;
    const s = borde ? 1 : -1; // que se lea llegando de afuera
    this._placa(c, [[s * w, 2.5, s * 0.02], [-s * w, 2.5, s * 0.02], [-s * w, 2.98, s * 0.02], [s * w, 2.98, s * 0.02]], x / AW, y / AH, (x + 512) / AW, (y + 96) / AH);
    this._placa(c, [[-s * w, 2.5, -s * 0.02], [s * w, 2.5, -s * 0.02], [s * w, 2.98, -s * 0.02], [-s * w, 2.98, -s * 0.02]], x / AW, y / AH, (x + 512) / AW, (y + 96) / AH);
  }
  _ranuraLienzo(q) {
    const L = (this.lienzos ||= [null, null, null, null]);
    let i = L.indexOf(q);
    if (i >= 0) return i;
    i = (this.turnoLienzo = ((this.turnoLienzo ?? -1) + 1) % 4); L[i] = q;
    const g = this.atlas.g, x = (i % 2) * 512, y = 320 + Math.floor(i / 2) * 96, t = this.rotulo(q).toUpperCase();
    g.fillStyle = '#e8e4d8'; g.fillRect(x, y, 512, 96); g.fillStyle = '#1d5c34'; g.fillRect(x, y, 512, 10); g.fillRect(x, y + 86, 512, 10);
    g.fillStyle = '#1b1b1d'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 52px sans-serif'; const w = g.measureText(t).width; if (w > 490) g.font = `bold ${Math.floor((52 * 490) / w)}px sans-serif`;
    g.fillText(t, x + 256, y + 50);
    this.uniforms.uLetras.value.needsUpdate = true;
    return i;
  }

  *_arma(b) {
    if (!this.atlas) {
      const a = yield* atlas(); this.atlas = a; const t = new THREE.CanvasTexture(a.cv); t.anisotropy = 4; this.uniforms.uLetras.value = t;
      yield;
    }
    const q = b.q, f = q.f, lod = b.quiere, h = this.env.hour, firma = b.pide, origen = this.ox;
    if (lod < 0 || !q.f) return;
    // Los borradores son de este bloque: nadie más arma hasta que termine.
    this.n = 0; this.nt = 0;
    for (let k = b.k; k < b.k + BLOQUE && k < f.ranuras.length; k++) {
      this._puesto(q, k, b.lado, lod, h);
      if (b.lado === IZQ && (k === q.k0 || k === q.k1) && this._etapa(q, k, IZQ, h) === 3) this._lienzo(q, k, lod, h);
      yield;
      if (origen !== this.ox) return;
    }
    const viejo = [b.o, b.n, b.ot, b.nt];
    let o = -1, ot = -1;
    if (this.n) { o = this.malla.pide(this.n); if (o < 0 && viejo[1]) { this.malla.suelta(viejo[0], viejo[1]); viejo[1] = 0; o = this.malla.pide(this.n); } }
    if (this.nt) ot = this.letras.pide(this.nt);
    const falto = (this.n && o < 0) || (this.nt && ot < 0);
    b.o = o; b.n = o < 0 ? 0 : this.n; b.ot = ot; b.nt = ot < 0 ? 0 : this.nt; b.lod = lod; b.firma = falto ? '' : firma; this.hechos.add(b);
    if (falto) this.falto = true; // se reintenta cuando se haya soltado lo demás
    if (b.n) {
      const [P, N, C] = this.malla.at.map((a) => a.array);
      P.set(this.P.subarray(0, b.n * 3), o * 3); N.set(this.Nn.subarray(0, b.n * 3), o * 3); C.set(this.Co.subarray(0, b.n * 4), o * 4);
      this.malla.sube(o, b.n); this.malla._tope();
    }
    if (b.nt) {
      const [P, U] = this.letras.at.map((a) => a.array);
      P.set(this.TP.subarray(0, b.nt * 3), ot * 3); U.set(this.TU.subarray(0, b.nt * 2), ot * 2);
      this.letras.sube(ot, b.nt); this.letras._tope();
    }
    if (viejo[1]) this.malla.suelta(viejo[0], viejo[1]);
    if (viejo[3]) this.letras.suelta(viejo[2], viejo[3]);
  }

  // ---------- la calle cortada ----------
  // Los tramos sin tránsito, en una rejilla: celda → [q, x0, z0, ux, uz, largo, metro, ...]
  _calzadas(h) {
    this.celdas = new Map();
    for (const q of this.activas) {
      if (!this._cerrada(q, h)) continue;
      const { p, s } = q.f;
      for (let i = 0; i + 1 < s.length; i++) {
        const x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[i * 2 + 2], z1 = p[i * 2 + 3], L = s[i + 1] - s[i]; if (L < 0.01) continue;
        const t = { q, x0, z0, ux: (x1 - x0) / L, uz: (z1 - z0) / L, L, m: s[i] };
        for (let a = Math.floor((Math.min(x0, x1) - 7) / CELDA); a <= Math.floor((Math.max(x0, x1) + 7) / CELDA); a++) for (let b = Math.floor((Math.min(z0, z1) - 7) / CELDA); b <= Math.floor((Math.max(z0, z1) + 7) / CELDA); b++) {
          const k = a * 65536 + b; let l = this.celdas.get(k); if (!l) this.celdas.set(k, (l = [])); l.push(t);
        }
      }
    }
  }
  // ¿Un auto en (x, z) mirando hacia (fx, fz) está en una calle con feria? En las esquinas sigue pasando el de la calle que cruza.
  tapa(x, z, fx = 0, fz = 0) {
    const l = this.celdas.get(Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA));
    if (!l) return false;
    for (let i = 0; i < l.length; i++) {
      const t = l[i], dx = x - t.x0, dz = z - t.z0, u = dx * t.ux + dz * t.uz;
      if (u < -2 || u > t.L + 2 || Math.abs(dz * t.ux - dx * t.uz) > t.q.f.off + 2.6) continue;
      const k = Math.floor((t.m + u) / PASO);
      if (k < -1 || k > t.q.f.ranuras.length) continue;
      if (t.q.f.ranuras[k] & CRUCE && Math.abs(fx * t.ux + fz * t.uz) < 0.6) continue;
      return true;
    }
    return false;
  }
  // Para la rejilla por donde camina la gente (vida.js): el pasillo se camina y los puestos y camionetas no.
  // Devuelve las celdas del pasillo dentro del cuadro, o null.
  pinta(x0, z0, n, c, borde, crudo) {
    const nb = n + 2 * borde, ox = x0 - borde * c, oz = z0 - borde * c, lado = nb * c, P = [];
    const h = this.env.hour;
    for (const q of this.activas) {
      if (!this._cerrada(q, h) || Math.abs(q.x - (ox + lado / 2)) > q.R + lado || Math.abs(q.z - (oz + lado / 2)) > q.R + lado) continue;
      const f = q.f, frente = f.off - FONDO / 2;
      for (let k = 0; k < f.ranuras.length; k++) {
        const a = punto(f, k * PASO), e = punto(f, (k + 1) * PASO);
        if (Math.max(a[0], e[0]) < ox - 8 || Math.min(a[0], e[0]) > ox + lado + 8 || Math.max(a[1], e[1]) < oz - 8 || Math.min(a[1], e[1]) > oz + lado + 8) continue;
        const L = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, ux = (e[0] - a[0]) / L, uz = (e[1] - a[1]) / L, R = f.off + ATRAS + 1.1;
        for (let j = Math.max(0, Math.floor((Math.min(a[1], e[1]) - R - oz) / c)); j <= Math.min(nb - 1, (Math.max(a[1], e[1]) + R - oz) / c); j++) for (let i = Math.max(0, Math.floor((Math.min(a[0], e[0]) - R - ox) / c)); i <= Math.min(nb - 1, (Math.max(a[0], e[0]) + R - ox) / c); i++) {
          const dx = ox + (i + 0.5) * c - a[0], dz = oz + (j + 0.5) * c - a[1], u = dx * ux + dz * uz;
          if (u < -0.3 || u > L + 0.3) continue;
          const v = dx * uz - dz * ux, d = Math.abs(v), lv = v > 0 ? IZQ : DER, bits = f.ranuras[k], o = j * nb + i;
          if (d < frente - 0.25) { crudo[o] = 2; const ci = i - borde, cj = j - borde; if (ci >= 0 && cj >= 0 && ci < n && cj < n) P.push(cj * n + ci); }
          else if (bits & (P_IZQ << lv) && d < f.off + FONDO / 2 + 0.2) crudo[o] = 0;
          else if (bits & (C_IZQ << lv) && d < f.off + ATRAS + 1.1) crudo[o] = 0;
        }
      }
    }
    return P.length ? P : null;
  }
  // ¿Hay feria a menos de `r` metros? Para que haya gente donde de otro modo no habría.
  cerca(x, z, r) {
    const h = this.env.hour;
    for (const q of this.activas) if (Math.abs(q.x - x) < q.R + r && Math.abs(q.z - z) < q.R + r && this._cerrada(q, h)) return true;
    return false;
  }
  // Cuánta gente: llena con la feria puesta, poca mientras se arma o se levanta.
  gente(x, z) {
    const h = this.env.hour; let g = 0;
    for (const q of this.activas) if (Math.abs(q.x - x) < q.R + 48 && Math.abs(q.z - z) < q.R + 48 && this._cerrada(q, h)) g = Math.max(g, h >= q.h0 && h < q.h1 ? 1 : 0.2);
    return g;
  }

  // ---------- choques ----------
  // Nadie atraviesa mesones ni camionetas; el pasillo y las esquinas quedan libres.
  choca(x, z, y, r = 0.33) {
    const p = [x, z];
    if (!this.celdas.size) return p;
    const l = this.celdas.get(Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA));
    if (!l) return p;
    const h = this.env.hour;
    for (const t of l) {
      const dx = p[0] - t.x0, dz = p[1] - t.z0, u = dx * t.ux + dz * t.uz;
      if (u < -3 || u > t.L + 3 || Math.abs(dz * t.ux - dx * t.uz) > t.q.f.off + ATRAS + 2) continue;
      const q = t.q, n = q.f.ranuras.length, k = Math.floor((t.m + u) / PASO);
      for (let i = Math.max(0, k - 1); i <= Math.min(n - 1, k + 1); i++) for (let lado = 0; lado < 2; lado++) {
        const bits = q.f.ranuras[i];
        if (!(bits & (P_IZQ << lado))) continue;
        const c = this._cuadro(q, i, lado), e = this._etapa(q, i, lado, h);
        if (c.tapado || e >= 4) continue;
        this._suelo(c);
        if (e >= 2) this._empuja(p, c, y, r, 0, FRENTE / 2 + 0.05, -0.98, 0.95, 1.15);
        if (bits & (C_IZQ << lado)) this._empuja(p, c, y, r, ATRAS, 2.35, -0.92, 0.92, 2);
      }
    }
    return p;
  }
  // Saca a p de la caja de un puesto: |a| < A a lo largo y b entre b0 y b1 hacia afuera (desde `mas`).
  _empuja(p, c, y, r, mas, A, b0, b1, alto) {
    if (y > c.y + alto || y < c.y - 1.5) return;
    const dx = p[0] - c.x, dz = p[1] - c.z, a = dx * c.ux + dz * c.uz, b = dx * c.nx + dz * c.nz - mas;
    const ia = A + r - Math.abs(a), i0 = b - (b0 - r), i1 = b1 + r - b;
    if (ia <= 0 || i0 <= 0 || i1 <= 0) return;
    const ib = Math.min(i0, i1);
    if (ib <= ia + 0.15) { const d = i0 < i1 ? -i0 : i1; p[0] += c.nx * d; p[1] += c.nz * d; }
    else { const d = a < 0 ? -ia : ia; p[0] += c.ux * d; p[1] += c.uz * d; }
  }
}
