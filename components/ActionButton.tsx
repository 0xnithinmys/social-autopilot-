"use client";

import { useActionState, useRef, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { poke } from "./Live";
import { toast } from "./Toaster";
import { openTopUp } from "./TopUp";

type Ask = { title: string; text: string; yes: string; danger?: boolean };

/** A button that runs a Server Function. With `ask` it checks first in a small window. */
export default function ActionButton({ action, label, busy, className = "btn", ask, icon }: {
  action: (prev: ActionState) => Promise<ActionState>; label: React.ReactNode; busy: string; className?: string; ask?: Ask; icon?: React.ReactNode;
}) {
  // Said here and not in an effect: after "Publish" or "Disconnect" this button is gone before an effect could run.
  const [, run, pending] = useActionState(async (prev: ActionState) => {
    const said = await action(prev);
    if (said?.ok) {
      toast({ text: said.ok });
      poke();
    }
    if (said?.error) toast({ text: said.error, tone: "bad", action: /credits and you have/.test(said.error) ? { label: "Recharge", run: openTopUp } : undefined });
    return said;
  }, null);
  const [, start] = useTransition();
  const box = useRef<HTMLDialogElement>(null);
  const go = () => {
    box.current?.close();
    start(() => run());
  };
  return (
    <>
      <button type="button" className={className} disabled={pending} onClick={() => (ask ? box.current?.showModal() : go())}>
        {icon}
        {pending ? busy : label}
      </button>
      {ask && (
        <dialog ref={box} className="ask" onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
          <div>
            <h2>{ask.title}</h2>
            <p>{ask.text}</p>
            <div className="ask-end">
              <button type="button" className="btn" onClick={() => box.current?.close()}>
                Cancel
              </button>
              <button type="button" className={`btn ${ask.danger ? "danger" : "ink"}`} onClick={go} autoFocus>
                {ask.yes}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
