// Sombras de casas, árboles, muros y edificios cerca de la cámara, en toda la región.
//
// Todo se dibuja una vez desde arriba en un mapa de alturas (los mismos árboles y casas que se ven, con sus mismos búferes).
// De ese mapa sale otro que dice, para cada punto, hasta qué altura llega la sombra que le cae: se corre hacia el sol en
// saltos de 1, 2, 4, 8… texeles, así con 8 pasadas alcanza una sombra de 128 m. Cada sombreador lo lee con sombraDe()
// (shaders.js), que sirve igual para el suelo, un muro o un auto. No se rehace por cuadro: solo al caminar unos metros,
// al moverse el sol o al llegar casas nuevas.
import * as THREE from 'three';

const FONDO = -200;              // donde no hay nada que haga sombra (m, bajo la altura cero del mapa)
const TIPOS = { 3: 'arbolFar', 5: null, 6: 'altoFar', 8: null, 9: null }; // tipos de props.js que hacen sombra; con nombre, usan la malla de lejos

// Lo último del vértice: en vez de ir a la pantalla, va al mapa visto desde arriba.
const VERT_FIN = /* glsl */ `
  vec3 wm = wp;
  #if TYPE == 8 // cierros: los de barrotes dejan pasar el sol; los demás, con su alto y un texel de grueso
    float tk = floor(iSV.y), topeC = tk < 0.5 || (tk > 2.5 && tk < 3.5) || (tk > 6.5 && tk < 7.5) ? -1.0 : tk > 5.5 && tk < 6.5 ? 0.7 : tk > 8.5 ? 1.1 : 2.0;
    if ((tk < 0.5 || tk > 2.5 && tk < 3.5 || tk > 5.5 && tk < 6.5) && fract(iSV.y) < 0.998 && fract(fract(iSV.y) * 500.0) > 0.5) topeC = 2.0; // reja tapada por detrás (cierros.js)
    wm.y = min(wm.y, iPR.y + topeC); wm.xz += vN.xz * uGrueso;
  #endif
  vAltura = wm.y - uCero; vSobre = max(0.0, wm.y - iPR.y); vHoja = (TYPE == 3 || TYPE == 6) ? step(0.5, uv.x) : 0.0;
  gl_Position = vec4((wm.xz + uAnchor - uCentro) / uMedio, clamp(-vAltura / 500.0, -1.0, 1.0), 1.0);
}`;
const FRAG_ALTO = /* glsl */ `
varying float vAltura, vSobre, vHoja;
void main() { gl_FragColor = vec4(vAltura, vSobre * (vHoja > 0.5 ? 0.6 : 1.0), vHoja, 1.0); }`;
const VERT_MALLA = /* glsl */ `
uniform vec2 uCentro; uniform float uMedio, uCero; varying float vAltura, vSobre, vHoja;
#ifdef ORI
attribute vec2 aOri;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  #ifdef ORI
  p.xz += aOri; // juntas.js
  #endif
  vec3 w = (modelMatrix * p).xyz; vAltura = w.y - uCero; vSobre = 8.0; vHoja = 0.0;
  gl_Position = vec4((w.xz - uCentro) / uMedio, clamp(-vAltura / 500.0, -1.0, 1.0), 1.0);
}`;
const VERT_PANTALLA = 'varying vec2 vQ; void main() { vQ = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Primera pasada: el vecino hacia el sol (uno mismo no cuenta). Las siguientes: lo ya sabido, o lo que sabe quien está más allá.
const FRAG_CORRE = /* glsl */ `
varying vec2 vQ; uniform sampler2D uDe; uniform vec2 uSalto; uniform float uBaja, uPrimera, uUltima, uLado; uniform vec2 uEsquina;
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec4 a = textureLod(uDe, vQ, 0.0); vec2 q = vQ + uSalto;
  vec4 b = all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0))) ? textureLod(uDe, q, 0.0) : vec4(${FONDO.toFixed(1)}); b.r -= uBaja;
  if (uPrimera > 0.5) a.r = ${FONDO.toFixed(1)};
  float hoja = b.r > a.r ? b.b : a.b; // ¿la sombra que manda es de una copa?
  if (uUltima > 0.5) { // entre las hojas se cuela luz: manchas de medio metro, siempre las mismas en cada lugar
    vec2 m = uEsquina + vQ * uLado; float k = ruido(m * 0.9) * 0.6 + ruido(m * 2.1 + 7.3) * 0.4; hoja *= 0.12 + 0.75 * smoothstep(0.52, 0.72, k);
  }
  gl_FragColor = vec4(max(a.r, b.r), a.g, hoja, 1.0);
}`;

export class Sombras {
  // Hace falta poder dibujar en texturas de 16 bits con decimales.
  static puede(renderer) { const e = renderer.extensions; return !!(e.get('EXT_color_buffer_float') || e.get('EXT_color_buffer_half_float')); }
  // lado: metros que cubre el mapa; n: texeles por lado
  constructor({ env, props, city, conjuntos, lado = 512, n = 1024 }) {
    Object.assign(this, { env, props, city, conjuntos, lado, n }); this.cx = this.cz = NaN; this.t = -1e9; this.firma = ''; this.sol = new THREE.Vector3(); this.rehechas = this.cuadros = 0;
    const rt = (depthBuffer, mips) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.alto = rt(true, false); this.ida = [rt(false, false), rt(false, false)]; this.listo = rt(false, true);
    this.u = { uCentro: { value: new THREE.Vector2() }, uMedio: { value: lado / 2 }, uCero: { value: 0 }, uGrueso: { value: 0.55 * lado / n } };
    this.cam = new THREE.Camera(); this.escena = new THREE.Group(); this.mallas = [];
    for (const [i, lejos] of Object.entries(TIPOS)) {
      const t = props.types[i], base = t.lods[0].mesh.material, fin = base.vertexShader.lastIndexOf('gl_Position = logDepth(');
      if (fin < 0) throw new Error('sombras: cambió el final del vértice de props.js');
      const hace = (defines) => new THREE.ShaderMaterial({ uniforms: { ...t.uniforms, ...this.u }, defines: { ...defines }, side: THREE.DoubleSide, fragmentShader: FRAG_ALTO,
        vertexShader: 'uniform vec2 uCentro; uniform float uMedio, uCero, uGrueso; varying float vAltura, vSobre, vHoja;\n' + base.vertexShader.slice(0, fin) + VERT_FIN }), mat = hace(base.defines), mat2 = t.c2 ? hace({ ...base.defines, CASAS2: 1 }) : null; // las casas con ficha llevan su propia pendiente de techo
      t.lods.forEach((l) => { // mismos búferes de instancias; la copa, con la malla barata
        const o = l.mesh.geometry, m = (lejos && t.lods[1] ? t.lods[1].mesh.geometry : o), g = new THREE.InstancedBufferGeometry();
        for (const k of Object.keys(m.attributes)) if (!m.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, m.attributes[k]);
        for (const k of Object.keys(o.attributes)) if (o.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, o.attributes[k]);
        g.setIndex(m.index); g.instanceCount = 0; const q = new THREE.Mesh(g, t.c2?.includes(l) ? mat2 : mat); q.frustumCulled = false; this.escena.add(q); this.mallas.push([q, o]);
      });
    }
    this.matMalla = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT_MALLA, fragmentShader: FRAG_ALTO, side: THREE.DoubleSide });
    this.matOri = this.matMalla.clone(); this.matOri.uniforms = this.u; this.matOri.defines = { ORI: 1 };
    this.corre = new THREE.ShaderMaterial({ uniforms: { uDe: { value: null }, uSalto: { value: new THREE.Vector2() }, uBaja: { value: 0 }, uPrimera: { value: 0 }, uUltima: { value: 0 }, uLado: { value: lado }, uEsquina: { value: new THREE.Vector2() } }, vertexShader: VERT_PANTALLA, fragmentShader: FRAG_CORRE, depthTest: false, depthWrite: false });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.pantalla = new THREE.Mesh(g, this.corre); this.pantalla.frustumCulled = false;
    env.uSomb.value = this.listo.texture;
  }
  // Compila sus sombreadores de antemano. Se hace con su textura puesta: three.js guarda un programa distinto para cada clase de destino.
  previa(renderer) {
    const antes = renderer.getRenderTarget(), m = new THREE.Group(); m.add(new THREE.Mesh(this.pantalla.geometry, this.matMalla), new THREE.InstancedMesh(this.pantalla.geometry, this.matMalla, 1), new THREE.InstancedMesh(this.pantalla.geometry, this.matOri, 1));
    renderer.setRenderTarget(this.alto); const p = [renderer.compileAsync(this.escena, this.cam), renderer.compileAsync(m, this.cam), renderer.compileAsync(this.pantalla, this.cam)]; renderer.setRenderTarget(antes); return Promise.all(p);
  }
  apaga() { this.env.uSombR.value.z = 0; this.cx = NaN; this.obra = null; }
  update(renderer, camera) {
    this.cuadros++;
    if (this.obra) { if (this.obra.next().done) this.obra = null; return; } // un paso por cuadro; mientras, sirve el mapa anterior
    const s = this.env.uSunDir.value, c = camera.position, R = this.env.uSombR.value; if (s.y < 0.035) { if (R.z) this.apaga(); return; }
    const d = Math.hypot(c.x - this.cx, c.z - this.cz), now = performance.now(); let firma = this.conjuntos ? this.conjuntos.version : 0;
    for (const i in TIPOS) { const t = this.props.types[i]; firma = (firma * 31 + t.lods.reduce((a, l) => a + l.n, 0) + (t.cx || 0) * 7 + (t.cz || 0) * 13) % 1e12; }
    if (d < this.lado * 0.06 && firma === this.firma && this.sol.angleTo(s) < 0.006) return;
    const salto = !(d < this.lado * 0.3); if (!salto && (this.cuadros < 20 || now - this.t < (d < this.lado * 0.06 ? 900 : 350))) return; // a lo más 3 de cada 20 cuadros: en un equipo lento no se come la fluidez
    this.t = now; this.cuadros = 0; this.firma = firma; this.sol.copy(s); this.rehechas++;
    const obra = this._hace(renderer, c, this.sol); if (salto) while (!obra.next().done); else { obra.next(); this.obra = obra; } // recién llegado: de una vez
  }
  // Torres y edificios altos de alrededor: la malla de la ciudad es una sola y trae las 13.500; aquí van solo las de cerca.
  _torres(x, z) {
    const g = this.city && this.city.mesh.geometry.attributes.position; if (!g) return; const P = g.array, G = 256, llave = (a, b) => (a + 4096) * 65536 + b + 4096, ox = this.city.ax, oz = this.city.az;
    if (!this.celdas) { // triángulos por celda, en tandas seguidas
      this.celdas = new Map(); let k0 = null, l = null;
      for (let i = 0; i < P.length; i += 9) { const k = llave(Math.floor(P[i] / G), Math.floor(P[i + 2] / G)); if (k === k0 && l[l.length - 1] === i) { l[l.length - 1] = i + 9; continue; } l = this.celdas.get(k); if (!l) this.celdas.set(k, (l = [])); l.push(i, i + 9); k0 = k; }
      const q = new THREE.BufferGeometry(); this.cerca = new THREE.Mesh(q, this.matMalla); this.cerca.frustumCulled = false; this.cerca.position.set(ox, 0, oz); this.cerca.updateMatrixWorld(); this.donde = '';
    }
    const m = this.lado / 2, a0 = Math.floor((x - ox - m) / G), a1 = Math.floor((x - ox + m) / G), b0 = Math.floor((z - oz - m) / G), b1 = Math.floor((z - oz + m) / G), donde = [a0, a1, b0, b1].join(); if (donde === this.donde) return; this.donde = donde;
    const L = []; let n = 0; for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const l = this.celdas.get(llave(a, b)); if (l) for (let i = 0; i < l.length; i += 2) { L.push(l[i], l[i + 1]); n += l[i + 1] - l[i]; } }
    const o = new Float32Array(n); let p = 0; for (let i = 0; i < L.length; i += 2) { o.set(P.subarray(L[i], L[i + 1]), p); p += L[i + 1] - L[i]; }
    this.cerca.geometry.dispose(); this.cerca.geometry = new THREE.BufferGeometry(); this.cerca.geometry.setAttribute('position', new THREE.BufferAttribute(o, 3)); this.cerca.visible = n > 0;
  }
  // En tres pasos: alturas, primera mitad del corrimiento, y la otra mitad con la entrega.
  *_hace(renderer, c, s) {
    const paso = this.lado / this.n, gl = renderer.getContext(), u = this.u, R = this.env.uSombR.value;
    const con = (f) => { const antes = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; f(); renderer.setRenderTarget(antes); renderer.autoClear = auto; };
    const cx = (this.cx = Math.round(c.x / paso) * paso), cz = (this.cz = Math.round(c.z / paso) * paso), cero = this.props.hf.height(c.x, c.z); // encajado en la grilla: al caminar los bordes no tiritan
    u.uCentro.value.set(cx, cz); u.uCero.value = cero; this._torres(cx, cz);
    con(() => {
      renderer.setRenderTarget(this.alto); renderer.state.buffers.depth.setMask(true); renderer.state.buffers.color.setMask(true);
      gl.clearBufferfv(gl.COLOR, 0, [FONDO, 0, 0, 1]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      for (const [m, o] of this.mallas) { m.geometry.instanceCount = o.instanceCount; m.visible = o.instanceCount > 0; }
      renderer.render(this.escena, this.cam); if (this.cerca && this.cerca.visible) renderer.render(this.cerca, this.cam);
      const g = this.conjuntos && this.conjuntos.group; if (!g) return;
      const cambio = []; g.traverseVisible((m) => { if (m.isMesh) { cambio.push([m, m.material, m.frustumCulled]); m.material = m.geometry.attributes.aOri ? this.matOri : this.matMalla; m.frustumCulled = false; } });
      renderer.render(g, this.cam); for (const [m, mat, fc] of cambio) { m.material = mat; m.frustumCulled = fc; }
    });
    yield 1;
    const h = Math.hypot(s.x, s.z) || 1e-4, dx = s.x / h, dz = s.z / h, tan = s.y / h, q = this.corre.uniforms; let de = this.alto;
    const N = Math.ceil(Math.log2(Math.min(this.n / 4, 130 / paso))) + 1; // hasta unos 128 m de sombra
    const pasada = (k) => {
      const salto = k ? 2 ** (k - 1) : 1, a = k === N ? this.listo : this.ida[k & 1];
      q.uDe.value = de.texture; q.uSalto.value.set((dx * salto) / this.n, (dz * salto) / this.n); q.uBaja.value = salto * paso * tan; q.uPrimera.value = k ? 0 : 1; q.uUltima.value = k === N ? 1 : 0;
      q.uEsquina.value.set(cx - this.lado / 2, cz - this.lado / 2); renderer.setRenderTarget(a); renderer.render(this.pantalla, this.cam); de = a;
    };
    const medio = Math.ceil(N / 2); con(() => { for (let k = 0; k < medio; k++) pasada(k); });
    yield 2;
    con(() => { for (let k = medio; k <= N; k++) pasada(k); });
    R.set(cx - this.lado / 2, cz - this.lado / 2, 1 / this.lado, cero);
  }
}
