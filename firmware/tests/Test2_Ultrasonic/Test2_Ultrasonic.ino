// =====================================================================
//  RetroFit Bot - TEST 2: HC-SR04 distance sensor  (partial prototype, TRL-2)
//  Wiring: VCC -> VIN (5 V), GND -> GND, TRIG -> GPIO 5,
//          ECHO -> 1 kohm -> GPIO 35, plus 2 kohm from GPIO 35 to GND.
//          (The two resistors turn the 5 V echo pulse into about 3.3 V,
//           which protects the ESP32 input.)
//  Expected: distance in cm five times a second; "PERSON NEAR" below 50 cm.
// =====================================================================
const int TRIG = 5, ECHO = 35;
const long NEAR_CM = 50;

long readCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;   // 0 = no echo within about 5 m
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.println("TEST 2 - HC-SR04 distance");
}

void loop() {
  long cm = readCm();
  Serial.print("Distance: ");
  if (cm == 0) {
    Serial.print("no echo");
  } else {
    Serial.print(cm);
    Serial.print(" cm");
  }
  if (cm > 0 && cm < NEAR_CM) Serial.print("   <-- PERSON NEAR");
  Serial.println();
  delay(200);
}
