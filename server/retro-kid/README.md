> **In RetroFit Bot** this dashboard is served by [`../RetroFitBot_server.py`](../RetroFitBot_server.py): open `http://localhost:8000`, choose **Live ESP32**, leave the address empty and press **Enter dashboard**. The dashboard then reads the bot's data from `/api/latest` every second (`index.html?poll=1`). The "vibration" signal from the original design is shown as **frequency** in this version.

# Retro Kid Industrial Companion Dashboard
Open index.html (or use VS Code Live Server). No build step.
- ?demo=fault   start in the warning state
- ?ws=ws://<esp32-ip>:81   use a real ESP32 (JSON: {"temp":47.2,"vib":0.62,"dist":70})
Keys: "/" focus Ask, "v" play voice alert.

Temperature: shown in °F by default; use the 'Show °C' button on the card (choice is remembered). Limits live in js/app.js CONFIG.thresholds (stored in °C).

Manual simulation: use the 'Manual simulation' panel at the bottom (Auto/Manual, temperature + vibration sliders, presets).

Alarm: continuous loud siren at warning/critical (click the page once to unlock browser audio). Header has Alarm on/off, volume, Test beep; press M or click Silence to mute the current alert.


Incident analysis: records when a problem actually started (onset), which signal moved first, how it unfolded and the probable cause; STARTED/ALERT markers on the chart; Copy report button.

Lobby: open lobby.html first. Check in (name), choose Demo or Live ESP32 (with connection test), set unit/alarm, then Enter dashboard. Click the Retro Kid logo on the dashboard to return to the lobby.

Entrance animation: pressing Enter on the lobby plays a launch sequence (robot wakes, checklist, progress bar; Esc or Skip to jump ahead), then the dashboard cards animate in.

## New in this version
- Time to failure: straight-line forecast from the last 90 s; says when temperature or vibration would reach its critical limit. Only forecasts when a signal is clearly above normal and climbing steadily. Demo: footer button "Inject drift".
- Health score (0-100): temperature 35%, vibration 35%, trend 15%, upkeep 15%; capped by alert level.
- Robot talks live: forecast milestones (15/5/2 min), health changes, recovery, maintenance reminders, badges, engineer arrival. "Voice on/off" button next to Play voice alert.
- Ask by typing or by voice (mic button, Chrome/Edge/Safari; spoken questions get spoken answers). Try: time to failure, health score, what's due, safety streak, last incident.
- Maintenance schedule and log: mark done, add/remove tasks, log other work, export CSV. Saved in the browser (localStorage key rk-maint). The sample schedule is editable.
- Safety streak: time since the last critical alert, six badges (1 h to 30 days), best run. Demo: footer "+1 safe day".

## Start-up splash
Opening lobby.html plays a short splash with the robot as the logo (powers on, eyes open, smile, wordmark, progress bar), then the lobby glides in. Plays once per browser tab; click or press any key to skip. The robot is also the logo in the page headers and the browser tab icon.
