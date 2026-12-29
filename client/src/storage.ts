import { AVATARS, type Profile, type Session } from "../../shared/events.ts";

const SESSION_KEY = "last-biscuit:session";
const PROFILE_KEY = "last-biscuit:profile";
const MUTED_KEY = "last-biscuit:muted";

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export const loadSession = () => read<Session>(SESSION_KEY);

export function saveSession(session: Session | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

/** Remembers the last name and avatar, or starts with a random avatar. */
export function loadProfile(): Profile {
  const randomAvatar = AVATARS[Math.floor(Math.random() * AVATARS.length)]!;
  return read<Profile>(PROFILE_KEY) ?? { name: "", avatar: randomAvatar };
}

export function saveProfile(profile: Profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export const loadMuted = () => read<boolean>(MUTED_KEY) ?? false;

export function saveMuted(muted: boolean) {
  localStorage.setItem(MUTED_KEY, JSON.stringify(muted));
}
