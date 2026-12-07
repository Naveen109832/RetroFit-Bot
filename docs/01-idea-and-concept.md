# TRL-1 · Idea and Concept Documentation

- **Project:** RetroFit Bot – a clip-on companion that adds remote monitoring to any machine
- **Team:** 114-INNOVEX · KPR Institute of Engineering and Technology (KPRIET)
- **Stage:** Started (idea and concept) · presented at **Stage 1 – Idea Check**, FUSION 24 hrs Hackathon, 4 December 2026

[← Back to README](../README.md) · Next: [TRL-2 Partial prototype →](02-partial-prototype.md)

---

## 1. Problem statement

> ***Engineers cannot monitor machines remotely.***

Many factories, pump stations, workshops and college labs run **old machines**. They were built before sensors and the internet were common, so they cannot report their own health.

Today the usual way to check a machine is a **manual round**: an engineer walks to it, listens to it and touches it. This leads to four problems:

| Problem | What happens |
|---|---|
| **Faults are found late** | A worn bearing, a loose part or a blocked fan slowly changes the machine's **sound** and **heat**. Nobody notices until the machine stops. |
| **Breakdowns are costly** | One sudden failure can stop a whole production line and needs urgent repair. |
| **People must be present** | Checking needs an engineer on site, including at night and in noisy or unsafe areas. |
| **"Smart" upgrades are expensive** | Replacing an old machine, or installing a wired industrial monitoring system, costs far more than most small industries can spend. |

## 2. Who has this problem?

- **Maintenance engineers** who look after many machines at once
- **Machine operators** who need a simple way to know whether "it sounds wrong"
- **Small and medium industries** with old machines and small budgets
- **College laboratories and workshops** (lathes, drills, pumps, fans)

## 3. Existing approaches and the gap

| Approach | Good | Not good |
|---|---|---|
| Manual inspection rounds | No cost for equipment | Slow, needs people on site, faults found late |
| Buying new smart machines | Built-in monitoring | Very expensive, old machines are wasted |
| Wired industrial condition-monitoring systems | Accurate | Costly, needs installation and wiring into the machine |
| **RetroFit Bot (our idea)** | **Cheap, clip-on, no wiring, learns any machine** | Early prototype: needs field testing |

**The gap:** there is no **cheap, simple device that can be added to any existing machine** to make it remotely monitorable without replacing or rewiring the machine.

## 4. Our idea: RetroFit Bot

**RetroFit Bot** is a small robot companion that sits on or beside a machine. You can think of it as a **"smart sticker" for machines**: place it, switch it on, and the machine can now be watched from a phone or laptop.

![Concept visual of RetroFit Bot](../images/concept-visual.jpg)

*Concept visual: a small bot with a retro robot face, a microphone and a Wi-Fi board on a breadboard.*

### What "RETRO" means

> [!IMPORTANT]
> **RETRO = RETROFIT = it can easily adapt to various machines.**
> To retrofit means to add new technology to something that already exists. The same bot can be clipped onto a pump, a motor, a compressor, a lathe or a fan, with no changes to the machine.

We also use a **retro look**: an old-school robot face. An operator with no technical training can read the machine's condition just from the robot's expression.

## 5. Concept: how it should work

![Concept block diagram](../images/architecture.png)

1. **Sense:** a microphone hears the machine, a temperature sensor feels its heat, and an ultrasonic sensor notices people nearby.
2. **Learn normal:** at switch-on, the bot listens for a few seconds and remembers *this* machine's normal sound frequency, loudness and temperature.
3. **Compare:** every second it compares the new readings with the learned normal.
4. **Decide:** Normal, Warning or Critical (plus "person near").
5. **Alert:** robot face colour and expression, a status LED, voice messages, and a web dashboard that engineers can open remotely.

### Why sound frequency?

Rotating machines hum at a steady frequency. When a bearing wears, a part becomes loose or the load changes, **the main frequency shifts** before the machine fails. A microphone can hear this **without touching the machine**. An **FFT (Fast Fourier Transform)** splits the sound into its pitches, the way a prism splits light, so the bot can track the strongest one.

## 6. Key design decisions

| Decision | Reason |
|---|---|
| **Self-learning baseline** instead of fixed limits | Every machine is different, so the bot must adapt by itself (this is the core of "RETRO"). |
| **Relative thresholds** (e.g. +4 °C, 50 % frequency shift) | The same rules work on a quiet fan and a loud pump. |
| **Non-contact sensors** | No drilling, no electrical connection to the machine, so it is safe and fast to install. |
| **Wi-Fi + web dashboard** | Engineers can check from any phone or laptop, with no app to install. |
| **Friendly robot face** | Status is understandable at a glance, even from a distance. |
| **No camera** | Distance by ultrasound only, so there are no privacy issues on the shop floor. |

## 7. Planned parts (from our hackathon kit)

| Part | Planned use |
|---|---|
| ESP32 WROOM-32 development board | the "RetroFit Bot brain" with Wi-Fi |
| INMP441 I2S microphone | machine sound: frequency and loudness |
| Temperature sensor (DHT11) | machine / ambient temperature |
| HC-SR04 ultrasonic sensor | person detection |
| 2.4" ILI9341 TFT display | robot face |
| RGB LED, resistors (220 Ω, 1 kΩ, 2 kΩ, 4.7 kΩ) | status light, voltage divider, pull-up |
| MAX98357A amplifier + 4 Ω speaker | voice (in the final build we used the laptop / Bluetooth speaker instead) |
| Breadboards, jumper wires, 5 V 2 A USB adapter | assembly and power |

| | |
|---|---|
| ![Component kit list, part 1](../images/component-kit-1.jpg) | ![Component kit list, part 2](../images/component-kit-2.jpg) |

*Our hackathon component kit.*

## 8. Feasibility

| Question | Answer |
|---|---|
| Can it be built in 24 hours? | Yes. Every part is a common hobby module with Arduino support. |
| Approximate cost | ₹1,000–1,500 per bot (board ₹400–500, microphone ₹200–300, DHT11 ₹80–120, HC-SR04 ₹70–100, LED and resistors ₹20–30, breadboard and wires ₹150–250) |
| Software cost | Free: Arduino IDE, Python 3, web browser |
| Skills needed | Embedded C++ (Arduino), basic electronics, HTML/JavaScript, Python |

## 9. Success criteria for the prototype

1. The bot learns a machine's normal values by itself at switch-on.
2. A change in frequency or temperature raises an alert within **2 seconds**.
3. The robot face, the LED and the remote dashboard always show **the same state**.
4. The dashboard works from another device on the network, with no app to install.
5. Total parts cost stays under about ₹1,500.

## 10. Risks we expected

| Risk | How we planned to handle it |
|---|---|
| Sensor modules not working on the day | Test each module separately first (TRL-2), and keep a manual / simulated input for the demo |
| 3.3 V board with 5 V modules | Voltage divider on the ultrasonic echo; 3.3 V for the microphone |
| Wi-Fi problems at the venue | Use a phone hotspot (2.4 GHz); the bot still shows its state on its own LED |
| Background noise | Learn the normal sound on site; look for a *steady tone* (peak ≥ 6× average) instead of plain loudness |

## 11. Evidence for this stage

- Presented at **Stage 1 – Idea Check** (Hour 4, 4 Dec 2026, 6:00 PM): problem, theme and a simple block diagram.
- This document and the repository [README](../README.md).

![FUSION evaluation stages](../images/fusion-evaluation-stages.jpg)

---

[← Back to README](../README.md) · Next: [TRL-2 Partial prototype →](02-partial-prototype.md)
