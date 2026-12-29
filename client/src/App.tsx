import { useRoom } from "./net/useRoom.ts";
import { Home } from "./screens/Home.tsx";
import { Lobby } from "./screens/Lobby.tsx";

export function App() {
  const { connected, room, session, message, create, join, leave, kick } = useRoom();

  let screen = (
    <Home connected={connected} message={message} onCreate={create} onJoin={join} />
  );
  if (session && room) {
    screen = (
      <Lobby
        room={room}
        myId={session.playerId}
        connected={connected}
        message={message}
        onKick={kick}
        onLeave={leave}
      />
    );
  } else if (session) {
    screen = <p className="m-auto text-xl font-bold">Rejoining room {session.roomCode}…</p>;
  }

  return <main className="mx-auto flex min-h-dvh max-w-md flex-col p-6">{screen}</main>;
}
