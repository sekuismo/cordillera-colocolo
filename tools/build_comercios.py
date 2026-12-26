# Locales y equipamiento a lo largo del recorrido principal → data/comercios.json (lo dibuja src/comercios.js).
# Solo posición y tipo genérico: sin nombres, marcas ni datos de personas.
# Fuentes: OpenStreetMap (ODbL) y, para los locales de calle que OSM no trae, Overture Maps places
# (CDLA-Permissive 2.0 / Apache 2.0 según la fuente), solo con confianza >= 0,9.
# Uso: python -I tools/build_comercios.py chile.osm.pbf overture_poi.parquet   (duckdb con la extensión spatial ya instalada)
import sys, csv, json, math, pathlib, collections, re, unicodedata, duckdb

pbf, overture = sys.argv[1], sys.argv[2]
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'comercios.json'
TIPOS = ['farmacia', 'cafe', 'libreria', 'colegio', 'bomberos', 'salud', 'restaurante', 'bar', 'comida', 'panaderia', 'almacen', 'vestuario', 'banco', 'belleza', 'ferreteria']
ANCHO = 250  # m a cada lado del recorrido
# Plaza de Armas, Ahumada, Bellavista, San Cristóbal, Providencia, Ñuñoa, La Florida, Puente Alto y San José de Maipo (lat, lon).
RUTAS = [
    [(-33.4378, -70.6505), (-33.4440, -70.6500)],                                                               # Plaza de Armas y Ahumada
    [(-33.4378, -70.6505), (-33.4352, -70.6390), (-33.4337, -70.6345), (-33.4295, -70.6335), (-33.4250, -70.6310)],  # Bellavista y San Cristóbal
    [(-33.4370, -70.6345), (-33.4330, -70.6250), (-33.4265, -70.6155), (-33.4170, -70.6060)],                   # Providencia
    [(-33.4330, -70.6250), (-33.4545, -70.6200), (-33.4555, -70.5936), (-33.4545, -70.5750)],                   # Ñuñoa (Irarrázaval)
    [(-33.4555, -70.6150), (-33.4850, -70.6175), (-33.5100, -70.5990), (-33.5400, -70.5890), (-33.5750, -70.5830), (-33.6117, -70.5758)],  # La Florida y Puente Alto
    [(-33.6117, -70.5758), (-33.5960, -70.5300), (-33.5930, -70.4450), (-33.6150, -70.3900), (-33.6414, -70.3524), (-33.6480, -70.3520)],  # camino a San José de Maipo
]
CENTRO = (13117, 42594, 14322, 43814)  # el rectángulo de la ciudad a nivel de calle entra entero

XY = lambda lat, lon: ((lon + 70.80) * 92700, (-33.05 - lat) * 110922)
tramos = [(XY(*a), XY(*b)) for r in RUTAS for a, b in zip(r, r[1:])]


def cerca(x, z):
    if CENTRO[0] <= x <= CENTRO[2] and CENTRO[1] <= z <= CENTRO[3]:
        return True
    for (ax, az), (bx, bz) in tramos:
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
        if math.hypot(x - ax - dx * t, z - az - dz * t) <= ANCHO:
            return True
    return False


OSM_A = {'pharmacy': 0, 'cafe': 1, 'ice_cream': 8, 'school': 3, 'fire_station': 4, 'hospital': 5, 'clinic': 5, 'doctors': 5,
         'restaurant': 6, 'bar': 7, 'pub': 7, 'fast_food': 8, 'bank': 12}
OSM_S = {'books': 2, 'bakery': 9, 'pastry': 9, 'convenience': 10, 'supermarket': 10, 'greengrocer': 10, 'kiosk': 10,
         'clothes': 11, 'shoes': 11, 'boutique': 11, 'hairdresser': 13, 'beauty': 13, 'hardware': 14, 'doityourself': 14}


def tipo_osm(t):
    return OSM_A.get(t.get('amenity'), OSM_S.get(t.get('shop')))


db = duckdb.connect(config={'threads': 2, 'memory_limit': '600MB', 'autoinstall_known_extensions': False, 'preserve_insertion_order': False})
db.execute('LOAD spatial')
LAT0, LAT1, LON0, LON1 = -33.66, -33.40, -70.67, -70.33
lista = lambda m: ','.join(f"'{k}'" for k in m)
FILTRO = f"(tags['amenity'] in ({lista(OSM_A)}) or tags['shop'] in ({lista(OSM_S)}))"
db.execute(f"""create table n as select id, lat, lon, tags from ST_ReadOSM('{pbf}')
    where kind='node' and lat between {LAT0} and {LAT1} and lon between {LON0} and {LON1}""")
puntos = []  # (tipo, x, z, prioridad)
senas = {}  # punto -> (palabras del nombre, calle, número): solo para reconocer repetidos, no se publica
# Palabras que dicen el rubro y no cuál local es.
GENERICAS = set('''farmacia farmacias cafe cafeteria libreria coffee restaurant restaurante bar pub panaderia pasteleria banco minimarket market almacen
    botilleria peluqueria barberia salon belleza ferreteria colegio escuela liceo clinica hospital centro medico ropa boutique moda tienda sushi pizza
    pizzeria burger food comida del las los the and san santa santiago'''.split())


def palabras(nombre):
    t = unicodedata.normalize('NFD', (nombre or '').lower()).encode('ascii', 'ignore').decode()
    return {w for w in re.sub(r'[^a-z0-9 ]', ' ', t).split() if len(w) > 2} - GENERICAS


def direccion(calle, numero):
    n = re.search(r'\d+', numero or '')
    return palabras(calle) - {'avenida', 'calle', 'paseo'}, int(n.group()) if n else None


def anota(p, tags):
    senas[p] = (palabras(tags.get('name')), *direccion(tags.get('addr:street'), tags.get('addr:housenumber')))
    return p


for lat, lon, tags in db.execute(f"select lat, lon, tags from n where cardinality(tags) > 0 and {FILTRO}").fetchall():
    puntos.append(anota((tipo_osm(tags), *XY(lat, lon), 0), tags))
db.execute(f"create table w as select id, tags, refs from ST_ReadOSM('{pbf}') where kind='way' and {FILTRO}")
db.execute('create table r as select id, unnest(refs) ref from w')
centros = db.execute('select r.id, avg(n.lat), avg(n.lon) from r join n on n.id = r.ref group by r.id order by r.id').fetchall()
tags_de = dict(db.execute('select id, tags from w').fetchall())
for i, lat, lon in centros:
    puntos.append(anota((tipo_osm(tags_de[i]), *XY(lat, lon), 0), tags_de[i]))

# De Overture solo entran las fuentes cuya licencia se acredita en el juego.
FUENTES = {'meta', 'Microsoft', 'AllThePlaces', 'Overture'}
# Overture: primero la categoría fina y, si no dice nada, la general.
FINA = {'pharmacy': 0, 'cafe': 1, 'coffee_shop': 1, 'ice_cream_shop': 8, 'bookstore': 2, 'gastropub': 7, 'bakery': 9,
        'sandwich_shop': 8, 'diner': 6, 'supermarket': 10, 'grocery_store': 10}
GENERAL = {'restaurant': 6, 'bar': 7, 'fast_food_restaurant': 8, 'casual_eatery': 8, 'convenience_store': 10, 'pharmacy_and_drug_store': 0,
           'fashion_and_apparel_store': 11, 'bank_or_credit_union': 12, 'personal_or_beauty_service': 13,
           'personal_care_and_beauty_store': 13, 'hardware_home_and_garden_store': 14}
for fina, general, lat, lon, nombre, dir_, fuentes in db.execute(f"""select categoria_fina, categoria, lat, lon, nombre, direccion, fuentes from '{overture}' where confianza >= 0.9
        and coalesce(estado, '') not in ('permanently_closed', 'temporarily_closed') and lat between {LAT0} and {LAT1} and lon between {LON0} and {LON1}
        order by id""").fetchall():
    t = FINA.get(fina, GENERAL.get(general))
    if t is not None and set(x.strip() for x in re.split(r'[,|]', fuentes)) <= FUENTES:
        p = (t, *XY(lat, lon), 1)
        m = re.search(r'^(.*?)(?:\sN\W{0,2})?[\s,]+(\d+)', dir_ or '')
        senas[p] = (palabras(nombre), *(direccion(m[1], m[2]) if m else (set(), None)))
        puntos.append(p)

# Un mismo local visto dos veces (dos fuentes, o nodo y polígono) queda una vez: manda OSM.
RADIO = [30, 20, 25, 90, 60, 40, 12, 12, 12, 15, 15, 10, 30, 10, 15]
puntos = sorted((p for p in puntos if p[0] is not None and cerca(p[1], p[2])), key=lambda p: (p[3], p[0], p[2], p[1]))
quedan = []
for p in puntos:
    if not any(q[0] == p[0] and math.hypot(p[1] - q[1], p[2] - q[2]) < RADIO[p[0]] for q in quedan):
        quedan.append(p)


# Un local de Overture que OSM ya trae con el mismo nombre a 100 m o menos es el mismo, salvo que por dirección quede en la
# vereda del frente (misma calle, numeración de distinta paridad): esa es otra sucursal.
def repetido(p):
    nom, calle, num = senas[p]
    for o in puntos:
        if o[3] or o[0] != p[0] or not nom & senas[o][0] or math.hypot(p[1] - o[1], p[2] - o[2]) > 100:
            continue
        _, otra, n2 = senas[o]
        if not (calle & otra and num and n2 and (num - n2) % 2):
            return True
    return False


quedan = [p for p in quedan if not (p[3] and repetido(p))]

# Es peor un local inventado que uno sin rótulo. El rubro se muestra solo si una foto libre lo muestra
# (tools/comercios_fotos.csv). Lo demás que trae OSM va como frente neutro (tipo -1: marco, puerta y vitrina o cortina).
# Lo que solo trae Overture y lo que una foto desmiente queda fuera; con un tercer argumento se guarda en una lista de dudosos.
# comercios_fotos.csv: x, z, tipo, se_ve (si/no), color del rótulo, color del toldo, foto, autor, licencia.
FOTOS = OUT.parent.parent / 'tools' / 'comercios_fotos.csv'
fotos = {(int(f['x']), int(f['z']), f['tipo']): f for f in csv.DictReader(FOTOS.open(encoding='utf-8'))}


def coincide(p):
    nom = senas[p][0]
    return any(o[3] and o[0] == p[0] and math.hypot(p[1] - o[1], p[2] - o[2]) <= 25 and (not nom or not senas[o][0] or nom & senas[o][0]) for o in puntos)


seguros, neutros, dudosos = [], [], []
for p in quedan:
    f = fotos.get((round(p[1]), round(p[2]), TIPOS[p[0]]), {})
    if f.get('se_ve') == 'no':
        dudosos.append((p, 'la foto no lo muestra'))
    elif f.get('se_ve') == 'si':
        seguros.append((p, f))
    elif p[3] == 0:
        neutros.append(p)
        dudosos.append((p, 'rubro sin confirmar (solo OSM): frente neutro'))
    else:
        dudosos.append((p, 'solo Overture'))
filas = [[round(p[1]), round(p[2]), p[0]] + ([f.get('color_rotulo', ''), f.get('color_toldo', '')] if f.get('color_rotulo') or f.get('color_toldo') else []) for p, f in seguros]
ocupados = [(p[1], p[2]) for p, _ in seguros]
for p in neutros:  # un frente neutro no se amontona con otro local
    if all(math.hypot(p[1] - x, p[2] - z) >= 10 for x, z in ocupados):
        ocupados.append((p[1], p[2]))
        filas.append([round(p[1]), round(p[2]), -1])
filas.sort(key=lambda f: (f[1], f[0]))
OUT.write_text(json.dumps({'tipos': TIPOS, 'p': filas}, separators=(',', ':')), encoding='utf-8')
if len(sys.argv) > 3:
    pathlib.Path(sys.argv[3]).write_text(json.dumps([{'x': round(p[1]), 'z': round(p[2]), 'tipo': TIPOS[p[0]], 'motivo': m} for p, m in dudosos], ensure_ascii=False), encoding='utf-8')
print(len(filas), 'frentes; con rubro', {TIPOS[k]: v for k, v in sorted(collections.Counter(p[0] for p, _ in seguros).items())},
      'neutros', sum(f[2] < 0 for f in filas), 'dudosos', len(dudosos), 'bytes', OUT.stat().st_size)
