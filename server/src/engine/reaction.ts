import type { RoundReason } from "../../../shared/events.ts";

/**
 * The reaction duel. Pure functions: the current time is always passed in.
 *
 * Fairness: the server sends "go" and stamps the moment. A tap comes back
 * after one full round trip plus the player's real reaction time, so we
 * subtract that player's round trip. All times are the server's own clock.
 */

/** Which of the two duellists: an index into every [first, second] pair. */
export type Side = 0 | 1;
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/** The most delay we forgive. It also caps what faking a slow connection can gain. */
export const MAX_ALLOWANCE_MS = 150;
/** Nobody reacts faster than this. A tap that arrives sooner was a guess. */
export const FASTEST_HUMAN_MS = 100;
export const TAP_LIMIT_MS = 3_000;

export interface ReactionRound {
  /** When "go" was sent, or null while the screen is still waiting. */
  goAt: number | null;
  allowances: [number, number];
  times: [number | null, number | null];
  /** Who tapped too early, if anyone. */
  early: Side | null;
}

export type Verdict =
  | { decided: false; checkAgainAt: number | null }
  | { decided: true; winner: Side | null; reason: RoundReason };

export const NEW_REACTION: ReactionRound = {
  goAt: null,
  allowances: [0, 0],
  times: [null, null],
  early: null,
};

export function go(round: ReactionRound, now: number, roundTrips: [number, number]): ReactionRound {
  const [first, second] = roundTrips;
  return {
    ...round,
    goAt: now,
    allowances: [Math.min(first, MAX_ALLOWANCE_MS), Math.min(second, MAX_ALLOWANCE_MS)],
  };
}

export function tap(round: ReactionRound, side: Side, now: number, sawGo: boolean): ReactionRound {
  // Only the first tap counts.
  if (round.early !== null || round.times[side] !== null) return round;

  const elapsed = round.goAt === null ? null : now - round.goAt;
  if (elapsed === null || !sawGo || elapsed < FASTEST_HUMAN_MS) return { ...round, early: side };

  // Our delay estimate may be too generous, so the result never drops below
  // what a human can do.
  const time = Math.max(elapsed - round.allowances[side], FASTEST_HUMAN_MS);
  return { ...round, times: side === 0 ? [time, round.times[1]] : [round.times[0], time] };
}

export function judge(round: ReactionRound, now: number): Verdict {
  if (round.early !== null) {
    return { decided: true, winner: otherSide(round.early), reason: "early" };
  }
  if (round.goAt === null) return { decided: false, checkAgainAt: null };

  const [first, second] = round.times;
  if (first !== null && second !== null) {
    return { decided: true, winner: first <= second ? 0 : 1, reason: "fastest" };
  }

  if (first === null && second === null) {
    const limit = round.goAt + TAP_LIMIT_MS;
    return now >= limit
      ? { decided: true, winner: null, reason: "timeout" }
      : { decided: false, checkAgainAt: limit };
  }

  // One tap is in. A faster tap from a slower connection may still be on its
  // way, so wait exactly until it could no longer win.
  const tapped: Side = first !== null ? 0 : 1;
  const rival = otherSide(tapped);
  const lastChance = round.goAt + (first ?? second ?? 0) + round.allowances[rival];
  return now >= lastChance
    ? { decided: true, winner: tapped, reason: "fastest" }
    : { decided: false, checkAgainAt: lastChance };
}
