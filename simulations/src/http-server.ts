import { createServer, type Server } from "node:http";
import type { Simulation } from "./simulation.ts";

export interface ListeningSim {
  url: string;
  port: number;
  server: Server;
  close: () => Promise<void>;
}

export function listenSimulation(
  sim: Simulation,
  port = 0,
  host = "127.0.0.1",
): Promise<ListeningSim> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      void (async () => {
        try {
          const hostname = req.headers.host || `${host}:${port}`;
          const url = new URL(req.url || "/", `http://${hostname}`);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === "string") headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(", "));
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const method = req.method || "GET";
          const request = new Request(url, {
            method,
            headers,
            body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
          });
          const response = await sim.handle(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : "server error" }));
        }
      })();
    });
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      const bound = typeof address === "object" && address ? address.port : port;
      resolve({
        url: `http://${host}:${bound}`,
        port: bound,
        server,
        close: () =>
          new Promise((done, fail) => {
            server.close((err) => (err ? fail(err) : done()));
          }),
      });
    });
  });
}

/** HTTP fetch handle so the agent never calls the ESP32/MQTT layer directly. */
export function httpHandle(origin: string): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const incoming = new URL(request.url);
    const dest = `${origin.replace(/\/+$/, "")}${incoming.pathname}${incoming.search}`;
    const body =
      request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
    return fetch(dest, {
      method: request.method,
      headers: request.headers,
      body,
    });
  };
}
