// =====================================================================
//  RetroFit Bot - TEST 3: DHT temperature sensor   (partial prototype, TRL-2)
//  Library: "DHT sensor library" by Adafruit (click "Install All").
//  Wiring: VCC -> 3V3, GND -> GND, DATA -> GPIO 33.
//          A bare 4-pin sensor also needs 4.7 kohm from DATA to 3V3
//          (3-pin modules already have it).
//  The sketch tries BOTH sensor types, because the blue DHT11 and the
//  white DHT22 look similar.
//  Expected (Serial Monitor, 115200 baud, and the RGB LED from Test 1):
//    GREEN = DHT11 works   BLUE = DHT22 works   RED = no reading
// =====================================================================
#include <DHT.h>

#define DHTPIN 33
DHT d11(DHTPIN, DHT11);
DHT d22(DHTPIN, DHT22);

const int R = 21, G = 22, B = 23;
void led(bool r, bool g, bool b) {
  digitalWrite(R, r);
  digitalWrite(G, g);
  digitalWrite(B, b);
}

void setup() {
  Serial.begin(115200);
  pinMode(R, OUTPUT);
  pinMode(G, OUTPUT);
  pinMode(B, OUTPUT);
  d11.begin();
  d22.begin();
  Serial.println("TEST 3 - DHT temperature (trying DHT11 and DHT22)");
}

void loop() {
  delay(2000);                               // DHT sensors need 2 s between readings
  float t11 = d11.readTemperature();
  delay(100);
  float t22 = d22.readTemperature();

  if (!isnan(t11)) {
    Serial.print("DHT11 works: ");
    Serial.print(t11, 1);
    Serial.println(" C");
    led(0, 1, 0);
  } else if (!isnan(t22)) {
    Serial.print("DHT22 works: ");
    Serial.print(t22, 1);
    Serial.println(" C");
    led(0, 0, 1);
  } else {
    Serial.println("No reading - check VCC (3V3), GND and DATA (GPIO 33)");
    led(1, 0, 0);
  }
}
