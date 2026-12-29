# Suma a data/entradas.bin las pasadas que no traía: senderos con un cierro atravesado (paso de 1,4 m), y los cierros que quedaban sobre
# una barrera de brazo o un portón nuevo. Conserva todo lo que ya trae. Desde la raíz del juego, después de entradas.py y barreras.py:
#   python -B tools/calles/pasos.py <casas y cierros> <entradas.bin de entrada> <barreras.bin> <portones_int.bin> <entradas.bin de salida> [cruces.json]
# <casas y cierros>: carpeta de dorada.mjs --datos, con el entradas.bin de entrada puesto. No correr dos veces sobre su propia salida.
import gzip,struct,sys,math,json,pathlib,collections,numpy as np,shapely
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
    L.append((k,w,np.array(p)))
G=np.array([shapely.LineString(p) for *_,p in L]); SEN=np.array([k==4 or (k==2 and w<=2.2) for k,w,_ in L])
C=np.concatenate([np.fromfile(f).reshape(-1,5) for f in sorted(pathlib.Path(sys.argv[1]).glob('*.cierros.f64'))])
C=C[np.abs(C[:,2])<16*math.pi] # los paños de portones ya dejan pasar
c,s=np.cos(C[:,2]),np.sin(C[:,2]); h=C[:,3]/2
P=shapely.linestrings(np.stack([np.stack([C[:,0]-c*h,C[:,1]+s*h],1),np.stack([C[:,0]+c*h,C[:,1]-s*h],1)],1)); T=shapely.STRtree(P)
# puntos de barreras y portones nuevos: ahí tampoco va un cierro atravesado
e=gzip.decompress(pathlib.Path(sys.argv[3]).read_bytes()); Q=[(x/16,y/16,hw/20) for x,y,a,hw,m,k in struct.iter_unpack('<IIHBBb',e[8:])]
e=gzip.decompress(pathlib.Path(sys.argv[4]).read_bytes()); n=struct.unpack_from('<I',e,4)[0]; p=8+n*6
for k in range(n):
    i_,j_,m=struct.unpack_from('<3H',e,8+k*6)
    for _ in range(m): x,y,a,hw=struct.unpack_from('<3HB',e,p); Q.append((i_*4096+x/16,j_*4096+y/16,hw/20)); p+=10
QP=shapely.STRtree(shapely.points([q[:2] for q in Q]))
i,j=T.query(G,predicate='intersects'); X_=shapely.centroid(shapely.intersection(G[i],P[j])); at=shapely.line_locate_point(G[i],X_)
por=collections.defaultdict(list); K=collections.Counter(); cr=[]; nuevas=[]
for n,m,a,pt in zip(i,j,at,X_):
    pt=np.array([pt.x,pt.y])
    if SEN[n]: por[n].append((a,m,0.7)); cr.append([round(float(pt[0]),1),round(float(pt[1]),1)])
    else:
        for k in QP.query(shapely.points(pt),predicate='dwithin',distance=3): por[n].append((a,m,min(Q[k][2],L[n][1]/2+.2))); K['cruces en barreras o portones']+=1; break
K['senderos con cierro atravesado']=sum(1 for n in por if SEN[n]); K['senderos']=int(SEN.sum())
for n,l in sorted(por.items()):
    ult=-9
    for a,m,hw in sorted(l):
        if a-ult<=1.2: continue
        ult=a; g=G[n]; q0=np.array(g.interpolate(max(0,a-.5)).coords[0]); q1=np.array(g.interpolate(min(g.length,a+.5)).coords[0]); d=(q1-q0)/max(np.hypot(*(q1-q0)),1e-9)
        nf=np.array([math.sin(C[m,2]),math.cos(C[m,2])])
        if abs(nf@d)>.77: d=nf if nf@d>0 else -nf
        if a>g.length/2: d=-d
        pt=g.interpolate(a); nuevas.append((pt.x,pt.y,math.atan2(d[1],d[0]),hw,0))
# unir con lo que había
b=gzip.decompress(pathlib.Path(sys.argv[2]).read_bytes()); n=struct.unpack_from('<I',b,4)[0]; p=8+n*8; Z={}
for k in range(n):
    i_,j_,np_,nb=struct.unpack_from('<4H',b,8+k*8); t=[]
    for cuantos,marcas in((np_,True),(nb,False)):
        W=7 if marcas else 6; t.append((cuantos,b[p:p+cuantos*W])); p+=cuantos*W
    Z[i_,j_]=t
def lee(t,i_,j_,marcas):
    cuantos,r=t
    if not cuantos: return []
    a=np.frombuffer(r,'<u2',cuantos*2).reshape(2,cuantos); xz=np.cumsum(a,axis=1,dtype=np.int64)%65536
    B_=np.frombuffer(r,np.uint8,cuantos*(3 if marcas else 2),cuantos*4).reshape(-1,cuantos)
    return [(int(xz[0,e]),int(xz[1,e]),*[int(v) for v in B_[:,e]]) for e in range(cuantos)]
def col(l,marcas): # las filas ya en las unidades del archivo
    l=sorted(l,key=lambda t:((t[1]-512)//512,t[0]))
    if not l: return b''
    A=np.array(l,np.int64); out=b''
    for k in(0,1): out+=(np.diff(A[:,k],prepend=0)%65536).astype('<u2').tobytes()
    for k in range(2,5 if marcas else 4): out+=A[:,k].astype(np.uint8).tobytes()
    return out
T_={k:(lee(t[0],*k,True),lee(t[1],*k,False)) for k,t in Z.items()}; antes=(sum(len(a) for a,_ in T_.values()),sum(len(b_) for _,b_ in T_.values()))
for x,y,a,hw,f in nuevas:
    for z_ in {(int((x+dx)//4096),int((y+dy)//4096)) for dx in (-40,0,40) for dy in (-40,0,40)}:
        if z_ not in T_: T_[z_]=([],[])
        T_[z_][0].append((int(np.clip(round((x-z_[0]*4096+64)*8),0,65535)),int(np.clip(round((y-z_[1]*4096+64)*8),0,65535)),round(a/(2*math.pi)*256)%256,round(hw*10),f))
out=b'ENT1'+struct.pack('<I',len(T_))+b''.join(struct.pack('<4H',*k,len(v[0]),len(v[1])) for k,v in sorted(T_.items()))
for k,(a,b_) in sorted(T_.items()): out+=col(a,True)+col(b_,False)
r=gzip.compress(out,9,mtime=0); pathlib.Path(sys.argv[5]).write_bytes(r)
if len(sys.argv)>6: json.dump(cr,open(sys.argv[6],'w'))
print(dict(K),'pasadas nuevas',len(nuevas),'antes (pasadas, bocas)',antes,round(len(r)/1000,1),'KB')
