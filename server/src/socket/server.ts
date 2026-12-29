import type { Server as HttpServer } from "node:http";
import { type DefaultEventsMap, Server, type Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "../../../shared/events.ts";

/** What we remember about a connection: which seat it last claimed. */
interface SocketData {
  seat?: { roomCode: string; playerId: string };
}

export type GameServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;
export type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

export function createSocketServer(httpServer: HttpServer): GameServer {
  return new Server(httpServer, {
    // Phones lock and lose signal without closing the socket. A ping every 5s
    // with 5s to answer notices that in about 10s (the default is 45s).
    pingInterval: 5_000,
    pingTimeout: 5_000,
    // Our messages are tiny. The default limit is 1 MB.
    maxHttpBufferSize: 10_000,
  });
}
