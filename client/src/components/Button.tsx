import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
}

export function Button({ variant = "primary", className = "", ...props }: Props) {
  const colors = variant === "primary" ? "bg-ink text-cream" : "bg-white text-ink";
  return (
    <button
      type="button"
      {...props}
      className={`min-h-14 rounded-2xl border-2 border-ink px-5 text-lg font-bold active:translate-y-0.5 disabled:opacity-40 ${colors} ${className}`}
    />
  );
}
