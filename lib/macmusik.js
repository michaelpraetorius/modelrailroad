'use strict';
// Das Lied der Fahrten „über die Stereoanlage“ vom Mac mini statt aus der CS3:
//  – über den Kopfhörerausgang / die Lautsprecher des Macs (afplay, läuft neben dem HomePod)
//  – oder per AirPlay über die Musik-App an ausgewählte Lautsprecher (dann ist die Musik-App
//    belegt und die Geräuschkulisse auf dem HomePod pausiert für diese Fahrt).
// Nur auf dem Mac. Fehler stoppen nie eine Fahrt.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { skript, STARTEN, ZURUECK, AUF_DEM_MAC } = require('./homepod');

const MUSIK = path.join(__dirname, '..', 'public', 'musik');
// Welche Datei für welches Programm (jeweils die erste Audiodatei im Ordner)
const ORDNER = { dialoge: MUSIK, kurzcs3: path.join(MUSIK, 'kurz'), hintergrundcs3: path.join(MUSIK, 'hintergrund') };
const WIEDERHOLEN = ['hintergrundcs3'];

function log(text) { console.log(`[mac-musik] ${new Date().toLocaleTimeString('de-DE')} ${text}`); }

function lied(art) {
  const ordner = ORDNER[art];
  if (!ordner) return '';
  try {
    const f = fs.readdirSync(ordner).filter((n) => /\.(mp3|m4a|wav|aiff?)$/i.test(n) && !n.startsWith('.')).sort()[0];
    return f ? path.join(ordner, f) : '';
  } catch { return ''; }
}

class MacMusik {
  constructor(holeEinstellungen) {
    this.einst = holeEinstellungen;
    this.prozess = null;
    this.aktiv = false;
    this.musikApp = false;   // true: Musik-App ist durch das Lied belegt
    this.vorher = null;
    this.kette = Promise.resolve();
  }

  cfg() {
    const m = (this.einst() || {}).musik || {};
    return {
      quelle: m.quelle === 'mac' ? 'mac' : 'cs3',
      geraete: (m.geraete || []).map(String).filter(Boolean),
      lautstaerke: Math.max(5, Math.min(100, Number(m.lautstaerke) || 50)),
    };
  }

  // Kommt das Lied für dieses Programm vom Mac? Dann der Dateipfad, sonst ''
  fuer(art) {
    const c = this.cfg();
    if (!AUF_DEM_MAC || c.quelle !== 'mac') return '';
    return lied(art);
  }

  // Nur der Mac selbst (Kopfhörerausgang) gewählt – oder gar nichts?
  lokal(c) {
    return !c.geraete.length || c.geraete.every((g) => /\|computer$/i.test(g));
  }

  start(art) {
    const datei = this.fuer(art);
    if (!datei) return false;
    this.stopp();
    const c = this.cfg();
    this.aktiv = true;
    if (this.lokal(c)) {
      const spielen = () => {
        if (!this.aktiv) return;
        const p = spawn('afplay', ['-v', String(c.lautstaerke / 100), datei], { stdio: 'ignore' });
        this.prozess = p;
        p.on('exit', () => {
          if (this.prozess !== p) return;
          this.prozess = null;
          if (this.aktiv && WIEDERHOLEN.includes(art)) spielen(); // Hintergrund: von vorn
        });
        p.on('error', (e) => log(`afplay: ${e.message}`));
      };
      spielen();
      log(`Lied über den Mac (Kopfhörerausgang): ${path.basename(datei)}`);
    } else {
      this.musikApp = true;
      const ziele = c.geraete.filter((g) => !/\|computer$/i.test(g));
      this.kette = this.kette.then(async () => {
        if (!this.aktiv) return;
        const aus = await skript(STARTEN, [datei, c.lautstaerke, WIEDERHOLEN.includes(art) ? 'ja' : 'nein', ...ziele], 20000);
        const feld = (k, sonst) => { const z = aus.split('\n').find((x) => x.startsWith(k + ':')); return z ? z.slice(k.length + 1) : sonst; };
        this.vorher = { ausgabe: feld('A', ''), laute: feld('L', ''), wiederholen: feld('W', 'off'), gesamt: feld('G', '100') };
        log(`Lied per AirPlay auf ${ziele.map((g) => g.split('|')[0]).join(', ')}: ${path.basename(datei)}`);
      }).catch((e) => {
        log(`AirPlay-Start: ${e.message}`);
        return skript('tell application "Music" to if it is running then stop').catch(() => {});
      });
    }
    return true;
  }

  stopp() {
    const warAktiv = this.aktiv;
    this.aktiv = false;
    if (this.prozess) { try { this.prozess.kill(); } catch {} this.prozess = null; }
    if (this.musikApp) {
      this.musikApp = false;
      this.kette = this.kette.then(async () => {
        const v = this.vorher;
        this.vorher = null;
        if (v) await skript(ZURUECK, [v.ausgabe, v.laute, v.wiederholen, v.gesamt], 20000);
        else await skript('tell application "Music" to if it is running then stop');
      }).catch((e) => log(`AirPlay-Ende: ${e.message}`));
    }
    if (warAktiv) log('Lied aus');
  }
}

module.exports = { MacMusik, lied };
