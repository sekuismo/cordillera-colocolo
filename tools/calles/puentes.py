# Ajusta el ancho de los tableros de infra.json al ancho nuevo de la vía que pasa por encima.
# Uso: python -I puentes.py <infra.json original> <carpeta con los .bin nuevos> <infra.json de salida>
import json, gzip, struct, sys, math, collections
def leer(path):
    buf = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack_from('<I', buf)[0]; head = json.loads(buf[4:4 + hl]); o = 4 + hl
    def u():
        nonlocal o
        v = s = 0
        while True:
            b = buf[o]; o += 1; v |= (b & 127) << s; s += 7
            if b < 128: return v
    def sg():
        v = u(); return -((v + 1) >> 1) if v & 1 else v >> 1
    for c in head['classes']:
        for _ in range(c['count']):
            w = (u() & 0x3fff) / 10; n = u(); x = z = 0; p = []
            for _ in range(n):
                x += sg(); z += sg(); p.append((x * head['unit'], z * head['unit']))
            if c['name'] in ('pav', 'ter', 'res', 'dirt'): yield w, p
C = 64; grid = collections.defaultdict(list)
for f in ('lines', 'streets_ter', 'streets_res'):
    for w, p in leer(f'{sys.argv[2]}/{f}.bin'):
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            for i in range(int(min(ax, bx) - 4) // C, int(max(ax, bx) + 4) // C + 1):
                for j in range(int(min(az, bz) - 4) // C, int(max(az, bz) + 4) // C + 1): grid[i, j].append((ax, az, bx, bz, w))
d = json.load(open(sys.argv[1], encoding='utf-8'))
st = collections.Counter(); cambios = []
for b in d['bridges']:
    w10, flat = b
    if w10 < 0: continue
    p = [(flat[i] / 10, flat[i + 1] / 10) for i in range(0, len(flat), 2)]; muestras = []; total = 0
    for (ax, az), (bx, bz) in zip(p, p[1:]):
        L = math.hypot(bx - ax, bz - az)
        if L == 0: continue
        ux, uz = (bx - ax) / L, (bz - az) / L
        for k in range(int(L // 5) + 1):
            x, z = ax + ux * min(L, k * 5 + 2.5), az + uz * min(L, k * 5 + 2.5); total += 1; best = None
            for cx, cz, dx, dz, w in grid.get((int(x) // C, int(z) // C), ()):
                ex, ez = dx - cx, dz - cz; l = math.hypot(ex, ez) or 1e-9
                if abs(ux * ex + uz * ez) / l < .9: continue
                t = max(0, min(1, ((x - cx) * ex + (z - cz) * ez) / (l * l))); q = math.hypot(x - cx - ex * t, z - cz - ez * t)
                if q <= 3 and (best is None or q < best[0]): best = (q, w)
            if best: muestras.append(best[1])
    st['tableros'] += 1
    if len(muestras) < total / 2: st['sin_via'] += 1; continue
    w = sorted(muestras)[len(muestras) // 2]; new = round(w * 10)
    if new == w10: st['igual'] += 1; continue
    st['ensanchado' if new > w10 else 'angostado'] += 1
    st['via_mas_ancha_1m_que_tablero' if w - w10 / 10 > 1 else 'otros'] += 1
    cambios.append((round((new - w10) / 10, 1), p[0])); b[0] = new
json.dump(d, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(dict(st))
for c in sorted(cambios)[-5:] + sorted(cambios)[:3]: print(c)
