// Cuánto se corre el tobillo mientras apoya (cm), calculado por el mismo sombreador del juego (transform feedback),
// con la figura de antes (?gente=0) y la nueva.   node tools/gente/patinaje.mjs
import { abre } from './comun.mjs';

async function mide(nueva, puerto) {
  const J = await abre({ puerto, q: nueva ? 'q=hi' : 'q=hi&gente=0' });
  if (nueva) await J.pag.waitForFunction(() => { window.__juego.frame(); return window.__juego.vida.viva.piezas; }, null, { timeout: 300000 });
  const r = await J.pag.evaluate((nueva) => {
    const V = window.__juego.vida, gl = document.createElement('canvas').getContext('webgl2');
    const mat = nueva ? V.viva.mat : V.finas.mesh.material, geo = nueva ? null : V.finas.mesh.geometry;
    const vs = '#version 300 es\nprecision highp float; precision highp sampler2D;\n#define attribute in\n#define varying out\nuniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition; in vec3 position, normal;\n' + mat.vertexShader;
    const hace = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, hace(gl.VERTEX_SHADER, vs)); gl.attachShader(p, hace(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 c; void main() { c = vec4(1.0); }'));
    gl.transformFeedbackVaryings(p, ['vRel'], gl.SEPARATE_ATTRIBS); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p); gl.enable(gl.RASTERIZER_DISCARD);
    const atr = (n, ...v) => { const l = gl.getAttribLocation(p, n); if (l >= 0) gl['vertexAttrib' + v.length + 'f'](l, ...v); };
    const arreglo = (n, d, k) => { const l = gl.getAttribLocation(p, n); if (l < 0) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 0, 0); };
    const textura = (u, unidad, w, h, d) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d); gl.uniform1i(gl.getUniformLocation(p, u), unidad); };
    // Vértices del anillo del tobillo de una pierna.
    let anillo = [];
    let persona = null;
    if (nueva) {
      const img = V.viva.uMall.value.image, [ini, n] = V.viva.piezas.h0;
      for (let v = ini * 35; v < (ini + n) * 35; v++) { const o = v * 12, hueso = img.data[o + 3]; if (Math.abs(img.data[o + 1] - 0.07) < 1e-4 && img.data[o] < 0 && (hueso === 3 * 32 + 4)) anillo.push(v); }
      textura('uMall', 0, img.width, img.height, img.data);
      persona = new Float32Array(7 * 4);
    } else {
      const P = geo.attributes.position, A = geo.attributes.aP;
      for (let v = 0; v < P.count; v++) if (Math.abs(P.getY(v) - 0.07) < 1e-4 && P.getX(v) < 0 && A.getX(v) === 1) anillo.push(v);
      arreglo('position', P.array, 3); arreglo('normal', geo.attributes.normal.array, 3); arreglo('aP', A.array, 2);
    }
    const salida = gl.createBuffer(); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, salida); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, 12, gl.DYNAMIC_READ); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, salida);
    const q = new Float32Array(3);
    const punto = (v) => { gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, v, 1); gl.endTransformFeedback(); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, q); return [q[0], q[1], q[2]]; };
    const out = [];
    for (const [quien, alto] of [['adulto', 1.0], ['niño', 0.7]]) for (const w of [0.5, 1.0, 1.45]) {
      const ciclo = alto * (Math.min(1, w / 0.35) * 0.5 + 0.69 * w); // la misma cuenta de vida.js
      const z = [], y = [];
      for (let k = 0; k <= 48; k++) {
        const fr = 0.02 + (0.48 * k) / 48, f = fr * 2 * Math.PI;
        if (nueva) {
          persona.fill(0); persona.set([0, 0, 0, 0, f, ciclo, alto, 1, 1, 0, 0, 0.3]); persona.set([1, 0.03, 0.4, 0.97], 20); persona.set([0, 0.3, 1, 0], 24);
          textura('uGente', 1, 7, 1, persona); atr('aI', Math.floor(anillo[0] / 35), 0);
        } else { atr('iP', 0, 0, 0, 0); atr('iV', f, ciclo, alto, 1); atr('iC', 0, 0, 0, 0); atr('iW', 1, 0, 1); }
        let sz = 0, sy = 0, n = 0;
        for (const v of anillo) { if (nueva && Math.floor(v / 35) !== Math.floor(anillo[0] / 35)) continue; const [, py, pz] = punto(nueva ? v % 35 : v); sz += pz; sy += py; n++; }
        z.push(sz / n + (fr * ciclo)); y.push(sy / n);
      }
      // apoya mientras el tobillo está a menos de 1 cm de su altura más baja
      const piso = Math.min(...y), apoyo = z.filter((_, i) => y[i] < piso + 0.01 * alto);
      out.push({ quien, w, deslizaTodoElApoyo: +((Math.max(...z) - Math.min(...z)) * 100).toFixed(2), conPiePlano: +((Math.max(...apoyo) - Math.min(...apoyo)) * 100).toFixed(2), alturaTobillo: [+(piso * 100).toFixed(1), +(Math.max(...y) * 100).toFixed(1)] });
    }
    return { anillo: anillo.length, out };
  }, nueva);
  await J.cierra();
  return { ...r, avisos: J.avisos };
}
const [antes, ahora] = await Promise.all([mide(false, 8211), mide(true, 8212)]);
console.log(JSON.stringify({ antes, ahora }, null, 1));
