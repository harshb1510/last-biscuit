import type { GameSocket } from "./server.ts";

const PING_EVERY_MS = 2_000;
const SAMPLES_KEPT = 5;

/** Measures each phone's round trip from the server's side, on the server's clock. */
export class LatencyTracker {
  readonly #samples = new Map<string, number[]>();

  track(socket: GameSocket) {
    const samples: number[] = [];
    this.#samples.set(socket.id, samples);

    const ping = () => {
      const sentAt = performance.now();
      socket.timeout(PING_EVERY_MS).emit("net:ping", (error) => {
        if (error) return;
        samples.push(performance.now() - sentAt);
        if (samples.length > SAMPLES_KEPT) samples.shift();
      });
    };

    ping();
    const timer = setInterval(ping, PING_EVERY_MS);
    socket.on("disconnect", () => {
      clearInterval(timer);
      this.#samples.delete(socket.id);
    });
  }

  /** The median, so one slow moment on the Wi-Fi doesn't distort the estimate. */
  roundTrip(socketId: string): number {
    const sorted = [...(this.#samples.get(socketId) ?? [])].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  }
}
