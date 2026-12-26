# Extracto Overpass (tools/paisaje.overpassql, ODbL) + data/infra.json → data/paisaje.json: viaductos de Metro L4 y L5,
# antenas del San Cristóbal (25 m o más) y trazado y torres del Teleférico de Santiago. Coordenadas del mundo en
# decímetros. Las pilas las agrega después tools/pilas_paisaje.mjs, que necesita el juego corriendo.
#   python tools/build_paisaje.py [raw/osm_infra.json]
import json, math, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, S, E, N, MLAT, MLON = -70.80, -34.30, -69.60, -33.05, 110922, 92700
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'raw', 'osm_infra.json')
osm = json.load(open(src, encoding='utf-8'))['elements']
infra = json.load(open(os.path.join(ROOT, 'data', 'infra.json'), encoding='utf-8'))
XZ = lambda g: [((q['lon'] - W) * MLON, (N - q['lat']) * MLAT) for q in g if q]
inside = lambda p: any(0 < x < (E - W) * MLON and 0 < z < (N - S) * MLAT for x, z in p)
pack = lambda p: [int(round(v * 10)) for q in p for v in q]
plen = lambda p: sum(math.dist(p[i - 1], p[i]) for i in range(1, len(p)))
def seg(p, a, b):  # (distancia, avance 0..1) del punto al tramo
    ex, ez = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez or 1e-9)))
    return math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t), t
def along(p, line):  # (distancia a la polilínea, metros desde su inicio)
    best, s0 = (1e18, 0), 0
    for a, b in zip(line, line[1:]):
        d, t = seg(p, a, b); L = math.dist(a, b)
        if d < best[0]: best = (d, s0 + t * L)
        s0 += L
    return best

# ---------- teleférico del San Cristóbal ----------
pyl = [((e['lon'] - W) * MLON, (N - e['lat']) * MLAT) for e in osm if e['type'] == 'node' and e.get('tags', {}).get('aerialway') == 'pylon']
telef = [XZ(e['geometry']) for e in osm if e['type'] == 'way' and e.get('tags', {}).get('aerialway') == 'gondola' and e['tags'].get('name') == 'Teleférico de Santiago']
teleferico = None
for flat in infra['lifts']:
    line = [(flat[k] / 10, flat[k + 1] / 10) for k in range(0, len(flat), 2)]
    if not any(all(min(math.dist(q, r) for r in (g[0], g[-1])) < 30 for q in (line[0], line[-1])) for g in telef): continue
    assert teleferico is None, 'el teleférico se repite'
    teleferico = {'linea': pack(line), 'torres': pack([p for s, p in sorted((s, p) for p in pyl for d, s in [along(p, line)] if d <= 8)])}
assert teleferico, 'no se encontró el teleférico'

# ---------- viaductos de Metro L4 y L5 ----------
def merge(parts):  # cose tramos que comparten extremo
    parts = [list(p) for p in parts]
    key = lambda q: (round(q[0]), round(q[1]))
    changed = True
    while changed:
        changed, ends = False, {}
        for i, p in enumerate(parts):
            if p:
                for q in (p[0], p[-1]): ends.setdefault(key(q), []).append(i)
        for k, ids in ends.items():
            if len(ids) != 2 or ids[0] == ids[1]: continue
            a, b = parts[ids[0]], parts[ids[1]]
            if not a or not b: continue
            if key(a[-1]) != k: a.reverse()
            if key(b[0]) != k: b.reverse()
            if key(a[-1]) != k or key(b[0]) != k: continue
            a.extend(b[1:]); parts[ids[1]] = []; changed = True
    return [p for p in parts if p]
def dense(p, step=6):
    out = [p[0]]
    for a, b in zip(p, p[1:]):
        n = max(1, int(math.dist(a, b) / step))
        out += [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in range(1, n + 1)]
    return out
def simplify(p, tol):
    if len(p) < 3: return p
    keep, stack = {0, len(p) - 1}, [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop(); worst, wd = None, tol
        for i in range(a + 1, b):
            d = seg(p[i], p[a], p[b])[0]
            if d > wd: worst, wd = i, d
        if worst is not None: keep.add(worst); stack += [(a, worst), (worst, b)]
    return [p[i] for i in sorted(keep)]
def pares(chains):  # las dos vías de una línea doble → un solo eje al medio, marcado como doble
    cells, out = {}, []
    for c in sorted(chains, key=plen, reverse=True):
        d = dense(c); run = []
        def flush():
            if len(run) > 1 and plen(run) > 25: out.append([list(run), 1])
            run.clear()
        twin = {}
        for q in d:
            hit = None
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for r, o, k in cells.get((int(q[0] // 16) + i, int(q[1] // 16) + j), ()):
                        dd = math.dist(q, r)
                        if dd < 14 and (hit is None or dd < hit[0]): hit = (dd, o, k)
            if hit:
                flush(); _, o, k = hit; twin.setdefault((o, k), []).append(q)
            else: run.append(q)
        flush()
        for (o, k), qs in twin.items():
            path = out[o][0]; mx, mz = sum(q[0] for q in qs) / len(qs), sum(q[1] for q in qs) / len(qs)
            if out[o][1] == 1: path[k] = ((path[k][0] + mx) / 2, (path[k][1] + mz) / 2); out[o][1] = 2
        for o in range(len(out)):
            for k, r in enumerate(out[o][0]):
                if not any(t[1] == o and t[2] == k for t in cells.get((int(r[0] // 16), int(r[1] // 16)), ())):
                    cells.setdefault((int(r[0] // 16), int(r[1] // 16)), []).append((r, o, k))
    return out
vias, sueltos = [], []
for ref in ('4', '5'):
    parts = [XZ(e['geometry']) for e in osm if e['type'] == 'way' and e.get('tags', {}).get('railway') == 'subway' and e['tags'].get('name') == 'Línea ' + ref
             and e['tags'].get('bridge') not in (None, 'no') and e['tags'].get('tunnel') in (None, 'no') and e['tags'].get('service') not in ('yard', 'siding', 'spur', 'crossover')]
    for p, n in pares(merge([p for p in parts if inside(p)])):
        if plen(p) < 400: sueltos.append(round(plen(p))); continue  # puentes cortos entre tramos a ras (no se dibujan): quedarían flotando
        vias.append([n, pack(simplify(p, 0.8))])
def cerca_de_via(q): return any(along(q, [(f[k] / 10, f[k + 1] / 10) for k in range(0, len(f), 2)])[0] < 30 for n, f in vias)
est = [pack([q]) for e in osm if e['type'] == 'node' and e.get('tags', {}).get('railway') == 'station' and e['tags'].get('station') == 'subway'
       for q in [((e['lon'] - W) * MLON, (N - e['lat']) * MLAT)] if cerca_de_via(q)]

# ---------- antenas del San Cristóbal ----------
antenas = []
for e in osm:
    t = e.get('tags', {})
    if t.get('man_made') not in ('mast', 'tower', 'communications_tower') or (t.get('man_made') == 'tower' and t.get('tower:type') != 'communication'): continue
    try: h = float(t['height'].split()[0].replace(',', '.'))
    except Exception: continue
    g = [e] if e['type'] == 'node' else e.get('geometry', [])
    if not g or not 25 <= h <= 150 or t.get('name') == 'Torre Entel': continue  # Entel ya es un hito (city.js)
    la, lo = sum(q['lat'] for q in g) / len(g), sum(q['lon'] for q in g) / len(g)
    if -33.45 < la < -33.38 and -70.66 < lo < -70.58:
        x, z = (lo - W) * MLON, (N - la) * MLAT
        antenas.append([int(round(x * 10)), int(round(z * 10)), round(h, 1)])
out = {'fuente': '(c) OpenStreetMap contributors, ODbL 1.0', 'teleferico': teleferico, 'vias': vias, 'estaciones': est, 'antenas': antenas}
dst = os.path.join(ROOT, 'data', 'paisaje.json')
open(dst, 'w', encoding='utf-8', newline='\n').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print({k: len(v) for k, v in out.items() if k != 'fuente'}, 'tramos sueltos omitidos (m)', sueltos)
print('km de viaducto', round(sum(plen([(f[k] / 10, f[k + 1] / 10) for k in range(0, len(f), 2)]) for n, f in vias) / 1000, 1), os.path.getsize(dst), 'B')
