import { MAX_TABLE, type TournamentState, type TournamentTable } from "../../../shared/events.ts";

/**
 * Tournament rules, as pure functions. Every round splits the players into
 * tables, and only the winner of each table goes on to the next round. The
 * round with a single table is the final.
 */

/**
 * Deals players round-robin into tables, so sizes never differ by more than
 * one. The first round always has at least two tables, otherwise a small team's
 * tournament would be just one game.
 */
export function splitIntoTables(playerIds: string[], isFirstRound: boolean): string[][] {
  const count = Math.max(isFirstRound ? 2 : 1, Math.ceil(playerIds.length / MAX_TABLE));
  const tables = Array.from({ length: count }, (): string[] => []);
  playerIds.forEach((id, i) => tables[i % count]!.push(id));
  return tables;
}

export function addRound(
  tournament: TournamentState,
  tables: Pick<TournamentTable, "id" | "playerIds">[],
): TournamentState {
  const round = tables.map(({ id, playerIds }) => ({ id, playerIds, winnerId: null }));
  return { ...tournament, rounds: [...tournament.rounds, round] };
}

export function recordWinner(
  tournament: TournamentState,
  tableId: string,
  winnerId: string,
): TournamentState {
  const rounds = tournament.rounds.map((round) =>
    round.map((table) => (table.id === tableId ? { ...table, winnerId } : table)),
  );
  const last = rounds.at(-1);
  const isFinal = last?.length === 1 && last[0]!.id === tableId;
  return { rounds, championId: isFinal ? winnerId : tournament.championId };
}

/** The winners of the latest round, or null while any of its tables is still playing. */
export function roundWinners(tournament: TournamentState): string[] | null {
  const winners = (tournament.rounds.at(-1) ?? []).flatMap(({ winnerId }) => winnerId ?? []);
  return winners.length === tournament.rounds.at(-1)?.length ? winners : null;
}
