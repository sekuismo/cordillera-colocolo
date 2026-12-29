# Cuánto pesaría cubrir todo el poniente, por comuna: casas (Overture), km de calles y superficie (OSM) y viviendas del
# Censo al oeste de x = 0, con el peso por unidad medido en el prototipo. python comunas.py chile.osm.pbf censo_mz.parquet SALIDA.json
import sys, json, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
import duckdb, shapely
from shapely.ops import polygonize, unary_union
pbf, censo, salida = sys.argv[1:4]
con = duckdb.connect(); con.sql("INSTALL httpfs; LOAD httpfs; LOAD spatial; SET s3_region='us-west-2'; SET threads=3")
o, s, e, n = -71.75, -34.35, -70.8, -32.9
R = con.sql(f"""SELECT id, tags['name'] nombre, refs, ref_types, ref_roles FROM ST_ReadOSM('{pbf}') WHERE kind='relation' AND tags['admin_level']='8' AND tags['boundary']='administrative'""").fetchall()
ids = sorted({r for q in R for r, t in zip(q[2], q[3]) if t == 'way'})
con.sql('CREATE TEMP TABLE q AS SELECT unnest($1) id'.replace('$1', str(ids)))
con.sql(f"CREATE TEMP TABLE w AS SELECT id, refs FROM ST_ReadOSM('{pbf}') SEMI JOIN q USING (id) WHERE kind='way'")
con.sql("CREATE TEMP TABLE u AS SELECT id, unnest(refs) ref, generate_subscripts(refs,1) k FROM w")
W = dict(con.sql(f"""SELECT u.id, list([n.lon,n.lat] ORDER BY u.k) FROM u JOIN (SELECT id, lat, lon FROM ST_ReadOSM('{pbf}') WHERE kind='node' AND id IN (SELECT ref FROM u)) n ON n.id=u.ref GROUP BY u.id""").fetchall())
com = {}
caja = shapely.box(o, s, e, n)
for _, nombre, refs, tipos, _r in R:
    g = [shapely.LineString(W[r]) for r, t in zip(refs, tipos) if t == 'way' and r in W and len(W[r]) > 1]
    if not g: continue
    p = unary_union(list(polygonize(unary_union(g))))
    p = p.intersection(caja)
    if not p.is_empty and p.area > 1e-5: com[nombre] = p
nom = list(com); T = shapely.STRtree([com[k] for k in nom])
def de(lo, la):
    q = T.query(shapely.points(lo, la), predicate='within'); out = [None] * len(lo)
    for i, j in zip(*q): out[i] = nom[j]
    return out
E = {k: dict(casas=0, km=0.0, viviendas=0, km2=0.0) for k in nom}
for k, p in com.items(): E[k]['km2'] = p.area * LON * LAT / 1e6
r = con.sql(f"""SELECT round((bbox.xmin)*200)/200 lo, round((bbox.ymin)*200)/200 la, count(*) FROM read_parquet('s3://overturemaps-us-west-2/release/2026-11-18.0/theme=buildings/type=building/*', hive_partitioning=1)
  WHERE bbox.xmin > {o} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n} GROUP BY 1,2""").fetchall()
for (lo, la, c), k in zip(r, de([q[0] for q in r], [q[1] for q in r])):
    if k: E[k]['casas'] += c
# calles: largo de cada vía, en la comuna de su punto medio
con.sql(f"CREATE TEMP TABLE h AS SELECT id, refs FROM ST_ReadOSM('{pbf}') WHERE kind='way' AND tags['highway'] IN ('motorway','trunk','primary','secondary','tertiary','unclassified','track','path','residential','living_street')")
con.sql(f"CREATE TEMP TABLE nn AS SELECT id, lat, lon FROM ST_ReadOSM('{pbf}') WHERE kind='node' AND lon BETWEEN {o} AND {e} AND lat BETWEEN {s} AND {n}")
con.sql("CREATE TEMP TABLE hu AS SELECT id, unnest(refs) ref, generate_subscripts(refs,1) k FROM h")
v = con.sql(f"""WITH p AS (SELECT hu.id, lon, lat, lag(lon) OVER w a, lag(lat) OVER w b FROM hu JOIN nn ON nn.id=hu.ref WINDOW w AS (PARTITION BY hu.id ORDER BY k))
  SELECT round((lon+a)*100)/200, round((lat+b)*100)/200, sum(sqrt(pow((lon-a)*{LON},2)+pow((lat-b)*{LAT},2)))/1000 FROM p WHERE a IS NOT NULL GROUP BY 1,2""").fetchall()
for (lo, la, km), k in zip(v, de([q[0] for q in v], [q[1] for q in v])):
    if k: E[k]['km'] += km
for c, wkt, a, b in con.sql(f"SELECT comuna, wkt, n_casa, n_depto FROM '{censo}'").fetchall():
    g = shapely.from_wkt(wkt).centroid
    if g.x >= -70.8: continue
    k = de([g.x], [g.y])[0]
    if k: E[k]['viviendas'] += (a or 0) + (b or 0)
# peso por unidad del prototipo: casas 4,2 B; árboles 6,3 KB/km²; imagen 1,2 y relieve 0,5 KB/km²; calles y letreros 0,52 KB/km
for d in E.values(): d['MB'] = round((d['casas'] * 4.2 + d['km2'] * 8000 + d['km'] * 520) / 1e6, 2)
json.dump(E, open(salida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for k, d in sorted(E.items(), key=lambda q: -q[1]['viviendas']):
    if d['casas'] > 200: print(f"{k}: viviendas {d['viviendas']:.0f}, huellas {d['casas']}, calles {d['km']:.0f} km, {d['km2']:.0f} km2, {d['MB']} MB")
print('total MB', round(sum(d['MB'] for d in E.values()), 1), 'huellas', sum(d['casas'] for d in E.values()), 'viviendas', sum(d['viviendas'] for d in E.values()))
