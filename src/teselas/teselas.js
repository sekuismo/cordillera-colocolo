// La ciudad por teselas de 512 m, alrededor del jugador (opción ?teselas=1; apagada, este archivo ni se carga).
// Cerca, cada tesela trae calles y edificios de nivel Vereda; más allá, bloques de 2.048 m con volúmenes de nivel Cuadras.
// Solo se dibujan edificios con altura conocida (pisos, altura explícita o estimada). Los de altura supuesta siguen siendo las casas de
// props.js, y las torres de city.js no se quitan nunca. Todo se arma en un Worker (obrero.js) y se monta de a una pieza por cuadro.
import * as THREE from 'three';
import { Urban } from '../urban.js';
import { CORE_BLEND } from '../heightfield.js';
import { crearMuros } from './muros.js';
import { recorte, LADO } from './arma.js';

const PIDE = 950, SUELTA = 1250;               // m del jugador al borde de la tesela: desde dónde se pide y desde dónde se suelta
const PIDE_B = 6000, SUELTA_B = 7000, BLOQUE = 4;
const FUNDE = 0.8;                             // s que tarda en aparecer o en desaparecer
const RUIDO = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const cambia = (s, a, b) => { if (!s.includes(a)) throw new Error('teselas: el shader ya no tiene «' + a + '»'); return s.replace(a, b); };

export class Teselas {
  static async crea(o) {
    const base = new URL('../../data/teselas/', import.meta.url), j = async (f) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); };
    const [indice, vecinos] = await Promise.all([j('indice.json'), j('vecinos.json')]); return new Teselas({ ...o, base, indice, vecinos });
  }
  constructor({ base, indice, vecinos, urban, city, hf, manifest, renderer, camera, skyline, hitos, relevados, centro, formato, props, onPlano }) {
    if (indice.formato !== formato) throw new Error(`las teselas traen edificios en formato ${indice.formato} y centro.json en ${formato}`);
    Object.assign(this, { urban, hf, props, onPlano, vecinos, ops: 0, activas: new Map(), bloques: new Map(), enCurso: new Map(), montar: [], errores: [], registro: [], group: new THREE.Group() });
    this.lista = new Map(indice.vereda.map(([i, j, s]) => [i + '_' + j, { i, j, suelo: !!s, x0: i * LADO, z0: j * LADO }]));
    this.listaB = new Map(); for (const [i, j] of indice.cuadras) { const I = Math.floor(i / BLOQUE), J = Math.floor(j / BLOQUE), k = I + '_' + J; let b = this.listaB.get(k); if (!b) this.listaB.set(k, (b = { x0: I * BLOQUE * LADO, z0: J * BLOQUE * LADO, t: [] })); b.t.push([(j - J * BLOQUE) * BLOQUE + i - I * BLOQUE, i + '_' + j]); }
    this.fijas = urban.zonas.slice(); this.rects = this.fijas.map((u) => [u.x0, u.z0, u.x1, u.z1]); this.torres = skyline || []; this.hitos = hitos; this.relevados = relevados; this.centro = centro;
    for (const k of [...this.lista.keys()]) { const t = this.lista.get(k); if (this.rects.some((r) => t.x0 >= r[0] && t.z0 >= r[1] && t.x0 + LADO <= r[2] && t.z0 + LADO <= r[3])) this.lista.delete(k); } // enteras dentro del centro
    // Distancia de cada esquina a la orilla del corredor (la zona con alturas estimadas), para ralear los volúmenes lejanos.
    const dentro = (this.hay = new Set(indice.vereda.map(([i, j]) => i + '_' + j))), orilla = new Map(), de = (i, j) => { const k = i + ',' + j; if (!orilla.has(k)) { let m = 4; for (let b = -4; b < 4; b++) for (let a = -4; a < 4; a++) if (!dentro.has((i + a) + '_' + (j + b))) m = Math.min(m, Math.hypot(Math.max(a, 0, -a - 1), Math.max(b, 0, -b - 1))); orilla.set(k, m * LADO); } return orilla.get(k); };
    for (const b of this.listaB.values()) for (const t of b.t) if (dentro.has(t[1])) { const [i, j] = t[1].split('_').map(Number); t.push([de(i, j), de(i + 1, j), de(i, j + 1), de(i + 1, j + 1)]); }
    this._materiales(city); this._enlaza();
    this.obrero = new Worker(new URL('./obrero.js', import.meta.url), { type: 'module' });
    this.obrero.onmessage = ({ data }) => this._llega(data); this.obrero.onerror = (e) => this._falla('worker', e.message || 'no arrancó');
    this.obrero.postMessage({ tipo: 'inicia', datos: base.href, three: new URL('../../vendor/three.module.min.js', import.meta.url).href, urban: new URL('../urban.js', import.meta.url).href, manifest: { core: manifest.core }, banda: CORE_BLEND, formato });
    this._calienta(renderer, camera);
  }
  _falla(k, e) { this.errores.push(k + ': ' + e); console.warn('[teselas]', k, e); }

  // ---------- materiales ----------
  _materiales(city) {
    const [cerca, lejos] = this.fijas[0].mats, u0 = this.fijas[0].uniforms; this.U0 = u0;
    const frag = cambia(cerca.fragmentShader, 'void main() {', `uniform float uVe;\nvoid main() {\n  if (${RUIDO} >= uVe) discard;`);
    const mat = (m, f, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: m.vertexShader, fragmentShader: f, defines: { ...m.defines }, side: m.side });
    this.matsDe = (uniforms) => ({ fijas: [mat(cerca, cerca.fragmentShader, uniforms), mat(lejos, lejos.fragmentShader, uniforms)], funde: [mat(cerca, frag, uniforms), mat(lejos, frag, uniforms)] });
    const cm = city.mesh.material; this.cityU = city.uniforms;
    // Un volumen de este nivel desaparece a medida que aparece su tesela de cerca (uVer), con la trama complementaria. Va 0,2 % adelante en
    // profundidad: donde la altura nueva supera a la de una torre de hoy, la envuelve sin parpadear.
    this.bv = cambia(cambia(cm.vertexShader, 'void main() {', 'attribute float aT; uniform float uVer[16]; varying float vF;\nvoid main() {'), 'gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));', `vF = uVer[int(aT + 0.5)];
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w * 0.998)) * uLogF - 1.0) * gl_Position.w;
  if (vF >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    this.bf = cambia(cm.fragmentShader, 'void main() {', `uniform float uVe; varying float vF;\nvoid main() {\n  float tr = ${RUIDO}; if (tr < vF || tr >= uVe) discard;`);
    this.matBloque = (uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: this.bv, fragmentShader: this.bf, side: THREE.DoubleSide });
  }
  _calienta(renderer, camera) { // compila los shaders durante la carga, no en pleno vuelo
    const g = new THREE.BufferGeometry(), s = new THREE.Scene(); for (const [k, n] of [['position', 3], ['normal', 3], ['aA', 4], ['aB', 4], ['color', 3], ['aInfo', 3], ['aT', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
    const m = this.matsDe({ ...this.U0, uVe: { value: 1 } }); for (const q of [...m.fijas, ...m.funde, this.matBloque({ ...this.cityU, uAnchorRel: { value: new THREE.Vector3() }, uVe: { value: 1 }, uVer: { value: new Array(16).fill(0) } })]) s.add(new THREE.Mesh(g, q));
    const antes = new Set(renderer.info ? renderer.info.programs : []); renderer.compile(s, camera); this._molde = s; // se conserva: si se botan los materiales, three descarta el programa
    if (renderer.info) for (const p of renderer.info.programs) if (!antes.has(p)) p.getUniforms(); // espera el enlace acá; si no, el tirón llega con el primer dibujo
  }

  // ---------- la misma interfaz de UrbanSet, con las teselas adentro ----------
  _enlaza() {
    const U = this.urban, P = Object.getPrototypeOf(U), fijas = Object.assign(Object.create(P), { zonas: this.fijas }), M = (this.muros = crearMuros(Urban));
    for (const u of this.fijas) M.agrega(u);
    // Los choques de una tesela valen cuando están montadas ella y todas sus vecinas: en el borde nunca falta un muro.
    const lista = (x, z) => { const t = this.lista.get(Math.floor(x / LADO) + '_' + Math.floor(z / LADO)); return !t || this.completa(t); };
    U.collide = (x, z, y, r) => (lista(x, z) ? M.collide(x, z, y, r) : fijas.collide(x, z, y, r));
    U.vuela = (x, z, y, a, b, r) => (lista(x, z) && lista(a, b) ? M.vuela(x, z, y, a, b, r) : fijas.vuela(x, z, y, a, b, r));
    // UrbanSet recorre todas sus zonas en cada consulta; con 30 teselas eso encarece cada altura del terreno. Acá, las que alcanzan esa celda de 512 m.
    const celdas = new Map(), nada = [], caja = (u, f) => { const m = (u.asoma || 0) + 30; for (let j = Math.floor((u.z0 - m) / LADO); j <= Math.floor((u.z1 + m) / LADO); j++) for (let i = Math.floor((u.x0 - m) / LADO); i <= Math.floor((u.x1 + m) / LADO); i++) f(i * 4096 + j); };
    const pon = (this._pon = (u) => caja(u, (k) => celdas.set(k, [...(celdas.get(k) || nada), u]))), aca = (x, z) => celdas.get(Math.floor(x / LADO) * 4096 + Math.floor(z / LADO)) || nada; this.fijas.forEach(pon);
    this._saca = (u) => caja(u, (k) => { const l = celdas.get(k).filter((v) => v !== u); if (l.length) celdas.set(k, l); else celdas.delete(k); });
    U._en = (x, z) => { for (const u of aca(x, z)) if (u.dentro(x, z)) return u; return null; };
    U.fachada = (x, z, ancho) => { const u = U._en(x, z); if (u) return u.fachada(x, z, ancho); for (const v of aca(x, z)) { const f = v.fachada(x, z, ancho); if (f) return f; } return null; };
    U.edificioEn = (x, z) => { let m = null; for (const u of aca(x, z)) { const b = u.edificioEn(x, z); if (b && (!m || b.techo > m.techo)) m = b; } return m; };
    U.techo = (x, z) => { let m = -Infinity; for (const u of aca(x, z)) m = Math.max(m, u.techo(x, z)); return m; };
    U.libre = (x, z, r) => { for (const u of aca(x, z)) if (!u.libre(x, z, r)) return false; return true; };
    U.despeja = (c, x, y, z) => { for (const u of aca(x, z)) u.despeja(c, x, y, z); };
    U.tapa = (...a) => this._tapa(...a) || fijas.tapa(...a);
    U.filtraZona = (d) => fijas.filtraZona(d);
    U.update = (camera, elevation) => fijas.update(camera, elevation); // las teselas se actualizan en update(): de a una sombra por cuadro
    U.setSat = (s) => fijas.setSat(s);
    U.group.add(this.group);
    // Una casa de props.js sobra si su lugar lo ocupa un edificio de una tesela.
    this.ocupa = (x, z, L, W, rot) => { const c = Math.cos(rot) / 4, s = Math.sin(rot) / 4; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const px = x + c * a * L + s * b * W, pz = z - s * a * L + c * b * W; for (const u of aca(px, pz)) if (!this.fijas.includes(u) && u._edif(px - u.x0, pz - u.z0)) return true; } return false; };
    this.enTesela = (x, z) => { const t = this.activas.get(Math.floor(x / LADO) + '_' + Math.floor(z / LADO)); return !!t && t.u.conSuelo; };
  }
  // Lo mismo que Urban.tapa en cada tesela (mismas muestras cada 3 m), saltando los cuadros de 32 m donde ningún techo llega a la altura del rayo.
  _tapa(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, D = Math.hypot(dx, dz); if (D < 1) return false; const vx = Math.abs(dx) / D, vz = Math.abs(dz) / D;
    for (const { u } of this.activas.values()) {
      let t0 = 0, t1 = 1, fuera = false;
      for (let e = 0; e < 2; e++) {
        const o = e ? az : ax, d = e ? dz : dx, lo = e ? u.z0 : u.x0, hi = e ? u.z1 : u.x1; if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { fuera = true; break; } continue; }
        const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
      }
      if (fuera || t0 >= t1 || Math.min(ay + dy * t0, ay + dy * t1) >= u.cima) continue;
      for (let s = t0 * D + 2, fin = t1 * D - 12; s < fin; s += 3) {
        const t = s / D, y = ay + dy * t; if (dy > 0 && y > u.y0 + 135) break;
        const lx = ax + dx * t - u.x0, lz = az + dz * t - u.z0, i = Math.floor(lx / 32), j = Math.floor(lz / 32), h = u.cimas[Math.min(15, Math.max(0, j)) * 16 + Math.min(15, Math.max(0, i))];
        if (h <= y) { // hasta salir del cuadro, mientras el rayo siga por encima
          let q = Math.min(vx > 1e-6 ? (dx > 0 ? (i + 1) * 32 - lx : lx - i * 32) / vx : 1e9, vz > 1e-6 ? (dz > 0 ? (j + 1) * 32 - lz : lz - j * 32) / vz : 1e9); if (dy < 0) q = Math.min(q, ((y - h) * D) / -dy);
          s += 3 * Math.max(0, Math.floor(q / 3 - 1e-6)); continue;
        }
        const e = u._edif(lx, lz); if (e && u._techo(u.b[e - 1], lx, lz) > y) return true;
      }
    }
    return false;
  }
  completa(t) { for (let j = t.j - 1; j <= t.j + 1; j++) for (let i = t.i - 1; i <= t.i + 1; i++) { const k = i + '_' + j; if (this.lista.has(k) && !this.activas.has(k)) return false; } return true; }

  // ---------- pedidos ----------
  _reglas(x0, z0, x1, z1) {
    const d = 260, en = (x, z) => x > x0 - d && z > z0 - d && x < x1 + d && z < z1 + d, c = []; for (let k = 0; k < this.centro.length; k += 2) if (en(this.centro[k], this.centro[k + 1])) c.push(this.centro[k], this.centro[k + 1]);
    return { rects: this.rects.filter((r) => r[0] < x1 && r[1] < z1 && r[2] > x0 && r[3] > z0), centro: c, torres: this.torres.filter((t) => en(t[0], t[1])), hitos: this.hitos.filter((h) => en(h[0], h[1])), relevados: this.relevados.filter((h) => en(h[0], h[1])) };
  }
  _pide(tipo, clave, t, lado, extra) {
    const m = 420, r = [t.x0 - m, t.z0 - m, t.x0 + lado + m, t.z0 + lado + m], s = this.fijas[0].env.uSunDir.value; this.enCurso.set(tipo + clave, performance.now());
    this.obrero.postMessage({ tipo, clave, x0: t.x0, z0: t.z0, core: recorte(this.hf.core, ...r), ctx: recorte(this.hf.ctx, ...r), reglas: this._reglas(t.x0, t.z0, t.x0 + lado, t.z0 + lado), sol: [s.x, s.y, s.z], ...extra });
  }
  _llega(d) {
    if (d.tipo === 'listo') { this.listo = true; return; } if (d.tipo === 'error') return this._falla('worker', d.error);
    const id = d.tipo + d.clave; if (d.error) { this._falla(id, d.error); this.enCurso.set(id, Infinity); return; } // no se reintenta en esta sesión
    this.montar.push({ ...d, pedido: this.enCurso.get(id) });
  }

  // ---------- montaje ----------
  _malla(t, atributos, x0, y0, z0, mat) {
    const g = new THREE.BufferGeometry(), suelta = function () { this.array = new this.array.constructor(0); };
    for (const [k, a, n, norm] of atributos) { const b = new THREE.BufferAttribute(a, n, !!norm); b.onUpload(suelta); g.setAttribute(k, b); } // la copia de la CPU se suelta apenas sube
    g.setDrawRange(0, t.p.length / 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.c[0], t.c[1], t.c[2]), t.c[3]);
    const m = new THREE.Mesh(g, mat); m.position.set(x0, y0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m); return m;
  }
  _monta(d) {
    const { r, clave } = d, c = r.campos, u = Object.assign(Object.create(Urban.prototype), c), hf = this.hf; let bytes = 0;
    const tex = (a, w, h, f, t) => { bytes += a.byteLength; const x = new THREE.DataTexture(a, w, h, f, t); x.needsUpdate = true; return x; };
    Object.assign(u, { hf, env: this.fijas[0].env, sat: this.fijas[0].sat, group: this.group, trozos: [], arboles: [], sol: new THREE.Vector3(...(r.sol || [0, 0, 0])), tSol: performance.now() });
    if (u.conSuelo) u.dentro = function (x, z) { const c = Urban.prototype.dentro.call(this, x, z) ? this._capa(x - this.x0, z - this.z0) : 4; return c !== 4 && c !== 5; }; // áreas verdes y río: ahí manda el relieve
    if (!u.conSuelo) { u.dentro = () => false; u._capa = () => 0; } // en el cerro se sigue pisando el relieve
    u.fich = tex(r.fichas, r.fichas.length / 4 / r.nFichas, r.nFichas, THREE.RGBAFormat, THREE.FloatType);
    u.stex = tex(u.sdat, u.sx, u.sz, THREE.RGFormat, THREE.HalfFloatType); u.stex.minFilter = THREE.LinearMipmapLinearFilter; u.stex.magFilter = THREE.LinearFilter; u.stex.generateMipmaps = true;
    u.ve = { value: 0 }; const o = this.U0;
    u.uniforms = { ...o, uVe: u.ve, uSombra: { value: u.stex }, uFach: { value: u.fich }, uOrig: { value: new THREE.Vector2(u.x0, u.z0) }, uTam: { value: new THREE.Vector2(u.sx * 2, u.sz * 2) } };
    u.juego = this.matsDe(u.uniforms); u.mats = u.juego.funde;
    for (const t of r.trozos) { u.trozos.push(this._malla(t, [['position', t.p, 3], ['normal', t.n, 3], ['aA', t.a, 4], ['aB', t.b, 4]], u.x0, u.y0, u.z0, u.mats[1])); bytes += t.p.byteLength * 14 / 3; }
    const t = this.lista.get(clave), v = { ...t, clave, u, va: 0, meta: 1, bytes, cpu: u.edif.byteLength + (u.capa ? u.capa.byteLength : 0) + u.alt.byteLength * 2 + u.sdat.byteLength, cuenta: r.cuenta };
    this.activas.set(clave, v); this.urban.zonas.push(u); this._pon(u); this.muros.agrega(u); this.props.rehace(u.x0, u.z0, LADO); if (u.conSuelo) this._plano(clave, r.mapa); return v;
  }
  _montaBloque(d) {
    const { r, clave } = d, b = this.listaB.get(clave), v = { clave, x0: b.x0, z0: b.z0, t: b.t, va: 0, meta: 1, bytes: 0, cpu: 0, cuantos: r.cuantos, mallas: [], ve: { value: 0 }, ver: { value: new Array(16).fill(0) }, rel: { value: new THREE.Vector3() } };
    v.mat = this.matBloque({ ...this.cityU, uAnchorRel: v.rel, uVe: v.ve, uVer: v.ver }); v.y0 = r.y0 || 0;
    for (const t of r.trozos) { v.mallas.push(this._malla(t, [['position', t.p, 3], ['normal', t.n, 3, true], ['color', t.col, 3, true], ['aInfo', t.f, 3], ['aT', t.t, 1]], b.x0, v.y0, b.z0, v.mat)); v.bytes += t.p.byteLength * 31 / 12; }
    this.bloques.set(clave, v); return v;
  }
  _quita(v) {
    const u = v.u; this.activas.delete(v.clave); this.urban.zonas.splice(this.urban.zonas.indexOf(u), 1); this._saca(u); this.muros.quita(u); this.props.rehace(u.x0, u.z0, LADO); if (u.conSuelo) this._plano(v.clave, null);
    for (const m of u.trozos) { this.group.remove(m); m.geometry.dispose(); } u.fich.dispose(); u.stex.dispose(); for (const m of [...u.juego.fijas, ...u.juego.funde]) m.dispose();
  }
  _quitaBloque(v) { this.bloques.delete(v.clave); for (const m of v.mallas) { this.group.remove(m); m.geometry.dispose(); } v.mat.dispose(); }
  _plano(k, mapa) { const t = this.lista.get(k); this.onPlano({ n: ++this.ops, i: t.i, j: t.j, mapa }, t.x0 + LADO / 2, t.z0 + LADO / 2); }

  // ---------- cada cuadro ----------
  update(player, camera, dt, elevation) {
    const { x, z } = player, vx = player.vx || 0, vz = player.vz || 0, c = camera.position, dist = (t, l, px = x, pz = z) => Math.hypot(Math.max(t.x0 - px, 0, px - t.x0 - l), Math.max(t.z0 - pz, 0, pz - t.z0 - l)), LB = BLOQUE * LADO;
    // 1) a lo más un montaje por cuadro, lo cercano primero; lo que ya quedó lejos se bota
    this.montar.sort((a, b) => (a.tipo === 'tesela' ? 0 : 1) - (b.tipo === 'tesela' ? 0 : 1));
    const d = this.montar.shift();
    if (d) {
      const t0 = performance.now(), cerca = d.tipo === 'tesela', t = (cerca ? this.lista : this.listaB).get(d.clave), q = dist(t, cerca ? LADO : LB); this.enCurso.delete(d.tipo + d.clave);
      if (q < (cerca ? SUELTA : SUELTA_B)) { const v = cerca ? this._monta(d) : this._montaBloque(d), ahora = performance.now(); this.registro.push({ tipo: d.tipo, clave: d.clave, dist: Math.round(q), vel: Math.round(Math.hypot(vx, vz)), msMontar: +(ahora - t0).toFixed(2), msWorker: +d.r.ms.toFixed(1), msEspera: Math.round(ahora - d.pedido)  }); if (dt === 0) v.va = 1; }
    }
    // 2) pedidos: uno por cuadro y hasta 3 en curso, primero lo que el jugador va a alcanzar antes
    const vivos = [...this.enCurso.values()].filter((v) => v !== Infinity).length; let libres = this.listo ? 3 - vivos - (this.montar.length > 2 ? 3 : 0) : 0;
    if (libres > 0) {
      const w = [], ax = x + vx * 3, az = z + vz * 3;
      for (const [k, t] of this.lista) if (!this.activas.has(k) && !this.enCurso.has('tesela' + k)) { const q = Math.min(dist(t, LADO), dist(t, LADO, ax, az)); if (q < PIDE && dist(t, LADO) < SUELTA - 50) w.push([q, 'tesela', k, t]); }
      for (const [k, t] of this.listaB) if (!this.bloques.has(k) && !this.enCurso.has('bloque' + k)) { const q = dist(t, LB); if (q < PIDE_B) w.push([q + 300, 'bloque', k, t]); }
      w.sort((a, b) => a[0] - b[0]);
      for (const [, tipo, k, t] of w.slice(0, 1)) tipo === 'tesela' ? this._pide(tipo, k, t, LADO, { suelo: t.suelo, vecinas: Object.entries(this.vecinos[k] || {}).filter(([v]) => this.hay.has(v)) }) : this._pide(tipo, k, t, LB, { teselas: t.t });
    }
    // 3) fundidos y retiros (a lo más uno por cuadro)
    let quitado = false; const paso = dt / FUNDE, nada = Math.min(1, Math.max(0, (9 - elevation) / 11));
    for (const v of this.activas.values()) {
      if (dist(v, LADO) > SUELTA) v.meta = 0; else if (dist(v, LADO) < PIDE) v.meta = 1;
      if (v.va !== v.meta) v.va = v.meta ? Math.min(1, v.va + paso) : Math.max(0, v.va - paso);
      v.u.ve.value = v.va; v.u.mats = v.va >= 1 ? v.u.juego.fijas : v.u.juego.funde;
      if (!v.meta && v.va <= 0 && !quitado) { this._quita(v); quitado = true; }
    }
    for (const v of this.bloques.values()) {
      v.meta = dist(v, LB) > SUELTA_B ? 0 : 1; v.va = v.meta ? Math.min(1, v.va + paso) : Math.max(0, v.va - paso); v.ve.value = v.va; v.rel.value.set(v.x0 - c.x, v.y0 - c.y, v.z0 - c.z);
      for (const [k, t] of v.t) { const a = this.activas.get(t); v.ver.value[k] = a ? a.va : 0; }
      if (!v.meta && v.va <= 0 && !quitado) { this._quitaBloque(v); quitado = true; }
    }
    // 4) material según distancia, y a lo más un mapa de sombras por cuadro cuando el sol se movió
    this.U0.uNight.value = nada; const s = this.fijas[0].env.uSunDir.value, ahora = performance.now(); let peor = null;
    for (const { u } of this.activas.values()) {
      for (const m of u.trozos) { const g = m.geometry.boundingSphere, q = Math.hypot(u.x0 + g.center.x - c.x, u.y0 + g.center.y - c.y, u.z0 + g.center.z - c.z) - g.radius; m.material = u.mats[q < 330 ? 0 : 1]; }
      if (u.sol.angleTo(s) > 0.012 && ahora - u.tSol > 700 && (!peor || u.tSol < peor.tSol)) peor = u;
    }
    if (peor) { peor.sol.copy(s); peor.tSol = ahora; peor._sombras(s); }
  }
  get estado() {
    let gpu = 0, cpu = 0; for (const v of [...this.activas.values(), ...this.bloques.values()]) { gpu += v.bytes; cpu += v.cpu; }
    const suma = (k) => [...this.activas.values()].reduce((s, v) => s + v.cuenta[k], 0);
    return { teselas: this.activas.size, bloques: this.bloques.size, enCurso: this.enCurso.size, porMontar: this.montar.length, gpuMB: +(gpu / 1e6).toFixed(1), cpuMB: +(cpu / 1e6).toFixed(1), dibujados: suma('dibujados'), soloChoque: suma('solo_choque'), casasDeHoy: suma('hoy'), subeTorre: suma('sube_torre'), volumenesLejos: [...this.bloques.values()].reduce((s, v) => s + v.cuantos, 0), errores: this.errores };
  }
  quieto() { return this.listo && !this.montar.length && ![...this.enCurso.values()].some((v) => v !== Infinity) && [...this.activas.values(), ...this.bloques.values()].every((v) => v.va === v.meta); }
}
