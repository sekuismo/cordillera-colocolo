import numpy as np, json, sys
from scipy.spatial.transform import Rotation as Ro, Slerp
d=np.load('d.npz'); H=d['H']; nom=list(d['nom']); pad=d['pad']; I=nom.index
import os
C=os.environ.get('CMU','cmu-mocap')+'/data/'
def lee(f):
    t=open(f'{C}0{f[:2]}/{f}.bvh').read().split('MOTION'); J=[];pila=[];cur=None
    for l in t[0].split('\n'):
        s=l.split()
        if not s: continue
        if s[0] in('ROOT','JOINT'): J.append(dict(n=s[1],p=pila[-1] if pila else -1)); cur=len(J)-1
        elif s[0]=='End': cur=-1
        elif s[0]=='{': pila.append(cur)
        elif s[0]=='}': pila.pop()
        elif s[0]=='OFFSET' and cur>=0: J[cur]['o']=np.array([float(x) for x in s[1:]])
        elif s[0]=='CHANNELS' and cur>=0: J[cur]['c']=s[2:]
    A=np.array([[float(x) for x in l.split()] for l in t[1].split('\n')[3:] if l.strip()]); n=len(A); k=0; Gm=[];Pm=[]
    for j in J:
        c=j['c']; a=A[:,k:k+len(c)]; k+=len(c); pos=np.tile(j['o'],(n,1))
        if len(c)==6: pos=a[:,:3]+j['o']; c=c[3:]; a=a[:,3:]
        r=Ro.from_euler(''.join(x[0] for x in c),a,degrees=True)
        if j['p']<0: Gm.append(r);Pm.append(pos)
        else: Gm.append(Gm[j['p']]*r); Pm.append(Pm[j['p']]+Gm[j['p']].apply(pos))
    return {j['n']:i for i,j in enumerate(J)},Gm,Pm
M={'pelvis':'Hips','col1':'LowerBack','col2':'Spine','pecho':'Spine1','cuello':'Neck1','cabeza':'Head'}
for l,L in (('L','Left'),('R','Right')): M.update({'clav'+l:L+'Shoulder','brazo'+l:L+'Arm','ante'+l:L+'ForeArm','mano'+l:L+'Hand','muslo'+l:L+'UpLeg','pierna'+l:L+'Leg','pie'+l:L+'Foot','punta'+l:L+'ToeBase'})
SIG={'muslo':'pierna','pierna':'pie','brazo':'ante','ante':'mano','pie':'punta'}
def al(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);s=np.linalg.norm(v); return Ro.from_rotvec(v/max(s,1e-9)*np.arctan2(s,a@b))
def clip(f,a=1,b=None):
    ix,G,Pp=lee(f); sl=slice(a,b); T0={m:G[ix[c]][0] for m,c in M.items()}; out={}
    piernaC=sum(np.linalg.norm(Pp[ix[M[x]]][0]-Pp[ix[M[y]]][0]) for x,y in (('musloL','piernaL'),('piernaL','pieL'))); mia=np.linalg.norm(H[I('musloL')]-H[I('piernaL')])+np.linalg.norm(H[I('piernaL')]-H[I('pieL')]); esc=mia/piernaC
    for m,c in M.items():
        A=Ro.identity(); b=m[:-1]
        if b in SIG:
            u=H[I(SIG[b]+m[-1])]-H[I(m)]; v=Pp[ix[M[SIG[b]+m[-1]]]][0]-Pp[ix[c]][0]
            if b=='pie': u=u*[1,0,1]; v=v*[1,0,1]
            A=al(u,v)
        elif b=='mano': A=al(H[I('mano'+m[-1])]-H[I('ante'+m[-1])],Pp[ix[c]][0]-Pp[ix[M['ante'+m[-1]]]][0])
        elif b=='punta': A=out['_A'+'pie'+m[-1]]
        out['_A'+m]=A; out[m]=G[ix[c]][sl]*T0[m].inv()*A
    pel=Pp[ix['Hips']][sl]*esc; pel=pel-[0,Pp[ix['Hips']][0,1]*0,0]
    return {k:v for k,v in out.items() if k[0]!='_'},pel,esc
def frente(g,pel,andando):
    if andando: v=pel[-1]-pel[0]
    else: v=g['pelvis'].apply([0,0,1]).mean(0)
    r=Ro.from_euler('y',-np.arctan2(v[0],v[2])); return {k:r*q for k,q in g.items()},r.apply(pel)
def fk(g,pel): # posiciones de mis huesos
    n=len(pel); P={}
    for i,m in enumerate(nom):
        p=pad[i]
        gm=g.get(m) or g[next(nom[q] for q in ances(i) if nom[q] in g)]
        g.setdefault(m,gm)
        P[m]=pel if p<0 else P[nom[p]]+g[nom[p]].apply(H[i]-H[p])
    return P
def ances(i):
    while pad[i]>=0: i=pad[i]; yield i
def mezcla(a,b,w): # slerp por cuadro
    qa,qb=a.as_quat(),b.as_quat(); s=np.sign((qa*qb).sum(1))[:,None]; q=qa*(1-w[:,None])+qb*s*w[:,None]; return Ro.from_quat(q)
def ciclo(f,tmin,tmax,N=32):
    g,pel,_=clip(f); g,pel=frente(g,pel,True); P=fk(g,pel); n=len(pel); feo=1e9
    X=np.concatenate([np.concatenate([P[m]-pel for m in ('pieL','pieR','piernaL','piernaR','manoL','manoR','cabeza')],1),pel[:,1:2]],1); Vx=np.gradient(X,axis=0)*8
    for per in range(int(tmin*120),int(tmax*120)):
        if per+8>=n: break
        e=((X[per:]-X[:-per])**2).sum(1)+((Vx[per:]-Vx[:-per])**2).sum(1); a=int(np.argmin(e)); 
        if e[a]<feo: feo,A0,PE=e[a],a,per
    s=slice(A0,A0+PE); av=(pel[A0+PE]-pel[A0]); rr=Ro.from_euler('y',-np.arctan2(av[0],av[2])); g={k:rr*q for k,q in g.items()}; pel=rr.apply(pel); av=pel[A0+PE]-pel[A0]
    t=np.arange(PE)/PE; # reparte el salto del cierre por todo el ciclo
    out={}
    for k,q in g.items():
        dq=(q[A0+PE].inv()*q[A0]).as_rotvec(); out[k]=q[s]*Ro.from_rotvec(np.outer(t,dq))
    pp=pel[s]-np.outer(t,av); pp[:,[0,2]]-=pp[:,[0,2]].mean(0)
    P=fk(dict(out),pp); f0=int(np.argmax(P['pieL'][:,2]-pp[:,2])); idx=((np.arange(N)/N*PE+f0)%PE); u=np.r_[np.arange(PE),PE]
    res={k:Slerp(u,Ro.concatenate([q,q[:1]]))(idx) for k,q in out.items()}; pr=np.stack([np.interp(idx,u,np.r_[pp[:,j],pp[0,j]]) for j in range(3)],1)
    # el pie más bajo de cada cuadro de apoyo queda en el suelo
    print(f,'periodo',PE/120,'avance',round(float(av[2]),3),'v',round(float(av[2])/(PE/120),2),'cierre',round(feo**.5,3)); return res,pr,float(av[2])
def quieto(f,a,dur,fps=10,mz=.8):
    g,pel,_=clip(f,int(a*120),int((a+dur+mz)*120)); g,pel=frente(g,pel,False); n=int(dur*120); k=int(mz*120); w=np.zeros(n); w[:k]=1-np.arange(k)/k; w=w*w*(3-2*w)
    out={m:mezcla(q[:n],Ro.concatenate([q[n:n+k],q[k:n]]),w) for m,q in g.items()}; al_=np.concatenate([pel[n:n+k],pel[k:n]]); pp=pel[:n]*(1-w[:,None])+al_*w[:,None]; pp[:,[0,2]]-=pp[:,[0,2]].mean(0)
    s=np.arange(0,n,120//fps); print(f,'quieto',len(s)); return {m:q[s] for m,q in out.items()},pp[s],0.
def suela(g,pp,ALT):
    # altura del punto más bajo de los zapatos
    P=fk(dict(g),pp); pts=[]
    for l in 'LR':
        for m,zs in (('pie',(-.045,)),('punta',(0.,.055))):
            for z_ in zs: base=H[I(m+l)]; q=np.array([base[0],0,base[2]+z_]); pts.append(P[m+l]+g[m+l].apply(q-base))
    return np.min([p[:,1] for p in pts],0),P
CL={'camina':ciclo('35_01',.9,1.35),'trota':ciclo('35_17',.6,.95),'corre':ciclo('09_01',.5,.85),'quieto':quieto('18_08',3.6,3.6,mz=.7),'charla':quieto('18_08',8.1,8.4)}
fin={}
for k,(g,pp,av) in CL.items():
    for m,o in (('cabeza',.0),):
        d_=g[m].apply([0,0,1]).mean(0); r_=float(np.arcsin(d_[1]/np.linalg.norm(d_))); rx=Ro.from_euler('x',r_-o); ya=g[m].as_euler('YXZ')[:,0]; Y=Ro.from_rotvec(np.outer(ya,[0,1,0])); g[m]=Y*rx*Y.inv()*g[m]; g['cuello']=Y*Ro.from_euler('x',(r_-o)*.5)*Y.inv()*g['cuello']; print(k,'cabeza',round(np.degrees(r_),1))
    b,P=suela(g,pp,0)
    pp=pp.copy()
    if k in('camina','quieto','charla'):
        from scipy.ndimage import gaussian_filter1d as gf
        pp[:,1]-=gf(b,1.,mode='wrap')
    else: pp[:,1]-=np.sort(b)[:6].mean()
    b,P=suela(g,pp,0)
    if av: # cuánto patina el pie mientras apoya
        for l in 'LR':
            z_=P['punta'+l][:,2]+np.arange(32)/32*av; y_=P['punta'+l][:,1]; m=y_<y_.min()+.02; m2=np.where(m)[0]; print(k,l,'apoyo',m.sum(),'desliza por cuadro cm',np.round(np.diff(np.r_[z_,z_[0]+av])[m]*100,1))
    print(k,'pelvis y',pp[:,1].min().round(3),pp[:,1].max().round(3),'suelo',b.min().round(3),b.max().round(3))
    loc=[]
    for i,m in enumerate(nom):
        q=g.get(m); par=pad[i]
        if m not in M: continue
        pq=None if par<0 else g[nom[par]]
        loc.append((q if pq is None else pq.inv()*q).as_quat())
    fin[k]=(np.stack(loc,1),pp-H[I('pelvis')]*[1,1,1],av)
anim=[m for m in nom if m in M]
np.savez('e.npz',huesos=anim,**{k+'_q':v[0] for k,v in fin.items()},**{k+'_p':v[1] for k,v in fin.items()},**{k+'_z':v[2] for k,v in fin.items()})
