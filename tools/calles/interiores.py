# data/interiores.bin: vías de OSM que el juego no tiene. desde la raíz: python -B tools/calles/interiores.py <vias.parquet> <salida.bin>
# gzip de: 'INT1', nº de líneas (u32) y por línea varints: clase, ancho dm, nº de puntos, deltas en pasos de 0,2 m (zigzag). Ordenadas por celda de 2 km.
import duckdb,json,gzip,struct,sys,numpy as np,shapely,collections,pathlib
sys.dont_write_bytecode=True; sys.path.insert(0,'tools/cierres'); import comun as c
# clase: 0 asfalto, 1 hormigón o adoquín, 2 tierra o maicillo, 3 ciclovía, 4 sendero o paseo pavimentado
ANCHO={'service':5.0,'parking_aisle':5.5,'driveway':3.2,'alley':3.5,'drive-through':3.2,'emergency_access':4.0,'footway':1.8,'pedestrian':4.0,'cycleway':2.2,'steps':1.8}
DURO={'concrete','concrete:plates','concrete:lanes','paving_stones','sett','cobblestone','unhewn_cobblestone','bricks','tiles','stone','grass_paver'}; TIERRA={'unpaved','dirt','earth','ground','gravel','fine_gravel','compacted','sand','grass','pebblestone','mud','rock','woodchips'}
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
            if k['name'] in('pav','ter','res','dirt','path'): S+=[(*a,*e,w/20) for a,e in zip(q,q[1:])]
S=np.array(S); T=shapely.STRtree(shapely.linestrings(S[:,:4].reshape(-1,2,2)))
R=duckdb.execute("select id,tags['highway'],tags['service'],tags['surface'],try_cast(tags['width'] as double),tags['footway'],coalesce(tags['covered'],'no'),coalesce(tags['bridge'],'no'),coalesce(tags['indoor'],'no'),g from read_parquet(?) where tags['highway'] in ('service','footway','pedestrian','cycleway','steps') and coalesce(tags['tunnel'],'no')='no' and tags['footway'] is distinct from 'sidewalk' and tags['footway'] is distinct from 'crossing' and tags['area'] is distinct from 'yes' order by id",[sys.argv[1]]).fetchall()
casas={}
def caja(z):
    if z not in casas: b,_=c.zona(z); casas[z]=(shapely.STRtree(c.rects(b)) if len(b) else None)
    return casas[z]
M=json.loads((c.D/'manifest.json').read_text(encoding='utf8'))['core']; L=[]; km=collections.Counter(); fuera=collections.Counter(); PZ=collections.defaultdict(list); G=[]
for i,(id,h,s,sup,w,fw,cub,pu,ind,g) in enumerate(R):
    if cub!='no' or pu!='no' or ind!='no': fuera['bajo techo o puente']+=1; continue
    q=c.XZ(g)
    if (q<30).any() or (q[:,0]>M['sizeX']-30).any() or (q[:,1]>M['sizeZ']-30).any() or len(q)<2: fuera['fuera del área']+=1; continue
    a=w if w and 1<=w<=12 else ANCHO.get(s if h=='service' and s in ANCHO else h,3.0); k=3 if h=='cycleway' else 2 if sup in TIERRA else 4 if h in('footway','pedestrian','steps') else 1 if sup in DURO else 0
    G.append((k,a,q,h))
# trozos de 2 m: se quitan los que ya son calle del juego y los que pasan por una casa
P=[];D=[]
for n,(k,a,q,h) in enumerate(G):
    d=np.diff(q,axis=0); l=np.hypot(*d.T); e=np.r_[0,np.cumsum(l)]; m=max(1,round(e[-1]/2)); s=(np.arange(m)+.5)*e[-1]/m; j=np.clip(np.searchsorted(e,s,'right')-1,0,len(l)-1); P.append(q[j]+d[j]*((s-e[j])/np.maximum(l[j],1e-9))[:,None]); D.append(m)
P=np.vstack(P); pt=shapely.points(P); de=np.repeat(np.arange(len(G)),D); ini=np.r_[0,np.cumsum(D)]; hw=np.array([g[1]/2 for g in G])[de]; malo=np.zeros(len(P),np.uint8)
x,j=T.query(pt,predicate='dwithin',distance=6); d=shapely.distance(pt[x],T.geometries[j]); malo[x[d<np.maximum(S[j,4]-.3,0)]]=1
Z=np.floor(P/4096).astype(int)
for z in {tuple(a) for a in Z.tolist()}:
    t=caja(z); m=np.flatnonzero((Z==z).all(1))
    if t is not None: u=t.query(pt[m],predicate='dwithin',distance=1.0)[0]; malo[m[np.unique(u)]]=2
for n,(k,a,q,h) in enumerate(G):
    m=malo[ini[n]:ini[n+1]]; e=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; u=e[-1]/len(m); i=0
    while i<len(m):
        if m[i]: km[h+(' ya es calle' if m[i]==1 else ' sobre casa')]+=u/1000; i+=1; continue
        j=i
        while j<len(m) and not m[j]: j+=1
        s0,s1=i*u,j*u; i=j
        if s1-s0<4: continue
        en=lambda s:[np.interp(s,e,q[:,0]),np.interp(s,e,q[:,1])]; r=np.array([en(s0),*q[(e>s0+.05)&(e<s1-.05)],en(s1)]); r=shapely.get_coordinates(shapely.simplify(shapely.LineString(r),.25)); L.append((k,round(a*10),np.round(r*5).astype(int))); km[h]+=(s1-s0)/1000
L.sort(key=lambda t:(t[2][0][0]//10240,t[2][0][1]//10240)); o=bytearray()
def u(v):
    while v>127: o.append(v&127|128); v>>=7
    o.append(v)
zz=lambda v:v*2 if v>=0 else -v*2-1; X=Y=0
for k,a,r in L:
    u(k); u(a); u(len(r))
    for x_,y_ in r.tolist(): u(zz(x_-X)); u(zz(y_-Y)); X,Y=x_,y_
b=gzip.compress(b'INT1'+struct.pack('<I',len(L))+bytes(o),9,mtime=0); pathlib.Path(sys.argv[2]).write_bytes(b); print('líneas',len(L),'puntos',sum(len(r) for *_,r in L),'KB',round(len(b)/1e3)); print({k:round(v) for k,v in km.most_common()},dict(fuera),collections.Counter(k for k,*_ in L))
