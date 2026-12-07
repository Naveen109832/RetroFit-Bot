// =====================================================================
//  RetroFit Bot - TEST 5: Wi-Fi link to the laptop server  (TRL-2)
//  1. On the laptop:  python server/RetroFitBot_server.py
//     It prints the address to use, e.g. http://192.168.1.10:8000/data
//  2. Put your hotspot name, password and that address below, then upload.
//     (The ESP32 only works with 2.4 GHz Wi-Fi.)
//  Expected: "Sent OK (200)" every 2 s in the Serial Monitor, the server
//  window prints "RetroFit Bot connected" and the dashboard shows the
//  test reading (30 C, 200 Hz, NORMAL).
// =====================================================================
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_NAME = "YOUR_HOTSPOT_NAME";
const char* WIFI_PASS = "YOUR_HOTSPOT_PASSWORD";
const char* SERVER    = "http://192.168.1.10:8000/data";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASS);
  Serial.print("Connecting to Wi-Fi");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    delay(300);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(" connected! Bot IP: ");
    Serial.println(WiFi.localIP().toString());
  } else {
    Serial.println(" FAILED - check name, password and that the hotspot is 2.4 GHz");
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(2000);
    return;
  }
  HTTPClient http;
  http.setConnectTimeout(1000);
  http.setTimeout(1000);
  http.begin(SERVER);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST("{\"temp\":30.0,\"normalTemp\":30.0,\"freq\":200,\"normalFreq\":200,"
                       "\"tonal\":true,\"index\":1.0,\"sound\":300,\"ratio\":1.0,\"cm\":200,"
                       "\"near\":false,\"state\":\"NORMAL\",\"soundAlert\":false,"
                       "\"freqAlert\":false,\"tempAlert\":false}");
  http.end();
  if (code == 200) {
    Serial.println("Sent OK (200)");
  } else {
    Serial.print("Send failed, code ");
    Serial.println(code);
  }
  delay(2000);
}
