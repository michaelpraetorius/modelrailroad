#!/bin/bash
# Christbaum-Express auf dem Mac einrichten: startet den Server sofort und
# danach automatisch bei jeder Anmeldung (LaunchAgent). Doppelklick genügt.
set -e
cd "$(dirname "$0")"
ORDNER="$(pwd)"
# Von einem anderen Mac kopiert? Dann die Download-Sperre von macOS entfernen.
xattr -dr com.apple.quarantine "$ORDNER" 2>/dev/null || true
NAME="de.christbaum-express"
PLIST="$HOME/Library/LaunchAgents/$NAME.plist"

# Node.js: erst das mitgeholte im Ordner, dann ein installiertes, sonst selbst herunterladen
VERSION="v26.15.0"
ARCH="$(uname -m | sed s/x86_64/x64/)"
EIGENES="$ORDNER/node-$VERSION-darwin-$ARCH/bin/node"
NODE=""
[ -x "$EIGENES" ] && NODE="$EIGENES"
[ -z "$NODE" ] && NODE="$(command -v node || true)"
for p in /opt/homebrew/bin/node /usr/local/bin/node; do [ -z "$NODE" ] && [ -x "$p" ] && NODE="$p"; done
if [ -z "$NODE" ]; then
  echo "Hole Node.js $VERSION (einmalig, etwa 50 MB) …"
  curl -fL "https://nodejs.org/dist/$VERSION/node-$VERSION-darwin-$ARCH.tar.gz" | tar xz -C "$ORDNER"
  NODE="$EIGENES"
fi
echo "Node.js: $NODE ($("$NODE" --version))"

mkdir -p "$HOME/Library/LaunchAgents" "$ORDNER/protokoll"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$NAME</string>
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>$ORDNER/server.js</string></array>
  <key>WorkingDirectory</key><string>$ORDNER</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$ORDNER/protokoll/server.log</string>
  <key>StandardErrorPath</key><string>$ORDNER/protokoll/server.log</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/$NAME" 2>/dev/null || true
# bootout arbeitet im Hintergrund weiter: warten, bis der alte Dienst wirklich weg ist,
# sonst meldet bootstrap „Input/output error“.
for i in 1 2 3 4 5 6 7 8 9 10; do
  launchctl print "gui/$(id -u)/$NAME" >/dev/null 2>&1 || break
  sleep 1
done
launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null \
  || { sleep 2; launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null; } \
  || launchctl kickstart -k "gui/$(id -u)/$NAME"
sleep 2
echo
tail -n 8 "$ORDNER/protokoll/server.log" || true
echo
echo "Fertig. Der Christbaum-Express läuft und startet ab jetzt von selbst."
echo "Einrichtung im Browser:  http://localhost:8080/einrichtung"
echo "QR-Code zum Drucken:     http://localhost:8080/qr"
open "http://localhost:8080/einrichtung" 2>/dev/null || true
