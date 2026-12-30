"""Pasa a src/fachadas_sector.js lo leído en fotos de cada casa (fachadas.csv), con el centro que le dio loteo.py a esa casa.

  VER=<archivo> python tools/loteo/loteo.py <carpeta> && python tools/loteo/fachadas.py <archivo>.sitios
Columnas de fachadas.csv: x, z del punto de la dirección (m del juego), cierro, tono del cierro en centésimos (cierros_color.js), muro
(índice de PAREDES), pisos, local (rubro, si es un local a la calle), autos parados en la berma y la foto de Mapillary (CC BY-SA 4.0). Vacío: no se ve bien."""
import csv, json, os, sys, collections
A = os.path.dirname(os.path.abspath(__file__)); S = {(f"{s['x']:.1f}", f"{s['z']:.1f}"): s['casa'][:2] for s in json.load(open(sys.argv[1]))}
S0 = {(f"{s['x']:.1f}", f"{s['z']:.1f}"): s for s in json.load(open(sys.argv[1]))}; AUTOS = []
def parados(s, n):  # autos de punta o de cola en la berma, frente al sitio: la cantidad es la de la foto; el lugar exacto, no
    ancho = s['a'] + s['b']; n = min(n, max(1, int((ancho + 1.2) / 2.7)))
    if s['d'] < 10.8: return  # no caben entre la calzada y la casa
    for i in range(n):
        u = (s['b'] - s['a']) / 2 + (i - (n - 1) / 2) * 2.7; h = (int(s['x'] * 7 + s['z'] * 13) + i * 5) % 11; v = -5.2 - h * 0.07; g = 1 if h % 3 else -1
        AUTOS.extend([round(s['x'] + s['t'][0] * u + s['n'][0] * v, 1), round(s['z'] + s['t'][1] * u + s['n'][1] * v, 1), round(g * s['n'][0], 2), round(g * s['n'][1], 2)])
C, T, M, falta = collections.defaultdict(list), collections.defaultdict(list), [], 0
for s in S0.values():  # un local no lleva cierro, visto en foto o por el SII
    if s.get('local'): C['ninguno'] += [round(v, 1) for v in s['casa'][:2]]
for r in csv.DictReader(open(f'{A}/fachadas.csv', encoding='utf8')):
    c = S.get((r['x'], r['z']))
    if not c: falta += 1; continue
    p = [round(v, 1) for v in c]
    if r.get('autos'): parados(S0[(r['x'], r['z'])], int(r['autos']))
    if r['cierro'] and not S0[(r['x'], r['z'])].get('local'): C[r['cierro']] += p
    if r['tono']: T[int(r['tono'])] += p
    if r['muro']: M += p + [int(r['muro'])]
# Locales con letrero leído en foto que están en una huella y no en un sitio del loteo: tampoco llevan cierro (la huella a 2 m o menos del letrero).
import gzip, math, struct
H = []; dim = lambda v: v / 2 if v <= 200 else 100 + (v - 200) * 4
for i, k in ((2, 11), (2, 12), (3, 11), (3, 12)):
    b = gzip.open(f'{A}/../../data/zones/bin/{i}_{k}.bin').read(); nt, nb = struct.unpack_from('<II', b, 0); b = b[8 + nt * 6:]
    for q in range(0, nb * 8, 8): u, v, l, w, g = struct.unpack_from('<HHBBB', b, q); H.append((i * 4096 + u / 16, k * 4096 + v / 16, dim(l), dim(w), g / 256 * math.pi))
def lejos(q, x, z): dx, dz, c, s = x - q[0], z - q[1], math.cos(q[4]), math.sin(q[4]); return math.hypot(max(0, abs(dx * c + dz * s) - q[2] / 2), max(0, abs(dz * c - dx * s) - q[3] / 2))
SIN = 0
for r in csv.DictReader(open(f'{A}/../letreros/sector.csv', encoding='utf8')):
    if not r['foto'] or r['nombre'] == 'Almacén Memito': continue  # ese cuelga de una reja
    x, z = float(r['x']), float(r['z']); q = min((h for h in H if abs(h[0] - x) < 60 and abs(h[1] - z) < 60), key=lambda h: lejos(h, x, z), default=None)
    if q and lejos(q, x, z) <= 2 and q[2] * q[3] < 900 and not any(math.hypot(s['casa'][0] - x, s['casa'][1] - z) < 9 for s in S0.values()): C['ninguno'] += [round(q[0], 1), round(q[1], 1)]; SIN += 1
j = lambda d: '{\n' + ''.join(f'  {k}: {json.dumps(d[k])},\n' for k in sorted(d)) + '}'
open(f'{A}/../../src/fachadas_sector.js', 'w', encoding='utf8', newline='\n').write(f"""// Hecho por tools/loteo/fachadas.py: casas del sector de la historia leídas una a una en fotos libres de Mapillary (CC BY-SA 4.0).
// Centro de la casa en metros del juego. CIERROS: por tipo. TONOS: por color del cierro. MUROS: x, z e índice de PAREDES.
export const CIERROS = {j(C)};
export const TONOS = {j(T)};
export const MUROS = {json.dumps(M)};
// Autos parados en la berma: x, z y hacia dónde miran.
export const AUTOS = {json.dumps(AUTOS)};
""")
print('huellas con letrero sin cierro', SIN); print('casas', len(S), 'sin casa', falta, 'cierros', sum(map(len, C.values())) // 2, 'muros', len(M) // 3)
