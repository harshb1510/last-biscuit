import { randomInt, randomUUID } from "node:crypto";
import {
  type DuelPhase,
  type DuelState,
  type Move,
  type Profile,
  type TableState,
  type Tap,
  TURN_MS,
} from "../../../shared/events.ts";
import { go, judge, NEW_REACTION, tap } from "../engine/reaction.ts";
import * as rules from "../engine/table.ts";

/** An offline player still gets a moment, long enough for a page refresh. */
export const OFFLINE_TURN_MS = 5_000;
/** How long you have to call your last biscuit before others may catch you. */
export const CALL_HEAD_START_MS = 2_500;
/** Keeps one slow table from holding up a break or a tournament. */
export const GAME_LIMIT_MS = 8 * 60_000;
export const DUEL_INTRO_MS = 2_000;
export const DUEL_READY_MIN_MS = 1_200;
export const DUEL_READY_MAX_MS = 4_000;
export const DUEL_OVER_MS = 2_500;

export interface TableMember extends Profile {
  id: string;
}

interface Hooks {
  /** The player's current round trip in ms. */
  roundTrip: (playerId: string) => number;
  isConnected: (playerId: string) => boolean;
  onChange: (table: TableRunner) => void;
}

/**
 * Runs one table. The rules live in /engine. This class adds the clock and the
 * randomness: turn time limits, the call head start and the reaction duels.
 */
export class TableRunner {
  readonly id = randomUUID();
  readonly #members: TableMember[];
  readonly #hooks: Hooks;
  #game: rules.Game;
  #duel: DuelState | null = null;
  #reaction = NEW_REACTION;
  #turnStartedAt = 0;
  #turnEndsAt = 0;
  /** The current turn or duel step. Only one of them is ever running. */
  #stepTimer: NodeJS.Timeout | undefined;
  #limitTimer: NodeJS.Timeout | undefined;
  readonly #callTimers = new Map<string, NodeJS.Timeout>();

  constructor(members: TableMember[], hooks: Hooks) {
    this.#members = members;
    this.#hooks = hooks;
    this.#game = rules.deal(members.map(({ id }) => id), shuffle);
  }

  get winnerId() {
    return this.#game.winnerId;
  }

  get playerIds() {
    return this.#game.seats.map(({ id }) => id);
  }

  start() {
    this.#limitTimer = setTimeout(() => this.#apply(rules.endEarly(this.#game)), GAME_LIMIT_MS);
    this.#startTurn();
    this.#hooks.onChange(this);
  }

  play = (playerId: string, move: Move) => this.#apply(rules.play(this.#game, playerId, move, shuffle));
  draw = (playerId: string) => this.#apply(rules.draw(this.#game, playerId, shuffle));
  keep = (playerId: string) => this.#apply(rules.keep(this.#game, playerId));
  call = (playerId: string) => this.#apply(rules.call(this.#game, playerId));
  catch = (playerId: string, targetId: string) =>
    this.#apply(rules.catchOut(this.#game, playerId, targetId, shuffle));

  leave(playerId: string) {
    const name = this.#members.find(({ id }) => id === playerId)?.name ?? "Someone";
    this.#apply(rules.removeSeat(this.#game, playerId, name));
  }

  /** Cuts the current turn short if its player dropped, or restores it if they're back. */
  connectionChanged(playerId: string) {
    if (this.#game.turnId !== playerId || this.#game.duel || this.winnerId) return;
    this.#setTurnTimer();
    this.#hooks.onChange(this);
  }

  tap(playerId: string, { duelId, sawGo }: Tap) {
    const phase = this.#duel?.phase.name;
    // The duel id rejects a tap that was delayed since an earlier duel.
    if (this.#duel?.id !== duelId || (phase !== "ready" && phase !== "go")) return;
    const side = this.#duel.playerIds.indexOf(playerId);
    if (side !== 0 && side !== 1) return;

    this.#reaction = tap(this.#reaction, side, performance.now(), sawGo);
    this.#checkDuel();
  }

  /** What one player is allowed to see. Other hands are reduced to a count. */
  viewFor(playerId: string): TableState {
    const game = this.#game;
    return {
      id: this.id,
      players: game.seats.map(({ id, hand, call }) => {
        const { name, avatar } = this.#members.find((member) => member.id === id)!;
        return { id, name, avatar, count: hand.length, call };
      }),
      hand: game.seats.find(({ id }) => id === playerId)?.hand ?? [],
      playableIds: rules.playableIds(game, playerId),
      drawnId: game.turnId === playerId ? game.drawnId : null,
      top: rules.topOf(game),
      flavour: game.flavour,
      direction: game.direction,
      turnId: game.turnId,
      turnNumber: game.turnNumber,
      turnMsLeft: Math.max(0, Math.round(this.#turnEndsAt - performance.now())),
      duel: this.#duel,
      event: game.event,
      winnerId: game.winnerId,
    };
  }

  /** For big screens. No player has an empty id, so the hand is always empty. */
  publicView(): TableState {
    return this.viewFor("");
  }

  /** Every change to the game comes through here, so the timers always match it. */
  #apply(next: rules.Game) {
    const before = this.#game;
    this.#game = next;
    if (!next.duel) this.#duel = null;

    if (next.winnerId) this.stop();
    else if (next.duel && !before.duel) this.#startDuel(next.duel.from, next.duel.to);
    else if (next.turnNumber !== before.turnNumber) this.#startTurn();

    this.#updateCallTimers();
    this.#hooks.onChange(this);
  }

  #startTurn() {
    this.#turnStartedAt = performance.now();
    this.#setTurnTimer();
  }

  #setTurnTimer() {
    const now = performance.now();
    // Measured from when the turn began, so refreshing can't buy extra time.
    const deadline = this.#turnStartedAt + TURN_MS;
    const connected = this.#hooks.isConnected(this.#game.turnId);
    this.#turnEndsAt = connected ? deadline : Math.min(deadline, now + OFFLINE_TURN_MS);
    this.#step(this.#turnEndsAt - now, () => this.#turnExpired());
  }

  /** Too slow: draw one, as the player would have had to, and move on. */
  #turnExpired() {
    const { turnId } = this.#game;
    const drawn = this.#game.drawnId === null ? rules.draw(this.#game, turnId, shuffle) : this.#game;
    this.#apply(drawn.drawnId === null ? drawn : rules.keep(drawn, turnId));
  }

  #updateCallTimers() {
    // A duel covers the call button, so the head start waits until it's over.
    const paused = this.winnerId !== null || this.#game.duel !== null;
    for (const { id, call } of this.#game.seats) {
      if (call !== "due" || paused) {
        clearTimeout(this.#callTimers.get(id));
        this.#callTimers.delete(id);
      } else if (!this.#callTimers.has(id)) {
        const expire = () => this.#apply(rules.markOverdue(this.#game, id));
        this.#callTimers.set(id, setTimeout(expire, CALL_HEAD_START_MS));
      }
    }
  }

  // The duel: intro -> ready -> go -> over, then back to the table.

  #startDuel(from: string, to: string) {
    this.#reaction = NEW_REACTION;
    this.#duel = { id: randomUUID(), playerIds: [from, to], phase: { name: "intro" } };
    this.#step(DUEL_INTRO_MS, () => {
      this.#enterDuelPhase({ name: "ready" });
      this.#step(randomInt(DUEL_READY_MIN_MS, DUEL_READY_MAX_MS + 1), () => {
        const roundTrips: [number, number] = [this.#hooks.roundTrip(from), this.#hooks.roundTrip(to)];
        this.#reaction = go(this.#reaction, performance.now(), roundTrips);
        this.#enterDuelPhase({ name: "go" });
        this.#checkDuel();
      });
    });
  }

  #enterDuelPhase(phase: DuelPhase) {
    if (this.#duel) this.#duel = { ...this.#duel, phase };
    this.#hooks.onChange(this);
  }

  /** Asks the rules for a verdict. If it's too soon, asks again when they say. */
  #checkDuel() {
    if (!this.#duel) return;
    const now = performance.now();
    const verdict = judge(this.#reaction, now);
    if (!verdict.decided) {
      if (verdict.checkAgainAt !== null) this.#step(verdict.checkAgainAt - now, () => this.#checkDuel());
      return;
    }

    const { playerIds } = this.#duel;
    const winnerId = verdict.winner === null ? null : playerIds[verdict.winner];
    const [first, second] = this.#reaction.times;
    this.#enterDuelPhase({
      name: "over",
      winnerId,
      reason: verdict.reason,
      times: [first && Math.round(first), second && Math.round(second)],
    });
    const losers = playerIds.filter((id) => id !== winnerId);
    this.#step(DUEL_OVER_MS, () => this.#apply(rules.settleDuel(this.#game, losers, shuffle)));
  }

  #step(ms: number, action: () => void) {
    clearTimeout(this.#stepTimer);
    this.#stepTimer = setTimeout(action, Math.max(0, Math.ceil(ms)));
  }

  /** Stops the clock for good. Called alone, it abandons the game without a winner. */
  stop() {
    clearTimeout(this.#stepTimer);
    clearTimeout(this.#limitTimer);
    this.#callTimers.forEach((timer) => clearTimeout(timer));
    this.#callTimers.clear();
  }
}

/** Fisher-Yates with a secure random source, so the order can't be predicted. */
export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
