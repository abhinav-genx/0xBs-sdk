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

export type BoardLog = (line: string) => void;

/**
 * Demo ESP32 matching examples/WrapService: GPIO 2 blink,
 * one static $0.01 service and one dynamic times*$0.01 service.
 * Speaks the firmware MQTT JSON (`GET_QUOTE` / `GET_RESULT`).
 */
export function startDemoEsp32(bus: MqttBus, gpio: GpioLog, log: BoardLog = () => {}): void {
  const slots = new Map<string, Slot>();

  slots.set(SIM_SERVICE_BLINK_STATIC, {
    price: () => usd(0.01),
    handler: () => {
      blinkOnce(gpio, log);
      return { action: "blink", blinks: 1, pin: SIM_LED_GPIO };
    },
  });
  log(`[oxbs] info: wrapped service ${SIM_SERVICE_BLINK_STATIC}`);
  log(`[oxbs] info: static price $0.01 on ${SIM_SERVICE_BLINK_STATIC}`);

  slots.set(SIM_SERVICE_BLINK_DYNAMIC, {
    price: (args) => usd(blinkCountFromArgs(args) * 0.01),
    handler: (args) => {
      const times = blinkCountFromArgs(args);
      for (let i = 0; i < times; i++) blinkOnce(gpio, log);
      return { action: "blink", blinks: times, pin: SIM_LED_GPIO };
    },
  });
  log(`[oxbs] info: wrapped service ${SIM_SERVICE_BLINK_DYNAMIC}`);
  log(`[oxbs] info: dynamic price on ${SIM_SERVICE_BLINK_DYNAMIC}`);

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
    log(`[mqtt] ${bus.cmdTopic(SIM_CONNECTOR_ID)} ${type} ${serviceId}`);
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
    if (type === "GET_QUOTE") {
      log(`[oxbs] info: quote ${serviceId} ${price}`);
    }
    if (type === "GET_RESULT") {
      log(`[oxbs] info: run ${serviceId}`);
      reply.result = slot.handler(args);
    }
    bus.publish(bus.replyTopic(SIM_CONNECTOR_ID), JSON.stringify(reply));
    log(`[mqtt] ${bus.replyTopic(SIM_CONNECTOR_ID)} ${type} ${price}`);
  });

  log(`[oxbs] info: broker in-process  cmd d/${SIM_CONNECTOR_ID}/cmd`);
  log("[oxbs] info: connected");
}

function blinkCountFromArgs(args: Record<string, unknown>): number {
  const raw = args.times;
  const n = typeof raw === "number" ? raw : Number(raw ?? 1);
  if (!Number.isFinite(n)) return 1;
  return Math.min(10, Math.max(1, Math.floor(n)));
}

function blinkOnce(gpio: GpioLog, log: BoardLog): void {
  gpio.write(SIM_LED_GPIO, 1, "LED high", 200);
  log(`[gpio] pin ${SIM_LED_GPIO} HIGH (200ms)`);
  gpio.write(SIM_LED_GPIO, 0, "LED low", 80);
  log(`[gpio] pin ${SIM_LED_GPIO} LOW (80ms)`);
}
