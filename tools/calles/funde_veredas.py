# Une las tres salidas por grupo de comunas en una sola carpeta lista para publicar, quitando lo repetido en los bordes
# entre grupos (cada paño se recorta a lo que ningún grupo anterior cubrió). Mismo formato que lee src/veredas.js.
# Uso: python -I -X utf8 funde_veredas.py <salida> <carpeta> <carpeta> ...
import sys, gzip, struct, math, json, pathlib
salida = pathlib.Path(sys.argv[1]); salida.mkdir(parents=True, exist_ok=True)
def lee(f):
    b = gzip.decompress(f.read_bytes()); n = struct.unpack_from('<I', b)[0]; p = 4
    for _ in range(n):
        m = struct.unpack_from('<H', b, p)[0]; p += 2
        yield [struct.unpack_from('<IIHBBBB', b, p + 14 * i) for i in range(m)]; p += 14 * m
def punto(a, c, t):  # corte intermedio
    if t <= 0: return a
    if t >= 1: return c
    d = ((c[2] - a[2] + 32768) % 65536) - 32768
    return (round(a[0] + (c[0] - a[0]) * t), round(a[1] + (c[1] - a[1]) * t), round(a[2] + d * t) % 65536, *(round(a[i] + (c[i] - a[i]) * t) for i in (3, 4, 5)), a[6])
G = {}  # puntos de borde ya cubiertos, celdas de 1 m
def cubierto(x, z, ang):
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for qx, qz, qa in G.get((int(x) + i, int(z) + j), ()):
                if (qx - x) ** 2 + (qz - z) ** 2 < 0.64 and abs(((qa - ang + 32768) % 65536) - 32768) < 4000: return True
    return False
zonas = {}; quitado = total = 0.0
for carpeta in sys.argv[2:]:
    nuevos = []
    for f in sorted(pathlib.Path(carpeta).glob('*.bin')):
        for run in lee(f):
            actual = []
            def cierra():
                if len(actual) > 1: zonas.setdefault(f.stem, []).append(list(actual))
                actual.clear()
            for a, c in zip(run, run[1:]):
                L = math.hypot(c[0] - a[0], c[1] - a[1]) / 100; total += L
                k = max(1, math.ceil(L / 0.5)); libres = []
                for s in range(k):
                    q = punto(a, c, (s + 0.5) / k)
                    libres.append(not cubierto(q[0] / 100, q[1] / 100, q[2]))
                    nuevos.append((q[0] / 100, q[1] / 100, q[2]))
                quitado += L * (1 - sum(libres) / k)
                s = 0
                while s < k:
                    if not libres[s]: cierra(); s += 1; continue
                    e = s
                    while e < k and libres[e]: e += 1
                    ini, fin = punto(a, c, s / k), punto(a, c, e / k)
                    if actual and actual[-1] != ini: cierra()
                    if not actual: actual.append(ini)
                    actual.append(fin); s = e
                if not libres[-1]: cierra()
            cierra()
    for x, z, ang in nuevos: G.setdefault((int(x), int(z)), []).append((x, z, ang))
peso = cortes = 0; maximo = (0, '', 0)
for k, runs in zonas.items():
    buf = bytearray(struct.pack('<I', len(runs))); n = 0
    for r in runs:
        buf += struct.pack('<H', len(r)); n += len(r)
        for c in r: buf += struct.pack('<IIHBBBB', *c)
    d = gzip.compress(bytes(buf), 9, mtime=0); (salida / f'{k}.bin').write_bytes(d); peso += len(d); cortes += n
    if len(d) > maximo[0]: maximo = (len(d), k, n)
orden = sorted(zonas, key=lambda k: tuple(map(int, k.split('_'))))
(salida / 'indice.json').write_text(json.dumps({'zona': 4096, 'zonas': orden}), encoding='utf-8')
res = dict(zonas=len(zonas), cortes=cortes, bytes=peso, zona_mas_pesada=maximo, km_borde_entrada=round(total / 1000), km_repetidos_quitados=round(quitado / 1000))
(salida.parent / (salida.name + '.json')).write_text(json.dumps(res), encoding='utf-8'); print(res)
