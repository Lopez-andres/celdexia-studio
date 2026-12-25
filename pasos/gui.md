Paso: guion.
{{cambios}}
Sigue la sección «1. Datos y guion» de `{{skill}}/SKILL.md` y la sección «Guion» de `references/estilo.md`. Usa el mejor gancho, salvo que Andrés pida otro.

Escribe dos archivos en `{{carpeta}}`:

1. `guion.json`
{"gancho": "…", "presentacion": "una frase: cómo se cuenta este video", "segundos": 60, "bloques": [{"nombre": "Gancho", "voz": "…", "ve": "qué se ve, en el mismo orden que la voz", "de": "video real | pantalla real | foto | animación"}], "dudas": ["…"]}
- Cifras y fechas en letras dentro de `voz`. Sin teléfonos ni enlaces en la voz. Sin etiquetas <break>: las pone el programa.
- Calcula 2,5 palabras por segundo.
- `presentacion`: distinta de las que ya usamos (abajo). Que se note en lo que se ve, no solo en el texto.
- `dudas`: lo que Andrés deba saber antes de aprobar.

2. `material.json`, todo lo que hay que tener antes de montar:
[{"nombre": "tienda", "tipo": "video", "id": "8421356", "desde": 2.6, "dura": 3, "caja": "900x640", "para": "bloque Gancho"},
 {"nombre": "caja", "tipo": "archivo", "ruta": "pos-5-razones-v2/img/mon/v4.png", "para": "bloque Cobrar"},
 {"nombre": "articulo-nuevo", "tipo": "falta", "para": "bloque Crear", "que": "captura del formulario Nuevo artículo"}]
- Videos: busca en la biblioteca con `python3 tools/clips.py lista` y mira los segundos con `python3 tools/clips.py ver <id> {{carpeta}}/ver.jpg`.
- Archivos: rutas dentro de la carpeta de trabajo que ya existan. Compruébalo con Glob.
- `falta`: lo que Andrés tendrá que capturar o buscar. Pide lo menos posible.

Antes de terminar, léelo como editor y corrige donde se aburra o confunda un dueño de negocio.
