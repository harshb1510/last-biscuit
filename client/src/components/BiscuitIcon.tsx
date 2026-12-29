import type { Biscuit } from "../../../shared/events.ts";
import { ACTIONS, FLAVOUR_STYLE, isAction, WILD_STYLE } from "../biscuits.ts";

/** Drawn in SVG, so it stays sharp at any size and needs no image files. */
export function BiscuitIcon({ biscuit, className = "" }: { biscuit: Biscuit; className?: string }) {
  const { flavour, face } = biscuit;
  const { color, path } = flavour ? FLAVOUR_STYLE[flavour] : WILD_STYLE;
  const symbol = isAction(face) ? ACTIONS[face].symbol : face;

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d={path} fill={color} stroke="var(--color-ink)" strokeWidth="5" strokeLinejoin="round" />
      {flavour ? (
        // The ring of pricked holes that makes it read as a biscuit.
        <circle
          cx="50"
          cy="50"
          r="31"
          fill="none"
          stroke="var(--color-ink)"
          strokeOpacity="0.45"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="0 10.82"
        />
      ) : (
        Object.values(FLAVOUR_STYLE).map((style, i) => (
          <circle
            key={style.name}
            cx={50 + 31 * Math.cos((i / 4) * 2 * Math.PI)}
            cy={50 + 31 * Math.sin((i / 4) * 2 * Math.PI)}
            r="8"
            fill={style.color}
            stroke="var(--color-ink)"
            strokeWidth="2.5"
          />
        ))
      )}
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={symbol.length > 1 && face === "plus2" ? 30 : 36}
        fontWeight="900"
        fill="var(--color-ink)"
      >
        {symbol}
      </text>
    </svg>
  );
}
