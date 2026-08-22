// L298N car: wrap moveForward / moveBackward. Price = $0.01 × seconds.
// Fill in values from https://app.0xbs.org
// Board: ESP32. Libraries: OxBS, PubSubClient, ArduinoJson v7.
#include <OxBS.h>

const char *WIFI_SSID = "YOUR_WIFI_SSID";
const char *WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char *CONNECTOR_ID = "YOUR_CONNECTOR_ID";
const char *API_KEY = "YOUR_API_KEY";
const char *FORWARD_SERVICE_ID = "YOUR_FORWARD_SERVICE_ID";
const char *BACKWARD_SERVICE_ID = "YOUR_BACKWARD_SERVICE_ID";

const int motor1Pin1 = 12; // IN1
const int motor1Pin2 = 13; // IN2
const int motor2Pin1 = 14; // IN3
const int motor2Pin2 = 27; // IN4

OxBS oxbs;

void moveForward() {
  digitalWrite(motor1Pin1, HIGH);
  digitalWrite(motor1Pin2, LOW);
  digitalWrite(motor2Pin1, HIGH);
  digitalWrite(motor2Pin2, LOW);
}

void moveBackward() {
  digitalWrite(motor1Pin1, LOW);
  digitalWrite(motor1Pin2, HIGH);
  digitalWrite(motor2Pin1, LOW);
  digitalWrite(motor2Pin2, HIGH);
}

void stopMotors() {
  digitalWrite(motor1Pin1, LOW);
  digitalWrite(motor1Pin2, LOW);
  digitalWrite(motor2Pin1, LOW);
  digitalWrite(motor2Pin2, LOW);
}

int driveSeconds(JsonVariantConst args) {
  return constrain((int)(args["seconds"] | 1), 1, 6);
}

String priceDrive(JsonVariantConst args) {
  return OxBS::usd(driveSeconds(args) * 0.01f);
}

void setup() {
  pinMode(motor1Pin1, OUTPUT);
  pinMode(motor1Pin2, OUTPUT);
  pinMode(motor2Pin1, OUTPUT);
  pinMode(motor2Pin2, OUTPUT);
  stopMotors();

  oxbs.wrap(FORWARD_SERVICE_ID, [](JsonVariantConst args, JsonObject result) {
    int seconds = driveSeconds(args);
    moveForward();
    oxbs.wait(seconds * 1000);
    stopMotors();
    result["action"] = "forward";
    result["seconds"] = seconds;
  });
  oxbs.setPrice(FORWARD_SERVICE_ID, priceDrive);

  oxbs.wrap(BACKWARD_SERVICE_ID, [](JsonVariantConst args, JsonObject result) {
    int seconds = driveSeconds(args);
    moveBackward();
    oxbs.wait(seconds * 1000);
    stopMotors();
    result["action"] = "backward";
    result["seconds"] = seconds;
  });
  oxbs.setPrice(BACKWARD_SERVICE_ID, priceDrive);

  oxbs.begin(WIFI_SSID, WIFI_PASS, CONNECTOR_ID, API_KEY);
}

void loop() {
  oxbs.loop();
}
