# Qué tan verde es cada plaza en la foto satelital del juego (data/zones/img, 8 m por píxel): índice (G − R) / (G + R) medio dentro de su
# contorno, en 4 niveles que se guardan en los dos bits altos de «marcas» de data/plazas/*.bin. Correr después de arma.mjs.
#   python tools/plazas/verdor.py <repo>
import sys, gzip, math, pathlib, collections, numpy as np
from PIL import Image, ImageDraw
R = pathlib.Path(sys.argv[1]); IMG = R / 'data/zones/img'; Z = 4096; CORTES = (-0.066, -0.046, -0.026) # bajo el primero, medio pelada; sobre el último, regada
fotos = {}
def foto(i, j):
    if (i, j) not in fotos:
        f = IMG / f'{i}_{j}.webp'; fotos[i, j] = np.asarray(Image.open(f).convert('RGB')).astype(float) if f.exists() else None
    return fotos[i, j]
def indice(P):
    e = 4.0; x0, z0 = P.min(0) - e; x1, z1 = P.max(0) + e; w, h = int((x1 - x0) / e) + 1, int((z1 - z0) / e) + 1
    if w * h > 4e6: return None
    m = Image.new('L', (w, h)); ImageDraw.Draw(m).polygon([((a - x0) / e, (b - z0) / e) for a, b in P], fill=1); ys, xs = np.nonzero(np.asarray(m))
    if not len(xs): xs, ys = np.array([w // 2]), np.array([h // 2])
    X, Y = x0 + (xs + .5) * e, z0 + (ys + .5) * e; c = []
    for a in set(zip((X // Z).astype(int), (Y // Z).astype(int))):
        im = foto(*a)
        if im is None: continue
        k = (X // Z == a[0]) & (Y // Z == a[1]); s = im.shape[0] / Z; c.append(im[((Y[k] - a[1] * Z) * s).astype(int), ((X[k] - a[0] * Z) * s).astype(int)])
    if not c: return None
    r, g, _ = np.concatenate(c).mean(0); return (g - r) / (g + r)
cuenta = collections.Counter()
for f in sorted((R / 'data/plazas').glob('*_*.bin')):
    ix, iz = map(int, f.stem.split('_')); b = bytearray(gzip.decompress(f.read_bytes())); p = 4; assert b[:4] == b'PLZ2'
    def u():
        global p
        r = 0; s = 1
        while True:
            q = b[p]; p += 1; r += (q & 127) * s; s *= 128
            if q < 128: return r
    def z(): v = u(); return -(v + 1) // 2 if v % 2 else v // 2
    def puntos(x, y): # deja p después del contorno
        o = []
        for _ in range(u()): x += z(); y += z(); o.append((ix * Z + x / 4, iz * Z + y / 4))
        return o
    for _ in range(u()):
        m = p + 1; p += 2
        if b[m] & 1: l = u(); p += l
        ox, oz = z(), z(); P = puntos(ox, oz)
        for _ in range(u()): p += 2; puntos(ox, oz)
        for _ in range(u()):
            t = b[p]; p += 1; z(); z(); p += 2
            if t >= 20: u(); u()
        n = u(); p += (n + 7) // 8
        g = indice(np.array(P)); v = 1 if g is None else sum(g > c for c in CORTES); b[m] = b[m] & 63 | v << 6; cuenta[v] += 1
    assert p == len(b), f.name
    f.write_bytes(gzip.compress(bytes(b), 9, mtime=0))
print('plazas por nivel de verdor (0 seca … 3 regada):', dict(sorted(cuenta.items())))
