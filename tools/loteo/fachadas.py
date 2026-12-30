"""Pasa a src/fachadas_sector.js lo leído en fotos de cada casa (fachadas.csv), con el centro que le dio loteo.py a esa casa.

  VER=<archivo> python tools/loteo/loteo.py <carpeta> && python tools/loteo/fachadas.py <archivo>.sitios
Columnas de fachadas.csv: x, z del punto de la dirección (m del juego), cierro, tono del cierro en centésimos (cierros_color.js), muro
(índice de PAREDES), pisos y la foto de Mapillary (CC BY-SA 4.0). Vacío: no se ve bien."""
import csv, json, os, sys, collections
A = os.path.dirname(os.path.abspath(__file__)); S = {(f"{s['x']:.1f}", f"{s['z']:.1f}"): s['casa'][:2] for s in json.load(open(sys.argv[1]))}
C, T, M, falta = collections.defaultdict(list), collections.defaultdict(list), [], 0
for r in csv.DictReader(open(f'{A}/fachadas.csv', encoding='utf8')):
    c = S.get((r['x'], r['z']))
    if not c: falta += 1; continue
    p = [round(v, 1) for v in c]
    if r['cierro']: C[r['cierro']] += p
    if r['tono']: T[int(r['tono'])] += p
    if r['muro']: M += p + [int(r['muro'])]
j = lambda d: '{\n' + ''.join(f'  {k}: {json.dumps(d[k])},\n' for k in sorted(d)) + '}'
open(f'{A}/../../src/fachadas_sector.js', 'w', encoding='utf8', newline='\n').write(f"""// Hecho por tools/loteo/fachadas.py: casas del sector de la historia leídas una a una en fotos libres de Mapillary (CC BY-SA 4.0).
// Centro de la casa en metros del juego. CIERROS: por tipo. TONOS: por color del cierro. MUROS: x, z e índice de PAREDES.
export const CIERROS = {j(C)};
export const TONOS = {j(T)};
export const MUROS = {json.dumps(M)};
""")
print('casas', len(S), 'sin casa', falta, 'cierros', sum(map(len, C.values())) // 2, 'muros', len(M) // 3)
