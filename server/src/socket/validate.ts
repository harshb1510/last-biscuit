import {
  AVATARS,
  CODE_LENGTH,
  FLAVOURS,
  type Move,
  NAME_MAX_LENGTH,
  type Profile,
  type Session,
  type Tap,
} from "../../../shared/events.ts";
import { PlayerError } from "../PlayerError.ts";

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
  if (!cleanName) throw new PlayerError("Enter your name first.");
  if (cleanName.length > NAME_MAX_LENGTH) {
    throw new PlayerError(`Names can have up to ${NAME_MAX_LENGTH} characters.`);
  }
  if (typeof avatar !== "string" || !AVATARS.includes(avatar)) {
    throw new PlayerError("Pick an avatar from the list.");
  }
  return { name: cleanName, avatar };
}

export function parseJoin(value: unknown): { code: string; profile: Profile } {
  const { code, profile } = fields(value);
  return { code: parseCode(code), profile: parseProfile(profile) };
}

export function parseCode(value: unknown): string {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (code.length !== CODE_LENGTH) throw new PlayerError(`Room codes have ${CODE_LENGTH} letters.`);
  return code;
}

export function parseSession(value: unknown): Session {
  const { roomCode, playerId, token } = fields(value);
  if (typeof roomCode !== "string" || typeof playerId !== "string" || typeof token !== "string") {
    throw new PlayerError("You're no longer in that room.");
  }
  return { roomCode, playerId, token };
}

export function parseMove(value: unknown): Move {
  const { biscuitId, flavour, targetId } = fields(value);
  if (typeof biscuitId !== "number") throw new PlayerError("Pick a biscuit to play.");
  return {
    biscuitId,
    flavour: FLAVOURS.find((known) => known === flavour) ?? null,
    targetId: typeof targetId === "string" ? targetId : null,
  };
}

/** Taps get no reply, so a malformed one is simply ignored. */
export function parseTap(value: unknown): Tap | null {
  const { duelId, sawGo } = fields(value);
  return typeof duelId === "string" ? { duelId, sawGo: sawGo === true } : null;
}
