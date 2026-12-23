# Christbaum-Express – Übergabe für die Weiterentwicklung (Stand: Version 72)

Diese Datei ist für alle, die am Projekt weiterarbeiten – Menschen wie KI-Assistenten.
Lies sie ganz, dann `LIESMICH.md` (Bedienung und Einrichtung).

## 1. Was das Projekt ist

Eine Webapp, mit der man per QR-Code vom Handy aus eine Märklin-Modellbahn fahren lässt –
gedacht für den Christbaum und für Menschen ohne Technik-Erfahrung: alles groß, einfach,
nichts darf aus Versehen starten.

| Was | Wo |
|---|---|
| Server (Node.js, **ohne Abhängigkeiten**, kein npm) | `server.js`, läuft auf einem Mac (LaunchAgent) oder Raspberry Pi (systemd) |
| Protokoll | `protokoll/server.log` |
| Zentrale | Märklin Central Station 2/3: CAN über TCP Port 15731 (`lib/cs3.js`), Ereignisse über die CS3-WebApp (`lib/cs3ereignis.js`) |
| Eigene Einstellungen | `einstellungen.json` (nicht im Repo) |
| Eigenes Bild, eigene Lieder, Stimmen | `public/bild/`, `public/musik/`, `public/musik/kurz/`, `public/klaenge/` (nicht im Repo) |
| Download-Links der Stimmen | `tools/stimmen-links.txt` (nicht im Repo, Vorlage: `stimmen-links.beispiel.txt`) |

Muss **Raspberry-Pi-tauglich** bleiben: kein npm, keine nativen Pakete.

Die Vorgaben in `lib/einstellungen.js` passen zu einer Dampflok mit Funktionen F0–F15
(Licht, Rauch, Geräusch, Pfeife, Glocke, Pfiff, Dampf …). F16–F31 sind frei.

## 2. Aufbau der Dateien

```
server.js              HTTP, SSE (/api/ereignisse), Ton leiser ausliefern, Range-Anfragen, Update
lib/cs3.js             CAN über TCP: go/stop, tempo, funktion, richtung, Lokliste
lib/cs3ereignis.js     CS3-Ereignisse starten/anhalten wie die WebApp (socket.io, nachgebaut)
lib/ablauf.js          Fahrt abspielen, anhalten, allesAus, Selbst fahren, Geräusche aus/an, CS3-Musik
lib/weihnachtsfahrt.js Drehbücher: weihnachtsfahrt, kurzeRunde, stilleRunde, hintergrund
lib/einstellungen.js   Vorgaben + einstellungen.json
lib/leiser.js          MP3 leiser machen über global_gain
lib/update.js          neue Version von GitHub holen (Knopf in der Einrichtung)
lib/hue.js             Lichtstimmung mit Philips Hue (lokale Hue-API v1, kein npm)
lib/macmusik.js        Lied der „Stereoanlage“-Fahrten vom Mac (afplay oder AirPlay über die Musik-App)
lib/homepod.js         Geräuschkulisse per AirPlay auf einem HomePod (Musik-App per osascript, nur Mac)
public/index.html      Hauptseite mit Karussell (app.js, musik.js, kulisse.js)
public/steuerung.*     eigene Seite /steuerung (Selbst fahren)
public/einrichtung.*   Einrichtung /einrichtung (erreichbar über das Zahnrad)
tools/                 Schein-CS3, CS3-Ereignis-Test, Stimmen holen, Musik erzeugen
aktualisieren.command  git pull (bzw. zip), Stimmen nachladen, Server neu starten
installieren*.         Ersteinrichtung Mac bzw. Raspberry Pi
```

### Wichtige Schnittstellen

| Anfrage | Wirkung |
|---|---|
| `POST /api/start?art=…` | Fahrt starten: `weihnachtsfahrt`, `kurz`, `kurzcs3`, `dialoge`, `hintergrund`, `still`, `einfach`. `?in=30` = in 30 s |
| `POST /api/halt` | sofort anhalten, danach `allesAus()` |
| `POST /api/steuerung/los`, `/stufe {stufe}`, `/ton {an}`, `/ende` | Selbst fahren |
| `POST /api/knopf/<id>` | Glocke, Pfiff (abgelehnt, solange beim Selbstfahren die Geräusche aus sind) |
| `GET /api/zustand`, `GET /api/ereignisse` (SSE) | Zustand für alle Handys |
| `GET/POST /api/update` | nach neuer Version suchen / holen und neu starten |
| `GET /api/hue/suchen`, `POST /api/hue/koppeln {ip}`, `GET /api/hue/lampen`, `POST /api/hue/probe` | Hue Bridge finden, koppeln (Knopf auf der Bridge), Lampen, 20-s-Probe |

`zustand()` liefert u. a. `laeuft, text, fortschritt, rest, ton, musik, art, cs3Musik, manuell{aktiv,stufe,phase,stufen,ton}`.
- `ton === false` → Handys spielen gar nichts (Hintergrund, stille Runde)
- `musik === false` → Handys spielen kein Lied, aber Stimmen und Wind
- `cs3Musik` → Liste der Programme, deren Lied aus einem CS3-Ereignis kommt

## 3. Die Hauptseite

Karussell: wischen, auf das **mittlere** Schild tippen (ein Schild am Rand wird nur in die
Mitte geholt). Während einer Fahrt ist das Karussell weg; es gibt nur „Anhalten“ bzw.
„Fahrt beenden“.

| Schild | `art` | Was |
|---|---|---|
| Weihnachtsfahrt | `weihnachtsfahrt` | Musik und Stimmen vom Handy, Lokgeräusche, ca. 4 Min. |
| Kurze Runde | `kurz` | eigenes kurzes Lied vom Handy (`public/musik/kurz/`), ca. 1½ Min. |
| Kurze Runde | `kurzcs3` | dieselbe Runde, Lied aus der CS3 (`cs3.musikEreignisKurz`); Schild nur, wenn eingerichtet |
| Weihnachtsfahrt | `dialoge` | Stimmen vom Handy, Lied aus der CS3 (`cs3.musikEreignis`), ca. 4 Min. |
| Hintergrund | `hintergrund` | 20 % (`fahrt.hintergrundTempo`), Licht/Führerstand/Triebwerk, kein Ton, 4 h (einstellbar) |
| Hintergrund | `hintergrundcs3` | dieselbe Fahrt, Schnee und Wind aus der CS3 (`cs3.musikEreignisHintergrund`), wiederholt sich |
| Selbst fahren | – | Anheizen, 6 Tempostufen, Glocke/Pfiff, „Geräusche aus/an“, „Fahrt beenden“ |

Schilder zwischen `<!-- nur-mit-cs3:ART -->` und `<!-- /nur-mit-cs3 -->` in `index.html` liefert
der Server nur aus, wenn für ART ein CS3-Ereignis eingerichtet ist. Die Punkte unter dem Karussell
erzeugt `app.js` passend zur Zahl der Schilder.

### Musik aus der Central Station

`Ablauf.cs3Musik(an, art)`: beim Start das Ereignis des Programms starten
(`dialoge` → `musikEreignis`, `kurzcs3` → `musikEreignisKurz`, `hintergrundcs3` → `musikEreignisHintergrund`) und die Nummer merken; beim
Anhalten und am Fahrtende genau dieses Ereignis anhalten. Technik: socket.io-Nachricht
`automatic_data` mit `{"fs":{"id":"1","state":"start"}}` – so wie die CS3-WebApp (v2.6.1).
Angehalten wird mit `{"fs":{"cancel":1}}` (alle Ereignisse abbrechen): Das stoppt den Sound und
setzt das Ereignis auf `idle`, der nächste Start beginnt von vorn. Getestet an der CS3: `"pause"`
(Stopp-Knopf) lässt es auf `halted` stehen, `{"state":"cancel"}` für ein einzelnes Ereignis wirkt nicht. Test im Terminal: `node tools/cs3-ereignis.js [start|stopp|abbrechen] 1`.

Wiederholen (`CS3_WIEDERHOLEN`, z. B. `hintergrundcs3`): alle 10 s `GET /app/api/automatics/state`;
steht das Ereignis nicht mehr auf `run`, startet die App es neu – bis die Fahrt endet.

Sounds für die CS3: WAV, 44,1 kHz, Stereo, USB-Stick unter `cs3/wav/`. Am Mac:
`afconvert -f WAVE -d LEI16@44100 -c 2 lied.mp3 lied.wav`. Import nur am Gerät:
Ereignis bearbeiten → „Sound“ → USB → wav → Datei auf „CS3“ ziehen.

## 4. Gelernt – bitte nicht wieder kaputt machen

**iPhone und Ton**
- Ton nur **im Tipp** entsperren. `audio.muted = false` außerhalb eines Tipps → iOS pausiert.
- Musik **nicht zweimal** in einem Tipp starten; **nicht** vor `play()` auf `currentTime = 0` spulen.
- Kein Web Audio – Lautstärke macht der **Server** (`lib/leiser.js`, PCM-Skalierung bei WAV).
- Glocke/Pfiff dürfen Musik und Stimmen **nicht** neu starten (`weiter()` statt `starten()`).

**Bahn**
- „Anhalten“ schaltet **alle** Funktionen F0–F31 aus, zweimal (zweiter Durchgang nach ~2 s).
  Beide Durchgänge brechen ab, sobald wieder eine Fahrt läuft – **auch beim Selbstfahren**
  (`this.laeuft || this.manuell.aktiv`), sonst geht das Licht der neuen Fahrt aus.
- Nie eine Gleisbox und eine Central Station gleichzeitig an derselben Anlage betreiben.
- Die Feuerbüchse (F6) ist bei der BR 75 nicht nur Licht, sie **knistert hörbar**. Sie gehört
  deshalb zu den Geräuschen (`GERAEUSCHE` in `lib/ablauf.js`) und bleibt im Hintergrund-Modus aus.

**Arbeitsweise**
- Neue Version: `STAND` in `server.js` hochzählen – das Handy zeigt ihn an und lädt neu.
- Testen ohne Bahn: `tools/schein-cs3.js` (nachgebaute CS3).
- Erst ohne Bahn testen, dann an der echten Anlage; Ton-Tests an der Anlage nur nach Absprache.
- Repo ist öffentlich: keine Zugangsdaten, Links mit Signatur oder persönliche Daten einchecken.
- Hue: Schlüssel und Bridge-IP stehen nur in `einstellungen.json`; die API gibt den Schlüssel nur maskiert
  heraus. Licht-Fehler werden nur protokolliert und stoppen nie eine Fahrt. Höchstens eine Änderung
  pro Sekunde je Lampe. Kerzenflackern: Lampen mit Effekt „candle“ (API v2, `hue-application-key` = Schlüssel)
  flackern selbst bei 30 %; andere nachgebaut, nur dunkler als das Kerzenlicht (bri 44–80). Vor der Fahrt wird der Zustand gemerkt und danach
  in 3 s zurückgesetzt (Helligkeit und Farbe nach `colormode`).
- Hue schaltet nie etwas ein oder aus (kein `on` im Befehl, seit Version 43): Nur Lampen, die beim Start
  leuchten, machen mit; wer während der Fahrt eine Lampe ausschaltet, dem bleibt sie aus. Grund: Ein
  Ausschalten am Ende hat Apple-Home-Automationen ausgelöst, die weitere Geräte abgeschaltet haben.

- HomePod (hinter den Zuschauern): nur bei Fahrten mit CS3-Ton (dialoge, kurzcs3, hintergrundcs3). Grundstimmung
  `public/klaenge/homepod-bett.m4a` (Kamin, Schleife), Ereignisse homepod-kauz/kinder/schlitten/glocke.m4a (jeweils
  mit Grundstimmung darin; nicht im Repo). Die Glocke kommt zur Stimme „glocken-1“ (Vorrang), andere nach Plan
  und nie überlappend. Keine Melodie: das Lied wechselt mehrmals die Tonart.
- Einrichtung „Jetzt läuft“ (GET /api/status, alle 2 s): Fahrt, CS3-Lied, Lokgeräusche, Handys, Licht, HomePod.
  Notaus „🔇 Ton aus“ (POST /api/ton-aus) gilt bis zur nächsten Fahrt.

- Jede Fahrt in drei Varianten: Ton vom Gerät (weihnachtsfahrt, kurz, hintergrund), Lied aus der CS3 (dialoge, kurzcs3,
  hintergrundcs3), Lied über AirPlay vom Mac (weihnachtsmac, kurzmac, hintergrundmac; Dateien in public/musik, …/kurz,
  …/hintergrund). Ziel des Mac-Liedes: `musik.geraete` – nur „…|computer“ → afplay (Kopfhörerausgang, HomePod läuft
  weiter), sonst Musik-App (dann ohne Geräuschkulisse). Sichtbarkeit der Schilder: `karten.<art> = false` blendet aus
  (index.html: `<!-- karte:art -->`-Blöcke). Vor jedem CS3-Lied wird „Go“ gesendet.
- Dez. 2026: Tonteil der CS3 nach Brummen/Knarzen über ein Audiokabel zur Stereoanlage ausgefallen – Audio nie direkt
  ohne Masse-Trennfilter verbinden.

## 5. Ideen für später

- Eigene Box statt Central Station: Raspberry Pi + CAN-Platine an der Märklin-Gleisbox 60116
  (zweite Mobile-Station-Buchse, 10-polig Mini-DIN), z. B. mit can2lan als CS2-Gateway.
- Lokfunktionen automatisch aus der Funktionsliste der Zentrale zuordnen (für andere Loks).


## Sichere Verbindung (HTTPS, ab Version 72)

- Safari warnt seit iOS 26 bei jeder `http://`-Seite („Diese Verbindung ist nicht sicher“). Deshalb läuft die App zusätzlich über `https://<name>.duckdns.org:8443/`.
- Name: kostenlos bei DuckDNS, zeigt auf die Heimnetz-IP des Macs (192.168.5.117). Zertifikat: Let's Encrypt mit DNS-Prüfung über die DuckDNS-Schnittstelle, eigener ACME-Client in `lib/acme.js` (nur Node-Bordmittel, läuft auch auf dem Pi). Verwaltung in `lib/sicher.js`.
- Einrichtung → System → „Sichere Verbindung (HTTPS)“: Subdomain und Token eintragen, „Zertifikat holen“. Token nur in `einstellungen.json`, Zertifikate in `zertifikat/` (beides in .gitignore).
- Erneuert sich selbst, wenn weniger als 30 Tage übrig sind (Prüfung beim Start und alle 12 Stunden), und hält die IP bei DuckDNS aktuell. Die QR-Codes nehmen automatisch die https-Adresse.
- `http://…:8080` läuft unverändert weiter (Kurzbefehle, Siri, Einrichtung am Mac).
- Test ohne Let's Encrypt: Pebble mit `ACME_VERZEICHNIS`, `ACME_CA`, `DUCKDNS_BASIS` (siehe `lib/sicher.js`).
