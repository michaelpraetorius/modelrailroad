'use strict';
// Sichere Verbindung: dieselbe App zusätzlich über https://<name>.duckdns.org:8443.
// Damit zeigt Safari keine Warnung „Diese Verbindung ist nicht sicher“ mehr.
// Zertifikat von Let's Encrypt (lib/acme.js), Dateien in zertifikat/ (nicht im Repo).
// Erneuert sich selbst, wenn weniger als 30 Tage übrig sind. Ein Fehler hier stört nie die Bahn.

const fs = require('fs');
const path = require('path');
const https = require('https');
const acme = require('./acme');

const ORDNER = path.join(__dirname, '..', 'zertifikat');
const KONTO = path.join(ORDNER, 'konto.pem');
const SCHLUESSEL = path.join(ORDNER, 'schluessel.pem');
const KETTE = path.join(ORDNER, 'kette.pem');
const INFO = path.join(ORDNER, 'info.json');

// Nur für Tests (Pebble statt Let's Encrypt): ACME_VERZEICHNIS, ACME_CA, DUCKDNS_BASIS, ACME_WARTEN
const TESTUMGEBUNG = process.env.ACME_VERZEICHNIS ? {
  verzeichnis: process.env.ACME_VERZEICHNIS, ca: fs.readFileSync(process.env.ACME_CA),
  duckBasis: process.env.DUCKDNS_BASIS, wartezeit: Number(process.env.ACME_WARTEN || 500),
} : {};

class Sicher {
  constructor({ handler, einst, ipHolen }) {
    this.handler = handler;
    this.einst = einst;          // Funktion → aktuelle Einstellungen
    this.ipHolen = ipHolen;      // Funktion → Heimnetz-IP dieses Rechners
    this.server = null;
    this.laeuft = false;         // Zertifikat wird gerade geholt
    this.protokoll = [];
    this.fehler = '';
    this.port = null;
  }
  cfg() { return this.einst().sicher || {}; }
  info() { try { return JSON.parse(fs.readFileSync(INFO, 'utf8')); } catch { return null; } }
  log(t) {
    const z = new Date().toLocaleTimeString('de-DE') + ' ' + t;
    this.protokoll.push(z); this.protokoll = this.protokoll.slice(-12);
    console.log('[https]', t);
  }
  // Adresse für QR-Codes, wenn alles bereit ist
  adresse() {
    const c = this.cfg(), i = this.info();
    if (!c.an || !this.server || !i || i.name !== c.subdomain + '.duckdns.org') return null;
    if (new Date(i.bis) < new Date()) return null;
    return `https://${i.name}${this.port === 443 ? '' : ':' + this.port}/`;
  }
  status() {
    const c = this.cfg(), i = this.info();
    return {
      an: !!c.an, subdomain: c.subdomain || '', hatToken: !!c.token, port: c.port || 8443,
      name: i && i.name, bis: i && i.bis, adresse: this.adresse(), laeuft: this.laeuft,
      fehler: this.fehler, protokoll: this.protokoll,
    };
  }
  start() {
    this.starteServer();
    // Bei jedem Start und dann zweimal am Tag prüfen, ob ein neues Zertifikat fällig ist
    setTimeout(() => this.pruefen(), 20000);
    setInterval(() => this.pruefen(), 12 * 3600 * 1000).unref();
  }
  starteServer() {
    const c = this.cfg();
    if (!c.an || !fs.existsSync(KETTE) || !fs.existsSync(SCHLUESSEL)) {
      if (this.server) { this.server.close(); this.server = null; this.log('ausgeschaltet'); }
      return;
    }
    const port = Number(c.port) || 8443;
    try {
      if (this.server && this.port === port) { this.server.setSecureContext({ key: fs.readFileSync(SCHLUESSEL), cert: fs.readFileSync(KETTE) }); return; }
      if (this.server) { this.server.close(); this.server = null; }
      const s = https.createServer({ key: fs.readFileSync(SCHLUESSEL), cert: fs.readFileSync(KETTE) }, this.handler);
      s.on('error', (e) => { this.fehler = 'HTTPS-Port ' + port + ': ' + e.message; this.log(this.fehler); this.server = null; });
      s.on('tlsClientError', () => {});
      s.listen(port, () => { this.log('läuft auf Port ' + port); });
      this.server = s; this.port = port;
    } catch (e) { this.fehler = e.message; this.log('Start fehlgeschlagen: ' + e.message); }
  }
  async pruefen() {
    const c = this.cfg();
    if (!c.an || !c.subdomain || !c.token || this.laeuft) return;
    const i = this.info();
    const passt = i && i.name === c.subdomain + '.duckdns.org';
    if (passt && new Date(i.bis) - Date.now() > 30 * 86400 * 1000) {
      // Nur die Adresse bei DuckDNS aktuell halten (falls der Mac eine neue IP bekommen hat)
      const ip = this.ipHolen();
      if (ip && ip !== i.ip) {
        try { await acme.duck(TESTUMGEBUNG.duckBasis || 'https://www.duckdns.org', c.subdomain, c.token, { ip }, TESTUMGEBUNG.ca); i.ip = ip; fs.writeFileSync(INFO, JSON.stringify(i, null, 2)); this.log(i.name + ' → ' + ip); } catch (e) { this.log(e.message); }
      }
      return;
    }
    if (passt || !this.fehler) await this.holen().catch(() => {});
  }
  async holen() {
    if (this.laeuft) throw new Error('Läuft schon');
    const c = this.cfg();
    if (!/^[a-z0-9-]+$/i.test(c.subdomain || '')) throw new Error('Erst die DuckDNS-Subdomain eintragen');
    if (!c.token) throw new Error('Erst den DuckDNS-Token eintragen');
    this.laeuft = true; this.fehler = ''; this.protokoll = [];
    try {
      fs.mkdirSync(ORDNER, { recursive: true, mode: 0o700 });
      if (!fs.existsSync(KONTO)) fs.writeFileSync(KONTO, acme.neuesKonto(), { mode: 0o600 });
      const ip = this.ipHolen();
      const r = await acme.holen({
        subdomain: c.subdomain.toLowerCase(), token: c.token, ip, kontoPem: fs.readFileSync(KONTO, 'utf8'),
        test: !!c.test, log: (t) => this.log(t), ...TESTUMGEBUNG,
      });
      fs.writeFileSync(SCHLUESSEL, r.schluessel, { mode: 0o600 });
      fs.writeFileSync(KETTE, r.kette);
      fs.writeFileSync(INFO, JSON.stringify({ name: c.subdomain.toLowerCase() + '.duckdns.org', bis: r.bis, ip, test: !!c.test }, null, 2));
      this.starteServer();
      return this.status();
    } catch (e) {
      this.fehler = e.message; this.log('Fehler: ' + e.message);
      throw e;
    } finally { this.laeuft = false; }
  }
}

module.exports = { Sicher };
