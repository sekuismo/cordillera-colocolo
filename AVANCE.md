# Avance de Santiago Salvaje

Al 29 de diciembre de 2026, versión `2026-12-26hm`. [Abrir el juego](https://sekuismo.github.io/cordillera-colocolo/).

El objetivo es una copia de Santiago y sus alrededores lo más parecida posible a la real, que se abra con un enlace y se reconozca a pie y desde los cerros. El trabajo queda **en pausa** en este punto.

## Cuánto va

- Último conteo completo (29-12, versión 26hi): **1.604.211 edificios y casas** en la Región Metropolitana.
- El **98,1 % tiene forma genérica**: está en su lugar, pero su fachada sale de una regla. Hay 19.897 hechos uno a uno o copiando el tipo de su villa, y 896 con algo comprobado contra una foto propia.
- Se puede viajar a cualquier punto del mapa. El mundo no se amplía: se mejora lo que ya está.
- Publicado el 29 de diciembre: viaje libre, mapa con buscador, números de casa reales donde hay dato, barandas y suelo de vereda, y movimientos nuevos de los animales.

## Qué quedó fuera de esta versión

La entrega visual está completa pero **sin publicar**, en la rama `claude/pendiente-visual` (sobre la 26hm): árboles por especie, manojos de cables, casas según la comuna, vida en altura, comercio de barrio y 38 edificios emblemáticos. Frente a las fotos se ve mejor, pero en gráfica Intel el juego baja la nitidez para sostener los cuadros:

| Ancho de imagen | Ñuñoa | Yungay |
|---|---|---|
| Publicada (26hm) | 1752 a 1765 px | 1658 a 1732 px |
| Todo menos los árboles | 1342 a 1344 px | 1054 a 1150 px |
| Solo emblemáticos y barrio | 1256 a 1429 px | 1132 a 1225 px |

## Qué sigue, en orden

1. **Encontrar qué pesa en `claude/pendiente-visual` y publicarla por partes.** Los árboles cuestan unos 2 ms por cuadro (`?arbolado=0` los apaga), pero no son los únicos: sin ellos sigue pesada. Primero, medir con todo apagado (`?arbolado=0&casas2=0&altura=0&tendido=0&barrio=0&hitos=0`): si sigue pesada, el costo está en el código común que cambió (sospecha sin comprobar: los sombreadores de `src/props.js`). Después, prender de a una. Para los árboles: menos matas superpuestas y no calcular hoja por hoja de lejos. Al publicar los emblemáticos hay que declarar `casa,alto` en la huella.
2. **Señales de tránsito reales** (publicadas, `2026-12-29c`; `?carteles=0` las apaga). 53.649 vistas en fotos y 29.093 PARE y ceda puestos por regla. Calzó con la foto en 10 de 16 lugares; los otros 6 quedan por juzgar.
3. **Carga más rápida** (publicada, `2026-12-29b`). Baja 4,1 MB menos antes de jugar (20,4 a 16,3 en alta; 13,7 a 10,1 en liviana). Queda el empaquetado de módulos (`tools/publica/paquete.mjs`), que es opcional.
4. **Pruebas automáticas** (listas, en `tools/pruebas`). Corren solas en cada empuje a `main`, y a mano en cualquier rama. Si un cambio querido mueve casas, cierros o árboles, se guarda de nuevo la huella con `npm run huella:guarda` en el mismo cambio.
5. **Vista desde los cerros** (publicada, `2026-12-29d`; `?miradores=0` la apaga). Donde hay foto aérea (unos 4 km) manda la foto; más allá, los llanos color arena se leen como ciudad. La bruma quita entre 4 y 7 % de detalle desde el San Cristóbal y Renca: afinarla es lo que queda.
6. **Sonido del lugar** (`claude/nube-sonido`). Nadie lo ha escuchado: hay que oírlo antes de prenderlo.
7. **Tránsito y teléfono** (`claude/nube-transito`, `claude/nube-telefono`). Las sesiones seguían trabajando al cerrar. Están listas cuando aparezca su `INFORME.md` en `tools/transito` y `tools/telefono`.
8. **Bajar el 98,1 % genérico.** Identificar los tipos de casa que se repiten en cada villa y aplicarlos al conjunto, partiendo por las villas más grandes. Es lo que más acerca el juego al Santiago real.

Las ramas de la nube parten de la 26hl: hay que traerles `main` antes de unirlas. Conviene publicar de a una.

## Recomendaciones de proceso

- **Mirar la nitidez, no solo los cuadros.** El juego baja solo la resolución para sostener 60 cuadros: una versión pesada puede marcar 60 y verse borrosa. Meta usada: 90 % del ancho de imagen de la versión publicada, 59 cuadros y ningún tirón sobre 150 ms.
- **Medir solo y alternado.** Con otras pruebas al lado, un mismo lugar dio entre 13 y 48 ms. Alternar versión actual y nueva, dos vueltas o más, y descartar las tomas sucias.
- **Comparar foto y juego desde el mismo punto** antes de publicar. Las pruebas automáticas no ven el parecido.
- **Es peor algo inventado que algo que falta.** Si va por regla, se dice.
- **La memoria es el cuello de botella**: una o dos pruebas con navegador a la vez. Lo que no necesita gráfica real, a la nube.

## Motor

Se comparó una zona real de 4 km en three.js, PlayCanvas, Babylon.js y Godot. **Se sigue con three.js**: ninguno cumplió el criterio escrito antes de medir. Leaflet ya reemplazó al mapa propio. Quedan por sumar esbuild al publicar (código de 1.108 a 754 KB), probar three r188 en una rama, y un registro único de obstáculos en vez de encadenar choques en `main.js`. Se revisa la decisión si el juego no sostiene 60 cuadros en Intel, o 30 en un teléfono real, por culpa del motor.

## Defectos conocidos

- En carrera se nota el salto del cuerpo en las gradas, y en calles muy angostas la cámara puede dar tirones.
- El cóndor puede posarse dentro de una casa, y un estero ancho puede tirar lejos al animal.
- Otra torre tapa la Torre Santa María, y un bloque vecino, parte de la Biblioteca de Santiago.
- El minimapa no tiene imagen en Peñaflor y Talagante.
- **Nada de esto se ha probado en un teléfono real ni con mando.**

Las fuentes, los autores y las licencias están en el [README](README.md).
