'use strict';
// Ereignisse der Central Station 3 starten und stoppen – so wie die CS3-WebApp (v2.6.1) es tut.
// Die WebApp schickt über socket.io die Nachricht "automatic_data" mit einem JSON-Text:
//   Start:  {"fs":{"id":"1","state":"start"}}   → Zustand "run"
//   Stopp:  {"fs":{"id":"1","state":"pause"}}   → Zustand "halted" (so macht es der Stopp-Knopf)
//   Alle abbrechen: {"fs":{"cancel":1}}       → laufende Ereignisse aus, Zustand "idle" (an der CS3
//                                               getestet; wirkt nur, solange ein Ereignis läuft)
//   Abbrechen einzeln ({state:"cancel"}) wirkt bei der CS3 (v2.6.1) nicht.
//   Abbrechen: {"fs":{"id":"1","state":"cancel"}}
//   Alle Ereignisse abbrechen: {"fs":{"cancel":1}}
// Hier ohne npm nachgebaut: socket.io über HTTP-Polling (Engine.IO 4, ersatzweise 3).

const http = require('http');

function anfrage(host, methode, pfad, text) {
  return new Promise((ok, fehler) => {
    const req = http.request({
      host, port: 80, method: methode, path: pfad, timeout: 5000,
      headers: text != null
        ? { 'Content-Type': 'text/plain;charset=UTF-8', 'Content-Length': Buffer.byteLength(text) }
        : {},
    }, (res) => {
      let daten = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { daten += d; });
      res.on('end', () => ok({ status: res.statusCode, text: daten }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', fehler);
    if (text != null) req.write(text);
    req.end();
  });
}

// Engine.IO 3 setzt vor jedes Paket "<Länge>:"
function verpacken(eio, paket) { return eio === 3 ? paket.length + ':' + paket : paket; }

async function verbinden(host, eio) {
  const basis = '/socket.io/?EIO=' + eio + '&transport=polling';
  const auf = await anfrage(host, 'GET', basis + '&t=' + Date.now().toString(36));
  if (auf.status !== 200) throw new Error('socket.io antwortet ' + auf.status + ': ' + auf.text.slice(0, 120));
  const m = auf.text.match(/0(\{.*?"sid"\s*:\s*"([^"]+)".*?\})/);
  if (!m) throw new Error('Unerwartete Antwort: ' + auf.text.slice(0, 120));
  const sid = m[2];
  const pfad = basis + '&sid=' + encodeURIComponent(sid);
  if (eio === 4) {
    const an = await anfrage(host, 'POST', pfad, '40'); // Namensraum "/" betreten
    if (an.status !== 200) throw new Error('Verbinden abgelehnt: ' + an.status + ' ' + an.text);
    await anfrage(host, 'GET', pfad + '&t=' + Date.now().toString(36)); // Bestätigung "40{…}" abholen
  }
  return { pfad, eio };
}

async function senden(host, fs) {
  let fehler;
  for (const eio of [4, 3]) {
    try {
      const v = await verbinden(host, eio);
      const paket = '42' + JSON.stringify(['automatic_data', JSON.stringify({ fs })]);
      const r = await anfrage(host, 'POST', v.pfad, verpacken(eio, paket));
      if (r.status !== 200) throw new Error('Senden abgelehnt: ' + r.status + ' ' + r.text);
      await anfrage(host, 'POST', v.pfad, verpacken(eio, '41')).catch(() => {}); // sauber trennen
      return { eio };
    } catch (e) { fehler = e; }
  }
  throw fehler;
}

async function zustand(host) {
  const r = await anfrage(host, 'GET', '/app/api/automatics/state');
  return JSON.parse(r.text);
}

async function liste(host) {
  const r = await anfrage(host, 'GET', '/app/api/automatics');
  return JSON.parse(r.text);
}

module.exports = {
  starten: (host, id) => senden(host, { id: String(id), state: 'start' }),
  stoppen: (host, id) => senden(host, { id: String(id), state: 'pause' }),
  abbrechen: (host, id) => senden(host, { id: String(id), state: 'cancel' }),
  alleAbbrechen: (host) => senden(host, { cancel: 1 }),
  zustand,
  liste,
};
