import { type Room, type RoomManager, toRoomState } from "../rooms/RoomManager.ts";
import { TableService } from "../tables/TableService.ts";
import { LatencyTracker } from "./latency.ts";
import { registerRoomHandlers } from "./roomHandlers.ts";
import type { GameServer } from "./server.ts";

/** Connects the game to Socket.IO. Nothing outside this folder touches a socket. */
export function registerSockets(io: GameServer, rooms: RoomManager) {
  const latency = new LatencyTracker();

  const broadcast = (room: Room) => {
    io.to(room.code).emit("room:state", toRoomState(room));
  };

  const tables = new TableService({
    roundTrip: (socketId) => latency.roundTrip(socketId),
    sendTable: (socketId, table) => io.to(socketId).emit("table:state", table),
    roomChanged: broadcast,
  });

  io.on("connection", (socket) => {
    latency.track(socket);
    registerRoomHandlers(socket, { io, rooms, tables, broadcast });
  });
}
