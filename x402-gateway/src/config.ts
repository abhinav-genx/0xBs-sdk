/** Base mainnet USDC (6 decimals). */
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Merchant from the public Base demo settlement 0xfa081a6d… (0.01 USDC). */
export const DEFAULT_PAY_TO = "0x769e11Ed42F9b9CF19f0531d3E863B3f2C3fEE43";

/** $0.01 USDC in atomic units. */
export const DEFAULT_PRICE_ATOMIC = "10000";

/** PayAI: Base mainnet, no API key. CDP needs CDP_API_KEY_ID / CDP_API_KEY_SECRET. */
export const DEFAULT_FACILITATOR = "https://facilitator.payai.network";

export const DEFAULT_PUBLIC_ORIGIN = "https://x402.0xbs.org";
export const DEFAULT_DEVICE_CONTROLLER = "https://device-controller.0xbs.org";

export const PAID_PATH = "/x402/demo";
export const PRICE_USD = "0.01";

export interface GatewayEnv {
  PAY_TO?: string;
  PRICE_USDC_ATOMIC?: string;
  FACILITATOR_URL?: string;
  PUBLIC_ORIGIN?: string;
  DEVICE_CONTROLLER_URL?: string;
  /** Optional. Only needed if FACILITATOR_URL is the Coinbase CDP facilitator. */
  CDP_API_KEY_ID?: string;
  CDP_API_KEY_SECRET?: string;
}

export interface GatewayConfig {
  payTo: string;
  priceAtomic: string;
  facilitatorUrl: string;
  publicOrigin: string;
  deviceControllerUrl: string;
  cdpApiKeyId: string;
  cdpApiKeySecret: string;
}

export function loadConfig(env: GatewayEnv, requestOrigin?: string): GatewayConfig {
  const publicOrigin = trimSlash(
    env.PUBLIC_ORIGIN || requestOrigin || DEFAULT_PUBLIC_ORIGIN,
  );
  return {
    payTo: env.PAY_TO || DEFAULT_PAY_TO,
    priceAtomic: env.PRICE_USDC_ATOMIC || DEFAULT_PRICE_ATOMIC,
    facilitatorUrl: trimSlash(env.FACILITATOR_URL || DEFAULT_FACILITATOR),
    publicOrigin,
    deviceControllerUrl: trimSlash(
      env.DEVICE_CONTROLLER_URL || DEFAULT_DEVICE_CONTROLLER,
    ),
    cdpApiKeyId: env.CDP_API_KEY_ID || "",
    cdpApiKeySecret: env.CDP_API_KEY_SECRET || "",
  };
}

export function paidResourceUrl(origin: string): string {
  return `${trimSlash(origin)}${PAID_PATH}`;
}

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}
