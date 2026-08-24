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

The payable URL scanners should index:

```
GET https://x402.0xbs.org/x402/demo
POST https://x402.0xbs.org/x402/demo
```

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
# Expect: HTTP 402, accepts[], PAYMENT-REQUIRED header
```

Local (no deploy):

```bash
cd x402-gateway
npm test
npx wrangler dev --ip 127.0.0.1 --port 8787
curl -sS -D - http://127.0.0.1:8787/.well-known/x402
curl -sS -D - http://127.0.0.1:8787/x402/demo
```

## 2. Secrets / env (do not invent keys)

Nothing in this Worker is a private key. Settlement is facilitator-side.

| Name | Secret? | Required | Default / notes |
| --- | --- | --- | --- |
| `PAY_TO` | no | yes for real payouts | Default is `0x769e11Ed42F9b9CF19f0531d3E863B3f2C3fEE43` — the merchant from the public Base demo tx `0xfa081a6d…` (0.01 USDC). Change it to **your** operator wallet. |
| `PRICE_USDC_ATOMIC` | no | no | `10000` = $0.01 USDC (6 decimals). |
| `FACILITATOR_URL` | no | no | `https://facilitator.payai.network` — Base mainnet, **no API key**. |
| `PUBLIC_ORIGIN` | no | yes in production | `https://x402.0xbs.org` so discovery URLs are absolute and stable. |
| `DEVICE_CONTROLLER_URL` | no | no | `https://device-controller.0xbs.org` — used only to attach a catalog snapshot after payment. |
| `CDP_API_KEY_ID` | **yes** | only if you switch facilitator to Coinbase CDP | Do not commit. `wrangler secret put CDP_API_KEY_ID` |
| `CDP_API_KEY_SECRET` | **yes** | only if you switch facilitator to Coinbase CDP | Do not commit. `wrangler secret put CDP_API_KEY_SECRET` |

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
2. Confirm `npx -y @agentcash/discovery x402.0xbs.org -v` lists `/x402/demo`
3. First successful PayAI settle can catalog the `bazaar` extension into Agentic.Market / Bazaar
