import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type {
  ClientToServerEvents,
  Result,
  RoomState,
  ServerToClientEvents,
  TableState,
} from "../../shared/events.ts";
import { createGameServer } from "../src/app.ts";

/** These run a real server with real sockets, to cover the wiring between them. */
type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const asha = { name: "Asha", avatar: "🐯" };
const ravi = { name: "Ravi", avatar: "🦊" };

let server: ReturnType<typeof createGameServer>;
let clients: Client[];

beforeEach(async () => {
  clients = [];
  server = createGameServer({ awayLimitMs: 300, roundBreakMs: 50 });
  // Port 0 asks the OS for any free port.
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
});

afterEach(async () => {
  clients.forEach((client) => client.disconnect());
  await server.io.close();
});

function phone(): Client {
  const { port } = server.httpServer.address() as AddressInfo;
  const client: Client = connect(`http://localhost:${port}`, { transports: ["websocket"] });
  clients.push(client);
  return client;
}

function stateWhere(client: Client, matches: (room: RoomState) => boolean) {
  return new Promise<RoomState>((resolve) => {
    client.on("room:state", (room) => {
      if (matches(room)) resolve(room);
    });
  });
}

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

test("two phones share a lobby, and a kicked phone is told and loses its seat", async () => {
  const host = phone();
  const guest = phone();
  const { roomCode } = unwrap(await host.emitWithAck("room:create", asha));

  const bothSeated = stateWhere(host, (room) => room.players.length === 2);
  const joined = await guest.emitWithAck("room:join", { code: roomCode.toLowerCase(), profile: ravi });
  await bothSeated;

  const ended = new Promise((resolve) => guest.once("room:ended", resolve));
  unwrap(await host.emitWithAck("host:kick", unwrap(joined).playerId));
  expect(await ended).toBe("kicked");
  expect(await guest.emitWithAck("room:leave")).toMatchObject({ ok: false });
});

test("a phone that drops shows as offline, then resumes as the same player", async () => {
  const host = phone();
  const guest = phone();
  const { roomCode } = unwrap(await host.emitWithAck("room:create", asha));
  const session = unwrap(await guest.emitWithAck("room:join", { code: roomCode, profile: ravi }));

  const offline = stateWhere(host, (room) => room.players[1]?.connected === false);
  guest.disconnect();
  await offline;

  const online = stateWhere(host, (room) => room.players[1]?.connected === true);
  const resumed = unwrap(await phone().emitWithAck("room:resume", session));
  expect(resumed.playerId).toBe(session.playerId);
  expect((await online).players).toHaveLength(2);
});

test("malformed input is refused without crashing the server", async () => {
  const client = phone();
  for (const junk of [null, 42, "x", {}, { name: "  ", avatar: "🐯" }, { name: "Asha", avatar: "<b>" }]) {
    expect(await client.emitWithAck("room:create", junk as never)).toMatchObject({ ok: false });
  }
  expect(await client.emitWithAck("room:create", asha)).toMatchObject({ ok: true });
});

function tableWhere(client: Client, matches: (table: TableState) => boolean) {
  return new Promise<TableState>((resolve) => {
    client.on("table:state", (table) => {
      if (table && matches(table)) resolve(table);
    });
  });
}

test("a game reaches both phones, hides hands, survives a refresh and ends when a player leaves", async () => {
  const host = phone();
  const guest = phone();
  const { roomCode, playerId } = unwrap(await host.emitWithAck("room:create", asha));
  const session = unwrap(await guest.emitWithAck("room:join", { code: roomCode, profile: ravi }));
  expect(await guest.emitWithAck("host:start", "game")).toMatchObject({ ok: false });

  const hostSees = tableWhere(host, () => true);
  const guestSees = tableWhere(guest, () => true);
  unwrap(await host.emitWithAck("host:start", "game"));
  const hostView = await hostSees;
  const guestView = await guestSees;

  // Nothing sent to the host mentions any biscuit the guest holds.
  const { hand, ...rest } = hostView;
  expect(hand).toHaveLength(5);
  expect(JSON.stringify(rest)).not.toContain('"hand"');
  expect(rest.players.every((player) => player.count === 5)).toBe(true);
  expect(hand.some(({ id }) => guestView.hand.some((theirs) => theirs.id === id))).toBe(false);
  expect(JSON.stringify(hostView)).not.toContain(session.token);

  guest.disconnect();
  const back = phone();
  const restored = tableWhere(back, () => true);
  unwrap(await back.emitWithAck("room:resume", session));
  expect((await restored).hand).toEqual(guestView.hand);

  const finished = tableWhere(host, (table) => table.winnerId !== null);
  const counted = stateWhere(host, (room) => room.players[0]?.wins === 1 && room.tables.length === 0);
  unwrap(await back.emitWithAck("room:leave"));
  expect((await finished).winnerId).toBe(playerId);
  await counted;
});

test("an illegal move is refused with a reason", async () => {
  const host = phone();
  const guest = phone();
  const { roomCode } = unwrap(await host.emitWithAck("room:create", asha));
  unwrap(await guest.emitWithAck("room:join", { code: roomCode, profile: ravi }));
  const hostSees = tableWhere(host, () => true);
  unwrap(await host.emitWithAck("host:start", "game"));
  const { turnId, players } = await hostSees;

  const waiting = turnId === players[0]!.id ? guest : host;
  expect(await waiting.emitWithAck("table:draw")).toEqual({ ok: false, error: "It's not your turn." });
  expect(await waiting.emitWithAck("table:play", null as never)).toMatchObject({ ok: false });
});

/** Seats this many players in one room. The first is the host. */
async function seat(count: number) {
  const host = phone();
  const { roomCode, playerId } = unwrap(await host.emitWithAck("room:create", asha));
  const seats = [{ client: host, playerId }];
  for (let i = 1; i < count; i++) {
    const client = phone();
    const profile = { name: `Player ${i}`, avatar: "🦊" };
    const joined = unwrap(await client.emitWithAck("room:join", { code: roomCode, profile }));
    seats.push({ client, playerId: joined.playerId });
  }
  return seats;
}

test("a tournament of 7 goes from two tables to a final to a champion", async () => {
  const seats = await seat(7);
  const host = seats[0]!.client;
  const clientOf = (id: string) => seats.find(({ playerId }) => playerId === id)!.client;
  expect(await host.emitWithAck("host:start", "game")).toMatchObject({ ok: false });

  const begun = stateWhere(host, (room) => room.tournament?.rounds.length === 1);
  unwrap(await host.emitWithAck("host:start", "tournament"));
  const tables = (await begun).tables;
  expect(tables.map(({ playerIds }) => playerIds.length).sort()).toEqual([3, 4]);

  // Everyone but one player leaves each table. The host stays to watch the room.
  const finalBegun = stateWhere(host, (room) => room.tournament?.rounds.length === 2);
  const survivors = tables.map(({ playerIds }) => {
    return playerIds.find((id) => id === seats[0]!.playerId) ?? playerIds[0]!;
  });
  for (const id of tables.flatMap(({ playerIds }) => playerIds)) {
    if (!survivors.includes(id)) unwrap(await clientOf(id).emitWithAck("room:leave"));
  }
  const final = (await finalBegun).tournament!.rounds[1]!;
  expect(final).toHaveLength(1);
  expect([...final[0]!.playerIds].sort()).toEqual([...survivors].sort());

  const crowned = stateWhere(host, (room) => room.tournament?.championId === seats[0]!.playerId);
  const other = survivors.find((id) => id !== seats[0]!.playerId)!;
  unwrap(await clientOf(other).emitWithAck("room:leave"));
  expect((await crowned).tables).toEqual([]);
});

test("a player who stays away forfeits, and an absent host is replaced", async () => {
  const [host, guest] = await seat(2);
  unwrap(await host!.client.emitWithAck("host:start", "game"));
  const won = tableWhere(guest!.client, (table) => table.winnerId === guest!.playerId);
  const promoted = stateWhere(guest!.client, (room) => room.hostId === guest!.playerId);
  host!.client.disconnect();
  await won;
  expect((await promoted).players).toHaveLength(2);
});

test("only the host can reset, which clears every table", async () => {
  const seats = await seat(4);
  const [host, guest] = seats;
  unwrap(await host!.client.emitWithAck("host:start", "tournament"));
  expect(await guest!.client.emitWithAck("host:reset")).toMatchObject({ ok: false });

  const tableGone = new Promise<void>((resolve) => {
    guest!.client.on("table:state", (table) => {
      if (table === null) resolve();
    });
  });
  const cleared = stateWhere(host!.client, (room) => room.tables.length === 0 && !room.tournament);
  unwrap(await host!.client.emitWithAck("host:reset"));
  await Promise.all([tableGone, cleared]);
  unwrap(await host!.client.emitWithAck("host:start", "game"));
});

test("a big screen follows the room and its tables, but never sees a hand", async () => {
  const host = phone();
  const { roomCode: code, playerId } = unwrap(await host.emitWithAck("room:create", asha));
  unwrap(await phone().emitWithAck("room:join", { code, profile: ravi }));

  const screen = phone();
  expect(await screen.emitWithAck("screen:watch", "ZZZZ")).toMatchObject({ ok: false });
  const views: TableState[] = [];
  screen.on("screen:table", (table) => views.push(table));
  const seen = stateWhere(screen, (room) => room.tables.length === 1);
  unwrap(await screen.emitWithAck("screen:watch", code.toLowerCase()));
  unwrap(await host.emitWithAck("host:start", "game"));
  await seen;

  // One opened mid-game catches up straight away.
  const late = phone();
  const caughtUp = new Promise<TableState>((resolve) => late.once("screen:table", resolve));
  unwrap(await late.emitWithAck("screen:watch", code));
  views.push(await caughtUp);
  expect(views).toHaveLength(2);
  for (const { hand, playableIds, drawnId, players } of views) {
    expect({ hand, playableIds, drawnId }).toEqual({ hand: [], playableIds: [], drawnId: null });
    expect(players.map(({ id }) => id)).toContain(playerId);
  }
  // Watching isn't playing.
  expect(await screen.emitWithAck("table:draw")).toMatchObject({ ok: false });
});
