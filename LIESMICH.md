# 🎄 Christbaum-Express

Eine kleine Webapp für den Mac Mini. Man scannt einen QR-Code und bekommt auf dem Handy
eine große, einfache Seite:

- **Programmwahl wie ein Karussell**: nach links und rechts wischen, auf das Schild in der
  Mitte tippen. Ein Schild am Rand wird beim Tippen nur in die Mitte geholt – gestartet wird
  nie aus Versehen. Nach dem Neuladen steht immer die Weihnachtsfahrt in der Mitte.
  - **Weihnachtsfahrt** · „Musik und Stimmen von deinem Gerät“ (ca. 4 Min.)
  - **Kurze Runde** · „mit Musik von deinem Gerät“ – eigenes kurzes Lied aus
    `public/musik/kurz/` (ca. 1½ Min.). Eine ruhige Fahrt: Tempo im Hauptteil 22 %
    (Einrichtung: „Kurze Runde: Tempo“).
  - **Kurze Runde** · „Musik aus der Märklin CS3“ – dieselbe Runde, das Lied kommt aus der
    Central Station. Dieses Schild erscheint nur, wenn in der Einrichtung ein CS3-Ereignis für
    die Kurze Runde eingetragen ist (danach die Seite auf dem Handy einmal neu laden).
  - **Weihnachtsfahrt** · „Musik aus der Märklin CS3“ – dieselbe Fahrt mit Stimmen vom Handy;
    das Lied kommt aus dem Lautsprecher der Central Station (ca. 4 Min., siehe unten)
  - **Hintergrund** · „ganz langsam, nur Licht, ohne Ton“ – Tempo 20 % (Einrichtung:
    „Hintergrund: Tempo“), Spitzen-, Führerstands- und Triebwerksbeleuchtung an, kein Lokgeräusch
    (auch kein Feuerknistern), keine Musik, keine Stimmen. Fährt 4 Stunden (Einrichtung:
    „Hintergrund-Modus: Stunden“), dann hält der Zug sanft an; „Anhalten“ jederzeit.
    Per Kurzbefehl: `…/api/start?art=hintergrund`.
  - **Hintergrund** · „Schnee und Wind aus der Märklin CS3“ – dieselbe Fahrt, dazu spielt die
    Central Station leise Schneesturm mit Glöckchen. Ist der Klang zu Ende, startet die App ihn
    von vorn, bis die Fahrt endet. Schild nur, wenn in der Einrichtung ein Ereignis dafür
    eingetragen ist (`…/api/start?art=hintergrundcs3`).
  - **Selbst fahren** – Losfahren mit Anheiz-Programm, sechs Tempostufen,
    „Fahrt beenden“ macht alles aus. Ohne Musik. Der Knopf **„Geräusche aus“** lässt alle
    Lokgeräusche verstummen, auch das Knistern der Feuerbüchse (Licht und Rauch bleiben an, Glocke
    und Pfiff verschwinden); **„Geräusche an“** schaltet Betriebsgeräusch und Feuer wieder ein – die Lok spielt dann selbst,
    was zur Fahrt passt.

  Der Ablauf läuft auf dem Mac (kein CS3-Ereignis). Während der Fahrt steht statt des
  Karussells **„Anhalten“** (bzw. **„Fahrt beenden“**) da.
- **Glocke**, **Pfeife**, **Dampf & Geräusch**: Funktionen der Lok, jederzeit nutzbar.
- **Musik**: Das Handy spielt Weihnachtsmusik, sobald die Fahrt startet, und blendet sie am
  Ende aus. Mit dem Musik-Knopf lässt sie sich auch einzeln an- und ausschalten.

Alle Handys sehen denselben Stand: Startet jemand die Fahrt, zeigen auch die anderen Handys
„Anhalten“ und den Fortschritt.

## Installation auf dem Mac Mini (einmalig, etwa 5 Minuten)

1. Node.js musst du nicht installieren, das Skript holt es selbst.
2. Diesen Ordner an einen festen Ort legen, z. B. `~/christbaum-express`.
3. **`installieren.command` doppelklicken.** Falls macOS warnt: Rechtsklick → „Öffnen“.
   Das Skript startet den Server und trägt ihn in den Autostart ein. Er läuft weiter,
   auch nach einem Neustart, solange dein Benutzer angemeldet ist.
   Fragt die macOS-Firewall, ob „node“ eingehende Verbindungen annehmen darf: **Erlauben**.
4. Im Browser öffnet sich **http://localhost:8080/einrichtung**:
   - Die CS3-Adresse `192.168.5.124` ist schon eingetragen.
   - **„Loks holen“** → deine Lok wählen → **Speichern**.
   - Bei den **Funktionen** die richtigen Nummern eintragen (F0 Licht, F1 Geräusch usw.
     unterscheiden sich je nach Lok; in der CS3 im Lok-Menü nachsehen) und mit „an“/„aus“
     ausprobieren → **Speichern**.
   - Tempo und Fahrzeit einstellen und die **Probefahrt** starten.
5. **http://localhost:8080/qr** öffnen, ausdrucken und neben den Baum stellen.

### Damit es zuverlässig läuft

- **Feste IP für den Mac Mini:** Der QR-Code enthält die IP-Adresse des Macs. Gib dem Mac
  im Router eine feste Adresse (bei der Fritzbox: Heimnetz → Netzwerk → Gerät →
  „Immer die gleiche IPv4-Adresse zuweisen“). Dasselbe empfiehlt sich für die CS3.
- **Ruhezustand aus:** Systemeinstellungen → Energie → „Automatischen Ruhezustand
  verhindern …“ einschalten.
- Die Handys müssen im **WLAN zu Hause** sein, nicht im Mobilfunk.

## Eigene Musik

Einfach MP3- oder M4A-Dateien in den Ordner `public/musik/` legen. Dann spielt das Handy
zufällig eine davon statt des mitgelieferten „Jingle Bells“. Ein Neustart ist nicht nötig,
die Seite muss nur neu geladen werden.
Mitgeliefert ist `public/klang/jingle-bells.wav`: „Jingle Bells“ (1857, gemeinfrei) als
Glockenspiel mit Schlittenglöckchen, selbst erzeugt mit `tools/musik-erzeugen.js`.

## Musik aus der Märklin CS3 (Weihnachtsfahrt und Kurze Runde)

Beim zweiten Schild **„Weihnachtsfahrt · Musik aus der Märklin CS3“** startet der Server auf der CS3 das Ereignis
**„Sound Weihnachten“** (spielt `christbaum.wav`). Beim Anhalten und am Ende der Fahrt wird es
wieder angehalten. Die Handys spielen dabei nur Stimmen und Wind.

- Nummer des Ereignisses: Einrichtung → Central Station → „Ereignis für die Weihnachtsfahrt mit Musik aus der CS3“
  (Vorgabe `1`, leer = aus). Dort gibt es auch „Lied an“ / „Lied aus“ zum Ausprobieren.
- Technik: wie die CS3-WebApp per socket.io (`automatic_data`, Start mit `state: start`,
  Anhalten mit „alle Ereignisse abbrechen“, damit das Lied beim nächsten Mal von vorn beginnt),
  nachgebaut ohne npm in `lib/cs3ereignis.js`.
- **Kurze Runde aus der CS3:** auf der CS3 ein zweites Ereignis anlegen (Handbetrieb, spielt
  das kurze Lied als WAV), seine Nummer in der Einrichtung bei „Ereignis für die Kurze Runde mit
  Musik aus der CS3“ eintragen. Dann gibt es das Schild „Kurze Runde · Musik aus der Märklin CS3“
  zusätzlich zur Kurzen Runde mit Musik vom Handy. Leer = dieses Schild gibt es nicht. Nummer herausfinden:
  `node tools/cs3-ereignis.js` listet alle Ereignisse mit Nummer.
- **Schnee und Wind:** Klangdatei `schnee-und-wind.wav` (4:50 Min., aus `public/klaenge/wind.mp3`
  und `gloeckchen.mp3` gemischt) auf den USB-Stick nach `cs3/wav/`, an der CS3 ein Ereignis
  „Schnee und Wind“ (Handbetrieb) damit anlegen, Nummer in der Einrichtung eintragen.
- Im Terminal testen:
  `node tools/cs3-ereignis.js` (nur nachsehen), `… start 1`, `… stopp 1`, `… abbrechen 1`.
- Neues Lied für die CS3: WAV, 44,1 kHz, Stereo, auf dem USB-Stick unter `cs3/wav/`:
  `afconvert -f WAVE -d LEI16@44100 -c 2 lied.mp3 ~/Desktop/christbaum.wav`
  Import nur am Gerät: Ereignis bearbeiten → „Sound“ → USB → wav → Datei auf „CS3“ ziehen.

## Lichtstimmung mit Philips Hue

In der Einrichtung unter **7 · Lichtstimmung**: „Bridge suchen“ (oder die IP aus der Hue-App eintragen),
„Hue verbinden“ und innerhalb von 40 Sekunden den runden Knopf auf der Bridge drücken. Dann
„Lampen holen“, die gewünschten Lampen anhaken, „Lichtstimmung an“ anhaken und **Speichern**.
Bei jeder Fahrt werden diese Lampen in 5 Sekunden zu warmem Kerzenlicht gedimmt und flackern wie Kerzen (neuere Hue-Lampen mit eingebautem Kerzeneffekt, in der Liste mit 🕯️ markiert);
bei Ankunft, Anhalten oder „Fahrt beenden“ leuchten sie in 3 Sekunden wieder genau wie vorher.
Es machen nur Lampen mit, die beim Start leuchten – die Lichtstimmung schaltet nie eine Lampe ein oder aus. Apple Home bleibt unberührt. Ist die Bridge nicht erreichbar, fährt der Zug trotzdem.

## Technik

- Reines Node.js, **keine weiteren Abhängigkeiten**, kein `npm install`.
- Steuerung über das Märklin CS2/CS3-CAN-Protokoll per TCP, Port 15731
  (Gleisstrom, Tempo, Richtung, Funktionen). Die Lokliste kommt von der CS3 selbst.
- Einstellungen stehen in `einstellungen.json` (wird von der Einrichtungsseite geschrieben).
- Protokoll des Servers: `protokoll/server.log`.
- Seiten: `/` (Handy), `/einrichtung`, `/qr`.

### Eigener Ablauf (für Bastler)

Statt der Einstellungen unter „Die Fahrt“ kann man in `einstellungen.json` einen eigenen
Ablauf angeben. Dafür `"ablauf"` von `null` auf eine Liste setzen und den Server neu starten
(`deinstallieren.command`, dann `installieren.command`):

```json
"ablauf": [
  { "tue": "strom_an" },
  { "tue": "funktion", "f": "licht", "an": true, "text": "Licht an!" },
  { "tue": "tippen", "f": "pfeife", "text": "Tschu-tschuuu!" },
  { "tue": "richtung", "wert": "vor" },
  { "tue": "tempo", "prozent": 40, "sek": 5, "text": "Abfahrt!" },
  { "tue": "warten", "sek": 30, "text": "Der Zug fährt um den Christbaum" },
  { "tue": "tippen", "f": 5, "text": "Bahnhofsansage" },
  { "tue": "tempo", "prozent": 0, "sek": 5, "text": "Der Zug hält an …" }
]
```

`f` ist ein Name aus `funktionen` (licht, geraeusch, pfeife, glocke) oder direkt eine
Funktionsnummer. `text` erscheint groß auf den Handys.

### Ohne Anlage ausprobieren

```bash
node tools/schein-cs3.js
```

```bash
CS3_HOST=127.0.0.1 node server.js
```

Die gespielte CS3 gibt jeden Befehl lesbar aus.

## Auf einem Raspberry Pi statt auf dem Mac

Geht genauso (Pi 3, 4 oder 5 mit Raspberry Pi OS, im selben Netz wie die CS3):

1. Den Ordner `christbaum-express` auf den Pi kopieren, z. B. vom Mac aus:
   `rsync -a --exclude 'node-v*' --exclude protokoll ~/christbaum-express pi@raspberrypi.local:`
   (`pi` und `raspberrypi` durch deinen Benutzer- und Gerätenamen ersetzen)
2. Auf dem Pi: `bash ~/christbaum-express/installieren-raspberry.sh`
3. Das Skript zeigt am Ende die Adressen für Einrichtung und QR-Code an.

Läuft die App vorher schon auf dem Mac, dort `deinstallieren.command` ausführen und den
QR-Code neu drucken – er enthält dann die Adresse des Pi. Gib auch dem Pi im Router eine
feste IP-Adresse.

## Mit Siri oder Apple Home starten

Die Fahrt lässt sich über das Heimnetz starten – damit geht alles, was einen
Kurzbefehl ausführen kann.

**Kurzbefehl anlegen** (App „Kurzbefehle“ auf dem iPhone):

1. Neuer Kurzbefehl → Aktion **„Inhalte von URL abrufen“**.
2. URL: `http://ADRESSE-DES-MAC:8080/api/start` (die Adresse steht auf dem QR-Code).
3. Auf den Pfeil bei der Aktion tippen → **Methode: POST**.
4. Den Kurzbefehl **„Christbaum-Express“** nennen.

Dann reicht „Hey Siri, Christbaum-Express“ – auch am HomePod (dort muss
„Persönliche Anfragen“ für dein iPhone eingeschaltet sein).

**Ein bestimmtes Programm:** `…/api/start?art=kurz` (oder `weihnachtsfahrt`, `kurzcs3`, `dialoge`
für die Weihnachtsfahrt mit Musik aus der CS3, `still`). Ohne `art` gilt, was in der Einrichtung eingestellt ist.

**Mit Verzögerung:** `…/api/start?in=30` startet die Fahrt in 30 Sekunden
(höchstens 3600). Alle Handys zeigen den Countdown, „Anhalten“ bricht ihn ab.

**Weitere Adressen** (alle mit Methode POST):

| Adresse | tut |
|---|---|
| `/api/start` | Fahrt sofort starten |
| `/api/start?in=30` | Fahrt in 30 Sekunden starten |
| `/api/halt` | Fahrt oder Countdown abbrechen, Lok hält |
| `/api/knopf/glocke` | Glocke |
| `/api/knopf/pfeife` | Pfeife |
| `/api/knopf/geraeusch` | Dampf & Geräusch an/aus |

**Aus Apple Home auslösen:** In der Home-App eine Automation anlegen (z. B. „Wenn die
Christbaum-Steckdose eingeschaltet wird“ oder „Um 17 Uhr“) und als Aktion den Kurzbefehl
verwenden. Ob eine Home-Automation „Inhalte von URL abrufen“ ausführen darf, hängt von
der iOS-Version ab; geht es dort nicht, eine **persönliche Automation** in der App
„Kurzbefehle“ nehmen – die läuft auf dem iPhone und kann das immer.

## Aktualisieren

**Am einfachsten:** Auf der Handyseite oben rechts auf das kleine Zahnrad tippen → Einrichtung →
„6 · Neue Version“ → „Nach neuer Version suchen“ → „Neue Version holen“. Der Server holt die
Fassung von GitHub und startet neu (nicht während einer Fahrt). Neue Stimmen lädt nur das Skript
unten nach.

Oder im Terminal (holt die Fassung von GitHub, lädt fehlende Stimmen nach, startet neu):

    bash ~/christbaum-express/aktualisieren.command

Lied, Winterbild, Video, Stimmen und Einstellungen bleiben dabei erhalten –
sie stehen in `.gitignore` und werden nie überschrieben. Ohne GitHub-Verbindung nimmt das
Skript wie früher das neueste `christbaum-express*.zip` aus „Downloads“.

## Umziehen oder sichern

Auf dem alten Mac im Terminal:

    bash ~/christbaum-express/einpacken.command

Das legt `christbaum-express-komplett.zip` auf den Schreibtisch – mit Programm,
Stimmen, Musik, Klängen, Winterbild, Video und Einstellungen. Die Datei auf den
neuen Mac bringen (AirDrop, USB-Stick) und dort in „Downloads“ legen, dann:

    ditto -x -k ~/Downloads/christbaum-express-komplett.zip ~ && bash ~/christbaum-express/installieren.command

Danach auf dem alten Mac `deinstallieren.command` ausführen, damit nicht zwei
Server gleichzeitig die Eisenbahn steuern. Der QR-Code ändert sich mit dem neuen
Mac – auf der Einrichtungsseite neu ausdrucken.
