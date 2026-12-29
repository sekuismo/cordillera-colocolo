# Saca de un extracto .osm.pbf lo que pide vereda_viva.py: plazas y calles peatonales, y los edificios del centro.
#   python -B vereda_viva_osm.py <chile.osm.pbf> <carpeta de trabajo>
import sys, json, pathlib, duckdb

P, W = sys.argv[1], pathlib.Path(sys.argv[2])
XY = lambda lo, la: [round((lo + 70.8) * 92700, 1), round((-33.05 - la) * 110922, 1)]
c = duckdb.connect(); c.execute('install spatial; load spatial')


def vias(donde, caja):
    c.execute(f"create or replace table w as select id,refs,tags from ST_ReadOSM('{P}') where kind='way' and ({donde})")
    c.execute(f"create or replace table n as select id,lon,lat from ST_ReadOSM('{P}') where kind='node' and lon between {caja[0]} and {caja[1]} and lat between {caja[2]} and {caja[3]}")
    return c.execute("""select w.id, any_value(w.tags), list([n.lon,n.lat] order by u.i) from w,
        lateral (select unnest(refs) r, generate_subscripts(refs,1) i) u join n on n.id=u.r group by w.id order by w.id""").fetchall()


plazas = [dict(t='peatonal' if dict(t).get('highway') == 'pedestrian' else 'plaza', p=[XY(*q) for q in l]) for _, t, l in
          vias("tags['leisure'] in ('park','garden') or tags['place']='square' or tags['highway']='pedestrian'", (-71.75, -69.75, -34.35, -32.9))]
json.dump(plazas, open(W / 'plazas.json', 'w'))
# el centro (URBANO): ahí las casas no vienen en la huella
edif = [[XY(*q) for q in l] for _, _, l in vias("tags['building'] is not null", (-70.6600, -70.6440, -33.4480, -33.4320))]
json.dump(edif, open(W / 'edif_centro.json', 'w'))
print(len(plazas), 'plazas y peatonales;', len(edif), 'edificios del centro')
