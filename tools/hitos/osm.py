# Edificios y lugares emblemáticos de la Región Metropolitana en OSM (ODbL): contorno, partes con altura, juegos, graderías. Sin baja nueva: lee el extracto local.
import duckdb, json, pathlib, collections, gzip, sys
A=pathlib.Path(__file__).resolve().parent; PBF=sys.argv[1]; CAJA="lon between -71.0 and -70.3 and lat between -33.85 and -33.2"
c=duckdb.connect(); c.execute("load spatial; set threads=2; set memory_limit='4GB'")
Q="""case when tags['building:part'] is not null and tags['building:part']<>'no' then 'parte'
 when tags['roller_coaster'] is not null or tags['attraction'] is not null then 'juego'
 when tags['leisure'] in ('stadium','sports_centre','sports_hall') and tags['name'] is not null or tags['building'] in ('stadium','grandstand','bleachers','sports_hall') then 'estadio'
 when tags['wikidata'] is not null or tags['wikipedia'] is not null or tags['heritage'] is not null or tags['historic'] is not null and tags['name'] is not null then 'emblema'
 when tags['tourism'] in ('museum','gallery','theme_park','zoo','aquarium') or tags['amenity'] in ('theatre','arts_centre','marketplace','university','planetarium','cinema','courthouse','townhall','embassy','monastery') and tags['name'] is not null then 'publico'
 when tags['name'] is not null and tags['building'] in ('cathedral','church','train_station','government','civic','museum','hotel','office','commercial','public','hospital','retail') and (tags['height'] is not null or tags['building:levels'] is not null) then 'edificio' end"""
c.execute(f"create table o as select kind::varchar kind,id,tags,refs,lon,lat,ref_roles,ref_types,{Q} q from ST_ReadOSM('{PBF}') where tags is not null and ({Q}) is not null and (kind<>'node' or ({CAJA}))")
c.execute("create table rw as select id rid, unnest(refs) wid, unnest(ref_roles) rol, unnest(ref_types)::varchar tipo from o where kind='relation' and tags['type'] in ('multipolygon','building')")
c.execute(f"create table wr as select id, refs from ST_ReadOSM('{PBF}') where kind='way' and id in (select wid from rw where tipo='way')")
c.execute("create table u as select id, unnest(refs) n, unnest(range(len(refs))) k from (select id,refs from o where kind='way' union select id,refs from wr)"); c.execute("create table us as select distinct n from u")
c.execute(f"create table nd as select id,lon,lat from ST_ReadOSM('{PBF}') where kind='node' and {CAJA} and id in (select n from us)")
c.execute("create table w as select u.id, list({'x':round((nd.lon+70.8)*92700,1),'z':round((-33.05-nd.lat)*110922,1)} order by u.k) p from u join nd on nd.id=u.n group by 1 having count(*)>=2")
FUERA=('source','note','wikipedia','website','phone','email','contact','opening_hours','url','image','check_date','fixme','created_by','ref:','survey','description:')
T=lambda d:{k:v for k,v in dict(d).items() if not k.startswith(FUERA) and len(v)<120}
P=dict((i,[(v['x'],v['z']) for v in p]) for i,p in c.execute("select id,p from w").fetchall()); H=collections.defaultdict(list)
for i,q,d in c.execute("select id,q,tags from o where kind='way'").fetchall():
    if i in P: H[q].append({'id':f'w{i}','p':P[i],'t':T(d)})
M=collections.defaultdict(list)
for r,w,rol,t in c.execute("select * from rw").fetchall():
    if t=='way' and w in P: M[r].append([rol or 'outer',P[w]])
for i,q,d in c.execute("select id,q,tags from o where kind='relation'").fetchall():
    if M.get(i): H[q].append({'id':f'r{i}','anillos':M[i],'t':T(d)})
for i,q,d,x,y in c.execute("select id,q,tags,lon,lat from o where kind='node'").fetchall(): H[q].append({'id':f'n{i}','p':[(round((x+70.8)*92700,1),round((-33.05-y)*110922,1))],'t':T(d)})
for q,l in H.items(): print(q,len(l),[o['t'].get('name') for o in l if o['t'].get('name')][:12])
b=json.dumps(H,ensure_ascii=False,separators=(',',':')).encode(); f=A/'hitos_osm.json.gz'; f.write_bytes(gzip.compress(b,9,mtime=0)); print(len(b),f.stat().st_size)
