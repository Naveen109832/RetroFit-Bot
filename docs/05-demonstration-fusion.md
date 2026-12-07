# TRL-5 · Demonstrated at a College Event: FUSION 24 hrs Hackathon, KPRIET

**Status:** complete prototype **demonstrated live** to the judges at the FUSION 24 hrs Hackathon, KPR Institute of Engineering and Technology, **4–5 December 2026**. The project report is ready for the college portal (see the [evidence checklist](#7-evidence-checklist)).

[← TRL-4 Complete prototype](04-complete-prototype.md) · [README](../README.md)

---

## 1. Event details

| | |
|---|---|
| **Event** | FUSION 24 hrs Hackathon |
| **Organised at** | KPR Institute of Engineering and Technology (Autonomous), Arasur, Coimbatore 641 407 |
| **Dates** | 4–5 December 2026 (24 hours) |
| **Team** | 114-INNOVEX: Nithish Cheguvera S D (Lead), R. Naveen, N. Mohammed Umar, S. Prannesh, J. Mithunkumar |
| **Problem statement** | Engineers cannot monitor machines remotely |
| **Our project** | RetroFit Bot: a clip-on companion that adds remote monitoring to any machine |

## 2. The three evaluation stages

![FUSION evaluation stages](../images/fusion-evaluation-stages.jpg)

| Stage | When | What the judges checked | What we demonstrated | Result |
|---|---|---|---|---|
| **Stage 1 – Idea Check** (15 marks) | Hour 4 · 4 Dec, 6:00 PM · 1 judge / mentor | problem and theme are clear; simple plan or block diagram | the problem, the RetroFit idea, what RETRO means, the block diagram ([TRL-1](01-idea-and-concept.md)) | ✅ presented |
| **Stage 2 – Progress Check** (25 marks) | Hour 16 · 5 Dec morning · 2 judges | parts working so far; each member's role is clear | hardware on the table, live readings on the laptop dashboard and phone face ([TRL-3](03-working-prototype.md)) | ✅ **cleared with positive feedback** |
| **Stage 3 – Final Demo** (60 marks) | Hours 22–24 · 5 Dec, 12:00 noon–2:00 PM · panel of 3 judges | complete working prototype; creativity; teamwork; demo and answers | full live demo + questions ([TRL-4](04-complete-prototype.md)) | ✅ presented |

## 3. Our working system at the venue

![RetroFit Bot at the FUSION venue](../images/prototype-at-fusion.jpg)

*At the venue: the phone is the robot face ("Hello! Machine is normal"), the laptop shows the live Retro Kid dashboard, and the bot hardware is on the breadboards on the right.*

## 4. Final demo script (5 minutes)

This is the demo plan we prepared for the 5-minute final demo:

| Step | What we did | What the judges saw | What we said |
|---|---|---|---|
| 1 | nothing: the bot had already learned the machine | green smiling face, dashboard "Operating normally" | "The bot has learned this machine's normal state." |
| 2 | moved a hand close to the distance sensor | blue face, "Engineer detected" | "It notices when a worker comes near, without a camera." |
| 3 | raised the temperature to 35 °C (control page) | yellow face, warning, voice alert | "The temperature is rising. The engineer is warned remotely." |
| 4 | raised it to 40 °C | red alarmed face, critical banner, incident analysis | "Critical: it explains the problem and what to check first." |
| 5 | showed the dashboard | health score, time to failure, alert log, maintenance | "Remote engineers see all of this live, from anywhere." |
| 6 | back to 30 °C | green again, "Machine back to normal" | "When the problem is fixed, it returns to normal." |

## 5. Questions we prepared for the judges

| Question | Our answer (short) |
|---|---|
| What problem do you solve? | Old machines can't report their health; RetroFit Bot clips on and makes them remotely monitorable. |
| Why "RetroFit"? | Retrofit = add new technology to existing equipment. **RETRO: it easily adapts to various machines.** |
| How does it detect faults? | It learns each machine's normal state, then alerts on a 50 % frequency shift or +4 °C (warning), and double that (critical). |
| Why sound and not vibration? | A microphone needs no contact and is cheap; mechanical faults change the main frequency, which we find with an FFT. |
| Is the temperature real? | The DHT11 was intermittent, so for a safe demo we set the temperature from the control page. The sensor code is in the firmware. |
| Why is the face on a phone? | Our first LCD library failed on the ESP32, so we showed the face on any Wi-Fi screen. After the event we fixed the LCD with TFT_eSPI. |
| What if Wi-Fi fails? | The bot keeps showing its state on its LED, reconnects by itself, and the dashboard shows "offline". |
| Is the AI a real model? | The condition brief is rule-based; adding an ML model is future work. |
| Privacy? | Ultrasonic distance only, no camera, so no faces or video. |
| Cost and scale? | About ₹1,000–1,500 per bot; each bot can send a machine ID, so one dashboard can watch many machines. |

## 6. Feedback and what we did after the event

| What we learned | Action taken |
|---|---|
| The Stage 2 judges gave positive feedback on the working parts and the clear roles | kept the same structure for the final demo |
| The face belongs on the bot itself, not only on a phone | **6 Dec:** LCD robot face working with TFT_eSPI, synced with the dashboard ([TRL-4](04-complete-prototype.md)) |
| Others should be able to try it without our hardware | **7 Dec:** simulator (`simulate_bot.py`), full documentation, demo video, this GitHub repository |

## 7. Evidence checklist

| Evidence | Where | Status |
|---|---|---|
| Photo of the working system at the venue | [images/prototype-at-fusion.jpg](../images/prototype-at-fusion.jpg) | ✅ |
| Official evaluation stages | [images/fusion-evaluation-stages.jpg](../images/fusion-evaluation-stages.jpg) | ✅ |
| Demo video | [demo/RetroFit_Bot_Demo.mp4](../demo/RetroFit_Bot_Demo.mp4) | ✅ |
| Project report (KPRIET format) | [report/RetroFit_Bot_Project_Report_114-INNOVEX.pdf](../report/RetroFit_Bot_Project_Report_114-INNOVEX.pdf) | ✅ |
| Report uploaded in the college portal | uploaded on: **__ / __ / 2026** | ⬜ fill in after uploading |
| Participation certificate | add a photo as `images/fusion-certificate.jpg` and link it here | ⬜ add when received |

---

[← TRL-4 Complete prototype](04-complete-prototype.md) · [README](../README.md)
