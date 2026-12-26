# Pistas de esquí de OpenStreetMap (ODbL) → data/pistas_ski.json. Uso: python tools/pistas_ski.py <vias.parquet>
# Entran las de descenso que se pisan: fuera las marcadas backcountry (piste:grooming) y las freeride. OSM no trae el ancho:
# va por dificultad y es un supuesto. Coordenadas en metros del juego, en decímetros enteros y como diferencias.
import duckdb, json, math, os, sys
ANCHO = {'novice': 30, 'easy': 30, 'intermediate': 25, 'advanced': 18, 'expert': 16}
sale = []; km = {}; fuera = 0
for t, p in duckdb.connect().execute("select tags::varchar, p from read_parquet(?) where tags::varchar like '%piste:type%' order by id", [sys.argv[1]]).fetchall():
    t = json.loads(t); q = [((b + 70.8) * 92700, (-33.05 - a) * 110922) for a, b in p]
    if t.get('piste:type') != 'downhill': continue
    l = sum(math.dist(a, b) for a, b in zip(q, q[1:])) / 1000; d = t.get('piste:difficulty', 'intermediate')
    if t.get('piste:grooming') == 'backcountry' or d == 'freeride': fuera += l; continue
    km[d] = km.get(d, 0) + l; s = [q[0]] + [b for a, b in zip(q, q[1:]) if math.dist(a, b) > 0.5]; e = [(round(x * 10), round(z * 10)) for x, z in s]
    sale.append([ANCHO.get(d, 25)] + list(e[0]) + [v for a, b in zip(e, e[1:]) for v in (b[0] - a[0], b[1] - a[1])])
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'pistas_ski.json')
json.dump({'fuente': 'OpenStreetMap (ODbL)', 'pistas': sale}, open(R, 'w', encoding='utf8', newline=''), separators=(',', ':'), ensure_ascii=False)
print(len(sale), 'pistas', {k: round(v, 1) for k, v in km.items()}, 'total', round(sum(km.values()), 1), 'km; fuera', round(fuera, 1), 'km;', os.path.getsize(R), 'bytes')
