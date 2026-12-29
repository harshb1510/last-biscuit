import { useRoom } from "./net/useRoom.ts";
import { Home } from "./screens/Home.tsx";
import { Lobby } from "./screens/Lobby.tsx";
import { Table } from "./screens/Table.tsx";

export function App() {
  const game = useRoom();
  const { connected, room, table, session, message } = game;

  // A game takes over the whole screen, so it sits outside the page layout.
  if (session && table) {
    return <Table key={table.id} table={table} myId={session.playerId} game={game} />;
  }

  let screen = (
    <Home connected={connected} message={message} onCreate={game.create} onJoin={game.join} />
  );
  if (session && room) {
    screen = (
      <Lobby
        room={room}
        myId={session.playerId}
        connected={connected}
        message={message}
        onKick={game.kick}
        onLeave={game.leave}
        onAddBot={game.addBot}
        onStart={game.start}
        onReset={game.reset}
      />
    );
  } else if (session) {
    screen = <p className="m-auto text-xl font-bold">Rejoining room {session.roomCode}…</p>;
  }

  return <main className="mx-auto flex min-h-dvh max-w-md flex-col p-6">{screen}</main>;
}
