# 🎄 Christbaum-Express

Webapp für die Märklin-Modellbahn um den Christbaum: QR-Code scannen, auf dem Handy ein
Schild antippen – der Zug fährt, mit Musik, Stimmen und Lokgeräuschen.
Läuft auf einem Mac mini oder Raspberry Pi im Heimnetz und steuert die Central Station 3.

Ausführliche Anleitung: **[LIESMICH.md](LIESMICH.md)** · Stand der Entwicklung: [UEBERGABE.md](UEBERGABE.md)

## Erstes Einrichten mit GitHub (Mac)

```bash
git clone https://github.com/michaelpraetorius/modelrailroad.git ~/christbaum-express
bash ~/christbaum-express/installieren.command
```

## Aktualisieren

```bash
bash ~/christbaum-express/aktualisieren.command
```

Holt die neue Fassung mit `git pull` und startet den Server neu. Nicht im Projekt (siehe
`.gitignore`) und daher nie überschrieben: `einstellungen.json`, Lieder in `public/musik/`,
Winterbild und Video in `public/bild/`, Stimmen in `public/klaenge/`, das Protokoll.
