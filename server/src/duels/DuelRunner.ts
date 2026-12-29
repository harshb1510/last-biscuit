import { randomInt, randomUUID } from "node:crypto";
import type {
  DuelPhase,
  DuelPlayer,
  DuelState,
  FinishReason,
  Tap,
} from "../../../shared/events.ts";
import { go, judge, NEW_REACTION, tap } from "../engine/reaction.ts";
import { addRound, NEW_SCORE, otherSide, outcome, type Side } from "../engine/score.ts";

export const INTRO_MS = 2_500;
export const READY_MIN_MS = 1_500;
export const READY_MAX_MS = 5_000;
export const ROUND_OVER_MS = 3_000;

interface Hooks {
  /** The player's current round trip in ms. */
  roundTrip: (playerId: string) => number;
  onChange: (duel: DuelRunner) => void;
}

/**
 * Plays one duel from start to finish: intro -> ready -> go -> roundOver, and
 * round again until someone wins. The rules live in /engine. This class adds
 * the clock and the randomness.
 */
export class DuelRunner {
  readonly id = randomUUID();
  readonly players: [DuelPlayer, DuelPlayer];
  readonly #hooks: Hooks;
  #phase: DuelPhase = { name: "intro" };
  #score = NEW_SCORE;
  #reaction = NEW_REACTION;
  /** A duel only ever waits for one thing at a time. */
  #timer: NodeJS.Timeout | undefined;

  constructor(players: [DuelPlayer, DuelPlayer], hooks: Hooks) {
    this.players = players;
    this.#hooks = hooks;
  }

  get state(): DuelState {
    const { points, roundsPlayed } = this.#score;
    const roundIsScored = this.#phase.name === "roundOver" || this.#phase.name === "finished";
    return {
      id: this.id,
      players: this.players,
      points,
      round: roundIsScored ? Math.max(roundsPlayed, 1) : roundsPlayed + 1,
      phase: this.#phase,
    };
  }

  get finished() {
    return this.#phase.name === "finished";
  }

  has(playerId: string) {
    return this.players.some((player) => player.id === playerId);
  }

  start() {
    this.#startRound();
  }

  tap(playerId: string, { round, sawGo }: Tap) {
    const playing = this.#phase.name === "ready" || this.#phase.name === "go";
    // The round number rejects a tap that was delayed since an earlier round.
    if (!playing || round !== this.state.round || !this.has(playerId)) return;

    this.#reaction = tap(this.#reaction, this.#sideOf(playerId), performance.now(), sawGo);
    this.#checkRound();
  }

  forfeit(playerId: string) {
    if (!this.finished) this.#finish(otherSide(this.#sideOf(playerId)), "forfeit");
  }

  #startRound() {
    this.#reaction = NEW_REACTION;
    this.#enter({ name: "intro" });
    this.#after(INTRO_MS, () => {
      this.#enter({ name: "ready" });
      this.#after(randomInt(READY_MIN_MS, READY_MAX_MS + 1), () => this.#go());
    });
  }

  #go() {
    const [first, second] = this.players;
    const roundTrips: [number, number] = [
      this.#hooks.roundTrip(first.id),
      this.#hooks.roundTrip(second.id),
    ];
    this.#reaction = go(this.#reaction, performance.now(), roundTrips);
    this.#enter({ name: "go" });
    this.#checkRound();
  }

  /** Asks the rules for a verdict. If it's too soon, asks again when they say. */
  #checkRound() {
    const now = performance.now();
    const verdict = judge(this.#reaction, now);
    if (!verdict.decided) {
      if (verdict.checkAgainAt !== null) {
        this.#after(verdict.checkAgainAt - now, () => this.#checkRound());
      }
      return;
    }

    const { winner, reason } = verdict;
    const [first, second] = this.#reaction.times;
    this.#score = addRound(this.#score, winner);
    this.#enter({
      name: "roundOver",
      winnerId: winner === null ? null : this.players[winner].id,
      reason,
      times: [first && Math.round(first), second && Math.round(second)],
    });
    this.#after(ROUND_OVER_MS, () => this.#nextRoundOrFinish());
  }

  #nextRoundOrFinish() {
    const result = outcome(this.#score);
    if (!result.over) this.#startRound();
    else if (result.winner === "coinflip") this.#finish(randomInt(2) as Side, "coinflip");
    else this.#finish(result.winner, "points");
  }

  #finish(winner: Side, reason: FinishReason) {
    clearTimeout(this.#timer);
    this.#enter({ name: "finished", winnerId: this.players[winner].id, reason });
  }

  #enter(phase: DuelPhase) {
    this.#phase = phase;
    this.#hooks.onChange(this);
  }

  #after(ms: number, action: () => void) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(action, Math.max(0, Math.ceil(ms)));
  }

  #sideOf(playerId: string): Side {
    return this.players[0].id === playerId ? 0 : 1;
  }
}
