import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import { RoomManager } from "./rooms/RoomManager.ts";
import { registerSockets, type Timings } from "./socket/index.ts";
import { createSocketServer } from "./socket/server.ts";

const CLIENT_DIST = path.resolve(import.meta.dirname, "../../client/dist");
const SWEEP_EVERY_MS = 60_000;
const TIMINGS: Timings = { awayLimitMs: 60_000, roundBreakMs: 8_000 };

/**
 * Builds the whole server without listening on a port, so tests can start
 * their own isolated copy, with shorter waits.
 */
export function createGameServer(timings = TIMINGS) {
  const app = express();

  // Used by the hosting platform to check the service is alive.
  app.get("/healthz", (_req, res) => {
    res.json({ ok: true });
  });

  // In production this same service serves the built React app. In dev the
  // folder may not exist and Vite serves the client instead.
  app.use(express.static(CLIENT_DIST));

  // Client-side routes such as /screen/ABCD have no file on disk, so any
  // other page request gets index.html and React decides what to show.
  app.get("/{*path}", (_req, res) => {
    res.sendFile("index.html", { root: CLIENT_DIST });
  });

  const httpServer = createServer(app);
  const io = createSocketServer(httpServer);
  const rooms = new RoomManager();
  registerSockets(io, rooms, timings);

  // unref: this timer alone shouldn't keep the process running.
  setInterval(() => rooms.sweep(), SWEEP_EVERY_MS).unref();

  return { httpServer, io };
}
