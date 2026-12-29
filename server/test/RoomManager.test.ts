import { beforeEach, describe, expect, test } from "vitest";
import {
  EMPTY_ROOM_TTL_MS,
  MAX_PLAYERS,
  RoomManager,
  toRoomState,
} from "../src/rooms/RoomManager.ts";

const asha = { name: "Asha", avatar: "🐯" };
const ravi = { name: "Ravi", avatar: "🦊" };
const meera = { name: "Meera", avatar: "🐼" };

let rooms: RoomManager;
beforeEach(() => {
  rooms = new RoomManager();
});

describe("creating and joining", () => {
  test("the creator is the host and gets a readable code", () => {
    const { room, player } = rooms.create(asha, "s1");
    expect(room.hostId).toBe(player.id);
    expect(room.code).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
  });

  test("rooms are isolated from each other", () => {
    const first = rooms.create(asha, "s1").room;
    const second = rooms.create(ravi, "s2").room;
    rooms.join(first.code, meera, "s3");
    expect(first.players).toHaveLength(2);
    expect(second.players).toHaveLength(1);
  });

  test("refuses unknown codes, taken names and full rooms", () => {
    const { room } = rooms.create(asha, "s1");
    expect(() => rooms.join("ZZZZZ", ravi, "s2")).toThrow("no room");
    expect(() => rooms.join(room.code, { ...ravi, name: "ASHA" }, "s2")).toThrow("already called");
    for (let i = 1; i < MAX_PLAYERS; i++) rooms.join(room.code, { ...ravi, name: `P${i}` }, `p${i}`);
    expect(() => rooms.join(room.code, meera, "s3")).toThrow("full");
  });

  test("the public state never contains a token", () => {
    const { room, player } = rooms.create(asha, "s1");
    expect(JSON.stringify(toRoomState(room))).not.toContain(player.token);
  });
});

describe("dropping and resuming", () => {
  test("a dropped player keeps their seat and can take it back", () => {
    const { room, player } = rooms.create(asha, "s1");
    rooms.disconnect(room, player);
    expect(toRoomState(room).players[0]?.connected).toBe(false);

    rooms.resume(room.code, player.id, player.token, "s2");
    expect(toRoomState(room).players[0]?.connected).toBe(true);
    expect(room.hostId).toBe(player.id);
  });

  test("a public player id is not enough to take a seat", () => {
    const { room, player } = rooms.create(asha, "s1");
    expect(() => rooms.resume(room.code, player.id, "guess", "s2")).toThrow("no longer");
  });

  test("resuming on a second connection takes the seat from the first", () => {
    const { room, player } = rooms.create(asha, "s1");
    expect(rooms.resume(room.code, player.id, player.token, "s2").replacedSocketId).toBe("s1");
    expect(rooms.seatOf(room.code, player.id, "s1")).toBeNull();
    expect(rooms.seatOf(room.code, player.id, "s2")).not.toBeNull();
  });
});

describe("host role", () => {
  test("passes to a connected player when the host leaves", () => {
    const { room, player: host } = rooms.create(asha, "s1");
    const offline = rooms.join(room.code, ravi, "s2").player;
    const online = rooms.join(room.code, meera, "s3").player;
    rooms.disconnect(room, offline);
    rooms.leave(room, host.id);
    expect(room.hostId).toBe(online.id);
  });

  test("only the host can kick, and not themselves", () => {
    const { room, player: host } = rooms.create(asha, "s1");
    const guest = rooms.join(room.code, ravi, "s2").player;
    expect(() => rooms.kick(room, guest.id, host.id)).toThrow("Only the host");
    expect(() => rooms.kick(room, host.id, host.id)).toThrow("yourself");
    rooms.kick(room, host.id, guest.id);
    expect(room.players).toEqual([host]);
  });
});

describe("clean-up", () => {
  test("a room closes when its last player leaves", () => {
    const { room, player } = rooms.create(asha, "s1");
    rooms.leave(room, player.id);
    expect(() => rooms.join(room.code, ravi, "s2")).toThrow("no room");
  });

  test("sweeps rooms only after everyone has been gone long enough", () => {
    const { room, player } = rooms.create(asha, "s1");
    rooms.disconnect(room, player);
    const droppedAt = room.emptySince!;

    rooms.sweep(droppedAt + EMPTY_ROOM_TTL_MS - 1);
    expect(() => rooms.join(room.code, ravi, "s2")).not.toThrow();

    rooms.disconnect(room, room.players[1]!);
    rooms.sweep(room.emptySince! + EMPTY_ROOM_TTL_MS);
    expect(() => rooms.join(room.code, meera, "s3")).toThrow("no room");
  });
});

test("an absent host hands over to someone who is here, a present one doesn't", () => {
  const { room, player: host } = rooms.create(asha, "s1");
  const { player: away } = rooms.join(room.code, ravi, "s2");
  const { player: here } = rooms.join(room.code, meera, "s3");
  rooms.disconnect(room, away);
  rooms.replaceAbsentHost(room);
  expect(room.hostId).toBe(host.id);
  rooms.disconnect(room, host);
  rooms.replaceAbsentHost(room);
  expect(room.hostId).toBe(here.id);
});
