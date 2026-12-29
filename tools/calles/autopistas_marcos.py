# Marcos de pórtico que Mapillary detectó en sus fotos (map_features, object--support--traffic-sign-frame, CC BY-SA 4.0)
# cerca de cada letrero. Desde la raíz, con MAPILLARY_TOKEN en el ambiente:
#   python -B tools/calles/autopistas_marcos.py data/autopistas.bin tools/calles/autopistas_marcos.json
# Se corre después de autopistas.py (que dice dónde hay letreros) y se vuelve a correr autopistas.py.
import sys, os, json, gzip, urllib.request, urllib.parse, concurrent.futures as cf, time
D = json.loads(gzip.decompress(open(sys.argv[1], 'rb').read())); TOKEN = os.environ['MAPILLARY_TOKEN']
def pide(c):
    x, z = c; lon0, lon1 = -70.8 + x * 500 / 92700, -70.8 + (x + 1) * 500 / 92700; lat1, lat0 = -33.05 - z * 500 / 110922, -33.05 - (z + 1) * 500 / 110922
    u = 'https://graph.mapillary.com/map_features?' + urllib.parse.urlencode({'bbox': '%.6f,%.6f,%.6f,%.6f' % (lon0, lat0, lon1, lat1), 'object_values': 'object--support--traffic-sign-frame', 'fields': 'geometry', 'limit': 2000})
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'OAuth ' + TOKEN, 'User-Agent': 'research-client/1.0'}), timeout=30) as r:
                return [[round((f['geometry']['coordinates'][0] + 70.8) * 92700, 1), round((-33.05 - f['geometry']['coordinates'][1]) * 110922, 1)] for f in json.load(r)['data']]
        except Exception:
            time.sleep(2 ** n)
    return None
celdas = set()
for e in D['e']:
    if e['k'] in ('letrero', 'bandera'):
        for dx in (-400, 0, 400):
            for dz in (-400, 0, 400): celdas.add((int((e['x'] + dx) // 500), int((e['z'] + dz) // 500)))
out, mal = [], 0
with cf.ThreadPoolExecutor(8) as ex:
    for r in ex.map(pide, sorted(celdas)):
        if r is None: mal += 1
        else: out += r
out = sorted({tuple(p) for p in out})
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print('celdas', len(celdas), 'sin respuesta', mal, 'detecciones', len(out))
