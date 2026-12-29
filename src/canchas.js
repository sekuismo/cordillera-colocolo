// Canchas, juegos infantiles, máquinas de ejercicio y piscinas donde de verdad están (data/canchas/, por zona;
// tools/lugares/canchas.mjs; lugares, contornos y deportes de OpenStreetMap, ODbL). Los colores y las formas salen de fotos libres
// de Santiago miradas antes; lo que OSM no dice (suelo, color, rejas, aparatos) es supuesto.
// Tres llamadas de dibujo: lo pintado en el suelo, los fierros y mallas (juntos) y las piscinas (con instancias).
// Cada cosa ocupa un trozo fijo de una malla grande: al caminar solo se arma lo que entra y se borra lo que sale, de a pocos
// milisegundos por cuadro.
import * as THREE from 'three';
import * as F from './canchas_datos.js';
import { campo, cancha, pieza, solidos, Molde } from './canchas_formas.js';
import { SUELO_VERT, SUELO_FRAG, FIERRO_VERT, FIERRO_FRAG, AGUA_VERT, AGUA_FRAG } from './canchas_sombreadores.js';

const CELDA = 128, PLAZO = 2.2, MOVER = 8, LEJOS_ORIGEN = 1500; // m, ms por cuadro, m caminados para revisar, m para cambiar el origen
const BUSCA = 24; // m: celda de los choques
// alcances en m [calidad alta, liviana] y topes de vértices y piscinas
const R_SUELO = [420, 240], R_FIERRO = [230, 120], R_AGUA = [2200, 900], V_SUELO = [90000, 45000], V_FIERRO = [180000, 70000], N_AGUA = [4096, 1500];

// Una malla grande repartida en trozos: se pide uno, se escribe y se devuelve cuando ya no se necesita.
class Trozos {
  constructor(max, atributos, material) {
    this.max = max; this.tope = 0; this.libres = [[0, max]];
    const geo = new THREE.BufferGeometry();
    this.at = atributos.map(([nombre, n, Tipo, normal]) => { const a = new THREE.BufferAttribute(new Tipo(max * n), n, !!normal); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nombre, a); return a; });
    geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, material); this.malla.frustumCulled = false; this.malla.visible = false; this.malla.matrixAutoUpdate = false;
  }
  pide(n) {
    for (const l of this.libres) if (l[1] >= n) { const o = l[0]; l[0] += n; l[1] -= n; if (!l[1]) this.libres.splice(this.libres.indexOf(l), 1); return o; }
    return -1;
  }
  suelta(o, n) {
    let i = 0; while (i < this.libres.length && this.libres[i][0] < o) i++;
    this.libres.splice(i, 0, [o, n]);
    for (let k = Math.max(0, i - 1); k + 1 < this.libres.length && k <= i;) { const a = this.libres[k], b = this.libres[k + 1]; if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.libres.splice(k + 1, 1); } else k++; }
    this.at[0].array.fill(0, o * 3, (o + n) * 3); this.sube(o, n, 1);
    this._tope();
  }
  _tope() {
    const u = this.libres[this.libres.length - 1];
    this.tope = u && u[0] + u[1] === this.max ? u[0] : this.max;
    this.malla.geometry.setDrawRange(0, this.tope); this.malla.visible = this.tope > 0;
  }
  sube(o, n, cuantos = this.at.length) { for (let i = 0; i < cuantos; i++) { const a = this.at[i]; a.addUpdateRange(o * a.itemSize, n * a.itemSize); a.needsUpdate = true; } }
  vacia() { this.libres = [[0, this.max]]; this.at[0].array.fill(0); this.at[0].needsUpdate = true; this._tope(); }
}

export class Canchas {
  constructor({ hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; const q = liviano ? 1 : 0; this.liviano = !!liviano;
    this.rSuelo = R_SUELO[q]; this.rFierro = R_FIERRO[q]; this.rAgua = R_AGUA[q];
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const mat = (v, f) => new THREE.ShaderMaterial({ uniforms, vertexShader: v, fragmentShader: f, side: THREE.DoubleSide });
    this.suelo = new Trozos(V_SUELO[q], [['position', 3, Float32Array], ['normal', 3, Int8Array, true], ['campo', 4, Float32Array], ['tipo', 1, Float32Array], ['paso', 1, Float32Array]], mat(SUELO_VERT, SUELO_FRAG));
    this.fierro = new Trozos(V_FIERRO[q], [['position', 3, Float32Array], ['normal', 3, Int8Array, true], ['color', 4, Uint8Array, true], ['rombo', 2, Float32Array]], mat(FIERRO_VERT, FIERRO_FRAG));
    this.agua = this._aguas(N_AGUA[q], mat(AGUA_VERT, AGUA_FRAG));
    this.group = new THREE.Group(); this.group.name = 'canchas'; this.group.add(this.suelo.malla, this.fierro.malla, this.agua);
    this.celdas = new Map(); this.choques = new Map(); this.zonas = new Map(); this.index = null;
    this.hechos = new Set(); this.cola = []; this.obra = null; this.cx = this.cz = 1e9; this.ox = this.oz = 1e9; this.cambio = false;
    this.omite = null; // (x, z) → ahí manda una plaza o cuadra hecha a mano
    this.alLlegar = null; // (x0, z0, lado) cuando llega una zona
    this.stats = { cosas: 0, piscinas: 0, suelo: 0, fierro: 0, peor: 0 };
    this._lista = fetch(new URL('../data/canchas/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (this.index = new Set(l)));
  }

  // ---------- datos ----------
  _pide(key) {
    let p = this.zonas.get(key);
    if (p) return p;
    p = this._lista.then(async (idx) => {
      if (!idx.has(key)) return null;
      const r = await fetch(new URL(`../data/canchas/${key}.bin`, import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const [i, j] = key.split('_').map(Number), cosas = F.leer(b, i, j);
      for (const o of cosas) this._guarda(o);
      this.cambio = true;
      if (this.alLlegar) this.alLlegar(i * F.ZONA, j * F.ZONA, F.ZONA);
      return cosas;
    }).catch((e) => { console.warn('[canchas]', key, e); this.zonas.delete(key); return null; });
    this.zonas.set(key, p);
    return p;
  }
  _guarda(o) {
    const k = Math.floor(o.x / CELDA) * 65536 + Math.floor(o.z / CELDA);
    let c = this.celdas.get(k); if (!c) this.celdas.set(k, (c = []));
    c.push(o);
    // su alcance en el suelo, para preguntar rápido qué hay en un punto
    const r = o.clase === F.PIEZA ? (o.tipo === F.BARANDA ? o.v / 20 + 0.3 : 3.6) : Math.hypot(o.L || 1, o.W || 1) / 2 + 0.6;
    for (let i = Math.floor((o.x - r) / BUSCA); i <= Math.floor((o.x + r) / BUSCA); i++) for (let j = Math.floor((o.z - r) / BUSCA); j <= Math.floor((o.z + r) / BUSCA); j++) {
      const h = i * 65536 + j; let l = this.choques.get(h); if (!l) this.choques.set(h, (l = { cosas: [], tramos: null }));
      l.cosas.push(o); l.tramos = null;
    }
  }
  // Antes de sembrar una zona: se espera su archivo y los de las vecinas, para sacar los árboles que caen en una cancha.
  zona(key) {
    const [i, j] = key.split('_').map(Number), p = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) p.push(this._pide(i + a + '_' + (j + b)));
    return Promise.all(p);
  }
  // Dentro de una cancha o piso de juegos (ahí no crecen matas), o en el borde de una piscina.
  ocupado(x, z, pisos = true) {
    const l = this.choques.get(Math.floor(x / BUSCA) * 65536 + Math.floor(z / BUSCA));
    if (l) for (const o of l.cosas) {
      if (o.clase === F.CANCHA) { if (F.dentro(o, x, z)) return true; }
      else if (o.clase === F.PIEZA) { if (o.tipo !== F.BARANDA && Math.hypot(x - o.x, z - o.z) < 1.2) return true; }
      else if (pisos && (o.clase === F.PISO ? F.dentro(o, x, z) : F.dentro(o, x, z, 0.4))) return true;
    }
    return false;
  }
  // Los árboles de la zona, sin los que caen en una cancha, una piscina o encima de un juego (cambio declarado).
  filtra(d) {
    const T = d.trees; let n = 0, q = null;
    for (let k = 0; k < T.length; k += 4) {
      const x = T[k], z = T[k + 1];
      const l = this.choques.get(Math.floor(x / BUSCA) * 65536 + Math.floor(z / BUSCA));
      let fuera = false;
      if (l) for (const o of l.cosas) {
        if (o.clase === F.CANCHA || o.clase === F.PISCINA) fuera = F.dentro(o, x, z);
        else if (o.clase === F.PIEZA) fuera = o.tipo !== F.BARANDA && Math.hypot(x - o.x, z - o.z) < (o.tipo === F.TORRE ? 2.2 : 1.4);
        if (fuera) break;
      }
      if (fuera) { if (!q) { q = T.slice(); n = k; } continue; }
      if (q) { q[n] = T[k]; q[n + 1] = T[k + 1]; q[n + 2] = T[k + 2]; q[n + 3] = T[k + 3]; n += 4; }
    }
    return q ? { ...d, trees: q.slice(0, n) } : d;
  }

  // ---------- cada cuadro ----------
  update(camera) {
    if (!this.index) return;
    const x = camera.position.x, z = camera.position.z, t0 = performance.now();
    if (this.cambio || Math.abs(x - this.cx) > MOVER || Math.abs(z - this.cz) > MOVER) this._revisa(x, z);
    else if (this.obra || this.cola.length || this.porAgua) this._avanza(t0 + PLAZO);
    else return;
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
  }

  // Qué falta armar y qué sobra, según dónde está la cámara.
  _revisa(x, z) {
    this.cx = x; this.cz = z; this.cambio = false;
    for (let i = Math.floor((x - this.rAgua) / F.ZONA); i <= Math.floor((x + this.rAgua) / F.ZONA); i++) for (let j = Math.floor((z - this.rAgua) / F.ZONA); j <= Math.floor((z + this.rAgua) / F.ZONA); j++) if (this.index.has(i + '_' + j)) this._pide(i + '_' + j);
    if (Math.abs(x - this.ox) > LEJOS_ORIGEN || Math.abs(z - this.oz) > LEJOS_ORIGEN) { // origen nuevo: todo se arma otra vez
      this.ox = Math.round(x); this.oz = Math.round(z);
      for (const o of this.hechos) { o.ns = o.nf = 0; o.en = false; }
      this.hechos.clear(); this.obra = null; this.suelo.vacia(); this.fierro.vacia(); this.agua.geometry.instanceCount = 0; this.agua.visible = false;
      for (const m of [this.suelo.malla, this.fierro.malla, this.agua]) { m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorld.copy(m.matrix); }
    }
    for (const o of this.hechos) { // lo que quedó atrás
      const d = Math.hypot(o.x - x, o.z - z);
      if (o.ns > 0 && d > this.rSuelo * 1.15) { this.suelo.suelta(o.os, o.ns); o.ns = 0; }
      if (o.nf > 0 && d > this.rFierro * 1.15) { this.fierro.suelta(o.of, o.nf); o.nf = 0; }
      if (!o.ns && !o.nf) { this.hechos.delete(o); o.en = false; }
    }
    const R = this.rSuelo, cola = [];
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      for (const o of this.celdas.get(i * 65536 + j) || []) {
        if (o.clase === F.PISCINA || o.fuera) continue;
        const d = Math.hypot(o.x - x, o.z - z), conSuelo = o.clase !== F.PIEZA, conFierro = o.clase === F.PIEZA || o.clase === F.CANCHA;
        if ((conSuelo && !o.ns && d < R) || (conFierro && !o.nf && d < this.rFierro)) { o.d = d; cola.push(o); }
      }
    }
    cola.sort((a, b) => b.d - a.d); this.cola = cola; // se saca del final: primero lo cercano
    this._listaAgua(x, z);
  }

  _avanza(fin) {
    while (performance.now() < fin) {
      if (!this.obra) {
        if (!this.cola.length) break;
        this.obra = this._arma(this.cola.pop());
      }
      if (this.obra.next().done) this.obra = null;
    }
    if (this.porAgua && !this.obra && !this.cola.length) this._listaAgua(this.cx, this.cz, fin);
    this.stats.cosas = this.hechos.size; this.stats.suelo = this.suelo.tope; this.stats.fierro = this.fierro.tope;
  }

  *_arma(o) {
    if (this.omite && this.omite(o.x, o.z)) { o.fuera = true; return; }
    const x = this.cx, z = this.cz, d = Math.hypot(o.x - x, o.z - z), origen = this.ox;
    if (o.clase !== F.PIEZA && !o.ns && d < this.rSuelo) yield* this._piso(o);
    if (origen !== this.ox) return;
    if (!o.nf && d < this.rFierro && (o.clase === F.PIEZA || o.clase === F.CANCHA)) {
      const M = new Molde(); M.ox = this.ox; M.oz = this.oz;
      if (o.clase === F.PIEZA) pieza(M, o, this.hf); else yield* cancha(M, o, this.hf, this.liviano);
      yield;
      if (origen !== this.ox) return;
      const a = M.a, n = a.length / 12;
      if (!n) return;
      const k = this.fierro.pide(n); if (k < 0) return;
      const [P, N, C, U] = this.fierro.at.map((q) => q.array);
      for (let i = 0, j = 0; i < n; i++, j += 12) {
        const v = k + i;
        P[v * 3] = a[j]; P[v * 3 + 1] = a[j + 1]; P[v * 3 + 2] = a[j + 2];
        N[v * 3] = a[j + 3] * 127; N[v * 3 + 1] = a[j + 4] * 127; N[v * 3 + 2] = a[j + 5] * 127;
        C[v * 4] = Math.sqrt(a[j + 6]) * 255; C[v * 4 + 1] = Math.sqrt(a[j + 7]) * 255; C[v * 4 + 2] = Math.sqrt(a[j + 8]) * 255; C[v * 4 + 3] = a[j + 9];
        U[v * 2] = a[j + 10]; U[v * 2 + 1] = a[j + 11];
      }
      o.of = k; o.nf = n; this.fierro.sube(k, n); this.fierro._tope(); this.hechos.add(o); o.en = true;
    }
  }

  // Lo pintado en el suelo: una malla que sigue el relieve, con puntos cada 2,5 a 4 m.
  *_piso(o) {
    const hf = this.hf, co = Math.cos(o.a), si = Math.sin(o.a);
    const [fl, fw, nc, paso] = o.clase === F.CANCHA ? campo(o) : [o.L, o.W, 0, o.W];
    const tipo = (o.clase === F.CANCHA ? o.juego : 15) + 16 * o.suelo + 256 * nc;
    const paso1 = Math.max(1.8, Math.min(2.4, o.L / 24));
    const V = []; // u, v, y
    if (o.p) { // contorno libre: triángulos partidos hasta que sean chicos
      const c = [];
      for (let i = 0; i < o.p.length; i += 2) c.push(new THREE.Vector2(o.p[i], o.p[i + 1]));
      const pila = THREE.ShapeUtils.triangulateShape(c, []).map((t) => t.map((i) => [c[i].x * co + c[i].y * si, c[i].y * co - c[i].x * si]));
      let vueltas = 0;
      while (pila.length && vueltas++ < 4000) {
        const [a, b, d] = pila.pop(), l = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - b[0], d[1] - b[1]), Math.hypot(a[0] - d[0], a[1] - d[1])], m = Math.max(...l);
        if (m <= paso1 * 1.4) { V.push(a, b, d); continue; }
        const k = l.indexOf(m), T = [a, b, d], p = T[k], q = T[(k + 1) % 3], r = T[(k + 2) % 3], h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        pila.push([p, h, r], [h, q, r]);
      }
    }
    const punto = (u, v) => { const x = o.x + u * co - v * si, z = o.z + u * si + v * co; return hf.height(x, z, true); };
    let G = null, nu = 0, nv = 0;
    if (!o.p) {
      nu = Math.max(1, Math.ceil(o.L / paso1)); nv = Math.max(1, Math.ceil(o.W / paso1));
      // Se mide al doble de puntos, y cada vértice sube lo que haga falta para que el suelo no lo atraviese entre uno y otro.
      const mu = nu * 2, mv = nv * 2, H = new Float32Array((mu + 1) * (mv + 1));
      for (let i = 0; i <= mu; i++) { for (let j = 0; j <= mv; j++) H[i * (mv + 1) + j] = punto((i / mu - 0.5) * o.L, (j / mv - 0.5) * o.W); if (i % 4 === 3) yield; }
      const h = (i, j) => H[i * (mv + 1) + j];
      G = new Float32Array((nu + 1) * (nv + 1));
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        let sube = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const p = i * 2 + a, q = j * 2 + b;
          if ((!a && !b) || p < 0 || q < 0 || p > mu || q > mv) continue;
          const liso = a && b ? (h(p - a, q - b) + h(p + a < 0 || p + a > mu ? p - a : p + a, q + b < 0 || q + b > mv ? q - b : q + b)) / 2 : a ? (h(p - a, q) + h(Math.max(0, Math.min(mu, p + a)), q)) / 2 : (h(p, q - b) + h(p, Math.max(0, Math.min(mv, q + b)))) / 2;
          const e = h(p, q) - liso; if (e > sube) sube = e;
        }
        G[i * (nv + 1) + j] = h(i * 2, j * 2) + Math.min(0.05, sube);
      }
      yield;
    }
    const n = o.p ? V.length : nu * nv * 6;
    const origen = this.ox, k = this.suelo.pide(n); if (k < 0) return;
    const [P, N, C, T, Pa] = this.suelo.at.map((q) => q.array);
    let v = k;
    const pon = (u, w, y, nx, ny, nz) => {
      P[v * 3] = o.x + u * co - w * si - this.ox; P[v * 3 + 1] = y + 0.04; P[v * 3 + 2] = o.z + u * si + w * co - this.oz;
      N[v * 3] = nx * 127; N[v * 3 + 1] = ny * 127; N[v * 3 + 2] = nz * 127;
      C[v * 4] = u; C[v * 4 + 1] = w; C[v * 4 + 2] = fl; C[v * 4 + 3] = fw; T[v] = tipo; Pa[v] = paso; v++;
    };
    o.os = k; o.ns = n; this.hechos.add(o); o.en = true;
    if (o.p) {
      for (let i = 0; i < V.length; i++) { const [u, w] = V[i]; pon(u, w, punto(u, w), 0, 1, 0); if (i % 90 === 89) { yield; if (origen !== this.ox) return; } }
    } else {
      const du = o.L / nu, dv = o.W / nv, Y = (i, j) => G[i * (nv + 1) + j];
      const uno = (i, j) => { // normal por diferencias en la misma rejilla
        const gu = (Y(Math.min(nu, i + 1), j) - Y(Math.max(0, i - 1), j)) / (du * (Math.min(nu, i + 1) - Math.max(0, i - 1))), gv = (Y(i, Math.min(nv, j + 1)) - Y(i, Math.max(0, j - 1))) / (dv * (Math.min(nv, j + 1) - Math.max(0, j - 1)));
        const gx = gu * co - gv * si, gz = gu * si + gv * co, l = Math.hypot(gx, 1, gz);
        pon(i * du - o.L / 2, j * dv - o.W / 2, Y(i, j), -gx / l, 1 / l, -gz / l);
      };
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { uno(i, j); uno(i + 1, j); uno(i + 1, j + 1); uno(i, j); uno(i + 1, j + 1); uno(i, j + 1); }
    }
    this.suelo.sube(k, n); this.suelo._tope();
  }

  // ---------- piscinas ----------
  _aguas(max, material) {
    const g = new THREE.InstancedBufferGeometry(), pos = [], nor = [];
    const cara = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); } };
    cara([-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1], [0, 1, 0]); // espejo y borde
    cara([-1, 0, 1], [-1, -1, 1], [1, -1, 1], [1, 0, 1], [0, 0, 1]); cara([1, 0, -1], [1, -1, -1], [-1, -1, -1], [-1, 0, -1], [0, 0, -1]);
    cara([1, 0, 1], [1, -1, 1], [1, -1, -1], [1, 0, -1], [1, 0, 0]); cara([-1, 0, -1], [-1, -1, -1], [-1, -1, 1], [-1, 0, 1], [-1, 0, 0]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.iSitio = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.iMedida = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.iCaida = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    for (const a of [this.iSitio, this.iMedida, this.iCaida]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iSitio', this.iSitio); g.setAttribute('iMedida', this.iMedida); g.setAttribute('iCaida', this.iCaida); g.instanceCount = 0;
    this.maxAgua = max; this.porAgua = false; this.ax = this.az = 1e9;
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false;
    return m;
  }
  // La altura de cada piscina se mide una vez (de a pocas por cuadro) y la lista se rehace al moverse.
  _listaAgua(x, z, fin = performance.now() + 1.5) {
    const R = this.rAgua, S = this.iSitio.array, D = this.iMedida.array, I = this.iCaida.array;
    let n = 0, falta = false;
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA) && n < this.maxAgua; i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA) && n < this.maxAgua; j++) {
      const l = this.celdas.get(i * 65536 + j); if (!l) continue;
      for (let q = 0; q < l.length && n < this.maxAgua; q++) {
        const o = l[q];
        if (o.clase !== F.PISCINA || o.fuera) continue;
        const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz > R * R) continue;
        if (o.y === undefined) {
          if (performance.now() > fin) { falta = true; continue; }
          if (this.omite && this.omite(o.x, o.z)) { o.fuera = true; continue; }
          this._asienta(o);
        }
        S[n * 4] = o.x - this.ox; S[n * 4 + 1] = o.y; S[n * 4 + 2] = o.z - this.oz; S[n * 4 + 3] = o.a;
        D[n * 3] = o.L / 2; D[n * 3 + 1] = o.W / 2; D[n * 3 + 2] = o.forma + o.canto / 16; I[n * 2] = o.gu; I[n * 2 + 1] = o.gv;
        n++;
      }
    }
    this.porAgua = falta; this.agua.geometry.instanceCount = n; this.agua.visible = n > 0; this.stats.piscinas = n;
    for (const a of [this.iSitio, this.iMedida, this.iCaida]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  // Cómo queda apoyada una piscina: a nivel, por encima del suelo y con un canto hasta abajo. En ladera, donde el canto pasaría
  // de 60 cm, el espejo se inclina lo justo (en la realidad habría una terraza, que el relieve del juego no tiene).
  _asienta(o) {
    const co = Math.cos(o.a), si = Math.sin(o.a), a = o.L / 2 + 0.4, b = o.W / 2 + 0.4, h = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) h.push(this.hf.height(o.x + i * a * co - j * b * si, o.z + i * a * si + j * b * co, true));
    const du = (h[6] + h[7] + h[8] - h[0] - h[1] - h[2]) / (6 * a), dv = (h[2] + h[5] + h[8] - h[0] - h[3] - h[6]) / (6 * b), k = Math.max(0, 1 - 0.6 / (Math.max(...h) - Math.min(...h) || 1));
    o.gu = du * k; o.gv = dv * k;
    let lo = Infinity, hi = -Infinity;
    for (let i = -1, n = 0; i <= 1; i++) for (let j = -1; j <= 1; j++, n++) { const d = h[n] - o.gu * i * a - o.gv * j * b; if (d < lo) lo = d; if (d > hi) hi = d; }
    o.y = hi + 0.05; o.canto = Math.min(15, hi - lo + 0.15);
  }

  // ---------- choques ----------
  _tramos(x, z) {
    const l = this.choques.get(Math.floor(x / BUSCA) * 65536 + Math.floor(z / BUSCA));
    if (!l) return null;
    if (!l.tramos) {
      const s = [];
      for (const o of l.cosas) if ((o.clase === F.CANCHA || o.clase === F.PIEZA) && !(this.omite && this.omite(o.x, o.z))) solidos(o, s);
      l.tramos = new Float64Array(s);
    }
    return l.tramos;
  }
  // Corrige (x, z) para que un cuerpo de radio r no atraviese mallas, postes ni juegos; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const s = this._tramos(x, z), p = [x, z];
    if (!s) return p;
    for (let i = 0; i < s.length; i += 6) {
      const ax = s[i], az = s[i + 1], ex = s[i + 2] - ax, ez = s[i + 3] - az, u = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (ex * ex + ez * ez || 1)));
      const dx = p[0] - ax - ex * u, dz = p[1] - az - ez * u, d = Math.hypot(dx, dz), lim = r + s[i + 5];
      if (d >= lim || d < 1e-4) continue;
      const suelo = this.hf.height(ax + ex * u, az + ez * u, true);
      if (y > suelo + s[i + 4] + 0.15 || y < suelo - 1.5) continue;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    }
    return p;
  }
  // Primer paño que cruza el trayecto (x, z) → (qx, qz), para no atravesar mallas en un cuadro largo. null si va libre.
  barre(x, z, y, qx, qz) {
    const largo = Math.hypot(qx - x, qz - z); if (largo < 0.3 || largo > 60) return null;
    let f = 2, nx = 0, nz = 0;
    for (let k = 0, n = Math.ceil(largo / BUSCA); k <= n; k++) {
      const s = this._tramos(x + ((qx - x) * k) / Math.max(1, n), z + ((qz - z) * k) / Math.max(1, n));
      if (!s) continue;
      for (let i = 0; i < s.length; i += 6) {
        const ex = s[i + 2] - s[i], ez = s[i + 3] - s[i + 1], den = (qx - x) * ez - (qz - z) * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s[i] - x) * ez - (s[i + 1] - z) * ex) / den, u = ((s[i] - x) * (qz - z) - (s[i + 1] - z) * (qx - x)) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1 || t >= f) continue;
        const suelo = this.hf.height(s[i] + ex * u, s[i + 1] + ez * u, true);
        if (y > suelo + s[i + 4] + 0.15 || y < suelo - 1.5) continue;
        const l = Math.hypot(ex, ez), g = den > 0 ? 1 : -1; f = t; nx = (-ez / l) * g; nz = (ex / l) * g;
      }
    }
    if (f > 1) return null;
    if (nx * (qx - x) + nz * (qz - z) > 0) { nx = -nx; nz = -nz; }
    return { x: x + (qx - x) * f + nx * 0.34, z: z + (qz - z) * f + nz * 0.34, nx, nz };
  }
}
