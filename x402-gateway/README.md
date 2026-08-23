# 0xBs x402 gateway

Public discovery documents and one payable HTTP 402 resource so x402scan, Agentic.Market / Bazaar, and other directories can index 0xBs.

This is **not** the ESP32 firmware. Firmware still wraps functions and talks MQTT. This Worker is the public HTTP surface scanners actually probe.

## Public paths (after deploy)

| Path | Role |
| --- | --- |
| `GET /.well-known/x402` | x402scan compatibility doc (`version` + string `resources`) |
| `GET /.well-known/x402.json` | Same resources plus Bazaar-style catalog |
| `GET /openapi.json` | OpenAPI 3.1 with `x-payment-info` |
| `GET` or `POST /x402/demo` | Live payable resource: **402 until paid**, **200 after settle** |

Intended production origin: `https://x402.0xbs.org`

Optional apex aliases (Vercel rewrite or Worker custom domain):

- `https://0xbs.org/.well-known/x402`
- `https://0xbs.org/.well-known/x402.json`

Exact deploy steps: [DEPLOY.md](./DEPLOY.md).

## What scanners should do

1. Fetch `/.well-known/x402` (or `/openapi.json`).
2. Probe each listed resource **without** a payment header.
3. Require HTTP **402**, a non-empty `accepts` array, and amounts in **USDC atomic units** (`0.01` → `"10000"`).
4. Parse either the JSON body (x402 v1) or the `PAYMENT-REQUIRED` header (x402 v2, base64).
5. Index `extensions.bazaar` / `outputSchema.input.schema` for invoke metadata.
6. After a valid payment, retry the same URL with `X-PAYMENT` (v1) or `PAYMENT-SIGNATURE` (v2) and expect **200**.

Register the origin at [x402scan Add Server](https://www.x402scan.com/resources/register). Bazaar catalogs the resource when a facilitator that supports the `bazaar` extension settles a payment.

## Curl: unpaid 402

```bash
curl -sS -D - https://x402.0xbs.org/.well-known/x402
curl -sS -D - https://x402.0xbs.org/x402/demo
```

Unpaid `/x402/demo` must be `HTTP/2 402` with `accepts[0].maxAmountRequired` = `"10000"` (0.01 USDC on Base) and a `PAYMENT-REQUIRED` header.

## Curl: paid 200

Use any x402 client (`x402-fetch`, AgentKit) against `https://x402.0xbs.org/x402/demo`. The client signs an exact USDC transfer on Base and retries with `X-PAYMENT` / `PAYMENT-SIGNATURE`. A successful settle returns 200 and a JSON receipt (`ok: true`, `service: "0xbs-x402-demo"`).

Do **not** invent a payment header by hand. Settlement spends real mainnet USDC.

## Honest claims

This origin is agent-payable hardware infrastructure with a live mainnet ESP32 x402 USDC-on-Base demo. It is **not** claimed as "the world's first" anything. `/x402/demo` is the public scanner resource. GPIO on a specific board still goes through `device-controller.0xbs.org` when that device is online.
