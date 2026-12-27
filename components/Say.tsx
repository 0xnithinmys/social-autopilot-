"use client";

import { useEffect } from "react";
import type { ActionState } from "@/app/actions";
import { toast } from "./Toaster";
import { TopUpButton } from "./TopUp";

/** The answer to a form: good news as a message in the corner, a problem next to the button that caused it. */
export function Say({ state }: { state: ActionState | undefined }) {
  useEffect(() => {
    if (state?.ok) toast({ text: state.ok });
  }, [state]);
  return (
    <div aria-live="polite" className="say">
      {state?.error ? (
        <p className="msg bad">
          {state.error} {/credits and you have/.test(state.error) && <TopUpButton className="link">Recharge</TopUpButton>}
        </p>
      ) : null}
    </div>
  );
}
