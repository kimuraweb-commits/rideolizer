#!/bin/bash
# SSH tunnel: 127.0.0.1:3307 → wh06.rackhost.hu MySQL
# Jelszó: SSH_PASSWORD env, .env.local, vagy interaktív prompt
set -e
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
source scripts/load-tunnel-env.sh

PORT=3307
PIDFILE=".mysql-tunnel.pid"
USER="${RACKHOST_SSH_USER:-c6675velonizer}"
HOST="${RACKHOST_SSH_HOST:-wh06.rackhost.hu}"

if nc -z 127.0.0.1 "$PORT" 2>/dev/null; then
  echo "Tunnel már fut – 127.0.0.1:$PORT"
  exit 0
fi

SSH_OPTS="-o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -o ServerAliveInterval=30 -o ServerAliveCountMax=6 -o ExitOnForwardFailure=yes"

if [ -n "${SSH_PASSWORD:-}" ]; then
  ASKPASS="$(mktemp)"
  trap 'rm -f "$ASKPASS"' EXIT
  python3 - "$ASKPASS" <<'PY'
import os, shlex, sys
path = sys.argv[1]
password = os.environ.get("SSH_PASSWORD", "")
with open(path, "w", encoding="utf-8") as fh:
    fh.write("#!/bin/sh\nprintf '%s\\n' " + shlex.quote(password) + "\n")
os.chmod(path, 0o700)
PY
  DISPLAY="${DISPLAY:-:0}" SSH_ASKPASS="$ASKPASS" SSH_ASKPASS_REQUIRE=force \
    ssh $SSH_OPTS -f -N -L "${PORT}:127.0.0.1:3306" "${USER}@${HOST}"
else
  echo "SSH jelszó szükséges (Rackhost: ${USER}@${HOST})"
  ssh $SSH_OPTS -f -N -L "${PORT}:127.0.0.1:3306" "${USER}@${HOST}"
fi

sleep 2
if nc -z 127.0.0.1 "$PORT" 2>/dev/null; then
  pgrep -f "ssh.*${PORT}:127.0.0.1:3306" | head -1 > "$PIDFILE" || true
  echo "OK – MySQL tunnel: 127.0.0.1:$PORT → ${HOST}"
else
  echo "Hiba: a tunnel nem indult el."
  exit 1
fi
