# Especie de cada árbol de una zona urbana, según OpenStreetMap (© colaboradores, ODbL). No mueve ni agrega árboles:
# deja en data/urban/<zona>_especies.json, solo para los que OSM identifica, tres enteros por árbol: x y z del juego
# en veintavos de metro, y el número (desde 0) de su forma en "formas" (ids de data/arboles_formas.json).
# Volver a correr si cambian las posiciones de la zona.
# Uso: python tools/build_arboles.py [zona] [osm.json]   (por defecto: centro raw/centro/vias.json)
import json, math, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
zona = sys.argv[1] if len(sys.argv) > 1 else 'centro'
fuente = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'raw' / zona / 'vias.json'
lee = lambda f: json.loads(pathlib.Path(f).read_text(encoding='utf-8'))
man, d = lee(ROOT / 'data' / 'manifest.json'), lee(ROOT / 'data' / 'urban' / f'{zona}.json')
formas = lee(ROOT / 'data' / 'arboles_formas.json')['formas']
GENERO = {g: f['id'] for f in formas for g in f['generos']}
HOJA = {f['por_hoja']: f['id'] for f in formas if 'por_hoja' in f}

def forma(t):
    g = (t.get('genus') or t.get('species') or '').split(' ')[0]  # el género manda: hay palmas marcadas como coníferas
    h = t.get('leaf_type')
    return GENERO.get(g) or (HOJA.get(h) if h == 'palm' or not g else None)

X = lambda lon: (lon - man['core']['west']) * man['mPerDegLon']
Z = lambda lat: (man['core']['north'] - lat) * man['mPerDegLat']
osm = [(X(e['lon']), Z(e['lat']), e['tags']) for e in lee(fuente)['elements'] if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree']
u, x0, z0, A = d['u'], d['rect'][0], d['rect'][1], d['arboles']
usadas, out, cuenta = [], [], {}
for i in range(0, len(A), 2):
    x, z = x0 + A[i] / u, z0 + A[i + 1] / u
    px, pz, t = min(osm, key=lambda p: (p[0] - x) ** 2 + (p[1] - z) ** 2)
    f = forma(t) if math.hypot(px - x, pz - z) < 0.6 else None
    if not f:
        continue
    if f not in usadas:
        usadas.append(f)
    cuenta[f] = cuenta.get(f, 0) + 1
    out += [round(x * 20), round(z * 20), usadas.index(f)]
(ROOT / 'data' / 'urban' / f'{zona}_especies.json').write_text(json.dumps({'fuente': 'OpenStreetMap', 'formas': usadas, 'arboles': out}, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
print(f'{len(A) // 2} árboles, con especie {len(out) // 3}: ' + ' '.join(f'{f}={n}' for f, n in cuenta.items()))
