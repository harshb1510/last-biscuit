import type { TableState } from "../../../shared/events.ts";
import { isHere, type Player, type Room } from "../rooms/RoomManager.ts";
import { BotPlayer } from "./BotPlayer.ts";
import { TableRunner } from "./TableRunner.ts";

type OnWin = (tableId: string, winnerId: string) => void;

interface Hooks {
  roundTrip: (socketId: string) => number;
  sendTable: (socketId: string, table: TableState | null) => void;
  /** Shows a table on the room's big screens. */
  showTable: (room: Room, table: TableState) => void;
  roomChanged: (room: Room) => void;
}

/**
 * Starts tables and connects them to their room. Runners hold live timers, so
 * they are kept here, and the room itself only stores a plain summary.
 */
export class TableService {
  readonly #runners = new Map<string, TableRunner>();
  readonly #bots = new Map<string, BotPlayer[]>();
  readonly #hooks: Hooks;

  constructor(hooks: Hooks) {
    this.#hooks = hooks;
  }

  /** Returns the table's id. The caller tells the room, once it has set up everything. */
  start(room: Room, players: Player[], onWin?: OnWin): string {
    // Looked up every time: a reconnected player has a new socket.
    const playerOf = (playerId: string) => room.players.find(({ id }) => id === playerId);
    const socketOf = (playerId: string) => playerOf(playerId)?.socketId ?? null;

    // Copies only the public fields, so tokens never reach a table.
    const members = players.map(({ id, name, avatar }) => ({ id, name, avatar }));
    const runner = new TableRunner(members, {
      isConnected: (playerId) => {
        const player = playerOf(playerId);
        return player !== undefined && isHere(player);
      },
      roundTrip: (playerId) => {
        const socketId = socketOf(playerId);
        return socketId ? this.#hooks.roundTrip(socketId) : 0;
      },
      onChange: (table) => {
        for (const playerId of table.playerIds) {
          const socketId = socketOf(playerId);
          if (socketId) this.#hooks.sendTable(socketId, table.viewFor(playerId));
        }
        this.#hooks.showTable(room, table.publicView());
        for (const bot of bots) bot.update();
        if (table.winnerId) this.#finish(room, table, table.winnerId, onWin);
      },
    });

    const bots = players.filter(({ isBot }) => isBot).map(({ id }) => new BotPlayer(id, runner));

    this.#runners.set(runner.id, runner);
    this.#bots.set(runner.id, bots);
    room.tables.push({ id: runner.id, playerIds: runner.playerIds });
    runner.start();
    return runner.id;
  }

  /** Stops every table in the room, with no winners. */
  stopAll(room: Room) {
    for (const table of room.tables) {
      this.#runners.get(table.id)?.stop();
      this.#bots.get(table.id)?.forEach((bot) => bot.stop());
      this.#forget(table.id);
    }
    room.tables = [];
    for (const { socketId } of room.players) if (socketId) this.#hooks.sendTable(socketId, null);
  }

  tableOf(room: Room, playerId: string): TableRunner | null {
    const table = room.tables.find(({ playerIds }) => playerIds.includes(playerId));
    return (table && this.#runners.get(table.id)) ?? null;
  }

  stateFor(room: Room, playerId: string): TableState | null {
    return this.tableOf(room, playerId)?.viewFor(playerId) ?? null;
  }

  publicViews(room: Room): TableState[] {
    return room.tables.flatMap(({ id }) => this.#runners.get(id)?.publicView() ?? []);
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

  #finish(room: Room, table: TableRunner, winnerId: string, onWin?: OnWin) {
    this.#forget(table.id);
    room.tables = room.tables.filter(({ id }) => id !== table.id);
    const winner = room.players.find(({ id }) => id === winnerId);
    if (winner) winner.wins += 1;
    onWin?.(table.id, winnerId);
    this.#hooks.roomChanged(room);
  }

  #forget(tableId: string) {
    this.#runners.delete(tableId);
    this.#bots.delete(tableId);
  }
}
