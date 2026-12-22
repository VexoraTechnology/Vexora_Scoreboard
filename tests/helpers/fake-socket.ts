// Minimal stand-in for a Socket.IO client socket so hooks can be tested without a network.
type Handler = (...args: unknown[]) => void;

export class FakeSocket {
  connected = false;
  readonly emitted: Array<{ event: string; args: unknown[] }> = [];
  readonly io = { on: (): void => undefined };
  private readonly handlers = new Map<string, Set<Handler>>();

  on(event: string, handler: Handler): this {
    this.handlers.set(event, (this.handlers.get(event) ?? new Set()).add(handler));
    return this;
  }

  off(event: string, handler: Handler): this {
    this.handlers.get(event)?.delete(handler);
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    this.emitted.push({ event, args });
    return this;
  }

  // Simulates a server-to-client event.
  trigger(event: string, ...args: unknown[]): void {
    this.handlers.get(event)?.forEach((handler) => handler(...args));
  }

  listenerCount(event: string): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  // Answers the acknowledgement callback of the most recent emit of `event`.
  ack(event: string, response: unknown): void {
    const call = [...this.emitted].reverse().find((entry) => entry.event === event);
    const callback = call?.args.at(-1);
    if (typeof callback === 'function') callback(response);
  }
}
