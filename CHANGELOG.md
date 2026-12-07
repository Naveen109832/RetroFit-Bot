# Changelog

All dates are in December 2026. The FUSION 24 hrs Hackathon ran from 4 Dec (2:00 PM) to 5 Dec (2:00 PM) at KPRIET.

## v1.2 · 7 Dec · Documentation release (TRL-4/5 evidence)
- Full documentation: idea & concept, partial / working / complete prototype, demonstration, hardware and software setup, technical details, troubleshooting.
- `simulate_bot.py`: run the whole system without hardware (`--demo` plays a fault story).
- 2-minute demo video and README preview GIF.
- Module test sketches tidied into `firmware/tests/`.

## v1.1 · 6 Dec · LCD face working
- 2.4" TFT face working with the **TFT_eSPI** library (`RetroBot_Face`).
- `RetroBot_Face_Sim`: LCD face synced with the dashboard (server returns the state).
- Server: person-near control on `/control`, `/data` replies with the current state.

## v1.0 · 5 Dec · Complete prototype, demonstrated at FUSION (TRL-4 → TRL-5)
- Retro Kid dashboard connected to the bot through the laptop server (Live ESP32 mode).
- Phone robot face (`/face`), voice alerts, manual temperature and frequency control (`/control`).
- "Sound" renamed to **frequency**; FFT frequency analysis in the firmware.
- Stage 3 – Final Demo to the judges' panel; project report.

## v0.3 · 5 Dec morning · Working prototype (TRL-3)
- All parts joined: learn 6 s → measure → decide → LED → JSON to the laptop every second.
- Laptop server and simple dashboard.
- Stage 2 – Progress Check cleared with positive feedback.

## v0.2 · night of 4–5 Dec · Partial prototype (TRL-2)
- Module tests: RGB LED, HC-SR04, DHT11, INMP441, Wi-Fi link, TFT LCD.
- Toolchain fixed: esp32 package 2.0.17, upload settings, GPIO 12 tip.

## v0.1 · 4 Dec · Idea and concept (TRL-1)
- Problem: *Engineers cannot monitor machines remotely*.
- RetroFit Bot concept: clip-on, learns each machine's normal, **RETRO = adapts to various machines**.
- Stage 1 – Idea Check (block diagram).
