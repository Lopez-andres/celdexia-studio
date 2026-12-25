Paso: 3 cuadros de estilo.
{{cambios}}
El proyecto está en `{{proyecto}}` (tu carpeta de trabajo es su carpeta madre) con la voz y sus tiempos. El material quedó así:
{{material}}

1. Lee `presentacion` y los bloques de `{{carpeta}}/guion.json`: de ahí sale en qué se diferencia este video de los anteriores. Lee `{{skill}}/references/animacion.md` si no lo has leído. Mira los tiempos con `python3 tools/video.py palabras {{id}}`.
2. Edita `index.html` y `escenas.js` del proyecto: monta el gancho, una escena del medio y el cierre con calidad final. No toques `base.js`. El resto del video puede quedar simple, pero la página debe cargar completa.
3. Color del servicio: {{color}}.
4. Míralos con `python3 tools/video.py hoja {{id}} {{carpeta}}/prueba.jpg 1 25 58` (cambia los segundos) y corrige lo que se vea mal: letra pequeña, texto encimado, botones cortados.
5. Escribe `{{carpeta}}/cuadros.json`: {"tiempos": [1, 25, 58]} con los tres segundos que debe ver Andrés.

En el resumen di en una frase cómo se presenta el video.
