<p align="center">
  <img src="images/banner.png" alt="RetroFit Bot – clip-on remote monitoring for any machine" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TRL-5%20%C2%B7%20demonstrated-f59e0b" alt="TRL-5 demonstrated">
  <img src="https://img.shields.io/badge/board-ESP32-0e4c4c" alt="ESP32">
  <img src="https://img.shields.io/badge/server-Python%203%20%C2%B7%20no%20installs-3776ab" alt="Python 3">
  <img src="https://img.shields.io/badge/FUSION%2024%20hrs%20Hackathon-KPRIET%202026-2dd4bf" alt="FUSION 24 hrs Hackathon, KPRIET">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license">
</p>

# RetroFit Bot 🤖

**A low-cost robot companion that clips onto any existing machine and lets engineers monitor it remotely.**
It listens to the machine's sound frequency, checks its temperature and notices people nearby. It then shows the machine's health as a robot face, a voice alert and a live web dashboard.

> **Problem statement:** *Engineers cannot monitor machines remotely.*
>
> **Team 114-INNOVEX** · KPR Institute of Engineering and Technology (KPRIET), Coimbatore · FUSION 24 hrs Hackathon, December 2026

---

## Contents

- [Demo](#demo)
- [The idea in one minute](#the-idea-in-one-minute)
- [What does RETRO mean?](#what-does-retro-mean)
- [Features](#features)
- [How it works](#how-it-works)
- [Hardware](#hardware)
- [Software](#software)
- [Quick start](#quick-start)
- [Project maturity: TRL evidence](#project-maturity-trl-evidence)
- [Results](#results)
- [Known limitations](#known-limitations)
- [Future scope](#future-scope)
- [Repository structure](#repository-structure)
- [Team 114-INNOVEX](#team-114-innovex)
- [Reports](#reports)
- [License](#license)

---

## Demo

[![Watch the 2-minute demo video](images/demo-video-thumbnail.jpg)](demo/RetroFit_Bot_Demo.mp4)

**▶ [Watch the demo video (2 min, MP4)](demo/RetroFit_Bot_Demo.mp4)**. It covers the problem, the hardware, how it works, a live software demo and the FUSION hackathon.

![Dashboard and phone face reacting to a developing machine fault](images/demo-preview.gif)

*Normal → frequency shift (warning) → overheating (critical) → fixed (normal). The live part of the video uses `server/simulate_bot.py`, which sends the same data the real bot sends. The script for filming the physical bot is in [demo/](demo/).*

---

## The idea in one minute

| | |
|---|---|
| **Problem** | Most machines in factories, pump stations and workshops are old. They have no sensors and no internet. Faults such as worn bearings, loose parts and overheating are noticed only after a breakdown, and an engineer has to walk to every machine to check it. |
| **Our solution** | **RetroFit Bot** clips onto the machine with no wiring into it and no changes to it. It **learns that machine's normal** sound frequency and temperature in 6 seconds, compares every second, and alerts engineers anywhere. |
| **What the engineer sees** | A green / blue / yellow / red **robot face**, **voice alerts**, and a **live dashboard** with health score, time-to-failure trend, incident analysis and maintenance log. |
| **Cost** | About **₹1,000–1,500** in parts. |

---

## What does RETRO mean?

> [!IMPORTANT]
> ### RETRO = RETROFIT = *it can easily adapt to various machines.*
> To **retrofit** means to add new technology to something that already exists. RetroFit Bot adds remote monitoring to machines that were **never designed for it**, without opening, rewiring or replacing them. The same bot can move from a pump to a motor, a compressor, a lathe or a fan.

**How RETRO works inside our project:**

| Design choice | What the bot does | Why it makes the bot adapt to any machine |
|---|---|---|
| **Self-learning "normal"** | At switch-on it listens and measures for **6 seconds** and stores this machine's own normal frequency, loudness and temperature. | Every machine sounds different. No fixed settings are needed, because the bot learns each machine itself. |
| **Compare, not fixed limits** | Alerts when readings move **away from the learned normal** (frequency shift ≥ 50 %, temperature ≥ +4 °C). | The same rules work for a quiet fan or a loud pump. |
| **Non-contact sensing** | Microphone, ultrasonic and air-temperature sensors measure **from outside** the machine. | No drilling, no wiring into the machine, no warranty problems. |
| **Wireless reporting** | Sends its data over **Wi-Fi every second**. | No cables across the factory floor. |
| **A retro face** | Friendly old-school robot face on the LCD, the phone and the "Retro Kid" dashboard. | Anyone can read the machine's condition at a glance, with no training. |

---

## Features

- 🎤 **Hears the machine.** An FFT finds the machine's main sound **frequency** (Hz). A big shift from normal is an early sign of a mechanical fault.
- 🌡️ **Checks temperature.** Warning at **+4 °C**, critical at **+8 °C** above the learned normal.
- 🧍 **Notices people.** The ultrasonic sensor detects someone within **50 cm**, greets them and warns them if the machine is unsafe. It uses no camera, so it records no faces.
- 😊 **Robot face in 4 moods.** Green = normal · Blue = person near · Yellow = warning · Red = critical. It is shown on the **2.4" LCD**, on **any phone** and on the dashboard.
- 💡 **RGB status LED** on the bot itself.
- 🔊 **Voice alerts**, for example *"Critical alert. High temperature detected on machine one."*
- 📊 **Retro Kid dashboard** with live temperature and frequency, health score (0–100), time-to-failure forecast, safety streak, sensor graph, AI condition brief, incident analysis, maintenance schedule and log, and an "Ask the machine" box.
- 🎛️ **Manual control page** to trigger warning, critical and person-near safely during demos.
- 🧪 **Simulator.** Run the whole system **without hardware** (`simulate_bot.py`).
- 📦 **No installs on the laptop.** The server uses only the Python 3 standard library.

---

## How it works

![System architecture](images/architecture.png)

![Workflow from switch-on to alert](images/workflow.png)

1. **Clip on** the bot near the machine and switch it on.
2. **Learn** (6 s, LED white): the bot stores the machine's normal frequency, loudness and temperature.
3. **Measure** every second: sound (FFT), temperature, distance.
4. **Compare** with the learned normal.
5. **Decide**: Normal, Warning or Critical, plus Person near.
6. **Alert**: LED, robot face, voice and dashboard, all showing the same decision.

**When does the bot raise an alert?**

| Reading | 🟢 Normal | 🟡 Warning | 🔴 Critical |
|---|---|---|---|
| Sound frequency | close to learned normal | shifted **≥ 50 %** | shifted **≥ 100 %** |
| Loudness | close to learned normal | **2×** louder | **3×** louder |
| Temperature | close to learned normal | **+4 °C** | **+8 °C** |
| Person distance | — | under **50 cm** → 🔵 blue face + greeting | — |

*Example: if the machine normally hums at 200 Hz, the bot warns at about 300 Hz and goes critical at about 400 Hz.*

![The four moods of the phone face](images/phone-face-states.png)

More detail: [docs/how-it-works.md](docs/how-it-works.md)

---

## Hardware

| Part | Model | Job |
|---|---|---|
| RetroFit Bot brain | ESP32 DevKit (30-pin, Wi-Fi) | reads sensors, learns, decides, sends data |
| Microphone | INMP441 (I2S digital) | machine sound → frequency (FFT) and loudness |
| Temperature | DHT11 | temperature near the machine |
| Distance | HC-SR04 ultrasonic (+ 1 kΩ / 2 kΩ divider) | person within 50 cm |
| Status light | RGB LED + 3 × 220 Ω | green / blue / yellow / red |
| Robot face | 2.4" ILI9341 TFT shield (8-bit) **and/or** any phone | animated face |
| Dashboard + voice | laptop (+ Bluetooth speaker) | server, dashboard, voice |

![Wiring diagram](images/wiring.png)

Full parts list, pin table and safety notes: [docs/hardware-setup.md](docs/hardware-setup.md)

---

## Software

| Part | File | What it does |
|---|---|---|
| Bot firmware (event version) | [`firmware/RetroFitBot_full`](firmware/RetroFitBot_full/RetroFitBot_full.ino) | sensors + FFT + decisions + LED + Wi-Fi |
| LCD face + dashboard sync | [`firmware/RetroBot_Face_Sim`](firmware/RetroBot_Face_Sim/RetroBot_Face_Sim.ino) | robot face on the 2.4" LCD that follows the dashboard state |
| LCD face animation | [`firmware/RetroBot_Face`](firmware/RetroBot_Face/RetroBot_Face.ino) | stand-alone blinking / looking / happy face |
| Module tests | [`firmware/tests`](firmware/tests/) | one sketch per part (partial prototype) |
| Laptop server | [`server/RetroFitBot_server.py`](server/RetroFitBot_server.py) | receives data, alerts, voice, phone face, control page |
| Retro Kid dashboard | [`server/retro-kid`](server/retro-kid/) | the full web dashboard |
| Simulator | [`server/simulate_bot.py`](server/simulate_bot.py) | pretends to be the bot (no hardware) |
| FFT check | [`tools/fft_check`](tools/fft_check/) | proves the frequency maths on a PC |

Setup steps: [docs/software-setup.md](docs/software-setup.md)

---

## Quick start

### Option A: try it without hardware (about 2 minutes)

You only need **Python 3**. Nothing else to install.

```bash
cd server
python RetroFitBot_server.py              # window 1: starts the server and opens the browser
python simulate_bot.py --demo             # window 2: a pretend bot plays a fault story
```

1. In the browser (`http://localhost:8000`) choose **Live ESP32**, leave the address **empty**, press **Test connection**, then **Enter dashboard**.
2. Phone face: open `http://<laptop-ip>:8000/face` on a phone on the same Wi-Fi. The server prints the exact address.
3. Manual control: `http://localhost:8000/control` (temperature, frequency, person near).

### Option B: with the real bot

1. Wire the parts as in [docs/hardware-setup.md](docs/hardware-setup.md).
2. Arduino IDE → board **ESP32 Dev Module**, esp32 core **2.0.17** ([why](docs/software-setup.md)).
3. Open `firmware/RetroFitBot_full`, type your **2.4 GHz** hotspot name, password and the server address, then upload. Unplug the GPIO 12 wire while uploading.
4. Start the server (`python RetroFitBot_server.py`). The LED goes **purple → white → green**, and the dashboard shows the live data.

---

## Project maturity: TRL evidence

![TRL journey](images/trl-journey.png)

| Level | Requirement | Our evidence | Status |
|---|---|---|---|
| **4-1 · TRL-1** Started | Idea and concept documentation + GitHub README | [Idea & concept](docs/01-idea-and-concept.md) · this README | ✅ |
| **4-2 · TRL-2** In progress | Partial prototype + GitHub README | [Partial prototype](docs/02-partial-prototype.md) · [module test sketches](firmware/tests/) | ✅ |
| **4-3 · TRL-3** Substantially complete | Working prototype + basic report + GitHub README | [Working prototype](docs/03-working-prototype.md) · [illustrated report (PDF)](report/RetroFit_Bot_Final_Report_114-INNOVEX.pdf) | ✅ |
| **4-4 · TRL-4** Complete | Full prototype + docs, demo video, presented + report + GitHub README | [Complete prototype](docs/04-complete-prototype.md) · [all docs](docs/) · [demo video](demo/RetroFit_Bot_Demo.mp4) · [project report (PDF)](report/RetroFit_Bot_Project_Report_114-INNOVEX.pdf) | ✅ |
| **4-5 · TRL-5** | Complete + demonstrated at a college event + report uploaded in the portal | [Demonstration at FUSION 24 hrs Hackathon, KPRIET](docs/05-demonstration-fusion.md) · report uploaded to the portal on **__ / __ / 2026** | ✅ demonstrated |

---

## Results

| Test | Result |
|---|---|
| Wi-Fi link: bot → laptop every 1 s | ✅ dashboard shows "ESP32 connected" |
| Person detection (HC-SR04) | ✅ blue face and "Engineer detected" at 0.1–0.3 m |
| Temperature alert (35 °C / 40 °C) | ✅ yellow warning, then red critical with voice |
| Acoustic alert | ✅ an acoustic spike (6.8× baseline, 5 Dec 11:09) raised a critical alert and an incident analysis |
| FFT accuracy (PC test tones 120–2,500 Hz) | ✅ within about 1 Hz ([tools/fft_check](tools/fft_check/)) |
| Face, LED and dashboard agree | ✅ the same decision on every screen |
| Response time | ✅ about 1–2 s from change to alert |

---

## Known limitations

We are listing our honest status, because the next team to work on this should know it.

- **Microphone:** our INMP441 was unreliable on the breadboard. It gave no response at first, and later it did detect an acoustic spike, but we could not verify the frequency with a test tone in time. The FFT code is proven on a PC ([tools/fft_check](tools/fft_check/)), and the frequency part of the demo uses the simulator or the manual control page. Next step: re-test with a soldered module.
- **DHT11:** readings were intermittent, so a manual temperature mode was added for safe demos. Please don't use fire near the sensors.
- **Remote access:** the server runs on a laptop on the same Wi-Fi. Internet access needs cloud hosting (see future scope).
- **"AI condition brief":** this part is rule-based (no machine-learning model yet).
- **Testing:** done on a bench, not yet on an industrial machine.

---

## Future scope

- Cloud dashboard: log in from anywhere on the internet
- SMS / Telegram / WhatsApp alerts to the engineer's phone
- Vibration (accelerometer) and current sensors for more fault types
- Machine learning to predict failures days in advance
- Battery, magnetic clip and a 3D-printed retro robot case
- One dashboard for many bots (each bot sends its own machine ID)

---

## Repository structure

```
RetroFit-Bot/
├── README.md                  ← you are here
├── docs/                      ← TRL-1 … TRL-5 documents, setup guides, troubleshooting
├── firmware/
│   ├── RetroFitBot_full/      ← full sensor firmware (used at FUSION)
│   ├── RetroBot_Face/         ← LCD face animation
│   ├── RetroBot_Face_Sim/     ← LCD face that follows the dashboard (simulated sensors)
│   └── tests/                 ← Test1 … Test5 module tests (partial prototype)
├── server/
│   ├── RetroFitBot_server.py  ← laptop server (Python 3, no installs)
│   ├── simulate_bot.py        ← run everything without hardware
│   └── retro-kid/             ← Retro Kid dashboard (HTML/CSS/JS)
├── tools/fft_check/           ← PC test of the frequency (FFT) maths
├── report/                    ← project reports (PDF + Word)
├── demo/                      ← demo video + recording script
├── images/                    ← photos, screenshots, diagrams
├── CHANGELOG.md               ← version history (TRL stages)
└── LICENSE
```

---

## Team 114-INNOVEX

| Name | Role |
|---|---|
| **Nithish Cheguvera S D** | Team Lead |
| **R. Naveen** | Hardware |
| **N. Mohammed Umar** | Hardware |
| **S. Prannesh** | Software |
| **J. Mithunkumar** | Software |

- **Institution:** KPR Institute of Engineering and Technology (Autonomous), Arasur, Coimbatore 641 407
- **Faculty mentor:** _add name here_
- **Event:** FUSION 24 hrs Hackathon, KPRIET, 4–5 December 2026 ([details](docs/05-demonstration-fusion.md))

## Reports

- [Project report – KPRIET format (PDF)](report/RetroFit_Bot_Project_Report_114-INNOVEX.pdf) · [Word version](report/RetroFit_Bot_Project_Report_114-INNOVEX.docx)
- [Illustrated final report (PDF)](report/RetroFit_Bot_Final_Report_114-INNOVEX.pdf)

## License

[MIT](LICENSE). Free to use, change and share with credit.
