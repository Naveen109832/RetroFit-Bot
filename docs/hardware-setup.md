# Hardware Setup

[← Back to docs](README.md) · [README](../README.md)

## 1. Parts list

| # | Part | Qty | Approx. price (₹) | Notes |
|---|---|---|---|---|
| 1 | ESP32 WROOM-32 DevKit (30-pin) | 1 | 400–500 | the "RetroFit Bot brain" (Wi-Fi, 3.3 V logic) |
| 2 | INMP441 I2S microphone | 1 | 200–300 | **3.3 V only** |
| 3 | DHT11 temperature sensor | 1 | 80–120 | 3-pin module (has its own pull-up) |
| 4 | HC-SR04 ultrasonic sensor | 1 | 70–100 | 5 V module |
| 5 | RGB LED (common cathode) | 1 | 10 | long leg = common |
| 6 | Resistors: 220 Ω ×3, 1 kΩ ×1, 2 kΩ ×1 | – | 10–20 | LED current limit + echo divider |
| 7 | 2.4" ILI9341 TFT shield (8-bit parallel) | 1 | optional | LCD robot face |
| 8 | Breadboards + jumper wires (M-M, M-F) | – | 150–250 | |
| 9 | USB data cable + 5 V 2 A adapter (or laptop USB) | 1 | – | power and upload |
| | **Total (without LCD)** | | **≈ 1,000–1,500** | |

The laptop (server and dashboard), a phone (robot face) and a Bluetooth speaker (voice) are existing devices.

## 2. Wiring diagram

![Wiring diagram](../images/wiring.png)

## 3. Pin table: sensors and LED

| Part | Part pin | ESP32 pin | Notes |
|---|---|---|---|
| **INMP441 microphone** | VDD | 3V3 | ⚠️ never 5 V |
| | GND | GND | |
| | L/R | GND | selects the left channel; if left loose the mic sends nothing |
| | SCK | GPIO 19 | I2S bit clock |
| | WS | GPIO 18 | I2S word select |
| | SD | GPIO 34 | I2S data (input-only pin) |
| **DHT11** | VCC | 3V3 | |
| | GND | GND | |
| | DATA | GPIO 33 | bare 4-pin sensor: add 4.7 kΩ DATA → 3V3 |
| **HC-SR04** | VCC | VIN (5 V) | |
| | GND | GND | |
| | TRIG | GPIO 5 | |
| | ECHO | GPIO 35 **through a divider** | ECHO → 1 kΩ → GPIO 35, and 2 kΩ from GPIO 35 → GND |
| **RGB LED** | R | GPIO 21 via 220 Ω | |
| | G | GPIO 22 via 220 Ω | |
| | B | GPIO 23 via 220 Ω | |
| | common (long leg) | GND | common-anode LED: long leg to 3V3 and set `COMMON_ANODE = true` |

**Why the divider?** The HC-SR04 sends a 5 V echo pulse, but the ESP32 pins are 3.3 V. 1 kΩ + 2 kΩ reduces 5 V to about 3.3 V.

## 4. Pin table: 2.4" TFT LCD (8-bit parallel shield)

| LCD pin | ESP32 pin | | LCD pin | ESP32 pin |
|---|---|---|---|---|
| LCD_D0 | GPIO 12 | | LCD_D4 | GPIO 17 |
| LCD_D1 | GPIO 13 | | LCD_D5 | GPIO 16 |
| LCD_D2 | GPIO 26 | | LCD_D6 | GPIO 27 |
| LCD_D3 | GPIO 25 | | LCD_D7 | GPIO 14 |
| LCD_WR | GPIO 4 | | LCD_RS (DC) | GPIO 15 |
| LCD_RST | GPIO 32 | | LCD_CS | GND (always selected) |
| LCD_RD | 3V3 (not used) | | GND | GND |

- **Power:** in our build the shield's 5V and 3V3 pins were fed from the ESP32 **3V3** pin, so the shield's buffer chip works at 3.3 V like the ESP32 signals.
- These data pins are the same as the TFT_eSPI example `Setup14_ILI9341_Parallel.h`. See [software setup](software-setup.md#7-lcd-face-tft_espi-library).
- **GPIO 12 is a boot strapping pin:** unplug the LCD_D0 wire while uploading, then plug it back in.
- If your `User_Setup.h` uses `TFT_CS 33` (as in the TFT_eSPI example), GPIO 33 is taken, so move the DHT11 to another free pin.

## 5. Safety and good practice

- Double-check **3.3 V vs 5 V** before powering on. A 5 V supply on the microphone can destroy it.
- Keep the breadboard power rails separate. Mixing them once shorted our board.
- Don't heat machines or use fire near the sensors to test alerts. Use the [manual control page](software-setup.md#5-dashboard-phone-face-and-control-page) instead.
- Mount the bot **on the outside** of the machine only. Nothing connects to the machine's electrical circuit.
- Use only a **2.4 GHz** Wi-Fi network or hotspot; the ESP32 cannot use 5 GHz.

---

[← Back to docs](README.md) · [README](../README.md)
