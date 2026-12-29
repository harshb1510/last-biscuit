import type { ReactNode } from "react";
import { GAME_NAME, type RoomState, type TableState } from "../../../shared/events.ts";
import { describe, FLAVOUR_STYLE } from "../biscuits.ts";
import { commentary } from "../commentary.ts";
import { BiscuitIcon } from "../components/BiscuitIcon.tsx";
import { TournamentBoard } from "../components/TournamentBoard.tsx";
import { useScreen } from "../net/useScreen.ts";

/** The fewer tables there are, the larger each one is drawn, to be read from across a room. */
const SIZES = {
  small: { grid: "grid-cols-[repeat(auto-fill,minmax(25rem,1fr))]", card: "p-5 text-xl", gap: "gap-5", icon: "h-24 w-24" },
  medium: { grid: "grid-cols-2", card: "p-7 text-3xl", gap: "gap-8", icon: "h-44 w-44" },
  large: { grid: "", card: "p-10 text-5xl", gap: "gap-14", icon: "h-80 w-80" },
};
type Size = keyof typeof SIZES;

/** The view for a TV or projector. Anyone can open it, so it never shows a hand. */
export function BigScreen({ code }: { code: string }) {
  const { connected, room, tables, error } = useScreen(code);

  if (!room) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-10 text-center text-4xl font-black">
        {error || `Opening room ${code}…`}
      </main>
    );
  }

  const live = room.tables.flatMap(({ id }) => tables[id] ?? []);
  return (
    <main className="flex min-h-dvh flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-x-10 gap-y-2 rounded-3xl bg-chai px-10 py-5">
        <div>
          <p className="text-3xl font-black">{GAME_NAME}</p>
          <p className="text-2xl">
            Join at <strong>{window.location.host}</strong>
          </p>
        </div>
        <p className="text-8xl font-black tracking-[0.15em]">{room.code}</p>
      </header>
      {!connected && <p className="text-center text-2xl font-bold">Connection lost. Reconnecting…</p>}
      {live.length > 0 ? (
        <LiveTables tables={live} title={roundTitle(room)} through={throughSoFar(room)} />
      ) : room.tournament ? (
        <TournamentBoard tournament={room.tournament} players={room.players} myId={null} />
      ) : (
        <Waiting room={room} lastGame={Object.values(tables).at(-1)} />
      )}
    </main>
  );
}

function roundTitle({ tournament }: RoomState) {
  if (!tournament) return "Playing now";
  return tournament.rounds.at(-1)?.length === 1 ? "The final" : `Round ${tournament.rounds.length}`;
}

/** Winners of the current round's finished tables, for example "🐯 Asha, 🦊 Ravi". */
function throughSoFar({ tournament, players }: RoomState) {
  const winnerIds = tournament?.rounds.at(-1)?.map(({ winnerId }) => winnerId) ?? [];
  return players
    .filter(({ id }) => winnerIds.includes(id))
    .map(({ avatar, name }) => `${avatar} ${name}`)
    .join(", ");
}

function Waiting({ room, lastGame }: { room: RoomState; lastGame: TableState | undefined }) {
  const winner = lastGame?.players.find(({ id }) => id === lastGame.winnerId);
  return (
    <>
      {winner && (
        <div className="text-center">
          <p className="text-9xl">{winner.avatar}</p>
          <h1 className="text-6xl font-black">{winner.name} wins</h1>
        </div>
      )}
      <Section title={room.players.length === 1 ? "1 player is here" : `${room.players.length} players are here`}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
          {room.players.map(({ id, name, avatar, connected }) => (
            <li key={id} className={`flex items-center gap-3 ${connected ? "" : "opacity-40"}`}>
              <span className="text-5xl">{avatar}</span>
              <span className="truncate text-2xl font-bold">{name}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

interface LiveTablesProps {
  tables: TableState[];
  title: string;
  through: string;
}

function LiveTables({ tables, title, through }: LiveTablesProps) {
  const size: Size = tables.length === 1 ? "large" : tables.length <= 4 ? "medium" : "small";
  return (
    <Section title={title} note={through && `Through: ${through}`}>
      <ul className={`grid gap-5 ${SIZES[size].grid}`}>
        {tables.map((table) => (
          <LiveTable key={table.id} table={table} size={size} />
        ))}
      </ul>
    </Section>
  );
}

function LiveTable({ table, size }: { table: TableState; size: Size }) {
  const { card, gap, icon } = SIZES[size];
  const { players, top, turnId, duel, event } = table;
  const inDuel = players.filter(({ id }) => duel?.playerIds.includes(id));
  const news = duel ? `Duel! ${inDuel.map(({ name }) => name).join(" vs ")}` : commentary(event, players, null);

  return (
    <li className={`rounded-3xl border-2 border-ink bg-white ${card}`}>
      <div className={`flex items-center ${gap}`}>
        <div className="shrink-0 text-center">
          <div role="img" aria-label={`On the pile: ${describe(top)}`}>
            <BiscuitIcon biscuit={top} className={icon} />
          </div>
          {top.flavour === null && <p className="text-[0.75em] font-bold">{FLAVOUR_STYLE[table.flavour].name}</p>}
        </div>
        <ul className="min-w-0 flex-1">
          {players.map(({ id, name, avatar, count }) => (
            <li
              key={id}
              className={`flex justify-between gap-3 rounded-xl px-3 ${id === turnId ? "bg-chai font-black" : ""}`}
            >
              <span className="truncate">
                {avatar} {name}
              </span>
              <span className="shrink-0 tabular-nums">{count === 1 ? "Last one!" : count}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className={`mt-3 truncate ${duel ? "font-black" : ""}`}>{news}</p>
    </li>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-baseline gap-10">
        <h2 className="shrink-0 text-4xl font-black">{title}</h2>
        {note && <p className="truncate text-3xl font-bold">{note}</p>}
      </div>
      {children}
    </section>
  );
}
