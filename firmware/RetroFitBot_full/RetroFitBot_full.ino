// =====================================================================
//  RetroFit Bot - FULL PROGRAM (version used at the FUSION 24 hrs Hackathon)
//  Frequency analysis (FFT) + temperature + distance + RGB LED + Wi-Fi
//  Team 114-INNOVEX, KPRIET  |  Board: ESP32 Dev Module, esp32 core 2.0.17
//  Libraries: Adafruit "DHT sensor library" (+ Adafruit Unified Sensor)
//  Upload tip: unplug the wire on GPIO 12 while uploading (strapping pin).
// =====================================================================
#include <WiFi.h>
#include <HTTPClient.h>
#include <driver/i2s.h>
#include <DHT.h>

// ================== CHANGE THESE LINES ==================
const char* WIFI_NAME = "YOUR_HOTSPOT_NAME";
const char* WIFI_PASS = "YOUR_HOTSPOT_PASSWORD";
const char* SERVER    = "http://192.168.1.10:8000/data";   // use the address the server prints when it starts

// Built-in LCD driver (no library):  1 = ILI9341-type, 2 = ILI9325-type, 0 = no LCD.
// At the FUSION demo we used 0 and showed the face on a phone (http://<laptop-ip>:8000/face).
// The LCD face now works with the TFT_eSPI library - see firmware/RetroBot_Face_Sim.
#define LCD_TYPE 0

#define DHTTYPE DHT11        // BLUE sensor = DHT11, WHITE sensor = DHT22
// ========================================================

// ---------- pins ----------
// Display (LCD_RD -> 3V3, LCD_CS -> GND, display 5V and 3V3 -> ESP32 3V3)
const int PIN_WR = 4, PIN_RS = 15, PIN_RST = 32;
const int LCD_DATA[8] = {12, 13, 26, 25, 17, 16, 27, 14};   // LCD_D0 ... LCD_D7
#define DHTPIN 33                       // temperature sensor DATA
const int TRIG = 5, ECHO = 35;          // distance sensor
const int R = 21, G = 22, B = 23;       // RGB LED
const bool COMMON_ANODE = false;
#define MIC_SCK 19
#define MIC_WS  18
#define MIC_SD  34

DHT dht(DHTPIN, DHTTYPE);

// ---------- colours (RGB565) ----------
#define C_BLACK  0x0000
#define C_WHITE  0xFFFF
#define C_GREEN  0x07E0
#define C_BLUE   0x041F
#define C_YELLOW 0xFFE0
#define C_RED    0xF800
#define C_PURPLE 0x801F

// ---------- learned "normal" values ----------
float normalLevel = 1;     // normal loudness
float normalFreq  = 0;     // normal machine frequency in Hz (0 = no steady tone heard)
float normalTemp  = NAN;
float tempC       = NAN;
float smoothIndex = 1;
unsigned long lastTemp = 0, lastSend = 0, lastWifiTry = 0, lastBlink = 0;

// =====================================================================
//  DISPLAY (8-bit parallel, no library)
// =====================================================================
void lcdBus(uint8_t v) {
  for (int i = 0; i < 8; i++) digitalWrite(LCD_DATA[i], (v >> i) & 1);
  digitalWrite(PIN_WR, LOW);
  digitalWrite(PIN_WR, HIGH);
}
void lcdCmd(uint8_t c) { digitalWrite(PIN_RS, LOW); lcdBus(c); digitalWrite(PIN_RS, HIGH); }
void lcdDat(uint8_t d) { lcdBus(d); }
void lcdReg(uint16_t r, uint16_t v) {
  digitalWrite(PIN_RS, LOW);  lcdBus(r >> 8); lcdBus(r & 0xFF);
  digitalWrite(PIN_RS, HIGH); lcdBus(v >> 8); lcdBus(v & 0xFF);
}

void lcdBegin() {
  if (LCD_TYPE == 0) return;
  pinMode(PIN_WR, OUTPUT); pinMode(PIN_RS, OUTPUT); pinMode(PIN_RST, OUTPUT);
  digitalWrite(PIN_WR, HIGH); digitalWrite(PIN_RS, HIGH);
  for (int i = 0; i < 8; i++) pinMode(LCD_DATA[i], OUTPUT);
  digitalWrite(PIN_RST, HIGH); delay(5);
  digitalWrite(PIN_RST, LOW);  delay(20);
  digitalWrite(PIN_RST, HIGH); delay(150);
  if (LCD_TYPE == 1) {                       // ILI9341 type
    lcdCmd(0x01); delay(150);
    lcdCmd(0x11); delay(150);
    lcdCmd(0x3A); lcdDat(0x55);
    lcdCmd(0x36); lcdDat(0x48);
    lcdCmd(0x29); delay(20);
  } else {                                   // ILI9325 / SPFD5408 type
    lcdReg(0x00E5,0x78F0); lcdReg(0x0001,0x0100); lcdReg(0x0002,0x0700); lcdReg(0x0003,0x1030);
    lcdReg(0x0004,0x0000); lcdReg(0x0008,0x0207); lcdReg(0x0009,0x0000); lcdReg(0x000A,0x0000);
    lcdReg(0x000C,0x0000); lcdReg(0x000D,0x0000); lcdReg(0x000F,0x0000);
    lcdReg(0x0010,0x0000); lcdReg(0x0011,0x0007); lcdReg(0x0012,0x0000); lcdReg(0x0013,0x0000); delay(200);
    lcdReg(0x0010,0x1690); lcdReg(0x0011,0x0227); delay(50);
    lcdReg(0x0012,0x000D); delay(50);
    lcdReg(0x0013,0x1200); lcdReg(0x0029,0x000A); lcdReg(0x002B,0x000D); delay(50);
    lcdReg(0x0050,0); lcdReg(0x0051,239); lcdReg(0x0052,0); lcdReg(0x0053,319);
    lcdReg(0x0060,0xA700); lcdReg(0x0061,0x0001); lcdReg(0x006A,0x0000);
    lcdReg(0x0090,0x0010); lcdReg(0x0092,0x0600); lcdReg(0x0007,0x0133); delay(20);
  }
}

void fillRect(int x, int y, int w, int h, uint16_t c) {
  if (LCD_TYPE == 0 || w <= 0 || h <= 0) return;
  int x1 = x + w - 1, y1 = y + h - 1;
  if (LCD_TYPE == 1) {
    lcdCmd(0x2A); lcdDat(x >> 8); lcdDat(x & 0xFF); lcdDat(x1 >> 8); lcdDat(x1 & 0xFF);
    lcdCmd(0x2B); lcdDat(y >> 8); lcdDat(y & 0xFF); lcdDat(y1 >> 8); lcdDat(y1 & 0xFF);
    lcdCmd(0x2C);
  } else {
    lcdReg(0x0050, x); lcdReg(0x0051, x1); lcdReg(0x0052, y); lcdReg(0x0053, y1);
    lcdReg(0x0020, x); lcdReg(0x0021, y);
    digitalWrite(PIN_RS, LOW); lcdBus(0x00); lcdBus(0x22); digitalWrite(PIN_RS, HIGH);
  }
  uint8_t hi = c >> 8, lo = c & 0xFF;
  for (long i = 0; i < (long)w * h; i++) { lcdBus(hi); lcdBus(lo); }
}

// ---------- robot face ----------
uint16_t faceColor = 0;
int faceMood = -1;              // 0 happy, 1 flat, 2 sad

void drawEyes(uint16_t c) {
  fillRect(50, 90, 55, 70, c);
  fillRect(135, 90, 55, 70, c);
}
void drawFace(uint16_t c, int mood) {
  if (c == faceColor && mood == faceMood) return;      // nothing changed
  faceColor = c; faceMood = mood;
  drawEyes(c);
  fillRect(60, 205, 120, 50, C_BLACK);                  // clear mouth area
  if (mood == 0) {                                      // happy smile
    fillRect(85, 236, 70, 12, c);
    fillRect(71, 222, 16, 16, c); fillRect(153, 222, 16, 16, c);
  } else if (mood == 1) {                               // flat
    fillRect(75, 228, 90, 12, c);
  } else {                                              // sad
    fillRect(85, 214, 70, 12, c);
    fillRect(71, 224, 16, 16, c); fillRect(153, 224, 16, 16, c);
  }
  fillRect(0, 300, 240, 20, c);                         // status bar at the bottom
}
void blink() {
  if (LCD_TYPE == 0) return;
  drawEyes(C_BLACK);
  fillRect(50, 122, 55, 6, faceColor);
  fillRect(135, 122, 55, 6, faceColor);
  delay(120);
  fillRect(50, 122, 55, 6, C_BLACK);
  fillRect(135, 122, 55, 6, C_BLACK);
  drawEyes(faceColor);
}

// =====================================================================
//  LED + DISTANCE
// =====================================================================
void led(bool r, bool g, bool b) {
  digitalWrite(R, r ^ COMMON_ANODE);
  digitalWrite(G, g ^ COMMON_ANODE);
  digitalWrite(B, b ^ COMMON_ANODE);
}
void showStatus(uint16_t col, int mood) {   // LED + face together
  if (col == C_RED) led(1,0,0);
  else if (col == C_YELLOW) led(1,1,0);
  else if (col == C_BLUE) led(0,0,1);
  else if (col == C_GREEN) led(0,1,0);
  else if (col == C_PURPLE) led(1,0,1);
  else led(1,1,1);
  drawFace(col, mood);
}
long readCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;
}

// =====================================================================
//  MICROPHONE: loudness + FREQUENCY (FFT)
// =====================================================================
#define SAMPLE_RATE 16000
#define NFFT 512                      // 512 samples = 32 ms, 31 Hz per FFT step
int32_t micRaw[NFFT];
float vRe[NFFT], vIm[NFFT];

void micBegin() {
  i2s_config_t cfg = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate = SAMPLE_RATE,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
    .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT,
    .communication_format = I2S_COMM_FORMAT_STAND_I2S,
    .intr_alloc_flags = 0,
    .dma_buf_count = 4,
    .dma_buf_len = 256,
    .use_apll = false
  };
  i2s_pin_config_t pins = {
    .mck_io_num = I2S_PIN_NO_CHANGE,
    .bck_io_num = MIC_SCK,
    .ws_io_num = MIC_WS,
    .data_out_num = I2S_PIN_NO_CHANGE,
    .data_in_num = MIC_SD
  };
  i2s_driver_install(I2S_NUM_0, &cfg, 0, NULL);
  i2s_set_pin(I2S_NUM_0, &pins);
}

void fft(float *re, float *im, int n) {
  for (int i = 1, j = 0; i < n; i++) {
    int bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { float t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (int len = 2; len <= n; len <<= 1) {
    float ang = -2 * PI / len, wr = cosf(ang), wi = sinf(ang);
    for (int i = 0; i < n; i += len) {
      float cr = 1, ci = 0;
      for (int k = 0; k < len / 2; k++) {
        int a = i + k, b = i + k + len / 2;
        float tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        float ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}
float binMag(int k) { return sqrtf(vRe[k] * vRe[k] + vIm[k] * vIm[k]); }

// One 32 ms frame: returns loudness, gives the main frequency and whether it is a steady tone
float readFrame(float &freqHz, bool &tonal) {
  size_t total = 0;
  while (total < sizeof(micRaw)) {
    size_t got = 0;
    i2s_read(I2S_NUM_0, (char*)micRaw + total, sizeof(micRaw) - total, &got, portMAX_DELAY);
    total += got;
  }
  double mean = 0;
  for (int i = 0; i < NFFT; i++) { micRaw[i] >>= 14; mean += micRaw[i]; }
  mean /= NFFT;
  double sum = 0;
  for (int i = 0; i < NFFT; i++) {
    float s = micRaw[i] - mean;
    sum += s * s;
    vRe[i] = s * (0.5f - 0.5f * cosf(2 * PI * i / (NFFT - 1)));   // Hann window
    vIm[i] = 0;
  }
  fft(vRe, vIm, NFFT);
  int best = 2; float bestMag = 0, tot = 0;
  for (int k = 2; k < NFFT / 2; k++) {        // 62 Hz ... 8000 Hz
    float m = binMag(k); tot += m;
    if (m > bestMag) { bestMag = m; best = k; }
  }
  float avg = tot / (NFFT / 2 - 2);
  tonal = (avg > 0) && (bestMag > 6 * avg);
  float delta = 0;
  if (best > 2 && best < NFFT / 2 - 1) {
    float a = binMag(best - 1), c = binMag(best + 1), den = a - 2 * bestMag + c;
    if (den != 0) delta = 0.5f * (a - c) / den;
  }
  freqHz = (best + delta) * SAMPLE_RATE / (float)NFFT;
  return sqrt(sum / NFFT);
}

// 4 frames (~130 ms): average loudness + main frequency
float listen(float &freqHz, bool &tonal) {
  float lvl = 0, fs[4]; int nt = 0;
  for (int k = 0; k < 4; k++) {
    float f; bool t;
    lvl += readFrame(f, t);
    if (t) fs[nt++] = f;
  }
  tonal = nt >= 2;
  if (nt == 0) freqHz = 0;
  else {                                       // median of the tonal frames
    for (int i = 0; i < nt; i++) for (int j = i + 1; j < nt; j++) if (fs[j] < fs[i]) { float t = fs[i]; fs[i] = fs[j]; fs[j] = t; }
    freqHz = fs[nt / 2];
  }
  return lvl / 4;
}

// =====================================================================
//  WIFI
// =====================================================================
void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASS);
  Serial.print("Connecting to WiFi");
  showStatus(C_PURPLE, 1);                     // PURPLE = connecting
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) { delay(300); Serial.print("."); }
  if (WiFi.status() == WL_CONNECTED) { Serial.print(" connected! IP: "); Serial.println(WiFi.localIP()); }
  else Serial.println(" FAILED - check name, password, 2.4 GHz");
}

String jnum(float v, int dp) { return isnan(v) ? String("null") : String(v, dp); }

void sendData(float level, float freq, bool tonal, float ratio, float index, long cm, bool near,
              String state, bool soundAlert, bool freqAlert, bool tempAlert) {
  if (WiFi.status() != WL_CONNECTED) return;
  String json = "{";
  json += "\"sound\":" + String(level, 1);
  json += ",\"normalSound\":" + String(normalLevel, 1);
  json += ",\"ratio\":" + String(ratio, 2);
  json += ",\"freq\":" + String(freq, 0);
  json += ",\"normalFreq\":" + String(normalFreq, 0);
  json += ",\"tonal\":" + String(tonal ? "true" : "false");
  json += ",\"index\":" + String(index, 2);
  json += ",\"temp\":" + jnum(tempC, 1);
  json += ",\"normalTemp\":" + jnum(normalTemp, 1);
  json += ",\"cm\":" + String(cm);
  json += ",\"near\":" + String(near ? "true" : "false");
  json += ",\"state\":\"" + state + "\"";
  json += ",\"soundAlert\":" + String(soundAlert ? "true" : "false");
  json += ",\"freqAlert\":" + String(freqAlert ? "true" : "false");
  json += ",\"tempAlert\":" + String(tempAlert ? "true" : "false");
  json += "}";
  HTTPClient http;
  http.setConnectTimeout(800);
  http.setTimeout(800);
  http.begin(SERVER);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(json);
  http.end();
  if (code != 200) { Serial.print("Send failed, code "); Serial.println(code); }
}

// =====================================================================
//  SETUP
// =====================================================================
void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
  pinMode(R, OUTPUT); pinMode(G, OUTPUT); pinMode(B, OUTPUT);

  lcdBegin();
  fillRect(0, 0, 240, 320, C_BLACK);           // clear the screen once
  dht.begin();
  connectWiFi();
  micBegin();
  float f; bool t;
  for (int i = 0; i < 4; i++) listen(f, t);    // let the mic settle

  // ---- LEARN normal for 6 seconds (face + LED = WHITE) ----
  Serial.println("Learning normal sound, frequency and temperature...");
  showStatus(C_WHITE, 1);
  delay(1500);
  normalTemp = dht.readTemperature();
  double sum = 0; int count = 0;
  float freqs[64]; int nf = 0;
  unsigned long start = millis();
  while (millis() - start < 6000) {
    sum += listen(f, t); count++;
    if (t && nf < 64) freqs[nf++] = f;
  }
  normalLevel = max((float)(sum / count), 1.0f);
  if (nf >= 5) {                                // steady machine tone found -> median
    for (int i = 0; i < nf; i++) for (int j = i + 1; j < nf; j++) if (freqs[j] < freqs[i]) { float x = freqs[i]; freqs[i] = freqs[j]; freqs[j] = x; }
    normalFreq = freqs[nf / 2];
  }
  Serial.print("Normal loudness: "); Serial.print(normalLevel);
  Serial.print("  Normal frequency: "); Serial.print(normalFreq); Serial.print(" Hz");
  Serial.print("  Normal temp: "); Serial.println(normalTemp);
}

// =====================================================================
//  LOOP
// =====================================================================
void loop() {
  if (WiFi.status() != WL_CONNECTED && millis() - lastWifiTry > 10000) {
    lastWifiTry = millis(); WiFi.reconnect();
  }
  if (millis() - lastTemp > 2000) {
    float tt = dht.readTemperature();
    if (!isnan(tt)) tempC = tt;
    if (isnan(normalTemp) && !isnan(tt)) normalTemp = tt;
    lastTemp = millis();
  }

  // ---- listen ----
  float freq; bool tonal;
  float level = listen(freq, tonal);
  float ratio = level / normalLevel;                  // loudness compared to normal
  float freqIndex = 1;                                // frequency shift compared to normal
  if (normalFreq > 0 && tonal && ratio >= 0.5) {
    float shift = fabs(freq - normalFreq) / normalFreq;   // 0.5 = 50 % change
    freqIndex = 1 + 2 * shift;                            // 50 % -> 2 (warning), 100 % -> 3 (critical)
  }
  float index = min(max(ratio, freqIndex), 10.0f);
  smoothIndex = 0.6f * smoothIndex + 0.4f * index;

  long cm = readCm();
  bool someoneNear = (cm > 0 && cm < 50);

  int acousticState = (smoothIndex >= 3) ? 2 : (smoothIndex >= 2) ? 1 : 0;
  int tempState = 0;
  if (!isnan(tempC) && !isnan(normalTemp)) {
    if (tempC >= normalTemp + 8)      tempState = 2;
    else if (tempC >= normalTemp + 4) tempState = 1;
  }
  int worst = max(acousticState, tempState);

  if (worst == 2)       showStatus(C_RED, 2);       // CRITICAL: red, sad face
  else if (worst == 1)  showStatus(C_YELLOW, 1);    // WARNING: yellow, flat face
  else if (someoneNear) showStatus(C_BLUE, 0);      // person near: blue, happy
  else                  showStatus(C_GREEN, 0);     // NORMAL: green, happy

  if (millis() - lastBlink > 4000) { lastBlink = millis(); blink(); }

  String stateName = (worst == 2) ? "CRITICAL" : (worst == 1) ? "WARNING" : "NORMAL";
  bool soundAlert = acousticState > 0 && ratio >= 2;
  bool freqAlert  = acousticState > 0 && freqIndex >= 2;
  if (acousticState > 0 && !soundAlert && !freqAlert) soundAlert = true;   // smoothed alert still active
  if (millis() - lastSend > 1000) {
    lastSend = millis();
    sendData(level, freq, tonal, ratio, smoothIndex, cm, someoneNear, stateName, soundAlert, freqAlert, tempState > 0);
    Serial.print("Freq: "); Serial.print(tonal ? freq : 0, 0); Serial.print(" Hz (normal "); Serial.print(normalFreq, 0);
    Serial.print(")  Loud x"); Serial.print(ratio, 1); Serial.print("  Index "); Serial.print(smoothIndex, 1);
    Serial.print("  Temp "); Serial.print(tempC, 1); Serial.print("  Dist "); Serial.print(cm);
    Serial.print("  "); Serial.println(stateName);
  }
}
