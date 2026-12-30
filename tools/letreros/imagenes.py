# Junta en un atlas los letreros recortados de fotos de calle (Mapillary, CC BY-SA 4.0) para que el juego los muestre tal cual.
# python tools/letreros/imagenes.py <carpeta> [<carpeta> ...]   Cada carpeta trae ok/NNN.png (enderezados) y rec.json (i, n = nombre del local).
# Escribe data/letreros_img.webp y data/letreros_img.json: { zona: { "x_z": [u, v, ancho, alto] } } en píxeles del atlas,
# con x_z la posición del local en zones/pois/<zona>.json (la misma clave que letreros_foto.bin).
import csv,json,math,pathlib,sys,numpy as np,cv2
Z=4096; D=pathlib.Path('data'); AL,AN,M=64,1024,2 # alto de fila, ancho del atlas, margen
lee=lambda p:cv2.imdecode(np.fromfile(str(p),np.uint8),cv2.IMREAD_UNCHANGED)
FILAS={}
for f in csv.DictReader(open('tools/letreros/sector.csv',encoding='utf8')): FILAS.setdefault(f['nombre'],[]).append(f)
P={}; piezas=[]
for C,r in [(C,r) for C in map(pathlib.Path,sys.argv[1:]) for r in json.load(open(C/'rec.json',encoding='utf8'))]:
    p=C/f"ok/{r['i']:03d}.png"
    if not p.exists(): continue
    fs=FILAS.get(r['n'],[]); f=min(fs,key=lambda f:math.hypot(float(f['x'])-r['x'],float(f['z'])-r['z']),default=None)
    if not f or math.hypot(float(f['x'])-r['x'],float(f['z'])-r['z'])>3: print('sin fila en sector.csv:',r['n']); continue
    X,Y=float(f['x']),float(f['z']); i,j=int(X//Z),int(Y//Z); k=f'{i}_{j}'; x,z=round(X-i*Z),round(Y-j*Z)
    L=P.setdefault(k,json.load(open(D/f'zones/pois/{k}.json',encoding='utf8')))
    n=next((q for q,e in enumerate(L) if e[0] in (f['osm'],f['nombre']) and e[0] and math.hypot(e[2]-x,e[3]-z)<25),None)
    if n is None: print('no está en pois:',r['n']); continue
    im=lee(p)[:,:,:3]; w=max(16,min(AN-2*M,round(AL*im.shape[1]/im.shape[0])))
    piezas.append((k,f'{L[n][2]}_{L[n][3]}',cv2.resize(im,(w,AL),interpolation=cv2.INTER_AREA)))
piezas.sort(key=lambda t:-t[2].shape[1]); filas=[]; out={}
for t,(k,c,im) in enumerate(piezas): # estantes: cada pieza en la primera fila donde quepa
    w=im.shape[1]; q=next((q for q,u in enumerate(filas) if u+w+M<=AN),None)
    if q is None: filas.append(M); q=len(filas)-1
    out.setdefault(k,{})[c]=[filas[q],q*(AL+2*M)+M,w,AL]; filas[q]+=w+2*M; piezas[t]=(k,c,im,out[k][c])
A=np.zeros((len(filas)*(AL+2*M),AN,3),np.uint8)
for k,c,im,(u,v,w,h) in piezas: A[v:v+h,u:u+w]=im; A[v-M:v,u:u+w]=im[:1]; A[v+h:v+h+M,u:u+w]=im[-1:]; A[v-M:v+h+M,u-M:u]=A[v-M:v+h+M,u:u+1]; A[v-M:v+h+M,u+w:u+w+M]=A[v-M:v+h+M,u+w-1:u+w] # bordes repetidos: sin costuras al filtrar
cv2.imencode('.webp',A,[cv2.IMWRITE_WEBP_QUALITY,88])[1].tofile(str(D/'letreros_img.webp'))
(D/'letreros_img.json').write_text(json.dumps(out,separators=(',',':')),encoding='utf8')
print(len(piezas),'letreros;',A.shape[1],'x',A.shape[0],'px')
