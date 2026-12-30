# Postura de reposo: brazos abajo, piernas juntas. Saca pose.npz con vértices, pesos y huesos.
from mh import *
z=np.load('a.npz'); V=z['V'];F=z['F'];G=z['G']; N=len(V)
S=json.load(open(R+'rigs/default.mhskel')); W=json.load(open(R+'rigs/default_weights.mhw'))['weights']
J={k:V[v].mean(0) for k,v in S['joints'].items()}; B=S['bones']
s=1.70/(V[np.unique(F[G=='body'])][:,1].ptp() if hasattr(V,'ptp') else np.ptp(V[np.unique(F[G=='body'])][:,1])); y0=V[np.unique(F[G=='body'])][:,1].min()
fix=lambda p:(p-np.array([0,y0,0]))*s
V=fix(V); J={k:fix(v) for k,v in J.items()}
head=lambda b:J[B[b]['head']]
def rot(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def eje(e,a):
    e=np.array(e,float);e/=np.linalg.norm(e);K=np.array([[0,-e[2],e[1]],[e[2],0,-e[0]],[-e[1],e[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
Gr={} # rotación global de cada hueso
for L,l in (('.L',1),('.R',-1)):
    h=lambda b:head(b+L)
    Gr['upperarm01'+L]=rot(h('lowerarm01')-h('upperarm01'),np.array([l*.20,-1,-.02]))
    Gr['lowerarm01'+L]=rot(h('wrist')-h('lowerarm01'),np.array([l*.10,-1,.20]))
    m=(h('finger3-1')+h('finger4-1'))/2-h('wrist'); Gr['wrist'+L]=rot(m,np.array([l*.03,-1,.16]))@np.eye(3)
    Gr['upperleg01'+L]=rot(h('lowerleg01')-h('upperleg01'),np.array([l*-.02,-1,-.045 if ELLA else .0]))
    Gr['lowerleg01'+L]=rot(h('foot')-h('lowerleg01'),np.array([l*-.012,-1,-.045 if ELLA else -.035]))
    d=h('toe2-1')-h('foot'); a=np.arctan2(d[0],d[2]); Gr['foot'+L]=eje([0,1,0],l*.13-a)
def hijos(b): return [k for k in B if B[k]['parent']==b]
pos={};rg={}
def baja(b,Rp,off):
    p=head(b); rg[b]=Gr.get(b,Rp); pos[b]=Rp@p+off if B[b]['parent'] else p.copy()
    o=pos[b]-rg[b]@p
    for c in hijos(b): baja(c,rg[b],o)
# dedos con curva suave: se agrega una rotación local alrededor del eje transversal de la mano
baja('root',np.eye(3),np.zeros(3))
for L,l in (('.L',1),('.R',-1)):
    w=rg['wrist'+L]; 
    ancho=w@(head('finger2-1'+L)-head('finger5-1'+L)); largo=w@(head('finger3-1'+L)-head('wrist'+L)); palma=np.cross(ancho,largo)*l
    e=ancho/np.linalg.norm(ancho)
    for f in range(2,6):
        for k,a in ((1,.30+.05*(f-2)),(2,.42+.04*(f-2)),(3,.25)):
            b=f'finger{f}-{k}'+L; base=rg[B[b]['parent']] if B[b]['parent'] in rg else w
            Gr[b]=None
    # acumulado
    for f in range(2,6):
        ac=0
        for k,a in ((1,.26+.06*(f-2)),(2,.40+.04*(f-2)),(3,.25)): ac+=a; Gr[f"finger{f}-{k}"+L]=eje(e,-ac*l)@w
    print(L,'palma mira',np.round(palma/np.linalg.norm(palma),2),'ancho',np.round(e,2))
pos={};rg={};baja('root',np.eye(3),np.zeros(3))
P=np.zeros((N,3)); T=np.zeros(N)
for b,v in W.items():
    if not v: continue
    i=np.array([int(x[0]) for x in v]); w=np.array([x[1] for x in v]); o=pos[b]-rg[b]@head(b); P[i]+=w[:,None]*(V[i]@rg[b].T+o); T[i]+=w
P/=np.maximum(T,1e-9)[:,None]; print('sin peso',(T<1e-6).sum())
MIOS={'root':'pelvis','spine04':'col1','spine02':'col2','spine01':'pecho','neck01':'cuello','head':'cabeza','jaw':'mandibula'}
for L in '.L','.R':
    l=L[1]; MIOS.update({'clavicle'+L:'clav'+l,'upperarm01'+L:'brazo'+l,'lowerarm01'+L:'ante'+l,'wrist'+L:'mano'+l,'finger1-1'+L:'pulgar'+l,'upperleg01'+L:'muslo'+l,'lowerleg01'+L:'pierna'+l,'foot'+L:'pie'+l,'orbicularis03'+L:'parpado'+l,'eye'+L:'ojo'+l})
    for f in range(2,6): MIOS[f'finger{f}-1'+L]='dedosA'+l; MIOS[f'finger{f}-2'+L]='dedosB'+l
    for f in range(1,6): MIOS[f'toe{f}-1'+L]='punta'+l
def mio(b):
    while b not in MIOS: b=B[b]['parent']
    return MIOS[b]
nom=list(dict.fromkeys(MIOS.values())); 
ord_=['pelvis','col1','col2','pecho','cuello','cabeza','mandibula']+[x+l for l in 'LR' for x in ('ojo','parpado','clav','brazo','ante','mano','dedosA','dedosB','pulgar','muslo','pierna','pie','punta')]
assert set(ord_)==set(nom)
papa={'col1':'pelvis','col2':'col1','pecho':'col2','cuello':'pecho','cabeza':'cuello','mandibula':'cabeza'}
for l in 'LR': papa.update({'ojo'+l:'cabeza','parpado'+l:'cabeza','clav'+l:'pecho','brazo'+l:'clav'+l,'ante'+l:'brazo'+l,'mano'+l:'ante'+l,'dedosA'+l:'mano'+l,'dedosB'+l:'dedosA'+l,'pulgar'+l:'mano'+l,'muslo'+l:'pelvis','pierna'+l:'muslo'+l,'pie'+l:'pierna'+l,'punta'+l:'pie'+l})
H={}
for b,m in MIOS.items(): H.setdefault(m,[]).append(pos[b])
H={m:np.mean(v,0) for m,v in H.items()}
for l in 'LR': H['parpado'+l]=H['ojo'+l].copy()
M=np.zeros((N,len(ord_)))
for b,v in W.items():
    if v: i=np.array([int(x[0]) for x in v]); np.add.at(M[:,ord_.index(mio(b))],i,np.array([x[1] for x in v]))
M/=np.maximum(M.sum(1),1e-9)[:,None]
np.savez('b.npz',P=P,W=M,F=F,G=G,H=np.array([H[m] for m in ord_]),nom=ord_,pad=[ord_.index(papa[m]) if m in papa else -1 for m in ord_])
for m in ord_: print(m,np.round(H[m],3),end=' | ')
def tri(sel): q=F[sel]; return np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]).ravel().tolist()
