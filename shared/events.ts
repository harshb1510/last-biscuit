/**
 * The contract between phones and server.
 *
 * Both sides import this file, so renaming an event or changing a payload
 * is a compile error everywhere it matters.
 */

export const GAME_NAME = "Chaibreaker";

export interface ServerStats {
  /** Sockets currently connected to this server. */
  online: number;
}

/** Phone -> server. Phones only ever send requests and inputs, never results. */
export interface ClientToServerEvents {
  /** Round-trip probe. The server acknowledges immediately. */
  "net:ping": (ack: () => void) => void;
}

/** Server -> phone. */
export interface ServerToClientEvents {
  "server:stats": (stats: ServerStats) => void;
}
