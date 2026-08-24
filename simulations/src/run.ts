import { runAgent } from "./agent/pay-agent.ts";
import { probeLiveBase } from "./live-base.ts";
import { createSimulation } from "./simulation.ts";

async function main(): Promise<void> {
  console.log("0xBs simulations — demo ESP32 + Base x402 agent");
  console.log("Settlement is mocked. No mainnet USDC is spent.\n");

  console.log("== live Base probe (x402.0xbs.org) ==");
  const live = await probeLiveBase();
  console.log(JSON.stringify(live, null, 2));
  console.log("");

  const sim = createSimulation();
  try {
    console.log("== local agent + demo ESP32 ==");
    const report = await runAgent(sim.handle);
    for (const step of report.steps) {
      const mark = step.ok ? "pass" : "FAIL";
      console.log(`[${mark}] ${step.name}  (http ${step.status ?? "-"})`);
      console.log(`       ${step.detail}`);
    }
    console.log("");
    console.log(`gpio events: ${sim.world.gpio.events.length}`);
    console.log(`gpio blinks: ${sim.world.gpio.blinkCount(2)}`);
    console.log(JSON.stringify(sim.world.gpio.events, null, 2));

    if (!live.ok || !report.ok) {
      process.exitCode = 1;
      console.error("\nsimulation failed");
      return;
    }
    console.log("\nall simulations passed (Base only)");
    if (live.timeoutSeconds === 60) {
      console.log("note: live maxTimeoutSeconds is still 60 until the Worker is redeployed with 600");
    }
  } finally {
    sim.restore();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
