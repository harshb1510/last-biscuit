import { useState } from "react";
import { loadMuted, saveMuted } from "../storage.ts";
import { Button } from "./Button.tsx";

/** Turns sound and vibration on or off. The phone remembers the choice. */
export function SoundButton({ className }: { className?: string }) {
  const [muted, setMuted] = useState(loadMuted);
  const toggle = () => {
    saveMuted(!muted);
    setMuted(!muted);
  };
  return (
    <Button variant="secondary" className={className} aria-pressed={!muted} onClick={toggle}>
      {muted ? "Sound is off" : "Sound is on"}
    </Button>
  );
}
