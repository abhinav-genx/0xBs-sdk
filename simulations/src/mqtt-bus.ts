/** In-process stand-in for the OxBS MQTT cmd/reply topics (`d/{connectorId}/…`). */
export class MqttBus {
  private readonly subs = new Map<string, Array<(payload: string) => void>>();

  subscribe(topic: string, handler: (payload: string) => void): () => void {
    const list = this.subs.get(topic) ?? [];
    list.push(handler);
    this.subs.set(topic, list);
    return () => {
      const next = (this.subs.get(topic) ?? []).filter((item) => item !== handler);
      this.subs.set(topic, next);
    };
  }

  publish(topic: string, payload: string): void {
    for (const handler of this.subs.get(topic) ?? []) handler(payload);
  }

  cmdTopic(connectorId: string): string {
    return `d/${connectorId}/cmd`;
  }

  replyTopic(connectorId: string): string {
    return `d/${connectorId}/reply`;
  }
}
