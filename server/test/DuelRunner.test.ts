import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DuelState } from "../../shared/events.ts";
import { DuelRunner, INTRO_MS, READY_MAX_MS, ROUND_OVER_MS } from "../src/duels/DuelRunner.ts";
import { MAX_ROUNDS } from "../src/engine/score.ts";

/** Fake timers let a whole duel play out instantly. */
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function newDuel() {
  const history: DuelState[] = [];
  const duel = new DuelRunner(
    [
      { id: "a", name: "Asha", avatar: "🐯" },
      { id: "b", name: "Ravi", avatar: "🦊" },
    ],
    { roundTrip: () => 0, onChange: ({ state }) => history.push(state) },
  );
  duel.start();
  return { duel, history };
}

const tapBy = (duel: DuelRunner, playerId: string, sawGo = true) =>
  duel.tap(playerId, { duelId: duel.id, round: duel.state.round, sawGo });

function waitForGo(duel: DuelRunner) {
  while (duel.state.phase.name !== "go") vi.advanceTimersByTime(10);
}

test("plays a full duel to two wins", () => {
  const { duel, history } = newDuel();
  for (let round = 1; round <= 2; round++) {
    waitForGo(duel);
    expect(duel.state.round).toBe(round);
    vi.advanceTimersByTime(200);
    tapBy(duel, "b");
    expect(duel.state.phase).toMatchObject({ name: "roundOver", winnerId: "b", reason: "fastest" });
    vi.advanceTimersByTime(ROUND_OVER_MS);
  }
  expect(duel.state).toMatchObject({
    points: [0, 2],
    round: 2,
    phase: { name: "finished", winnerId: "b", reason: "points" },
  });
  const names = history.map(({ phase }) => phase.name);
  expect(names).toEqual([
    ...["intro", "ready", "go", "roundOver"],
    ...["intro", "ready", "go", "roundOver", "finished"],
  ]);
  expect(vi.getTimerCount()).toBe(0);
});

test("an early tap ends the round, and the cancelled go never fires", () => {
  const { duel } = newDuel();
  vi.advanceTimersByTime(INTRO_MS);
  tapBy(duel, "a", false);
  expect(duel.state).toMatchObject({ points: [0, 1], phase: { reason: "early", winnerId: "b" } });
  vi.advanceTimersByTime(ROUND_OVER_MS - 1);
  expect(duel.state.phase.name).toBe("roundOver");
});

test("ignores taps from an earlier round and during the intro", () => {
  const { duel } = newDuel();
  tapBy(duel, "a", false);
  expect(duel.state.phase.name).toBe("intro");
  waitForGo(duel);
  vi.advanceTimersByTime(200);
  duel.tap("a", { duelId: duel.id, round: 0, sawGo: true });
  expect(duel.state.phase.name).toBe("go");
});

test("two idle phones still end with a winner", () => {
  const { duel } = newDuel();
  vi.advanceTimersByTime(MAX_ROUNDS * (INTRO_MS + READY_MAX_MS + 3_000 + ROUND_OVER_MS));
  expect(duel.state.phase).toMatchObject({ name: "finished", reason: "coinflip" });
});

test("a forfeit ends the duel at once and stops its clock", () => {
  const { duel } = newDuel();
  duel.forfeit("a");
  expect(duel.state.phase).toEqual({ name: "finished", winnerId: "b", reason: "forfeit" });
  expect(vi.getTimerCount()).toBe(0);
});
