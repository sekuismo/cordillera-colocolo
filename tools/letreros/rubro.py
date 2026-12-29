# Rubro de cada local de data/zones/pois/ según sus etiquetas de OpenStreetMap (shop, amenity, craft). Sale data/letreros_rubro.bin:
# gzip de un JSON {zona: "un carácter por local, en el mismo orden que su archivo de pois"}. Lo usa src/signs.js.
# Uso: python tools/letreros/rubro.py <chile.osm.pbf> <carpeta del juego de donde leer pois> <salida>
import sys,json,gzip,pathlib,collections,duckdb,numpy as np
pbf,juego,sal=sys.argv[1],pathlib.Path(sys.argv[2]),sys.argv[3]
SHOP={'convenience':1,'greengrocer':1,'butcher':1,'deli':1,'frozen_food':1,'kiosk':1,'general':1,'dairy':1,'seafood':1,'farm':1,'alcohol':2,'beverages':2,'wine':2,'bakery':3,'pastry':3,'confectionery':3,'chemist':4,
  'car_repair':9,'tyres':9,'car_parts':9,'motorcycle':9,'motorcycle_repair':9,'hardware':10,'doityourself':10,'paint':10,'trade':10,'building_materials':10,'electrical':10,'glaziery':10,
  'hairdresser':11,'beauty':11,'cosmetics':11,'massage':11,'tattoo':11,'clothes':12,'shoes':12,'boutique':12,'fashion':12,'bag':12,'jewelry':12,'supermarket':14,'wholesale':14,'optician':16,'medical_supply':16,
  'stationery':17,'books':17,'variety_store':17,'toys':17,'gift':17,'copyshop':17}
AMEN={'pharmacy':4,'restaurant':5,'food_court':5,'cafe':6,'ice_cream':6,'fast_food':7,'bar':8,'pub':8,'biergarten':8,'bank':13,'fuel':15,'clinic':16,'dentist':16,'veterinary':16,'doctors':16,'car_wash':9}
CRAFT={'car_repair':9,'carpenter':10,'metal_construction':9,'electrician':10,'bakery':3}
def rubro(a,s,c): return AMEN.get(a) or SHOP.get(s) or CRAFT.get(c) or 0
W,E,N_,S_=-70.8,None,-33.05,None; MX,MZ=92700.0,110922.0; Z=4096
con=duckdb.connect(); con.execute('install spatial; load spatial')
q=f"from ST_ReadOSM('{pbf}')"
con.execute(f"create temp table t as select kind,id,lat,lon,refs,tags['name'] n,tags['amenity'] a,tags['shop'] s,tags['craft'] c {q} where kind in ('node','way') and tags['name'] is not null and (tags['amenity'] is not null or tags['shop'] is not null or tags['craft'] is not null)")
filas=con.execute("select n,a,s,c,lat,lon from t where kind='node' and lat between -34.4 and -32.85 and lon between -71.8 and -69.7").fetchall()
filas+=con.execute(f"""with w as (select id,n,a,s,c,unnest(refs) r from t where kind='way'), nd as (select id,lat,lon {q} where kind='node' and lat between -34.4 and -32.85 and lon between -71.8 and -69.7)
 select any_value(n),any_value(a),any_value(s),any_value(c),avg(nd.lat),avg(nd.lon) from w join nd on nd.id=w.r group by w.id""").fetchall()
D=collections.defaultdict(list)
for n,a,s,c,la,lo in filas:
    k=rubro(a,s,c)
    if not k: continue
    x=(lo-W)*MX; z=(N_-la)*MZ; D[n[:60]].append((x,z,k))
P=juego/'data/zones/pois'; O={}; cta=collections.Counter(); tot=0
for key in json.load(open(P/'index.json')):
    ix,iz=map(int,key.split('_')); t=''
    for n,k,x,z in json.load(open(P/f'{key}.json',encoding='utf8')):
        X,Zz=x+ix*Z,z+iz*Z; r=0
        for px,pz,rr in D.get(n,()):
            if abs(px-X)<4 and abs(pz-Zz)<4: r=rr; break
        t+=chr(48+r); cta[r]+=1; tot+=1
    O[key]=t
pathlib.Path(sal).write_bytes(gzip.compress(json.dumps(O,separators=(',',':')).encode(),9,mtime=0))
print(tot,'locales; por rubro',sorted(cta.items()),pathlib.Path(sal).stat().st_size,'bytes')
