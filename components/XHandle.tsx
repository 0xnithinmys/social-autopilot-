"use client";

import { useActionState } from "react";
import { connectXHandle } from "@/app/actions";
import Form from "./Form";
import { Say } from "./Say";

/** X without its paid API: the username is enough, because the customer publishes the post themselves. */
export function XHandle() {
  const [state, action, pending] = useActionState(connectXHandle, null);
  return (
    <Form action={action} className="stack">
      <div className="join">
        <input name="handle" aria-label="Your X username" placeholder="@yourbusiness" autoComplete="off" maxLength={60} required />
        <button className="btn" disabled={pending}>
          {pending ? "Adding..." : "Add X"}
        </button>
      </div>
      <p className="quiet">Kite writes your X posts, and you publish each one with one tap. We never ask for your X password. X adds half the credits of a post.</p>
      <Say state={state} />
    </Form>
  );
}
