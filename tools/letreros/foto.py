# Genera data/letreros_foto.bin: lo que se VIO en la foto de calle (Mapillary) de cada local.
# python foto.py <pois> <lista.json> <cand.jsonl> <leido.txt> <salida.bin>
# leido.txt: una línea por local leído a ojo: "indice FL T [tC[r]] [b] [mC]"
#   F, L = color de fondo y de letra (B N G R O A V D C Z M P S K H T F, en el orden de COLORES); "??" = usar el color medido
#   T = c caja, l lona, p pintado, t tablero, k letras corpóreas; tC toldo de color C (r a rayas); b bandera; mC muro pintado
# Un local sin línea no lleva dato: sigue con el sorteo.
import sys,json,gzip,math,pathlib
COD='BNGROAVDCZMPSKHTF'
HEX='f2f1ec 17181a 8a8d90 c3161c e8691a f2c313 12803b 14472c 2ba6d6 1d55b8 12285a 5b2a86 d9548c 6b4226 e9dfc2 12857f b97a7f'.split()
RGB=[tuple(int(h[i:i+2],16) for i in (0,2,4)) for h in HEX]
def cerca(c):
    # distancia "redmean": se parece más a como se ve que la distancia RGB
    def d(q):
        r=(c[0]+q[0])/2
        return (2+r/256)*(c[0]-q[0])**2+4*(c[1]-q[1])**2+(2+(255-r)/256)*(c[2]-q[2])**2
    return min(range(17),key=lambda i:d(RGB[i]))
def main(pois,lista,cand,leido,salida):
    L=json.load(open(lista,encoding='utf8'))
    C={}
    for l in open(cand,encoding='utf8'):
        r=json.loads(l)
        if 'id' in r and (r['i'] not in C or r['calza']>C[r['i']]['calza']): C[r['i']]=r
    Z={}
    for l in open(leido,encoding='utf8'):
        a=l.split('#')[0].split()
        if not a: continue
        i=int(a[0]); p=L[i]; c=C[i]; col,tipo=a[1],'clptk'.index(a[2])
        if col=='??': bg,fg=(cerca(q) for q in c['auto'])
        else: bg,fg=COD.index(col[0]),COD.index(col[1])
        toldo,rayas,bandera,muro=-1,0,0,-1
        for t in a[3:]:
            if t=='b': bandera=1
            elif t[0]=='t': toldo=COD.index(t[1]); rayas=int(t[2:]=='r')
            elif t[0]=='m': muro=COD.index(t[1])
            else: raise ValueError(l)
        assert [p['n'],p['x'],p['z']] in [[q[0],q[2],q[3]] for q in json.load(open(f"{pois}/{p['key']}.json",encoding='utf8'))],l
        g=c['meta']['computed_geometry']['coordinates']
        cx=round(((g[0]+70.8)*92700-p['X'])*10); cz=round(((-33.05-g[1])*110922-p['Z'])*10)
        Z.setdefault(p['key'],[]).append([p['x'],p['z'],bg,fg,tipo,toldo,rayas,bandera,round(min(6.5,max(1.2,c['w']))*10),round(min(1.15,max(.45,c['h']))*10),muro,cx,cz])
    b=gzip.compress(json.dumps(Z,separators=(',',':')).encode(),9,mtime=0)
    pathlib.Path(salida).write_bytes(b)
    print(sum(map(len,Z.values())),'locales con foto en',len(Z),'zonas;',len(b),'bytes')
if __name__=='__main__': main(*sys.argv[1:])
