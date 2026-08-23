import { handleRequest } from "./app.ts";
import type { GatewayEnv } from "./config.ts";

export default {
  async fetch(request: Request, env: GatewayEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};
