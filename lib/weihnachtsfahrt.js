'use strict';
// Das Drehbuch der Weihnachtsfahrt: Anheizen, Abfahrt, eine langsame Runde,
// gemütliche Fahrt, Ankunft, Betriebsende – mit den Geräuschen der Lok in der
// Reihenfolge, wie sie im echten Betrieb vorkommen, und mit Stimmen auf den Handys.
//
// Schritte:
//   { tue: 'funktion', f, an }        Lokfunktion ein/aus
//   { tue: 'tippen', f, sek }         Geräusch auslösen (sek lang an, dann aus)
//   { tue: 'tempo', prozent, sek }    sanft auf ein Tempo gehen
//   { tue: 'warten', sek }
//   { tue: 'klang', datei }           die Handys spielen public/klaenge/<datei>.mp3
//                                     (eine Liste wird nacheinander gespielt)
//   text                              erscheint groß auf den Handys
//
// Funktionen, die bei einer Lok nicht eingerichtet sind, werden einfach übersprungen.

function weihnachtsfahrt(f) {
  const langsam = Number(f.langsam) || 15;
  // Die flotte Fahrt ist das 1,5-Fache des eingestellten Werts – nie volle Fahrt.
  const gemuetlich = Math.min(Math.round((Number(f.gemuetlich) || 30) * 1.5), 75);
  const runde = Math.max(10, Number(f.rundeSek) || 40);
  const fahrzeit = Math.max(15, Number(f.gemuetlichSek) || 60);
  const s = [];
  const T = (text, schritte) => schritte.forEach((x) => s.push({ ...x, text }));
  // Jede Fahrt ist etwas anders: manche Gespräche kommen nur manchmal.
  const manchmal = (p) => Math.random() < p;
  const mischen = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  // ---- 1. Anheizen ----------------------------------------------------------
  if (f.anheizen !== false) {
    T('Im Lokschuppen wird es hell …', [
      { tue: 'strom_an' },
      { tue: 'funktion', f: 'fuehrerstand', an: true },
      { tue: 'warten', sek: 2 },
    ]);
    T('Der Heizer macht Feuer', [
      { tue: 'klang', datei: ['dialog-1-1', 'dialog-1-2b'] },
      { tue: 'funktion', f: 'feuerbuechse', an: true },
      { tue: 'tippen', f: 'schuettelrost', sek: 4 },
      { tue: 'tippen', f: 'kohle', sek: 5 },
    ]);
    T('Die Lok erwacht', [
      { tue: 'funktion', f: 'geraeusch', an: true },
      { tue: 'funktion', f: 'rauch', an: true },
      { tue: 'warten', sek: 6 },
      { tue: 'tippen', f: 'luftpumpe', sek: 6 },
      { tue: 'tippen', f: 'wasserpumpe', sek: 4 },
    ]);
    T('Lichter an – gleich geht’s los', [
      { tue: 'funktion', f: 'licht', an: true },
      { tue: 'funktion', f: 'triebwerk', an: true },
      { tue: 'tippen', f: 'kohle', sek: 4 },
      { tue: 'warten', sek: 2 },
    ]);
  } else {
    T('Alles einsteigen!', [
      { tue: 'strom_an' },
      { tue: 'funktion', f: 'licht', an: true },
      { tue: 'funktion', f: 'geraeusch', an: true },
      { tue: 'funktion', f: 'rauch', an: true },
      { tue: 'warten', sek: 4 },
    ]);
  }

  // ---- 2. Abfahrt und eine ganz langsame Runde -----------------------------
  T('Dampf ablassen …', [
    { tue: 'tippen', f: 'dampf', sek: 4 },
  ]);
  T('Alles einsteigen!', [
    { tue: 'klang', datei: 'dialog-3-1' },
    { tue: 'warten', sek: 3 },
    { tue: 'tippen', f: 'pfeife', sek: 2 },
  ]);
  if (f.richtung === 'vor') s.push({ tue: 'richtung', wert: 'vor', text: 'Abfahrt!' });
  if (f.richtung === 'zurueck') s.push({ tue: 'richtung', wert: 'zurueck', text: 'Abfahrt!' });
  T('Ganz langsam setzt sich der Zug in Bewegung', [
    { tue: 'tempo', prozent: langsam, sek: 8 },
  ]);
  T('Eine gemächliche Runde um den Christbaum', [
    ...(manchmal(0.5) ? [{ tue: 'klang', datei: ['runde-1', 'runde-2'] }] : []),
    { tue: 'warten', sek: Math.round(runde / 2) },
    { tue: 'tippen', f: 'glocke', sek: 2 },
    { tue: 'warten', sek: runde - Math.round(runde / 2) },
  ]);

  // ---- 3. Gemütliche Fahrt durch den Schnee --------------------------------
  T('Jetzt geht es etwas flotter', [
    { tue: 'klang', datei: manchmal(0.5) ? ['flotter-1', 'flotter-2b'] : 'flotter-1' },
    { tue: 'warten', sek: 3 },
    { tue: 'tippen', f: 'pfeife', sek: 2 },
    { tue: 'tempo', prozent: gemuetlich, sek: 8 },
  ]);
  // Während der Fahrt verteilt: Heizer, Glocke, kurzer Pfiff, Gespräch
  // Gespräche: aus einem Vorrat kommen ein bis zwei, zufällig gewählt und verteilt.
  const gespraeche = mischen([
    { tue: 'klang', datei: ['dialog-4-1b', 'dialog-4-2b'], text: 'Durch den Schnee nach Hause' },
    { tue: 'klang', datei: ['geschenke-1', 'geschenke-2'], text: 'So viele Geschenke an Bord!' },
    { tue: 'klang', datei: ['dialog-2-1', 'dialog-2-2'], text: 'Durch den Schnee nach Hause' },
    { tue: 'klang', datei: 'glocken-1', text: 'Durch den Schnee nach Hause' },
  ]).slice(0, manchmal(0.5) ? 2 : 1);
  const ereignisse = mischen([
    { tue: 'tippen', f: 'kohle', sek: 4, text: 'Der Heizer legt Kohle nach' },
    { tue: 'tippen', f: 'glocke', sek: 2, text: 'Bimmel, bimmel!' },
    { tue: 'tippen', f: 'pfiff', sek: 1.5, text: 'Durch den Schnee nach Hause' },
    { tue: 'tippen', f: 'wasserpumpe', sek: 3, text: 'Durch den Schnee nach Hause' },
    ...gespraeche,
  ]);
  const abstand = fahrzeit / (ereignisse.length + 1);
  let verbraucht = 0;
  ereignisse.forEach((e, i) => {
    const bis = Math.round(abstand * (i + 1));
    s.push({ tue: 'warten', sek: Math.max(1, bis - verbraucht), text: 'Durch den Schnee nach Hause' });
    s.push(e);
    verbraucht = bis + (e.sek ? Math.ceil(e.sek) : 0);
  });
  if (fahrzeit > verbraucht) s.push({ tue: 'warten', sek: fahrzeit - verbraucht, text: 'Durch den Schnee nach Hause' });

  // ---- 4. Ankunft -------------------------------------------------------------
  T('Der Bahnhof kommt in Sicht', [
    { tue: 'klang', datei: manchmal(0.5) ? ['bahnhof-1', 'bahnhof-2'] : 'bahnhof-1' },
    { tue: 'tempo', prozent: langsam, sek: 8 },
    { tue: 'tippen', f: 'pfeife', sek: 2 },
    { tue: 'warten', sek: Math.round(runde / 3) },
  ]);
  T('Der Zug hält an', [
    { tue: 'tempo', prozent: 0, sek: 6 },
    { tue: 'warten', sek: 2 },
    { tue: 'tippen', f: 'dampf', sek: 4 },
  ]);
  T('Angekommen – rechtzeitig zu Heiligabend!', [
    { tue: 'klang', datei: manchmal(0.4) ? ['dialog-5-1', 'dialog-5-2'] : 'dialog-5-1' },
    { tue: 'warten', sek: 6 },
  ]);

  // ---- 5. Betriebsende --------------------------------------------------------
  if (f.betriebsende !== false) {
    T('Feierabend im Lokschuppen', [
      { tue: 'tippen', f: 'wasserpumpe', sek: 4 },
      { tue: 'tippen', f: 'schuettelrost', sek: 4 },
      { tue: 'funktion', f: 'triebwerk', an: false },
      { tue: 'funktion', f: 'rauch', an: false },
      { tue: 'funktion', f: 'geraeusch', an: false },
      { tue: 'warten', sek: 6 },
      { tue: 'funktion', f: 'feuerbuechse', an: false },
      { tue: 'funktion', f: 'licht', an: false },
      { tue: 'klang', datei: ['dialog-6-1b', 'dialog-6-2', 'dialog-6-3b'] },
      { tue: 'warten', sek: 5 },
      { tue: 'funktion', f: 'fuehrerstand', an: false },
    ]);
    s.push({ tue: 'warten', sek: 2, text: 'Frohe Weihnachten!' });
  } else {
    T('Frohe Weihnachten!', [
      { tue: 'funktion', f: 'rauch', an: false },
      { tue: 'funktion', f: 'geraeusch', an: false },
    ]);
  }
  return s;
}

// ---- Kurze Runde (ca. 2 Minuten) ---------------------------------------------
// Ohne Anheizen, ohne Feierabend und ohne Stimmen: Musik, Wind und die Geräusche der Lok.
function kurzeRunde(f) {
  const langsam = Number(f.langsam) || 15;
  // Tempo im Hauptteil: Einstellung „Kurze Runde: Tempo“ (Vorgabe 22 % – eine ruhige Fahrt)
  const flott = Math.min(Math.max(Number(f.kurzTempo) || 22, 5), 75);
  const manchmal = (p) => Math.random() < p;
  const s = [];
  const T = (text, schritte) => schritte.forEach((x) => s.push({ ...x, text }));
  T('Alles einsteigen!', [
    { tue: 'strom_an' },
    { tue: 'funktion', f: 'licht', an: true },
    { tue: 'funktion', f: 'geraeusch', an: true },
    { tue: 'funktion', f: 'rauch', an: true },
    { tue: 'warten', sek: 4 },
    { tue: 'tippen', f: 'pfeife', sek: 2 },
  ]);
  if (f.richtung === 'vor') s.push({ tue: 'richtung', wert: 'vor', text: 'Abfahrt!' });
  if (f.richtung === 'zurueck') s.push({ tue: 'richtung', wert: 'zurueck', text: 'Abfahrt!' });
  T('Ganz langsam setzt sich der Zug in Bewegung', [
    { tue: 'tempo', prozent: langsam, sek: 6 },
    { tue: 'warten', sek: 6 },
    { tue: 'tippen', f: 'glocke', sek: 2 },
  ]);
  T('Durch den Schnee nach Hause', [
    { tue: 'tempo', prozent: flott, sek: 6 },
    { tue: 'warten', sek: 8 },
    { tue: 'tippen', f: 'glocke', sek: 2 },
    { tue: 'warten', sek: 8 },
    { tue: 'tippen', f: manchmal(0.5) ? 'pfiff' : 'kohle', sek: 2 },
    { tue: 'warten', sek: 8 },
  ]);
  T('Der Bahnhof kommt in Sicht', [
    { tue: 'tempo', prozent: langsam, sek: 6 },
    { tue: 'tippen', f: 'pfeife', sek: 2 },
    { tue: 'warten', sek: 5 },
  ]);
  T('Angekommen – frohe Weihnachten!', [
    { tue: 'tempo', prozent: 0, sek: 5 },
    { tue: 'tippen', f: 'dampf', sek: 3 },
    { tue: 'warten', sek: 4 },
    { tue: 'funktion', f: 'rauch', an: false },
    { tue: 'funktion', f: 'geraeusch', an: false },
    { tue: 'warten', sek: 2 },
  ]);
  return s;
}

// ---- Stille Runde (ohne Sound) ---------------------------------------------------
// Nur fahren: Licht und Rauch, keine Lokgeräusche, keine Stimmen – und die Handys
// spielen weder Musik noch Wind (Ablauf meldet ton: false).
function stilleRunde(f) {
  const langsam = Number(f.langsam) || 15;
  const gemuetlich = Number(f.gemuetlich) || 30;
  const s = [];
  const T = (text, schritte) => schritte.forEach((x) => s.push({ ...x, text }));
  T('Alles einsteigen!', [
    { tue: 'strom_an' },
    { tue: 'funktion', f: 'licht', an: true },
    { tue: 'funktion', f: 'rauch', an: true },
    { tue: 'warten', sek: 3 },
  ]);
  if (f.richtung === 'vor') s.push({ tue: 'richtung', wert: 'vor', text: 'Abfahrt!' });
  if (f.richtung === 'zurueck') s.push({ tue: 'richtung', wert: 'zurueck', text: 'Abfahrt!' });
  T('Ganz leise durch die Winternacht', [
    { tue: 'tempo', prozent: langsam, sek: 6 },
    { tue: 'warten', sek: 15 },
    { tue: 'tempo', prozent: gemuetlich, sek: 6 },
    { tue: 'warten', sek: 30 },
  ]);
  T('Der Zug kommt an', [
    { tue: 'tempo', prozent: langsam, sek: 6 },
    { tue: 'warten', sek: 6 },
    { tue: 'tempo', prozent: 0, sek: 5 },
    { tue: 'funktion', f: 'rauch', an: false },
    { tue: 'warten', sek: 2 },
    { tue: 'funktion', f: 'licht', an: false },
  ]);
  return s;
}

// Hintergrund-Modus: ganz langsam (Einstellung hintergrundTempo, Vorgabe 20 %), Lichter an (ohne Feuerbüchse – die knistert), kein Ton – weder von der Lok
// noch vom Handy. Läuft „stunden“ lang (Vorgabe 4) und hält dann sanft an; „Anhalten“ jederzeit.
function hintergrund(f, prozent, stunden) {
  const sek = Math.round(Math.min(12, Math.max(0.25, Number(stunden) || 4)) * 3600);
  const s = [];
  const T = (text, schritte) => schritte.forEach((x) => s.push({ ...x, text }));
  T('Die Lichter gehen an', [
    { tue: 'strom_an' },
    { tue: 'funktion', f: 'licht', an: true },
    { tue: 'funktion', f: 'fuehrerstand', an: true },
    { tue: 'funktion', f: 'triebwerk', an: true },
    { tue: 'warten', sek: 2 },
  ]);
  if (f.richtung === 'vor') s.push({ tue: 'richtung', wert: 'vor', text: 'Ganz langsam um den Christbaum' });
  if (f.richtung === 'zurueck') s.push({ tue: 'richtung', wert: 'zurueck', text: 'Ganz langsam um den Christbaum' });
  T('Ganz langsam um den Christbaum', [
    { tue: 'tempo', prozent, sek: 8 },
    { tue: 'warten', sek },
  ]);
  T('Der Zug hält an', [
    { tue: 'tempo', prozent: 0, sek: 8 },
    { tue: 'warten', sek: 2 },
    { tue: 'funktion', f: 'triebwerk', an: false },
    { tue: 'funktion', f: 'fuehrerstand', an: false },
    { tue: 'funktion', f: 'licht', an: false },
  ]);
  return s;
}

module.exports = { weihnachtsfahrt, kurzeRunde, stilleRunde, hintergrund };
