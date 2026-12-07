# Server, dashboard and simulator

[← Back to README](../README.md) · Details: [docs/software-setup.md](../docs/software-setup.md) · API: [docs/how-it-works.md](../docs/how-it-works.md#6-server-endpoints)

| File | What it does |
|---|---|
| [`RetroFitBot_server.py`](RetroFitBot_server.py) | laptop server, Python 3 standard library only: receives bot data, keeps history and the alert log, speaks alerts (Windows), serves the dashboards, phone face and control page |
| [`simulate_bot.py`](simulate_bot.py) | pretends to be the bot: steady normal readings, or `--demo` for an automatic fault story |
| [`retro-kid/`](retro-kid/) | **Retro Kid** dashboard (HTML/CSS/JavaScript, no build step), built by our software team |

```bash
python RetroFitBot_server.py            # add --no-browser to stop it opening a browser tab
python simulate_bot.py --demo           # in a second window, if you have no hardware
```

| Page | Address |
|---|---|
| Retro Kid dashboard | `http://localhost:8000` → Live ESP32 → address empty → Enter |
| Phone face | `http://<laptop-ip>:8000/face` |
| Manual control | `http://localhost:8000/control` |
| Simple dashboard | `http://localhost:8000/simple` |
