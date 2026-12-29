import { describe, expect, test } from "vitest";
import { MAX_TABLE, MIN_TABLE, MIN_TOURNAMENT } from "../../shared/events.ts";
import { addRound, recordWinner, roundWinners, splitIntoTables } from "../src/engine/tournament.ts";
import { MAX_PLAYERS } from "../src/rooms/RoomManager.ts";

const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i}`);
const NEW = { rounds: [], championId: null };

describe("splitting into tables", () => {
  test("every room size gets fair tables, right down to one champion", () => {
    for (let size = MIN_TOURNAMENT; size <= MAX_PLAYERS; size++) {
      let players = ids(size);
      let rounds = 0;
      while (players.length > 1) {
        const tables = splitIntoTables(players, rounds === 0);
        const sizes = tables.map((table) => table.length);
        expect(tables.flat().sort()).toEqual([...players].sort());
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(MIN_TABLE);
        expect(Math.max(...sizes)).toBeLessThanOrEqual(MAX_TABLE);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        players = tables.map((table) => table[0]!);
        rounds++;
      }
      expect(rounds).toBe(size <= 36 ? 2 : 3);
    }
  });
});

describe("moving through the rounds", () => {
  const firstRound = addRound(NEW, [
    { id: "t1", playerIds: ["a", "b"] },
    { id: "t2", playerIds: ["c", "d"] },
  ]);

  test("the round waits for every table", () => {
    const oneDone = recordWinner(firstRound, "t1", "a");
    expect(roundWinners(oneDone)).toBeNull();
    const bothDone = recordWinner(oneDone, "t2", "d");
    expect(roundWinners(bothDone)).toEqual(["a", "d"]);
    expect(bothDone.championId).toBeNull();
  });

  test("the winner of the only table in a round is the champion", () => {
    const semis = recordWinner(recordWinner(firstRound, "t1", "a"), "t2", "d");
    const final = addRound(semis, [{ id: "t3", playerIds: ["a", "d"] }]);
    expect(recordWinner(final, "t3", "d").championId).toBe("d");
    expect(roundWinners(final)).toBeNull();
  });
});
