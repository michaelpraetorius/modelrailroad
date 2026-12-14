'use strict';
// Weihnachtsmusik fürs Telefon.
//  • Liegen eigene MP3/M4A-Dateien im Ordner public/musik/, wird daraus zufällig gespielt.
//  • Sonst die mitgelieferte klang/jingle-bells.wav („Jingle Bells“, 1857, gemeinfrei –
//    erzeugt mit tools/musik-erzeugen.js).
// Gespielt wird über ein <audio>-Element: so klingt es auf dem iPhone auch dann, wenn
// der Stummschalter umgelegt ist.
// Auf dem Mac selbst (dort, wo der Server läuft) bleibt jede Seite stumm: Musik,
// Stimmen und Wind kommen nur aus den Handys. Die Lok macht ihre Geräusche selbst.
let STUMM = false;

// Tonbericht: das Handy schreibt dem Mac, was mit Musik und Stimmen passiert.
// Nachlesen am Mac: grep "\[ton" ~/christbaum-express/protokoll/server.log | tail -40
function bericht(was, audio, extra) {
  try {
    const a = audio || {};
    const z = { was, datei: decodeURIComponent((a.src || '').split('/').pop()).slice(0, 40),
      t: a.currentTime != null ? Math.round(a.currentTime * 10) / 10 : null, paused: a.paused, muted: a.muted,
      vol: a.volume, bereit: a.readyState, fehler: a.error ? a.error.code : null, ...(extra || {}) };
    const text = JSON.stringify(z);
    if (navigator.sendBeacon) navigator.sendBeacon('/api/tonbericht', text);
    else fetch('/api/tonbericht', { method: 'POST', body: text, keepalive: true }).catch(() => {});
  } catch {}
}
fetch('/api/geraet').then((r) => r.json()).then((g) => { STUMM = !!g.stumm; }).catch(() => {});

// Lautstärke: Musik, Wind und Glöckchen liefert der Server schon leiser aus – so klingt es
// auf jedem Telefon gleich, auch auf dem iPhone, das sich keine Lautstärke vorschreiben lässt.
// Wo audio.volume geht (Android, Computer), wird die Musik unter den Stimmen zusätzlich abgesenkt.
// Bewusst kein Web Audio: damit ist die Musik auf dem iPhone immer wieder verstummt.
const Regler = (() => {
  function bereit() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  }
  const blenden = new Map();
  function setzen(audio, v, sek = 0) {
    clearInterval(blenden.get(audio));
    if (!sek) { try { audio.volume = v; } catch {} return; }
    const v0 = audio.volume, t0 = Date.now();
    blenden.set(audio, setInterval(() => {
      const a = Math.min(1, (Date.now() - t0) / (sek * 1000));
      try { audio.volume = v0 + (v - v0) * a; } catch {}
      if (a >= 1) clearInterval(blenden.get(audio));
    }, 50));
  }
  function wecken() {}
  return { bereit, setzen, wecken };
})();

const LAUT = { musik: 1, musikLeise: 0.6, wind: 1, glocken: 1 };

const Musik = (() => {
  const STANDARD = 'klang/jingle-bells.wav';
  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  for (const e of ['play', 'playing', 'pause', 'ended', 'error', 'stalled', 'waiting', 'abort', 'emptied', 'canplay', 'seeking', 'seeked', 'suspend']) {
    audio.addEventListener(e, () => bericht('musik ' + e, audio));
  }
  let listen = { normal: [], kurz: [] }; // kurz: eigene Lieder für die Kurze Runde (musik/kurz/)
  let liste = [];
  let wollen = false;
  let blende = null;

  function naechstes() {
    audio.src = liste.length ? liste[Math.floor(Math.random() * liste.length)] : STANDARD;
  }

  // Eigene Musik ist auf die Fahrt abgestimmt: ist das Lied zu Ende, ist Ruhe.
  // Nur das kurze mitgelieferte Jingle Bells wiederholt sich, bis die Fahrt endet.
  audio.addEventListener('ended', () => {
    if (!wollen) return;
    const echtesEnde = audio.duration && audio.currentTime > audio.duration - 5;
    if (liste.length && echtesEnde) { wollen = false; return; }
    if (liste.length) { bericht('musik ende ohne ende – weiter', audio); audio.play().catch(() => {}); return; }
    audio.currentTime = 0;
    audio.play().catch(() => {});
  });

  // Hält das Telefon die Musik von sich aus an (z. B. weil eine Stimme einsetzt),
  // spielt sie gleich weiter – angehalten wird sie nur von uns selbst.
  audio.addEventListener('pause', () => {
    if (!wollen || audio.ended) return;
    setTimeout(() => { if (wollen && audio.paused && !audio.ended) audio.play().catch(() => {}); }, 300);
  });

  let haengt = 0;
  setInterval(() => {
    if (!wollen || document.hidden) return;
    Regler.wecken();
    // hängt beim Laden fest (Zeit steht, nichts kommt): neu laden und weiter
    if (!audio.paused && audio.readyState < 3) {
      haengt += 2;
      if (haengt >= 6) {
        haengt = 0;
        const t = audio.currentTime;
        bericht('musik haengt – neu laden', audio);
        audio.load();
        if (t > 1) audio.addEventListener('loadedmetadata', () => { try { audio.currentTime = t; } catch {} }, { once: true });
        audio.play().catch((e) => bericht('musik neu laden abgelehnt', audio, { grund: e && e.name }));
      }
      return;
    }
    haengt = 0;
    if (audio.paused && !audio.ended) {
      bericht('musik waechter', audio);
      audio.play().catch((e) => bericht('musik waechter abgelehnt', audio, { grund: e && e.name }));
    }
  }, 2000);

  async function vorbereiten() {
    try {
      const r = await fetch('/api/musik');
      const j = await r.json();
      listen = { normal: j.dateien || [], kurz: j.kurz || [] };
    } catch { listen = { normal: [], kurz: [] }; }
    liste = listen.normal;
    if (!wollen) naechstes();
  }

  // Muss direkt im Tipp aufgerufen werden – Telefone erlauben Ton nur nach einer Berührung
  // ab: Sekunden seit Fahrtbeginn – wer später dazukommt, hört die Musik an der richtigen Stelle
  // art: welches Programm läuft – die Kurze Runde hat ein eigenes, kürzeres Lied
  function starten(ab = 0, art) {
    if (STUMM) { bericht('musik stumm (Server meint: Mac)', audio); return; }
    Regler.bereit();
    wollen = true;
    audio.muted = false;
    clearInterval(blende);
    Regler.setzen(audio, sprichtJemand ? LAUT.musikLeise : LAUT.musik);
    const gewollt = art === 'kurz' && listen.kurz.length ? listen.kurz : listen.normal;
    if (gewollt !== liste) { liste = gewollt; naechstes(); }
    else if (!audio.src || liste.length > 1) naechstes();
    // Nur wer später dazukommt, springt an die richtige Stelle. Sonst nicht anfassen:
    // ein Sprung an den Anfang lässt das iPhone gern beim Laden hängen.
    // Neue Fahrt: Lied von vorn (nur wenn es nicht schon dort steht)
    if (!(liste.length && ab > 3)) zurueckAufAnfang();
    if (liste.length && ab > 3) {
      const springen = () => { const d = audio.duration; if (d && ab < d) try { audio.currentTime = ab; } catch {} };
      if (audio.readyState >= 1) springen(); else audio.addEventListener('loadedmetadata', springen, { once: true });
    }
    bericht('musik starten', audio, { ab, liste: liste.length, stumm: STUMM });
    audio.play().catch((e) => bericht('musik play abgelehnt', audio, { grund: e && e.name }));
  }

  function zurueckAufAnfang() { try { if (audio.currentTime > 0) audio.currentTime = 0; } catch {} }

  function stoppen() {
    wollen = false;
    clearInterval(blende);
    audio.pause();
    zurueckAufAnfang();
    Regler.setzen(audio, LAUT.musik);
  }

  // Während Lokführer oder Heizer sprechen: Musik absenken
  let sprichtJemand = false;
  let leiseUhr = null;
  function leise(ja) {
    sprichtJemand = ja;
    clearTimeout(leiseUhr);
    if (ja) leiseUhr = setTimeout(() => { if (Klaenge.audio.paused) leise(false); }, 40000);
    if (wollen) Regler.setzen(audio, ja ? LAUT.musikLeise : LAUT.musik, 0.6);
  }

  // Sanft leiser werden, dann Ruhe
  function ausblenden() {
    wollen = false;
    clearTimeout(blende);
    Regler.setzen(audio, 0, 3);
    blende = setTimeout(() => { if (!wollen) { audio.pause(); zurueckAufAnfang(); Regler.setzen(audio, LAUT.musik); } }, 3200);
  }

  // Beim ersten Tipp irgendwo auf der Seite einmal stumm anspielen: danach darf das Telefon
  // die Musik auch ohne Tipp starten – wenn ein anderes Handy die Fahrt beginnt.
  function freigeben() {
    if (wollen) return;
    if (!audio.src) audio.src = STANDARD;
    audio.muted = true;
    const p = audio.play();
    // Nur wenn die Musik gar nicht laufen soll, wieder anhalten und den Ton zurückdrehen.
    // Läuft sie schon (Abfahrt im selben Tipp), bleibt alles, wie starten() es gesetzt hat:
    // Ton außerhalb eines Tipps einzuschalten, quittiert das iPhone mit Anhalten.
    const zurueck = () => { if (!wollen) { audio.pause(); audio.currentTime = 0; audio.muted = false; } };
    if (p && p.then) p.then(zurueck, () => { if (!wollen) audio.muted = false; }); else zurueck();
  }

  // Ein Tipp während der Fahrt: hängt die Musik (Telefon hat sie angehalten), weiterspielen –
  // nie von vorn anfangen.
  function weiter() { if (wollen && audio.paused && !audio.ended) audio.play().catch(() => {}); }

  return { vorbereiten, starten, stoppen, ausblenden, freigeben, leise, weiter, audio, laeuft: () => wollen };
})();

// Stimmen und Geräusche zur Fahrt (Lokführer, Heizer, Lokschuppen).
// Der Server sagt, wann welcher Klang kommt; das Handy spielt ihn aus public/klaenge/.
// iPhones erlauben das nur, wenn das Element einmal bei einer Berührung gespielt hat –
// deshalb wird es beim ersten Tipp irgendwo auf der Seite mit Stille „aufgeweckt“.
const Klaenge = (() => {
  const STILLE = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQQAAAAAAAAA';
  const audio = new Audio();
  audio.setAttribute('playsinline', '');
  let wach = false;
  const wecken = () => {
    if (wach) return;
    wach = true;
    try { Regler.bereit(); } catch {}
    audio.src = STILLE;
    audio.play().catch(() => { wach = false; });
  };
  // Safari zählt nur click/touchend als Berührung, die Ton freigibt
  document.addEventListener('click', wecken, { capture: true });
  document.addEventListener('touchend', wecken, { passive: true, capture: true });

  // datei: ein Name oder eine Liste von Namen, die nacheinander gespielt werden
  // (ein Dialog: Lokführer, kurze Pause, Heizer …). null bricht ab.
  let warteschlange = [];
  let pause = null;
  function naechster() {
    clearTimeout(pause);
    const d = warteschlange.shift();
    if (!d) { Musik.leise(false); return; }
    audio.src = 'klaenge/' + encodeURIComponent(d) + '.mp3';
    bericht('stimme ' + d, Musik.audio);
    audio.play().catch(() => naechster()); // fehlt die Datei, geht es mit der nächsten weiter
  }
  const echt = () => audio.src && !audio.src.startsWith('data:');
  // Hält das Telefon eine Stimme von sich aus an, spricht sie weiter. Nur spielen(null) beendet sie.
  let wirHalten = false;
  audio.addEventListener('pause', () => {
    if (wirHalten || audio.ended || !echt()) return;
    setTimeout(() => { if (!wirHalten && audio.paused && !audio.ended && echt()) audio.play().catch(() => {}); }, 300);
  });
  // Stimmen laufen über denselben Regler wie die Musik (iPhone): so mischt das Telefon
  // beides, statt die Musik für die Stimme anzuhalten.
  audio.addEventListener('playing', () => { if (echt()) Musik.leise(true); });
  audio.addEventListener('ended', () => {
    if (warteschlange.length) pause = setTimeout(naechster, 350);
    else Musik.leise(false);
  });
  audio.addEventListener('error', () => { if (warteschlange.length) naechster(); });
  function spielen(datei) {
    if (STUMM && datei) return;
    clearTimeout(pause);
    if (!datei) { wirHalten = true; warteschlange = []; audio.pause(); Musik.leise(false); return; }
    wirHalten = false;
    warteschlange = Array.isArray(datei) ? datei.slice() : [datei];
    naechster();
  }
  return { spielen, audio };
})();

// Winter draußen: Schneesturm und Wind als leise Dauerschleife, dazwischen Schlittenglöckchen.
// Die Geräusche der Lok kommen aus der Lok selbst – hier nur, was um sie herum ist.
// Dateien: public/klaenge/wind.mp3 und public/klaenge/gloeckchen.mp3 (fehlen sie, bleibt es still).
const Winter = (() => {
  const wind = new Audio('klaenge/wind.mp3');
  const glocken = new Audio('klaenge/gloeckchen.mp3');
  for (const a of [wind, glocken]) { a.preload = 'auto'; a.setAttribute('playsinline', ''); }
  wind.loop = true;
  wind.addEventListener('pause', () => {
    setTimeout(() => { if (an && wind.paused) wind.play().catch(() => {}); }, 300);
  });
  let an = false;
  let uhr = null;
  let blende = null;

  function glockenSpaeter() {
    clearTimeout(uhr);
    uhr = setTimeout(() => {
      if (!an) return;
      glocken.currentTime = 0;
      glocken.play().catch(() => {});
      glockenSpaeter();
    }, 20000 + Math.random() * 25000);
  }

  // im Tipp aufrufen
  function starten() {
    if (STUMM) return;
    Regler.bereit();
    clearTimeout(blende);
    an = true;
    wind.muted = false;
    Regler.setzen(wind, LAUT.wind);
    Regler.setzen(glocken, LAUT.glocken);
    wind.play().catch(() => {});
    // Glöckchen einmal stumm anspielen, damit das Telefon sie später ohne Tipp erlaubt
    glocken.muted = true;
    glocken.play().then(() => { glocken.pause(); glocken.currentTime = 0; glocken.muted = false; })
      .catch(() => { glocken.muted = false; });
    glockenSpaeter();
  }

  function stoppen() {
    an = false;
    clearTimeout(uhr);
    clearTimeout(blende);
    wind.pause(); glocken.pause();
  }

  function freigeben() {
    if (an) return;
    for (const a of [wind, glocken]) {
      a.muted = true;
      const p = a.play();
      const zurueck = () => { if (!an) { a.pause(); a.currentTime = 0; a.muted = false; } };
      if (p && p.then) p.then(zurueck, () => { if (!an) a.muted = false; }); else zurueck();
    }
  }

  function ausblenden() {
    if (!an) return;
    an = false;
    clearTimeout(uhr);
    clearTimeout(blende);
    Regler.setzen(wind, 0, 4);
    blende = setTimeout(() => { if (!an) { wind.pause(); glocken.pause(); } }, 4200);
  }

  function weiter() { if (an && wind.paused) wind.play().catch(() => {}); }

  return { starten, stoppen, ausblenden, freigeben, weiter, laeuft: () => an };
})();

// Einmal tippen genügt: ab dann spielt dieses Handy Musik und Winter von selbst mit der Fahrt.
(() => {
  let frei = false;
  const los = (e) => {
    if (frei) return;
    frei = true;
    try {
      Regler.bereit();
      // Tipp oder Wischen im Karussell: dort startet die Musik gleich mit Ton – kein stummes Vorspielen
      if (e && e.target && e.target.closest && e.target.closest('#start, #wahl')) return;
      Musik.freigeben(); Winter.freigeben();
    } catch {}
  };
  document.addEventListener('click', los, { capture: true });
  document.addEventListener('touchend', los, { passive: true, capture: true });
})();
