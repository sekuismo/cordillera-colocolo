#!/bin/sh
# Rehace data/historia/$QUIEN.bin y .webp (juanchelo si no se dice). Uso: QUIEN=josefina MAKEHUMAN=carpeta CMU=carpeta sh tools/personaje/arma.sh carpeta_de_trabajo
set -e; aqui=$(cd "$(dirname "$0")" && pwd); sale="$aqui/../../data/historia"; cd "${1:?carpeta de trabajo}"; export PYTHONPATH="$aqui" QUIEN="${QUIEN:-juanchelo}"
for p in 1_cuerpo 2_postura 3_tela 4_arma 5_movimiento cara; do echo "== $p"; python3 "$aqui/$p.py"; done
python3 "$aqui/6_empaca.py" "$sale/$QUIEN.bin"; cp cara.webp "$sale/$QUIEN.webp"
