"""Marca como hormigón líneas de calle vistas en foto que OSM no declara. Va después de hormigon.py: python tools/calles/hormigon_fotos.py
VISTAS: clase e índice de la línea. 912: avenida Central, Lo Espejo (losas a la vista en ocho fotos de Mapillary de 2024)."""
import gzip, os, struct
VISTAS = {'pav': [912]}
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'hormigon.bin'); b = bytearray(gzip.decompress(open(F, 'rb').read())); o = 0
for n in ('pav', 'ter', 'res'):
    N = struct.unpack_from('<I', b, o)[0]
    for i in VISTAS.get(n, []): b[o + 4 + (i >> 3)] |= 1 << (i & 7)
    o += 4 + (N + 7) // 8
open(F, 'wb').write(gzip.compress(bytes(b), 9, mtime=0)); print(o, len(b))
