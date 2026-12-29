import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type {
  ClientToServerEvents,
  DuelState,
  Result,
  RoomState,
  ServerToClientEvents,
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

function duelWhere(client: Client, matches: (duel: DuelState) => boolean) {
  return new Promise<DuelState>((resolve) => {
    client.on("duel:state", (duel) => {
      if (duel && matches(duel)) resolve(duel);
    });
  });
}

test("a duel reaches both phones, survives a refresh and ends when a player leaves", async () => {
  const host = phone();
  const guest = phone();
  const { roomCode } = unwrap(await host.emitWithAck("room:create", asha));
  const session = unwrap(await guest.emitWithAck("room:join", { code: roomCode, profile: ravi }));
  expect(await guest.emitWithAck("host:start")).toMatchObject({ ok: false });

  const hostSees = duelWhere(host, () => true);
  const guestSees = duelWhere(guest, () => true);
  unwrap(await host.emitWithAck("host:start"));
  const duel = await hostSees;
  expect(await guestSees).toEqual(duel);
  expect(JSON.stringify(duel)).not.toContain(session.token);

  guest.disconnect();
  const back = phone();
  const restored = duelWhere(back, ({ id }) => id === duel.id);
  unwrap(await back.emitWithAck("room:resume", session));
  await restored;

  const finished = duelWhere(host, ({ phase }) => phase.name === "finished");
  unwrap(await back.emitWithAck("room:leave"));
  expect((await finished).phase).toMatchObject({ reason: "forfeit", winnerId: duel.players[0].id });
});
