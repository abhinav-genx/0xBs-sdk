import { handleRequest } from "../../x402-gateway/src/app.ts";
import {
  DEFAULT_PAY_TO,
  DEFAULT_PRICE_ATOMIC,
  loadConfig,
  type GatewayEnv,
} from "../../x402-gateway/src/config.ts";
import { verifyAndSettle } from "../../x402-gateway/src/facilitator.ts";
import {
  bytesToBase64,
  paymentRequiredV1,
  paymentRequiredV2,
  paymentRequirementsFor,
  readPaymentHeader,
} from "../../x402-gateway/src/payment.ts";
import type { GpioLog } from "./gpio.ts";
import {
  SIM_API_KEY,
  SIM_CONNECTOR_ID,
  SIM_DEVICE_ID,
  SIM_DEVICE_NAME,
  SIM_LED_GPIO,
  SIM_SERVICE_BLINK_DYNAMIC,
  SIM_SERVICE_BLINK_STATIC,
} from "./ids.ts";
import type { MqttBus } from "./mqtt-bus.ts";
import { usdToAtomic } from "./price.ts";

export interface SimWorld {
  bus: MqttBus;
  gpio: GpioLog;
  env: GatewayEnv;
}

export function deviceCatalog(): Record<string, unknown> {
  return {
    devices: [
      {
        deviceId: SIM_DEVICE_ID,
        name: SIM_DEVICE_NAME,
        online: true,
        network: "base",
        asset: "USDC",
        payTo: DEFAULT_PAY_TO,
        services: [
          {
            serviceId: SIM_SERVICE_BLINK_STATIC,
            name: "blink-static",
            price: "$0.01",
            args: {},
          },
          {
            serviceId: SIM_SERVICE_BLINK_DYNAMIC,
            name: "blink-dynamic",
            price: "times * $0.01",
            args: { times: { type: "integer", minimum: 1, maximum: 10 } },
          },
        ],
      },
    ],
    count: 1,
    truncated: false,
  };
}

export async function handleControlPlane(
  request: Request,
  world: SimWorld,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/public/devices" && method === "GET") {
    return json(200, deviceCatalog());
  }

  const deviceMatch = path.match(/^\/public\/device\/([^/]+)$/);
  if (deviceMatch && method === "GET") {
    const deviceId = decodeURIComponent(deviceMatch[1] ?? "");
    const catalog = deviceCatalog();
    const device = (catalog.devices as Array<Record<string, unknown>>).find(
      (item) => item.deviceId === deviceId,
    );
    if (!device) return json(404, { error: "device not found" });
    return json(200, device);
  }

  const quoteMatch = path.match(/^\/quote\/device\/([^/]+)\/service\/([^/]+)$/);
  if (quoteMatch && (method === "POST" || method === "GET")) {
    return handleQuote(
      request,
      world,
      decodeURIComponent(quoteMatch[1] ?? ""),
      decodeURIComponent(quoteMatch[2] ?? ""),
    );
  }

  return json(404, { error: "not found" });
}

async function handleQuote(
  request: Request,
  world: SimWorld,
  deviceId: string,
  serviceId: string,
): Promise<Response> {
  if (deviceId !== SIM_DEVICE_ID) {
    return json(404, { error: "device not found" });
  }

  let params: Record<string, unknown> = {};
  if (request.method.toUpperCase() === "POST") {
    try {
      const body = (await request.clone().json()) as { params?: unknown };
      if (body.params && typeof body.params === "object") {
        params = body.params as Record<string, unknown>;
      }
    } catch {
      params = {};
    }
  }

  const quoted = invokeBoard(world.bus, "GET_QUOTE", serviceId, params);
  const quotedError =
    quoted?.result &&
    typeof quoted.result === "object" &&
    quoted.result !== null &&
    "error" in quoted.result;
  if (!quoted || quotedError) {
    return json(404, { error: "unknown service", detail: quoted });
  }
  const price = String(quoted.price ?? "$0.01");
  const priceAtomic = usdToAtomic(price);
  const origin = new URL(request.url).origin;
  const quoteUrl = `${origin}/quote/device/${deviceId}/service/${serviceId}`;
  const config = {
    ...loadConfig(world.env, origin),
    priceAtomic,
  };

  const payment = readPaymentHeader(request);
  if (!payment) {
    return quoteChallenge(config, quoteUrl, serviceId);
  }

  const requirements = paymentRequirementsFor(config, payment.version, payment.payload);
  if ("resource" in requirements) requirements.resource = quoteUrl;
  const settled = await verifyAndSettle(
    config,
    payment.payload,
    requirements,
    payment.version,
  );
  if (!settled.ok) {
    const challenge = quoteChallenge(config, quoteUrl, serviceId);
    const body = (await challenge.json()) as Record<string, unknown>;
    return json(
      402,
      { ...body, error: "payment verify/settle failed", detail: settled.detail },
      { "PAYMENT-REQUIRED": challenge.headers.get("PAYMENT-REQUIRED") ?? "" },
    );
  }

  const executed = invokeBoard(world.bus, "GET_RESULT", serviceId, params);
  return json(200, {
    ok: true,
    service: "oxbs-sim-esp32",
    deviceId,
    serviceId,
    price,
    maxAmountRequired: priceAtomic,
    network: "base",
    payTo: DEFAULT_PAY_TO,
    result: executed?.result ?? null,
    gpio: {
      pin: SIM_LED_GPIO,
      blinks: world.gpio.blinkCount(SIM_LED_GPIO),
      events: world.gpio.events,
    },
    settlement: {
      facilitator: config.facilitatorUrl,
      transaction: settled.body.transaction ?? null,
      network: settled.body.network ?? "eip155:8453",
    },
    connectorId: SIM_CONNECTOR_ID,
    apiKeyConfigured: Boolean(SIM_API_KEY),
  });
}

function quoteChallenge(
  config: ReturnType<typeof loadConfig> & { priceAtomic: string },
  quoteUrl: string,
  serviceId: string,
): Response {
  const v1 = patchQuoteResource(paymentRequiredV1(config, "POST"), quoteUrl, serviceId);
  const v2 = patchQuoteResource(paymentRequiredV2(config, "POST"), quoteUrl, serviceId);
  return json(402, v1, {
    "PAYMENT-REQUIRED": bytesToBase64(JSON.stringify(v2)),
  });
}

function patchQuoteResource(
  body: Record<string, unknown>,
  quoteUrl: string,
  serviceId: string,
): Record<string, unknown> {
  const description = `0xBs ESP32 wrap() service ${serviceId}. Settle USDC on Base, then the board runs GET_RESULT.`;
  const next: Record<string, unknown> = { ...body };
  if (Array.isArray(next.accepts)) {
    next.accepts = (next.accepts as Array<Record<string, unknown>>).map((item) => ({
      ...item,
      resource: quoteUrl,
      description,
    }));
  }
  if (next.resource && typeof next.resource === "object") {
    next.resource = {
      ...(next.resource as Record<string, unknown>),
      url: quoteUrl,
      description,
    };
  }
  return next;
}

function invokeBoard(
  bus: MqttBus,
  type: "GET_QUOTE" | "GET_RESULT",
  serviceId: string,
  params: Record<string, unknown>,
): Record<string, unknown> | null {
  const reqId = `${type}-${crypto.randomUUID()}`;
  let reply: Record<string, unknown> | null = null;
  const unsubscribe = bus.subscribe(bus.replyTopic(SIM_CONNECTOR_ID), (payload) => {
    const parsed = JSON.parse(payload) as Record<string, unknown>;
    if (parsed.reqId === reqId) reply = parsed;
  });
  bus.publish(
    bus.cmdTopic(SIM_CONNECTOR_ID),
    JSON.stringify({ type, reqId, serviceId, params }),
  );
  unsubscribe();
  return reply;
}

export async function handleSimulationRequest(
  request: Request,
  world: SimWorld,
): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  if (
    path.startsWith("/public/") ||
    path.startsWith("/quote/")
  ) {
    return handleControlPlane(request, world);
  }
  return handleRequest(request, world.env);
}

function json(
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      ...extraHeaders,
    },
  });
}

export { DEFAULT_PAY_TO, DEFAULT_PRICE_ATOMIC };
