# Troubleshooting: every problem we hit, and the fix

[← Back to docs](README.md) · [README](../README.md)

We hit all of these during the 24-hour build. They are listed so the next person can fix them in minutes.

## Arduino IDE and uploading

| Problem / error message | Cause | Fix |
|---|---|---|
| `MCUFRIEND_kbv.h: No such file or directory` | library not installed | Library Manager → install the library (we later switched to TFT_eSPI) |
| `'GPIO' was not declared in this scope` (MCUFRIEND display library) | library written for an older ESP32 package | use esp32 package **2.0.17** and add `#include "soc/gpio_struct.h"` as the first line of `mcufriend_shield.h` |
| `driver/i2s.h: No such file or directory` | newest board package (4.0.0) or wrong board selected | Board **ESP32 Dev Module** + esp32 package **2.0.17** |
| `DHT.h: No such file or directory` | library missing | install **DHT sensor library** by Adafruit → **Install All** |
| `A fatal error occurred: MD5 of file does not match data in flash!` | wire on the GPIO 12 strapping pin / unstable upload | unplug the GPIO 12 wire while uploading; Upload Speed **115200**, Flash **40 MHz**, **DIO** |
| `Could not open COM4, the port is busy` / semaphore timeout | wrong port (COM4 was Bluetooth) or Serial Monitor open | close Serial Monitor, re-plug USB, choose the ESP32's port (COM5 for us) |
| `expected '}' at end of input` | code was cut off when copied from a chat | download the `.ino` file instead of copy-pasting |
| Sketch "must be in a folder of the same name" | Arduino rule | keep `Name/Name.ino`, as in this repository |

## Hardware

| Symptom | Cause | Fix |
|---|---|---|
| LED shows the wrong colours (blue instead of green) | LED legs in a different order | swap the GPIO 21 and GPIO 22 wires (or the pin numbers in code) |
| LED always on / inverted | common-anode LED | long leg to 3V3 and set `COMMON_ANODE = true` |
| Board resets or gets hot when the mic is connected | power rails mixed on the breadboard (short) | separate 3V3 and 5V rails; microphone VDD only on **3V3** |
| Microphone gives no response (LED purple / loudness never changes) | L/R pin floating, SD/SCK/WS swapped, or 5 V on VDD | L/R → GND, SCK 19, WS 18, SD 34, VDD 3V3; test with `Test4_INMP441_Mic` and a 440 Hz tone; try another module |
| DHT11 "No reading" | loose DATA wire, wrong type (DHT11 vs DHT22), no pull-up | run `Test3` (tries both types); 4.7 kΩ DATA → 3V3 for bare sensors |
| Distance always 0 | no echo / divider wrong | ECHO → 1 kΩ → GPIO 35, 2 kΩ GPIO 35 → GND; TRIG on GPIO 5; VCC on 5 V |
| TFT screen white or noisy | first library could not drive the shield from the ESP32 | use **TFT_eSPI** with the parallel setup ([software setup §7](software-setup.md#7-lcd-face-tft_espi-library)) |
| TFT face upside down | rotation | `tft.setRotation(3)` instead of `1` |

## Network, server and dashboard

| Symptom | Cause | Fix |
|---|---|---|
| LED stays **purple** | cannot join Wi-Fi | check name and password; the hotspot must be **2.4 GHz** |
| Serial: `Send failed, code -1` | wrong server address or the firewall is blocking | use the exact address the server prints; allow Python in Windows Firewall (private networks) |
| Dashboard shows nothing / "offline" | the bot has not sent data for 5 s, or Demo mode is selected | lobby → **Live ESP32**, address **empty**, Test → Enter; check that the URL ends with `?poll=1` |
| Phone face and dashboard disagree | the dashboard was in Demo mode | use Live mode; both read the same `/api/latest` |
| Phone cannot open the face page | phone not on the same hotspot, or firewall | same hotspot; allow Python in the firewall |
| No sound from the dashboard | the browser blocks audio until you click | click the page once; check Alarm and Voice are on |
| Temperature never changes | sensor intermittent | use `/control` to set the temperature for demos; check the wiring later |

---

[← Back to docs](README.md) · [README](../README.md)
