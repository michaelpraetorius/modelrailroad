'use strict';
// Let's-Encrypt-Zertifikat per ACME v2 mit DNS-Prüfung über DuckDNS – nur mit Node-Bordmitteln
// (kein npm), läuft also auf dem Mac und auf dem Raspberry Pi.
//
// Ablauf: Konto anlegen → Auftrag für den Namen → Prüf-Text (TXT) bei DuckDNS setzen →
// Let's Encrypt prüft → Zertifikat abholen → TXT wieder löschen.

const crypto = require('crypto');
const https = require('https');
const http = require('http');

const LE = 'https://acme-v02.api.letsencrypt.org/directory';
const LE_TEST = 'https://acme-staging-v02.api.letsencrypt.org/directory';

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const warten = (ms) => new Promise((r) => setTimeout(r, ms));

function anfrage(url, { method = 'GET', body = null, kopf = {}, ca = null } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'http:' ? http : https;
    const req = mod.request(u, { method, headers: { 'User-Agent': 'christbaum-express', ...kopf }, timeout: 30000, ...(ca ? { ca } : {}) }, (res) => {
      const teile = [];
      res.on('data', (d) => teile.push(d));
      res.on('end', () => resolve({ status: res.statusCode, kopf: res.headers, text: Buffer.concat(teile).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung: ' + u.host)));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------- CSR (Zertifikatsanfrage) von Hand in DER ----------
function laenge(n) {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | b.length, ...b]);
}
const tlv = (tag, ...inhalt) => { const c = Buffer.concat(inhalt); return Buffer.concat([Buffer.from([tag]), laenge(c.length), c]); };
function oid(text) {
  const t = text.split('.').map(Number);
  const b = [40 * t[0] + t[1]];
  for (const z of t.slice(2)) {
    const s = [z & 0x7f];
    let n = z >> 7;
    while (n > 0) { s.unshift(0x80 | (n & 0x7f)); n >>= 7; }
    b.push(...s);
  }
  return tlv(0x06, Buffer.from(b));
}
function csr(name, schluessel) {
  const spki = crypto.createPublicKey(schluessel).export({ type: 'spki', format: 'der' });
  const subjekt = tlv(0x30, tlv(0x31, tlv(0x30, oid('2.5.4.3'), tlv(0x0c, Buffer.from(name)))));
  const san = tlv(0x30, oid('2.5.29.17'), tlv(0x04, tlv(0x30, tlv(0x82, Buffer.from(name)))));
  const attribute = tlv(0xa0, tlv(0x30, oid('1.2.840.113549.1.9.14'), tlv(0x31, tlv(0x30, san))));
  const info = tlv(0x30, tlv(0x02, Buffer.from([0])), subjekt, spki, attribute);
  const sig = crypto.sign('sha256', info, schluessel);
  return tlv(0x30, info, tlv(0x30, oid('1.2.840.10045.4.3.2')), tlv(0x03, Buffer.concat([Buffer.from([0]), sig])));
}

// ---------- ACME ----------
class Acme {
  constructor({ verzeichnis, kontoPem, ca }) {
    this.verzeichnis = verzeichnis;
    this.ca = ca || null;
    this.schluessel = crypto.createPrivateKey(kontoPem);
    const j = crypto.createPublicKey(this.schluessel).export({ format: 'jwk' });
    this.jwk = { crv: j.crv, kty: j.kty, x: j.x, y: j.y };
    this.daumen = b64u(crypto.createHash('sha256').update(JSON.stringify(this.jwk)).digest());
    this.kid = null;
    this.nonce = null;
  }
  async start() {
    const r = await anfrage(this.verzeichnis, { ca: this.ca });
    if (r.status !== 200) throw new Error('Let\'s Encrypt nicht erreichbar (' + r.status + ')');
    this.dir = JSON.parse(r.text);
  }
  async neueNonce() {
    const r = await anfrage(this.dir.newNonce, { method: 'HEAD', ca: this.ca });
    return r.kopf['replay-nonce'];
  }
  async post(url, nutzlast, { mitJwk = false, roh = false, versuch = 0 } = {}) {
    const nonce = this.nonce || await this.neueNonce();
    this.nonce = null;
    const kopf = { alg: 'ES256', nonce, url, ...(mitJwk || !this.kid ? { jwk: this.jwk } : { kid: this.kid }) };
    const p = b64u(JSON.stringify(kopf));
    const n = nutzlast === '' ? '' : b64u(JSON.stringify(nutzlast));
    const sig = crypto.sign('sha256', Buffer.from(p + '.' + n), { key: this.schluessel, dsaEncoding: 'ieee-p1363' });
    const r = await anfrage(url, {
      method: 'POST', ca: this.ca,
      kopf: { 'Content-Type': 'application/jose+json', ...(roh ? { Accept: 'application/pem-certificate-chain' } : {}) },
      body: JSON.stringify({ protected: p, payload: n, signature: b64u(sig) }),
    });
    if (r.kopf['replay-nonce']) this.nonce = r.kopf['replay-nonce'];
    let daten = null;
    if (!roh) { try { daten = JSON.parse(r.text); } catch {} }
    if (r.status >= 400) {
      if (daten && daten.type === 'urn:ietf:params:acme:error:badNonce' && versuch < 3) return this.post(url, nutzlast, { mitJwk, roh, versuch: versuch + 1 });
      throw new Error('Let\'s Encrypt: ' + ((daten && daten.detail) || r.status));
    }
    return { status: r.status, kopf: r.kopf, daten, text: r.text };
  }
  async konto() {
    const r = await this.post(this.dir.newAccount, { termsOfServiceAgreed: true }, { mitJwk: true });
    this.kid = r.kopf.location;
  }
  async warteAuf(url, fertig, sekunden) {
    const ende = Date.now() + sekunden * 1000;
    for (;;) {
      const r = await this.post(url, '');
      if (fertig(r.daten.status)) return r.daten;
      if (r.daten.status === 'invalid') {
        const fehler = (r.daten.challenges || []).map((c) => c.error && c.error.detail).filter(Boolean).join('; ');
        throw new Error('Prüfung fehlgeschlagen' + (fehler ? ': ' + fehler : ''));
      }
      if (Date.now() > ende) throw new Error('Let\'s Encrypt antwortet nicht rechtzeitig (' + r.daten.status + ')');
      await warten(3000);
    }
  }
}

// ---------- DuckDNS ----------
async function duck(basis, subdomain, token, extra, ca) {
  const u = new URL(basis + '/update');
  u.searchParams.set('domains', subdomain);
  u.searchParams.set('token', token);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  const r = await anfrage(u.toString(), { ca });
  if (!/^OK/.test(r.text.trim())) throw new Error('DuckDNS lehnt ab – Subdomain oder Token prüfen');
  return r.text;
}

// Zertifikat holen. Gibt { schluessel, kette, bis } zurück.
// opt: { subdomain, token, kontoPem, ip, test, log, verzeichnis, duckBasis, ca, wartezeit }
async function holen(opt) {
  const log = opt.log || (() => {});
  const name = opt.subdomain + '.duckdns.org';
  const duckBasis = opt.duckBasis || 'https://www.duckdns.org';
  // 1) Der Name zeigt auf diesen Rechner im Heimnetz
  if (opt.ip) { await duck(duckBasis, opt.subdomain, opt.token, { ip: opt.ip }, opt.ca); log(`${name} → ${opt.ip}`); }
  const acme = new Acme({ verzeichnis: opt.verzeichnis || (opt.test ? LE_TEST : LE), kontoPem: opt.kontoPem, ca: opt.ca });
  await acme.start();
  await acme.konto();
  log('Konto bei Let\'s Encrypt bereit');
  const auftrag = await acme.post(acme.dir.newOrder, { identifiers: [{ type: 'dns', value: name }] });
  const auftragUrl = auftrag.kopf.location;
  for (const authUrl of auftrag.daten.authorizations) {
    const auth = (await acme.post(authUrl, '')).daten;
    if (auth.status === 'valid') continue;
    const ch = auth.challenges.find((c) => c.type === 'dns-01');
    if (!ch) throw new Error('Keine DNS-Prüfung angeboten');
    const wert = b64u(crypto.createHash('sha256').update(ch.token + '.' + acme.daumen).digest());
    await duck(duckBasis, opt.subdomain, opt.token, { txt: wert }, opt.ca);
    log('Prüf-Eintrag gesetzt, warte, bis er überall bekannt ist …');
    try {
      await warten(opt.wartezeit != null ? opt.wartezeit : 60000);
      await acme.post(ch.url, {});
      await acme.warteAuf(authUrl, (s) => s === 'valid', 120);
      log('Let\'s Encrypt hat den Namen bestätigt');
    } finally {
      duck(duckBasis, opt.subdomain, opt.token, { txt: 'leer', clear: 'true' }, opt.ca).catch(() => {});
    }
  }
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  await acme.post(auftrag.daten.finalize, { csr: b64u(csr(name, privateKey)) });
  const fertig = await acme.warteAuf(auftragUrl, (s) => s === 'valid', 120);
  const kette = (await acme.post(fertig.certificate, '', { roh: true })).text;
  const bis = new crypto.X509Certificate(kette).validTo;
  log('Zertifikat erhalten, gültig bis ' + bis);
  return { schluessel: privateKey.export({ type: 'pkcs8', format: 'pem' }), kette, bis: new Date(bis).toISOString() };
}

function neuesKonto() {
  return crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
}

module.exports = { holen, neuesKonto, csr, duck };
