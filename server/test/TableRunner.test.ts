import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TURN_MS } from "../../shared/events.ts";
import {
  CALL_HEAD_START_MS,
  DUEL_INTRO_MS,
  DUEL_OVER_MS,
  DUEL_READY_MAX_MS,
  GAME_LIMIT_MS,
  OFFLINE_TURN_MS,
  TableRunner,
} from "../src/tables/TableRunner.ts";

/** Fake timers let whole games play out instantly. */
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function newTable() {
  const offline = new Set<string>();
  const table = new TableRunner(
    [
      { id: "a", name: "Asha", avatar: "🐯" },
      { id: "b", name: "Ravi", avatar: "🦊" },
      { id: "c", name: "Meera", avatar: "🐼" },
    ],
    { roundTrip: () => 0, isConnected: (id) => !offline.has(id), onChange: () => {} },
  );
  table.start();
  return { table, offline, view: () => table.viewFor("a") };
}

/** Plays legal moves until `done`, preferring duels. */
function playUntil(table: TableRunner, done: () => boolean) {
  for (let i = 0; i < 3_000 && !done() && !table.winnerId; i++) {
    const { turnId, duel, players } = table.viewFor("a");
    if (duel) {
      vi.advanceTimersByTime(500);
      continue;
    }
    const me = table.viewFor(turnId);
    const biscuit =
      me.hand.find(({ id, face }) => me.playableIds.includes(id) && face === "duel") ??
      me.hand.find(({ id }) => me.playableIds.includes(id));
    const targetId = players.find(({ id }) => id !== turnId)!.id;
    if (biscuit) table.play(turnId, { biscuitId: biscuit.id, flavour: "mint", targetId });
    else table.draw(turnId);
  }
}

/** Dealing is random, so some games never reach the situation a test needs. */
function tableWhere(condition: (table: TableRunner) => boolean) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const setup = newTable();
    playUntil(setup.table, () => condition(setup.table));
    if (!setup.table.winnerId && condition(setup.table)) return setup;
  }
  throw new Error("Never reached the situation");
}

test("a slow player draws and loses the turn", () => {
  const { view } = newTable();
  const { turnId, turnNumber } = view();
  vi.advanceTimersByTime(TURN_MS);
  expect(view().turnNumber).toBe(turnNumber + 1);
  expect(view().players.find(({ id }) => id === turnId)?.count).toBe(6);
});

test("a player who drops gets a short turn, and refreshing can't extend it", () => {
  const { table, offline, view } = newTable();
  const { turnId } = view();
  vi.advanceTimersByTime(10_000);

  offline.add(turnId);
  table.connectionChanged(turnId);
  expect(view().turnMsLeft).toBe(OFFLINE_TURN_MS);

  offline.delete(turnId);
  table.connectionChanged(turnId);
  expect(view().turnMsLeft).toBe(TURN_MS - 10_000);
});

test("a duel runs from intro to penalty, then play goes on", () => {
  const { table, view } = tableWhere((t) => t.viewFor("a").duel !== null);
  const [from, to] = view().duel!.playerIds;
  const countOf = (id: string) => view().players.find((player) => player.id === id)!.count;
  const before = [countOf(from), countOf(to)];

  vi.advanceTimersByTime(DUEL_INTRO_MS);
  while (view().duel!.phase.name !== "go") vi.advanceTimersByTime(10);
  vi.advanceTimersByTime(200);
  table.tap(to, { duelId: "an older duel", sawGo: true });
  expect(view().duel!.phase.name).toBe("go");
  table.tap(to, { duelId: view().duel!.id, sawGo: true });
  expect(view().duel!.phase).toMatchObject({ name: "over", winnerId: to, reason: "fastest" });

  vi.advanceTimersByTime(DUEL_OVER_MS);
  expect(view().duel).toBeNull();
  expect([countOf(from), countOf(to)]).toEqual([before[0]! + 2, before[1]!]);
});

test("a spectator at the table can't tap in someone else's duel", () => {
  const { table, view } = tableWhere((t) => t.viewFor("a").duel !== null);
  const outsider = ["a", "b", "c"].find((id) => !view().duel!.playerIds.includes(id))!;
  vi.advanceTimersByTime(DUEL_INTRO_MS);
  table.tap(outsider, { duelId: view().duel!.id, sawGo: false });
  expect(view().duel!.phase.name).toBe("ready");
});

test("the last biscuit call becomes catchable after the head start", () => {
  const isDue = (t: TableRunner) => t.viewFor("a").players.some(({ call }) => call === "due");
  const { view } = tableWhere(isDue);
  const due = view().players.find(({ call }) => call === "due")!.id;
  vi.advanceTimersByTime(CALL_HEAD_START_MS);
  expect(view().players.find(({ id }) => id === due)?.call).toBe("overdue");
});

test("a duel pauses the head start, because it covers the call button", () => {
  const { view } = tableWhere((t) => {
    const { duel, players } = t.viewFor("a");
    return players.some(({ id, call }) => call === "due" && duel?.playerIds.includes(id));
  });
  const due = view().players.find(({ call }) => call === "due")!.id;
  const callOf = () => view().players.find(({ id }) => id === due)?.call;
  while (view().duel) {
    expect(callOf()).toBe("due");
    vi.advanceTimersByTime(100);
  }
  // Nobody tapped, so both took a biscuit and there's nothing left to call.
  expect(callOf()).toBe("none");
});

test("an abandoned table still ends, and leaves no timers running", () => {
  const { table } = newTable();
  vi.advanceTimersByTime(GAME_LIMIT_MS);
  expect(table.winnerId).not.toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

test("leaving mid-duel ends the duel and play continues", () => {
  const { table, view } = tableWhere((t) => t.viewFor("a").duel !== null);
  const [, to] = view().duel!.playerIds;
  table.leave(to);
  const survivor = table.viewFor(table.playerIds[0]!);
  expect(survivor.duel).toBeNull();
  vi.advanceTimersByTime(DUEL_READY_MAX_MS + TURN_MS);
  expect(table.viewFor(table.playerIds[0]!).turnNumber).toBeGreaterThan(survivor.turnNumber);
});
