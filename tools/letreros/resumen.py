# Resumen de visibles.mjs: cuántos letreros no se ven, por comuna y por causa. python resumen.py antes.jsonl despues.jsonl [comunas.json.gz]
import sys, json, gzip, collections, numpy as np
lee = lambda f: [json.loads(x) for x in open(f, encoding='utf8') if x.strip()]
A, B = lee(sys.argv[1]), lee(sys.argv[2])
C = json.load(gzip.open(sys.argv[3])) if len(sys.argv) > 3 else []
def comunas(L):
    p = np.array([[-70.8 + o['x'] / 92700, -33.05 - o['y'] / 110922] for o in L]); r = np.full(len(L), 'sin comuna', object)
    for c in C:
        S = np.array(c['lados']); x0, y0, x1, y1 = S.T
        i = np.where((p[:, 0] >= min(x0.min(), x1.min())) & (p[:, 0] <= max(x0.max(), x1.max())) & (p[:, 1] >= min(y0.min(), y1.min())) & (p[:, 1] <= max(y0.max(), y1.max())))[0]
        for k in i:
            x, y = p[k]; m = (y0 > y) != (y1 > y)
            if np.count_nonzero(x < x0[m] + (y - y0[m]) * (x1[m] - x0[m]) / (y1[m] - y0[m])) % 2: r[k] = c['nombre']
    return r
def linea(n, L):
    D = [o for o in L if not o['adentro']]; nv = [o for o in D if o['causa']]; t = [o for o in L if o['causa']]
    print(f"{n}: {len(L)} locales, {len(L)-len(D)} adentro. No se ve: {len(nv)} de {len(D)} = {100*len(nv)/len(D):.1f} % (con los de adentro {100*len(t)/len(L):.1f} %). En poste, de los no adentro: {sum(o.get('poste', False) for o in D)}")
    ne = [o for o in nv if not o.get('enfrente')]
    print(f'  tampoco desde la calle que tienen enfrente (esquinas): {len(ne)} = {100*len(ne)/len(D):.1f} %')
    print('  causas:', ', '.join(f'{k} {v}' for k, v in collections.Counter(o['causa'] for o in nv).most_common()), '| en una torre:', sum(o['torre'] for o in nv), '| en el centro:', sum(o['centro'] for o in nv))
linea('antes', A); linea('después', B)
ra, rb = comunas(A), comunas(B)
T = collections.defaultdict(lambda: [0, 0, 0])
for o, c in zip(A, ra):
    if not o['adentro']: T[c][0] += 1; T[c][1] += bool(o['causa'])
for o, c in zip(B, rb):
    if not o['adentro']: T[c][2] += bool(o['causa'])
print('comuna | locales | no se ven antes % | después %')
for c, (n, a, b) in sorted(T.items(), key=lambda t: -t[1][0]): print(f'{c} | {n} | {100*a/n:.1f} | {100*b/n:.1f}')
# cambios
clave = lambda o: (o['z'], o['n'], o['x'], o['y'])
a = {clave(o): o for o in A}
cam = [o for o in B if o['p'] != a[clave(o)]['p'] or o.get('p2')]
print('con un segundo letrero (esquina):', sum('p2' in o for o in B)); print('locales que cambian:', len(cam), '| de ellos se veían antes:', sum(not a[clave(o)]['causa'] for o in cam), '| veían antes y ahora no:', sum(bool(o['causa']) and not a[clave(o)]['causa'] for o in B), '| perdían letrero:', sum(o['p'] is None and a[clave(o)]['p'] is not None for o in B))
