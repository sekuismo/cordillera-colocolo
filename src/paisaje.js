// Obras que ayudan a reconocer un lugar (data/paisaje.json, de OSM: tools/build_paisaje.py): los viaductos de Metro de
// las líneas 4 y 5, las antenas del San Cristóbal y su teleférico. Del mapa salen los trazados, las torres del
// teleférico y la altura de las antenas; las formas y colores se miraron en fotos libres. Todo lo demás es SUPUESTO y genérico (ver SUPUESTO): no presentarlo como medido. Las pilas tampoco
// son las reales: tools/pilas_paisaje.mjs las pone donde no pisan calzadas, puentes ni edificios del juego.
import { compacta } from './dist.js';
import * as THREE from 'three';
import { Mesher } from './infra.js';
import { ATMOS_GLSL } from './shaders.js';
import { TIPOS, tipoDe, altoEn, viga, pilar, DetalleMetro } from './metro.js';
import { estacionesDe, estacion, zocalos, RotulosMetro, SEMIANCHO } from './metro_estaciones.js';
import { NivelMetro } from './metro_nivel.js';
import { turno } from './turno.js';

const CHUNK = 4096, BUILD = 5500, DROP = 8000, PRESUPUESTO = 4; // ms de armado por cuadro
// Rampa de L5 en Pajaritos: entre las dos calzadas quedan unos 6 m libres, al costado del eje de OSM. Los últimos metros
// del tablero se corren hacia ese hueco y se angostan (medido contra las calles del juego; no es la forma real).
const RAMPAS = [{ x: (-70.73849 + 70.8) * 92700, z: (-33.05 + 33.45693) * 110922, corre: -2.25, hw: 2.6, entero: 115, desde: 155 }];
const celda = (x, z) => Math.floor(x / CHUNK) * 8192 + Math.floor(z / CHUNK);
export const SUPUESTO = {
  rampa: 0.05, galibo: 4.5, pila: { largo: 2, ancho: 2 }, pilaAngosta: 1.2, anchoVia: 4.8, // m
  torre: 16, cableEstacion: 5.5, despeje: 4, trocha: 2.6, cabinas: 46, // teleférico: alturas supuestas; las 46 cabinas son las publicadas
  baseAntena: 0.05, // fracción de la altura
};
// Colores en espacio lineal (0–255).
const CABINAS = [[135, 6, 8], [10, 48, 150], [14, 105, 40]], VIDRIO = [10, 16, 24], TORRE = [78, 112, 88], CABLE = [22, 24, 26];
const BALASTO = [52, 47, 40], RIEL = [40, 38, 38], HORMIGON = [96, 96, 92], TECHO = [150, 152, 156], ACERO = [62, 66, 70];
// Como el material de infra.js, pero con luz de cielo y rebote del suelo: las caras que miran abajo no quedan negras.
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize;
uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol;
varying vec4 vInfo;
varying vec2 vXZ;
#ifdef ROTULO
uniform sampler2D tMap;
#endif
// Dibujo de las estaciones de Metro (metro_estaciones.js); de lejos cada trama se funde en su promedio.
vec3 trama(vec3 col) {
#ifdef ROTULO
  return texture2D(tMap, vInfo.xy).rgb;
#endif
  float d = vInfo.z; if (d < 0.5) return col;
  vec2 f = fwidth(vInfo.xy) + 1e-4;
  if (d < 1.5) { float p = 0.34, u = fract(vInfo.y / p), g = 1.0 - smoothstep(0.25, 0.6, f.y / p); return col * mix(0.82, u < 0.3 ? 0.4 : 1.0, g); }
  if (d < 2.5) { float a = smoothstep(0.05, 0.05 + f.y, abs(fract(vInfo.y / 0.62) - 0.5) * 0.62), b = smoothstep(0.08, 0.08 + f.x, abs(fract(vInfo.x / 6.0) - 0.5) * 6.0); return col * mix(1.0, 0.55 + 0.45 * a, 1.0 - smoothstep(0.1, 0.4, f.y)) * mix(1.0, 0.6 + 0.4 * b, 1.0 - smoothstep(0.3, 1.5, f.x)); }
  if (d < 3.5) { float b = 1.0 - smoothstep(0.07, 0.07 + f.x, abs(fract(vInfo.x / 2.4) - 0.5) * 2.4); return col * (1.0 + 0.55 * b * (1.0 - smoothstep(0.4, 1.6, f.x))); }
  vec2 c = floor(vInfo.xy / vec2(3.1, 0.55)); float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 azul = h < 0.35 ? vec3(0.10, 0.25, 0.52) : h < 0.65 ? vec3(0.20, 0.38, 0.62) : h < 0.85 ? vec3(0.27, 0.33, 0.40) : vec3(0.42, 0.52, 0.62);
  return mix(azul, vec3(0.20, 0.34, 0.54), smoothstep(0.2, 0.8, f.y));
}
void main() {
  float sombra = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 cielo = uAmbient * (0.72 + 0.28 * N.y);
  vec3 suelo = vec3(0.24, 0.21, 0.18) * (uSunColor * max(uSunDir.y, 0.0) * sombra + uAmbient) * (0.5 - 0.35 * N.y);
  vec3 c = trama(vCol) * (uSunColor * max(dot(N, uSunDir), 0.0) * sombra + cielo + suelo);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const unpack = (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] / 10, f[i + 1] / 10]); return p; };
// Estaciones cada ≤ step metros con su avance y su tangente.
function stations(p, step) {
  const st = []; let s = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], d = Math.hypot(dx, dz); if (d < 0.05) continue;
    const k = Math.max(1, Math.ceil(d / step));
    for (let j = 0; j < k; j++) st.push({ x: p[i][0] + (dx * j) / k, z: p[i][1] + (dz * j) / k, s: s + (d * j) / k, tx: dx / d, tz: dz / d });
    s += d;
    if (i === p.length - 2) st.push({ x: p[i + 1][0], z: p[i + 1][1], s, tx: dx / d, tz: dz / d });
  }
  return st;
}
const side = (q, off, y) => [q.x - q.tz * off, y, q.z + q.tx * off];
const ribbon = (M, a, c, o0, o1, ya, yc, color) => M.quad(side(a, o0, ya), side(a, o1, ya), side(c, o1, yc), side(c, o0, yc), color);
// Punto del tramo a→c más cercano a (x, z): [distancia, fracción].
function cerca(x, z, a, c) {
  const ex = c.x - a.x, ez = c.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6)));
  return [Math.hypot(x - a.x - ex * t, z - a.z - ez * t), t];
}

// Caja [x0, z0, x1, z1] de cada grupo de 16 pilas de un perfil, contando su tamaño.
function cajasDe(P) {
  if (P.cajasP && P.cajasP.de === P.pilas) return P.cajasP;
  const L = P.pilas, C = new Float64Array(Math.ceil(L.length / 16) * 4); C.de = L;
  for (let g = 0; g < C.length / 4; g++) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = g * 16; i < Math.min(L.length, g * 16 + 16); i++) { const p = L[i], m = Math.hypot(p.l, p.a) / 2 + 0.01; x0 = Math.min(x0, p.x - m); z0 = Math.min(z0, p.z - m); x1 = Math.max(x1, p.x + m); z1 = Math.max(z1, p.z + m); }
    C.set([x0, z0, x1, z1], g * 4);
  }
  return (P.cajasP = C);
}
// Caja [x0, z0, x1, z1] de cada grupo de 16 tramos.
function cajas(st) {
  const n = st.length - 1, C = new Float64Array(Math.ceil(n / 16) * 4);
  for (let g = 0; g < C.length / 4; g++) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = g * 16; i <= Math.min(n, g * 16 + 16); i++) { const q = st[i]; x0 = Math.min(x0, q.x); z0 = Math.min(z0, q.z); x1 = Math.max(x1, q.x); z1 = Math.max(z1, q.z); }
    C.set([x0, z0, x1, z1], g * 4);
  }
  return C;
}

// Quita de una zona las casas-caja cuya planta se cruza con la de una estación (x, z, eje tx/tz, medio largo y medio ancho).
export function sinCasas(d, estaciones) {
  const cruza = (s, x, z, L, W, giro) => {
    const co = Math.cos(giro), si = Math.sin(giro), ejes = [[s.tx, s.tz], [-s.tz, s.tx], [co, -si], [si, co]];
    return ejes.every(([ux, uz]) => Math.abs((x - s.x) * ux + (z - s.z) * uz) <= s.largo * Math.abs(s.tx * ux + s.tz * uz) + s.ancho * Math.abs(-s.tz * ux + s.tx * uz) + (L / 2) * Math.abs(co * ux - si * uz) + (W / 2) * Math.abs(si * ux + co * uz));
  };
  const celdas = new Map(), llave = (x, z) => Math.floor(x / 80) * 65536 + Math.floor(z / 80); // las estaciones, por cuadro de 80 m
  for (const s of estaciones) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = llave(s.x + a * 80, s.z + b * 80); let l = celdas.get(k); if (!l) celdas.set(k, (l = [])); l.push(s); }
  const B = d.bld, fuera = new Set();
  for (let k = 0; k < B.length; k += 6) { const l = celdas.get(llave(B[k], B[k + 1])); if (l && l.some((s) => Math.abs(B[k] - s.x) < 80 && Math.abs(B[k + 1] - s.z) < 80 && cruza(s, B[k], B[k + 1], B[k + 2], B[k + 3], -B[k + 4]))) fuera.add(k); }
  return fuera.size ? { ...d, bld: compacta(B, 6, (x, z, k) => !fuera.has(k)) } : d;
}

export class Paisaje {
  constructor({ hf, data, infra }) {
    this.hf = hf; this.infra = infra; this.lineMat = infra.lineMat;
    this.mat = new THREE.ShaderMaterial({ uniforms: infra.mat.uniforms, vertexShader: infra.mat.vertexShader, fragmentShader: FRAG, side: THREE.DoubleSide });
    this.group = new THREE.Group(); this.chunks = new Map(); this.features = new Map(); this.stats = { tris: 0, chunks: 0, fijos: 0 }; this.fijo = null;
    const feat = (p) => {
      const k = celda(p[0], p[1]); let f = this.features.get(k);
      if (!f) this.features.set(k, (f = { tramos: new Map(), telefericos: [] }));
      return f;
    };
    this.obra = null; // celda que se está armando por partes
    this.viaductos = data.vias.map(([n, flat, pil, bases]) => {
      const pts = unpack(flat), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
      const nombre = tipoDe(pts);
      return { n, pts, nombre, tipo: TIPOS[nombre], estaciones: estacionesDe(nombre), pilas: unpack(pil || []), bases: unpack(bases || []), hw: Math.max((SUPUESTO.anchoVia * n) / 2, 2.6), caja: [Math.min(...xs) - 12, Math.min(...zs) - 12, Math.max(...xs) + 12, Math.max(...zs) + 12] };
    });
    const cabos = this.viaductos.flatMap((v) => [v.pts[0], v.pts[v.pts.length - 1]].map((p) => ({ v, p })));
    for (const v of this.viaductos) {
      // Un extremo que sigue en otro tramo elevado no baja en rampa.
      v.sigue = [v.pts[0], v.pts[v.pts.length - 1]].map((p) => cabos.some((c) => c.v !== v && Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 30));
      // cada tramo de 6 m se dibuja con la celda donde cae: así un viaducto largo no desaparece en las puntas
      v.st0 = stations(v.pts, 6);
      for (let i = 0; i < v.st0.length - 1; i++) { const a = v.st0[i], c = v.st0[i + 1], f = feat([(a.x + c.x) / 2, (a.z + c.z) / 2]); if (!f.tramos.has(v)) f.tramos.set(v, []); f.tramos.get(v).push(i); }
    }
    this.detalle = new DetalleMetro(this); this.rotulos = new RotulosMetro(this, FRAG); this.nivel = new NivelMetro(this);
    if (data.teleferico) { const t = { linea: unpack(data.teleferico.linea), torres: unpack(data.teleferico.torres) }; feat(t.linea[0]).telefericos.push(t); }
    this.antenas = data.antenas.map(([x, z, h]) => ({ x: x / 10, z: z / 10, h }));
    // Planta de las estaciones del teleférico, para que no se levante encima una casa genérica.
    const L = data.teleferico ? unpack(data.teleferico.linea) : [];
    this.estaciones = L.map((p, i) => { const a = L[i + 1] ? p : L[i - 1], b = L[i + 1] || p, d = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: p[0], z: p[1], tx: (b[0] - a[0]) / d, tz: (b[1] - a[1]) / d, largo: 8.5, ancho: 6 }; });
  }

  _y(x, z) { return this.hf.height(x, z, true); }

  // Las rampas medidas a mano corren y ensanchan el final de algunos tramos.
  _rampas(v, st, L) {
    for (const r of RAMPAS) for (const [fin, p] of [[0, v.pts[0]], [1, v.pts[v.pts.length - 1]]]) {
      if (v.sigue[fin] || Math.hypot(p[0] - r.x, p[1] - r.z) > 20) continue;
      for (const q of st) {
        const w = Math.max(0, Math.min(1, (r.desde - (fin ? L - q.s : q.s)) / (r.desde - r.entero))); if (!w) continue;
        q.x -= q.tz * r.corre * w; q.z += q.tx * r.corre * w; q.hw = v.hw + (r.hw - v.hw) * w;
      }
    }
  }
  // Dónde van las pilas de los viaductos, solo en planta (sin calcular rasantes): los pasos sobre nivel corren las suyas.
  pilasPlanta() {
    const out = [];
    for (const v of this.viaductos) {
      const st = stations(v.pts, 6), L = st[st.length - 1].s;
      for (const q of st) q.hw = v.hw;
      this._rampas(v, st, L);
      for (const [marca, off] of v.pilas) { const q = this._en({ st }, Math.abs(marca)), [x, , z] = side({ ...q, y: 0 }, off, 0); out.push([x, z]); }
    }
    return out;
  }

  // Rasante y pilas de un viaducto; se calculan una vez.
  _perfil(v) {
    if (v.perfil) return v.perfil; // ya calculado: sin crear el generador (se pide en cada cuadro)
    const g = this._perfilPartes(v); let r; while (!(r = g.next()).done);
    return r.value;
  }
  // El mismo cálculo con pausas (yield). Si otro lo termina entremedio (un choque lo pide entero), se usa ese.
  *_perfilPartes(v) {
    if (v.perfil) return v.perfil;
    const st = stations(v.pts, 6), n = st.length, L = st[n - 1].s, corto = L < 150, T = v.tipo.T;
    const g = st.map((q) => this._y(q.x, q.z));
    for (let i = 0; i < n; i++) {
      const q = st[i];
      if (corto) q.y = g[0] + (g[n - 1] - g[0]) * (q.s / L) + 0.8;
      else { // rasante suave: promedio del suelo en ±100 m más la altura supuesta, con rampa en los extremos libres
        let s = 0, c = 0; for (let j = Math.max(0, i - 16); j <= Math.min(n - 1, i + 16); j++) { s += g[j]; c++; }
        const d = Math.min(v.sigue[0] ? 1e9 : q.s, v.sigue[1] ? 1e9 : L - q.s);
        q.y = Math.max(s / c + Math.min(altoEn(v.tipo, q.s), 0.8 + d * SUPUESTO.rampa), g[i] + 0.8);
      }
      q.g = g[i]; q.hw = v.hw;
    }
    this._rampas(v, st, L);
    yield;
    if (v.perfil) return v.perfil;
    // Cruces con puentes ya dibujados: si no quedan separados en altura, el viaducto sube y pasa por encima. El puente no se toca.
    const alzas = [], [x0, z0, x1, z1] = v.caja;
    for (const b of this.infra.bridges) {
      let toca = false; for (let i = 0; i < b.pts.length && !toca; i += 2) toca = b.pts[i] > x0 - 60 && b.pts[i] < x1 + 60 && b.pts[i + 1] > z0 - 60 && b.pts[i + 1] < z1 + 60;
      if (!toca) continue;
      const pb = this.infra._profile(b), m = pb[pb.length >> 1], lejos = pb[pb.length - 1].s + 30, junto = [];
      for (let i = 0; i < n - 1; i++) if (Math.hypot(st[i].x - m.x, st[i].z - m.z) < lejos) junto.push(i);
      for (const p of pb) for (const i of junto) {
        const [d, t] = cerca(p.x, p.z, st[i], st[i + 1]); if (d > v.hw + b.hw + b.walk + 1) continue;
        const y = st[i].y + (st[i + 1].y - st[i].y) * t;
        if (y - T < p.y + SUPUESTO.galibo && y + SUPUESTO.galibo > p.y - 2.2) alzas.push({ s: st[i].s + (st[i + 1].s - st[i].s) * t, y: p.y + SUPUESTO.galibo + T });
      }
      yield;
      if (v.perfil) return v.perfil;
    }
    for (const a of alzas) for (const q of st) q.y = Math.max(q.y, a.y - Math.max(0, Math.abs(q.s - a.s) - 6) * SUPUESTO.rampa);
    const P = (v.perfil = { st, L, T, corto, pilas: [], alzas: alzas.length });
    for (const [marca, off] of v.pilas) { // marca negativa: columna angosta, donde el bandejón no da para la normal
      const q = this._en(P, Math.abs(marca)), [x, , z] = side(q, off, 0), y0 = this._y(x, z) - 1, top = q.y - T;
      if (top - y0 > 3.5) P.pilas.push({ x, z, tx: q.tx, tz: q.tz, y0, top, off, hw: q.hw, s: Math.abs(marca), l: marca < 0 ? SUPUESTO.pilaAngosta : SUPUESTO.pila.largo, a: marca < 0 ? SUPUESTO.pilaAngosta : SUPUESTO.pila.ancho });
    }
    for (const [s0, s1] of v.bases) for (let s = s0; s < s1; s += 6) { // cuerpo de estación hasta el suelo
      const q = this._en(P, Math.min(s + 3, s1 - (s1 - s) / 2));
      P.pilas.push({ x: q.x, z: q.z, s: q.s === undefined ? s : q.s, tx: q.tx, tz: q.tz, y0: this._y(q.x, q.z) - 1, top: q.y - T, off: 0, base: true, l: Math.min(6, s1 - s), a: 7 });
    }
    // Zócalos de las estaciones: llegan al suelo y chocan igual que una pila; los dibuja estacion().
    P.est = v.estaciones.map((e) => [e.a, e.b]);
    const suelo = (s) => { const q = this._en(P, s); return this._y(q.x, q.z); };
    for (const e of v.estaciones) for (const [a, b, izq, der, techo] of zocalos(v.nombre, e, suelo, (s) => this._en(P, s).y)) for (let s = a, d = (b - a) / Math.ceil((b - a) / 6); s < b - 0.1; s += d) {
      const q = this._en(P, s + d / 2), [x, , z] = side(q, (der - izq) / 2, 0);
      if (s === a) P.pilas = P.pilas.filter((p) => p.muro || p.s < a - 1 || p.s > b + 1); // dentro del zócalo no hay pilares a la vista
      P.pilas.push({ x, z, s: s + d / 2, tx: q.tx, tz: q.tz, y0: this._y(x, z) - 1, top: techo, off: 0, base: true, muro: true, l: d, a: izq + der });
    }
    return P;
  }
  _en(P, s) {
    let i = 0; while (i < P.st.length - 2 && P.st[i + 1].s < s) i++;
    const a = P.st[i], c = P.st[i + 1], t = Math.max(0, Math.min(1, (s - a.s) / (c.s - a.s || 1)));
    return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, y: a.y + (c.y - a.y) * t, hw: a.hw + (c.hw - a.hw) * t, tx: a.tx, tz: a.tz };
  }

  // ---- choques: se camina sobre el tablero, y ni las pilas ni el canto del tablero se atraviesan ----
  // deckAt se pregunta decenas de veces por cuadro (jugador y patas): recorría todos los tramos de cada viaducto y creaba un
  // arreglo por tramo (hasta 30 MB de basura por segundo en Ñuñoa). Ahora los tramos van en grupos de 16 con su caja, y un grupo
  // más lejos que el mejor tramo hallado se salta: sale el mismo tramo.
  _mas(P, x, z) { // índice del tramo más cercano a (x, z)
    const st = P.st, n = st.length - 1, C = P.cajas || (P.cajas = cajas(st));
    let mejor = 0, d2 = Infinity;
    for (let g = 0; g < C.length; g += 4) {
      const dx = x < C[g] ? C[g] - x : x > C[g + 2] ? x - C[g + 2] : 0, dz = z < C[g + 1] ? C[g + 1] - z : z > C[g + 3] ? z - C[g + 3] : 0;
      if (dx * dx + dz * dz > d2 * 1.000001) continue;
      for (let i = g * 4, fin = Math.min(n, i + 16); i < fin; i++) {
        const a = st[i], c = st[i + 1], ex = c.x - a.x, ez = c.z - a.z;
        let t = ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = x - a.x - ex * t, pz = z - a.z - ez * t, q = px * px + pz * pz;
        if (q < d2) { d2 = q; mejor = i; }
      }
    }
    return mejor;
  }
  _sobre(x, z) { // cota y distancia al eje de los tableros cuya caja cubre (x, z)
    const out = [];
    for (const v of this.viaductos) {
      const caja = v.caja; if (x < caja[0] || x > caja[2] || z < caja[1] || z > caja[3]) continue;
      const P = this._perfil(v), i = this._mas(P, x, z), a = P.st[i], c = P.st[i + 1], [d, t] = cerca(x, z, a, c);
      out.push({ v, P, d, s: a.s + (c.s - a.s) * t, hw: a.hw + (c.hw - a.hw) * t, y: a.y + (c.y - a.y) * t, px: a.x + (c.x - a.x) * t, pz: a.z + (c.z - a.z) * t, nx: -a.tz, nz: a.tx });
    }
    return out;
  }
  deckAt(x, z) { // la cota más alta de los tableros que cubren (x, z); sin crear nada
    let m = this.nivel.techoEn(x, z);
    for (const v of this.viaductos) {
      const caja = v.caja; if (x < caja[0] || x > caja[2] || z < caja[1] || z > caja[3]) continue;
      const P = this._perfil(v), i = this._mas(P, x, z), a = P.st[i], c = P.st[i + 1], ex = c.x - a.x, ez = c.z - a.z;
      let t = ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1e-6); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = x - a.x - ex * t, pz = z - a.z - ez * t;
      if (Math.sqrt(px * px + pz * pz) <= a.hw + (c.hw - a.hw) * t) m = Math.max(m, a.y + (c.y - a.y) * t);
    }
    return m;
  }
  // Saca (x, z), a la altura y, de las pilas y del canto del tablero. null si no toca nada.
  choque(x, z, y, r = 0.38) {
    let hit = null;
    const sobre = this._sobre(x, z), junto = this.nivel.cerca(x, z);
    for (const t of junto.length ? [...sobre, ...junto] : sobre) {
      const L = t.P.pilas, C = L.length > 16 ? cajasDe(t.P) : null, R = r * 1.4143; // van en orden a lo largo: de a 16 con su caja, y el grupo que no alcanza a tocar se salta (R: la esquina de una pila girada llega a r·√2)
      for (let n = 0; n < L.length; n++) {
        if (C && n % 16 === 0) { const g = n / 4; if (x < C[g] - R || z < C[g + 1] - R || x > C[g + 2] + R || z > C[g + 3] + R) { n += 15; continue; } }
        const p = L[n], u = (x - p.x) * p.tx + (z - p.z) * p.tz, w = (z - p.z) * p.tx - (x - p.x) * p.tz, eu = p.l / 2 + r - Math.abs(u), ew = p.a / 2 + r - Math.abs(w);
        if (eu <= 0 || ew <= 0 || y > p.top || y < p.y0 - 2) continue;
        const nx = eu < ew ? p.tx * Math.sign(u || 1) : -p.tz * Math.sign(w || 1), nz = eu < ew ? p.tz * Math.sign(u || 1) : p.tx * Math.sign(w || 1), e = Math.min(eu, ew);
        x += nx * e; z += nz * e; hit = { x, z, nx, nz };
      }
      if (t.P.est.some(([a, b]) => t.s > a && t.s < b) && y > t.y - 2.8 && y < t.y + 5.5 && Math.abs(t.d - SEMIANCHO) < r + 0.3) { // costado de una estación: no se cruza volando
        const s = Math.sign((x - t.px) * t.nx + (z - t.pz) * t.nz) || 1, l = t.d < SEMIANCHO ? -1 : 1, w = SEMIANCHO + l * (r + 0.3);
        x = t.px + t.nx * s * w; z = t.pz + t.nz * s * w; hit = { x, z, nx: t.nx * s * l, nz: t.nz * s * l };
      }
      if (t.d < t.hw + r && y > t.y - t.P.T - 0.8 && y < t.y - 1.3) { // más arriba ya se está encima (deckAt)
        const s = Math.sign((x - t.px) * t.nx + (z - t.pz) * t.nz) || 1;
        x = t.px + t.nx * s * (t.hw + r); z = t.pz + t.nz * s * (t.hw + r); hit = { x, z, nx: t.nx * s, nz: t.nz * s };
      }
    }
    return hit;
  }
  vuela(x, z, y, qx, qz, r = 0.8) { // el mismo choque barrido de a 40 cm, para el que vuela o va muy rápido
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / 0.4));
    for (let i = 1; i <= n; i++) { const c = this.choque(x + ((qx - x) * i) / n, z + ((qz - z) * i) / n, y, r); if (c) return c; }
    return null;
  }

  // Teleférico: torres de celosía donde OSM las mapea, estaciones en las puntas y en el quiebre, dos cables y cabinas
  // quietas de los tres colores. La altura de torres y cables es supuesta; una torre sube si el cerro lo exige.
  _cables(t) {
    if (t.apoyos) return t.apoyos;
    const L = t.linea, av = (p) => { let s = 0, best = [1e9, 0]; for (let i = 1; i < L.length; i++) { const a = { x: L[i - 1][0], z: L[i - 1][1] }, c = { x: L[i][0], z: L[i][1] }, [d, u] = cerca(p[0], p[1], a, c), l = Math.hypot(c.x - a.x, c.z - a.z); if (d < best[0]) best = [d, s + u * l]; s += l; } return best[1]; };
    let s = 0;
    const est = L.map((p, i) => { if (i) s += Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]); return { x: p[0], z: p[1], s, estacion: true, h: SUPUESTO.cableEstacion }; });
    const torres = t.torres.map((p) => ({ x: p[0], z: p[1], s: av(p), h: SUPUESTO.torre })).filter((q) => est.every((e) => Math.abs(e.s - q.s) > 20));
    const A = [...est, ...torres].sort((a, b) => a.s - b.s);
    for (const q of A) q.g = this._y(q.x, q.z);
    for (let vuelta = 0; vuelta < 4; vuelta++) for (let i = 0; i < A.length - 1; i++) {
      const a = A[i], c = A[i + 1]; let falta = 0;
      for (let u = 0.1; u < 0.95; u += 0.1) { const x = a.x + (c.x - a.x) * u, z = a.z + (c.z - a.z) * u; falta = Math.max(falta, this._y(x, z) + SUPUESTO.despeje - this._cable(a, c, u)); }
      for (const q of [a, c]) if (!q.estacion) q.h = Math.min(30, q.h + falta);
    }
    return (t.apoyos = A);
  }
  _cable(a, c, u) { const d = Math.hypot(c.x - a.x, c.z - a.z); return a.g + a.h + (c.g + c.h - a.g - a.h) * u - 4 * d * 0.012 * u * (1 - u); }
  _teleferico(M, t) {
    const A = this._cables(t), paso = (2 * A[A.length - 1].s) / SUPUESTO.cabinas, T = SUPUESTO.trocha;
    let n = 0, resto = paso / 2;
    for (let i = 0; i < A.length - 1; i++) {
      const a = A[i], c = A[i + 1], d = Math.hypot(c.x - a.x, c.z - a.z), tx = (c.x - a.x) / d, tz = (c.z - a.z) / d;
      const en = (u, lado) => [a.x + (c.x - a.x) * u - tz * T * lado, this._cable(a, c, u), a.z + (c.z - a.z) * u + tx * T * lado];
      for (const lado of [1, -1]) for (let j = 0; j < 8; j++) { const p = en(j / 8, lado), q = en((j + 1) / 8, lado); M.ribbon(p, q, 0.09, [-tz, 0, tx], CABLE); M.line(p, q, 2600); }
      for (; resto < d; resto += paso) for (const lado of [1, -1]) { // ida y vuelta, desfasadas
        const [x, y, z] = en(lado > 0 ? resto / d : 1 - resto / d, lado);
        this._cabina(M, x, y, z, tx, tz, CABINAS[n++ % CABINAS.length]);
      }
      resto -= d;
    }
    for (let i = 0; i < A.length; i++) {
      const q = A[i], o = A[i + 1] || A[i - 1], l = Math.hypot(o.x - q.x, o.z - q.z) || 1, tx = (o.x - q.x) / l, tz = (o.z - q.z) / l;
      if (q.estacion) { // forma supuesta: losa, cuatro pilares y techo
        M.box(q.x, q.g - 1, q.z, tx, tz, 7, 4.5, 1.6, HORMIGON);
        for (const a of [-6, 6]) for (const c of [-4, 4]) M.box(q.x + tx * a - tz * c, q.g, q.z + tz * a + tx * c, tx, tz, 0.2, 0.2, q.h + 2, ACERO);
        M.box(q.x, q.g + q.h + 2, q.z, tx, tz, 7.5, 5, 0.5, TECHO);
        continue;
      }
      const pie = (k, f) => { const w = 1.5 - f, a = k === 1 || k === 2 ? w : -w, c = k >= 2 ? w : -w; return [q.x + tx * a - tz * c, q.g - 0.5 + (q.h + 0.5) * f, q.z + tz * a + tx * c]; };
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4, f = k % 2 ? [tx, 0, tz] : [-tz, 0, tx];
        M.ribbon(pie(k, 0), pie(k, 1), 0.22, [k < 2 ? tx : -tz, 0, k < 2 ? tz : tx], TORRE);
        for (let m = 0; m < 6; m++) M.ribbon(pie(m % 2 ? j : k, m / 6), pie(m % 2 ? k : j, (m + 1) / 6), 0.12, f, TORRE);
      }
      M.box(q.x, q.g + q.h, q.z, tx, tz, 0.3, T + 0.5, 0.35, TORRE);
      for (const lado of [1, -1]) M.box(q.x - tz * T * lado, q.g + q.h - 0.1, q.z + tx * T * lado, tx, tz, 1.3, 0.14, 0.3, ACERO);
    }
  }
  // Cabina de unos 2 × 1,8 × 2,1 m colgando 1,6 m bajo el cable en (x, y, z).
  _cabina(M, x, y, z, tx, tz, color) {
    const b = y - 3.7;
    M.box(x, b, z, tx, tz, 0.85, 0.75, 0.2, color); M.box(x, b + 0.2, z, tx, tz, 1, 0.9, 0.7, color);
    M.box(x, b + 0.9, z, tx, tz, 0.97, 0.87, 0.8, VIDRIO);
    for (const a of [-0.93, 0.93]) for (const c of [-0.84, 0.84]) M.box(x + tx * a - tz * c, b + 0.9, z + tz * a + tx * c, tx, tz, 0.09, 0.09, 0.8, color);
    M.box(x, b + 1.7, z, tx, tz, 1, 0.9, 0.3, color); M.box(x, b + 2, z, tx, tz, 0.7, 0.6, 0.12, TECHO);
    M.box(x, b + 2.1, z, tx, tz, 0.09, 0.09, 1.55, ACERO); M.box(x, y - 0.15, z, tx, tz, 0.45, 0.1, 0.25, ACERO);
  }

  // Un tramo de 6 m (del punto i al i + 1).
  _tramo(M, v, i) {
    const P = v.perfil, { st } = P, n = st.length;
    {
      const a = st[i], c = st[i + 1], ha = a.hw, hc = c.hw;
      M.quad(side(a, ha * 0.9, a.y), side(a, -ha * 0.9, a.y), side(c, -hc * 0.9, c.y), side(c, hc * 0.9, c.y), BALASTO);
      viga(M, v.tipo, a, c); // sección de cada línea, mirada en fotos: metro.js
      for (const off of v.n === 2 ? [-3.1, -1.66, 1.66, 3.1] : [-0.72, 0.72]) { const u = off / v.hw; M.quad(side(a, u * ha + 0.07, a.y + 0.14), side(a, u * ha - 0.07, a.y + 0.14), side(c, u * hc - 0.07, c.y + 0.14), side(c, u * hc + 0.07, c.y + 0.14), RIEL); }
    }
  }

  // Mástil de celosía genérico: la posición y la altura son del mapa; la forma es supuesta.
  _antena(M, t) {
    const { x, z, h } = t, y = this._y(x, z) - 0.5, b = Math.max(0.9, h * SUPUESTO.baseAntena), tp = 0.5;
    const c = (k, f) => { const w = b + (tp - b) * f; return [x + (k === 1 || k === 2 ? w : -w), y + h * f, z + (k >= 2 ? w : -w)]; };
    const levels = Math.max(4, Math.round(h / 6));
    for (let k = 0; k < 4; k++) {
      const f = [k === 1 || k === 2 ? 1 : -1, 0, k >= 2 ? 1 : -1];
      M.ribbon(c(k, 0), c(k, 1), 0.3, f, ACERO); M.line(c(k, 0), c(k, 1), 12000);
      const j = (k + 1) % 4, out = k % 2 ? [1, 0, 0] : [0, 0, 1];
      for (let m = 0; m < levels; m++) M.ribbon(c(m % 2 ? j : k, m / levels), c(m % 2 ? k : j, (m + 1) / levels), 0.15, out, ACERO);
    }
    for (const f of [0.86, 0.95]) for (let k = 0; k < 4; k++) M.box(c(k, f)[0], y + h * f - 1, c(k, f)[2], 1, 0, 0.25, 0.25, 2, HORMIGON);
  }

  _place(M, ax, az) {
    const c = { objects: [], tris: M.pos.length / 9 };
    const place = (o) => { o.position.set(ax, 0, az); o.updateMatrixWorld(); o.matrixAutoUpdate = false; this.group.add(o); c.objects.push(o); };
    if (M.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.nrm, 3));
      g.setAttribute('color', new THREE.Uint8BufferAttribute(M.col, 3, true)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(M.info, 4));
      g.computeBoundingSphere(); place(new THREE.Mesh(g, this.mat));
    }
    if (M.lp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(M.lp, 3)); g.setAttribute('aFade', new THREE.Float32BufferAttribute(M.lf, 1));
      g.computeBoundingSphere(); place(new THREE.LineSegments(g, this.lineMat));
    }
    return c;
  }

  // Arma una celda con pausas; update() la avanza unos milisegundos por cuadro y recién al final la pone en la escena.
  *_armar(key, f) {
    const cx = Math.floor(key / 8192), cz = key - cx * 8192, ax = (cx + 0.5) * CHUNK, az = (cz + 0.5) * CHUNK, M = new Mesher(ax, az);
    for (const [v, tramos] of f.tramos) {
      const P = yield* this._perfilPartes(v);
      for (const i of tramos) { this._tramo(M, v, i); yield; }
      for (const p of P.pilas) {
        const q = this._en(P, p.s), k = celda(q.x, q.z); if (k !== key) continue;
        if (p.muro) continue; if (p.base) M.box(p.x, p.y0, p.z, p.tx, p.tz, p.l / 2, p.a / 2, p.top - p.y0, HORMIGON); else pilar(M, v.tipo, p);
        yield;
      }
      for (const e of v.estaciones) { const q = this._en(P, e.c); if (celda(q.x, q.z) !== key) continue; estacion(M, P, v.nombre, e, (a, s) => this._en(a, s), (s) => { const g = this._en(P, s); return this._y(g.x, g.z); }); yield; }
    }
    for (const t of f.telefericos) { this._teleferico(M, t); yield; }
    return this._place(M, ax, az);
  }

  update(camera) {
    const cam = camera.position, cx = Math.floor(cam.x / CHUNK), cz = Math.floor(cam.z / CHUNK), R = Math.ceil(BUILD / CHUNK);
    if (!this.fijo) { // las antenas son pocas y se ven de lejos: una sola malla, siempre puesta
      const M = new Mesher(cam.x, cam.z); for (const t of this.antenas) this._antena(M, t);
      this.fijo = this._place(M, cam.x, cam.z); this.stats.fijos = this.fijo.tris;
    }
    this.detalle.update(cam); this.rotulos.update(cam); this.nivel.update(cam);
    let best = null, bd = BUILD;
    if (!this.obra) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const key = (cx + dx) * 8192 + cz + dz; if (this.chunks.has(key) || !this.features.has(key)) continue;
      const d = Math.hypot((cx + dx + 0.5) * CHUNK - cam.x, (cz + dz + 0.5) * CHUNK - cam.z);
      if (d < bd) { bd = d; best = key; }
    }
    if (best !== null) this.obra = { key: best, pasos: this._armar(best, this.features.get(best)) };
    if (this.obra) {
      const fin = performance.now() + turno.pide('paisaje', PRESUPUESTO); let r;
      do r = this.obra.pasos.next(); while (!r.done && performance.now() < fin);
      if (r.done) { this.chunks.set(this.obra.key, r.value); this.stats.tris += r.value.tris; this.stats.chunks++; this.obra = null; }
    }
    for (const [key, c] of this.chunks) {
      const kx = Math.floor(key / 8192), kz = key - kx * 8192;
      if (Math.hypot((kx + 0.5) * CHUNK - cam.x, (kz + 0.5) * CHUNK - cam.z) < DROP) continue;
      for (const o of c.objects) { this.group.remove(o); o.geometry.dispose(); }
      this.stats.tris -= c.tris; this.stats.chunks--; this.chunks.delete(key);
    }
  }
}
