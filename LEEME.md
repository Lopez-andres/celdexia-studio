# Celdexia Studio

Tablero local para producir los videos de Grupo Celdexia con el flujo v2. Solo corre en este Mac y usa Claude Code con tu suscripción.

**Abrir:** doble clic en `Celdexia Studio` (está en Aplicaciones) (ventana propia, sin navegador; se puede arrastrar al Dock y prende el motor sola; ⌘R recarga. Para rearmarla: `app/construir.sh`) o en `Abrir Celdexia Studio.command`. Se puede cerrar la ventana que sale: el estudio sigue prendido hasta que uses `Apagar Celdexia Studio.command` o apagues el Mac. Si algo falla, queda en `estudio.log`.

## Qué cambiar y dónde
| Quieres… | Archivo |
|---|---|
| Cambiar el nombre, el modelo o una carpeta | `config.json` |
| Agregar, quitar o reordenar pasos | `flujo.json` |
| Cambiar lo que hace Claude en un paso | `pasos/<id>.md` |
| Cambiar cómo se comportan los agentes | `agentes/productor.md`, `agentes/revisor.md` |
| Cambiar gustos y reglas de los videos | la skill `crear-video` (`references/estilo.md`), no aquí |
| Cambiar los dibujos o los colores de las salas | `publico/salas.js` |

Los cambios en `pasos/` y `agentes/` valen desde el siguiente paso. Los de `config.json` y `flujo.json`, al reabrir.

## Cómo funciona
- `servidor.mjs` es el motor: sigue `flujo.json`, llama a `video.py` en los pasos verdes y a Claude Code en los morados, y espera en los naranjas.
- Cada video tiene su carpeta en `videos/<id>/`: `estado.json`, guion, voz, cuadros, versiones del video, caption y portada. El código del video queda en `~/Documents/celdexia-video/<id>/`.
- Una sola conversación de Claude por video. El revisor usa otra, para mirar sin saber cómo se hizo.
- Antes de cada corrección se guarda copia en `videos/<id>/versiones/`.

## En otro Mac o después de clonar
1. `app/avisos.sh` arma la app que muestra los avisos y su sonido. Sin ella no llega ninguno; la primera vez, acepta el permiso de notificaciones.
2. `app/construir.sh` arma la ventana en Aplicaciones.
3. Revisa las carpetas de `config.json`. Hacen falta Claude Code con sesión iniciada, Node, Python 3, ffmpeg y la carpeta `celdexia-video`.

## Seguridad
- Solo responde a este computador (127.0.0.1) y rechaza pedidos de otras páginas.
- Claude solo puede escribir en la carpeta del video y correr los comandos de cada paso; lo demás se niega. Los permisos están en la función `permisos` de `servidor.mjs`.
- Se quitan las claves de API antes de llamar a Claude: si no hay suscripción activa, el paso falla y no cobra.
- El estudio no publica ni borra nada.

**Banco de videos:** la pestaña lee tu carpeta de contenido; el gancho y la idea están en `banco.json`.
**Notificaciones:** salen del Mac aunque la página esté cerrada. Si no aparecen: Ajustes del Sistema → Notificaciones → Editor de Scripts.
**Modelo y esfuerzo:** en `config.json` (hoy `sonnet` y `medium`).
