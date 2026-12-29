/**
 * The contract between phones and server.
 *
 * Both sides import this file, so renaming an event or changing a payload
 * is a compile error everywhere it matters.
 */

export const GAME_NAME = "Last Biscuit";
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

/** A duel in progress, as shown to people who aren't playing in it. */
export interface MatchSummary {
  id: string;
  playerIds: [string, string];
  points: [number, number];
}

export interface RoomState {
  code: string;
  hostId: string;
  players: PublicPlayer[];
  matches: MatchSummary[];
}

export interface DuelPlayer extends Profile {
  id: string;
}

export type RoundReason = "fastest" | "early" | "timeout";
export type FinishReason = "points" | "coinflip" | "forfeit";

export type DuelPhase =
  | { name: "intro" }
  /** Waiting for green. Says nothing about when "go" will come, so it can't be read ahead. */
  | { name: "ready" }
  | { name: "go" }
  | {
      name: "roundOver";
      winnerId: string | null;
      reason: RoundReason;
      /** Reaction times in ms, in the same order as `players`. */
      times: [number | null, number | null];
    }
  | { name: "finished"; winnerId: string; reason: FinishReason };

/** Everything a player's phone needs to draw their duel. */
export interface DuelState {
  id: string;
  players: [DuelPlayer, DuelPlayer];
  points: [number, number];
  round: number;
  phase: DuelPhase;
}

export interface Tap {
  duelId: string;
  round: number;
  /**
   * Whether the screen was green when tapped. Safe to believe, because the
   * only thing a phone can achieve with it is to lose the round.
   */
  sawGo: boolean;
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
  "host:start": (ack: Ack<null>) => void;
  "duel:tap": (tap: Tap) => void;
}

/** Server -> phone. */
export interface ServerToClientEvents {
  /** The full room, sent on every change. Phones just draw the latest one. */
  "room:state": (room: RoomState) => void;
  /** This phone no longer holds its seat. */
  "room:ended": (reason: EndReason) => void;
  /** This player's duel, or null if they aren't in one. */
  "duel:state": (duel: DuelState | null) => void;
  /** The server measures the round trip itself. The phone only answers. */
  "net:ping": (ack: () => void) => void;
}
