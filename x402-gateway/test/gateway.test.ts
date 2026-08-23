import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { handleRequest } from "../src/app.ts";
import {
  DEFAULT_PAY_TO,
  DEFAULT_PRICE_ATOMIC,
  USDC_BASE,
  type GatewayEnv,
} from "../src/config.ts";
import { decodePaymentPayload } from "../src/payment.ts";

const env: GatewayEnv = {
  PAY_TO: DEFAULT_PAY_TO,
  PRICE_USDC_ATOMIC: DEFAULT_PRICE_ATOMIC,
  FACILITATOR_URL: "https://facilitator.example.test",
  PUBLIC_ORIGIN: "https://x402.0xbs.org",
  DEVICE_CONTROLLER_URL: "https://device-controller.0xbs.org",
};

const originalFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/public/devices")) {
      return new Response(JSON.stringify({ devices: [], count: 0, truncated: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/verify") || url.includes("/settle")) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const payload = body.paymentPayload as { test?: string } | undefined;
      if (payload?.test === "ok") {
        if (url.includes("/verify")) {
          return jsonOk({ isValid: true });
        }
        return jsonOk({
          success: true,
          transaction: "0xabc",
          network: "eip155:8453",
        });
      }
      return jsonOk({ isValid: false, invalidReason: "bad payload" }, 200);
    }
    return new Response("unexpected fetch " + url, { status: 500 });
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = originalFetch;
});

function jsonOk(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function call(
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; headers: Headers; body: unknown }> {
  const request = new Request(`https://x402.0xbs.org${path}`, init);
  const response = await handleRequest(request, env);
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, headers: response.headers, body };
}

test("well-known x402scan document lists string resources", async () => {
  const res = await call("/.well-known/x402");
  assert.equal(res.status, 200);
  const body = res.body as { version: number; resources: string[] };
  assert.equal(body.version, 1);
  assert.ok(Array.isArray(body.resources));
  assert.ok(body.resources.every((item) => typeof item === "string"));
  assert.ok(body.resources.some((item) => item.includes("/x402/demo")));
});

test("well-known bazaar catalog includes payTo and services", async () => {
  const res = await call("/.well-known/x402.json");
  assert.equal(res.status, 200);
  const body = res.body as {
    version: number;
    resources: string[];
    payTo: string;
    services: Array<{ amount: string }>;
  };
  assert.equal(body.version, 1);
  assert.equal(body.payTo, DEFAULT_PAY_TO);
  assert.equal(body.services[0]?.amount, DEFAULT_PRICE_ATOMIC);
});

test("openapi declares x-payment-info and 402", async () => {
  const res = await call("/openapi.json");
  assert.equal(res.status, 200);
  const body = res.body as {
    openapi: string;
    paths: Record<string, { get: { "x-payment-info": { protocols: string[] }; responses: Record<string, unknown> } }>;
  };
  assert.equal(body.openapi, "3.1.0");
  const op = body.paths["/x402/demo"].get;
  assert.deepEqual(op["x-payment-info"].protocols, ["x402"]);
  assert.ok(op.responses["402"]);
});

test("unpaid GET demo returns 402 with atomic USDC amount and bazaar schema", async () => {
  const res = await call("/x402/demo");
  assert.equal(res.status, 402);
  const body = res.body as {
    x402Version: number;
    accepts: Array<{
      scheme: string;
      network: string;
      maxAmountRequired: string;
      asset: string;
      payTo: string;
    }>;
    extensions: { bazaar: { info: { input: { type: string; method: string; schema?: unknown } } } };
    outputSchema: { input: { schema?: unknown } };
  };
  assert.equal(body.x402Version, 1);
  assert.ok(body.accepts.length >= 1);
  assert.equal(body.accepts[0].scheme, "exact");
  assert.equal(body.accepts[0].network, "base");
  assert.equal(body.accepts[0].maxAmountRequired, "10000");
  assert.equal(body.accepts[0].asset, USDC_BASE);
  assert.equal(body.accepts[0].payTo, DEFAULT_PAY_TO);
  assert.equal(body.extensions.bazaar.info.input.type, "http");
  assert.ok(body.outputSchema.input.schema);

  const header = res.headers.get("PAYMENT-REQUIRED");
  assert.ok(header);
  const decoded = decodePaymentPayload(header) as {
    x402Version: number;
    accepts: Array<{ amount: string; network: string }>;
  };
  assert.equal(decoded.x402Version, 2);
  assert.equal(decoded.accepts[0].amount, "10000");
  assert.equal(decoded.accepts[0].network, "eip155:8453");
});

test("unpaid POST demo also returns 402", async () => {
  const res = await call("/x402/demo", { method: "POST" });
  assert.equal(res.status, 402);
  const body = res.body as { accepts: unknown[] };
  assert.ok(body.accepts.length >= 1);
});

test("invalid payment stays 402", async () => {
  const header = Buffer.from(JSON.stringify({ x402Version: 1, test: "nope" })).toString("base64");
  const res = await call("/x402/demo", {
    headers: { "X-PAYMENT": header },
  });
  assert.equal(res.status, 402);
  const body = res.body as { error: string; detail: string };
  assert.match(body.error, /failed|required/i);
  assert.ok(body.detail);
});

test("valid payment returns 200 receipt", async () => {
  const header = Buffer.from(JSON.stringify({ x402Version: 1, test: "ok" })).toString("base64");
  const res = await call("/x402/demo", {
    headers: { "PAYMENT-SIGNATURE": header },
  });
  assert.equal(res.status, 200);
  const body = res.body as {
    ok: boolean;
    service: string;
    settlement: { transaction: string };
  };
  assert.equal(body.ok, true);
  assert.equal(body.service, "0xbs-x402-demo");
  assert.equal(body.settlement.transaction, "0xabc");
  assert.ok(res.headers.get("PAYMENT-RESPONSE"));
});

test("claims stay honest", async () => {
  const res = await call("/");
  const text = JSON.stringify(res.body).toLowerCase();
  assert.equal(text.includes("world's first"), false);
  assert.equal(text.includes("worlds first"), false);
  assert.match(text, /esp32/);
  assert.match(text, /usdc/);
  assert.match(text, /base/);
});
