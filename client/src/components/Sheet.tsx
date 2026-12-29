import type { ReactNode } from "react";
import { Button } from "./Button.tsx";

interface Props {
  title: string;
  children: ReactNode;
  onCancel: () => void;
}

/** A panel that slides over the bottom of the screen, within thumb reach. */
export function Sheet({ title, children, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-end bg-ink/60">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="mx-auto w-full max-w-md rounded-t-3xl bg-cream p-6"
      >
        <h2 className="text-2xl font-black">{title}</h2>
        <div className="my-5 grid grid-cols-2 gap-3">{children}</div>
        <Button variant="secondary" className="w-full" onClick={onCancel}>
          Cancel
        </Button>
      </section>
    </div>
  );
}
