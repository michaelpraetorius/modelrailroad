'use strict';
// Erzeugt die mitgelieferte Musik public/klang/jingle-bells.wav:
// „Jingle Bells“ (James Lord Pierpont, 1857 – gemeinfrei) als Glockenspiel mit
// Schlittenglöckchen. Läuft im Browser (Web Audio), aufgerufen von tools/musik-erzeugen.js.
// Nur nötig, wenn man den Klang ändern will – die fertige Datei liegt bei.
window.JingleBells = (() => {
  const SCHLAG = 0.3; // Sekunden je Viertel
  // [MIDI-Note, Viertel]; 0 = Pause
  const G4 = 67, A4 = 69, B4 = 71, C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81;
  const STROPHE = [
    [G4, 1], [E5, 1], [D5, 1], [C5, 1], [G4, 3], [G4, .5], [G4, .5],
    [G4, 1], [E5, 1], [D5, 1], [C5, 1], [A4, 4],
    [A4, 1], [F5, 1], [E5, 1], [D5, 1], [B4, 4],
    [G5, 1], [G5, 1], [F5, 1], [D5, 1], [E5, 4],
    [G4, 1], [E5, 1], [D5, 1], [C5, 1], [G4, 4],
    [G4, 1], [E5, 1], [D5, 1], [C5, 1], [A4, 3], [A4, 1],
    [A4, 1], [F5, 1], [E5, 1], [D5, 1], [G5, 1], [G5, 1], [G5, 1], [G5, 1],
    [A5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 2], [0, 2],
  ];
  const REFRAIN_A = [
    [E5, 1], [E5, 1], [E5, 2], [E5, 1], [E5, 1], [E5, 2],
    [E5, 1], [G5, 1], [C5, 1.5], [D5, .5], [E5, 4],
    [F5, 1], [F5, 1], [F5, 1.5], [F5, .5], [F5, 1], [E5, 1], [E5, 1], [E5, .5], [E5, .5],
  ];
  const REFRAIN = [
    ...REFRAIN_A, [E5, 1], [D5, 1], [D5, 1], [E5, 1], [D5, 2], [G5, 2],
    ...REFRAIN_A, [G5, 1], [G5, 1], [F5, 1], [D5, 1], [C5, 4],
  ];
  const MELODIE = [...STROPHE, ...REFRAIN, ...REFRAIN];
  // Grundtöne je Takt (für die Begleitung)
  const C3 = 48, D3 = 50, F3 = 53, G3 = 55;
  const BASS = [
    C3, C3, C3, F3, F3, G3, G3, C3, C3, C3, C3, F3, F3, G3, G3, C3, // Strophe
    C3, C3, C3, C3, F3, C3, D3, G3, C3, C3, C3, C3, F3, C3, G3, C3, // Refrain
    C3, C3, C3, C3, F3, C3, D3, G3, C3, C3, C3, C3, F3, C3, G3, C3,
  ];

  // 0,1 Sekunden Stille als WAV
  const STILLE = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQQAAAAAAAAA';

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function glocke(ctx, ziel, t, f, laut) {
    // Glockenspiel: Grundton und zwei unharmonische Obertöne, die schneller verklingen
    [[1, 1, 1.6], [2.756, 0.32, 0.6], [5.404, 0.12, 0.25]].forEach(([faktor, pegel, nachhall]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * faktor;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(laut * pegel, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + nachhall);
      o.connect(g).connect(ziel);
      o.start(t);
      o.stop(t + nachhall + 0.05);
    });
  }

  function bass(ctx, ziel, t, f, dauer) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(ziel);
    o.start(t);
    o.stop(t + dauer + 0.05);
  }

  function schellen(ctx, ziel, rauschen, t, laut) {
    // ein Schellenkranz: drei kurze, hohe Rauschstöße kurz hintereinander
    for (let i = 0; i < 3; i++) {
      const q = ctx.createBufferSource();
      q.buffer = rauschen;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 7500 + i * 900;
      filter.Q.value = 1.2;
      const g = ctx.createGain();
      const s = t + i * 0.012;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(laut, s + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.16);
      q.connect(filter).connect(g).connect(ziel);
      q.start(s, Math.random() * 0.5);
      q.stop(s + 0.2);
    }
  }

  async function erzeugen() {
    const rate = 22050;
    const beats = MELODIE.reduce((s, [, d]) => s + d, 0);
    const laenge = beats * SCHLAG + 1.5;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Offline(1, Math.ceil(laenge * rate), rate);
    const summe = ctx.createGain();
    summe.gain.value = 0.55;
    const komp = ctx.createDynamicsCompressor();
    summe.connect(komp).connect(ctx.destination);

    const rauschen = ctx.createBuffer(1, rate, rate);
    const r = rauschen.getChannelData(0);
    for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;

    let t = 0.05;
    for (const [note, d] of MELODIE) {
      if (note) glocke(ctx, summe, t, hz(note + 12), 0.5);
      t += d * SCHLAG;
    }
    for (let takt = 0; takt < BASS.length; takt++) {
      const s = 0.05 + takt * 4 * SCHLAG;
      const g = BASS[takt];
      bass(ctx, summe, s, hz(g), SCHLAG * 1.8);
      bass(ctx, summe, s + 2 * SCHLAG, hz(g + 7), SCHLAG * 1.8);
      for (let v = 0; v < 8; v++) {
        const betont = v === 2 || v === 6; // Schlag 2 und 4
        schellen(ctx, summe, rauschen, s + v * SCHLAG / 2, betont ? 0.5 : 0.16);
      }
    }
    const puffer = await new Promise((ok, nein) => {
      const p = ctx.startRendering();
      if (p && p.then) p.then(ok, nein); else ctx.oncomplete = (e) => ok(e.renderedBuffer);
    });
    return wav(puffer);
  }

  function wav(puffer) {
    const daten = puffer.getChannelData(0);
    const rate = puffer.sampleRate;
    const b = new DataView(new ArrayBuffer(44 + daten.length * 2));
    const text = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); b.setUint32(4, 36 + daten.length * 2, true); text(8, 'WAVE');
    text(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
    text(36, 'data'); b.setUint32(40, daten.length * 2, true);
    for (let i = 0; i < daten.length; i++) {
      const v = Math.max(-1, Math.min(1, daten[i]));
      b.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return new Uint8Array(b.buffer);
  }

  return { erzeugen };
})();
