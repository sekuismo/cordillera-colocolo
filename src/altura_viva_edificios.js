// De dónde sale cada edificio para altura_viva.js: la misma planta, altura y ritmo de ventanas y balcones que usa el juego.
// Cada fuente devuelve el mismo registro: { x, z, clase, pisos, t (fachada de fachadas_tipos.js o −1), semilla, techo (polígono),
// y (cota del techo), alt(x, z) si es a dos aguas, ocupado [[x, z, radio]], caras() → [{ ax, az, bx, bz, nx, nz, vanos }] }.
// Un vano: [t0, t1, y0, y1, sale, baranda, piso]; t en metros desde (ax, az), y en cota del mundo, baranda 0 si es ventana.
import { MODULO, grupo } from './fachadas_tipos.js';

const TAU = 2 * Math.PI;
const hashG = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

// El mismo reparto de vanos de fachadaTipo() (fachadas_tipos.js), por piso y paño. Devuelve [x0, y0, x1, y1, baranda] dentro
// del paño, o null. Las oficinas (4) no llevan cosas en la ventana. En el tipo 6 el sorteo depende de la tarjeta: se usa la
// parte que es vidrio en los dos casos.
export function vanoTipo(t, sem, testero, bw, i, k) {
  const s1 = (sem * 0.618) % 1, s2 = (sem * 0.381 + 0.2) % 1, mod = (a, b) => ((a % b) + b) % b;
  if (t === 0) { const m = mod(i + sem, 4); return m === 0 ? [0.12, 0, bw - 0.12, 2.8, 1] : m < 3 ? [0.16, 0.8, bw - 0.16, 2.45, 0] : [bw / 2 - 0.45, 1.1, bw / 2 + 0.45, 2.3, 0]; }
  if (t === 8) { if (testero) return null; return mod(i + sem, 4) === 0 ? [bw / 2 - 0.6, 1.5, bw / 2 + 0.6, 2.2, 0] : [0.55, 0.95, bw - 0.55, 2.2, 0]; }
  if (t === 1) {
    if (testero) return i === 1 ? [bw / 2 - 0.5, 1.1, bw / 2 + 0.5, 2.3, 0] : null;
    const m = mod(i + Math.floor(sem / 2), 3); return m < 2 ? [m === 0 ? 0.25 : 0, 0, m === 0 ? bw : bw - 0.25, 2.85, 0.95] : [0.8, 0.95, bw - 0.8, 2.35, 0];
  }
  if (t === 2) {
    if (testero && s1 < 0.55) return i % 2 === 1 ? [bw / 2 - 0.35, 1, bw / 2 + 0.35, 2.3, 0] : null;
    const m = mod(i + sem, 3); return [m === 0 ? 0.18 : 0, 0, m === 2 ? bw - 0.18 : bw, 2.78, s2 < 0.75 ? 1 : 0.95];
  }
  if (t === 3) return testero ? null : [0.12, 0.95, bw - 0.12, 2.5, 0];
  if (t === 5) { if (testero) return null; const m = mod(i + sem, 4); return m === 0 ? [0.35, 0.95, bw - 0.35, 3.0, -1] : m === 1 ? [bw / 2 - 0.3, 1.3, bw / 2 + 0.3, 2.1, 0] : [0.7, 0.95, bw - 0.7, 2.2, 0]; } // −1: paño abierto de la escala
  if (t === 6) return testero && s1 < 0.5 ? null : [0.5, 0.25, bw - 0.5, 2.5, 0];
  if (t === 7) { const bal = s2 < 0.75 && mod(i + sem, 2) === 0 && !testero; return !testero || i % 2 === 1 ? [bw / 2 - 0.58, bal ? 0.1 : 0.75, bw / 2 + 0.58, 2.4, bal ? 0.95 : 0] : null; }
  return null;
}

// Los cuatro lados de un rectángulo girado, en el orden y sentido en que corre la u de las fachadas.
function rectangulo(x, z, L, W, giro) {
  const co = Math.cos(giro), si = Math.sin(giro), q = (u, v) => [x + u * co + v * si, z - u * si + v * co];
  return [q(L / 2, W / 2), q(L / 2, -W / 2), q(-L / 2, -W / 2), q(-L / 2, W / 2)];
}
function lado(a, b, cx, cz) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
  if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[1] + b[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
  return { ax: a[0], az: a[1], bx: b[0], bz: b[1], L, nx, nz, vanos: [] };
}
// Vanos de un lado pintado por fachadaTipo: n paños, pisos desde y1 (cota del piso 1) de alto h. escala: alto real / 3,1.
function vanosTipo(c, t, sem, testero, n, bw, pisos, y0, h) {
  const e = h / 3.1, a = c.L / n;
  for (let k = 1; k < pisos; k++) for (let i = 0; i < n; i++) {
    const o = vanoTipo(t, sem, testero, bw, i, k); if (!o) continue;
    const esc = a / bw, t0 = (i + Math.max(0, o[0] / bw) * 1) * a, t1 = (i + Math.min(1, o[2] / bw)) * a;
    if (t1 - t0 > 0.4 * esc) c.vanos.push([t0 + 0.03, t1 - 0.03, y0 + k * h + o[1] * e, y0 + k * h + Math.min(o[3], 2.95) * e, 0, o[4] * e, k]);
  }
}
export const popular = (x, z) => { const g = grupo(x, z); return g === 5 || g === 8; };

// Torres de city.js (5 pisos o más).
export function deTorre(e) {
  const { x, z, L, W, giro, pisos, y0, T, azotea } = e, H = pisos * 3.1 + 1.5, E = rectangulo(x, z, L, W, giro);
  return {
    x, z, L, W, giro, pisos, t: T.t, semilla: T.semilla, clase: 'torre', placa: T.placa, color: T.color, y: y0 + H, base: y0 + 1.5,
    techo: E, ocupado: azotea ? [[azotea.x, azotea.z, Math.hypot(azotea.l, azotea.w) / 2 + 0.3]] : [], sala: !!azotea, salaBox: azotea, parapeto: false, popular: popular(x, z),
    caras() {
      const corto = Math.min(L, W) / Math.max(L, W) < 0.75;
      return [0, 1, 2, 3].map((i) => {
        const c = lado(E[i], E[(i + 1) % 4], x, z), n = Math.max(1, Math.round(c.L / MODULO[T.t]), Math.ceil(c.L / 6.3));
        const testero = corto && c.L < 18 && c.L < Math.max(L, W) - 0.01;
        vanosTipo(c, T.t, T.semilla, testero, n, Math.min(127, Math.round(c.L / n * 20)) * 0.05, pisos, y0 + 1.5, 3.1); c.testero = testero; return c;
      });
    },
  };
}

// Las casas de tres pisos o más de props.js (blocks) y los galpones. (x, z, giro, cod, alto) como quedan en props.real[5].
export function deCasa(x, z, giro, cod, alto, galpon, hf) {
  let v = Math.max(0, Math.floor(0.02 - giro / TAU)); const rot = giro + TAU * v;
  let tipoCasa = 0;
  if (v > 1999.5) { const k = Math.floor((v + 0.5) / 200); v -= 200 * k; tipoCasa = k - 9; }
  const fach = v > 199.5 ? Math.floor(v / 200) - 1 : -1;
  if (cod >= 0) return null;
  const q = -cod, L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, pisos = alto < 0.95 ? 1 : Math.max(1, Math.floor(alto));
  if (!galpon && (pisos < 3 || pisos > 4 || L * W < 90)) return null;
  const yp = hf.height(x, z, true) - 0.5; let H = pisos * 2.9 + 0.3 + (pisos < 3 ? (((alto * 7.31) % 1) - 0.35) * 0.9 : 0), k = pisos > 2 ? 0.04 : 0;
  if (tipoCasa > 0 && !galpon) return null; // casa de tres pisos con techo de casa: es cosa de casas_vivas.js
  if (galpon) {
    if (Math.min(L, W) < 9) return null;
    H = Math.max(H, 3.6 + 2.8 * Math.max(0, Math.min(1, (L * W - 200) / 1600)) + (((alto * 7.31) % 1) - 0.5) * 1.1); k = Math.min(2.4, W * 0.07) / 1.4;
  }
  const E = rectangulo(x, z, L, W, rot), co = Math.cos(rot), si = Math.sin(rot), y = yp + H, sube = 1.4 * k;
  const r = {
    x, z, L, W, giro: rot, pisos, t: fach, semilla: Math.floor(((alto * 57.31) % 1) * 32), clase: galpon ? 'galpon' : 'block', y, base: yp + 0.5, techo: E, ocupado: [], parapeto: false, popular: popular(x, z),
    caras() {
      return [[[-L / 2, W / 2], [L / 2, W / 2], L], [[L / 2, -W / 2], [-L / 2, -W / 2], L], [[L / 2, W / 2], [L / 2, -W / 2], W], [[-L / 2, -W / 2], [-L / 2, W / 2], W]].map(([a, b, largo]) => {
        const p = ([u, w]) => [x + u * co + w * si, z - u * si + w * co], c = lado(p(a), p(b), x, z);
        if (fach >= 0) {
          const n = Math.max(1, Math.floor(largo / MODULO[fach] + 0.5)), testero = Math.min(L, W) <= 0.75 * Math.max(L, W) && largo <= Math.min(18, Math.max(L, W) - 0.01);
          vanosTipo(c, fach, this.semilla, testero, n, Math.min(127, Math.floor(largo / n * 20 + 0.5)) * 0.05, pisos, yp, H / pisos); c.testero = testero;
        }
        return c;
      });
    },
  };
  if (galpon) r.alt = (px, pz) => y + sube * Math.max(0, 1 - Math.abs((px - x) * si + (pz - z) * co) / (W / 2)); // cumbrera a lo largo
  else r.y = y + 0.03;
  return r;
}

// Torres con ficha (conjuntos.js): los vanos vienen anotados al armarlas.
export function deFicha(ed) {
  const { caras, y, F } = ed.altura, P = F.contorno, H = F.pisos * F.alto_piso;
  const ocupado = (F.cuerpos || []).map((c) => [c.c[0], c.c[1], Math.hypot(c.largo, c.ancho) / 2 + 0.3]);
  if (F.dos_aguas) ocupado.push([F.dos_aguas.c[0], F.dos_aguas.c[1], Math.hypot(F.dos_aguas.largo, F.dos_aguas.ancho) / 2]);
  const y0 = y - H;
  return {
    x: ed.x, z: ed.z, L: ed.largo, W: ed.ancho, giro: -ed.rumbo, pisos: F.pisos, t: 0, semilla: (F.numero || 0) % 32, clase: 'torre', y: y + 0.05, base: y0 + 0.15, techo: P, ocupado, sala: ocupado.length > 0, parapeto: true,
    popular: popular(ed.x, ed.z), zocalo: !!F.zocalo?.marquesina,
    caras: () => caras.map((c) => { const L = Math.hypot(c.bx - c.ax, c.bz - c.az); return { ...c, L, vanos: c.vanos.map(([t0, t1, a, b, o, bar, k]) => [t0, t1, y0 + a, y0 + b, o, bar, k]) }; }),
  };
}

// Blocks y torres de las villas (conjuntos.js, por piezas): las mismas medidas con que se arman.
export function deVilla(ed) {
  const { T } = ed, ux = Math.cos(ed.rumbo), uz = Math.sin(ed.rumbo), l = ed.largo / 2, w = ed.ancho / 2, hp = T.alto_piso, es = ed.es || 1;
  const P = (t, s) => [ed.x + ux * t - uz * s, ed.z + uz * t + ux * s];
  const block = T.familia === 'block', H = T.pisos * hp;
  const E = [P(l, w), P(l, -w), P(-l, -w), P(-l, w)];
  return {
    x: ed.x, z: ed.z, L: ed.largo, W: ed.ancho, giro: -ed.rumbo, pisos: T.pisos, t: block ? 5 : 3, semilla: Math.floor(Math.abs(ed.x * 7 + ed.z)) % 32, clase: block ? 'block' : 'torre', villa: true,
    y: ed.y0 + H + (block ? 0.55 : T.bandas ? 0.9 : 1.1), base: ed.y0 + 0.15, techo: E, ocupado: block ? [] : [[ed.x, ed.z, 4]], sala: !block, parapeto: false, popular: false,
    caras() {
      const linea = (s, fuera) => { const c = lado(P(-l, s), P(l, s), ed.x, ed.z); c.signo = fuera; return c; }, caras = [];
      if (block) {
        const esc = T.escalera ? T.escalera.largo : 0, t0 = -l + 0.35, t1 = l - esc - 0.35, N = Math.max(1, Math.round((t1 - t0) / T.modulo)), mod = (t1 - t0) / N, ex = mod / T.modulo;
        const A = T.cara_a, B = T.cara_b, bc = B.balcon || {}, sB = (T.ancho / 2 - B.vuelo) * es, b = linea(sB, 1), a = linea((-T.ancho / 2) * es, -1);
        for (let k = 0; k < N; k++) {
          const u = t0 + l + k * mod;
          for (let f = 0; f < T.pisos; f++) {
            const y = ed.y0 + f * hp;
            if ((B.balcones || []).includes(f)) b.vanos.push([u + 0.45 * ex, u + T.modulo * (bc.fraccion ?? 0.52) * ex - 0.05, y + 0.18, y + hp - 0.3, B.vuelo * es, 0.82, f]);
            else if (!B.ventanas && f > 0) b.vanos.push([u + 0.4 * ex, u + mod - 0.15, y + 0.97, y + hp - 0.27, 0.03, 0, f]);
            if ((A.pasillos || []).includes(f) && f > 0) a.vanos.push([u + 0.1, u + mod - 0.1, y + 0.18, y + hp - 0.2, 0, 0.82, f, true]); // pasillo común: ni se cierra ni lleva toldo
          }
        }
        caras.push(a, b);
      } else {
        for (const sg of [-1, 1]) {
          const v = T.bandas ? (T.bandas.vuelo ?? 1.3) * es : 0; if (!T.bandas && sg > 0) continue;
          const s = sg * (w + (T.bandas ? v : 1.2 * es)), c = linea(s, sg), a = T.bandas ? 0.15 : l * 0.7, b = T.bandas ? ed.largo - 0.15 : ed.largo - 0.6 * (ed.ex || 1);
          for (let f = 1; f < T.pisos; f++) { const y = ed.y0 + f * hp, n = Math.max(1, Math.round((b - a) / 3.4)), m = (b - a) / n; for (let k = 0; k < n; k++) c.vanos.push([a + k * m + 0.1, a + (k + 1) * m - 0.1, y + 0.18, y + hp - 0.15, 0, 0.82, f]); }
          caras.push(c);
        }
      }
      return caras;
    },
  };
}

// Edificios del centro (urban.js). u: su zona.
export function deUrbano(u, b) {
  const x0 = u.x0, z0 = u.z0, r = b.rings[0], d = b.F?.d || 0, H = b.alto - d;
  const techo = r.map(([x, z]) => [x + x0, z + z0]);
  let x = 0, z = 0; for (const p of techo) { x += p[0] / techo.length; z += p[1] / techo.length; }
  const cx = u._centro(b), sala = b.alto > 18 && b.tipo > 4 && !b.cub;
  return {
    x, z, L: Math.sqrt(b.area ?? 300), W: Math.sqrt(b.area ?? 300), giro: 0, pisos: Math.max(1, Math.round(b.alto / 3.1)), t: -1, urbano: b.tipo, semilla: Math.floor(b.seed * 32), clase: 'centro', y: b.techo, base: b.piso, techo,
    ocupado: sala ? [[cx[0] + x0, cx[1] + z0, 3.8]] : [], sala, parapeto: true, popular: false, plano: !b.cub && !b.puntas.length && !(b.F?.r),
    caras() {
      const V = b.vent; if (!V || b.tipo === 8) return [];
      return (b.panos || []).map(([ax, az, bx, bz, nx, nz, u0, L, piso]) => {
        const c = { ax: ax + x0, az: az + z0, bx: bx + x0, bz: bz + z0, nx, nz, L: Math.hypot(bx - ax, bz - az), vanos: [] };
        const pb = Math.min(b.pb, H * 0.8), alto = (H - pb) / V.pisos, nm = Math.max(1, Math.floor(L / b.mod + 0.5)), an = L / nm, hw = 0.5 * an * V.w[0];
        if (!(V.w[0] > 0.01) || alto < 1.8) return c;
        for (let i = Math.floor(u0 / an); (i + 0.5) * an < u0 + c.L; i++) {
          const m = (i + 0.5) * an - u0; if (m - hw < 0.05 || m + hw > c.L - 0.05) continue;
          for (let k = 0; k < V.pisos; k++) { const y = piso + d + pb + k * alto; if (k || pb > 2) c.vanos.push([m - hw, m + hw, y + V.w[1] * alto, y + V.w[2] * alto, 0.02, V.hierro ? 0.85 : 0, k + 1]); }
        }
        return c;
      });
    },
  };
}

// Supermercados y tiendas grandes (equipamiento.js): techo plano a la altura de su volumen.
export function deMall(o, hf) {
  if (o.cls !== 5 || !o.main) return null;
  let alto = -1e9, bajo = 1e9, A = 0; const P = o.P;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const h = hf.height(P[i][0], P[i][1], true); alto = Math.max(alto, h); bajo = Math.min(bajo, h); A += (P[j][0] - o.x) * (P[i][1] - o.z) - (P[i][0] - o.x) * (P[j][1] - o.z); }
  if (Math.abs(A / 2) < 300) return null;
  return { x: o.x, z: o.z, L: o.R, W: o.R, giro: 0, pisos: o.pisos, t: -1, semilla: Math.floor(Math.abs(o.x + o.z)) % 32, clase: 'mall', y: Math.min(alto, bajo + 1.6) + o.H, base: bajo, techo: P, ocupado: o.spire ? [[o.spire[0], o.spire[1], 3]] : [], parapeto: true, popular: false, caras: () => [] };
}
