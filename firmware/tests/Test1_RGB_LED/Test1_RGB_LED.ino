// =====================================================================
//  RetroFit Bot - TEST 1: RGB status LED          (partial prototype, TRL-2)
//  Wiring: R -> GPIO 21, G -> GPIO 22, B -> GPIO 23, each through 220 ohm.
//          Long (common) leg -> GND.  For a common-anode LED set COMMON_ANODE
//          to true and connect the long leg to 3V3 instead.
//  Expected: LED cycles RED, GREEN, BLUE, WHITE, OFF and the Serial Monitor
//  (115200 baud) prints the colour it should be showing.
//  If the printed name and the real colour do not match, swap the wires.
//  (We had to swap the GPIO 21 and GPIO 22 wires.)
// =====================================================================
const int R = 21, G = 22, B = 23;
const bool COMMON_ANODE = false;

void led(bool r, bool g, bool b) {
  digitalWrite(R, r ^ COMMON_ANODE);
  digitalWrite(G, g ^ COMMON_ANODE);
  digitalWrite(B, b ^ COMMON_ANODE);
}

void show(const char* name, bool r, bool g, bool b) {
  Serial.print("Should be: ");
  Serial.println(name);
  led(r, g, b);
  delay(1000);
}

void setup() {
  Serial.begin(115200);
  pinMode(R, OUTPUT);
  pinMode(G, OUTPUT);
  pinMode(B, OUTPUT);
  Serial.println("TEST 1 - RGB LED");
}

void loop() {
  show("RED",   1, 0, 0);
  show("GREEN", 0, 1, 0);
  show("BLUE",  0, 0, 1);
  show("WHITE", 1, 1, 1);
  show("OFF",   0, 0, 0);
}
