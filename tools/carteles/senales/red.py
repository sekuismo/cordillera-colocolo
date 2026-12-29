# grafo de calles: segmentos con sentido y clase; consultas de la calle más cercana
import pickle,math,numpy as np,shapely,lee
W,N,T=pickle.load(open('datos/osm.pkl','rb'))
CL={'motorway':4,'trunk':3,'primary':3,'secondary':3,'tertiary':2,'unclassified':1,'residential':1,'living_street':1,'road':1,'service':0,'pedestrian':-1}
vias=[]
for i,refs,h,o,j,nm,ms in W:
    r=[x for x in refs if x in N]
    if len(r)<2 or h=='pedestrian': continue
    ow=1 if o in('yes','1','true') or j=='roundabout' or (h=='motorway' and o!='no') else -1 if o=='-1' else 0
    if ow<0: r=r[::-1]; ow=1
    vias.append(dict(id=i,n=r,c=CL[h.replace('_link','')],ow=ow,rot=j=='roundabout',nm=nm or '',link=h.endswith('_link')))
SEG=[(v,k) for v,w in enumerate(vias) for k in range(len(w['n'])-1)]
P=np.array([[N[vias[v]['n'][k]][:2],N[vias[v]['n'][k+1]][:2]] for v,k in SEG])
ARB=shapely.STRtree(shapely.linestrings(P))
def rumbo(dx,dz): return math.degrees(math.atan2(dx,-dz))%360
def dif(a,b): return (a-b+180)%360-180
def cerca(x,z,r):
    """segmentos a menos de r: (dist, segmento, t, px, pz, tx, tz)"""
    out=[]
    for s in ARB.query(shapely.Point(x,z),predicate='dwithin',distance=r):
        (ax,az),(bx,bz)=P[s]; dx,dz=bx-ax,bz-az; L=math.hypot(dx,dz)
        if L<0.1: continue
        t=max(0,min(1,((x-ax)*dx+(z-az)*dz)/(L*L))); px,pz=ax+dx*t,az+dz*t
        out.append((math.hypot(x-px,z-pz),int(s),t,px,pz,dx/L,dz/L))
    return sorted(out)
