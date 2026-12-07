# Software Setup

[← Back to docs](README.md) · [README](../README.md)

## 1. Arduino IDE and the ESP32 board package

1. Install **Arduino IDE 2** from arduino.cc.
2. **File → Preferences → Additional boards manager URLs**, add:
   `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
3. **Tools → Board → Boards Manager**, search **esp32** (by Espressif Systems), choose version **2.0.17**, then **Install**.

> [!WARNING]
> Use **2.0.17**. The newest package (4.0.0) has no `driver/i2s.h` (needed by the microphone code) and broke the first display library we tried.

## 2. Libraries

| Library (Library Manager) | Needed by | Notes |
|---|---|---|
| **DHT sensor library** by Adafruit | `RetroFitBot_full`, `Test3` | click **Install All** (adds *Adafruit Unified Sensor*) |
| **TFT_eSPI** by Bodmer | `RetroBot_Face`, `RetroBot_Face_Sim` | needs a `User_Setup.h` for our screen (section 7) |

`WiFi`, `HTTPClient` and `driver/i2s.h` come with the ESP32 board package.

## 3. Board settings (Tools menu)

| Setting | Value |
|---|---|
| Board | **ESP32 Dev Module** |
| Port | the ESP32's COM port (COM5 on our laptop). Bluetooth COM ports will not work |
| Upload Speed | **115200** |
| Flash Frequency | **40 MHz** |
| Flash Mode | **DIO** |

## 4. Upload the bot firmware

1. Open the sketch folder, e.g. `firmware/RetroFitBot_full/RetroFitBot_full.ino`.
2. Change the lines at the top:
   ```cpp
   const char* WIFI_NAME = "YOUR_HOTSPOT_NAME";        // 2.4 GHz hotspot
   const char* WIFI_PASS = "YOUR_HOTSPOT_PASSWORD";
   const char* SERVER    = "http://192.168.1.10:8000/data";   // printed by the server
   ```
3. **Unplug the wire on GPIO 12** (if any), then click **Upload**. Plug it back in after "Done uploading".
4. Open **Serial Monitor** at **115200** baud. You should see the Wi-Fi connection, the learned normal values, then one line per second:
   ```
   Freq: 201 Hz (normal 200)  Loud x1.0  Index 1.0  Temp 30.1  Dist 187  NORMAL
   ```

## 5. Dashboard, phone face and control page

1. Install **Python 3** (python.org; tick **"Add Python to PATH"**). No other packages are needed.
2. Open a terminal in the `server` folder and run:
   ```bash
   python RetroFitBot_server.py
   ```
   It prints the addresses to use:
   ```
   1) Put this line in the ESP32 code (SERVER):   http://192.168.x.x:8000/data
   2) Dashboard: http://localhost:8000   (Retro Kid)
   3) PHONE FACE: http://192.168.x.x:8000/face
   4) MANUAL CONTROL: http://localhost:8000/control
   ```
   If Windows asks about the firewall, click **Allow** for private networks so the bot and the phone can reach the laptop.
3. **Dashboard:** `http://localhost:8000` → type your name → **Live ESP32** → leave the address **empty** → **Test connection** → **Enter dashboard**. Click the page once so sound and voice can play.
4. **Phone face:** open the PHONE FACE address on a phone connected to the **same hotspot**, and tap the screen for full screen.
5. **Control page:** `http://localhost:8000/control`. It has buttons for Normal / Warning / Critical temperature and frequency, plus Person near. **Off** returns to the real sensor.
6. Backup dashboard: `http://localhost:8000/simple`.

## 6. No hardware? Use the simulator

```bash
python RetroFitBot_server.py         # window 1
python simulate_bot.py --demo        # window 2: plays normal → person near → warning → critical → normal
python simulate_bot.py               # or: a steady normal machine; change things from /control
```

The simulator sends exactly the same JSON as the bot and uses the same decision rules, so every screen behaves as it would with the hardware.

## 7. LCD face (TFT_eSPI library)

TFT_eSPI reads its pin settings from `Arduino/libraries/TFT_eSPI/User_Setup.h`. For our 2.4" ILI9341 8-bit parallel shield the pins match the library's example `User_Setups/Setup14_ILI9341_Parallel.h`:

```cpp
#define ILI9341_DRIVER
#define TFT_PARALLEL_8_BIT
#define TFT_DC   15   // LCD_RS
#define TFT_RST  32
#define TFT_WR    4
#define TFT_D0   12   // unplug while uploading (strapping pin)
#define TFT_D1   13
#define TFT_D2   26
#define TFT_D3   25
#define TFT_D4   17
#define TFT_D5   16
#define TFT_D6   27
#define TFT_D7   14
// CS and RD: the example uses TFT_CS 33 and TFT_RD 2. Keep whatever your
// working User_Setup.h has, and wire CS / RD to match it.
#define LOAD_GLCD
#define LOAD_FONT2
```

> [!TIP]
> Once your screen works, copy your `User_Setup.h` into `firmware/RetroBot_Face_Sim/` in this repository, so the exact working settings are saved with the project.

Then:

- `firmware/RetroBot_Face`: stand-alone animated face (blink, look around, happy eyes). No Wi-Fi.
- `firmware/RetroBot_Face_Sim`: the face follows the dashboard. Edit the 3 Wi-Fi/server lines and upload. Without the laptop you can type `1` (normal), `2` (warning), `3` (critical) or `p` (person near on/off) in the Serial Monitor. If the face is upside down, change `tft.setRotation(1)` to `3`.

---

[← Back to docs](README.md) · [README](../README.md)
