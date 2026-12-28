"use client";

import { useActionState, useState } from "react";
import { planPost, savePost } from "@/app/actions";
import Form from "@/components/Form";
import { Say } from "@/components/Say";
import type { Platform } from "@/lib/types";
import { BODY_MAX, bodyLength } from "@/lib/xtext";

export function EditText({ id, body, platform }: { id: string; body: string; platform: Platform }) {
  const [state, action, pending] = useActionState(savePost.bind(null, id), null);
  const [text, setText] = useState(body);
  const [n, max] = [bodyLength(platform, text), BODY_MAX[platform]];
  return (
    <Form action={action} className="stack">
      <textarea name="body" aria-label="Text of the post" className="grow" value={text} onChange={(e) => setText(e.target.value)} maxLength={platform === "x" || platform === "threads" ? 1000 : max} />
      <div className="row">
        <button className="btn" disabled={pending || text === body || n > max}>
          {pending ? "Saving..." : "Save the text"}
        </button>
        <small className={n > max ? "red" : "quiet"}>{n.toLocaleString("en-IN")} of {max.toLocaleString("en-IN")} characters</small>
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
