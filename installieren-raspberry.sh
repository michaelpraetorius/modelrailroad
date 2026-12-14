#!/bin/bash
# Christbaum-Express auf dem Raspberry Pi einrichten (Raspberry Pi OS).
# Holt Node.js selbst, startet den Server und trägt ihn als Dienst ein,
# damit er nach jedem Einschalten von allein läuft.
#
#   bash ~/christbaum-express/installieren-raspberry.sh
set -e
cd "$(dirname "$0")"
ORDNER="$(pwd)"
BENUTZER="$(id -un)"

case "$(uname -m)" in
  aarch64) VERSION="v26.15.0"; ARCH="arm64" ;;    # Pi 3/4/5 mit 64-Bit-System
  armv7l)  VERSION="v22.24.0"; ARCH="armv7l" ;;   # 32-Bit-System
  x86_64)  VERSION="v26.15.0"; ARCH="x64" ;;
  *) echo "Dieser Raspberry Pi ($(uname -m)) wird von Node.js nicht unterstützt (Pi Zero/1). Bitte einen Pi 3, 4 oder 5 nehmen."; exit 1 ;;
esac

NODE="$ORDNER/node-$VERSION-linux-$ARCH/bin/node"
if [ ! -x "$NODE" ]; then
  echo "Hole Node.js $VERSION (einmalig, etwa 50 MB) …"
  curl -fL "https://nodejs.org/dist/$VERSION/node-$VERSION-linux-$ARCH.tar.gz" | tar xz -C "$ORDNER"
fi
echo "Node.js: $NODE ($("$NODE" --version))"

echo "Richte den Dienst ein (fragt evtl. nach dem Passwort) …"
sudo tee /etc/systemd/system/christbaum-express.service > /dev/null <<EOF
[Unit]
Description=Christbaum-Express
After=network-online.target
Wants=network-online.target

[Service]
User=$BENUTZER
WorkingDirectory=$ORDNER
ExecStart=$NODE $ORDNER/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable christbaum-express >/dev/null 2>&1
sudo systemctl restart christbaum-express
sleep 2

IP="$(hostname -I | awk '{print $1}')"
echo
echo "Fertig. Der Christbaum-Express läuft und startet ab jetzt von selbst."
echo "Einrichtung (am Handy oder Mac öffnen): http://$IP:8080/einrichtung"
echo "QR-Code zum Drucken:                     http://$IP:8080/qr"
echo "Protokoll ansehen:  journalctl -u christbaum-express -f"
