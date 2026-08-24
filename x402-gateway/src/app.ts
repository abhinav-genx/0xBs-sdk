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
  loadConfig,
  paidAlgoResourceUrl,
  paidResourceUrl,
  requestOrigin,
  type GatewayEnv,
} from "./config.ts";
import {
  openApiSpec,
  wellKnownBazaar,
  wellKnownX402scan,
} from "./discovery.ts";
import { verifyAndSettle } from "./facilitator.ts";
import {
  algoOutputExample,
  bytesToBase64,
  demoOutputExample,
  encodeAlgoPaymentRequiredHeader,
  encodePaymentRequiredHeader,
  normalizeNetwork,
  paymentRequiredAlgoV1,
  paymentRequiredV1,
  paymentRequirementsFor,
  paymentRequirementsForAlgo,
  readPaymentHeader,
} from "./payment.ts";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS, HEAD",
  "access-control-allow-headers":
    "content-type, payment-signature, payment-required, x-payment, x-payment-response",
  "access-control-expose-headers":
    "payment-required, payment-response, payment-signature, x-payment-response, extension-responses",
};

export async function handleRequest(request: Request, env: GatewayEnv): Promise<Response> {
  const origin = requestOrigin(request);
  const config = loadConfig(env, origin);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (path === "/" && (method === "GET" || method === "HEAD")) {
    return json(
      200,
      {
        name: "0xBs x402 gateway",
        description:
          "Public discovery and payable HTTP 402 resources for 0xBs. Agents pay USDC on Base or Solana (demo) or Algorand Mainnet (Global x402 Challenge); ESP32 hardware is fulfilled through the device control plane.",
        discovery: {
          x402scan: `${config.publicOrigin}/.well-known/x402`,
          bazaar: `${config.publicOrigin}/.well-known/x402.json`,
          openapi: `${config.publicOrigin}/openapi.json`,
        },
        payable: paidResourceUrl(config.publicOrigin),
        payableAlgo: paidAlgoResourceUrl(config.publicOrigin),
        network: "base",
        asset: "USDC",
        amount: PRICE_USD,
        solana: {
          enabled: Boolean(config.payToSolana),
          network: SOLANA_MAINNET_CAIP2,
          asset: USDC_SOLANA,
          amount: PRICE_USD,
          payToConfigured: Boolean(config.payToSolana),
        },
        algo: {
          path: PAID_PATH_ALGO,
          network: ALGORAND_MAINNET_CAIP2,
          asset: USDC_ALGO_MAINNET,
          amount: PRICE_USD_ALGO,
          facilitator: config.facilitatorUrlAlgo,
          tag: CHALLENGE_TAG,
          payToConfigured: Boolean(config.payToAlgo),
        },
        claims: [
          "Agent-payable hardware",
          "Live mainnet ESP32 x402 USDC on Base",
        ],
      },
      method === "HEAD",
    );
  }

  if (path === "/health" && (method === "GET" || method === "HEAD")) {
    return json(200, { ok: true, service: "oxbs-x402-gateway" }, method === "HEAD");
  }

  if (path === "/.well-known/x402" && (method === "GET" || method === "HEAD")) {
    return json(200, wellKnownX402scan(config), method === "HEAD", {
      "cache-control": "public, max-age=60",
    });
  }

  if (path === "/.well-known/x402.json" && (method === "GET" || method === "HEAD")) {
    return json(200, wellKnownBazaar(config), method === "HEAD", {
      "cache-control": "public, max-age=60",
    });
  }

  if (path === "/openapi.json" && (method === "GET" || method === "HEAD")) {
    return json(200, openApiSpec(config), method === "HEAD", {
      "cache-control": "public, max-age=60",
    });
  }

  if (path === "/llms.txt" && (method === "GET" || method === "HEAD")) {
    const body = [
      "# 0xBs",
      "",
      "Agent-payable hardware control plane. ESP32 devices settle USDC on Base or Solana via x402.",
      "Algorand Mainnet x402 (GoPlausible, Global x402 Challenge) is also payable.",
      "",
      `Discovery: ${config.publicOrigin}/.well-known/x402`,
      `OpenAPI: ${config.publicOrigin}/openapi.json`,
      `Payable (Base or Solana $0.01 USDC): GET|POST ${paidResourceUrl(config.publicOrigin)}`,
      `Payable (Algorand Mainnet $1.00 USDC): GET|POST ${paidAlgoResourceUrl(config.publicOrigin)}`,
      "Unpaid probes return HTTP 402. Paid retries return 200.",
      `Challenge tag: ${CHALLENGE_TAG}`,
      "",
    ].join("\n");
    return new Response(method === "HEAD" ? null : body, {
      status: 200,
      headers: corsHeaders({ "content-type": "text/plain; charset=utf-8" }),
    });
  }

  if (path === PAID_PATH && (method === "GET" || method === "POST" || method === "HEAD")) {
    return handlePaid(request, env, method === "POST" ? "POST" : "GET", method === "HEAD");
  }

  if (path === PAID_PATH_ALGO && (method === "GET" || method === "POST" || method === "HEAD")) {
    return handlePaidAlgo(request, env, method === "POST" ? "POST" : "GET", method === "HEAD");
  }

  return json(404, { error: "not found" });
}

export async function handlePaid(
  request: Request,
  env: GatewayEnv,
  method: "GET" | "POST",
  head = false,
): Promise<Response> {
  const origin = requestOrigin(request);
  const config = loadConfig(env, origin);
  const payment = readPaymentHeader(request);

  if (!payment) {
    return paymentRequiredResponse(config, method, head);
  }

  const requirements = paymentRequirementsFor(config, payment.version, payment.payload);
  const settled = await verifyAndSettle(
    config,
    payment.payload,
    requirements,
    payment.version,
  );

  if (!settled.ok) {
    const challenge = paymentRequiredV1(config, method);
    return json(
      402,
      {
        ...challenge,
        error: "payment verify/settle failed",
        detail: settled.detail,
      },
      head,
      {
        "PAYMENT-REQUIRED": encodePaymentRequiredHeader(config, method),
      },
    );
  }

  const hardware = await snapshotDevices(config.deviceControllerUrl);
  const paidNetwork = normalizeNetwork(String(requirements.network ?? "base"));
  const body = {
    ...demoOutputExample(),
    network: paidNetwork === "solana" ? SOLANA_MAINNET_CAIP2 : "base",
    payTo: (requirements.payTo as string) || config.payTo,
    asset: (requirements.asset as string) || USDC_BASE,
    settlement: {
      facilitator: config.facilitatorUrl,
      transaction: settled.body.transaction ?? null,
      network:
        settled.body.network ??
        (paidNetwork === "solana" ? SOLANA_MAINNET_CAIP2 : "eip155:8453"),
    },
    hardware,
  };

  return json(200, body, head, {
    "PAYMENT-RESPONSE": bytesToBase64(JSON.stringify(settled.body)),
  });
}

export async function handlePaidAlgo(
  request: Request,
  env: GatewayEnv,
  method: "GET" | "POST",
  head = false,
): Promise<Response> {
  const origin = requestOrigin(request);
  const config = loadConfig(env, origin);
  const payment = readPaymentHeader(request);

  if (!payment) {
    return json(402, paymentRequiredAlgoV1(config, method), head, {
      "PAYMENT-REQUIRED": encodeAlgoPaymentRequiredHeader(config, method),
    });
  }

  const requirements = paymentRequirementsForAlgo(config, payment.version);
  const settled = await verifyAndSettle(
    config,
    payment.payload,
    requirements,
    payment.version,
    config.facilitatorUrlAlgo,
  );

  if (!settled.ok) {
    const challenge = paymentRequiredAlgoV1(config, method);
    return json(
      402,
      {
        ...challenge,
        error: "payment verify/settle failed",
        detail: settled.detail,
      },
      head,
      {
        "PAYMENT-REQUIRED": encodeAlgoPaymentRequiredHeader(config, method),
      },
    );
  }

  const body = {
    ...algoOutputExample(),
    payTo: config.payToAlgo,
    asset: USDC_ALGO_MAINNET,
    settlement: {
      facilitator: config.facilitatorUrlAlgo,
      transaction: settled.body.transaction ?? null,
      network: settled.body.network ?? ALGORAND_MAINNET_CAIP2,
    },
  };

  return json(200, body, head, {
    "PAYMENT-RESPONSE": bytesToBase64(JSON.stringify(settled.body)),
  });
}

function paymentRequiredResponse(
  config: ReturnType<typeof loadConfig>,
  method: "GET" | "POST",
  head: boolean,
): Response {
  return json(402, paymentRequiredV1(config, method), head, {
    "PAYMENT-REQUIRED": encodePaymentRequiredHeader(config, method),
  });
}

async function snapshotDevices(
  controllerUrl: string,
): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(`${controllerUrl}/public/devices`, {
      headers: { accept: "application/json" },
    });
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
    return {
      controller: `${controllerUrl}/public/devices`,
      online: response.ok,
      catalog: parsed,
      note:
        "Device catalog is informational. This 200 means the public x402 resource was paid. GPIO fulfillment for a specific ESP32 still goes through device-controller quote routes when a device is online.",
    };
  } catch (err) {
    return {
      controller: `${controllerUrl}/public/devices`,
      online: false,
      error: err instanceof Error ? err.message : "device-controller unreachable",
    };
  }
}

function json(
  status: number,
  body: unknown,
  head = false,
  extraHeaders: Record<string, string> = {},
): Response {
  const encoded = JSON.stringify(body);
  return new Response(head ? null : encoded, {
    status,
    headers: corsHeaders({
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders,
    }),
  });
}

function corsHeaders(extra: Record<string, string> = {}): Headers {
  const headers = new Headers({ ...CORS, ...extra });
  return headers;
}
