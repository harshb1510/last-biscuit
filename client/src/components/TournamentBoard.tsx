import type { PublicPlayer, TournamentState } from "../../../shared/events.ts";
import { Confetti } from "./Confetti.tsx";

interface Props {
  tournament: TournamentState;
  players: PublicPlayer[];
  myId: string | null;
}

/** Who is playing whom and who got through, latest round first. */
export function TournamentBoard({ tournament, players, myId }: Props) {
  const { rounds, championId } = tournament;
  const byId = new Map(players.map((player) => [player.id, player]));
  const champion = championId && byId.get(championId);
  const betweenRounds = !championId && rounds.at(-1)?.every(({ winnerId }) => winnerId);

  const label = (id: string) => {
    const player = byId.get(id);
    return player ? `${player.avatar} ${id === myId ? "You" : player.name}` : "Left the room";
  };

  return (
    <section className="@container flex flex-col gap-5">
      {champion && (
        <div className="text-center">
          <Confetti />
          <p className="text-7xl @3xl:text-9xl">{champion.avatar}</p>
          <h2 className="text-3xl font-black @3xl:text-6xl">
            {championId === myId ? "You're the champion!" : `${champion.name} is the champion!`}
          </h2>
        </div>
      )}
      {betweenRounds && <p className="text-center text-lg font-bold @3xl:text-4xl">Next round in a moment…</p>}
      {rounds
        .map((tables, index) => (
          <div key={index}>
            <h2 className="text-xl font-black @3xl:text-4xl">{tables.length === 1 ? "Final" : `Round ${index + 1}`}</h2>
            <ul className="mt-2 grid grid-cols-2 gap-3 @3xl:grid-cols-4 @3xl:text-2xl">
              {tables.map(({ id, playerIds, winnerId }) => (
                <li
                  key={id}
                  className={`rounded-2xl border-2 border-ink bg-white p-3 ${tables.length === 1 ? "col-span-2" : ""}`}
                >
                  <p className="text-sm @3xl:text-xl">{winnerId ? "Finished" : "Playing now"}</p>
                  <ul>
                    {playerIds.map((playerId) => (
                      <li
                        key={playerId}
                        className={`truncate ${playerId === winnerId ? "-mx-1 rounded-lg bg-chai px-1 font-black" : winnerId ? "opacity-60" : "font-bold"}`}
                      >
                        {label(playerId)}
                        {playerId === winnerId && <span className="sr-only"> (winner)</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        ))
        .reverse()}
    </section>
  );
}
