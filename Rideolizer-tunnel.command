#!/bin/bash
# Dupla kattintás vagy Dock: megnyitja a Terminált, és elindítja a MySQL SSH tunnelt.
set -u

resolve_self() {
  local src="$1"
  local resolved=""
  resolved="$(osascript -e "try
    POSIX path of ((POSIX file \"$src\") as alias)
  end try" 2>/dev/null || true)"
  if [ -n "$resolved" ] && [ -e "$resolved" ]; then
    src="$resolved"
  fi
  while [ -L "$src" ]; do
    local dir
    dir="$(cd -P "$(dirname "$src")" && pwd)"
    src="$(readlink "$src")"
    [[ "$src" != /* ]] && src="$dir/$src"
  done
  cd -P "$(dirname "$src")" && pwd
}

ROOT="$(resolve_self "$0")"
cd "$ROOT" || exit 1

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

echo "========================================"
echo "  Rideolizer – MySQL SSH tunnel"
echo "========================================"
echo ""

if [ ! -f scripts/start-mysql-tunnel.sh ]; then
  echo "Hiba: a tunnel script nem található ebben a mappában:"
  echo "  $ROOT"
  echo ""
  read -r -p "Nyomj Entert a bezáráshoz..."
  exit 1
fi

echo "[1/2] Tunnel indítása (127.0.0.1:3307)..."
if bash scripts/start-mysql-tunnel.sh; then
  echo ""
else
  echo ""
  echo "A tunnel indítása nem sikerült."
  echo ""
  read -r -p "Nyomj Entert a bezáráshoz..."
  exit 1
fi

if [ -f scripts/watch-mysql-tunnel.sh ]; then
  echo "[2/2] Figyelő: 2 percenként ellenőrzi a kapcsolatot."
  echo "      A Terminál ablaka maradjon nyitva, amíg a figyelő fusson."
  echo "      Leállítás: Ctrl+C  (a tunnel ettől még futhat tovább)"
  echo ""
  bash scripts/watch-mysql-tunnel.sh
  watch_status=$?
  echo ""
  if [ "$watch_status" -eq 0 ]; then
    echo "A figyelő már egy másik ablakban fut."
    if [ -f logs/mysql-tunnel-watch.log ]; then
      echo "Utolsó naplóbejegyzések:"
      tail -n 8 logs/mysql-tunnel-watch.log
    fi
  else
    echo "A figyelő leállt."
  fi
else
  echo "[2/2] A tunnel elindult."
fi

echo ""
read -r -p "Nyomj Entert a bezáráshoz..."
