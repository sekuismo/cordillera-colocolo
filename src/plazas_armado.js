// Qué va en cada plaza, parque y cementerio. Este mismo código corre en el generador (tools/plazas/arma.mjs) y en el juego:
// parte del contorno y los senderos ya redondeados como quedan en el archivo y propone lugares, siempre en el mismo orden.
// Cada propuesta pasa por si(prueba): el generador ejecuta la prueba (¿cabe sin pisar nada?) y anota un bit; el juego no
// la ejecuta, lee el bit. Así lo que se dibuja es exactamente lo revisado, sin guardar posiciones.
// `env` (las pruebas) solo existe en el generador: nada fuera de las funciones de si() puede usarlo.
// Todo lo que sale de aquí (cuántas cosas, cada cuánto, dónde) es supuesto: ver tools/plazas/INFORME.md.
import * as F from './plazas_datos.js';
const { azar } = F;

export const aTramo = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export const enPoli = (p, x, z) => {
  let si = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) si = !si;
  return si;
};
export const areaDe = (p) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += (p[j] - p[0]) * (p[i + 1] - p[1]) - (p[i] - p[0]) * (p[j + 1] - p[1]); return a / 2; };
export const largoDe = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
export const distLinea = (p, x, z) => { let m = 1e9; for (let i = 2; i < p.length; i += 2) m = Math.min(m, aTramo(x, z, p[i - 2], p[i - 1], p[i], p[i + 1])); return m; };
// puntos cada `paso` m a lo largo de una línea, con su dirección
export function camina(p, paso, desde, f) {
  let s = desde, hecho = 0;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], l = Math.hypot(p[i] - ax, p[i + 1] - az); if (l < 0.01) continue;
    const ux = (p[i] - ax) / l, uz = (p[i + 1] - az) / l;
    while (s <= hecho + l) { const t = s - hecho; f(ax + ux * t, az + uz * t, ux, uz, s); s += paso; }
    hecho += l;
  }
}
// rumbo tal que v = (−sin a, cos a) apunte a (dx, dz)
export const mira = (dx, dz) => Math.atan2(-dx, dz);
// el contorno corrido `m` metros hacia adentro, cerrado
export function hacia(p, m) {
  const n = p.length / 2, giro = Math.sign(areaDe(p)) || 1, out = [];
  const nor = (i, j) => { const l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]) || 1; return [(-(p[j * 2 + 1] - p[i * 2 + 1]) / l) * giro, ((p[j * 2] - p[i * 2]) / l) * giro]; };
  for (let k = 0; k <= n; k++) { const i = k % n, a = nor((i + n - 1) % n, i), b = nor(i, (i + 1) % n), d = Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); out.push(p[i * 2] + ((a[0] + b[0]) / d) * m, p[i * 2 + 1] + ((a[1] + b[1]) / d) * m); }
  return out;
}

export function amuebla(o, si, env = null) {
  const cosas = o.cosas.slice(), lineas = [];
  const P = o.p, n = P.length / 2, A = Math.abs(areaDe(P)), giro = Math.sign(areaDe(P)) || 1;
  let cx = 0, cz = 0; for (let i = 0; i < P.length; i += 2) { cx += P[i]; cz += P[i + 1]; } cx /= n; cz /= n;
  const dentro = (x, z) => enPoli(P, x, z);
  const distBorde = (x, z) => { let m = 1e9; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) m = Math.min(m, aTramo(x, z, P[j], P[j + 1], P[i], P[i + 1])); return m; };
  const tramos = o.lineas.filter((l) => l.tipo <= F.ASFALTO), calles = o.lineas.filter((l) => l.tipo === F.CALLE);
  const lagunas = o.lineas.filter((l) => l.tipo === F.AGUA);
  const enSendero = (x, z, m = 0) => tramos.some((t) => distLinea(t.p, x, z) < t.ancho / 2 + m) || lagunas.some((t) => enPoli(t.p, x, z));
  const pon = (t, x, z, a = 0, v = Math.floor(azar(x, z, 3) * 256), L = 0, W = 0) => cosas.push({ t, x, z, a, v, L, W });
  // una cosa redonda de radio r, fuera de los senderos
  const pieza = (t, x, z, r, a, v) => { if (!si(() => !enSendero(x, z, r * 0.6) && env.pieza(x, z, r, t))) return false; pon(t, x, z, a, v); return true; };
  // una banca de 1,8 × 0,6 en (x, z) mirando a (dx, dz)
  const banca = (x, z, dx, dz) => {
    const a = mira(dx, dz);
    if (!si(() => { const ux = Math.cos(a), uz = Math.sin(a); return [-0.9, 0, 0.9].every((s) => !enSendero(x + ux * s, z + uz * s, 0.25)) && env.banca(x, z, ux, uz); })) return false;
    pon(F.BANCA, x, z, a); return true;
  };
  // Trozos de la línea que se pueden poner: un bit por muestra.
  const corta = (p, paso, r, tipo) => {
    const out = []; let t = [], antes = null, ux = 0, uz = 0;
    const cierra = () => { if (t.length >= 4) out.push(t); t = []; };
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], l = Math.hypot(p[i] - ax, p[i + 1] - az), m = Math.max(1, Math.ceil(l / paso));
      for (let k = i === 2 ? 0 : 1; k <= m; k++) {
        const x = ax + ((p[i] - ax) * k) / m, z = az + ((p[i + 1] - az) * k) / m;
        if (si(() => env.muestra(x, z, r, tipo, enSendero))) {
          if (t.length >= 4) { const n2 = Math.hypot(x - antes[0], z - antes[1]) || 1, vx = (x - antes[0]) / n2, vz = (z - antes[1]) / n2; if (vx * ux + vz * uz > 0.999) { t.length -= 2; } ux = vx; uz = vz; }
          else if (t.length === 2) { const n2 = Math.hypot(x - t[0], z - t[1]) || 1; ux = (x - t[0]) / n2; uz = (z - t[1]) / n2; }
          t.push(x, z); antes = [x, z];
        } else cierra();
      }
    }
    cierra();
    return out;
  };

  const cem = o.clase === F.CEMENTERIO, camposanto = o.clase === F.CAMPOSANTO, parque = o.clase === F.PARQUE;
  // muros y rejas, metidos un poco hacia adentro, con los portones que la prueba deja libres
  if (o.marcas & (F.CON_MURO | F.CON_REJA)) {
    const muro = !!(o.marcas & F.CON_MURO), tipo = muro ? F.MURO : F.REJA;
    for (const q of corta(hacia(P, muro ? 0.35 : 0.2), 0.5, muro ? 0.22 : 0.08, tipo)) lineas.push({ tipo, ancho: muro ? 0.3 : cem || parque ? 0.2 : 0.1, p: q });
  }
  for (const l of o.lineas) if (l.tipo === F.SETO) lineas.push(l);

  if (cem) cementerio(); else if (camposanto) camposantos(); else plaza();

  // ---------- plazas y parques ----------
  function plaza() {
    // círculo pavimentado donde se cruzan los senderos, cerca del centro
    let centro = null, md = 0.4 * Math.sqrt(A);
    const prueba = (x, z) => { const d = Math.hypot(x - cx, z - cz); if (d < md) { md = d; centro = [x, z]; } };
    for (let i = 0; i < tramos.length; i++) for (let j = 0; j < tramos.length; j++) {
      if (i === j) continue;
      const a = tramos[i].p, b = tramos[j].p;
      for (let k = 0; k < a.length; k += 2) if (distLinea(b, a[k], a[k + 1]) < 1.5) prueba(a[k], a[k + 1]);
      for (let k = 2; k < a.length; k += 2) for (let q = 2; q < b.length; q += 2) {
        const rx = a[k] - a[k - 2], rz = a[k + 1] - a[k - 1], sx = b[q] - b[q - 2], sz = b[q + 1] - b[q - 1], den = rx * sz - rz * sx; if (Math.abs(den) < 0.1) continue;
        const t = ((b[q - 2] - a[k - 2]) * sz - (b[q - 1] - a[k - 1]) * sx) / den, u = ((b[q - 2] - a[k - 2]) * rz - (b[q - 1] - a[k - 1]) * rx) / den;
        if (t > 0 && t < 1 && u > 0 && u < 1) prueba(a[k - 2] + rx * t, a[k - 1] + rz * t);
      }
    }
    let circulo = null;
    if (centro && A > 350 && azar(cx, cz, 4) < 0.75) {
      for (let r = Math.min(6, Math.max(2.5, Math.sqrt(A) * 0.11)); r >= 2.2; r -= 0.6) if (si(() => env.disco(centro[0], centro[1], r))) {
        pon(F.CIRCULO, centro[0], centro[1], 0, Math.round(r * 10)); circulo = [centro[0], centro[1], r];
        // bancas alrededor, mirando al centro
        for (let k = 0; k < 4; k++) { const g = azar(cx, cz, 5) * 6.28 + k * 1.5708; banca(centro[0] + Math.cos(g) * (r + 0.55), centro[1] + Math.sin(g) * (r + 0.55), -Math.cos(g), -Math.sin(g)); }
        if (azar(cx, cz, 6) < 0.18) pieza(F.MACETERO, centro[0], centro[1], 0.7, 0);
        break;
      }
    }
    // faroles y bancas a lo largo de los senderos, con sus basureros
    const SF = parque ? 24 : 16, SB = parque ? 21 : 12;
    const lista = tramos.filter((t) => !(t.tipo === F.ASFALTO && t.ancho < 2.5)).map((t) => [largoDe(t.p), t]).sort((a, b) => b[0] - a[0]);
    for (const [largo, t] of lista) {
      const hw = t.ancho / 2; let lado = azar(t.p[0], t.p[1], 7) < 0.5 ? 1 : -1;
      camina(t.p, SF, Math.min(largo / 2, 3 + azar(t.p[0], t.p[1], 8) * 5), (x, z, ux, uz) => {
        for (const [s, d] of [[lado, 0], [-lado, 0], [lado, 2.5]]) {
          const px = x + ux * d - uz * s * (hw + 0.45), pz = z + uz * d + ux * s * (hw + 0.45);
          if (pieza(F.FAROL, px, pz, 0.22, mira(uz * s, -ux * s), parque ? 1 : 0)) break;
        }
        lado = -lado;
      });
    }
    let nb = 0;
    for (const [largo, t] of lista) {
      const hw = t.ancho / 2; let lado = azar(t.p[0], t.p[1], 9) < 0.5 ? 1 : -1;
      camina(t.p, SB, Math.min(largo / 2, 5 + azar(t.p[0], t.p[1], 10) * 5), (x, z, ux, uz) => {
        for (const [s, d] of [[lado, 0], [-lado, 0], [lado, 2.5]]) {
          const nx = -uz * s, nz = ux * s, px = x + ux * d + nx * (hw + 0.6), pz = z + uz * d + nz * (hw + 0.6);
          if (banca(px, pz, -nx, -nz)) { if (nb++ % 2 === 0) pieza(F.BASURERO, px + ux * 1.5, pz + uz * 1.5, 0.3, 0); break; }
        }
        lado = -lado;
      });
    }
    // sin bancas ni faroles todavía (chica, o con cancha): unas pocas mirando al centro, desde los bordes
    const anillo = hacia(P, 0.001);
    const orilla = (d, paso, desde, f) => camina(anillo, paso, desde, (x, z, ux, uz) => f(x - uz * giro * d, z + ux * giro * d, ux, uz, -uz * giro, ux * giro));
    const tiene = (t) => cosas.some((c) => c.t === t);
    if (!tiene(F.BANCA)) { let k = 0; orilla(1.3, 9, azar(cx, cz, 11) * 8, (x, z, ux, uz, nx, nz) => { if (k < (A < 400 ? 1 : 3) && banca(x, z, nx, nz)) k++; }); }
    if (!tiene(F.FAROL)) { let k = 0; orilla(1, 19, azar(cx, cz, 12) * 12, (x, z, ux, uz, nx, nz) => { if (k < (A < 400 ? 1 : parque ? 6 : 2) && pieza(F.FAROL, x, z, 0.22, mira(nx, nz), parque ? 1 : 0)) k++; }); }
    if (!tiene(F.BASURERO)) { const b = cosas.find((c) => c.t === F.BANCA); if (b) { const ux = Math.cos(b.a), uz = Math.sin(b.a); pieza(F.BASURERO, b.x + ux * 1.5, b.z + uz * 1.5, 0.3, 0) || pieza(F.BASURERO, b.x - ux * 1.5, b.z - uz * 1.5, 0.3, 0); } }
    // detalles de algunas plazas
    if (azar(cx, cz, 13) < 0.22) { let k = 0; orilla(1.1, 11, azar(cx, cz, 14) * 30, (x, z, ux, uz, nx, nz) => { if (!k && si(() => env.calleCerca(x, z) < 8 && !enSendero(x, z, 0.3) && env.pieza(x, z, 0.4))) { pon(F.MEDIDOR, x, z, mira(-nx, -nz)); k++; } }); }
    if (azar(cx, cz, 15) < 0.1 && A > 500) { let k = 0; orilla(2.2, 13, azar(cx, cz, 16) * 30, (x, z, ux, uz, nx, nz) => { const a = mira(nx, nz); if (!k && si(() => !enSendero(x, z, 1) && env.rect(x, z, a, 5, 0.7))) { pon(F.ESCANO, x, z, a, 0, 5, 0.6); k++; } }); }
    // setos en algún lado, o bolardos en los bordes que dan a la calle
    const r = azar(cx, cz, 17);
    if (!(o.marcas & (F.CON_MURO | F.CON_REJA)) && r < 0.3) {
      const seto = r < 0.14, d = seto ? 0.9 : 0.45;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], l = Math.hypot(bx - ax, bz - az);
        if (l < 6 || (seto && azar(cx + i, cz, 18) >= 0.6)) continue;
        const ux = (bx - ax) / l, uz = (bz - az) / l, nx = -uz * giro, nz = ux * giro;
        const seg = [ax + ux * d + nx * d, az + uz * d + nz * d, bx - ux * d + nx * d, bz - uz * d + nz * d];
        for (const q of corta(seg, 0.6, seto ? 0.35 : 0.12, seto ? F.SETO : F.BOLARDOS)) if (largoDe(q) >= 3) lineas.push({ tipo: seto ? F.SETO : F.BOLARDOS, ancho: seto ? 0.5 : 0.14, p: q });
      }
    }
    // arbustos sueltos en el pasto, de a uno a tres
    const cuantos = Math.min(parque ? 140 : 22, Math.round(A / (parque ? 300 : 80)));
    for (let k = 0, hechos = 0; k < cuantos * 4 && hechos < cuantos; k++) {
      const x = o.x0 + azar(cx, cz, 100 + k * 2) * (o.x1 - o.x0), z = o.z0 + azar(cx, cz, 101 + k * 2) * (o.z1 - o.z0);
      if (!dentro(x, z) || enSendero(x, z, 1.1) || (circulo && Math.hypot(x - circulo[0], z - circulo[1]) < circulo[2] + 1.5)) continue;
      const g = 1 + Math.floor(azar(x, z, 19) * 3);
      for (let j = 0; j < g && hechos < cuantos; j++) { const X = x + (azar(x, z, 20 + j) - 0.5) * 1.8, Z = z + (azar(x, z, 30 + j) - 0.5) * 1.8; if (dentro(X, Z) && !enSendero(X, Z, 0.7) && distBorde(X, Z) > 0.7 && pieza(F.ARBUSTO, X, Z, 0.45)) hechos++; }
    }
  }

  // ---------- cementerios ----------
  // dirección dominante de las calles de adentro (módulo 90°)
  function rumboDominante() {
    let c = 0, s = 0;
    const suma = (p) => { for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), g = Math.atan2(p[i + 1] - p[i - 1], p[i] - p[i - 2]) * 4; c += l * Math.cos(g); s += l * Math.sin(g); } };
    for (const t of tramos) suma(t.p);
    for (const t of calles) suma(t.p);
    if (Math.hypot(c, s) < 30) { c = s = 0; suma(hacia(P, 0.001)); }
    return Math.atan2(s, c) / 4;
  }
  // Un bloque de corridas: se deja solo lo que está libre, a lo largo (tramos continuos de al menos `minimo` m).
  function bloque(t, x, z, a, l, w, minimo, orillaM = 1.2) {
    const ux = Math.cos(a), uz = Math.sin(a), m = Math.max(1, Math.round(l / 0.9)), d = l / m;
    let ini = null;
    for (let i = 0; i <= m + 1; i++) {
      const s = -l / 2 + i * d, ok = i <= m && si(() => env.columna(x + s * ux, z + s * uz, -uz, ux, w, orillaM, enSendero));
      if (ok && ini === null) ini = s;
      else if (!ok && ini !== null) {
        const fin = s - d, largo = fin - ini;
        if (largo >= minimo) { const q = (ini + fin) / 2, X = x + q * ux, Z = z + q * uz; pon(t, X, Z, a, Math.floor(azar(X, Z, 3) * 256), largo, w); if (env) env.tomaRect(X, Z, a, largo, w); }
        ini = null;
      }
    }
  }
  function cipreses(cada) {
    const planta = (x, z, ux, uz, hw) => { for (const s of [1, -1]) { const X = x - uz * s * (hw + 0.8), Z = z + ux * s * (hw + 0.8); if (dentro(X, Z) && distBorde(X, Z) > 1) pieza(F.CIPRES, X, Z, 0.45, 0); } };
    for (const t of tramos) if (t.ancho >= 1.8) camina(t.p, cada, 4, (x, z, ux, uz) => planta(x, z, ux, uz, t.ancho / 2));
    for (const t of calles) camina(t.p, cada, cada / 2, (x, z, ux, uz) => planta(x, z, ux, uz, t.ancho / 2 + 0.3));
  }
  function mobiliario(SF, SB) {
    for (const t of tramos) {
      camina(t.p, SF, 6, (x, z, ux, uz) => { const k = t.ancho / 2 + 0.4; pieza(F.FAROL, x - uz * k, z + ux * k, 0.22, mira(uz, -ux), 0) || pieza(F.FAROL, x + uz * k, z - ux * k, 0.22, mira(-uz, ux), 0); });
      camina(t.p, SB, 14, (x, z, ux, uz) => { const k = t.ancho / 2 + 0.6; banca(x + uz * k, z - ux * k, -uz, ux) || banca(x - uz * k, z + ux * k, uz, -ux); });
    }
  }
  // recorre una retícula girada que cubre el lugar
  function reticula(a, l, w, f) {
    const c = Math.cos(a), s = Math.sin(a); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < P.length; i += 2) { const u = P[i] * c + P[i + 1] * s, v = P[i + 1] * c - P[i] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    for (let i = Math.floor(u0 / l); i <= Math.floor(u1 / l); i++) for (let j = Math.floor(v0 / w); j <= Math.floor(v1 / w); j++) { const u = (i + 0.5) * l, v = (j + 0.5) * w; f(u * c - v * s, u * s + v * c, c, s); }
  }
  function cementerio() {
    const a = rumboDominante(), puerta = cosas.find((c) => c.t === F.PORTADA);
    if (puerta) { const dx = Math.sin(puerta.a), dz = -Math.cos(puerta.a), tx = Math.cos(puerta.a), tz = Math.sin(puerta.a); for (const s of [-1, 1]) pieza(F.FAROL, puerta.x + dx * 3 + tx * s * 4.5, puerta.z + dz * 3 + tz * s * 4.5, 0.22, 0, 0); }
    mobiliario(34, 45);
    cipreses(6.5);
    const chico = A < 30000;
    // nichos contra el muro
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], l = Math.hypot(P[j * 2] - ax, P[j * 2 + 1] - az); if (l < 8) continue;
      const ux = (P[j * 2] - ax) / l, uz = (P[j * 2 + 1] - az) / l, nx = -uz * giro, nz = ux * giro, g = Math.atan2(uz, ux);
      for (let k = 0, m = Math.ceil(l / 22); k < m; k++) { const s = ((k + 0.5) * l) / m, x = ax + ux * s + nx * 1.9, z = az + uz * s + nz * 1.9; if (azar(x, z, 40) < (chico ? 0.7 : 0.4)) bloque(F.PABELLON, x, z, g, l / m - 1.5, 1.5, 4, 0.8); }
    }
    reticula(a, 24, 17, (x, z, c, s) => {
      if (!dentro(x, z) && distBorde(x, z) > 14) return;
      const d = puerta ? Math.hypot(x - puerta.x, z - puerta.z) : 100, r = azar(x, z, 41), r2 = azar(x, z, 42);
      const [maus, pab] = d < (chico ? 45 : 110) ? [0.6, 0.9] : chico ? [0.15, 0.3] : d < 320 ? [0.27, 0.68] : [0.1, 0.4];
      const en = (v) => [x - s * v, z + c * v];
      if (r < maus) for (const v of [-5.6, 0, 5.6]) bloque(F.MAUSOLEOS, ...en(v), a, 22, 2.5, 2.4);
      else if (r < pab) for (const v of r2 < 0.5 ? [-4.5, 3.5] : [-5.5, 0, 5.5]) bloque(F.PABELLON, ...en(v), a, 21.5, 1.9, 4);
      else for (const v of [-5.9, -2, 1.9, 5.8]) bloque(F.TUMBAS, ...en(v), a, 22.5, 3, 2.4);
    });
  }
  function camposantos() {
    const a = rumboDominante();
    mobiliario(36, 34);
    reticula(a, 22, 13, (x, z, c, s) => {
      if (azar(x, z, 43) < 0.1) return;
      for (const v of [-3.2, 3.2]) bloque(F.LAPIDAS, x - s * v, z + c * v, a, 19.5, 4.4, 3, 2);
    });
    for (let k = 0; k < Math.min(120, A / 900); k++) { const x = o.x0 + azar(cx, cz, 200 + k * 2) * (o.x1 - o.x0), z = o.z0 + azar(cx, cz, 201 + k * 2) * (o.z1 - o.z0); if (dentro(x, z) && distBorde(x, z) > 2) pieza(F.ARBUSTO, x, z, 0.6); }
  }
  return { cosas, lineas };
}
