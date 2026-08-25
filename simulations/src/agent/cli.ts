import { runAgent } from "./pay-agent.ts";
import { httpHandle } from "../http-server.ts";

const origin = (process.argv[2] || process.env.SIM_ORIGIN || "http://127.0.0.1:8788").replace(/\/+$/, "");

const report = await runAgent(httpHandle(origin), (line: string) => console.log(line));
for (const step of report.steps) {
  console.log(`[${step.ok ? "pass" : "FAIL"}] ${step.name}  (http ${step.status ?? "-"})`);
}
if (!report.ok) {
  process.exitCode = 1;
  console.error("agent failed");
} else {
  console.log("agent paid the demo ESP32 over HTTP (Base x402, simulated settle)");
}
