#!/bin/bash
# 2 percenként ellenőrzi a MySQL SSH tunnelt, és szükség esetén újraindítja.
# Használat:
#   bash scripts/watch-mysql-tunnel.sh
#   bash scripts/watch-mysql-tunnel.sh --once
set -u
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
source scripts/load-tunnel-env.sh

PORT=3307
INTERVAL="${TUNNEL_WATCH_INTERVAL:-120}"
PIDFILE=".mysql-tunnel-watch.pid"
LOGDIR="logs"
LOGFILE="$LOGDIR/mysql-tunnel-watch.log"
ONCE=0

if [ "${1:-}" = "--once" ]; then
  ONCE=1
fi

mkdir -p "$LOGDIR"

log() {
  local line
  line="$(date '+%Y-%m-%d %H:%M:%S') $*"
  echo "$line"
  echo "$line" >> "$LOGFILE"
}

tunnel_healthy() {
  python3 - "$PORT" <<'PY'
import socket, sys
port = int(sys.argv[1])
sock = socket.socket()
sock.settimeout(3)
try:
    sock.connect(("127.0.0.1", port))
    data = sock.recv(8)
    # MySQL handshake: 3 byte hossz, 1 byte seq, 1 byte protocol (10 vagy 9)
    ok = len(data) >= 5 and data[4] in (9, 10)
    raise SystemExit(0 if ok else 1)
except Exception:
    raise SystemExit(1)
finally:
    sock.close()
PY
}

stop_stale_tunnel() {
  pkill -f "ssh.*${PORT}:127.0.0.1:3306" 2>/dev/null || true
  rm -f .mysql-tunnel.pid
  sleep 1
}

restart_tunnel() {
  stop_stale_tunnel
  if bash scripts/start-mysql-tunnel.sh; then
    if tunnel_healthy; then
      log "Tunnel újraindítva, MySQL válaszol a 127.0.0.1:${PORT} címen."
      return 0
    fi
    log "A tunnel elindult, de a MySQL még nem válaszol."
    return 1
  fi
  log "A tunnel újraindítása nem sikerült."
  return 1
}

check_once() {
  if tunnel_healthy; then
    log "OK – tunnel él, MySQL válaszol."
    return 0
  fi
  log "A tunnel nem él, újraindítás."
  restart_tunnel
}

if [ "$ONCE" -eq 0 ]; then
  if [ -f "$PIDFILE" ]; then
    old="$(cat "$PIDFILE" 2>/dev/null || true)"
    if [ -n "$old" ] && kill -0 "$old" 2>/dev/null; then
      echo "A tunnel figyelő már fut (pid $old)."
      exit 0
    fi
  fi
  echo $$ > "$PIDFILE"
  trap 'rm -f "$PIDFILE"' EXIT
  log "Tunnel figyelő elindult, ${INTERVAL} másodpercenként ellenőriz."
fi

while true; do
  check_once || true
  if [ "$ONCE" -eq 1 ]; then
    tunnel_healthy
    exit $?
  fi
  sleep "$INTERVAL"
done
