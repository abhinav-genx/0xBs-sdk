import assert from "node:assert/strict";
import { test } from "node:test";
import { runAgent } from "../src/agent/pay-agent.ts";
import { createSimulation, paymentHeader } from "../src/simulation.ts";
import {
  SIM_DEVICE_ID,
  SIM_SERVICE_BLINK_DYNAMIC,
  SIM_SERVICE_BLINK_STATIC,
} from "../src/ids.ts";

test("agent + demo ESP32 Base loop", async () => {
  const sim = createSimulation();
  try {
    const report = await runAgent(sim.handle);
    assert.equal(
      report.ok,
      true,
      report.steps.filter((step) => !step.ok).map((step) => step.name).join("; "),
    );
    assert.equal(sim.world.gpio.blinkCount(2), 4);
  } finally {
    sim.restore();
  }
});

test("demo 402 never advertises Solana", async () => {
  const sim = createSimulation();
  try {
    const response = await sim.handle(new Request("https://x402.0xbs.org/x402/demo"));
    const body = (await response.json()) as { accepts: Array<{ network: string }> };
    assert.equal(response.status, 402);
    assert.equal(
      body.accepts.some((item) => item.network.toLowerCase().includes("solana")),
      false,
    );
  } finally {
    sim.restore();
  }
});

test("invalid payment does not run GPIO", async () => {
  const sim = createSimulation();
  try {
    const response = await sim.handle(
      new Request(`https://x402.0xbs.org/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_STATIC}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-PAYMENT": paymentHeader({ x402Version: 1, test: "nope" }),
        },
        body: JSON.stringify({ params: {} }),
      }),
    );
    assert.equal(response.status, 402);
    assert.equal(sim.world.gpio.blinkCount(2), 0);
  } finally {
    sim.restore();
  }
});

test("unknown service stays 404", async () => {
  const sim = createSimulation();
  try {
    const response = await sim.handle(
      new Request(
        `https://x402.0xbs.org/quote/device/${SIM_DEVICE_ID}/service/cccccccc-cccc-4ccc-8ccc-cccccccccccc`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ params: {} }),
        },
      ),
    );
    assert.equal(response.status, 404);
  } finally {
    sim.restore();
  }
});

test("dynamic quote amount follows times", async () => {
  const sim = createSimulation();
  try {
    const response = await sim.handle(
      new Request(`https://x402.0xbs.org/quote/device/${SIM_DEVICE_ID}/service/${SIM_SERVICE_BLINK_DYNAMIC}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ params: { times: 2 } }),
      }),
    );
    const body = (await response.json()) as { accepts: Array<{ maxAmountRequired: string; resource?: string }> };
    assert.equal(response.status, 402);
    assert.equal(body.accepts[0]?.maxAmountRequired, "20000");
    assert.match(String(body.accepts[0]?.resource), /\/quote\/device\//);
  } finally {
    sim.restore();
  }
});

test("HTTP agent pays the ESP32 like a real client", async () => {
  const sim = createSimulation();
  const { listenSimulation, httpHandle } = await import("../src/http-server.ts");
  const listening = await listenSimulation(sim, 0);
  try {
    const report = await runAgent(httpHandle(listening.url));
    assert.equal(report.ok, true, report.steps.filter((step) => !step.ok).map((step) => step.name).join("; "));
    assert.equal(sim.world.gpio.blinkCount(2), 4);
  } finally {
    await listening.close();
    sim.restore();
  }
});
