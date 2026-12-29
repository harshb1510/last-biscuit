import { useState } from "react";
import type { DuelPhase, DuelState, TablePlayer } from "../../../shared/events.ts";

interface Props {
  duel: DuelState;
  players: TablePlayer[];
  myId: string;
  onTap: (duelId: string, sawGo: boolean) => void;
}

const BACKGROUNDS: Record<DuelPhase["name"], string> = {
  intro: "bg-cream",
  ready: "bg-chai",
  go: "bg-go",
  over: "bg-cream",
};

/** Covers the table for everyone. The two duellists tap, the others watch. */
export function Duel({ duel, players, myId, onTap }: Props) {
  const [tapped, setTapped] = useState(false);
  const { phase, playerIds } = duel;
  const playing = playerIds.includes(myId);
  const nameOf = (id: string) => (id === myId ? "You" : (players.find((p) => p.id === id)?.name ?? "They"));
  const live = phase.name === "ready" || phase.name === "go";

  function handleTap() {
    if (!playing || !live || tapped) return;
    setTapped(true);
    onTap(duel.id, phase.name === "go");
  }

  return (
    // pointerdown fires as the finger lands. click would wait for it to lift.
    <button
      type="button"
      onPointerDown={handleTap}
      className={`fixed inset-0 z-20 flex touch-none flex-col items-center justify-center p-6 text-center select-none ${BACKGROUNDS[phase.name]}`}
    >
      <span className="flex items-center gap-5 text-6xl">
        {players.find(({ id }) => id === playerIds[0])?.avatar}
        <span className="text-4xl">⚡</span>
        {players.find(({ id }) => id === playerIds[1])?.avatar}
      </span>
      <span className="mt-8 text-5xl font-black">{headline()}</span>
      <span className="mt-4 min-h-14 text-lg">{detail()}</span>
      {phase.name === "over" && phase.reason === "fastest" && (
        <span className="mt-4 flex gap-10 tabular-nums">
          {playerIds.map((id, side) => (
            <span key={id}>
              {nameOf(id)}
              <b className="block text-2xl">
                {phase.times[side] == null ? "Too slow" : `${phase.times[side]} ms`}
              </b>
            </span>
          ))}
        </span>
      )}
    </button>
  );

  function headline() {
    switch (phase.name) {
      case "intro":
        return "Duel!";
      case "ready":
        return tapped ? "Tapped" : "Wait…";
      case "go":
        if (!playing) return "Go!";
        return tapped ? "Tapped" : "TAP!";
      case "over":
        if (!phase.winnerId) return "Nobody tapped";
        return phase.winnerId === myId ? "You win it" : `${winnerName(phase.winnerId)} wins it`;
    }
  }

  function winnerName(id: string) {
    return players.find((player) => player.id === id)?.name;
  }

  function detail() {
    if (phase.name === "intro" || phase.name === "ready") {
      return playing
        ? "Tap when the screen turns green. Too early loses."
        : `${nameOf(playerIds[0])} against ${nameOf(playerIds[1])}. You're watching.`;
    }
    if (phase.name !== "over") return "";
    if (!phase.winnerId) return `${playing ? "You" : "They"} each take a biscuit.`;
    const loserId = playerIds.find((id) => id !== phase.winnerId)!;
    const takes = loserId === myId ? "You take" : `${nameOf(loserId)} takes`;
    return `${phase.reason === "early" ? `${nameOf(loserId)} tapped too early. ` : ""}${takes} 2 biscuits.`;
  }
}
