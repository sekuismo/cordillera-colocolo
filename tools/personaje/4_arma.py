import os
import numpy as np, json, trimesh
from scipy.spatial import cKDTree
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'3_tela.py')).read().split("# --- zapatilla")[0])
c=dict(np.load('c.npz')); pf,px,pw,cf,cx,cw,zf,zv,zw,c0,c0t=[c[k] for k in ('pf','px','pw','cf','cx','cw','zf','zv','zw','c0','c0t')]
nh=len(nom); partes=[] # nombre, mat, F, V, W, a, b
def pon(nm,mat,F,V,W,a=None,b=None):
    z0=np.zeros(len(V)); F,V,W,a,b=compacta(F,V,W,z0 if a is None else a,z0 if b is None else b); partes.append(dict(n=nm,mat=mat,F=F,V=V,W=W,a=a,b=b)); print(nm,len(V),len(F))
uno=lambda n,**k:np.tile(np.array([k.get(x,0) for x in nom],float),(n,1))
esb=cw[:,[I(x+l) for l in 'LR' for x in ('brazo','ante','mano')]].sum(1); cn=normales(cx,cf)
# piel: cabeza, cuello y brazos; lo tapado se bota
tapa=np.zeros(len(P),bool); y=P[:,1]; brz=brazo
t=np.full(len(P),-9.)
for l,s in (('L',1),('R',-1)): a,b_=h('ante'+l),h('mano'+l); d=b_-a; q=((P-a)@d)/(d@d); m=(np.sign(P[:,0])==s)&(brz>.5); t[m]=q[m]
tapa=np.where(brz>.5,t<.385,y<1.40-.25*P[:,2].clip(-1,1)); tapa&=~((brz<=.5)&(y>1.36)&(P[:,2]>.0)&(np.abs(P[:,0])<.07))
pi=F[G=='body']; pi=pi[~tapa[pi].any(1)]
# adentro de la boca y de los ojos no se ve: fuera las caras que miran hacia atrás metidas en la cabeza
pn=normales(P,F[G=='body'])
# largo del pelo
pc=np.array([0,1.60,.045]); hd=W[:,I('cabeza')]
phi=np.degrees(np.arctan2(np.abs(P[:,0]),P[:,2]-pc[2])); lin=np.interp(phi,[0,30,50,64,76,88,96,112,135,180],[1.652,1.651,1.644,1.630,1.606,1.572,1.590,1.590,1.556,1.532]) if not ELLA else np.interp(phi,[0,15,30,45,58,70,80,92,112,135,180],[1.660,1.659,1.655,1.645,1.628,1.600,1.578,1.585,1.585,1.550,1.525])
oreja=(np.abs(P[:,0])>.0752)&(P[:,1]<1.600)&(P[:,1]>1.53)&(phi>62)&(phi<130)
sob=P[:,1]-lin; alt=np.clip((P[:,1]-1.615)/.045,0,1); alt=alt*alt*(3-2*alt); largo=np.where((sob>-.004)&~oreja&(hd>.3),(.0035+alt*.026)*np.clip((sob+.004)/.012,.15,1),0)
if ELLA: largo=np.where((sob>-.004)&~oreja&(hd>.3),.0045,0) # solo tapa el cuero cabelludo: lo demás es la melena
pon('piel',0,pi,P,W,a=np.where(oreja,-1,sob),b=pn[:,2])
sc=F[G=='body']; sc=sc[(largo[sc]>0).any(1)]; sf,sv,sw=compacta(sc,P,np.concatenate([W,largo[:,None],sob[:,None]],1)); sf,sv,sw=catmull(sf,sv,sw); pon('pelo',9,sf,sv,sw[:,:nh],a=sw[:,nh],b=sw[:,nh+1])
ojo=F[(G=='helper-l-eye')|(G=='helper-r-eye')]; pon('ojos',1,ojo,P,W)
pon('pantalon',2,pf[(px[pf,1]<.965).all(1)],px,pw)
pon('camisa',3,cf[(cx[cf,1]>.95).any(1)|(esb[cf]>.5).all(1)] if ELLA else cf[(cf>=0).all(1)],cx,cw,a=np.where(esb>.5,(.42-c0t)*.25,np.clip((c0[:,1]-.962)*8,-.3,.32)))
# chaleco: la misma tela de la camisa, 5 mm por fuera, con escote en V, sisa y basta
torso=(esb<.62)&(c0[:,1]>.90); vf=cf[torso[cf].all(1)]
Vv=cx+cn*.0055; esc=np.where(cx[:,2]>.0,(np.abs(cx[:,0])-np.minimum((cx[:,1]-1.255)*.52,.064))*.88,9); nuca=np.where(cx[:,2]<=.0,np.maximum(1.432-(cx[:,2])*.36-.012-cx[:,1],np.abs(cx[:,0])-.074),9)
corte=np.minimum.reduce([(.40-esb)*.11,cx[:,1]-(.918 if ELLA else .938),esc,nuca])
pon('chaleco',4,vf[(corte[vf]>-.02).any(1)],Vv,cw,a=corte)
# cuello de la camisa
lz=[q for q in lazos(cf) if cx[q,1].mean()>1.38][0]; L=cx[lz]; cen=L.mean(0); an=np.arctan2(L[:,0],L[:,2]-cen[2]); o=np.argsort(an); an=an[o]; L=L[o]
TT=cKDTree(np.concatenate([Vv,P[np.unique(F[G=='body'])]])); TN=np.concatenate([cn,pn[np.unique(F[G=='body'])]])
th=np.linspace(.20,2*np.pi-.20,49); th=np.where(th>np.pi,th-2*np.pi,th); Vc=[]
aa=np.concatenate([an-2*np.pi,an,an+2*np.pi]); LL=np.concatenate([L]*3)
for k,t_ in enumerate(th):
    p=np.array([np.interp(t_,aa,LL[:,j]) for j in range(3)]); d=np.array([np.sin(t_),0,np.cos(t_)]); f=np.exp(-(np.abs(t_)/.75)**2); alt_=.030-.010*f
    pts=[p-d*.002+[0,-.006,0],p+d*(-.004)+[0,alt_*.55,0],p+d*(-.004)+[0,alt_,0],p+d*.003+[0,alt_+.003,0],p+d*.011+[0,alt_*.7,0],p+d*(.019+.006*f)+[0,-.004-.012*f,0],p+d*(.026+.012*f)+[np.sign(t_)*.012*f,-.016-.030*f,.004*f]]
    Vc.append(pts)
Vc=np.array(Vc); nk,nm_=Vc.shape[:2]; Vc=Vc.reshape(-1,3); q=np.arange(nk*nm_).reshape(nk,nm_); Fc=np.stack([q[:-1,:-1],q[:-1,1:],q[1:,1:],q[1:,:-1]],-1).reshape(-1,4)
for _ in range(6):
    dd,i=TT.query(Vc); s_=((Vc-TT.data[i])*TN[i]).sum(1); fu=np.tile(np.arange(nm_)>=4,nk); m=fu&(s_<.006); Vc[m]+=TN[i[m]]*(.006-s_[m])[:,None]
ct=cKDTree(cx); _,i=ct.query(Vc,k=4); Wc=cw[i].mean(1)
pon('cuello',3,Fc,Vc,Wc,a=np.full(len(Vc),9.),b=np.ones(len(Vc)))
# zapatillas y suela
pon('zapato',5,zf,zv,zw)
from scipy.spatial import ConvexHull
for l,s in (('L',1),('R',-1)):
    m=(np.sign(zv[:,0])==s)&(zv[:,1]<.045); Q=zv[m][:,[0,2]]; hu=Q[ConvexHull(Q).vertices]; hu=np.concatenate([hu,hu[:1]]); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(hu,axis=0),axis=1))]; u=np.linspace(0,d[-1],41)[:-1]; C=np.stack([np.interp(u,d,hu[:,0]),np.interp(u,d,hu[:,1])],1)
    for _ in range(3): C=.5*C+.25*np.roll(C,1,0)+.25*np.roll(C,-1,0)
    ce=C.mean(0); n2=np.stack([np.roll(C,-1,0)[:,1]-np.roll(C,1,0)[:,1],-(np.roll(C,-1,0)[:,0]-np.roll(C,1,0)[:,0])],1); n2/=np.linalg.norm(n2,axis=1)[:,None]; n2*=np.sign(((C-ce)*n2).sum(1))[:,None]
    R=[]; zt=lambda c_:.010*np.clip((c_[:,1]-(ce[1]+.075))/.05,0,1)**2 # la punta se levanta
    for of,yy in ((-.05,.0),(.001,.0),(.005,.005),(.005,.022),(.002,.030),(-.012,.031)):
        c_=C+n2*max(of,-.02) if of>-.03 else ce+(C-ce)*.02; R.append(np.stack([c_[:,0],yy+zt(c_),c_[:,1]],1))
    V_=np.concatenate(R); k=len(C); fq=np.concatenate([np.stack([j*k+np.arange(k),j*k+(np.arange(k)+1)%k,(j+1)*k+(np.arange(k)+1)%k,(j+1)*k+np.arange(k)],1) for j in range(len(R)-1)])
    cen3=V_.mean(0); nn=normales(V_,fq); 
    if ((V_-cen3)*nn).sum()<0: fq=fq[:,::-1]
    zz=(V_[:,2]-h('punta'+l)[2])/.04; w=uno(len(V_)); tt=np.clip(.5+zz*.5,0,1); w[:,I('pie'+l)]=1-tt; w[:,I('punta'+l)]=tt; pon('suela'+l,6,fq,V_,w)
# mochila
def caja(cen,tam,e1=.35,e2=.45,nu=28,nv=18):
    U=np.linspace(-np.pi,np.pi,nu,endpoint=False); Vv_=np.linspace(-np.pi/2,np.pi/2,nv+1); sg=lambda x,e:np.sign(x)*np.abs(x)**e; g=[]
    for v in Vv_:
        for u in U: g.append([tam[0]*sg(np.cos(v),e1)*sg(np.cos(u),e2),tam[1]*sg(np.sin(v),e1),tam[2]*sg(np.cos(v),e1)*sg(np.sin(u),e2)])
    g=np.array(g)+cen; q=[[j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i] for j in range(nv) for i in range(nu)]; q=np.array(q); n=normales(g,q); 
    if ((g-cen)*n).sum()<0: q=q[:,::-1]
    return q,g
esp=cx[(np.abs(cx[:,0])<.09)&(cx[:,1]>1.05)&(cx[:,1]<1.36)][:,2].min(); print('espalda z',esp)
q,g=caja(np.array([0,1.185,esp-.075]),np.array([.140,.205,.075])); k=(g[:,1]-1.0)/.4; g[:,0]*=1-.13*np.clip(k-.35,0,1); g[:,2]+=np.where(g[:,2]>esp-.07,.018*np.cos((g[:,1]-1.185)*7)*0,-.022*np.exp(-((g[:,1]-1.11)/.10)**2)); g+=normales(g,q)*(ruido(g,22,9)*.003)[:,None] if 'ruido' in globals() else 0
wm=uno(len(g),pecho=.75,col2=.25); pon('mochila',7,q,g,wm,a=g[:,1]-1.185)
q,g=caja(np.array([0,1.105,esp-.158]),np.array([.112,.095,.030]),.3,.35,24,12); pon('bolsillo',7,q,g,uno(len(g),pecho=.75,col2=.25),a=np.full(len(g),5.))
VT_=cKDTree(Vv); 
for s in (1,-1):
    ct_=np.array([[.075,1.375,esp-.012],[.082,1.408,-.045],[.088,1.405,.0],[.092,1.37,.05],[.098,1.29,.10],[.110,1.20,.10],[.130,1.12,.06],[.142,1.07,.0],[.135,1.03,-.06],[.115,1.01,esp-.012]])*[s,1,1]
    u=np.linspace(0,len(ct_)-1,46); from scipy.interpolate import CubicSpline; K=CubicSpline(np.arange(len(ct_)),ct_)(u)
    for _ in range(5):
        dd,i=VT_.query(K); K=Vv[i]+cn[i]*.006 if False else K+cn[i]*(.005-((K-Vv[i])*cn[i]).sum(1))[:,None]*.8; K[1:-1]=.5*K[1:-1]+.25*(K[2:]+K[:-2])
    _,i=VT_.query(K); N_=cn[i]; N_=(N_+np.roll(N_,1,0)+np.roll(N_,-1,0)); N_/=np.linalg.norm(N_,axis=1)[:,None]; Tg=np.gradient(K,axis=0); Tg/=np.linalg.norm(Tg,axis=1)[:,None]; B_=np.cross(Tg,N_); an_=np.interp(u,[0,1,5,6.2,9],[.022,.026,.024,.010,.010])[:,None]; es=np.interp(u,[0,1,5,6.2,9],[.010,.012,.011,.003,.003])[:,None]
    g=np.stack([K-B_*an_,K-B_*an_*.9+N_*es,K+B_*an_*.9+N_*es,K+B_*an_],1); n_,m_=g.shape[:2]; g=g.reshape(-1,3); q=np.arange(n_*m_).reshape(n_,m_); fq=np.stack([q[:-1,:-1],q[:-1,1:],q[1:,1:],q[1:,:-1]],-1).reshape(-1,4)
    if (normales(g,fq)*np.repeat(N_,4,0)).sum()<0: fq=fq[:,::-1]
    _,i=VT_.query(np.repeat(K,4,0),k=5); w=cw[i].mean(1); pon('tirante',8,fq,g,w,a=np.repeat(u,4),b=np.tile([-1,-.8,.8,1],n_))
if ELLA: exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'melena.py')).read())
# --- normales, sombra propia y salida
VV=[];NN=[];II=[];WW=[];MM=[];gr={};o=0
for p in partes:
    n=normales(p['V'],p['F']); q=p['F']; 
    if p['n']=='piel': n=normales(P,F[G=='body'])[np.unique(pi)]
    if p['n']=='melena': n=Nmel
    t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]); t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
    gr[p['n']]=[sum(len(i) for i in II)*3,len(t)*3]; VV.append(p['V']);NN.append(n);II.append(t+o);WW.append(p['W']);MM.append(np.stack([np.full(len(p['V']),p['mat']),p['a'],p['b']],1)); o+=len(p['V'])
VV=np.concatenate(VV);NN=np.concatenate(NN);WW=np.concatenate(WW);MM=np.concatenate(MM)
sin=np.concatenate([i for i,p in zip(II,partes) if p['mat'] not in (9,)]); II=np.concatenate(II)
tm=trimesh.Trimesh(VV,sin,process=False); from trimesh.ray.ray_pyembree import RayMeshIntersector; ry=RayMeshIntersector(tm)
r=np.random.default_rng(1); K=72; ao=np.zeros(len(VV))
for k in range(K):
    d=r.normal(size=3); d/=np.linalg.norm(d); D=np.broadcast_to(d,VV.shape); D=NN+D; D=D/np.maximum(np.linalg.norm(D,axis=1),1e-6)[:,None]
    loc,ir,_=ry.intersects_location(VV+NN*.0025,D,multiple_hits=False); dist=np.linalg.norm(loc-VV[ir],axis=1); oc=np.zeros(len(VV)); oc[ir]=np.clip(1-dist/.22,0,1); ao+=oc
ao=1-ao/K; print('ao',ao.min(),ao.mean())
i4=np.argsort(-WW,1)[:,:4]; w4=np.take_along_axis(WW,i4,1); w4/=w4.sum(1)[:,None]
np.savez('d.npz',V=VV,N=NN,I=II,i4=i4,w4=w4,M=MM,ao=ao,H=H,pad=z['pad'],nom=np.array(nom)); json.dump(gr,open('d_gr.json','w')); print('vértices',len(VV),'triángulos',len(II)); print(gr)
