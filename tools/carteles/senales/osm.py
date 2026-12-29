# calles de OSM de la región del juego (con sentido y clase) y nodos de señal → datos/osm.pkl
import duckdb,pickle,numpy as np
c=duckdb.connect(); c.execute("install spatial; load spatial; set memory_limit='1500MB'; set threads=3")
P='../../../calles/osm/chile.osm.pbf'
H="('motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','road','pedestrian')"
c.execute(f"create table n as select id,(lon+70.8)*92700 x,(-33.05-lat)*110922 z,tags['highway'] h from st_readosm('{P}') where kind='node' and lat between -34.35 and -32.9 and lon between -71.75 and -69.75")
c.execute(f"""create table w as select id,refs,tags['highway'] h,tags['oneway'] o,tags['junction'] j,tags['name'] nm,tags['maxspeed'] ms from st_readosm('{P}') where kind='way' and tags['highway'] in {H}""")
W=c.execute("select w.* from w where refs[1] in (select id from n)").fetchall()
c.execute("create table r as select distinct unnest(refs) id from w")
N={i:(x,z,h) for i,x,z,h in c.execute("select n.* from n semi join r using(id)").fetchall()}
T=c.execute("select id,x,z,h from n where h in ('stop','give_way','traffic_signals')").fetchall()
pickle.dump((W,N,T),open('datos/osm.pkl','wb'),protocol=4)
print('vias',len(W),'nodos',len(N),'señales',len(T))
