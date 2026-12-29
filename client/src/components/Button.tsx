import type { ButtonHTMLAttributes } from "react";

const COLORS = {
  primary: "bg-ink text-cream",
  secondary: "bg-white text-ink",
  urgent: "bg-chai text-ink",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof COLORS;
}

export function Button({ variant = "primary", className = "", ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-14 rounded-2xl border-2 border-ink px-5 text-lg font-bold active:translate-y-0.5 disabled:opacity-40 ${COLORS[variant]} ${className}`}
    />
  );
}
