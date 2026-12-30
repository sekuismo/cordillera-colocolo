// Lo que la historia pone en la calle: cómo va vestido cada personaje, la bicicleta y la micro que se toma.
// Las personas y la micro usan las mismas mallas que la gente y el tránsito (gente.js, autos2.js); aquí solo se dice quién es quién.
import * as THREE from 'three';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';
import { P } from './gente.js';
import { color } from './vida.js';
import { eligeMicro, MODELOS } from './autos2.js';
import { luz } from './transito.js';

export const POSE = P;
const dirA = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const enAngulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- personas ----------
// arriba: 0 polera, 1 camisa, 2 camisa de manga larga. abajo: 0 jeans, 1 pantalón, 3 falda. chaleco 3: el de colegio, azul oscuro.
const base = { sexo: 'h', corte: 'corto', arriba: 0, abajo: 0, chaleco: 0, mochila: false, barba: false, jockey: false, mono: null, cs: ['2F3E57', '2F3F5C', '17120F', 'B98663', 'E8E6E0', '17181A', 'EDEDEA'], manga: 0.36, pierna: 0.975, alto: 1, semilla: 0.4, escala: 1 };
const uniforme = { arriba: 2, abajo: 1, chaleco: 3, manga: 0.95, cs: ['EDEBE6', '33363A', '17120F', 'B98663', '17181A', '2B3348', 'EDEDEA'] };
export const QUIEN = {
  juanchelo: { nombre: 'Juan Chelo', ...base, ...uniforme, corte: 'volumen', mochila: true, alto: 0.98, semilla: 0.31, escala: 0.97 },
  josefina: { nombre: 'Josefina', ...base, ...uniforme, sexo: 'm', corte: 'largo', mochila: true, alto: 0.94, semilla: 0.72, escala: 0.95, cs: ['EDEBE6', '33363A', '2E2018', 'C99B7C', '17181A', '6E2F31', 'EDEDEA'] },
  flaco: { ...base, corte: 'rapado', jockey: true, barba: true, manga: 0.95, alto: 1.03, semilla: 0.12, cs: ['23252A', '26324A', '17120F', 'A87250', 'E8E6E0', '17181A', 'B5232A'] },
  alumno1: { ...base, ...uniforme, corte: 'rapado', mochila: true, alto: 0.95, semilla: 0.55, cs: ['EDEBE6', '33363A', '241A14', 'A87250', '17181A', '4E5A40', 'EDEDEA'] },
  alumna2: { ...base, ...uniforme, sexo: 'm', corte: 'corto', mono: 'cola', alto: 0.92, semilla: 0.9, cs: ['EDEBE6', '33363A', '17120F', 'BF8F6E', '17181A', '17181A', 'EDEDEA'] },
  inspector: { ...base, corte: 'corto', arriba: 1, abajo: 1, barba: true, manga: 0.95, alto: 1.02, semilla: 0.47, cs: ['8FA3B5', '3A3D42', '241A14', 'B98663', '2A2320', '17181A', 'EDEDEA'] },
  viejo: { ...base, corte: 'corto', arriba: 1, abajo: 0, barba: true, manga: 0.95, alto: 0.98, semilla: 0.63, encorva: 0.1, cs: ['4A4538', '3A4048', '9A9690', 'B08262', '3B2E24', '17181A', 'EDEDEA'] },
  carabinero: { ...base, corte: 'rapado', jockey: true, arriba: 2, abajo: 1, manga: 0.95, alto: 1.03, semilla: 0.21, cs: ['56633F', '3C4A2E', '17120F', 'B98663', '17181A', '17181A', '3C4A2E'] },
  profesor: { ...base, corte: 'corto', arriba: 1, abajo: 1, manga: 0.95, alto: 1, semilla: 0.36, cs: ['B9B4A6', '4A4036', '3A2C22', 'C99B7C', '2A2320', '17181A', 'EDEDEA'] },
  cogotero: { ...base, corte: 'rapado', jockey: true, manga: 0.95, alto: 1.02, semilla: 0.17, cs: ['4B1F22', '23262B', '17120F', 'A87250', 'E8E6E0', '17181A', '17181A'] },
  vecina: { ...base, sexo: 'm', corte: 'corto', arriba: 0, abajo: 1, alto: 0.92, semilla: 0.58, encorva: 0.06, cs: ['7A4A62', '3B3F4A', '8C8780', 'B98663', '2A2320', '17181A', 'EDEDEA'] },
  ernesto: { ...base, corte: 'corto', arriba: 1, abajo: 1, barba: true, manga: 0.36, alto: 1.01, semilla: 0.44, cs: ['7C1F1F', '2C2A28', '2B2522', 'B08262', '3B2E24', '17181A', 'C9A13B'] },
  fernanda: { ...base, sexo: 'm', corte: 'largo', arriba: 2, abajo: 0, manga: 0.95, alto: 0.94, semilla: 0.66, encorva: 0.05, cs: ['8A7F95', '3A4A63', '2A1E18', 'C99B7C', '6B5A50', '17181A', 'EDEDEA'] },
  polito: { ...base, corte: 'rapado', arriba: 0, abajo: 0, manga: 0.95, alto: 0.95, semilla: 0.08, encorva: 0.08, cs: ['6B6F72', '3F4652', '17120F', 'A87250', '8C8780', '17181A', 'EDEDEA'] },
  carabinera: { ...base, sexo: 'm', corte: 'corto', mono: 'cola', jockey: true, arriba: 2, abajo: 1, manga: 0.95, alto: 0.97, semilla: 0.83, cs: ['56633F', '3C4A2E', '241A14', 'C99B7C', '17181A', '17181A', '3C4A2E'] },
};
// Juan Chelo sin uniforme, y con lo que se compra.
QUIEN.juanchelo_calle = { ...QUIEN.juanchelo, arriba: 0, abajo: 0, chaleco: 0, mochila: false, manga: 0.36, cs: ['4C5A52', '2F3F5C', ...QUIEN.juanchelo.cs.slice(2, 4), 'E8E6E0', '17181A', 'EDEDEA'] };
QUIEN.juanchelo_nuevo = { ...QUIEN.juanchelo_calle, arriba: 0, manga: 0.95, jockey: true, cs: ['F2F1EE', '15171B', ...QUIEN.juanchelo.cs.slice(2, 4), 'E0402B', '17181A', 'E0402B'] };
// Devuelve una persona lista para vida.elenco. sol y altura del suelo los pone quien la mueve.
export function persona(id, x = 0, z = 0, yaw = 0) {
  const o = QUIEN[id], c = o.cs.map(color), falda = o.abajo === 3;
  c.push(o.arriba | (o.abajo << 3) | (o.mochila ? 32 : 0) | (o.barba ? 256 : 0) | (o.chaleco << 10));
  const q = { sexo: o.sexo, rol: null, corte: o.corte, mono: o.mono, jockey: o.jockey, casco: false, mochila: o.mochila, cartera: false, bolsa: false, audi: false, bici: false, falda, telefono: false, cruza: false,
    c, manga: o.manga, pierna: o.pierna, cabeza: 1, lean: 0.03 + (o.encorva || 0), brazada: 0.32, vaiven: 0.8, escala: o.escala, semilla: o.semilla, grueso: 0, edad: 'joven', p: [null, null, null], v: null };
  return { id, nombre: o.nombre, x, y: 0, z, yaw, cara: yaw, dir: yaw, fase: 0, ciclo: 0, alto: o.alto, ancho: 1, pres: 1, sol: 1, v: 0, wx: 0, wz: 0, debe: 0, est: null, fase2: 0, mano: 0, pose: undefined, fino: true, q,
    c0: c[0], c1: c[1], c2: c[2], c3: c[3], acc: 4 }; // estos cinco, solo para la figura antigua (?gente=0)
}

// ---------- la bicicleta ----------
const RUEDA = 0.33, EJES = [0.53, -0.5]; // radio y dónde va cada eje, a lo largo (m)
function tubo(a, b, r, lados = 6) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), lados, 1);
  g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(...a); return g;
}
function junta(partes, mat) {
  const p = [], n = [], c = [];
  for (const [g0, col] of partes) {
    const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) c.push(...col); g0.dispose(); g.dispose();
  }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}
export const material = ({ env, shadowTex, manifest }) => new THREE.ShaderMaterial({ uniforms: { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } }, vertexShader: SOLID_VERT.replace('vN = normal;', 'vN = mat3(modelMatrix) * normal;'), fragmentShader: SOLID_FRAG, side: THREE.DoubleSide });
export class Bici {
  constructor(luz) {
    const mat = material(luz);
    const ROJO = [0.36, 0.035, 0.03], NEGRO = [0.018, 0.018, 0.02], METAL = [0.32, 0.33, 0.35], CAJA = [0, 0.3, 0], ASIENTO = [0, 0.84, -0.22], TIJA = [0, 0.94, -0.25], CUELLO = [0, 0.86, 0.36], ABAJO = [0, 0.68, 0.41];
    const marco = [[tubo(ASIENTO, CUELLO, 0.018), ROJO], [tubo(CAJA, ABAJO, 0.02), ROJO], [tubo(CAJA, TIJA, 0.016), ROJO], [tubo(CUELLO, ABAJO, 0.022), ROJO], [tubo(CUELLO, [0, 1.02, 0.32], 0.014), METAL]];
    for (const s of [-1, 1]) {
      marco.push([tubo([s * 0.05, 0.68, 0.41], [s * 0.055, RUEDA, EJES[0]], 0.012), ROJO], [tubo([s * 0.02, 0.3, -0.02], [s * 0.055, RUEDA, EJES[1]], 0.01), ROJO], [tubo([s * 0.02, 0.8, -0.215], [s * 0.055, RUEDA, EJES[1]], 0.009), ROJO]);
      marco.push([tubo([0, 1.02, 0.32], [s * 0.2, 1.05, 0.33], 0.012), METAL], [tubo([s * 0.19, 1.05, 0.33], [s * 0.31, 1.04, 0.29], 0.017), NEGRO]);
    }
    const sillin = new THREE.BoxGeometry(0.14, 0.05, 0.27); sillin.translate(0, 0.955, -0.24); marco.push([sillin, NEGRO]);
    const rueda = () => {
      const llanta = new THREE.TorusGeometry(RUEDA - 0.018, 0.02, 6, 28), aro = new THREE.TorusGeometry(RUEDA - 0.045, 0.008, 4, 24), l = [[llanta, NEGRO], [aro, METAL], [tubo([0, 0, -0.05], [0, 0, 0.05], 0.018), METAL]];
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; l.push([tubo([0, 0, k % 2 ? 0.02 : -0.02], [Math.cos(a) * (RUEDA - 0.05), Math.sin(a) * (RUEDA - 0.05), 0], 0.0028, 3), METAL]); }
      for (const [g] of l) g.rotateY(Math.PI / 2); return junta(l, mat);
    };
    this.ruedas = EJES.map((z) => { const m = rueda(); m.position.set(0, RUEDA, z); return m; });
    const biela = []; const plato = new THREE.CylinderGeometry(0.085, 0.085, 0.008, 18); plato.rotateZ(Math.PI / 2); plato.translate(0.035, 0, 0); biela.push([plato, METAL]);
    for (const s of [-1, 1]) { biela.push([tubo([s * 0.055, 0, 0], [s * 0.07, -s * 0.165, 0], 0.011), METAL]); const q = new THREE.BoxGeometry(0.09, 0.022, 0.085); q.translate(s * 0.12, -s * 0.165, 0); biela.push([q, NEGRO]); }
    this.biela = junta(biela, mat); this.biela.position.set(...CAJA);
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.add(junta(marco, mat), ...this.ruedas, this.biela); this.root.name = 'bici';
    this.pedal = 0; this.x = this.z = this.y = this.yaw = 0; this.montada = false;
  }
  // Estacionada: queda apoyada en su pata.
  deja(x, y, z, yaw) { Object.assign(this, { x, y, z, yaw, montada: false }); this.root.position.set(x, y, z); this.root.rotation.set(0, yaw, 0.13); this.root.visible = true; }
  // Con alguien arriba. empuja: va pedaleando (si no, rueda sola). inclina: hacia el lado de la curva.
  anda(dt, x, y, z, yaw, v, empuja, inclina, pend) {
    Object.assign(this, { x, y, z, yaw, montada: true }); this.root.visible = true; this.root.position.set(x, y, z); this.root.rotation.set(-pend, yaw, inclina);
    for (const r of this.ruedas) r.rotation.x += (v * dt) / RUEDA;
    if (empuja) this.pedal = (this.pedal + ((v * dt) / 4.6) * Math.PI * 2) % (Math.PI * 2);
    this.biela.rotation.x = this.pedal;
  }
}

// ---------- cosas sueltas ----------
const caja = (x, y, z, a, h, l) => { const g = new THREE.BoxGeometry(a, h, l); g.translate(x, y, z); return g; };
const redondo = (x, y, z, a, h, l) => { const g = new THREE.CapsuleGeometry(0.5, 0.55, 4, 12); g.scale(a, h / 1.55, l); g.translate(x, y, z); return g; };
const camping = (mat, C) => junta([[redondo(0, 0.33, 0, 0.33, 0.62, 0.26), C], [redondo(0, 0.61, -0.01, 0.3, 0.16, 0.26), [0.03, 0.035, 0.04]], [redondo(0, 0.24, -0.13, 0.24, 0.3, 0.12), C.map((c) => c * 0.75)], [redondo(-0.17, 0.26, 0, 0.1, 0.24, 0.16), C.map((c) => c * 0.75)], [redondo(0.17, 0.26, 0, 0.1, 0.24, 0.16), C.map((c) => c * 0.75)], [tubo([-0.21, 0.0, -0.02], [0.21, 0.0, -0.02], 0.075, 12), [0.1, 0.12, 0.16]],
  ...[-0.09, 0.09].map((x) => [caja(x, 0.35, -0.135, 0.022, 0.55, 0.012), [0.02, 0.02, 0.02]])], mat);
const COSAS = {
  // Bolso de viaje oscuro, con correas. El origen queda abajo, al medio.
  bolso(mat) {
    const TELA = [0.022, 0.026, 0.034], CINTA = [0.1, 0.09, 0.07], g = new THREE.CylinderGeometry(0.17, 0.17, 0.62, 10); g.rotateX(Math.PI / 2); g.scale(1, 0.92, 1); g.translate(0, 0.16, 0); const l = [[g, TELA], [caja(0, 0.02, 0, 0.28, 0.04, 0.58), TELA]];
    for (const z of [-0.15, 0.15]) { const a = new THREE.TorusGeometry(0.175, 0.012, 4, 14); a.scale(1, 0.95, 2.4); a.translate(0, 0.16, z); l.push([a, CINTA]); }
    for (const x of [-0.05, 0.05]) l.push([tubo([x, 0.3, -0.15], [x * 0.4, 0.44, -0.05], 0.011), CINTA], [tubo([x, 0.3, 0.15], [x * 0.4, 0.44, 0.05], 0.011), CINTA], [tubo([x * 0.4, 0.44, -0.05], [x * 0.4, 0.44, 0.05], 0.014), CINTA]);
    return junta(l, mat);
  },
  // Escaño de plaza: listones de madera sobre patas de hormigón. Se sienta mirando hacia +z.
  banca(mat) {
    const MAD = [0.19, 0.085, 0.035], HOR = [0.3, 0.29, 0.27], l = [];
    for (const x of [-0.65, 0.65]) l.push([caja(x, 0.2, 0, 0.12, 0.4, 0.42), HOR], [caja(x, 0.6, -0.24, 0.08, 0.5, 0.06), HOR]);
    for (const z of [-0.13, 0, 0.13]) l.push([caja(0, 0.42, z, 1.7, 0.04, 0.11), MAD]); for (const y of [0.6, 0.76]) l.push([caja(0, y, -0.2, 1.7, 0.11, 0.035), MAD]);
    return junta(l, mat);
  },
  // Mochila de camping: alta, con el saco de dormir abajo y la colchoneta arriba. Va a la espalda.
  mochilon: (mat) => camping(mat, [0.02, 0.09, 0.075]), mochilon2: (mat) => camping(mat, [0.16, 0.035, 0.03]),
  // Bolsas de tienda, dos en cada mano.
  bolsas(mat) {
    const l = []; for (const [x, z, c] of [[-0.36, 0.06, [0.62, 0.6, 0.55]], [-0.4, -0.12, [0.03, 0.03, 0.035]], [0.36, 0.05, [0.42, 0.05, 0.05]], [0.41, -0.13, [0.6, 0.45, 0.12]]]) { l.push([caja(x, 0.2, z, 0.13, 0.38, 0.32), c]); for (const s of [-0.07, 0.07]) l.push([tubo([x, 0.39, z + s], [x * 0.93, 0.53, z + s * 0.4], 0.006, 4), [0.05, 0.05, 0.05]]); }
    return junta(l, mat);
  },
  // Mesón de la compraventa, con la máquina de contar billetes encima. Se atiende desde atrás (-z).
  meson(mat) {
    const VID = [0.12, 0.15, 0.17], MAD = [0.1, 0.05, 0.03], ORO = [0.55, 0.36, 0.06], GRIS = [0.2, 0.21, 0.23], l = [[caja(0, 0.45, 0, 1.7, 0.9, 0.55), MAD], [caja(0, 0.93, 0, 1.8, 0.06, 0.62), VID], [caja(0, 0.62, 0.285, 1.5, 0.4, 0.02), VID]];
    for (let x = -0.6; x < 0.7; x += 0.2) l.push([caja(x, 0.56, 0.3, 0.09, 0.05, 0.02), ORO]); l.push([caja(0.45, 1.06, 0, 0.3, 0.2, 0.26), GRIS], [caja(0.45, 1.19, -0.05, 0.24, 0.09, 0.12), GRIS], [caja(0.45, 1.06, 0.135, 0.12, 0.06, 0.012), [0.1, 0.9, 0.35]]);
    return junta(l, mat);
  },
  // Balizas de la patrulla: se prenden por turno (historia.js).
  roja: (mat) => junta([[caja(-0.28, 0, 0, 0.44, 0.13, 0.22), [2.4, 0.05, 0.04]]], mat), azul: (mat) => junta([[caja(0.28, 0, 0, 0.44, 0.13, 0.22), [0.05, 0.16, 2.6]]], mat),
};
export function cosa(nombre, mat) { const m = COSAS[nombre](mat); m.name = nombre; m.rotation.order = 'YXZ'; return m; }
// Un auto que maneja la historia. El tránsito lo ve como a los demás (autos.propios).
export function auto(vida, mod, x, z, yaw) {
  const g = { m: 0, x, y: 0, z, fx: Math.sin(yaw), fz: Math.cos(yaw), wx: 0, wz: 0, debe: 0, d: 0, pres: 1, sol: 1, freno: 0, inc: 0, v: 0, s: 0, via: {}, e: {}, sig: null, l: 2.5, a_: 0.95, n: -1, quieto: 0, noCabe: 0, a: { L: Infinity }, c0: 0, c1: 0, largo: 1, alto: 1, andado: 0 };
  if (vida.autos.flota) vida.autos._viste(g, MODELOS.indexOf(mod === 'patrulla' ? 'suv' : mod), 0.62, 0.5);
  [g.c0, g.c1] = mod === 'patrulla' ? [color('ECEDE8'), color('1E5B38')] : mod === 'sedan' ? [color('5C6166'), color('5C6166')] : [color('5E2A22'), color('5E2A22')]; vida.autos.propios.push(g); return g;
}

// ---------- la micro ----------
const ACELERA = 1.15, FRENA = 1.5; // m/s²; a cada tipo, además, su velocidad y lo que se aguanta en una curva sin que se caiga la gente
export class Micro {
  // tipo: un auto en vez de una micro. 'patrulla' es el de carabineros, que no espera la luz.
  // ruta: su letrero. La H05 es la única que para en Avenida Central y en el colegio (GTFS de DTPM).
  constructor(vida, linea, tipo = null, ruta = 'H05|(M) Valdovinos') {
    this.tipo = tipo; const VMAX = tipo ? 17 : 12.5, LADO = tipo ? 3 : 1.7; this.acel = tipo ? 3 : ACELERA; this.medio = tipo ? 1.3 : 3; this.nariz = tipo ? 2.4 : 6;
    this.vida = vida; this.autos = vida.autos; this.P = linea;
    const s = [0], n = linea.length; for (let k = 1; k < n; k++) s.push(s[k - 1] + Math.hypot(linea[k][0] - linea[k - 1][0], linea[k][1] - linea[k - 1][1]));
    this.s_ = s; this.L = s[n - 1];
    // Tope de velocidad en cada punto: el de la curva (medida en 8 m) y, hacia atrás, lo que alcanza a frenar.
    const v = new Float32Array(n).fill(VMAX);
    for (let k = 1; k < n - 1; k++) { const a = this.pto(s[k] - 4), b = this.pto(s[k]), c = this.pto(s[k] + 4), g = Math.abs(enAngulo(dirA(b, c) - dirA(a, b))); if (g > 0.02) v[k] = Math.max(2.6, Math.min(VMAX, Math.sqrt((LADO * 4) / g))); }
    for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * FRENA * (s[k + 1] - s[k])));
    this.tope = v; this.k = 1; this.pega = 0; this.meta = 0;
    if (tipo) { this.g = auto(vida, tipo, linea[0][0], linea[0][1], 0); this.pon(6); return; }
    const g = (this.g = { m: 1, x: 0, y: 0, z: 0, fx: 0, fz: 1, wx: 0, wz: 0, debe: 0, d: 0, pres: 0, sol: 1, freno: 0, inc: 0, v: 0, s: 0, via: {}, e: {}, sig: null, l: 6.08, a_: 1.275, n: -1, quieto: 0, noCabe: 0, ruta, a: { L: Infinity } }); // lo último, para que el tránsito la vea como a otra micro
    this.autos.flota ? this.autos._viste(g, eligeMicro(0.1), 0.62, 0.5) : Object.assign(g, { c0: 0, c1: 0, largo: 1, alto: 1, andado: 0 });
    vida.autos.propios.push(g); this.pon(6);
  }
  _k(s) { let k = this.k ?? 1; const S = this.s_; if (k >= S.length || S[k - 1] > s) k = 1; while (k < S.length - 1 && S[k] < s) k++; return k; }
  pto(s) { const S = this.s_, k = this._k(s), t = (s - S[k - 1]) / (S[k] - S[k - 1] || 1), a = this.P[k - 1], b = this.P[k]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  pon(s) { this.g.s = s; this.g.v = 0; this.k = 1; this._ubica(1); }
  _ubica(q) {
    const g = this.g, A = this.autos, a = this.pto(g.s + this.medio), b = this.pto(g.s - this.medio), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    g.fx = (a[0] - b[0]) / l; g.fz = (a[1] - b[1]) / l; g.x = (a[0] + b[0]) / 2; g.z = (a[1] + b[1]) / 2;
    const ya = A._y(a[0], a[1], g.fx, g.fz, g.y || undefined), yb = A._y(b[0], b[1], g.fx, g.fz, g.y || undefined); g.y += ((ya + yb) / 2 - g.y) * q; g.inc += (Math.atan2(ya - yb, this.medio * 2) - g.inc) * q; g.sol = this.vida._sol(g.x, g.y + 1.2, g.z);
    this.k = Math.max(1, this._k(g.s - 6));
  }
  // Avanza hacia `hasta` (metros sobre su recorrido) y se detiene ahí. true: ya llegó.
  avanza(dt, hasta, camara) {
    const g = this.g, falta = hasta - g.s; let v = Math.min(this.tope[this._k(g.s)], Math.sqrt(2 * FRENA * Math.max(0, falta)));
    // Los autos de adelante: los sigue; si uno queda pegado o encima, ese auto se va.
    let hueco = 60; const T = this.vida.transito, rojo = T && this.tipo !== 'patrulla' && this._semaforo(T, dt);
    if (rojo && rojo.falta > (g.v * g.v) / (2 * 3.2) - 0.5) hueco = rojo.falta + 2;
    for (const o of this.autos.lista) {
      const dx = o.x - g.x, dz = o.z - g.z; if (dx * dx + dz * dz > 2200) continue; const a = dx * g.fx + dz * g.fz, l = Math.abs(dx * g.fz - dz * g.fx), cs = o.fx * g.fx + o.fz * g.fz;
      if (Math.abs(a) < this.nariz + 1.5 && l < 1.6) { if (!o.fijo) o.fin = true; continue; }
      if (a > 0 && l < 1.9 && cs > 0.4) { const h = a - this.nariz - 2.4; if (h < hueco) { hueco = h; if (this.pega > (this.tipo ? 0.5 : 6) && h < 8 && !o.fijo) { o.fin = true; this.pega = 0; } } }
    }
    v = Math.min(v, Math.sqrt(2 * FRENA * Math.max(0, hueco - 2))); this.pega = g.v < 1 && falta > 3 && !rojo ? this.pega + dt : 0;
    const antes = g.v; g.v = v > g.v ? Math.min(v, g.v + this.acel * dt) : Math.max(v, g.v - 3.2 * dt); if (falta < 0.15) g.v = 0;
    g.freno += ((g.v < antes - 0.004 || g.v < 0.1 ? 1 : 0) - g.freno) * Math.min(1, dt * 8); g.s = Math.min(hasta, g.s + g.v * dt); g.andado += g.v * dt; g.pres = Math.min(1, g.pres + dt);
    this._ubica(1 - Math.exp(-dt * 9)); if (camara) g.d = Math.hypot(g.x - camara.x, g.z - camara.z);
    return falta < 0.6 && g.v < 0.4;
  }
  // El semáforo que viene, si no está en verde: { falta: metros hasta la línea }. El cruce se busca dos veces por segundo.
  _semaforo(T, dt) {
    const g = this.g; if ((this.busca = (this.busca ?? 0) - dt) <= 0) {
      this.busca = 0.5; this.cruce = null; let mejor = 60;
      for (const [e, j] of T.juntas) {
        const dx = j.x - g.x, dz = j.z - g.z; if (dx * dx + dz * dz > 4900 || e.fin[0] * g.fx + e.fin[1] * g.fz < 0.8) continue;
        const a = dx * g.fx + dz * g.fz; if (a - j.radio - 9 < -1 || a > mejor || Math.abs(dx * g.fz - dz * g.fx) > 12 || !T.junta(e).sem) continue;
        mejor = a; this.cruce = { j, grupo: T.grupo(j, g.fx, g.fz) };
      }
    }
    const c = this.cruce; if (!c || !luz(c.j.desfase, c.grupo, this.autos.t)) return null;
    const falta = (c.j.x - g.x) * g.fx + (c.j.z - g.z) * g.fz - c.j.radio - 9; return falta > -1 ? { falta } : null;
  }
  quita() { const l = this.autos.propios, i = l.indexOf(this.g); if (i >= 0) l.splice(i, 1); }
}
