import { describe, expect, test } from "vitest";
import type { Biscuit, Face, Flavour, Move } from "../../shared/events.ts";
import {
  call,
  catchOut,
  deal,
  draw,
  endEarly,
  type Game,
  HAND_SIZE,
  keep,
  markOverdue,
  play,
  playableIds,
  removeSeat,
  settleDuel,
  TIN_SIZE,
} from "../src/engine/table.ts";

const noShuffle = <T>(items: T[]) => [...items];

let nextId = 1000;
const b = (flavour: Flavour | null, face: Face): Biscuit => ({ id: nextId++, flavour, face });

/** A game with chosen hands. Player "a" goes first and a ginger 3 is on top. */
function gameWith(hands: Record<string, Biscuit[]>, extra: Partial<Game> = {}): Game {
  return {
    seats: Object.entries(hands).map(([id, hand]) => ({ id, hand, call: "none" })),
    tin: Array.from({ length: 20 }, () => b("mint", "8")),
    pile: [b("ginger", "3")],
    flavour: "ginger",
    direction: 1,
    turnId: "a",
    turnNumber: 1,
    drawnId: null,
    duel: null,
    event: { type: "start" },
    winnerId: null,
    ...extra,
  };
}

const spare = () => [b("cocoa", "1"), b("cocoa", "1"), b("cocoa", "1")];
const move = (biscuit: Biscuit, extra: Partial<Move> = {}): Move => ({
  biscuitId: biscuit.id,
  flavour: null,
  targetId: null,
  ...extra,
});
const seat = (game: Game, id: string) => game.seats.find((s) => s.id === id)!;
const count = (game: Game, id: string) => seat(game, id).hand.length;

test("dealing gives everyone a hand and starts on a plain number", () => {
  const game = deal(["a", "b", "c"], noShuffle);
  expect(game.seats.map(({ hand }) => hand.length)).toEqual([HAND_SIZE, HAND_SIZE, HAND_SIZE]);
  expect(game.pile[0]!.face).toMatch(/^[1-8]$/);
  expect(game.tin).toHaveLength(TIN_SIZE - 3 * HAND_SIZE - 1);
});

describe("matching", () => {
  const sameFlavour = b("ginger", "7");
  const sameNumber = b("berry", "3");
  const wild = b(null, "wild");
  const neither = b("berry", "5");
  const game = gameWith({ a: [sameFlavour, sameNumber, wild, neither], b: spare() });

  test("flavour, number or wild can be played, and only on your turn", () => {
    expect(playableIds(game, "a")).toEqual([sameFlavour.id, sameNumber.id, wild.id]);
    expect(playableIds(game, "b")).toEqual([]);
    expect(() => play(game, "a", move(neither), noShuffle)).toThrow("doesn't match");
    expect(() => play(game, "b", move(seat(game, "b").hand[0]!), noShuffle)).toThrow("not your turn");
    expect(() => play(game, "a", move(b("ginger", "1")), noShuffle)).toThrow("don't have");
  });

  test("a wild needs a flavour, which then has to be matched", () => {
    expect(() => play(game, "a", move(wild), noShuffle)).toThrow("Choose a flavour");
    expect(play(game, "a", move(wild, { flavour: "cocoa" }), noShuffle).flavour).toBe("cocoa");
  });

  test("a move never changes the game it was given", () => {
    const before = structuredClone(game);
    play(game, "a", move(sameFlavour), noShuffle);
    expect(game).toEqual(before);
  });
});

describe("action biscuits", () => {
  const playing = (face: Face, players: string[]) => {
    const biscuit = b("ginger", face);
    const hands = Object.fromEntries(players.map((id) => [id, spare()]));
    const game = gameWith({ ...hands, a: [biscuit, ...spare()] });
    return play(game, "a", move(biscuit, { targetId: "c" }), noShuffle);
  };

  test("skip jumps over the next player", () => {
    expect(playing("skip", ["a", "b", "c"]).turnId).toBe("c");
    expect(playing("skip", ["a", "b"]).turnId).toBe("a");
  });

  test("reverse changes direction, and is another go with two players", () => {
    expect(playing("reverse", ["a", "b", "c"]).turnId).toBe("c");
    expect(playing("reverse", ["a", "b"]).turnId).toBe("a");
  });

  test("plus2 makes the next player draw two and miss their turn", () => {
    const game = playing("plus2", ["a", "b", "c"]);
    expect(count(game, "b")).toBe(5);
    expect(game.turnId).toBe("c");
  });

  test("duel stops the table until it's settled, then the loser draws", () => {
    const game = playing("duel", ["a", "b", "c"]);
    expect(game.duel).toEqual({ from: "a", to: "c" });
    expect(() => draw(game, "a", noShuffle)).toThrow("Wait for the duel");

    const settled = settleDuel(game, ["c"], noShuffle);
    expect(count(settled, "c")).toBe(5);
    expect(settled.turnId).toBe("b");
    expect(settled.duel).toBeNull();

    const bothSlept = settleDuel(game, ["a", "c"], noShuffle);
    expect([count(bothSlept, "a"), count(bothSlept, "c")]).toEqual([4, 4]);
  });
});

describe("drawing", () => {
  test("an unplayable draw ends the turn", () => {
    const game = draw(gameWith({ a: spare(), b: spare() }), "a", noShuffle);
    expect(count(game, "a")).toBe(4);
    expect(game.turnId).toBe("b");
  });

  test("a playable draw may be played or kept, but nothing else may be played", () => {
    const drawn = b("ginger", "6");
    const other = b("ginger", "1");
    const start = gameWith({ a: [other, ...spare()], b: spare() }, { tin: [drawn] });
    const game = draw(start, "a", noShuffle);
    expect(playableIds(game, "a")).toEqual([drawn.id]);
    expect(() => draw(game, "a", noShuffle)).toThrow("already drawn");
    expect(play(game, "a", move(drawn), noShuffle).turnId).toBe("b");
    expect(keep(game, "a").turnId).toBe("b");
  });

  test("an empty tin is refilled from under the top biscuit", () => {
    const pile = [b("mint", "1"), b("mint", "2"), b("ginger", "3")];
    const game = draw(gameWith({ a: spare(), b: spare() }, { tin: [], pile }), "a", noShuffle);
    expect(game.pile).toEqual([pile[2]]);
    expect(game.tin).toHaveLength(1);
  });
});

describe("last biscuit", () => {
  const lastTwo = [b("ginger", "1"), b("ginger", "2")];
  const start = gameWith({ a: lastTwo, b: spare() });
  const down = play(start, "a", move(lastTwo[0]!), noShuffle);

  test("can be caught only once the head start is over", () => {
    expect(seat(down, "a").call).toBe("due");
    expect(() => catchOut(down, "b", "a", noShuffle)).toThrow("safe");
    expect(count(catchOut(markOverdue(down, "a"), "b", "a", noShuffle), "a")).toBe(3);
  });

  test("calling makes you safe, even if you were late", () => {
    const called = call(markOverdue(down, "a"), "a");
    expect(() => catchOut(called, "b", "a", noShuffle)).toThrow("safe");
  });

  test("emptying your plate wins, even with an action biscuit", () => {
    const duel = b("ginger", "duel");
    const game = play(gameWith({ a: [duel], b: spare() }), "a", move(duel, { targetId: "b" }), noShuffle);
    expect(game.winnerId).toBe("a");
    expect(game.duel).toBeNull();
  });
});

describe("leaving", () => {
  test("on your turn, play moves on and your biscuits go back in the tin", () => {
    const game = removeSeat(gameWith({ a: spare(), b: spare(), c: spare() }), "a", "Asha");
    expect(game.turnId).toBe("b");
    expect(game.tin).toHaveLength(23);
  });

  test("during a duel, the duel is dropped whichever side leaves", () => {
    const duelling = gameWith({ a: spare(), b: spare(), c: spare() }, { duel: { from: "a", to: "b" } });
    for (const leaver of ["a", "b"]) {
      const game = removeSeat(duelling, leaver, "X");
      expect(game.duel).toBeNull();
      expect(game.turnId).toBe(leaver === "a" ? "b" : "c");
    }
  });

  test("the last one left wins", () => {
    expect(removeSeat(gameWith({ a: spare(), b: spare() }), "a", "Asha").winnerId).toBe("b");
  });
});

test("when time runs out, the fewest biscuits wins", () => {
  expect(endEarly(gameWith({ a: spare(), b: [b("mint", "1")], c: spare() })).winnerId).toBe("b");
  expect(endEarly(gameWith({ a: spare(), b: spare() })).winnerId).toBe("a");
});

/** A small seeded generator, so a failure can be replayed exactly. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test("hundreds of random games all finish, and no biscuit is ever lost or copied", () => {
  const turns: number[] = [];
  for (let seed = 1; seed <= 300; seed++) {
    const random = seeded(seed);
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]!;
    const shuffle = <T>(items: T[]) =>
      items
        .map((item) => ({ item, key: random() }))
        .sort((x, y) => x.key - y.key)
        .map(({ item }) => item);

    let game = deal(["a", "b", "c", "d", "e", "f"].slice(0, 2 + (seed % 5)), shuffle);
    for (let step = 0; !game.winnerId; step++) {
      if (step > 5_000) throw new Error(`Game ${seed} never ended`);
      const { turnId } = game;
      const rivals = game.seats.map(({ id }) => id).filter((id) => id !== turnId);
      const choices = playableIds(game, turnId);
      if (game.duel) game = settleDuel(game, [pick([game.duel.from, game.duel.to])], shuffle);
      else if (choices.length > 0) {
        const options = { flavour: pick(["ginger", "cocoa", "berry", "mint"] as Flavour[]), targetId: pick(rivals) };
        game = play(game, turnId, { biscuitId: pick(choices), ...options }, shuffle);
      } else game = draw(game, turnId, shuffle);

      const ids = [...game.tin, ...game.pile, ...game.seats.flatMap(({ hand }) => hand)].map(({ id }) => id);
      if (ids.length !== TIN_SIZE || new Set(ids).size !== TIN_SIZE) throw new Error(`Game ${seed} lost a biscuit`);
    }
    turns.push(game.turnNumber);
  }
  turns.sort((x, y) => x - y);
  console.log(`turns per game: median ${turns[150]}, longest ${turns.at(-1)}`);
});
