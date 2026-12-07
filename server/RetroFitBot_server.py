# RetroFit Bot - laptop server + remote dashboard          (Team 114-INNOVEX, KPRIET)
# No installs needed (Python 3 standard library only). Run:  python RetroFitBot_server.py
# No hardware? In a second window run:  python simulate_bot.py --demo
import json, threading, time, subprocess, socket, sys, queue, webbrowser, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from collections import deque

PORT = 8000
HERE = os.path.dirname(os.path.abspath(__file__))
TEAM_UI = os.path.join(HERE, "retro-kid")          # your team's Retro Kid dashboard folder
USE_TEAM_UI = os.path.isdir(TEAM_UI)
# The Retro Kid dashboard speaks alerts itself, so the server stays quiet then (no double voices).
AUTO_SPEAK = not USE_TEAM_UI
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
         ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json"}

latest = {}
history = deque(maxlen=120)     # about 2 minutes of readings
events = deque(maxlen=40)
last_seen = 0.0
last_state = "NORMAL"
last_near = False
last_spoken = {}
lock = threading.Lock()
speech_q = queue.Queue()
manual_temp = None          # set from the /control page (None = use the real sensor)
MANUAL_NORMAL = 30.0        # normal temperature used in manual mode (warning +4, critical +8)
manual_near = None          # True/False from the /control page (None = real distance sensor)
manual_freq = None          # set from the /control page (None = use the real microphone)
MANUAL_NORMAL_FREQ = 200.0  # normal frequency in manual mode (warning 300 Hz, critical 400 Hz)
LEVEL = {"NORMAL": 0, "WARNING": 1, "CRITICAL": 2}
NAME = {0: "NORMAL", 1: "WARNING", 2: "CRITICAL"}


# ---------------- voice (plays on the laptop speaker / Bluetooth speaker) ----------------
def speech_worker():
    while True:
        text = speech_q.get()
        print("  [BOT SAYS] " + text)
        if sys.platform != "win32":
            continue
        safe = text.replace("'", "''")
        cmd = ("Add-Type -AssemblyName System.Speech; "
               "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
               "$s.Rate = 0; $s.Speak('" + safe + "')")
        try:
            subprocess.run(["powershell", "-NoProfile", "-Command", cmd], timeout=40,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except Exception as e:
            print("  Speech error:", e)


def say(text, key=None, cooldown=20):
    now = time.time()
    if key and not AUTO_SPEAK:
        return
    if key:
        if now - last_spoken.get(key, 0) < cooldown:
            return
        last_spoken[key] = now
    speech_q.put(text)


def add_event(level, text):
    events.appendleft({"t": time.strftime("%H:%M:%S"), "level": level, "text": text})


def reason_text(d):
    parts = []
    if d.get("freqAlert"):
        parts.append("abnormal frequency")
    if d.get("soundAlert"):
        parts.append("abnormal sound level")
    if d.get("tempAlert"):
        parts.append("high temperature")
    return " and ".join(parts) if parts else "abnormal reading"


def handle_data(d):
    global last_seen, last_state, last_near
    with lock:
        now = time.time()
        if manual_temp is not None or manual_freq is not None:
            bot_level = LEVEL.get(d.get("state", "NORMAL"), 0)
            if manual_freq is not None:
                nf = MANUAL_NORMAL_FREQ
                f = float(manual_freq)
                fi = 1 + 2 * abs(f - nf) / nf
                fs = 2 if fi >= 3 else 1 if fi >= 2 else 0
                d["freq"] = f
                d["normalFreq"] = nf
                d["tonal"] = True
                d["index"] = round(fi, 2)
                d["freqAlert"] = fs > 0
                d["soundAlert"] = False
                d["manualFreq"] = True
            else:
                fs = bot_level if (d.get("soundAlert") or d.get("freqAlert")) else 0
            if manual_temp is not None:
                normal = MANUAL_NORMAL
                t = float(manual_temp)
                ts = 2 if t >= normal + 8 else 1 if t >= normal + 4 else 0
                d["temp"] = t
                d["normalTemp"] = normal
                d["tempAlert"] = ts > 0
                d["manualTemp"] = True
            else:
                ts = bot_level if d.get("tempAlert") else 0
            d["state"] = NAME[max(fs, ts)]
        if manual_near is not None:
            d["near"] = manual_near
            d["cm"] = 20 if manual_near else 200
        if now - last_seen > 5:
            add_event("info", "RetroFit Bot connected")
            say("RetroFit Bot is online.", "online", 30)
        d["time"] = time.strftime("%H:%M:%S")
        latest.clear()
        latest.update(d)
        history.append({"t": d["time"], "ratio": d.get("index") or d.get("ratio") or 0, "temp": d.get("temp")})
        last_seen = now

        state = d.get("state", "NORMAL")
        near = bool(d.get("near"))
        why = reason_text(d)
        if state != last_state:
            if state == "CRITICAL":
                add_event("critical", "CRITICAL - " + why + " detected")
                say("Critical alert. " + why.capitalize() + " detected on machine one. Please check the machine immediately.", "crit", 15)
            elif state == "WARNING":
                add_event("warning", "WARNING - " + why + " detected")
                say("Warning. " + why.capitalize() + " detected on machine one.", "warn", 15)
            elif state == "NORMAL" and last_state in ("WARNING", "CRITICAL"):
                add_event("normal", "Machine back to normal")
                say("Machine one is back to normal.", "normal", 10)
            last_state = state
        if near and not last_near:
            add_event("info", "Person detected near the machine")
            if state == "NORMAL":
                say("Hello. I am RetroFit Bot. The machine is running normally.", "greet", 30)
            else:
                say("Careful. The machine is in " + state.lower() + " state. " + why.capitalize() + " detected.", "greet", 30)
        last_near = near


def status_sentence():
    with lock:
        d = dict(latest)
        online = time.time() - last_seen < 5
    if not online:
        return "I cannot reach RetroFit Bot right now. Please check its power and WiFi."
    s = "Machine one is " + str(d.get("state", "unknown")).lower() + ". "
    if d.get("tonal") and d.get("freq"):
        s += "Main frequency is " + format(float(d["freq"]), ".0f") + " hertz"
        if d.get("normalFreq"):
            s += ", normal is " + format(float(d["normalFreq"]), ".0f") + " hertz"
        s += ". "
    s += "Sound level is " + format(float(d.get("ratio") or 0), ".1f") + " times normal. "
    if d.get("temp") is not None:
        s += "Temperature is " + format(float(d["temp"]), ".0f") + " degrees. "
    if d.get("state") in ("WARNING", "CRITICAL"):
        s += reason_text(d).capitalize() + " detected."
    return s


# ---------------- web server ----------------
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, body, ctype="application/json"):
        b = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def _body(self):
        n = int(self.headers.get("Content-Length", 0) or 0)
        raw = self.rfile.read(n) if n else b"{}"
        try:
            return json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            return {}

    def _static(self, path):
        rel = path.split("?")[0].split("#")[0].lstrip("/")
        full = os.path.normpath(os.path.join(TEAM_UI, rel))
        if not full.startswith(TEAM_UI + os.sep) or not os.path.isfile(full):
            return False
        with open(full, "rb") as f:
            self._send(200, f.read(), TYPES.get(os.path.splitext(full)[1].lower(), "application/octet-stream"))
        return True

    def do_GET(self):
        if self.path == "/" and USE_TEAM_UI:
            self.send_response(302)
            self.send_header("Location", "/lobby.html")
            self.end_headers()
        elif self.path.split("?")[0] == "/control":
            self._send(200, CONTROL_PAGE, "text/html; charset=utf-8")
        elif self.path.startswith("/api/manual"):
            self._send(200, json.dumps({"manual_temp": manual_temp, "normal": MANUAL_NORMAL,
                                        "manual_freq": manual_freq, "normal_freq": MANUAL_NORMAL_FREQ,
                                        "manual_near": manual_near}))
        elif self.path.split("?")[0] == "/face":
            self._send(200, FACE_PAGE, "text/html; charset=utf-8")
        elif self.path in ("/", "/simple"):
            self._send(200, DASHBOARD, "text/html; charset=utf-8")
        elif self.path.startswith("/api/latest"):
            with lock:
                out = {"online": time.time() - last_seen < 5, "latest": dict(latest),
                       "history": list(history), "events": list(events)}
            self._send(200, json.dumps(out))
        elif USE_TEAM_UI and self._static(self.path):
            pass
        else:
            self._send(404, '{"error":"not found"}')

    def do_POST(self):
        global manual_temp, manual_freq, manual_near
        if self.path == "/manual-near":
            v = self._body().get("near")
            manual_near = None if v is None else bool(v)
            print("  Manual person-near:", manual_near)
            self._send(200, json.dumps({"manual_near": manual_near}))
        elif self.path == "/manual-freq":
            v = self._body().get("freq")
            try:
                manual_freq = None if v is None else max(20.0, min(5000.0, float(v)))
            except (TypeError, ValueError):
                manual_freq = None
            print("  Manual frequency:", "OFF (real microphone)" if manual_freq is None else str(manual_freq) + " Hz")
            self._send(200, json.dumps({"manual_freq": manual_freq}))
        elif self.path == "/manual-temp":
            v = self._body().get("temp")
            try:
                manual_temp = None if v is None else max(-10.0, min(120.0, float(v)))
            except (TypeError, ValueError):
                manual_temp = None
            print("  Manual temperature:", "OFF (real sensor)" if manual_temp is None else str(manual_temp) + " C")
            self._send(200, json.dumps({"manual_temp": manual_temp}))
        elif self.path == "/data":
            handle_data(self._body())
            with lock:
                self._send(200, json.dumps({"ok": True, "state": latest.get("state", "NORMAL"), "near": bool(latest.get("near"))}))
        elif self.path == "/speak":
            t = str(self._body().get("text", ""))[:200]
            if t:
                say(t)
            self._send(200, '{"ok":true}')
        elif self.path == "/speak-status":
            say(status_sentence())
            self._send(200, '{"ok":true}')
        else:
            self._send(404, '{"error":"not found"}')


DASHBOARD = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>RetroFit Bot - Remote Monitor</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--iv:#F7F4EB;--pale:#E3EADB;--pale2:#CCDAC3;--mid:#7E9A7A;--forest:#4F6B57;--deep:#2C4234;--ink:#22332A;
--ok:#4F8A5B;--warn:#D9A13B;--crit:#C8553D;--near:#4A7FB0}
*{box-sizing:border-box}
body{margin:0;font-family:"Segoe UI",Inter,Arial,sans-serif;background:var(--iv);color:var(--ink)}
header{display:flex;align-items:center;justify-content:space-between;padding:18px 28px;background:var(--deep);color:var(--iv)}
header h1{margin:0;font-size:24px;font-weight:600;letter-spacing:.3px}
header .sub{font-size:13px;opacity:.75;margin-top:2px}
.pill{padding:7px 16px;border-radius:999px;font-size:13px;font-weight:600;background:#6b7a70;color:#fff}
.pill.on{background:var(--ok)} .pill.off{background:var(--crit)}
main{display:grid;grid-template-columns:340px 1fr;gap:20px;padding:22px 28px;max-width:1300px;margin:0 auto}
.card{background:#fff;border:1px solid var(--pale2);border-radius:14px;padding:18px}
.face-card{display:flex;flex-direction:column;align-items:center;gap:14px}
#bubble{background:var(--pale);border-radius:12px;padding:12px 16px;font-size:15px;text-align:center;min-height:48px;width:100%}
.state{font-size:34px;font-weight:700;letter-spacing:1px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.label{font-size:12px;text-transform:uppercase;letter-spacing:1px;color:var(--forest);font-weight:600}
.big{font-size:34px;font-weight:700;margin-top:6px}
.small{font-size:13px;color:#5d6b62;margin-top:4px}
.right{display:flex;flex-direction:column;gap:16px}
canvas{width:100%;height:220px;display:block;margin-top:8px}
#events{list-style:none;margin:8px 0 0;padding:0;max-height:230px;overflow:auto}
#events li{padding:8px 10px;border-radius:8px;margin-bottom:6px;font-size:14px;background:var(--iv)}
#events li.critical{background:#F6DDD7} #events li.warning{background:#F7EBCF} #events li.normal{background:#DDEBDD}
button{background:var(--forest);color:#fff;border:0;border-radius:10px;padding:10px 14px;font-size:14px;cursor:pointer}
button:hover{background:var(--deep)}
.row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.eye{transform-box:fill-box;transform-origin:center;animation:blink 4s infinite}
@media(max-width:900px){main{grid-template-columns:1fr}.grid3{grid-template-columns:1fr}}
</style></head><body>
<header>
  <div><h1>RetroFit Bot</h1><div class="sub">Remote machine monitor &middot; Machine 1</div></div>
  <span id="online" class="pill">Waiting for bot...</span>
</header>
<main>
  <section class="card face-card">
    <svg viewBox="0 0 240 190" width="270" aria-label="RetroFit Bot face">
      <rect x="10" y="10" width="220" height="170" rx="28" fill="#2C4234"/>
      <rect x="24" y="24" width="192" height="142" rx="18" fill="#17241C"/>
      <rect id="eyeL" class="eye" x="62" y="62" width="34" height="38" rx="8" fill="#6b7a70"/>
      <rect id="eyeR" class="eye" x="144" y="62" width="34" height="38" rx="8" fill="#6b7a70"/>
      <path id="mouth" d="M88 134 L152 134" stroke="#6b7a70" stroke-width="8" fill="none" stroke-linecap="round"/>
    </svg>
    <div id="state" class="state">-</div>
    <div id="bubble">Waiting for RetroFit Bot to connect...</div>
    <div class="row">
      <button onclick="post('/speak-status')">&#128266; Speak status</button>
      <button onclick="post('/speak',{text:'Hello! I am RetroFit Bot. Speaker test complete.'})">Test speaker</button>
    </div>
  </section>
  <section class="right">
    <div class="grid3">
      <div class="card"><div class="label">Frequency</div><div class="big" id="ratio">-</div><div class="small" id="soundRaw">normal -</div></div>
      <div class="card"><div class="label">Temperature</div><div class="big" id="temp">-</div><div class="small" id="tempNorm">normal -</div></div>
      <div class="card"><div class="label">Person near</div><div class="big" id="near">-</div><div class="small" id="dist">distance -</div></div>
    </div>
    <div class="card"><div class="label">Acoustic index: frequency shift or loudness vs normal (last 2 minutes)</div><canvas id="chart"></canvas></div>
    <div class="card"><div class="label">Alerts</div><ul id="events"><li>No alerts yet</li></ul></div>
  </section>
</main>
<script>
const C={NORMAL:'#4F8A5B',WARNING:'#D9A13B',CRITICAL:'#C8553D',NEAR:'#4A7FB0',OFF:'#6b7a70'};
const M={happy:'M85 128 Q120 152 155 128',flat:'M88 134 L152 134',sad:'M85 144 Q120 120 155 144'};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function post(url,body){fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});}
function why(d){const a=[];if(d.freqAlert)a.push('abnormal frequency');if(d.soundAlert)a.push('abnormal sound level');if(d.tempAlert)a.push('high temperature');return a.length?a.join(' and ')+' detected.':'';}
function num(v,dp){return (v===null||v===undefined||isNaN(v))?'-':Number(v).toFixed(dp);}
function render(j){
  const on=j.online, d=j.latest||{}, st=d.state||'-';
  $('online').textContent=on?'● Bot online':'● Bot offline';
  $('online').className='pill '+(on?'on':'off');
  let col=C[st]||C.OFF, mouth=M.happy, msg;
  if(!on){col=C.OFF;mouth=M.flat;msg=Object.keys(d).length?'I lost connection. Check my power and WiFi.':'Waiting for RetroFit Bot to connect...';}
  else if(st==='CRITICAL'){mouth=M.sad;msg='Critical! '+why(d)+' Check the machine now.';}
  else if(st==='WARNING'){mouth=M.flat;msg='Warning: '+why(d)+' Keep an eye on it.';}
  else if(d.near){col=C.NEAR;msg='Hello! The machine is running normally.';}
  else msg='All good. Frequency and temperature are normal.';
  $('eyeL').setAttribute('fill',col);$('eyeR').setAttribute('fill',col);
  $('mouth').setAttribute('stroke',col);$('mouth').setAttribute('d',mouth);
  $('state').textContent=on?st:'OFFLINE';$('state').style.color=col;$('bubble').textContent=msg;
  $('ratio').textContent=(d.tonal&&d.freq>0)?Math.round(d.freq)+' Hz':(d.ratio!=null?'no tone':'-');
  $('soundRaw').textContent='normal '+(d.normalFreq>0?Math.round(d.normalFreq)+' Hz':'-')+' · loudness '+num(d.ratio,1)+'×';
  $('temp').textContent=d.temp!=null?num(d.temp,1)+' °C':'-';
  $('tempNorm').textContent=d.normalTemp!=null?'normal '+num(d.normalTemp,1)+' °C':(Object.keys(d).length?'sensor not found':'normal -');
  $('near').textContent=d.near===undefined?'-':(d.near?'Yes':'No');
  $('dist').textContent='distance '+(d.cm!=null?d.cm:'-')+' cm';
  drawChart(j.history||[]);
  const ev=j.events||[];
  $('events').innerHTML=ev.length?ev.map(e=>'<li class="'+e.level+'"><b>'+e.t+'</b> &mdash; '+esc(e.text)+'</li>').join(''):'<li>No alerts yet</li>';
}
function drawChart(h){
  const c=$('chart'),dpr=window.devicePixelRatio||1,w=c.clientWidth,hh=c.clientHeight;
  c.width=w*dpr;c.height=hh*dpr;const x=c.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,w,hh);
  const p={l:34,r:12,t:12,b:14},vals=h.map(q=>q.ratio||0),maxV=Math.max(4,...vals)*1.1;
  const X=i=>p.l+(w-p.l-p.r)*(h.length<2?0:i/(h.length-1)), Y=v=>hh-p.b-(hh-p.t-p.b)*(v/maxV);
  x.font='11px Segoe UI, Arial';x.fillStyle='#7E9A7A';
  [0,1,2,3].forEach(v=>x.fillText(v+'×',4,Y(v)+4));
  [[2,'#D9A13B','warning'],[3,'#C8553D','critical']].forEach(([v,cl,l])=>{
    x.strokeStyle=cl;x.lineWidth=1.5;x.setLineDash([5,5]);x.beginPath();x.moveTo(p.l,Y(v));x.lineTo(w-p.r,Y(v));x.stroke();
    x.setLineDash([]);x.fillStyle=cl;x.fillText(l,w-p.r-50,Y(v)-5);});
  if(h.length>1){x.strokeStyle='#4F6B57';x.lineWidth=2.5;x.beginPath();
    h.forEach((q,i)=>{const px=X(i),py=Y(q.ratio||0);i?x.lineTo(px,py):x.moveTo(px,py);});x.stroke();}
}
async function poll(){try{const r=await fetch('/api/latest');render(await r.json());}catch(e){$('online').textContent='● Server stopped';$('online').className='pill off';}}
poll();setInterval(poll,1000);
</script></body></html>"""


FACE_PAGE = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>RetroFit Bot face</title>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<style>
html,body{margin:0;height:100%;background:#000;overflow:hidden;font-family:"Segoe UI",Arial,sans-serif;color:#fff;-webkit-user-select:none;user-select:none}
#wrap{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2vh}
svg{width:min(92vw,120vh);height:auto;max-height:78vh}
.eye{transform-box:fill-box;transform-origin:center;animation:blink 4.5s infinite}
@keyframes blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(.08)}}
#line{font-size:min(5vw,4.2vh);letter-spacing:.12em;font-weight:600;text-transform:uppercase}
#sub{font-size:min(3.4vw,2.8vh);opacity:.75;letter-spacing:.05em}
#tap{position:fixed;bottom:1.5vh;width:100%;text-align:center;font-size:12px;opacity:.45}
.pulse{animation:pulse .9s infinite}
@keyframes pulse{50%{opacity:.35}}
</style></head><body>
<div id="wrap">
<svg viewBox="0 0 400 260" aria-label="RetroFit Bot face">
  <rect id="eyeL" class="eye" x="70" y="50" width="90" height="100" rx="22" fill="#555"/>
  <rect id="eyeR" class="eye" x="240" y="50" width="90" height="100" rx="22" fill="#555"/>
  <path id="mouth" d="M140 205 L260 205" stroke="#555" stroke-width="16" fill="none" stroke-linecap="round"/>
</svg>
<div id="line">Connecting…</div><div id="sub">&nbsp;</div>
</div>
<div id="tap">tap the screen for full screen</div>
<script>
const C={NORMAL:'#3BE07A',WARNING:'#FFC83D',CRITICAL:'#FF4B3A',NEAR:'#3EA6FF',OFF:'#555555'};
const M={happy:'M135 190 Q200 240 265 190',flat:'M140 205 L260 205',sad:'M135 225 Q200 175 265 225'};
const $=id=>document.getElementById(id);
let wake=null;
async function full(){try{await document.documentElement.requestFullscreen();}catch(e){}
  try{wake=await navigator.wakeLock.request('screen');}catch(e){} $('tap').style.display='none';}
document.addEventListener('click',full);
function why(d){const a=[];if(d.freqAlert)a.push('frequency');if(d.soundAlert)a.push('sound level');if(d.tempAlert)a.push('temperature');return a.join(' + ');}
function show(col,mouth,line,sub,alarm){
  ['eyeL','eyeR'].forEach(id=>$(id).setAttribute('fill',col));
  $('mouth').setAttribute('stroke',col);$('mouth').setAttribute('d',mouth);
  $('line').textContent=line;$('line').style.color=col;$('sub').textContent=sub;
  $('line').className=alarm?'pulse':'';
}
async function poll(){
  try{
    const j=await (await fetch('/api/latest',{cache:'no-store'})).json();const d=j.latest||{};
    const extra=[(d.tonal&&d.freq>0)?Math.round(d.freq)+' Hz'+(d.manualFreq?' (manual)':''):'',d.temp!=null?Number(d.temp).toFixed(1)+' \u00B0C'+(d.manualTemp?' (manual)':''):''].filter(Boolean).join('  \u00B7  ');
    if(!j.online) show(C.OFF,M.flat,'Bot offline','check power and WiFi',false);
    else if(d.state==='CRITICAL') show(C.CRITICAL,M.sad,'Critical: '+why(d),extra,true);
    else if(d.state==='WARNING') show(C.WARNING,M.flat,'Warning: '+why(d),extra,false);
    else if(d.near) show(C.NEAR,M.happy,'Hello! Machine is normal',extra,false);
    else show(C.NORMAL,M.happy,'Machine normal',extra,false);
  }catch(e){show(C.OFF,M.flat,'No server','is the laptop server running?',false);}
}
poll();setInterval(poll,1000);
</script></body></html>"""


CONTROL_PAGE = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>RetroFit Bot - manual control</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{margin:0;font-family:"Segoe UI",Arial,sans-serif;background:#F7F4EB;color:#22332A}
header{background:#2C4234;color:#F7F4EB;padding:16px 24px;font-size:20px;font-weight:600}
main{max-width:640px;margin:24px auto;padding:0 20px}
.card{background:#fff;border:1px solid #CCDAC3;border-radius:14px;padding:22px;margin-bottom:16px}
.big{font-size:56px;font-weight:700;text-align:center}
.mode{text-align:center;font-size:14px;color:#4F6B57;margin-top:4px}
input[type=range]{width:100%;margin:18px 0 6px}
.row{display:flex;gap:10px;flex-wrap:wrap}
button{flex:1;min-width:120px;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:600;cursor:pointer;color:#fff}
.n{background:#4F8A5B}.w{background:#D9A13B}.c{background:#C8553D}.o{background:#6b7a70}
.scale{display:flex;justify-content:space-between;font-size:12px;color:#5d6b62}
p.note{font-size:13px;color:#5d6b62}
</style></head><body>
<header>RetroFit Bot &middot; Manual control</header>
<main>
 <div class="card">
  <div class="big" id="val">--</div>
  <div class="mode" id="mode">loading...</div>
  <input type="range" id="slider" min="20" max="50" step="0.5" value="30">
  <div class="scale"><span>20 &deg;C</span><span>normal 30</span><span>warning 34</span><span>critical 38</span><span>50 &deg;C</span></div>
 </div>
 <div class="card row">
  <button class="n" onclick="setT(30)">Normal 30 &deg;C</button>
  <button class="w" onclick="setT(35)">Warning 35 &deg;C</button>
  <button class="c" onclick="setT(40)">Critical 40 &deg;C</button>
  <button class="o" onclick="setT(null)">Off (real sensor)</button>
 </div>
 <h3 style="margin:24px 0 8px">Person near</h3>
 <div class="card row">
  <button class="c" style="background:#3B82F6" onclick="setN(true)">Person NEAR</button>
  <button class="n" onclick="setN(false)">Person away</button>
  <button class="o" onclick="setN(null)">Off (sensor)</button>
 </div>
 <h3 style="margin:24px 0 8px">Frequency</h3>
 <div class="card">
  <div class="big" id="fval">--</div>
  <div class="mode" id="fmode">loading...</div>
  <input type="range" id="fslider" min="100" max="500" step="10" value="200">
  <div class="scale"><span>100 Hz</span><span>normal 200</span><span>warning 300</span><span>critical 400</span><span>500 Hz</span></div>
 </div>
 <div class="card row">
  <button class="n" onclick="setF(200)">Normal 200 Hz</button>
  <button class="w" onclick="setF(310)">Warning 310 Hz</button>
  <button class="c" onclick="setF(420)">Critical 420 Hz</button>
  <button class="o" onclick="setF(null)">Off (real mic)</button>
 </div>
 <p class="note">Manual mode replaces the temperature sensor reading. Frequency, distance and both dashboards keep working as normal.
 Warning starts at 34 &deg;C and critical at 38 &deg;C. The bot must be online for the change to show.</p>
</main>
<script>
const $=id=>document.getElementById(id);
function show(t){ if(t===null){$('val').textContent='OFF';$('mode').textContent='Using the real temperature sensor';}
  else{$('val').textContent=Number(t).toFixed(1)+' °C';$('mode').textContent='Manual temperature ON';$('slider').value=t;} }
async function setT(t){ const r=await fetch('/manual-temp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({temp:t})}); show((await r.json()).manual_temp); }
$('slider').addEventListener('input',e=>{$('val').textContent=Number(e.target.value).toFixed(1)+' °C';});
$('slider').addEventListener('change',e=>setT(Number(e.target.value)));
async function setN(v){ await fetch('/manual-near',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({near:v})}); }
function showF(f){ if(f===null){$('fval').textContent='OFF';$('fmode').textContent='Using the real microphone';}
  else{$('fval').textContent=Math.round(f)+' Hz';$('fmode').textContent='Manual frequency ON';$('fslider').value=f;} }
async function setF(f){ const r=await fetch('/manual-freq',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({freq:f})}); showF((await r.json()).manual_freq); }
$('fslider').addEventListener('input',e=>{$('fval').textContent=e.target.value+' Hz';});
$('fslider').addEventListener('change',e=>setF(Number(e.target.value)));
fetch('/api/manual').then(r=>r.json()).then(j=>{show(j.manual_temp);showF(j.manual_freq);});
</script></body></html>"""


def local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    ip = local_ip()
    threading.Thread(target=speech_worker, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("=" * 60)
    print("  RetroFit Bot server is RUNNING")
    print("")
    print("  1) Put this line in the ESP32 code (SERVER):")
    print("       http://" + ip + ":" + str(PORT) + "/data")
    print("")
    if USE_TEAM_UI:
        print("  2) Dashboard: http://localhost:" + str(PORT) + "   (Retro Kid)")
        print("     Choose 'Live ESP32', leave the address EMPTY, press Enter.")
        print("     Simple backup dashboard: http://localhost:" + str(PORT) + "/simple")
    else:
        print("  2) Dashboard: http://localhost:" + str(PORT))
    print("")
    print("  3) PHONE FACE (phone on the same hotspot): http://" + ip + ":" + str(PORT) + "/face")
    print("  4) MANUAL CONTROL (temperature, frequency, person near): http://localhost:" + str(PORT) + "/control")
    print("  5) No hardware? Run in a second window:  python simulate_bot.py --demo")
    print("")
    print("  Keep this window open. Press Ctrl+C to stop.")
    print("=" * 60)
    if "--no-browser" not in sys.argv:
        try:
            webbrowser.open("http://localhost:" + str(PORT))
        except Exception:
            pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")
