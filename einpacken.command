#!/bin/bash
# Christbaum-Express komplett einpacken – zum Umziehen auf einen anderen Mac oder als Sicherung.
#   bash ~/christbaum-express/einpacken.command
# Ergebnis auf dem Schreibtisch: christbaum-express-komplett.zip
# Drin ist ALLES: Programm, Stimmen, Musik, Klänge, Winterbild, Video, Einstellungen
# und (falls vorhanden) das mitgeholte Node.js. Nur die Protokolle bleiben hier.
cd "$(dirname "$0")" || exit 1
ORDNER="$(pwd)"
P="$ORDNER/public"

zaehle() { ls "$@" 2>/dev/null | wc -l | tr -d ' '; }
echo "Was eingepackt wird:"
echo "  Stimmen:      $(zaehle "$P"/klaenge/*.mp3) Dateien"
echo "  Musik:        $(zaehle "$P"/musik/*.mp3 "$P"/musik/*.m4a) Lied(er)"
echo "  Klänge:       $(zaehle "$P"/klang/*) Datei(en)"
ls "$P"/bild/hintergrund.* >/dev/null 2>&1 && echo "  Winterbild:   ✓" || echo "  Winterbild:   – fehlt"
[ -s "$P/bild/fahrt.mp4" ] && echo "  Video:        ✓" || echo "  Video:        – fehlt"
[ -f "$ORDNER/einstellungen.json" ] && echo "  Einstellungen: ✓" || echo "  Einstellungen: – (Standardwerte)"
ls -d "$ORDNER"/node-v* >/dev/null 2>&1 && echo "  Node.js:      ✓ (läuft auch ohne Internet)"
echo

TMP="$(mktemp -d)"
rsync -a --exclude 'protokoll/' --exclude '*.zip' --exclude '.DS_Store' --exclude '*.neu' \
  "$ORDNER/" "$TMP/christbaum-express/" || { echo "Kopieren fehlgeschlagen."; exit 1; }
ZIEL="$HOME/Desktop/christbaum-express-komplett.zip"
rm -f "$ZIEL"
ditto -c -k --keepParent "$TMP/christbaum-express" "$ZIEL" || { echo "Einpacken fehlgeschlagen."; exit 1; }
rm -rf "$TMP"
echo "Fertig: $ZIEL ($(du -h "$ZIEL" | cut -f1))"
echo
echo "Auf dem neuen Mac (Datei in „Downloads“ legen), im Terminal:"
echo "  ditto -x -k ~/Downloads/christbaum-express-komplett.zip ~ && bash ~/christbaum-express/installieren.command"
