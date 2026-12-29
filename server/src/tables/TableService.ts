import type { TableState } from "../../../shared/events.ts";
import type { Player, Room } from "../rooms/RoomManager.ts";
import { TableRunner } from "./TableRunner.ts";

interface Hooks {
  roundTrip: (socketId: string) => number;
  sendTable: (socketId: string, table: TableState) => void;
  roomChanged: (room: Room) => void;
}

/**
 * Starts tables and connects them to their room. Runners hold live timers, so
 * they are kept here, and the room itself only stores a plain summary.
 */
export class TableService {
  readonly #runners = new Map<string, TableRunner>();
  readonly #hooks: Hooks;

  constructor(hooks: Hooks) {
    this.#hooks = hooks;
  }

  start(room: Room, players: Player[]) {
    // Looked up every time: a reconnected player has a new socket.
    const socketOf = (playerId: string) =>
      room.players.find((player) => player.id === playerId)?.socketId ?? null;

    // Copies only the public fields, so tokens never reach a table.
    const members = players.map(({ id, name, avatar }) => ({ id, name, avatar }));
    const runner = new TableRunner(members, {
      isConnected: (playerId) => socketOf(playerId) !== null,
      roundTrip: (playerId) => {
        const socketId = socketOf(playerId);
        return socketId ? this.#hooks.roundTrip(socketId) : 0;
      },
      onChange: (table) => {
        for (const playerId of table.playerIds) {
          const socketId = socketOf(playerId);
          if (socketId) this.#hooks.sendTable(socketId, table.viewFor(playerId));
        }
        if (table.winnerId) this.#finish(room, table, table.winnerId);
      },
    });

    this.#runners.set(runner.id, runner);
    room.tables.push({ id: runner.id, playerIds: runner.playerIds });
    this.#hooks.roomChanged(room);
    runner.start();
  }

  tableOf(room: Room, playerId: string): TableRunner | null {
    const table = room.tables.find(({ playerIds }) => playerIds.includes(playerId));
    return (table && this.#runners.get(table.id)) ?? null;
  }

  stateFor(room: Room, playerId: string): TableState | null {
    return this.tableOf(room, playerId)?.viewFor(playerId) ?? null;
  }

  connectionChanged(room: Room, playerId: string) {
    this.tableOf(room, playerId)?.connectionChanged(playerId);
  }

  leave(room: Room, playerId: string) {
    const runner = this.tableOf(room, playerId);
    const table = room.tables.find(({ id }) => id === runner?.id);
    if (!runner || !table) return;
    table.playerIds = table.playerIds.filter((id) => id !== playerId);
    runner.leave(playerId);
  }

  #finish(room: Room, table: TableRunner, winnerId: string) {
    this.#runners.delete(table.id);
    room.tables = room.tables.filter(({ id }) => id !== table.id);
    const winner = room.players.find(({ id }) => id === winnerId);
    if (winner) winner.wins += 1;
    this.#hooks.roomChanged(room);
  }
}
