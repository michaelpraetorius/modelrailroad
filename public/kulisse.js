'use strict';
// Kulisse: das Winterbild hinter den Knöpfen, während der Fahrt das Video.
// Gesucht wird in public/bild/: hintergrund.jpg/.png/.webp und fahrt.mp4.
// Fehlt eine Datei, bleibt es beim bisherigen Aussehen.
const Kulisse = (() => {
  const box = document.querySelector('.kulisse');
  const bild = document.getElementById('kulissenbild');
  const video = document.getElementById('kulissenvideo');
  let hatVideo = false;
  let laeuft = false;

  const gibtEs = (url) => fetch(url, { method: 'HEAD', cache: 'no-store' })
    .then((r) => r.ok).catch(() => false);

  (async () => {
    for (const name of ['hintergrund.jpg', 'hintergrund.png', 'hintergrund.webp']) {
      if (await gibtEs('bild/' + name)) {
        bild.onload = () => box.classList.add('mit-bild');
        bild.src = 'bild/' + name;
        break;
      }
    }
    if (await gibtEs('bild/fahrt.mp4')) {
      hatVideo = true;
      video.src = 'bild/fahrt.mp4';
      box.classList.add('mit-video');
      if (!bild.src) { video.poster = ''; box.classList.add('mit-bild'); }
      if (laeuft) abspielen();
    }
  })();

  function abspielen() {
    if (!hatVideo) return;
    video.muted = true;
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  function fahrt(an) {
    if (an === laeuft) return;
    laeuft = an;
    document.body.classList.toggle('faehrt', an);
    if (an) abspielen();
    else if (hatVideo) setTimeout(() => { if (!laeuft) video.pause(); }, 1300);
  }

  return { fahrt };
})();
