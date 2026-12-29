import { type ReactNode, useState } from "react";
import type { DuelPhase, DuelState } from "../../../shared/events.ts";
import { Button } from "../components/Button.tsx";

interface Props {
  duel: DuelState;
  myId: string;
  connected: boolean;
  onTap: (round: number, sawGo: boolean) => void;
  onClose: () => void;
}

const BACKGROUNDS: Record<DuelPhase["name"], string> = {
  intro: "bg-cream",
  ready: "bg-chai",
  go: "bg-go",
  roundOver: "bg-cream",
  finished: "bg-cream",
};

export function Duel({ duel, myId, connected, onTap, onClose }: Props) {
  // Which round this phone has tapped in, so a second tap does nothing.
  const [tappedRound, setTappedRound] = useState(0);
  const { phase, round } = duel;
  const tapped = tappedRound === round;

  const me = duel.players[0].id === myId ? 0 : 1;
  const rival = me === 0 ? 1 : 0;

  function handleTap() {
    if (tapped) return;
    setTappedRound(round);
    onTap(round, phase.name === "go");
  }

  let body: ReactNode;
  if (phase.name === "ready" || phase.name === "go") {
    body = (
      // pointerdown fires as the finger lands. click would wait for it to lift.
      <button
        type="button"
        onPointerDown={handleTap}
        className="flex flex-1 touch-none flex-col items-center justify-center p-6 text-center select-none"
      >
        <span className="text-6xl font-black">
          {tapped ? "Tapped" : phase.name === "go" ? "TAP!" : "Wait…"}
        </span>
        <span className="mt-4 min-h-7 text-lg font-bold">
          {phase.name === "ready" && !tapped && "Tap when the screen turns green"}
        </span>
      </button>
    );
  } else {
    body = (
      <section aria-live="polite" className="m-auto p-6 text-center">
        {phase.name === "intro" && (
          <>
            <h1 className="text-6xl font-black">Round {round}</h1>
            <p className="mt-4 text-lg">Tap as soon as the screen turns green. Too early loses.</p>
          </>
        )}
        {phase.name === "roundOver" && (
          <>
            <h1 className="text-5xl font-black">
              {phase.winnerId === null ? "No winner" : phase.winnerId === myId ? "You got it" : "They got it"}
            </h1>
            <p className="mt-4 text-lg">{explainRound(phase, myId, duel.players[rival].name)}</p>
            {phase.reason === "fastest" && (
              <dl className="mt-6 flex justify-center gap-10 tabular-nums">
                {([me, rival] as const).map((side) => (
                  <div key={side}>
                    <dt>{side === me ? "You" : duel.players[side].name}</dt>
                    <dd className="text-2xl font-black">
                      {phase.times[side] === null ? "Too slow" : `${phase.times[side]} ms`}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
        {phase.name === "finished" && (
          <>
            <p className="text-8xl">{duel.players.find(({ id }) => id === phase.winnerId)?.avatar}</p>
            <h1 className="mt-4 text-5xl font-black">
              {phase.winnerId === myId ? "You win!" : `${duel.players[rival].name} wins`}
            </h1>
            {phase.reason === "forfeit" && <p className="mt-4 text-lg">The other player left the duel.</p>}
            {phase.reason === "coinflip" && (
              <p className="mt-4 text-lg">It was level, so a coin flip decided it.</p>
            )}
            <Button className="mt-8" onClick={onClose}>
              Back to the lobby
            </Button>
          </>
        )}
      </section>
    );
  }

  return (
    <main className={`flex min-h-dvh flex-col ${BACKGROUNDS[phase.name]}`}>
      <header className="flex items-center justify-between gap-4 p-5">
        <PlayerScore player={duel.players[me]} label="You" points={duel.points[me]} />
        <PlayerScore
          player={duel.players[rival]}
          label={duel.players[rival].name}
          points={duel.points[rival]}
          mirrored
        />
      </header>
      {!connected && (
        <p role="status" className="text-center font-bold">
          Connection lost. Reconnecting…
        </p>
      )}
      {body}
    </main>
  );
}

function explainRound(phase: DuelPhase & { name: "roundOver" }, myId: string, rivalName: string) {
  const iWon = phase.winnerId === myId;
  if (phase.reason === "timeout") return "Nobody tapped in time.";
  if (phase.reason === "early") return iWon ? `${rivalName} tapped too early.` : "You tapped too early.";
  return iWon ? "You were faster." : `${rivalName} was faster.`;
}

interface PlayerScoreProps {
  player: { avatar: string };
  label: string;
  points: number;
  mirrored?: boolean;
}

function PlayerScore({ player, label, points, mirrored = false }: PlayerScoreProps) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${mirrored ? "flex-row-reverse text-right" : ""}`}>
      <span className="text-4xl">{player.avatar}</span>
      <div className="min-w-0">
        <p className="truncate font-bold">{label}</p>
        <p className="text-3xl leading-none font-black tabular-nums">{points}</p>
      </div>
    </div>
  );
}
