import { randomInt, randomUUID } from "node:crypto";
import {
  AVATARS,
  CODE_LENGTH,
  type Profile,
  type RoomState,
  type TableSummary,
  type TournamentState,
} from "../../../shared/events.ts";
import { PlayerError } from "../PlayerError.ts";

/** Consonants only: no O/0 or I/1 mix-ups, and no accidental words. */
const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
export const MAX_PLAYERS = 64;
const BOT_NAMES = ["Rusk", "Wafer", "Scone", "Cookie", "Cracker", "Toast", "Crumpet"];
export const EMPTY_ROOM_TTL_MS = 10 * 60_000;

export interface Player extends Profile {
  id: string;
  /** Secret. Must never be sent to anyone but this player. */
  token: string;
  /** The connection currently holding this seat, or null while offline. */
  socketId: string | null;
  /** When the connection dropped, or null while online. */
  offlineSince: number | null;
  wins: number;
  /** Played by the server. A bot never has a connection. */
  isBot: boolean;
}

/** Whether this player can take part right now. */
export const isHere = (player: Player) => player.isBot || player.socketId !== null;

/** Plain data with no sockets or timers inside, so it could be stored in Redis. */
export interface Room {
  code: string;
  hostId: string;
  players: Player[];
  tables: TableSummary[];
  tournament: TournamentState | null;
  /** When the last connected player dropped, or null if anyone is here. */
  emptySince: number | null;
}

/** Owns every room on this server. Knows nothing about sockets beyond their ids. */
export class RoomManager {
  readonly #rooms = new Map<string, Room>();

  create(profile: Profile, socketId: string) {
    const player = newPlayer(profile, socketId);
    const room: Room = {
      code: this.#unusedCode(),
      hostId: player.id,
      players: [player],
      tables: [],
      tournament: null,
      emptySince: null,
    };
    this.#rooms.set(room.code, room);
    return { room, player };
  }

  /** The room with this code, for people who aren't in it yet. */
  find(code: string): Room {
    const room = this.#rooms.get(code);
    if (!room) throw new PlayerError(`There's no room ${code}. Check the code with your host.`);
    return room;
  }

  join(code: string, profile: Profile, socketId: string) {
    const room = this.find(code);
    if (room.players.length >= MAX_PLAYERS) throw new PlayerError("This room is full.");

    const wanted = profile.name.toLowerCase();
    if (room.players.some((player) => player.name.toLowerCase() === wanted)) {
      throw new PlayerError(`Someone here is already called ${profile.name}. Try adding an initial.`);
    }

    const player = newPlayer(profile, socketId);
    room.players.push(player);
    room.emptySince = null;
    return { room, player };
  }

  addBot(room: Room) {
    if (room.players.length >= MAX_PLAYERS) throw new PlayerError("This room is full.");
    const taken = room.players.map(({ name }) => name.toLowerCase());
    const name = BOT_NAMES.map((bot) => `${bot} (bot)`).find((bot) => !taken.includes(bot.toLowerCase()));
    if (!name) throw new PlayerError("That's all the bots there are.");
    const avatar = AVATARS.find((free) => room.players.every((p) => p.avatar !== free)) ?? AVATARS[0]!;
    room.players.push({ ...newPlayer({ name, avatar }, null), isBot: true });
  }

  /** Gives a returning player their old seat, if they can prove it is theirs. */
  resume(code: string, playerId: string, token: string, socketId: string) {
    const room = this.#rooms.get(code);
    if (!room) throw new PlayerError("That room has closed.");

    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot || player.token !== token) throw new PlayerError("You're no longer in that room.");

    const replacedSocketId = player.socketId === socketId ? null : player.socketId;
    player.socketId = socketId;
    player.offlineSince = null;
    room.emptySince = null;
    return { room, player, replacedSocketId };
  }

  /** The seat this exact connection holds, or null if it lost it or never had one. */
  seatOf(code: string, playerId: string, socketId: string) {
    const room = this.#rooms.get(code);
    const player = room?.players.find((p) => p.id === playerId);
    return room && player?.socketId === socketId ? { room, player } : null;
  }

  /** Removes a player for good, handing over the host role if needed. */
  leave(room: Room, playerId: string) {
    room.players = room.players.filter((player) => player.id !== playerId);

    // Bots can't host, and a room with nobody but bots has no purpose.
    const people = room.players.filter((player) => !player.isBot);
    const nextHost = people.find((player) => player.socketId) ?? people[0];
    if (!nextHost) {
      this.#rooms.delete(room.code);
      return;
    }
    if (room.hostId === playerId) room.hostId = nextHost.id;
    markIfEmpty(room);
  }

  kick(room: Room, requestedBy: string, playerId: string): Player {
    if (room.hostId !== requestedBy) throw new PlayerError("Only the host can remove players.");
    if (requestedBy === playerId) throw new PlayerError("You can't remove yourself. Leave instead.");

    const target = room.players.find((player) => player.id === playerId);
    if (!target) throw new PlayerError("That player has already left.");
    this.leave(room, playerId);
    return target;
  }

  /** The connection dropped. The seat stays, so the player can resume it. */
  disconnect(room: Room, player: Player) {
    player.socketId = null;
    player.offlineSince = Date.now();
    markIfEmpty(room);
  }

  /** Only a host can start games, so an absent one passes the role to someone who is here. */
  replaceAbsentHost(room: Room) {
    const host = room.players.find(({ id }) => id === room.hostId);
    const nextHost = room.players.find(({ socketId }) => socketId !== null);
    if (host?.socketId === null && nextHost) room.hostId = nextHost.id;
  }

  /** Forgets rooms that everyone has abandoned, so memory can't grow forever. */
  sweep(now = Date.now()) {
    for (const room of this.#rooms.values()) {
      if (room.emptySince !== null && now - room.emptySince >= EMPTY_ROOM_TTL_MS) {
        this.#rooms.delete(room.code);
      }
    }
  }

  #unusedCode(): string {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    } while (this.#rooms.has(code));
    return code;
  }
}

/** The public view of a room. Fields are listed one by one so a token can't slip out. */
export function toRoomState(room: Room): RoomState {
  return {
    code: room.code,
    hostId: room.hostId,
    tables: room.tables,
    tournament: room.tournament,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      connected: isHere(player),
      wins: player.wins,
    })),
  };
}

function newPlayer(profile: Profile, socketId: string | null): Player {
  return { ...profile, id: randomUUID(), token: randomUUID(), socketId, offlineSince: null, wins: 0, isBot: false };
}

function markIfEmpty(room: Room) {
  if (room.players.every((player) => player.socketId === null)) room.emptySince = Date.now();
}
