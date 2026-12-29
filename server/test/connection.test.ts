import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { ClientToServerEvents, ServerToClientEvents } from "../../shared/events.ts";
import { createGameServer } from "../src/app.ts";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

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

function join(): Client {
  const { port } = server.httpServer.address() as AddressInfo;
  const client: Client = connect(`http://localhost:${port}`);
  clients.push(client);
  return client;
}

function waitForOnline(client: Client, expected: number) {
  return new Promise<void>((resolve) => {
    client.on("server:stats", ({ online }) => {
      if (online === expected) resolve();
    });
  });
}

test("the server acknowledges a ping", async () => {
  await expect(join().timeout(1000).emitWithAck("net:ping")).resolves.toBeUndefined();
});

test("everyone sees the online count go up and down", async () => {
  const first = join();
  await waitForOnline(first, 1);

  const second = join();
  await waitForOnline(first, 2);

  second.disconnect();
  await waitForOnline(first, 1);
});
