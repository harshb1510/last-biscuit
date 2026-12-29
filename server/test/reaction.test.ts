import { describe, expect, test } from "vitest";
import { go, judge, MAX_ALLOWANCE_MS, NEW_REACTION, TAP_LIMIT_MS, tap } from "../src/engine/reaction.ts";

/** "Go" is always sent at t = 1000. The arguments are each player's round trip. */
const GO = 1_000;
const started = (first = 0, second = 0) => go(NEW_REACTION, GO, [first, second]);

describe("tapping too early", () => {
  test("before go, the other player wins", () => {
    expect(judge(tap(NEW_REACTION, 0, 500, false), 500)).toEqual({
      decided: true,
      winner: 1,
      reason: "early",
    });
  });

  test("a guess that lands just after go is still too early", () => {
    expect(judge(tap(started(), 1, GO + 60, true), GO + 60)).toMatchObject({ winner: 0, reason: "early" });
  });

  test("tapping a screen that wasn't green yet is too early, however late it arrives", () => {
    expect(judge(tap(started(), 0, GO + 250, false), GO + 250)).toMatchObject({ winner: 1, reason: "early" });
  });
});

describe("latency allowance", () => {
  test("a faster reaction on a slower connection wins, even though it arrives second", () => {
    // Player 0: 250 ms reaction, 20 ms round trip. Player 1: 220 ms, 120 ms.
    let round = tap(started(20, 120), 0, GO + 270, true);
    expect(judge(round, GO + 270)).toEqual({ decided: false, checkAgainAt: GO + 370 });

    round = tap(round, 1, GO + 340, true);
    expect(judge(round, GO + 340)).toEqual({ decided: true, winner: 1, reason: "fastest" });
    expect(round.times).toEqual([250, 220]);
  });

  test("waits no longer than the rival's delay could explain", () => {
    const round = tap(started(20, 120), 0, GO + 270, true);
    expect(judge(round, GO + 369)).toMatchObject({ decided: false });
    expect(judge(round, GO + 370)).toMatchObject({ decided: true, winner: 0 });
  });

  test("is capped, so pretending to have a terrible connection gains little", () => {
    expect(tap(started(5_000), 0, GO + 500, true).times[0]).toBe(500 - MAX_ALLOWANCE_MS);
  });

  test("never credits a faster time than a human could manage", () => {
    expect(tap(started(150), 0, GO + 180, true).times[0]).toBe(100);
  });
});

test("only a player's first tap counts", () => {
  const round = tap(started(), 0, GO + 300, true);
  expect(tap(round, 0, GO + 310, true)).toBe(round);
});

test("nobody wins if nobody taps in time", () => {
  expect(judge(started(), GO + TAP_LIMIT_MS)).toEqual({ decided: true, winner: null, reason: "timeout" });
});
