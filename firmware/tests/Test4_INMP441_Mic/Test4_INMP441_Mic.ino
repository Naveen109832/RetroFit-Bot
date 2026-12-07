// =====================================================================
//  RetroFit Bot - TEST 4: INMP441 microphone + frequency (FFT)  (TRL-2)
//  Board: ESP32 Dev Module with esp32 core 2.0.17 (needed for driver/i2s.h).
//  Wiring: VDD -> 3V3 (NOT 5 V), GND -> GND, L/R -> GND,
//          SCK -> GPIO 19, WS -> GPIO 18, SD -> GPIO 34.
//          (If L/R is left loose the mic sends nothing.)
//  What it does: learns the room's quiet level for 2 s, then prints the
//  loudness compared to quiet and the main frequency of the sound.
//  Test: play a 440 Hz tone from a phone (any online tone generator)
//  about 10 cm from the mic - it should print about 440 Hz.
//  LED (from Test 1): GREEN quiet, YELLOW 2x louder, RED 3x louder,
//                     PURPLE = mic sends only zeros (check the wiring).
// =====================================================================
#include <driver/i2s.h>

#define MIC_SCK 19
#define MIC_WS  18
#define MIC_SD  34
const int R = 21, G = 22, B = 23;

#define SAMPLE_RATE 16000
#define NFFT 512                     // 512 samples = 32 ms, 31 Hz per FFT bin
int32_t micRaw[NFFT];
float vRe[NFFT], vIm[NFFT];
float quietLevel = 1;
bool allZero = true;

void led(bool r, bool g, bool b) {
  digitalWrite(R, r);
  digitalWrite(G, g);
  digitalWrite(B, b);
}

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

// One 32 ms frame: returns loudness (RMS), gives the main frequency and
// whether the sound is a steady tone (peak more than 6x the average).
float readFrame(float &freqHz, bool &tonal) {
  size_t total = 0;
  while (total < sizeof(micRaw)) {
    size_t got = 0;
    i2s_read(I2S_NUM_0, (char*)micRaw + total, sizeof(micRaw) - total, &got, portMAX_DELAY);
    total += got;
  }
  allZero = true;
  double mean = 0;
  for (int i = 0; i < NFFT; i++) {
    if (micRaw[i] != 0) allZero = false;
    micRaw[i] >>= 14;
    mean += micRaw[i];
  }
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
  for (int k = 2; k < NFFT / 2; k++) {
    float m = binMag(k); tot += m;
    if (m > bestMag) { bestMag = m; best = k; }
  }
  float avg = tot / (NFFT / 2 - 2);
  tonal = (avg > 0) && (bestMag > 6 * avg);
  float delta = 0;
  if (best > 2 && best < NFFT / 2 - 1) {
    float a = binMag(best - 1), c = binMag(best + 1), den = a - 2 * bestMag + c;
    if (den != 0) delta = 0.5f * (a - c) / den;   // parabolic interpolation
  }
  freqHz = (best + delta) * SAMPLE_RATE / (float)NFFT;
  return sqrt(sum / NFFT);
}

void setup() {
  Serial.begin(115200);
  pinMode(R, OUTPUT);
  pinMode(G, OUTPUT);
  pinMode(B, OUTPUT);
  micBegin();
  Serial.println("TEST 4 - INMP441 microphone. Stay quiet for 2 seconds...");
  led(1, 1, 1);
  float f; bool t;
  for (int i = 0; i < 8; i++) readFrame(f, t);          // let the mic settle
  double sum = 0; int n = 0;
  unsigned long t0 = millis();
  while (millis() - t0 < 2000) { sum += readFrame(f, t); n++; }
  quietLevel = max((float)(sum / max(n, 1)), 1.0f);
  Serial.print("Quiet level learned: ");
  Serial.println(quietLevel, 1);
}

void loop() {
  float freq; bool tonal;
  float level = readFrame(freq, tonal);
  float ratio = level / quietLevel;

  if (allZero)          led(1, 0, 1);   // PURPLE: no data from the mic
  else if (ratio >= 3)  led(1, 0, 0);   // RED
  else if (ratio >= 2)  led(1, 1, 0);   // YELLOW
  else                  led(0, 1, 0);   // GREEN

  Serial.print("Loudness x");
  Serial.print(ratio, 1);
  Serial.print("   Main frequency: ");
  if (allZero)    Serial.println("-- (mic sends zeros: check L/R -> GND, SD -> 34, VDD -> 3V3)");
  else if (tonal) { Serial.print(freq, 0); Serial.println(" Hz (steady tone)"); }
  else            Serial.println("no steady tone");
  delay(100);
}
