# Reglas de especie para el recorrido vitrina, a partir de la investigación botánica. No toca los datos de copas.
#   data/arboles_reglas.json      pesos por altitud, exposición y relieve (GBIF CC0/CC-BY) y las zonas donde rigen
#   data/arboles_observados.json  árboles de las zonas con un árbol de OpenStreetMap (ODbL) a 4 m o menos
# Uso: python tools/build_arboles_reglas.py <reglas_especies.json> <ruta_observados.csv>
import csv, gzip, json, pathlib, struct, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
lee = lambda f: json.loads(pathlib.Path(f).read_text(encoding='utf-8'))
man, R = lee(ROOT / 'data' / 'manifest.json'), lee(sys.argv[1])
core, S = man['core'], man['zones']['size']
def m(la, lo):
    return [round((lo - core['west']) * man['mPerDegLon']), round((core['north'] - la) * man['mPerDegLat'])]
def caja(la0, la1, lo0, lo1):  # [x0, z0, x1, z1]
    return m(la1, lo0) + m(la0, lo1)

# Las mismas cajas y franjas del recorrido que usa la investigación (scripts/reglas.py).
plaza, veredas = caja(-33.4386, -33.4368, -70.6516, -70.6492), caja(-33.4450, -33.4355, -70.6580, -70.6430)
bellavista, cerro = caja(-33.4370, -33.4290, -70.6430, -70.6240), caja(-33.4290, -33.4050, -70.6420, -70.6150)
linea = lambda pts: {'ancho': 400, 'puntos': [m(*p) for p in pts]}
cajon = linea([(-33.6095, -70.5755), (-33.598, -70.520), (-33.590, -70.488), (-33.594, -70.412), (-33.615, -70.360), (-33.641, -70.352)])
vuelo = linea([(-33.428, -70.615), (-33.455, -70.598), (-33.520, -70.595), (-33.6095, -70.5755)])

# Altura plausible de cada especie, en metros (supuesto: conocimiento general). Fuera de su rango no se sortea.
ALTO = {'Quillaja saponaria': [4, 14], 'Lithraea caustica': [2, 6], 'Maytenus boaria': [3, 12], 'Kageneckia oblonga': [2, 6],
        'Kageneckia angustifolia': [2, 5], 'Cryptocarya alba': [4, 12], 'Peumus boldus': [3, 8], 'Crinodendron patagua': [4, 12],
        'Vachellia caven': [2, 6]}
arboles = [{'especie': n, 'alto': ALTO[n], 'forma': v['forma'], 'n': v['n_registros'], 'alt': v['peso_altitud'], 'exp': v['peso_norte_neutro_sur'], 'rel': v['peso_quebrada_ladera_filo']}
           for n, v in R['arboles'].items()]
reglas = {'fuente': R['fuente'], 'nota': 'Deducido por zona: no dice qué es un árbol en particular. Forma y color por especie son supuestos.',
          'bandas': R['bandas_altitud_m'], 'silvestre': {'cajas': [bellavista, cerro], 'lineas': [cajon]},
          'plaza': {'cajas': [plaza, veredas, bellavista, cerro], 'lineas': [cajon, vuelo]}, 'arboles': arboles}

formas = [f['id'] for f in lee(ROOT / 'data' / 'arboles_formas.json')['formas']]
filas = list(csv.DictReader(open(sys.argv[2], encoding='utf-8')))
zonas, usadas, out = {}, [], []
for f in filas:
    x, z, forma = float(f['x']), float(f['z']), f['forma_observada_osm']
    if forma not in formas:
        continue
    i, j = int(x // S), int(z // S)
    if (i, j) not in zonas:  # posiciones exactas: el CSV las trae redondeadas a 0,1 m
        b = gzip.decompress((ROOT / 'data' / 'zones' / 'bin' / f'{i}_{j}.bin').read_bytes())
        nt = struct.unpack_from('<I', b)[0]
        zonas[i, j] = [(i * S + a / 16, j * S + c / 16) for a, c in (struct.unpack_from('<HH', b, 8 + 6 * k) for k in range(nt))]
    px, pz = min(zonas[i, j], key=lambda p: (p[0] - x) ** 2 + (p[1] - z) ** 2)
    if abs(px - x) > 0.1 or abs(pz - z) > 0.1:
        continue
    if forma not in usadas:
        usadas.append(forma)
    out += [int(px * 20 + 0.5), int(pz * 20 + 0.5), usadas.index(forma)]

def guarda(n, d):
    (ROOT / 'data' / n).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
guarda('arboles_reglas.json', reglas)
guarda('arboles_observados.json', {'fuente': '© colaboradores de OpenStreetMap (ODbL)', 'formas': usadas, 'arboles': out})
print(f'{len(arboles)} especies silvestres; {len(out) // 3} de {len(filas)} observados ubicados')
