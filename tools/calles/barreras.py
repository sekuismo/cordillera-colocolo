# data/barreras.bin (barreras de brazo) y data/portones_int.bin (portones de OSM en calles interiores donde no se cortó un cierro). Desde la raíz del juego:
#   python -B tools/calles/barreras.py <chile.osm.pbf> <casas> <barreras.bin> <portones_int.bin> [vistas.json]
# <casas>: carpeta de `node tools/huella/dorada.mjs . h.json --datos <casas>`. Rehacer si cambian las casas, los cierros o las vías.
# El lugar es dato de OSM. Brazo arriba o abajo y caseta: lo visto en fotos (vistas.json: {id de OSM: [abajo, caseta]}, null = no se ve) y,
# en los demás, sorteo fijo con la proporción de esas fotos: 5 de cada 10 abajo; caseta en 6 de cada 10.
# barreras.bin: gzip de 'BAR1', n (u32) y por barrera x, z (u32, 1/16 m), rumbo hacia adentro (u16), semiancho (u8, 5 cm), marcas (u8:
# 1 abajo, 2 dos brazos, 4 caseta, 8 caseta a la izquierda, 16 poste a la izquierda), corrimiento de la caseta a lo largo (i8, dm).
# portones_int.bin: el mismo formato de portones.bin (ver portones.py).
import duckdb,pathlib,json,gzip,struct,sys,math,zlib,numpy as np,shapely,collections
sys.dont_write_bytecode=True; sys.path.insert(0,'tools/cierres'); import comun as c
def lee(f):
    b=gzip.decompress((c.D/f).read_bytes()); return b
S=[] # calles que el juego dibuja: x0,z0,x1,z1,medio ancho
for f in('lines','streets_ter','streets_res'):
    b=lee(f+'.bin'); hl=struct.unpack_from('<I',b)[0]; h=json.loads(b[4:4+hl]); p=4+hl
    def v():
        global p
        r=s=0
        while True:
            q=b[p]; p+=1; r|=(q&127)<<s; s+=7
            if q<128: return r
    z=lambda n:-(n+1)//2 if n%2 else n//2
    for k in h['classes']:
        for _ in range(k['count']):
            w,n=v(),v(); x=y=0; q=[]
            for _ in range(n): x+=z(v()); y+=z(v()); q.append((x*h['unit'],y*h['unit']))
            if k['name'] in('pav','ter','res'): S+=[(*a,*e,w/20) for a,e in zip(q,q[1:]) if a!=e]
S=np.array(S); T=shapely.STRtree(shapely.linestrings(S[:,:4].reshape(-1,2,2)))
b=lee('interiores.bin'); o=8; X=Y=0; I=[] # vías interiores de auto, por tramos
def u():
    global o
    r=s=0
    while True:
        q=b[o]; o+=1; r|=(q&127)<<s; s+=7
        if q<128: return r
z=lambda v:(v>>1)^-(v&1)
for _ in range(struct.unpack_from('<I',b,4)[0]):
    k,w,n=u(),u()/10,u(); q=[]
    for _ in range(n): X+=z(u()); Y+=z(u()); q.append((X*.2,Y*.2))
    if k<3: I+=[(*a,*e,w/2) for a,e in zip(q,q[1:]) if a!=e]
I=np.array(I); TI=shapely.STRtree(shapely.linestrings(I[:,:4].reshape(-1,2,2)))
V=[] # tránsito del juego: ahí ni el brazo queda abajo ni el portón cerrado
for f in[c.D/'vida_vias.json',*sorted((c.D/'vida').glob('*.json'))]:
    for t in json.loads(f.read_text(encoding='utf8')).get('tramos')or[]:
        q=np.c_[np.cumsum(t[6][::2]),np.cumsum(t[6][1::2])]/10
        if len(q)>1: V.append(shapely.LineString(q))
V=shapely.STRtree(V)
con=duckdb.connect(); con.execute("install spatial; load spatial; set threads=4; set memory_limit='4GB'")
N=con.execute("select id,lon,lat,tags['barrier'],coalesce(tags['access'],'') from ST_ReadOSM(?) where kind='node' and tags['barrier'] in ('lift_gate','gate','swing_gate','sliding_gate') and lon between -71.75 and -69.75 and lat between -34.35 and -32.9 order by id",[sys.argv[1]]).fetchall()
P=c.XZ([n[1:3] for n in N]); M=json.loads((c.D/'manifest.json').read_text(encoding='utf8'))['core']
casas={}
def caja(z):
    if z not in casas:
        b,_=c.zona(z); f=pathlib.Path(sys.argv[2])/f'{z[0]}_{z[1]}.casas.f64'; a=np.fromfile(f).reshape(-1,5) if f.exists() else np.zeros((0,5)); a=a[a[:,3]<0]
        if len(a):
            b=b[shapely.STRtree(shapely.points(a[:,:2])).query_nearest(shapely.points(b[:,:2]),return_distance=True,all_matches=False)[1]>9] if len(b) else b
            b=np.vstack([b,np.c_[a[:,:2],np.floor(-a[:,3]/1000)/10,(-a[:,3]%1000)/10,-a[:,2]]])
        casas[z]=shapely.STRtree(c.rects(b)) if len(b) else None
    return casas[z]
def toca_casa(g,x,y):
    t=caja((int(x//4096),int(y//4096))); return t is not None and len(t.query(g,predicate='intersects'))>0
cier={}
def cierros(z):
    if z not in cier:
        f=pathlib.Path(sys.argv[2])/f'{z[0]}_{z[1]}.cierros.f64'; a=np.fromfile(f).reshape(-1,5) if f.exists() else np.zeros((0,5))
        if len(a):
            co,si,h=np.cos(a[:,2]),np.sin(a[:,2]),a[:,3]/2
            cier[z]=shapely.STRtree(shapely.linestrings(np.stack([np.stack([a[:,0]-co*h,a[:,1]+si*h],1),np.stack([a[:,0]+co*h,a[:,1]-si*h],1)],1)))
        else: cier[z]=None
    return cier[z]
def tramo(A,TA,p,d=1.5): # tramo más cercano a menos de d metros: (punto en el eje, dirección, medio ancho)
    j,e=TA.query_nearest(shapely.Point(p),return_distance=True,all_matches=False)
    if not len(j) or e[0]>d: return None
    s=A[j[0]]; t=(s[2:4]-s[:2])/np.hypot(*(s[2:4]-s[:2])); l=np.hypot(*(s[2:4]-s[:2]))
    return s[:2]+t*np.clip((p-s[:2])@t,0,l),t,s[4]
def adentro(q,t): # el rumbo se aleja de la calle pública
    d=[T.query_nearest(shapely.Point(q+t*k*8),return_distance=True,all_matches=False)[1][0] for k in(1,-1)]
    return t if d[0]>=d[1] else -t
def en_via(g,propia=None): # ¿la figura se mete en una calzada?
    for A,TA,m in((S,T,0),(I,TI,0)):
        for k in TA.query(g,predicate='dwithin',distance=6):
            if shapely.distance(g,TA.geometries[k])<A[k][4]-.05: return True
    return False
def caj(q,t,along,lat,hl,hw): # rectángulo centrado a (along, lat) del punto; lat positivo = derecha entrando
    r=np.array([-t[1],t[0]]); o=q+t*along+r*lat
    return shapely.Polygon([o+t*a*hl+r*b*hw for a,b in((-1,-1),(1,-1),(1,1),(-1,1))])
def azar(i,k): return zlib.crc32(b'%c%d'%(k,i))%100
vistas={int(k):v for k,v in (json.load(open(sys.argv[5])) if len(sys.argv)>5 else {}).items()}
C=collections.Counter(); B=[]; puestos=[]
for (i,lon,lat,tipo,acc),p in zip(N,P):
    if tipo!='lift_gate': continue
    C['barreras en OSM']+=1; x,y=p
    if not(30<x<M['sizeX']-30 and 30<y<M['sizeZ']-30): C['fuera del área']+=1; continue
    q=tramo(S,T,p); pub=q is not None
    if q is None: q=tramo(I,TI,p)
    if q is None: C['no está sobre una vía dibujada de auto']+=1; continue
    q,t,hw=q; t=adentro(q,t) if not pub else (t if azar(i,100)<50 else -t)
    if any(np.hypot(*(q-o))<3 for o in puestos): C['repetida']+=1; continue
    hw=float(np.clip(hw,1.5,6)); m=0
    vista=vistas.get(i,[None,None]); tr=len(V.query(shapely.Point(q),predicate='dwithin',distance=6))>0
    abajo=not tr and (vista[0] if vista[0] is not None else azar(i,97)<50)
    if hw>3.2: m|=2
    elif en_via(shapely.Point(q+np.array([-t[1],t[0]])*(hw+.25))) and not en_via(shapely.Point(q-np.array([-t[1],t[0]])*(hw+.25))): m|=16
    if toca_casa(shapely.LineString([q+np.array([-t[1],t[0]])*hw,q-np.array([-t[1],t[0]])*hw]),x,y):
        C['el brazo toca una casa']+=1; continue
    corre=0
    if vista[1] if vista[1] is not None else azar(i,99)<60:
        C['con caseta pedida']+=1
        lados=(-1,1) if m&16 else (1,-1); listo=False
        for a in(0,2.5,-2.5,4.5,-4.5):
            for s in lados:
                g=caj(q,t,a,s*(hw+1.5),.9,.9)
                if not en_via(g) and not toca_casa(g,x,y): listo=True; m|=4|(8 if s<0 else 0); corre=a; break
            if listo: break
        C['con caseta']+=listo
    C['abajo']+=abajo; C['arriba']+=not abajo; C['con tránsito']+=tr; C['sobre calle pública']+=pub; C['vistas en foto']+=i in vistas
    puestos.append(q); B.append((q[0],q[1],math.atan2(t[1],t[0])%(2*math.pi),hw,m|int(abajo),corre))
out=b'BAR1'+struct.pack('<I',len(B))+b''.join(struct.pack('<IIHBBb',round(x*16),round(y*16),round(a/(2*math.pi)*65536)%65536,round(hw*20),m,round(k*10)) for x,y,a,hw,m,k in B)
g=gzip.compress(out,9,mtime=0); pathlib.Path(sys.argv[3]).write_bytes(g); print(dict(C),'quedan',len(B),round(len(g)/1000,1),'KB')
# --- portones en vías interiores
b=lee('entradas.bin'); n=struct.unpack_from('<I',b,4)[0]; p=8+n*8; ya=[]
for k in range(n):
    i_,j_,np_,nb=struct.unpack_from('<4H',b,8+k*8)
    a=np.frombuffer(b,'<u2',np_*2,p).reshape(2,np_); f=np.frombuffer(b,np.uint8,np_,p+np_*6)
    xs=i_*4096+np.cumsum(a[0],dtype=np.int64)%65536/8-64; zs=j_*4096+np.cumsum(a[1],dtype=np.int64)%65536/8-64
    ya+=[(x,y) for x,y,m in zip(xs,zs,f) if m&1]
    p+=np_*7+nb*6
b=lee('portones.bin'); n=struct.unpack_from('<I',b,4)[0]; p=8+n*6
for k in range(n):
    i_,j_,m=struct.unpack_from('<3H',b,8+k*6)
    for q in range(m): x,y=struct.unpack_from('<2H',b,p); ya.append((i_*4096+x/16,j_*4096+y/16)); p+=10
ya=shapely.STRtree(shapely.points(np.array(ya+[tuple(o) for o in puestos])))
def apoyo(q,o,hw,x,y): # metros desde el borde de la vía hasta un cierro o una casa, hacia el lado o (None: nada en 4 m)
    ray=shapely.LineString([q+o*(hw-.1),q+o*(hw+4)]); banda=ray.buffer(.6,cap_style='flat'); D=[]
    for t_ in(cierros((int(x//4096),int(y//4096))),caja((int(x//4096),int(y//4096)))):
        if t_ is None: continue
        for k in t_.query(banda,predicate='intersects'):
            g=shapely.intersection(banda,t_.geometries[k])
            if not g.is_empty: D.append(max(0,min((shapely.get_coordinates(g)-q)@o)-hw))
    return min(D) if D else None
C=collections.Counter(); O=[]
for (i,lon,lat,tipo,acc),p in zip(N,P):
    if tipo=='lift_gate': continue
    x,y=p
    if not(30<x<M['sizeX']-30 and 30<y<M['sizeZ']-30): continue
    if tramo(S,T,p,1) is not None: continue # sobre una calle del juego: eso es de portones.py
    q=tramo(I,TI,p)
    if q is None: continue
    C['portones en vía interior de auto']+=1
    if len(ya.query(shapely.Point(p),predicate='dwithin',distance=8)): C['ya hay portón o barrera ahí']+=1; continue
    q,t,hw=q; t=adentro(q,t); hw=float(np.clip(hw,1.2,4)); r=np.array([-t[1],t[0]])
    if any(np.hypot(*(q-np.array(o[:2])))<6 for o in O[-40:]): C['repetido']+=1; continue
    if toca_casa(shapely.LineString([q+r*(hw-.3),q-r*(hw-.3)]),x,y): C['una casa lo atraviesa']+=1; continue
    L=[apoyo(q,r*f,hw,x,y) for f in(-1,1)] # izquierda y derecha mirando hacia adentro
    if L[0] is None and L[1] is None: C['sin nada a los costados']+=1; continue
    if None in L: C['con apoyo a un solo lado: no va']+=1; continue # suelto en un espacio abierto se ve inventado
    C['con apoyo a los dos lados']+=1
    tr=len(V.query(shapely.Point(q),predicate='dwithin',distance=6))>0; ce=not tr and azar(i,112)<60
    C['con tránsito']+=tr; C['cerrados']+=ce; O.append((*q,math.atan2(t[1],t[0])%(2*math.pi),hw,*[0 if l is None else l for l in L],int(ce)))
Z=collections.defaultdict(list)
for o_ in O: Z[int(o_[0]//4096),int(o_[1]//4096)].append(o_)
out=b'POR1'+struct.pack('<I',len(Z))+b''.join(struct.pack('<3H',*k,len(v)) for k,v in sorted(Z.items()))
for k,v in sorted(Z.items()):
    for x,y,a,hw,l,d,m in v: out+=struct.pack('<3H4B',round((x-k[0]*4096)*16),round((y-k[1]*4096)*16),round(a/(2*math.pi)*65536)%65536,round(hw*20),round(l*10),round(d*10),m)
g=gzip.compress(out,9,mtime=0); pathlib.Path(sys.argv[4]).write_bytes(g); print(dict(C),'quedan',len(O),round(len(g)/1000,1),'KB')
