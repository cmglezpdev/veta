#!/bin/sh
# usage: ./shoot.sh   -> shots/site-desktop.png (1440 wide), shots/site-mobile.png (390 wide)
# Builds the site, serves dist/ on a throwaway static server, and screenshots it with
# reduced motion forced, so the demo terminal shows its final state.
# Headless Chrome won't go below 500px wide, so the mobile shot loads the page
# in a 390px iframe inside a 500px window and center-crops the result to 390.
set -e
cd "$(dirname "$0")"
PORT="${PORT:-4330}"
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URL="http://localhost:$PORT/"
FLAGS="--headless=new --hide-scrollbars --force-prefers-reduced-motion --virtual-time-budget=4000"

pnpm build >/dev/null 2>&1
if curl -s --max-time 1 "$URL" >/dev/null; then
  echo "shoot.sh: port $PORT is already in use; set PORT to a free one" >&2
  exit 1
fi
python3 -m http.server "$PORT" -d dist >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
tries=0
until curl -sf --max-time 1 "$URL" >/dev/null; do
  kill -0 "$SERVER" 2>/dev/null || { echo "shoot.sh: the server on port $PORT exited" >&2; exit 1; }
  tries=$((tries + 1))
  [ "$tries" -lt 50 ] || { echo "shoot.sh: the server on port $PORT was not ready after 10s" >&2; exit 1; }
  sleep 0.2
done

mkdir -p shots
"$C" $FLAGS --window-size=1440,5200 --screenshot="shots/site-desktop.png" "$URL" 2>/dev/null
W="$PWD/shots/.mobile.html"
printf '<!doctype html><style>html,body{margin:0;background:#000}iframe{border:0;width:390px;height:7000px;display:block;margin:0 auto}</style><iframe src="%s"></iframe>' "$URL" > "$W"
"$C" $FLAGS --window-size=500,7000 --screenshot="shots/site-mobile.png" "file://$W" 2>/dev/null
rm -f "$W"
sips -c 7000 390 "shots/site-mobile.png" >/dev/null
echo "shots/site-desktop.png shots/site-mobile.png"
