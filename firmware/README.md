# Firmware (Arduino sketches for the ESP32)

[← Back to README](../README.md) · Setup: [docs/software-setup.md](../docs/software-setup.md) · Wiring: [docs/hardware-setup.md](../docs/hardware-setup.md)

| Sketch | What it is | Libraries | Stage |
|---|---|---|---|
| [`RetroFitBot_full`](RetroFitBot_full/RetroFitBot_full.ino) | **Full bot**: learns normal for 6 s, FFT frequency + loudness, DHT11, HC-SR04, RGB LED, sends JSON every 1 s. Used at the FUSION demo (`LCD_TYPE 0`, face on the phone). | DHT sensor library | TRL-3/4 |
| [`RetroBot_Face`](RetroBot_Face/RetroBot_Face.ino) | Animated retro face on the 2.4" TFT (blinks, looks around, happy eyes). No Wi-Fi. | TFT_eSPI | TRL-4 |
| [`RetroBot_Face_Sim`](RetroBot_Face_Sim/RetroBot_Face_Sim.ino) | LCD face **synced with the dashboard**: sends simulated readings and draws the state the server returns. Serial keys `1` `2` `3` `p`. | TFT_eSPI | TRL-4 |
| [`tests/Test1_RGB_LED`](tests/Test1_RGB_LED/Test1_RGB_LED.ino) | LED colour order check | – | TRL-2 |
| [`tests/Test2_Ultrasonic`](tests/Test2_Ultrasonic/Test2_Ultrasonic.ino) | distance in cm, person < 50 cm | – | TRL-2 |
| [`tests/Test3_DHT_Temperature`](tests/Test3_DHT_Temperature/Test3_DHT_Temperature.ino) | tries DHT11 and DHT22 | DHT sensor library | TRL-2 |
| [`tests/Test4_INMP441_Mic`](tests/Test4_INMP441_Mic/Test4_INMP441_Mic.ino) | loudness + main frequency; try a 440 Hz tone | – | TRL-2 |
| [`tests/Test5_WiFi_Server`](tests/Test5_WiFi_Server/Test5_WiFi_Server.ino) | sends a test reading to the laptop server | – | TRL-2 |

- **Board:** ESP32 Dev Module · **esp32 package 2.0.17** · Upload 115200 · Flash 40 MHz · DIO.
- **Before uploading:** unplug the wire on GPIO 12 (strapping pin).
- **Wi-Fi sketches:** change `WIFI_NAME`, `WIFI_PASS` and `SERVER` at the top. Never commit your real password to GitHub.
