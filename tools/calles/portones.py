# data/portones.bin: portones de OSM (barrier=gate) sobre calles que el juego dibuja. Desde la raíz: python -B tools/calles/portones.py <chile.osm.pbf> <salida.bin> <casas>
# <casas>: carpeta de `node tools/huella/dorada.mjs . h.json --datos <casas>`, con cada casa donde el juego la dibuja. Rehacer si las casas o las calles cambian.
# gzip de: 'POR1', nº de zonas (u32); por zona i, j, n (u16); y por portón x, z (u16, 1/16 m dentro de la zona), rumbo hacia adentro (u16), semiancho (u8, 5 cm),
# lado izquierdo y derecho hasta la línea de propiedad (u8, dm) y marcas (u8): 1 cerrado. El lugar es dato; abierto o cerrado, sorteo fijo, 6 de cada 10 cerrados (como en 28 fotos).
import duckdb,pathlib,json,gzip,struct,sys,math,zlib,numpy as np,shapely,collections
sys.dont_write_bytecode=True; sys.path.insert(0,'tools/cierres'); import comun as c
S=[]
for f in('lines','streets_ter','streets_res'):
    b=gzip.decompress((c.D/f'{f}.bin').read_bytes()); hl=struct.unpack_from('<I',b)[0]; h=json.loads(b[4:4+hl]); p=4+hl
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
V=[] # tránsito del juego: ahí un portón nunca queda cerrado
for f in[c.D/'vida_vias.json',*sorted((c.D/'vida').glob('*.json'))]:
    for t in json.loads(f.read_text(encoding='utf8')).get('tramos')or[]:
        q=np.c_[np.cumsum(t[6][::2]),np.cumsum(t[6][1::2])]/10
        if len(q)>1: V.append(shapely.LineString(q))
V=shapely.STRtree(V)
con=duckdb.connect(); con.execute("install spatial; load spatial; set threads=4; set memory_limit='4GB'")
G=con.execute("select id,lon,lat from ST_ReadOSM(?) where kind='node' and tags['barrier'] in ('gate','swing_gate','sliding_gate') and lon between -71.75 and -69.75 and lat between -34.35 and -32.9 order by id",[sys.argv[1]]).fetchall()
P=c.XZ([g[1:] for g in G]); M=json.loads((c.D/'manifest.json').read_text(encoding='utf8'))['core']; C=collections.Counter(portones=len(G)); O=[]; casas={}; ver={}
def caja(z):
    if z not in casas:
        b,_=c.zona(z); f=pathlib.Path(sys.argv[3])/f'{z[0]}_{z[1]}.casas.f64'; a=np.fromfile(f).reshape(-1,5) if f.exists() else np.zeros((0,5)); a=a[a[:,3]<0]
        if len(a): # las huellas sin casa cerca son edificios de conjuntos: esas siguen en su lugar original
            b=b[shapely.STRtree(shapely.points(a[:,:2])).query_nearest(shapely.points(b[:,:2]),return_distance=True,all_matches=False)[1]>9] if len(b) else b
            b=np.vstack([b,np.c_[a[:,:2],np.floor(-a[:,3]/1000)/10,(-a[:,3]%1000)/10,-a[:,2]]])
        casas[z]=shapely.STRtree(c.rects(b)) if len(b) else None
    return casas[z]
def veredas(z): # cortes: borde de calzada, rumbo hacia afuera y ancho total
    if z not in ver:
        f=c.D/'veredas'/f'{z}.bin'; A=[]
        if f.exists():
            b=gzip.decompress(f.read_bytes()); p=4
            for _ in range(struct.unpack_from('<I',b)[0]):
                n=struct.unpack_from('<H',b,p)[0]; p+=2; e=[]
                for _ in range(n): x,y,a,r,s,t,m=struct.unpack_from('<IIHBBBB',b,p); p+=14; e.append((x/100,y/100,a/65536*2*math.pi,(r+s+t)/10))
                A+=[(*a,*d) for a,d in zip(e,e[1:])]
        A=np.array(A).reshape(-1,8); ver[z]=(A,shapely.STRtree(shapely.linestrings(np.stack([A[:,:2],A[:,4:6]],1)))) if len(A) else None
    return ver[z]
def fondo(x,y,nx,ny): # de la calzada a la línea de propiedad, a un lado
    q=veredas(f'{int(x//4096)}_{int(y//4096)}')
    if q:
        for k in q[1].query(shapely.Point(x,y),predicate='dwithin',distance=1.2):
            a=q[0][k]
            if math.cos(a[2])*nx+math.sin(a[2])*ny>.85: return max(a[3],a[7])+.15
    return 2.6
ij,d=T.query_nearest(shapely.points(P),return_distance=True,all_matches=False); cerca=dict(zip(ij[0],zip(ij[1],d)))
for n,(x,y) in enumerate(P):
    s,e=cerca[n]
    if e>=1: continue
    C['sobre una calle']+=1
    if not(30<x<M['sizeX']-30 and 30<y<M['sizeZ']-30): C['fuera del área']+=1; continue
    a=S[s]; hw=a[4]; t=(a[2:4]-a[:2])/np.hypot(*(a[2:4]-a[:2])); u=(np.array([x,y])-a[:2])@t; q=a[:2]+t*np.clip(u,0,np.hypot(*(a[2:4]-a[:2])))
    if hw>4.6: C['calle ancha']+=1; continue
    # calles que cruzan: dónde cortan el eje y cuánto hay que alejarse para quedar en la línea de propiedad
    K=[]
    for k in T.query(shapely.Point(q),predicate='dwithin',distance=30):
        b=S[k]; r=b[2:4]-b[:2]; l=np.hypot(*r); r/=l; den=t[0]*r[1]-t[1]*r[0]
        if abs(den)<.42: continue
        w=b[:2]-q; g=(w[0]*r[1]-w[1]*r[0])/den; m=(w[0]*t[1]-w[1]*t[0])/den
        if -hw-1<m<l+hw+1 and abs(g)<30: K.append((g,(b[4]+3.6)/abs(den)))
    K.sort(key=lambda k:abs(k[0])); sg=-1 if K and K[0][0]>0 else 1; g=0.
    if not K: sg=1 if zlib.crc32(str(G[n][0]).encode())&1 else -1
    for k,m in K: # hacia adentro hasta librar la esquina
        if (g-k)*sg<m and (k*sg<=2 or abs(k)<m): g=k+sg*m
    if abs(g)>9: C['no cabe en la esquina']+=1; continue
    q=q+t*g
    if any(abs(k-g)<m-.05 for k,m in K): C['entre dos esquinas']+=1; continue
    j,e=T.query_nearest(shapely.Point(q),return_distance=True,all_matches=False)
    if e[0]>.8: C['se sale de la calle']+=1; continue
    b=S[j[0]]; r=(b[2:4]-b[:2])/np.hypot(*(b[2:4]-b[:2])); t=r if r@t>0 else -r; hw=b[4]; q=b[:2]+r*((q-b[:2])@r); i=t*sg; L=[]; choca=False
    for f in(-1,1): # f=-1 izquierda mirando hacia adentro
        o=np.array([-i[1],i[0]])*f; w=fondo(*(q+o*hw),*o); ca=caja((int(q[0]//4096),int(q[1]//4096)))
        if ca is not None:
            ln=shapely.LineString([q,q+o*(hw+w)]); D=[shapely.distance(shapely.Point(q),shapely.intersection(ln,ca.geometries[k])) for k in ca.query(ln,predicate='intersects')]
            if D and min(D)<hw-.3: choca=True
            elif D: w=max(0,min(D)-hw)
        L.append(min(w,8))
    if choca: C['una casa lo atraviesa']+=1; continue
    tr=len(V.query(shapely.Point(q),predicate='dwithin',distance=6))>0; ce=not tr and zlib.crc32(b'p%d'%G[n][0])%100<60
    C['con tránsito']+=tr; C['cerrados']+=ce; O.append((*q,math.atan2(i[1],i[0])%(2*math.pi),hw,*L,int(ce)))
O=np.array(O); r=shapely.STRtree(shapely.points(O[:,:2])); a,b=r.query(shapely.points(O[:,:2]),predicate='dwithin',distance=6); no=set(np.maximum(a,b)[a!=b].tolist()); C['repetidos']=len(no); O=O[[k for k in range(len(O)) if k not in no]]
Z=collections.defaultdict(list)
for o in O: Z[int(o[0]//4096),int(o[1]//4096)].append(o)
out=b'POR1'+struct.pack('<I',len(Z))+b''.join(struct.pack('<3H',*k,len(v)) for k,v in sorted(Z.items()))
for k,v in sorted(Z.items()):
    for x,y,a,hw,l,d,m in v: out+=struct.pack('<3H4B',min(65535,round((x-k[0]*4096)*16)),min(65535,round((y-k[1]*4096)*16)),round(a/(2*math.pi)*65536)%65536,min(255,round(hw*20)),round(l*10),round(d*10),int(m))
b=gzip.compress(out,9,mtime=0); open(sys.argv[2],'wb').write(b); print(dict(C),'quedan',len(O),'cerrados',int(O[:,6].sum()),len(b)//1000,'KB'); print('lados m',np.percentile(O[:,4:6],[5,25,50,75,95]).round(1))
