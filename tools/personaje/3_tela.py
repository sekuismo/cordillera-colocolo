import numpy as np, json, os
ELLA=os.environ.get('QUIEN')=='josefina'
from scipy.spatial import cKDTree
z=np.load('b.npz'); P=z['P'];W=z['W'];F=z['F'];G=z['G'];H=z['H'];nom=list(z['nom'])
I=nom.index; h=lambda n:H[I(n)]
def normales(V,F):
    n=np.zeros_like(V); a=np.cross(V[F[:,2]]-V[F[:,0]],V[F[:,3]]-V[F[:,1]])
    for k in range(4): np.add.at(n,F[:,k],a)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
def compacta(F,*A):
    u,i=np.unique(F,return_inverse=True); return (i.reshape(F.shape),)+tuple(a[u] for a in A)
def catmull(F,V,W,suave=True):
    e=np.sort(np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2),1); ue,ie,ce=np.unique(e,axis=0,return_inverse=True,return_counts=True); ie=ie.reshape(-1,4); n=len(V); ne=len(ue)
    out=[]
    for A,es in ((V,True),(W,False)):
        fc=A[F].mean(1); mid=A[ue].mean(1); ep=mid.copy()
        if es:
            sf=np.zeros_like(mid); np.add.at(sf,ie.ravel(),np.repeat(fc,4,0)); ii=ce==2; ep[ii]=(A[ue[ii]].sum(1)+sf[ii])/4
            Q=np.zeros_like(A);cf=np.zeros(n);np.add.at(Q,F.ravel(),np.repeat(fc,4,0));np.add.at(cf,F.ravel(),1);Q/=np.maximum(cf,1)[:,None]
            Rr=np.zeros_like(A);cr=np.zeros(n)
            for k in (0,1): np.add.at(Rr,ue[:,k],mid);np.add.at(cr,ue[:,k],1)
            Rr/=np.maximum(cr,1)[:,None]; m=np.maximum(cr,3)[:,None]; vp=(Q+2*Rr+(m-3)*A)/m
            b=ce==1; bb=np.zeros(n,bool); bb[ue[b].ravel()]=True; S=np.zeros_like(A); 
            for k in (0,1): np.add.at(S,ue[b][:,k],A[ue[b][:,1-k]])
            vp[bb]=.75*A[bb]+.125*S[bb]
        else: vp=A
        out.append(np.concatenate([vp,ep,fc]))
    fi=n+ne+np.arange(len(F)); q=[]
    for k in range(4): q.append(np.stack([F[:,k],n+ie[:,k],fi,n+ie[:,k-1]],1))
    return np.concatenate(q),out[0],out[1]
def bordes(F):
    e=np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2); s=np.sort(e,1); u,i,c=np.unique(s,axis=0,return_inverse=True,return_counts=True); return e[c[i.ravel()]==1]
def aristas(F):
    e=np.sort(np.stack([F,np.roll(F,-1,1)],2).reshape(-1,2),1); return np.unique(e,axis=0)
def corta(F,V,W,m):
    F=F[m[F].all(1)]; return compacta(F,V,W)
brazo=W[:,[I(x+l) for l in 'LR' for x in ('brazo','ante','mano','dedosA','dedosB','pulgar')]].sum(1)
T=F[G=='helper-tights']; cuerpo=np.unique(F[G=='body']); Bn=normales(P,F[G=='body'])
def lazos(F):
    b=bordes(F); sig={a:c for a,c in b}; out=[]
    while sig:
        a=next(iter(sig)); l=[]
        while a in sig: l.append(a); a=sig.pop(a)
        out.append(l)
    return out
def ruido(V,esc,s):
    r=np.random.default_rng(s); o=np.zeros(len(V))
    for _ in range(10): k=r.normal(size=3)*esc; o+=np.sin(V@k+r.uniform(0,6.28))
    return o/3.2
# --- zapatilla: el pie de las calzas, inflado, con la planta plana y su suela
SUELA=.026
pie=W[:,[I(x+l) for l in 'LR' for x in ('pie','punta')]].sum(1)
zf,zv,zw=corta(T,P,W,(P[:,1]<.105)&(brazo<.5)); zf,zv,zw=catmull(zf,zv,zw)
n=normales(zv,zf); zv=zv+n*.007; alza=SUELA-.012; zv[:,1]=np.maximum(zv[:,1]+alza,SUELA*.6)
json_z=(zf,zv,zw)
subePie=alza
Pc=P.copy(); Pc[:,1]+=0
# --- cuerpo que choca: piel + zapatilla
CP=np.concatenate([P[cuerpo],zv]); CN=np.concatenate([Bn[cuerpo],normales(zv,zf)]); arbol=cKDTree(CP)
def simula(V,F,L0f,it,g,th,fijo,roce=.35,sub=1,dobla=.07):
    e=aristas(F); d1=F[:,[0,2]]; d2=F[:,[1,3]]; E=np.concatenate([e,d1,d2]); k=np.concatenate([np.ones(len(e)),np.full(2*len(F),.25)])
    L0=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1)*L0f(V,E)
    # doblez: vértices opuestos de caras vecinas por arista de tira -> segundos vecinos sobre la malla
    val=np.zeros(len(V)); np.add.at(val,E[:,0],k); np.add.at(val,E[:,1],k)
    ne=[[] for _ in V]
    for a,b in e: ne[a].append(b); ne[b].append(a)
    mx=max(map(len,ne)); NB=np.array([l+[i]*(mx-len(l)) for i,l in enumerate(ne)]); cn=np.array([len(l) for l in ne])
    X=V.copy(); X0=X.copy(); 
    for t in range(it):
        v=(X-X0)*.965; X0=X.copy(); X=X+v; X[:,1]-=g; X[fijo]=V[fijo]
        for _ in range(12):
            d=X[E[:,1]]-X[E[:,0]]; l=np.linalg.norm(d,axis=1)+1e-12; c=(l-L0)/l*.5*k; c=np.where(l<L0,c*.55,c); c=d*c[:,None]
            D=np.zeros_like(X); np.add.at(D,E[:,0],c); np.add.at(D,E[:,1],-c); X+=D/np.maximum(val,1)[:,None]*1.7; X[fijo]=V[fijo]
        m=(X[NB].sum(1)-X*(mx-cn)[:,None])/cn[:,None]; X+=(m-X)*dobla; X[fijo]=V[fijo]
        q,i=arbol.query(X,k=3); pn=CN[i]; dd=((X[:,None]-CP[i])*pn).sum(2).mean(1); nn=pn.mean(1); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-9
        m=(dd<th)&(q[:,0]<.05); X[m]+=nn[m]*(th-dd[m])[:,None]; X0[m]+=(X[m]-X0[m])*roce
        X[:,1]=np.maximum(X[:,1],.03)
    return X
def alarga(F,V,W,l,filas,pos,pes): # cuelga del borde l una tela pareja: pos(k,j) y pes(posiciones)
    n=len(V); nv=[np.array([pos(V[i],j) for i in l]) for j in range(filas)]; ant=list(l); fs=[]
    for j in range(filas):
        o=n+j*len(l); act=[o+i for i in range(len(l))]
        for i in range(len(l)): k=(i+1)%len(l); fs.append([ant[k],ant[i],act[i],act[k]])
        ant=act
    nv=np.concatenate(nv); return np.concatenate([F,np.array(fs)]),np.concatenate([V,nv]),np.concatenate([W,pes(nv)])
rng=np.random.default_rng(4)
# --- pantalón
CINT=1.0; BASTA=.052
m=(P[:,1]<CINT+.012)&(P[:,1]>.655)&(brazo<.5); pf,pv,pw=corta(T,P,W,m)
n=normales(pv,pf); pv=pv+n*.007; b=np.unique(bordes(pf)); b=b[pv[b,1]>.85]; pv[b,1]=CINT
tk=np.unique(T); tk=tk[brazo[tk]<.5]; at=cKDTree(P[tk]); FIL=26; HEM=.088
def pesa(X): d,i=at.query(X,k=6); w=1/(d+.004); return (W[tk[i]]*w[...,None]).sum(1)/w.sum(1)[:,None]
for l in lazos(pf):
    if pv[l,1].mean()>.85: continue
    ls=np.sign(pv[l,0].mean()); c,r,t=h('musloL'),h('piernaL'),h('pieL'); cen=pv[l].mean(0); y0=pv[l,1]
    def pos(p,j):
        u=(j+1)/FIL; y=p[1]*(1-u)+HEM*u; f=np.interp(y,[t[1],r[1],cen[1]],[t[0],r[0],abs(cen[0])])*ls; g=np.interp(y,[t[1],r[1],cen[1]],[t[2]-.014,r[2]-.006,cen[2]])
        d=np.array([p[0]-cen[0],p[2]-cen[2]]); q=np.linalg.norm(d); pr=np.interp(y,[.05,.12,.30,.50,.60],[.066,.064,.066,.072,.079]); k=min(1,u*3.2); q2=q*(1-k)+pr*k; return [f+d[0]/q*q2,y,g+d[1]/q*q2]
    pf,pv,pw=alarga(pf,pv,pw,l,FIL,pos,pesa)
pf,pv,pw=catmull(pf,pv,pw); n=normales(pv,pf); pv+=n*(ruido(pv,28,1)*.0022*np.clip((.8-pv[:,1])/.2,0,1))[:,None]
p0=pv.copy(); fijo=pv[:,1]>.965
def lp(V,E):
    d=np.abs(V[E[:,0]]-V[E[:,1]]); vert=d[:,1]/(np.linalg.norm(d,axis=1)+1e-9); y=V[E].mean(1)[:,1]; return 1+vert**2*np.interp(y,[.08,.25,.45,.55,.8],[.0,.03,.05,.05,.01])
# cada pernera sigue solo a su pierna; en la entrepierna el peso pasa de una a otra de a poco, por la misma tela: si no, se rasga al dar el paso
for l,o,s_ in (('L','R',1),('R','L',-1)):
    k=((p0[:,1]<.70)&(p0[:,0]*s_>0)).astype(float)
    for b_ in ('muslo','pierna','pie','punta'): m_=pw[:,I(b_+o)]*k; pw[:,I(b_+o)]-=m_; pw[:,I(b_+l)]+=m_
ar=aristas(pf); gd=np.bincount(ar.ravel(),minlength=len(pw))[:,None]; lib=(p0[:,1]>.70)&(p0[:,1]<.90)
for _ in range(400):
    q_=np.zeros_like(pw); np.add.at(q_,ar[:,0],pw[ar[:,1]]); np.add.at(q_,ar[:,1],pw[ar[:,0]]); pw[lib]=(q_/gd)[lib]
px=simula(pv,pf,lp,130,.00018,.005,fijo); 
# pliegues: quiebre sobre la zapatilla, detrás de la rodilla y en la entrepierna; corren torcidos alrededor de la pierna
def pliega(X,F,W0,lados,cy,alto,paso,amp,frente,s):
    n=normales(X,F); l=np.sign(X[:,0]); a=np.arctan2(n[:,0]*l,n[:,2]); t=X[:,1]+.016*np.sin(a*2+l*.9+s)+.010*np.sin(a*3+s*2+l); e=np.exp(-((X[:,1]-cy)/alto)**2)
    o=np.sin(t/paso*6.283+s+l*.7); o=np.sign(o)*np.abs(o)**.8; return X+n*(o*amp*e*(.35+.65*np.clip(.5+.5*np.cos(a-frente),0,1)))[:,None]
px=pliega(px,pf,0,0,.135,.055,.042,.0050,.4,1.); px=pliega(px,pf,0,0,.47,.075,.050,.0040,2.9,2.3); px=pliega(px,pf,0,0,.77,.06,.045,.0032,.2,.4)
print('pantalón',len(pf))
# --- camisa
cod=[h('anteL'),h('anteR')]; man=[h('manoL'),h('manoR')]
def tman(V): # avance por el antebrazo, 0 codo 1 muñeca; negativo arriba
    t=np.full(len(V),-9.)
    for l,(a,b) in zip((1,-1),zip(cod,man)): d=b-a; q=((V-a)@d)/(d@d); s=np.sign(V[:,0])==l; t=np.where(s,q,t)
    return t
cuelloY=lambda V:1.432-(V[:,2]-.0)*.36
m=np.where(brazo>.5,tman(P)<.42,(P[:,1]>.985)&(P[:,1]<cuelloY(P)+.03)); cf,cv,cw=corta(T,P,W,m); br=cw[:,[I(x+l) for l in 'LR' for x in ('brazo','ante','mano')]].sum(1)<.5; cv[:,1]=np.where(br,np.minimum(cv[:,1],cuelloY(cv)),cv[:,1]); esb=cw[:,[I(x+l) for l in 'LR' for x in ('brazo','ante','mano')]].sum(1)
n=normales(cv,cf); hol=np.interp(cv[:,1],[.85,1.0,1.15,1.30,1.40],[.012,.020,.020,.012,.006]); hol=np.where(esb>.6,.013,hol+(np.interp(cv[:,1],[.95,1.03,1.16,1.26],[0,.012,.016,0]) if ELLA else 0)); cv=cv+n*hol[:,None]
l=[q for q in lazos(cf) if cv[q,1].mean()<1.1 and abs(cv[q,0].mean())<.05][0]; cen=cv[l].mean(0)
def pos(p,j):
    u=(j+1)/7; a=np.arctan2(p[0]-cen[0],p[2]-cen[2]); fin=.905-.012*np.cos(2*a); e=1+.10*u; return [cen[0]+(p[0]-cen[0])*e,p[1]*(1-u)+fin*u,cen[2]+(p[2]-cen[2])*(1+.16*u)-.008*u]
def pest(X): return pesa(X)
cf,cv,cw=alarga(cf,cv,cw,l,7,pos,pest)
cf,cv,cw=catmull(cf,cv,cw); esb=cw[:,[I(x+l) for l in 'LR' for x in ('brazo','ante','mano')]].sum(1); n=normales(cv,cf); cv+=n*(ruido(cv,30,2)*.002)[:,None]
def lc(V,E):
    d=V[E[:,0]]-V[E[:,1]]; vert=np.abs(d[:,1])/(np.linalg.norm(d,axis=1)+1e-9); a=esb[E].mean(1); return 1+vert**2*np.where(a>.6,.10,.03)
bb=np.unique(bordes(cf)); fijo=np.zeros(len(cv),bool); fijo[bb[(cv[bb,1]>1.3)]]=True
borde_m=bb[(esb[bb]>.6)]; fijo[borde_m]=True
c0=cv.copy(); c0t=tman(cv)
# la camisa va por fuera del pantalón: choca también con él
CP=np.concatenate([CP,px]); CN=np.concatenate([CN,normales(px,pf)]); arbol=cKDTree(CP)
cx=simula(cv,cf,lc,110,.0003,.005,fijo); 
tp=cKDTree(px); tn=normales(px,pf); bj=(cx[:,1]<1.0)&(esb<.4)
for _ in range(4):
    d_,i_=tp.query(cx,k=4); m_=tn[i_].mean(1); m_/=np.linalg.norm(m_,axis=1)[:,None]+1e-9; sd=((cx[:,None]-px[i_])*tn[i_]).sum(2).mean(1); q_=bj&(sd<.011); cx[q_]+=m_[q_]*(.011-sd[q_])[:,None]
d_,i_=tp.query(cx,k=4); a_=np.clip((1.02-cx[:,1])/.06,0,1)*(esb<.4); cw=cw*(1-a_[:,None])+pw[i_].mean(1)*a_[:,None]
print('camisa',len(cf))
np.savez('c.npz',pf=pf,px=px,pw=pw,cf=cf,cx=cx,cw=cw,zf=zf,zv=zv,zw=zw,c0=c0,c0t=c0t,p0=p0)
def tri(q,o): return (np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])+o).ravel().tolist()
V=np.concatenate([P,px,cx,zv]); tail=.870+.012*np.cos(np.clip(np.abs(c0[:,0])/.13,0,1)*3.14)*-1; piel=F[G=='body']; piel=piel[~((P[piel,1]<.09).all(1))]
