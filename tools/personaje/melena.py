# La melena de Josefina: cintas de pelo que nacen del cuero cabelludo, bajan pegadas a la cabeza, pasan detrás de la oreja o sobre ella y caen en los hombros y la mochila.
# Lo corre 4_arma.py con sus variables. a: número de cinta y cuánto a lo ancho; b: avance de la raíz (0) a la punta (1).
rm=np.random.default_rng(12); cab_=np.unique(F[G=='body'])
ropa=np.concatenate([p['V'] for p in partes if p['n'] in('chaleco','camisa','cuello','mochila','tirante')]); ropan=np.concatenate([normales(p['V'],p['F']) for p in partes if p['n'] in('chaleco','camisa','cuello','mochila','tirante')])
SP=np.concatenate([P[cab_],ropa]); SN=np.concatenate([pn[cab_],ropan]); ST=cKDTree(SP)
def fuera(X,o,pega=None): # deja cada punto al menos a o metros de la superficie; pega (0 a 1): cuánto se ciñe a ella si se aleja
    for _ in range(3):
        q,i=ST.query(X,k=4); w=1/(q+.002); w/=w.sum(1)[:,None]; n=(SN[i]*w[...,None]).sum(1); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; s=(((X[:,None]-SP[i])*SN[i]).sum(2)*w).sum(1); m=(s<o)&(q[:,0]<.07); X[m]+=n[m]*(o-s)[m][:,None]
        if pega is not None: m=(s>o)&(pega>0); X[m]-=n[m]*((s-o)*pega)[m][:,None]
    return X,n,s
hc=F[G=='body']; hc=hc[((sob[hc]>-.007)&(hd[hc]>.5)).all(1)&~oreja[hc].any(1)]; t3=np.concatenate([hc[:,[0,1,2]],hc[:,[0,2,3]]]); ar_=np.linalg.norm(np.cross(P[t3[:,1]]-P[t3[:,0]],P[t3[:,2]]-P[t3[:,0]]),axis=1)
NC,NS=520,15; RAYA=.014
k_=rm.choice(len(t3),NC,p=ar_/ar_.sum()); u=np.sqrt(rm.random(NC)); v=rm.random(NC); X=(1-u)[:,None]*P[t3[k_,0]]+(u*(1-v))[:,None]*P[t3[k_,1]]+(u*v)[:,None]*P[t3[k_,2]]
# una fila de cintas a cada lado de la partidura
nr=70; zr=np.linspace(-.02,.125,nr//2); top=[]
for s in (1,-1):
    for z0_ in zr+rm.normal(size=len(zr))*.002: c_=P[cab_]; m=np.hypot(c_[:,0]-RAYA-s*.003,c_[:,2]-z0_)-.6*(c_[:,1]-1.6); top.append([RAYA+s*.004,c_[np.argmin(m)][1],z0_])
X[:nr]=np.array(top)
so_=cKDTree(P[cab_]).query(X,k=3)[1]; X=X[(sob[cab_][so_].mean(1)>.0005)|(np.arange(NC)<nr)]; NC=len(X)
lado=np.where(X[:,0]>RAYA,1.,-1.); capa=.004+.016*rm.random(NC)**1.2; capa[:nr]=.012+.006*rm.random(nr); X,_,_=fuera(X,capa*.35)
largo_=(X[:,1]-1.285)*1.10+rm.normal(size=NC)*.018; paso_=largo_/(NS-1); adel=(X[:,2]>.055)&(rm.random(NC)<.75); C_=[X.copy()]; Nn=[]; D0=None
for j in range(1,NS):
    x,y_,z_=X.T; baja_=np.clip((1.64-y_)/.10,0,1)
    zq=np.where(adel,.052,-.02); d=np.stack([lado*(1.0-baja_)*.95,-np.ones(NC)*(.35+1.2*baja_),np.clip((zq-z_)*14,-1.3,.6)*(1-.75*np.clip((1.50-y_)/.08,0,1))],1)
    hb=np.clip((1.55-y_)/.05,0,1); d[:,0]+=np.where(adel,(lado*.088-x)*9,(lado*np.minimum(np.abs(x),.078)-x)*12)*hb; d/=np.linalg.norm(d,axis=1)[:,None]
    if D0 is not None: d=d*.45+D0*.55; d/=np.linalg.norm(d,axis=1)[:,None]
    Y=X+d*paso_[:,None]; Y,n,s=fuera(Y,capa*np.interp(j/(NS-1),[0,.15,1],[.5,1,.9]),np.clip((Y[:,1]-1.535)/.05,0,1)); e_=Y-X; e_/=np.linalg.norm(e_,axis=1)[:,None]+1e-9; Y=X+e_*paso_[:,None]; D0=e_; X=Y; C_.append(X.copy())
C_=np.array(C_).transpose(1,0,2)
mal=((np.abs(C_[...,0])<.066)&(C_[...,2]>.035)&(C_[...,1]<1.49)).any(1); C_=C_[~mal]; NC=len(C_); capa=capa[~mal]; print('cintas',NC) # ninguna cae por delante del cuello
for _ in range(3): C_[:,1:-1]=.5*C_[:,1:-1]+.25*(C_[:,2:]+C_[:,:-2])
sh=C_.shape; Q_,n,s=fuera(C_.reshape(-1,3).copy(),.004); C_=Q_.reshape(sh)
eje_=np.array([0,1.60,.035]); r_=C_-np.where(C_[...,1:2]>1.56,eje_,np.stack([C_[...,0]*0,C_[...,1],C_[...,0]*0+.02],-1)); r_/=np.linalg.norm(r_,axis=2)[...,None]+1e-9; nh_=n.reshape(sh)*.45+r_*.55
T_=np.gradient(C_,axis=1); T_/=np.linalg.norm(T_,axis=2)[...,None]+1e-9; nh_-=T_*(nh_*T_).sum(2)[...,None]; nh_/=np.linalg.norm(nh_,axis=2)[...,None]+1e-9; B_=np.cross(T_,nh_)
v_=np.linspace(0,1,NS); an_=(.0095+.004*rm.random(NC))[:,None]*np.interp(v_,[0,.12,.6,1],[.75,1,1,.55])[None]; tw=(rm.normal(size=NC)*.12)[:,None,None]; B_=B_+nh_*tw
Vh=np.stack([C_-B_*an_[...,None],C_+B_*an_[...,None]],2).reshape(-1,3); id_=np.arange(NC*NS*2).reshape(NC,NS,2); Fh=np.stack([id_[:,:-1,0],id_[:,:-1,1],id_[:,1:,1],id_[:,1:,0]],-1).reshape(-1,4)
az=np.arange(NC)%30; a_=(np.repeat(az,NS*2)*.01+np.tile([.0005,.0095],NC*NS)); b_=np.tile(np.repeat(v_,2),NC)
yh=Vh[:,1]; k1=np.clip((1.52-yh)/.10,0,1); k2=np.clip((1.45-yh)/.09,0,1); Wh=uno(len(Vh)); Wh[:,I('cabeza')]=1-k1*.55-k2*.45; Wh[:,I('cuello')]=k1*.55-k2*.35; Wh[:,I('pecho')]=k2*.80
Nmel=np.repeat(nh_.reshape(-1,3),2,0); pon('melena',10,Fh,Vh,Wh,a=a_,b=b_)
