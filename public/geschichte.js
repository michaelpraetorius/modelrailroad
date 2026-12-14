'use strict';
// Die Fahrt als Geschichte zum Wischen.
// Nach oben wischen startet Zug, Musik und Winter. Danach blättert die Seite von selbst
// weiter, sobald der Zug das nächste Kapitel erreicht. Ist die Fahrt zu Ende, ist auch die Musik zu Ende.
(() => {
  const $ = (id) => document.getElementById(id);
  const main = $('geschichte');

  // ---------- Kapitel: was der Server meldet → was hier erzählt wird ----------
  const KAPITEL = [
    { titel: 'Im Lokschuppen',
      text: 'Draußen fällt der Schnee. Der alte Lokführer brummt in seinen Bart, der Heizer macht Feuer.',
      bei: ['Im Lokschuppen wird es hell …', 'Der Heizer macht Feuer', 'Die Lok erwacht'] },
    { titel: 'Alles einsteigen!',
      text: 'Die Lichter gehen an, die Lok faucht. Heute Abend wollen alle heim zu ihren Liebsten.',
      bei: ['Lichter an – gleich geht’s los', 'Dampf ablassen …', 'Alles einsteigen!'] },
    { titel: 'Um den Christbaum',
      text: 'Ganz langsam setzt sich der Zug in Bewegung – erst einmal eine gemütliche Runde.',
      bei: ['Ganz langsam setzt sich der Zug in Bewegung', 'Eine gemächliche Runde um den Christbaum'] },
    { titel: 'Durch den Schnee',
      text: 'Jetzt geht es flotter. Der Wind pfeift, die Glöckchen klingen, im Dorf brennen schon die Kerzen.',
      bei: ['Jetzt geht es etwas flotter', 'Durch den Schnee nach Hause', 'Der Heizer legt Kohle nach', 'Bimmel, bimmel!'] },
    { titel: 'So viele Geschenke',
      text: 'Der Zug ist voller Pakete – genug, dass heute Abend jedes Kind unterm Christbaum strahlt.',
      bei: ['So viele Geschenke an Bord!'] },
    { titel: 'Der Bahnhof',
      text: 'Da vorne warten sie schon alle am Bahnsteig. Langsam jetzt … Bremse.',
      bei: ['Der Bahnhof kommt in Sicht', 'Der Zug hält an'] },
    { titel: 'Frohe Weihnachten!',
      text: 'Angekommen – rechtzeitig zu Heiligabend.',
      bei: ['Angekommen – rechtzeitig zu Heiligabend!', 'Feierabend im Lokschuppen', 'Frohe Weihnachten!'],
      ende: true },
  ];

  const abschnitte = KAPITEL.map((k, i) => {
    const s = document.createElement('section');
    s.className = 'kapitel';
    s.dataset.nr = i + 1;
    s.innerHTML = '<h2></h2><p></p>';
    s.querySelector('h2').textContent = k.titel;
    s.querySelector('p').textContent = k.text;
    if (k.ende) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'nochmal holz'; b.id = 'nochmal'; b.hidden = true;
      b.textContent = 'Noch einmal fahren';
      s.appendChild(b);
    }
    s.hidden = true;
    main.appendChild(s);
    return s;
  });

  // ---------- Schnee ----------
  const schnee = document.querySelector('.schnee');
  for (let i = 0; i < 30; i++) {
    const f = document.createElement('i');
    const g = 2 + Math.random() * 5;
    f.style.width = f.style.height = g + 'px';
    f.style.opacity = 0.35 + Math.random() * 0.5;
    f.style.left = Math.random() * 100 + 'vw';
    f.style.animationDuration = 9 + Math.random() * 12 + 's';
    f.style.animationDelay = -Math.random() * 20 + 's';
    f.style.setProperty('--wind', (Math.random() * 90 - 30) + 'px');
    schnee.appendChild(f);
  }

  // Kapitel blenden ein, sobald sie ins Bild kommen
  const beobachter = new IntersectionObserver((eintraege) => {
    for (const e of eintraege) if (e.isIntersecting) e.target.classList.add('sichtbar');
  }, { threshold: 0.35 });
  abschnitte.forEach((s) => beobachter.observe(s));

  // ---------- Hinweis ----------
  function hinweis(text) {
    const h = $('hinweis');
    h.textContent = text || '';
    h.hidden = !text;
    if (text) setTimeout(() => { if (h.textContent === text) h.hidden = true; }, 7000);
  }

  // ---------- Kapitel weiterblättern ----------
  let erreicht = 0; // höchstes gezeigtes Kapitel (0 = Anfang)
  function zeigeBis(nr, gleiten = true) {
    if (nr <= erreicht) return;
    for (let i = 0; i < nr; i++) abschnitte[i].hidden = false;
    erreicht = nr;
    document.body.dataset.kapitel = nr;
    const ziel = abschnitte[nr - 1];
    requestAnimationFrame(() => ziel.scrollIntoView({ behavior: gleiten ? 'smooth' : 'auto', block: 'start' }));
  }
  const kapitelZu = (text) => KAPITEL.findIndex((k) => k.bei.includes(text)) + 1;

  // ---------- Ton ----------
  let zustand = null;
  function sekundenSeitStart() {
    const f = zustand && zustand.fortschritt || 0;
    const rest = zustand && zustand.rest || 0;
    return f > 0 && f < 1 ? Math.round(rest * f / (1 - f)) : 0;
  }
  function tonAn() {
    if (!Musik.laeuft()) Musik.starten(sekundenSeitStart());
    if (!Winter.laeuft()) Winter.starten();
  }
  function tonAus(sanft) {
    if (sanft) { Musik.ausblenden(); Winter.ausblenden(); }
    else { Musik.stoppen(); Winter.stoppen(); Klaenge.spielen(null); }
  }
  // Wer dazukommt, während der Zug schon fährt: der erste Tipp bringt den Ton
  document.addEventListener('click', () => { if (zustand && zustand.laeuft) tonAn(); }, true);

  // ---------- Los geht's ----------
  let beginntGerade = false;
  async function beginnen() {
    if (beginntGerade || (zustand && zustand.laeuft)) return;
    beginntGerade = true;
    // Ton sofort im Wisch/Tipp – Telefone erlauben ihn nur dort
    Musik.starten(0);
    Winter.starten();
    document.body.classList.remove('wartet');
    $('wischen').classList.add('weg');
    zeigeBis(1);
    try {
      const r = await fetch('/api/start', { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.code === 'NICHT_VERBUNDEN'
        ? 'Die Eisenbahn antwortet gerade nicht. Ist die Central Station eingeschaltet?'
        : d.code === 'KEINE_LOK' ? 'Es ist noch keine Lok eingerichtet.' : (d.fehler || 'Das hat leider nicht geklappt.'));
    } catch (e) {
      hinweis(/Failed|Load failed/.test(e.message) ? 'Keine Verbindung zum Mac. Bitte noch einmal wischen.' : e.message);
      tonAus(false);
      zuruecksetzen();
    } finally {
      beginntGerade = false;
    }
  }

  function zuruecksetzen() {
    erreicht = 0;
    document.body.dataset.kapitel = 0;
    abschnitte.forEach((s) => { s.hidden = true; s.classList.remove('sichtbar'); });
    $('nochmal').hidden = true;
    $('wischen').classList.remove('weg');
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.body.classList.add('wartet');
  }

  // Wischen nach oben (oder Tippen auf den Pfeil)
  let y0 = null;
  document.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (y0 === null || !document.body.classList.contains('wartet')) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    if (dy < -40) beginnen();
  }, { passive: true });
  document.addEventListener('wheel', (e) => {
    if (document.body.classList.contains('wartet') && e.deltaY > 20) beginnen();
  }, { passive: true });
  $('wischen').addEventListener('click', beginnen);

  $('nochmal').addEventListener('click', () => { zuruecksetzen(); });

  $('halt').addEventListener('click', () => {
    fetch('/api/halt', { method: 'POST' }).catch(() => {});
    tonAus(false);
  });

  // ---------- Live vom Server ----------
  let warLaufend = false;
  let letzterFortschritt = 0;
  let ersterStand = true;
  function neuerZustand(z) {
    zustand = z;
    const bar = $('balken');
    bar.style.width = Math.round((z.fortschritt || 0) * 100) + '%';
    Kulisse.fahrt(!!(z.laeuft || z.startIn > 0));
    $('halt').hidden = !z.laeuft;

    if (z.laeuft) {
      // Fährt der Zug schon, wenn die Seite aufgeht: gleich zum richtigen Kapitel
      if (document.body.classList.contains('wartet')) {
        document.body.classList.remove('wartet');
        $('wischen').classList.add('weg');
      }
      const nr = kapitelZu(z.text);
      zeigeBis(Math.max(1, nr), !ersterStand);
    }

    if (!warLaufend && z.laeuft) tonAn();
    if (warLaufend && !z.laeuft) {
      // Fahrt zu Ende: Musik und Winter aus, letztes Kapitel, „Noch einmal“
      tonAus(letzterFortschritt > 0.9);
      zeigeBis(KAPITEL.length);
      $('nochmal').hidden = false;
    }
    if (!z.lokEingerichtet) hinweis('Es ist noch keine Lok eingerichtet.');
    else if (!z.verbunden && ersterStand) hinweis('Die Eisenbahn ist gerade nicht erreichbar. Ist die Central Station eingeschaltet?');

    warLaufend = z.laeuft;
    letzterFortschritt = z.laeuft ? (z.fortschritt || 0) : 0;
    ersterStand = false;
  }

  function verbinden() {
    const q = new EventSource('/api/ereignisse');
    q.onmessage = (e) => { try { neuerZustand(JSON.parse(e.data)); } catch {} };
    q.addEventListener('klang', (e) => { try { Klaenge.spielen(JSON.parse(e.data).datei); } catch {} });
  }
  verbinden();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fetch('/api/zustand').then((r) => r.json()).then(neuerZustand).catch(() => {});
  });

  Musik.vorbereiten();
})();
