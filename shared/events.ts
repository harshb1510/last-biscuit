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
  /** Games won since joining this room. */
  wins: number;
}

export const FLAVOURS = ["ginger", "cocoa", "berry", "mint"] as const;
export type Flavour = (typeof FLAVOURS)[number];

/** What a biscuit does when played, apart from the plain numbers. */
export type Action = "skip" | "reverse" | "plus2" | "duel" | "wild";
export type Face = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | Action;

export interface Biscuit {
  id: number;
  /** Null only for a wild, whose flavour is chosen when it's played. */
  flavour: Flavour | null;
  face: Face;
}

export const MIN_TABLE = 2;
export const MAX_TABLE = 6;
/** Fewer than this can't fill two tables. */
export const MIN_TOURNAMENT = 2 * MIN_TABLE;
export const TURN_MS = 20_000;

/** A game in progress, as shown to people who aren't at that table. */
export interface TableSummary {
  id: string;
  playerIds: string[];
}

export interface TournamentTable {
  id: string;
  /** Everyone who started at this table, including anyone who has left since. */
  playerIds: string[];
  winnerId: string | null;
}

export interface TournamentState {
  /** Oldest first. A round with a single table is the final. */
  rounds: TournamentTable[][];
  championId: string | null;
}

export type GameMode = "game" | "tournament";

export interface RoomState {
  code: string;
  hostId: string;
  players: PublicPlayer[];
  /** Tables being played right now. */
  tables: TableSummary[];
  /** The current tournament, or the last one until something new starts. */
  tournament: TournamentState | null;
}

/** Also true in the break between two tournament rounds, when no table is running. */
export function isPlaying({ tables, tournament }: Pick<RoomState, "tables" | "tournament">) {
  return tables.length > 0 || (tournament !== null && tournament.championId === null);
}

export type RoundReason = "fastest" | "early" | "timeout";

export type DuelPhase =
  | { name: "intro" }
  /** Waiting for green. Says nothing about when "go" will come, so it can't be read ahead. */
  | { name: "ready" }
  | { name: "go" }
  | {
      name: "over";
      winnerId: string | null;
      reason: RoundReason;
      /** Reaction times in ms, in the same order as `playerIds`. */
      times: [number | null, number | null];
    };

export interface DuelState {
  id: string;
  playerIds: [string, string];
  phase: DuelPhase;
}

/**
 * Whether a player with one biscuit left has called it.
 * due: must call now. overdue: anyone may catch them. none: nothing to call.
 */
export type CallStatus = "none" | "due" | "overdue" | "called";

export interface TablePlayer extends Profile {
  id: string;
  /** How many biscuits they hold. Which ones is never sent to anyone else. */
  count: number;
  call: CallStatus;
}

/** The latest thing that happened, for the line of commentary. */
export type TableEvent =
  | { type: "start" }
  | { type: "play"; playerId: string; biscuit: Biscuit; targetId: string | null }
  | { type: "draw"; playerId: string }
  | { type: "call"; playerId: string }
  | { type: "catch"; playerId: string; targetId: string }
  | { type: "duel"; loserIds: string[] }
  | { type: "leave"; name: string };

/** One player's view of the table. Each player is sent a different one. */
export interface TableState {
  id: string;
  /** In seat order. */
  players: TablePlayer[];
  hand: Biscuit[];
  /** Which of my biscuits I may play right now. Empty when it isn't my turn. */
  playableIds: number[];
  /** The biscuit I just drew and may still play, if any. */
  drawnId: number | null;
  top: Biscuit;
  /** The flavour to match. Differs from `top` only after a wild. */
  flavour: Flavour;
  direction: 1 | -1;
  turnId: string;
  /** Goes up every turn, so phones can tell two turns apart. */
  turnNumber: number;
  /** Sent as a duration, because phone clocks can't be trusted to agree. */
  turnMsLeft: number;
  duel: DuelState | null;
  event: TableEvent;
  winnerId: string | null;
}

export interface Move {
  biscuitId: number;
  /** Required for a wild. */
  flavour: Flavour | null;
  /** Required for a duel. */
  targetId: string | null;
}

export interface Tap {
  duelId: string;
  /**
   * Whether the screen was green when tapped. Safe to believe, because the
   * only thing a phone can achieve with it is to lose the duel.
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
  /** Follow a room on a big screen, without joining it. */
  "screen:watch": (code: string, ack: Ack<null>) => void;
  "host:kick": (playerId: string, ack: Ack<null>) => void;
  /** Adds a computer player. Removed the same way as anyone else. */
  "host:addBot": (ack: Ack<null>) => void;
  "host:start": (mode: GameMode, ack: Ack<null>) => void;
  /** Stops whatever is being played and brings everyone back to the lobby. */
  "host:reset": (ack: Ack<null>) => void;
  "table:play": (move: Move, ack: Ack<null>) => void;
  "table:draw": (ack: Ack<null>) => void;
  /** Keep the biscuit just drawn instead of playing it. */
  "table:keep": (ack: Ack<null>) => void;
  /** "Last biscuit!" */
  "table:call": (ack: Ack<null>) => void;
  "table:catch": (playerId: string, ack: Ack<null>) => void;
  "duel:tap": (tap: Tap) => void;
}

/** Server -> phone. */
export interface ServerToClientEvents {
  /** The full room, sent on every change. Phones just draw the latest one. */
  "room:state": (room: RoomState) => void;
  /** This phone no longer holds its seat. */
  "room:ended": (reason: EndReason) => void;
  /** This player's view of their table, or null if they aren't at one. */
  "table:state": (table: TableState | null) => void;
  /** Big screens only: a view of one table with nobody's hand in it. */
  "screen:table": (table: TableState) => void;
  /** The server measures the round trip itself. The phone only answers. */
  "net:ping": (ack: () => void) => void;
}
