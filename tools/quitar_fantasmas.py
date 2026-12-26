"""Quita los edificios que el satélite inventó en la cordillera (rocas y sombras leídas como techos).
La lista tools/fantasmas.txt trae zona y posición (x, z en 1/16 m dentro de la zona). Entró a ella lo que cumple todo:
sin pisos, en ladera de más de 17° o sobre 2600 m, sin camino vehicular a 250 m y sin ninguna señal de construcción o
faena a 100 m en OpenStreetMap, Overture, WorldCover o los catastros de relaves y embalses, ni punto claro en Sentinel-2.
Ante la duda el edificio se queda. No depende de ningún otro parche y se puede correr de nuevo sin efecto.
Uso: python tools/quitar_fantasmas.py"""
import collections, gzip, os, struct
A = os.path.dirname(os.path.abspath(__file__)); Z = collections.defaultdict(set); n = 0
for l in open(os.path.join(A, 'fantasmas.txt'), encoding='utf8'):
    b, *p = l.split(); Z[b] |= {tuple(map(int, q.split(','))) for q in p}
for b, quitar in Z.items():
    f = os.path.join(A, '..', 'data', 'zones', 'bin', b + '.bin'); d = gzip.open(f).read(); nt, nb = struct.unpack('<II', d[:8]); o = 8 + 6 * nt
    E = [d[o + 8 * k:o + 8 * k + 8] for k in range(nb)]; Q = [e for e in E if struct.unpack('<HH', e[:4]) not in quitar]
    if len(Q) < nb: open(f, 'wb').write(gzip.compress(struct.pack('<II', nt, len(Q)) + d[8:o] + b''.join(Q) + d[o + 8 * nb:], 9, mtime=0)); n += nb - len(Q)
print('edificios quitados:', n)
