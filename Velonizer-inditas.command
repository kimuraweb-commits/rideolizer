#!/bin/bash
# Dupla kattintással indítható: MySQL SSH tunnel + API + Vite frontend
cd "$(dirname "$0")"

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

load_env_var() {
  local key="$1"
  local line value
  line="$(grep -E "^${key}=" .env.local 2>/dev/null | tail -1 || true)"
  [ -z "$line" ] && return 0
  value="${line#*=}"
  value="${value%\"}"
  value="${value#\"}"
  value="${value%\'}"
  value="${value#\'}"
  export "${key}=${value}"
}

if [ -f .env.local ]; then
  load_env_var SSH_PASSWORD
  load_env_var RACKHOST_SSH_USER
  load_env_var RACKHOST_SSH_HOST
fi

echo "========================================"
echo "  Velonizer – tunnel + dev szerver"
echo "========================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "Hiba: a Node.js nem található. Telepítsd: https://nodejs.org"
  read -r -p "Nyomj Entert a bezáráshoz..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "node_modules hiányzik – npm install fut..."
  npm install || {
    echo "npm install sikertelen."
    read -r -p "Nyomj Entert a bezáráshoz..."
    exit 1
  }
fi

echo "[1/2] MySQL SSH tunnel (127.0.0.1:3307)..."
bash scripts/start-mysql-tunnel.sh || {
  echo "Tunnel indítás sikertelen."
  read -r -p "Nyomj Entert a bezáráshoz..."
  exit 1
}

echo ""
echo "[2/2] Dev szerver indítása..."
echo "      Frontend: http://localhost:5173"
echo "      API:      http://localhost:3001"
echo "      Böngésző automatikusan megnyílik, amint kész a frontend."
echo "      Leállítás: Ctrl+C"
echo ""

(
  npx wait-on http://localhost:5173 -t 120000 && open "http://localhost:5173"
) &

npm run dev

echo ""
read -r -p "Nyomj Entert a bezáráshoz..."
