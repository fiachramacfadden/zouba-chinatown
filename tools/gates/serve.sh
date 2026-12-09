#!/bin/bash
# Start or stop a local test server for the gates, shots and profilers.
#
#   tools/gates/serve.sh start    build must exist (npm run build); picks a free port, starts the
#                                 server, waits until it answers and prints the ZB_URL to use
#   tools/gates/serve.sh stop     stops the server this script started (by its PID, nothing else)
#   tools/gates/serve.sh url      prints the URL of the running test server
#
# Default environment: no Google 3D tiles, no Gemini, no speech. Nothing a test run does costs money:
#   GOOGLE_MAPS_API_KEY=  GEMINI_API_KEY=invalid  GOOGLE_PLACES_API_KEY=  ZB_NO_TTS=1
# For the few sheets that need real tiles, pass ZB_TILES_KEY=<maps key> yourself and log the session
# (see tools/cloud/README.md). The key is never written anywhere by this script.
#
#   ZB_PORT   first port to try (default 8080); the next free one is used
#   ZB_OUT    where server.pid, server.port and server.log go (default <repo>/out)
set -u
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${ZB_OUT:-$REPO/out}"
mkdir -p "$OUT"
PIDF="$OUT/server.pid"; PORTF="$OUT/server.port"
busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
case "${1:-start}" in
  start)
    if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then
      echo "already running: ZB_URL=http://localhost:$(cat "$PORTF")"; exit 0
    fi
    [ -f "$REPO/dist-server/index.js" ] && [ -f "$REPO/dist/index.html" ] || { echo "no build: run npm run build first" >&2; exit 1; }
    port="${ZB_PORT:-8080}"; n=0
    while busy "$port"; do port=$((port + 1)); n=$((n + 1)); [ $n -gt 200 ] && { echo "no free port" >&2; exit 1; }; done
    cd "$REPO"
    # the log is appended to, with a line per start: a browser error report must survive a restart
    echo "== $(date '+%Y-%m-%d %H:%M:%S') start port $port build $(grep -o 'index-[^"]*\.js' dist/index.html | head -1)" >> "$OUT/server.log"
    GOOGLE_MAPS_API_KEY="${ZB_TILES_KEY:-}" GEMINI_API_KEY=invalid GOOGLE_PLACES_API_KEY= ZB_NO_TTS=1 PORT="$port" \
      nohup node dist-server/index.js >> "$OUT/server.log" 2>&1 &
    echo $! > "$PIDF"; echo "$port" > "$PORTF"
    for i in $(seq 1 40); do
      curl -fs "http://localhost:$port/api/build" >/dev/null 2>&1 && break
      kill -0 "$(cat "$PIDF")" 2>/dev/null || { echo "server exited; see $OUT/server.log" >&2; exit 1; }
      sleep 0.5
    done
    echo "ZB_URL=http://localhost:$port"
    ;;
  stop)
    if [ -f "$PIDF" ]; then kill "$(cat "$PIDF")" 2>/dev/null; rm -f "$PIDF" "$PORTF"; echo stopped; else echo "not running"; fi
    ;;
  url)
    [ -f "$PORTF" ] && echo "http://localhost:$(cat "$PORTF")" || { echo "not running" >&2; exit 1; }
    ;;
  *) echo "usage: serve.sh start|stop|url" >&2; exit 2 ;;
esac
