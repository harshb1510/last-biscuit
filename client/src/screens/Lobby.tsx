import type { RoomState } from "../../../shared/events.ts";
import { Button } from "../components/Button.tsx";

interface Props {
  room: RoomState;
  myId: string;
  connected: boolean;
  message: string;
  onKick: (playerId: string) => void;
  onLeave: () => void;
  onStart: () => void;
}

export function Lobby({ room, myId, connected, message, onKick, onLeave, onStart }: Props) {
  const iAmHost = room.hostId === myId;
  const host = room.players.find((player) => player.id === room.hostId);
  const playing = room.matches.length > 0;
  const enoughPlayers = room.players.filter((player) => player.connected).length >= 2;
  const nameOf = (id: string) => room.players.find((player) => player.id === id)?.name ?? "Someone";

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="rounded-3xl bg-chai px-5 py-6 text-center text-ink">
        <p className="font-bold">Room code</p>
        <h1 className="text-7xl font-black tracking-[0.15em] indent-[0.15em]">{room.code}</h1>
      </header>

      <section>
        <h2 className="text-xl font-black">
          {room.players.length === 1 ? "1 player" : `${room.players.length} players`}
        </h2>
        <ul className="mt-2 divide-y-2 divide-ink/10">
          {room.players.map((player) => (
            <li key={player.id} className="flex min-h-16 items-center gap-3">
              <span className={`text-3xl ${player.connected ? "" : "opacity-40"}`}>{player.avatar}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">
                  {player.name}
                  {player.id === myId && " (you)"}
                </p>
                {player.id === room.hostId && <p className="text-sm">Host</p>}
                {!player.connected && <p className="text-sm font-bold text-chai-dark">Offline</p>}
              </div>
              {iAmHost && player.id !== myId && (
                <button
                  type="button"
                  aria-label={`Remove ${player.name}`}
                  disabled={!connected}
                  onClick={() => onKick(player.id)}
                  className="min-h-12 px-3 font-bold underline underline-offset-4 disabled:opacity-40"
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {room.matches.map(({ id, playerIds, points }) => (
        <p key={id} className="text-center text-lg">
          Playing now: <b>{nameOf(playerIds[0])}</b> {points[0]}–{points[1]} <b>{nameOf(playerIds[1])}</b>
        </p>
      ))}

      <footer className="mt-auto flex flex-col gap-3">
        <p role="status" className="min-h-6 text-center font-bold text-chai-dark">
          {connected ? message : "Connection lost. Reconnecting…"}
        </p>
        {iAmHost ? (
          <Button disabled={!connected || playing || !enoughPlayers} onClick={onStart}>
            {enoughPlayers ? "Start a duel" : "Waiting for another player"}
          </Button>
        ) : (
          !playing && <p className="text-center text-lg">{host?.name} will start the game.</p>
        )}
        <Button variant="secondary" disabled={!connected} onClick={onLeave}>
          Leave room
        </Button>
      </footer>
    </div>
  );
}
