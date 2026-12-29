# señales detectadas → candidatas en el juego (datos/cand.json): sentido, calle, acceso del cruce, cobertura y proporción
import json,math,collections,pickle,numpy as np
from scipy.spatial import cKDTree
import lee,red
from red import vias,N,T,SEG,cerca,rumbo,dif
S,CELDAS=lee.senales()
F=np.load('datos/fotos.npy'); F=F[F[:,3]>=2019]; FT=cKDTree(F[:,:2])
TIPO={'regulatory--stop':0,'regulatory--yield':1,'warning--children':2,'warning--school-zone':2,'warning--pedestrians-crossing':3,'regulatory--no-parking--g5':4,
 'regulatory--no-left-turn':10,'regulatory--no-right-turn':11,'regulatory--no-straight-through':12,'regulatory--no-u-turn':13,'regulatory--turn-right--g2':14,'regulatory--turn-left':15,
 'regulatory--keep-right':16,'regulatory--keep-left':17,'regulatory--pass-on-either-side':18,'regulatory--no-stopping':19,'regulatory--no-parking--g9':20,'warning--road-bump':21,'warning--uneven-road':22,
 'warning--traffic-signals':23,'warning--curve-right':24,'warning--curve-left':25,'warning--road-narrows-right':26,'warning--road-narrows-left':27,'regulatory--no-overtaking':29}
def tipo(v):
    if v.startswith('regulatory--maximum-speed-limit-'):
        n=v.split('limit-')[1].split('--')[0]; return (9,int(n)) if n.isdigit() and int(n)<=120 else None
    b=v.rsplit('--',1)[0]; t=TIPO.get(v,TIPO.get(b)); return None if t is None else (t,0)
INFO=collections.Counter()
def fotos_hacia(x,z,tx,tz,d0,d1,lado,desde=2019):
    """fotos que van por (tx,tz) hacia (x,z), entre d0 y d1 metros antes"""
    n=0; h=rumbo(tx,tz)
    for i in FT.query_ball_point((x-tx*(d0+d1)/2,z-tz*(d0+d1)/2),(d1-d0)/2+lado):
        fx,fz,a,y,pano=F[i]; u=(x-fx)*tx+(z-fz)*tz
        if d0<=u<=d1 and abs((fx-x)*-tz+(fz-z)*tx)<=lado and y>=desde and (pano or abs(dif(a,h))<40): n+=1
    return n
# ---------- cruces y sus accesos ----------
enN=collections.defaultdict(list)
for v,w in enumerate(vias):
    if w['c']>0:
        for k,n in enumerate(w['n']): enN[n].append((v,k))
grado=lambda n: sum((k>0)+(k<len(vias[v]['n'])-1) for v,k in enN[n])
XN=[n for n in enN if len(enN[n])>0 and grado(n)>=3]; XT=cKDTree([N[n][:2] for n in XN])
padre=list(range(len(XN)))
def raiz(i):
    while padre[i]!=i: padre[i]=padre[padre[i]]; i=padre[i]
    return i
for a,b in XT.query_pairs(18): padre[raiz(a)]=raiz(b)
grupos=collections.defaultdict(list)
for i,n in enumerate(XN): grupos[raiz(i)].append(n)
SEM=cKDTree([(x,z) for _,x,z,h in T if h=='traffic_signals'])
A=[]; CRU=[]
for g in grupos.values():
    gs=set(g); cx=sum(N[n][0] for n in g)/len(g); cz=sum(N[n][1] for n in g)/len(g); brazos=[]
    for n in g:
        for v,k in enN[n]:
            w=vias[v]
            for p in (1,-1):
                j=k+p
                if not 0<=j<len(w['n']) or w['n'][j] in gs: continue
                i=j; l=math.dist(N[n][:2],N[w['n'][i]][:2])
                while l<15 and 0<=i+p<len(w['n']) and w['n'][i+p] not in gs: l+=math.dist(N[w['n'][i]][:2],N[w['n'][i+p]][:2]); i+=p
                dx,dz=N[w['n'][i]][0]-N[n][0],N[w['n'][i]][1]-N[n][1]; L=math.hypot(dx,dz)
                if L<1: continue
                brazos.append(dict(bx=dx/L,bz=dz/L,c=w['c'],nm=w['nm'],rot=w['rot'],entra=not w['ow'] or p==-1,x=N[n][0],z=N[n][1],link=w['link']))
    if len(brazos)<3: continue
    calles=[]
    for b in brazos:
        for k,c in enumerate(calles):
            if (b['nm'] and b['nm']==c[0]['nm']) or (not(b['nm'] and c[0]['nm']) and b['c']==c[0]['c'] and b['bx']*c[0]['bx']+b['bz']*c[0]['bz']<-0.9): c.append(b); b['calle']=k; break
        else: b['calle']=len(calles); calles.append([b])
    if len(calles)<2: continue
    sem=len(SEM.query_ball_point((cx,cz),30))>0; rot=any(b['rot'] for b in brazos); ic=len(CRU); CRU.append(dict(x=cx,z=cz,sem=sem,acc=[]))
    for b in brazos:
        if not b['entra'] or b['rot'] or b['c']>=3 and b['link']: continue
        otro=max((o for o in brazos if o['calle']!=b['calle']),key=lambda o:o['c'])['c']
        a=dict(cru=ic,calle=b['calle'],bx=b['bx'],bz=b['bz'],x=b['x'],z=b['z'],c=b['c'],o='r' if rot else otro,sem=sem,real=None,fotos=0)
        CRU[ic]['acc'].append(len(A)); A.append(a)
print('cruces',len(CRU),'accesos',len(A))
for a in A: a['fotos']=fotos_hacia(a['x'],a['z'],-a['bx'],-a['bz'],6,45,9)
AT=cKDTree([(a['x'],a['z']) for a in A])
# ---------- señales: sentido, limpieza, repetidas ----------
L=[]
for o in S:
    t=tipo(o[1])
    if not t: INFO['clase que no se usa']+=1; continue
    L.append(dict(t=t[0],e=t[1],x=o[2],z=o[3],y=int(o[4] or 0),h=None if o[5] is None else (o[5]+180)%360))
INFO['detectadas de tipos usados']=len(L)
L.sort(key=lambda s:-s['y']); LT=cKDTree([(s['x'],s['z']) for s in L]); dentro=[False]*len(L); U=[]
for i,s in enumerate(L):
    if dentro[i]: continue
    g=[s]; dentro[i]=True
    for j in LT.query_ball_point((s['x'],s['z']),15):
        q=L[j]
        if not dentro[j] and q['t']==s['t'] and q['e']==s['e'] and (s['h'] is None or q['h'] is None or abs(dif(s['h'],q['h']))<65): dentro[j]=True; g.append(q)
    r=[q for q in g if q['y']>=s['y']-1]
    U.append(dict(s,x=float(np.median([q['x'] for q in r])),z=float(np.median([q['z'] for q in r])),n=len(g)))
INFO['tras unir repetidas']=len(U)
def calle(s):
    """calle y sentido de la señal: (tx,tz,px,pz,lado,via)"""
    mejor=None
    for d,i,u,px,pz,tx,tz in cerca(s['x'],s['z'],18):
        v,k=SEG[i]; w=vias[v]
        if w['c']<0: continue
        for g in ((1,) if w['ow'] else (1,-1)):
            dx,dz=tx*g,tz*g; lat=(s['x']-px)*-dz+(s['z']-pz)*dx
            da=0 if s['h'] is None else abs(dif(s['h'],rumbo(dx,dz)))
            if da>65: continue
            costo=d+da/12+(0 if lat>0 else 3)+(6 if w['c']==0 else 0)
            if not mejor or costo<mejor[0]: mejor=(costo,dx,dz,px,pz,1 if lat>0 else -1,w)
    return mejor
M=[]
for s in U:
    c=calle(s)
    if not c: INFO['sin calle a 18 m o contra el sentido']+=1; continue
    _,tx,tz,px,pz,lado,w=c
    if s['y']<2019 and fotos_hacia(px,pz,tx,tz,3,40,9,2022): INFO['vieja y no vuelta a ver']+=1; continue
    s.update(tx=tx,tz=tz,px=px,pz=pz,lado=lado,c=w['c'],link=w['link'])
    if s['t']<2:
        # acceso: el cruce que viene adelante, en el mismo sentido
        best=None
        for k in AT.query_ball_point((px+tx*20,pz+tz*20),30):
            a=A[k]; u=(a['x']-px)*tx+(a['z']-pz)*tz
            if -6<=u<=48 and -(a['bx']*tx+a['bz']*tz)>0.75 and abs((a['x']-px)*-tz+(a['z']-pz)*tx)<14:
                q=abs(u-10)
                if not best or q<best[0]: best=(q,k)
        if best:
            a=A[best[1]]
            if s['t']==0 and a['sem']: INFO['PARE en cruce con semáforo']+=1; continue
            if a['real']: INFO['segunda del mismo acceso']+=1; continue
            a['real']=s; s['acc']=best[1]
        else: INFO['PARE o ceda lejos de un cruce']+=1
    M.append(s)
# las que la foto ve y no llegaron a map_features (det.py): solo en accesos que aún no tienen señal
import os
if os.path.exists('datos/det_todo.json'):
    for k,r in json.load(open('datos/det_todo.json')).items():
        a=A[int(k)]
        if r['t'] is None or a['real'] or a['sem']: continue
        s=dict(t=r['t'],e=0,x=a['x']+a['bx']*9,z=a['z']+a['bz']*9,px=a['x']+a['bx']*9,pz=a['z']+a['bz']*9,tx=-a['bx'],tz=-a['bz'],lado=1,acc=int(k)); a['real']=s; M.append(s); INFO['vistas en la foto, sin map_features']+=1
INFO['aceptadas']=len(M)
# acierto de la detección contra los PARE de OpenStreetMap
hay=tot=0
for _,x,z,h in T:
    if h!='stop': continue
    k=[i for i in AT.query_ball_point((x,z),22) if A[i]['fotos']>=3]
    if not k: continue
    i=min(k,key=lambda i:math.hypot(A[i]['x']+A[i]['bx']*8-x,A[i]['z']+A[i]['bz']*8-z))
    if (int(A[i]['x']//1000),int(A[i]['z']//1000)) in CELDAS: tot+=1; hay+=bool(A[i]['real'])
INFO['PARE de OSM en accesos con foto']=tot; INFO['de ellos detectados']=hay
# ---------- proporción medida y cruces sin foto ----------
MIN=3
for a in A: a['cel']=(int(a['x']//1000),int(a['z']//1000)) in CELDAS
tasa=collections.defaultdict(lambda:[0,0,0]); curva=collections.defaultdict(lambda:[0,0])
for a in A:
    if a['sem'] or not a['cel']: continue
    b=min(a['fotos'],12) if a['fotos']<12 else 12 if a['fotos']<30 else 30; curva[b][0]+=1; curva[b][1]+=bool(a['real'])
    if a['fotos']>=MIN:
        r=tasa[(a['c'],a['o'])]; r[0]+=1
        if a['real']: r[1+a['real']['t']]+=1
print('detección según fotos en el acceso (fotos: accesos, % con PARE o ceda)',{k:(v[0],round(100*v[1]/v[0],1)) for k,v in sorted(curva.items())})
gen=np.sum(list(tasa.values()),axis=0)
def p(k):
    r=tasa.get(k,(0,0,0)); n=r[0]
    if n<60: r=np.sum([v for q,v in tasa.items() if q[0]==k[0]] or [gen],axis=0); n=r[0]
    return (r[1]/n,r[2]/n) if n else (0,0)
def azar(x,z,k=0):
    h=(int(round(x*2))*374761393 ^ int(round(z*2))*668265263 ^ (k+1)*2246822519)&0xffffffff; h=((h^(h>>13))*1274126177)&0xffffffff; return (h^(h>>16))/4294967296
P=[]; sinfoto=collections.defaultdict(lambda:[0,0,0])
for ic,c in enumerate(CRU):
    if c['sem']: continue
    con=[A[i] for i in c['acc']]
    libres=[a for a in con if a['fotos']<MIN and not a['real']]
    if not libres: continue
    manda={a['calle'] for a in con if a['real']}
    calles=sorted({a['calle'] for a in con}); pr={k:p(next((a['c'],a['o']) for a in con if a['calle']==k)) for k in calles}
    tot=sum(sum(v) for v in pr.values()); f=max(1,tot); u=azar(c['x'],c['z']); elegida=None; ac=0
    for k in calles:
        ac+=sum(pr[k])/f
        if u<ac: elegida=k; break
    for a in libres:
        key=(a['c'],a['o']); sinfoto[key][0]+=1
        if manda: ok=a['calle'] in manda and azar(a['x']+a['bx'],a['z']+a['bz'],2)<sum(pr[a['calle']])
        else: ok=a['calle']==elegida
        if ok:
            ps,py=pr[a['calle']]; t=0 if azar(c['x'],c['z'],3)*(ps+py)<ps else 1
            sinfoto[key][1+t]+=1; a['prop']=t; P.append(a)
CL={0:'servicio',1:'local',2:'colectora',3:'avenida',4:'autopista','r':'rotonda'}
tabla=[[CL[k[0]],CL[k[1]],v[0],round(100*v[1]/v[0],1),round(100*v[2]/v[0],1),sinfoto[k][0],round(100*sinfoto[k][1]/max(1,sinfoto[k][0]),1),round(100*sinfoto[k][2]/max(1,sinfoto[k][0]),1)] for k,v in sorted(tasa.items(),key=lambda q:-q[1][0])]
print('tipo de cruce: calle, cruza | accesos con foto, %PARE, %ceda | sin foto, %PARE, %ceda')
for f in tabla[:12]: print('  ',f)
INFO['accesos sin semáforo']=sum(not a['sem'] for a in A); INFO['con foto']=sum(not a['sem'] and a['fotos']>=MIN for a in A)
# ---------- salida: [t, e, x, z, tx, tz, lado, real, c, cruce (ancho de la otra calle se mide en el juego)] ----------
out=[]
def acceso(a,t,real,s=None):
    out.append(dict(t=t,e=0,x=round(a['x'],2),z=round(a['z'],2),tx=round(-a['bx'],4),tz=round(-a['bz'],4),acc=1,real=real,
      d=0 if not s else round(max(0,(a['x']-s['x'])*-a['bx']+(a['z']-s['z'])*-a['bz']),1),sx=s and s['x'],sz=s and s['z']))
for s in M:
    if 'acc' in s: acceso(A[s['acc']],s['t'],1,s)
    else: out.append(dict(t=s['t'],e=s['e'],x=round(s['px'],2),z=round(s['pz'],2),tx=round(s['tx'],4),tz=round(s['tz'],4),lado=s['lado'],sx=s['x'],sz=s['z'],acc=0,real=1))
for a in P: acceso(a,a['prop'],0)
json.dump(out,open('datos/cand.json','w'))
info=dict(INFO); info['puestas por proporción (candidatas)']=len(P); info['celdas con señales bajadas']=len(CELDAS)
json.dump(dict(info=info,tabla=tabla,curva={k:v for k,v in sorted(curva.items())}),open('datos/arma.json','w'),ensure_ascii=False,indent=1)
for k,v in info.items(): print(k,v)
print('por tipo',sorted(collections.Counter(o['t'] for o in out if o['real']).items()))
