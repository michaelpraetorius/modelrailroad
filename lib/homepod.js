'use strict';
// HomePods: Der Mac mini schickt während der Fahrten mit Ton aus der CS3 eine leise Geräusch-
// kulisse per AirPlay an ausgewählte HomePods (hinter den Zuschauern): Kaminknistern, dazu
// Waldkauz, Kinderlachen, Pferdeschlitten und – wenn der Lokführer sie hört – eine Kirchenglocke
// in der Ferne. Nur Geräusche, keine Melodie (das Lied kommt aus der CS3). Dafür steuert er die Musik-App per AppleScript (osascript). Nur auf dem Mac; auf dem
// Raspberry Pi ist die Funktion einfach aus.
//
// Grundsätze wie beim Licht: Ein Fehler hier stoppt nie eine Fahrt. Vorher wird gemerkt, wohin
// die Musik-App spielte und wie laut – danach wird genau das zurückgestellt.

const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const ORDNER = path.join(__dirname, '..', 'public', 'klaenge');
const datei = (name) => path.join(ORDNER, `homepod-${name}.m4a`);
// Grundstimmung (läuft in Schleife): leises Kaminknistern
const BETT = datei('bett');
// Ereignisse: jede Datei enthält die Grundstimmung UND das Geräusch, beginnt und endet mit
// der Grundstimmung – so ist der Wechsel kaum zu hören. Länge in Sekunden.
const EREIGNISSE = { kauz: 20, kinder: 20, schlitten: 26, glocke: 24 };
// Wann was kommt (Anteil der Fahrt). Die Glocke kommt, wenn der Lokführer sie hört.
const PLAN = {
  dialoge: [['kauz', 0.18], ['kinder', 0.5], ['schlitten', 0.68]],
  kurzcs3: [['kauz', 0.15], ['schlitten', 0.5]],
};
PLAN.weihnachtsmac = PLAN.dialoge;
PLAN.kurzmac = PLAN.kurzcs3;
// alle Fahrten mit Lied über die Stereoanlage – aus der CS3 oder vom Mac
const MIT_HOMEPOD = ['dialoge', 'kurzcs3', 'hintergrundcs3', 'weihnachtsmac', 'kurzmac', 'hintergrundmac'];
const NAMEN = { bett: 'Kaminknistern', kauz: 'Waldkauz', kinder: 'Kinderlachen', schlitten: 'Pferdeschlitten', glocke: 'Kirchenglocke' };

const AUF_DEM_MAC = process.platform === 'darwin';

function log(text) {
  console.log(`[homepod] ${new Date().toLocaleTimeString('de-DE')} ${text}`);
}

// AppleScript ausführen; Argumente gehen als argv hinein (keine Anführungszeichen-Probleme)
function skript(text, argumente = [], ms = 15000) {
  return new Promise((ok, nein) => {
    if (!AUF_DEM_MAC) return nein(new Error('HomePods gehen nur auf dem Mac'));
    execFile('osascript', ['-e', text, ...argumente.map(String)], { timeout: ms }, (fehler, aus, err) => {
      if (fehler) {
        const text = String(err || '').trim();
        if (fehler.killed || /-1712/.test(text)) return nein(new Error('Der Mac fragt wahrscheinlich gerade, ob „node“ die Musik-App steuern darf – bitte am Mac auf „Erlauben“ klicken und noch einmal versuchen'));
        if (/-1743|not allowed|nicht erlaubt/i.test(text)) return nein(new Error('Der Mac erlaubt „node“ nicht, die Musik-App zu steuern: Systemeinstellungen → Datenschutz & Sicherheit → Automation → node → Musik einschalten'));
        return nein(new Error(text.replace(/^.*execution error: /, '') || `osascript Fehler ${fehler.code ?? ''}`));
      }
      ok(String(aus).replace(/\r?\n$/, '')); // nur das letzte Zeilenende weg – leere erste Zeile ist eine Angabe!
    });
  });
}

// Alle AirPlay-Lautsprecher, die die Musik-App gerade sieht
async function geraete() {
  const aus = await skript(`
    tell application "Music"
      set namen to {}
      repeat with d in AirPlay devices
        set end of namen to ((name of d) & tab & (kind of d as text) & tab & (available of d as text))
      end repeat
      set AppleScript's text item delimiters to linefeed
      return namen as text
    end tell`);
  return aus.split('\n').filter(Boolean).map((z) => {
    const [name, art, da] = z.split('\t');
    return { name, art, erreichbar: da === 'true' };
  });
}

// Merkt Ausgabe + Lautstärken, schaltet auf die HomePods um und spielt die Datei
const STARTEN = `
on run argv
  set datei to item 1 of argv
  set laut to (item 2 of argv) as integer
  set wiederholen to item 3 of argv
  set namen to items 4 thru -1 of argv
  set datei to (POSIX file datei) as alias
  tell application "Music"
    set vorher to {}
    repeat with d in (current AirPlay devices)
      set end of vorher to ((name of d) & "|" & (kind of d as text))
    end repeat
    set ziel to {}
    set lautVorher to {}
    repeat with d in AirPlay devices
      set schluessel to ((name of d) & "|" & (kind of d as text))
      if ((namen contains schluessel) or (namen contains (name of d))) and (available of d) then
        set end of ziel to (contents of d)
        set end of lautVorher to (schluessel & "=" & (sound volume of d))
      end if
    end repeat
    if (count of ziel) is 0 then error "Keiner der gewählten HomePods ist gerade erreichbar"
    set wiederVorher to (song repeat as text)
    set gesamtVorher to sound volume
try
        set current AirPlay devices to ziel
      end try
      delay 1
      -- Jeden gewählten Lautsprecher noch einmal einzeln prüfen und zuschalten, falls er fehlt
      -- (nach Updates oder getrennten Stereopaaren nimmt macOS nicht immer alle auf einmal)
      repeat with d in AirPlay devices
        if ((namen contains ((name of d) & "|" & (kind of d as text))) or (namen contains (name of d))) and (available of d) then
          try
            if not (selected of d) then set selected of d to true
          end try
        end if
      end repeat
    repeat with d in ziel
      try
        set sound volume of d to laut
      end try
    end repeat
    if wiederholen is "ja" then
      set song repeat to one
    else
      set song repeat to off
    end if
    play datei
    set AppleScript's text item delimiters to "|"
    return "A:" & (vorher as text) & linefeed & "L:" & (lautVorher as text) & linefeed & "W:" & wiederVorher & linefeed & "G:" & gesamtVorher
  end tell
end run`;

// Nur die Datei wechseln (Ausgabe bleibt)
const WECHSELN = `
on run argv
  set datei to (POSIX file (item 1 of argv)) as alias
  tell application "Music"
    if (item 2 of argv) is "ja" then
      set song repeat to one
    else
      set song repeat to off
    end if
    play datei
  end tell
end run`;

// Anhalten und alles zurückstellen
const ZURUECK = `
on run argv
  set ausgabe to item 1 of argv
  set lautListe to item 2 of argv
  set wiederVorher to item 3 of argv
  set gesamtVorher to (item 4 of argv) as integer
  set AppleScript's text item delimiters to "|"
  set namen to text items of ausgabe
  set laute to text items of lautListe
  tell application "Music"
    stop
    repeat with z in laute
      set AppleScript's text item delimiters to "="
      set teile to text items of (z as text)
      if (count of teile) is 2 then
        repeat with d in AirPlay devices
          if ((name of d) & "|" & (kind of d as text)) is (item 1 of teile) then
            try
              set sound volume of d to ((item 2 of teile) as integer)
            end try
          end if
        end repeat
      end if
    end repeat
    set ziel to {}
    repeat with d in AirPlay devices
      if (namen contains ((name of d) & "|" & (kind of d as text))) and (available of d) then set end of ziel to (contents of d)
    end repeat
    if (count of ziel) is 0 then
      repeat with d in AirPlay devices
        if (kind of d as text) is "computer" then set end of ziel to (contents of d)
      end repeat
    end if
    if (count of ziel) > 0 then
      try
        set current AirPlay devices to ziel
      end try
      delay 1
      -- Jeden gewählten Lautsprecher noch einmal einzeln prüfen und zuschalten, falls er fehlt
      -- (nach Updates oder getrennten Stereopaaren nimmt macOS nicht immer alle auf einmal)
      repeat with d in AirPlay devices
        if ((namen contains ((name of d) & "|" & (kind of d as text))) or (namen contains (name of d))) and (available of d) then
          try
            if not (selected of d) then set selected of d to true
          end try
        end if
      end repeat
    end if
    set sound volume to gesamtVorher
    if wiederVorher is "one" then
      set song repeat to one
    else if wiederVorher is "all" then
      set song repeat to all
    else
      set song repeat to off
    end if
  end tell
end run`;

// Alle Playlists der Mediathek (eigene Musik und hinzugefügte Apple-Music-Playlists)
async function playlists() {
  const aus = await skript(`
    tell application "Music"
      set namen to name of every user playlist whose special kind is none
      set AppleScript's text item delimiters to linefeed
      return namen as text
    end tell`, [], 20000);
  return [...new Set(aus.split('\n').map((s) => s.trim()).filter(Boolean))];
}

// Was die Musik-App gerade tut (nur lesen): Zustand, Titel, Gesamtlautstärke, aktive Lautsprecher
async function musikJetzt() {
  const aus = await skript(`
    tell application "Music"
      set z to (player state as text)
      set t to ""
      try
        set t to (name of current track) & " – " & (artist of current track)
      end try
      set zeilen to {"Z:" & z, "T:" & t, "V:" & (sound volume as text)}
      repeat with d in (current AirPlay devices)
        set end of zeilen to ("G:" & (name of d) & "|" & (kind of d as text) & "|" & (sound volume of d as text) & "|" & (available of d as text))
      end repeat
      set AppleScript's text item delimiters to linefeed
      return zeilen as text
    end tell`, [], 15000);
  const r = { zustand: '', titel: '', lautstaerke: null, lautsprecher: [] };
  for (const z of aus.split('\n')) {
    if (z.startsWith('Z:')) r.zustand = z.slice(2).trim();
    else if (z.startsWith('T:')) r.titel = z.slice(2).trim();
    else if (z.startsWith('V:')) r.lautstaerke = Number(z.slice(2));
    else if (z.startsWith('G:')) { const [name, art, laut, da] = z.slice(2).split('|'); r.lautsprecher.push({ name, art, lautstaerke: Number(laut), erreichbar: da.trim() === 'true' }); }
  }
  return r;
}

// Playlist im Zufallsmodus auf den gewählten Lautsprechern, deren Lautstärke bleibt wie sie ist
// (also wie vor der Fahrt); die Gesamtlautstärke der Musik-App wird sanft eingeblendet.
const PLAYLIST = `
on run argv
  set liste to item 1 of argv
  set anteil to (item 2 of argv) as integer
  set namen to items 3 thru -1 of argv
  tell application "Music"
    set ziel to {}
    repeat with d in AirPlay devices
      if ((namen contains ((name of d) & "|" & (kind of d as text))) or (namen contains (name of d))) and (available of d) then set end of ziel to (contents of d)
    end repeat
    if (count of ziel) > 0 then
      try
        set current AirPlay devices to ziel
      end try
      delay 1
      -- Jeden gewählten Lautsprecher noch einmal einzeln prüfen und zuschalten, falls er fehlt
      -- (nach Updates oder getrennten Stereopaaren nimmt macOS nicht immer alle auf einmal)
      repeat with d in AirPlay devices
        if ((namen contains ((name of d) & "|" & (kind of d as text))) or (namen contains (name of d))) and (available of d) then
          try
            if not (selected of d) then set selected of d to true
          end try
        end if
      end repeat
    end if
    set ganz to sound volume
    if ganz < 30 then set ganz to 100
    set sound volume to 0
    set shuffle enabled to true
    set song repeat to all
    play playlist liste
    set ziel to (ganz * anteil / 100) as integer
    repeat with i from 1 to 10
      set sound volume to (ziel * i / 10) as integer
      delay 0.4
    end repeat
    return ganz
  end tell
end run`;

const NACHHER_NICHT = ['hintergrund', 'hintergrundcs3', 'hintergrundmac']; // nach dem Hintergrund keine Playlist

class HomePods {
  constructor(holeEinstellungen) {
    this.einst = holeEinstellungen;
    this.aktiv = false;
    this.vorher = null;
    this.uhren = [];
    this.ereignisLaeuft = false;
    this.jetzt = '';
    this.kette = Promise.resolve();
  }

  status() {
    const c = this.cfg();
    return { mac: AUF_DEM_MAC, eingerichtet: !!this.bereit(), an: c.an, aktiv: this.aktiv,
      geraete: c.geraete.map((g) => g.split('|')[0]), lautstaerke: c.lautstaerke, jetzt: this.aktiv ? this.jetzt : '' };
  }

  cfg() {
    const h = (this.einst() || {}).homepod || {};
    return {
      an: !!h.an,
      geraete: (h.geraete || []).map(String).filter(Boolean),
      lautstaerke: Math.max(5, Math.min(60, Number(h.lautstaerke) || 15)),
    };
  }

  bereit() {
    const c = this.cfg();
    return AUF_DEM_MAC && c.an && c.geraete.length && fs.existsSync(BETT) ? c : null;
  }

  fuer(art) { return MIT_HOMEPOD.includes(art); }

  uhr(fn, ms) { const u = setTimeout(fn, ms); this.uhren.push(u); return u; }

  // art: Programm, sek: Länge der Fahrt (für den Plan)
  start(art, sek) {
    const c = this.bereit();
    if (!c || this.aktiv) return;
    this.aktiv = true;
    this.ereignisLaeuft = false;
    this.kette = this.kette.then(async () => {
      if (!this.aktiv) return;
      const aus = await skript(STARTEN, [BETT, c.lautstaerke, 'ja', ...c.geraete], 20000);
      const feld = (k, sonst) => { const z = aus.split('\n').find((x) => x.startsWith(k + ':')); return z ? z.slice(k.length + 1) : sonst; };
      const ausgabe = feld('A', ''), laute = feld('L', ''), wiederholen = feld('W', 'off'), gesamt = feld('G', '100');
      this.vorher = { ausgabe, laute, wiederholen, gesamt };
      this.jetzt = NAMEN.bett;
      log(`Grundstimmung auf ${c.geraete.join(', ')} (Lautstärke ${c.lautstaerke}) – vorher: ${ausgabe || '?'}`);
    }).catch((e) => {
      log(`Start: ${e.message}`);
      return skript('tell application "Music" to if it is running then stop').catch(() => {});
    });
    // Ereignisse planen
    if (PLAN[art] && sek > 0) {
      for (const [name, anteil] of PLAN[art]) this.uhr(() => this.ereignis(name), Math.round(sek * anteil * 1000));
    } else if (art === 'hintergrundcs3' || art === 'hintergrundmac') {
      const naechstes = () => this.uhr(() => {
        const namen = Object.keys(EREIGNISSE);
        this.ereignis(namen[Math.floor(Math.random() * namen.length)]);
        naechstes();
      }, (180 + Math.random() * 240) * 1000); // alle 3–7 Minuten etwas
      naechstes();
    }
  }

  // Ein Geräusch abspielen (mit Grundstimmung darin), danach wieder nur Grundstimmung
  // vorrang: sofort, auch wenn gerade ein anderes Geräusch läuft (Kirchenglocke zur Stimme).
  // Sonst wartet ein geplantes Geräusch, bis das laufende fertig ist – nichts überlappt.
  ereignis(name, vorrang = false) {
    const f = datei(name);
    if (!this.aktiv || !EREIGNISSE[name] || !fs.existsSync(f)) return;
    if (this.ereignisLaeuft && !vorrang) { this.uhr(() => this.ereignis(name), 3000); return; }
    clearTimeout(this.zurueckUhr);
    this.ereignisLaeuft = true;
    this.kette = this.kette.then(async () => {
      if (!this.aktiv || !this.vorher) { this.ereignisLaeuft = false; return; }
      await skript(WECHSELN, [f, 'nein']);
      this.jetzt = `${NAMEN.bett} + ${NAMEN[name] || name}`;
      log(`Geräusch: ${name}`);
      clearTimeout(this.zurueckUhr);
      this.zurueckUhr = this.uhr(() => {
        this.ereignisLaeuft = false;
        if (!this.aktiv) return;
        this.jetzt = NAMEN.bett;
        this.kette = this.kette.then(() => (this.aktiv ? skript(WECHSELN, [BETT, 'ja']) : null))
          .catch((e) => log(`Grundstimmung wieder: ${e.message}`));
      }, (EREIGNISSE[name] - 0.5) * 1000);
    }).catch((e) => { this.ereignisLaeuft = false; log(`Geräusch ${name}: ${e.message}`); });
  }

  // Der Lokführer hört die Kirchenglocken
  glocken() { this.ereignis('glocke', true); }

  // ---- Musik nach der Fahrt ----
  nachCfg() {
    const n = (this.einst() || {}).nachher || {};
    return { an: !!n.an, playlist: String(n.playlist || ''), geraete: (n.geraete || []).map(String).filter(Boolean),
      leiser: Math.max(20, Math.min(100, Number(n.leiser) || 70)) }; // Playlist in % der bisherigen Lautstärke
  }

  // Nach dem Ende einer Fahrt: kurz warten (Lied, Geräusche und Licht gehen zurück), dann Playlist
  nachherStarten(art) {
    const c = this.nachCfg();
    if (!AUF_DEM_MAC || !c.an || !c.playlist || NACHHER_NICHT.includes(art)) return;
    clearTimeout(this.nachherUhr);
    this.nachherUhr = setTimeout(() => {
      this.kette = this.kette.then(async () => {
        if (this.aktiv) return; // inzwischen läuft schon wieder eine Fahrt
        const ganz = await skript(PLAYLIST, [c.playlist, c.leiser, ...c.geraete], 30000);
        this.masterVorher = Number(ganz) || 100;
        this.nachherLaeuft = true;
        log(`Playlist „${c.playlist}“ (Zufall, ${c.leiser} %)${c.geraete.length ? ' auf ' + c.geraete.map((g) => g.split('|')[0]).join(', ') : ''}`);
        // Prüfen, wo wirklich Ton herauskommt
        musikJetzt().then((m) => log(m.lautsprecher.length
          ? 'Playlist spielt tatsächlich auf: ' + m.lautsprecher.map((l) => l.name).join(', ')
          : 'Musik-App meldet keine Lautsprecher (macOS zeigt die Auswahl hier nicht immer an)')).catch(() => {});
      }).catch((e) => log(`Playlist: ${e.message}`));
    }, 4000);
  }

  // Eine neue Fahrt beginnt: Playlist anhalten, damit die Bahn wieder im Mittelpunkt steht
  nachherStopp() {
    clearTimeout(this.nachherUhr);
    if (!this.nachherLaeuft || !AUF_DEM_MAC) return;
    this.nachherLaeuft = false;
    const vorher = this.masterVorher || 100;
    // anhalten und die Gesamtlautstärke der Musik-App wieder auf den Wert von vorher stellen
    this.kette = this.kette.then(() => skript(`tell application "Music"
      if it is running then
        pause
        set sound volume to ${Math.round(vorher)}
      end if
    end tell`))
      .then(() => log('Playlist angehalten – Fahrt beginnt')).catch(() => {});
  }

  // Notaus: sofort anhalten und zurückstellen – auch wenn gerade nichts von uns läuft,
  // hält die Musik-App an (falls ein Test hängen geblieben ist)
  notaus() {
    clearTimeout(this.nachherUhr);
    if (this.nachherLaeuft) { this.nachherStopp(); return; }
    if (this.aktiv) return this.ende();
    if (!AUF_DEM_MAC) return;
    this.kette = this.kette.then(() => skript('tell application "Music" to if it is running then stop'))
      .then(() => log('Notaus: Musik-App angehalten')).catch((e) => log(`Notaus: ${e.message}`));
  }

  ende() {
    if (!this.aktiv) return;
    this.aktiv = false;
    this.uhren.forEach(clearTimeout);
    this.uhren = [];
    this.ereignisLaeuft = false;
    this.kette = this.kette.then(async () => {
      const v = this.vorher;
      this.vorher = null;
      if (!v) return;
      await skript(ZURUECK, [v.ausgabe, v.laute, v.wiederholen, v.gesamt], 20000);
      log(`HomePods aus, Ausgabe wieder: ${v.ausgabe || '?'}`);
    }).catch((e) => log(`Ende: ${e.message}`));
  }
}

module.exports = { HomePods, geraete, playlists, musikJetzt, AUF_DEM_MAC, BETT, MIT_HOMEPOD, skript, STARTEN, ZURUECK };
