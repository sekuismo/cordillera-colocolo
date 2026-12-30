from mh import *
V,VT,F,FT,G=obj(); N=len(V); print(N,len(F),{g:int((G==g).sum()) for g in set(G) if not g.startswith('joint')})
SX='female' if ELLA else 'male'
JOVEN,NINO=(.60,.40) if ELLA else (.62,.38)
for ed,w in (('young',JOVEN),('child',NINO)):
    for r,k in (('caucasian',.42),('asian',.43),('african',.15)): V=V+w*k*target(f'macrodetails/{r}-{SX}-{ed}',N)
    V=V+w*target(f'macrodetails/universal-{SX}-{ed}-averagemuscle-averageweight',N)*.6+w*.4*target(f'macrodetails/universal-{SX}-{ed}-averagemuscle-minweight',N)
b=V[np.unique(F[G=='body'])]; print(b.min(0),b.max(0))
np.savez('a.npz',V=V,F=F,G=G,VT=VT,FT=FT)
import json
def tri(sel):
    q=F[sel]; t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]); return t.ravel().tolist()
