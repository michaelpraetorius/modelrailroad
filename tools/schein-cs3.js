#!/usr/bin/env node
'use strict';
// Eine gespielte Central Station zum Ausprobieren ohne Anlage:
//   node tools/schein-cs3.js            (lauscht auf 127.0.0.1:15731)
//   CS3_HOST=127.0.0.1 node server.js
// Gibt jeden empfangenen Befehl lesbar aus und antwortet wie die CS3 (Echo mit Antwortbit).

const net = require('net');
const zlib = require('zlib');
const { leseRahmen, BEFEHL } = require('../lib/cs3');

const LOKS = `[lokomotive]
version
 .minor=3
lokomotive
 .name=BR 89 Weihnachtszug
 .uid=0x4006
 .adresse=0x6
 .typ=mfx
 .funktionen
 ..nr=0
 ..typ=1
 .funktionen
 ..nr=1
 ..typ=23
 .funktionen
 ..nr=2
 ..typ=10
 .funktionen
 ..nr=3
 ..typ=48
lokomotive
 .name=V 100
 .uid=0x18
 .adresse=0x18
 .typ=mm2_prg
`;

function antwort(b) {
  const a = Buffer.from(b);
  a.writeUInt32BE((a.readUInt32BE(0) | 0x10000) >>> 0, 0);
  return a;
}

function rahmen(befehl, daten) {
  const b = Buffer.alloc(13);
  b.writeUInt32BE(((befehl << 17) | 0x10000 | 0x0300) >>> 0, 0);
  b[4] = daten.length;
  Buffer.from(daten).copy(b, 5);
  return b;
}

function configSenden(s, text) {
  const roh = Buffer.from(text, 'latin1');
  const z = zlib.deflateSync(roh);
  const nutz = Buffer.concat([Buffer.from([roh.length >>> 24, (roh.length >>> 16) & 255, (roh.length >>> 8) & 255, roh.length & 255]), z]);
  const gepolstert = Buffer.concat([nutz, Buffer.alloc((8 - (nutz.length % 8)) % 8)]);
  s.write(rahmen(BEFEHL.CONFIG_DATEN, [nutz.length >>> 24, (nutz.length >>> 16) & 255, (nutz.length >>> 8) & 255, nutz.length & 255, 0, 0]));
  for (let i = 0; i < gepolstert.length; i += 8) s.write(rahmen(BEFEHL.CONFIG_DATEN, gepolstert.subarray(i, i + 8)));
}

const NAMEN = { 0x00: 'System', 0x04: 'Tempo', 0x05: 'Richtung', 0x06: 'Funktion', 0x20: 'Config' };

net.createServer((s) => {
  console.log('[schein-cs3] verbunden');
  let p = Buffer.alloc(0);
  s.on('data', (d) => {
    p = Buffer.concat([p, d]);
    while (p.length >= 13) {
      const roh = p.subarray(0, 13);
      p = p.subarray(13);
      const r = leseRahmen(roh);
      const d8 = r.daten;
      let txt = '';
      if (r.befehl === 0x00) txt = d8[4] === 1 ? 'GO (Strom an)' : d8[4] === 0 ? 'STOP (Strom aus)' : 'sub ' + d8[4];
      if (r.befehl === 0x04) txt = `uid=0x${d8.readUInt32BE(0).toString(16)} tempo=${d8.readUInt16BE(4)}`;
      if (r.befehl === 0x05) txt = `uid=0x${d8.readUInt32BE(0).toString(16)} richtung=${d8[4]}`;
      if (r.befehl === 0x06) txt = `uid=0x${d8.readUInt32BE(0).toString(16)} F${d8[4]}=${d8[5] ? 'an' : 'aus'}`;
      if (r.befehl === 0x20) txt = d8.toString('latin1').replace(/\0+$/, '');
      console.log(`[schein-cs3] ${new Date().toISOString().slice(11, 23)} ${NAMEN[r.befehl] || r.befehl}: ${txt}`);
      s.write(antwort(roh));
      if (r.befehl === 0x20 && txt === 'loks') configSenden(s, LOKS);
    }
  });
  s.on('error', () => {});
}).listen(Number(process.env.PORT) || 15731, process.env.HOST || '127.0.0.1', () => console.log('[schein-cs3] bereit auf Port 15731'));
