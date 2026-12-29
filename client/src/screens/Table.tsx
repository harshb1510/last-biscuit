import { useEffect, useState } from "react";
import {
  type Biscuit,
  FLAVOURS,
  type Flavour,
  isPlaying,
  MAX_TABLE,
  MIN_TABLE,
  type RoomState,
  type TablePlayer,
  type TableState,
  type TournamentState,
  TURN_MS,
} from "../../../shared/events.ts";
import { ACTIONS, describe, FLAVOUR_STYLE, isAction } from "../biscuits.ts";
import { commentary, nameIn } from "../commentary.ts";
import { BiscuitIcon } from "../components/BiscuitIcon.tsx";
import { Button } from "../components/Button.tsx";
import { Confetti } from "../components/Confetti.tsx";
import { EndGameButton } from "../components/EndGameButton.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { SoundButton } from "../components/SoundButton.tsx";
import { announceTurn, announceWin } from "../feedback.ts";
import type { GameActions } from "../net/useRoom.ts";
import { Duel } from "./Duel.tsx";

interface Props {
  table: TableState;
  myId: string;
  game: GameActions;
}

export function Table({ table, myId, game }: Props) {
  // A wild or duel biscuit that still needs a choice before it can be played.
  const [choosing, setChoosing] = useState<Biscuit | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const { players, hand, playableIds, drawnId, top, turnId, duel } = table;
  const { connected, message, room } = game;
  const myTurn = turnId === myId && !duel;
  const me = players.find(({ id }) => id === myId);
  const rivals = seatedAfterMe(players, myId);
  // Drops a choice that's no longer possible, for example if time ran out.
  const choice = choosing && playableIds.includes(choosing.id) ? choosing : null;

  const iWon = table.winnerId === myId;
  const turnStarts = myTurn && !table.winnerId ? table.turnNumber : null;
  useEffect(() => {
    if (turnStarts !== null) announceTurn();
  }, [turnStarts]);
  useEffect(() => {
    if (iWon) announceWin();
  }, [iWon]);

  if (table.winnerId) {
    const progress = tournamentProgress(room?.tournament ?? null, table, myId);
    const onRematch = canRematch(room, myId) ? () => game.start("game") : null;
    return (
      <Result
        table={table}
        myId={myId}
        progress={progress}
        message={message}
        onRematch={onRematch}
        onClose={game.closeTable}
      />
    );
  }

  function play(biscuit: Biscuit, flavour: Flavour | null = null, targetId: string | null = null) {
    setChoosing(null);
    void game.play({ biscuitId: biscuit.id, flavour, targetId });
  }

  function pick(biscuit: Biscuit) {
    const onlyRival = rivals.length === 1 ? rivals[0]! : null;
    if (biscuit.face === "wild") setChoosing(biscuit);
    else if (biscuit.face !== "duel") play(biscuit);
    else if (onlyRival) play(biscuit, null, onlyRival.id);
    else setChoosing(biscuit);
  }

  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col">
      <button
        type="button"
        onClick={() => setMenuOpen(true)}
        className="min-h-11 self-end px-4 font-bold underline underline-offset-4"
      >
        Menu
      </button>
      <ul className="flex justify-around gap-1 px-2">
        {rivals.map((rival) => (
          <Rival
            key={rival.id}
            player={rival}
            isTurn={turnId === rival.id}
            offline={room?.players.find(({ id }) => id === rival.id)?.connected === false}
            onCatch={() => game.catchOut(rival.id)}
          />
        ))}
      </ul>

      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4">
        <div className="flex items-center gap-8">
          <button
            type="button"
            disabled={!myTurn || drawnId !== null || !connected}
            onClick={game.draw}
            className="flex h-24 w-24 flex-col items-center justify-center rounded-2xl border-2 border-ink bg-white font-bold active:translate-y-0.5 disabled:opacity-50"
          >
            <span className="text-3xl">🫙</span>
            Take one
          </button>
          <div role="img" aria-label={`On the pile: ${describe(top)}`}>
            <BiscuitIcon biscuit={top} className="h-32 w-32" />
          </div>
        </div>
        {top.flavour === null && (
          <p className="font-bold">Now matching {FLAVOUR_STYLE[table.flavour].name}</p>
        )}
        <p aria-live="polite" className="min-h-12 max-w-72 text-center text-lg">
          {connected ? message || commentary(table.event, players, myId) : "Connection lost. Reconnecting…"}
        </p>
      </section>

      <section className="rounded-t-3xl border-t-2 border-ink bg-white px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="h-2 overflow-hidden rounded-full bg-ink/10">
          {!duel && (
            <div
              // A new key restarts the animation for each turn, and after a reconnect.
              key={`${table.turnNumber}-${connected}`}
              className={`h-full origin-left animate-drain ${myTurn ? "bg-chai" : "bg-ink/30"}`}
              style={{
                animationDuration: `${table.turnMsLeft}ms`,
                ["--drain-from" as string]: table.turnMsLeft / TURN_MS,
              }}
            />
          )}
        </div>

        <div className="flex min-h-16 items-center justify-between gap-3 px-1">
          <h1 className="text-xl font-black">
            {myTurn ? (drawnId === null ? "Your turn" : "Play it or keep it?") : `${nameIn(players, turnId)}'s turn`}
          </h1>
          {me?.call === "due" || me?.call === "overdue" ? (
            <Button variant="urgent" className="min-h-12" onClick={game.call}>
              Last biscuit!
            </Button>
          ) : (
            drawnId !== null && (
              <Button variant="secondary" className="min-h-12" onClick={game.keep}>
                Keep it
              </Button>
            )
          )}
        </div>

        <ul className="grid max-h-[34dvh] grid-cols-5 gap-x-1 gap-y-2 overflow-y-auto pb-1">
          {hand.map((biscuit) => {
            const playable = playableIds.includes(biscuit.id);
            return (
              <li key={biscuit.id}>
                <button
                  type="button"
                  aria-label={describe(biscuit)}
                  disabled={!playable || !connected}
                  onClick={() => pick(biscuit)}
                  className={`w-full ${playable ? "active:scale-95" : myTurn ? "opacity-35" : ""}`}
                >
                  <BiscuitIcon biscuit={biscuit} className="w-full" />
                  <span className="block h-5 text-sm font-bold">
                    {isAction(biscuit.face) && ACTIONS[biscuit.face].name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {choice?.face === "wild" && (
        <Sheet title="Which flavour next?" onCancel={() => setChoosing(null)}>
          {FLAVOURS.map((flavour) => (
            <Button
              key={flavour}
              variant="secondary"
              style={{ background: FLAVOUR_STYLE[flavour].color }}
              onClick={() => play(choice, flavour)}
            >
              {FLAVOUR_STYLE[flavour].name}
            </Button>
          ))}
        </Sheet>
      )}
      {choice?.face === "duel" && (
        <Sheet title="Who do you want to duel?" onCancel={() => setChoosing(null)}>
          {rivals.map((rival) => (
            <Button key={rival.id} variant="secondary" onClick={() => play(choice, null, rival.id)}>
              <span className="block truncate">
                {rival.avatar} {rival.name}
              </span>
            </Button>
          ))}
        </Sheet>
      )}
      {menuOpen && !duel && (
        <Sheet title="Menu" onCancel={() => setMenuOpen(false)}>
          <SoundButton className="col-span-2" />
          <Button variant="secondary" className="col-span-2" disabled={!connected} onClick={game.leave}>
            Leave room
          </Button>
          {room?.hostId === myId && (
            <EndGameButton className="col-span-2" disabled={!connected} onEnd={game.reset} />
          )}
        </Sheet>
      )}
      {duel && <Duel key={duel.id} duel={duel} players={players} myId={myId} onTap={game.tap} />}
    </main>
  );
}

interface RivalProps {
  player: TablePlayer;
  isTurn: boolean;
  offline: boolean;
  onCatch: () => void;
}

function Rival({ player, isTurn, offline, onCatch }: RivalProps) {
  return (
    <li className="flex w-16 min-w-0 flex-col items-center text-center">
      <span
        className={`flex h-14 w-14 items-center justify-center rounded-full border-2 text-3xl ${isTurn ? "border-ink bg-chai" : "border-transparent"} ${offline ? "opacity-40" : ""}`}
      >
        {player.avatar}
      </span>
      <span className="w-full truncate text-sm font-bold">{player.name}</span>
      {player.call === "overdue" ? (
        <button
          type="button"
          onClick={onCatch}
          className="min-h-11 w-full rounded-xl border-2 border-ink bg-ink text-sm font-bold text-cream"
        >
          Catch!
        </button>
      ) : (
        <span className="h-11 text-sm">{offline ? "Offline" : `${player.count} left`}</span>
      )}
    </li>
  );
}

interface ResultProps {
  table: TableState;
  myId: string;
  progress: string;
  message: string;
  /** Null when this player can't start another game from here. */
  onRematch: (() => void) | null;
  onClose: () => void;
}

function Result({ table, myId, progress, message, onRematch, onClose }: ResultProps) {
  const winner = table.players.find(({ id }) => id === table.winnerId);
  const ranking = [...table.players].sort((a, b) => a.count - b.count);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6 text-center">
      {table.winnerId === myId && <Confetti />}
      <p className="text-8xl">{winner?.avatar}</p>
      <h1 className="text-5xl font-black">
        {table.winnerId === myId ? "You win!" : `${winner?.name} wins`}
      </h1>
      {progress && <p className="text-xl font-bold">{progress}</p>}
      <ol className="divide-y-2 divide-ink/10 text-left text-lg">
        {ranking.map((player) => (
          <li key={player.id} className="flex justify-between gap-4 py-3">
            <span className="truncate font-bold">
              {player.avatar} {player.id === myId ? "You" : player.name}
            </span>
            <span className="shrink-0 tabular-nums">
              {player.count === 0 ? "Empty plate" : `${player.count} left`}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3">
        <p role="status" className="min-h-6 font-bold text-chai-dark">
          {message}
        </p>
        {onRematch && <Button onClick={onRematch}>Play again</Button>}
        <Button variant={onRematch ? "secondary" : "primary"} onClick={onClose}>
          Back to the lobby
        </Button>
      </div>
    </main>
  );
}

/** The host can go straight into another game. Everyone still here joins it. */
function canRematch(room: RoomState | null, myId: string) {
  if (!room || room.hostId !== myId || room.tournament || isPlaying(room)) return false;
  const here = room.players.filter(({ connected }) => connected).length;
  return here >= MIN_TABLE && here <= MAX_TABLE;
}

/** What this result means for the tournament. Empty for a game outside one. */
function tournamentProgress(tournament: TournamentState | null, table: TableState, myId: string) {
  const round = tournament?.rounds.find((tables) => tables.some(({ id }) => id === table.id));
  if (!round) return "";
  const iWon = table.winnerId === myId;
  if (round.length === 1) return iWon ? "You're the champion!" : "They're the champion!";
  if (!iWon) return "You're out, but you can follow the rest from the lobby.";
  return "You're through! The next round starts when every table is done.";
}

/** Rivals in the order they sit after me, so the row matches the order of play. */
function seatedAfterMe(players: TablePlayer[], myId: string) {
  const mine = players.findIndex(({ id }) => id === myId);
  return [...players.slice(mine + 1), ...players.slice(0, Math.max(mine, 0))];
}
