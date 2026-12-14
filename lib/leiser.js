'use strict';
// MP3 leiser machen, ohne sie neu zu kodieren – so wie mp3gain.
// In jedem MP3-Rahmen steht pro Abschnitt eine „global_gain“-Zahl; eins weniger heißt
// 1,5 dB leiser. Das iPhone lässt sich die Lautstärke einer Musik nicht vorschreiben –
// also bekommt es die Musik gleich in der richtigen Lautstärke geliefert.

const BITRATEN = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],      // MPEG-1 Layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],          // MPEG-2/2.5 Layer III
};
const RATEN = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// schritte: um wie viele 1,5-dB-Stufen leiser (z. B. 6 = 9 dB ≈ 0,35)
function leiser(eingang, schritte) {
  const b = Buffer.from(eingang);
  let i = 0;
  // ID3v2-Kopf überspringen
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'ID3') {
    const groesse = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    i = 10 + groesse + ((b[5] & 0x10) ? 10 : 0);
  }
  let rahmen = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const version = (b[i + 1] >> 3) & 3;           // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
    const schicht = (b[i + 1] >> 1) & 3;           // 1 = Layer III
    const ohneCrc = b[i + 1] & 1;
    const bi = (b[i + 2] >> 4) & 15, ri = (b[i + 2] >> 2) & 3, fuell = (b[i + 2] >> 1) & 1;
    const modus = (b[i + 3] >> 6) & 3;             // 3 = mono
    if (version === 1 || schicht !== 1 || bi === 0 || bi === 15 || ri === 3) { i++; continue; }
    const mpeg1 = version === 3;
    const rate = RATEN[version][ri];
    const bitrate = BITRATEN[mpeg1 ? 1 : 2][bi] * 1000;
    const laenge = Math.floor(((mpeg1 ? 144 : 72) * bitrate) / rate) + fuell;
    if (laenge < 8 || i + laenge > b.length) break;

    const kanaele = modus === 3 ? 1 : 2;
    let bit = (i + 4 + (ohneCrc ? 0 : 2)) * 8;     // Beginn der Seiteninformation
    bit += mpeg1 ? 9 : 8;                           // main_data_begin
    bit += mpeg1 ? (kanaele === 1 ? 5 : 3) : (kanaele === 1 ? 1 : 2); // private_bits
    if (mpeg1) bit += 4 * kanaele;                  // scfsi
    const abschnitte = mpeg1 ? 2 : 1;
    for (let g = 0; g < abschnitte; g++) {
      for (let k = 0; k < kanaele; k++) {
        const pos = bit + 12 + 9;                   // part2_3_length, big_values
        let wert = 0;
        for (let n = 0; n < 8; n++) wert = (wert << 1) | ((b[(pos + n) >> 3] >> (7 - ((pos + n) & 7))) & 1);
        wert = Math.max(0, Math.min(255, wert - schritte));
        for (let n = 0; n < 8; n++) {
          const p = pos + n, maske = 1 << (7 - (p & 7));
          if ((wert >> (7 - n)) & 1) b[p >> 3] |= maske; else b[p >> 3] &= ~maske;
        }
        bit += mpeg1 ? 59 : 63;                     // Länge eines Abschnitts in der Seiteninformation
      }
    }
    rahmen++;
    i += laenge;
  }
  return rahmen ? b : Buffer.from(eingang);
}

module.exports = { leiser };
