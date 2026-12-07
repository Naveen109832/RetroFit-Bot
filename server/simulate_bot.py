# RetroFit Bot - software simulator (no hardware needed)          Team 114-INNOVEX, KPRIET
#
# Pretends to be the ESP32: every second it sends the same JSON reading the real bot sends
# to the laptop server, and it uses the same decision rules as the firmware.
#
#   python simulate_bot.py            steady "normal" machine; change things from /control
#   python simulate_bot.py --demo     plays a demo story: normal -> person near -> warning
#                                     -> critical -> back to normal (repeats)
#   python simulate_bot.py --server http://192.168.1.10:8000/data     send to another laptop
#
# Start the server first:  python RetroFitBot_server.py
# Python 3 standard library only - nothing to install.
import argparse
import json
import random
import time
import urllib.request

NORMAL_TEMP = 30.0     # what the bot "learned" as normal at start-up
NORMAL_FREQ = 200.0    # the machine's normal hum in Hz
NEAR_CM = 50

# (seconds into the story, label, target temperature, target frequency, person near?)
DEMO = [
    (0,  "Machine running normally",                      30.0, 200, False),
    (12, "Engineer walks up to the machine",              30.0, 200, True),
    (20, "Engineer leaves",                               30.0, 200, False),
    (24, "Fault starts: machine hum rises (loose part)",  31.0, 320, False),
    (36, "Fault grows: overheating + big frequency shift", 39.5, 430, False),
    (48, "Engineer fixes the machine",                    30.0, 200, False),
    (60, "Back to normal - repeating the story",          30.0, 200, False),
]
DEMO_LENGTH = 62


def decide(temp, freq_index, near):
    """Same rules as the firmware: warning at +4 C or 50 % frequency shift, critical at +8 C or 100 %."""
    temp_state = 2 if temp >= NORMAL_TEMP + 8 else 1 if temp >= NORMAL_TEMP + 4 else 0
    acoustic_state = 2 if freq_index >= 3 else 1 if freq_index >= 2 else 0
    worst = max(temp_state, acoustic_state)
    return ["NORMAL", "WARNING", "CRITICAL"][worst], temp_state, acoustic_state


def demo_target(t):
    """Smoothly move between the story steps."""
    t = t % DEMO_LENGTH
    step = max(i for i, s in enumerate(DEMO) if s[0] <= t)
    _, label, temp, freq, near = DEMO[step]
    if step + 1 < len(DEMO):
        t0, t1 = DEMO[step][0], DEMO[step + 1][0]
        k = min(1.0, (t - t0) / max(1.0, (t1 - t0) * 0.6))     # reach the next value in 60 % of the step
        prev = DEMO[step - 1] if step > 0 else DEMO[step]
        temp = prev[2] + (temp - prev[2]) * k
        freq = prev[3] + (freq - prev[3]) * k
    return label, temp, freq, near


def post(url, reading):
    req = urllib.request.Request(url, data=json.dumps(reading).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=2) as r:
        return json.loads(r.read().decode() or "{}")


def main():
    ap = argparse.ArgumentParser(description="RetroFit Bot simulator")
    ap.add_argument("--server", default="http://localhost:8000/data")
    ap.add_argument("--demo", action="store_true", help="play the automatic demo story")
    args = ap.parse_args()

    print("RetroFit Bot simulator ->", args.server)
    print("Mode:", "DEMO story (repeats every %d s)" % DEMO_LENGTH if args.demo else
          "steady normal machine (use http://localhost:8000/control to change things)")
    smooth_index = 1.0
    start = time.time()
    last_label = None
    while True:
        t = time.time() - start
        if args.demo:
            label, temp, freq, near = demo_target(t)
        else:
            label, temp, freq, near = "Normal machine", NORMAL_TEMP, NORMAL_FREQ, False
        if label != last_label:
            print("\n>>", label)
            last_label = label

        temp += random.uniform(-0.15, 0.15)              # small sensor noise
        freq += random.uniform(-2, 2)
        shift = abs(freq - NORMAL_FREQ) / NORMAL_FREQ
        freq_index = 1 + 2 * shift                       # 50 % shift -> 2 (warning), 100 % -> 3 (critical)
        smooth_index = 0.6 * smooth_index + 0.4 * freq_index
        state, temp_state, acoustic_state = decide(temp, smooth_index, near)
        cm = random.randint(30, 40) if near else random.randint(180, 220)

        reading = {
            "sound": round(300 + random.uniform(-10, 10), 1), "normalSound": 300.0, "ratio": 1.0,
            "freq": round(freq), "normalFreq": NORMAL_FREQ, "tonal": True,
            "index": round(smooth_index, 2), "temp": round(temp, 1), "normalTemp": NORMAL_TEMP,
            "cm": cm, "near": near and cm < NEAR_CM, "state": state,
            "soundAlert": False, "freqAlert": acoustic_state > 0, "tempAlert": temp_state > 0,
        }
        try:
            answer = post(args.server, reading)
            shown = answer.get("state", state)
            print("  %5.1f C  %4d Hz  index %.2f  %-6s -> dashboard shows %s" %
                  (reading["temp"], reading["freq"], reading["index"],
                   "NEAR" if reading["near"] else "", shown))
        except Exception as e:
            print("  cannot reach the server (%s) - is RetroFitBot_server.py running?" % e.__class__.__name__)
        time.sleep(1)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nSimulator stopped.")
