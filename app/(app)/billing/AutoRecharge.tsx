"use client";

import { useActionState, useState } from "react";
import ActionButton from "@/components/ActionButton";
import Form from "@/components/Form";
import { Say } from "@/components/Say";
import { removeMethod, saveAuto } from "./actions";

export default function AutoRecharge({ on: saved, limit, text, problem }: { on: boolean; limit: number; text: string; problem: string | null }) {
  const [state, action, pending] = useActionState(saveAuto, null);
  const [on, setOn] = useState(saved);
  const [most, setMost] = useState(limit);
  return (
    <Form action={action} className="stack">
      <input type="hidden" name="on" value={on ? "1" : "0"} />
      <label className="switch-row">
        <span>
          <b>{on ? "On" : "Off"}</b>
          <small>{text}</small>
        </span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} aria-label="Automatic recharge" />
      </label>
      {problem && <p className="msg bad">{problem}</p>}
      <label className="say-line">
        At most <input type="number" name="limit" min={1} max={10} value={most} onChange={(e) => setMost(Number(e.target.value))} aria-label="Automatic recharges in 30 days" /> times in 30 days
      </label>
      <div className="row">
        <button className="btn ink" disabled={pending || (on === saved && most === limit)}>
          {pending ? "Saving..." : "Save"}
        </button>
        <ActionButton action={removeMethod} label="Remove payment method" busy="Removing..." className="btn plain red" ask={{ title: "Remove the payment method?", text: "Automatic recharge stops, and nothing is charged any more.", yes: "Remove", danger: true }} />
      </div>
      <Say state={state} />
    </Form>
  );
}
