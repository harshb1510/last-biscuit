import type { GameServer } from "./server.ts";

/** Wires every socket event to its handler. */
export function registerSocketHandlers(io: GameServer) {
  const broadcastStats = () => {
    io.emit("server:stats", { online: io.engine.clientsCount });
  };

  io.on("connection", (socket) => {
    broadcastStats();

    socket.on("net:ping", (ack) => {
      // Input comes from the network, so TypeScript can't guarantee its shape.
      if (typeof ack === "function") ack();
    });

    socket.on("disconnect", broadcastStats);
  });
}
