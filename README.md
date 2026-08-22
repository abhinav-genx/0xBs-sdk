# OxBS ESP32 SDK

Arduino library for [0xBS](https://0xbs.org). Wrap existing ESP32 functions as pay-per-call services. Agents settle in USDC; your board quotes a price, then runs the function.

**You connect Wi-Fi yourself.** The SDK never calls `WiFi.begin()`. Use `WiFi`, SmartConfig, a captive portal, or Ethernet — then call `oxbs.begin()` once the station is associated.

## Install in Arduino IDE

Clone into the Arduino **libraries** folder:

```bash
mkdir -p ~/Documents/Arduino/libraries
cd ~/Documents/Arduino/libraries
git clone https://github.com/abhinav-genx/0xBs-sdk.git
```

Windows: `%USERPROFILE%\Documents\Arduino\libraries`  
Linux: `~/Arduino/libraries`

Then:

1. Restart Arduino IDE and confirm **OxBS** under **Sketch → Include Library**.
2. Install **PubSubClient** and **ArduinoJson** (v7) from Library Manager.
3. Select an **ESP32** board.
4. Open **File → Examples → OxBS → WrapService**.
5. Connect Wi-Fi in the sketch, paste dashboard credentials, upload.

## Credentials

Create a device at [app.0xbs.org](https://app.0xbs.org). Flash only the **private** values:

| Identifier | Scope | Where it goes |
|---|---|---|
| `connectorId` | Private | `OxBSConfig.connectorId` — MQTT client id |
| `apiKey` | Secret (shown once) | `OxBSConfig.apiKey` — MQTT password + reply auth |
| `serviceId` | Public | `wrap()` / `setPrice()` — one UUID per capability |
| `deviceId` | Public | Agents; **never** used in firmware |

## Minimal sketch

Wi-Fi is established first. One service uses a **static** price; another uses a **dynamic** price from the call arguments.

```cpp
#include <WiFi.h>
#include <OxBS.h>

namespace DeviceConfig {
  constexpr const char *kWifiSsid = "YOUR_WIFI_SSID";
  constexpr const char *kWifiPassword = "YOUR_WIFI_PASSWORD";
  constexpr const char *kConnectorId = "YOUR_CONNECTOR_ID";
  constexpr const char *kApiKey = "YOUR_API_KEY";
  constexpr const char *kServiceIdStatic = "YOUR_STATIC_PRICE_SERVICE_ID";
  constexpr const char *kServiceIdDynamic = "YOUR_DYNAMIC_PRICE_SERVICE_ID";
}

OxBS oxbs;

void blinkOnce() { /* your existing function */ }

String quoteByTimes(JsonVariantConst args) {
  const int times = constrain(static_cast<int>(args["times"] | 1), 1, 10);
  return OxBS::usd(times * 0.01f);
}

void setup() {
  Serial.begin(115200);

  WiFi.mode(WIFI_STA);
  WiFi.begin(DeviceConfig::kWifiSsid, DeviceConfig::kWifiPassword);
  while (WiFi.status() != WL_CONNECTED) {
    delay(250);
  }

  oxbs.wrap(DeviceConfig::kServiceIdStatic, [](JsonVariantConst, JsonObject result) {
    blinkOnce();
    result["ok"] = true;
  });
  oxbs.setPrice(DeviceConfig::kServiceIdStatic, "$0.01");

  oxbs.wrap(DeviceConfig::kServiceIdDynamic, [](JsonVariantConst args, JsonObject result) {
    const int times = constrain(static_cast<int>(args["times"] | 1), 1, 10);
    for (int i = 0; i < times; i++) blinkOnce();
    result["blinks"] = times;
  });
  oxbs.setPrice(DeviceConfig::kServiceIdDynamic, quoteByTimes);

  OxBSConfig config;
  config.connectorId = DeviceConfig::kConnectorId;
  config.apiKey = DeviceConfig::kApiKey;
  if (!oxbs.begin(config)) {
    Serial.println(oxbs.statusMessage());
  }
}

void loop() {
  oxbs.loop();
}
```

## Pricing

| Style | API | When to use |
|---|---|---|
| Static | `oxbs.setPrice(serviceId, "$0.01")` | Every call costs the same |
| Dynamic | `oxbs.setPrice(serviceId, quoteFn)` | Quote depends on arguments (`seconds`, `times`, …) |

`GET_QUOTE` runs only the price callback (motors/LEDs stay idle). `GET_RESULT` runs the wrapped function after payment. Paid services must quote **greater than $0**.

Use `oxbs.wait(ms)` inside handlers instead of `delay()` so MQTT keepalives still run.

## Error handling

`begin()`, `wrap()`, and `setPrice()` return `false` on failure. `oxbs.status()` / `oxbs.statusMessage()` explain why (missing Wi-Fi, bad UUID, MQTT `rc`, invalid price, …). `loop()` reconnects MQTT if the broker drops; it will **not** reconnect Wi-Fi.

## Examples

- **WrapService** — connect Wi-Fi, one static-price function, one dynamic-price function.
- **L298NCar** — same pattern for an L298N drive (pins 12 / 13 / 14 / 27).

Docs: [docs.0xbs.org](https://docs.0xbs.org)
