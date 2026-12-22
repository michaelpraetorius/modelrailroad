'use strict';
// Die Weihnachtsfahrt: ein Ablauf aus Schritten, den der Server selbst abspielt
// (kein CS3-Ereignis). Läuft immer nur einmal gleichzeitig und lässt sich jederzeit anhalten.

const { EventEmitter } = require('events');
const { weihnachtsfahrt, kurzeRunde, stilleRunde, hintergrund } = require('./weihnachtsfahrt');
const cs3Ereignis = require('./cs3ereignis');
const { Lichtstimmung } = require('./hue');
const { HomePods } = require('./homepod');
const { MacMusik } = require('./macmusik');

// Tempostufen der normalen Steuerung
const STUFEN = 6;
// Programme, die ein Telefon wählen darf
const ARTEN = ['weihnachtsfahrt', 'kurz', 'kurzcs3', 'dialoge', 'still', 'einfach', 'hintergrund', 'hintergrundcs3',
  'weihnachtsmac', 'kurzmac', 'hintergrundmac'];
// Programme, deren Lied der Mac mini spielt (Kopfhörerausgang oder AirPlay) – lib/macmusik.js
const MAC_MUSIK = ['weihnachtsmac', 'kurzmac', 'hintergrundmac'];
// Programme, deren Lied aus einem CS3-Ereignis kommen kann – mit dem Namen der Einstellung
// dialoge = Weihnachtsfahrt mit CS3-Lied, kurzcs3 = Kurze Runde mit CS3-Lied (kurz = Lied vom Handy)
const CS3_MUSIK = { dialoge: 'musikEreignis', kurzcs3: 'musikEreignisKurz', hintergrundcs3: 'musikEreignisHintergrund' };
// Programme, deren CS3-Klang sich wiederholt, solange die Fahrt läuft (Schnee und Wind, stundenlang)
const CS3_WIEDERHOLEN = ['hintergrundcs3'];
// Programme, bei denen die Handys gar nichts spielen
const OHNE_HANDYTON = ['still', 'hintergrund', 'hintergrundcs3', 'hintergrundmac'];
// Was beim Selbstfahren mit „Geräusche aus“ verstummt (Licht und Rauch bleiben an).
// Die Feuerbüchse (F6) gehört dazu: bei der BR 75 knistert sie hörbar, nicht nur Licht.
const GERAEUSCHE = ['geraeusch', 'feuerbuechse', 'pfeife', 'glocke', 'pfiff', 'dampf', 'kohle', 'wasserpumpe', 'luftpumpe', 'schuettelrost'];
// Was „Geräusche an“ wieder einschaltet: das Betriebsgeräusch und das Feuer
const DAUERGERAEUSCHE = ['geraeusch', 'feuerbuechse'];

function schlafen(ms, signal) {
  return new Promise((ok, nein) => {
    if (signal.aborted) return nein(new Error('angehalten'));
    const t = setTimeout(ok, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); nein(new Error('angehalten')); }, { once: true });
  });
}

// Erzeugt die Schritte aus den einfachen Einstellungen unter „fahrt“.
function ablaufAusFahrt(f) {
  const s = [];
  s.push({ tue: 'strom_an', text: 'Alles einsteigen!' });
  if (f.lichtAn) s.push({ tue: 'funktion', f: 'licht', an: true, text: 'Alles einsteigen!' });
  if (f.geraeuschAn) {
    s.push({ tue: 'funktion', f: 'geraeusch', an: true, text: 'Die Lok wird angeheizt …' });
    if (f.rauchAn) s.push({ tue: 'funktion', f: 'rauch', an: true, text: 'Die Lok wird angeheizt …' });
    s.push({ tue: 'warten', sek: 3, text: 'Die Lok wird angeheizt …' });
  }
  if (f.pfeifeAmAnfang) s.push({ tue: 'tippen', f: 'pfeife', text: 'Tschu-tschuuu!' });
  if (f.richtung === 'vor') s.push({ tue: 'richtung', wert: 'vor', text: 'Abfahrt!' });
  if (f.richtung === 'zurueck') s.push({ tue: 'richtung', wert: 'zurueck', text: 'Abfahrt!' });
  s.push({ tue: 'tempo', prozent: f.tempo, sek: f.anfahren, text: 'Abfahrt!' });

  let rest = Math.max(0, Number(f.dauer) || 0);
  const alle = Number(f.glockeAlle) || 0;
  if (alle > 0) {
    while (rest > alle) {
      s.push({ tue: 'warten', sek: alle, text: 'Der Zug fährt um den Christbaum' });
      s.push({ tue: 'tippen', f: 'glocke', text: 'Bimmel, bimmel!' });
      rest -= alle;
    }
  }
  if (rest > 0) s.push({ tue: 'warten', sek: rest, text: 'Der Zug fährt um den Christbaum' });

  s.push({ tue: 'tempo', prozent: 0, sek: f.anfahren, text: 'Der Zug hält an …' });
  s.push({ tue: 'warten', sek: 1, text: 'Der Zug hält an …' });
  if (f.pfeifeAmEnde) s.push({ tue: 'tippen', f: 'pfeife', text: 'Angekommen!' });
  if (f.geraeuschAn) {
    s.push({ tue: 'warten', sek: 2, text: 'Angekommen!' });
    s.push({ tue: 'funktion', f: 'geraeusch', an: false, text: 'Angekommen!' });
    if (f.rauchAn) s.push({ tue: 'funktion', f: 'rauch', an: false, text: 'Angekommen!' });
  }
  return s;
}

class Ablauf extends EventEmitter {
  constructor(cs3, holeEinstellungen) {
    super();
    this.cs3 = cs3;
    this.einst = holeEinstellungen;
    this.laeuft = false;
    this.text = '';
    this.fortschritt = 0;
    this.steuerung = null;
    this.tempoJetzt = 0; // 0 … 1000
    this.funktionsZustand = {}; // nr → true/false
    this.gesamt = 0;
    // Normale Steuerung (Seite /steuerung): selbst fahren statt Drehbuch
    this.manuell = { aktiv: false, stufe: 0, phase: '' };
    this.manuellSteuerung = null; // bricht eine laufende Tempo-Änderung ab
    this.licht = new Lichtstimmung(holeEinstellungen); // Philips Hue (lib/hue.js), Fehler stoppen nie die Fahrt
    this.homepods = new HomePods(holeEinstellungen);   // Geräuschkulisse über AirPlay (lib/homepod.js), nur Mac
    this.macmusik = new MacMusik(holeEinstellungen);   // Lied vom Mac statt aus der CS3 (lib/macmusik.js)
    this.cs3MusikId = null; // Nummer des CS3-Ereignisses, das gerade spielt (zum Anhalten)
    this.cs3MusikKette = Promise.resolve();
  }

  // Lied aus der Central Station: CS3-Ereignis starten bzw. anhalten (wie Start/Stopp in der
  // CS3-WebApp). Fehler stören die Fahrt nicht, sie landen nur im Protokoll. Start und Stopp
  // laufen nacheinander, damit ein schnelles „Anhalten“ nicht vor dem Start ankommt.
  // Welches Ereignis zu welchem Programm gehört: dialoge → musikEreignis, kurzcs3 → musikEreignisKurz.
  musikEreignisFuer(art) {
    if (MAC_MUSIK.includes(art)) return this.macmusik && this.macmusik.fuer(art) ? 'mac' : ''; // Lied vom Mac mini
    const schluessel = CS3_MUSIK[art];
    if (!schluessel) return '';
    try { return String(this.einst().cs3[schluessel] ?? '').trim(); } catch { return ''; }
  }
  // Programme, deren Lied gerade aus der CS3 kommt (dann spielen die Handys keins)
  cs3MusikArten() { return [...Object.keys(CS3_MUSIK), ...MAC_MUSIK].filter((a) => this.musikEreignisFuer(a)); }

  // an = true: das Ereignis für dieses Programm starten und die Nummer merken.
  // an = false: genau das gestartete Ereignis wieder anhalten.
  cs3Musik(an, art = 'dialoge') {
    let id;
    if (an) {
      id = this.musikEreignisFuer(art);
      if (!id) return;
      if (this.cs3MusikId) this.cs3Musik(false); // ein anderes Lied läuft noch
      this.cs3MusikId = id;
      if (id === 'mac') { try { this.macmusik.start(art); } catch (e) { console.log('[mac-musik]', e.message); } return; }
    } else {
      id = this.cs3MusikId;
      if (!id) return;
      this.cs3MusikId = null;
      if (id === 'mac') { try { this.macmusik.stopp(); } catch {} return; }
    }
    const host = this.einst().cs3.host;
    clearInterval(this.cs3Wiederholung);
    // Wiederholen: alle 10 s bei der CS3 nachsehen; ist der Klang zu Ende, gleich wieder starten
    if (an && CS3_WIEDERHOLEN.includes(art)) {
      let gestartet = Date.now();
      this.cs3Wiederholung = setInterval(() => {
        if (this.cs3MusikId !== id || Date.now() - gestartet < 8000) return;
        cs3Ereignis.zustand(host).then((z) => {
          const s = z && z.states && z.states[id] && z.states[id].state;
          if (this.cs3MusikId !== id || s === 'run') return;
          gestartet = Date.now();
          console.log(`[cs3-musik] Ereignis ${id} zu Ende (${s || '?'}) – von vorn`);
          return cs3Ereignis.starten(host, id);
        }).catch((e) => console.log('[cs3-musik] Wiederholen:', e.message));
      }, 10000);
    }
    this.cs3MusikKette = this.cs3MusikKette
      // Anhalten über „alle Ereignisse abbrechen“: das stoppt den Sound UND setzt das Ereignis auf
      // „idle“ zurück, der nächste Start beginnt von vorn. (Der Stopp-Knopf der WebApp – „pause“ –
      // lässt es auf „halted“ stehen; ein Abbruch für ein einzelnes Ereignis wirkt bei der CS3 nicht.)
      // Vor dem Start „Go“ schicken: Steht die CS3 auf Stopp (z. B. gleich nach dem Einschalten),
      // bricht sie jedes Ereignis sofort wieder ab.
      .then(async () => {
        if (!an) return cs3Ereignis.alleAbbrechen(host);
        try { this.cs3.go(); } catch {}
        await new Promise((ok) => setTimeout(ok, 600));
        return cs3Ereignis.starten(host, id);
      })
      .then(() => console.log(`[cs3-musik] Ereignis ${id} ${an ? 'gestartet' : 'angehalten'}`))
      .catch((e) => console.log(`[cs3-musik] ${an ? 'Start' : 'Stopp'} fehlgeschlagen:`, e.message));
  }

  zustand() {
    const rest = this.laeuft ? Math.max(0, Math.ceil(this.gesamt * (1 - this.fortschritt))) : 0;
    // ton: false bei der stillen Runde – dann spielen die Handys weder Musik noch Wind.
    // musik: false auch bei „dialoge“ – Stimmen und Wind ja, das Lied spielt die CS3.
    let art = this.art;
    if (!art) { try { art = this.einst().fahrt.art; } catch {} }
    const ton = !OHNE_HANDYTON.includes(art) && !this.stumm; // Hintergrund, stille Runde, Ton-Notaus: Handys spielen nichts
    // Kein Lied vom Handy bei „dialoge“ und wenn das Lied dieses Programms aus der CS3 kommt
    const cs3Musik = this.cs3MusikArten();
    const musik = ton && art !== 'dialoge' && art !== 'weihnachtsmac' && !cs3Musik.includes(art);
    return { laeuft: this.laeuft, text: this.text, fortschritt: this.fortschritt, rest, ton, musik, stumm: !!this.stumm, art: art || '', cs3Musik,
      manuell: { ...this.manuell, stufen: STUFEN } };
  }

  melden() { this.emit('zustand', this.zustand()); }

  uid() {
    const uid = this.einst().lok.uid;
    if (uid === null || uid === undefined) {
      const e = new Error('Es ist noch keine Lok eingerichtet');
      e.code = 'KEINE_LOK';
      throw e;
    }
    return uid;
  }

  nr(f) {
    if (typeof f === 'number') return f;
    const n = this.einst().funktionen[f];
    if (n === undefined || n === null || n === '') throw new Error(`Funktion „${f}“ ist nicht eingerichtet`);
    return Number(n);
  }

  // Ist eine benannte Funktion (z. B. „rauch“) überhaupt eingerichtet?
  hat(f) {
    if (typeof f === 'number') return true;
    const n = this.einst().funktionen[f];
    return n !== undefined && n !== null && n !== '';
  }

  funktion(f, an) {
    if (an && this.stumm && typeof f === 'string' && GERAEUSCHE.includes(f)) return; // Ton-Notaus
    const nr = this.nr(f);
    this.cs3.funktion(this.uid(), nr, an);
    this.funktionsZustand[nr] = !!an;
    this.emit('funktionen', this.funktionsZustand);
  }

  async tippen(f, signal, sek) {
    if (this.stumm && typeof f === 'string' && GERAEUSCHE.includes(f)) return; // Ton-Notaus
    const nr = this.nr(f);
    const ms = Math.round((Number(sek) || Number(this.einst().tippDauer) || 1.5) * 1000);
    // Steht die Funktion noch an (z. B. weil zweimal schnell getippt wurde), erst ausschalten,
    // damit das Geräusch neu ausgelöst wird.
    if (this.funktionsZustand[nr]) { this.funktion(nr, false); await schlafen(150, signal); }
    this.funktion(nr, true);
    try { await schlafen(ms, signal); } finally { try { this.funktion(nr, false); } catch {} }
  }

  setzeTempo(wert) {
    this.cs3.tempo(this.uid(), wert);
    this.tempoJetzt = wert;
  }

  async rampe(ziel, sek, signal) {
    const start = this.tempoJetzt;
    const schritte = Math.max(1, Math.round((sek * 1000) / 250));
    for (let i = 1; i <= schritte; i++) {
      this.setzeTempo(start + ((ziel - start) * i) / schritte);
      if (i < schritte) await schlafen(250, signal);
    }
  }

  dauer(schritt, tipp) {
    if (schritt.tue === 'warten' || schritt.tue === 'tempo') return Math.max(0, Number(schritt.sek) || 0);
    if (schritt.tue === 'tippen') return this.hat(schritt.f) ? (Number(schritt.sek) || tipp) : 0;
    return 0;
  }

  // Für die Telefone: ein einzelner Knopf (Glocke, Pfeife, Geräusch)
  async knopf(id) {
    const k = this.einst().knoepfe.find((x) => x.id === id);
    if (!k) throw new Error('Unbekannter Knopf');
    if (this.manuell.aktiv && this.manuell.ton === false) {
      throw Object.assign(new Error('Die Geräusche sind gerade aus'), { code: 'GERAEUSCHE_AUS' });
    }
    this.uid();
    if (!this.cs3.verbunden) {
      const f = new Error('Die Central Station ist nicht erreichbar');
      f.code = 'NICHT_VERBUNDEN';
      throw f;
    }
    const liste = (Array.isArray(k.funktion) ? k.funktion : [k.funktion]).filter((f) => this.hat(f));
    if (!liste.length) throw new Error(`Für „${k.text}“ ist keine Funktion eingerichtet`);
    const nr = this.nr(liste[0]);
    if (k.art === 'schalten') {
      const an = !this.funktionsZustand[nr];
      for (const f of liste) this.funktion(f, an);
      return { an };
    }
    this.tippen(nr, new AbortController().signal).catch(() => {});
    return { an: true };
  }

  // ---------- Normale Steuerung ----------
  // Tempo der Stufe n (1 … STUFEN): von „Langsam“ bis höchstens 60 %
  stufeProzent(n) {
    if (n <= 0) return 0;
    const f = this.einst().fahrt;
    const unten = Math.max(5, Number(f.langsam) || 15);
    const oben = 60;
    return Math.round(unten + ((oben - unten) * (n - 1)) / (STUFEN - 1));
  }
  manuellMelden(phase) { if (phase !== undefined) this.manuell.phase = phase; this.melden(); }

  // Losfahren: Licht, Geräusch, Rauch, Dampf, Pfiff – dann langsam anfahren (Stufe 1)
  async losfahren() {
    if (this.laeuft) { const e = new Error('Gerade läuft die große Fahrt'); e.code = 'BELEGT'; throw e; }
    if (this.manuell.aktiv) return false;
    this.uid();
    if (!this.cs3.verbunden) { const e = new Error('Die Central Station ist nicht erreichbar'); e.code = 'NICHT_VERBUNDEN'; throw e; }
    clearTimeout(this.ausUhr);
    this.steuerung = new AbortController();
    const signal = this.steuerung.signal;
    this.manuell = { aktiv: true, stufe: 0, phase: 'Die Lok wird angeheizt …', ton: true };
    this.melden();
    try { this.licht.start(); } catch {}
    (async () => {
      try {
        this.cs3.go();
        for (const f of ['fuehrerstand', 'licht', 'triebwerk', 'feuerbuechse', 'geraeusch', 'rauch']) {
          if (GERAEUSCHE.includes(f) && !this.manuell.ton) continue;
          if (this.hat(f)) this.funktion(f, true);
          await schlafen(150, signal);
        }
        await schlafen(3000, signal);
        if (this.hat('dampf') && this.manuell.ton) { this.manuellMelden('Dampf ablassen …'); await this.tippen('dampf', signal, 3); }
        if (this.hat('pfeife') && this.manuell.ton) { this.manuellMelden('Achtung, Abfahrt!'); await this.tippen('pfeife', signal, 2); }
        this.manuellMelden('Der Zug fährt an');
        this.manuell.stufe = 1;
        await this.rampe(this.stufeProzent(1) * 10, 5, signal);
        this.manuellMelden('');
      } catch (err) {
        if (!signal.aborted) console.log('[steuerung] Losfahren:', err.message);
      }
    })();
    return true;
  }

  // Schneller/langsamer: Stufe 1 … STUFEN, sanft in zwei Sekunden
  async stufe(n) {
    if (!this.manuell.aktiv) return this.manuell;
    n = Math.max(1, Math.min(STUFEN, Math.round(Number(n) || 1)));
    this.manuell.stufe = n;
    this.melden();
    if (this.manuellSteuerung) this.manuellSteuerung.abort();
    const st = new AbortController();
    this.manuellSteuerung = st;
    this.rampe(this.stufeProzent(n) * 10, 2, st.signal).catch(() => {});
    return this.manuell;
  }

  // Geräusche aus: alle Geräusche der Lok verstummen (Licht und Rauch bleiben).
  // Geräusche an: das Betriebsgeräusch kommt wieder – die Lok spielt dann selbst, was zur
  // Fahrt passt (im Stand das Zischen, in Fahrt die Dampfschläge passend zum Tempo).
  geraeusche(an) {
    if (!this.manuell.aktiv) return this.manuell;
    an = !!an;
    this.manuell.ton = an;
    this.melden();
    if (an) {
      for (const f of DAUERGERAEUSCHE) if (this.hat(f)) { try { this.funktion(f, true); } catch {} }
    } else {
      for (const f of GERAEUSCHE) if (this.hat(f)) { try { this.funktion(f, false); } catch {} }
    }
    return this.manuell;
  }

  // Fahrt beenden: sanft bremsen, Dampf ablassen, dann alles aus
  async beenden() {
    if (!this.manuell.aktiv) return false;
    if (this.steuerung) this.steuerung.abort();
    if (this.manuellSteuerung) this.manuellSteuerung.abort();
    const st = new AbortController();
    this.steuerung = st;
    this.manuell.stufe = 0;
    this.manuellMelden('Der Zug hält an …');
    (async () => {
      try {
        await this.rampe(0, 5, st.signal);
        await schlafen(1000, st.signal);
        if (this.hat('dampf') && this.manuell.ton) { this.manuellMelden('Dampf ablassen …'); await this.tippen('dampf', st.signal, 3); }
        this.manuellMelden('Feierabend');
        await schlafen(1000, st.signal);
      } catch {}
      if (st.signal.aborted) return;
      this.setzeTempo(0);
      this.manuell = { aktiv: false, stufe: 0, phase: '' };
      this.melden();
      try { this.licht.ende(); } catch {}
      try { this.allesAus(); } catch {}
      try { this.homepods.nachherStarten('manuell'); } catch {} // Musik nach dem Selbstfahren
    })();
    return true;
  }

  // art: welches Programm das Telefon gewählt hat (Karussell). Ohne: die Einstellung.
  async starten(art) {
    if (this.manuell.aktiv) { const e = new Error('Gerade wird von Hand gefahren'); e.code = 'BELEGT'; throw e; }
    if (this.laeuft) return false;
    const e = this.einst();
    this.uid(); // wirft, wenn keine Lok eingerichtet ist
    if (!this.cs3.verbunden) {
      const f = new Error('Die Central Station ist nicht erreichbar');
      f.code = 'NICHT_VERBUNDEN';
      throw f;
    }
    const gewaehlt = ARTEN.includes(art);
    if (!gewaehlt) art = e.fahrt.art;
    // Ein eigenes Drehbuch aus der Einrichtung gilt nur, wenn kein Programm gewählt wurde
    const schritte = Array.isArray(e.ablauf) && e.ablauf.length && !gewaehlt ? e.ablauf
      : art === 'einfach' ? ablaufAusFahrt(e.fahrt)
      : art === 'kurz' || art === 'kurzcs3' || art === 'kurzmac' ? kurzeRunde(e.fahrt)
      : art === 'still' ? stilleRunde(e.fahrt)
      : art === 'hintergrund' || art === 'hintergrundcs3' || art === 'hintergrundmac' ? hintergrund(e.fahrt, Number(e.fahrt.hintergrundTempo) || 20, e.fahrt.hintergrundStunden)
      : weihnachtsfahrt(e.fahrt); // auch „dialoge“: dieselbe Fahrt, das Lied kommt aus der CS3
    this.art = art;
    this.stumm = false; // neue Fahrt: Ton wieder erlaubt
    const tipp = Number(e.tippDauer) || 1.5;
    const gesamt = schritte.reduce((s, x) => s + this.dauer(x, tipp), 0) || 1;

    this.gesamt = gesamt;
    this.laeuft = true;
    this.steuerung = new AbortController();
    const signal = this.steuerung.signal;
    let vergangen = 0;
    this.fortschritt = 0;
    this.text = schritte[0]?.text || 'Los geht’s!';
    this.melden();
    try { this.homepods.nachherStopp(); } catch {} // Playlist nach der letzten Fahrt anhalten
    this.cs3Musik(true, art); // Lied aus der CS3, falls für dieses Programm ein Ereignis eingerichtet ist
    try { this.licht.start(); } catch {} // Lichtstimmung im Wohnzimmer
    // Geräuschkulisse auf den HomePods – bei allen Fahrten mit Ton aus der CS3
    // (Spielt das Lied per AirPlay über die Musik-App, ist sie belegt – dann ohne Geräuschkulisse.)
    if (this.homepods.fuer(art) && !this.macmusik.musikApp) { try { this.homepods.start(art, gesamt); } catch {} }

    // Fortschrittsbalken auf den Telefonen jede Sekunde nachführen
    const uhr = setInterval(() => this.melden(), 1000);

    (async () => {
      try {
        for (const s of schritte) {
          if (signal.aborted) break;
          if (s.text) this.text = s.text;
          const d = this.dauer(s, tipp);
          const beginn = Date.now();
          const zwischen = setInterval(() => {
            this.fortschritt = Math.min(1, (vergangen + Math.min(d, (Date.now() - beginn) / 1000)) / gesamt);
          }, 200);
          this.melden();
          try {
            switch (s.tue) {
              case 'strom_an': this.cs3.go(); break;
              case 'funktion': if (this.hat(s.f)) this.funktion(s.f, s.an !== false); break;
              case 'tippen': if (this.hat(s.f)) await this.tippen(s.f, signal, s.sek); break;
              case 'klang':
                if (this.stumm) break; // Ton-Notaus: keine Stimmen mehr
                this.emit('klang', { datei: s.datei });
                if ([].concat(s.datei).includes('glocken-1')) { try { this.homepods.glocken(); } catch {} } // „Ich höre schon die Kirchenglocken“
                break;
              case 'richtung': this.cs3.richtung(this.uid(), s.wert === 'zurueck' ? 2 : 1); this.tempoJetzt = 0; break;
              case 'tempo': await this.rampe((Number(s.prozent) || 0) * 10, Number(s.sek) || 0, signal); break;
              case 'warten': await schlafen((Number(s.sek) || 0) * 1000, signal); break;
              default: console.log('[ablauf] unbekannter Schritt', s);
            }
          } finally {
            clearInterval(zwischen);
          }
          vergangen += d;
          this.fortschritt = Math.min(1, vergangen / gesamt);
        }
      } catch (err) {
        if (!signal.aborted) console.log('[ablauf] abgebrochen:', err.message);
      } finally {
        clearInterval(uhr);
        if (!signal.aborted) {
          this.cs3Musik(false);
          try { this.licht.ende(); } catch {}
          try { this.homepods.ende(); } catch {}
          try { this.homepods.nachherStarten(art); } catch {} // Musik nach der Fahrt
          this.laeuft = false;
          this.text = '';
          this.fortschritt = 0;
          this.art = null;
          this.melden();
        }
      }
    })();
    return true;
  }

  // Sofort anhalten – Lok auf 0, Fahrt abbrechen, danach ist alles aus:
  // Geräusche, Rauch, Licht, Feuer – die nächste Fahrt beginnt wieder von vorn.
  anhalten() {
    // Lief gerade etwas? Dann danach die Playlist (nicht bei einem Anhalten im Stillstand)
    const war = this.laeuft || this.manuell.aktiv;
    this.letzteArt = this.manuell.aktiv ? 'manuell' : this.art;
    if (this.steuerung) this.steuerung.abort();
    if (this.manuellSteuerung) this.manuellSteuerung.abort();
    this.manuell = { aktiv: false, stufe: 0, phase: '' };
    this.laeuft = false;
    this.text = '';
    this.fortschritt = 0;
    this.art = null;
    this.melden();
    this.setzeTempo(0);
    this.emit('klang', { datei: null }); // Stimmen auf den Handys verstummen
    const warArt = this.letzteArt;
    this.cs3Musik(false); // Lied aus der Central Station anhalten
    try { this.licht.ende(); } catch {} // Licht wie vorher
    try { this.homepods.ende(); } catch {}
    if (war) { try { this.homepods.nachherStarten(warArt); } catch {} } // Musik nach der Fahrt
    clearTimeout(this.ausUhr);
    this.ausUhr = setTimeout(() => { try { if (!this.laeuft && !this.manuell.aktiv) this.allesAus(); } catch {} }, 600);
  }

  // Wirklich alles aus: jede Funktion F0–F31 – auch Geräusche, die nirgends eingetragen sind.
  // Nacheinander mit kleinem Abstand, damit die CS3 jeden Befehl mitbekommt, und nach zwei
  // Sekunden ein zweiter Durchgang: falls die abgebrochene Fahrt noch etwas eingeschaltet hat.
  // Alles, was gerade läuft – für die Anzeige „Jetzt läuft“ in der Einrichtung
  status() {
    const z = this.zustand();
    const NAMEN = { weihnachtsfahrt: 'Weihnachtsfahrt', kurz: 'Kurze Runde', kurzcs3: 'Kurze Runde (Musik aus der CS3)',
      dialoge: 'Weihnachtsfahrt (Musik aus der CS3)', still: 'Stille Runde', einfach: 'Einfach', hintergrund: 'Hintergrund',
      hintergrundcs3: 'Hintergrund (Schnee und Wind aus der CS3)', weihnachtsmac: 'Weihnachtsfahrt (Musik über AirPlay)',
      kurzmac: 'Kurze Runde (Musik über AirPlay)', hintergrundmac: 'Hintergrund (Schnee und Wind über AirPlay)' };
    return {
      fahrt: { laeuft: z.laeuft, art: z.art, name: NAMEN[z.art] || z.art, text: z.text, fortschritt: z.fortschritt, rest: z.rest,
        selbst: !!this.manuell.aktiv, stufe: this.manuell.stufe || 0 },
      cs3: { verbunden: !!this.cs3.verbunden, musik: this.cs3MusikId || null, gleis: this.cs3.verbunden ? (this.cs3.gleis || null) : null },
      handyTon: z.laeuft && z.ton !== false, handyMusik: z.laeuft && z.musik !== false,
      lokGeraeusche: !this.stumm && (z.laeuft || this.manuell.aktiv) && this.manuell.ton !== false,
      stumm: !!this.stumm,
      licht: this.licht.status(),
      homepod: this.homepods.status(),
    };
  }

  // Ton-Notaus: sofort Ruhe überall – HomePods, Lied aus der CS3, Lokgeräusche, Handys.
  // Der Zug fährt weiter, Licht und Rauch bleiben. Gilt bis zur nächsten Fahrt.
  tonNotaus() {
    this.stumm = true;
    try { this.homepods.notaus(); } catch {}
    try { this.cs3Musik(false); } catch {}
    for (const f of GERAEUSCHE) if (this.hat(f)) { try { this.funktion(f, false); } catch {} }
    if (this.manuell.aktiv) this.manuell.ton = false;
    this.emit('klang', { datei: null });
    this.melden();
    console.log('[ablauf] Ton-Notaus');
    return { ok: true };
  }

  allesAus() {
    const uid = this.uid();
    const nummern = new Set();
    for (let n = 0; n <= 31; n++) nummern.add(n);
    for (const n of Object.values(this.einst().funktionen || {})) {
      if (n !== null && n !== '' && Number.isFinite(Number(n))) nummern.add(Number(n));
    }
    for (const [n, an] of Object.entries(this.funktionsZustand)) if (an) nummern.add(Number(n));
    const liste = [...nummern];
    const durchgang = (warten) => liste.forEach((n, i) => {
      setTimeout(() => {
        if (this.laeuft || this.manuell.aktiv) return; // inzwischen neue Fahrt (auch von Hand): nichts mehr ausschalten
        try { this.cs3.funktion(uid, n, false); } catch {}
        this.funktionsZustand[n] = false;
        if (i === liste.length - 1) this.emit('funktionen', this.funktionsZustand);
      }, warten + i * 40);
    });
    durchgang(0);
    durchgang(liste.length * 40 + 2000);
    return liste.length;
  }
}

module.exports = { Ablauf, ablaufAusFahrt };
