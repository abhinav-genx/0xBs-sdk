# Simulations

Local **demo ESP32** + **x402 agent** loop for this repo. Base USDC only. Solana is not advertised.

This does **not** flash a physical board and does **not** spend mainnet USDC. The ESP32 speaks the firmware MQTT JSON (`GET_QUOTE` / `GET_RESULT`) from [`src/OxBS.cpp`](../src/OxBS.cpp). The agent pays with a mocked PayAI facilitator, the same way [`x402-gateway/test/gateway.test.ts`](../x402-gateway/test/gateway.test.ts) does.

## What it runs

1. **Live probe** of `GET https://x402.0xbs.org/x402/demo` — unpaid HTTP 402, Base-only `accepts[]`, plus a Base `eth_call` of 0.01 USDC to `PAY_TO`. No `X-PAYMENT` header is sent to production.
2. **Local agent** against an in-process Worker + device control plane:
   - unpaid `/x402/demo` → Base-only 402 ($0.01)
   - mocked Base payment → 200 receipt
   - `GET /public/devices` lists `sim-esp32-demo`
   - unpaid `POST /quote/device/{id}/service/{id}` → 402
   - paid static blink → GPIO 2 high/low once
   - paid dynamic blink `times=3` → $0.03 (30000 atomic) and three blinks

## Run

```bash
cd simulations
npm ci
npm test
npx tsx src/run.ts
```

`npm test` is offline (mocked facilitator). `src/run.ts` also hits the live origin and Base RPC.

## Honest limits

- GPIO waits are recorded (`waitMs`) but not slept, so the suite stays fast.
- Connector id / api key / service UUIDs here are **simulation fixtures**, not dashboard secrets.
- Live `maxTimeoutSeconds` is still 60 until the Worker in this PR is deployed (code uses 600).
- Hardware fulfillment on `device-controller.0xbs.org` is empty today (`/public/devices` count 0). This folder is the stand-in until a real ESP32 is online.
