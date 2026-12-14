# Übergabe an den nächsten Chat (Stand: Version 30 · 13.12.)

**Lies zuerst LIESMICH.md.** Kurzfassung:

- Node-Server ohne Abhängigkeiten (`server.js`), läuft auf dem Mac Mini 192.168.5.117:8080
  als LaunchAgent. Protokoll: `protokoll/server.log`. Muss Raspberry-Pi-tauglich bleiben.
- Märklin CS3 auf 192.168.5.124, CAN über TCP 15731 (`lib/cs3.js`). Lok BR 75 1102,
  Funktionen F0–F15 (siehe `lib/einstellungen.js`).
- Nutzerin ist u. a. Oma (93): alles groß, einfach, nichts darf aus Versehen starten.
- Musik spielen die Handys (`public/musik.js`). iOS-Lehren stehen als Kommentare dort:
  Ton nur im Tipp entsperren, nicht zweimal starten, nicht vorher auf 0 spulen.
- Hauptseite: Karussell A Weihnachtsfahrt / B Kurze Runde / C Ohne Musik (`art=dialoge`)
  / D Selbst fahren (`/api/steuerung/*`). Steuerung zusätzlich unter `/steuerung`.
- Neue Version = `STAND` in server.js hochzählen, zip bauen, auf dem Mac
  `aktualisieren.command` ausführen.

## Offen: Musik aus der CS3 („zweite Version“)

Idee: Die App schaltet bei Abfahrt eine freie Lokfunktion (F28) der BR 75 ein. In der CS3
(erweiterter Ereignis-Modus) startet ein Ereignis mit Auslöser „BR 75 F28 Ein“ und spielt
den Sound `christbaum.wav`. Dann spielen die Handys kein Lied, nur Stimmen und Wind.

- WAV muss 44,1 kHz Stereo sein, auf USB-Stick unter `cs3/wav/`.
  Am Mac: `afconvert -f WAVE -d LEI16@44100 -c 2 lied.mp3 christbaum.wav`
- Import: Ereignis bearbeiten → „Sound“ → USB → wav → Datei auf „CS3“ ziehen.
- Noch NICHT geklärt (erst an der echten CS3 testen, bevor Code geändert wird):
  1. Startet das Ereignis auch, wenn F28 per CAN von der App kommt?
  2. Lässt sich das Lied beim Anhalten stoppen (Ereignis „F28 Aus“ → „Ereignisse Halt“?)
  3. Notfalls statt F28 einen freien Magnetartikel (z. B. Adresse 300) als Auslöser nehmen.
- Code-Ansatz: neue Einstellung `funktionen.musik` (Nummer). Beim Start einschalten,
  beim Ende/Anhalten aus; wenn gesetzt, `zustand().musik = false`, damit die Handys kein
  Lied spielen. `allesAus()` schaltet F0–F31 ohnehin aus.

Der Nutzer wünscht: erst testen, dann bauen. Nichts am Code ändern ohne sein OK.
