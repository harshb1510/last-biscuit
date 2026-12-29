import type { Action, Biscuit, Face, Flavour } from "../../shared/events.ts";

/** How each flavour looks. The shapes differ too, so colour is never the only clue. */
export const FLAVOUR_STYLE: Record<Flavour, { name: string; color: string; path: string }> = {
  ginger: {
    name: "Ginger",
    color: "var(--color-ginger)",
    path: "M50 5a45 45 0 1 0 0 90a45 45 0 1 0 0-90z",
  },
  cocoa: {
    name: "Cocoa",
    color: "var(--color-cocoa)",
    path: "M20 7h60a13 13 0 0 1 13 13v60a13 13 0 0 1-13 13h-60a13 13 0 0 1-13-13v-60a13 13 0 0 1 13-13z",
  },
  berry: { name: "Berry", color: "var(--color-berry)", path: scalloped(8) },
  mint: {
    name: "Mint",
    color: "var(--color-mint)",
    path: "M50 4L92 27V73L50 96L8 73V27z",
  },
};

export const WILD_STYLE = {
  color: "#fffaf0",
  path: "M50 5a45 45 0 1 0 0 90a45 45 0 1 0 0-90z",
};

export const ACTIONS: Record<Action, { symbol: string; name: string }> = {
  skip: { symbol: "☕", name: "Skip" },
  reverse: { symbol: "🥄", name: "Stir" },
  plus2: { symbol: "+2", name: "Crumbs" },
  duel: { symbol: "⚡", name: "Duel" },
  wild: { symbol: "★", name: "Any" },
};

export const isAction = (face: Face): face is Action => face in ACTIONS;

/** For example "Berry 4", "Mint Duel" or "Any flavour". */
export function describe({ flavour, face }: Biscuit): string {
  if (!flavour) return "Any flavour";
  return `${FLAVOUR_STYLE[flavour].name} ${isAction(face) ? ACTIONS[face].name : face}`;
}

/** A flower outline: equal arcs between points on a circle. */
function scalloped(bumps: number): string {
  const points = Array.from({ length: bumps }, (_, i) => {
    const angle = (i / bumps) * 2 * Math.PI;
    return `${(50 + 38 * Math.cos(angle)).toFixed(1)} ${(50 + 38 * Math.sin(angle)).toFixed(1)}`;
  });
  const arcs = [...points.slice(1), points[0]].map((point) => `A15.5 15.5 0 0 1 ${point}`);
  return `M${points[0]}${arcs.join("")}z`;
}
