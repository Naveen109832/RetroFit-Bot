// RetroFit Bot - LCD face + SIMULATED sensors + live dashboard
// ESP32 + 2.4" ILI9341 TFT shield (TFT_eSPI, same User_Setup.h that already works for you)
//
// No sensors needed. The bot makes up normal readings, sends them to the laptop server,
// and draws its face from the state the server answers with, so the LCD face always
// matches the dashboard. You change the situation from  http://<laptop-ip>:8000/control
// (Warning / Critical / Person near). Or type 1 / 2 / 3 / p in the Serial Monitor.

#include <TFT_eSPI.h>
#include <WiFi.h>
#include <HTTPClient.h>

// ======== CHANGE THESE 3 LINES ========
const char* WIFI_NAME = "YOUR_HOTSPOT_NAME";
const char* WIFI_PASS = "YOUR_HOTSPOT_PASSWORD";
const char* SERVER    = "http://192.168.1.10:8000/data";   // use the address the server prints when it starts
// ======================================

TFT_eSPI    tft = TFT_eSPI();
TFT_eSprite eyeSpr = TFT_eSprite(&tft);

const uint16_t BG_COLOR = TFT_BLACK;
const uint16_t SHINE    = TFT_WHITE;
uint16_t faceColor = TFT_GREEN;

// Eye geometry (landscape 320 x 240)
const int EYE_W = 70, EYE_H = 80, EYE_R = 16;
const int L_EYE_X = 70, R_EYE_X = 180, EYE_Y = 50;
const int CLR_X = 45, CLR_Y = 30, CLR_W = 230, CLR_H = 120;

int lookX = 0, lookY = 0;
TFT_eSPI* canvas = &tft;
int ox = 0, oy = 0;
bool useSprite = false;

// ---------- state ----------
enum Mood { M_NORMAL, M_NEAR, M_WARNING, M_CRITICAL };
Mood mood = M_NORMAL;
bool online = false;

// simulated "situation" (what the fake sensors currently read)
const float NORMAL_TEMP = 30.0, NORMAL_FREQ = 200.0;
float baseTemp = 30.0, baseFreq = 200.0;   // chosen situation
float simTemp = 30.0, simFreq = 200.0;     // what is "read" (base + noise)
bool  simNear = false;

// ---------- canvas helpers ----------
void beginEyes() { canvas->fillRect(CLR_X + ox, CLR_Y + oy, CLR_W, CLR_H, BG_COLOR); }
void showEyes()  { if (useSprite) eyeSpr.pushSprite(CLR_X, CLR_Y); }

// ---------- drawing ----------
void drawFrame() {
  tft.drawRoundRect(6, 6, 308, 228, 24, faceColor);
  tft.drawRoundRect(8, 8, 304, 224, 22, faceColor);
  tft.fillCircle(24, 24, 4, faceColor);
  tft.fillCircle(296, 24, 4, faceColor);
  tft.fillCircle(24, 216, 4, faceColor);
  tft.fillCircle(296, 216, 4, faceColor);
}

void drawOneEye(int x, int openH) {
  int cy = EYE_Y + EYE_H / 2 + lookY;
  int r  = min(EYE_R, openH / 2);
  canvas->fillRoundRect(x + lookX + ox, cy - openH / 2 + oy, EYE_W, openH, r, faceColor);
  if (openH > 30) canvas->fillRect(x + lookX + 12 + ox, cy - openH / 2 + 12 + oy, 12, 12, SHINE);
}

void drawEyes(int openH) {
  beginEyes();
  drawOneEye(L_EYE_X, openH);
  drawOneEye(R_EYE_X, openH);
  showEyes();
}

void drawHappyEyes() {           // ^ ^
  beginEyes();
  int xs[2] = { L_EYE_X, R_EYE_X };
  for (int i = 0; i < 2; i++) {
    int x = xs[i] + ox, baseY = EYE_Y + 70 + oy, peakY = EYE_Y + 30 + oy;
    for (int t = 0; t < 10; t++) {
      canvas->drawLine(x, baseY + t, x + EYE_W / 2, peakY + t, faceColor);
      canvas->drawLine(x + EYE_W / 2, peakY + t, x + EYE_W, baseY + t, faceColor);
    }
  }
  showEyes();
}

// type: 0 = smile, 1 = flat (worried), 2 = frown (alarmed)
void drawMouth(int type) {
  tft.fillRect(90, 160, 140, 50, BG_COLOR);
  const int curve[7] = { 0, 10, 16, 18, 16, 10, 0 };
  for (int i = 0; i < 7; i++) {
    int y;
    if (type == 0)      y = 170 + curve[i];
    else if (type == 1) y = 182;
    else                y = 196 - curve[i];
    tft.fillRect(104 + i * 16, y, 12, 12, faceColor);
  }
}

int baseOpen() { return mood == M_WARNING ? 46 : EYE_H; }

void drawFace() {                // eyes + mouth for the current mood
  if (mood == M_NEAR) drawHappyEyes(); else drawEyes(baseOpen());
  drawMouth(mood == M_NORMAL || mood == M_NEAR ? 0 : (mood == M_WARNING ? 1 : 2));
}

void drawStatus(const char* label) {
  tft.setTextColor(faceColor, BG_COLOR);
  tft.setTextSize(1);
  tft.setTextPadding(200);
  tft.setTextDatum(MC_DATUM);
  char line[64];
  snprintf(line, sizeof(line), "%s  %.0f Hz  %.1f C%s", label, simFreq, simTemp, online ? "" : "  OFFLINE");
  tft.drawString(line, 160, 222);
  tft.setTextDatum(TL_DATUM);
}

const char* moodName() {
  switch (mood) {
    case M_NEAR: return "PERSON NEAR";
    case M_WARNING: return "WARNING";
    case M_CRITICAL: return "CRITICAL";
    default: return "NORMAL";
  }
}

void applyMood(Mood m) {         // full redraw when the mood changes
  mood = m;
  switch (m) {
    case M_NEAR:     faceColor = tft.color565(62, 166, 255); break;
    case M_WARNING:  faceColor = TFT_YELLOW; break;
    case M_CRITICAL: faceColor = TFT_RED; break;
    default:         faceColor = TFT_GREEN; break;
  }
  lookX = 0; lookY = 0;
  tft.fillScreen(BG_COLOR);
  drawFrame();
  drawFace();
  drawStatus(moodName());
}

// ---------- animations ----------
void blink() {
  if (mood == M_NEAR) return;
  int open = baseOpen();
  for (int h = open; h >= 8; h -= 18) { drawEyes(h); delay(12); }
  delay(60);
  for (int h = 8; h <= open; h += 18) { drawEyes(h); delay(12); }
  drawEyes(open);
}

void lookTo(int tx, int ty) {
  if (mood == M_NEAR) return;
  while (lookX != tx || lookY != ty) {
    lookX += (tx > lookX) ? min(5, tx - lookX) : -min(5, lookX - tx);
    lookY += (ty > lookY) ? min(5, ty - lookY) : -min(5, lookY - ty);
    drawEyes(baseOpen());
    delay(15);
  }
}

// ---------- simulation + server ----------
Mood decide() {
  int ts = (simTemp >= NORMAL_TEMP + 8) ? 2 : (simTemp >= NORMAL_TEMP + 4) ? 1 : 0;
  float fi = 1 + 2 * fabs(simFreq - NORMAL_FREQ) / NORMAL_FREQ;
  int fs = (fi >= 3) ? 2 : (fi >= 2) ? 1 : 0;
  int s = max(ts, fs);
  if (s == 2) return M_CRITICAL;
  if (s == 1) return M_WARNING;
  return simNear ? M_NEAR : M_NORMAL;
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASS);
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 12000) delay(250);
  online = (WiFi.status() == WL_CONNECTED);
  if (online) {
    Serial.print("WiFi connected, bot IP: ");
    Serial.println(WiFi.localIP().toString());
  } else {
    Serial.println("WiFi NOT connected (offline simulation)");
  }
}

// sends the simulated reading, returns the state the server decided (so face = dashboard)
void sendToServer() {
  if (WiFi.status() != WL_CONNECTED) { online = false; WiFi.reconnect(); return; }
  online = true;

  float fi = 1 + 2 * fabs(simFreq - NORMAL_FREQ) / NORMAL_FREQ;
  const char* st = (decide() == M_CRITICAL) ? "CRITICAL" : (decide() == M_WARNING) ? "WARNING" : "NORMAL";
  bool tAlert = simTemp >= NORMAL_TEMP + 4;
  bool fAlert = fi >= 2;

  char body[420];
  snprintf(body, sizeof(body),
    "{\"sound\":300,\"normalSound\":300,\"ratio\":1.0,\"freq\":%.1f,\"normalFreq\":%.1f,\"tonal\":true,"
    "\"index\":%.2f,\"temp\":%.1f,\"normalTemp\":%.1f,\"cm\":%d,\"near\":%s,\"state\":\"%s\","
    "\"soundAlert\":false,\"freqAlert\":%s,\"tempAlert\":%s}",
    simFreq, NORMAL_FREQ, fi, simTemp, NORMAL_TEMP, simNear ? 20 : 200, simNear ? "true" : "false",
    st, fAlert ? "true" : "false", tAlert ? "true" : "false");

  HTTPClient http;
  http.begin(SERVER);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(1500);
  int code = http.POST(body);
  if (code == 200) {
    String r = http.getString();
    Mood m = M_NORMAL;
    if (r.indexOf("CRITICAL") >= 0) m = M_CRITICAL;
    else if (r.indexOf("WARNING") >= 0) m = M_WARNING;
    else if (r.indexOf("\"near\": true") >= 0) m = M_NEAR;
    if (m != mood) { applyMood(m); Serial.println(String("Face -> ") + moodName()); }
    else drawStatus(moodName());
  } else {
    Serial.println("POST failed: " + String(code));
    online = false;
  }
  http.end();
}

void handleSerial() {            // optional local control from the Serial Monitor
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '1') { baseTemp = 30; baseFreq = 200; simNear = false; }
    if (c == '2') { baseTemp = 35; baseFreq = 310; }
    if (c == '3') { baseTemp = 40; baseFreq = 420; }
    if (c == 'p') simNear = !simNear;
  }
}

// ---------- main ----------
unsigned long lastSend = 0, nextIdle = 0;

void setup() {
  Serial.begin(115200);
  tft.init();
  tft.setRotation(1);            // use 3 if upside down
  tft.fillScreen(BG_COLOR);
  randomSeed(esp_random());

  eyeSpr.setColorDepth(16);
  if (eyeSpr.createSprite(CLR_W, CLR_H)) {
    useSprite = true; canvas = &eyeSpr; ox = -CLR_X; oy = -CLR_Y;
  }

  tft.setTextColor(TFT_WHITE, BG_COLOR);
  tft.setTextSize(2);
  tft.setCursor(40, 110);
  tft.print("Connecting WiFi...");
  connectWiFi();

  applyMood(M_NORMAL);
}

void loop() {
  handleSerial();

  if (millis() - lastSend >= 1000) {
    lastSend = millis();
    // fake readings: stay near the chosen situation with a little noise
    simTemp = baseTemp + random(-3, 4) / 10.0;
    simFreq = baseFreq + random(-3, 4);
    sendToServer();
    if (!online) {                         // offline: decide locally so the face still works
      Mood m = decide();
      if (m != mood) applyMood(m); else drawStatus(moodName());
    }
  }

  if (millis() >= nextIdle) {
    int a = random(0, 10);
    if (mood == M_CRITICAL) {
      lookTo(-8, 0); lookTo(8, 0); lookTo(0, 0);      // alarm shake
    } else if (a < 5) blink();
    else if (a < 9) {
      const int spots[4][2] = { {-20, 0}, {20, 0}, {-15, -10}, {0, 0} };
      int s = random(0, 4);
      lookTo(spots[s][0], spots[s][1]);
    } else lookTo(0, 0);
    nextIdle = millis() + random(600, 1800);
  }
}
