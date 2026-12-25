#!/bin/zsh
# Arma «Avisos Celdexia.app» (la que muestra las notificaciones) y su sonido. Si ya existe, solo cambia el guion: así el Mac conserva el permiso.
set -e
cd "$(dirname "$0")/.."
APP="Avisos Celdexia.app"; T="$(mktemp -d)"
python3 -I app/sonido.py "$T/s.wav"
mkdir -p ~/Library/Sounds && afconvert -f AIFF -d BEI16 "$T/s.wav" ~/Library/Sounds/Celdexia.aiff
if [ -d "$APP" ]; then
  osacompile -o "$T/main.scpt" app/avisos.applescript
  cp "$T/main.scpt" "$APP/Contents/Resources/Scripts/main.scpt"
else
  osacompile -o "$APP" app/avisos.applescript
  P="$APP/Contents/Info.plist"
  plutil -replace CFBundleIdentifier -string co.celdexia.studio.avisos "$P"
  plutil -replace CFBundleName -string "Avisos Celdexia" "$P"
  plutil -replace LSUIElement -bool true "$P"
fi
codesign --force --sign - "$APP"
rm -rf "$T"
echo "Listo: $APP y ~/Library/Sounds/Celdexia.aiff"
