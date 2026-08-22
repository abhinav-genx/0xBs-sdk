# OxBS ESP32 SDK

Arduino library for [0xBS](https://0xbs.org): wrap existing ESP32 functions as paid (or free) device services. Agents pay in USDC on Base; your board quotes a price from the call arguments, then runs the function.

## Install in Arduino IDE

Clone **into your Arduino libraries folder** (the folder name can stay `0xBs-sdk`; Arduino reads `library.properties`).

**macOS**

```bash
mkdir -p ~/Documents/Arduino/libraries
cd ~/Documents/Arduino/libraries
git clone https://github.com/abhinav-genx/0xBs-sdk.git
```

**Windows**

```bash
mkdir "%USERPROFILE%\Documents\Arduino\libraries"
cd "%USERPROFILE%\Documents\Arduino\libraries"
git clone https://github.com/abhinav-genx/0xBs-sdk.git
```

**Linux**

```bash
mkdir -p ~/Arduino/libraries
cd ~/Arduino/libraries
git clone https://github.com/abhinav-genx/0xBs-sdk.git
```

Then:

1. Restart Arduino IDE (or **Sketch → Include Library** and confirm **OxBS** is listed).
2. Install **PubSubClient** and **ArduinoJson** (v7) from Library Manager.
3. Select your **ESP32** board.
4. Open **File → Examples → OxBS → WrapService**.
5. Fill in Wi‑Fi, `connectorId`, `apiKey`, and `service_id` from [app.0xbs.org](https://app.0xbs.org).
6. Upload.

ZIP install: **Sketch → Include Library → Add .ZIP Library…** and pick a downloaded release zip of this repo (the zip root must contain `library.properties`).

## Minimal sketch

```cpp
#include <OxBS.h>

OxBS oxbs;

void doWork() {
  // your existing function
}

void setup() {
  oxbs.wrap("YOUR_SERVICE_ID", [](JsonVariantConst args, JsonObject result) {
    doWork();
    result["ok"] = true;
  });
  oxbs.setPrice("YOUR_SERVICE_ID", "$0.01");  // or a function of `args`
  oxbs.begin("WIFI_SSID", "WIFI_PASS", "CONNECTOR_ID", "bs_...");
}

void loop() {
  oxbs.loop();
}
```

## API

| Call | What it does |
|---|---|
| `oxbs.wrap(serviceId, handler)` | Run your function on `GET_RESULT`. `handler(args, result)` may fill `result`. |
| `oxbs.setPrice(serviceId, fn)` | Dynamic quote: `String fn(JsonVariantConst args)` — return `"$0.03"` or `OxBS::usd(0.03)`. |
| `oxbs.setPrice(serviceId, "$0.01")` | Fixed quote. Paid services must be **> $0**. |
| `oxbs.begin(ssid, pass, connectorId, apiKey)` | Wi‑Fi + MQTT (TLS 8883). |
| `oxbs.loop()` | Call from `loop()`. |
| `oxbs.wait(ms)` | Use instead of `delay()` inside handlers so MQTT stays up. |
| `OxBS::usd(0.03)` | Formats `"$0.03"`. |

`GET_QUOTE` only runs `setPrice` (hardware stays still). `GET_RESULT` runs the wrapped function after payment.

Dashboard values: **connectorId** and **apiKey** are private. Agents use the **public device id**. Create services at [app.0xbs.org](https://app.0xbs.org). Docs: [docs.0xbs.org](https://docs.0xbs.org).

## Examples

- **WrapService** — one service, fixed price, wrap any function.
- **L298NCar** — two services, price from `seconds`, L298N pins 12 / 13 / 14 / 27.
