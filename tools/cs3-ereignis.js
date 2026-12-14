#!/usr/bin/env node
'use strict';
// CS3-Ereignis vom Mac aus testen.
//   node tools/cs3-ereignis.js zustand          – nur nachsehen (kein Ton)
//   node tools/cs3-ereignis.js start 1          – Ereignis 1 starten (Ton!)
//   node tools/cs3-ereignis.js stopp 1          – Ereignis 1 anhalten (wie der Stopp-Knopf)
//   node tools/cs3-ereignis.js abbrechen 1      – Ereignis 1 abbrechen
//   node tools/cs3-ereignis.js alle-stopp       – alle Ereignisse abbrechen
// Adresse der CS3: CS3_HOST, sonst 192.168.5.124

const e = require('../lib/cs3ereignis');
const host = process.env.CS3_HOST || '192.168.5.124';
const [was, id = '1'] = process.argv.slice(2);
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  try {
    if (was === 'start') console.log('Start gesendet', await e.starten(host, id));
    else if (was === 'stopp') console.log('Stopp gesendet', await e.stoppen(host, id));
    else if (was === 'abbrechen') console.log('Abbrechen gesendet', await e.abbrechen(host, id));
    else if (was === 'alle-stopp') console.log('Abbruch gesendet', await e.alleAbbrechen(host));
    else {
      for (const a of await e.liste(host)) console.log('Ereignis', a.id, '–', a.name);
    }
    if (was) await warte(1500);
    console.log('Zustand:', JSON.stringify(await e.zustand(host)));
  } catch (f) {
    console.error('Fehler:', f.message);
    process.exit(1);
  }
})();
