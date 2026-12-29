# señales que la foto ve y que no llegaron a map_features: detecciones por imagen en los accesos con foto y sin señal
#   det.py muestra N | det.py todo
import sys,json,math,base64,random,time,collections,concurrent.futures as cf,numpy as np
sys.path.insert(0,'../fotos_masivas'); import comun,cob_tesela
exec(open('arma.py').read().split('# ---------- proporción')[0])
I=np.load('datos/ids.npy'); FA=np.load('datos/fotos.npy'); I=I[FA[:,3]>=2019]; assert len(I)==len(F)
def elige(a,k=4):
    tx,tz=-a['bx'],-a['bz']; h=rumbo(tx,tz); c=[]
    for i in FT.query_ball_point((a['x']-tx*22,a['z']-tz*22),24):
        fx,fz,g,y,pano=F[i]; u=(a['x']-fx)*tx+(a['z']-fz)*tz
        if 10<=u<=40 and abs((fx-a['x'])*-tz+(fz-a['z'])*tx)<=9 and not pano and abs(dif(g,h))<30: c.append((-int(y),abs(u-20),int(I[i])))
    c.sort(); out=[]; anos=collections.Counter()
    for y,d,i in c:
        if anos[y]<2 and len(out)<k: out.append(i); anos[y]+=1
    return out
def pide(ids):
    d=comun.api('images',image_ids=','.join(map(str,ids)),fields='id,detections.value,detections.geometry')
    out={}
    for im in d.get('data',[]):
        r=[]
        for q in im.get('detections',{}).get('data',[]):
            t={'regulatory--stop--g1':0,'regulatory--yield--g1':1}.get(q['value'])
            if t is None: continue
            b=cob_tesela.caja(base64.b64decode(q['geometry']))
            if (b[0]+b[2])/2>0.5 and b[3]-b[1]>0.022: r.append(t)   # a la derecha y cerca
        out[int(im['id'])]=r
    return out
libres=[k for k,a in enumerate(A) if not a['sem'] and not a['real'] and a['fotos']>=3]
if sys.argv[1]=='muestra':
    random.seed(1); libres=random.sample(libres,int(sys.argv[2]))
P={k:elige(A[k]) for k in libres}; P={k:v for k,v in P.items() if v}
ids=sorted({i for v in P.values() for i in v}); print('accesos',len(P),'fotos',len(ids),flush=True)
D={}; mal=0; t0=time.time()
lotes=[ids[i:i+40] for i in range(0,len(ids),40)]
with cf.ThreadPoolExecutor(8) as ex:
    for n,fu in enumerate(cf.as_completed([ex.submit(pide,l) for l in lotes])):
        try: D.update(fu.result())
        except Exception as e:
            mal+=1
            if mal<4: print('mal',e,flush=True)
        if n%200==0: print(n,'de',len(lotes),'mal',mal,'min %.1f'%((time.time()-t0)/60),flush=True)
res={}
for k,v in P.items():
    C=collections.Counter(t for i in v for t in set(D.get(i,[])))
    n=sum(i in D for i in v)
    if n: res[k]=dict(n=n,t=(C.most_common(1)[0][0] if C else None),veces=sum(C.values()),x=A[k]['x'],z=A[k]['z'],bx=A[k]['bx'],bz=A[k]['bz'])
json.dump(res,open('datos/det_%s.json'%sys.argv[1],'w'))
print('accesos leídos',len(res),'con señal',collections.Counter(r['t'] for r in res.values()),'veces',collections.Counter(r['veces'] for r in res.values() if r['t'] is not None))
por=collections.defaultdict(lambda:[0,0,0])
for k,r in res.items():
    q=por[(A[int(k)]['c'],A[int(k)]['o'])]; q[0]+=1
    if r['t'] is not None: q[1+r['t']]+=1
print({k:v for k,v in sorted(por.items(),key=lambda q:-q[1][0])[:10]})
