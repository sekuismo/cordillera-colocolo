# Suma a los carteles lo leído en fotos de calle del sector de la historia (tools/letreros/sector.csv).
# python tools/letreros/sector.py <meta.json de las fotos>      Se puede repetir: no duplica.
# Con `nombre` y sin `osm`: local que no está en OpenStreetMap. Con `osm`: el de ese nombre toma los colores (y el nombre, si trae).
# colores y de (c caja, l lona, p pintado): los códigos de foto.py. No va nada que no se lea entero en la foto.
import csv,gzip,json,math,pathlib,sys
COD='BNGROAVDCZMPSKHTF'; Z=4096; D=pathlib.Path('data')
lee=lambda p:json.loads(gzip.decompress((D/p).read_bytes())); META={f['id']:f for f in json.load(open(sys.argv[1],encoding='utf8'))}
def guarda(p,o): (D/p).write_bytes(gzip.compress(json.dumps(o,separators=(',',':')).encode(),9,mtime=0))
R,F=lee('letreros_rubro.bin'),lee('letreros_foto.bin'); P={}
for f in csv.DictReader(open('tools/letreros/sector.csv',encoding='utf8')):
    X,Y=float(f['x']),float(f['z']); i,j=int(X//Z),int(Y//Z); k=f'{i}_{j}'
    L=P.setdefault(k,json.load(open(D/f'zones/pois/{k}.json',encoding='utf8'))); assert len(R[k])==len(L),k
    x,z=round(X-i*Z),round(Y-j*Z); n=next((q for q,r in enumerate(L) if r[0] in (f['osm'],f['nombre']) and r[0] and math.hypot(r[2]-x,r[3]-z)<25),None)
    if n is None:
        assert not f['osm'],f; L.append([f['nombre'],int(f['tipo']),x,z]); R[k]+=chr(48+int(f['rubro'])); n=len(L)-1
    elif f['nombre']: L[n][0]=f['nombre']
    x,z=L[n][2:4]; m=META.get(f['foto'])
    if not m: print('sin foto, solo nombre:',L[n][0]); continue
    o,l=m['computed_geometry']['coordinates']; c=[round(((o+70.8)*92700-i*Z-x)*10),round(((-33.05-l)*110922-j*Z-z)*10)]
    F[k]=[q for q in F.get(k,[]) if q[:2]!=[x,z]]+[[x,z,COD.index(f['colores'][0]),COD.index(f['colores'][1]),'clptk'.index(f['de']),-1,0,0,36,8,-1,*c]]
    print(k,L[n][0],F[k][-1])
for k,L in P.items(): (D/f'zones/pois/{k}.json').write_text(json.dumps(L,ensure_ascii=False,separators=(',',':')),encoding='utf8')
guarda('letreros_rubro.bin',R); guarda('letreros_foto.bin',F)
