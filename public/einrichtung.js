'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  let einst = null;
  let loks = [];

  const NAMEN = {
    licht: 'Spitzensignal (Licht)', rauch: 'Rauch', geraeusch: 'Betriebsgeräusch', pfeife: 'Pfeife',
    fuehrerstand: 'Führerstandslicht', feuerbuechse: 'Feuerbüchse', glocke: 'Glocke', pfiff: 'Kurzer Pfiff',
    dampf: 'Dampf ablassen', triebwerk: 'Triebwerksbeleuchtung', wasserpumpe: 'Speisepumpe',
    kohle: 'Kohle schaufeln', luftpumpe: 'Luftpumpe', schuettelrost: 'Schüttelrost',
  };

  const ZAHLEN = ['langsam', 'gemuetlich', 'rundeSek', 'gemuetlichSek', 'hintergrundStunden', 'kurzTempo', 'hintergrundTempo'];
  const HAKEN = ['anheizen', 'betriebsende'];

  function status(text, art, nurOben) {
    // Oben steht nur die Verbindung; Rückmeldungen zu Knöpfen kommen unten als kurze Meldung
    if (nurOben || !art) {
      const s = $('verbindung');
      s.textContent = text;
      s.className = 'status ' + (art || '');
    }
    // Zusätzlich unten über dem Speichern-Knopf einblenden – oben sieht man es beim Scrollen nicht
    const m = $('meldung');
    if (!m || !art || nurOben) return;
    m.textContent = text;
    m.className = 'meldung zeigen' + (art === 'fehler' ? ' fehler' : '');
    clearTimeout(status.uhr);
    status.uhr = setTimeout(() => { m.className = 'meldung' + (art === 'fehler' ? ' fehler' : ''); }, art === 'fehler' ? 6000 : 3000);
  }

  async function api(pfad, daten) {
    const r = await fetch(pfad, daten === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.fehler || 'Fehler ' + r.status);
    return d;
  }

  function funktionenBauen() {
    const box = $('funktionen');
    box.innerHTML = '';
    for (const [schluessel, name] of Object.entries(NAMEN)) {
      const z = document.createElement('div');
      z.className = 'funktion';
      z.innerHTML = `<span>${name}</span><input type="number" min="0" max="31" data-f="${schluessel}" aria-label="${name}: Funktionsnummer">
        <button type="button" data-an="1">an</button><button type="button" data-an="0">aus</button>`;
      z.querySelector('input').value = einst.funktionen[schluessel] ?? '';
      z.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
        const nr = z.querySelector('input').value;
        if (nr === '') return;
        try { await api('/api/test', { was: 'funktion', nr: Number(nr), an: b.dataset.an === '1' }); }
        catch (e) { status(e.message, 'fehler'); }
      }));
      box.appendChild(z);
    }
  }

  function fuellen() {
    $('host').value = einst.cs3.host;
    $('musikEreignis').value = einst.cs3.musikEreignis ?? '';
    $('musikEreignisKurz').value = einst.cs3.musikEreignisKurz ?? '';
    $('musikEreignisHintergrund').value = einst.cs3.musikEreignisHintergrund ?? '';
    $('lokname').value = einst.lok.name || '';
    $('tipp').value = einst.tippDauer;
    const f = einst.fahrt;
    for (const k of ZAHLEN) $(k).value = f[k];
    $('richtung').value = f.richtung;
    $('art').value = f.art;
    for (const k of HAKEN) $(k).checked = f[k] !== false;
    $('lokinfo').textContent = einst.lok.uid !== null && einst.lok.uid !== undefined
      ? `Gespeichert: ${einst.lok.name || 'Lok'} (UID 0x${Number(einst.lok.uid).toString(16)})` : 'Noch keine Lok gespeichert.';
    funktionenBauen();
    const si = einst.sicher || {};
    $('siAn').checked = !!si.an;
    $('siSub').value = si.subdomain || '';
    $('siToken').value = si.token || '';
    const h = einst.hue || {};
    $('hueAn').checked = !!h.an;
    $('hueIp').value = h.ip || '';
    $('hueStatus').textContent = h.schluessel ? 'Gekoppelt ✓' : 'Noch nicht gekoppelt';
    hueLampenZeigen();
    const mu = einst.musik || {};
    const ka = einst.karten || {};
    document.querySelectorAll('[data-karte]').forEach((i) => { i.checked = ka[i.dataset.karte] !== false; });
    $('mLaut').value = mu.lautstaerke || 50;
    mZeigen();
    const na = einst.nachher || {};
    $('naAn').checked = !!na.an;
    $('naLeiser').value = na.leiser || 70;
    $('naLeiserText').textContent = `${$('naLeiser').value} %`;
    naPlaylistsZeigen([]);
    naGeraeteZeigen();
    const hp = einst.homepod || {};
    $('hpAn').checked = !!hp.an;
    $('hpLaut').value = hp.lautstaerke || 25;
    hpZeigen();
  }

  // ---------- Philips Hue ----------
  let hueLampen = []; // [{id, name, typ, erreichbar}] von der Bridge
  function hueLampenZeigen() {
    const box = $('hueLampen');
    const gewaehlt = new Set(((einst.hue || {}).lampen || []).map(String));
    box.innerHTML = '';
    const liste = hueLampen.length ? hueLampen : [...gewaehlt].map((id) => ({ id, name: 'Lampe ' + id }));
    for (const l of liste) {
      const z = document.createElement('label');
      z.className = 'haken';
      const i = document.createElement('input');
      i.type = 'checkbox'; i.dataset.hue = l.id; i.checked = gewaehlt.has(String(l.id));
      z.append(i, ' ' + l.name + (l.erreichbar === false ? ' (nicht erreichbar)' : '') + (l.kerze ? ' · Kerze' : ''));
      box.appendChild(z);
    }
  }
  async function hueHolen(still) {
    try {
      hueLampen = (await api('/api/hue/lampen')).lampen;
      hueLampenZeigen();
      if (!still) status(`${hueLampen.length} Hue-Lampen gefunden – gewünschte einschalten`, 'ok');
    } catch (e) { if (!still) status(e.message, 'fehler'); }
  }
  $('hueLampenHolen').addEventListener('click', () => hueHolen(false));
  $('hueSuchen').addEventListener('click', async () => {
    try {
      const { bridges } = await api('/api/hue/suchen');
      if (!bridges.length) return status('Keine Bridge gefunden – IP-Adresse bitte von Hand eintragen (steht in der Hue-App unter Einstellungen → Bridges)', 'fehler');
      $('hueIp').value = bridges[0].ip;
      status(`Bridge gefunden: ${bridges[0].ip}` + (bridges.length > 1 ? ` (insgesamt ${bridges.length})` : ''), 'ok');
    } catch (e) { status(e.message, 'fehler'); }
  });
  $('hueKoppeln').addEventListener('click', async () => {
    const b = $('hueKoppeln');
    b.disabled = true;
    try {
      for (let i = 0; i < 20; i++) { // 20 × 2 s = 40 s Zeit für den Knopf
        const r = await api('/api/hue/koppeln', { ip: $('hueIp').value.trim() });
        if (r.gekoppelt) {
          einst = await api('/api/einstellungen');
          $('hueStatus').textContent = 'Gekoppelt ✓';
          status('Mit der Hue Bridge verbunden – jetzt Lampen einschalten', 'ok');
          await hueHolen(true);
          return;
        }
        $('hueStatus').textContent = `Jetzt den runden Knopf auf der Hue Bridge drücken … (${40 - i * 2} s)`;
        await new Promise((ok) => setTimeout(ok, 2000));
      }
      $('hueStatus').textContent = 'Kein Knopfdruck erkannt – noch einmal „Hue verbinden“';
    } catch (e) { status(e.message, 'fehler'); $('hueStatus').textContent = ''; }
    finally { b.disabled = false; }
  });
  $('hueProbe').addEventListener('click', async () => {
    try { await api('/api/hue/probe', {}); status('Lichtstimmung läuft 20 Sekunden, dann ist alles wie vorher', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  // ---------- Lied vom Mac (Kopfhörerausgang / AirPlay) ----------
  let mListe = [];
  function mZeigen() {
    const gewaehlt = new Set(((einst.musik || {}).geraete || []));
    const liste = mListe.length ? mListe : [...gewaehlt].map((k) => { const [name, art] = k.split('|'); return { name, art }; });
    const box = $('mGeraete');
    box.innerHTML = '';
    for (const g of liste) {
      const key = `${g.name}|${g.art || ''}`;
      const z = document.createElement('label');
      z.className = 'haken';
      const i = document.createElement('input');
      i.type = 'checkbox'; i.dataset.m = key; i.checked = gewaehlt.has(key);
      const name = /^computer$/i.test(g.art || '') ? `${g.name} (Kopfhörerausgang des Macs)` : `${g.name}${g.art ? ` (${g.art})` : ''}`;
      z.append(i, ' ' + name + (g.erreichbar === false ? ' – nicht erreichbar' : ''));
      box.appendChild(z);
    }
  }

  // ---------- Musik nach der Fahrt ----------
  function naPlaylistsZeigen(liste) {
    const sel = $('naPlaylist');
    const jetzt = ((einst.nachher || {}).playlist) || '';
    const namen = [...new Set([...(liste || []), ...(jetzt ? [jetzt] : [])])];
    sel.innerHTML = '<option value="">– Playlist wählen –</option>' +
      namen.map((n) => `<option>${n.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</option>`).join('');
    sel.value = jetzt;
  }
  function naGeraeteZeigen() {
    const gewaehlt = new Set(((einst.nachher || {}).geraete || []));
    const liste = mListe.length ? mListe : [...gewaehlt].map((k) => { const [name, art] = k.split('|'); return { name, art }; });
    const box = $('naGeraete');
    box.innerHTML = '';
    for (const g of liste) {
      const key = `${g.name}|${g.art || ''}`;
      const z = document.createElement('label');
      z.className = 'haken';
      const i = document.createElement('input');
      i.type = 'checkbox'; i.dataset.na = key; i.checked = gewaehlt.has(key);
      z.append(i, ' ' + (/^computer$/i.test(g.art || '') ? `${g.name} (Kopfhörerausgang des Macs)` : `${g.name}${g.art ? ` (${g.art})` : ''}`));
      box.appendChild(z);
    }
  }
  async function naHolen(still) {
    try {
      const r = await api('/api/playlists');
      if (!r.mac) { if (!still) status('Playlists gehen nur, wenn der Server auf dem Mac läuft', 'fehler'); return; }
      naPlaylistsZeigen(r.playlists);
      if (!still) status(`${r.playlists.length} Playlists gefunden`, 'ok');
    } catch (e) { if (!still) status(e.message, 'fehler'); }
  }
  $('naHolen').addEventListener('click', () => naHolen(false));
  $('naLeiser').addEventListener('input', () => { $('naLeiserText').textContent = `${$('naLeiser').value} %`; });
  $('naProbe').addEventListener('click', async () => {
    try { await api('/api/nachher/probe', {}); status('Playlist startet in 4 Sekunden', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  // ---------- HomePods ----------
  let hpListe = [];
  function hpZeigen() {
    const box = $('hpGeraete');
    const gewaehlt = new Set(((einst.homepod || {}).geraete || []));
    const liste = hpListe.length ? hpListe : [...gewaehlt].map((k) => { const [name, art] = k.split('|'); return { name, art }; });
    box.innerHTML = '';
    for (const g of liste) {
      const z = document.createElement('label');
      z.className = 'haken';
      const i = document.createElement('input');
      const key = g.art ? `${g.name}|${g.art}` : g.name;
      i.type = 'checkbox'; i.dataset.hp = key; i.checked = gewaehlt.has(key) || (!g.art ? false : gewaehlt.has(g.name));
      i.addEventListener('change', () => { if (i.checked) $('hpAn').checked = true; }); // Häkchen bei einem Gerät = HomePods an
      z.append(i, ' ' + g.name + (g.art ? ` (${g.art})` : '') + (g.erreichbar === false ? ' – nicht erreichbar' : ''));
      box.appendChild(z);
    }
  }
  $('hpHolen').addEventListener('click', async () => {
    try {
      const r = await api('/api/homepod/geraete');
      if (!r.mac) return status('HomePods gehen nur, wenn der Server auf dem Mac läuft', 'fehler');
      hpListe = r.geraete.filter((g) => !/^computer$/i.test(g.art || ''));
      hpZeigen();
      status(r.dateien ? `${hpListe.length} Lautsprecher gefunden – gewünschte einschalten` : 'Lautsprecher gefunden, aber die Geräusch-Dateien fehlen noch', r.dateien ? 'ok' : 'fehler');
    } catch (e) { status(e.message, 'fehler'); }
  });
  $('hpProbe').addEventListener('click', async () => {
    try { await api('/api/homepod/probe', {}); status('Kaminknistern auf dem HomePod, nach 6 s fährt der Pferdeschlitten vorbei – 35 Sekunden lang', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  function einsammeln() {
    const e = structuredClone(einst);
    e.cs3.host = $('host').value.trim() || e.cs3.host;
    e.cs3.musikEreignis = $('musikEreignis').value.trim();
    e.cs3.musikEreignisKurz = $('musikEreignisKurz').value.trim();
    e.cs3.musikEreignisHintergrund = $('musikEreignisHintergrund').value.trim();
    e.lok.name = $('lokname').value.trim();
    e.tippDauer = Number($('tipp').value) || 1.5;
    for (const i of document.querySelectorAll('#funktionen input')) {
      e.funktionen[i.dataset.f] = i.value === '' ? null : Number(i.value);
    }
    for (const k of ZAHLEN) e.fahrt[k] = Number($(k).value) || 0;
    e.fahrt.richtung = $('richtung').value;
    e.fahrt.art = $('art').value;
    for (const k of HAKEN) e.fahrt[k] = $(k).checked;
    e.hue = { ...(e.hue || {}), an: $('hueAn').checked, ip: $('hueIp').value.trim(),
      lampen: [...document.querySelectorAll('#hueLampen input[data-hue]')].filter((i) => i.checked).map((i) => i.dataset.hue) };
    e.karten = {};
    document.querySelectorAll('[data-karte]').forEach((i) => { e.karten[i.dataset.karte] = i.checked; });
    e.musik = { lautstaerke: Number($('mLaut').value) || 50,
      geraete: [...document.querySelectorAll('#mGeraete input[data-m]')].filter((i) => i.checked).map((i) => i.dataset.m) };
    e.nachher = { an: $('naAn').checked, playlist: $('naPlaylist').value, leiser: Number($('naLeiser').value) || 70,
      geraete: [...document.querySelectorAll('#naGeraete input[data-na]')].filter((i) => i.checked).map((i) => i.dataset.na) };
    e.homepod = { an: $('hpAn').checked, lautstaerke: Number($('hpLaut').value) || 25,
      geraete: [...document.querySelectorAll('#hpGeraete input[data-hp]')].filter((i) => i.checked).map((i) => i.dataset.hp) };
    e.sicher = { ...(e.sicher || {}), an: $('siAn').checked, subdomain: $('siSub').value.trim().toLowerCase().replace(/\.duckdns\.org$/, ''),
      token: $('siToken').value.trim() };
    return e;
  }

  // ---------- Sichere Verbindung ----------
  async function sicherZeigen() {
    let st;
    try { st = await api('/api/sicher'); } catch { return; }
    const t = $('siStatus');
    if (st.laeuft) t.textContent = 'Zertifikat wird geholt … (etwa 1–2 Minuten)';
    else if (st.adresse) t.innerHTML = `Aktiv ✓ – <b>${st.adresse}</b> · gültig bis ${new Date(st.bis).toLocaleDateString('de-DE')}, erneuert sich selbst`;
    else if (st.fehler) t.textContent = 'Fehler: ' + st.fehler;
    else if (st.bis && !st.an) t.textContent = 'Zertifikat vorhanden, aber ausgeschaltet.';
    else t.textContent = 'Noch kein Zertifikat.';
    t.style.color = st.fehler && !st.laeuft ? 'var(--rot)' : '';
    $('siProtokoll').innerHTML = '';
    for (const z of st.protokoll || []) { const li = document.createElement('li'); li.textContent = z; $('siProtokoll').append(li); }
    $('siHolen').disabled = st.laeuft;
    if (st.laeuft) setTimeout(sicherZeigen, 2000);
  }
  $('siHolen').addEventListener('click', async () => {
    try {
      if (!$('siAn').checked) { $('siAn').checked = true; }
      await autoSpeichern();
      await api('/api/sicher/holen', {});
      sicherZeigen();
    } catch (e) { status(e.message, 'fehler'); }
  });
  sicherZeigen();

  $('lokshole').addEventListener('click', async () => {
    const b = $('lokshole');
    b.disabled = true;
    b.textContent = 'Hole …';
    try {
      loks = (await api('/api/loks')).loks;
      const w = $('lokwahl');
      w.innerHTML = '<option value="">– Lok wählen –</option>';
      loks.forEach((l, i) => w.add(new Option(`${l.name}  (${l.typ || '?'}, Adresse ${l.adresse ?? '?'})`, i)));
      const passt = loks.findIndex((l) => l.uid === einst.lok.uid);
      if (passt >= 0) w.value = passt;
      status(`${loks.length} Loks gefunden`, 'ok');
    } catch (e) {
      status(e.message, 'fehler');
    } finally {
      b.disabled = false;
      b.textContent = 'Loks holen';
    }
  });

  $('lokwahl').addEventListener('change', () => {
    const l = loks[$('lokwahl').value];
    if (!l) return;
    einst.lok.uid = l.uid;
    if (!$('lokname').value || loks.some((x) => x.name === $('lokname').value)) $('lokname').value = l.name;
    const fn = l.funktionen && l.funktionen.length ? ' · belegte Funktionen: ' + l.funktionen.map((f) => 'F' + f.nr).join(', ') : '';
    $('lokinfo').textContent = `Gewählt: ${l.name} (UID 0x${l.uid.toString(16)})${fn}`;
  });

  $('handuebernehmen').addEventListener('click', async () => {
    const a = $('adresse').value;
    if (!a) return;
    const { uid } = await api(`/api/uid?protokoll=${$('protokoll').value}&adresse=${encodeURIComponent(a)}`);
    einst.lok.uid = uid;
    $('lokinfo').textContent = `Von Hand: UID 0x${uid.toString(16)}`;
    autoSpeichern();
  });

  // ---------- Jetzt läuft (alle 2 s) ----------
  function zeile(id, an, text, warn) {
    const z = $(id);
    z.classList.toggle('an', !!an && !warn);
    z.classList.toggle('warn', !!warn);
    z.querySelector('.wie').textContent = text;
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  async function jetztZeigen() {
    let s;
    try { s = await api('/api/status'); } catch { return; }
    stopZeigen(s.cs3.gleis);
    const f = s.fahrt;
    if (f.laeuft) {
      zeile('jzFahrt', true, `${f.name} · ${f.text || ''} · noch ${mmss(f.rest || 0)}`);
      $('jzFahrt').querySelector('.balken i').style.width = Math.round((f.fortschritt || 0) * 100) + '%';
    } else if (f.selbst) zeile('jzFahrt', true, `Selbst fahren · Stufe ${f.stufe}`);
    else zeile('jzFahrt', false, s.cs3.verbunden ? 'steht – bereit' : 'Central Station nicht verbunden', !s.cs3.verbunden);
    zeile('jzLied', !!s.cs3.musik, s.cs3.musik === 'mac' ? 'spielt vom Mac mini' : s.cs3.musik ? `spielt aus der CS3 (Ereignis ${s.cs3.musik})` : 'aus');
    zeile('jzLok', s.lokGeraeusche, s.stumm ? 'aus (Ton-Notaus)' : s.lokGeraeusche ? 'an' : 'aus');
    const hz = s.handys === 1 ? '1 Handy verbunden' : `${s.handys} Handys verbunden`;
    zeile('jzHandy', s.handyTon, s.stumm ? `${hz} · stumm (Ton-Notaus)` : s.handyTon ? `${hz} · ${s.handyMusik ? 'Lied, Stimmen und Wind' : 'Stimmen und Wind'}` : `${hz} · still`);
    const l = s.licht;
    zeile('jzLicht', l.aktiv, !l.eingerichtet ? 'nicht eingerichtet' : l.aktiv
      ? `Kerzenlicht: ${l.lampen.map((x) => x.name + (x.kerze ? ' (Kerze)' : '')).join(', ') || '…'}` : 'bereit – startet mit der Fahrt');
    const h = s.homepod;
    zeile('jzHomepod', h.aktiv, !h.mac ? 'nur auf dem Mac' : !h.eingerichtet ? (h.an ? 'Geräusch-Dateien fehlen noch' : 'aus') : h.aktiv
      ? `${h.geraete.join(', ')}: ${h.jetzt || 'startet …'} (Lautstärke ${h.lautstaerke})` : `bereit – ${h.geraete.join(', ')}, bei Fahrten mit CS3-Ton`);
  }
  document.querySelectorAll('[data-aus]').forEach((b) => b.addEventListener('click', async () => {
    const pfad = { fahrt: '/api/halt', licht: '/api/licht-aus', homepod: '/api/homepod/aus' }[b.dataset.aus];
    try { await api(pfad, {}); status('Erledigt', 'ok'); setTimeout(jetztZeigen, 500); } catch (e) { status(e.message, 'fehler'); }
  }));
  jetztZeigen();
  setInterval(jetztZeigen, 2000);

  $('tonaus').addEventListener('click', async () => {
    try { await api('/api/ton-aus', {}); status('Alles stumm – Lied, HomePod, Lokgeräusche und Handys. Der Zug fährt weiter.', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  // ---------- STOP wie an der CS3: ein Knopf, zeigt den Zustand und schaltet um ----------
  let gleis = null;
  function stopZeigen(z) {
    gleis = z;
    const b = $('stopknopf');
    b.classList.toggle('gestoppt', z === 'stop');
    b.title = z === 'stop' ? 'Gleisstrom ist AUS – tippen zum Einschalten' : 'Gleisstrom ist an – tippen für STOP';
  }
  $('stopknopf').addEventListener('click', async () => {
    const was = gleis === 'stop' ? 'strom_an' : 'strom_aus';
    try { await api('/api/test', { was }); stopZeigen(was === 'strom_an' ? 'go' : 'stop'); status(was === 'strom_an' ? 'Gleisstrom an' : 'STOP – Gleisstrom aus', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  // ---------- Automatisch speichern ----------
  // Jede Änderung wird gespeichert: Schalter und Auswahllisten sofort, Textfelder kurz nach dem Tippen
  // bzw. beim Verlassen des Feldes. Kein „Speichern“-Knopf mehr, den man vergessen kann.
  let speicherUhr = null;
  let speichertGerade = Promise.resolve();
  function autoSpeichern() {
    clearTimeout(speicherUhr);
    speicherUhr = null;
    speichertGerade = speichertGerade.then(async () => {
      try {
        einst = await api('/api/einstellungen', einsammeln());
        status('Gespeichert', 'ok');
        setTimeout(pruefen, 1200);
      } catch (e) { status('Nicht gespeichert: ' + e.message, 'fehler'); }
    });
    return speichertGerade;
  }
  const bereich = document.querySelector('main');
  bereich.addEventListener('change', (e) => { if (e.target.matches('input, select')) autoSpeichern(); });
  bereich.addEventListener('input', (e) => {
    if (!e.target.matches('input:not([type=checkbox]), select')) return;
    clearTimeout(speicherUhr);
    speicherUhr = setTimeout(autoSpeichern, 1000);
  });

  $('speichern').addEventListener('click', async () => {
    const b = $('speichern');
    b.disabled = true;
    b.textContent = 'Speichere …';
    try {
      einst = await api('/api/einstellungen', einsammeln());
      fuellen();
      status('Gespeichert ✓', 'ok');
      b.textContent = 'Gespeichert ✓';
      b.classList.add('gespeichert');
      setTimeout(pruefen, 1500);
    } catch (e) {
      status('Nicht gespeichert: ' + e.message, 'fehler');
      b.textContent = 'Speichern';
    } finally {
      b.disabled = false;
      clearTimeout(b.uhr);
      b.uhr = setTimeout(() => { b.textContent = 'Speichern'; b.classList.remove('gespeichert'); }, 2500);
    }
  });

  document.querySelectorAll('[data-test]').forEach((b) => b.addEventListener('click', async () => {
    try { await api('/api/test', { was: b.dataset.test }); status('Gesendet', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  }));

  $('probefahrt').addEventListener('click', async () => {
    try { await api('/api/start', {}); status('Probefahrt läuft – auf dem Telefon siehst du den Fortschritt', 'ok'); }
    catch (e) { status(e.message, 'fehler'); }
  });

  // ---------- Neue Version von GitHub ----------
  async function updateSuchen() {
    const b = $('updatesuchen');
    b.disabled = true; b.textContent = 'Suche …';
    $('updateliste').innerHTML = '';
    try {
      const r = await api('/api/update');
      $('standjetzt').textContent = r.stand;
      if (r.neu > 0) {
        for (const s of r.liste) { const li = document.createElement('li'); li.textContent = s; $('updateliste').appendChild(li); }
        $('updateholen').disabled = false;
        status(`${r.neu} Neuerung${r.neu > 1 ? 'en' : ''} auf GitHub – „Neue Version holen“ spielt sie ein`, 'ok');
      } else {
        $('updateholen').disabled = true;
        status('Alles aktuell – keine neue Version auf GitHub ✓', 'ok');
      }
    } catch (e) { status(e.message, 'fehler'); }
    finally { b.disabled = false; b.textContent = 'Nach neuer Version suchen'; }
  }
  async function updateHolen() {
    const b = $('updateholen');
    b.disabled = true; b.textContent = 'Hole …';
    const vorher = $('standjetzt').textContent;
    try {
      const r = await api('/api/update', {});
      if (!r.geaendert) { status('Keine Änderung – schon aktuell ✓', 'ok'); return; }
      status('Neue Version geholt – der Server startet neu …', 'ok');
      // warten, bis der neue Server antwortet, dann die Seite neu laden
      for (let i = 0; i < 40; i++) {
        await new Promise((ok) => setTimeout(ok, 1500));
        try { const z = await api('/api/zustand'); if (z.stand && z.stand !== vorher) { location.reload(); return; } } catch {}
      }
      location.reload();
    } catch (e) { status(e.message, 'fehler'); }
    finally { b.textContent = 'Neue Version holen'; }
  }
  $('updatesuchen').addEventListener('click', updateSuchen);
  $('updateholen').addEventListener('click', updateHolen);

  async function pruefen() {
    try {
      const z = await api('/api/zustand');
      status(z.verbunden ? `Central Station verbunden (${einst.cs3.host}) · ${z.stand}` : `Central Station nicht erreichbar (${einst.cs3.host}) · ${z.stand}`, z.verbunden ? 'ok' : 'fehler', true);
    } catch { status('Server nicht erreichbar', 'fehler', true); }
  }

  (async () => {
    einst = await api('/api/einstellungen');
    fuellen();
    pruefen();
    if (einst.hue && einst.hue.schluessel) hueHolen(true); // Namen der Lampen zeigen
    api('/api/homepod/geraete').then((r) => { if (r.mac) { hpListe = r.geraete.filter((g) => !/^computer$/i.test(g.art || '')); hpZeigen(); mListe = r.geraete; mZeigen(); naGeraeteZeigen(); } }).catch(() => {});
    naHolen(true);
  })();
  // volle Adresse der normalen Steuerung anzeigen
  fetch('/api/adressen').then((r) => r.json()).then((d) => {
    if (d.adressen && d.adressen[0]) $('steueradresse').textContent = d.adressen[0] + 'steuerung';
  }).catch(() => {});
})();


// ---------- QR-Codes zum Herunterladen (PNG für den Etikettendrucker, SVG zum Skalieren) ----------
(function () {
  const liste = document.getElementById('qrListe');
  const adresse = document.getElementById('qrAdresse');
  if (!liste || typeof qrcode !== 'function') return;
  let fahrten = [];

  function code(url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q; }
  function dateiname(f) {
    const roh = f.art ? `QR ${f.txt} ${f.unter}` : 'QR Christbaum-Express alle Fahrten';
    return roh.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
      .replace(/[^A-Za-z0-9 ._-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function laden(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // Scharfe Pixel: jedes Modul ganze Pixel, 4 Module weißer Rand (Ruhezone)
  function png(q, name) {
    const n = q.getModuleCount(), rand = 4, groesse = 1200;
    const zelle = Math.max(1, Math.floor(groesse / (n + 2 * rand)));
    const c = document.createElement('canvas');
    c.width = c.height = zelle * (n + 2 * rand);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + rand) * zelle, (y + rand) * zelle, zelle, zelle);
    c.toBlob((b) => laden(b, name + '.png'), 'image/png');
  }
  function svg(q, name) {
    const text = q.createSvgTag({ cellSize: 10, margin: 40, scalable: true });
    laden(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + text], { type: 'image/svg+xml' }), name + '.svg');
  }
  function zeichnen() {
    const basis = adresse.value || location.origin + '/';
    liste.innerHTML = '';
    for (const f of [{ art: '', txt: 'Alle Fahrten', unter: 'die normale Seite' }, ...fahrten]) {
      const url = basis + (f.art ? '?fahrt=' + f.art : '');
      const q = code(url);
      const feld = document.createElement('div'); feld.className = 'qrfeld';
      const bild = document.createElement('div'); bild.className = 'bild';
      bild.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
      const titel = document.createElement('b'); titel.textContent = f.txt;
      const unter = document.createElement('small'); unter.textContent = f.unter; titel.append(unter);
      const k = document.createElement('div'); k.className = 'knoepfe';
      const b1 = document.createElement('button'); b1.type = 'button'; b1.textContent = 'PNG'; b1.title = url;
      const b2 = document.createElement('button'); b2.type = 'button'; b2.textContent = 'SVG'; b2.title = url;
      b1.onclick = () => png(q, dateiname(f)); b2.onclick = () => svg(q, dateiname(f));
      k.append(b1, b2); feld.append(bild, titel, k); liste.append(feld);
    }
  }
  // Die Fahrten so, wie die Familie sie gerade sieht
  async function fahrtenHolen() {
    try {
      const html = await fetch('/', { cache: 'no-store' }).then((r) => r.text());
      const d = new DOMParser().parseFromString(html, 'text/html');
      fahrten = [...d.querySelectorAll('.karte[data-art]')].map((k) => ({
        art: k.dataset.art,
        txt: (k.querySelector('.txt')?.textContent || k.dataset.art).trim(),
        unter: (k.querySelector('.unter')?.textContent || '').trim(),
      }));
    } catch { fahrten = []; }
    zeichnen();
  }
  fetch('/api/adressen').then((r) => r.json()).then(({ adressen }) => {
    const l = adressen && adressen.length ? adressen : [location.origin + '/'];
    for (const a of l) adresse.add(new Option(a, a));
    document.getElementById('qrAdresseZeile').hidden = l.length < 2;
    adresse.onchange = zeichnen;
    fahrtenHolen();
  }).catch(fahrtenHolen);
  // Schilder ein-/ausgeschaltet → nach dem automatischen Speichern neu
  document.querySelectorAll('[data-karte]').forEach((h) => h.addEventListener('change', () => setTimeout(fahrtenHolen, 1500)));
})();
