/** Best-of-3 scoring. Pure functions: same input, same output, no clock. */

/** Which of the two players: an index into every [first, second] pair. */
export type Side = 0 | 1;

export interface Score {
  points: [number, number];
  roundsPlayed: number;
}

export const WINS_NEEDED = 2;
/** Undecided rounds are replayed, but two idle phones must not play forever. */
export const MAX_ROUNDS = 5;

export const NEW_SCORE: Score = { points: [0, 0], roundsPlayed: 0 };

export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

export function addRound(score: Score, winner: Side | null): Score {
  const [first, second] = score.points;
  return {
    points: [first + (winner === 0 ? 1 : 0), second + (winner === 1 ? 1 : 0)],
    roundsPlayed: score.roundsPlayed + 1,
  };
}

export type Outcome = { over: false } | { over: true; winner: Side | "coinflip" };

export function outcome({ points: [first, second], roundsPlayed }: Score): Outcome {
  const outOfRounds = roundsPlayed >= MAX_ROUNDS;
  if (first < WINS_NEEDED && second < WINS_NEEDED && !outOfRounds) return { over: false };
  // A bracket can't advance without a winner, so a dead heat goes to chance.
  if (first === second) return { over: true, winner: "coinflip" };
  return { over: true, winner: first > second ? 0 : 1 };
}
