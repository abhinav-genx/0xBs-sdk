# Simulations

Local **demo ESP32** + **HTTP x402 agent**, the same loop as a real board:

1. Agent discovers the device over HTTP (never MQTT).
2. `POST /quote/device/{id}/service/{id}` with no payment → HTTP 402, Base USDC.
3. Agent attaches `X-PAYMENT` / `PAYMENT-SIGNATURE` (exact scheme on Base).
4. Control plane `GET_QUOTE` then `GET_RESULT` on the firmware MQTT JSON.
5. WrapService GPIO 2 blinks; agent gets 200 + receipt.

Settlement is **mocked**. This does not flash a physical board and does not spend mainnet USDC.

## Run (two processes, like production)

```bash
cd simulations
npm ci

# terminal 1 — ESP32 + control plane
npm start

# terminal 2 — agent pays wrap() over HTTP
npm run agent
```

One-shot (starts the board, pays, exits):

```bash
npm run demo
```

## What you should see

- `[oxbs] info: connected` then `quote` / `run` on the board
- `[gpio] pin 2 HIGH` / `LOW`
- Agent `402` then `200` for blink-static ($0.01) and blink-dynamic `times=3` ($0.03)

`npm test` covers the same loop without the live origin.
