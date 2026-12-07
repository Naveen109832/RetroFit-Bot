// Retro robot face for ESP32 + 2.4" ILI9341 TFT shield (8-bit parallel, TFT_eSPI)
// Flicker-free version: the eyes are drawn off-screen in a sprite, then pushed in one go.
// Uses the same User_Setup.h you already configured.

#include <TFT_eSPI.h>

TFT_eSPI    tft = TFT_eSPI();
TFT_eSprite eyeSpr = TFT_eSprite(&tft);

// ---------- Look & feel (change these to match your design) ----------
const uint16_t BG_COLOR   = TFT_BLACK;
const uint16_t FACE_COLOR = TFT_CYAN;     // try TFT_GREEN for a classic terminal look
const uint16_t SHINE      = TFT_WHITE;

// Eye geometry (landscape screen is 320 x 240)
const int EYE_W   = 70;
const int EYE_H   = 80;
const int EYE_R   = 16;     // corner roundness
const int L_EYE_X = 70;     // left eye, top-left x
const int R_EYE_X = 180;    // right eye, top-left x
const int EYE_Y   = 50;     // both eyes, top y

// Eye area (covers the full eye movement range). This is the sprite size.
const int CLR_X = 45, CLR_Y = 30, CLR_W = 230, CLR_H = 120;

int lookX = 0, lookY = 0;   // current gaze offset in pixels

// Where eye drawing goes: the sprite (smooth) or straight to the screen (fallback)
TFT_eSPI* canvas = &tft;
int ox = 0, oy = 0;          // coordinate offset for the canvas
bool useSprite = false;

void beginEyes() {
  canvas->fillRect(CLR_X + ox, CLR_Y + oy, CLR_W, CLR_H, BG_COLOR);
}

void showEyes() {
  if (useSprite) eyeSpr.pushSprite(CLR_X, CLR_Y);   // one fast transfer = no flicker
}

// ---------- Drawing ----------
void drawFrame() {
  tft.drawRoundRect(6, 6, 308, 228, 24, FACE_COLOR);
  tft.drawRoundRect(8, 8, 304, 224, 22, FACE_COLOR);
  // little "bolts" in the corners for the retro feel
  tft.fillCircle(24, 24, 4, FACE_COLOR);
  tft.fillCircle(296, 24, 4, FACE_COLOR);
  tft.fillCircle(24, 216, 4, FACE_COLOR);
  tft.fillCircle(296, 216, 4, FACE_COLOR);
}

void drawOneEye(int x, int openH) {
  int cy = EYE_Y + EYE_H / 2 + lookY;
  int r  = min(EYE_R, openH / 2);
  canvas->fillRoundRect(x + lookX + ox, cy - openH / 2 + oy, EYE_W, openH, r, FACE_COLOR);
  // highlight square, only when the eye is open enough
  if (openH > 30) {
    canvas->fillRect(x + lookX + 12 + ox, cy - openH / 2 + 12 + oy, 12, 12, SHINE);
  }
}

void drawEyes(int openH) {
  beginEyes();
  drawOneEye(L_EYE_X, openH);
  drawOneEye(R_EYE_X, openH);
  showEyes();
}

void drawHappyEyes() {   // ^ ^ shaped eyes
  beginEyes();
  int xs[2] = { L_EYE_X, R_EYE_X };
  for (int i = 0; i < 2; i++) {
    int x = xs[i] + ox, baseY = EYE_Y + 70 + oy, peakY = EYE_Y + 30 + oy;
    for (int t = 0; t < 10; t++) {   // thick lines
      canvas->drawLine(x, baseY + t, x + EYE_W / 2, peakY + t, FACE_COLOR);
      canvas->drawLine(x + EYE_W / 2, peakY + t, x + EYE_W, baseY + t, FACE_COLOR);
    }
  }
  showEyes();
}

void drawMouth(bool smile) {
  tft.fillRect(90, 165, 140, 45, BG_COLOR);
  // pixel-block mouth, 7 blocks
  const int smileY[7] = { 0, 10, 16, 18, 16, 10, 0 };
  for (int i = 0; i < 7; i++) {
    int y = smile ? 170 + smileY[i] : 180;
    tft.fillRect(104 + i * 16, y, 12, 12, FACE_COLOR);
  }
}

// ---------- Animations ----------
void blink() {
  for (int h = EYE_H; h >= 8; h -= 18) { drawEyes(h); delay(12); }
  delay(60);
  for (int h = 8; h <= EYE_H; h += 18) { drawEyes(h); delay(12); }
  drawEyes(EYE_H);
}

void lookTo(int tx, int ty) {
  while (lookX != tx || lookY != ty) {
    lookX += (tx > lookX) ? min(5, tx - lookX) : -min(5, lookX - tx);
    lookY += (ty > lookY) ? min(5, ty - lookY) : -min(5, lookY - ty);
    drawEyes(EYE_H);
    delay(15);
  }
}

void beHappy() {
  drawHappyEyes();
  drawMouth(true);
  delay(1500);
  drawEyes(EYE_H);
}

// ---------- Main ----------
void setup() {
  Serial.begin(115200);
  tft.init();
  tft.setRotation(1);           // landscape; use 3 if upside down
  tft.fillScreen(BG_COLOR);
  randomSeed(esp_random());

  // 230 x 120 x 16-bit = about 55 KB of RAM, which the ESP32 WROOM has to spare
  eyeSpr.setColorDepth(16);
  if (eyeSpr.createSprite(CLR_W, CLR_H)) {
    useSprite = true;
    canvas = &eyeSpr;
    ox = -CLR_X;                // sprite coordinates start at its own top-left
    oy = -CLR_Y;
    Serial.println("Sprite OK: smooth mode");
  } else {
    Serial.println("Not enough RAM for sprite: drawing directly (may flicker)");
  }

  drawFrame();
  drawEyes(EYE_H);
  drawMouth(true);

  tft.setTextColor(FACE_COLOR, BG_COLOR);
  tft.setTextSize(1);
  tft.setCursor(130, 218);
  tft.print("RETRO-BOT");
}

void loop() {
  int action = random(0, 10);

  if (action < 4) {
    blink();
  } else if (action < 8) {
    const int spots[5][2] = { {0, 0}, {-20, 0}, {20, 0}, {-15, -10}, {15, 10} };
    int s = random(0, 5);
    lookTo(spots[s][0], spots[s][1]);
  } else {
    lookTo(0, 0);
    beHappy();
  }

  delay(random(800, 2500));
}
