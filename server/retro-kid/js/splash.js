/* Retro Kid · start-up splash.
   The robot powers on, opens its eyes and smiles while the wordmark appears and a progress bar fills,
   then the splash dissolves and the lobby glides in. Plays once per browser tab; click or any key skips it. */
(() => {
  'use strict';
  const el = document.getElementById('splash'); if (!el) return;
  const html = document.documentElement;
  if (html.classList.contains('no-splash')) { el.remove(); return; }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TOTAL = reduced ? 600 : 3200;
  const bar = el.querySelector('.splash__bar i'), status = document.getElementById('splash-status');
  let done = false;

  const finish = () => {
    if (done) return; done = true;
    try { sessionStorage.setItem('rk-splash', '1'); } catch { /* storage blocked */ }
    el.classList.add('is-out');
    html.classList.remove('splash-on'); html.classList.add('lobby-in');
    setTimeout(() => el.remove(), 900);
  };

  // (timers rather than requestAnimationFrame so it still advances in a background tab)
  setTimeout(() => { el.classList.add('is-on'); bar.style.transitionDuration = `${TOTAL}ms`; bar.style.width = '100%'; }, 30);
  [[0.30, 'Waking the robot'], [0.58, 'Calibrating sensors'], [0.85, 'Ready']].forEach(([at, text]) => setTimeout(() => { status.textContent = text; }, at * TOTAL));
  setTimeout(finish, TOTAL + 250);
  el.addEventListener('click', finish);
  addEventListener('keydown', finish, { once: true });
})();
