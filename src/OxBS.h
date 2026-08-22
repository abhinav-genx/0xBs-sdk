#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <functional>

#ifndef OXBS_MAX_SERVICES
#define OXBS_MAX_SERVICES 8
#endif

#ifndef OXBS_MQTT_HOST
#define OXBS_MQTT_HOST "h994eea0.ala.us-east-1.emqxsl.com"
#endif

#ifndef OXBS_MQTT_PORT
#define OXBS_MQTT_PORT 8883
#endif

// Wrap existing functions as 0xBS services.
//
//   oxbs.wrap(SERVICE_ID, onCall);
//   oxbs.setPrice(SERVICE_ID, onPrice);   // price from the call's arguments
//
// GET_QUOTE  -> onPrice(args) only, your function is not called
// GET_RESULT -> onCall(args, result), then reply
class OxBS {
public:
  using Args = JsonVariantConst;
  using Result = JsonObject;
  using Handler = std::function<void(Args args, Result result)>;
  using RunFn = std::function<void(Args args)>;
  using PriceFn = std::function<String(Args args)>;

  static String usd(float amount) {
    char buf[16];
    snprintf(buf, sizeof(buf), "$%.2f", amount);
    return String(buf);
  }

  void begin(const char *wifiSsid, const char *wifiPass, const char *connectorId,
             const char *apiKey, const char *mqttHost = OXBS_MQTT_HOST,
             uint16_t mqttPort = OXBS_MQTT_PORT) {
    instance() = this;
    ssid_ = wifiSsid;
    wifiPass_ = wifiPass;
    connectorId_ = connectorId;
    apiKey_ = apiKey;
    mqttHost_ = mqttHost;
    mqttPort_ = mqttPort;

    cmdTopic_ = String("d/") + connectorId_ + "/cmd";
    replyTopic_ = String("d/") + connectorId_ + "/reply";

    connectWifi();

    tls_.setInsecure();
    mqtt_.setClient(tls_);
    mqtt_.setServer(mqttHost_, mqttPort_);
    mqtt_.setCallback(onMqtt);
    mqtt_.setBufferSize(1024);
    mqtt_.setKeepAlive(30);
    connectMqtt();
  }

  // Bind a service id to your function. Handler may fill `result`.
  bool wrap(const char *serviceId, Handler handler) {
    Slot *s = findOrAlloc(serviceId);
    if (!s) return false;
    s->handler = handler;
    return true;
  }

  bool wrap(const char *serviceId, RunFn run) {
    return wrap(serviceId, [run](Args args, Result) { run(args); });
  }

  // Dynamic price: called with the same arguments the agent sent.
  // Return "$0.03", "0.03", or OxBS::usd(0.03). Paid services must be > $0.
  bool setPrice(const char *serviceId, PriceFn price) {
    Slot *s = findOrAlloc(serviceId);
    if (!s) return false;
    s->price = price;
    s->fixedPrice = nullptr;
    return true;
  }

  bool setPrice(const char *serviceId, const char *fixedPrice) {
    Slot *s = findOrAlloc(serviceId);
    if (!s) return false;
    s->fixedPrice = fixedPrice;
    s->price = nullptr;
    return true;
  }

  void loop() {
    if (WiFi.status() != WL_CONNECTED) connectWifi();
    if (!mqtt_.connected()) connectMqtt();
    mqtt_.loop();
  }

  // Use inside handlers instead of delay() so MQTT keepalives still run.
  void wait(uint32_t ms) {
    unsigned long start = millis();
    while ((uint32_t)(millis() - start) < ms) {
      mqtt_.loop();
      delay(10);
    }
  }

  bool connected() const { return mqtt_.connected(); }

private:
  struct Slot {
    const char *id = nullptr;
    Handler handler;
    PriceFn price;
    const char *fixedPrice = nullptr;
  };

  static OxBS *&instance() {
    static OxBS *p = nullptr;
    return p;
  }

  static void onMqtt(char *topic, uint8_t *payload, unsigned int length) {
    if (instance()) instance()->onCmd(topic, payload, length);
  }

  Slot *find(const char *id) {
    if (!id) return nullptr;
    for (int i = 0; i < n_; i++) {
      if (slots_[i].id && !strcmp(slots_[i].id, id)) return &slots_[i];
    }
    return nullptr;
  }

  Slot *findOrAlloc(const char *id) {
    Slot *s = find(id);
    if (s) return s;
    if (!id || n_ >= OXBS_MAX_SERVICES) return nullptr;
    slots_[n_].id = id;
    return &slots_[n_++];
  }

  String priceOf(const Slot *s, Args args) const {
    if (s->price) {
      String p = s->price(args);
      if (p.length()) return p;
    }
    if (s->fixedPrice && s->fixedPrice[0]) return String(s->fixedPrice);
    return "$0.01";
  }

  void reply(const char *type, const char *serviceId, const char *reqId,
             const String &price, JsonDocument *resultSrc) {
    JsonDocument doc;
    doc["type"] = type;
    doc["reqId"] = reqId;
    doc["service_id"] = serviceId;
    doc["api_key"] = apiKey_;
    doc["price"] = price;
    if (resultSrc) {
      JsonObjectConst result = (*resultSrc)["result"];
      if (!result.isNull() && result.size() > 0) {
        doc["result"] = result;
      }
    }
    char buf[768];
    size_t n = serializeJson(doc, buf, sizeof(buf));
    mqtt_.publish(replyTopic_.c_str(), (uint8_t *)buf, n, false);
  }

  void onCmd(char *, uint8_t *payload, unsigned int length) {
    JsonDocument cmd;
    if (deserializeJson(cmd, payload, length)) return;

    const char *type = cmd["type"] | "";
    const char *reqId = cmd["reqId"] | "";
    const char *serviceId = cmd["serviceId"] | "";
    if (!type[0] || !reqId[0] || !serviceId[0]) return;

    Slot *s = find(serviceId);
    if (!s) return;

    Args args = cmd["params"];
    String price = priceOf(s, args);

    if (!strcmp(type, "GET_QUOTE")) {
      reply("GET_QUOTE", serviceId, reqId, price, nullptr);
      return;
    }
    if (!strcmp(type, "GET_RESULT")) {
      JsonDocument resultDoc;
      JsonObject result = resultDoc["result"].to<JsonObject>();
      if (s->handler) s->handler(args, result);
      reply("GET_RESULT", serviceId, reqId, price, &resultDoc);
    }
  }

  void connectWifi() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(ssid_, wifiPass_);
    while (WiFi.status() != WL_CONNECTED) delay(400);
  }

  void connectMqtt() {
    while (!mqtt_.connected()) {
      if (mqtt_.connect(connectorId_, connectorId_, apiKey_)) {
        mqtt_.subscribe(cmdTopic_.c_str(), 1);
      } else {
        delay(2000);
      }
    }
  }

  Slot slots_[OXBS_MAX_SERVICES];
  int n_ = 0;

  const char *ssid_ = nullptr;
  const char *wifiPass_ = nullptr;
  const char *connectorId_ = nullptr;
  const char *apiKey_ = nullptr;
  const char *mqttHost_ = OXBS_MQTT_HOST;
  uint16_t mqttPort_ = OXBS_MQTT_PORT;

  WiFiClientSecure tls_;
  PubSubClient mqtt_;
  String cmdTopic_;
  String replyTopic_;
};
