import { createServer } from "node:http";
import { handleRequest } from "./app.ts";
import type { GatewayEnv } from "./config.ts";

const port = Number(process.env.PORT || 8787);
const env: GatewayEnv = {
  PAY_TO: process.env.PAY_TO,
  PRICE_USDC_ATOMIC: process.env.PRICE_USDC_ATOMIC,
  FACILITATOR_URL: process.env.FACILITATOR_URL,
  PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${port}`,
  DEVICE_CONTROLLER_URL: process.env.DEVICE_CONTROLLER_URL,
  PAY_TO_ALGO: process.env.PAY_TO_ALGO,
  PRICE_USDC_ATOMIC_ALGO: process.env.PRICE_USDC_ATOMIC_ALGO,
  FACILITATOR_URL_ALGO: process.env.FACILITATOR_URL_ALGO,
  FEE_PAYER_ALGO: process.env.FEE_PAYER_ALGO,
  PAY_TO_SOLANA: process.env.PAY_TO_SOLANA,
  FEE_PAYER_SOLANA: process.env.FEE_PAYER_SOLANA,
  MAX_TIMEOUT_SECONDS: process.env.MAX_TIMEOUT_SECONDS,
};

const server = createServer(async (req, res) => {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = new URL(req.url || "/", `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const request = new Request(url, {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  const response = await handleRequest(request, env);
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const body = Buffer.from(await response.arrayBuffer());
  res.end(body);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`oxbs-x402-gateway listening on http://127.0.0.1:${port}`);
});
