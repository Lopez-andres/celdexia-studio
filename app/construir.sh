#!/bin/zsh
# Vuelve a armar «Celdexia Studio.app» (icono y ventana). La carpeta .app se conserva para no romper el Dock.
set -e
cd "$(dirname "$0")/.."
RAIZ="$PWD"; APP="/Applications/Celdexia Studio.app"; T="$(mktemp -d)"
swiftc -O -o "$T/CeldexiaStudio" app/Ventana.swift

mkdir "$T/icono.iconset"
cat > "$T/pinta.swift" <<'E'
import Cocoa
let a = CommandLine.arguments
let svg = NSImage(contentsOfFile: a[1])!
for (nombre, lado) in [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128), ("128x128@2x", 256), ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)] {
    let b = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: lado, pixelsHigh: lado, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: b)
    svg.draw(in: NSRect(x: 0, y: 0, width: lado, height: lado))
    try! b.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2] + "/icon_" + nombre + ".png"))
}
E
swift "$T/pinta.swift" "$RAIZ/app/icono-app.svg" "$T/icono.iconset"
iconutil -c icns "$T/icono.iconset" -o "$T/icono.icns"

rm -rf "$APP/Contents"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$T/CeldexiaStudio" "$APP/Contents/MacOS/"
cp "$T/icono.icns" "$APP/Contents/Resources/"
P="$APP/Contents/Info.plist"
plutil -create xml1 "$P"
for par in CFBundleIdentifier=co.celdexia.studio "CFBundleName=Celdexia Studio" CFBundleExecutable=CeldexiaStudio CFBundleIconFile=icono CFBundlePackageType=APPL CFBundleShortVersionString=3.0 LSMinimumSystemVersion=13.0 "CarpetaEstudio=$RAIZ" \
  "NSDocumentsFolderUsageDescription=El estudio guarda y lee los videos en tu carpeta Documentos." \
  "NSDesktopFolderUsageDescription=El estudio entrega los videos terminados en tu carpeta del Escritorio."; do
  plutil -insert "${par%%=*}" -string "${par#*=}" "$P"
done
plutil -insert NSHighResolutionCapable -bool true "$P"
plutil -insert NSAppTransportSecurity -json '{"NSAllowsLocalNetworking":true}' "$P"
codesign --force --sign - "$APP"
touch "$APP"
rm -rf "$T"
echo "Lista: $APP"
