#!/bin/bash
# Telepíti a Velonizer asztali appot a felhasználó Applications mappájába.
# A web és az asztali app ugyanazt a forráskódot használja.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR="${HOME}/Applications/Velonizer.app"
MACOS="${APP_DIR}/Contents/MacOS"
RES="${APP_DIR}/Contents/Resources"

NODE_BIN="$(command -v node || true)"
NPM_BIN="$(command -v npm || true)"
if [ -z "$NODE_BIN" ] || [ -z "$NPM_BIN" ]; then
  echo "Node.js / npm nem található a PATH-ban."
  exit 1
fi

mkdir -p "$MACOS" "$RES" "${HOME}/Applications"

cat > "${APP_DIR}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Velonizer</string>
  <key>CFBundleDisplayName</key><string>Velonizer</string>
  <key>CFBundleIdentifier</key><string>com.velonizer.desktop</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleShortVersionString</key><string>1.0.0</string>
  <key>CFBundleExecutable</key><string>Velonizer</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSBluetoothAlwaysUsageDescription</key>
  <string>Az alkalmazás Bluetooth eszközökhöz (wattmérő, pulzusmérő) való csatlakozáshoz szükséges.</string>
</dict>
</plist>
EOF

cat > "${MACOS}/Velonizer" <<EOF
#!/bin/zsh
set -e
export PATH="$(dirname "$NODE_BIN"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:\$PATH"
cd "$ROOT"
exec "$ROOT/node_modules/.bin/electron" .
EOF
chmod +x "${MACOS}/Velonizer"

echo "Kész: ${APP_DIR}"
echo "Indítás: nyisd meg a Velonizer appot az Applications mappából (felhasználói)."
echo "Az app indításkor automatikusan elindítja a MySQL tunnelt és az API-t."
