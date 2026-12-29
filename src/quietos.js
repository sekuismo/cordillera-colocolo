// La mayoría de los objetos del juego no se mueve nunca, pero three.js vuelve a calcular la matriz de cada uno en cada cuadro
// (son más de 1.500). Aquí se recuerda con qué posición, giro y escala se calculó, y si no cambió nada, no se repite.
import * as THREE from 'three';

export function quietos() {
  const O = THREE.Object3D.prototype, arma = O.updateMatrix;
  O.updateMatrix = function () {
    const p = this.position, q = this.quaternion, s = this.scale, c = this._quieto;
    if (c && c[0] === p.x && c[1] === p.y && c[2] === p.z && c[3] === q.x && c[4] === q.y && c[5] === q.z && c[6] === q.w && c[7] === s.x && c[8] === s.y && c[9] === s.z && this._padre === this.parent) return;
    const n = c || (this._quieto = new Float64Array(10));
    n[0] = p.x; n[1] = p.y; n[2] = p.z; n[3] = q.x; n[4] = q.y; n[5] = q.z; n[6] = q.w; n[7] = s.x; n[8] = s.y; n[9] = s.z; this._padre = this.parent;
    arma.call(this);
  };
}
