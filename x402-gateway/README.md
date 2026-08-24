# 0xBs x402 gateway

Public discovery documents and payable HTTP 402 resources so x402scan, Agentic.Market / Bazaar, GoPlausible Bazaar, and other directories can index 0xBs.

This is **not** the ESP32 firmware. Firmware still wraps functions and talks MQTT. This Worker is the public HTTP surface scanners actually probe.

Two payable paths live on the same Worker:

- `/x402/demo` — **$0.01 USDC on Base** (and **Solana** when `PAY_TO_SOLANA` is set) via PayAI.
- `/x402/algo` — **$1.00 USDC on Algorand Mainnet** via the [GoPlausible facilitator](https://facilitator.goplausible.xyz), tagged `x402-global-challenge`.

## Public paths (after deploy)

| Path | Role |
| --- | --- |
| `GET /.well-known/x402` | x402scan compatibility doc (`version` + string `resources`) |
| `GET /.well-known/x402.json` | Same resources plus Bazaar-style catalog (Base + Algorand) |
| `GET /openapi.json` | OpenAPI 3.1 with `x-payment-info` |
| `GET` or `POST /x402/demo` | Demo: **402 until paid**, **200 after settle** ($0.01 USDC on Base; Solana too once `PAY_TO_SOLANA` is set) |
| `GET` or `POST /x402/algo` | Algorand Mainnet: **402 until paid**, **200 after settle** ($1.00 USDC) |

Intended production origin: `https://x402.0xbs.org`

Optional apex aliases (Vercel rewrite or Worker custom domain):

- `https://0xbs.org/.well-known/x402`
- `https://0xbs.org/.well-known/x402.json`

Exact deploy steps: [DEPLOY.md](./DEPLOY.md).

## What scanners should do

1. Fetch `/.well-known/x402` (or `/openapi.json`).
2. Probe each listed resource **without** a payment header.
3. Require HTTP **402**, a non-empty `accepts` array, and amounts in **USDC atomic units** (`0.01` → `"10000"` on Base; `1.00` → `"1000000"` on Algorand).
4. Parse either the JSON body (x402 v1) or the `PAYMENT-REQUIRED` header (x402 v2, base64).
5. Index `extensions.bazaar` / `outputSchema.input.schema` for invoke metadata.
6. After a valid payment, retry the same URL with `X-PAYMENT` (v1) or `PAYMENT-SIGNATURE` (v2) and expect **200**.

Register the origin at [x402scan Add Server](https://www.x402scan.com/resources/register). The Algorand path is cataloged by GoPlausible Bazaar after the first successful Mainnet settle (discovery extension is already in the 402).

## Curl: unpaid 402

```bash
curl -sS -D - https://x402.0xbs.org/.well-known/x402
curl -sS -D - https://x402.0xbs.org/x402/demo
curl -sS -D - https://x402.0xbs.org/x402/algo
```

Unpaid `/x402/demo` must be `HTTP/2 402` with `accepts[0].maxAmountRequired` = `"10000"` (0.01 USDC on Base) and a `PAYMENT-REQUIRED` header. When `PAY_TO_SOLANA` is set, `accepts` also includes Solana (`network` = `solana` / `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`, `extra.feePayer` = the PayAI fee-payer from [GET /supported](https://facilitator.payai.network/supported)).

Unpaid `/x402/algo` must be `HTTP/2 402` with:

- v1 body: `network` = `algorand-mainnet`, `asset` = `"31566704"`, `maxAmountRequired` = `"1000000"` ($1.00 USDC)
- v2 `PAYMENT-REQUIRED` header: `network` = `algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=`
- `extra.tag` = `x402-global-challenge`
- `extra.feePayer` = the GoPlausible fee-payer from [GET /supported](https://facilitator.goplausible.xyz/supported)

## Curl: paid 200

Use any x402 client (`x402-fetch`, AgentKit, `@x402/avm`) against the resource URL. The client signs an exact USDC transfer and retries with `X-PAYMENT` / `PAYMENT-SIGNATURE`. A successful settle returns 200 and a JSON receipt (`ok: true`).

| Path | Network | Amount | Facilitator | Receipt `service` |
| --- | --- | --- | --- | --- |
| `/x402/demo` | Base, and Solana when `PAY_TO_SOLANA` is set | $0.01 | PayAI | `0xbs-x402-demo` |
| `/x402/algo` | Algorand Mainnet | $1.00 | [GoPlausible](https://facilitator.goplausible.xyz) | `0xbs-x402-algo` |

Do **not** invent a payment header by hand. Settlement spends real mainnet USDC.

To pay the Algorand path after deploy (operator / Abhinav):

1. Set `PAY_TO_ALGO` to your Algorand Mainnet address and opt that account in to USDC ASA `31566704`.
2. Deploy (see [DEPLOY.md](./DEPLOY.md)).
3. Confirm unpaid `GET https://x402.0xbs.org/x402/algo` is 402 with your `payTo`.
4. Pay $1.00 USDC with an x402 Algorand client against that URL (GoPlausible covers network fees via `feePayer`).
5. Expect HTTP 200, USDC in `PAY_TO_ALGO`, then a Bazaar / leaderboard row under `x402-global-challenge`.

## Honest claims

This origin is agent-payable hardware infrastructure with a live mainnet ESP32 x402 USDC-on-Base demo, plus an Algorand Mainnet x402 resource for the [Global x402 Challenge](https://algorand.co/global-x402-challenge). It is **not** claimed as "the world's first" anything. `/x402/demo` stays the Base scanner resource. GPIO on a specific board still goes through `device-controller.0xbs.org` when that device is online.
