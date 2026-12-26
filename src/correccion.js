// Pisos según catastro: un JSON chico por zona (data/correccion/pisos/<i>_<j>.json), cargado con esa zona.
// Filas: [x16, z16, pisos] (más adelante se pueden sumar año y material al final, sin usarse aún).
// Los de 5 pisos o más (o que dejan de serlo) van en data/correccion/altos.json, porque el skyline se arma al inicio.
// No toca binarios, cuadras, conjuntos ni hitos. ?correccion=0 la apaga.
export async function corregir(zones, skyline) {
  if (!zones || new URLSearchParams(location.search).get('correccion') === '0') return null;
  const r = await fetch(new URL('../data/correccion/altos.json', import.meta.url)).catch(() => null);
  if (r && r.ok && skyline) {
    const altos = new Map();
    for (const t of await r.json()) altos.set(t[0] + ',' + t[1], t[5] >= 5 ? t : null);
    for (let k = skyline.length - 1; k >= 0; k--) if (altos.has(skyline[k][0] + ',' + skyline[k][1])) skyline.splice(k, 1);
    for (const t of altos.values()) if (t) skyline.push(t);
  }
  const idx = await fetch(new URL('../data/correccion/indice.json', import.meta.url)).then((x) => x.ok ? x.json() : []).catch(() => []);
  const hay = new Set(idx);
  const cache = new Map();
  zones.preBin = async (key, d) => {
    if (!hay.has(key)) return;
    const j = await (cache.get(key) || cache.set(key, fetch(new URL(`../data/correccion/pisos/${key}.json`, import.meta.url)).then((x) => x.ok ? x.json() : null).catch(() => null)).get(key));
    if (!j || !j.p) return;
    const m = new Map();
    for (const f of j.p) m.set(f[0] * 65536 + f[1], f[2]);
    const bld = d.bld;
    for (let n = 0; n < bld.length; n += 6) {
      const p = m.get(Math.round((bld[n] - d.x0) * 16) * 65536 + Math.round((bld[n + 1] - d.z0) * 16));
      if (p) bld[n + 5] = p;
    }
  };
  return true;
}
