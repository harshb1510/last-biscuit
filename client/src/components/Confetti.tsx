import { useState } from "react";

const COLORS = ["bg-ginger", "bg-cocoa", "bg-berry", "bg-mint", "bg-chai"];
const PIECES = 60;

/** Falls once and is gone. Hidden for people who ask for less motion. */
export function Confetti() {
  // Chosen once, so a re-render can't make the pieces jump.
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      color: COLORS[i % COLORS.length],
      left: `${Math.random() * 100}%`,
      animationDelay: `${Math.random() * 1.2}s`,
      animationDuration: `${2.2 + Math.random() * 1.8}s`,
    })),
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-20 overflow-hidden motion-reduce:hidden">
      {pieces.map(({ color, ...style }, i) => (
        <span key={i} style={style} className={`absolute -top-4 h-3 w-3 animate-fall rounded-sm ${color}`} />
      ))}
    </div>
  );
}
