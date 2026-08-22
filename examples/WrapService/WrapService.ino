// Wrap any existing function as a 0xBS service.
// Fill in values from https://app.0xbs.org (device → connectorId, apiKey, service id).
// Board: ESP32. Libraries: OxBS, PubSubClient, ArduinoJson v7.
#include <OxBS.h>

const char *WIFI_SSID = "YOUR_WIFI_SSID";
const char *WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char *CONNECTOR_ID = "YOUR_CONNECTOR_ID";
const char *API_KEY = "YOUR_API_KEY";
const char *SERVICE_ID = "YOUR_SERVICE_ID";

const int LED = 2;  // ESP32-C3: use 8

OxBS oxbs;

void blinkOnce() {
  digitalWrite(LED, HIGH);
  oxbs.wait(200);
  digitalWrite(LED, LOW);
}

void setup() {
  pinMode(LED, OUTPUT);

  oxbs.wrap(SERVICE_ID, [](JsonVariantConst args, JsonObject result) {
    int times = constrain((int)(args["times"] | 1), 1, 10);
    for (int i = 0; i < times; i++) blinkOnce();
    result["blinks"] = times;
  });
  oxbs.setPrice(SERVICE_ID, "$0.01");

  oxbs.begin(WIFI_SSID, WIFI_PASS, CONNECTOR_ID, API_KEY);
}

void loop() {
  oxbs.loop();
}
