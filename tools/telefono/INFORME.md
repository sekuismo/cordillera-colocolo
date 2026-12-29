# Fluidez en teléfono: informe

**No se llegó a la meta de tiempo.** El tiempo de JavaScript por cuadro casi no cambia. Lo que sí mejoró es la basura
(39 % menos en total, sobre todo en Ñuñoa). Lo que se ve no cambia, así que no hay interruptor.

## Qué se hizo y cuánto aportó cada cosa

| Cambio | Aporte medido por separado |
|---|---|
| Viaductos (`paisaje.js`, `metro_nivel.js`): preguntar por el tablero ya no crea arreglos ni recorre todos los tramos | Ñuñoa: 679 → 195 kB de basura por cuadro caminando y 863 → 312 corriendo; la función, de 0,32 a 0,03 ms por cuadro (promedio de los 6 lugares) |
| Edificios (`city.js`): comparar distancias sin `Math.hypot` | su basura en la muestra, de 58 a 1 MB (4 % del total; cerca de 20 % en cordillera) |
| Pasos sobre nivel (`infra.js`): lo mismo | `hypot` en cordillera, de 20 a 3 MB de la muestra (medido junto con `carve.js`, que aportaba poco) |
| Recorrido (`recorrido.js`): no leer el tamaño de la ventana en plena actualización del HUD | 0,125 → 0,003 ms por cuadro (`ui.update` baja 24 %) |
| Voces (`npcs.js`): acomodar el subtítulo 10 veces por segundo y no en cada cuadro | `npcs.update` 0,111 → 0,043 ms por cuadro |

Se deshizo por aportar menos de 3 %: las mismas comparaciones en `carve.js`, `vida.js` y `comercios.js`, reusar las
rejillas de la gente y dar la misma forma a todos los rótulos.

## Criterio

Antes → después, mediana de 3 pasadas alternadas; cada valor es el promedio de caminando y corriendo (ms por cuadro,
procesador frenado 4 veces).

| Lugar | Mediana | Percentil 95 | Basura (MB/s) |
|---|---|---|---|
| Centro | 9,4 → 9,3 | 18,0 → 18,2 | 7,0 → 7,6 |
| Ñuñoa | 9,7 → 8,9 | 17,4 → 16,0 | 35,3 → 12,0 |
| Maipú | 7,7 → 9,8 (*) | 11,9 → 16,9 (*) | 13,0 → 9,3 |
| Puente Alto | 6,2 → 6,5 | 10,1 → 10,1 | 3,9 → 3,9 |
| San Cristóbal | 8,5 → 7,1 | 16,5 → 12,2 | 5,5 → 5,4 |
| Cordillera (Farellones) | 7,0 → 6,7 | 13,3 → 12,2 | 8,2 → 6,2 |

(*) Ruido: se repitió Maipú 3 veces por lado. Mediana caminando antes 9,6 / 8,4 / 8,6 y después 8,1 / 7,8 / 7,6;
corriendo 9,4 / 9,2 / 8,6 y 9,7 / 9,2 / 9,1.

El reloj varía mucho en esta máquina: una misma versión da hasta 30 % de diferencia entre pasadas. Diferencias de
menos de eso (todas las de la tabla) no se pueden dar por ciertas.

| # | Meta | Resultado |
|---|---|---|
| 1 | Mediana 30 % menos en 5 de 6 | **No cumple** (0 de 6) |
| 2 | Percentil 95 40 % menos en 5 de 6 | **No cumple** (0 de 6) |
| 3 | Basura por segundo a la mitad | **No cumple** (73 → 45 MB/s, −39 %) |
| 4 | La memoria no crece más en 5 minutos | Cumple (cerca de 775 MB, sin crecer en ninguna) |
| 5 | Huella idéntica en las 950 zonas | Cumple |
| 6 | 12 vistas con 0 píxeles distintos | Cumple (ver nota) |
| 7 | Órdenes y triángulos iguales | Cumple |
| 8 | Sin errores nuevos en la consola | Cumple (solo la foto aérea, bloqueada por la red de la prueba, igual antes) |
| 9 | Cada cambio que queda aporta 3 % o más | Cumple |

Nota de la imagen: la prueba a veces da un segundo resultado, con píxeles sueltos a 1 nivel de color (de 255). Pasa
con el código de antes y con el de ahora; en la pasada completa que se compara, las 12 dan 0. Autos, gente, animales y
trenes se esconden en esa prueba porque su posición depende de la historia.

No se pone nada nuevo en el mundo: 0 órdenes nuevas, sin cambios en el armado, unos 2 KB más de código.

## Por qué no se llegó

Con el procesador frenado, `renderer.render` (three.js recorriendo la escena y mandando 40 a 150 órdenes) es cerca de
5 de los 9 ms. Lo demás está repartido en muchos módulos de 0,1 a 0,6 ms. Para bajar 30 % haría falta juntar mallas
(menos órdenes) o actualizar módulos cuadro por medio; lo primero es un trabajo mayor y lo segundo puede notarse al
moverse. No se probó ninguno.

La basura que queda es sobre todo de three.js, de las consultas de altura del terreno y del repaso de rótulos.

## Supuestos

- "Basura" es lo que estima el muestreo de memoria de Chrome, no una cuenta exacta.
- Para medir se anulan las órdenes de dibujo y se usa densidad de pantalla 1: así el dibujo por software estorba menos.
- "Cordillera" es Farellones.

## No se probó

- Un teléfono real ni un notebook con gráfica Intel.
- El rendimiento después de fusionar `main` (movimiento nuevo de los animales): las tablas son de antes de fusionar.
  Después de fusionar se comprobó que arranca y que la huella es la misma.
- Las tablas se midieron con el cambio de `carve.js` todavía puesto.

## Cómo repetirlo

```
node tools/telefono/medir.mjs salida.json [--raiz carpeta] [--perfil] [--basura]
python3 tools/telefono/perfil.py salida.json    # ms por módulo (con --perfil)
python3 tools/telefono/lentos.py salida.json    # qué corre en los cuadros lentos
node tools/telefono/imagenes.mjs carpeta salida ; node tools/telefono/imagenes.mjs compara antes despues
node tools/telefono/memoria.mjs carpeta
```
