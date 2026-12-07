# How It Works (technical details)

[← Back to docs](README.md) · [README](../README.md)

## 1. Data path

```
sensors ──► ESP32 (learn · measure · FFT · decide) ──Wi-Fi, JSON every 1 s──► laptop server ──► Retro Kid dashboard (polls /api/latest)
                    │                                                              ├──► phone face (/face, polls every 1 s)
                    └──► RGB LED                                                   ├──► LCD face (state sent back in the reply)
                                                                                   └──► voice alerts + alert log
```

## 2. Learning "normal" (the RETRO part)

At switch-on the bot spends **6 seconds** learning the machine it is attached to (LED **white**):

| Learned value | How |
|---|---|
| `normalLevel` (loudness) | average RMS level of all sound frames in the 6 s |
| `normalFreq` (main frequency) | **median** of the frequencies of all "steady tone" frames (needs at least 5; otherwise 0 = "no steady tone") |
| `normalTemp` | DHT11 reading at start-up (or the first valid reading later) |

Because every limit is relative to these values, the same firmware works on any machine without changing the code.

## 3. Frequency measurement (FFT)

| Step | Detail |
|---|---|
| Sampling | INMP441 over I2S, **16,000 samples/s**, 32-bit, left channel |
| Frame | **512 samples = 32 ms**, giving 31.25 Hz per FFT bin |
| Clean-up | remove DC offset (subtract the mean), apply a **Hann window** |
| FFT | in-place radix-2 FFT written in the sketch (no library) |
| Peak | strongest bin between 62.5 Hz and 8 kHz |
| Steady tone? | peak magnitude **> 6 × the average** magnitude; otherwise it is just noise |
| Accuracy | **parabolic interpolation** between neighbouring bins, giving about ±1 Hz ([PC test](../tools/fft_check/)) |
| Stability | 4 frames per reading (~130 ms); frequency = **median** of the steady frames; "tonal" if ≥ 2 of 4 |

## 4. Decision rules

```
loudness ratio   r  = level / normalLevel
frequency index  fi = 1 + 2 × |f − normalFreq| / normalFreq      (only for a steady tone; 50 % shift → 2, 100 % → 3)
index            i  = min(max(r, fi), 10)
smoothed index   s  = 0.6 × s_previous + 0.4 × i                 (stops single spikes from causing alarms)

acoustic state:  s ≥ 3 → CRITICAL,  s ≥ 2 → WARNING
temperature:     T ≥ normalTemp + 8 °C → CRITICAL,  T ≥ normalTemp + 4 °C → WARNING
final state   =  the worse of the two
person near   =  0 < distance < 50 cm   (shown when the machine is otherwise normal)
```

![Bot states](../images/bot-states.png)

| State | LED / face | Voice (example) |
|---|---|---|
| NORMAL | 🟢 green, smile | "Machine one is back to normal." |
| PERSON NEAR | 🔵 blue, happy eyes | "Hello. I am RetroFit Bot. The machine is running normally." |
| WARNING | 🟡 yellow, flat mouth | "Warning. Abnormal frequency detected on machine one." |
| CRITICAL | 🔴 red, frown | "Critical alert. High temperature detected on machine one. Please check the machine immediately." |

## 5. Data format (bot → server, every second)

`POST /data` with JSON:

| Field | Meaning |
|---|---|
| `sound`, `normalSound`, `ratio` | loudness now, learned loudness, ratio |
| `freq`, `normalFreq`, `tonal` | main frequency now (Hz), learned frequency, steady tone? |
| `index` | smoothed acoustic index (1 = normal, 2 = warning, 3 = critical) |
| `temp`, `normalTemp` | temperature now and learned (°C, `null` if no reading) |
| `cm`, `near` | distance (cm) and person-near flag |
| `state` | `NORMAL`, `WARNING` or `CRITICAL` (the bot's own decision) |
| `soundAlert`, `freqAlert`, `tempAlert` | which reading caused the alert |

The server's reply carries the state everyone is showing, for example `{"ok": true, "state": "WARNING", "near": false}`. The LCD face sketch uses this reply, so it always matches the dashboard.

## 6. Server endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/` | opens the Retro Kid lobby (or the simple dashboard if `retro-kid/` is missing) |
| GET | `/simple` | simple backup dashboard |
| GET | `/face` | full-screen phone robot face |
| GET | `/control` | manual control page |
| GET | `/api/latest` | `{online, latest, history, events}`, read by the dashboards every second |
| GET | `/api/manual` | current manual settings |
| POST | `/data` | a reading from the bot (or the simulator) |
| POST | `/manual-temp` | `{"temp": 35}` or `{"temp": null}` (off) |
| POST | `/manual-freq` | `{"freq": 310}` or `{"freq": null}` |
| POST | `/manual-near` | `{"near": true}` / `false` / `null` |
| POST | `/speak`, `/speak-status` | say a sentence / say the current status (Windows voice) |

**Manual mode:** a manual value replaces that reading inside the server (normal 30 °C and 200 Hz, the same +4 / +8 °C and 50 % / 100 % rules). Every screen reacts as it would to a real fault, so we never need to heat a machine for a demo.

## 7. Dashboard connection

The Retro Kid dashboard can read data in three ways:

| Mode | URL | Source |
|---|---|---|
| Live via laptop server | `index.html?poll=1` (lobby → Live ESP32, empty address) | polls `/api/latest` every second |
| Direct WebSocket | `index.html?ws=ws://<esp32-ip>:81` | for a future firmware with a WebSocket |
| Demo simulation | `index.html` | built-in simulated machine |

In live mode the dashboard takes its warning and critical limits from the bot's learned `normalTemp` (+4 / +8 °C) and uses the bot's acoustic index (2 / 3), so the dashboard and the bot always agree.

---

[← Back to docs](README.md) · [README](../README.md)
