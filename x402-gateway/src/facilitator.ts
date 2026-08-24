import type { GatewayConfig } from "./config.ts";

export interface FacilitatorResult {
  ok: boolean;
  status: number;
  body: Record<string, unknown>;
  detail: string;
}

export async function verifyAndSettle(
  config: GatewayConfig,
  paymentPayload: unknown,
  paymentRequirements: Record<string, unknown>,
  x402Version: 1 | 2,
  facilitatorUrl = config.facilitatorUrl,
): Promise<FacilitatorResult> {
  const verify = await facilitatorPost(config, facilitatorUrl, "/verify", {
    x402Version,
    paymentPayload,
    paymentRequirements,
  });
  if (!verify.ok || verify.body.isValid === false || verify.body.valid === false) {
    return {
      ...verify,
      ok: false,
      detail: stringifyDetail(verify.body, "payment verification failed"),
    };
  }

  const settle = await facilitatorPost(config, facilitatorUrl, "/settle", {
    x402Version,
    paymentPayload,
    paymentRequirements,
  });
  if (!settle.ok || settle.body.success === false) {
    return {
      ...settle,
      ok: false,
      detail: stringifyDetail(settle.body, "payment settlement failed"),
    };
  }
  return {
    ...settle,
    ok: true,
    detail: "settled",
  };
}

async function facilitatorPost(
  config: GatewayConfig,
  facilitatorUrl: string,
  path: string,
  body: Record<string, unknown>,
): Promise<FacilitatorResult> {
  const url = `${facilitatorUrl}${path}`;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  if (
    facilitatorUrl === config.facilitatorUrl &&
    config.cdpApiKeyId &&
    config.cdpApiKeySecret
  ) {
    headers.Authorization = `Bearer ${config.cdpApiKeyId}:${config.cdpApiKeySecret}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      body: { error: "facilitator unreachable" },
      detail: err instanceof Error ? err.message : "facilitator unreachable",
    };
  }

  const text = await readBoundedText(response);
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { raw: text.slice(0, 500) };
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    body: parsed,
    detail: stringifyDetail(parsed, `facilitator ${path} returned ${response.status}`),
  };
}

async function readBoundedText(response: Response, maxBytes = 64_000): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const room = merged.byteLength - offset;
    if (room <= 0) break;
    merged.set(chunk.subarray(0, room), offset);
    offset += Math.min(chunk.byteLength, room);
  }
  return new TextDecoder().decode(merged);
}

function stringifyDetail(body: Record<string, unknown>, fallback: string): string {
  const candidates = [body.errorReason, body.error, body.detail, body.invalidReason, body.message];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return fallback;
}
