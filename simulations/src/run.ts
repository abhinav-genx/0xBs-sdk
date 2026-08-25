import { runAgent } from "./agent/pay-agent.ts";
import { httpHandle, listenSimulation } from "./http-server.ts";
import { probeLiveBase } from "./live-base.ts";
import { createSimulation } from "./simulation.ts";

async function main(): Promise<void> {
  console.log("0xBs simulations — demo ESP32 + Base x402 agent over HTTP");
  console.log("Agent talks HTTP only. Board speaks GET_QUOTE / GET_RESULT.");
  console.log("Settlement is mocked. No mainnet USDC is spent.\n");

  console.log("== live Base probe (x402.0xbs.org) ==");
  const live = await probeLiveBase();
  console.log(JSON.stringify(live, null, 2));
  console.log("");

  const sim = createSimulation({
    log: (line) => console.log(line),
  });
  const listening = await listenSimulation(sim, 0);
  try {
    console.log(`\n== ESP32 simulator ${listening.url} ==`);
    console.log("== HTTP agent pays wrap() like a real device ==");
    const report = await runAgent(httpHandle(listening.url), (line) => console.log(line));
    for (const step of report.steps) {
      const mark = step.ok ? "pass" : "FAIL";
      console.log(`[${mark}] ${step.name}  (http ${step.status ?? "-"})`);
      console.log(`       ${step.detail}`);
    }
    console.log("");
    console.log(`gpio blinks: ${sim.world.gpio.blinkCount(2)}`);
    console.log(JSON.stringify(sim.world.gpio.events, null, 2));

    if (!live.ok || !report.ok) {
      process.exitCode = 1;
      console.error("\nsimulation failed");
      return;
    }
    console.log("\nall simulations passed (Base only, HTTP agent → ESP32)");
    if (live.timeoutSeconds === 60) {
      console.log("note: live maxTimeoutSeconds is still 60 until the Worker is redeployed with 600");
    }
  } finally {
    await listening.close();
    sim.restore();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
