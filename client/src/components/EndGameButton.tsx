import { useState } from "react";
import { Button } from "./Button.tsx";

interface Props {
  disabled: boolean;
  className?: string;
  onEnd: () => void;
}

/** Asks for a second tap, because it stops the game for the whole room. */
export function EndGameButton({ disabled, className, onEnd }: Props) {
  const [asked, setAsked] = useState(false);
  return (
    <Button
      variant={asked ? "urgent" : "secondary"}
      className={className}
      disabled={disabled}
      onClick={asked ? onEnd : () => setAsked(true)}
    >
      {asked ? "Tap again to end it" : "End game for everyone"}
    </Button>
  );
}
