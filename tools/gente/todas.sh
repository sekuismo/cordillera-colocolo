#!/bin/sh
# Las 12 vistas, nueva y antes, en tandas paralelas. Uso: sh tools/gente/todas.sh carpeta
d=${1:?carpeta}; aqui=$(dirname "$0"); A=ahumada,plaza_armas,alameda,huerfanos; B=providencia,paradero,nunoa,barrio; C=florida,puente_alto,san_jose,noche
for v in nueva antes; do for t in $A $B $C; do node "$aqui/vistas.mjs" "$d" $v $t & done; wait; done
