import {
  ALGORAND_MAINNET_CAIP2,
  ALGORAND_MAINNET_V1,
  CHALLENGE_TAG,
  PRICE_USD,
  PRICE_USD_ALGO,
  SOLANA_MAINNET_CAIP2,
  SOLANA_MAINNET_V1,
  USDC_ALGO_MAINNET,
  USDC_BASE,
  USDC_SOLANA,
  paidAlgoResourceUrl,
  paidResourceUrl,
  solanaEnabled,
  type GatewayConfig,
} from "./config.ts";

export interface BazaarExtension {
  info: {
    input: Record<string, unknown>;
    output: Record<string, unknown>;
  };
  schema: Record<string, unknown>;
}

export function demoOutputExample(): Record<string, unknown> {
  return {
    ok: true,
    service: "0xbs-x402-demo",
    message:
      "Payment accepted. This is the public x402 resource for 0xBs agent-payable hardware (ESP32, USDC on Base or Solana).",
    network: "base",
    asset: "USDC",
    amount: PRICE_USD,
  };
}

export function algoOutputExample(): Record<string, unknown> {
  return {
    ok: true,
    service: "0xbs-x402-algo",
    message:
      "Payment accepted. This is the public Algorand Mainnet x402 resource for 0xBs. $1.00 USDC (ASA 31566704) settled through the GoPlausible facilitator.",
    network: ALGORAND_MAINNET_CAIP2,
    asset: "USDC",
    amount: PRICE_USD_ALGO,
    tag: CHALLENGE_TAG,
  };
}

export function bazaarExtension(
  method: "GET" | "POST",
  example: Record<string, unknown> = demoOutputExample(),
): BazaarExtension {
  if (method === "POST") {
    return {
      info: {
        input: {
          type: "http",
          method: "POST",
          discoverable: true,
          bodyType: "json",
          body: {},
          schema: {
            type: "object",
            additionalProperties: true,
          },
        },
        output: {
          type: "json",
          example,
        },
      },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          input: {
            type: "object",
            properties: {
              type: { type: "string", const: "http" },
              method: { type: "string", enum: ["POST", "PUT", "PATCH"] },
              bodyType: { type: "string", enum: ["json", "form-data", "text"] },
              body: { type: "object" },
              schema: { type: "object" },
              queryParams: { type: "object", additionalProperties: { type: "string" } },
              headers: { type: "object", additionalProperties: { type: "string" } },
              discoverable: { type: "boolean" },
            },
            required: ["type", "method", "bodyType", "body"],
            additionalProperties: false,
          },
          output: {
            type: "object",
            properties: {
              type: { type: "string" },
              example: { type: "object" },
            },
            required: ["type"],
          },
        },
        required: ["input"],
      },
    };
  }

  return {
    info: {
      input: {
        type: "http",
        method: "GET",
        discoverable: true,
        schema: {
          type: "object",
          properties: {},
        },
      },
      output: {
        type: "json",
        example,
      },
    },
    schema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        input: {
          type: "object",
          properties: {
            type: { type: "string", const: "http" },
            method: { type: "string", enum: ["GET", "HEAD", "DELETE"] },
            queryParams: { type: "object", additionalProperties: { type: "string" } },
            headers: { type: "object", additionalProperties: { type: "string" } },
            schema: { type: "object" },
            discoverable: { type: "boolean" },
          },
          required: ["type", "method"],
          additionalProperties: false,
        },
        output: {
          type: "object",
          properties: {
            type: { type: "string" },
            example: { type: "object" },
          },
          required: ["type"],
        },
      },
      required: ["input"],
    },
  };
}

export function v1Accept(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: "base",
    maxAmountRequired: config.priceAtomic,
    resource: paidResourceUrl(config.publicOrigin),
    description:
      "0xBs public x402 demo. Settle 0.01 USDC on Base, then receive a receipt. Agent-payable ESP32 hardware is fulfilled through the 0xBs control plane after settlement.",
    mimeType: "application/json",
    payTo: config.payTo,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    asset: USDC_BASE,
    extra: { name: "USD Coin", version: "2" },
  };
}

export function v2Accept(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: "eip155:8453",
    amount: config.priceAtomic,
    asset: USDC_BASE,
    payTo: config.payTo,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    extra: { name: "USD Coin", version: "2" },
  };
}

export function solanaExtra(config: GatewayConfig): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  if (config.feePayerSolana) extra.feePayer = config.feePayerSolana;
  return extra;
}

export function v1AcceptSolana(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: SOLANA_MAINNET_V1,
    maxAmountRequired: config.priceAtomic,
    resource: paidResourceUrl(config.publicOrigin),
    description:
      "0xBs public x402 demo. Settle 0.01 USDC on Solana, then receive a receipt. Agent-payable ESP32 hardware is fulfilled through the 0xBs control plane after settlement.",
    mimeType: "application/json",
    payTo: config.payToSolana,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    asset: USDC_SOLANA,
    extra: solanaExtra(config),
  };
}

export function v2AcceptSolana(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: SOLANA_MAINNET_CAIP2,
    amount: config.priceAtomic,
    asset: USDC_SOLANA,
    payTo: config.payToSolana,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    extra: solanaExtra(config),
  };
}

/** v1 body accepts: Base always; Solana only when PAY_TO_SOLANA is set. */
export function v1Accepts(config: GatewayConfig): Record<string, unknown>[] {
  const accepts = [v1Accept(config)];
  if (solanaEnabled(config)) accepts.push(v1AcceptSolana(config));
  return accepts;
}

/** v2 header accepts: Base always; Solana only when PAY_TO_SOLANA is set. */
export function v2Accepts(config: GatewayConfig): Record<string, unknown>[] {
  const accepts = [v2Accept(config)];
  if (solanaEnabled(config)) accepts.push(v2AcceptSolana(config));
  return accepts;
}

export function paymentRequiredV1(
  config: GatewayConfig,
  method: "GET" | "POST",
): Record<string, unknown> {
  const bazaar = bazaarExtension(method);
  return {
    x402Version: 1,
    error: "X-PAYMENT header is required",
    accepts: v1Accepts(config),
    extensions: { bazaar },
    outputSchema: {
      input: bazaar.info.input,
      output: bazaar.info.output,
    },
  };
}

export function paymentRequiredV2(
  config: GatewayConfig,
  method: "GET" | "POST",
): Record<string, unknown> {
  const bazaar = bazaarExtension(method);
  const tags = ["x402", "hardware", "ESP32", "USDC", "Base"];
  if (solanaEnabled(config)) tags.push("Solana");
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: paidResourceUrl(config.publicOrigin),
      description: solanaEnabled(config)
        ? "0xBs public x402 demo — USDC on Base or Solana for agent-payable ESP32 hardware."
        : "0xBs public x402 demo — USDC on Base for agent-payable ESP32 hardware.",
      mimeType: "application/json",
      serviceName: "0xBs",
      tags,
    },
    accepts: v2Accepts(config),
    extensions: { bazaar },
  };
}

export function encodePaymentRequiredHeader(
  config: GatewayConfig,
  method: "GET" | "POST",
): string {
  return bytesToBase64(JSON.stringify(paymentRequiredV2(config, method)));
}

export function algoExtra(config: GatewayConfig): Record<string, unknown> {
  const extra: Record<string, unknown> = {
    name: "USDC",
    decimals: 6,
    tag: CHALLENGE_TAG,
  };
  if (config.feePayerAlgo) extra.feePayer = config.feePayerAlgo;
  return extra;
}

export function v1AcceptAlgo(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: ALGORAND_MAINNET_V1,
    maxAmountRequired: config.priceAtomicAlgo,
    resource: paidAlgoResourceUrl(config.publicOrigin),
    description:
      "0xBs Algorand Mainnet x402 receipt. Settle $1.00 USDC (ASA 31566704) through the GoPlausible facilitator, then receive a paid confirmation for this Global x402 Challenge resource.",
    mimeType: "application/json",
    payTo: config.payToAlgo,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    asset: USDC_ALGO_MAINNET,
    extra: algoExtra(config),
  };
}

export function v2AcceptAlgo(config: GatewayConfig): Record<string, unknown> {
  return {
    scheme: "exact",
    network: ALGORAND_MAINNET_CAIP2,
    amount: config.priceAtomicAlgo,
    asset: USDC_ALGO_MAINNET,
    payTo: config.payToAlgo,
    maxTimeoutSeconds: config.maxTimeoutSeconds,
    extra: algoExtra(config),
  };
}

export function paymentRequiredAlgoV1(
  config: GatewayConfig,
  method: "GET" | "POST",
): Record<string, unknown> {
  const bazaar = bazaarExtension(method, algoOutputExample());
  return {
    x402Version: 1,
    error: "X-PAYMENT header is required",
    accepts: [v1AcceptAlgo(config)],
    extensions: { bazaar },
    outputSchema: {
      input: bazaar.info.input,
      output: bazaar.info.output,
    },
  };
}

export function paymentRequiredAlgoV2(
  config: GatewayConfig,
  method: "GET" | "POST",
): Record<string, unknown> {
  const bazaar = bazaarExtension(method, algoOutputExample());
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: paidAlgoResourceUrl(config.publicOrigin),
      description:
        "0xBs Algorand Mainnet x402 receipt — $1.00 USDC (ASA 31566704) via GoPlausible.",
      mimeType: "application/json",
      serviceName: "0xBs",
      tags: ["x402", CHALLENGE_TAG, "Algorand", "USDC"],
    },
    accepts: [v2AcceptAlgo(config)],
    extensions: { bazaar },
  };
}

export function encodeAlgoPaymentRequiredHeader(
  config: GatewayConfig,
  method: "GET" | "POST",
): string {
  return bytesToBase64(JSON.stringify(paymentRequiredAlgoV2(config, method)));
}

export function paymentRequirementsForAlgo(
  config: GatewayConfig,
  version: 1 | 2,
): Record<string, unknown> {
  return version === 2 ? v2AcceptAlgo(config) : v1AcceptAlgo(config);
}

export function readPaymentHeader(request: Request): {
  raw: string;
  payload: unknown;
  version: 1 | 2;
} | null {
  const v2 = request.headers.get("PAYMENT-SIGNATURE") || request.headers.get("payment-signature");
  const v1 = request.headers.get("X-PAYMENT") || request.headers.get("x-payment");
  const raw = v2 || v1;
  if (!raw) return null;
  const payload = decodePaymentPayload(raw);
  if (payload == null) return null;
  const version = inferVersion(payload, v2 ? 2 : 1);
  return { raw, payload, version };
}

export function decodePaymentPayload(header: string): unknown | null {
  try {
    const json = base64ToUtf8(header.trim());
    return JSON.parse(json) as unknown;
  } catch {
    return null;
  }
}

export function paymentRequirementsFor(
  config: GatewayConfig,
  version: 1 | 2,
  payload?: unknown,
): Record<string, unknown> {
  const accepts = version === 2 ? v2Accepts(config) : v1Accepts(config);
  return matchAccept(accepts, payload) ?? accepts[0] ?? (version === 2 ? v2Accept(config) : v1Accept(config));
}

/**
 * Pick the accept that matches the client's signed network.
 * Using Base requirements against a Solana payload (or the reverse) makes
 * facilitator /verify fail and shows up as Pay Base / Pay Solana errors.
 */
export function matchAccept(
  accepts: Record<string, unknown>[],
  payload?: unknown,
): Record<string, unknown> | undefined {
  const network = payloadNetwork(payload);
  if (!network) return undefined;
  const wanted = normalizeNetwork(network);
  return accepts.find((item) => normalizeNetwork(String(item.network ?? "")) === wanted);
}

export function payloadNetwork(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const body = payload as {
    network?: unknown;
    accepted?: { network?: unknown };
  };
  if (typeof body.network === "string" && body.network.trim()) return body.network;
  if (typeof body.accepted?.network === "string" && body.accepted.network.trim()) {
    return body.accepted.network;
  }
  return undefined;
}

export function normalizeNetwork(network: string): string {
  const n = network.trim().toLowerCase();
  if (n === "base" || n === "eip155:8453") return "base";
  if (
    n === SOLANA_MAINNET_V1 ||
    n === "solana-mainnet" ||
    n === SOLANA_MAINNET_CAIP2.toLowerCase()
  ) {
    return "solana";
  }
  if (n === ALGORAND_MAINNET_V1 || n === ALGORAND_MAINNET_CAIP2.toLowerCase()) {
    return "algorand";
  }
  return n;
}

function inferVersion(payload: unknown, fallback: 1 | 2): 1 | 2 {
  if (payload && typeof payload === "object" && "x402Version" in payload) {
    const v = (payload as { x402Version?: unknown }).x402Version;
    if (v === 2 || v === "2") return 2;
    if (v === 1 || v === "1") return 1;
  }
  return fallback;
}

export function bytesToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
