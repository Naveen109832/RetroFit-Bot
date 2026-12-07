# Demo

[← Back to README](../README.md)

## 1. Demo video

🎬 **[RetroFit_Bot_Demo.mp4](RetroFit_Bot_Demo.mp4)**: 2 minutes, 1920 × 1080, no voice-over (captions on screen).

| Time | Part |
|---|---|
| 0:00 | Title |
| 0:05 | The problem and our idea (what RETRO means) |
| 0:14 | The prototype hardware |
| 0:22 | How it works |
| 0:30 | Opening the Retro Kid dashboard (Live ESP32) |
| 0:44 | **Live demo:** normal → engineer walks up → frequency shift (warning) → overheating (critical) → fixed (normal) |
| 1:47 | Demonstrated at the FUSION 24 hrs Hackathon, KPRIET |
| 1:55 | Team |

The live part was filmed from the real dashboard and phone face, fed by [`server/simulate_bot.py`](../server/simulate_bot.py) (same data and rules as the bot). You can reproduce it:

```bash
cd server
python RetroFitBot_server.py
python simulate_bot.py --demo      # second window
```

## 2. Script for filming the physical bot (2–3 minutes, phone camera)

Use the LCD face sketch [`RetroBot_Face_Sim`](../firmware/RetroBot_Face_Sim/RetroBot_Face_Sim.ino) (or the full sensor firmware), the laptop dashboard and the control page `http://localhost:8000/control`.

| # | Shot (landscape) | Do | Say |
|---|---|---|---|
| 1 | close-up of the bot, 10 s | show the board, sensors and the green LCD face | "This is RetroFit Bot. It clips onto any machine." |
| 2 | bot + laptop, 10 s | press the board's EN (reset) button: "Connecting WiFi…" → green face; dashboard shows "ESP32 connected" | "It learns the machine's normal state and connects over Wi-Fi." |
| 3 | bot + laptop, 15 s | hand in front of the distance sensor, or **Person NEAR** on the control page | "When an engineer comes close, it turns blue and greets them." |
| 4 | bot + laptop, 20 s | **Warning 310 Hz** | "The machine's hum has shifted by more than 50 %, so it warns." |
| 5 | bot + laptop, 20 s | **Critical 40 °C** | "Overheating: critical alarm on the bot, the dashboard and by voice." |
| 6 | laptop screen, 15 s | scroll to Incident analysis | "The dashboard explains when it started and what to check first." |
| 7 | bot + laptop, 15 s | **Normal 30 °C**, **Normal 200 Hz**, **Person away** | "Problem fixed: everything returns to green." |

**Tips:** lean the phone on something so it stays steady · a quiet room · screen brightness up · one take is fine · keep it under 3 minutes.

## 3. Putting the video online

- **YouTube:** upload as **Unlisted**, then paste the link in the main README under *Demo*.
- **Google Drive:** set sharing to **Anyone with the link**, then paste the link.
- **GitHub:** files up to 25 MB can be uploaded in the browser; this video is about 7 MB.
