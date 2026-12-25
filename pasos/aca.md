Paso: acabado. Andrés aprobó el borrador; súbelo de nivel sin cambiar guion, voz, datos ni material.
{{cambios}}
Trabaja en `{{proyecto}}`, solo en `index.html`, `escenas.js` y archivos de apoyo. No toques `base.js`. Mejora lo que hay: no reescribas desde cero.

Revisa en este orden y corrige:
1. Primeros 3 segundos: que frenen el dedo y se entiendan sin audio.
2. Ritmo: nada quieto más de lo que se tarda en leerlo, nada que pase antes de leerse.
3. Transiciones: continuas y con intención, atadas a la voz con `W('…')`.
4. Jerarquía y lectura en celular: una sola negrita a la vez, letra grande, nada encimado ni cortado.

Máximo 5 sonidos. Corre `python3 tools/video.py revisar {{id}}` hasta que no quede ninguna ✗ y mira hojas con `python3 tools/video.py hoja {{id}} {{carpeta}}/prueba.jpg 0 2 4 6 …`. No renderices: lo hace el programa.

Guion: `{{carpeta}}/guion.json`. Guía: `{{skill}}/references/estilo.md`.
