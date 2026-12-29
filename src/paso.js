// Nada en medio del paso: los postes, árboles y matas que caen dentro de una vía interior de auto (data/interiores.bin, ancho desde
// 3 m) se corren al costado al dibujarlos. No cambia los datos de la zona: solo dónde se ven. No se corren los árboles de especie
// dicha por OpenStreetMap o por una foto, ni los de una ficha.
const G = 16, B = 512, ORILLA = 0.2, AL_LADO = 0.35; // m: celda, cubeta, cuánto de la orilla se perdona, y a qué distancia del borde queda lo corrido
let pide = null, cubetas = null; const celdas = new Map(), hechas = new Set(), llave = (i, j) => i * 65536 + j;
export const cargaPaso = () => (pide ||= fetch(new URL('../data/interiores.bin', import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then(async (d) => {
  const m = new Map(); let fin = performance.now() + 3; if (d) {
    const A = new Uint8Array(d), n = new DataView(d).getUint32(4, true); let o = 8, X = 0, Y = 0;
    const u = () => { let r = 0, s = 0, b; do { b = A[o++]; r |= (b & 127) << s; s += 7; } while (b > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
    for (let i = 0; i < n; i++) {
      if (i % 64 === 0 && performance.now() > fin) { await new Promise((ok) => setTimeout(ok, 0)); fin = performance.now() + 3; } // entero eran decenas de ms
      const k = u(), hw = u() / 20, q = u();
      for (let j = 0; j < q; j++) {
        const x0 = X, y0 = Y; X += z(); Y += z(); if (!j || k > 2 || hw < 1.5) continue;
        const s = [x0 * 0.2, y0 * 0.2, X * 0.2, Y * 0.2, hw], vistas = new Set();
        for (const [x, y] of [[s[0], s[1]], [s[2], s[3]], [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]]) for (const a of [-6, 6]) for (const b of [-6, 6]) vistas.add(llave(Math.floor((x + a) / B), Math.floor((y + b) / B)));
        for (const c of vistas) { let l = m.get(c); if (!l) m.set(c, (l = [])); l.push(s); }
      }
    }
  }
  let t = 0; for (const [c, l] of m) { if (++t % 256 === 0 && performance.now() > fin) { await new Promise((ok) => setTimeout(ok, 0)); fin = performance.now() + 3; } m.set(c, l.slice()); } // al tamaño justo
  cubetas = m;
}).catch((e) => { console.warn('[paso]', e); cubetas = new Map(); }));
// Las cubetas se reparten en celdas chicas recién cuando se preguntan.
function reparte(k) {
  hechas.add(k);
  const I = Math.floor((k + 32768) / 65536), J = k - I * 65536;
  for (const s of cubetas.get(k) || []) {
    for (let i = Math.floor((Math.min(s[0], s[2]) - s[4] - 1) / G); i <= Math.floor((Math.max(s[0], s[2]) + s[4] + 1) / G); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - s[4] - 1) / G); j <= Math.floor((Math.max(s[1], s[3]) + s[4] + 1) / G); j++) {
      if (Math.floor(i * G / B) !== I || Math.floor(j * G / B) !== J) continue;
      const c = llave(i, j); let l = celdas.get(c); if (!l) celdas.set(c, (l = [])); l.push(s);
    }
  }
}
// El tramo en cuyo paso cae (x, z), con el punto del eje: [ex, ez, medio ancho, nx, nz]; null si está libre.
export function enPaso(x, z) {
  if (!cubetas) return null;
  const k = llave(Math.floor(x / B), Math.floor(z / B)); if (!hechas.has(k)) reparte(k);
  let mejor = null, hondo = 0;
  for (const [ax, az, bx, bz, hw] of celdas.get(llave(Math.floor(x / G), Math.floor(z / G))) || []) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = ax + dx * t, ez = az + dz * t, d = Math.hypot(x - ex, z - ez);
    if (hw - ORILLA - d > hondo) { hondo = hw - ORILLA - d; const l = Math.sqrt(l2), lado = (x - ex) * -dz + (z - ez) * dx < 0 ? -1 : 1; mejor = [ex, ez, hw, (-dz / l) * lado, (dx / l) * lado]; }
  }
  return mejor;
}
// Dónde queda algo que está en el paso: al mismo costado o al otro, donde `cabe` lo acepte. null: se queda (libre); false: no cabe.
export function alLado(x, z, cabe) {
  const p = enPaso(x, z); if (!p) return null;
  const [ex, ez, hw, nx, nz] = p;
  for (const d of [AL_LADO, 1.1, 2]) for (const s of [1, -1]) { const X = ex + nx * s * (hw + d), Z = ez + nz * s * (hw + d); if (!enPaso(X, Z) && (!cabe || cabe(X, Z))) return [X, Z]; }
  return false;
}
