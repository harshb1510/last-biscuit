/**
 * The contract between phones and server.
 *
 * Both sides import this file, so renaming an event or changing a payload
 * is a compile error everywhere it matters.
 */

export const GAME_NAME = "Chaibreaker";
export const CODE_LENGTH = 4;
export const NAME_MAX_LENGTH = 16;
export const AVATARS = ["🐯", "🦊", "🐼", "🐸", "🦉", "🐙", "🦄", "🐝", "🐢", "🦜", "🐨", "🦖"];

/** What a player chooses about themselves. */
export interface Profile {
  name: string;
  avatar: string;
}

/** What everyone in the room may know about a player. */
export interface PublicPlayer extends Profile {
  id: string;
  connected: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  players: PublicPlayer[];
}

/**
 * A player's private proof of identity, stored on their phone.
 * `playerId` is public, so on its own it proves nothing. `token` is the secret:
 * it is sent only to its owner and never appears in RoomState.
 */
export interface Session {
  roomCode: string;
  playerId: string;
  token: string;
}

/** Every request gets one of these back. `error` is ready to show to the player. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };
type Ack<T> = (result: Result<T>) => void;

export type EndReason = "kicked" | "replaced";

/** Phone -> server. Phones only ever send requests and inputs, never results. */
export interface ClientToServerEvents {
  "room:create": (profile: Profile, ack: Ack<Session>) => void;
  "room:join": (request: { code: string; profile: Profile }, ack: Ack<Session>) => void;
  /** Take back an existing seat after a refresh or a dropped connection. */
  "room:resume": (session: Session, ack: Ack<Session>) => void;
  "room:leave": (ack: Ack<null>) => void;
  "host:kick": (playerId: string, ack: Ack<null>) => void;
}

/** Server -> phone. */
export interface ServerToClientEvents {
  /** The full room, sent on every change. Phones just draw the latest one. */
  "room:state": (room: RoomState) => void;
  /** This phone no longer holds its seat. */
  "room:ended": (reason: EndReason) => void;
}
