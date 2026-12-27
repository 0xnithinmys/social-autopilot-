"use client";

import { useActionState } from "react";
import { closeAccount, savePassword } from "@/app/actions";
import { Say } from "@/components/Say";

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(savePassword, null);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <div className="field">
        <label htmlFor="current">Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div className="field">
        <label htmlFor="next">
          New password <small>at least 10 characters</small>
        </label>
        <input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <button className="btn" disabled={pending}>
        {pending ? "Saving..." : "Change password"}
      </button>
      <Say state={state} />
    </form>
  );
}

export function CloseForm() {
  const [state, action, pending] = useActionState(closeAccount, null);
  return (
    <form action={action} className="stack">
      <div className="field">
        <label htmlFor="confirm-email">Type your email address to confirm</label>
        <input id="confirm-email" name="email" type="email" autoComplete="off" required />
      </div>
      <button className="btn danger" disabled={pending}>
        {pending ? "Deleting..." : "Delete my account"}
      </button>
      <Say state={state} />
    </form>
  );
}
