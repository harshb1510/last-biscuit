import { GAME_NAME } from "../../shared/events.ts";
import { useConnection } from "./net/useConnection.ts";

export function App() {
  const { connected, online, rttMs } = useConnection();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
      <header>
        <h1 className="text-5xl font-black tracking-tight">{GAME_NAME}</h1>
        <p className="mt-3 text-lg">Quick duels for the tea break.</p>
      </header>

      <section aria-live="polite" className="rounded-2xl border-2 border-ink bg-white p-5">
        <p className={`text-xl font-bold ${connected ? "text-leaf" : "text-chai"}`}>
          {connected ? "Connected" : "Connecting…"}
        </p>
        {connected && (
          <p className="mt-1 tabular-nums">
            {online} online, {rttMs === null ? "measuring delay" : `${rttMs} ms round trip`}
          </p>
        )}
      </section>
    </main>
  );
}
