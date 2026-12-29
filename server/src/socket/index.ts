import { type Room, type RoomManager, toRoomState } from "../rooms/RoomManager.ts";
import { TableService } from "../tables/TableService.ts";
import { TournamentService } from "../tables/TournamentService.ts";
import { LatencyTracker } from "./latency.ts";
import { registerRoomHandlers, screensOf } from "./roomHandlers.ts";
import type { GameServer } from "./server.ts";

export interface Timings {
  /** How long a dropped player keeps their place in a game. */
  awayLimitMs: number;
  roundBreakMs: number;
}

/** Connects the game to Socket.IO. Nothing outside this folder touches a socket. */
export function registerSockets(io: GameServer, rooms: RoomManager, timings: Timings) {
  const latency = new LatencyTracker();

  const broadcast = (room: Room) => {
    io.to(room.code).emit("room:state", toRoomState(room));
  };

  const tables = new TableService({
    roundTrip: (socketId) => latency.roundTrip(socketId),
    sendTable: (socketId, table) => io.to(socketId).emit("table:state", table),
    showTable: (room, table) => io.to(screensOf(room)).emit("screen:table", table),
    roomChanged: broadcast,
  });
  const tournaments = new TournamentService({ tables, roomChanged: broadcast, ...timings });

  io.on("connection", (socket) => {
    latency.track(socket);
    registerRoomHandlers(socket, {
      io,
      rooms,
      tables,
      tournaments,
      awayLimitMs: timings.awayLimitMs,
      broadcast,
    });
  });
}
