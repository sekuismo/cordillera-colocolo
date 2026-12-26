# Rehace src/cuadras_datos.js, el índice de las cuadras modeladas, con lo que haya en src/cuadras/.
# Cada cuadra trae solo lo suyo: src/cuadras/ID.js y data/cuadras/ID*.glb. Al integrar no se edita el índice: se copia lo de cada una y se corre esto.
# Uso: python tools/cuadras_indice.py
import json, os, re, sys

R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
N = sorted(f[:-3] for f in os.listdir(os.path.join(R, 'src/cuadras')) if f.endswith('.js'))
D = {}
for n in N:
    m = re.search(r'export default (\{.*\});', open(os.path.join(R, 'src/cuadras', n + '.js'), encoding='utf8').read(), re.S)
    D[n] = json.loads(m.group(1)) if m else sys.exit(f'{n}.js no trae la cuadra')
    if D[n]['id'] != n or not re.fullmatch('[a-z][a-z0-9_]*', n):
        sys.exit(f'{n}.js: el archivo y su id deben llamarse igual, en minúsculas, sin tildes ni espacios')
    for t in ('', '_telefono'):
        for f in ([t + '.webp'] + ([] if t else ['.bin'])) if D[n].get('foto') else [t + '.glb']:  # las de foto (cuadra_foto.js) traen malla .bin y textura
            if not os.path.exists(os.path.join(R, 'data/cuadras', n + f)):
                sys.exit(f'falta data/cuadras/{n}{f}')


def dentro(c, x, z):  # ¿el punto cae en el terreno de la cuadra?
    a, b = c['u']; dx, dz = x - c['o'][0], z - c['o'][1]; s, d = dx * a + dz * b, dx * b - dz * a
    if c.get('libre'): return any(k[0] + 0.5 < s < k[1] - 0.5 and k[2] + 0.5 < d < k[3] - 0.5 for k in c['cuerpos'])
    return 1 < s < c['largo'] - 1 and c['fachada'] + 0.5 < d < c['hasta'] - 1


for n in N:  # dos cuadras sobre el mismo sitio se tapan una a otra
    c = D[n]; a, b = c['u']
    L = [(s, d) for s in range(1, int(c['largo'])) for d in (c['fachada'] + 1, (c['fachada'] + c['hasta']) / 2, c['hasta'] - 1)] if not c.get('libre') else [(k[0] + (k[1] - k[0]) * i / 6, k[2] + (k[3] - k[2]) * j / 6) for k in c['cuerpos'] for i in range(1, 6) for j in range(1, 6)]
    P = [(c['o'][0] + a * s + b * d, c['o'][1] + b * s - a * d) for s, d in L]
    for m in N:
        k = sum(dentro(D[m], *p) for p in P) if m != n else 0
        if k > 3: print(f'AVISO: {n} se monta sobre {m} ({k} de {len(P)} puntos)')
open(os.path.join(R, 'src/cuadras_datos.js'), 'w', encoding='utf8', newline='\n').write(
    '// Índice de las cuadras modeladas, generado por tools/cuadras_indice.py: no editar a mano. Cada una vive en src/cuadras/ID.js.\n'
    + ''.join(f"import {n} from './cuadras/{n}.js';\n" for n in N) + f"export const CUADRAS = [{', '.join(N)}];\n")
print(len(N), 'cuadras:', ', '.join(N))
