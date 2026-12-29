import { DuelService } from "../duels/DuelService.ts";
import { type Room, type RoomManager, toRoomState } from "../rooms/RoomManager.ts";
import { LatencyTracker } from "./latency.ts";
import { registerRoomHandlers } from "./roomHandlers.ts";
import type { GameServer } from "./server.ts";

/** Connects the game to Socket.IO. Nothing outside this folder touches a socket. */
export function registerSockets(io: GameServer, rooms: RoomManager) {
  const latency = new LatencyTracker();

  const broadcast = (room: Room) => {
    io.to(room.code).emit("room:state", toRoomState(room));
  };

  const duels = new DuelService({
    roundTrip: (socketId) => latency.roundTrip(socketId),
    sendDuel: (socketId, duel) => io.to(socketId).emit("duel:state", duel),
    roomChanged: broadcast,
  });

  io.on("connection", (socket) => {
    latency.track(socket);
    registerRoomHandlers(socket, { io, rooms, duels, broadcast });
  });
}
