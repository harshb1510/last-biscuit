import { type Biscuit, FLAVOURS, type Move, type TableState } from "../../../shared/events.ts";

/** Someone this close to winning is worth attacking. */
const DANGER = 2;

/**
 * Picks a bot's move, or null if it has nothing to play. A bot is given the
 * same view as a person in its seat, so it can't peek at anyone's biscuits.
 */
export function chooseMove(view: TableState, myId: string): Move | null {
  const options = view.hand.filter(({ id }) => view.playableIds.includes(id));
  const biscuit = pick(options, view, myId);
  if (!biscuit) return null;

  const rivals = view.players.filter(({ id }) => id !== myId);
  const leader = rivals.reduce((best, rival) => (rival.count < best.count ? rival : best));
  return {
    biscuitId: biscuit.id,
    flavour: biscuit.face === "wild" ? favourite(view.hand) : null,
    targetId: biscuit.face === "duel" ? leader.id : null,
  };
}

function pick(options: Biscuit[], view: TableState, myId: string): Biscuit | undefined {
  const inDanger = view.players.some(({ id, count }) => id !== myId && count <= DANGER);
  const attack = options.find(({ face }) => face === "plus2" || face === "skip" || face === "duel");
  // Wilds go last, because they can always be played.
  const ordinary = options.find(({ face }) => face !== "wild");
  return (inDanger ? attack : undefined) ?? ordinary ?? options[0];
}

/** The flavour it holds most of, so the next turn is likely to work too. */
function favourite(hand: Biscuit[]) {
  const count = (flavour: string) => hand.filter((biscuit) => biscuit.flavour === flavour).length;
  return FLAVOURS.reduce((best, flavour) => (count(flavour) > count(best) ? flavour : best));
}
