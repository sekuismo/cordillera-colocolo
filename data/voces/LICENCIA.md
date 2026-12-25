# Licencia de los audios de esta carpeta

Los archivos `.mp3` de esta carpeta **no** están bajo la licencia MIT del código. Se distribuyen bajo
[Creative Commons Atribución-CompartirIgual 4.0 (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/deed.es).

- Son **voces sintéticas**, generadas con [Chatterbox Multilingual](https://github.com/resemble-ai/chatterbox) de Resemble AI (MIT).
  Cada audio lleva una marca de agua imperceptible (PerTh) que pone ese modelo.
- Cada personaje usa como voz de referencia una grabación de *Crowdsourced high-quality Chilean Spanish speech data set*
  ([OpenSLR 71](https://openslr.org/71/)), © 2018-2019 Google, Inc., CC BY-SA 4.0. Las personas que grabaron son
  voluntarias anónimas; no participaron en este juego ni lo respaldan.
- Cambios sobre el material original: generación de frases nuevas, ajuste de volumen y compresión a MP3 (mono, 48 kb/s).

## Cambiar una voz

`voces.json` dice quién habla, dónde, qué dice y qué archivo suena. Para reemplazar un audio (por ejemplo, por una
grabación hecha con permiso) se pone el archivo nuevo en esta carpeta y se actualiza `audio` (y `texto` si cambió).
No hay que tocar el código. Sirve cualquier formato que el navegador sepa decodificar. Anotar aquí la licencia de cada
archivo reemplazado.
