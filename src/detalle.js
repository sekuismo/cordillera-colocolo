// La foto satelital grande (core_xl.webp, 8 MB) llega con el juego ya andando. Se parte con core_hi.webp, la misma foto con la
// mitad del detalle: cerca mandan las imágenes de cada zona, así que solo se nota a lo lejos. La grande se descomprime fuera del
// hilo principal, se sube por franjas, una por cuadro, y al final se cambia la textura por dentro: los materiales siguen
// apuntando a la misma. Si algo falla, queda la de partida.
const FRANJA = 64, ESPERA = 30000; // filas por cuadro; ms que espera, a lo más, a que terminen de llegar las zonas

export async function detalleLejano(renderer, tex, url, ocupado) {
  const cuadro = () => new Promise((ok) => requestAnimationFrame(ok)), gl = renderer.getContext(), estado = renderer.state;
  let foto = null, t = null;
  const con = (f) => { estado.bindTexture(gl.TEXTURE_2D, t); f(); estado.unbindTexture(); };
  try {
    for (const t0 = performance.now(); ocupado() && performance.now() - t0 < ESPERA;) await new Promise((ok) => setTimeout(ok, 500));
    const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    foto = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const W = foto.width, H = foto.height, niveles = Math.floor(Math.log2(Math.max(W, H))) + 1;
    t = gl.createTexture();
    con(() => {
      gl.texStorage2D(gl.TEXTURE_2D, niveles, gl.SRGB8_ALPHA8, W, H);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an && tex.anisotropy > 1) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, tex.anisotropy);
    });
    for (let y = 0; y < H; y += FRANJA) {
      const alto = Math.min(FRANJA, H - y), f = await createImageBitmap(foto, 0, y, W, alto, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      await cuadro(); if (gl.isContextLost()) throw new Error('se perdió la gráfica');
      con(() => {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, f);
      });
      f.close();
    }
    foto.close(); foto = null; await cuadro();
    con(() => gl.generateMipmap(gl.TEXTURE_2D)); await cuadro();
    const p = renderer.properties.get(tex), vieja = p.__webglTexture; if (!vieja) throw new Error('la textura de partida no está');
    p.__webglTexture = t; t = null; gl.deleteTexture(vieja);
    return true;
  } catch (e) { console.warn('[detalle]', e); return false; } finally { foto?.close(); if (t) gl.deleteTexture(t); }
}
