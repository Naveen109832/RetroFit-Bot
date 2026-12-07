# TRL-3 · Working Prototype + Basic Report

- **Stage:** Substantially complete · shown at **Stage 2 – Progress Check**, FUSION 24 hrs Hackathon, **5 December 2026**. The stage was cleared with positive feedback from the judges.
- **Goal:** join all the parts into **one system that works end to end**: sensors → bot brain → Wi-Fi → laptop → dashboard and alerts.

[← TRL-2 Partial prototype](02-partial-prototype.md) · [README](../README.md) · Next: [TRL-4 Complete prototype →](04-complete-prototype.md)

---

## 1. What works end to end

![System architecture](../images/architecture.png)

| Block | Built with | Status |
|---|---|---|
| Sensors | INMP441 microphone, DHT11, HC-SR04 | wired on one breadboard |
| Bot brain | ESP32 running [`RetroFitBot_full.ino`](../firmware/RetroFitBot_full/RetroFitBot_full.ino) | learns, measures, decides, sends |
| Status light | RGB LED | purple → white → green / blue / yellow / red |
| Network | phone hotspot (2.4 GHz) | JSON every 1 second |
| Laptop server | [`RetroFitBot_server.py`](../server/RetroFitBot_server.py), Python 3 standard library only | receives data, keeps history, logs alerts, speaks |
| Remote views | simple dashboard (`/simple`) + phone robot face (`/face`) | live, update every second |

![Working hardware](../images/prototype-hardware.jpg)

## 2. How the bot behaves

| Moment | LED | What the bot does |
|---|---|---|
| Power on | 🟣 purple | connects to Wi-Fi |
| First 6 seconds | ⚪ white | **learns normal**: loudness, main frequency (median of steady tones) and temperature |
| Normal | 🟢 green | measures every ~130 ms, sends a reading every 1 s |
| Person within 50 cm | 🔵 blue | greets the engineer |
| Frequency shift ≥ 50 %, 2× louder, or +4 °C | 🟡 yellow | **WARNING** |
| Frequency shift ≥ 100 %, 3× louder, or +8 °C | 🔴 red | **CRITICAL** |

Every second the bot sends one JSON reading to the laptop:

```json
{"sound":312.4, "normalSound":300.1, "ratio":1.04, "freq":201, "normalFreq":200, "tonal":true,
 "index":1.02, "temp":32.5, "normalTemp":30.1, "cm":187, "near":false, "state":"NORMAL",
 "soundAlert":false, "freqAlert":false, "tempAlert":false}
```

## 3. Laptop server and first dashboards

The server needs **no installation**; it uses only Python's standard library. When it starts, it prints the address to put in the bot's code and the addresses of every page.

![Simple dashboard](../images/simple-dashboard.jpg)

*Simple dashboard (`/simple`): robot face, frequency, temperature, person-near, a 2-minute acoustic chart and the alert log.*

Because the TFT screen did not work at this stage (see [TRL-2](02-partial-prototype.md)), we made a **phone robot face** (`/face`). Any phone on the same hotspot becomes the bot's face, and its colour and expression follow the bot's state.

![Phone face moods](../images/phone-face-states.png)

## 4. Stage 2 – Progress Check (5 Dec 2026)

| What the judges checked | What we showed |
|---|---|
| Hardware on the table | ESP32 with microphone, DHT11, HC-SR04 and RGB LED on the breadboard |
| Parts working so far | live readings on the laptop dashboard and the phone face; distance and LED working |
| Each member's role is clear | Hardware: R. Naveen, N. Mohammed Umar · Software: S. Prannesh, J. Mithunkumar · Lead: Nithish Cheguvera S D |

**Outcome:** Stage 2 cleared, with positive feedback from the judges.

## 5. Test results at this stage

| Test | Result |
|---|---|
| Bot → laptop link every second | ✅ |
| Person detection < 50 cm | ✅ blue LED/face, "Person detected" in the log |
| Temperature reading | ✅ when the DHT11 responded (32.0–32.6 °C); ⚠️ intermittent |
| Warning / critical logic | ✅ checked with test values; the same decision is shown on the LED, face and dashboard |
| Microphone | ⚠️ unreliable: an acoustic spike (6.8× baseline) raised a critical alert and an incident report, but the frequency was not verified with a test tone; FFT proven on a PC (±1 Hz) |

## 6. Basic report

📄 [**RetroFit Bot – Final Report (illustrated, PDF)**](../report/RetroFit_Bot_Final_Report_114-INNOVEX.pdf): problem, solution, what RETRO means, how it works, hardware, software, photos, testing, challenges, cost and future scope.

---

[← TRL-2 Partial prototype](02-partial-prototype.md) · [README](../README.md) · Next: [TRL-4 Complete prototype →](04-complete-prototype.md)
