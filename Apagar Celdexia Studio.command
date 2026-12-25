#!/bin/zsh -l
# Doble clic para apagar el estudio.
cd "$(dirname "$0")" || exit 1
for id in $(lsof -tiTCP:$(node -p 'require("./config.json").puerto') -sTCP:LISTEN); do
  ps -o command= -p $id | grep -q "servidor.mjs" && kill $id && echo "Estudio apagado."
done
