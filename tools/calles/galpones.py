# Arma data/galpones.bin: qué construcciones son galpón o bodega (src/galpones.js).
# Uso: python galpones.py <carpeta del juego> <carpeta del registro> <chile.osm.pbf> <salida galpones.bin>
# El registro trae catalogo.parquet (catastro de construcciones) y sii/{elemento_sii,predios}.parquet (destino de cada predio).
import sys, math, pathlib, gzip, struct, collections, duckdb, numpy as np, shapely
W = pathlib.Path(sys.argv[1]); R = pathlib.Path(sys.argv[2]).as_posix(); PBF = pathlib.Path(sys.argv[3]).as_posix(); SALIDA = pathlib.Path(sys.argv[4]); S = 4096

def lee_osm():
    # polígonos y puntos de OpenStreetMap que dicen qué es cada edificio
    Wo, E, So, N = -71.75, -69.75, -34.35, -32.9
    c = duckdb.connect(); c.execute('install spatial; load spatial; set threads=4; set memory_limit=\'3GB\'')
    W, E, S, N = -71.75, -69.75, -34.35, -32.9
    claves = ['building', 'amenity', 'shop', 'landuse', 'leisure', 'man_made', 'industrial', 'office']
    sel = ','.join(f"tags['{k}'] as {k}" for k in claves)
    tiene = ' or '.join(f"tags['{k}'] is not null" for k in claves)
    c.execute(f"create table n as select id, lon, lat from ST_ReadOSM('{PBF}') where kind='node' and lon between {Wo} and {E} and lat between {So} and {N}")
    c.execute(f"create table rel as select id, {sel}, refs, ref_types, ref_roles from ST_ReadOSM('{PBF}') where kind='relation' and tags['type']='multipolygon' and ({tiene})")
    c.execute(f"create table w as select id, {sel}, refs from ST_ReadOSM('{PBF}') where kind='way' and (({tiene}) or id in (select unnest(refs) from rel))")
    c.execute("create table p as select w.id, list({'x':n.lon,'y':n.lat} order by u.k) pts, count(*) m from w, lateral (select unnest(w.refs) r, generate_subscripts(w.refs,1) k) u join n on n.id=u.r group by w.id")
    def xz(pts): return [((q['x'] + 70.8) * 92700, (-33.05 - q['y']) * 110922) for q in pts]
    lineas = {i: xz(p) for i, p, _ in c.execute('select * from p').fetchall()}
    out = []
    for r in c.execute(f"select id,{','.join(claves)} from w where {' or '.join(k+' is not null' for k in claves)}").fetchall():
        p = lineas.get(r[0])
        if p and len(p) >= 4 and p[0] == p[-1]: out.append((shapely.Polygon(p), dict((k, v) for k, v in zip(claves, r[1:]) if v)))
    for r in c.execute(f"select id,{','.join(claves)},refs,ref_types,ref_roles from rel").fetchall():
        refs, tipos, roles = r[-3], r[-2], r[-1]
        ls = [shapely.LineString(lineas[i]) for i, t, ro in zip(refs, tipos, roles) if t == 'way' and ro != 'inner' and i in lineas and len(lineas[i]) > 1]
        if not ls: continue
        tg = dict((k, v) for k, v in zip(claves, r[1:-3]) if v)
        for g in shapely.get_parts(shapely.polygonize(list(shapely.get_parts(shapely.union_all(ls))))): out.append((g, tg))
    # puntos: tienda o servicio marcado dentro de un edificio
    pts = []
    for r in c.execute(f"select lon,lat,{sel} from ST_ReadOSM('{PBF}') where kind='node' and (tags['shop'] is not null or tags['amenity'] is not null or tags['leisure'] is not null) and lon between {Wo} and {E} and lat between {So} and {N}").fetchall():
        pts.append((((r[0] + 70.8) * 92700, (-33.05 - r[1]) * 110922), dict((k, v) for k, v in zip(claves, r[2:]) if v)))
    return out, pts

def junta():
    OSM = lee_osm()
    B = []; dim = lambda v: np.where(v <= 200, v / 2, 100 + (v.astype(float) - 200) * 4)
    for f in sorted((W / 'data/zones/bin').glob('*.bin')):
        i, j = map(int, f.stem.split('_')); b = gzip.open(f).read(); nt, nb = struct.unpack_from('<II', b, 0); q = np.frombuffer(b, np.uint8, nb * 8, 8 + nt * 6).reshape(-1, 8).astype(np.int64)
        u, v = q[:, 0] | q[:, 1] << 8, q[:, 2] | q[:, 3] << 8; B.append(np.c_[i * S + u / 16, j * S + v / 16, dim(q[:, 4]), dim(q[:, 5]), q[:, 6] / 256 * np.pi, q[:, 7], np.full(nb, i), np.full(nb, j), u << 16 | v])
    B = np.concatenate(B); n = len(B); print('construcciones', n)
    llave = {(int(r[6]), int(r[7]), int(r[8])): k for k, r in enumerate(B)}
    # SII: destino y material del predio
    dest = np.full(n, '', 'U1'); mat = np.full(n, '', 'U1'); sup = np.zeros(n); cal = np.full(n, '', 'U1'); roles = np.zeros(n, int)
    for x, z, d, m, s, q, rh in duckdb.sql(f"""select e.x,e.z,p.destino,p.material,p.sup_construida_m2,p.calidad,p.roles_habitacionales from '{R}/catalogo.parquet' e join '{R}/sii/elemento_sii.parquet' s using(numero) join '{R}/sii/predios.parquet' p on p.grupo=s.grupo
      where s.cruce in('exacto','rol') and s.relacion in('dato','rol') and e.clase in('casa','edificio')""").fetchall():
        i, j = math.floor(x / S), math.floor(z / S); k = llave.get((i, j, round((x - i * S) * 16) << 16 | round((z - j * S) * 16)))
        if k is not None: dest[k] = d or ''; mat[k] = (m or '')[:1]; sup[k] = s or 0; cal[k] = (q or '')[:1]; roles[k] = rh or 0
    com = np.full(n, '', object)
    for x, z, c in duckdb.sql(f"select x,z,comuna from '{R}/catalogo.parquet' where clase in('casa','edificio')").fetchall():
        i, j = math.floor(x / S), math.floor(z / S); k = llave.get((i, j, round((x - i * S) * 16) << 16 | round((z - j * S) * 16)))
        if k is not None: com[k] = c or ''
    # OSM: polígono que contiene el centro (el más chico gana) y puntos dentro de la planta
    pol, pts = OSM
    P = shapely.points(B[:, :2])
    G = np.array([g for g, t in pol], object); area_g = shapely.area(G); T = shapely.STRtree(P)
    gi, bi = T.query(G, predicate='contains')
    orden = np.argsort(-area_g[gi]); gi, bi = gi[orden], bi[orden]  # el más chico se escribe al final
    ed = [None] * n; sitio = [None] * n; uso = [None] * n  # ed: tags del polígono building; sitio: amenity/leisure/shop de un recinto; uso: landuse
    for g, k in zip(gi.tolist(), bi.tolist()):
        t = pol[g][1]
        if 'building' in t: ed[k] = t
        else:
            if any(c in t for c in ('amenity', 'shop', 'leisure', 'man_made', 'industrial', 'office')): sitio[k] = t
            if 'landuse' in t: uso[k] = t['landuse']
    def esq():
        c, s = np.cos(B[:, 4]), np.sin(B[:, 4]); return np.stack([np.c_[B[:, 0] + c * B[:, 2] / 2 * i - s * B[:, 3] / 2 * j, B[:, 1] + s * B[:, 2] / 2 * i + c * B[:, 3] / 2 * j] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
    PB = shapely.polygons(esq()); TB = shapely.STRtree(PB)
    pp = shapely.points([p for p, t in pts]); pi, pb = TB.query(pp, predicate='intersects')
    dentro = collections.defaultdict(list)
    for i, k in zip(pi.tolist(), pb.tolist()): dentro[k].append(pts[i][1])
    D = dict(B=B, dest=dest, mat=mat, sup=sup, cal=cal, roles=roles, com=com, ed=ed, sitio=sitio, uso=uso, dentro=dict(dentro))
    D['L'] = np.maximum(B[:, 2], B[:, 3]); D['A'] = np.minimum(B[:, 2], B[:, 3]); area = D['L'] * D['A']; D['area'] = area
    D['grande'] = np.where((B[:, 5] <= 2) & ((area >= 300) | ((D['L'] >= 18) & (area >= 150))))[0]
    return D

CASA = ('house', 'residential', 'terrace', 'semidetached_house', 'detached', 'apartments')
NAVE = ('industrial', 'warehouse', 'hangar', 'livestock', 'farm_auxiliary', 'sports_hall', 'sports_centre')
PUBLICO = ('school', 'kindergarten', 'university', 'college', 'hospital', 'government', 'public', 'civic', 'fire_station')
SERVICIO = {'school', 'kindergarten', 'university', 'college', 'hospital', 'clinic', 'townhall', 'fire_station', 'police'}
GRANDE_TIENDA = {'supermarket', 'mall', 'doityourself', 'car', 'hardware', 'wholesale', 'department_store', 'furniture'}
# Medido a ciegas con fotos: 16 de 23 son galpón y 2 son casas. Con el destino del SII solo y menos de 1.200 m2 acertaban 3 de 15: quedan
# como casa. También se probó marcar colegios (9 de 17), tiendas (16 de 31) y casas en tira: no se notaba o no acertaba, y no va.
def galpon(D, k):
    e = D['ed'][k] or {}; s = D['sitio'][k] or {}; ed = e.get('building'); d = D['dest'][k]; u = D['uso'][k]; area = D['area'][k]; sii = d in ('I', 'L', 'B', 'M')
    dentro = D['dentro'].get(k, []); am = {t.get('amenity') for t in (e, s, *dentro)}
    if ed in ('church', 'chapel', 'cathedral', 'roof', 'apartments') or am & {'place_of_worship', 'fuel'} or d == 'Q': return False
    if ed in NAVE: return True
    if d != 'H' and (ed in PUBLICO or {e.get('amenity'), s.get('amenity')} & SERVICIO or d in ('E', 'S')): return False
    if ed in ('retail', 'supermarket', 'commercial') or ({e.get('shop'), s.get('shop')} | {t.get('shop') for t in dentro}) & GRANDE_TIENDA or u in ('retail', 'commercial'): return False
    if sii and area >= 1200: return True
    if d != 'H' and (u in ('industrial', 'farmyard') or s.get('man_made') == 'works' or 'industrial' in s): return True
    if sii or d in ('C', 'P', 'H') or ed in PUBLICO or am & SERVICIO or ed in CASA or u == 'residential': return False
    return bool(area >= 600 and (d or D['A'][k] < 16))  # fuera de la ciudad y sin otro dato; la ancha sin nada del SII no acertó ninguna
def main():
    D = junta(); B = D['B']; z = collections.defaultdict(set)
    for k in map(int, D['grande']):
        if galpon(D, k):
            i, j, uv = map(int, B[k, 6:9]); z[(i, j)].add(int(math.floor((uv >> 16) / 4 + .5)) * 65536 + int(math.floor((uv & 65535) / 4 + .5)))
    out = bytearray()
    def varint(v):
        while v > 127: out.append(128 | (v & 127)); v >>= 7
        out.append(v)
    varint(len(z))
    for (i, j), m in sorted(z.items()):
        varint(i); varint(j); varint(len(m)); a = 0
        for q in sorted(m): varint(q - a); a = q
    b = gzip.compress(bytes(out), 9, mtime=0); SALIDA.write_bytes(b); print('galpones', sum(map(len, z.values())), 'zonas', len(z), 'bytes', len(b))

main()
