import {
  type GameMode,
  isPlaying,
  MAX_TABLE,
  MIN_TABLE,
  MIN_TOURNAMENT,
  type RoomState,
} from "../../../shared/events.ts";
import { Button } from "../components/Button.tsx";
import { EndGameButton } from "../components/EndGameButton.tsx";
import { TournamentBoard } from "../components/TournamentBoard.tsx";

interface Props {
  room: RoomState;
  myId: string;
  connected: boolean;
  message: string;
  onKick: (playerId: string) => void;
  onLeave: () => void;
  onAddBot: () => void;
  onStart: (mode: GameMode) => void;
  onReset: () => void;
}

export function Lobby({ room, myId, connected, message, onKick, onLeave, onAddBot, onStart, onReset }: Props) {
  const iAmHost = room.hostId === myId;
  const host = room.players.find((player) => player.id === room.hostId);
  const playing = isPlaying(room);
  const here = room.players.filter((player) => player.connected).length;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="rounded-3xl bg-chai px-5 py-6 text-center text-ink">
        <p className="font-bold">Room code</p>
        <h1 className="text-7xl font-black tracking-[0.15em] indent-[0.15em]">{room.code}</h1>
      </header>

      {room.tournament && <TournamentBoard tournament={room.tournament} players={room.players} myId={myId} />}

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
                {player.wins > 0 && (
                  <p className="text-sm">{player.wins === 1 ? "1 win" : `${player.wins} wins`}</p>
                )}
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
        {iAmHost && !playing && (
          <button
            type="button"
            disabled={!connected}
            onClick={onAddBot}
            className="min-h-12 font-bold underline underline-offset-4 disabled:opacity-40"
          >
            Add a bot
          </button>
        )}
      </section>

      <footer className="mt-auto flex flex-col gap-3">
        <p role="status" className="min-h-6 text-center font-bold text-chai-dark">
          {connected ? message : "Connection lost. Reconnecting…"}
        </p>
        {!iAmHost && (
          <p className="text-center text-lg">{waitingText(room, host?.name ?? "The host")}</p>
        )}
        {iAmHost && playing && <EndGameButton disabled={!connected} onEnd={onReset} />}
        {iAmHost && !playing && here <= MAX_TABLE && (
          <Button disabled={!connected || here < MIN_TABLE} onClick={() => onStart("game")}>
            {here < MIN_TABLE ? "Waiting for another player" : "Start the game"}
          </Button>
        )}
        {iAmHost && !playing && here >= MIN_TOURNAMENT && (
          <Button
            variant={here > MAX_TABLE ? "primary" : "secondary"}
            disabled={!connected}
            onClick={() => onStart("tournament")}
          >
            Start a tournament
          </Button>
        )}
        {iAmHost && (
          <p className="text-center">
            Got a TV? Open this on it:
            <a href={`/screen/${room.code}`} target="_blank" className="block text-sm font-bold break-all underline underline-offset-4">
              {window.location.host}/screen/{room.code}
            </a>
          </p>
        )}
        <Button variant="secondary" disabled={!connected} onClick={onLeave}>
          Leave room
        </Button>
      </footer>
    </div>
  );
}

function waitingText(room: RoomState, hostName: string) {
  if (!isPlaying(room)) return `${hostName} will start the game.`;
  return room.tournament ? "A tournament is on." : "A game is on. You'll be in the next one.";
}
