import type { Result, Session } from "../../../shared/events.ts";
import type { DuelService } from "../duels/DuelService.ts";
import { type Player, type Room, RoomError, type RoomManager } from "../rooms/RoomManager.ts";
import type { GameServer, GameSocket } from "./server.ts";
import { parseJoin, parseProfile, parseSession, parseTap } from "./validate.ts";

export interface Services {
  io: GameServer;
  rooms: RoomManager;
  duels: DuelService;
  /** Sends the room to everyone in it. */
  broadcast: (room: Room) => void;
}

/** Translates socket events into game calls, and the results back into events. */
export function registerRoomHandlers(socket: GameSocket, services: Services) {
  const { io, rooms, duels, broadcast } = services;

  /** Looked up fresh each time, so a kicked or replaced connection has no power left. */
  const currentSeat = () => {
    const seat = socket.data.seat;
    return seat ? rooms.seatOf(seat.roomCode, seat.playerId, socket.id) : null;
  };

  const requireSeat = () => {
    const seat = currentSeat();
    if (!seat) throw new RoomError("You're not in a room.");
    return seat;
  };

  const requireNoSeat = () => {
    if (currentSeat()) throw new RoomError("You're already in a room.");
  };

  /** Ties this connection to a seat and tells the room. */
  const takeSeat = (room: Room, player: Player): Session => {
    socket.data.seat = { roomCode: room.code, playerId: player.id };
    socket.join(room.code);
    broadcast(room);
    return { roomCode: room.code, playerId: player.id, token: player.token };
  };

  /** Tells another connection that its seat is gone, and stops its updates. */
  const endSeat = (socketId: string, room: Room, reason: "kicked" | "replaced") => {
    io.to(socketId).emit("room:ended", reason);
    io.in(socketId).socketsLeave(room.code);
  };

  socket.on("room:create", (profile, ack) => {
    reply(ack, () => {
      requireNoSeat();
      const { room, player } = rooms.create(parseProfile(profile), socket.id);
      return takeSeat(room, player);
    });
  });

  socket.on("room:join", (request, ack) => {
    reply(ack, () => {
      requireNoSeat();
      const { code, profile } = parseJoin(request);
      const { room, player } = rooms.join(code, profile, socket.id);
      return takeSeat(room, player);
    });
  });

  socket.on("room:resume", (session, ack) => {
    reply(ack, () => {
      requireNoSeat();
      const { roomCode, playerId, token } = parseSession(session);
      const { room, player, replacedSocketId } = rooms.resume(roomCode, playerId, token, socket.id);
      if (replacedSocketId) endSeat(replacedSocketId, room, "replaced");
      const seat = takeSeat(room, player);
      socket.emit("duel:state", duels.stateFor(room, player.id));
      return seat;
    });
  });

  socket.on("room:leave", (ack) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      rooms.leave(room, player.id);
      duels.forfeit(room, player.id);
      socket.leave(room.code);
      broadcast(room);
      return null;
    });
  });

  socket.on("host:kick", (playerId, ack) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      const kicked = rooms.kick(room, player.id, playerId);
      duels.forfeit(room, kicked.id);
      if (kicked.socketId) endSeat(kicked.socketId, room, "kicked");
      broadcast(room);
      return null;
    });
  });

  socket.on("host:start", (ack) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      if (room.hostId !== player.id) throw new RoomError("Only the host can start.");
      if (room.matches.length > 0) throw new RoomError("A duel is already running.");

      const [first, second] = room.players.filter((p) => p.socketId);
      if (!first || !second) throw new RoomError("You need two connected players.");
      duels.start(room, first, second);
      return null;
    });
  });

  // No reply: the next duel:state is the answer.
  socket.on("duel:tap", (value) => {
    const seat = currentSeat();
    const tap = parseTap(value);
    if (seat && tap) duels.tap(seat.room, seat.player.id, tap);
  });

  socket.on("disconnect", () => {
    const seat = currentSeat();
    if (!seat) return;
    rooms.disconnect(seat.room, seat.player);
    broadcast(seat.room);
  });
}

/**
 * Runs a request and always answers it. Expected refusals go to the player as
 * written. Anything else is our bug: log it, and keep the details private.
 */
function reply<T>(ack: unknown, action: () => T) {
  const respond = (result: Result<T>) => {
    if (typeof ack === "function") ack(result);
  };

  let result: Result<T>;
  try {
    result = { ok: true, data: action() };
  } catch (error) {
    if (!(error instanceof RoomError)) console.error(error);
    const message = error instanceof RoomError ? error.message : "Something went wrong. Try again.";
    result = { ok: false, error: message };
  }
  respond(result);
}
