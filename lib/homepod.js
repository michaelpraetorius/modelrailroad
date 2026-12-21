'use strict';
// HomePods: Der Mac mini schickt während der Fahrt leises Schneewind-Rauschen per AirPlay an
// ausgewählte HomePods und – wenn der Lokführer die Kirchenglocken hört – Kirchenglocken aus der
// Ferne. Dafür steuert er die Musik-App per AppleScript (osascript). Nur auf dem Mac; auf dem
// Raspberry Pi ist die Funktion einfach aus.
//
// Grundsätze wie beim Licht: Ein Fehler hier stoppt nie eine Fahrt. Vorher wird gemerkt, wohin
// die Musik-App spielte und wie laut – danach wird genau das zurückgestellt.

const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const ORDNER = path.join(__dirname, '..', 'public', 'klaenge');
const WIND = path.join(ORDNER, 'homepod-wind.m4a');       // Schneewind, läuft in Schleife
const GLOCKEN = path.join(ORDNER, 'homepod-glocken.m4a'); // Wind mit Kirchenglocken darin
const GLOCKEN_SEK = 40;                                    // so lang ist homepod-glocken.m4a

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
      ok(String(aus).trim());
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
      if (namen contains schluessel) or (namen contains (name of d)) then
        set end of ziel to (contents of d)
        set end of lautVorher to (schluessel & "=" & (sound volume of d))
      end if
    end repeat
    if (count of ziel) is 0 then error "Keiner der gewählten HomePods ist gerade erreichbar"
    set wiederVorher to (song repeat as text)
    set gesamtVorher to sound volume
    set current AirPlay devices to ziel
    repeat with d in ziel
      set sound volume of d to laut
    end repeat
    if wiederholen is "ja" then
      set song repeat to one
    else
      set song repeat to off
    end if
    play datei
    set AppleScript's text item delimiters to "|"
    return (vorher as text) & linefeed & (lautVorher as text) & linefeed & wiederVorher & linefeed & gesamtVorher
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
      if namen contains ((name of d) & "|" & (kind of d as text)) then set end of ziel to (contents of d)
    end repeat
    if (count of ziel) > 0 then set current AirPlay devices to ziel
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

class HomePods {
  constructor(holeEinstellungen) {
    this.einst = holeEinstellungen;
    this.aktiv = false;
    this.vorher = null;
    this.uhr = null;
    this.kette = Promise.resolve();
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
    return AUF_DEM_MAC && c.an && c.geraete.length && fs.existsSync(WIND) ? c : null;
  }

  start() {
    const c = this.bereit();
    if (!c || this.aktiv) return;
    this.aktiv = true;
    this.kette = this.kette.then(async () => {
      if (!this.aktiv) return;
      const aus = await skript(STARTEN, [WIND, c.lautstaerke, 'ja', ...c.geraete], 20000);
      const [ausgabe = '', laute = '', wiederholen = 'off', gesamt = '100'] = aus.split('\n');
      this.vorher = { ausgabe, laute, wiederholen, gesamt };
      log(`Schneewind auf ${c.geraete.join(', ')} (Lautstärke ${c.lautstaerke}) – vorher: ${ausgabe || '?'}`);
    }).catch((e) => {
      log(`Start: ${e.message}`);
      return skript('tell application "Music" to if it is running then stop').catch(() => {});
    });
  }

  // Der Lokführer hört die Kirchenglocken: Wind mit Glocken, danach wieder nur Wind.
  // Nur aktiv, wenn public/klaenge/homepod-glocken.m4a existiert (derzeit bewusst nicht: Glocken
  // haben eine Tonhöhe und das Lied wechselt mehrmals die Tonart – das würde sich beißen).
  glocken() {
    if (!this.aktiv || !fs.existsSync(GLOCKEN)) return;
    this.kette = this.kette.then(async () => {
      if (!this.aktiv || !this.vorher) return;
      await skript(WECHSELN, [GLOCKEN, 'nein']);
      log('Kirchenglocken');
      clearTimeout(this.uhr);
      this.uhr = setTimeout(() => {
        if (!this.aktiv) return;
        this.kette = this.kette.then(() => (this.aktiv ? skript(WECHSELN, [WIND, 'ja']) : null))
          .catch((e) => log(`Wind wieder: ${e.message}`));
      }, (GLOCKEN_SEK - 1) * 1000);
    }).catch((e) => log(`Glocken: ${e.message}`));
  }

  // Notaus: sofort anhalten und zurückstellen – auch wenn gerade nichts von uns läuft,
  // hält die Musik-App an (falls ein Test hängen geblieben ist)
  notaus() {
    if (this.aktiv) return this.ende();
    if (!AUF_DEM_MAC) return;
    this.kette = this.kette.then(() => skript('tell application "Music" to if it is running then stop'))
      .then(() => log('Notaus: Musik-App angehalten')).catch((e) => log(`Notaus: ${e.message}`));
  }

  ende() {
    if (!this.aktiv) return;
    this.aktiv = false;
    clearTimeout(this.uhr);
    this.kette = this.kette.then(async () => {
      const v = this.vorher;
      this.vorher = null;
      if (!v) return;
      await skript(ZURUECK, [v.ausgabe, v.laute, v.wiederholen, v.gesamt], 20000);
      log(`HomePods aus, Ausgabe wieder: ${v.ausgabe || '?'}`);
    }).catch((e) => log(`Ende: ${e.message}`));
  }
}

module.exports = { HomePods, geraete, AUF_DEM_MAC, WIND, GLOCKEN };
