'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const startKnopf = $('start');
  let zustand = null;

  // ---------- Schnee ----------
  const schnee = document.querySelector('.schnee');
  for (let i = 0; i < 26; i++) {
    const f = document.createElement('span');
    f.className = 'flocke';
    const g = 2 + Math.random() * 5;
    f.style.width = f.style.height = g + 'px';
    f.style.opacity = 0.35 + Math.random() * 0.5;
    f.style.left = Math.random() * 100 + 'vw';
    f.style.animationDuration = 9 + Math.random() * 12 + 's';
    f.style.animationDelay = -Math.random() * 20 + 's';
    f.style.setProperty('--drift', (Math.random() * 80 - 40) + 'px');
    schnee.appendChild(f);
  }

  // ---------- Hilfen ----------
  function vibrieren(ms = 30) { try { navigator.vibrate && navigator.vibrate(ms); } catch {} }

  // Kurze Meldungen (nach einem Tipp) haben 6 Sekunden Vorrang vor dem Dauerzustand
  let kurzText = '';
  let kurzBis = 0;
  function hinweis(text) {
    kurzText = text;
    kurzBis = Date.now() + 6000;
    zeigeHinweis();
    setTimeout(zeigeHinweis, 6100);
  }
  function zeigeHinweis() {
    const h = $('hinweis');
    let t = '';
    if (Date.now() < kurzBis) t = kurzText;
    else if (zustand && !zustand.lokEingerichtet) t = 'Es ist noch keine Lok eingerichtet.';
    else if (zustand && !zustand.verbunden) t = 'Die Eisenbahn ist gerade nicht erreichbar. Ist die Central Station eingeschaltet?';
    h.textContent = t;
    h.hidden = !t;
  }

  async function senden(pfad, daten) {
    try {
      const r = await fetch(pfad, daten
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) }
        : { method: 'POST' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.code === 'NICHT_VERBUNDEN'
        ? 'Die Eisenbahn antwortet gerade nicht. Ist die Central Station eingeschaltet?'
        : d.code === 'KEINE_LOK' ? 'Es ist noch keine Lok eingerichtet.' : (d.fehler || 'Das hat leider nicht geklappt.'));
      return d;
    } catch (e) {
      hinweis(e.message.startsWith('Failed') || e.message.includes('Load failed') ? 'Keine Verbindung zum Mac. Bitte gleich noch einmal versuchen.' : e.message);
      throw e;
    }
  }

  // ---------- Anzeige ----------
  // Eingebrannte Zeichen für die Holzscheiben – feine Linien statt bunter Bildchen
  const ZEICHEN = {
    glocke: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2v1.6"/><path d="M6.5 16.5c.9-1 1.3-2.2 1.3-4.2V11a4.2 4.2 0 0 1 8.4 0v1.3c0 2 .4 3.2 1.3 4.2z"/><path d="M5.5 16.5h13"/><path d="M10.3 19a1.8 1.8 0 0 0 3.4 0"/></svg>',
    pfeife: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22v-3.5"/><path d="M9.5 18.5h5"/><path d="M9.8 18.5V11h4.4v7.5"/><path d="M9.8 14.2h4.4"/><path d="M9.8 11a2.2 2.2 0 0 1 4.4 0"/><path d="M12 8.8V7.6"/><path d="M8.2 6.2c-.9-.8-.2-1.7-.9-2.6"/><path d="M15.8 6.2c.9-.8.2-1.7.9-2.6"/><path d="M12 5.2c-.7-.9.2-1.6-.3-2.6"/></svg>',
  };
  let knoepfeGebaut = '';
  function knoepfeBauen(liste) {
    const schluessel = JSON.stringify(liste.map((k) => [k.id, k.text, k.symbol, k.art]));
    if (schluessel === knoepfeGebaut) return;
    knoepfeGebaut = schluessel;
    const box = $('knoepfe');
    box.innerHTML = '';
    for (const k of liste) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'knopf';
      b.dataset.id = k.id;
      b.dataset.art = k.art;
      b.className = 'knopf holz holz-rund';
      const zeichen = ZEICHEN[k.funktion] || ZEICHEN[k.id];
      b.innerHTML = (zeichen || '<span class="sym" aria-hidden="true"></span>') + '<span class="txt"></span>';
      if (!zeichen) b.querySelector('.sym').textContent = k.symbol;
      b.setAttribute('aria-label', k.text);
      b.querySelector('.txt').textContent = k.text;
      b.addEventListener('click', () => knopfDruecken(b));
      box.appendChild(b);
    }
  }

  const leerManuell = { aktiv: false, stufe: 0, phase: '', stufen: 6, ton: true };
  // Unterzeilen der Schilder: je nachdem, ob das Lied aus der Central Station kommt
  let cs3Gezeigt = null;
  function aufschriften(liste) {
    const schluessel = (liste || []).join(',');
    if (schluessel === cs3Gezeigt) return;
    cs3Gezeigt = schluessel;
    document.querySelectorAll('.karte').forEach((karte) => {
      const cs3 = (liste || []).includes(karte.dataset.art);
      karte.querySelectorAll('[data-cs3]').forEach((el) => { el.textContent = cs3 ? el.dataset.cs3 : el.dataset.handy; });
    });
  }
  function zeigen() {
    if (!zustand) return;
    const z = zustand;
    const m = z.manuell || leerManuell;
    const aktiv = z.laeuft || z.startIn > 0;
    const selbst = !aktiv && m.aktiv;
    const unterwegs = aktiv || selbst;

    // Solange nichts fährt: das Karussell. Sonst ein Knopf zum Anhalten.
    const warVersteckt = $('wahl').hidden;
    $('wahl').hidden = unterwegs;
    if (warVersteckt && !unterwegs) requestAnimationFrame(() => zeigeKarte(gewaehlt, false));
    startKnopf.hidden = !unterwegs;
    const knopfText = selbst ? 'Fahrt beenden' : 'Anhalten';
    startKnopf.querySelector('.txt').textContent = knopfText;
    startKnopf.setAttribute('aria-label', knopfText);

    $('fahrt').hidden = !unterwegs;
    $('balkenbox').hidden = selbst;
    Kulisse.fahrt(unterwegs);
    if (selbst) {
      $('fahrttext').textContent = m.phase || (m.stufe > 0 ? `Tempo ${m.stufe} von ${m.stufen}` : '');
    } else if (!z.laeuft && z.startIn > 0) {
      $('fahrttext').textContent = 'Gleich geht’s los!';
    } else {
      $('fahrttext').textContent = z.text || 'Der Zug fährt!';
    }
    $('balken').style.width = Math.round((z.fortschritt || 0) * 100) + '%';

    // Selbst fahren: Tempo erst zeigen, wenn der Zug rollt (nicht beim Anheizen oder Bremsen)
    const rollt = selbst && m.stufe > 0;
    $('fahren').hidden = !rollt;
    const st = $('stufen');
    if (st.children.length !== m.stufen) st.innerHTML = '<i></i>'.repeat(m.stufen);
    [...st.children].forEach((el, i) => el.classList.toggle('an', i < m.stufe));
    $('langsamer').disabled = m.stufe <= 1;
    $('schneller').disabled = m.stufe >= m.stufen;
    // Geräusche aus/an – nur beim Selbstfahren. Sind sie aus, verschwinden auch Glocke und Pfiff.
    const leise = selbst && m.ton === false;
    $('geraeusche').hidden = !selbst;
    $('geraeusche').textContent = leise ? 'Geräusche an' : 'Geräusche aus';
    $('geraeusche').classList.toggle('aus', leise);
    $('knoepfe').hidden = leise;
    aufschriften(z.cs3Musik);

    knoepfeBauen(z.knoepfe || []);
    for (const k of z.knoepfe || []) {
      const b = document.querySelector(`.knopf[data-id="${k.id}"]`);
      if (b && k.art === 'schalten') { b.classList.toggle('an', k.an); b.setAttribute('aria-pressed', k.an); }
    }

    const v = $('verbindung');
    v.textContent = z.verbunden ? '' : 'Eisenbahn nicht erreichbar';
    v.classList.toggle('weg', !z.verbunden);

    zeigeHinweis();
  }

  // ---------- Ton ----------
  // Musik und Winter laufen nur während der Fahrt. Telefone erlauben Ton erst nach
  // einem Tipp: beim Start sofort, wer später dazukommt, hört ihn nach dem ersten Tipp.
  function sekundenSeitStart() {
    const f = zustand && zustand.fortschritt || 0;
    const rest = zustand && zustand.rest || 0;
    return f > 0 && f < 1 ? Math.round(rest * f / (1 - f)) : 0;
  }
  // ton: Wind und Stimmen; musik: das Lied (Weihnachtsfahrt mit Musik aus der CS3: Stimmen und Wind, das Lied spielt die CS3)
  const mitTon = () => !zustand || zustand.ton !== false;
  const mitMusik = () => mitTon() && (!zustand || zustand.musik !== false);
  function tonAn() {
    if (!mitTon()) return;
    if (mitMusik() && !Musik.laeuft()) Musik.starten(sekundenSeitStart(), zustand && zustand.art);
    if (!Winter.laeuft()) Winter.starten();
  }
  // sanft: am Ende der Fahrt ausklingen lassen. Sonst (Anhalten): sofort Ruhe.
  function tonAus(sanft) {
    if (sanft) { Musik.ausblenden(); Winter.ausblenden(); }
    else { Musik.stoppen(); Winter.stoppen(); Klaenge.spielen(null); }
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#start, .karte')) return;
    if (!zustand || !zustand.laeuft || !mitTon()) return;
    // Läuft der Ton schon, nur fortsetzen, was das Telefon angehalten hat
    if (mitMusik()) Musik.laeuft() ? Musik.weiter() : Musik.starten(sekundenSeitStart(), zustand && zustand.art);
    Winter.laeuft() ? Winter.weiter() : Winter.starten();
  }, true);

  // ---------- Bedienung ----------
  // Jeder Knopf zeigt schon beim Berühren, dass er gedrückt ist – nicht erst,
  // wenn die Bahn geantwortet hat (iPhones zeigen :active sonst gar nicht).
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (b) b.classList.add('druck');
  }, { passive: true });
  const loslassen = () => setTimeout(() => document.querySelectorAll('.druck').forEach((b) => b.classList.remove('druck')), 120);
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => document.addEventListener(t, loslassen, { passive: true }));

  // ---------- Karussell ----------
  const karussell = $('karussell');
  const karten = [...karussell.querySelectorAll('.karte')];
  $('punkte').innerHTML = '<i></i>'.repeat(karten.length); // ein Punkt je Schild
  if (karten.length < 2) $('punkte').style.visibility = 'hidden'; // nur ein Schild (QR für eine Fahrt)
  const punkte = [...$('punkte').children];
  let gewaehlt = 0; // nach dem Laden immer die Weihnachtsfahrt
  function mitteKarte() {
    const mitte = karussell.scrollLeft + karussell.clientWidth / 2;
    let beste = 0, abstand = Infinity;
    karten.forEach((k, i) => {
      const d = Math.abs(k.offsetLeft + k.offsetWidth / 2 - mitte);
      if (d < abstand) { abstand = d; beste = i; }
    });
    return beste;
  }
  function markieren() {
    if ($('wahl').hidden) return;
    gewaehlt = mitteKarte();
    karten.forEach((k, i) => k.classList.toggle('daneben', i !== gewaehlt));
    punkte.forEach((p, i) => p.classList.toggle('an', i === gewaehlt));
  }
  function zeigeKarte(i, sanft) {
    const k = karten[i];
    karussell.scrollTo({ left: k.offsetLeft - (karussell.clientWidth - k.offsetWidth) / 2, behavior: sanft ? 'smooth' : 'auto' });
    gewaehlt = i;
    karten.forEach((x, j) => x.classList.toggle('daneben', j !== i));
    punkte.forEach((p, j) => p.classList.toggle('an', j === i));
  }
  // Die Aufschrift so groß wie möglich, aber innerhalb des Schilds (lange Wörter werden kleiner)
  function schriftEinpassen() {
    for (const k of karten) {
      const t = k.querySelector('.txt');
      t.style.fontSize = '';
      const platz = k.querySelector('button').clientWidth * 0.68;
      let g = parseFloat(getComputedStyle(t).fontSize);
      while (t.scrollWidth > platz && g > 12) { g -= 1; t.style.fontSize = g + 'px'; }
    }
  }
  karussell.addEventListener('scroll', markieren, { passive: true });
  window.addEventListener('resize', () => { schriftEinpassen(); zeigeKarte(gewaehlt, false); });
  schriftEinpassen();
  if (document.fonts) document.fonts.ready.then(() => { schriftEinpassen(); zeigeKarte(gewaehlt, false); });
  requestAnimationFrame(() => zeigeKarte(0, false));

  let startBeschaeftigt = false;
  // Welches Schild beim Berühren in der Mitte stand – nur das darf starten
  let mitteBeimBeruehren = -1;
  karussell.addEventListener('pointerdown', () => { mitteBeimBeruehren = mitteKarte(); }, { passive: true });
  karten.forEach((karte, i) => karte.querySelector('button').addEventListener('click', () => {
    // Ein Schild am Rand wird erst in die Mitte geholt – gestartet wird nur das mittlere
    const mitte = mitteBeimBeruehren >= 0 ? mitteBeimBeruehren : mitteKarte();
    mitteBeimBeruehren = -1;
    if (i !== mitte) { zeigeKarte(i, true); return; }
    programmStarten(karte.dataset.art);
  }));

  async function programmStarten(art) {
    if (startBeschaeftigt) return;
    vibrieren(50);
    const vorher = zustand;
    startBeschaeftigt = true;
    if (art === 'manuell') {
      zustand = { ...zustand, manuell: { ...leerManuell, ...(zustand && zustand.manuell), aktiv: true, stufe: 0, phase: 'Die Lok wird angeheizt …' } };
      zeigen();
      try { await senden('/api/steuerung/los'); }
      catch { zustand = vorher; zeigen(); }
      finally { startBeschaeftigt = false; }
      return;
    }
    // Musik sofort im Tipp starten – Telefone erlauben Ton nur direkt nach einer Berührung
    // Stille Runde und Hintergrund: gar kein Ton auf dem Handy.
    // Kein Lied vom Handy bei „dialoge“ und wenn das Lied dieses Programms aus der CS3 kommt.
    const ton = !['still', 'hintergrund', 'hintergrundcs3', 'hintergrundmac'].includes(art);
    const musik = ton && art !== 'dialoge' && art !== 'weihnachtsmac' && !((zustand && zustand.cs3Musik) || []).includes(art);
    if (musik) Musik.starten(0, art);
    if (ton) Winter.starten();
    zustand = { ...zustand, laeuft: true, art, ton, musik, text: 'Los geht’s!', fortschritt: 0, rest: 0 };
    zeigen();
    try {
      await senden('/api/start?art=' + encodeURIComponent(art));
    } catch {
      tonAus(false);
      zustand = vorher;
      zeigen();
    } finally {
      startBeschaeftigt = false;
    }
  }

  // Anhalten (Programm) oder Fahrt beenden (selbst fahren)
  startKnopf.addEventListener('click', () => {
    vibrieren(50);
    if (zustand && zustand.manuell && zustand.manuell.aktiv && !zustand.laeuft) {
      senden('/api/steuerung/ende').catch(() => {});
      return;
    }
    // sofort umschalten, die Bahn bestätigt gleich
    zustand = { ...zustand, laeuft: false, startIn: 0, text: '', fortschritt: 0 };
    zeigen();
    senden('/api/halt').catch(() => {});
    tonAus(false);
  });

  // Selbst fahren: schneller und langsamer
  function stufeAendern(d) {
    const m = zustand && zustand.manuell;
    if (!m || !m.aktiv) return;
    vibrieren(25);
    const neu = Math.max(1, Math.min(m.stufen, m.stufe + d));
    if (neu === m.stufe) return;
    zustand = { ...zustand, manuell: { ...m, stufe: neu } }; // sofort zeigen
    zeigen();
    senden('/api/steuerung/stufe', { stufe: neu }).catch(() => {});
  }
  $('geraeusche').addEventListener('click', () => {
    const m = zustand && zustand.manuell;
    if (!m || !m.aktiv) return;
    vibrieren(30);
    const an = m.ton === false;
    zustand = { ...zustand, manuell: { ...m, ton: an } }; // sofort umschalten
    zeigen();
    senden('/api/steuerung/ton', { an }).catch(() => {});
  });
  $('langsamer').addEventListener('click', () => stufeAendern(-1));
  $('schneller').addEventListener('click', () => stufeAendern(1));

  async function knopfDruecken(b) {
    vibrieren(30);
    if (b.dataset.art === 'tippen') {
      b.classList.add('gedrueckt');
      setTimeout(() => b.classList.remove('gedrueckt'), 800);
    }
    const warAn = b.classList.contains('an');
    if (b.dataset.art === 'schalten') b.classList.toggle('an', !warAn); // sofort umschalten
    try {
      const d = await senden('/api/knopf/' + encodeURIComponent(b.dataset.id));
      if (b.dataset.art === 'schalten') b.classList.toggle('an', !!d.an);
    } catch {
      if (b.dataset.art === 'schalten') b.classList.toggle('an', warAn);
      b.classList.remove('gedrueckt');
    }
  }

  // ---------- Live-Verbindung ----------
  let warLaufend = false;
  let letzterFortschritt = 0;
  // Läuft auf dem Mac eine neue Version, lädt das Handy die Seite neu – aber nur, wenn
  // gerade nichts fährt (sonst später, sobald die Fahrt vorbei ist).
  let ersterStand = null;
  function neuerZustand(z) {
    if (z && z.stand) {
      if (!ersterStand) ersterStand = z.stand;
      else if (z.stand !== ersterStand && !z.laeuft && !(z.startIn > 0) && !(z.manuell && z.manuell.aktiv)) {
        location.reload();
        return;
      }
    }
    zustand = z;
    // Fahrt zu Ende → Musik aus, egal wie sie angefangen hat
    // Fahrt beginnt (auch von einem anderen Handy aus) → Musik und Winter an
    if (!warLaufend && z.laeuft) tonAn();
    // Fahrt vorbei → aus. Zu Ende gefahren: ausklingen; angehalten: sofort Ruhe
    if (warLaufend && !z.laeuft) tonAus(letzterFortschritt > 0.9);
    // Ton-Notaus mitten in der Fahrt → sofort Ruhe
    if (z.laeuft && z.ton === false && (Musik.laeuft() || Winter.laeuft())) tonAus(false);
    letzterFortschritt = z.laeuft ? (z.fortschritt || 0) : 0;
    warLaufend = z.laeuft;
    zeigen();
  }

  function verbinden() {
    const q = new EventSource('/api/ereignisse');
    q.onmessage = (e) => { try { neuerZustand(JSON.parse(e.data)); } catch {} };
    // Stimmen von Lokführer und Heizer
    q.addEventListener('klang', (e) => {
      try { const d = JSON.parse(e.data).datei; if (d === null || mitTon()) Klaenge.spielen(d); } catch {}
    });
    q.onerror = () => {
      const v = $('verbindung');
      v.textContent = 'Verbinde …';
      v.classList.add('weg');
    };
  }
  verbinden();

  // Nach dem Aufwachen des Telefons sofort frischen Stand holen
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fetch('/api/zustand').then((r) => r.json()).then(neuerZustand).catch(() => {});
  });

  Musik.vorbereiten();
})();
