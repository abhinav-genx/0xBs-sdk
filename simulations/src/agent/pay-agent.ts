import { decodePaymentPayload } from "../../../x402-gateway/src/payment.ts";
import { paymentHeader } from "../simulation.ts";
import {
  SIM_DEVICE_ID,
  SIM_SERVICE_BLINK_DYNAMIC,
  SIM_SERVICE_BLINK_STATIC,
} from "../ids.ts";

export interface AgentStep {
  name: string;
  ok: boolean;
  detail: string;
  status?: number;
}

export interface AgentReport {
  ok: boolean;
  steps: AgentStep[];
}

/**
 * Agent loop: discover → unpaid 402 (Base only) → pay Base → ESP32 blinks.
 * Settlement is mocked. No mainnet USDC is spent.
 */
export async function runAgent(
  handle: (request: Request) => Promise<Response>,
): Promise<AgentReport> {
  const steps: AgentStep[] = [];

  const demoUnpaid = await call(handle, "/x402/demo");
  const demoBody = demoUnpaid.body as {
    accepts?: Array<{ network?: string; maxAmountRequired?: string }>;
  };
  const demoHeader = demoUnpaid.headers.get("PAYMENT-REQUIRED");
  const decoded = demoHeader ? (decodePaymentPayload(demoHeader) as { accepts?: Array<{ network?: string }> }) : null;
  const baseOnly =
    demoUnpaid.status === 402 &&
    demoBody.accepts?.length === 1 &&
    demoBody.accepts[0]?.network === "base" &&
    demoBody.accepts[0]?.maxAmountRequired === "10000" &&
    decoded?.accepts?.length === 1 &&
    decoded.accepts[0]?.network === "eip155:8453";
  steps.push({
    name: "unpaid GET /x402/demo is Base-only 402",
    ok: baseOnly,
    status: demoUnpaid.status,
    detail: JSON.stringify({
      accepts: demoBody.accepts?.map((item) => item.network),
      v2: decoded?.accepts?.map((item) => item.network),
    }),
  });

  const paidDemo = await call(handle, "/x402/demo", {
    headers: { "X-PAYMENT": paymentHeader({ x402Version: 1, test: "ok" }) },
  });
  const paidDemoBody = paidDemo.body as { ok?: boolean; settlement?: { transaction?: string } };
  steps.push({
    name: "paid GET /x402/demo returns Base receipt",
    ok: paidDemo.status === 200 && paidDemoBody.ok === true,
    status: paidDemo.status,
    detail: JSON.stringify(paidDemoBody.settlement ?? paidDemoBody),
  });

  const devices = await call(handle, "/public/devices");
  const catalog = devices.body as { count?: number; devices?: Array<{ deviceId?: string }> };
  steps.push({
    name: "agent lists the demo ESP32",
    ok: devices.status === 200 && catalog.count === 1 && catalog.devices?.[0]?.deviceId === SIM_DEVICE_ID,
    status: devices.status,
    detail: JSON.stringify({ count: catalog.count, deviceId: catalog.devices?.[0]?.deviceId }),
  });

  const unpaidQuote = await call(handle, `/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_STATIC}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ params: {} }),
  });
  const unpaidQuoteBody = unpaidQuote.body as { accepts?: Array<{ network?: string; maxAmountRequired?: string }> };
  steps.push({
    name: "unpaid blink quote is Base 402 at $0.01",
    ok:
      unpaidQuote.status === 402 &&
      unpaidQuoteBody.accepts?.[0]?.network === "base" &&
      unpaidQuoteBody.accepts?.[0]?.maxAmountRequired === "10000",
    status: unpaidQuote.status,
    detail: JSON.stringify(unpaidQuoteBody.accepts?.[0] ?? unpaidQuoteBody),
  });

  const paidBlink = await call(handle, `/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_STATIC}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "PAYMENT-SIGNATURE": paymentHeader({
        x402Version: 2,
        test: "ok",
        network: "eip155:8453",
      }),
    },
    body: JSON.stringify({ params: {} }),
  });
  const blinkBody = paidBlink.body as {
    ok?: boolean;
    result?: { blinks?: number };
    gpio?: { blinks?: number };
    settlement?: { network?: string };
  };
  steps.push({
    name: "paid blink-static runs GPIO 2 once",
    ok:
      paidBlink.status === 200 &&
      blinkBody.ok === true &&
      blinkBody.result?.blinks === 1 &&
      (blinkBody.gpio?.blinks ?? 0) >= 1 &&
      blinkBody.settlement?.network === "eip155:8453",
    status: paidBlink.status,
    detail: JSON.stringify({
      result: blinkBody.result,
      gpioBlinks: blinkBody.gpio?.blinks,
      settlement: blinkBody.settlement,
    }),
  });

  const unpaidDynamic = await call(handle, `/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_DYNAMIC}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ params: { times: 3 } }),
  });
  const unpaidDynamicBody = unpaidDynamic.body as { accepts?: Array<{ maxAmountRequired?: string; network?: string }> };
  steps.push({
    name: "unpaid blink-dynamic times=3 quotes 30000 atomic",
    ok:
      unpaidDynamic.status === 402 &&
      unpaidDynamicBody.accepts?.[0]?.network === "base" &&
      unpaidDynamicBody.accepts?.[0]?.maxAmountRequired === "30000",
    status: unpaidDynamic.status,
    detail: JSON.stringify(unpaidDynamicBody.accepts?.[0] ?? unpaidDynamicBody),
  });

  const paidDynamic = await call(handle, `/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_DYNAMIC}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-PAYMENT": paymentHeader({ x402Version: 1, test: "ok", network: "base" }),
    },
    body: JSON.stringify({ params: { times: 3 } }),
  });
  const dynamicBody = paidDynamic.body as { ok?: boolean; result?: { blinks?: number }; gpio?: { blinks?: number } };
  steps.push({
    name: "paid blink-dynamic times=3 blinks GPIO 2 three more times",
    ok: paidDynamic.status === 200 && dynamicBody.result?.blinks === 3,
    status: paidDynamic.status,
    detail: JSON.stringify({ result: dynamicBody.result, gpioBlinks: dynamicBody.gpio?.blinks }),
  });

  return { ok: steps.every((step) => step.ok), steps };
}

async function call(
  handle: (request: Request) => Promise<Response>,
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; headers: Headers; body: unknown }> {
  const response = await handle(new Request(`https://x402.0xbs.org${path}`, init));
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, headers: response.headers, body };
}
