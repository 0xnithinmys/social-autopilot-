"use client";

import { useActionState, useState } from "react";
import { planPost, savePost } from "@/app/actions";
import Form from "@/components/Form";
import { Say } from "@/components/Say";

export function EditText({ id, body }: { id: string; body: string }) {
  const [state, action, pending] = useActionState(savePost.bind(null, id), null);
  const [text, setText] = useState(body);
  return (
    <Form action={action} className="stack">
      <textarea name="body" aria-label="Text of the post" className="grow" value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} />
      <div className="row">
        <button className="btn" disabled={pending || text === body}>
          {pending ? "Saving..." : "Save the text"}
        </button>
        <small className="quiet">{text.length.toLocaleString("en-IN")} of 3,000 characters</small>
      </div>
      <Say state={state} />
    </Form>
  );
}

export function PlanTime({ id, at, timeZone, label }: { id: string; at: string; timeZone: string; label: string }) {
  const [state, action, pending] = useActionState(planPost.bind(null, id), null);
  return (
    <Form action={action} className="stack">
      <div className="join">
        <input type="datetime-local" name="at" aria-label={`Day and time (${timeZone})`} defaultValue={at} required />
        <button className="btn" disabled={pending}>
          {pending ? "Saving..." : label}
        </button>
      </div>
      <Say state={state} />
    </Form>
  );
}
