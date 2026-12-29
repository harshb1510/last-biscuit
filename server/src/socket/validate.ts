import {
  AVATARS,
  CODE_LENGTH,
  NAME_MAX_LENGTH,
  type Profile,
  type Session,
  type Tap,
} from "../../../shared/events.ts";
import { RoomError } from "../rooms/RoomManager.ts";

/**
 * TypeScript's types vanish at runtime, and anyone can send anything to an
 * open socket. These functions take `unknown` and return data we can trust.
 */

function fields(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

export function parseProfile(value: unknown): Profile {
  const { name, avatar } = fields(value);

  // Collapses runs of whitespace, including line breaks.
  const cleanName = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  if (!cleanName) throw new RoomError("Enter your name first.");
  if (cleanName.length > NAME_MAX_LENGTH) {
    throw new RoomError(`Names can have up to ${NAME_MAX_LENGTH} characters.`);
  }
  if (typeof avatar !== "string" || !AVATARS.includes(avatar)) {
    throw new RoomError("Pick an avatar from the list.");
  }
  return { name: cleanName, avatar };
}

export function parseJoin(value: unknown): { code: string; profile: Profile } {
  const { code, profile } = fields(value);
  const cleanCode = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (cleanCode.length !== CODE_LENGTH) {
    throw new RoomError(`Room codes have ${CODE_LENGTH} letters.`);
  }
  return { code: cleanCode, profile: parseProfile(profile) };
}

export function parseSession(value: unknown): Session {
  const { roomCode, playerId, token } = fields(value);
  if (typeof roomCode !== "string" || typeof playerId !== "string" || typeof token !== "string") {
    throw new RoomError("You're no longer in that room.");
  }
  return { roomCode, playerId, token };
}

/** Taps get no reply, so a malformed one is simply ignored. */
export function parseTap(value: unknown): Tap | null {
  const { duelId, round, sawGo } = fields(value);
  if (typeof duelId !== "string" || typeof round !== "number") return null;
  return { duelId, round, sawGo: sawGo === true };
}
