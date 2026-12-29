# cobertura: posición, rumbo y año de cada foto de Mapillary (teselas vectoriales z14) en las celdas de baja.py
import sys,math,gzip,struct,urllib.request,urllib.parse,urllib.error,numpy as np,concurrent.futures as cf,collections,time
sys.path.insert(0,'../fotos_masivas'); import comun
def varint(b,i):
    s=r=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i
def campos(b):
    i=0
    while i<len(b):
        k,i=varint(b,i); w=k&7; f=k>>3
        if w==0: v,i=varint(b,i)
        elif w==2: n,i=varint(b,i); v=b[i:i+n]; i+=n
        elif w==1: v=b[i:i+8]; i+=8
        else: v=b[i:i+4]; i+=4
        yield f,w,v
def valor(b):
    for f,w,v in campos(b):
        if f==1: return v.decode()
        if f==2: return struct.unpack('<f',v)[0]
        if f==3: return struct.unpack('<d',v)[0]
        if f==6: return (v>>1)^-(v&1)
        return v
def capa(tesela,nombre):
    for f,w,L in campos(tesela):
        if f!=3: continue
        K=[];V=[];F=[];nom='';ext=4096
        for g,_,v in campos(L):
            if g==1: nom=v.decode()
            elif g==2: F.append(v)
            elif g==3: K.append(v.decode())
            elif g==4: V.append(valor(v))
            elif g==5: ext=v
        if nom!=nombre: continue
        for ft in F:
            tags=geo=None
            for g,_,v in campos(ft):
                if g in (2,4):
                    l=[];i=0
                    while i<len(v): x,i=varint(v,i); l.append(x)
                    if g==2: tags=l
                    else: geo=l
            zz=lambda n:(n>>1)^-(n&1)
            yield {K[a]:V[b] for a,b in zip(tags[::2],tags[1::2])}, zz(geo[1])/ext, zz(geo[2])/ext
def baja(t):
    tx,ty=t
    u='https://tiles.mapillary.com/maps/vtp/mly1_public/2/14/%d/%d?access_token=%s'%(tx,ty,urllib.parse.quote(comun.TOKEN,safe=''))
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'research-client/1.0'}),timeout=60) as r: b=r.read()
            break
        except urllib.error.HTTPError as e:
            if e.code==404: return []
            if k==3: raise RuntimeError('HTTP %d'%e.code) from None
            time.sleep(3*2**k)
        except Exception as e:
            if k==3: raise RuntimeError(type(e).__name__) from None
            time.sleep(2**k)
    if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
    out=[]
    for p,fx,fy in capa(b,'image'):
        lon=(tx+fx)/16384*360-180; lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*(ty+fy)/16384))))
        out.append(((lon+70.8)*92700,(-33.05-lat)*110922,p.get('compass_angle',0),time.gmtime(p['captured_at']/1000).tm_year,int(bool(p.get('is_pano'))),p['id']))
    return out
B=np.load('../ancho/red.npz')['B'][:,:4]; L=np.hypot(B[:,2]-B[:,0],B[:,3]-B[:,1]); K=collections.Counter()
for i,j,l in zip(((B[:,0]+B[:,2])/2//1000).astype(int),((B[:,1]+B[:,3])/2//1000).astype(int),L): K[(int(i),int(j))]+=l
def tes(x,z):
    lon=x/92700-70.8; lat=-33.05-z/110922
    return int((lon+180)/360*16384), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*16384)
T=set()
for (i,j),v in K.items():
    if v>2000:
        a=tes(i*1000,j*1000); b=tes(i*1000+1000,j*1000+1000)
        T|={(x,y) for x in range(a[0],b[0]+1) for y in range(a[1],b[1]+1)}
print('teselas',len(T),flush=True)
R=[];mal=0
with cf.ThreadPoolExecutor(6) as ex:
    for n,fu in enumerate(cf.as_completed([ex.submit(baja,t) for t in sorted(T)])):
        try: R+=fu.result()
        except Exception as e:
            mal+=1
            if mal<4: print('mal',e,flush=True)
        if n%100==0: print(n,len(R),flush=True)
np.save('datos/ids.npy',np.array([r[5] for r in R],dtype=np.int64)); A=np.array([r[:5] for r in R],dtype=np.float32); np.save('datos/fotos.npy',A); print('fin fotos',len(A),'mal',mal,collections.Counter(A[:,3].astype(int).tolist()).most_common())
