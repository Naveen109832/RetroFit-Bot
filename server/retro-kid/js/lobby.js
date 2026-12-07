/* Retro Kid · Lobby
   An interactive entry screen: the robot greets you, you check in, choose Demo or a live ESP32,
   set preferences, then enter the dashboard (index.html) with your choices passed along. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };

  /* ───────── State (preferences share keys with the dashboard) ───────── */
  const state = {
    name: store.get('rk-name', ''),
    mode: 'demo',
    unit: store.get('forge-unit', 'F') === 'C' ? 'C' : 'F',
    alarm: store.get('forge-alarm', 'on') !== 'off',
    fault: false,
    mood: 'happy',
  };

  /* ───────── Robot ───────── */
  const LINES = {
    happy: "Hi! I'm Retro Kid. I keep an eye on Machine 1 so you don't have to.",
    watch: 'Heads up. One of the readings is getting high.',
    worried: 'Machine 1 is showing elevated heat and frequency.',
    alert: 'Warning! A critical limit has been passed. Please stop the machine.',
  };
  const robot = $('#robot'), bubble = $('#bubble');
  const Robot = {
    say(text, speak = true) {
      bubble.textContent = text;
      if (!speak) return;
      robot.dataset.speaking = true;
      const end = () => { robot.dataset.speaking = false; };
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text); u.rate = 0.97; u.onend = u.onerror = end; speechSynthesis.speak(u);
      } else setTimeout(end, Math.min(5000, 600 + text.length * 50));
    },
    setMood(m, speak = false) {
      state.mood = m; robot.dataset.mood = m;
      $$('.moods .btn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mood === m));
      this.say(LINES[m], speak);
    },
  };

  $('#face-btn').addEventListener('click', () => {
    const who = state.name ? `, ${state.name}` : '';
    Robot.say(state.mood === 'happy' ? `Hello${who}! ${LINES.happy}` : LINES[state.mood]);
  });
  $$('.moods .btn').forEach((b) => b.addEventListener('click', () => Robot.setMood(b.dataset.mood, true)));

  // Eyes follow the pointer
  const look = $('#look'), face = $('#face');
  addEventListener('pointermove', (e) => {
    const r = face.getBoundingClientRect();
    const dx = clamp((e.clientX - (r.left + r.width / 2)) / (innerWidth / 2), -1, 1);
    const dy = clamp((e.clientY - (r.top + r.height / 2)) / (innerHeight / 2), -1, 1);
    look.style.transform = `translate(${(dx * 5).toFixed(2)}px, ${(dy * 3.5).toFixed(2)}px)`;
  });

  /* ───────── Check-in form ───────── */
  const nameInput = $('#name'); nameInput.value = state.name;
  const greet = () => {
    const v = nameInput.value.trim().slice(0, 24); state.name = v; store.set('rk-name', v);
    if (v) Robot.say(`Nice to meet you, ${v}! Pick a data source and we can get started.`);
  };
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); greet(); } });
  nameInput.addEventListener('change', () => { state.name = nameInput.value.trim().slice(0, 24); store.set('rk-name', state.name); });

  // Data source
  const live = $('#live'), wsInput = $('#ws'), wsStatus = $('#ws-status'), faultRow = $('#fault-row');
  wsInput.value = store.get('rk-ws', '');
  $$('[data-mode]', $('#checkin')).forEach((b) => b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    $$('[data-mode]', $('#checkin')).forEach((x) => x.setAttribute('aria-pressed', x === b));
    live.hidden = state.mode !== 'live'; faultRow.hidden = state.mode === 'live';
    $('#pv-note').textContent = state.mode === 'live' ? 'Live values appear on the dashboard once your ESP32 is connected.' : 'Preview of the simulated feed.';
    if (state.mode === 'live') { Robot.say('Live mode needs your ESP32 address. You can test the connection first.'); wsInput.focus(); }
  }));
  $('#fault').addEventListener('change', (e) => { state.fault = e.target.checked; Robot.setMood(state.fault ? 'worried' : 'happy', state.fault); updatePreview(); });

  const setStatus = (tone, text) => { wsStatus.dataset.tone = tone; wsStatus.textContent = text; };
  const normalizeWs = (raw) => {
    const v = raw.trim(); if (!v) return null;
    if (/^wss?:\/\//i.test(v)) return v;
    if (/^[\w.-]+(:\d+)?(\/.*)?$/.test(v)) return `ws://${/:\d+/.test(v) ? v : v + ':81'}`;
    return null;
  };
  const viaServer = () => !wsInput.value.trim() && /^https?:$/.test(location.protocol);
  $('#ws-test').addEventListener('click', async () => {
    if (viaServer()) {
      setStatus('wait', 'Checking the RetroFit laptop server …');
      try {
        const j = await (await fetch('/api/latest', { cache: 'no-store' })).json();
        if (j.online) { setStatus('ok', 'Connected ✓ RetroFit Bot is sending live data.'); Robot.say('I can hear RetroFit Bot. Ready when you are!'); }
        else setStatus('error', 'The laptop server is running, but the bot is not sending yet. Check the ESP32 power and WiFi.');
      } catch { setStatus('error', 'Laptop server not found. Start RetroFitBot_server.py and open this page from it.'); }
      return;
    }
    const url = normalizeWs(wsInput.value);
    if (!url) { setStatus('error', 'Enter the ESP32 address, for example 192.168.1.50'); wsInput.focus(); return; }
    setStatus('wait', `Connecting to ${url} …`);
    let done = false, ws;
    try { ws = new WebSocket(url); } catch { setStatus('error', 'That address is not valid.'); return; }
    const timer = setTimeout(() => {
      if (done) return; done = true; ws.close();
      setStatus('error', 'No response after 4 seconds. Check the address and that the ESP32 is on the same network.');
    }, 4000);
    ws.onopen = () => { if (done) return; done = true; clearTimeout(timer); ws.close(); setStatus('ok', 'Connected ✓ The ESP32 is reachable.'); Robot.say('I can hear your ESP32. Ready when you are!'); };
    ws.onerror = () => { if (done) return; done = true; clearTimeout(timer); setStatus('error', 'Could not connect. Check the address and network.'); };
  });

  // Preferences
  $$('[data-unit]').forEach((b) => b.addEventListener('click', () => {
    state.unit = b.dataset.unit; store.set('forge-unit', state.unit);
    $$('[data-unit]').forEach((x) => x.setAttribute('aria-pressed', x === b)); updatePreview();
  }));
  $$('[data-unit]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.unit === state.unit));
  const alarmBtn = $('#alarm');
  alarmBtn.setAttribute('aria-checked', state.alarm);
  alarmBtn.addEventListener('click', () => {
    state.alarm = !state.alarm; alarmBtn.setAttribute('aria-checked', state.alarm); store.set('forge-alarm', state.alarm ? 'on' : 'off');
    Robot.say(state.alarm ? 'Alarm sound on. I will be loud if something goes wrong.' : 'Alarm sound off. I will stay quiet, but the banner will still flash.', false);
  });

  /* ───────── Enter the dashboard ───────── */
  $('#checkin').addEventListener('submit', (e) => {
    e.preventDefault();
    state.name = nameInput.value.trim().slice(0, 24); store.set('rk-name', state.name);
    const params = new URLSearchParams();
    if (state.name) params.set('name', state.name);
    if (state.mode === 'live' && viaServer()) {
      params.set('poll', '1');
    } else if (state.mode === 'live') {
      const url = normalizeWs(wsInput.value);
      if (!url) { setStatus('error', 'Enter a valid ESP32 address, or switch to Demo simulation.'); wsInput.focus(); return; }
      store.set('rk-ws', wsInput.value.trim()); params.set('ws', url);
    } else if (state.fault) params.set('demo', 'fault');
    Robot.say(state.name ? `Let's go, ${state.name}!` : "Let's go!", true);
    launch('index.html' + (params.toString() ? `?${params}` : ''));
  });

  /* Launch sequence: iris wipe → robot wakes → checklist + progress → dashboard (which plays its own intro) */
  function launch(href) {
    try { sessionStorage.setItem('rk-intro', '1'); } catch { /* storage blocked */ }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = reduced ? 300 : 2300, el = $('#launch'), steps = $$('.launch__steps li'), bar = $('.launch__bar i');
    let gone = false;
    const go = () => { if (!gone) { gone = true; location.href = href; } };
    el.hidden = false;
    void el.offsetWidth;                                  // force a reflow so the transition starts from its closed state
    setTimeout(() => {                                    // (timer, not rAF: still fires if the tab is in the background)
      el.classList.add('is-on');
      bar.style.transitionDuration = `${total}ms`; bar.style.width = '100%';
    }, 30);
    steps.forEach((li, i) => setTimeout(() => li.classList.add('done'), ((i + 1) / steps.length) * total - 200));
    $('#launch-skip').onclick = go; $('#launch-skip').focus();
    addEventListener('keydown', (e) => { if (e.key === 'Escape') go(); }, { once: true });
    setTimeout(go, total);
  }

  // Coming back with the browser's Back button restores this page from the back/forward cache
  // exactly as it was left: faded out. Undo that, and stop any speech that was still playing.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;                                                    // only when restored from the cache
    $('.wrap').classList.remove('is-leaving'); robot.dataset.speaking = false;
    const l = $('#launch'); l.hidden = true; l.classList.remove('is-on');       // reset the launch overlay
    $$('.launch__steps li').forEach((li) => li.classList.remove('done'));
    const bar = $('.launch__bar i'); bar.style.transitionDuration = '0ms'; bar.style.width = '0';
  });
  addEventListener('pagehide', () => { try { speechSynthesis.cancel(); } catch { /* unsupported */ } });

  /* ───────── Live preview (simulated numbers) ───────── */
  const pv = { t: 0, hist: [] };
  const tempC = () => (state.fault ? 53 : 38) + Math.sin(pv.t / 6) * 0.8 + (Math.random() - 0.5) * 0.5;
  const vibX = () => (state.fault ? 2.5 : 1.0) + Math.sin(pv.t / 3) * 0.05 + (Math.random() - 0.5) * 0.06;
  function updatePreview() {
    pv.t++; const c = tempC(), v = vibX();
    const shown = state.unit === 'F' ? c * 9 / 5 + 32 : c;
    $('#pv-temp').textContent = shown.toFixed(1); $('#pv-unit').textContent = '°' + state.unit; $('#pv-vib').textContent = v.toFixed(1);
    const level = c >= 50 && v >= 2 ? 'warning' : c >= 50 || v >= 2 ? 'watch' : 'normal';
    $('#preview').dataset.state = level;
    $('#pv-chip span').textContent = level === 'normal' ? 'Normal' : level[0].toUpperCase() + level.slice(1);
    pv.hist.push(c); if (pv.hist.length > 40) pv.hist.shift();
    $('#pv-line').setAttribute('d', pv.hist.map((x, i) => `${i ? 'L' : 'M'}${(i / 39 * 240).toFixed(1)} ${(36 - clamp((x - 34) / 24, 0, 1) * 32).toFixed(1)}`).join(''));
  }
  for (let i = 0; i < 40; i++) updatePreview();
  setInterval(() => { if (state.mode === 'demo') updatePreview(); }, 1500);

  /* ───────── Clock ───────── */
  const tick = () => { $('#clock').textContent = new Date().toLocaleTimeString('en-GB', { hour12: false }); };
  tick(); setInterval(tick, 1000);

  /* ───────── Background: drifting waves + particles ───────── */
  (() => {
    const c = $('#bg'), ctx = c.getContext('2d'); let w, h, parts = [], phase = 0, last = performance.now();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight; c.width = w * d; c.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      parts = Array.from({ length: Math.round(w * h / 22000) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: .6 + Math.random() * 1.6, v: 4 + Math.random() * 10, a: Math.random() * 6.28 }));
    };
    addEventListener('resize', fit); fit();
    const moodColor = { happy: [46, 212, 199], watch: [255, 207, 110], worried: [239, 169, 91], alert: [255, 122, 107] };
    let tint = [46, 212, 199];
    (function frame(t) {
      const dt = Math.min(.05, (t - last) / 1000); last = t; if (!reduced) phase += dt;
      const target = moodColor[state.mood]; tint = tint.map((v, i) => v + (target[i] - v) * .05);
      const [r, g, b] = tint.map(Math.round), rgba = (a) => `rgba(${r},${g},${b},${a})`;
      ctx.clearRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = h * (.62 + k * .09) + Math.sin(x / (150 + k * 70) + phase * (.5 + k * .25)) * (20 + k * 10) + Math.sin(x / 47 + phase * 1.7 + k) * 5;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(.26 - k * .06); ctx.lineWidth = 2; ctx.stroke();
      }
      for (const p of parts) {
        if (!reduced) { p.y -= p.v * dt; p.x += Math.sin(phase * .6 + p.a) * 6 * dt; if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; } }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = rgba(.5); ctx.fill();
      }
      requestAnimationFrame(frame);
    })(last);
  })();
})();
