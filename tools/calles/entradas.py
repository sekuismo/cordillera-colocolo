# data/entradas.bin: entradas de auto de las calles interiores (ancho desde 4 m). Desde la raíz del juego:
#   python -B tools/calles/entradas.py <carpeta con *.cierros.f64> <barreras.parquet> <salida.bin>
# La carpeta sale de: node tools/huella/dorada.mjs . h.json --datos <carpeta> (SIN entradas.bin). Si cambian los cierros, hay que rehacerlo.
# barreras.parquet: nodos barrier=* de OSM (id, lat, lon, b). Formato gzip: 'ENT1', nº de zonas (u32); por zona i, j, pasadas, bocas (u16)
# y después, por zona y por columnas: x, z (u16, 1/8 m desde la esquina menos 64 m, cada uno como diferencia con el anterior), rumbo (u8),
# semiancho (u8, dm) y, solo en las pasadas, marcas (u8): 1 portón, 2 cerrado.
import gzip,struct,sys,math,zlib,pathlib,collections,numpy as np,shapely,duckdb
D=pathlib.Path('data'); b=gzip.decompress((D/'interiores.bin').read_bytes()); o=8; X=Y=0; L=[]
def u():
    global o
    r=s=0
    while True:
        q=b[o]; o+=1; r|=(q&127)<<s; s+=7
        if q<128: return r
z=lambda v:(v>>1)^-(v&1)
for _ in range(struct.unpack_from('<I',b,4)[0]):
    k,w,n=u(),u()/10,u(); p=[]
    for _ in range(n): X+=z(u()); Y+=z(u()); p.append((X*.2,Y*.2))
    if k<3 and w>=4: L.append((min(w,8),np.array(p)))
G=np.array([shapely.LineString(p) for _,p in L])
def en_linea(g,s): # punto y dirección de la línea a s metros
    a=np.array(g.interpolate(max(0,s-.5)).coords[0]); c=np.array(g.interpolate(min(g.length,s+.5)).coords[0]); d=c-a
    return np.array(g.interpolate(s).coords[0]), d/max(np.hypot(*d),1e-9)
# 1. pasadas: donde un paño de cierro cruza la línea
C=np.concatenate([np.fromfile(f).reshape(-1,5) for f in sorted(pathlib.Path(sys.argv[1]).glob('*.cierros.f64'))])
c,s=np.cos(C[:,2]),np.sin(C[:,2]); h=C[:,3]/2
P=shapely.linestrings(np.stack([np.stack([C[:,0]-c*h,C[:,1]+s*h],1),np.stack([C[:,0]+c*h,C[:,1]-s*h],1)],1)); T=shapely.STRtree(P)
i,j=T.query(G,predicate='intersects'); X_=shapely.centroid(shapely.intersection(G[i],P[j])); at=shapely.line_locate_point(G[i],X_)
por=collections.defaultdict(list)
for n,m,a in zip(i,j,at): por[n].append((a,m))
g=duckdb.execute("select id,lon,lat from read_parquet(?) where b in ('gate','sliding_gate','swing_gate') order by id",[sys.argv[2]]).fetchall()
PG=np.array([((q[1]+70.8)*92700,(-33.05-q[2])*110922) for q in g]); TG=shapely.STRtree(shapely.points(PG))
pas=[]; usado=set(); K=collections.Counter(cruces=len(i),lineas_cruzadas=len(por))
for n,l in sorted(por.items()):
    hw=L[n][0]/2; ult=-9; mias=[]
    for a,m in sorted(l):
        if a-ult<=2.5: continue
        ult=a; p,d=en_linea(G[n],a); nf=np.array([math.sin(C[m,2]),math.cos(C[m,2])]) # normal del paño
        if abs(nf@d)>.77: d=nf if nf@d>0 else -nf # casi de frente: el corte sigue al cierro
        if a>G[n].length/2: d=-d # el rumbo va desde la punta más cercana hacia adentro
        mias.append([p[0],p[1],math.atan2(d[1],d[0]),hw,0,a])
    for k in TG.query(G[n],predicate='dwithin',distance=1.5): # portón de OSM sobre la línea: va en la pasada más cercana, a menos de 8 m
        if k in usado: continue
        a=G[n].project(shapely.Point(PG[k])); q=min(mias,key=lambda t:abs(t[5]-a))
        if abs(q[5]-a)<=8 and not q[4]: usado.add(k); q[4]=1|(2 if zlib.crc32(b'e%d'%g[k][0])%100<60 else 0)
    pas+=mias
# 2. bocas: la punta de la línea que cruza una vereda o franja de una calle
ver={}
def veredas(z):
    if z not in ver:
        f=D/'veredas'/f'{z}.bin'; A=[]
        if f.exists():
            b=gzip.decompress(f.read_bytes()); p=4
            for _ in range(struct.unpack_from('<I',b)[0]):
                n=struct.unpack_from('<H',b,p)[0]; p+=2; e=[]
                for _ in range(n): x,y,a,r,s,t,m=struct.unpack_from('<IIHBBBB',b,p); p+=14; a=a/65536*2*math.pi; e.append((x/100,y/100,math.cos(a),math.sin(a),(r+s+t)/10))
                A+=[(*a,*d) for a,d in zip(e,e[1:])]
        A=np.array(A).reshape(-1,10); ver[z]=(A,shapely.STRtree(shapely.linestrings(np.stack([A[:,:2],A[:,5:7]],1)))) if len(A) else None
    return ver[z]
def en(x,y): # como Veredas.en: (metros desde la calzada, total, normal)
    for i_ in range(int((x-12)//4096),int((x+12)//4096)+1):
        for j_ in range(int((y-12)//4096),int((y+12)//4096)+1):
            q=veredas(f'{i_}_{j_}')
            if not q: continue
            for k in q[1].query(shapely.Point(x,y),predicate='dwithin',distance=12):
                a=q[0][k][:5]; b_=q[0][k][5:]; ex,ey=b_[0]-a[0],b_[1]-a[1]; t=((x-a[0])*ex+(y-a[1])*ey)/(ex*ex+ey*ey or 1e-6)
                if t<-.02 or t>1.02: continue
                nx,ny=a[2]+(b_[2]-a[2])*t,a[3]+(b_[3]-a[3])*t; s=(x-a[0]-ex*t)*nx+(y-a[1]-ey*t)*ny; tot=a[4]+(b_[4]-a[4])*t
                if 0<=s<=tot: return s,tot,np.array([nx,ny])
    return None
boc=[]; celdas=collections.defaultdict(list)
for w,p in L:
    for e in (p,p[::-1]):
        d=e[1]-e[0]; d=d/max(np.hypot(*d),1e-9) # hacia adentro
        for r in (0,.8,1.6,2.6,3.8,5):
            q=e[0]+d*r; v=en(*q)
            if not v: continue
            sv,tot,n=v; co=d@n
            if co<.6 or tot<.5: break
            c_=q-d*(sv/co)
            if np.hypot(*(c_-e[0]))>4.5: break
            k=(int(c_[0]//4),int(c_[1]//4))
            if any(np.hypot(*(c_-o_))<3 for a in (-1,0,1) for b_ in (-1,0,1) for o_ in celdas.get((k[0]+a,k[1]+b_),[])): break
            celdas[k].append(c_); boc.append((c_[0],c_[1],math.atan2(d[1],d[0]),w/2)); break
# 3. archivo: una pasada cerca del borde de su zona va también en la vecina (sin el portón, que va una sola vez)
Z=collections.defaultdict(lambda:([],[]))
for x,y,a,hw,f,_ in pas:
    casa=(int(x//4096),int(y//4096))
    for z_ in {(int((x+dx)//4096),int((y+dy)//4096)) for dx in (-40,0,40) for dy in (-40,0,40)}: Z[z_][0].append((x,y,a,hw,f if z_==casa else 0))
for x,y,a,hw in boc: Z[int(x//4096),int(y//4096)][1].append((x,y,a,hw))
def col(l,i,j,marcas):
    l=sorted(l,key=lambda t:(int(t[1]//64),t[0]))
    if not l: return b''
    A=np.array(l,float); out=b''
    for k,base in ((0,i*4096),(1,j*4096)): q=np.clip(np.round((A[:,k]-base+64)*8),0,65535).astype(np.int64); out+=(np.diff(q,prepend=0)%65536).astype('<u2').tobytes()
    out+=(np.round(A[:,2]/(2*math.pi)*256).astype(int)%256).astype(np.uint8).tobytes()+np.round(A[:,3]*10).astype(np.uint8).tobytes()
    return out+(A[:,4].astype(np.uint8).tobytes() if marcas else b'')
out=b'ENT1'+struct.pack('<I',len(Z))+b''.join(struct.pack('<4H',*k,len(v[0]),len(v[1])) for k,v in sorted(Z.items()))
for k,(a,b_) in sorted(Z.items()): out+=col(a,*k,True)+col(b_,*k,False)
r=gzip.compress(out,9,mtime=0); pathlib.Path(sys.argv[3]).write_bytes(r)
print(dict(K),'pasadas',len(pas),'con portón',sum(1 for t in pas if t[4]),'cerrados',sum(1 for t in pas if t[4]&2),'bocas',len(boc),'zonas',len(Z),round(len(r)/1000,1),'KB')
