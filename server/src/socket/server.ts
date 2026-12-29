import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "../../../shared/events.ts";

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;

export function createSocketServer(httpServer: HttpServer): GameServer {
  return new Server(httpServer, {
    // Phones lock and lose signal without closing the socket. A ping every 5s
    // with 5s to answer notices that in about 10s (the default is 45s).
    pingInterval: 5_000,
    pingTimeout: 5_000,
  });
}
