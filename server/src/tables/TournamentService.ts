import { addRound, recordWinner, roundWinners, splitIntoTables } from "../engine/tournament.ts";
import type { Player, Room } from "../rooms/RoomManager.ts";
import { shuffle } from "./TableRunner.ts";
import type { TableService } from "./TableService.ts";

interface Options {
  tables: TableService;
  roomChanged: (room: Room) => void;
  /** Time to enjoy a result before the next round begins. */
  roundBreakMs: number;
  /** Winners who have been offline this long miss the next round. */
  awayLimitMs: number;
}

/**
 * Runs a tournament: starts each round's tables, waits for all their winners
 * and starts the next. The state itself is plain data on the room.
 */
export class TournamentService {
  readonly #options: Options;

  constructor(options: Options) {
    this.#options = options;
  }

  start(room: Room, players: Player[]) {
    room.tournament = { rounds: [], championId: null };
    this.#startRound(room, players);
  }

  #startRound(room: Room, players: Player[]) {
    if (!room.tournament) return;
    const byId = new Map(players.map((player) => [player.id, player]));
    const isFirstRound = room.tournament.rounds.length === 0;
    const groups = splitIntoTables(shuffle([...byId.keys()]), isFirstRound);

    const started = groups.map((playerIds) => {
      const members = playerIds.map((id) => byId.get(id)!);
      const id = this.#options.tables.start(room, members, (tableId, winnerId) =>
        this.#tableWon(room, tableId, winnerId),
      );
      return { id, playerIds };
    });
    room.tournament = addRound(room.tournament, started);
    this.#options.roomChanged(room);
  }

  #tableWon(room: Room, tableId: string, winnerId: string) {
    if (!room.tournament) return;
    const tournament = recordWinner(room.tournament, tableId, winnerId);
    room.tournament = tournament;
    if (tournament.championId || !roundWinners(tournament)) return;

    const nextRound = () => {
      // The host may have stopped this tournament, or even begun another.
      if (room.tournament === tournament) this.#advance(room);
    };
    setTimeout(nextRound, this.#options.roundBreakMs).unref();
  }

  #advance(room: Room) {
    const winnerIds = roundWinners(room.tournament!) ?? [];
    const cutoff = Date.now() - this.#options.awayLimitMs;
    const present = room.players.filter(
      ({ id, offlineSince }) =>
        winnerIds.includes(id) && (offlineSince === null || offlineSince > cutoff),
    );

    if (present.length > 1) {
      this.#startRound(room, present);
      return;
    }
    // With one winner left there's nobody to play, and with none, no tournament.
    const [champion] = present;
    room.tournament = champion ? { ...room.tournament!, championId: champion.id } : null;
    this.#options.roomChanged(room);
  }
}
