#!/bin/sh
# usage: ./scripts/og.sh   -> public/og.png (1200x630), public/favicon-32.png, public/apple-touch-icon.png
# Renders og/card.html and public/favicon.svg with headless Chrome. Run it after
# changing either; commit the PNGs. Vercel never runs this.
# Serves site/ over HTTP so card.html can load the self-hosted JetBrains Mono from node_modules.
set -e
cd "$(dirname "$0")/.."
PORT="${PORT:-4331}"
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URL="http://localhost:$PORT"
FLAGS="--headless=new --hide-scrollbars --virtual-time-budget=3000"
TMP="$(mktemp -d)"

python3 -m http.server "$PORT" >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$TMP"' EXIT
until curl -sf "$URL/og/card.html" >/dev/null; do sleep 0.2; done

"$C" $FLAGS --window-size=1200,630 --screenshot="public/og.png" "$URL/og/card.html" 2>/dev/null

# Icons: render the SVG large, then downscale. The 32px one keeps the SVG's
# transparent corners; the apple one is full-bleed because iOS rounds it itself.
icon() { # $1 background, $2 output size, $3 output file
  printf '<!doctype html><style>html,body{margin:0;background:%s}img{width:512px;height:512px;display:block}</style><img src="/public/favicon.svg">' "$1" > "og/.icon.html"
  "$C" $FLAGS --default-background-color=00000000 --window-size=512,512 --screenshot="$TMP/icon.png" "$URL/og/.icon.html" 2>/dev/null
  sips -z "$2" "$2" "$TMP/icon.png" --out "$3" >/dev/null
}
icon transparent 32 public/favicon-32.png
icon '#0b1117' 180 public/apple-touch-icon.png
rm -f og/.icon.html

sips -g pixelWidth -g pixelHeight public/og.png public/favicon-32.png public/apple-touch-icon.png | grep -v '^/' | paste - - 
ls -l public/og.png public/favicon-32.png public/apple-touch-icon.png | awk '{print $5, $9}'
