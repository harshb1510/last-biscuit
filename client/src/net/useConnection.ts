import { useEffect, useState } from "react";
import type { ServerStats } from "../../../shared/events.ts";
import { socket } from "./socket.ts";

const PING_EVERY_MS = 2_000;

export function useConnection() {
  const [connected, setConnected] = useState(socket.connected);
  const [online, setOnline] = useState(0);
  const [rttMs, setRttMs] = useState<number | null>(null);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => {
      setConnected(false);
      setRttMs(null);
    };
    const onStats = (stats: ServerStats) => setOnline(stats.online);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("server:stats", onStats);
    socket.connect();

    const pingTimer = setInterval(() => {
      if (!socket.connected) return;
      const sentAt = performance.now();
      socket.timeout(PING_EVERY_MS).emit("net:ping", (error) => {
        if (!error) setRttMs(Math.round(performance.now() - sentAt));
      });
    }, PING_EVERY_MS);

    // Only the listeners are removed: the socket itself outlives components.
    return () => {
      clearInterval(pingTimer);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("server:stats", onStats);
    };
  }, []);

  return { connected, online, rttMs };
}
