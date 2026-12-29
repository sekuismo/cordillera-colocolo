// Estatuas, bustos, esculturas, memoriales, animitas, piletas, mástiles, bicicletas públicas, puntos limpios, teléfonos SOS y
// mobiliario de plaza donde OpenStreetMap (ODbL) los ubica (data/monumentos/, por zona; tools/monumentos/genera.mjs).
// El lugar y el nombre son dato; la forma, el color y casi todas las medidas son supuesto. Todo va en una sola malla (una
// llamada de dibujo): cada cosa ocupa un trozo fijo, se arma de a pocos milisegundos por cuadro y cambia a una versión más
// simple de lejos. ?monumentos=0 lo apaga.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { CELL as CAMINO } from './overlay.js';
import * as F from './monumentos_datos.js';
const { PASO, VIENTO, TEXTO } = F; // las formas (monumentos_formas.js) se piden recién al jugar

const CELDA = 128, BUSCA = 16, PLAZO = 1.8, MOVER = 6, LEJOS_ORIGEN = 1500; // m, ms por cuadro, m para revisar y para cambiar el origen
// hasta dónde llega cada nivel (cerca, medio, lejos) y lo alto, en m; [calidad alta, liviana]
const R = [[55, 150, 380, 1000], [28, 80, 210, 600]], VERTICES = [150000, 60000], PLACAS = 16;
const CHICAS = new Set([F.PLACA, F.PIEDRA, F.GHOST, F.ANIMITA, F.BICI_FIERRO, F.PUNTO, F.SOS, F.BEBEDERO, F.MESA, F.JARDINERA, F.FLORES, F.CANON, F.PANEL]);
const alta = (o) => o.c === F.MASTIL || ((o.c === F.OBELISCO || o.c === F.CRUZ) && o.alto >= 5);

const VERT = /* glsl */ `
${COMMON_VERT}
uniform float uTime;
attribute vec4 color;
attribute vec4 anim;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vModo, vLuz;
void main() {
  int modo = int(color.a * 255.0 + 0.5);
  vec3 p = position, n = normal;
  vModo = float(modo); vUv = anim.xy; vLuz = 0.0;
  vec3 W = vec3(${VIENTO[0].toFixed(3)}, 0.0, ${VIENTO[1].toFixed(3)}), N = vec3(-W.z, 0.0, W.x);
  if (modo == 1 || modo == 7 || modo == 8) { // paños: ondean más hacia la punta y la punta cae un poco
    float u = anim.x, f = modo == 8 ? 1.7 : 1.0, a = u * 7.0 - uTime * 6.0 * f + anim.y * 1.7 + anim.z, b = u * 13.0 - uTime * 10.0 * f + anim.z;
    float off = (sin(a) * 0.085 + sin(b) * 0.024) * anim.w * u, d = (sin(a) * 0.085 + sin(b) * 0.024 + u * (cos(a) * 0.6 + cos(b) * 0.31));
    p += N * off; p.y -= anim.w * u * u * (0.09 + 0.025 * sin(uTime * 1.3 + anim.z));
    n = normalize(N - W * d);
  } else if (modo == 2) { // gotas de los chorros: anim = velocidad y desfase
    float T = 2.0 * anim.y / 9.8 + 0.05, t = fract(uTime / T + anim.w) * T;
    p += anim.xyz * t; p.y -= 4.9 * t * t; vLuz = 0.12;
  } else if (modo == 4) {
    float k = sin(uTime * 11.0 + anim.y) * sin(uTime * 7.3 + anim.y * 2.0);
    p.x += anim.x * 0.008 * k; p.y += anim.x * 0.012 * sin(uTime * 17.0 + anim.y); vLuz = 0.85 + 0.15 * k;
  } else if (modo == 5) { // aspas de remolino: anim = posición en el aspa y eje horizontal de su plano
    float g = uTime * 5.0 + position.x, c = cos(g), s = sin(g); vec2 q = vec2(anim.x * c - anim.y * s, anim.x * s + anim.y * c);
    p += vec3(anim.z * q.x, q.y, anim.w * q.x);
  }
  vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color.rgb * color.rgb; vN = n;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(p, 1.0));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow, uLetras;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv; varying float vModo, vLuz;
float estrella(vec2 p, float R) {
  float a = atan(p.x, p.y), s = 1.25664; a = mod(a + 0.5 * s, s) - 0.5 * s;
  vec2 q = length(p) * vec2(cos(a), abs(sin(a))), A = vec2(R, 0.0), B = 0.382 * R * vec2(0.80902, 0.58779), e = B - A;
  return (e.x * (q.y - A.y) - e.y * (q.x - A.x)) / length(e);
}
void main() {
  int modo = int(vModo + 0.5);
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 col = vCol;
  if (modo == 1) { // bandera chilena, 2 : 3: blanco arriba con cuadro azul y estrella; rojo abajo
    vec2 p = vec2(vUv.x * 3.0, vUv.y * 2.0); float w = fwidth(p.x) + 1e-4;
    col = vec3(0.76, 0.76, 0.75);
    if (p.x < 1.0 && p.y > 1.0) col = mix(vec3(0.76), vec3(0.004, 0.035, 0.27), smoothstep(-w, w, -estrella(p - vec2(0.5, 1.5), 0.27)));
    if (p.y < 1.0) col = vec3(0.42, 0.003, 0.010);
  } else if (modo == 6) {
    col = texture2D(uLetras, vUv).rgb;
  } else if (modo == 3) {
    float t = uTime * 1.6; vec2 q = vXZ * 3.1;
    N = normalize(vec3(0.07 * sin(q.x + t) + 0.05 * sin(q.y * 1.7 - t * 1.3 + q.x), 1.0, 0.07 * sin(q.y - t) + 0.05 * sin(q.x * 1.3 + t)));
  }
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  float dif = max(dot(N, uSunDir), 0.0);
  if (modo == 1 || modo == 7 || modo == 8) dif = 0.35 * abs(dot(N, uSunDir)) + 0.65 * max(uSunDir.y, 0.0) + 0.1;
  vec3 c = col * (uSunColor * dif * shade + amb * (0.95 + 0.25 * N.y));
  if (modo == 3) { vec3 V = normalize(vRel), r = reflect(V, N); float f = 0.12 + 0.6 * pow(1.0 - max(dot(-V, N), 0.0), 3.0); c = mix(c, mix(uSkyHorizon, uSkyZenith, clamp(r.y, 0.0, 1.0)), f) + uSunColor * pow(max(dot(r, uSunDir), 0.0), 120.0) * shade; }
  if (modo == 4) c = col * 2.2 * vLuz;
  else if (modo == 2) c = mix(c, col * (amb + uSunColor * 0.6), 0.6);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Una malla grande repartida en trozos: se pide uno, se escribe y se devuelve cuando ya no se necesita.
class Trozos {
  constructor(max, material) {
    this.max = max; this.libres = [[0, max]]; this.tope = 0;
    const geo = new THREE.BufferGeometry(), at = (n, s, Tipo, normal) => { const a = new THREE.BufferAttribute(new Tipo(max * s), s, !!normal); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position', 3, Float32Array), at('normal', 3, Int8Array, true), at('color', 4, Uint8Array, true), at('anim', 4, Float32Array)];
    geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, material); this.malla.frustumCulled = false; this.malla.visible = false; this.malla.matrixAutoUpdate = false;
  }
  pide(n) {
    for (const l of this.libres) if (l[1] >= n) { const o = l[0]; l[0] += n; l[1] -= n; if (!l[1]) this.libres.splice(this.libres.indexOf(l), 1); this._tope(); return o; }
    return -1;
  }
  suelta(o, n) {
    let i = 0; while (i < this.libres.length && this.libres[i][0] < o) i++;
    this.libres.splice(i, 0, [o, n]);
    for (let k = Math.max(0, i - 1); k + 1 < this.libres.length && k <= i;) { const a = this.libres[k], b = this.libres[k + 1]; if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.libres.splice(k + 1, 1); } else k++; }
    for (const a of this.at) a.array.fill(0, o * a.itemSize, (o + n) * a.itemSize);
    this.sube(o, n); this._tope();
  }
  _tope() { const u = this.libres[this.libres.length - 1]; this.tope = u && u[0] + u[1] === this.max ? u[0] : this.max; this.malla.geometry.setDrawRange(0, this.tope); this.malla.visible = this.tope > 0; }
  sube(o, n) { for (const a of this.at) { a.addUpdateRange(o * a.itemSize, n * a.itemSize); a.needsUpdate = true; } }
  escribe(o, A) { // A: números del Molde
    const [P, N, C, U] = this.at.map((q) => q.array), n = A.length / PASO;
    for (let i = 0, j = 0; i < n; i++, j += PASO) {
      const v = o + i;
      P[v * 3] = A[j]; P[v * 3 + 1] = A[j + 1]; P[v * 3 + 2] = A[j + 2];
      N[v * 3] = A[j + 3] * 127; N[v * 3 + 1] = A[j + 4] * 127; N[v * 3 + 2] = A[j + 5] * 127;
      C[v * 4] = Math.sqrt(A[j + 6]) * 255; C[v * 4 + 1] = Math.sqrt(A[j + 7]) * 255; C[v * 4 + 2] = Math.sqrt(A[j + 8]) * 255; C[v * 4 + 3] = A[j + 9];
      U[v * 4] = A[j + 10]; U[v * 4 + 1] = A[j + 11]; U[v * 4 + 2] = A[j + 12]; U[v * 4 + 3] = A[j + 13];
    }
    this.sube(o, n);
  }
}

export class Monumentos {
  constructor({ hf, manifest, env, shadowTex, renderer, liviano }) {
    const q = liviano ? 1 : 0; this.hf = hf; this.liviano = !!liviano; this.R = R[q]; this.renderer = renderer;
    this.letras = new THREE.DataTexture(new Uint8Array(512 * 512 * 4).fill(60), 512, 512); this.letras.colorSpace = THREE.SRGBColorSpace; this.letras.magFilter = this.letras.minFilter = THREE.LinearFilter; this.letras.needsUpdate = true;
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uLetras: { value: this.letras } };
    this.trozos = new Trozos(VERTICES[q], new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.group = new THREE.Group(); this.group.name = 'monumentos'; this.group.add(this.trozos.malla);
    this.celdas = new Map(); this.rejilla = new Map(); this.zonas = new Set(); this.index = null;
    this.formas = this.pidiendo = null; this.hechos = new Set(); this.cola = []; this.cx = this.cz = this.ox = this.oz = 1e9; this.cambio = false; this.cuando = 0;
    this.veredas = null; this.piso = null; this.urban = null; this.tapa = null; this.postes = null; this.letreros = null; this.alLlegar = null;
    this.placas = Array.from({ length: PLACAS }, () => ({ o: null, k: -1, texto: '' })); this.letreo = null;
    this.stats = { cosas: 0, vertices: 0, peor: 0, armadas: 0 };
    fetch(new URL('../data/monumentos/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => { this.index = new Set(l); });
  }

  // ---------- datos ----------
  _pide(key) {
    this.zonas.add(key);
    fetch(new URL(`../data/monumentos/${key}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => {
        const [i, j] = key.split('_').map(Number);
        for (const o of F.leer(b, i, j)) this._guarda(o);
        this.cambio = true;
        if (this.alLlegar) this.alLlegar(i * F.ZONA, j * F.ZONA, F.ZONA);
      })
      .catch((e) => { console.warn('[monumentos]', key, e); this.zonas.delete(key); });
  }
  _guarda(o) {
    const k = Math.floor(o.x / CELDA) * 65536 + Math.floor(o.z / CELDA);
    let c = this.celdas.get(k); if (!c) this.celdas.set(k, (c = []));
    c.push(o);
    o.nivel = -1; o.n = 0; o.of = 0; o.sol = null; o.placa = null; o.y = undefined;
    let r = Math.hypot(...F.huella(o));
    if (o.p) for (let i = 0; i < o.p.length; i += 2) r = Math.max(r, Math.hypot(o.p[i], o.p[i + 1]));
    o.r = r;
    const m = r + 2;
    for (let i = Math.floor((o.x - m) / BUSCA); i <= Math.floor((o.x + m) / BUSCA); i++) for (let j = Math.floor((o.z - m) / BUSCA); j <= Math.floor((o.z + m) / BUSCA); j++) {
      const h = i * 65536 + j; let l = this.rejilla.get(h); if (!l) this.rejilla.set(h, (l = [])); l.push(o);
    }
  }
  _en(x, z) { return this.rejilla.get(Math.floor(x / BUSCA) * 65536 + Math.floor(z / BUSCA)); }
  // En (x, z), en ejes de la cosa.
  _local(o, x, z) { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.a), s = Math.sin(o.a); return [dx * c - dz * s, dx * s + dz * c]; }
  _dentro(o, x, z, m) {
    const [u, v] = this._local(o, x, z), [hx, hz] = F.huella(o);
    if (!o.p) return Math.abs(u) < hx + m && Math.abs(v) < hz + m;
    let si = false; const P = o.p;
    for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > v) !== (P[j + 1] > v) && u < ((P[j] - P[i]) * (v - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) si = !si;
    return si;
  }
  // Ahí no se dibuja un árbol (taparía o atravesaría la cosa) ni crecen matas.
  tapaArbol(x, z) { const l = this._en(x, z); return !!l && l.some((o) => this._dentro(o, x, z, o.c === F.MASTIL ? 2.8 : o.c === F.ESTATUA || o.c === F.ESCULTURA || o.c === F.OBELISCO ? 1.8 : 0.7)); }
  ocupado(x, z) { const l = this._en(x, z); return !!l && l.some((o) => this._dentro(o, x, z, 0.3)); }

  // ---------- suelo ----------
  cota(x, z) {
    let y = this.hf.height(x, z, true);
    if (this.urban && this.urban.dentro(x, z)) y = Math.max(y, this.urban.zonas.find((u) => u.dentro(x, z)).suelo(x, z));
    if (this.veredas) y = Math.max(y, this.veredas.cota(x, z));
    if (this.piso) y = Math.max(y, this.piso(x, z));
    return y;
  }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.index) return;
    if (!this.formas) { if (!this.pidiendo) this.pidiendo = import('./monumentos_formas.js').then((m) => { this.formas = m; this.cambio = true; }).catch((e) => { console.warn('[monumentos]', e); this.pidiendo = null; }); return; }
    const x = camera.position.x, z = camera.position.z, t0 = performance.now();
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER || t0 - this.cuando > 2000) this._revisa(x, z, t0);
    else if (this.cola.length) this._avanza(t0 + PLAZO);
    else if (this.letreo) this._letras(t0 + PLAZO);
    else return;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
  }

  _nivel(o, d) {
    const [r0, r1, r2, r3] = this.R, k = o.nivel >= 0 ? 1.12 : 1; // margen para no rehacer al ir y volver
    if (d < r0 * (o.nivel === 0 ? k : 1)) return 0;
    if (d < r1 * (o.nivel >= 0 && o.nivel <= 1 ? k : 1)) return 1;
    if (CHICAS.has(o.c)) return -1;
    if (d < r2 * (o.nivel >= 0 ? k : 1)) return 2;
    return alta(o) && d < r3 * (o.nivel >= 0 ? k : 1) ? 2 : -1;
  }

  // Qué falta armar, qué cambia de detalle y qué sobra.
  _revisa(x, z, ahora) {
    this.cx = x; this.cz = z; this.cambio = false; this.cuando = ahora;
    const [, , r2, r3] = this.R;
    for (let i = Math.floor((x - r3) / F.ZONA); i <= Math.floor((x + r3) / F.ZONA); i++) for (let j = Math.floor((z - r3) / F.ZONA); j <= Math.floor((z + r3) / F.ZONA); j++) { const k = i + '_' + j; if (this.index.has(k) && !this.zonas.has(k)) this._pide(k); }
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se arma otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const o of this.hechos) this._suelta(o);
      const m = this.trozos.malla; m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix);
    }
    for (const o of this.hechos) if (this._nivel(o, Math.hypot(o.x - x, o.z - z)) < 0) this._suelta(o);
    const cola = [], R3 = Math.ceil(r3 / CELDA), R2 = Math.ceil(r2 / CELDA), ci = Math.floor(x / CELDA), cj = Math.floor(z / CELDA);
    for (let i = -R3; i <= R3; i++) for (let j = -R3; j <= R3; j++) {
      const l = this.celdas.get((ci + i) * 65536 + cj + j); if (!l) continue;
      const lejos = Math.abs(i) > R2 + 1 || Math.abs(j) > R2 + 1;
      for (const o of l) {
        if (lejos && !alta(o)) continue;
        const d = Math.hypot(o.x - x, o.z - z), n = this._nivel(o, d);
        if (n < 0) continue;
        // el relieve de cerca se termina de tallar después: si el suelo cambió, se rehace
        if (n !== o.nivel || (n === 0 && o.n && (this._esquiva(o) || Math.abs(this.cota(o.x, o.z) - o.yc) > 0.06))) { o.d = d; o.quiere = n; cola.push(o); }
      }
    }
    cola.sort((a, b) => b.d - a.d); this.cola = cola; // se saca del final: primero lo cercano
    this._placas(x, z);
  }

  _suelta(o) {
    if (o.n > 0) this.trozos.suelta(o.of, o.n);
    o.n = 0; o.nivel = -1; o.placa = null; this.hechos.delete(o);
  }

  _avanza(fin) {
    do {
      const o = this.cola.pop();
      if (!o) break;
      this._arma(o, o.quiere);
    } while (performance.now() < fin);
    if (!this.cola.length) this._placas(this.cx, this.cz);
    this.stats.cosas = this.hechos.size; this.stats.vertices = this.trozos.tope;
  }

  // Los postes del camino y de los letreros se ponen al caminar. Si uno quedó metido, la cosa se corre hacia atrás lo justo
  // (su frente mira a la calle: así nunca va a parar a la calzada). Devuelve si se movió.
  _esquiva(o) {
    if (o.c === F.PILETA || o.c === F.FLORES) return false;
    let movio = false;
    const [hx, hz] = F.huella(o), c = Math.cos(o.a), s = Math.sin(o.a);
    const uno = (x, z) => {
      if (Math.abs(x - o.x) > 12 || Math.abs(z - o.z) > 12) return;
      const [u, v] = this._local(o, x, z);
      if (Math.abs(u) >= hx + 0.1 || Math.abs(v) >= hz + 0.1) return;
      const atras = hz + 0.15 - v; if (atras > 2.4) return;
      o.x -= s * atras; o.z -= c * atras; o.sol = null; movio = true;
    };
    const celdas = this.postes && this.postes();
    if (celdas) for (const q of celdas.values()) {
      if (!q.postes || o.x < q.x0 - 2 || o.z < q.z0 - 2 || o.x >= q.x0 + CAMINO + 2 || o.z >= q.z0 + CAMINO + 2) continue;
      for (const l of q.postes.values()) for (const p of l) uno(p.x, p.z);
    }
    if (this.letreros) for (const l of this.letreros()) if (l.p) uno(l.p.x, l.p.z);
    return movio;
  }

  _arma(o, nivel) {
    this._esquiva(o);
    if (o.n > 0) this.trozos.suelta(o.of, o.n);
    o.n = 0; o.placa = null; o.nivel = nivel; this.hechos.add(o);
    if (this.tapa && this.tapa(o.x, o.z, Math.max(3, o.alto || 3))) return; // nada atraviesa los tableros de los pasos sobre nivel
    let y = (o.yc = this.cota(o.x, o.z)), lo = y;
    if (o.c === F.PILETA) { // a nivel: en lo más alto de su borde (con tope) y con un canto hasta lo más bajo
      const P = o.p || F.aro(o.e / 10, 8), c = Math.cos(o.a), s = Math.sin(o.a);
      for (let i = 0; i < P.length; i += 2) { const h = this.cota(o.x + P[i] * c + P[i + 1] * s, o.z - P[i] * s + P[i + 1] * c); y = Math.max(y, h); lo = Math.min(lo, h); }
      y = Math.min(y, lo + 0.7); // en pendiente fuerte no se levanta un muro: el lado alto queda enterrado
      o.hondo = y - lo + 0.15;
    }
    o.y = y;
    const M = new this.formas.Molde(); M.marco(o.x - this.ox, y, o.z - this.oz, o.a);
    const co = Math.cos(o.a), si = Math.sin(o.a);
    this.formas.arma(M, o, nivel, { liviano: this.liviano, poligono: (P) => THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []), y: (u, v) => this.cota(o.x + u * co + v * si, o.z - u * si + v * co) - y });
    const n = M.n / PASO;
    if (!n) return;
    const k = this.trozos.pide(n); if (k < 0) return;
    o.of = k; o.n = n; o.placa = M.placa; this.trozos.escribe(k, M.a.subarray(0, M.n)); this.stats.armadas++;
  }

  // ---------- nombres en las placas ----------
  // Las 16 más cercanas con nombre tienen su letrero; cada uno es una casilla de 256 × 64 de una textura de 512 × 512.
  _placas(x, z) {
    const cerca = [];
    for (const o of this.hechos) if (o.placa && o.nombre) { const d = Math.hypot(o.x - x, o.z - z); if (d < 20) cerca.push([d, o]); }
    cerca.sort((a, b) => a[0] - b[0]); cerca.length = Math.min(cerca.length, PLACAS);
    const quiero = new Set(cerca.map((c) => c[1]));
    for (const p of this.placas) if (p.o && (!quiero.has(p.o) || p.de !== p.o.placa)) { if (p.k >= 0) this.trozos.suelta(p.k, 6); p.k = -1; p.o = null; }
    const puestas = new Set(this.placas.map((p) => p.o));
    this.letreo = cerca.map((c) => c[1]).filter((o) => !puestas.has(o));
    if (!this.letreo.length) this.letreo = null;
  }
  _letras(fin) {
    while (this.letreo && performance.now() < fin) {
      const o = this.letreo.pop(); if (!this.letreo.length) this.letreo = null;
      const i = this.placas.findIndex((p) => !p.o);
      if (i < 0 || !o.placa) continue;
      const p = this.placas[i], k = this.trozos.pide(6); if (k < 0) continue;
      p.o = o; p.k = k; p.de = o.placa;
      const cx = (i % 2) * 256, cy = Math.floor(i / 2) * 64;
      if (p.texto !== o.nombre) { p.texto = o.nombre; this._pinta(o.nombre, cx, cy); }
      const { p: c, n, w, h } = o.placa, A = [], t = [n[2], -n[0]];
      const v = (a, b) => A.push(c[0] + t[0] * a * w / 2 + n[0] * 0.004, c[1] + b * h / 2, c[2] + t[1] * a * w / 2 + n[2] * 0.004, n[0], n[1], n[2], 0, 0, 0, TEXTO, (cx + (a + 1) * 127 + 1) / 512, (cy + (1 - b) * 31 + 1) / 512, 0, 0);
      v(-1, -1); v(1, -1); v(1, 1); v(-1, -1); v(1, 1); v(-1, 1);
      this.trozos.escribe(k, A);
    }
  }
  _pinta(texto, cx, cy) {
    if (!this.lienzo) { this.lienzo = document.createElement('canvas'); this.lienzo.width = 256; this.lienzo.height = 64; this.g = this.lienzo.getContext('2d', { willReadFrequently: true }); this.casilla = new THREE.DataTexture(null, 256, 64); this.casilla.colorSpace = THREE.SRGBColorSpace; }
    const g = this.g, letra = (px) => { g.font = `600 ${px}px Georgia, 'Times New Roman', serif`; };
    g.fillStyle = '#57442a'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#c9ae72'; g.lineWidth = 2; g.strokeRect(4, 4, 248, 56);
    g.fillStyle = '#f0deae'; g.textAlign = 'center'; g.textBaseline = 'middle';
    letra(24);
    let lineas = [texto];
    if (g.measureText(texto).width > 236) { // en dos líneas
      const p = texto.split(' '); let a = '', i = 0;
      while (i < p.length - 1 && (a + ' ' + p[i]).length <= texto.length / 2 + 2) a += (a ? ' ' : '') + p[i++];
      lineas = [a || p[i++], p.slice(i).join(' ')].filter(Boolean);
    }
    let px = 24; letra(px);
    while (px > 11 && lineas.some((l) => g.measureText(l).width > 236)) letra(--px);
    lineas.forEach((l, i) => g.fillText(l, 128, 33 + (i - (lineas.length - 1) / 2) * (px + 3), 238));
    this.casilla.image = { data: g.getImageData(0, 0, 256, 64).data, width: 256, height: 64 }; this.casilla.needsUpdate = true;
    this.renderer.copyTextureToTexture(this.casilla, this.letras, null, new THREE.Vector2(cx, cy));
  }

  // ---------- choques ----------
  // Corrige (x, z) para que un cuerpo de radio r no atraviese pedestales, piletas ni estatuas; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const l = this._en(x, z), p = [x, z];
    if (l) for (const o of l) {
      if (Math.abs(o.x - p[0]) > o.r + 2 || Math.abs(o.z - p[1]) > o.r + 2) continue;
      if (!o.sol) o.sol = F.solidos(o, []);
      const S = o.sol; let suelo;
      for (let i = 0; i < S.length; i += 6) {
        const ax = S[i], az = S[i + 1], ex = S[i + 2] - ax, ez = S[i + 3] - az, u = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1)));
        const dx = p[0] - ax - ex * u, dz = p[1] - az - ez * u, d = Math.hypot(dx, dz), lim = r + S[i + 5];
        if (d >= lim || d < 1e-4) continue;
        if (suelo === undefined) suelo = o.y ?? this.cota(o.x, o.z);
        if (y > suelo + S[i + 4] || y < suelo - 1.5) continue;
        p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
      }
    }
    return p;
  }
}
