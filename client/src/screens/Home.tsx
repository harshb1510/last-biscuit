import { type FormEvent, useState } from "react";
import {
  AVATARS,
  CODE_LENGTH,
  GAME_NAME,
  NAME_MAX_LENGTH,
  type Profile,
} from "../../../shared/events.ts";
import { Button } from "../components/Button.tsx";
import { codeFromUrl } from "../net/joinLink.ts";
import { loadProfile, saveProfile } from "../storage.ts";

interface Props {
  connected: boolean;
  message: string;
  onCreate: (profile: Profile) => Promise<void>;
  onJoin: (code: string, profile: Profile) => Promise<void>;
}

const inputStyle = "min-h-14 w-full rounded-2xl border-2 border-ink bg-white px-4";

export function Home({ connected, message, onCreate, onJoin }: Props) {
  const [profile, setProfile] = useState(loadProfile);
  const [code, setCode] = useState(codeFromUrl);
  const [busy, setBusy] = useState(false);

  const ready = connected && !busy && profile.name.trim() !== "";

  async function run(action: () => Promise<void>) {
    saveProfile(profile);
    setBusy(true);
    await action();
    setBusy(false);
  }

  function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (ready && code.length === CODE_LENGTH) void run(() => onJoin(code, profile));
  }

  return (
    <form onSubmit={handleJoin} className="flex flex-col gap-6">
      <header>
        <h1 className="text-5xl font-black tracking-tight">{GAME_NAME}</h1>
        <p className="mt-2 text-lg">Win the duel, win the last biscuit.</p>
      </header>

      <label className="font-bold">
        Your name
        <input
          className={`${inputStyle} mt-2 text-lg`}
          value={profile.name}
          onChange={(event) => setProfile({ ...profile, name: event.target.value })}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="given-name"
        />
      </label>

      <fieldset>
        <legend className="font-bold">Your avatar</legend>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {AVATARS.map((avatar) => (
            <button
              key={avatar}
              type="button"
              aria-label={avatar}
              aria-pressed={avatar === profile.avatar}
              onClick={() => setProfile({ ...profile, avatar })}
              className="aspect-square rounded-xl border-2 border-transparent text-3xl aria-pressed:border-ink aria-pressed:bg-white"
            >
              {avatar}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="code" className="font-bold">
          Room code
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="code"
            className={`${inputStyle} min-w-0 text-2xl font-black tracking-[0.3em] uppercase`}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^a-z]/gi, "").toUpperCase())}
            maxLength={CODE_LENGTH}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button type="submit" disabled={!ready || code.length !== CODE_LENGTH}>
            Join
          </Button>
        </div>
      </div>

      <Button variant="secondary" disabled={!ready} onClick={() => run(() => onCreate(profile))}>
        Create a new room
      </Button>

      <p role="status" className="min-h-6 font-bold text-chai-dark">
        {message || (connected ? "" : "Connecting…")}
      </p>
    </form>
  );
}
