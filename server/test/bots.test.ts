import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GAME_LIMIT_MS } from "../src/tables/TableRunner.ts";
import { isHere, type Room, RoomManager } from "../src/rooms/RoomManager.ts";
import { TableService } from "../src/tables/TableService.ts";

const asha = { name: "Asha", avatar: "🐯" };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function service() {
  return new TableService({ roundTrip: () => 0, sendTable: () => {}, showTable: () => {}, roomChanged: () => {} });
}

function roomWithBots(count: number): { rooms: RoomManager; room: Room } {
  const rooms = new RoomManager();
  const { room } = rooms.create(asha, "s1");
  for (let i = 0; i < count; i++) rooms.addBot(room);
  return { rooms, room };
}

test("bots finish 60 games among themselves without a refused move or a stray timer", () => {
  const errors = vi.spyOn(console, "error");
  const finishTimes: number[] = [];
  for (let game = 0; game < 60; game++) {
    const { room } = roomWithBots(2 + (game % 5));
    const startedAt = performance.now();
    service().start(room, room.players.filter(({ isBot }) => isBot));
    while (room.tables.length > 0) vi.advanceTimersToNextTimer();
    finishTimes.push(performance.now() - startedAt);
    expect(room.players.reduce((sum, { wins }) => sum + wins, 0)).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  }
  expect(errors).not.toHaveBeenCalled();
  // Bots play to the end, rather than being saved by the game limit.
  expect(finishTimes.filter((ms) => ms < GAME_LIMIT_MS).length).toBeGreaterThan(50);
});

test("stopping a game stops its bots", () => {
  const { room } = roomWithBots(3);
  const tables = service();
  // Only bots, so one of them always has a move planned.
  tables.start(room, room.players.filter(({ isBot }) => isBot));
  tables.stopAll(room);
  expect(vi.getTimerCount()).toBe(0);
});

test("bots count as present but never become host or keep a room open", () => {
  const { rooms, room } = roomWithBots(2);
  const bot = room.players[1]!;
  expect(isHere(bot)).toBe(true);
  expect(() => rooms.resume(room.code, bot.id, bot.token, "s2")).toThrow("no longer");
  const { player: ravi } = rooms.join(room.code, { name: "Ravi", avatar: "🦊" }, "s2");
  rooms.leave(room, room.hostId);
  expect(room.hostId).toBe(ravi.id);
  rooms.leave(room, ravi.id);
  expect(() => rooms.find(room.code)).toThrow("no room");
});

test("bot names never clash, and they run out", () => {
  const { rooms, room } = roomWithBots(7);
  expect(new Set(room.players.map(({ name }) => name)).size).toBe(8);
  expect(() => rooms.addBot(room)).toThrow("all the bots");
});
