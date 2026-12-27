"use client";

import { useActionState } from "react";
import { giftCredits } from "@/app/actions";
import { Say } from "@/components/Say";

export default function GiftForm({ workspace }: { workspace: string }) {
  const [state, action, pending] = useActionState(giftCredits, null);
  return (
    <form action={action} className="join">
      <input type="hidden" name="workspace" value={workspace} />
      <input type="number" name="credits" min={1} max={5000} aria-label="Credits" required />
      <button className="btn sm" disabled={pending}>
        Give
      </button>
      <Say state={state} />
    </form>
  );
}
