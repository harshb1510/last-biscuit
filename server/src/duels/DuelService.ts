import type { DuelPlayer, DuelState, Tap } from "../../../shared/events.ts";
import type { Player, Room } from "../rooms/RoomManager.ts";
import { DuelRunner } from "./DuelRunner.ts";

interface Hooks {
  roundTrip: (socketId: string) => number;
  sendDuel: (socketId: string, duel: DuelState) => void;
  roomChanged: (room: Room) => void;
}

/**
 * Starts duels and connects them to their room. Runners hold live timers, so
 * they are kept here, and the room itself only stores a plain summary.
 */
export class DuelService {
  readonly #runners = new Map<string, DuelRunner>();
  readonly #hooks: Hooks;

  constructor(hooks: Hooks) {
    this.#hooks = hooks;
  }

  start(room: Room, first: Player, second: Player) {
    // Looked up every time: a reconnected player has a new socket.
    const socketOf = (playerId: string) =>
      room.players.find((player) => player.id === playerId)?.socketId ?? null;

    const runner = new DuelRunner([toDuelPlayer(first), toDuelPlayer(second)], {
      roundTrip: (playerId) => {
        const socketId = socketOf(playerId);
        return socketId ? this.#hooks.roundTrip(socketId) : 0;
      },
      onChange: (duel) => {
        for (const player of duel.players) {
          const socketId = socketOf(player.id);
          if (socketId) this.#hooks.sendDuel(socketId, duel.state);
        }
        this.#updateSummary(room, duel);
      },
    });

    this.#runners.set(runner.id, runner);
    room.matches.push({ id: runner.id, playerIds: [first.id, second.id], points: [0, 0] });
    this.#hooks.roomChanged(room);
    runner.start();
  }

  stateFor(room: Room, playerId: string): DuelState | null {
    return this.#runnerFor(room, playerId)?.state ?? null;
  }

  tap(room: Room, playerId: string, tap: Tap) {
    const runner = this.#runnerFor(room, playerId);
    if (runner?.id === tap.duelId) runner.tap(playerId, tap);
  }

  forfeit(room: Room, playerId: string) {
    this.#runnerFor(room, playerId)?.forfeit(playerId);
  }

  #runnerFor(room: Room, playerId: string) {
    const match = room.matches.find(({ playerIds }) => playerIds.includes(playerId));
    return match && this.#runners.get(match.id);
  }

  /** The rest of the room only hears about results, not every phase change. */
  #updateSummary(room: Room, duel: DuelRunner) {
    if (duel.finished) {
      this.#runners.delete(duel.id);
      room.matches = room.matches.filter((match) => match.id !== duel.id);
      this.#hooks.roomChanged(room);
    } else if (duel.state.phase.name === "roundOver") {
      const match = room.matches.find(({ id }) => id === duel.id);
      if (match) match.points = duel.state.points;
      this.#hooks.roomChanged(room);
    }
  }
}

/** Copies only the public fields, so the token stays out of duel messages. */
function toDuelPlayer({ id, name, avatar }: Player): DuelPlayer {
  return { id, name, avatar };
}
