# Deploy the 0xBs x402 gateway

## What is live today (inspected 2026-08-23)

| Host | Platform | Notes |
| --- | --- | --- |
| `https://0xbs.org` | Vercel → `www.0xbs.org` | Next.js marketing site. No `/.well-known/x402`. |
| `https://www.0xbs.org` | Vercel / Next.js | 200 HTML. No discovery doc. |
| `https://app.0xbs.org` | Vercel / Next.js | Console (login). |
| `https://docs.0xbs.org` | Vercel / Next.js | Agent docs. Documents `device-controller` quote routes. |
| `https://device-controller.0xbs.org` | Vercel / Express | `/health` 200. `/public/devices` **200 empty** (`devices: []`). Paid quote routes exist only when a device id is known. No `/.well-known/x402`. |

This repo does **not** contain the Vercel Next.js / Express apps. This Worker is the public scanner surface.

## Recommended host

Deploy this Worker and attach **`x402.0xbs.org`**.

If you also want apex discovery, add a Vercel rewrite or Cloudflare custom domain so these 200:

- `https://0xbs.org/.well-known/x402`
- `https://0xbs.org/.well-known/x402.json`

Payable URLs scanners should index:

```
GET https://x402.0xbs.org/x402/demo
POST https://x402.0xbs.org/x402/demo
GET https://x402.0xbs.org/x402/algo
POST https://x402.0xbs.org/x402/algo
```

`/x402/demo` is **$0.01 USDC on Base** via PayAI. The same path also accepts **Solana** once `PAY_TO_SOLANA` is set (PayAI `extra.feePayer`). A 60-second `maxTimeoutSeconds` expired wallet simulations; demo accepts now use **600s**.

`/x402/algo` is the [Global x402 Challenge](https://algorand.co/global-x402-challenge) resource: **$1.00 USDC on Algorand Mainnet** via [GoPlausible](https://facilitator.goplausible.xyz). It will not receive real USDC until `PAY_TO_ALGO` is set to Abhinav's Mainnet address (opted in to USDC ASA `31566704`) and the Worker is redeployed.

## 1. Cloudflare Worker (this folder)

Needs a Cloudflare account that can deploy Workers. This environment does **not** have those credentials.

```bash
cd x402-gateway
npm ci
npx wrangler login          # once, in a browser
npx wrangler deploy
```

Attach the custom domain in the Cloudflare dashboard (Workers → oxbs-x402-gateway → Custom Domains) or:

```bash
npx wrangler domains add x402.0xbs.org
```

DNS: CNAME `x402` → the workers.dev target Wrangler prints, **or** add the hostname as a Worker custom domain (Cloudflare will create the DNS record if the zone is on Cloudflare).

`0xbs.org` apex is on **Vercel** today. You do **not** have to move the whole site to Cloudflare. Only the `x402` subdomain needs to resolve to this Worker.

### Verify

```bash
curl -sS -D - https://x402.0xbs.org/.well-known/x402
curl -sS -D - https://x402.0xbs.org/x402/demo
curl -sS -D - https://x402.0xbs.org/x402/algo
# Expect: HTTP 402, accepts[], PAYMENT-REQUIRED header
# /x402/demo: Base, 10000 atomic. /x402/algo: Algorand Mainnet, 1000000 atomic.
```

Local (no deploy):

```bash
cd x402-gateway
npm test
npx wrangler dev --ip 127.0.0.1 --port 8787
curl -sS -D - http://127.0.0.1:8787/.well-known/x402
curl -sS -D - http://127.0.0.1:8787/x402/demo
curl -sS -D - http://127.0.0.1:8787/x402/algo
```

## 2. Secrets / env (do not invent keys)

Nothing in this Worker is a private key. Settlement is facilitator-side.

| Name | Secret? | Required | Default / notes |
| --- | --- | --- | --- |
| `PAY_TO` | no | yes for real Base payouts | Default is `0x769e11Ed42F9b9CF19f0531d3E863B3f2C3fEE43` — the merchant from the public Base demo tx `0xfa081a6d…` (0.01 USDC). Change it to **your** operator wallet. |
| `PRICE_USDC_ATOMIC` | no | no | `10000` = $0.01 USDC (6 decimals). `/x402/demo` Base and Solana. |
| `FACILITATOR_URL` | no | no | `https://facilitator.payai.network` — Base **and Solana** mainnet, **no API key**. |
| `PAY_TO_SOLANA` | no | **yes for Pay Solana / SVM simulation** | **Empty / TODO.** Do not invent an address. Set this to Abhinav's Solana mainnet wallet, then redeploy. Until then `/x402/demo` accepts **Base only** — x402scan "Pay Solana" has no matching accept. |
| `FEE_PAYER_SOLANA` | no | no | PayAI Solana `feePayer` from [GET /supported](https://facilitator.payai.network/supported). Default `CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww`. Clients must use this or Solana tx simulation fails. |
| `MAX_TIMEOUT_SECONDS` | no | no | `600`. EIP-3009 `validBefore` / Solana tx lifetime. `60` is too short for wallet simulation + approve. |
| `PAY_TO_ALGO` | no | **yes for a real $1 Algorand payout** | **Empty / TODO.** Do not invent an address. Set this to Abhinav's Algorand Mainnet address after opting that account in to USDC ASA `31566704`. |
| `PRICE_USDC_ATOMIC_ALGO` | no | no | `1000000` = $1.00 USDC (6 decimals). Algorand `/x402/algo` only. |
| `FACILITATOR_URL_ALGO` | no | no | `https://facilitator.goplausible.xyz` — documented GoPlausible facilitator ([docs](https://facilitator.goplausible.xyz/docs)). **No API key.** Same URL for Testnet and Mainnet; the 402 `network` / `asset` select Mainnet. |
| `FEE_PAYER_ALGO` | no | no | GoPlausible Algorand `feePayer` from [GET /supported](https://facilitator.goplausible.xyz/supported). Default `ZMFK2OI7ZBD2U27ISERZC4S6LKM6WMFJPZQ4MYNJDZ2VNBNMBA67RA22AA`. Update if they rotate it. |
| `PUBLIC_ORIGIN` | no | yes in production | `https://x402.0xbs.org` so discovery URLs are absolute and stable. |
| `DEVICE_CONTROLLER_URL` | no | no | `https://device-controller.0xbs.org` — used only to attach a catalog snapshot after **Base** payment. |
| `CDP_API_KEY_ID` | **yes** | only if you switch the **Base** facilitator to Coinbase CDP | Do not commit. `wrangler secret put CDP_API_KEY_ID` |
| `CDP_API_KEY_SECRET` | **yes** | only if you switch the **Base** facilitator to Coinbase CDP | Do not commit. `wrangler secret put CDP_API_KEY_SECRET` |

GoPlausible does **not** need secrets for verify/settle. Do not commit mnemonics or private keys.

### Set the Algorand receive address, then deploy

```bash
# After you have a Mainnet account opted in to USDC ASA 31566704:
npx wrangler secret put PAY_TO_ALGO
# or set vars.PAY_TO_ALGO in wrangler.jsonc / the Cloudflare dashboard, then:
npx wrangler deploy
```

`PAY_TO_ALGO` is not secret (it is the public receive address in every 402). Using `wrangler secret put` is optional; a Wrangler var or dashboard var is enough. Do **not** put a spending key on this Worker.

### Pay $1 to verify (after merge + deploy)

1. `curl -sS https://x402.0xbs.org/x402/algo` — confirm 402, `payTo` is your address, `maxAmountRequired` is `"1000000"`, `extra.tag` is `x402-global-challenge`.
2. Pay with an Algorand x402 client (`@x402/fetch` + `@x402/avm`) against `https://x402.0xbs.org/x402/algo`. See [x402 on Algorand](https://dev.algorand.co/resources/x402-on-algorand/) (use Mainnet CAIP-2 + USDC ASA `31566704`, not the Testnet example values).
3. Confirm HTTP 200, then USDC in `PAY_TO_ALGO`.
4. After the first real settle, check Bazaar / leaderboard:

```bash
curl -s "https://facilitator.goplausible.xyz/discovery/resources?limit=1000" \
  | jq '.items[] | select(.resourceUrl | contains("x402.0xbs.org"))'
curl -s "https://facilitator.goplausible.xyz/data/leaderboards?cat=merchants&limit=200&range=all&env=mainnet&src=x402-global-challenge" \
  | jq '.items[] | select(.address=="YOUR_PAY_TO_ALGO")'
```

Register the challenge entry on [algorand.co/global-x402-challenge](https://algorand.co/global-x402-challenge). Attribution requires the `x402-global-challenge` tag (already in `extra`) **before** the first counted payment.

To use Coinbase CDP instead of PayAI:

```bash
npx wrangler secret put CDP_API_KEY_ID
npx wrangler secret put CDP_API_KEY_SECRET
```

Then set `FACILITATOR_URL` to `https://api.cdp.coinbase.com/platform/v2/x402` (Wrangler vars or dashboard). The public `https://x402.org/facilitator` is **testnet only** — do not use it for Base mainnet.

No ESP32 connector id, MQTT password, or `bs_…` API key belongs on this Worker.

## 3. Optional: apex `/.well-known/x402` on Vercel

In the **marketing site** repo (not this one), add a rewrite:

```json
{
  "rewrites": [
    {
      "source": "/.well-known/x402",
      "destination": "https://x402.0xbs.org/.well-known/x402"
    },
    {
      "source": "/.well-known/x402.json",
      "destination": "https://x402.0xbs.org/.well-known/x402.json"
    }
  ]
}
```

Or commit static copies of those JSON documents under `public/.well-known/` on the Next.js site. Keep `/x402/demo` on the Worker — a static host cannot return 402-then-200.

## 4. Optional: device-controller 402

`POST /quote/device/:id/service/:id` is the hardware call path (docs.0xbs.org). It only 402s when a **specific paid service** exists and the device is online. `/public/devices` is currently empty, so scanners cannot discover a hardware quote URL from that host.

Keep the Worker demo as the stable, always-on 402. When a demo ESP32 is online, add its quote URL to `/.well-known/x402` `resources` as well.

## 5. Directory registration

After the Worker is reachable:

1. [x402scan register](https://www.x402scan.com/resources/register) — origin `https://x402.0xbs.org`
2. Confirm `npx -y @agentcash/discovery x402.0xbs.org -v` lists `/x402/demo` and `/x402/algo`
3. First successful PayAI settle can catalog the Base `bazaar` extension into Agentic.Market / Bazaar
4. First successful GoPlausible Mainnet settle catalogs `/x402/algo` into the GoPlausible Bazaar (challenge tag `x402-global-challenge`)
