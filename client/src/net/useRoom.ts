import { useEffect, useRef, useState } from "react";
import type {
  EndReason,
  GameMode,
  Move,
  Profile,
  Result,
  RoomState,
  Session,
  TableState,
} from "../../../shared/events.ts";
import { loadSession, saveSession } from "../storage.ts";
import { codeFromUrl, showCodeInUrl } from "./joinLink.ts";
import { socket } from "./socket.ts";

const REPLY_TIMEOUT_MS = 5_000;

const END_MESSAGES: Record<EndReason, string> = {
  kicked: "The host removed you from the room.",
  replaced: "You opened the game somewhere else, so this page stopped.",
};

/** A link to a different room wins over the room this phone was in before. */
function initialSession(): Session | null {
  const session = loadSession();
  const linkCode = codeFromUrl();
  return linkCode && session?.roomCode !== linkCode ? null : session;
}

export type GameActions = ReturnType<typeof useRoom>;

/** Everything the screens need to know about the room, and the actions they can take. */
export function useRoom() {
  const [connected, setConnected] = useState(socket.connected);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [table, setTable] = useState<TableState | null>(null);
  const [session, setSession] = useState(initialSession);
  const [message, setMessage] = useState("");

  // The socket listeners below are attached once, so they would only ever see
  // the first `session` value. The ref always holds the latest one.
  const sessionRef = useRef(session);

  const enter = (next: Session) => {
    sessionRef.current = next;
    setSession(next);
    saveSession(next);
    showCodeInUrl(next.roomCode);
    setMessage("");
  };

  const exit = (why = "") => {
    sessionRef.current = null;
    setSession(null);
    setRoom(null);
    setTable(null);
    showCodeInUrl(null);
    setMessage(why);
  };

  useEffect(() => {
    // Runs on the first connection and on every reconnection. Each one is a
    // new socket to the server, so the seat has to be claimed again.
    const onConnect = async () => {
      setConnected(true);
      const saved = sessionRef.current;
      if (!saved) return;
      try {
        const result = await socket.timeout(REPLY_TIMEOUT_MS).emitWithAck("room:resume", saved);
        if (result.ok) {
          enter(result.data);
        } else {
          saveSession(null);
          exit(result.error);
        }
      } catch {
        // Dropped before the answer. Keep the session: the next connect retries.
      }
    };
    const onDisconnect = () => setConnected(false);
    const onEnded = (reason: EndReason) => {
      // When replaced, the saved session now belongs to the other tab.
      if (reason === "kicked") saveSession(null);
      exit(END_MESSAGES[reason]);
    };

    // After a reconnect, null means the game ended while we were away. A
    // result already on screen stays until the player closes it.
    const onTable = (next: TableState | null) => {
      setTable((shown) => next ?? (shown?.winnerId ? shown : null));
      setMessage("");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", setRoom);
    socket.on("room:ended", onEnded);
    socket.on("table:state", onTable);
    socket.connect();

    // Only the listeners are removed: the socket itself outlives components.
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", setRoom);
      socket.off("room:ended", onEnded);
      socket.off("table:state", onTable);
    };
  }, []);

  /** Waits for a reply and shows any refusal. Returns null if it didn't work. */
  async function send<T>(request: Promise<Result<T>>): Promise<{ data: T } | null> {
    setMessage("");
    try {
      const result = await request;
      if (result.ok) return { data: result.data };
      setMessage(result.error);
    } catch {
      setMessage("The server didn't answer. Check your connection and try again.");
    }
    return null;
  }

  const request = () => socket.timeout(REPLY_TIMEOUT_MS);

  return {
    connected,
    room,
    table,
    session,
    message,

    async create(profile: Profile) {
      const reply = await send<Session>(request().emitWithAck("room:create", profile));
      if (reply) enter(reply.data);
    },
    async join(code: string, profile: Profile) {
      const reply = await send<Session>(request().emitWithAck("room:join", { code, profile }));
      if (reply) enter(reply.data);
    },
    async leave() {
      const reply = await send(request().emitWithAck("room:leave"));
      if (!reply) return;
      saveSession(null);
      exit();
    },
    async kick(playerId: string) {
      await send(request().emitWithAck("host:kick", playerId));
    },
    async addBot() {
      await send(request().emitWithAck("host:addBot"));
    },
    async start(mode: GameMode) {
      await send(request().emitWithAck("host:start", mode));
    },
    async reset() {
      await send(request().emitWithAck("host:reset"));
    },
    async play(move: Move) {
      await send(request().emitWithAck("table:play", move));
    },
    async draw() {
      await send(request().emitWithAck("table:draw"));
    },
    async keep() {
      await send(request().emitWithAck("table:keep"));
    },
    async call() {
      await send(request().emitWithAck("table:call"));
    },
    async catchOut(playerId: string) {
      await send(request().emitWithAck("table:catch", playerId));
    },
    tap(duelId: string, sawGo: boolean) {
      socket.emit("duel:tap", { duelId, sawGo });
    },
    closeTable() {
      setTable(null);
    },
  };
}
