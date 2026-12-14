'use strict';
// Neue Version von GitHub holen – für den Knopf in der Einrichtung.
// Der Ordner muss ein git-Projekt sein (siehe README). Nach dem Holen beendet sich der
// Server; launchd (Mac, KeepAlive) bzw. systemd (Pi, Restart=always) startet ihn neu.

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const ORDNER = path.join(__dirname, '..');

function git(args, sek = 60) {
  return new Promise((ok, nein) => {
    execFile('git', args, { cwd: ORDNER, timeout: sek * 1000 }, (err, stdout, stderr) => {
      if (err) {
        const text = (stderr || err.message || '').trim().split('\n').slice(-3).join(' ');
        return nein(new Error(text || 'git ging nicht'));
      }
      ok(stdout.trim());
    });
  });
}

function istProjekt() {
  return fs.existsSync(path.join(ORDNER, '.git'));
}

function keinProjekt() {
  return Object.assign(new Error('Dieser Ordner ist noch nicht mit GitHub verbunden (siehe README).'), { code: 'KEIN_GIT' });
}

// Schaut auf GitHub nach, ohne etwas zu ändern
async function pruefen() {
  if (!istProjekt()) throw keinProjekt();
  await git(['fetch', '--quiet', 'origin']);
  const ziel = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']).catch(() => 'origin/main');
  const hier = await git(['log', '-1', '--format=%h · %cd', '--date=format:%d.%m. %H:%M']);
  const neu = await git(['log', '--format=%s', `HEAD..${ziel}`]);
  const liste = neu ? neu.split('\n') : [];
  return { hier, neu: liste.length, liste: liste.slice(0, 10) };
}

// Holt die neue Version. Gibt zurück, ob sich etwas geändert hat.
async function holen() {
  if (!istProjekt()) throw keinProjekt();
  const vorher = await git(['rev-parse', 'HEAD']);
  await git(['pull', '--ff-only', '--quiet'], 120);
  const nachher = await git(['rev-parse', 'HEAD']);
  return { geaendert: vorher !== nachher };
}

module.exports = { pruefen, holen };
