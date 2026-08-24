/** Base mainnet USDC (6 decimals). */
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Merchant from the public Base demo settlement 0xfa081a6d… (0.01 USDC). */
export const DEFAULT_PAY_TO = "0x769e11Ed42F9b9CF19f0531d3E863B3f2C3fEE43";

/** $0.01 USDC in atomic units. */
export const DEFAULT_PRICE_ATOMIC = "10000";

/**
 * Wallet simulation + user approval often exceeds 60s. A 60s
 * validBefore window is a common cause of "simulation failed" /
 * expired Pay Base retries on x402scan and wallet clients.
 */
export const DEFAULT_MAX_TIMEOUT_SECONDS = 600;

/** PayAI: Base + Solana mainnet, no API key. CDP needs CDP_API_KEY_ID / CDP_API_KEY_SECRET. */
export const DEFAULT_FACILITATOR = "https://facilitator.payai.network";

/** Solana mainnet CAIP-2 (x402 v2). */
export const SOLANA_MAINNET_CAIP2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";

/** Legacy x402 v1 network id for Solana mainnet. */
export const SOLANA_MAINNET_V1 = "solana";

/** Circle USDC mint on Solana mainnet (6 decimals). */
export const USDC_SOLANA = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/**
 * PayAI Solana mainnet fee-payer from GET https://facilitator.payai.network/supported.
 * Clients must build the exact-scheme tx with this extra.feePayer or simulation fails.
 */
export const DEFAULT_FEE_PAYER_SOLANA =
  "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww";

/**
 * Empty on purpose. Do not invent a Solana receive address.
 * Set PAY_TO_SOLANA to Abhinav's Solana mainnet address (USDC ATA must exist
 * or the first payer creates it). Until then, /x402/demo accepts Base only.
 */
export const DEFAULT_PAY_TO_SOLANA = "";

export const DEFAULT_PUBLIC_ORIGIN = "https://x402.0xbs.org";
export const DEFAULT_DEVICE_CONTROLLER = "https://device-controller.0xbs.org";

export const PAID_PATH = "/x402/demo";
export const PRICE_USD = "0.01";

/**
 * Algorand Mainnet CAIP-2 from @x402/avm / GoPlausible docs
 * (GET https://facilitator.goplausible.xyz/supported).
 */
export const ALGORAND_MAINNET_CAIP2 =
  "algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=";

/** Legacy x402 v1 network id; facilitators map this to ALGORAND_MAINNET_CAIP2. */
export const ALGORAND_MAINNET_V1 = "algorand-mainnet";

/** USDC ASA on Algorand Mainnet (6 decimals). */
export const USDC_ALGO_MAINNET = "31566704";

/**
 * GoPlausible hosted facilitator. Same URL for Testnet and Mainnet;
 * network/asset in the 402 accepts select the chain.
 * Docs: https://facilitator.goplausible.xyz/docs
 */
export const DEFAULT_FACILITATOR_ALGO = "https://facilitator.goplausible.xyz";

/**
 * Facilitator fee-payer published on GET /supported for Algorand Mainnet.
 * Not a merchant address. Override with FEE_PAYER_ALGO if GoPlausible rotates it.
 */
export const DEFAULT_FEE_PAYER_ALGO =
  "ZMFK2OI7ZBD2U27ISERZC4S6LKM6WMFJPZQ4MYNJDZ2VNBNMBA67RA22AA";

/** $1.00 USDC in atomic units (6 decimals). */
export const DEFAULT_PRICE_ATOMIC_ALGO = "1000000";

export const PRICE_USD_ALGO = "1.00";
export const PAID_PATH_ALGO = "/x402/algo";
export const CHALLENGE_TAG = "x402-global-challenge";

/**
 * Empty on purpose. Do not invent a Mainnet receive address.
 * Set PAY_TO_ALGO to Abhinav's Algorand Mainnet address (USDC ASA 31566704 opt-in).
 */
export const DEFAULT_PAY_TO_ALGO = "";

export interface GatewayEnv {
  PAY_TO?: string;
  PRICE_USDC_ATOMIC?: string;
  FACILITATOR_URL?: string;
  PUBLIC_ORIGIN?: string;
  DEVICE_CONTROLLER_URL?: string;
  /** Optional. Only needed if FACILITATOR_URL is the Coinbase CDP facilitator. */
  CDP_API_KEY_ID?: string;
  CDP_API_KEY_SECRET?: string;
  /**
   * Algorand Mainnet receive address. Required for a real $1 USDC payout.
   * Leave unset until the operator supplies an address opted in to USDC ASA 31566704.
   */
  PAY_TO_ALGO?: string;
  PRICE_USDC_ATOMIC_ALGO?: string;
  FACILITATOR_URL_ALGO?: string;
  /** Optional override for the GoPlausible Algorand feePayer from GET /supported. */
  FEE_PAYER_ALGO?: string;
  /**
   * Solana mainnet receive address. Required before /x402/demo advertises
   * a Solana accept (Pay Solana). Leave unset until the operator supplies
   * a wallet that can receive USDC mint EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v.
   */
  PAY_TO_SOLANA?: string;
  /** Optional override for the PayAI Solana feePayer from GET /supported. */
  FEE_PAYER_SOLANA?: string;
  /** Optional override for maxTimeoutSeconds on demo accepts (Base + Solana). */
  MAX_TIMEOUT_SECONDS?: string;
}

export interface GatewayConfig {
  payTo: string;
  priceAtomic: string;
  facilitatorUrl: string;
  publicOrigin: string;
  deviceControllerUrl: string;
  cdpApiKeyId: string;
  cdpApiKeySecret: string;
  payToAlgo: string;
  priceAtomicAlgo: string;
  facilitatorUrlAlgo: string;
  feePayerAlgo: string;
  payToSolana: string;
  feePayerSolana: string;
  maxTimeoutSeconds: number;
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
    payToAlgo: (env.PAY_TO_ALGO || DEFAULT_PAY_TO_ALGO).trim(),
    priceAtomicAlgo: env.PRICE_USDC_ATOMIC_ALGO || DEFAULT_PRICE_ATOMIC_ALGO,
    facilitatorUrlAlgo: trimSlash(env.FACILITATOR_URL_ALGO || DEFAULT_FACILITATOR_ALGO),
    feePayerAlgo: (env.FEE_PAYER_ALGO || DEFAULT_FEE_PAYER_ALGO).trim(),
    payToSolana: (env.PAY_TO_SOLANA || DEFAULT_PAY_TO_SOLANA).trim(),
    feePayerSolana: (env.FEE_PAYER_SOLANA || DEFAULT_FEE_PAYER_SOLANA).trim(),
    maxTimeoutSeconds: parseTimeout(env.MAX_TIMEOUT_SECONDS),
  };
}

export function solanaEnabled(config: GatewayConfig): boolean {
  return Boolean(config.payToSolana);
}

function parseTimeout(raw?: string): number {
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 60 && n <= 3600) return Math.floor(n);
  return DEFAULT_MAX_TIMEOUT_SECONDS;
}

export function paidResourceUrl(origin: string): string {
  return `${trimSlash(origin)}${PAID_PATH}`;
}

export function paidAlgoResourceUrl(origin: string): string {
  return `${trimSlash(origin)}${PAID_PATH_ALGO}`;
}

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}
