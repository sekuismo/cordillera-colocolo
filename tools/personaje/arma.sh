#!/bin/sh
# Rehace data/historia/juanchelo.bin y juanchelo.webp. Uso: MAKEHUMAN=carpeta CMU=carpeta sh tools/personaje/arma.sh carpeta_de_trabajo
set -e; aqui=$(cd "$(dirname "$0")" && pwd); sale="$aqui/../../data/historia"; cd "${1:?carpeta de trabajo}"; export PYTHONPATH="$aqui"
for p in 1_cuerpo 2_postura 3_tela 4_arma 5_movimiento cara; do echo "== $p"; python3 "$aqui/$p.py"; done
python3 "$aqui/6_empaca.py" "$sale/juanchelo.bin"; cp cara.webp "$sale/juanchelo.webp"
