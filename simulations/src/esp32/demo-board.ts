import { GpioLog } from "../gpio.ts";
import {
  SIM_API_KEY,
  SIM_CONNECTOR_ID,
  SIM_LED_GPIO,
  SIM_SERVICE_BLINK_DYNAMIC,
  SIM_SERVICE_BLINK_STATIC,
} from "../ids.ts";
import type { MqttBus } from "../mqtt-bus.ts";
import { usd } from "../price.ts";

interface Slot {
  handler: (args: Record<string, unknown>) => Record<string, unknown>;
  price: (args: Record<string, unknown>) => string;
}

/**
 * Demo ESP32 matching examples/WrapService: GPIO 2 blink,
 * one static $0.01 service and one dynamic times*$0.01 service.
 * Speaks the firmware MQTT JSON (`GET_QUOTE` / `GET_RESULT`).
 */
export function startDemoEsp32(bus: MqttBus, gpio: GpioLog): void {
  const slots = new Map<string, Slot>();

  slots.set(SIM_SERVICE_BLINK_STATIC, {
    price: () => usd(0.01),
    handler: () => {
      blinkOnce(gpio);
      return { action: "blink", blinks: 1, pin: SIM_LED_GPIO };
    },
  });

  slots.set(SIM_SERVICE_BLINK_DYNAMIC, {
    price: (args) => usd(blinkCountFromArgs(args) * 0.01),
    handler: (args) => {
      const times = blinkCountFromArgs(args);
      for (let i = 0; i < times; i++) blinkOnce(gpio);
      return { action: "blink", blinks: times, pin: SIM_LED_GPIO };
    },
  });

  bus.subscribe(bus.cmdTopic(SIM_CONNECTOR_ID), (payload) => {
    const cmd = JSON.parse(payload) as {
      type?: string;
      reqId?: string;
      serviceId?: string;
      params?: Record<string, unknown>;
    };
    const type = cmd.type ?? "";
    const reqId = cmd.reqId ?? "";
    const serviceId = cmd.serviceId ?? "";
    const args = cmd.params ?? {};
    const slot = slots.get(serviceId);
    if (!slot) {
      bus.publish(
        bus.replyTopic(SIM_CONNECTOR_ID),
        JSON.stringify({
          type,
          reqId,
          service_id: serviceId,
          api_key: SIM_API_KEY,
          price: usd(0.01),
          result: { error: "unknown service" },
        }),
      );
      return;
    }

    const price = slot.price(args);
    const reply: Record<string, unknown> = {
      type,
      reqId,
      service_id: serviceId,
      api_key: SIM_API_KEY,
      price,
    };
    if (type === "GET_RESULT") {
      reply.result = slot.handler(args);
    }
    bus.publish(bus.replyTopic(SIM_CONNECTOR_ID), JSON.stringify(reply));
  });
}

function blinkCountFromArgs(args: Record<string, unknown>): number {
  const raw = args.times;
  const n = typeof raw === "number" ? raw : Number(raw ?? 1);
  if (!Number.isFinite(n)) return 1;
  return Math.min(10, Math.max(1, Math.floor(n)));
}

function blinkOnce(gpio: GpioLog): void {
  gpio.write(SIM_LED_GPIO, 1, "LED high", 200);
  gpio.write(SIM_LED_GPIO, 0, "LED low", 80);
}
