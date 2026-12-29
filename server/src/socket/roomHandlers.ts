import {
  isPlaying,
  MAX_TABLE,
  MIN_TABLE,
  MIN_TOURNAMENT,
  type Result,
  type Session,
} from "../../../shared/events.ts";
import { PlayerError } from "../PlayerError.ts";
import { isHere, type Player, type Room, type RoomManager, toRoomState } from "../rooms/RoomManager.ts";
import type { TableRunner } from "../tables/TableRunner.ts";
import type { TableService } from "../tables/TableService.ts";
import type { TournamentService } from "../tables/TournamentService.ts";
import type { GameServer, GameSocket } from "./server.ts";
import { parseCode, parseJoin, parseMove, parseProfile, parseSession, parseTap } from "./validate.ts";

export interface Services {
  io: GameServer;
  rooms: RoomManager;
  tables: TableService;
  tournaments: TournamentService;
  /** How long a dropped player keeps their place in a game. */
  awayLimitMs: number;
  /** Sends the room to everyone in it. */
  broadcast: (room: Room) => void;
}

/** The Socket.IO channel for a room's big screens. Phones never get these views. */
export const screensOf = (room: Room) => `${room.code}:screens`;

/** Translates socket events into game calls, and the results back into events. */
export function registerRoomHandlers(socket: GameSocket, services: Services) {
  const { io, rooms, tables, tournaments, awayLimitMs, broadcast } = services;

  /** Looked up fresh each time, so a kicked or replaced connection has no power left. */
  const currentSeat = () => {
    const seat = socket.data.seat;
    return seat ? rooms.seatOf(seat.roomCode, seat.playerId, socket.id) : null;
  };

  const requireSeat = () => {
    const seat = currentSeat();
    if (!seat) throw new PlayerError("You're not in a room.");
    return seat;
  };

  const requireHost = () => {
    const seat = requireSeat();
    if (seat.room.hostId !== seat.player.id) throw new PlayerError("Only the host can do that.");
    return seat;
  };

  const requireNoSeat = () => {
    if (currentSeat()) throw new PlayerError("You're already in a room.");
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

  socket.on("screen:watch", (code, ack) => {
    reply(ack, () => {
      requireNoSeat();
      const room = rooms.find(parseCode(code));
      socket.join([room.code, screensOf(room)]);
      socket.emit("room:state", toRoomState(room));
      for (const table of tables.publicViews(room)) socket.emit("screen:table", table);
      return null;
    });
  });

  socket.on("room:resume", (session, ack) => {
    reply(ack, () => {
      requireNoSeat();
      const { roomCode, playerId, token } = parseSession(session);
      const { room, player, replacedSocketId } = rooms.resume(roomCode, playerId, token, socket.id);
      if (replacedSocketId) endSeat(replacedSocketId, room, "replaced");
      const seat = takeSeat(room, player);
      tables.connectionChanged(room, player.id);
      socket.emit("table:state", tables.stateFor(room, player.id));
      return seat;
    });
  });

  socket.on("room:leave", (ack) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      rooms.leave(room, player.id);
      tables.leave(room, player.id);
      socket.leave(room.code);
      broadcast(room);
      return null;
    });
  });

  socket.on("host:kick", (playerId, ack) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      const kicked = rooms.kick(room, player.id, playerId);
      tables.leave(room, kicked.id);
      if (kicked.socketId) endSeat(kicked.socketId, room, "kicked");
      broadcast(room);
      return null;
    });
  });

  socket.on("host:addBot", (ack) => {
    reply(ack, () => {
      const { room } = requireHost();
      rooms.addBot(room);
      broadcast(room);
      return null;
    });
  });

  socket.on("host:start", (mode, ack) => {
    reply(ack, () => {
      const { room } = requireHost();
      if (isPlaying(room)) throw new PlayerError("A game is already running.");

      const ready = room.players.filter(isHere);
      if (mode === "tournament") {
        if (ready.length < MIN_TOURNAMENT) {
          throw new PlayerError(`A tournament needs ${MIN_TOURNAMENT} connected players.`);
        }
        tournaments.start(room, ready);
        return null;
      }
      if (ready.length < MIN_TABLE) throw new PlayerError("You need two connected players.");
      if (ready.length > MAX_TABLE) throw new PlayerError(`One table seats up to ${MAX_TABLE}.`);
      room.tournament = null;
      tables.start(room, ready);
      broadcast(room);
      return null;
    });
  });

  socket.on("host:reset", (ack) => {
    reply(ack, () => {
      const { room } = requireHost();
      room.tournament = null;
      tables.stopAll(room);
      broadcast(room);
      return null;
    });
  });

  /** For the moves a seated player makes at their table. */
  const atTable = (ack: unknown, act: (table: TableRunner, playerId: string) => void) => {
    reply(ack, () => {
      const { room, player } = requireSeat();
      const table = tables.tableOf(room, player.id);
      if (!table) throw new PlayerError("You're not in a game.");
      act(table, player.id);
      return null;
    });
  };

  socket.on("table:play", (move, ack) => atTable(ack, (table, me) => table.play(me, parseMove(move))));
  socket.on("table:draw", (ack) => atTable(ack, (table, me) => table.draw(me)));
  socket.on("table:keep", (ack) => atTable(ack, (table, me) => table.keep(me)));
  socket.on("table:call", (ack) => atTable(ack, (table, me) => table.call(me)));
  socket.on("table:catch", (playerId, ack) => atTable(ack, (table, me) => table.catch(me, playerId)));

  // No reply: the next table:state is the answer.
  socket.on("duel:tap", (value) => {
    const seat = currentSeat();
    const tap = parseTap(value);
    if (seat && tap) tables.tableOf(seat.room, seat.player.id)?.tap(seat.player.id, tap);
  });

  socket.on("disconnect", () => {
    const seat = currentSeat();
    if (!seat) return;
    const { room, player } = seat;
    rooms.disconnect(room, player);
    tables.connectionChanged(room, player.id);
    broadcast(room);

    // Gone too long: they forfeit their game but stay in the room.
    const { offlineSince } = player;
    const giveUp = () => {
      // A different time means they came back, even if they've dropped again since.
      if (player.offlineSince !== offlineSince) return;
      tables.leave(room, player.id);
      rooms.replaceAbsentHost(room);
      broadcast(room);
    };
    setTimeout(giveUp, awayLimitMs).unref();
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
    if (!(error instanceof PlayerError)) console.error(error);
    const message = error instanceof PlayerError ? error.message : "Something went wrong. Try again.";
    result = { ok: false, error: message };
  }
  respond(result);
}
