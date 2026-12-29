// Se evalúa en la página: un estudio con fondo liso donde posar gente con la misma luz del juego.
window.__estudio = {
  async prepara() {
    const J = window.__juego, V = J.vida, THREE = await import('/vendor/three/three.module.js').catch(() => null);
    for (let i = 0; i < 20; i++) { J.frame(); await new Promise((r) => setTimeout(r, 30)); }
    J.env.setHour(11); for (let i = 0; i < 3; i++) J.frame();
    this.J = J; this.V = V;
  },
  persona(o) {
    const V = this.V, s = o.s;
    const g = { x: V.gente[0]?.x ?? this.J.player.x, z: V.gente[0]?.z ?? this.J.player.z, y: 0, s, yaw: 0, dir: 0, ciclo: 0, v: 0, fase: 0, pres: 1, sol: 1, para: 0, paso: 1.3, r: () => 0.5, mujer: o.mujer, nino: o.nino, alto: o.alto, ancho: o.ancho };
    const g0 = V.gente; V.gente = []; V.viva.viste(g); V.gente = g0;
    if (o.oficio === false) { g.q.rol = null; g.q.bici = false; g.q.casco = false; }
    if (o.q) Object.assign(g.q, o.q);
    g.est = null; g.para = 0; return g;
  },
  // lista: [{g, x, z, yaw, fase, ciclo, v}] en metros respecto del centro; cam: [x,y,z] y mira [x,y,z]
  foto(lista, cam, mira, fov, w, h, fondo = 0x8d9296) {
    const J = this.J, V = this.V, viva = V.viva, c = J.camera, R = J.renderer;
    const oculto = []; J.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { if (o !== viva.mesh && o.visible) { o.visible = false; oculto.push(o); } } });
    const vis = [], p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov, a0 = c.aspect, bg = J.scene.background;
    for (let o = viva.mesh; o; o = o.parent) { vis.push([o, o.visible]); o.visible = true; }
    R.setPixelRatio(1); R.setSize(w, h, false); c.fov = fov; c.aspect = w / h; c.updateProjectionMatrix();
    const X = J.player.x, Z = J.player.z, Y = J.hf.height(X, Z) + 40; // en el aire, para que no haya sombras de nada
    c.position.set(X + cam[0], Y + cam[1], Z + cam[2]); c.lookAt(X + mira[0], Y + mira[1], Z + mira[2]); c.updateMatrixWorld();
    J.scene.background = new c.position.constructor(); const Col = J.scene.fog?.color?.constructor; 
    viva.empieza(0, 1e7, 1e7);
    for (const e of lista) { const g = e.g; g.yaw = e.yaw || 0; g.ciclo = e.ciclo || 0; g.v = e.v || 0; g.est = e.est || null; g.fase2 = 1; g.mano = e.mano || 0;
      const x = e.x - cam[0], y = (e.y || 0) - cam[1], z = e.z - cam[2]; viva.pon(g, x, y, z, Math.hypot(x, y + 0.9, z), 1, e.fase || 0); }
    viva.cierra(); viva.mesh.visible = true;
    J.scene.background = null; const antes = R.getClearColor(c.position.clone()).clone?.(); R.setClearColor(fondo, 1);
    R.setRenderTarget(null); R.render(J.scene, c);
    const url = R.domElement.toDataURL('image/png');
    for (const o of oculto) o.visible = true; for (const [o, v] of vis) o.visible = v; J.scene.background = bg; c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.aspect = a0; c.updateProjectionMatrix();
    return url;
  },
  async lamina(tiles, cols, tw, th) {
    const cv = document.createElement('canvas'); cv.width = cols * tw; cv.height = Math.ceil(tiles.length / cols) * th; const x = cv.getContext('2d');
    for (let i = 0; i < tiles.length; i++) { const im = new Image(); im.src = tiles[i]; await im.decode(); x.drawImage(im, (i % cols) * tw, Math.floor(i / cols) * th); }
    return cv.toDataURL('image/jpeg', 0.86);
  },
  // 24 personas fijas: mitad mujeres, dos niños, dos mayores, contexturas y oficios
  elenco() {
    const L = [];
    for (let i = 0; i < 24; i++) {
      const mujer = i % 2 === 1, nino = i === 10 || i === 21, alto = nino ? 0.68 + (i % 3) * 0.04 : (mujer ? 0.945 : 1.0) + ((i * 37) % 11 - 5) * 0.011, ancho = [0.93, 1.0, 1.08, 0.96, 1.18, 1.02][i % 6];
      L.push({ s: 1000003 + i * 7919, mujer, nino, alto, ancho: nino ? 0.92 : ancho });
    }
    return L.map((o) => this.persona(o));
  },
};
