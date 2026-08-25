import { DEFAULT_PAY_TO, USDC_BASE } from "../../x402-gateway/src/config.ts";
import { decodePaymentPayload } from "../../x402-gateway/src/payment.ts";

const LIVE_DEMO = "https://x402.0xbs.org/x402/demo";
const BASE_RPC = "https://mainnet.base.org";

export interface LiveBaseReport {
  ok: boolean;
  http402: boolean;
  baseOnly: boolean;
  amount: string | null;
  timeoutSeconds: number | null;
  payTo: string | null;
  usdcBalanceAtomic: string | null;
  transferSim: { ok: boolean; result: string };
  detail: string;
}

/** Probe live origin. Does not send a payment header and does not spend USDC. */
export async function probeLiveBase(): Promise<LiveBaseReport> {
  const response = await fetch(LIVE_DEMO, { headers: { accept: "application/json" } });
  const body = (await response.json()) as {
    accepts?: Array<{
      network?: string;
      maxAmountRequired?: string;
      payTo?: string;
      maxTimeoutSeconds?: number;
    }>;
  };
  const header = response.headers.get("PAYMENT-REQUIRED") || response.headers.get("payment-required");
  const decoded = header
    ? (decodePaymentPayload(header) as { accepts?: Array<{ network?: string; amount?: string }> })
    : null;
  const accept = body.accepts?.[0];
  const baseOnly =
    response.status === 402 &&
    (body.accepts?.length ?? 0) === 1 &&
    accept?.network === "base" &&
    decoded?.accepts?.length === 1 &&
    decoded.accepts[0]?.network === "eip155:8453";

  const balance = await ethCall(USDC_BASE, encodeBalanceOf(DEFAULT_PAY_TO));
  const transferSim = await ethCall(
    USDC_BASE,
    encodeTransfer(DEFAULT_PAY_TO, 10_000n),
    DEFAULT_PAY_TO,
  );

  return {
    ok: baseOnly,
    http402: response.status === 402,
    baseOnly,
    amount: accept?.maxAmountRequired ?? null,
    timeoutSeconds: accept?.maxTimeoutSeconds ?? null,
    payTo: accept?.payTo ?? null,
    usdcBalanceAtomic: decodeUint(balance.result),
    transferSim: {
      ok: transferSim.ok,
      result: transferSim.result,
    },
    detail: transferSim.ok
      ? "live 402 is Base-only; eth_call transfer(0.01 USDC) from payTo did not revert"
      : `live 402 baseOnly=${baseOnly}; eth_call transfer reverted or failed: ${transferSim.result}`,
  };
}

async function ethCall(
  to: string,
  data: string,
  from?: string,
): Promise<{ ok: boolean; result: string }> {
  const res = await fetch(BASE_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data, ...(from ? { from } : {}) }, "latest"],
    }),
  });
  const body = (await res.json()) as { result?: string; error?: { message?: string } };
  if (typeof body.result === "string" && body.result.startsWith("0x")) {
    return { ok: true, result: body.result };
  }
  return { ok: false, result: body.error?.message ?? JSON.stringify(body) };
}

function encodeBalanceOf(address: string): string {
  return `0x70a08231${pad32(address)}`;
}

function encodeTransfer(to: string, amount: bigint): string {
  return `0xa9059cbb${pad32(to)}${amount.toString(16).padStart(64, "0")}`;
}

function pad32(address: string): string {
  return address.replace(/^0x/, "").toLowerCase().padStart(64, "0");
}

function decodeUint(hex: string | null): string | null {
  if (!hex || hex === "0x") return "0";
  if (!hex.startsWith("0x")) return null;
  try {
    return BigInt(hex).toString();
  } catch {
    return null;
  }
}
