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
  server = createGameServer();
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
  expect(await guest.emitWithAck("host:start")).toMatchObject({ ok: false });

  const hostSees = tableWhere(host, () => true);
  const guestSees = tableWhere(guest, () => true);
  unwrap(await host.emitWithAck("host:start"));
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
  unwrap(await host.emitWithAck("host:start"));
  const { turnId, players } = await hostSees;

  const waiting = turnId === players[0]!.id ? guest : host;
  expect(await waiting.emitWithAck("table:draw")).toEqual({ ok: false, error: "It's not your turn." });
  expect(await waiting.emitWithAck("table:play", null as never)).toMatchObject({ ok: false });
});
