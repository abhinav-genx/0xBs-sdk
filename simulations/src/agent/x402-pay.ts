import { paymentHeader } from "../simulation.ts";
import { SIM_AGENT_ADDRESS } from "../ids.ts";

export interface PaymentAccept {
  scheme?: string;
  network?: string;
  maxAmountRequired?: string;
  amount?: string;
  payTo?: string;
  asset?: string;
}

/** x402 exact/Base payload shaped like a real agent, settled by the local mock. */
export function buildBasePayment(accept: PaymentAccept, version: 1 | 2): Record<string, unknown> {
  const network = version === 2 ? "eip155:8453" : "base";
  const value = accept.maxAmountRequired ?? accept.amount ?? "10000";
  const validBefore = String(Math.floor(Date.now() / 1000) + 600);
  return {
    x402Version: version,
    scheme: "exact",
    network,
    test: "ok",
    payload: {
      simulated: true,
      authorization: {
        from: SIM_AGENT_ADDRESS,
        to: accept.payTo,
        value,
        validAfter: "0",
        validBefore,
        nonce: `0x${"11".repeat(32)}`,
      },
      signature: `0x${"22".repeat(65)}`,
    },
  };
}

export function basePaymentHeader(accept: PaymentAccept, version: 1 | 2): string {
  return paymentHeader(buildBasePayment(accept, version));
}
