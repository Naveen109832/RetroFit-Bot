# TRL-2 · Partial Prototype (module by module)

- **Stage:** In progress · built during the night of **4–5 December 2026** at the FUSION 24 hrs Hackathon
- **Goal:** prove that **each part works on its own** before joining everything together.

[← TRL-1 Idea & concept](01-idea-and-concept.md) · [README](../README.md) · Next: [TRL-3 Working prototype →](03-working-prototype.md)

---

## 1. Approach

We wrote one small **test sketch per module** ([`firmware/tests/`](../firmware/tests/)). Each test prints to the Serial Monitor (115200 baud) and, where possible, uses the RGB LED as a quick visual result. A part only moved to the integrated build when its test passed.

![Hardware on the breadboard](../images/prototype-hardware.jpg)

## 2. Module test results

| # | Module | Test sketch | What we checked | Result |
|---|---|---|---|---|
| 1 | **RGB status LED** | [Test1_RGB_LED](../firmware/tests/Test1_RGB_LED/Test1_RGB_LED.ino) | red, green, blue, white in order | ✅ **Works.** The colours first came out in the wrong order, so we swapped the GPIO 21 and GPIO 22 wires. |
| 2 | **HC-SR04 distance** | [Test2_Ultrasonic](../firmware/tests/Test2_Ultrasonic/Test2_Ultrasonic.ino) | distance in cm, "person near" below 50 cm | ✅ **Works.** The 5 V echo goes through a 1 kΩ / 2 kΩ divider to GPIO 35. |
| 3 | **DHT11 temperature** | [Test3_DHT_Temperature](../firmware/tests/Test3_DHT_Temperature/Test3_DHT_Temperature.ino) | tries DHT11 and DHT22 on GPIO 33 | ⚠️ **Intermittent.** It gave correct readings (32.0–32.6 °C) at times and no reading at others, so we added a manual temperature mode for demos. |
| 4 | **INMP441 microphone** | [Test4_INMP441_Mic](../firmware/tests/Test4_INMP441_Mic/Test4_INMP441_Mic.ino) | loudness + main frequency (FFT) | ⚠️ **Unreliable.** There was no response in our first test. After re-checking the wiring (VDD 3V3, L/R → GND, SCK 19, WS 18, SD 34) it gave loudness readings (an acoustic spike was detected on 5 Dec at 11:09), but we could not verify the frequency with a test tone in time. The FFT maths was proven on a PC (see section 4). |
| 5 | **Wi-Fi link to laptop** | [Test5_WiFi_Server](../firmware/tests/Test5_WiFi_Server/Test5_WiFi_Server.ino) | JSON reading → laptop server | ✅ **Works.** Data arrives every second; the server prints "RetroFit Bot connected". |
| 6 | **2.4" TFT LCD** | first attempt with the MCUFRIEND_kbv library | robot face on the screen | ❌ **First attempt failed.** The screen showed only white / noise. ✅ **Fixed after the event** with the TFT_eSPI library ([TRL-4](04-complete-prototype.md)). |

### LCD first test (2:28 AM, 5 Dec)

![LCD first test showing white noise](../images/lcd-first-test.jpg)

*The shield had power, but the image was only noise. Our first library could not drive this shield from the ESP32. For the event we moved the robot face to a phone over Wi-Fi.*

## 3. Toolchain setup

| Setting | Value | Why |
|---|---|---|
| Board | ESP32 Dev Module, port COM5 | our 30-pin ESP32 WROOM board |
| esp32 board package | **2.0.17** | the newest package (4.0.0) has no `driver/i2s.h` and broke the display library we tried first |
| Upload speed | 115200 | fixed "MD5 of file does not match" upload errors |
| Flash frequency / mode | 40 MHz / DIO | more reliable uploads on our board |
| During upload | **unplug the wire on GPIO 12** | GPIO 12 is a boot "strapping" pin; a wire on it can stop the upload |
| Libraries | Adafruit DHT sensor library (+ Unified Sensor) | temperature sensor |

![Arduino IDE tools menu](../images/arduino-ide-tools-menu.png)

*Our Tools menu before the fix. We then changed Flash Frequency to 40 MHz and Flash Mode to DIO.*

## 4. Frequency maths proven on a PC

Because the microphone was unreliable, we checked the **FFT frequency detection** in software. [`tools/fft_check/fft_check.c`](../tools/fft_check/fft_check.c) runs the same algorithm as the firmware on test tones with added noise:

```
true      0 Hz -> est  2707.1 Hz tonal=0   ← noise only: correctly ignored (not a steady tone)
true    120 Hz -> est   121.2 Hz tonal=1
true    200 Hz -> est   198.8 Hz tonal=1
true    300 Hz -> est   301.2 Hz tonal=1
true    440 Hz -> est   439.3 Hz tonal=1
true   1000 Hz -> est  1000.0 Hz tonal=1
true   2500 Hz -> est  2500.1 Hz tonal=1
```

Every test tone was found **within about 1 Hz**, and pure noise was correctly marked as "no steady tone".

## 5. What we learned at this stage

- **Test parts one at a time.** It is much faster to find a wrong wire this way.
- **3.3 V vs 5 V matters.** The ESP32 pins are 3.3 V, so the ultrasonic echo needs a divider and the microphone must use 3.3 V.
- **Board package versions matter.** The newest package is not always the best one for older libraries.
- **Always have a plan B for the demo.** That is why we added the phone face, manual control and the simulator.

## 6. Evidence for this stage

- Five module test sketches in [`firmware/tests/`](../firmware/tests/)
- Photos: breadboard build, LCD first test, Arduino IDE settings
- PC test of the FFT: [`tools/fft_check/`](../tools/fft_check/)

---

[← TRL-1 Idea & concept](01-idea-and-concept.md) · [README](../README.md) · Next: [TRL-3 Working prototype →](03-working-prototype.md)
