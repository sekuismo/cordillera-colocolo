// Lo que corre dentro del juego (lo inyecta medir.mjs). Todo cuelga de window.__medir.
(() => {
  const J = window.__juego, px1 = new Uint8Array(4);
  let W, H, gl, mats = {}, ciudadBase = null;
  const idle = { move: { x: 0, y: 0 }, boost: false, lastLook: -10, pointers: new Map() };

  // Cuenta lecturas de textura: cada llamada suma 1 y el píxel escribe el total en rojo (verde = 1 marca los píxeles del objeto).
  const contador = (frag) => {
    const funcs = { texture: 'a, b', textureGrad: 'a, b, c, d', textureLod: 'a, b, c', texelFetch: 'a, b, c' };
    const macros = Object.entries(funcs).map(([f, a]) => `#define ${f}(${a}) (nTex += 1.0, ${f}(${a}))`).join('\n');
    return `float nTex = 0.0;\n${macros}\n` + frag.replace('#include <tonemapping_fragment>', 'gl_FragColor = vec4(nTex / 255.0, 1.0, 0.0, 1.0);').replace('#include <colorspace_fragment>', '');
  };

  async function prepara(w, h, fotoFalsa) {
    W = w; H = h; J.renderer.setAnimationLoop(null); gl = J.renderer.getContext();
    J.start(); J.ui.info = false; J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false;
    if (fotoFalsa) await ponFotoFalsa();
    const [a, b] = await Promise.all(['base', 'nuevo'].map(async (v) => ({
      terreno: (await import(`/__${v}/src/shaders.js`)).TERRAIN_FRAG,
      centro: (await import(`/__${v}/src/urban.js`)).__FRAG,
      ciudadV: (await import(`/__${v}/src/city.js`)).__VERT,
      ciudad: (await import(`/__${v}/src/city.js`)).__FRAG,
    })));
    mats = { base: a, nuevo: b };
    // La ciudad lejana como se mandaba antes: cuadros de 8 km con todos sus vértices.
    const g = J.city.mesh.geometry, P = g.attributes.position, L = 8000, por = new Map();
    const Malla = J.city.mesh.constructor, Geo = g.constructor, Ind = J.city.mesh.children[0].geometry.index.constructor;
    for (let i = 0; i < P.count; i += 3) { const k = Math.floor(P.getX(i) / L) * 4096 + Math.floor(P.getZ(i) / L), l = por.get(k); if (l) l.push(i, i + 1, i + 2); else por.set(k, [i, i + 1, i + 2]); }
    ciudadBase = [...por.values()].map((l) => {
      const q = new Geo(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
      q.setIndex(new Ind(new Uint32Array(l), 1));
      // La misma esfera que arma city.js: la de la caja del cuadro.
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const i of l) for (let e = 0; e < 3; e++) { const v = P.array[3 * i + e]; min[e] = Math.min(min[e], v); max[e] = Math.max(max[e], v); }
      q.boundingSphere = J.city.mesh.children[0].geometry.boundingSphere.clone();
      q.boundingSphere.center.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      q.boundingSphere.radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
      const m = new Malla(q, J.city.mesh.material); m.matrixAutoUpdate = false; return m;
    });
  }

  // La foto satelital no se puede bajar sin red: se reemplaza por una de ruido, para ejercitar también esas ramas.
  function ponFotoFalsa() {
    const T = J.terrain.uniforms;
    return import('three').then((THREE) => {
      const n = 256, capas = 3, d = new Uint8Array(n * n * 4 * capas); let s = 7;
      for (let c = 0; c < capas; c++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const i = ((c * n + y) * n + x) * 4, v = 60 + (s >>> 25) + 40 * ((x >> 5 ^ y >> 5) & 1);
        d[i] = v; d[i + 1] = v; d[i + 2] = v - 10; d[i + 3] = x < 200 || c > 0 ? 255 : 0;
      }
      const t = new THREE.DataArrayTexture(d, n, n, capas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
      T.uSat.value = t;
      [0, 1].forEach((i) => { const m = 1 / (i ? 600 : 75); T.uSatA.value[i].set(4, 4, m, m); T.uSatB.value[i].set(0, 0, 5); });
      if (J.urban) for (const u of [J.urban, ...J.urban.zonas]) if (u.uniforms) { u.uniforms.uSat.value = t; u.uniforms.uSatA.value = T.uSatA.value; u.uniforms.uSatB.value = T.uSatB.value; }
    });
  }

  function viaja(L) {
    const c = J.player;
    let { x, z } = L;
    if (L.lat !== undefined) { x = (L.lon - (-70.8)) * 92700; z = (-33.05 - L.lat) * 110922; }
    c.teleport(x, z, 0);
    J.scene.visible = true;
  }

  function carga() {
    J.scene.visible = false; for (let i = 0; i < 3; i++) J.frame(); J.scene.visible = true;
    let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } });
    return `${n}/${v}`;
  }

  const lee = () => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const pinta = () => J.renderer.render(J.scene, J.camera);
  const cronometra = () => { const t = performance.now(); pinta(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); return performance.now() - t; };
  const mediana = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

  // Devuelve una función que pone la variante pedida ('base', 'nuevo', o su conteo de lecturas) para el objeto.
  function variantes(objeto) {
    const lista = []; // [malla, material original]
    if (objeto === 'ciudad') {
      const nuevas = J.city.mesh.children.slice();
      const orig = J.city.mesh.material, hechos = {};
      return {
        raiz: J.city.mesh,
        pon(v, cuenta) {
          const k = v + (cuenta ? 'c' : ''), M = mats[v];
          hechos[k] ||= new orig.constructor({ uniforms: orig.uniforms, vertexShader: M.ciudadV, fragmentShader: cuenta ? contador(M.ciudad) : M.ciudad, side: orig.side });
          const mallas = v === 'base' ? ciudadBase : nuevas;
          J.city.mesh.children.length = 0;
          for (const m of mallas) { J.city.mesh.add(m); m.material = hechos[k]; m.updateMatrixWorld(true); }
          if (v !== 'base') J.city.corta?.(J.camera);
        },
        fin() { J.city.mesh.children.length = 0; for (const m of nuevas) { J.city.mesh.add(m); m.material = orig; } },
      };
    }
    const raiz = objeto === 'terreno' ? J.terrain.group : J.urban?.group;
    if (!raiz) return null;
    raiz.traverse((o) => { if (o.isMesh) lista.push([o, o.material]); });
    const hechos = new Map();
    return {
      raiz,
      pon(v, cuenta) {
        for (const [malla, orig] of lista) {
          const k = v + (cuenta ? 'c' : '');
          let porMat = hechos.get(orig); if (!porMat) hechos.set(orig, (porMat = {}));
          porMat[k] ||= new orig.constructor({ uniforms: orig.uniforms, vertexShader: orig.vertexShader, defines: { ...orig.defines }, side: orig.side, fragmentShader: cuenta ? contador(mats[v][objeto]) : mats[v][objeto] });
          malla.material = porMat[k];
        }
      },
      fin() { for (const [malla, orig] of lista) malla.material = orig; },
    };
  }

  async function caso({ objeto, altura, hora, anio, rondas }) {
    const r = J.renderer, cam = J.camera, c = J.player;
    r.setPixelRatio(1); r.setSize(W, H, false); cam.aspect = W / H; cam.fov = 60; cam.updateProjectionMatrix();
    J.env.setYear(anio); J.env.setHour(hora); J.env.storm = 0;
    const suelo = J.hf.height(c.x, c.z);
    cam.position.set(c.x, suelo + altura, c.z); cam.rotation.set(altura > 20 ? -0.42 : -0.1, 0.6, 0, 'YXZ'); cam.updateMatrixWorld();
    J.env.update(cam, 10, 0);
    J.terrain.uniforms.uCatPos.value.set(0, 1e6, 0);
    if (J.zones) J.zones.update(r, c.x, c.z);
    for (let i = 0; i < 3; i++) J.overlay.update(r, cam.position);
    J.terrain.update(cam); J.city.update(cam, J.env.elevation); J.urban?.update(cam, J.env.elevation);
    const V = variantes(objeto); if (!V) return null;
    // Solo el objeto que se mide: el resto de la escena se esconde.
    const ocultos = J.scene.children.filter((o) => o !== V.raiz && o.visible); for (const o of ocultos) o.visible = false;
    r.setClearColor(0x000000, 1);
    const out = {};
    try {
      // Lecturas de textura y píxeles cubiertos.
      for (const v of ['base', 'nuevo']) {
        V.pon(v, true); pinta(); const p = lee(); let n = 0, s = 0;
        for (let i = 0; i < p.length; i += 4) if (p[i + 1] === 255) { n++; s += p[i]; }
        out['lecturas_' + v] = n ? +(s / n).toFixed(2) : 0; out.pixeles = n;
      }
      if (out.pixeles < W * H * 0.02) return null;
      const img = {};
      for (const v of ['base', 'nuevo']) { V.pon(v); pinta(); img[v] = lee(); }
      V.pon('base'); pinta(); const otra = lee();
      let ctrl = 0, dif = 0, sobre2 = 0, max = 0;
      for (let i = 0; i < otra.length; i += 4) {
        const a = img.base, b = img.nuevo, d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
        if (a[i] !== otra[i] || a[i + 1] !== otra[i + 1] || a[i + 2] !== otra[i + 2]) ctrl++;
        if (d) dif++; if (d > 2) sobre2++; if (d > max) max = d;
      }
      Object.assign(out, { control: ctrl, distintos: dif, sobre2, max });
      if (rondas) {
        // Tiempo completo y, con la ventana de pintar en 1x1, lo que cuestan solo los vértices.
        const t = { base: [], nuevo: [] }, tv = { base: [], nuevo: [] };
        for (const v of ['base', 'nuevo']) { V.pon(v); cronometra(); }
        for (let k = 0; k < rondas; k++) for (const v of k & 1 ? ['nuevo', 'base'] : ['base', 'nuevo']) {
          V.pon(v); cronometra(); t[v].push(cronometra());
          r.setViewport(0, 0, 1, 1); tv[v].push(cronometra()); r.setViewport(0, 0, W, H);
        }
        for (const v of ['base', 'nuevo']) {
          out['ms_' + v] = +mediana(t[v]).toFixed(1); out['ms_vert_' + v] = +mediana(tv[v]).toFixed(1);
          V.pon(v); r.info.reset(); pinta(); out['tri_' + v] = r.info.render.triangles; out['dib_' + v] = r.info.render.calls;
        }
      }
      if (objeto === 'ciudad') {
        // Vértices que pasan por el sombreador: los índices distintos que se dibujan.
        for (const v of ['base', 'nuevo']) {
          V.pon(v); pinta(); let n = 0;
          const antes = [];
          for (const m of J.city.mesh.children) { const antesDe = m.onAfterRender; antes.push([m, antesDe]); m.onAfterRender = () => { const g = m.geometry, a = g.index.array, s = g.drawRange.start, f = Math.min(g.index.count, s + (g.drawRange.count === Infinity ? g.index.count : g.drawRange.count)); n += new Set(a.subarray(s, f)).size; }; }
          pinta(); for (const [m, f] of antes) m.onAfterRender = f;
          out['vertices_' + v] = n;
        }
      }
      if (sobre2 > W * H * 0.001) out.png = dibujaDif(img.base, img.nuevo);
    } finally { V.fin(); for (const o of ocultos) o.visible = true; }
    return out;
  }

  function dibujaDif(a, b) { // base, nuevo y la diferencia amplificada, lado a lado
    const cv = document.createElement('canvas'); cv.width = W * 3; cv.height = H; const x = cv.getContext('2d');
    [a, b, a.map((v, i) => (i % 4 === 3 ? 255 : Math.min(255, Math.abs(v - b[i]) * 40)))].forEach((p, k) => {
      const d = x.createImageData(W, H); for (let y = 0; y < H; y++) d.data.set(p.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, k * W, 0);
    });
    return cv.toDataURL();
  }

  window.__medir = { prepara, viaja, carga, caso };
})();
