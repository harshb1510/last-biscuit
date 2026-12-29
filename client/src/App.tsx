import { useRoom } from "./net/useRoom.ts";
import { Duel } from "./screens/Duel.tsx";
import { Home } from "./screens/Home.tsx";
import { Lobby } from "./screens/Lobby.tsx";

export function App() {
  const game = useRoom();
  const { connected, room, duel, session, message } = game;

  // A duel takes over the whole screen, so it sits outside the page layout.
  if (session && duel) {
    return (
      <Duel
        // A new duel gets a fresh screen, with no memory of taps in the last one.
        key={duel.id}
        duel={duel}
        myId={session.playerId}
        connected={connected}
        onTap={game.tap}
        onClose={game.closeDuel}
      />
    );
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
        onStart={game.start}
      />
    );
  } else if (session) {
    screen = <p className="m-auto text-xl font-bold">Rejoining room {session.roomCode}…</p>;
  }

  return <main className="mx-auto flex min-h-dvh max-w-md flex-col p-6">{screen}</main>;
}
