import { DEFAULT_PAY_TO, DEFAULT_PRICE_ATOMIC, type GatewayEnv } from "../../x402-gateway/src/config.ts";
import { handleSimulationRequest, type SimWorld } from "./control-plane.ts";
import { startDemoEsp32 } from "./esp32/demo-board.ts";
import { GpioLog } from "./gpio.ts";
import { MqttBus } from "./mqtt-bus.ts";

export interface Simulation {
  world: SimWorld;
  handle: (request: Request) => Promise<Response>;
  restore: () => void;
}

export function simGatewayEnv(): GatewayEnv {
  return {
    PAY_TO: DEFAULT_PAY_TO,
    PRICE_USDC_ATOMIC: DEFAULT_PRICE_ATOMIC,
    FACILITATOR_URL: "https://facilitator.example.test",
    PUBLIC_ORIGIN: "https://x402.0xbs.org",
    DEVICE_CONTROLLER_URL: "https://device-controller.example.test",
  };
}

export function createSimulation(opts?: {
  publicOrigin?: string;
  log?: (line: string) => void;
}): Simulation {
  const log = opts?.log ?? (() => {});
  const bus = new MqttBus();
  const gpio = new GpioLog();
  startDemoEsp32(bus, gpio, log);
  const env = simGatewayEnv();
  if (opts?.publicOrigin) env.PUBLIC_ORIGIN = opts.publicOrigin;
  const world: SimWorld = { bus, gpio, env };
  const restore = installMockFacilitator();
  return {
    world,
    handle: (request) => handleSimulationRequest(request, world),
    restore,
  };
}

export function paymentHeader(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64");
}

/** Mock PayAI verify/settle. Does not spend mainnet USDC. */
export function installMockFacilitator(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("device-controller.example.test")) {
      return jsonOk({ devices: [], count: 0, truncated: false });
    }
    if (url.includes("/verify") || url.includes("/settle")) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const payload = body.paymentPayload as {
        test?: string;
        scheme?: string;
        network?: string;
        payload?: { simulated?: boolean };
      } | undefined;
      const network = String(payload?.network ?? "").toLowerCase();
      const simulatedBase =
        payload?.test === "ok" &&
        (network === "" || network === "base" || network === "eip155:8453");
      if (simulatedBase) {
        if (url.includes("/verify")) return jsonOk({ isValid: true });
        return jsonOk({
          success: true,
          transaction: "0xsim-base-usdc",
          network: "eip155:8453",
        });
      }
      return jsonOk({ isValid: false, invalidReason: "bad payload" });
    }
    return original(input, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function jsonOk(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
