import {
  PAID_PATH,
  PRICE_USD,
  USDC_BASE,
  paidResourceUrl,
  type GatewayConfig,
} from "./config.ts";
import { bazaarExtension, demoOutputExample } from "./payment.ts";

/**
 * x402scan compatibility document.
 * GET /.well-known/x402
 *
 * WellKnownDocSchema requires `resources` to be an array of strings.
 * Include method + absolute URL so probes are method-aware.
 */
export function wellKnownX402scan(config: GatewayConfig): Record<string, unknown> {
  const resource = paidResourceUrl(config.publicOrigin);
  return {
    version: 1,
    resources: [`GET ${resource}`, `POST ${resource}`, resource],
    instructions:
      "Probe GET or POST /x402/demo without a payment header. Expect HTTP 402 with a non-empty accepts array (USDC on Base). Retry with X-PAYMENT (v1) or PAYMENT-SIGNATURE (v2). After settlement the same URL returns 200.",
  };
}

/**
 * Richer origin catalog (Bazaar / Agentic.Market style).
 * GET /.well-known/x402.json
 *
 * Also includes the x402scan `version` + string `resources` so parsers
 * that fetch the .json variant still accept the document.
 */
export function wellKnownBazaar(config: GatewayConfig): Record<string, unknown> {
  const resource = paidResourceUrl(config.publicOrigin);
  const bazaar = bazaarExtension("GET");
  return {
    version: 1,
    x402Version: 2,
    name: "0xBs",
    description:
      "Agent-payable hardware control plane. Live ESP32 services settle USDC on Base via x402, then actuate over MQTT. This origin exposes a public HTTP 402 resource for directory scanners.",
    network: "eip155:8453",
    facilitator: config.facilitatorUrl,
    payTo: config.payTo,
    resources: [`GET ${resource}`, `POST ${resource}`, resource],
    services: [
      {
        method: "GET",
        path: PAID_PATH,
        url: resource,
        description:
          "Public x402 demo resource. Unpaid probes get HTTP 402 (USDC on Base). After a valid payment the gateway returns a 200 receipt. Hardware fulfillment for operator devices is at device-controller.0xbs.org.",
        amount: config.priceAtomic,
        asset: USDC_BASE,
        network: "eip155:8453",
        scheme: "exact",
        discoverable: true,
        outputSchema: {
          input: bazaar.info.input,
          output: bazaar.info.output,
        },
      },
    ],
  };
}

/** OpenAPI-first discovery for x402scan. GET /openapi.json */
export function openApiSpec(config: GatewayConfig): Record<string, unknown> {
  const example = demoOutputExample();
  return {
    openapi: "3.1.0",
    info: {
      title: "0xBs x402 gateway",
      version: "1.0.0",
      description:
        "Public discovery + payable HTTP resource for 0xBs. Agents pay USDC on Base (x402); ESP32 hardware is fulfilled through the device control plane after settlement.",
    },
    servers: [{ url: config.publicOrigin }],
    paths: {
      [PAID_PATH]: {
        get: paidOperation("GET", config.payTo, example),
        post: paidOperation("POST", config.payTo, example),
      },
    },
    components: {
      securitySchemes: {
        x402: {
          type: "apiKey",
          in: "header",
          name: "PAYMENT-SIGNATURE",
          description:
            "x402 v2 payment payload (base64). v1 clients may send X-PAYMENT instead.",
        },
      },
    },
  };
}

function paidOperation(
  method: "GET" | "POST",
  payTo: string,
  example: Record<string, unknown>,
): Record<string, unknown> {
  return {
    summary: "0xBs public x402 demo (USDC on Base)",
    description:
      "Returns HTTP 402 with x402 payment requirements until paid. After a valid USDC payment on Base, returns 200 and a receipt payload.",
    operationId: method === "GET" ? "getX402Demo" : "postX402Demo",
    security: [{ x402: [] }],
    "x-payment-info": {
      protocols: ["x402"],
      price: { mode: "fixed", currency: "USD", amount: PRICE_USD },
      network: "eip155:8453",
      asset: USDC_BASE,
      payTo,
    },
    responses: {
      "200": {
        description: "Payment settled; resource fulfilled.",
        content: {
          "application/json": {
            schema: { type: "object" },
            example,
          },
        },
      },
      "402": {
        description: "Payment required. Parse accepts[] or PAYMENT-REQUIRED.",
        content: {
          "application/json": {
            schema: { type: "object" },
          },
        },
      },
    },
  };
}
