"use client";

import { useActionState } from "react";
import { addMyTopics } from "@/app/actions";
import { Say } from "@/components/Say";

export default function AddTopics() {
  const [state, action, pending] = useActionState(addMyTopics, null);
  return (
    <form action={action} className="add">
      <textarea name="topics" className="grow" rows={1} aria-label="Your topics, one per line" placeholder="Add your own topic. Paste several, one per line." required />
      <button className="btn ink" disabled={pending}>
        {pending ? "Adding..." : "Add"}
      </button>
      <Say state={state} />
    </form>
  );
}
