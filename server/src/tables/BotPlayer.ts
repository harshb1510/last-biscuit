import { randomInt } from "node:crypto";
import { chooseMove } from "../engine/bot.ts";
import type { TableRunner } from "./TableRunner.ts";

/** [shortest, longest] wait in ms. Human-like, so a bot can be beaten. */
const TURN_DELAY = [1_000, 2_200] as const;
const TAP_DELAY = [260, 520] as const;
/** Sometimes longer than the head start, so bots can be caught too. */
const CALL_DELAY = [800, 3_800] as const;
const CATCH_DELAY = [1_500, 3_500] as const;

type Kind = "turn" | "tap" | "call" | "catch";

/**
 * Plays one seat at a table, through the same methods a phone uses. After
 * every change it looks at the table and plans what to do next.
 */
export class BotPlayer {
  readonly #id: string;
  readonly #table: TableRunner;
  readonly #plans = new Map<Kind, { reason: string; timer: NodeJS.Timeout }>();

  constructor(id: string, table: TableRunner) {
    this.#id = id;
    this.#table = table;
  }

  update() {
    const { players, turnId, turnNumber, drawnId, duel, winnerId } = this.#table.viewFor(this.#id);
    const me = players.find(({ id }) => id === this.#id);
    if (!me || winnerId) return this.stop();

    const myTurn = turnId === this.#id && !duel;
    this.#plan("turn", myTurn && `${turnNumber}/${drawnId}`, TURN_DELAY, () => this.#takeTurn());

    const mustTap = duel?.phase.name === "go" && duel.playerIds.includes(this.#id);
    this.#plan("tap", mustTap && duel.id, TAP_DELAY, () => {
      if (duel) this.#table.tap(this.#id, { duelId: duel.id, sawGo: true });
    });

    const mustCall = (me.call === "due" || me.call === "overdue") && !duel;
    this.#plan("call", mustCall && "mine", CALL_DELAY, () => this.#table.call(this.#id));

    const target = players.find(({ id, call }) => id !== this.#id && call === "overdue");
    this.#plan("catch", !duel && target?.id, CATCH_DELAY, () => {
      if (target) this.#table.catch(this.#id, target.id);
    });
  }

  stop() {
    this.#plans.forEach(({ timer }) => clearTimeout(timer));
    this.#plans.clear();
  }

  #takeTurn() {
    const view = this.#table.viewFor(this.#id);
    const move = chooseMove(view, this.#id);
    if (move) this.#table.play(this.#id, move);
    else this.#table.draw(this.#id);
  }

  /** Acts once per reason. If the reason goes away or changes first, the plan is dropped. */
  #plan(
    kind: Kind,
    reason: string | false | undefined,
    [shortest, longest]: readonly [number, number],
    act: () => void,
  ) {
    const current = this.#plans.get(kind);
    if (current?.reason === reason) return;
    clearTimeout(current?.timer);
    this.#plans.delete(kind);
    if (!reason) return;

    const run = () => {
      try {
        act();
      } catch (error) {
        // An error in a timer would stop the server, and every room with it.
        console.error(error);
      }
    };
    this.#plans.set(kind, { reason, timer: setTimeout(run, randomInt(shortest, longest + 1)) });
  }
}
