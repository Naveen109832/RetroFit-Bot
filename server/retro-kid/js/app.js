/* ==========================================================================
   Retro Kid · Industrial Companion Dashboard — application script
   Sections: config · utils · data sources · analysis · store · UI modules · boot
   No build step, no dependencies. Works from file:// or any static server.

   Live hardware: open the page with  ?ws=ws://<esp32-ip>:81
   The socket should send JSON every ~2 s:  {"temp":47.2,"vib":0.62,"dist":70}
     temp  — surface temperature, °C
     vib   — raw frequency RMS (any unit; normalised against the baseline)
     dist  — HC-SR04 distance in cm (null/omitted = nothing detected)
   ========================================================================== */
(() => {
  'use strict';

  /* ───────────── 1. Config ───────────── */
  const CONFIG = {
    sampleMs: 2000,
    historyMax: 900,          // 30 min @ 2 s
    baselineCount: 15,        // first N readings define "normal" frequency
    presenceCm: 150,          // closer than this = engineer present
    thresholds: {
      // All limits are stored in °C; the display unit (°C/°F) is a separate user setting.
      temp: { watch: 35, critical: 42, min: 20, max: 60 },
      vib:  { watch: 2,  critical: 4,  min: 0,  max: 5 },
    },
    maxEvents: 40,
  };

  /* ───────────── 2. Utilities ───────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fmtTime = (d) => d.toLocaleTimeString('en-GB', { hour12: false });
  const fmtHM = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const rand = (s = 1) => (Math.random() - 0.5) * 2 * s;
  const SEV = { normal: 0, watch: 1, warning: 2, critical: 3 };

  /* Temperature display unit. Data and limits stay in °C; only the text changes. */
  const unit = { sym: 'F' };
  try { if (localStorage.getItem('forge-unit') === 'C') unit.sym = 'C'; } catch { /* storage blocked */ }
  const toDisp = (c) => (unit.sym === 'F' ? c * 9 / 5 + 32 : c);
  const fmtT = (c, digits = 1) => `${toDisp(c).toFixed(digits)}°${unit.sym}`;

  /* ───────────── 3. Data sources ───────────── */
  /** Simulated plant: slow noise around a healthy operating point, plus an injectable fault. */
  class SimulatedSource {
    constructor() {
      this.fault = 0; this.target = 0; this.t = 0; this.presence = false; this.onReading = null;
      this.manual = { on: false, temp: 38, vib: 1 };   // manual override: temp in °C, vib as × baseline
      this.drift = false; this.driftN = 0;               // steady climb, for demonstrating the time-to-failure forecast
    }
    pushNow() { this.onReading?.(this.reading()); }
    reading() {
      if (this.manual.on) {
        this.t += 1;
        return { temp: this.manual.temp + rand(0.08), vib: 0.62 * this.manual.vib * (1 + rand(0.01)), dist: this.presence ? 60 + rand(8) : null, ts: Date.now() };
      }
      this.fault = lerp(this.fault, this.target, 0.07);          // ease toward fault target
      this.driftN = this.drift ? this.driftN + 1 : this.driftN * 0.6;
      if (this.driftN < 0.05) this.driftN = 0;
      this.t += 1;
      // normal ≈ 38 °C (100 °F); a full fault adds 15 °C → ≈ 53 °C (127 °F)
      const temp = 38 + Math.sin(this.t / 24) * 0.8 + rand(0.35) + this.fault * 15 + this.driftN * 0.2;
      const vib = 0.62 + Math.sin(this.t / 9) * 0.04 + rand(0.03) + this.fault * 0.95 + this.driftN * 0.012;
      return { temp, vib, dist: this.presence ? 60 + rand(8) : null, ts: Date.now() };
    }
    start() { this.timer = setInterval(() => this.onReading?.(this.reading()), CONFIG.sampleMs); }
    stop() { clearInterval(this.timer); }
    setFault(on) { this.target = on ? 1 : 0; }
    setDrift(on) { this.drift = on; }
    setPresence(on) { this.presence = on; }
  }

  /** Real device over WebSocket (ESP32). Reconnects with back-off. */
  class SocketSource {
    constructor(url, onStatus) { this.url = url; this.onStatus = onStatus; this.onReading = null; this.retry = 0; }
    start() { this.connect(); }
    connect() {
      this.onStatus('connecting');
      try { this.ws = new WebSocket(this.url); } catch { return this.schedule(); }
      this.ws.onopen = () => { this.retry = 0; this.onStatus('online'); };
      this.ws.onmessage = (e) => {
        try {
          const d = JSON.parse(e.data);
          if (Number.isFinite(d.temp) && Number.isFinite(d.vib)) {
            this.onReading?.({ temp: d.temp, vib: d.vib, dist: Number.isFinite(d.dist) ? d.dist : null, ts: Date.now() });
          }
        } catch { /* ignore malformed frame */ }
      };
      this.ws.onclose = () => { this.onStatus('offline'); this.schedule(); };
      this.ws.onerror = () => this.ws.close();
    }
    schedule() { setTimeout(() => this.connect(), Math.min(15000, 1000 * 2 ** this.retry++)); }
    stop() { this.ws?.close(); }
  }

  /** RetroFit laptop server (open the page with ?poll=1). Reads the bot's latest values from /api/latest.
      "vib" carries the bot's acoustic index: the larger of (frequency shift from normal) and (loudness vs normal).
      The live dominant frequency in Hz is shown on the Frequency card. */
  class PollSource {
    constructor(url, onStatus) { this.url = url; this.onStatus = onStatus; this.onReading = null; this.lastTemp = null; this.state = ''; }
    setState(s) { if (s !== this.state) { this.state = s; this.onStatus(s); } }
    start() { this.setState('connecting'); this.poll(); this.timer = setInterval(() => this.poll(), 1000); }
    async poll() {
      try {
        const res = await fetch(this.url, { cache: 'no-store' });
        const j = await res.json(); const d = j.latest || {};
        this.setState(j.online ? 'online' : 'offline');
        if (!j.online) return;
        const sig = Number.isFinite(d.index) ? d.index : d.sound;
        if (!Number.isFinite(sig)) return;
        const hz = document.getElementById('freq-hz');
        if (hz) hz.textContent = d.tonal && Number.isFinite(d.freq) && d.freq > 0
          ? `${Math.round(d.freq)} Hz now` + (d.normalFreq > 0 ? ` · normal ${Math.round(d.normalFreq)} Hz` : '')
          : (d.normalFreq > 0 ? `no steady tone · normal ${Math.round(d.normalFreq)} Hz` : 'no steady tone');
        // Use the BOT's own decision so this dashboard and the phone face always agree:
        // the bot already sends "× its own learned normal", and the same limits as the bot.
        store.baseline = 1;
        CONFIG.thresholds.vib.watch = 2; CONFIG.thresholds.vib.critical = 3;
        if (Number.isFinite(d.normalTemp)) {
          CONFIG.thresholds.temp.watch = Math.round((d.normalTemp + 4) * 10) / 10;
          CONFIG.thresholds.temp.critical = Math.round((d.normalTemp + 8) * 10) / 10;
        }
        if (Number.isFinite(d.temp)) this.lastTemp = d.temp;
        const temp = this.lastTemp ?? 30;   // no temperature reading yet -> neutral room value
        this.onReading?.({ temp, vib: Math.max(sig, 0.05), dist: d.near && Number.isFinite(d.cm) ? d.cm : null, ts: Date.now() });
      } catch { this.setState('offline'); }
    }
    stop() { clearInterval(this.timer); }
  }

  /* ───────────── 4. Analysis (pure functions) ───────────── */
  const levelOf = (v, { watch, critical }) => (v >= critical ? 'critical' : v >= watch ? 'watch' : 'normal');

  function analyse({ temp, vibRatio }) {
    const tl = levelOf(temp, CONFIG.thresholds.temp);
    const vl = levelOf(vibRatio, CONFIG.thresholds.vib);
    let overall;
    if (tl === 'critical' || vl === 'critical') overall = 'critical';
    else if (tl === 'watch' && vl === 'watch') overall = 'warning';
    else if (tl === 'watch' || vl === 'watch') overall = 'watch';
    else overall = 'normal';
    return { tl, vl, overall };
  }

  const BRIEFS = {
    normal: {
      headline: 'Operating normally',
      body: (r) => `Temperature is ${fmtT(r.temp)} and frequency is ${r.vibRatio.toFixed(1)}× baseline — both within the expected range for Asset M1.`,
      step: 'No action needed. Continue routine rounds.',
      mood: 'happy', moodLabel: 'Calm', speech: 'Machine 1 is running normally.',
    },
    watch: {
      headline: 'One signal is trending high',
      body: (r, a) => `${a.tl !== 'normal' ? `Temperature is ${fmtT(r.temp)}, above the ${fmtT(CONFIG.thresholds.temp.watch, 0)} watch level.` : `Frequency is ${r.vibRatio.toFixed(1)}× baseline, above the ${CONFIG.thresholds.vib.watch}× watch level.`} The other signal is still normal. Keep an eye on the trend.`,
      step: 'Monitor closely; check again in a few minutes.',
      mood: 'watch', moodLabel: 'Alert', speech: 'Machine 1 needs attention. One reading is above its watch level.',
    },
    warning: {
      headline: 'Elevated heat and frequency',
      body: (r) => `Temperature is ${fmtT(r.temp)}, above the ${fmtT(CONFIG.thresholds.temp.watch, 0)} watch level. Frequency is ${r.vibRatio.toFixed(1)}× the machine's baseline. These signals may indicate extra load or a loose mount. Check airflow and inspect the mounting points.`,
      step: 'Inspect motor mount and verify cooling airflow.',
      mood: 'worried', moodLabel: 'Worried', speech: 'Machine 1 is showing elevated heat and frequency. I recommend checking the motor mount.',
    },
    critical: {
      headline: 'Critical — stop and inspect',
      body: (r) => `Temperature is ${fmtT(r.temp)} and frequency is ${r.vibRatio.toFixed(1)}× baseline. At least one reading has passed its critical limit; continued running risks damage.`,
      step: 'Shut the machine down safely and inspect before restart.',
      mood: 'alert', moodLabel: 'Alarmed', speech: 'Warning. Machine 1 has passed a critical limit. Please stop the machine and inspect it now.',
    },
  };

  /* ───────────── 5. Store ───────────── */
  const store = {
    readings: [],            // {ts,temp,vibRatio}
    baseline: null,          // raw vib baseline
    rawVibSeen: [],
    events: [],
    incident: null,          // currently open incident
    incidents: [],           // closed incidents, newest first
    last: null,
    analysis: { tl: 'normal', vl: 'normal', overall: 'normal' },
    present: false,
    expanded: false,
    audioArmed: false,
    pred: { state: 'wait', rows: [] },   // latest time-to-failure forecast
    live: false,                         // false while back-filling history, so the robot stays quiet
  };

  /* ───────────── 6. UI modules ───────────── */

  /* 6a. Header: clock + connection */
  const Header = {
    init() {
      const tick = () => {
        const d = new Date();
        $('#clock-time').textContent = fmtTime(d);
        $('#clock-time').dateTime = d.toISOString();
        $('#clock-date').textContent = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: '2-digit', year: 'numeric' }).replace(',', ' ·').toUpperCase();
      };
      tick(); setInterval(tick, 1000);
    },
    setConnection(state, simulated) {
      const el = $('#conn'); const label = $('#conn-label');
      el.className = 'pill ' + ({ online: 'pill--ok', connecting: 'pill--warn', offline: 'pill--off' }[state] || 'pill--ok');
      label.textContent = simulated ? 'Simulated feed' : { online: 'ESP32 connected', connecting: 'Connecting…', offline: 'ESP32 offline' }[state];
      $('#foot-status').textContent = simulated
        ? 'Data refresh 2 sec · simulated data'
        : `Data refresh 2 sec · device ${state}`;
    },
  };

  /* 6b. Metric cards */
  const Metrics = {
    init() { this.temp = $('#card-temp'); this.vib = $('#card-vib'); },
    spark(id, values, min, max) {
      const svg = $(id); if (values.length < 2) return;
      const pts = values.map((v, i) => [i / (values.length - 1) * 120, 36 - clamp((v - min) / (max - min), 0, 1) * 32]);
      const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
      $('.spark__line', svg).setAttribute('d', d);
      $('.spark__fill', svg).setAttribute('d', `${d}L120 40L0 40Z`);
    },
    render(r, a) {
      const T = CONFIG.thresholds;
      const pct = (c) => clamp((c - T.temp.min) / (T.temp.max - T.temp.min), 0, 1) * 100 + '%';
      $('#temp-value').textContent = toDisp(r.temp).toFixed(1);
      $('#temp-unit').textContent = '°' + unit.sym;
      $('#vib-value').textContent = r.vibRatio.toFixed(1);
      $('#temp-meter').style.width = pct(r.temp);
      const gauge = $('#temp-meter').parentElement;            // watch / critical tick marks on the gauge
      gauge.style.setProperty('--watch', pct(T.temp.watch)); gauge.style.setProperty('--crit', pct(T.temp.critical));
      $('#temp-limit').textContent = `Watch ${fmtT(T.temp.watch, 0)} · Critical ${fmtT(T.temp.critical, 0)}`;
      // 5-minute min / average / max and 1-minute change
      const win = store.readings.slice(-150).map((x) => x.temp);
      const avg = win.reduce((s, v) => s + v, 0) / win.length;
      $('#temp-stats').textContent = `Min ${fmtT(Math.min(...win))} · Avg ${fmtT(avg)} · Max ${fmtT(Math.max(...win))}`;
      const ago = store.readings[Math.max(0, store.readings.length - 31)];
      const dlt = (r.temp - ago.temp) * (unit.sym === 'F' ? 9 / 5 : 1);
      $('#temp-delta').textContent = `${dlt >= 0 ? '▲' : '▼'} ${Math.abs(dlt).toFixed(1)}° vs 1 min ago`;
      $('#vib-meter').style.width = clamp(r.vibRatio / T.vib.max, 0, 1) * 100 + '%';
      this.temp.dataset.state = a.tl; this.vib.dataset.state = a.vl;
      const label = { normal: 'Normal', watch: 'Watch', critical: 'Critical' };
      $('#temp-tag').textContent = label[a.tl]; $('#vib-tag').textContent = label[a.vl];
      const recent = store.readings.slice(-24);
      this.spark('#temp-spark', recent.map(x => x.temp), 34, 58);
      this.spark('#vib-spark', recent.map(x => x.vibRatio), 0.4, 4);
    },
    renderPresence(present, cm) {
      const chip = $('#presence-chip');
      chip.dataset.on = present;
      $('span', chip).textContent = present ? 'Present' : 'Away';
      const v = $('#presence-value');
      v.replaceChildren(document.createTextNode(present ? 'Nearby ' : 'Nobody nearby'));
      if (present && cm != null) { const s = document.createElement('small'); s.textContent = `· ${(cm / 100).toFixed(1)} m`; v.append(s); }
      $('#presence-meta').textContent = present ? 'HC-SR04 proximity · greeted on arrival' : 'HC-SR04 proximity sensor';
    },
  };

  /* 6c. Chart (canvas, HiDPI, hover tooltip, series toggles) */
  const Chart = {
    show: { temp: true, vib: true },
    rangeSec: 1800,
    hover: null,
    init() {
      this.canvas = $('#chart'); this.ctx = this.canvas.getContext('2d'); this.tip = $('#tooltip');
      new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement);
      $$('.legend__btn').forEach(b => b.addEventListener('click', () => {
        const s = b.dataset.series; this.show[s] = !this.show[s];
        b.setAttribute('aria-pressed', this.show[s]); this.draw();
      }));
      $('#range').addEventListener('change', (e) => { this.rangeSec = +e.target.value; this.draw(); });
      this.canvas.addEventListener('pointermove', (e) => { const r = this.canvas.getBoundingClientRect(); this.hover = e.clientX - r.left; this.draw(); });
      this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
      this.resize();
    },
    resize() {
      const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; const dpr = window.devicePixelRatio || 1;
      this.w = w; this.h = h; this.canvas.width = w * dpr; this.canvas.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); this.draw();
    },
    series() {
      const n = Math.round(this.rangeSec * 1000 / CONFIG.sampleMs);
      return store.readings.slice(-n);
    },
    draw() {
      const { ctx, w, h } = this; if (!w) return;
      const css = getComputedStyle(document.documentElement);
      const amber = '#efa95b', teal = css.getPropertyValue('--teal').trim() || '#2ed4c7';
      const m = { l: 44, r: 44, t: 16, b: 26 }; const pw = w - m.l - m.r, ph = h - m.t - m.b;
      ctx.clearRect(0, 0, w, h);
      const data = this.series();
      const T = CONFIG.thresholds;
      const yT = (v) => m.t + ph - clamp((v - T.temp.min) / (T.temp.max - T.temp.min), 0, 1) * ph;
      const yV = (v) => m.t + ph - clamp(v / T.vib.max, 0, 1) * ph;

      // grid + axes
      ctx.font = '10px system-ui, sans-serif'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const y = m.t + ph * i / 4;
        ctx.strokeStyle = 'rgba(46,212,199,.12)'; ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke();
        ctx.fillStyle = 'rgba(239,169,91,.8)'; ctx.textAlign = 'right';
        ctx.fillText(Math.round(toDisp(T.temp.max - (T.temp.max - T.temp.min) * i / 4)) + '°', m.l - 8, y);
        ctx.fillStyle = 'rgba(46,212,199,.8)'; ctx.textAlign = 'left';
        ctx.fillText((T.vib.max - T.vib.max * i / 4).toFixed(1) + '×', w - m.r + 8, y);
      }
      // watch line
      const wy = yT(T.temp.watch);
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(239,169,91,.5)'; ctx.beginPath(); ctx.moveTo(m.l, wy); ctx.lineTo(w - m.r, wy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(239,169,91,.9)'; ctx.textAlign = 'left'; ctx.font = '9px system-ui, sans-serif';
      ctx.fillText(`${Math.round(toDisp(T.temp.watch))}° WATCH`, m.l + 6, wy - 8);

      if (data.length < 2) { ctx.fillStyle = '#7db3ad'; ctx.textAlign = 'center'; ctx.font = '12px system-ui'; ctx.fillText('Waiting for data…', w / 2, h / 2); return; }

      const x = (i) => m.l + (i / (data.length - 1)) * pw;
      const line = (key, yf, color, fill) => {
        ctx.beginPath();
        data.forEach((p, i) => { const X = x(i), Y = yf(p[key]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
        if (fill) { const g = ctx.createLinearGradient(0, m.t, 0, m.t + ph); g.addColorStop(0, color + '33'); g.addColorStop(1, color + '00');
          ctx.save(); ctx.lineTo(x(data.length - 1), m.t + ph); ctx.lineTo(x(0), m.t + ph); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.restore();
          ctx.beginPath(); data.forEach((p, i) => { const X = x(i), Y = yf(p[key]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); }
        ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
        const last = data[data.length - 1]; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(data.length - 1), yf(last[key]), 4, 0, 7); ctx.fill();
      };
      if (this.show.temp) line('temp', yT, amber, true);
      if (this.show.vib) line('vibRatio', yV, teal, false);

      // incident markers: when the problem started and when the alert fired
      const inc = store.incident || store.incidents[0];
      if (inc) {
        const xAt = (ts) => { const i = data.findIndex((p) => p.ts >= ts); return i < 0 || (i === 0 && ts < data[0].ts - 2000) ? null : x(i); };
        const mark = (ts, label, color, row) => {
          const X = xAt(ts); if (X == null) return;
          ctx.setLineDash([3, 4]); ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(X, m.t); ctx.lineTo(X, m.t + ph); ctx.stroke(); ctx.setLineDash([]);
          ctx.font = '700 9px system-ui, sans-serif'; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
          const tw = ctx.measureText(label).width; ctx.textAlign = X + tw + 10 > w - m.r ? 'right' : 'left';
          ctx.fillText(label, X + (ctx.textAlign === 'left' ? 4 : -4), m.t + 12 + row * 12);
        };
        mark(Incidents.start(inc), 'STARTED', '#ff9a8b', 0);
        mark(inc.detected, 'ALERT', '#ffd06d', 1);
      }

      // time labels
      ctx.fillStyle = '#7db3ad'; ctx.font = '10px system-ui'; ctx.textBaseline = 'alphabetic';
      for (let i = 0; i <= 6; i++) {
        const idx = Math.round(i / 6 * (data.length - 1));
        ctx.textAlign = i === 0 ? 'left' : i === 6 ? 'right' : 'center';
        ctx.fillText(i === 6 ? 'NOW' : fmtHM(new Date(data[idx].ts)), m.l + i / 6 * pw, h - 8);
      }

      // hover
      if (this.hover != null && this.hover >= m.l && this.hover <= w - m.r) {
        const i = clamp(Math.round((this.hover - m.l) / pw * (data.length - 1)), 0, data.length - 1); const p = data[i];
        ctx.strokeStyle = 'rgba(217,250,246,.4)'; ctx.beginPath(); ctx.moveTo(x(i), m.t); ctx.lineTo(x(i), m.t + ph); ctx.stroke();
        this.tip.hidden = false; this.tip.style.left = clamp(x(i), 70, w - 70) + 'px'; this.tip.style.top = (m.t + 30) + 'px';
        this.tip.replaceChildren();
        const b = document.createElement('b'); b.textContent = fmtTime(new Date(p.ts)); this.tip.append(b);
        const row = (l, v, c) => { const s = document.createElement('span'); s.style.color = c; s.textContent = `${l}`; const e = document.createElement('em'); e.style.fontStyle = 'normal'; e.textContent = v; s.append(e); this.tip.append(s); };
        if (this.show.temp) row('Temperature', fmtT(p.temp), amber);
        if (this.show.vib) row('Frequency', p.vibRatio.toFixed(2) + '×', teal);
      } else this.tip.hidden = true;
    },
  };

  /* 6d. AI brief */
  const Brief = {
    render(r, a) {
      const b = BRIEFS[a.overall];
      const card = $('#brief'); card.dataset.state = a.overall;
      $('#brief-headline').textContent = b.headline;
      $('#brief-body').textContent = b.body(r, a);
      $('#brief-step').textContent = b.step;
      const chip = $('#status-chip'); $('span', chip).textContent = a.overall === 'normal' ? 'Normal' : a.overall.charAt(0).toUpperCase() + a.overall.slice(1);
    },
    answer(q) {
      const r = store.last; if (!r) return 'Still collecting data — ask again in a few seconds.';
      const a = store.analysis; const s = q.toLowerCase();
      const state = `Machine 1 is ${a.overall === 'normal' ? 'operating normally' : `at ${a.overall} level`}: ${fmtT(r.temp)}, frequency ${r.vibRatio.toFixed(1)}× baseline. Health score ${Health.int()}.`;
      if (/\b(fail|failure|predict|forecast|eta|until|time left|break down)\b|how (long|soon)|when (will|would)/.test(s)) return Predictor.sentence(store.pred);
      if (/health|score|how healthy/.test(s)) return Health.sentence();
      if (/maint|service|schedule|\bdue\b|overdue|lubric|upkeep|inspect|clean/.test(s)) return Maintenance.sentence();
      if (/streak|badge|record|days without|achievement|\bsafe(ty)?\b/.test(s)) return Streak.sentence();
      if (/incident|happen|why|cause|alarm|alert|went wrong/.test(s)) {
        const inc = store.incident || store.incidents[0];
        if (!inc) return 'No incidents so far. Machine 1 has stayed within its normal range.';
        const [cause, check] = Incidents.diagnose(inc);
        return `${store.incident ? 'Active incident' : 'Last incident'} began at ${fmtTime(new Date(Incidents.start(inc)))}. ${cause} ${check}`;
      }
      if (/temp|heat|hot/.test(s)) return `Surface temperature is ${fmtT(r.temp)} (${a.tl}). Watch level is ${fmtT(CONFIG.thresholds.temp.watch, 0)}.`;
      if (/vib|freq|hz|sound|noise|loud|pitch|shake|shak|mount/.test(s)) return `Frequency is ${r.vibRatio.toFixed(2)}× baseline (${a.vl}). ${a.vl !== 'normal' ? 'Inspect the motor mount for looseness.' : 'No action needed.'}`;
      if (/who|engineer|presence|near/.test(s)) return store.present ? 'An engineer is nearby (proximity sensor).' : 'Nobody is detected near the machine.';
      if (/\b(do|next|fix|recommend|should|action)\b|what now/.test(s)) return BRIEFS[a.overall].step;
      if (/\b(hi|hello|hey)\b/.test(s)) return `Hello${who() ? ', ' + who() : ''}! ${state}`;
      if (/help|what can you/.test(s)) return 'Ask me about the status, temperature, frequency, time to failure, health score, maintenance, the safety streak, or the last incident.';
      return `${state} You can also ask about time to failure, health, maintenance or the safety streak.`;
    },
  };

  /* 6e. Robot face + voice */
  const Robot = {
    bars: [],
    env: 0, speaking: false, phase: 0, f0: 0,
    init() {
      this.root = $('#robot'); const eq = $('#eq');
      try { this.voiceOn = localStorage.getItem('rk-voice') !== 'off'; } catch { /* storage blocked */ }
      for (let i = 0; i < 14; i++) { const b = document.createElement('i'); eq.append(b); this.bars.push(b); }
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame((t) => this.loop(t));
    },
    setMood(mood, label, caption) {
      this.root.dataset.mood = mood; $('#mood-chip').textContent = label;
      this.setCaption(caption);
    },
    setCaption(text) { $('#caption').textContent = text; $('#say-line').textContent = `“${text}”`; },
    voiceOn: true, lastSpoke: 0,
    /** opts.priority: may interrupt the quiet gap. opts.force: speak even when the voice is switched off. */
    speak(text, { priority = false, force = false } = {}) {
      const now = Date.now();
      if (!force && !priority && now - this.lastSpoke < 7000) return;   // never chatter over itself
      this.lastSpoke = now; this.setCaption(text);
      if (!this.voiceOn && !force) return;                              // muted: caption only
      this.speaking = true; this.root.dataset.speaking = true;
      const end = () => { this.speaking = false; this.root.dataset.speaking = false; };
      if ('speechSynthesis' in window && store.audioArmed) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.95;
        u.onend = u.onerror = end; speechSynthesis.speak(u);
      } else setTimeout(end, Math.min(6000, 700 + text.length * 55)); // visual-only fallback
    },
    /** Voice envelope is synthesised: the Web Speech API exposes no audio samples. */
    loop(t) {
      const dt = 1 / 60; this.phase += dt;
      const target = this.speaking ? 0.55 + 0.45 * Math.abs(Math.sin(this.phase * 7.3) * Math.sin(this.phase * 2.1 + 1)) : 0;
      this.env = lerp(this.env, target, 0.18);
      this.bars.forEach((b, i) => {
        const wave = Math.abs(Math.sin(this.phase * (5 + i * 0.6) + i * 1.7));
        const idle = this.reduced ? 0.1 : 0.1 + 0.03 * Math.sin(this.phase * 2 + i);
        b.style.transform = `scaleY(${clamp(idle + this.env * wave * 0.95, 0.08, 1).toFixed(3)})`;
      });
      const hz = this.speaking ? 150 + 55 * Math.sin(this.phase * 3.1) + 20 * Math.sin(this.phase * 9) : 0;
      this.f0 = lerp(this.f0, hz, 0.2);
      $('#hz').textContent = this.env > 0.05 ? `${Math.round(this.f0)} Hz` : '-- Hz';
      requestAnimationFrame((t2) => this.loop(t2));
    },
  };

  /* 6f. Timeline */
  const Timeline = {
    add(kind, title, detail) {
      store.events.push({ kind, title, detail, ts: new Date() });
      if (store.events.length > CONFIG.maxEvents) store.events.shift();
      this.render();
    },
    render() {
      const list = $('#timeline'); list.replaceChildren();
      const items = store.expanded ? store.events.slice().reverse() : store.events.slice(-5);
      list.classList.toggle('is-expanded', store.expanded);
      list.style.setProperty('--cols', Math.max(items.length, 1));
      if (!items.length) { const li = document.createElement('li'); li.className = 'timeline__empty'; li.textContent = 'No events yet.'; list.append(li); return; }
      items.forEach((e) => {
        const li = document.createElement('li'); li.className = 'ev'; li.dataset.kind = e.kind;
        const t = document.createElement('span'); t.className = 'ev__title'; t.textContent = e.title;
        const n = document.createElement('i'); n.className = 'ev__node';
        const d = document.createElement('span'); d.className = 'ev__detail'; d.textContent = e.detail;
        const tm = document.createElement('time'); tm.textContent = fmtTime(e.ts); tm.dateTime = e.ts.toISOString();
        li.append(t, n, d, tm); list.append(li);
      });
    },
    init() {
      const btn = $('#toggle-events');
      btn.addEventListener('click', () => {
        store.expanded = !store.expanded; btn.setAttribute('aria-expanded', store.expanded);
        btn.textContent = store.expanded ? 'Show recent ‹' : 'View all events ›'; this.render();
      });
      this.render();
    },
  };

  /* 6g. Animated background: drifting signal waves + particles, tinted by machine level */
  const Background = {
    tint: [46, 212, 199], target: [46, 212, 199], phase: 0, parts: [],
    COLORS: { normal: [46, 212, 199], watch: [255, 207, 110], warning: [239, 169, 91], critical: [255, 122, 107] },
    init() {
      this.c = $('#bg'); this.ctx = this.c.getContext('2d');
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const fit = () => {
        const d = Math.min(window.devicePixelRatio || 1, 2); this.w = innerWidth; this.h = innerHeight;
        this.c.width = this.w * d; this.c.height = this.h * d; this.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.parts = Array.from({ length: Math.round(this.w * this.h / 24000) }, () => ({
          x: Math.random() * this.w, y: Math.random() * this.h, r: 0.6 + Math.random() * 1.6, v: 4 + Math.random() * 10, a: Math.random() * 6.28 }));
      };
      addEventListener('resize', fit); fit();
      this.last = performance.now(); requestAnimationFrame((t) => this.frame(t));
    },
    setLevel(level) { this.target = this.COLORS[level] || this.COLORS.normal; },
    frame(t) {
      const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
      if (!document.hidden) this.draw(dt);
      requestAnimationFrame((n) => this.frame(n));
    },
    draw(dt) {
      const { ctx, w, h } = this; this.phase += this.reduced ? 0 : dt;
      this.tint = this.tint.map((v, i) => lerp(v, this.target[i], 0.04));
      const [r, g, b] = this.tint.map(Math.round); const rgba = (a) => `rgba(${r},${g},${b},${a})`;
      ctx.clearRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.82, h * 0.1, 0, w * 0.82, h * 0.1, Math.max(w, h) * 0.6);
      glow.addColorStop(0, rgba(0.18)); glow.addColorStop(1, rgba(0)); ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) {          // layered signal waves
        ctx.beginPath();
        const base = h * (0.55 + k * 0.12), amp = 18 + k * 10, speed = 0.5 + k * 0.25;
        for (let x = 0; x <= w; x += 8) {
          const y = base + Math.sin(x / (140 + k * 70) + this.phase * speed) * amp + Math.sin(x / 47 + this.phase * 1.7 + k) * 5;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(0.26 - k * 0.06); ctx.lineWidth = 2; ctx.stroke();
      }
      for (const p of this.parts) {          // drifting particles
        if (!this.reduced) { p.y -= p.v * dt; p.x += Math.sin(this.phase * 0.6 + p.a) * 6 * dt; if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; } }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fillStyle = rgba(0.5); ctx.fill();
      }
    },
  };

  /* 6h. Audible alarm (Web Audio): beeps while the machine is at warning/critical level.
         Browsers keep audio locked until the user interacts once, so the banner asks for a click if needed. */
  const Alarm = {
    enabled: true, vol: 0.7, level: 'normal', silenced: false, unlocked: false,
    ctx: null, timer: null, flash: null, running: null, baseTitle: document.title,
    // Continuous siren (no gaps): a square tone whose pitch swings around `centre` Hz by ±`depth` Hz, `rate` times a second.
    SIREN: {
      warning:  { centre: 820,  depth: 120, rate: 2 },
      critical: { centre: 1100, depth: 380, rate: 4.5 },
    },
    handle: null,
    save() { try { localStorage.setItem('forge-alarm', this.enabled ? 'on' : 'off'); localStorage.setItem('forge-alarm-vol', this.vol); } catch { /* storage blocked */ } },
    init() {
      try { this.enabled = localStorage.getItem('forge-alarm') !== 'off'; this.vol = +(localStorage.getItem('forge-alarm-vol') || 0.7) || 0.7; } catch { /* ignore */ }
      $('#alarm-vol').value = this.vol;
      $('#alarm-btn').addEventListener('click', () => {
        this.unlock(); this.enabled = !this.enabled; this.save(); if (!this.enabled) this.stop(); this.refresh();
      });
      $('#alarm-vol').addEventListener('input', (e) => { this.vol = +e.target.value; this.save(); this.handle?.set(this.vol); });
      $('#alarm-test').addEventListener('click', () => {
        this.unlock(); Promise.resolve(this.ctx?.resume?.()).then(() => this.play('critical'));
      });
      $('#alarm-silence').addEventListener('click', () => this.silence());
      addEventListener('pointerdown', () => this.unlock()); addEventListener('keydown', () => this.unlock());
      this.refresh();
    },
    unlock() {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); }
      Promise.resolve(this.ctx.resume?.()).then(() => {   // wait until the context is really running
        if (!this.unlocked && this.ctx.state === 'running') { this.unlocked = true; this.refresh(); }
      });
    },
    update(level) {
      if (SEV[level] > SEV[this.level]) this.silenced = false;   // escalation re-arms a silenced alarm
      this.level = level; this.refresh();
    },
    silence() { this.silenced = true; this.refresh(); },
    alerting() { return SEV[this.level] >= SEV.warning && !this.silenced; },
    refresh() {
      const on = this.enabled;
      const btn = $('#alarm-btn'); btn.textContent = `Alarm ${on ? 'on' : 'off'}`; btn.setAttribute('aria-pressed', on);
      const banner = $('#alarm-banner'); banner.hidden = !this.alerting();
      if (this.alerting()) {
        const lvl = this.level.charAt(0).toUpperCase() + this.level.slice(1);
        $('#alarm-text').textContent = `${lvl}: Machine 1 needs attention` + (on && !this.unlocked ? ' · click anywhere to enable alarm sound' : '');
        $('#alarm-silence').hidden = !(on && this.unlocked);
      }
      banner.dataset.level = this.level;
      // sound
      if (on && this.unlocked && this.alerting()) { if (this.running !== this.level) this.start(); } else this.stop();
      // flashing tab title so the alert is visible from other tabs
      if (this.alerting() && !this.flash) {
        let t = false; this.flash = setInterval(() => { document.title = (t = !t) ? '⚠ ALERT · Machine 1' : this.baseTitle; }, 800);
      } else if (!this.alerting() && this.flash) { clearInterval(this.flash); this.flash = null; document.title = this.baseTitle; }
    },
    /** Starts a siren and returns a handle: set() adjusts volume live, stop() fades it out. */
    siren(level) {
      const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return null;
      const s = this.SIREN[level] || this.SIREN.critical, t = ctx.currentTime;
      const osc = ctx.createOscillator(), gain = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      osc.type = 'square'; osc.frequency.value = s.centre;
      lfo.type = 'triangle'; lfo.frequency.value = s.rate; depth.gain.value = s.depth;
      lfo.connect(depth).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(0.6 * this.vol, t + 0.08);
      osc.connect(gain).connect(ctx.destination); osc.start(t); lfo.start(t);
      return {
        set: (v) => gain.gain.setTargetAtTime(0.6 * v, ctx.currentTime, 0.03),
        stop: () => {
          const n = ctx.currentTime; gain.gain.cancelScheduledValues(n); gain.gain.setTargetAtTime(0.0001, n, 0.05);
          osc.stop(n + 0.3); lfo.stop(n + 0.3);
        },
      };
    },
    start() { this.stop(); this.handle = this.siren(this.level); this.running = this.handle ? this.level : null; },
    stop() { this.handle?.stop(); this.handle = null; this.running = null; },
    play(level) {                                   // "Test beep": 1.5 s of the critical siren
      const h = this.siren(level); if (h) setTimeout(() => h.stop(), 1500);
    },
  };

  /* 6i. Incident analysis: WHEN a problem began, HOW it developed, and the likely cause.
         Detection (the alert) happens when a limit is crossed; the ONSET is found by walking back through the
         stored readings to the first sample that left the machine's own normal band (mean + 3σ of the quiet period). */
  const fmtDur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
  const KEYS = { temp: { name: 'Temperature', field: 'temp', floor: 0.8 }, vib: { name: 'Frequency', field: 'vibRatio', floor: 0.12 } };

  const Incidents = {
    stats(end) {                       // normal band from the quiet period before the problem (≈5 min → 1.5 min ago)
      const rs = store.readings; const hi = Math.max(8, end - 45), lo = Math.max(0, hi - 105);
      const win = rs.slice(lo, hi);
      const out = {};
      for (const k of Object.keys(KEYS)) {
        const v = win.map((r) => r[KEYS[k].field]); const mu = v.reduce((s, x) => s + x, 0) / (v.length || 1);
        const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / (v.length || 1));
        out[k] = { mu, thr: mu + Math.max(3 * sd, KEYS[k].floor) };
      }
      return out;
    },
    onset(k, base) {                   // earliest sample of the current excursion, or null if the signal is still normal
      const rs = store.readings; let i = rs.length - 1; const f = KEYS[k].field;
      if (rs[i][f] <= base[k].thr) return null;
      while (i > 0 && rs[i - 1][f] > base[k].thr) i--;
      return rs[i].ts;
    },
    track(r, a) {
      let inc = store.incident;
      if (!inc && a.overall !== 'normal') inc = this.open(r, a);
      if (inc) {
        inc.peakT = Math.max(inc.peakT, r.temp); inc.peakV = Math.max(inc.peakV, r.vibRatio);
        for (const k of Object.keys(KEYS)) {           // a second signal joining later
          const lvl = k === 'temp' ? a.tl : a.vl;
          if (inc.on[k] == null && lvl !== 'normal') this.addOnset(inc, k, r);
        }
        if (SEV[a.overall] > SEV[inc.level]) { inc.level = a.overall; inc.steps.push({ ts: r.ts, text: `Escalated to ${a.overall}` }); }
        inc.quiet = a.overall === 'normal' ? inc.quiet + 1 : 0;
        if (inc.quiet >= 5) this.close(inc, r);        // 5 calm readings (≈10 s) = recovered
      }
      this.render();
    },
    open(r, a) {
      const base = this.stats(store.readings.length - 1);
      const inc = store.incident = { id: Date.now(), detected: r.ts, level: a.overall, base, on: { temp: null, vib: null },
        peakT: r.temp, peakV: r.vibRatio, steps: [], quiet: 0, closed: null, atDetect: { temp: r.temp, vib: r.vibRatio } };
      for (const k of Object.keys(KEYS)) { const lvl = k === 'temp' ? a.tl : a.vl; if (lvl !== 'normal') this.addOnset(inc, k, r); }
      inc.steps.push({ ts: r.ts, text: `Alert raised: ${a.overall}` });
      return inc;
    },
    addOnset(inc, k, r) {
      const ts = this.onset(k, inc.base) ?? r.ts; inc.on[k] = ts;
      const b = inc.base[k].mu;
      inc.steps.push({ ts, text: k === 'temp' ? `Temperature left its normal band (${fmtT(b)} baseline)` : `Frequency left its normal band (${b.toFixed(1)}× baseline)` });
    },
    close(inc, r) {
      inc.closed = r.ts; inc.steps.push({ ts: r.ts, text: 'Readings back in normal range' });
      store.incidents.unshift(inc); store.incidents.length = Math.min(store.incidents.length, 8); store.incident = null;
    },
    first(inc) {                                        // which signal moved first
      const { temp, vib } = inc.on;
      if (temp != null && vib != null) return Math.abs(temp - vib) <= 4000 ? 'both' : temp < vib ? 'temp' : 'vib';
      return temp != null ? 'temp-only' : 'vib-only';
    },
    start(inc) { return Math.min(...Object.values(inc.on).filter((v) => v != null), inc.detected); },
    diagnose(inc) {
      const sudden = inc.detected - this.start(inc) < 5000;
      switch (this.first(inc)) {
        case 'temp': return ['Heat built up first and frequency followed. That points to restricted cooling or airflow, or sustained overload, with the frequency as a side effect.', 'Check the fan and vents for blockage, coolant level, and the load the machine is carrying.'];
        case 'vib': return ['Frequency rose before the temperature did. That points to a mechanical problem such as a loose mount, imbalance or bearing wear, with the heat coming from friction.', 'Inspect the motor mount and fasteners first, then bearings and alignment.'];
        case 'both': return sudden
          ? ['Heat and frequency changed together, suddenly. That points to a load surge, a jam, or a sudden mechanical fault.', 'Stop and look for a blockage or a failed part, and check what changed in the process just before.']
          : ['Heat and frequency climbed together. That points to overload or poor lubrication affecting the whole drive.', 'Reduce the load, check lubrication, and inspect the mount and bearings.'];
        case 'temp-only': return ['Only temperature is elevated so far; frequency is still normal. That points to an ambient or cooling issue rather than a mechanical fault.', 'Check airflow, ambient temperature and the cooling system. Watch frequency for follow-on changes.'];
        default: return ['Only frequency is elevated so far; temperature is still normal. This is an early sign of a mechanical issue such as looseness or imbalance.', 'Inspect mounting points and listen for unusual noise. Watch temperature for follow-on changes.'];
      }
    },
    report(inc) {
      const [cause, check] = this.diagnose(inc); const t = (ts) => fmtTime(new Date(ts));
      return [`Incident report — Asset M1`, `Started: ${t(this.start(inc))}`, `Alert raised: ${t(inc.detected)} (${inc.level})`,
        `Peak: ${fmtT(inc.peakT)} / ${inc.peakV.toFixed(1)}× baseline`, '', 'How it unfolded:',
        ...inc.steps.slice().sort((a, b) => a.ts - b.ts).map((s) => `  ${t(s.ts)}  ${s.text}`), '', `Probable cause: ${cause}`, `Check first: ${check}`].join('\n');
    },
    render() {
      const inc = store.incident || store.incidents[0]; const active = !!store.incident;
      const chip = $('#inc-chip'); chip.dataset.active = active; $('span', chip).textContent = active ? 'Active incident' : inc ? 'Resolved' : 'No incident';
      $('#inc-empty').hidden = !!inc; $('#inc-body').hidden = !inc; $('#inc-copy').hidden = !inc;
      const hist = $('#inc-hist'); hist.replaceChildren();
      store.incidents.slice(active ? 0 : 1).forEach((h) => {
        const li = document.createElement('li'); const f = { temp: 'heat first', vib: 'frequency first', both: 'both together', 'temp-only': 'heat only', 'vib-only': 'frequency only' }[this.first(h)];
        li.textContent = `${fmtTime(new Date(this.start(h)))} · ${h.level} · lasted ${fmtDur(h.closed - this.start(h))} · ${f}`; hist.append(li);
      });
      $('#inc-hist-wrap').hidden = !hist.children.length;
      if (!inc) return;

      const start = this.start(inc); const end = inc.closed ?? Date.now();
      const rows = [
        ['Problem started', fmtTime(new Date(start))],
        ['Alert raised', `${fmtTime(new Date(inc.detected))} (${inc.level})`],
        ['Warning lead time', fmtDur(inc.detected - start)],
        ['Moved first', { temp: 'Temperature', vib: 'Frequency', both: 'Both together', 'temp-only': 'Temperature only', 'vib-only': 'Frequency only' }[this.first(inc)]],
        ['Temperature', `${fmtT(inc.base.temp.mu)} → peak ${fmtT(inc.peakT)}`],
        ['Frequency', `${inc.base.vib.mu.toFixed(1)}× → peak ${inc.peakV.toFixed(1)}×`],
        [active ? 'Open for' : 'Lasted', fmtDur(end - start)],
      ];
      const dl = $('#inc-facts'); dl.replaceChildren();
      rows.forEach(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); });
      const story = $('#inc-story'); story.replaceChildren();
      inc.steps.slice().sort((a, b) => a.ts - b.ts).forEach((s) => {
        const li = document.createElement('li'); const tm = document.createElement('time'); tm.textContent = fmtTime(new Date(s.ts));
        li.append(tm, document.createTextNode(s.text)); story.append(li);
      });
      const [cause, check] = this.diagnose(inc); $('#inc-cause').textContent = cause; $('#inc-check').textContent = check;
    },
    init() {
      $('#inc-copy').addEventListener('click', async (e) => {
        const inc = store.incident || store.incidents[0]; if (!inc) return;
        try { await navigator.clipboard.writeText(this.report(inc)); e.target.textContent = 'Copied ✓'; } catch { e.target.textContent = 'Copy failed'; }
        setTimeout(() => { e.target.textContent = 'Copy report'; }, 1800);
      });
      this.render();
    },
  };

  /* ───────────── 6j. Shared helpers for the new modules ───────────── */
  const DAY = 864e5;
  const who = () => (new URLSearchParams(location.search).get('name') || '').trim().slice(0, 24);
  const fmtEta = (s) => {                         // short, for the screen
    s = Math.max(0, Math.round(s));
    if (s < 60) return `${s} s`;
    const m = Math.floor(s / 60);
    return m < 10 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${m} min`;
  };
  const fmtEtaSpeech = (s) => {                   // natural wording, for the robot's voice and answers
    s = Math.max(0, Math.round(s));
    if (s < 60) return `${s} seconds`;
    const m = Math.floor(s / 60), r = s % 60;
    if (m >= 10 || !r) return `${m} minute${m === 1 ? '' : 's'}`;
    return `${m} minute${m === 1 ? '' : 's'} ${r} seconds`;
  };
  const fmtRun = (ms) => {
    const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d >= 1) return `${d} d ${h % 24} h`;
    if (h >= 1) return `${h} h ${m % 60} min`;
    return m < 1 ? 'just started' : `${m} min`;
  };
  const Toast = {
    t: null,
    show(text, kind = 'info') {
      const el = $('#toast'); el.textContent = text; el.dataset.kind = kind; el.hidden = false;
      clearTimeout(this.t); this.t = setTimeout(() => { el.hidden = true; }, 5500);
    },
  };
  const readJSON = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };
  const writeJSON = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } };

  /* 6k. Predictor — time to failure.
         Fits a straight line to the last ~90 s of each signal and asks: at this rate, when does it hit the critical limit?
         It only forecasts once a signal is clearly above its normal band AND climbing steadily, so ordinary noise never raises a false alarm. */
  const fitLine = (pts) => {
    const n = pts.length; const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
    let sxx = 0, sxy = 0, syy = 0;
    for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
    return { slope: sxx ? sxy / sxx : 0, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
  };

  const Predictor = {
    WIN: 45,
    SIGNALS: [
      { k: 'temp', name: 'Temperature', field: 'temp', attn: 42, minRate: 0.008 },     // °C per second (≈0.5 °C/min)
      { k: 'vib',  name: 'Frequency',   field: 'vibRatio', attn: 1.4, minRate: 0.0015 }, // × baseline per second
    ],
    compute() {
      const rs = store.readings; if (rs.length < 20) return { state: 'wait', rows: [] };
      const win = rs.slice(-this.WIN); const t0 = win[win.length - 1].ts; const T = CONFIG.thresholds; const rows = [];
      for (const s of this.SIGNALS) {
        const crit = T[s.k].critical, lo = T[s.k].min, v = win[win.length - 1][s.field];
        const row = { ...s, v, crit, rate: 0, r2: 0, eta: null, state: 'stable', pct: clamp((v - lo) / (crit - lo), 0, 1) };
        if (v >= crit) { row.state = 'passed'; row.eta = 0; }
        else {
          const { slope, r2 } = fitLine(win.map((p) => [(p.ts - t0) / 1000, p[s.field]]));
          row.rate = slope; row.r2 = r2;
          if (v >= s.attn && slope >= s.minRate && r2 >= 0.5) {
            const eta = (crit - v) / slope;
            if (eta <= 3600) { row.state = 'rising'; row.eta = eta; }
          }
        }
        rows.push(row);
      }
      const hit = rows.filter((x) => x.eta != null).sort((x, y) => x.eta - y.eta)[0];
      return hit ? { state: hit.state, eta: hit.eta, signal: hit, rows } : { state: 'stable', rows };
    },
    conf: (r2) => (r2 >= 0.85 ? 'high' : r2 >= 0.65 ? 'medium' : 'low'),
    level(p) {
      if (p.state === 'passed') return 'critical';
      if (p.state !== 'rising') return 'normal';
      return p.eta < 300 ? 'critical' : p.eta < 900 ? 'warning' : 'watch';
    },
    rateText(s) {
      const perMin = s.rate * 60;
      return s.k === 'temp' ? `+${(perMin * (unit.sym === 'F' ? 1.8 : 1)).toFixed(1)}°${unit.sym}/min` : `+${perMin.toFixed(2)}×/min`;
    },
    limitText(s) { return s.k === 'temp' ? fmtT(s.crit, 0) : `${s.crit}× baseline`; },
    render(p) {
      if (!p) return;
      const card = $('#card-ttf'); const lvl = this.level(p); card.dataset.state = lvl;
      const val = $('#ttf-value'), sub = $('#ttf-sub'), tag = $('#ttf-tag');
      if (p.state === 'wait') { val.textContent = '--'; sub.textContent = 'Waiting for enough data to forecast.'; tag.textContent = 'Waiting'; }
      else if (p.state === 'passed') {
        val.textContent = 'Limit passed'; tag.textContent = 'Now';
        sub.textContent = `${p.signal.name} is already beyond its critical limit (${this.limitText(p.signal)}). Stop and inspect the machine.`;
      } else if (p.state === 'rising') {
        const s = p.signal; val.textContent = `≈ ${fmtEta(p.eta)}`; tag.textContent = lvl === 'critical' ? 'Soon' : 'Watch';
        sub.textContent = `${s.name} is climbing ${this.rateText(s)} and would hit its critical limit (${this.limitText(s)}) around ${fmtHM(new Date(Date.now() + p.eta * 1000))}. Confidence: ${this.conf(s.r2)}.`;
      } else {
        val.textContent = 'Stable'; tag.textContent = 'Stable';
        sub.textContent = 'No failure expected within the next hour if the readings keep this trend.';
      }
      const ul = $('#ttf-rows'); ul.replaceChildren();
      for (const s of p.rows) {
        const li = document.createElement('li'); li.dataset.lvl = s.state === 'passed' || (s.eta != null && s.eta < 300) ? 'low' : s.eta != null ? 'mid' : 'ok';
        const n = document.createElement('span'); n.textContent = s.name;
        const m = document.createElement('div'); m.className = 'meter'; const i = document.createElement('i'); i.style.width = (s.pct * 100).toFixed(0) + '%'; m.append(i);
        const b = document.createElement('b'); b.textContent = s.state === 'passed' ? 'Passed' : s.eta != null ? fmtEta(s.eta) : 'Steady';
        li.append(n, m, b); ul.append(li);
      }
    },
    sentence(p) {
      if (!p || p.state === 'wait') return 'I need a little more data before I can forecast. Ask again in a minute.';
      if (p.state === 'passed') return `${p.signal.name} has already passed its critical limit. Stop the machine and inspect it now.`;
      if (p.state === 'rising') return `At the current rate, ${p.signal.name.toLowerCase()} will reach its critical limit in about ${fmtEtaSpeech(p.eta)}, around ${fmtHM(new Date(Date.now() + p.eta * 1000))}. Confidence is ${this.conf(p.signal.r2)}.`;
      return 'No failure is forecast. Temperature and frequency are steady, so I expect no critical limit within the next hour.';
    },
  };

  /* 6l. Health score (0–100): temperature 35 % · frequency 35 % · trend 15 % · upkeep 15 %,
         and the score can never read better than the machine's alert level allows. */
  const Health = {
    value: null, hist: [], factors: [],
    W: { Temperature: 0.35, Frequency: 0.35, Trend: 0.15, Upkeep: 0.15 },
    CAP: { normal: 100, watch: 84, warning: 69, critical: 39 },
    int() { return Math.round(this.value ?? 100); },
    band(v = this.int()) {
      return v >= 85 ? { id: 'excellent', label: 'Excellent', state: 'normal' }
        : v >= 70 ? { id: 'good', label: 'Good', state: 'normal' }
        : v >= 40 ? { id: 'attention', label: 'Needs attention', state: 'warning' }
        : { id: 'critical', label: 'Critical', state: 'critical' };
    },
    update(r, a, pred) {
      const T = CONFIG.thresholds;
      const trend = pred.state === 'rising' ? 100 * clamp((pred.eta - 120) / 1680, 0, 1) : pred.state === 'passed' ? 0 : 100;
      this.factors = [
        ['Temperature', 100 * (1 - clamp((r.temp - 40) / (T.temp.critical - 40), 0, 1))],
        ['Frequency', 100 * (1 - clamp((r.vibRatio - 1.3) / (T.vib.critical - 1.3), 0, 1))],
        ['Trend', trend],
        ['Upkeep', Maintenance.score()],
      ];
      const cap = this.CAP[a.overall];
      const raw = Math.min(cap, this.factors.reduce((s, [k, v]) => s + v * this.W[k], 0));
      this.value = this.value == null ? raw : Math.min(cap, lerp(this.value, raw, raw < this.value ? 0.5 : 0.25));
      this.hist.push(this.value); if (this.hist.length > 200) this.hist.shift();
    },
    render() {
      if (this.value == null) return;
      const v = this.int(), b = this.band();
      $('#health-score').textContent = v;
      $('#health-ring').setAttribute('stroke-dasharray', `${v} 100`);
      $('#health-ring-wrap').setAttribute('aria-label', `Health score ${v} out of 100, ${b.label}`);
      $('#card-health').dataset.state = b.state; $('#health-tag').textContent = b.label;
      const ref = this.hist[Math.max(0, this.hist.length - 151)], d = Math.round(this.value - ref);
      $('#health-delta').textContent = Math.abs(d) < 1 ? 'Steady over the last 5 minutes' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} points vs 5 min ago`;
      const ul = $('#health-factors'); ul.replaceChildren();
      for (const [name, val] of this.factors) {
        const li = document.createElement('li'); li.dataset.lvl = val >= 80 ? 'ok' : val >= 50 ? 'mid' : 'low';
        const n = document.createElement('span'); n.textContent = name;
        const bar = document.createElement('div'); bar.className = 'bar'; const i = document.createElement('i'); i.style.width = Math.round(val) + '%'; bar.append(i);
        const nb = document.createElement('b'); nb.textContent = Math.round(val);
        li.append(n, bar, nb); ul.append(li);
      }
    },
    sentence() {
      if (this.value == null) return 'Still collecting data. Ask again in a few seconds.';
      const weak = this.factors.slice().sort((x, y) => x[1] - y[1])[0];
      return `Health score is ${this.int()} out of 100 (${this.band().label}). ` +
        (weak[1] >= 95 ? 'Every factor looks healthy.' : `The weakest area is ${weak[0].toLowerCase()} at ${Math.round(weak[1])}.`);
    },
  };

  /* 6m. Maintenance schedule + log (saved in this browser) */
  const Maintenance = {
    KEY: 'rk-maint', data: { tasks: [], log: [] }, seen: {},
    load() {
      const d = readJSON(this.KEY, null);
      if (d && Array.isArray(d.tasks) && Array.isArray(d.log)) { this.data = d; return; }
      const now = Date.now(), ago = (n) => now - n * DAY;     // sample schedule so the card is not empty on first run
      this.data = {
        tasks: [
          { id: 't1', name: 'Clean cooling vents and fan', days: 7, last: ago(5) },
          { id: 't2', name: 'Inspect motor mount and fasteners', days: 14, last: ago(12) },
          { id: 't3', name: 'Lubricate bearings', days: 30, last: ago(21) },
          { id: 't4', name: 'Calibrate temperature and frequency sensors', days: 90, last: ago(40) },
        ],
        log: [
          { ts: ago(5), task: 'Clean cooling vents and fan', note: 'Dust cleared from the intake', by: 'Sample' },
          { ts: ago(12), task: 'Inspect motor mount and fasteners', note: 'All bolts tight', by: 'Sample' },
        ],
      };
      this.save();
    },
    save() { writeJSON(this.KEY, this.data); },
    left(t, now = Date.now()) { return t.last + t.days * DAY - now; },
    status(t) {
      const l = this.left(t);
      return l < 0 ? 'overdue' : l <= Math.min(3 * DAY, t.days * DAY * 0.2) ? 'soon' : 'ok';
    },
    dueText(t) {
      const l = this.left(t);
      if (l < 0) { const n = Math.floor(-l / DAY); return n < 1 ? 'Overdue since today' : `Overdue by ${n} day${n === 1 ? '' : 's'}`; }
      const n = Math.ceil(l / DAY); return l < DAY ? 'Due today' : `Due in ${n} day${n === 1 ? '' : 's'}`;
    },
    attention() { return this.data.tasks.filter((t) => this.status(t) !== 'ok').sort((a, b) => this.left(a) - this.left(b)); },
    score() { return clamp(100 - this.data.tasks.reduce((s, t) => s + ({ overdue: 25, soon: 8, ok: 0 })[this.status(t)], 0), 0, 100); },
    complete(id, note = '') {
      const t = this.data.tasks.find((x) => x.id === id); if (!t) return;
      this.record(t.name, note); t.last = Date.now(); this.save(); this.seen[t.id] = 'ok';
    },
    record(name, note) {
      this.data.log.unshift({ ts: Date.now(), task: name, note: note.trim(), by: who() || 'Operator' });
      this.data.log.length = Math.min(this.data.log.length, 100);
      this.save(); this.render(); refreshInsights();
      Toast.show(`Logged: ${name}`, 'gold'); Timeline.add('ok', 'Maintenance logged', name);
    },
    render() {
      const sorted = this.data.tasks.slice().sort((a, b) => this.left(a) - this.left(b));
      const ul = $('#tasks'); ul.replaceChildren();
      if (!sorted.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = 'No tasks yet. Add one below.'; ul.append(li); }
      for (const t of sorted) {
        const s = this.status(t);
        const li = document.createElement('li'); li.className = 'task'; li.dataset.s = s;
        const n = document.createElement('span'); n.className = 'task__name'; n.textContent = t.name;
        const m = document.createElement('span'); m.className = 'task__meta';
        m.textContent = `Every ${t.days} day${t.days === 1 ? '' : 's'} · last done ${new Date(t.last).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} · ${this.dueText(t)}`;
        const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = { ok: 'On track', soon: 'Due soon', overdue: 'Overdue' }[s];
        const acts = document.createElement('div'); acts.className = 'task__acts';
        const done = document.createElement('button'); done.type = 'button'; done.className = 'btn btn--tiny'; done.textContent = 'Mark done';
        done.addEventListener('click', () => this.complete(t.id));
        const del = document.createElement('button'); del.type = 'button'; del.className = 'task__del'; del.textContent = '×'; del.title = 'Remove task'; del.setAttribute('aria-label', `Remove ${t.name}`);
        del.addEventListener('click', () => { this.data.tasks = this.data.tasks.filter((x) => x.id !== t.id); this.save(); this.render(); refreshInsights(); });
        acts.append(done, del); li.append(n, tag, acts, m); ul.append(li);
      }
      const sel = $('#log-task'), keep = sel.value; sel.replaceChildren();
      for (const t of sorted) sel.append(new Option(t.name, t.id));
      sel.append(new Option('Other work…', 'other')); if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
      const logs = $('#logs'); logs.replaceChildren();
      if (!this.data.log.length) { const li = document.createElement('li'); li.className = 'logs__empty'; li.textContent = 'Nothing logged yet.'; logs.append(li); }
      for (const e of this.data.log.slice(0, 12)) {
        const li = document.createElement('li'); const tm = document.createElement('time'); tm.dateTime = new Date(e.ts).toISOString();
        tm.textContent = new Date(e.ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' + fmtHM(new Date(e.ts));
        const a = document.createElement('div'); a.textContent = e.task;
        const b = document.createElement('span'); b.textContent = `${e.by}${e.note ? ' · ' + e.note : ''}`;
        li.append(tm, a, b); logs.append(li);
      }
      const att = this.attention(), od = att.filter((t) => this.status(t) === 'overdue').length;
      const chip = $('#maint-chip'); chip.dataset.active = att.length > 0; chip.classList.toggle('is-bad', od > 0);
      $('span', chip).textContent = od ? `${od} overdue` : att.length ? `${att.length} due soon` : 'All up to date';
    },
    exportCsv() {
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = [['Date', 'Time', 'Task', 'Note', 'By'], ...this.data.log.map((e) => [new Date(e.ts).toLocaleDateString('en-CA'), fmtHM(new Date(e.ts)), e.task, e.note, e.by])];
      const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'retro-kid-maintenance-log.csv' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    sentence() {
      const att = this.attention();
      if (!att.length) {
        const next = this.data.tasks.slice().sort((a, b) => this.left(a) - this.left(b))[0];
        return next ? `Nothing is due right now. Next up is ${next.name.toLowerCase()}: ${this.dueText(next).toLowerCase()}.` : 'There are no maintenance tasks scheduled yet.';
      }
      return `${att.length} task${att.length === 1 ? ' needs' : 's need'} attention. ` + att.slice(0, 3).map((t) => `${t.name}: ${this.dueText(t).toLowerCase()}`).join('. ') + '.';
    },
    tick() {                                     // once a minute: tell the engineer when something newly becomes due
      for (const t of this.data.tasks) {
        const s = this.status(t), was = this.seen[t.id]; this.seen[t.id] = s;
        if (was && was !== s && s !== 'ok') {
          const line = `Maintenance reminder: ${t.name} is ${s === 'overdue' ? 'now overdue' : 'due soon'}.`;
          Timeline.add(s === 'overdue' ? 'crit' : 'warn', 'Maintenance reminder', t.name);
          Robot.speak(line, { priority: s === 'overdue' }); this.render(); refreshInsights();
        }
      }
    },
    init() {
      this.load(); this.data.tasks.forEach((t) => { this.seen[t.id] = this.status(t); }); this.render();
      $('#task-add').addEventListener('submit', (e) => {
        e.preventDefault(); const name = $('#task-name').value.trim(); const days = clamp(Math.round(+$('#task-days').value || 30), 1, 365); if (!name) return;
        this.data.tasks.push({ id: 't' + Date.now(), name, days, last: Date.now() }); this.save();
        $('#task-name').value = ''; this.render(); refreshInsights();
      });
      $('#log-form').addEventListener('submit', (e) => {
        e.preventDefault(); const id = $('#log-task').value, note = $('#log-note').value;
        if (id === 'other') { if (!note.trim()) { $('#log-note').focus(); return; } this.record('Other work', note); }
        else this.complete(id, note);
        $('#log-note').value = '';
      });
      $('#maint-export').addEventListener('click', () => this.exportCsv());
      setInterval(() => this.tick(), 60000);
    },
  };

  /* 6n. Safety streak: time since the last CRITICAL alert seen by this dashboard, with badges to earn */
  const Streak = {
    KEY: 'rk-streak', d: { since: Date.now(), best: 0, badges: [], resets: 0 },
    BADGES: [
      { id: 'h1', ms: 36e5, label: 'First hour', long: 'one hour' },
      { id: 'h8', ms: 8 * 36e5, label: 'Full shift', long: 'a full 8-hour shift' },
      { id: 'd1', ms: DAY, label: 'Clean day', long: 'a whole day' },
      { id: 'd3', ms: 3 * DAY, label: '3-day run', long: 'three days' },
      { id: 'd7', ms: 7 * DAY, label: 'Clean week', long: 'a full week' },
      { id: 'd30', ms: 30 * DAY, label: 'Safety month', long: 'thirty days' },
    ],
    save() { writeJSON(this.KEY, this.d); },
    el() { return Date.now() - this.d.since; },
    bestMs() { return Math.max(this.d.best, this.el()); },
    fmtBest(ms) { return ms >= DAY ? `${Math.floor(ms / DAY)} d` : ms >= 36e5 ? `${Math.floor(ms / 36e5)} h` : `${Math.floor(ms / 6e4)} min`; },
    next() { return this.BADGES.find((b) => !this.d.badges.includes(b.id)); },
    tick(announce = true) {
      const el = this.el(), won = this.BADGES.filter((b) => el >= b.ms && !this.d.badges.includes(b.id));
      if (won.length) {
        this.d.badges.push(...won.map((b) => b.id)); this.d.best = Math.max(this.d.best, el); this.save();
        const top = won[won.length - 1];
        if (announce) {
          Toast.show(`Badge earned: ${top.label}!`, 'gold');
          Timeline.add('ok', 'Badge earned', top.label);
          Robot.speak(`Achievement unlocked: ${top.label}. Machine 1 has gone ${top.long} without a critical alert. Great work!`, { priority: true });
        }
        this.render(won.map((b) => b.id)); return;
      }
      this.render();
    },
    onCritical() {
      const el = this.el(); this.d.best = Math.max(this.d.best, el); this.d.since = Date.now(); this.d.resets++; this.save();
      Toast.show(`Safety streak reset after ${fmtRun(el)}. A new clean run starts now.`, 'bad');
      Timeline.add('crit', 'Safety streak reset', `Clean run was ${fmtRun(el)}`); this.render();
    },
    shiftDay() { this.d.since -= DAY; this.save(); this.tick(); },     // demo helper
    render(fresh = []) {
      const el = this.el(), days = Math.floor(el / DAY), nx = this.next();
      $('#streak-days').textContent = days; $('#streak-unit').textContent = `${days === 1 ? 'day' : 'days'} without a critical alert`;
      $('#streak-run').textContent = `Clean run: ${fmtRun(el)}`;
      $('#streak-best').textContent = `Best ${this.fmtBest(this.bestMs())}`;
      $('#streak-bar').style.width = (nx ? clamp(el / nx.ms, 0, 1) * 100 : 100) + '%';
      $('#streak-next').textContent = nx ? `Next badge: ${nx.label} · ${fmtRun(Math.max(0, nx.ms - el))} to go` : 'Every badge earned. Safety legend!';
      const ul = $('#badges'); ul.replaceChildren();
      for (const b of this.BADGES) {
        const earned = this.d.badges.includes(b.id);
        const li = document.createElement('li'); li.className = 'badge' + (fresh.includes(b.id) ? ' is-new' : ''); li.dataset.earned = earned;
        li.title = `${b.label}: ${b.long} without a critical alert${earned ? ' (earned)' : ''}`;
        li.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
        const sp = document.createElement('span'); sp.textContent = b.label; li.append(sp); ul.append(li);
      }
    },
    sentence() {
      const nx = this.next(), el = this.el();
      return `Machine 1 has gone ${fmtRun(el)} without a critical alert. Your best run is ${this.fmtBest(this.bestMs())}. ` +
        (nx ? `The next badge, ${nx.label}, is ${fmtRun(Math.max(0, nx.ms - el))} away.` : 'You have earned every badge.');
    },
    init() {
      const d = readJSON(this.KEY, null);
      if (d && typeof d.since === 'number') this.d = { since: d.since, best: +d.best || 0, badges: Array.isArray(d.badges) ? d.badges : [], resets: +d.resets || 0 };
      else this.save();
      this.tick(false);
      setInterval(() => this.tick(), 5000);
    },
  };

  /* 6o. Companion: the robot reacts to what is happening and talks about it (alongside the alert speech in ingest) */
  const Companion = {
    bucket: Infinity, hits: 0, calm: 0, lastBand: null, idleAt: Date.now(), idleN: 0, predMood: false,
    react({ a, prev, levelChanged }) {
      if (!store.live) return;
      const p = store.pred, band = Health.band().id;

      // 1) failure forecast milestones: 15 min, 5 min, 2 min (must hold for 3 readings so a blip never triggers it)
      if (p.state === 'rising') {
        this.hits++; this.calm = 0;
        const crossed = [900, 300, 120].filter((x) => p.eta <= x && x < this.bucket);
        if (this.hits >= 3 && crossed.length && a.overall !== 'critical') {
          const b = Math.min(...crossed); this.bucket = b; const s = p.signal;
          Robot.speak(`Heads up. At this rate, ${s.name.toLowerCase()} will reach its critical limit in about ${fmtEtaSpeech(p.eta)}.` + (b <= 300 ? ' Please check the machine now.' : ''), { priority: b <= 300 });
          Timeline.add(b <= 300 ? 'crit' : 'warn', 'Failure forecast', `${s.name} critical in ~${fmtEta(p.eta)}`);
        }
      } else {
        this.hits = 0;
        if (p.state !== 'passed' && ++this.calm >= 5 && this.bucket !== Infinity) {
          this.bucket = Infinity;
          Robot.speak('Good news. The trend has levelled off, so no failure is expected.');
          Timeline.add('ok', 'Forecast cleared', 'Trend is stable again');
        }
      }

      // 2) face: look concerned when a failure is forecast soon, even before any limit is crossed
      const risk = p.state === 'rising' && p.eta < 900 && a.overall === 'normal';
      if (risk && !this.predMood) { this.predMood = true; Robot.setMood('watch', 'Concerned', `I'm watching a rising trend. Estimated ${fmtEta(p.eta)} to the critical limit.`); }
      else if (!risk && this.predMood) { this.predMood = false; if (a.overall === 'normal') Robot.setMood('happy', 'Calm', 'The trend is stable again.'); }
      if (levelChanged) this.predMood = false;

      // 3) health band changes (alerts already speak for themselves, so only mention bands when the level did not change)
      if (this.lastBand && band !== this.lastBand && !levelChanged) {
        const order = ['critical', 'attention', 'good', 'excellent'], down = order.indexOf(band) < order.indexOf(this.lastBand);
        if (down && a.overall !== 'critical') Robot.speak(`Health score dropped to ${Health.int()}. ${Health.band().label}.`);
        else if (!down && a.overall === 'normal') Robot.speak(`Health score is back up to ${Health.int()}.`);
      }
      this.lastBand = band;

      // 4) idle commentary every ~45 s on screen; spoken only about every 3 minutes and only if an engineer is nearby
      if (a.overall === 'normal' && !risk && Date.now() - this.idleAt > 45000) {
        this.idleAt = Date.now(); const n = this.idleN++;
        const next = Maintenance.data.tasks.slice().sort((x, y) => Maintenance.left(x) - Maintenance.left(y))[0];
        const lines = [
          `All good. Health score ${Health.int()}, temperature ${fmtT(store.last.temp)}.`,
          next ? `Next maintenance: ${next.name.toLowerCase()}. ${Maintenance.dueText(next)}.` : 'No maintenance tasks are scheduled.',
          `Safety streak: ${fmtRun(Streak.el())} without a critical alert.`,
          'Forecast: stable. No failure expected in the next hour.',
        ];
        const line = lines[n % lines.length];
        if (store.present && n % 4 === 3) Robot.speak(line); else Robot.setCaption(line);
      }
    },
  };

  /* ───────────── 7. Pipeline: reading → store → UI ───────────── */
  function refreshInsights(r = store.last, a = store.analysis) {
    if (!r) return;
    const pred = store.pred = Predictor.compute();
    Health.update(r, a, pred); Predictor.render(pred); Health.render();
  }

  function ingest(raw) {
    if (store.baseline == null) {
      store.rawVibSeen.push(raw.vib);
      if (store.rawVibSeen.length >= CONFIG.baselineCount) store.baseline = store.rawVibSeen.reduce((s, v) => s + v, 0) / store.rawVibSeen.length;
    }
    const base = store.baseline ?? (store.rawVibSeen.reduce((s, v) => s + v, 0) / store.rawVibSeen.length);
    const r = { ts: raw.ts, temp: raw.temp, vibRatio: raw.vib / base };
    store.readings.push(r); if (store.readings.length > CONFIG.historyMax) store.readings.shift();
    const prev = store.analysis; const a = analyse(r);
    store.last = r; store.analysis = a;
    Incidents.track(r, a);

    Metrics.render(r, a); Brief.render(r, a); Chart.draw(); Background.setLevel(a.overall);
    refreshInsights(r, a);
    const levelChanged = a.overall !== prev.overall;

    // presence
    const present = raw.dist != null && raw.dist < CONFIG.presenceCm;
    if (present !== store.present) {
      store.present = present; Metrics.renderPresence(present, raw.dist);
      if (present) {
        Timeline.add('ok', 'Engineer detected', `Presence · ${(raw.dist / 100).toFixed(1)} m`);
        const due = Maintenance.attention()[0];
        Robot.speak((a.overall === 'normal' ? `Hello${who() ? ', ' + who() : ''}! Machine 1 is running normally. Health score ${Health.int()}.` : BRIEFS[a.overall].speech) + (due ? ` Reminder: ${due.name.toLowerCase()}. ${Maintenance.dueText(due)}.` : ''), { priority: true });
      }
      else Timeline.add('info', 'Engineer left', 'Proximity cleared');
    } else if (present) Metrics.renderPresence(true, raw.dist);

    // threshold crossings
    if (prev.tl === 'normal' && a.tl !== 'normal') Timeline.add(a.tl === 'critical' ? 'crit' : 'warn', 'Heat threshold crossed', `${fmtT(r.temp)} · ${a.tl} level`);
    if (prev.vl === 'normal' && a.vl !== 'normal') Timeline.add(a.vl === 'critical' ? 'crit' : 'warn', 'Frequency anomaly', `${r.vibRatio.toFixed(1)}× baseline RMS`);

    // overall level change → robot reacts
    if (a.overall !== prev.overall) {
      Alarm.update(a.overall);
      const b = BRIEFS[a.overall];
      Robot.setMood(b.mood, b.moodLabel, b.speech);
      if (SEV[a.overall] >= SEV.warning) {
        Robot.speak(b.speech, { priority: true });
        if (a.overall === 'critical' && store.live) Streak.onCritical();
        Timeline.add(a.overall === 'critical' ? 'crit' : 'warn', 'Robot warns engineer', `${b.moodLabel} face · amber LED`);
        Timeline.add('info', 'Remote alert queued', 'Telegram · AI brief attached (demo)');
      } else if (SEV[a.overall] < SEV[prev.overall] && a.overall === 'normal') {
        Timeline.add('ok', 'Back to normal', 'All readings within range');
        if (store.live) Robot.speak(`Machine 1 is back to normal. Health score ${Health.int()}.`, { priority: true });
      }
    }
    Companion.react({ a, prev, levelChanged });
  }

  /* ───────────── 8. Boot ───────────── */
  function boot() {
    setTimeout(() => document.documentElement.classList.remove('intro'), 2600);   // entrance animation is one-shot
    Background.init(); Alarm.init(); Incidents.init(); Header.init(); Metrics.init(); Chart.init(); Robot.init(); Timeline.init();
    Maintenance.init(); Streak.init();

    const wsUrl = new URLSearchParams(location.search).get('ws');
    const pollOn = new URLSearchParams(location.search).get('poll');
    let source, simulated = !wsUrl && !pollOn;
    if (pollOn) { source = new PollSource('/api/latest', (s) => Header.setConnection(s, false)); }
    else if (wsUrl) { source = new SocketSource(wsUrl, (s) => Header.setConnection(s, false)); }
    else {
      source = new SimulatedSource(); Header.setConnection('online', true);
      // back-fill 30 min of healthy history so the chart is populated immediately
      const sim = new SimulatedSource(); const now = Date.now();
      for (let i = CONFIG.historyMax; i > 0; i--) { const r = sim.reading(); r.ts = now - i * CONFIG.sampleMs; ingest(r); }
      store.events.length = 0; Timeline.render();
    }
    source.onReading = ingest;

    // Opening state (first paint before any live reading)
    // ?name=… (set in the lobby) personalises the robot's first greeting
    const who = (new URLSearchParams(location.search).get('name') || '').trim().slice(0, 24);
    Metrics.renderPresence(false); Robot.setMood('happy', 'Calm', who ? `Welcome, ${who}. All systems are normal.` : 'All systems are normal.');
    Timeline.add('ok', 'Dashboard online', simulated ? 'Simulated feed' : 'Awaiting device');
    // ?demo=fault starts the simulation already in a fault state (handy for screenshots)
    if (simulated && new URLSearchParams(location.search).get('demo') === 'fault') { source.fault = source.target = 1; source.presence = true; }
    const due = Maintenance.attention();
    if (due.length) Timeline.add('warn', 'Maintenance reminder', `${due[0].name} · ${Maintenance.dueText(due[0]).toLowerCase()}`);
    store.live = true;
    source.start();

    bindInteractions({ source, simulated });
  }

  /* ───────────── Button interactions ───────────── */
  function bindInteractions({ source, simulated }) {
    // Browsers block sound until the user interacts, so arm speech on first input
    const arm = () => { store.audioArmed = true; };
    addEventListener('pointerdown', arm, { once: true });
    addEventListener('keydown', arm, { once: true });

    // "Play voice alert": speaks the current status through the robot
    $('#play-voice').addEventListener('click', () => { arm(); Robot.speak(BRIEFS[store.analysis.overall].speech, { force: true }); });

    // "Ask the machine": typed or spoken question, answered from the live readings
    const ask = (q, viaVoice = false) => {
      const input = $('#ask-input'); q = (q || input.value).trim() || input.placeholder; input.value = '';
      const ans = Brief.answer(q); $('#ask-answer').textContent = ans;
      if (viaVoice) Robot.speak(ans, { force: true });          // asked out loud, so answer out loud
    };
    $('#ask').addEventListener('submit', (e) => { e.preventDefault(); arm(); ask(); });
    $$('#ask-chips .btn').forEach((b) => b.addEventListener('click', () => { arm(); ask(b.dataset.q); }));

    // Voice input (Web Speech API; Chrome, Edge and Safari). Hidden where the browser has no support.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('#mic-btn');
    if (!SR) mic.hidden = true;
    else {
      const rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = false;
      let heard = '', on = false;
      const set = (v) => { on = v; mic.setAttribute('aria-pressed', v); mic.setAttribute('aria-label', v ? 'Stop listening' : 'Ask by voice'); };
      rec.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(' ').trim(); $('#ask-input').value = heard; };
      rec.onend = () => { set(false); const t = heard; heard = ''; if (t) ask(t, true); else if ($('#ask-answer').textContent === 'Listening…') $('#ask-answer').textContent = ''; };
      rec.onerror = (e) => {
        set(false); heard = '';
        $('#ask-answer').textContent = /not-allowed|service-not-allowed/.test(e.error) ? 'The microphone is blocked. Allow it in the browser, or type your question.'
          : e.error === 'no-speech' ? "I didn't hear anything. Tap the mic and try again." : 'Voice input is not available right now. Please type your question.';
      };
      mic.addEventListener('click', () => {
        arm(); if (on) { rec.stop(); return; }
        try { speechSynthesis?.cancel(); heard = ''; rec.start(); set(true); $('#ask-answer').textContent = 'Listening…'; } catch { /* already started */ }
      });
    }

    // Voice on/off: the robot's speech only. Captions and the alarm are unaffected.
    const vbtn = $('#voice-toggle');
    const syncVoice = () => { vbtn.textContent = Robot.voiceOn ? 'Voice on' : 'Voice off'; vbtn.setAttribute('aria-pressed', Robot.voiceOn); };
    syncVoice();
    vbtn.addEventListener('click', () => {
      Robot.voiceOn = !Robot.voiceOn; try { localStorage.setItem('rk-voice', Robot.voiceOn ? 'on' : 'off'); } catch { /* storage blocked */ }
      if (!Robot.voiceOn) speechSynthesis?.cancel(); syncVoice();
    });

    // Left rail: highlight the clicked section and scroll to it
    const rail = $$('.rail__btn');
    rail.forEach((btn) => btn.addEventListener('click', (e) => {
      e.preventDefault();
      rail.forEach((b) => { b.classList.remove('is-active'); b.removeAttribute('aria-current'); });
      btn.classList.add('is-active'); btn.setAttribute('aria-current', 'page');
      const target = $(btn.getAttribute('href'));
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target?.setAttribute('tabindex', '-1'); target?.focus({ preventScroll: true });
    }));

    // Keyboard shortcuts (ignored while typing): "/" focuses Ask, "v" plays the voice alert
    addEventListener('keydown', (e) => {
      if (/input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === '/') { e.preventDefault(); $('#ask-input').focus(); }
      if (e.key.toLowerCase() === 'v') $('#play-voice').click();
      if (e.key.toLowerCase() === 'm') Alarm.silence();               // "m" mutes the current alarm
    });

    // °C / °F toggle: remembered between visits, re-renders everything that shows a temperature
    const unitBtn = $('#unit-toggle');
    const syncUnit = () => { unitBtn.textContent = `Show °${unit.sym === 'F' ? 'C' : 'F'}`; };
    syncUnit();
    unitBtn.addEventListener('click', () => {
      unit.sym = unit.sym === 'F' ? 'C' : 'F';
      try { localStorage.setItem('forge-unit', unit.sym); } catch { /* storage blocked */ }
      syncUnit(); dispatchEvent(new Event('forge-unit')); Incidents.render();
      if (store.last) { Metrics.render(store.last, store.analysis); Brief.render(store.last, store.analysis); Predictor.render(store.pred); }
      Chart.draw();
    });

    // Demo controls: simulated mode only
    const demo = $('.demo');
    if (!simulated) { demo.hidden = true; return; }
    const faultBtn = $('#demo-fault'), presenceBtn = $('#demo-presence');
    faultBtn.addEventListener('click', () => { source.setFault(true); faultBtn.setAttribute('aria-pressed', true); });
    const driftBtn = $('#demo-drift');
    driftBtn.addEventListener('click', () => { const on = driftBtn.getAttribute('aria-pressed') !== 'true'; source.setDrift(on); driftBtn.setAttribute('aria-pressed', on); });
    $('#demo-reset').addEventListener('click', () => { source.setFault(false); source.setDrift(false); faultBtn.setAttribute('aria-pressed', false); driftBtn.setAttribute('aria-pressed', false); });
    $('#demo-day').addEventListener('click', () => Streak.shiftDay());
    presenceBtn.addEventListener('click', () => { source.setPresence(!source.presence); presenceBtn.setAttribute('aria-pressed', source.presence); });

    // Manual simulation: set temperature and frequency by hand (simulated mode only)
    $('#manual').hidden = false;
    const inT = $('#in-temp'), inV = $('#in-vib'), modeBtns = $$('.seg__btn'), presets = $$('.preset');
    const show = () => { $('#out-temp').textContent = fmtT(+inT.value); $('#out-vib').textContent = (+inV.value).toFixed(1) + '× baseline'; };
    const apply = () => { source.manual.temp = +inT.value; source.manual.vib = +inV.value; show(); if (source.manual.on) source.pushNow(); };
    const setManual = (on) => {
      source.manual.on = on;
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', (b.dataset.mode === 'manual') === on));
      [inT, inV, ...presets].forEach((el) => { el.disabled = !on; });
      $('#manual').dataset.mode = on ? 'manual' : 'auto';
      if (on) {                                           // start from the values currently on screen
        if (store.last) { inT.value = clamp(store.last.temp, 30, 80).toFixed(1); inV.value = clamp(store.last.vibRatio, 0.3, 5).toFixed(1); }
        apply();
      }
    };
    modeBtns.forEach((b) => b.addEventListener('click', () => setManual(b.dataset.mode === 'manual')));
    inT.addEventListener('input', apply); inV.addEventListener('input', apply);
    presets.forEach((p) => p.addEventListener('click', () => { inT.value = p.dataset.temp; inV.value = p.dataset.vib; apply(); }));
    addEventListener('forge-unit', show);
    setManual(false); show();
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
