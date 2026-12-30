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
j = lambda d: '{\n' + ''.join(f'  {k}: {json.dumps(d[k])},\n' for k in sorted(d)) + '}'
open(f'{A}/../../src/fachadas_sector.js', 'w', encoding='utf8', newline='\n').write(f"""// Hecho por tools/loteo/fachadas.py: casas del sector de la historia leídas una a una en fotos libres de Mapillary (CC BY-SA 4.0).
// Centro de la casa en metros del juego. CIERROS: por tipo. TONOS: por color del cierro. MUROS: x, z e índice de PAREDES.
export const CIERROS = {j(C)};
export const TONOS = {j(T)};
export const MUROS = {json.dumps(M)};
// Autos parados en la berma: x, z y hacia dónde miran.
export const AUTOS = {json.dumps(AUTOS)};
""")
print('casas', len(S), 'sin casa', falta, 'cierros', sum(map(len, C.values())) // 2, 'muros', len(M) // 3)
