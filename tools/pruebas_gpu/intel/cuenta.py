#!/usr/bin/env python3
"""cuenta.py <plataforma> <carpeta de saca.mjs>...: cuánto cuesta cada programa de props.js en una gráfica Intel (kbl, tgl, adl...).
Necesita MESA (carpeta de Mesa compilado, ver LEEME.md) y compila (compila.c). SOLO='T0(3|5)' acota por tipo."""
import subprocess, sys, re, glob, os, json, tempfile
from concurrent.futures import ThreadPoolExecutor
P, ds = sys.argv[1], sys.argv[2:]
AQUI = os.path.dirname(os.path.abspath(__file__)); M = os.path.abspath(os.environ['MESA']); LIB = glob.glob(M + '/inst/**/libEGL_mesa.so.0', recursive=True)[0]
icd = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'file_format_version': '1.0.0', 'ICD': {'library_path': LIB}}, icd); icd.close()
ENV = {**os.environ, '__EGL_VENDOR_LIBRARY_FILENAMES': icd.name, 'LD_LIBRARY_PATH': os.path.dirname(LIB), 'INTEL_STUB_GPU_PLATFORM': P, 'MESA_SHADER_CACHE_DISABLE': 'true', 'INTEL_DEBUG': 'fs,vs',
       'LD_PRELOAD': glob.glob(M + '/**/libintel_noop_drm_shim.so', recursive=True)[0]}

def etiqueta(f):
    s = open(f).read()[:4000]; m = re.search(r'#define TYPE (\d+)', s)
    if not m or os.path.getsize(f) < 9000: return None # los de sombra no cuentan
    return f"T{int(m[1]):02d}" + ''.join(' ' + k for k in ('PROFUNDO', 'BOCETO', 'CASAS2') if '#define ' + k in s) + (' cerca' if 'ALAMO_CERCA 1' in s else '')

def una(b):
    for _ in range(3): # a veces el proceso no alcanza a escribir nada
        r = subprocess.run([os.path.join(AQUI, 'compila'), b], env=ENV, capture_output=True, text=True); t = r.stdout + r.stderr; out = []; et = ''
        for l in t.splitlines():
            if 'ERROR' in l or 'LINK' in l: out.append(l)
            m = re.search(r'Native code for .*?(vertex|fragment) shader', l); et = {'vertex': 'vértice', 'fragment': 'píxel'}[m[1]] if m else et
            if 'compile failed' in l: out.append(l.split(' FS')[0] + ' no cabe en los registros')
            m = re.match(r'\s*(SIMD\d+) shader: (\d+) inst.*?(\d+) cycles\. (\d+:\d+) spills:fills, (\d+) sends', l)
            if m: out.append(f"{et} {m[1]}: {m[2]} instrucciones, {m[3]} ciclos, derrames {m[4]}")
        if out: return out
    return ['sin respuesta']

jobs = [(d, etiqueta(f), f[:-5]) for d in ds for f in sorted(glob.glob(f'{d}/*.frag'))]
jobs = [j for j in jobs if j[1] and (not os.environ.get('SOLO') or re.match(os.environ['SOLO'], j[1]))]
with ThreadPoolExecutor(4) as ex: R = list(ex.map(lambda j: una(j[2]), jobs))
for j, r in sorted(zip(jobs, R), key=lambda q: (q[0][1], ds.index(q[0][0]))): print(j[1].ljust(20), os.path.basename(j[0].rstrip('/')).ljust(10), ' | '.join(r))
