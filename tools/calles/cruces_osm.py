# Cruces peatonales y semáforos de OSM con el sentido de su calle. python saca.py <chile.osm.pbf> <salida.json>
import sys,duckdb,json,math,collections
pbf,out=[a.replace('\\','/') for a in sys.argv[1:3]]; c=duckdb.connect(config={'threads':4,'memory_limit':'3GB'}); c.execute('LOAD spatial')
c.execute(f"create table n as select id,lat,lon,tags from ST_ReadOSM('{pbf}') where kind='node' and lon between -70.82 and -69.58 and lat between -34.32 and -33.03")
c.execute(f"create table w as select id,tags,refs from ST_ReadOSM('{pbf}') where kind='way' and tags['highway'] in ('motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','trunk_link','primary_link','secondary_link','tertiary_link','busway')")
c.execute("create table x as select id,lat,lon,tags from n where tags['highway'] in ('crossing','traffic_signals','stop','give_way') or tags['crossing'] is not null")
print(c.execute("select tags['highway'],tags['crossing'],tags['crossing:markings'],count(*) k from x group by all order by k desc limit 40").fetchall())
r=c.execute("""with u as (select id wid,tags['highway'] h,tags['oneway'] ow,refs,unnest(refs) nid,generate_subscripts(refs,1) i from w)
 select x.id,x.lat,x.lon,x.tags['highway'],x.tags['crossing'],x.tags['crossing:markings'],u.h,u.ow,u.i,len(u.refs),a.lat,a.lon,b.lat,b.lon from x join u on u.nid=x.id
 left join n a on a.id=u.refs[greatest(1,u.i-1)] left join n b on b.id=u.refs[least(len(u.refs),u.i+1)]""").fetchall()
X=lambda lo:(lo+70.8)*92700; Z=lambda la:(-33.05-la)*110922
V=collections.defaultdict(list)
for q in r: V[q[0]].append(q)
S=[]
for i,l in V.items():
    q=l[0]
    if None in (q[10],q[12]): continue
    dx,dz=X(q[13])-X(q[11]),Z(q[12])-Z(q[10]); L=math.hypot(dx,dz)
    if L<.5: continue
    S.append(dict(id=i,x=round(X(q[2]),2),z=round(Z(q[1]),2),tx=round(dx/L,4),tz=round(dz/L,4),que=q[3],cruce=q[4],marca=q[5],via=q[6],ow=q[7],n=len(l)))
json.dump(S,open(out,'w')); print(len(S),collections.Counter((s['que'],s['cruce'],s['marca']) for s in S).most_common(25)); print(collections.Counter(s['via'] for s in S if s['que']=='crossing'))
