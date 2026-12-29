// Saca de data/campo/ lo que quedó encima de un estacionamiento o de una vía de tren, que llegaron después de armar los datos.
//   node tools/campo/poda.mjs <repo> [carpeta de salida]
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
const repo = path.resolve(process.argv[2] || '.'), sale = path.resolve(process.argv[3] || path.join(repo, 'data/campo')), imp = (f) => import(pathToFileURL(path.join(repo, f)).href);
const { montar } = await imp('tools/huella/arnes.mjs'), J = await montar({ repo }), { Rieles } = await imp('src/rieles.js'), { Estacionamientos } = await imp('src/estacionamientos.js');
const env = new Proxy({ uniforms: {} }, { get: (t, k) => t[k] ?? { value: 0 } }), base = { hf: J.hf, manifest: J.manifest, env, shadowTex: null, calles: J.props.streets, liviano: false };
const R = new Rieles(base), E = new Estacionamientos(base); await R.indice; await E.indice; for (let q = 0; !E.index && q < 400; q++) await new Promise((r) => setTimeout(r, 5));
const mal = (x, z) => !!(R.arbol(x, z) || E.ocupado(x, z)), D = 4096, n = { paños: 0, metros: 0, piezas: 0, obras: 0, rejas: 0 };
const dentro = (x, z, a, L, W) => { const c = Math.cos(a), s = Math.sin(a); for (let u = -L / 2; u <= L / 2 + 0.01; u += Math.max(0.5, L / 8)) for (let v = -W / 2; v <= W / 2 + 0.01; v += Math.max(0.5, W / 6)) if (mal(x + u * c - v * s, z + u * s + v * c)) return true; return false; };
for (const k of JSON.parse(fs.readFileSync(path.join(repo, 'data/campo/index.json')))) {
  const [i, j] = k.split('_').map(Number), x0 = i * D, z0 = j * D, f = path.join(repo, 'data/campo', k + '.bin'), d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f))); let cambia = false;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const q = `${a}_${b}`; await R.zona(q); if (E.index?.has(q) && !E.pedidas?.has(q)) try { E._pide(q); } catch {} } await new Promise((r) => setTimeout(r, 40));
  d.o = d.o.filter((q) => {
    if (q.k === 'M') { // cierro: se corta el tramo que pisa, con 1 m de aire
      const nuevos = [];
      for (const l of q.s) {
        const P = []; let x = 0, z = 0; for (let t = 0; t < l.length; t += 2) { x += l[t]; z += l[t + 1]; P.push([x, z]); } // en medios metros desde la esquina de la zona
        let tira = [P[0]]; const corta = () => { if (tira.length > 1) nuevos.push(tira); tira = []; };
        for (let t = 1; t < P.length; t++) {
          const A = P[t - 1], B = P[t], L = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2, m = Math.max(1, Math.ceil(L)), libre = Array.from({ length: m + 1 }, (_, u) => !mal(x0 + (A[0] + (B[0] - A[0]) * u / m) / 2, z0 + (A[1] + (B[1] - A[1]) * u / m) / 2));
          if (libre.every(Boolean)) { tira.push(B); continue; }
          cambia = true; n.paños++; const en = (u) => [Math.round(A[0] + (B[0] - A[0]) * u / m), Math.round(A[1] + (B[1] - A[1]) * u / m)], ok = libre.map((v, u) => v && libre[u - 1] !== false && libre[u + 1] !== false);
          let ini = ok[0] ? 0 : -1; if (ini < 0) corta();
          for (let u = 1; u <= m; u++) { if (ok[u] && ini < 0) { ini = u; tira = [en(u)]; } if (!ok[u] && ini >= 0) { if (u - 1 > ini) tira.push(en(u - 1)); corta(); ini = -1; } if (!ok[u]) n.metros += L / m; }
          if (ini >= 0) tira.push(B); else tira = [B];
        }
        corta();
      }
      q.s = nuevos.map((T) => { const o = []; let x = 0, z = 0; for (const [a, b] of T) { o.push(a - x, b - z); x = a; z = b; } return o; }); return q.s.length > 0;
    }
    if (q.k === 'C') { const o = []; let x = 0, z = 0, px = 0, pz = 0; for (const it of q.i) { x += it[1]; z += it[2]; const [t, , , a = 0, L = 0, W = 0] = it; if (dentro(x0 + x / 5, z0 + z / 5, a / 57.3, L / 2 || 0.8, W / 2 || 0.8)) { n.piezas++; cambia = true; continue; } o.push([t, x - px, z - pz, ...it.slice(3)]); px = x; pz = z; } q.i = o; return o.length > 0; }
    if (q.k === 'O') { const m = q.i.length; q.i = q.i.filter(([, x, z]) => !mal(x0 + x / 10, z0 + z / 10)); if (q.i.length < m) { n.obras += m - q.i.length; cambia = true; } return q.i.length > 0; }
    if (q.k === 'A' && q.b !== undefined && dentro(x0 + q.x / 10, z0 + q.z / 10, q.b, 7.6, 7.6)) { delete q.b; n.rejas++; cambia = true; }
    return true;
  });
  if (cambia) { fs.mkdirSync(sale, { recursive: true }); fs.writeFileSync(path.join(sale, k + '.bin'), zlib.gzipSync(JSON.stringify(d), { level: 9 })); console.log(k); }
}
console.log(JSON.stringify(n)); process.exit(0);
