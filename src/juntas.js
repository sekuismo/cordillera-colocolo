// Juntar para dibujar: cada malla es una orden de dibujo que el procesador prepara en cada cuadro, y los conjuntos traían
// cientos (una por tipo de casa y manzana, una por edificio con ficha). Aquí van juntas las que comparten sombreador:
//   Instancias: la misma pieza repetida en muchas manzanas (casas, cajas de torres) → una malla instanciada.
//   Bolsa: edificios distintos entre sí (fichas) → los vértices en un solo búfer, y el índice lista los que se ven.
// Se junta por cuadros del mapa, para seguir descartando lo que queda fuera de la vista. Cada cosa guarda su posición
// como antes, respecto de su conjunto, y el vértice suma `aOri` (x, z): el conjunto respecto del centro del cuadro.
import * as THREE from 'three';

const DOS = (n) => 2 ** Math.ceil(Math.log2(Math.max(16, n)));

// Firma del contenido de una geometría: dos tipos de casa con piezas iguales se dibujan juntos.
export function firma(g) {
  if (g.userData.firma) return g.userData.firma;
  let s = '';
  for (const k of Object.keys(g.attributes).sort()) {
    const u = new Uint32Array(g.attributes[k].array.buffer, g.attributes[k].array.byteOffset, g.attributes[k].array.length);
    let a = 2166136261, b = 5381;
    for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = (Math.imul(b, 33) + u[i]) | 0; }
    s += `${k}${u.length}:${a >>> 0}.${b >>> 0};`;
  }
  return (g.userData.firma = s);
}

const esfera = (mesh, lista) => { // que abarque lo que hay dentro
  const b = new THREE.Box3(), v = new THREE.Vector3();
  for (const q of lista) { const r = q.radio; b.expandByPoint(v.set(q.x - r, q.y - r, q.z - r)); b.expandByPoint(v.set(q.x + r, q.y + r, q.z + r)); }
  b.getBoundingSphere((mesh.boundingSphere ||= new THREE.Sphere()));
  mesh.geometry.boundingSphere = mesh.boundingSphere;
};

// Un item es { visible, n, m (n × 16), datos: { atributo: Float32Array }, ox, oz }; se prende y se apaga con `visible`.
export class Instancias {
  constructor(padre, x0, z0, base, material) {
    Object.assign(this, { padre, x0, z0, material }); this.base = base.clone(); this.items = []; this.cabe = 0; this.mesh = null; this.sucia = true;
  }
  pon(item) {
    item.junta = this; item.vio = null; this.items.push(item); this.sucia = true;
    // La esfera del item: el centro de sus instancias y hasta dónde llegan.
    const c = new THREE.Vector3(), b = new THREE.Box3();
    for (let i = 0; i < item.n; i++) b.expandByPoint(c.set(item.m[i * 16 + 12], item.m[i * 16 + 13], item.m[i * 16 + 14]));
    b.getCenter(c); if (!this.base.boundingSphere) this.base.computeBoundingSphere();
    let escala = 1; for (let i = 0; i < item.n * 16; i += 16) for (let k = 0; k < 12; k += 4) escala = Math.max(escala, Math.hypot(item.m[i + k], item.m[i + k + 1], item.m[i + k + 2]));
    item.x = c.x + item.ox - this.x0; item.y = c.y; item.z = c.z + item.oz - this.z0;
    item.radio = b.getSize(new THREE.Vector3()).length() / 2 + (this.base.boundingSphere.center.length() + this.base.boundingSphere.radius) * escala;
  }
  saca(item) { const i = this.items.indexOf(item); if (i >= 0) { this.items.splice(i, 1); this.sucia = true; } }
  _malla(n) {
    this._suelta();
    this.cabe = DOS(n);
    const g = new THREE.BufferGeometry(), poner = (k, ancho) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(this.cabe * ancho), ancho));
    for (const k in this.base.attributes) if (!this.base.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, this.base.attributes[k]);
    g.setIndex(this.base.index);
    for (const k in this.items[0].datos) poner(k, this.items[0].datos[k].length / this.items[0].n);
    poner('aOri', 2);
    this.mesh = new THREE.InstancedMesh(g, this.material, this.cabe);
    this.mesh.position.set(this.x0, 0, this.z0); this.padre.add(this.mesh);
  }
  _suelta() { if (this.mesh) { this.padre.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh = null; } }
  dispose() { this._suelta(); }
  actualiza() {
    const L = this.items;
    for (let i = 0; i < L.length && !this.sucia; i++) if (L[i].vio !== L[i].visible) this.sucia = true;
    if (!this.sucia) return false;
    this.sucia = false;
    let n = 0; for (const q of L) { q.vio = q.visible; if (q.visible) n += q.n; }
    if (!n) { if (this.mesh) this.mesh.visible = false; return true; }
    if (!this.mesh || n > this.cabe) this._malla(n);
    const g = this.mesh.geometry, M = this.mesh.instanceMatrix.array, O = g.attributes.aOri.array;
    let k = 0; const vistos = [];
    for (const q of L) {
      if (!q.visible) continue;
      vistos.push(q);
      M.set(q.m, k * 16);
      for (const d in q.datos) g.attributes[d].array.set(q.datos[d], k * g.attributes[d].itemSize);
      for (let i = 0; i < q.n; i++, k++) { O[k * 2] = q.ox - this.x0; O[k * 2 + 1] = q.oz - this.z0; }
    }
    this.mesh.count = n; this.mesh.visible = true;
    for (const a of [this.mesh.instanceMatrix, ...Object.values(g.attributes).filter((a) => a.isInstancedBufferAttribute)]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    esfera(this.mesh, vistos);
    return true;
  }
}

const ATRIBUTOS = [['position', 'pos', 3], ['normal', 'nrm', 3], ['color', 'col', 3], ['aLuz', 'luz', 1], ['aOri', null, 2]];
const VERTICE = [0, 1, 2, 5]; // cada cara de Pieza viene como a b c, a c d: basta guardar a, b, c, d

// Los vértices quedan en su sitio mientras su conjunto esté cargado; al soltarlo, el hueco se reusa.
export class Bolsa {
  constructor(padre, x0, z0, material) {
    Object.assign(this, { padre, x0, z0, material }); this.items = []; this.libres = []; this.fin = 0; this.cabe = 0; this.mesh = null; this.sucia = true;
  }
  _reserva(n) {
    const h = this.libres.findIndex((q) => q.n >= n);
    if (h >= 0) { const q = this.libres[h], en = q.en; q.en += n; q.n -= n; if (!q.n) this.libres.splice(h, 1); return en; }
    const en = this.fin; this.fin += n; if (this.fin > this.cabe) this._crece(this.fin); return en;
  }
  _crece(n) {
    this.cabe = Math.ceil(Math.max(n, this.cabe * 1.1) / 1024) * 1024; // poca holgura: es memoria
    const g = new THREE.BufferGeometry(), antes = this.mesh?.geometry;
    for (const [k, , ancho] of ATRIBUTOS) { const a = new Float32Array(this.cabe * ancho); if (antes) a.set(antes.attributes[k].array); g.setAttribute(k, new THREE.BufferAttribute(a, ancho)); }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.cabe * 1.5), 1)); g.setDrawRange(0, 0);
    if (antes) { this.mesh.geometry = g; antes.dispose(); return; }
    this.mesh = new THREE.InstancedMesh(g, this.material, 1); this.mesh.setMatrixAt(0, new THREE.Matrix4());
    this.mesh.position.set(this.x0, 0, this.z0); this.padre.add(this.mesh);
  }
  // Agrega las caras de una Pieza, con coordenadas relativas a (ox, oz). Devuelve su item: se prende y se apaga con `visible`.
  pon(pieza, ox, oz, visible) {
    const nv = (pieza.luz.n / 6) * 4, en = this._reserva(nv), g = this.mesh.geometry, caja = new THREE.Box3(), v = new THREE.Vector3();
    const o = [ox - this.x0, oz - this.z0];
    for (const [k, de, ancho] of ATRIBUTOS) {
      const a = g.attributes[k], A = a.array, D = de && pieza[de].a;
      for (let i = 0, j = en * ancho; i < nv; i++) { const s = Math.floor(i / 4) * 6 + VERTICE[i % 4]; for (let c = 0; c < ancho; c++) A[j++] = de ? D[s * ancho + c] : o[c]; }
      a.addUpdateRange(en * ancho, nv * ancho); a.needsUpdate = true;
    }
    for (let i = en * 3; i < (en + nv) * 3; i += 3) caja.expandByPoint(v.fromArray(g.attributes.position.array, i));
    caja.getCenter(v);
    const item = { visible, vio: null, en, nv, junta: this, x: v.x + o[0], y: v.y, z: v.z + o[1], radio: caja.getSize(new THREE.Vector3()).length() / 2 };
    this.items.push(item); this.sucia = true;
    return item;
  }
  saca(item) {
    const i = this.items.indexOf(item); if (i < 0) return;
    this.items.splice(i, 1); this.sucia = true;
    this.libres.push({ en: item.en, n: item.nv }); this.libres.sort((a, b) => a.en - b.en);
    for (let k = this.libres.length - 1; k > 0; k--) { const a = this.libres[k - 1], b = this.libres[k]; if (a.en + a.n === b.en) { a.n += b.n; this.libres.splice(k, 1); } }
  }
  dispose() { if (this.mesh) { this.padre.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh = null; } this.cabe = this.fin = 0; this.libres = []; }
  actualiza() {
    const L = this.items;
    for (let i = 0; i < L.length && !this.sucia; i++) if (L[i].vio !== L[i].visible) this.sucia = true;
    if (!this.sucia) return false;
    this.sucia = false;
    if (!this.mesh) return true;
    const g = this.mesh.geometry, ix = g.index.array, vistos = [];
    let n = 0;
    for (const q of L) {
      q.vio = q.visible; if (!q.visible) continue;
      vistos.push(q);
      for (let a = q.en; a < q.en + q.nv; a += 4) { ix[n++] = a; ix[n++] = a + 1; ix[n++] = a + 2; ix[n++] = a; ix[n++] = a + 2; ix[n++] = a + 3; }
    }
    g.setDrawRange(0, n); this.mesh.visible = n > 0;
    if (n) { g.index.clearUpdateRanges(); g.index.addUpdateRange(0, n); g.index.needsUpdate = true; esfera(this.mesh, vistos); }
    return true;
  }
}
