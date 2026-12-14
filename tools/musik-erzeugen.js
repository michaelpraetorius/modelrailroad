#!/usr/bin/env node
'use strict';
// node tools/musik-erzeugen.js  → schreibt public/klang/jingle-bells.wav (braucht Playwright)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<!doctype html><title>x</title>');
  await p.addScriptTag({ path: path.join(__dirname, 'jingle-bells.js') });
  const b64 = await p.evaluate(async () => {
    const bytes = await JingleBells.erzeugen();
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const ziel = path.join(__dirname, '..', 'public', 'klang', 'jingle-bells.wav');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  fs.writeFileSync(ziel, Buffer.from(b64, 'base64'));
  console.log('geschrieben:', ziel, fs.statSync(ziel).size, 'Bytes');
  await b.close();
})();
