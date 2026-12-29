import { useEffect, useState } from "react";
import type { RoomState, TableState } from "../../../shared/events.ts";
import { socket } from "./socket.ts";

const REPLY_TIMEOUT_MS = 5_000;

/** Follows a room without a seat in it. Works for a TV that nobody is touching. */
export function useScreen(code: string) {
  const [connected, setConnected] = useState(socket.connected);
  const [room, setRoom] = useState<RoomState | null>(null);
  /** The latest view of each table by id, including the ones that have finished. */
  const [tables, setTables] = useState<Record<string, TableState>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    // Every reconnection is a new socket to the server, so it has to ask again.
    const onConnect = async () => {
      setConnected(true);
      try {
        const result = await socket.timeout(REPLY_TIMEOUT_MS).emitWithAck("screen:watch", code);
        setError(result.ok ? "" : result.error);
        if (!result.ok) setRoom(null);
      } catch {
        // Dropped before the answer. The next connect asks again.
      }
    };
    const onDisconnect = () => setConnected(false);
    const onTable = (table: TableState) => setTables((known) => ({ ...known, [table.id]: table }));

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", setRoom);
    socket.on("screen:table", onTable);
    socket.connect();
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", setRoom);
      socket.off("screen:table", onTable);
    };
  }, [code]);

  return { connected, room, tables, error };
}
