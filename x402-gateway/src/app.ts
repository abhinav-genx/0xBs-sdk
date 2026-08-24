import {
  PAID_PATH,
  PRICE_USD,
  USDC_BASE,
  loadConfig,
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
  bytesToBase64,
  demoOutputExample,
  encodePaymentRequiredHeader,
  paymentRequiredV1,
  paymentRequirementsFor,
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
          "Public discovery and a payable HTTP 402 resource for 0xBs. Agents pay USDC on Base; ESP32 hardware is fulfilled through the device control plane.",
        discovery: {
          x402scan: `${config.publicOrigin}/.well-known/x402`,
          bazaar: `${config.publicOrigin}/.well-known/x402.json`,
          openapi: `${config.publicOrigin}/openapi.json`,
        },
        payable: paidResourceUrl(config.publicOrigin),
        network: "base",
        asset: "USDC",
        amount: PRICE_USD,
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
      "Agent-payable hardware control plane. ESP32 devices settle USDC on Base via x402.",
      "",
      `Discovery: ${config.publicOrigin}/.well-known/x402`,
      `OpenAPI: ${config.publicOrigin}/openapi.json`,
      `Payable: GET|POST ${paidResourceUrl(config.publicOrigin)}`,
      "Unpaid probes return HTTP 402. Paid retries return 200.",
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

  const requirements = paymentRequirementsFor(config, payment.version);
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
  const body = {
    ...demoOutputExample(),
    payTo: config.payTo,
    asset: USDC_BASE,
    settlement: {
      facilitator: config.facilitatorUrl,
      transaction: settled.body.transaction ?? null,
      network: settled.body.network ?? "eip155:8453",
    },
    hardware,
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
