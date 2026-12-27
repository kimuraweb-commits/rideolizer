#!/bin/bash
# Mac → Rackhost feltöltés (build + rsync)
set -e
cd "$(dirname "$0")/.."

HOST="${RACKHOST_SSH_HOST:-wh06.rackhost.hu}"
USER="${RACKHOST_SSH_USER:-c6675velonizer}"
REMOTE_DIR="${RACKHOST_REMOTE_DIR:-velonizer}"

echo "→ Build (dist/)..."
npm run build

echo "→ Feltöltés: ${USER}@${HOST}:~/${REMOTE_DIR}/"
rsync -avz --progress \
  --exclude node_modules \
  --exclude .git \
  --exclude electron \
  --exclude 'mentes/*.sql' \
  --exclude .env.local \
  --exclude .env.supabase.backup \
  ./ "${USER}@${HOST}:~/${REMOTE_DIR}/"

echo ""
echo "Kész. SSH-n a szerveren:"
echo "  cd ~/${REMOTE_DIR} && npm install --omit=dev && npx prisma generate"
echo "  curl -s http://127.0.0.1:3002/api/health"
echo "  cPanel → Node.js app → Restart"
