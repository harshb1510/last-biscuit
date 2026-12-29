import { expect, test } from "vitest";
import { addRound, NEW_SCORE, outcome, type Side } from "../src/engine/score.ts";

const play = (...winners: (Side | null)[]) => outcome(winners.reduce(addRound, NEW_SCORE));

test("the first to two rounds wins", () => {
  expect(play(0)).toEqual({ over: false });
  expect(play(0, 1)).toEqual({ over: false });
  expect(play(0, 0)).toEqual({ over: true, winner: 0 });
  expect(play(0, 1, 1)).toEqual({ over: true, winner: 1 });
});

test("undecided rounds are replayed, up to a limit", () => {
  expect(play(null, 0, null)).toEqual({ over: false });
  expect(play(null, 0, null, 0)).toEqual({ over: true, winner: 0 });
  expect(play(null, 1, null, null, null)).toEqual({ over: true, winner: 1 });
  expect(play(null, null, null, null, null)).toEqual({ over: true, winner: "coinflip" });
});
