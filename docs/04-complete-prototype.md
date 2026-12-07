# TRL-4 · Complete Prototype, Documentation, Demo Video and Report

**Stage:** Complete · full system demonstrated at the **Stage 3 – Final Demo**, FUSION 24 hrs Hackathon, 5 December 2026. Improved after the event (LCD face) on 6 December 2026.

[← TRL-3 Working prototype](03-working-prototype.md) · [README](../README.md) · Next: [TRL-5 Demonstration →](05-demonstration-fusion.md)

---

## 1. The complete system

| Part | What it does | Where |
|---|---|---|
| **Bot firmware** | learns normal, FFT frequency, temperature, distance, LED, Wi-Fi | [`firmware/RetroFitBot_full`](../firmware/RetroFitBot_full/RetroFitBot_full.ino) |
| **Laptop server** | receives data, history, alert log, voice, serves every page | [`server/RetroFitBot_server.py`](../server/RetroFitBot_server.py) |
| **Retro Kid dashboard** | the full remote monitoring dashboard (below) | [`server/retro-kid/`](../server/retro-kid/) |
| **Phone robot face** | any phone becomes the bot's face | `http://<laptop-ip>:8000/face` |
| **LCD robot face** | animated face on the 2.4" TFT that follows the dashboard state | [`firmware/RetroBot_Face_Sim`](../firmware/RetroBot_Face_Sim/RetroBot_Face_Sim.ino) |
| **Manual control page** | safely trigger warning / critical / person near | `http://localhost:8000/control` |
| **Simulator** | runs the whole system without hardware | [`server/simulate_bot.py`](../server/simulate_bot.py) |
| **Voice alerts** | spoken warnings through the laptop / Bluetooth speaker | built into the dashboard and the server |

![Working system at FUSION](../images/prototype-at-fusion.jpg)

*The complete system at the FUSION venue: the phone shows the robot face ("Hello! Machine is normal"), and the laptop shows the live Retro Kid dashboard fed by the bot.*

## 2. Retro Kid dashboard

The dashboard was built by our software team and connected to the bot through the laptop server (Live ESP32 mode, which polls `/api/latest` every second).

**Welcome page**: the operator checks in, chooses *Live ESP32* or *Demo simulation*, and sets °C / °F and the alarm sound.

![Dashboard lobby](../images/dashboard-lobby.jpg)

**Machine health overview**: live temperature, frequency analysis, engineer presence, robot face, health score (0–100), time-to-failure forecast and safety streak.

![Dashboard overview – normal](../images/dashboard-overview.jpg)

**The same screen during a critical fault**: red banner, alarmed robot face, health score drops, and "Limit passed" in the time-to-failure card.

![Dashboard overview – critical](../images/dashboard-critical.jpg)

![Critical: AI condition brief and incident analysis](../images/dashboard-critical-brief.jpg)

*Further down the same screen: the condition brief says "Critical: stop and inspect", and the incident analysis records that temperature moved first.*

**Sensor telemetry, AI condition brief and incident analysis**: when the problem started, what moved first, how it unfolded and the likely cause, plus "Ask the machine" questions.

![Telemetry and incident analysis](../images/dashboard-telemetry-incident.jpg)

**Maintenance schedule and log + companion activity**: tasks with due dates, a work log (CSV export) and a timeline of engineer arrivals.

![Maintenance and activity](../images/dashboard-maintenance.jpg)

| Feature | Detail |
|---|---|
| Health score | temperature 35 %, frequency 35 %, trend 15 %, upkeep 15 %, capped by the alert level |
| Time to failure | straight-line forecast from the last 90 s; only when a reading is clearly rising |
| Incident analysis | start time, first signal to move, timeline, probable cause, "copy report" |
| Ask the machine | typed or spoken questions: time to failure, health score, what's due, streak, last incident |
| Alarm + voice | siren at warning / critical (can be muted), the robot speaks alerts and answers |
| Safety streak | time since the last critical alert, with badges |

## 3. Robot faces

**Phone face**: full screen, with colour and expression from the bot's state.

![Phone face moods](../images/phone-face-states.png)

**LCD face (post-event, 6 Dec 2026)**: our first LCD library failed at the hackathon (see [TRL-2](02-partial-prototype.md)). We switched to the **TFT_eSPI** library (ILI9341, 8-bit parallel), and the 2.4" screen now shows an animated retro face with blinking, looking around and happy eyes ([`firmware/RetroBot_Face`](../firmware/RetroBot_Face/RetroBot_Face.ino)).
[`firmware/RetroBot_Face_Sim`](../firmware/RetroBot_Face_Sim/RetroBot_Face_Sim.ino) joins this face to the dashboard. The bot sends readings and the server answers with the state, so the **LCD face always matches the dashboard**:

| State | LCD face |
|---|---|
| Normal | green, open eyes, smile |
| Person near | blue, happy ^ ^ eyes |
| Warning | yellow, half-closed eyes, flat mouth |
| Critical | red, eyes shaking, frown |

![LCD face in four states](../images/lcd-face-states.png)

*Preview drawn with the same shapes and coordinates as the sketch (320 × 240 screen).*

## 4. Manual control page (safe demos)

Heating a machine or holding a flame near the sensors is dangerous. The control page changes the readings **inside the server**, and every screen reacts exactly as it would to a real fault.

![Manual control page](../images/control-page.png)

## 5. Documentation

| Document | Content |
|---|---|
| [Idea & concept (TRL-1)](01-idea-and-concept.md) | problem, users, gap, concept, design decisions, feasibility |
| [Partial prototype (TRL-2)](02-partial-prototype.md) | module tests and results |
| [Working prototype (TRL-3)](03-working-prototype.md) | integrated system, Stage 2 |
| [Demonstration (TRL-5)](05-demonstration-fusion.md) | FUSION event evidence |
| [Hardware setup](hardware-setup.md) | parts, wiring diagram, pins, safety |
| [Software setup](software-setup.md) | Arduino IDE, libraries, upload, server, dashboard, simulator |
| [How it works](how-it-works.md) | learning, FFT, decision rules, data format, server API |
| [Troubleshooting](troubleshooting.md) | every problem we hit and how we fixed it |

## 6. Demo video

🎬 [**RetroFit_Bot_Demo.mp4**](../demo/RetroFit_Bot_Demo.mp4) (2 min, 1080p): problem → prototype → how it works → live software demo (normal → person near → warning → critical → recovered) → FUSION.
How to film the physical bot as well: [demo/README.md](../demo/README.md).

## 7. Presentation

The complete prototype was **presented live to the judges' panel** at the Stage 3 – Final Demo of the FUSION 24 hrs Hackathon (5 Dec 2026, 12:00–2:00 PM): a 5-minute demo followed by 3 minutes of questions. Details: [TRL-5 Demonstration](05-demonstration-fusion.md).

## 8. Reports

- 📄 [Project report, KPRIET format (PDF)](../report/RetroFit_Bot_Project_Report_114-INNOVEX.pdf) · [Word](../report/RetroFit_Bot_Project_Report_114-INNOVEX.docx)
- 📄 [Illustrated final report (PDF)](../report/RetroFit_Bot_Final_Report_114-INNOVEX.pdf)

---

[← TRL-3 Working prototype](03-working-prototype.md) · [README](../README.md) · Next: [TRL-5 Demonstration →](05-demonstration-fusion.md)
