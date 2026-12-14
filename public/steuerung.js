'use strict';
// Normale Steuerung: Losfahren (mit dem ganzen Anfahr-Programm), schneller/langsamer,
// Glocke und Pfiff, Fahrt beenden (bremsen, Dampf ablassen, alles aus). Ohne Musik.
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
  async function senden(pfad, daten) {
    const r = await fetch(pfad, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { hinweis(d.fehler || 'Das hat nicht geklappt'); throw new Error(d.fehler || r.status); }
    return d;
  }
  let hinweisUhr = null;
  function hinweis(text) {
    const h = $('hinweis');
    h.textContent = text;
    h.hidden = !text;
    clearTimeout(hinweisUhr);
    if (text) hinweisUhr = setTimeout(() => { h.hidden = true; }, 6000);
  }

  // ---------- Glocke und Pfiff ----------
  const ZEICHEN = {
    glocke: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2v1.6"/><path d="M6.5 16.5c.9-1 1.3-2.2 1.3-4.2V11a4.2 4.2 0 0 1 8.4 0v1.3c0 2 .4 3.2 1.3 4.2z"/><path d="M5.5 16.5h13"/><path d="M10.3 19a1.8 1.8 0 0 0 3.4 0"/></svg>',
    pfeife: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22v-3.5"/><path d="M9.5 18.5h5"/><path d="M9.8 18.5V11h4.4v7.5"/><path d="M9.8 14.2h4.4"/><path d="M9.8 11a2.2 2.2 0 0 1 4.4 0"/><path d="M12 8.8V7.6"/><path d="M8.2 6.2c-.9-.8-.2-1.7-.9-2.6"/><path d="M15.8 6.2c.9-.8.2-1.7.9-2.6"/><path d="M12 5.2c-.7-.9.2-1.6-.3-2.6"/></svg>',
  };
  let knoepfeGebaut = '';
  function knoepfeBauen(liste) {
    const schluessel = JSON.stringify(liste.map((k) => [k.id, k.text, k.art]));
    if (schluessel === knoepfeGebaut) return;
    knoepfeGebaut = schluessel;
    const box = $('knoepfe');
    box.innerHTML = '';
    for (const k of liste) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'knopf holz holz-rund';
      b.dataset.id = k.id;
      const zeichen = ZEICHEN[k.id] || ZEICHEN[k.funktion];
      b.innerHTML = (zeichen || `<span class="sym" aria-hidden="true">${k.symbol || '•'}</span>`) + '<span class="txt"></span>';
      b.querySelector('.txt').textContent = k.text;
      b.setAttribute('aria-label', k.text);
      b.addEventListener('click', () => {
        vibrieren(30);
        senden('/api/knopf/' + encodeURIComponent(k.id)).catch(() => {});
      });
      box.appendChild(b);
    }
  }

  // ---------- Anzeige ----------
  function zeigen() {
    if (!zustand) return;
    const m = zustand.manuell || { aktiv: false, stufe: 0, phase: '', stufen: 6 };
    const aktiv = m.aktiv;
    startKnopf.classList.toggle('halt', aktiv);
    startKnopf.classList.toggle('nuss', aktiv);
    startKnopf.querySelector('.txt').textContent = aktiv ? 'Fahrt beenden' : 'Losfahren';
    startKnopf.setAttribute('aria-label', aktiv ? 'Fahrt beenden' : 'Losfahren');
    Kulisse.fahrt(aktiv);

    // Tempo erst zeigen, wenn der Zug fährt (nicht während Anheizen oder Bremsen)
    const faehrt = aktiv && m.stufe > 0;
    $('fahren').hidden = !faehrt;
    const st = $('stufen');
    if (st.children.length !== m.stufen) st.innerHTML = '<i></i>'.repeat(m.stufen);
    [...st.children].forEach((el, i) => el.classList.toggle('an', i < m.stufe));
    $('langsamer').disabled = m.stufe <= 1;
    $('schneller').disabled = m.stufe >= m.stufen;
    const leise = aktiv && m.ton === false;
    $('geraeusche').hidden = !aktiv;
    $('geraeusche').textContent = leise ? 'Geräusche an' : 'Geräusche aus';
    $('geraeusche').classList.toggle('aus', leise);
    $('knoepfe').hidden = leise;

    let text = m.phase;
    if (!text && faehrt) text = `Tempo ${m.stufe} von ${m.stufen}`;
    if (!aktiv && zustand.laeuft) text = 'Gerade läuft die große Fahrt';
    $('phase').textContent = text || '';

    knoepfeBauen(zustand.knoepfe || []);
    const v = $('verbindung');
    v.textContent = zustand.verbunden ? '' : 'Eisenbahn nicht erreichbar';
    v.classList.toggle('weg', !zustand.verbunden);
  }

  // ---------- Bedienung ----------
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (b) b.classList.add('druck');
  }, { passive: true });
  const loslassen = () => setTimeout(() => document.querySelectorAll('.druck').forEach((b) => b.classList.remove('druck')), 120);
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => document.addEventListener(t, loslassen, { passive: true }));

  startKnopf.addEventListener('click', () => {
    vibrieren(50);
    const aktiv = zustand && zustand.manuell && zustand.manuell.aktiv;
    senden(aktiv ? '/api/steuerung/ende' : '/api/steuerung/los').catch(() => {});
  });
  const stufeAendern = (d) => {
    const m = zustand && zustand.manuell;
    if (!m || !m.aktiv) return;
    vibrieren(25);
    const neu = Math.max(1, Math.min(m.stufen, m.stufe + d));
    if (neu === m.stufe) return;
    zustand.manuell = { ...m, stufe: neu }; // sofort zeigen
    zeigen();
    senden('/api/steuerung/stufe', { stufe: neu }).catch(() => {});
  };
  $('geraeusche').addEventListener('click', () => {
    const m = zustand && zustand.manuell;
    if (!m || !m.aktiv) return;
    vibrieren(30);
    const an = m.ton === false;
    zustand.manuell = { ...m, ton: an }; // sofort umschalten
    zeigen();
    senden('/api/steuerung/ton', { an }).catch(() => {});
  });
  $('langsamer').addEventListener('click', () => stufeAendern(-1));
  $('schneller').addEventListener('click', () => stufeAendern(1));

  // ---------- Live-Verbindung ----------
  function verbinden() {
    const q = new EventSource('/api/ereignisse');
    q.onmessage = (e) => { try { zustand = JSON.parse(e.data); zeigen(); } catch {} };
    q.onerror = () => {
      const v = $('verbindung');
      v.textContent = 'Verbinde …';
      v.classList.add('weg');
    };
  }
  verbinden();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fetch('/api/zustand').then((r) => r.json()).then((z) => { zustand = z; zeigen(); }).catch(() => {});
  });
})();
