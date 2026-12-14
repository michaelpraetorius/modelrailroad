#!/bin/bash
# Holt die Stimmen (Lokführer, Heizer, Geräusche) nach public/klaenge/.
# Die Download-Links stehen NICHT im Projekt, sondern in tools/stimmen-links.txt
# (steht in .gitignore). Format: je Zeile „name link“, z. B.
#   dialog-1-1 https://…/content.mp3?…
# Vorlage: tools/stimmen-links.beispiel.txt. Links von ElevenLabs gelten nur ein paar Stunden.
HIER="$(cd "$(dirname "$0")" && pwd)"
LINKS="$HIER/stimmen-links.txt"
cd "$HIER/../public"
mkdir -p klaenge && cd klaenge
# Was schon da ist, bleibt liegen: nichts wird zweimal geholt, und ein abgelaufener
# Link kann eine vorhandene Datei nie überschreiben.
FEHLT=0
hole() {
  if [ -s "$1.mp3" ]; then echo "  ✓ $1 (schon da)"; return; fi
  if curl -fsSL -o "$1.mp3.neu" "$2" && [ -s "$1.mp3.neu" ]; then mv "$1.mp3.neu" "$1.mp3"; echo "  ✓ $1"
  else rm -f "$1.mp3.neu"; echo "  ✗ $1 – Link abgelaufen, bitte einen neuen in tools/stimmen-links.txt eintragen"; FEHLT=$((FEHLT+1)); fi
}
if [ -f "$LINKS" ]; then
  while read -r name link; do
    case "$name" in ''|\#*) continue ;; esac
    hole "$name" "$link"
  done < "$LINKS"
else
  echo "  – keine Linkliste (tools/stimmen-links.txt) – vorhandene Stimmen bleiben, wie sie sind"
fi
echo "Stimmen und Geräusche: $(ls *.mp3 2>/dev/null | wc -l | tr -d ' ') in $(pwd)"
[ "$FEHLT" -gt 0 ] && echo "Es fehlen $FEHLT." || true
