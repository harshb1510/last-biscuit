import {
  type Biscuit,
  type CallStatus,
  type Face,
  FLAVOURS,
  type Flavour,
  type Move,
  type TableEvent,
} from "../../../shared/events.ts";
import { PlayerError } from "../PlayerError.ts";

/**
 * The rules of the table. Pure functions: each takes a game and returns a new
 * one, or throws a PlayerError if the move isn't allowed. There is no clock
 * here, and randomness comes in as `shuffle`, so tests can control both.
 */

export const HAND_SIZE = 5;
export const PENALTY = 2;

const NUMBERS: Face[] = ["1", "2", "3", "4", "5", "6", "7", "8"];
/** Per flavour. */
const PER_FLAVOUR: Face[] = [
  ...NUMBERS,
  ...NUMBERS,
  ...(["skip", "skip", "reverse", "plus2", "plus2", "duel", "duel"] as const),
];
const WILDS = 4;
export const TIN_SIZE = FLAVOURS.length * PER_FLAVOUR.length + WILDS;

export type Shuffle = <T>(items: T[]) => T[];

export interface Seat {
  id: string;
  hand: Biscuit[];
  call: CallStatus;
}

export interface Game {
  seats: Seat[];
  /** Face-down biscuits to draw from. */
  tin: Biscuit[];
  /** Played biscuits. The last one is on top. */
  pile: Biscuit[];
  flavour: Flavour;
  direction: 1 | -1;
  turnId: string;
  turnNumber: number;
  /** Set after drawing a playable biscuit: it's that one or nothing. */
  drawnId: number | null;
  /** While set, the game waits for this duel to be settled. */
  duel: { from: string; to: string } | null;
  event: TableEvent;
  winnerId: string | null;
}

export function deal(playerIds: string[], shuffle: Shuffle): Game {
  const tin = shuffle(fullTin());
  const seats = playerIds.map((id): Seat => ({ id, hand: tin.splice(0, HAND_SIZE), call: "none" }));

  // Start on a plain number, so nobody is hit by an effect before playing.
  const start = tin.findIndex((biscuit) => NUMBERS.includes(biscuit.face));
  const top = tin.splice(start, 1)[0]!;

  return {
    seats,
    tin,
    pile: [top],
    flavour: top.flavour!,
    direction: 1,
    turnId: shuffle(playerIds)[0]!,
    turnNumber: 1,
    drawnId: null,
    duel: null,
    event: { type: "start" },
    winnerId: null,
  };
}

function fullTin(): Biscuit[] {
  const kinds: Omit<Biscuit, "id">[] = [
    ...FLAVOURS.flatMap((flavour) => PER_FLAVOUR.map((face) => ({ flavour, face }))),
    ...Array.from({ length: WILDS }, () => ({ flavour: null, face: "wild" as const })),
  ];
  return kinds.map((kind, id) => ({ id, ...kind }));
}

export const topOf = (game: Game): Biscuit => game.pile.at(-1)!;

export function playableIds(game: Game, playerId: string): number[] {
  if (game.turnId !== playerId || game.duel || game.winnerId) return [];
  return seatOf(game, playerId)
    .hand.filter((biscuit) => (game.drawnId === null || biscuit.id === game.drawnId) && matches(game, biscuit))
    .map((biscuit) => biscuit.id);
}

function matches(game: Game, biscuit: Biscuit) {
  return (
    biscuit.flavour === null ||
    biscuit.flavour === game.flavour ||
    biscuit.face === topOf(game).face
  );
}

export function play(current: Game, playerId: string, move: Move, shuffle: Shuffle): Game {
  const game = structuredClone(current);
  const seat = requireTurn(game, playerId);
  const biscuit = seat.hand.find(({ id }) => id === move.biscuitId);
  if (!biscuit) throw new PlayerError("You don't have that biscuit.");
  if (!playableIds(game, playerId).includes(biscuit.id)) {
    throw new PlayerError("That biscuit doesn't match the pile.");
  }

  const flavour = biscuit.flavour ?? move.flavour;
  if (!flavour) throw new PlayerError("Choose a flavour.");
  const rival = game.seats.find(({ id }) => id === move.targetId && id !== playerId);
  if (biscuit.face === "duel" && !rival) throw new PlayerError("Choose who to duel.");

  seat.hand = seat.hand.filter(({ id }) => id !== biscuit.id);
  seat.call = seat.hand.length === 1 ? "due" : "none";
  game.pile.push(biscuit);
  game.flavour = flavour;
  game.event = { type: "play", playerId, biscuit, targetId: null };

  // An empty plate wins on the spot, whatever the last biscuit does.
  if (seat.hand.length === 0) {
    game.winnerId = playerId;
    return game;
  }

  const nextId = neighbour(game, playerId);
  switch (biscuit.face) {
    case "skip":
      game.event.targetId = nextId;
      return passTurn(game, nextId);
    case "plus2":
      game.event.targetId = nextId;
      give(game, seatOf(game, nextId), 2, shuffle);
      return passTurn(game, nextId);
    case "reverse":
      game.direction = game.direction === 1 ? -1 : 1;
      // With two players, reversing would change nothing, so it's another go.
      return game.seats.length === 2 ? passTurn(game, nextId) : passTurn(game, playerId);
    case "duel":
      game.event.targetId = rival!.id;
      game.duel = { from: playerId, to: rival!.id };
      return game;
    default:
      return passTurn(game, playerId);
  }
}

/** Draws one. If it can be played the turn continues, otherwise it ends. */
export function draw(current: Game, playerId: string, shuffle: Shuffle): Game {
  const game = structuredClone(current);
  const seat = requireTurn(game, playerId);
  if (game.drawnId !== null) throw new PlayerError("You've already drawn. Play it or keep it.");

  const [drawn] = give(game, seat, 1, shuffle);
  game.event = { type: "draw", playerId };
  if (!drawn || !matches(game, drawn)) return passTurn(game, playerId);
  game.drawnId = drawn.id;
  return game;
}

export function keep(current: Game, playerId: string): Game {
  const game = structuredClone(current);
  requireTurn(game, playerId);
  if (game.drawnId === null) throw new PlayerError("Draw a biscuit first.");
  return passTurn(game, playerId);
}

export function call(current: Game, playerId: string): Game {
  const game = structuredClone(current);
  const seat = seatOf(game, playerId);
  if (seat.call !== "due" && seat.call !== "overdue") throw new PlayerError("Nothing to call.");
  seat.call = "called";
  game.event = { type: "call", playerId };
  return game;
}

/** The head start is over: from now on this player can be caught. */
export function markOverdue(current: Game, playerId: string): Game {
  const game = structuredClone(current);
  const seat = game.seats.find(({ id }) => id === playerId);
  if (seat?.call === "due") seat.call = "overdue";
  return game;
}

export function catchOut(current: Game, playerId: string, targetId: string, shuffle: Shuffle): Game {
  const game = structuredClone(current);
  const target = game.seats.find(({ id }) => id === targetId);
  if (game.winnerId || playerId === targetId || target?.call !== "overdue") {
    throw new PlayerError("Too late, they're safe.");
  }
  give(game, target, PENALTY, shuffle);
  game.event = { type: "catch", playerId, targetId };
  return game;
}

/** One loser takes the full penalty. If both slept through it, they take one each. */
export function settleDuel(current: Game, loserIds: string[], shuffle: Shuffle): Game {
  const game = structuredClone(current);
  if (!game.duel) return game;
  for (const id of loserIds) {
    give(game, seatOf(game, id), loserIds.length === 1 ? PENALTY : 1, shuffle);
  }
  const { from } = game.duel;
  game.duel = null;
  game.event = { type: "duel", loserIds };
  return passTurn(game, from);
}

/** Someone left for good. Their biscuits go back in the tin. */
export function removeSeat(current: Game, playerId: string, name: string): Game {
  const game = structuredClone(current);
  const seat = seatOf(game, playerId);
  const affectsTurn =
    game.turnId === playerId || game.duel?.from === playerId || game.duel?.to === playerId;

  if (affectsTurn) {
    // If only the challenged player left, the challenger's turn still ends.
    passTurn(game, game.turnId);
    if (game.turnId === playerId) passTurn(game, playerId);
    game.duel = null;
  }
  game.tin.unshift(...seat.hand);
  game.seats = game.seats.filter(({ id }) => id !== playerId);
  game.event = { type: "leave", name };
  if (game.seats.length === 1) game.winnerId = game.seats[0]!.id;
  return game;
}

/** Time's up: the fewest biscuits wins, and a tie goes to whoever would play sooner. */
export function endEarly(current: Game): Game {
  const game = structuredClone(current);
  let best = seatOf(game, game.turnId);
  let id = game.turnId;
  for (let i = 1; i < game.seats.length; i++) {
    id = neighbour(game, id);
    const seat = seatOf(game, id);
    if (seat.hand.length < best.hand.length) best = seat;
  }
  game.duel = null;
  game.winnerId = best.id;
  return game;
}

// The helpers below change the game they are given. They are only ever handed
// the fresh copy made by the functions above.

function seatOf(game: Game, playerId: string): Seat {
  const seat = game.seats.find(({ id }) => id === playerId);
  if (!seat) throw new PlayerError("You're not at this table.");
  return seat;
}

function requireTurn(game: Game, playerId: string): Seat {
  const seat = seatOf(game, playerId);
  if (game.winnerId) throw new PlayerError("This game is over.");
  if (game.duel) throw new PlayerError("Wait for the duel to finish.");
  if (game.turnId !== playerId) throw new PlayerError("It's not your turn.");
  return seat;
}

function neighbour(game: Game, playerId: string): string {
  const index = game.seats.findIndex(({ id }) => id === playerId);
  const { length } = game.seats;
  return game.seats[(index + game.direction + length) % length]!.id;
}

/** Hands the turn to whoever sits after `afterId`. */
function passTurn(game: Game, afterId: string): Game {
  game.turnId = neighbour(game, afterId);
  game.turnNumber += 1;
  game.drawnId = null;
  return game;
}

function give(game: Game, seat: Seat, count: number, shuffle: Shuffle): Biscuit[] {
  if (game.tin.length < count) {
    // The tin is running out: everything under the top biscuit goes back in.
    game.tin.unshift(...shuffle(game.pile.splice(0, game.pile.length - 1)));
  }
  // Can be fewer than asked for if the players hold nearly everything.
  const given = game.tin.splice(-count, count);
  seat.hand.push(...given);
  if (seat.hand.length !== 1) seat.call = "none";
  return given;
}
