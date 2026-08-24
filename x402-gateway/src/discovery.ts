import {
  ALGORAND_MAINNET_CAIP2,
  CHALLENGE_TAG,
  PAID_PATH,
  PAID_PATH_ALGO,
  PRICE_USD,
  PRICE_USD_ALGO,
  SOLANA_MAINNET_CAIP2,
  USDC_ALGO_MAINNET,
  USDC_BASE,
  USDC_SOLANA,
  paidAlgoResourceUrl,
  paidResourceUrl,
  solanaEnabled,
  type GatewayConfig,
} from "./config.ts";
import { algoOutputExample, bazaarExtension, demoOutputExample } from "./payment.ts";

/**
 * x402scan compatibility document.
 * GET /.well-known/x402
 *
 * WellKnownDocSchema requires `resources` to be an array of strings.
 * Include method + absolute URL so probes are method-aware.
 */
export function wellKnownX402scan(config: GatewayConfig): Record<string, unknown> {
  const resource = paidResourceUrl(config.publicOrigin);
  const algo = paidAlgoResourceUrl(config.publicOrigin);
  return {
    version: 1,
    resources: [
      `GET ${resource}`,
      `POST ${resource}`,
      resource,
      `GET ${algo}`,
      `POST ${algo}`,
      algo,
    ],
    instructions:
      "Probe GET or POST /x402/demo without a payment header for USDC on Base (and Solana when PAY_TO_SOLANA is set). Probe GET or POST /x402/algo for $1.00 USDC on Algorand Mainnet (GoPlausible, tag x402-global-challenge). Expect HTTP 402 with a non-empty accepts array. Retry with X-PAYMENT (v1) or PAYMENT-SIGNATURE (v2). After settlement the same URL returns 200.",
    tags: discoveryTags(config),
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
  const algo = paidAlgoResourceUrl(config.publicOrigin);
  const bazaar = bazaarExtension("GET");
  const algoBazaar = bazaarExtension("GET", algoOutputExample());
  return {
    version: 1,
    x402Version: 2,
    name: "0xBs",
    description:
      "Agent-payable hardware control plane. Live ESP32 services settle USDC on Base or Solana via x402, then actuate over MQTT. This origin also exposes an Algorand Mainnet x402 resource for the Global x402 Challenge (GoPlausible facilitator).",
    network: "eip155:8453",
    facilitator: config.facilitatorUrl,
    payTo: config.payTo,
    resources: [
      `GET ${resource}`,
      `POST ${resource}`,
      resource,
      `GET ${algo}`,
      `POST ${algo}`,
      algo,
    ],
    tags: discoveryTags(config),
    services: [
      {
        method: "GET",
        path: PAID_PATH,
        url: resource,
        description: solanaEnabled(config)
          ? "Public x402 demo resource. Unpaid probes get HTTP 402 (USDC on Base or Solana). After a valid payment the gateway returns a 200 receipt. Hardware fulfillment for operator devices is at device-controller.0xbs.org."
          : "Public x402 demo resource. Unpaid probes get HTTP 402 (USDC on Base). After a valid payment the gateway returns a 200 receipt. Hardware fulfillment for operator devices is at device-controller.0xbs.org.",
        amount: config.priceAtomic,
        asset: USDC_BASE,
        network: "eip155:8453",
        networks: solanaEnabled(config)
          ? ["eip155:8453", SOLANA_MAINNET_CAIP2]
          : ["eip155:8453"],
        scheme: "exact",
        payTo: config.payTo,
        payToSolana: config.payToSolana || undefined,
        extra: solanaEnabled(config)
          ? { feePayer: config.feePayerSolana, solanaAsset: USDC_SOLANA }
          : undefined,
        discoverable: true,
        outputSchema: {
          input: bazaar.info.input,
          output: bazaar.info.output,
        },
      },
      {
        method: "GET",
        path: PAID_PATH_ALGO,
        url: algo,
        description:
          "Algorand Mainnet x402 receipt for the Global x402 Challenge. Unpaid probes get HTTP 402 for $1.00 USDC (ASA 31566704) via the GoPlausible facilitator. After a valid payment the gateway returns a 200 settlement receipt.",
        amount: config.priceAtomicAlgo,
        asset: USDC_ALGO_MAINNET,
        network: ALGORAND_MAINNET_CAIP2,
        scheme: "exact",
        payTo: config.payToAlgo,
        facilitator: config.facilitatorUrlAlgo,
        discoverable: true,
        tag: CHALLENGE_TAG,
        extra: {
          name: "USDC",
          decimals: 6,
          feePayer: config.feePayerAlgo,
          tag: CHALLENGE_TAG,
        },
        outputSchema: {
          input: algoBazaar.info.input,
          output: algoBazaar.info.output,
        },
      },
    ],
  };
}

/** OpenAPI-first discovery for x402scan. GET /openapi.json */
export function openApiSpec(config: GatewayConfig): Record<string, unknown> {
  const example = demoOutputExample();
  const algoExample = algoOutputExample();
  return {
    openapi: "3.1.0",
    info: {
      title: "0xBs x402 gateway",
      version: "1.1.0",
      description:
        "Public discovery + payable HTTP resources for 0xBs. Agents pay USDC on Base or Solana (x402 demo) or $1.00 USDC on Algorand Mainnet (GoPlausible, Global x402 Challenge). ESP32 hardware is fulfilled through the device control plane after demo settlement.",
    },
    servers: [{ url: config.publicOrigin }],
    paths: {
      [PAID_PATH]: {
        get: paidOperation("GET", config.payTo, example),
        post: paidOperation("POST", config.payTo, example),
      },
      [PAID_PATH_ALGO]: {
        get: paidOperation(
          "GET",
          config.payToAlgo,
          algoExample,
          {
            summary: "0xBs Algorand Mainnet x402 ($1.00 USDC)",
            description:
              "Returns HTTP 402 with Algorand Mainnet USDC (ASA 31566704) payment requirements until paid via the GoPlausible facilitator. After a valid $1.00 USDC payment, returns 200 and a receipt. Tagged x402-global-challenge.",
            operationIdGet: "getX402Algo",
            operationIdPost: "postX402Algo",
            network: ALGORAND_MAINNET_CAIP2,
            asset: USDC_ALGO_MAINNET,
            price: PRICE_USD_ALGO,
          },
        ),
        post: paidOperation(
          "POST",
          config.payToAlgo,
          algoExample,
          {
            summary: "0xBs Algorand Mainnet x402 ($1.00 USDC)",
            description:
              "Returns HTTP 402 with Algorand Mainnet USDC (ASA 31566704) payment requirements until paid via the GoPlausible facilitator. After a valid $1.00 USDC payment, returns 200 and a receipt. Tagged x402-global-challenge.",
            operationIdGet: "getX402Algo",
            operationIdPost: "postX402Algo",
            network: ALGORAND_MAINNET_CAIP2,
            asset: USDC_ALGO_MAINNET,
            price: PRICE_USD_ALGO,
          },
        ),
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
  opts?: {
    summary?: string;
    description?: string;
    operationIdGet?: string;
    operationIdPost?: string;
    network?: string;
    asset?: string;
    price?: string;
  },
): Record<string, unknown> {
  return {
    summary: opts?.summary ?? "0xBs public x402 demo (USDC on Base or Solana)",
    description:
      opts?.description ??
      "Returns HTTP 402 with x402 payment requirements until paid. After a valid USDC payment on Base or Solana, returns 200 and a receipt payload.",
    operationId:
      method === "GET"
        ? (opts?.operationIdGet ?? "getX402Demo")
        : (opts?.operationIdPost ?? "postX402Demo"),
    security: [{ x402: [] }],
    "x-payment-info": {
      protocols: ["x402"],
      price: { mode: "fixed", currency: "USD", amount: opts?.price ?? PRICE_USD },
      network: opts?.network ?? "eip155:8453",
      asset: opts?.asset ?? USDC_BASE,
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

function discoveryTags(config: GatewayConfig): string[] {
  const tags = ["x402", "hardware", "ESP32", "USDC", "Base"];
  if (solanaEnabled(config)) tags.push("Solana");
  tags.push("Algorand", CHALLENGE_TAG);
  return tags;
}
