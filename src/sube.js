// Sube un lienzo o una imagen a una casilla de una textura grande que ya está en la gráfica (RGBA de 8 bits).
// Hace lo mismo que renderer.copyTextureToTexture, pero sin sus cinco gl.getParameter: cada uno obliga al procesador a esperar
// a que la gráfica termine todo lo pendiente (en una Intel ocupada, 80 a 150 ms por casilla). mip: rehace los mipmaps.
export function sube(renderer, img, tex, x, y, mip = false) {
  const gl = renderer.getContext(), estado = renderer.state;
  if (!renderer.properties.get(tex).__webglTexture) renderer.initTexture(tex);
  estado.bindTexture(gl.TEXTURE_2D, renderer.properties.get(tex).__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, tex.flipY); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, tex.premultiplyAlpha); gl.pixelStorei(gl.UNPACK_ALIGNMENT, tex.unpackAlignment);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, img);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  estado.unbindTexture();
}
