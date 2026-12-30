#!/usr/bin/env python3
"""De los perfiles de medir.mjs --perfil: qué corre en los cuadros lentos (10 % peor) comparado con los normales."""
import json, sys, collections
j = json.load(open(sys.argv[1])); sys.setrecursionlimit(100000)
normal, lento, funL, funN = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter(); nl = nn = 0
for l, m in j['lugares'].items():
    if len(sys.argv) > 2 and l != sys.argv[2]: continue
    for d in m.values():
        p = d['perfil']; N = {n['id']: n for n in p['nodes']}; padre = {c: n['id'] for n in p['nodes'] for c in n.get('children', [])}
        def nom(i):
            f = N[i]['callFrame']; return f"{f['url'].split('/')[-1]}:{f['functionName']}:{f['lineNumber']+1}"
        def bajo(i):  # (hijo directo de frame, o None si no está dentro de frame)
            h = i
            while h in padre:
                q = padre[h]; f = N[q]['callFrame']
                if f['functionName'] == 'frame' and f['url'].endswith('main.js'): return nom(h)
                h = q
            f = N[i]['callFrame']
            return '(propio)' if f['functionName'] == 'frame' and f['url'].endswith('main.js') else None
        C = {}; cuadros = []; act = None
        for s, dt in zip(p['samples'], p['timeDeltas']):
            if s not in C: C[s] = bajo(s)
            if C[s] is None: act = None; continue
            if act is None: act = []; cuadros.append(act)
            act.append((C[s], s, dt / 1000))
        cuadros.sort(key=lambda c: sum(x[2] for x in c)); corte = int(len(cuadros) * 0.9)
        for k, c in enumerate(cuadros):
            T, F = (lento, funL) if k >= corte else (normal, funN)
            for h, s, dt in c: T[h] += dt; F[nom(s)] += dt
        nl += len(cuadros) - corte; nn += corte
print(f'{"lentos":>7} {"resto":>7}  (ms por cuadro)')
for k, v in sorted(lento.items(), key=lambda x: -(x[1]/nl - normal[x[0]]/nn))[:18]: print(f'{v/nl:7.2f} {normal[k]/nn:7.2f}  {k}')
print('-- por función, lo que más sobra en los lentos')
for k, v in sorted(funL.items(), key=lambda x: -(x[1]/nl - funN[x[0]]/nn))[:30]: print(f'{v/nl:7.2f} {funN[k]/nn:7.2f}  {k}')
