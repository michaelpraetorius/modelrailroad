'use strict';
// Lichtstimmung mit Philips Hue: ausgewählte Lampen begleiten die Fahrt.
// Spricht die Hue Bridge direkt im Heimnetz an (lokale Hue-API v1, keine Cloud, kein npm).
//
// Ablauf: beim Start den Zustand der gewählten (leuchtenden) Lampen merken → in ca. 5 s auf
// warmes, gedimmtes Kerzenlicht → während der Fahrt Kerzenflackern (eingebauter Hue-Effekt
// „Kerze“, sonst nachgebaut, je Lampe höchstens eine Änderung pro Sekunde, nie heller) → bei Ankunft, Anhalten oder „Fahrt beenden“ den gemerkten Zustand in ca. 3 s
// wiederherstellen. Ein Fehler beim Licht darf nie eine Fahrt stoppen: alles hier fängt
// seine Fehler selbst und schreibt sie nur ins Protokoll.

const http = require('http');
const https = require('https');

const GERAET = 'christbaum-express#macmini';
const WARM = { ct: 470, xy: [0.5268, 0.4133], bri: 80 }; // ca. 2100 K, gedimmt (≈ 31 %)
// Kerzenflackern: Lampen mit eingebautem Effekt „Kerze“ (Hue-API v2) flackern selbst – fein und
// ohne Last für die Bridge. Ältere Lampen flackern nachgebaut: reihum, je Lampe höchstens eine
// Änderung pro Sekunde, und NIE heller als das gedimmte Kerzenlicht (nur nach unten).
const KERZE_PROZENT = 30;      // Helligkeit beim eingebauten Kerzeneffekt (v2, Prozent)
const FLACKERN_UNTEN = 0.55;   // nachgebaut: zwischen 55 % und 100 % des Kerzenlichts

// Eine Anfrage an die Bridge. Neuere Bridges sprechen HTTPS mit eigenem Zertifikat (nicht
// prüfbar), ältere nur HTTP – darum erst HTTPS, bei Verbindungsfehler HTTP.
function anfrage(ip, methode, pfad, koerper, ms = 3000, kopf = null) {
  const text = koerper === undefined ? undefined : JSON.stringify(koerper);
  const einmal = (modul, port) => new Promise((ok, nein) => {
    const req = modul.request({
      host: ip, port, method: methode, path: pfad, timeout: ms, rejectUnauthorized: false,
      headers: { ...(kopf || {}), ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}) },
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { d += c; });
      res.on('end', () => { try { ok(JSON.parse(d)); } catch { nein(new Error('Antwort der Bridge unlesbar')); } });
    });
    req.on('timeout', () => req.destroy(new Error('Bridge antwortet nicht')));
    req.on('error', nein);
    if (text) req.write(text);
    req.end();
  });
  return einmal(https, 443).catch(() => einmal(http, 80));
}

// Hue-API v2 (für die eingebauten Effekte „Kerze“ der neueren Lampen). Der Schlüssel aus
// dem Koppeln gilt dort als „hue-application-key“.
async function v2(ip, schluessel, methode, pfad, koerper) {
  const a = await anfrage(ip, methode, '/clip/v2' + pfad, koerper, 3000, { 'hue-application-key': schluessel });
  if (a && Array.isArray(a.errors) && a.errors.length) throw new Error(a.errors.map((e) => e.description).join('; '));
  return a;
}

// Welche v1-Lampe (z. B. „11“) hat welche v2-Kennung, und kann sie den Effekt „candle“?
async function kerzenLampen(ip, schluessel) {
  const a = await v2(ip, schluessel, 'GET', '/resource/light');
  const karte = {};
  for (const l of (a && a.data) || []) {
    const m = String(l.id_v1 || '').match(/^\/lights\/(\d+)$/);
    if (!m) continue;
    const werte = (l.effects && l.effects.effect_values) || [];
    karte[m[1]] = { rid: l.id, kerze: werte.includes('candle'), effekte: werte };
  }
  return karte;
}

// Fehlerliste der Hue-API ([{error:{type,description}}]) in eine Ausnahme verwandeln
function pruefen(antwort) {
  const f = Array.isArray(antwort) && antwort.find((x) => x && x.error);
  if (f) throw Object.assign(new Error(f.error.description || 'Fehler der Bridge'), { hueTyp: f.error.type });
  return antwort;
}

// Bridges im Heimnetz über den Dienst von Philips finden
function suchen() {
  return new Promise((ok, nein) => {
    https.get('https://discovery.meethue.com/', { timeout: 6000 }, (res) => {
      let d = '';
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        try { ok((JSON.parse(d) || []).map((b) => ({ id: b.id, ip: b.internalipaddress }))); }
        catch { nein(new Error('Suche ging nicht – IP-Adresse der Bridge bitte von Hand eintragen')); }
      });
    }).on('timeout', function () { this.destroy(new Error('Suche dauert zu lange')); }).on('error', nein);
  });
}

// Koppeln: klappt nur, wenn kurz vorher der runde Knopf auf der Bridge gedrückt wurde
async function koppeln(ip) {
  try {
    const a = pruefen(await anfrage(ip, 'POST', '/api', { devicetype: GERAET }));
    const name = a[0] && a[0].success && a[0].success.username;
    if (!name) throw new Error('Unerwartete Antwort der Bridge');
    return { schluessel: name };
  } catch (e) {
    if (e.hueTyp === 101) return { warten: true }; // Knopf noch nicht gedrückt
    throw e;
  }
}

async function lampen(ip, schluessel) {
  const a = await anfrage(ip, 'GET', `/api/${schluessel}/lights`);
  pruefen(Array.isArray(a) ? a : []);
  return Object.entries(a || {}).map(([id, l]) => ({
    id, name: l.name, typ: l.type || '', erreichbar: !(l.state && l.state.reachable === false),
  }));
}

function log(text) {
  console.log(`[hue] ${new Date().toLocaleTimeString('de-DE')} ${text}`);
}

class Lichtstimmung {
  constructor(holeEinstellungen) {
    this.einst = holeEinstellungen;
    this.aktiv = false;
    this.gemerkt = null;   // id → Zustand vor der Fahrt
    this.kerzen = {};      // id → v2-Kennung der Lampen mit eingebautem Kerzeneffekt
    this.nachgebaut = [];  // ids, die nachgebaut flackern
    this.namen = {};       // id → Name (für die Anzeige „Jetzt läuft“)
    this.uhr = null;
    this.warte = null;
    this.kette = Promise.resolve(); // Start und Ende nacheinander, nie durcheinander
    this.reihum = 0;
  }

  cfg() {
    const h = (this.einst() || {}).hue || {};
    return { an: !!h.an, ip: String(h.ip || '').trim(), schluessel: String(h.schluessel || ''), lampen: (h.lampen || []).map(String) };
  }

  bereit() {
    const c = this.cfg();
    return c.an && c.ip && c.schluessel && c.lampen.length ? c : null;
  }

  // Für die Anzeige in der Einrichtung
  status() {
    const c = this.cfg();
    const lampen = Object.keys(this.gemerkt || {}).map((id) => ({
      id, name: this.namen[id] || `Lampe ${id}`, kerze: !!this.kerzen[id],
    }));
    return { eingerichtet: !!this.bereit(), an: c.an, aktiv: this.aktiv, lampen };
  }

  setzen(c, id, zustand) {
    return anfrage(c.ip, 'PUT', `/api/${c.schluessel}/lights/${id}/state`, zustand).then(pruefen);
  }

  // Fahrt beginnt
  start() {
    const c = this.bereit();
    if (!c || this.aktiv) return;
    this.aktiv = true;
    this.kette = this.kette.then(async () => {
      const gemerkt = {};
      for (const id of c.lampen) {
        try {
          const l = await anfrage(c.ip, 'GET', `/api/${c.schluessel}/lights/${id}`);
          if (!l || !l.state) continue;
          // Nur Lampen, die gerade leuchten, machen mit. Ausgeschaltete bleiben unberührt –
          // so schaltet die Lichtstimmung nie etwas ein, das aus war, und am Ende nie etwas aus.
          if (!l.state.on || l.state.reachable === false) { log(`Lampe ${id} (${l.name || ''}) ist aus – bleibt unberührt`); continue; }
          gemerkt[id] = l.state;
          this.namen[id] = l.name || `Lampe ${id}`;
        } catch (e) { log(`Lampe ${id} nicht lesbar: ${e.message}`); }
      }
      this.gemerkt = gemerkt;
      if (!this.aktiv) return; // schon wieder angehalten
      // 1) in 5 s weich auf gedimmtes, warmes Kerzenlicht
      for (const [id, s] of Object.entries(gemerkt)) {
        const z = { bri: WARM.bri, transitiontime: 50 };
        if ('ct' in s) z.ct = WARM.ct; else if ('xy' in s) z.xy = WARM.xy;
        await this.setzen(c, id, z).catch((e) => log(`Lampe ${id}: ${e.message}`));
      }
      // 2) Welche Lampen können den eingebauten Kerzeneffekt?
      let karte = {};
      try { karte = await kerzenLampen(c.ip, c.schluessel); } catch (e) { log(`Effekte nicht lesbar (${e.message}) – flackere nachgebaut`); }
      this.kerzen = {};
      this.nachgebaut = [];
      for (const id of Object.keys(gemerkt)) {
        if (karte[id] && karte[id].kerze) this.kerzen[id] = karte[id].rid; else this.nachgebaut.push(id);
      }
      log(`Lichtstimmung an – Kerzeneffekt: ${Object.keys(this.kerzen).join(', ') || 'keine'} · nachgebaut: ${this.nachgebaut.join(', ') || 'keine'}`);
      clearInterval(this.uhr);
      clearTimeout(this.warte);
      this.warte = setTimeout(() => this.flackernStarten(c), 5500); // erst, wenn das Dimmen fertig ist
    }).catch((e) => log(`Start: ${e.message}`));
  }

  flackernStarten(c) {
    if (!this.aktiv) return;
    for (const [id, rid] of Object.entries(this.kerzen)) {
      v2(c.ip, c.schluessel, 'PUT', `/resource/light/${rid}`, { dimming: { brightness: KERZE_PROZENT }, effects: { effect: 'candle' } })
        .catch((e) => { log(`Lampe ${id}: Kerzeneffekt ging nicht (${e.message}) – flackere nachgebaut`); delete this.kerzen[id]; this.nachgebaut.push(id); });
    }
    const n = Math.max(1, this.nachgebaut.length);
    // reihum: bei 4 Lampen alle 0,25 s eine, also jede Lampe einmal pro Sekunde
    this.uhr = setInterval(() => this.flackern(), Math.max(250, Math.round(1000 / n)));
  }

  // Nachgebautes Kerzenflackern: eine Lampe reihum, nur dunkler als das Kerzenlicht, weich
  flackern() {
    const c = this.cfg();
    const ids = this.nachgebaut;
    if (!this.aktiv || !ids.length || !c.ip) return;
    const id = ids[this.reihum++ % ids.length];
    // meist leichtes Wabern, ab und zu ein tieferes Einknicken wie bei einem Luftzug
    const tief = Math.random() < 0.15;
    const faktor = tief ? FLACKERN_UNTEN + Math.random() * 0.15 : 0.8 + Math.random() * 0.2;
    const bri = Math.max(1, Math.round(WARM.bri * faktor));
    this.setzen(c, id, { bri, transitiontime: tief ? 3 : 6 }).catch(() => {});
  }

  // Ankunft, Anhalten, Fahrt beenden: alles wieder wie vorher
  ende() {
    if (!this.aktiv) return;
    this.aktiv = false;
    clearInterval(this.uhr);
    clearTimeout(this.warte);
    this.uhr = null;
    const c = this.cfg();
    const kerzen = this.kerzen;
    this.kerzen = {};
    this.nachgebaut = [];
    this.kette = this.kette.then(async () => {
      const gemerkt = this.gemerkt || {};
      this.gemerkt = null;
      for (const [id, s] of Object.entries(gemerkt)) {
        // Hat jemand die Lampe während der Fahrt ausgeschaltet (Apple Home, Schalter)? Dann bleibt sie aus.
        try {
          const jetzt = await anfrage(c.ip, 'GET', `/api/${c.schluessel}/lights/${id}`);
          if (!jetzt || !jetzt.state || !jetzt.state.on) { log(`Lampe ${id} ist inzwischen aus – bleibt aus`); continue; }
        } catch (e) { log(`Lampe ${id} nicht lesbar: ${e.message}`); continue; }
        if (kerzen[id]) {
          await v2(c.ip, c.schluessel, 'PUT', `/resource/light/${kerzen[id]}`, { effects: { effect: 'no_effect' } })
            .catch((e) => log(`Lampe ${id}: Effekt aus ging nicht (${e.message})`));
        }
        const z = { transitiontime: 30 };
        if (typeof s.bri === 'number') z.bri = s.bri;
        if (s.colormode === 'ct' && typeof s.ct === 'number') z.ct = s.ct;
        else if (s.colormode === 'xy' && Array.isArray(s.xy)) z.xy = s.xy;
        else if (s.colormode === 'hs' && typeof s.hue === 'number') { z.hue = s.hue; z.sat = s.sat; }
        // kein „on“: die Lichtstimmung schaltet nie etwas ein oder aus
        await this.setzen(c, id, z).catch((e) => log(`Lampe ${id} zurück: ${e.message}`));
      }
      if (Object.keys(gemerkt).length) log(`Licht wie vorher (Lampen ${Object.keys(gemerkt).join(', ')})`);
    }).catch((e) => log(`Ende: ${e.message}`));
  }
}

module.exports = { Lichtstimmung, suchen, koppeln, lampen, anfrage, kerzenLampen };
