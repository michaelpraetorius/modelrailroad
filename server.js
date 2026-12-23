#!/usr/bin/env node
'use strict';
// Christbaum-Express – kleine Webapp, mit der die Familie vom Telefon aus
// die Lok um den Christbaum fahren lässt. Keine Abhängigkeiten, nur Node.js.
//
//   node server.js            startet auf Port 8080 (siehe einstellungen.json)
//   PORT=80 node server.js    anderer Port

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { CS3, uidAus } = require('./lib/cs3');
const { Ablauf } = require('./lib/ablauf');
const E = require('./lib/einstellungen');
const update = require('./lib/update');
const hue = require('./lib/hue');
const homepod = require('./lib/homepod');

let einst = E.laden();
const PORT = Number(process.env.PORT) || einst.port || 8080;
const OEFFENTLICH = path.join(__dirname, 'public');
const MUSIK = path.join(OEFFENTLICH, 'musik');

const cs3 = new CS3(process.env.CS3_HOST || einst.cs3.host);
const ablauf = new Ablauf(cs3, () => einst);

// ---- Live-Zustand an alle offenen Telefone (Server-Sent Events) -------------
const zuhoerer = new Set();

function zustand() {
  return {
    stand: STAND,
    verbunden: cs3.verbunden,
    lok: einst.lok.name || '',
    lokEingerichtet: einst.lok.uid !== null && einst.lok.uid !== undefined,
    ...ablauf.zustand(),
    startIn: geplanterStart ? Math.max(1, Math.ceil((geplanterStart.um - Date.now()) / 1000)) : 0,
    knoepfe: einst.knoepfe.map((k) => ({
      id: k.id, text: k.text, symbol: k.symbol, art: k.art,
      an: k.art === 'schalten'
        ? !!ablauf.funktionsZustand[Number(einst.funktionen[Array.isArray(k.funktion) ? k.funktion[0] : k.funktion])]
        : false,
    })),
  };
}

let geplant = null;
function verteilen() {
  if (geplant) return;
  geplant = setTimeout(() => {
    geplant = null;
    const nachricht = `data: ${JSON.stringify(zustand())}\n\n`;
    for (const res of zuhoerer) res.write(nachricht);
  }, 30);
}

cs3.on('status', verteilen);
ablauf.on('zustand', verteilen);
ablauf.on('funktionen', verteilen);
// Stimmen und Geräusche für die Handys (datei: null = alles verstummt)
ablauf.on('klang', ({ datei }) => {
  const nachricht = `event: klang\ndata: ${JSON.stringify({ datei })}\n\n`;
  for (const res of zuhoerer) res.write(nachricht);
});
// Schaltet jemand an der CS3 selbst eine Funktion, zeigen die Telefone das auch
cs3.on('funktion', ({ uid, nr, an }) => {
  if (uid === einst.lok.uid && ablauf.funktionsZustand[nr] !== an) {
    ablauf.funktionsZustand[nr] = an;
    verteilen();
  }
});
cs3.on('tempo', ({ uid, wert }) => { if (uid === einst.lok.uid) ablauf.tempoJetzt = wert; });

setInterval(() => { for (const res of zuhoerer) res.write(': ping\n\n'); }, 20000);

// ---- Start mit Verzögerung (z. B. von Siri oder einer Home-Automation) ----------
let geplanterStart = null;
function startPlanen(sek) {
  startAbsagen();
  const um = Date.now() + sek * 1000;
  const zeit = setTimeout(() => {
    startAbsagen();
    ablauf.starten().catch((e) => console.log('[start] geplanter Start ging nicht:', e.message));
  }, sek * 1000);
  const uhr = setInterval(verteilen, 1000);
  geplanterStart = { um, zeit, uhr };
  console.log(`[start] Fahrt startet in ${sek} Sekunden`);
  verteilen();
}
function startAbsagen() {
  if (!geplanterStart) return false;
  clearTimeout(geplanterStart.zeit);
  clearInterval(geplanterStart.uhr);
  geplanterStart = null;
  verteilen();
  return true;
}

// ---- HTTP ---------------------------------------------------------------------
const STAND = 'Weihnachtsfahrt 72 · 23.12.';

const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

function json(res, code, daten) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(daten));
}

function fehler(res, e) {
  const code = e.code === 'NICHT_VERBUNDEN' || e.code === 'KEINE_LOK' ? 503 : 400;
  json(res, code, { fehler: e.message, code: e.code || null });
}

function koerper(req) {
  return new Promise((ok, nein) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 1e6) req.destroy(); });
    req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { nein(new Error('Ungültige Daten')); } });
    req.on('error', nein);
  });
}

// Lieder für die Fahrten: public/musik/ – und eigene, kürzere für die Kurze Runde in public/musik/kurz/
function musikDateien(unter = '') {
  try {
    const ordner = unter ? path.join(MUSIK, unter) : MUSIK;
    return fs.readdirSync(ordner).filter((f) => /\.(mp3|m4a|ogg|wav)$/i.test(f) && !f.startsWith('.'))
      .map((f) => '/musik/' + (unter ? unter + '/' : '') + encodeURIComponent(f));
  } catch { return []; }
}

function adressen() {
  const liste = [];
  for (const [name, netze] of Object.entries(os.networkInterfaces())) {
    for (const n of netze || []) {
      if (n.family === 'IPv4' && !n.internal) liste.push({ name, adresse: n.address });
    }
  }
  // Heimnetz (192.168.…) zuerst
  liste.sort((a, b) => (b.adresse.startsWith('192.168.') ? 1 : 0) - (a.adresse.startsWith('192.168.') ? 1 : 0));
  const normal = liste.map((x) => `http://${x.adresse}${PORT === 80 ? '' : ':' + PORT}/`);
  // Mit sicherer Verbindung zuerst die https-Adresse (ohne Warnung in Safari)
  const s = typeof sicher !== 'undefined' && sicher.adresse();
  return s ? [s, ...normal] : normal;
}
function heimIp() {
  for (const netze of Object.values(os.networkInterfaces())) {
    for (const n of netze || []) if (n.family === 'IPv4' && !n.internal && n.address.startsWith('192.168.')) return n.address;
  }
  return null;
}

// Kommt die Anfrage vom Mac selbst (Einrichtung im Browser am Mac)? Dann bleibt diese
// Seite stumm – alle Klänge kommen nur aus den Handys.
function vomServer(req) {
  const a = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (a === '127.0.0.1' || a === '::1') return true;
  return Object.values(os.networkInterfaces()).some((netze) => (netze || []).some((n) => n.address === a));
}

// Datei ausliefern; ein Lesefehler oder ein abgebrochener Download darf den Server nie beenden
function senden(strom, res) {
  strom.on('error', (e) => { console.log('[datei]', e.message); res.destroy(); });
  res.on('close', () => strom.destroy());
  strom.pipe(res);
}

// Musik, Wind und Glöckchen gehen schon leiser ans Handy (das iPhone lässt sich die
// Lautstärke nicht vorschreiben). Stufen à 1,5 dB: 6 ≈ 0,35 · 7 ≈ 0,30 · 5 ≈ 0,42.
const { leiser } = require('./lib/leiser');
function leiserStufen(rel) {
  if (/^\/musik\/(kurz\/)?[^/]+\.mp3$/i.test(rel)) return 6;
  if (/^\/klaenge\/wind\.mp3$/i.test(rel)) return 7;
  if (/^\/klaenge\/gloeckchen\.mp3$/i.test(rel)) return 5;
  if (/^\/klang\/jingle-bells\.wav$/i.test(rel)) return 6;
  return 0;
}
function wavLeiser(buf, stufen) {
  const b = Buffer.from(buf);
  const f = Math.pow(10, (-1.5 * stufen) / 20);
  let i = 12;
  while (i + 8 <= b.length) {
    const id = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4);
    if (id === 'data') { for (let j = i + 8; j + 1 < Math.min(b.length, i + 8 + n); j += 2) b.writeInt16LE(Math.round(b.readInt16LE(j) * f), j); break; }
    i += 8 + n + (n & 1);
  }
  return b;
}
const leiseAblage = new Map();
function leiseFassung(voll, st, stufen) {
  const alt = leiseAblage.get(voll);
  if (alt && alt.mtime === st.mtimeMs && alt.size === st.size) return alt.buf;
  const roh = fs.readFileSync(voll);
  const buf = voll.toLowerCase().endsWith('.wav') ? wavLeiser(roh, stufen) : leiser(roh, stufen);
  leiseAblage.set(voll, { mtime: st.mtimeMs, size: st.size, buf });
  return buf;
}

// Aus dem Speicher ausliefern, mit Bereichsanfragen (Safari besteht darauf)
function speicher(req, res, buf, kopf) {
  const n = buf.length;
  const bereich = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (bereich) {
    let start = bereich[1] ? Number(bereich[1]) : 0, ende = bereich[2] ? Math.min(Number(bereich[2]), n - 1) : n - 1;
    if (bereich[1] === '' && bereich[2] !== '') { start = Math.max(0, n - Number(bereich[2])); ende = n - 1; }
    if (!(start <= ende) || start >= n) { res.writeHead(416, { 'Content-Range': `bytes */${n}` }); return res.end(); }
    res.writeHead(206, { ...kopf, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${ende}/${n}`, 'Content-Length': ende - start + 1 });
    return res.end(req.method === 'HEAD' ? undefined : buf.subarray(start, ende + 1));
  }
  res.writeHead(200, { ...kopf, 'Accept-Ranges': 'bytes', 'Content-Length': n });
  res.end(req.method === 'HEAD' ? undefined : buf);
}

function datei(req, res, pfad) {
  let rel = decodeURIComponent(pfad);
  if (rel === '/' || rel === '') rel = '/index.html';
  // Hauptseite: Schilder mit CS3-Musik nur zeigen, wenn dafür ein Ereignis eingerichtet ist
  if (rel === '/index.html') {
    try {
      let html = fs.readFileSync(path.join(OEFFENTLICH, 'index.html'), 'utf8');
      // Schilder: in der Einrichtung ausgeblendete fallen weg; Schilder mit Lied aus der CS3 bzw. vom
      // Mac nur, wenn das Ereignis eingerichtet bzw. das Lied auf dem Mac vorhanden ist.
      const MIT_LIED = ['dialoge', 'kurzcs3', 'hintergrundcs3', 'weihnachtsmac', 'kurzmac', 'hintergrundmac'];
      html = html.replace(/<!-- karte:(\w+) -->[\s\S]*?<!-- \/karte -->\s*/g, (block, art) => {
        if ((einst.karten || {})[art] === false) return '';
        if (MIT_LIED.includes(art) && !ablauf.musikEreignisFuer(art)) return '';
        return block;
      });
      // QR-Code für nur eine Fahrt: /?fahrt=kurzmac zeigt nur dieses Schild (falls es sichtbar ist)
      const nur = new URL(req.url, 'http://x').searchParams.get('fahrt');
      if (nur && /^\w+$/.test(nur) && html.includes(`<!-- karte:${nur} -->`)) {
        html = html.replace(/<!-- karte:(\w+) -->[\s\S]*?<!-- \/karte -->\s*/g, (block, art) => (art === nur ? block : ''));
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : html);
    } catch (e) { console.log('[index]', e.message); }
  }
  if (rel === '/einrichtung') rel = '/einrichtung.html';
  if (rel === '/qr' || rel === '/qr.html') { res.writeHead(302, { Location: '/einrichtung#fahrten' }); return res.end(); }
  if (rel === '/geschichte') rel = '/geschichte.html';
  if (rel === '/steuerung') rel = '/steuerung.html';
  const voll = path.normalize(path.join(OEFFENTLICH, rel));
  if (!voll.startsWith(OEFFENTLICH + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(voll, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Nicht gefunden'); }
    const typ = TYPEN[path.extname(voll).toLowerCase()] || 'application/octet-stream';
    const kopf = { 'Content-Type': typ, 'Cache-Control': typ.startsWith('audio') ? 'max-age=86400' : 'no-cache' };
    const stufen = leiserStufen(rel.replace(/\\/g, '/'));
    if (stufen) {
      let buf;
      try { buf = leiseFassung(voll, st, stufen); } catch (e) { console.log('[leiser]', e.message); buf = null; }
      if (buf) return speicher(req, res, buf, { ...kopf, 'Cache-Control': 'no-cache' });
    }
    // Bereichsanfragen für Audio (Safari besteht darauf)
    const bereich = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (bereich) {
      let start, ende;
      if (bereich[1] === '' && bereich[2] !== '') { // „die letzten n Bytes“
        start = Math.max(0, st.size - Number(bereich[2]));
        ende = st.size - 1;
      } else {
        start = bereich[1] ? Number(bereich[1]) : 0;
        ende = bereich[2] ? Math.min(Number(bereich[2]), st.size - 1) : st.size - 1;
      }
      if (!(start <= ende) || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { ...kopf, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${ende}/${st.size}`, 'Content-Length': ende - start + 1 });
      return senden(fs.createReadStream(voll, { start, end: ende }), res);
    }
    res.writeHead(200, { ...kopf, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
    senden(fs.createReadStream(voll), res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/ereignisse') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`retry: 2000\ndata: ${JSON.stringify(zustand())}\n\n`);
      zuhoerer.add(res);
      res.on('error', () => zuhoerer.delete(res));
      req.on('close', () => zuhoerer.delete(res));
      return;
    }
    if (p === '/api/zustand') return json(res, 200, zustand());
    if (p === '/api/musik') return json(res, 200, { dateien: musikDateien(), kurz: musikDateien('kurz') });
    if (p === '/api/geraet') return json(res, 200, { stumm: vomServer(req) });
    if (p === '/api/adressen') return json(res, 200, { adressen: adressen() });

    if (req.method === 'POST' && p === '/api/start') {
      // /api/start?in=30 startet die Fahrt in 30 Sekunden (höchstens eine Stunde)
      const sek = Math.min(3600, Math.max(0, Math.round(Number(url.searchParams.get('in')) || 0)));
      if (sek > 0 && !ablauf.laeuft) {
        startPlanen(sek);
        return json(res, 200, { gestartet: false, startIn: sek });
      }
      startAbsagen();
      const gestartet = await ablauf.starten(url.searchParams.get('art') || undefined);
      return json(res, 200, { gestartet });
    }
    // Das Handy meldet, was mit Musik und Stimmen passiert (zur Fehlersuche, steht in protokoll/server.log)
    if (req.method === 'POST' && p === '/api/tonbericht') {
      let t = '';
      req.on('data', (c) => { if (t.length < 4000) t += c; });
      req.on('end', () => {
        const wer = (req.socket.remoteAddress || '').replace('::ffff:', '');
        console.log(`[ton ${wer}] ${new Date().toLocaleTimeString('de-DE')} ${t.slice(0, 600)}`);
        res.writeHead(204); res.end();
      });
      return;
    }
    if (req.method === 'POST' && p === '/api/halt') {
      startAbsagen();
      ablauf.anhalten();
      return json(res, 200, { ok: true });
    }
    // ---- Normale Steuerung (/steuerung) ----
    if (req.method === 'POST' && p === '/api/steuerung/los') {
      startAbsagen();
      return json(res, 200, { ok: await ablauf.losfahren() });
    }
    if (req.method === 'POST' && p === '/api/steuerung/stufe') {
      const d = await koerper(req);
      return json(res, 200, await ablauf.stufe(d.stufe));
    }
    if (req.method === 'POST' && p === '/api/steuerung/ton') {
      const d = await koerper(req);
      return json(res, 200, ablauf.geraeusche(d.an));
    }
    if (req.method === 'POST' && p === '/api/ton-aus') return json(res, 200, ablauf.tonNotaus());
    if (p === '/api/status') return json(res, 200, { ...ablauf.status(), handys: zuhoerer.size, stand: STAND });
    if (req.method === 'POST' && p === '/api/licht-aus') { ablauf.licht.ende(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && p === '/api/homepod/aus') { ablauf.homepods.notaus(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && p === '/api/steuerung/ende') {
      return json(res, 200, { ok: await ablauf.beenden() });
    }
    let m;
    if (req.method === 'POST' && (m = p.match(/^\/api\/knopf\/([\w-]+)$/))) {
      return json(res, 200, await ablauf.knopf(m[1]));
    }

    // ---- Einrichtung ----
    // Den Hue-Schlüssel nie an Handys ausliefern (jeder im WLAN kann diese Seite öffnen)
    const HUE_MASKE = '••• gekoppelt •••';
    const ohneSchluessel = (e) => ({ ...e, hue: { ...e.hue, schluessel: e.hue && e.hue.schluessel ? HUE_MASKE : '' },
      sicher: { ...e.sicher, token: e.sicher && e.sicher.token ? HUE_MASKE : '' } });
    if (p === '/api/einstellungen' && req.method === 'GET') return json(res, 200, ohneSchluessel(einst));
    if (p === '/api/einstellungen' && req.method === 'POST') {
      const neu = await koerper(req);
      if (neu.hue && (neu.hue.schluessel === HUE_MASKE || neu.hue.schluessel === undefined)) neu.hue.schluessel = einst.hue.schluessel;
      if (!neu.sicher || neu.sicher.token === HUE_MASKE || neu.sicher.token === undefined) neu.sicher = { ...(neu.sicher || einst.sicher), token: einst.sicher.token };
      einst = E.mischen(E.VORGABEN, neu);
      E.speichern(einst);
      try { sicher.starteServer(); } catch (e) { console.log('[https]', e.message); }
      cs3.setzeHost(einst.cs3.host);
      verteilen();
      return json(res, 200, ohneSchluessel(einst));
    }
    // ---- Sichere Verbindung (HTTPS über DuckDNS + Let's Encrypt) ----
    if (p === '/api/sicher' && req.method === 'GET') return json(res, 200, sicher.status());
    if (p === '/api/sicher/holen' && req.method === 'POST') {
      sicher.holen().catch(() => {}); // läuft im Hintergrund, Fortschritt über /api/sicher
      await new Promise((r) => setTimeout(r, 300));
      return json(res, 200, sicher.status());
    }
    // ---- Philips Hue (Einrichtung, Abschnitt 7) ----
    if (p === '/api/hue/suchen') return json(res, 200, { bridges: await hue.suchen() });
    if (p === '/api/hue/koppeln' && req.method === 'POST') {
      const d = await koerper(req);
      const ip = String(d.ip || '').trim();
      if (!ip) throw new Error('Erst die IP-Adresse der Bridge eintragen oder „Bridge suchen“');
      const r = await hue.koppeln(ip);
      if (r.schluessel) {
        einst = E.mischen(E.VORGABEN, { ...einst, hue: { ...einst.hue, ip, schluessel: r.schluessel } });
        E.speichern(einst);
        console.log('[hue] gekoppelt mit', ip);
        return json(res, 200, { gekoppelt: true });
      }
      return json(res, 200, { warten: true });
    }
    if (p === '/api/hue/lampen') {
      if (!einst.hue.ip || !einst.hue.schluessel) throw new Error('Erst „Hue verbinden“');
      const liste = await hue.lampen(einst.hue.ip, einst.hue.schluessel);
      let karte = {};
      try { karte = await hue.kerzenLampen(einst.hue.ip, einst.hue.schluessel); } catch {}
      for (const l of liste) l.kerze = !!(karte[l.id] && karte[l.id].kerze);
      return json(res, 200, { lampen: liste });
    }
    // ---- HomePods (nur Mac) ----
    if (p === '/api/homepod/geraete') {
      if (!homepod.AUF_DEM_MAC) return json(res, 200, { mac: false, geraete: [] });
      return json(res, 200, { mac: true, dateien: require('fs').existsSync(homepod.BETT), geraete: await homepod.geraete() });
    }
    if (p === '/api/playlists') {
      if (!homepod.AUF_DEM_MAC) return json(res, 200, { mac: false, playlists: [] });
      return json(res, 200, { mac: true, playlists: await homepod.playlists() });
    }
    if (p === '/api/nachher/probe' && req.method === 'POST') {
      if (ablauf.laeuft || ablauf.manuell.aktiv) throw new Error('Während einer Fahrt nicht');
      ablauf.homepods.nachherStarten('probe');
      return json(res, 200, { ok: true });
    }
    if (p === '/api/homepod/probe' && req.method === 'POST') {
      if (ablauf.laeuft || ablauf.manuell.aktiv) throw new Error('Während einer Fahrt laufen die HomePods schon');
      const hc = ablauf.homepods.cfg();
      if (!hc.geraete.length) throw new Error('Erst einen HomePod einschalten');
      if (!hc.an) throw new Error('Erst „HomePods an“ einschalten');
      if (!ablauf.homepods.bereit()) throw new Error('Die Geräusch-Dateien fehlen noch (public/klaenge/homepod-bett.m4a)');
      ablauf.homepods.start('probe', 0);
      setTimeout(() => ablauf.homepods.ereignis('schlitten'), 6000);
      setTimeout(() => { if (!ablauf.laeuft && !ablauf.manuell.aktiv) ablauf.homepods.ende(); }, 35000);
      return json(res, 200, { ok: true, sekunden: 35 });
    }
    if (p === '/api/hue/probe' && req.method === 'POST') {
      if (ablauf.laeuft || ablauf.manuell.aktiv) throw new Error('Während einer Fahrt läuft die Lichtstimmung schon');
      if (!ablauf.licht.bereit()) throw new Error('Erst Hue verbinden, Lampen wählen und „Lichtstimmung an“ einschalten');
      ablauf.licht.start();
      setTimeout(() => { if (!ablauf.laeuft && !ablauf.manuell.aktiv) ablauf.licht.ende(); }, 20000);
      return json(res, 200, { ok: true, sekunden: 20 });
    }
    // ---- Neue Version von GitHub (Knopf in der Einrichtung) ----
    if (p === '/api/update' && req.method === 'GET') return json(res, 200, { stand: STAND, ...(await update.pruefen()) });
    if (p === '/api/update' && req.method === 'POST') {
      if (ablauf.laeuft || ablauf.manuell.aktiv) throw new Error('Gerade fährt der Zug – erst anhalten, dann die neue Version holen.');
      const r = await update.holen();
      json(res, 200, r);
      if (r.geaendert) {
        console.log('[update] neue Version geholt – Server startet neu');
        setTimeout(beenden, 800); // launchd bzw. systemd startet den Server sofort wieder
      }
      return;
    }
    if (p === '/api/loks') return json(res, 200, { loks: await cs3.loks() });
    if (p === '/api/uid') {
      return json(res, 200, { uid: uidAus(url.searchParams.get('protokoll'), url.searchParams.get('adresse')) });
    }
    if (req.method === 'POST' && p === '/api/test') {
      const b = await koerper(req);
      const uid = einst.lok.uid;
      if (uid === null || uid === undefined) throw Object.assign(new Error('Erst eine Lok wählen'), { code: 'KEINE_LOK' });
      if (b.was === 'funktion') { ablauf.funktion(Number(b.nr), !!b.an); }
      else if (b.was === 'strom_an') cs3.go();
      else if (b.was === 'strom_aus') { ablauf.anhalten(); cs3.stop(); }
      else if (b.was === 'alles_aus') { startAbsagen(); ablauf.anhalten(); ablauf.allesAus(); }
      else if (b.was === 'tempo') ablauf.setzeTempo(Number(b.prozent) * 10);
      else if (b.was === 'cs3musik_an') ablauf.cs3Musik(true, 'dialoge');
      else if (b.was === 'cs3musik_kurz_an') ablauf.cs3Musik(true, 'kurzcs3');
      else if (b.was === 'cs3musik_hintergrund_an') ablauf.cs3Musik(true, 'hintergrundcs3');
      else if (b.was === 'macmusik_an') ablauf.cs3Musik(true, 'weihnachtsmac');
      else if (b.was === 'cs3musik_aus') ablauf.cs3Musik(false);
      else if (b.was === 'richtung') { cs3.richtung(uid, 3); ablauf.tempoJetzt = 0; }
      return json(res, 200, { ok: true });
    }

    if (req.method === 'GET' || req.method === 'HEAD') return datei(req, res, p);
    res.writeHead(405); res.end();
  } catch (e) {
    fehler(res, e);
  }
});

// Sichere Verbindung: derselbe Ablauf zusätzlich über HTTPS
const { Sicher } = require('./lib/sicher');
var sicher = new Sicher({ handler: server.listeners('request')[0], einst: () => einst, ipHolen: heimIp });
try { sicher.start(); } catch (e) { console.log('[https]', e.message); }

server.listen(PORT, () => {
  console.log('');
  console.log('  🎄  Christbaum-Express läuft  (' + STAND + ')');
  for (const a of adressen()) console.log(`      ${a}`);
  console.log(`      Normale Steuerung:      ${adressen()[0] || `http://localhost:${PORT}/`}steuerung`);
  console.log(`      Einrichtung:            ${adressen()[0] || `http://localhost:${PORT}/`}einrichtung`);
  console.log(`      Central Station:        ${cs3.host}`);
  console.log('');
});

// Letzte Sicherung: ein unerwarteter Fehler wird protokolliert, der Server läuft weiter.
// Lieber eine Anfrage verlieren als die ganze Bahnsteuerung mitten im Familienfest.
process.on('uncaughtException', (e) => console.log('[fehler]', e.stack || e));
process.on('unhandledRejection', (e) => console.log('[fehler]', (e && e.stack) || e));

function beenden() {
  cs3.beendet = true;
  try { ablauf.anhalten(); } catch {}
  setTimeout(() => process.exit(0), 200);
}
process.on('SIGINT', beenden);
process.on('SIGTERM', beenden);
