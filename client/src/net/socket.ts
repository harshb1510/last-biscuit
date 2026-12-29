import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "../../../shared/events.ts";

/**
 * One socket for the whole app. It lives outside React so re-renders can
 * never open a second connection. With no URL it connects to the origin that
 * served the page, which is right in dev (through Vite) and in production.
 *
 * It connects from useRoom or useScreen, once the listeners are attached, so the
 * first message can't be missed.
 */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  autoConnect: false,
});

// Lets the server measure this phone's delay. Answered here, outside React,
// so rendering can't slow the reply down.
socket.on("net:ping", (ack) => ack());
