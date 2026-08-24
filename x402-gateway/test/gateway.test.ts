import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { handleRequest } from "../src/app.ts";
import {
  ALGORAND_MAINNET_CAIP2,
  ALGORAND_MAINNET_V1,
  CHALLENGE_TAG,
  DEFAULT_FEE_PAYER_ALGO,
  DEFAULT_FEE_PAYER_SOLANA,
  DEFAULT_MAX_TIMEOUT_SECONDS,
  DEFAULT_PAY_TO,
  DEFAULT_PRICE_ATOMIC,
  DEFAULT_PRICE_ATOMIC_ALGO,
  SOLANA_MAINNET_CAIP2,
  SOLANA_MAINNET_V1,
  USDC_ALGO_MAINNET,
  USDC_BASE,
  USDC_SOLANA,
  type GatewayEnv,
} from "../src/config.ts";
import { decodePaymentPayload } from "../src/payment.ts";

/** Test-only fixture. Not a real Mainnet merchant address. */
const TEST_PAY_TO_ALGO = "TESTONLY_NOT_A_REAL_ALGORAND_PAYTO_DO_NOT_DEPLOY";
/** Test-only fixture. Not a real Solana merchant address. */
const TEST_PAY_TO_SOLANA = "TestOnly11111111111111111111111111111111111";

const env: GatewayEnv = {
  PAY_TO: DEFAULT_PAY_TO,
  PRICE_USDC_ATOMIC: DEFAULT_PRICE_ATOMIC,
  FACILITATOR_URL: "https://facilitator.example.test",
  PUBLIC_ORIGIN: "https://x402.0xbs.org",
  DEVICE_CONTROLLER_URL: "https://device-controller.0xbs.org",
  PAY_TO_ALGO: TEST_PAY_TO_ALGO,
  PRICE_USDC_ATOMIC_ALGO: DEFAULT_PRICE_ATOMIC_ALGO,
  FACILITATOR_URL_ALGO: "https://facilitator.goplausible.example.test",
  FEE_PAYER_ALGO: DEFAULT_FEE_PAYER_ALGO,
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
  const body = res.body as { version: number; resources: string[]; tags?: string[] };
  assert.equal(body.version, 1);
  assert.ok(Array.isArray(body.resources));
  assert.ok(body.resources.every((item) => typeof item === "string"));
  assert.ok(body.resources.some((item) => item.includes("/x402/demo")));
  assert.ok(body.resources.some((item) => item.includes("/x402/algo")));
  assert.ok(body.tags?.includes(CHALLENGE_TAG));
});

test("well-known bazaar catalog includes payTo and services", async () => {
  const res = await call("/.well-known/x402.json");
  assert.equal(res.status, 200);
  const body = res.body as {
    version: number;
    resources: string[];
    payTo: string;
    services: Array<{
      path: string;
      amount: string;
      network: string;
      asset: string;
      tag?: string;
      extra?: { tag?: string };
    }>;
  };
  assert.equal(body.version, 1);
  assert.equal(body.payTo, DEFAULT_PAY_TO);
  assert.equal(body.services[0]?.amount, DEFAULT_PRICE_ATOMIC);
  assert.equal(body.services[0]?.path, "/x402/demo");
  const algo = body.services.find((service) => service.path === "/x402/algo");
  assert.ok(algo);
  assert.equal(algo.amount, DEFAULT_PRICE_ATOMIC_ALGO);
  assert.equal(algo.network, ALGORAND_MAINNET_CAIP2);
  assert.equal(algo.asset, USDC_ALGO_MAINNET);
  assert.equal(algo.tag, CHALLENGE_TAG);
  assert.equal(algo.extra?.tag, CHALLENGE_TAG);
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
  const algoOp = body.paths["/x402/algo"].get;
  assert.ok(algoOp.responses["402"]);
  assert.equal(algoOp["x-payment-info"].network, ALGORAND_MAINNET_CAIP2);
  assert.equal(algoOp["x-payment-info"].asset, USDC_ALGO_MAINNET);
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
      maxTimeoutSeconds?: number;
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
  assert.equal(body.accepts[0].maxTimeoutSeconds, DEFAULT_MAX_TIMEOUT_SECONDS);
  assert.equal(body.accepts.length, 1);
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

test("unpaid GET algo returns 402 with $1 USDC on Algorand Mainnet", async () => {
  const res = await call("/x402/algo");
  assert.equal(res.status, 402);
  const body = res.body as {
    x402Version: number;
    accepts: Array<{
      scheme: string;
      network: string;
      maxAmountRequired: string;
      asset: string;
      payTo: string;
      extra?: { tag?: string; feePayer?: string; decimals?: number; name?: string };
    }>;
    extensions: { bazaar: { info: { input: { type: string; method: string } } } };
  };
  assert.equal(body.x402Version, 1);
  assert.ok(body.accepts.length >= 1);
  assert.equal(body.accepts[0].scheme, "exact");
  assert.equal(body.accepts[0].network, ALGORAND_MAINNET_V1);
  assert.equal(body.accepts[0].maxAmountRequired, "1000000");
  assert.equal(body.accepts[0].asset, USDC_ALGO_MAINNET);
  assert.equal(body.accepts[0].payTo, TEST_PAY_TO_ALGO);
  assert.equal(body.accepts[0].extra?.tag, CHALLENGE_TAG);
  assert.equal(body.accepts[0].extra?.feePayer, DEFAULT_FEE_PAYER_ALGO);
  assert.equal(body.accepts[0].extra?.name, "USDC");
  assert.equal(body.accepts[0].extra?.decimals, 6);
  assert.equal(body.extensions.bazaar.info.input.type, "http");

  const header = res.headers.get("PAYMENT-REQUIRED");
  assert.ok(header);
  const decoded = decodePaymentPayload(header) as {
    x402Version: number;
    accepts: Array<{ amount: string; network: string; asset: string; extra?: { tag?: string } }>;
    resource?: { tags?: string[] };
  };
  assert.equal(decoded.x402Version, 2);
  assert.equal(decoded.accepts[0].amount, "1000000");
  assert.equal(decoded.accepts[0].network, ALGORAND_MAINNET_CAIP2);
  assert.equal(decoded.accepts[0].asset, USDC_ALGO_MAINNET);
  assert.equal(decoded.accepts[0].extra?.tag, CHALLENGE_TAG);
  assert.ok(decoded.resource?.tags?.includes(CHALLENGE_TAG));
});

test("unpaid algo 402 still works when PAY_TO_ALGO is unset", async () => {
  const request = new Request("https://x402.0xbs.org/x402/algo");
  const response = await handleRequest(request, { ...env, PAY_TO_ALGO: "" });
  assert.equal(response.status, 402);
  const body = (await response.json()) as {
    accepts: Array<{ payTo: string; maxAmountRequired: string; asset: string }>;
  };
  assert.equal(body.accepts[0]?.payTo, "");
  assert.equal(body.accepts[0]?.maxAmountRequired, "1000000");
  assert.equal(body.accepts[0]?.asset, USDC_ALGO_MAINNET);
});

test("unpaid POST algo also returns 402", async () => {
  const res = await call("/x402/algo", { method: "POST" });
  assert.equal(res.status, 402);
  const body = res.body as { accepts: unknown[] };
  assert.ok(body.accepts.length >= 1);
});

test("invalid algo payment stays 402", async () => {
  const header = Buffer.from(JSON.stringify({ x402Version: 1, test: "nope" })).toString("base64");
  const res = await call("/x402/algo", {
    headers: { "X-PAYMENT": header },
  });
  assert.equal(res.status, 402);
  const body = res.body as { error: string; detail: string };
  assert.match(body.error, /failed|required/i);
  assert.ok(body.detail);
});

test("valid algo payment returns 200 receipt", async () => {
  const header = Buffer.from(JSON.stringify({ x402Version: 1, test: "ok" })).toString("base64");
  const res = await call("/x402/algo", {
    headers: { "PAYMENT-SIGNATURE": header },
  });
  assert.equal(res.status, 200);
  const body = res.body as {
    ok: boolean;
    service: string;
    settlement: { transaction: string; facilitator: string };
  };
  assert.equal(body.ok, true);
  assert.equal(body.service, "0xbs-x402-algo");
  assert.equal(body.settlement.transaction, "0xabc");
  assert.equal(body.settlement.facilitator, "https://facilitator.goplausible.example.test");
  assert.ok(res.headers.get("PAYMENT-RESPONSE"));
});

test("algo path uses GoPlausible facilitator URL, not PayAI", async () => {
  let seenVerify: string | undefined;
  const previous = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/verify") || url.includes("/settle")) {
      seenVerify = url;
      return jsonOk({
        isValid: true,
        success: true,
        transaction: "ALGO_TX",
        network: ALGORAND_MAINNET_CAIP2,
      });
    }
    return previous(input, init);
  }) as typeof fetch;
  try {
    const header = Buffer.from(JSON.stringify({ x402Version: 2, test: "ok" })).toString("base64");
    const res = await call("/x402/algo", { headers: { "X-PAYMENT": header } });
    assert.equal(res.status, 200);
    assert.ok(seenVerify?.startsWith("https://facilitator.goplausible.example.test/"));
    assert.equal(seenVerify?.includes("facilitator.example.test/"), false);
  } finally {
    globalThis.fetch = previous;
  }
});

test("claims stay honest", async () => {
  const res = await call("/");
  const text = JSON.stringify(res.body).toLowerCase();
  assert.equal(text.includes("world's first"), false);
  assert.equal(text.includes("worlds first"), false);
  assert.match(text, /esp32/);
  assert.match(text, /usdc/);
  assert.match(text, /base/);
  assert.match(text, /algorand/);
  const body = res.body as {
    payable: string;
    payableAlgo: string;
    solana?: { enabled: boolean; payToConfigured: boolean };
  };
  assert.match(body.payable, /\/x402\/demo$/);
  assert.match(body.payableAlgo, /\/x402\/algo$/);
  assert.equal(body.solana?.enabled, false);
  assert.equal(body.solana?.payToConfigured, false);
});

test("demo 402 stays Base-only when PAY_TO_SOLANA is unset", async () => {
  const res = await call("/x402/demo");
  const body = res.body as { accepts: Array<{ network: string; extra?: { feePayer?: string } }> };
  assert.equal(body.accepts.length, 1);
  assert.equal(body.accepts[0].network, "base");
  const header = res.headers.get("PAYMENT-REQUIRED");
  assert.ok(header);
  const decoded = decodePaymentPayload(header) as { accepts: Array<{ network: string }> };
  assert.equal(decoded.accepts.length, 1);
  assert.equal(decoded.accepts[0].network, "eip155:8453");
});

test("demo 402 advertises Base and Solana when PAY_TO_SOLANA is set", async () => {
  const request = new Request("https://x402.0xbs.org/x402/demo");
  const response = await handleRequest(request, { ...env, PAY_TO_SOLANA: TEST_PAY_TO_SOLANA });
  assert.equal(response.status, 402);
  const body = (await response.json()) as {
    accepts: Array<{
      network: string;
      asset: string;
      payTo: string;
      maxAmountRequired?: string;
      extra?: { feePayer?: string; name?: string };
    }>;
  };
  assert.equal(body.accepts.length, 2);
  assert.equal(body.accepts[0].network, "base");
  assert.equal(body.accepts[0].asset, USDC_BASE);
  assert.equal(body.accepts[0].payTo, DEFAULT_PAY_TO);
  assert.equal(body.accepts[0].extra?.name, "USD Coin");
  assert.equal(body.accepts[1].network, SOLANA_MAINNET_V1);
  assert.equal(body.accepts[1].asset, USDC_SOLANA);
  assert.equal(body.accepts[1].payTo, TEST_PAY_TO_SOLANA);
  assert.equal(body.accepts[1].maxAmountRequired, "10000");
  assert.equal(body.accepts[1].extra?.feePayer, DEFAULT_FEE_PAYER_SOLANA);

  const header = response.headers.get("PAYMENT-REQUIRED");
  assert.ok(header);
  const decoded = decodePaymentPayload(header) as {
    x402Version: number;
    accepts: Array<{ network: string; asset: string; extra?: { feePayer?: string } }>;
    resource?: { tags?: string[] };
  };
  assert.equal(decoded.x402Version, 2);
  assert.equal(decoded.accepts.length, 2);
  assert.equal(decoded.accepts[0].network, "eip155:8453");
  assert.equal(decoded.accepts[1].network, SOLANA_MAINNET_CAIP2);
  assert.equal(decoded.accepts[1].asset, USDC_SOLANA);
  assert.equal(decoded.accepts[1].extra?.feePayer, DEFAULT_FEE_PAYER_SOLANA);
  assert.ok(decoded.resource?.tags?.includes("Solana"));
});

test("Base payment still matches Base requirements when Solana is also advertised", async () => {
  let seenBody: { paymentRequirements?: { network?: string; asset?: string } } = {};
  const previous = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/public/devices")) {
      return jsonOk({ devices: [], count: 0, truncated: false });
    }
    if (url.includes("/verify") || url.includes("/settle")) {
      seenBody = init?.body ? (JSON.parse(String(init.body)) as typeof seenBody) : {};
      if (url.includes("/verify")) return jsonOk({ isValid: true });
      return jsonOk({ success: true, transaction: "0xbase", network: "eip155:8453" });
    }
    return previous(input, init);
  }) as typeof fetch;
  try {
    const header = Buffer.from(
      JSON.stringify({ x402Version: 2, test: "ok", network: "eip155:8453" }),
    ).toString("base64");
    const request = new Request("https://x402.0xbs.org/x402/demo", {
      headers: { "PAYMENT-SIGNATURE": header },
    });
    const response = await handleRequest(request, { ...env, PAY_TO_SOLANA: TEST_PAY_TO_SOLANA });
    assert.equal(response.status, 200);
    assert.equal(seenBody.paymentRequirements?.network, "eip155:8453");
    assert.equal(seenBody.paymentRequirements?.asset, USDC_BASE);
  } finally {
    globalThis.fetch = previous;
  }
});

test("Solana payment verifies against Solana requirements, not Base", async () => {
  let seenBody: { paymentRequirements?: { network?: string; asset?: string; extra?: { feePayer?: string } } } =
    {};
  const previous = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/public/devices")) {
      return jsonOk({ devices: [], count: 0, truncated: false });
    }
    if (url.includes("/verify") || url.includes("/settle")) {
      seenBody = init?.body ? (JSON.parse(String(init.body)) as typeof seenBody) : {};
      if (url.includes("/verify")) return jsonOk({ isValid: true });
      return jsonOk({
        success: true,
        transaction: "solana-sig",
        network: SOLANA_MAINNET_CAIP2,
      });
    }
    return previous(input, init);
  }) as typeof fetch;
  try {
    const header = Buffer.from(
      JSON.stringify({ x402Version: 2, test: "ok", network: SOLANA_MAINNET_CAIP2 }),
    ).toString("base64");
    const request = new Request("https://x402.0xbs.org/x402/demo", {
      headers: { "PAYMENT-SIGNATURE": header },
    });
    const response = await handleRequest(request, { ...env, PAY_TO_SOLANA: TEST_PAY_TO_SOLANA });
    assert.equal(response.status, 200);
    assert.equal(seenBody.paymentRequirements?.network, SOLANA_MAINNET_CAIP2);
    assert.equal(seenBody.paymentRequirements?.asset, USDC_SOLANA);
    assert.equal(seenBody.paymentRequirements?.extra?.feePayer, DEFAULT_FEE_PAYER_SOLANA);
    const body = (await response.json()) as {
      settlement: { network: string; transaction: string };
      payTo: string;
      asset: string;
    };
    assert.equal(body.settlement.transaction, "solana-sig");
    assert.equal(body.settlement.network, SOLANA_MAINNET_CAIP2);
    assert.equal(body.payTo, TEST_PAY_TO_SOLANA);
    assert.equal(body.asset, USDC_SOLANA);
  } finally {
    globalThis.fetch = previous;
  }
});
