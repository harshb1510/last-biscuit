import type { TableEvent, TablePlayer } from "../../shared/events.ts";
import { describe } from "./biscuits.ts";

export function nameIn(players: TablePlayer[], id: string) {
  return players.find((player) => player.id === id)?.name ?? "Someone";
}

/** One line about the latest event. `myId` is null on the big screen, where nobody is "you". */
export function commentary(event: TableEvent, players: TablePlayer[], myId: string | null): string {
  const who = (id: string) => (id === myId ? "You" : nameIn(players, id));
  const whom = (id: string) => (id === myId ? "you" : nameIn(players, id));

  switch (event.type) {
    case "start":
      return "Match the flavour or the number.";
    case "draw":
      return `${who(event.playerId)} took a biscuit.`;
    case "call":
      return `${who(event.playerId)} called “Last biscuit!”`;
    case "catch":
      return `${who(event.playerId)} caught ${whom(event.targetId)}. That's 2 more biscuits.`;
    case "leave":
      return `${event.name} left the table.`;
    case "duel":
      return event.loserIds.length === 1
        ? `${who(event.loserIds[0]!)} lost the duel and took 2.`
        : "Nobody tapped, so both took one.";
    case "play": {
      const player = who(event.playerId);
      const target = event.targetId && whom(event.targetId);
      if (event.biscuit.face === "skip") return `${player} skipped ${target}.`;
      if (event.biscuit.face === "plus2") return `${player} gave ${target} 2 more biscuits.`;
      if (event.biscuit.face === "reverse") return `${player} stirred the tea. Play goes the other way.`;
      return `${player} played ${describe(event.biscuit)}.`;
    }
  }
}
