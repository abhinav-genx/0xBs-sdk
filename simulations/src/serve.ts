import { createSimulation } from "./simulation.ts";
import { listenSimulation } from "./http-server.ts";

const port = Number(process.env.PORT || 8788);
const host = process.env.HOST || "127.0.0.1";

const sim = createSimulation({
  publicOrigin: `http://${host}:${port}`,
  log: (line) => console.log(line),
});

const listening = await listenSimulation(sim, port, host);
console.log(`[app] Wi-Fi ${host}`);
console.log(`[app] demo ESP32 + control plane ${listening.url}`);
console.log("[app] agent never sees MQTT; pay POST /quote/device/{id}/service/{id}");
console.log("[app] settlement is mocked — no mainnet USDC is spent");

const shutdown = async () => {
  await listening.close();
  sim.restore();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
