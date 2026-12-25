Paso: animación completa.
{{cambios}}
Trabaja en `{{proyecto}}`, solo en `index.html`, `escenas.js` y archivos de apoyo del proyecto. No toques `base.js`.

- Si es la primera vez: termina todas las escenas del guion (`{{carpeta}}/guion.json`) con el estilo aprobado. Si hay cambios pedidos: aplícalos todos y no toques lo demás.
- Ata cada entrada a su palabra con `W('…')`, nunca a segundos fijos.
- Sonidos con `ev()`: máximo 5 distintos, según la tabla de `estilo.md`.
- Corre `python3 tools/video.py revisar {{id}}` hasta que no quede ninguna ✗.
- Mira hojas con `python3 tools/video.py hoja {{id}} {{carpeta}}/prueba.jpg 0 2 4 6 …` y corrige lo que se vea mal.
- No renderices: lo hace el programa.
