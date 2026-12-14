#!/bin/bash
# Christbaum-Express aktualisieren – eine Zeile, sonst nichts:
#   bash ~/christbaum-express/aktualisieren.command
# Holt die neue Fassung – von GitHub (git pull), oder, wo der Ordner kein git-Projekt ist,
# aus dem neuesten christbaum-express*.zip in „Downloads“ – und startet den Server neu.
# Deine eigenen Dateien bleiben unangetastet (sie stehen in .gitignore):
#   public/musik/   (Suno-Lieder)   public/bild/   (Winterbild, Video)
#   public/klaenge/ (Stimmen)       einstellungen.json
if [ -d "$HOME/christbaum-express/.git" ]; then
  echo "Hole die neue Fassung von GitHub …"
  git -C "$HOME/christbaum-express" pull --ff-only || { echo "git pull ging nicht – siehe Meldung oben."; exit 1; }
else
  ZIP="$(ls -t "$HOME"/Downloads/christbaum-express*.zip 2>/dev/null | head -1)"
  if [ -z "$ZIP" ]; then echo "Kein christbaum-express.zip im Ordner Downloads gefunden."; exit 1; fi
  echo "Packe aus: $ZIP"
  cd "$HOME" && unzip -oq "$ZIP" || exit 1
fi
echo
echo "Stimmen (nur was fehlt):"
bash "$HOME/christbaum-express/tools/stimmen-holen.sh"
echo
B="$HOME/christbaum-express/public/bild"; M="$HOME/christbaum-express/public/musik"
# Winterbild und Lied aus „Downloads“ übernehmen, falls dort welche liegen
for f in "$HOME"/Downloads/hintergrund.jpg "$HOME"/Downloads/hintergrund.png; do [ -s "$f" ] && mv -f "$f" "$B/"; done
for f in "$HOME"/Downloads/*Heimfahrt*.mp3 "$HOME"/Downloads/*Heimfahrt*.m4a; do [ -s "$f" ] && mv -f "$f" "$M/"; done
mkdir -p "$M/kurz"
for f in "$HOME"/Downloads/*Kurze*Runde*.mp3 "$HOME"/Downloads/*Kurze*Runde*.m4a; do [ -s "$f" ] && mv -f "$f" "$M/kurz/"; done
# Schneevideo holen, falls es fehlt
if [ ! -s "$B/fahrt.mp4" ]; then
  echo "Hole das Schneevideo …"
  curl -fsLo "$B/fahrt.mp4.neu" "https://d8j0ntlcm91z4.cloudfront.net/user_3JpDGe8GMX6xjaZsPVyfqxpiMRf/hf_20261212_114241_62972b28-d3b7-4a4b-8837-d3285e224b23.mp4" \
    && mv "$B/fahrt.mp4.neu" "$B/fahrt.mp4" || { rm -f "$B/fahrt.mp4.neu"; echo "  Video konnte nicht geladen werden."; }
fi
ls "$B"/hintergrund.* >/dev/null 2>&1 && echo "  ✓ Winterbild" || echo "  – kein Winterbild (public/bild/hintergrund.png)"
[ -s "$B/fahrt.mp4" ] && echo "  ✓ Video" || echo "  – kein Video (public/bild/fahrt.mp4)"
ls "$M" | grep -qiE "\.(mp3|m4a)$" && echo "  ✓ eigene Musik" || echo "  – keine eigene Musik, es spielt Jingle Bells"
echo
bash "$HOME/christbaum-express/installieren.command"
