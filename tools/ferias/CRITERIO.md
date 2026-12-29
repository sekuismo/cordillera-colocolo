# Criterio de las ferias libres (escrito antes de medir; no se cambia)

Base: las 415 ferias del catastro 2025 con x >= 0.

| # | Meta | Cómo se mide |
|---|---|---|
| 1 | Ferias puestas en su calle: 340 o más de 415 | `arma.mjs` |
| 2 | Con los dos límites entendidos: 200 o más | `arma.mjs` |
| 3 | Puestos dibujados: 75 % o más de los declarados por las ferias puestas | `arma.mjs` |
| 4 | 0 puestos o camionetas montados en casa, cierro, árbol, poste, semáforo, objeto de vereda, cancha, piscina u otro puesto del mismo día, en todas las ferias | `revisa.mjs` |
| 5 | Con ferias: a lo más 2 órdenes de dibujo nuevas y 120 mil triángulos nuevos en alta, 45 mil en liviana, en 12 vistas (incluye la gente extra) | `mide.mjs` |
| 6 | Armado: percentil 95 de `ferias.update` de 2 ms o menos por cuadro, caminando | `mide.mjs` |
| 7 | Datos: 150 KB o menos en total; índice (lo único antes de jugar) 12 KB o menos, ambos comprimidos | `du` |
| 8 | Huella de casas, cierros y árboles idéntica | `tools/huella/dorada.mjs` |
| 9 | Con `?ferias=0`, y lejos de toda feria, mismas órdenes y triángulos que antes | `mide.mjs` |
| 10 | Consola sin errores | capturas |
| 11 | Láminas de 16 ferias o más en comunas distintas (pasillo, esquina, lejos) y 2 al levantar | `capturas.mjs` |
