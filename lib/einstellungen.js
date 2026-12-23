'use strict';
// Einstellungen: Vorgaben hier, eigene Werte in einstellungen.json (wird von der
// Einrichtungsseite geschrieben und überlebt jedes Update).

const fs = require('fs');
const path = require('path');

const DATEI = path.join(__dirname, '..', 'einstellungen.json');

const VORGABEN = {
  port: 8080,
  // Sichere Verbindung (HTTPS) mit kostenlosem Namen bei DuckDNS und Zertifikat von Let's Encrypt.
  // Der Token bleibt nur in einstellungen.json auf diesem Rechner.
  sicher: { an: false, subdomain: '', token: '', port: 8443 },
  // musikEreignis: Nummer des CS3-Ereignisses, das bei der Weihnachtsfahrt mit Musik aus der CS3 (art=dialoge)
  // das Lied aus der Central Station spielt. Leer = aus.
  // musikEreignisKurz: dasselbe für die Kurze Runde mit CS3-Lied (art=kurzcs3). Leer = dieses Schild fehlt.
  // musikEreignisHintergrund: Schnee und Wind für den Hintergrund-Modus (wiederholt sich). Leer = Schild fehlt.
  cs3: { host: '192.168.5.124', musikEreignis: '1', musikEreignisKurz: '', musikEreignisHintergrund: '' },
  lok: { name: '', uid: null },
  // Funktionsnummern der Lok (F0, F1, …) – unter /einrichtung anpassen.
  // Vorgabe: Märklin BR 75 1102, nach der Funktionsliste der CS3. Was eine Lok nicht hat,
  // auf leer setzen – die Fahrt überspringt es dann.
  funktionen: {
    licht: 0,          // Spitzensignal
    rauch: 1,          // Rauchgenerator
    geraeusch: 2,      // Betriebsgeräusch
    pfeife: 3,         // Pfeife
    fuehrerstand: 5,   // Führerstandsbeleuchtung
    feuerbuechse: 6,   // Feuerbüchse
    glocke: 7,         // Glocke
    pfiff: 8,          // kurzer Pfiff / Rangierpfiff
    dampf: 10,         // Dampf ablassen
    triebwerk: 11,     // Triebwerksbeleuchtung
    wasserpumpe: 12,   // Speisepumpe
    kohle: 13,         // Kohle schaufeln
    luftpumpe: 14,     // Luftpumpe
    schuettelrost: 15, // Schüttelrost
  },
  // Wie lange eine Geräuschfunktion beim Antippen eingeschaltet bleibt (Sekunden)
  tippDauer: 1.5,
  // Die große Fahrt, die mit „Abfahrt“ startet
  fahrt: {
    art: 'weihnachtsfahrt', // 'weihnachtsfahrt' (mit Drehbuch) oder 'einfach'
    langsam: 15,        // Prozent: Anfahren, langsame Runde, Einfahrt
    gemuetlich: 30,     // Prozent: gemütliche Fahrt (höchstens 60)
    rundeSek: 40,       // Sekunden für die langsame Runde
    gemuetlichSek: 60,  // Sekunden gemütliche Fahrt
    anheizen: true,     // Anheizen im Lokschuppen vor der Abfahrt
    betriebsende: true, // Feierabend nach der Ankunft
    hintergrundStunden: 4, // Hintergrund-Modus: so lange fährt der Zug, dann hält er an
    hintergrundTempo: 20, // Prozent: Tempo im Hintergrund-Modus
    kurzTempo: 22,      // Prozent: Tempo der Kurzen Runde im Hauptteil (Anfahren/Einfahrt mit „Langsam“)
    // für die einfache Fahrt:
    tempo: 35,          // Prozent der Höchstgeschwindigkeit
    dauer: 60,          // Sekunden in voller Fahrt
    anfahren: 5,        // Sekunden zum Anfahren und Bremsen
    richtung: 'egal',   // 'vor', 'zurueck' oder 'egal'
    lichtAn: true,
    geraeuschAn: true,
    rauchAn: true,      // Rauchgenerator zusammen mit dem Fahrgeräusch
    pfeifeAmAnfang: true,
    pfeifeAmEnde: true,
    glockeAlle: 20,     // Sekunden; 0 = keine Glocke während der Fahrt
  },
  // Die Knöpfe auf dem Telefon (Reihenfolge = Reihenfolge auf dem Bildschirm)
  knoepfe: [
    { id: 'glocke', text: 'Glocke', symbol: '🔔', funktion: 'glocke', art: 'tippen' },
    { id: 'pfeife', text: 'Pfiff', symbol: '📯', funktion: 'pfeife', art: 'tippen' },
  ],
  // Lichtstimmung mit Philips Hue: Bridge-IP und Schlüssel kommen von „Hue verbinden“ in der
  // Einrichtung und stehen nur in einstellungen.json (nicht im Repo). lampen = Hue-Lampen-IDs.
  hue: { an: false, ip: '', schluessel: '', lampen: [] },
  homepod: { an: false, geraete: [], lautstaerke: 15 },
  // Lied der Fahrten „über die Stereoanlage“: aus der CS3 oder vom Mac (Kopfhörerausgang/AirPlay)
  musik: { geraete: [], lautstaerke: 50 },
  // Nach der Fahrt: Playlist aus der Musik-App im Zufallsmodus (Lautstärke wie vorher)
  nachher: { an: false, playlist: '', geraete: [] },
  // Welche Schilder die Handys sehen (false = ausgeblendet)
  karten: {},
  // Optional: eigener Ablauf statt des aus „fahrt“ erzeugten (siehe LIESMICH.md)
  ablauf: null,
};

function istObjekt(v) { return v && typeof v === 'object' && !Array.isArray(v); }

function mischen(basis, eigen) {
  if (!istObjekt(eigen)) return eigen === undefined ? basis : eigen;
  const out = { ...basis };
  for (const [k, v] of Object.entries(eigen)) out[k] = istObjekt(basis[k]) ? mischen(basis[k], v) : v;
  return out;
}

function laden() {
  let eigen = {};
  try {
    eigen = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.log('[einstellungen] einstellungen.json unlesbar:', e.message);
  }
  return mischen(VORGABEN, altlasten(eigen));
}

// Werte, die frühere Fassungen als Vorgabe mitgespeichert haben, wieder auf die
// aktuelle Vorgabe zurückführen.
const ALTE_KNOEPFE = JSON.stringify([
  { id: 'glocke', text: 'Glocke', symbol: '🔔', funktion: 'glocke', art: 'tippen' },
  { id: 'pfeife', text: 'Pfeife', symbol: '🚂', funktion: 'pfeife', art: 'tippen' },
  { id: 'geraeusch', text: 'Dampf & Geräusch', symbol: '💨', funktion: 'geraeusch', art: 'schalten' },
]);
const ALTE_KNOEPFE_2 = JSON.stringify([
  { id: 'glocke', text: 'Glocke', symbol: '🔔', funktion: 'glocke', art: 'tippen' },
  { id: 'pfeife', text: 'Pfeife', symbol: '🚂', funktion: 'pfeife', art: 'tippen' },
  { id: 'geraeusch', text: 'Dampf & Geräusch', symbol: '💨', funktion: ['geraeusch', 'rauch'], art: 'schalten' },
]);
function altlasten(eigen) {
  const e = { ...eigen };
  if (e.knoepfe && [ALTE_KNOEPFE, ALTE_KNOEPFE_2].includes(JSON.stringify(e.knoepfe))) delete e.knoepfe;
  const f = e.funktionen;
  if (f && f.licht === 0 && f.geraeusch === 1 && f.pfeife === 2 && f.glocke === 3 && f.rauch === undefined) delete e.funktionen;
  // Belegung der ersten BR-75-Fassung (nur fünf Funktionen) → volle Liste übernehmen
  if (e.funktionen && JSON.stringify(e.funktionen) === JSON.stringify({ licht: 0, rauch: 1, geraeusch: 2, pfeife: 3, glocke: 7 })) delete e.funktionen;
  return e;
}

// Nur speichern, was von der Vorgabe abweicht – so wirken spätere Verbesserungen
// der Vorgaben auch bei bestehenden Installationen.
function unterschied(basis, wert) {
  if (istObjekt(basis) && istObjekt(wert)) {
    const out = {};
    for (const [k, v] of Object.entries(wert)) {
      const d = unterschied(basis[k], v);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return JSON.stringify(basis) === JSON.stringify(wert) ? undefined : wert;
}

function speichern(e) {
  const tmp = DATEI + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(unterschied(VORGABEN, e) || {}, null, 2) + '\n');
  fs.renameSync(tmp, DATEI);
}

module.exports = { laden, speichern, mischen, VORGABEN };
