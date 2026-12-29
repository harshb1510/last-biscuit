import type { RoomState } from "../../../shared/events.ts";
import { Button } from "../components/Button.tsx";

interface Props {
  room: RoomState;
  myId: string;
  connected: boolean;
  message: string;
  onKick: (playerId: string) => void;
  onLeave: () => void;
}

export function Lobby({ room, myId, connected, message, onKick, onLeave }: Props) {
  const iAmHost = room.hostId === myId;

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

      <footer className="mt-auto flex flex-col gap-3">
        <p role="status" className="min-h-6 text-center font-bold text-chai-dark">
          {connected ? message : "Connection lost. Reconnecting…"}
        </p>
        <Button variant="secondary" disabled={!connected} onClick={onLeave}>
          Leave room
        </Button>
      </footer>
    </div>
  );
}
