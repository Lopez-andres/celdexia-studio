#!/bin/zsh -l
# Doble clic para abrir el estudio. Queda prendido aunque cierres esta ventana.
cd "$(dirname "$0")" || exit 1
node -e '
const { spawn } = require("child_process"), log = require("fs").openSync("estudio.log", "a");
spawn(process.execPath, ["servidor.mjs"], { detached: true, stdio: ["ignore", log, log] }).unref();'
url="http://localhost:$(node -p 'require("./config.json").puerto')"
for i in {1..40}; do
  curl -s -m 1 -o /dev/null "$url/api/inicio" && { open "$url"; echo "Estudio abierto en $url. Puedes cerrar esta ventana."; exit 0; }
  sleep 0.25
done
echo "No pude abrir el estudio. Esto dice el registro:"; tail -20 estudio.log
