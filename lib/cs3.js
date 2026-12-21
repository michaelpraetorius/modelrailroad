'use strict';
// Verbindung zur Märklin Central Station 3 über das CS2/CS3-CAN-Protokoll
// (CAN-Rahmen über TCP, Port 15731). Jeder Rahmen ist 13 Byte lang:
//   4 Byte Kennung (Priorität | Befehl | Antwortbit | Hash), 1 Byte Länge, 8 Byte Daten.

const net = require('net');
const http = require('http');
const zlib = require('zlib');
const { EventEmitter } = require('events');

const HASH = 0x4711; // Bits 7..9 = 0b110, wie das Protokoll es für Fremdgeräte verlangt

const BEFEHL = {
  SYSTEM: 0x00,
  TEMPO: 0x04,
  RICHTUNG: 0x05,
  FUNKTION: 0x06,
  PING: 0x18,
  CONFIG_ANFRAGE: 0x20,
  CONFIG_DATEN: 0x21,
};

function rahmen(befehl, daten) {
  const b = Buffer.alloc(13);
  b.writeUInt32BE(((befehl << 17) | HASH) >>> 0, 0);
  b[4] = daten.length;
  Buffer.from(daten).copy(b, 5);
  return b;
}

function uidBytes(uid) {
  return [(uid >>> 24) & 255, (uid >>> 16) & 255, (uid >>> 8) & 255, uid & 255];
}

function leseRahmen(b) {
  const kennung = b.readUInt32BE(0);
  return {
    befehl: (kennung >>> 17) & 0xff,
    antwort: (kennung >>> 16) & 1,
    laenge: b[4],
    daten: b.subarray(5, 5 + Math.min(b[4], 8)),
  };
}

// UID aus Protokoll und Adresse (für Loks, die man von Hand einträgt)
function uidAus(protokoll, adresse) {
  const a = Number(adresse) || 0;
  if (protokoll === 'dcc') return 0xc000 + a;
  if (protokoll === 'mfx') return 0x4000 + a;
  return a; // Motorola (MM2)
}

class CS3 extends EventEmitter {
  constructor(host, port = 15731) {
    super();
    this.host = host;
    this.port = port;
    this.socket = null;
    this.verbunden = false;
    this.gleis = null; // 'go' | 'stop' | null (unbekannt) – Gleisstrom, aus den Meldungen der Zentrale
    this.puffer = Buffer.alloc(0);
    this.beendet = false;
    this.verbinden();
  }

  setzeHost(host) {
    if (host === this.host) return;
    this.host = host;
    if (this.socket) this.socket.destroy();
  }

  verbinden() {
    if (this.beendet) return;
    const s = net.createConnection({ host: this.host, port: this.port });
    this.socket = s;
    s.setNoDelay(true);
    s.setKeepAlive(true, 10000);
    s.setTimeout(8000);
    s.on('connect', () => {
      s.setTimeout(0);
      this.verbunden = true;
      this.puffer = Buffer.alloc(0);
      console.log(`[cs3] verbunden mit ${this.host}:${this.port}`);
      this.emit('status', true);
    });
    s.on('timeout', () => s.destroy(new Error('Zeitüberschreitung')));
    s.on('data', (d) => this.empfangen(d));
    s.on('error', (e) => {
      if (!this._letzterFehler || this._letzterFehler !== e.message) {
        console.log(`[cs3] ${this.host}: ${e.message}`);
        this._letzterFehler = e.message;
      }
    });
    s.on('close', () => {
      const war = this.verbunden;
      this.verbunden = false;
      this.socket = null;
      if (war) {
        console.log('[cs3] Verbindung getrennt');
        this.emit('status', false);
      }
      if (!this.beendet) setTimeout(() => this.verbinden(), 3000);
    });
  }

  empfangen(d) {
    this.puffer = Buffer.concat([this.puffer, d]);
    while (this.puffer.length >= 13) {
      const r = leseRahmen(this.puffer.subarray(0, 13));
      this.puffer = this.puffer.subarray(13);
      this.emit('rahmen', r);
      // System Stop/Go (Unterbefehl 0 = Stop, 1 = Go) – kommt bei jedem Druck auf STOP an der CS3/App
      if (r.befehl === BEFEHL.SYSTEM && r.laenge === 5 && r.daten.readUInt32BE(0) === 0 && r.daten[4] <= 1) {
        this.gleis = r.daten[4] === 1 ? 'go' : 'stop';
      }
      if (r.befehl === BEFEHL.FUNKTION && r.laenge >= 6) {
        this.emit('funktion', { uid: r.daten.readUInt32BE(0), nr: r.daten[4], an: r.daten[5] > 0 });
      }
      if (r.befehl === BEFEHL.TEMPO && r.laenge >= 6) {
        this.emit('tempo', { uid: r.daten.readUInt32BE(0), wert: r.daten.readUInt16BE(4) });
      }
    }
  }

  senden(befehl, daten) {
    if (!this.verbunden || !this.socket) {
      const e = new Error('Die Central Station ist nicht erreichbar');
      e.code = 'NICHT_VERBUNDEN';
      throw e;
    }
    this.socket.write(rahmen(befehl, daten));
  }

  // Gleisspannung an
  go() { this.senden(BEFEHL.SYSTEM, [0, 0, 0, 0, 0x01]); this.gleis = 'go'; }
  // Gleisspannung aus (Nothalt der ganzen Anlage)
  stop() { this.senden(BEFEHL.SYSTEM, [0, 0, 0, 0, 0x00]); this.gleis = 'stop'; }

  // wert: 0 … 1000
  tempo(uid, wert) {
    const w = Math.max(0, Math.min(1000, Math.round(wert)));
    this.senden(BEFEHL.TEMPO, [...uidBytes(uid), w >> 8, w & 255]);
  }

  // richtung: 1 = vorwärts, 2 = rückwärts, 3 = umschalten
  richtung(uid, richtung) {
    this.senden(BEFEHL.RICHTUNG, [...uidBytes(uid), richtung]);
  }

  funktion(uid, nr, an) {
    this.senden(BEFEHL.FUNKTION, [...uidBytes(uid), nr & 255, an ? 1 : 0]);
  }

  // ---- Lokliste holen -------------------------------------------------------
  // Erst über die Weboberfläche der CS3, dann über den CAN-Konfigurationskanal.
  async loks() {
    const wege = [
      () => this.httpHolen('/app/api/loks').then(lokeAusJson),
      () => this.httpHolen('/config/lokomotive.cs2').then(loksAusCs2),
      () => this.canConfig('loks').then(loksAusCs2),
    ];
    const fehler = [];
    for (const weg of wege) {
      try {
        const liste = await weg();
        if (liste && liste.length) return liste;
      } catch (e) {
        fehler.push(e.message);
      }
    }
    throw new Error('Keine Lokliste von der CS3 erhalten (' + fehler.join('; ') + ')');
  }

  httpHolen(pfad) {
    return new Promise((ok, nein) => {
      const req = http.get({ host: this.host, port: 80, path: pfad, timeout: 4000 }, (res) => {
        if (res.statusCode !== 200) { res.resume(); return nein(new Error(`${pfad}: HTTP ${res.statusCode}`)); }
        const teile = [];
        res.on('data', (c) => teile.push(c));
        res.on('end', () => ok(Buffer.concat(teile).toString('utf8')));
      });
      req.on('timeout', () => req.destroy(new Error(`${pfad}: keine Antwort`)));
      req.on('error', nein);
    });
  }

  canConfig(name) {
    return new Promise((ok, nein) => {
      let gesamt = -1;
      let daten = Buffer.alloc(0);
      const zeit = setTimeout(() => { aufraeumen(); nein(new Error('CAN-Konfiguration: keine Antwort')); }, 8000);
      const aufraeumen = () => { clearTimeout(zeit); this.off('rahmen', hoeren); };
      const hoeren = (r) => {
        if (r.befehl !== BEFEHL.CONFIG_DATEN) return;
        if (gesamt < 0 && (r.laenge === 6 || r.laenge === 7)) {
          gesamt = r.daten.readUInt32BE(0);
          return;
        }
        if (gesamt >= 0 && r.laenge === 8) {
          daten = Buffer.concat([daten, r.daten]);
          if (daten.length >= gesamt) {
            aufraeumen();
            try {
              // 4 Byte unkomprimierte Länge, dann zlib
              ok(zlib.inflateSync(daten.subarray(4, gesamt)).toString('utf8'));
            } catch (e) { nein(new Error('CAN-Konfiguration: ' + e.message)); }
          }
        }
      };
      this.on('rahmen', hoeren);
      try {
        const n = Buffer.alloc(8);
        n.write(name, 'latin1');
        this.senden(BEFEHL.CONFIG_ANFRAGE, [...n]);
      } catch (e) { aufraeumen(); nein(e); }
    });
  }
}

function zahl(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = String(v).startsWith('0x') ? parseInt(v, 16) : Number(v);
  return Number.isFinite(n) ? n : null;
}

// lokomotive.cs2: Textformat mit "lokomotive", " .name=…", " .uid=0x…", " .funktionen", "  ..nr=…"
function loksAusCs2(text) {
  const loks = [];
  let lok = null;
  let fkt = null;
  for (const roh of text.split(/\r?\n/)) {
    if (/^lokomotive\s*$/.test(roh)) { lok = { name: '', uid: null, adresse: null, typ: '', funktionen: [] }; loks.push(lok); fkt = null; continue; }
    if (!lok) continue;
    let m;
    if ((m = roh.match(/^ \.(\w+)=(.*)$/))) {
      fkt = null;
      const [, k, v] = m;
      if (k === 'name') lok.name = v;
      else if (k === 'uid') lok.uid = zahl(v);
      else if (k === 'adresse') lok.adresse = zahl(v);
      else if (k === 'typ') lok.typ = v;
    } else if (/^ \.funktionen/.test(roh)) {
      fkt = { nr: lok.funktionen.length, typ: 0 };
      lok.funktionen.push(fkt);
    } else if (fkt && (m = roh.match(/^ \.\.(\w+)=(.*)$/))) {
      if (m[1] === 'nr') fkt.nr = zahl(m[2]);
      if (m[1] === 'typ') fkt.typ = zahl(m[2]);
    }
  }
  return loks
    .filter((l) => l.name && l.uid !== null)
    .map((l) => ({ ...l, funktionen: l.funktionen.filter((f) => f.typ) }));
}

function lokeAusJson(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('/app/api/loks: kein JSON'); }
  const liste = Array.isArray(j) ? j : Array.isArray(j.loks) ? j.loks : Object.values(j);
  return liste
    .filter((l) => l && typeof l === 'object' && l.name)
    .map((l) => ({
      name: l.name,
      uid: zahl(l.uid),
      adresse: zahl(l.address ?? l.adresse),
      typ: l.dectyp || l.typ || l.protocol || '',
      funktionen: (l.funktionen || l.functions || [])
        .map((f, i) => ({ nr: zahl(f.nr) ?? i, typ: zahl(f.typ ?? f.type) || 0 }))
        .filter((f) => f.typ),
    }))
    .filter((l) => l.uid !== null);
}

module.exports = { CS3, uidAus, rahmen, leseRahmen, BEFEHL, loksAusCs2 };
