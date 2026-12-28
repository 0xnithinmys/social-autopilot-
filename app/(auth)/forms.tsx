"use client";

import Link from "next/link";
import { useActionState } from "react";
import Form from "@/components/Form";
import { Say } from "@/components/Say";
import { forgot, login, resend, signup, verify } from "./actions";

const Submit = ({ pending, children, busy }: { pending: boolean; busy: string; children: React.ReactNode }) => (
  <button className="btn ink big wide" disabled={pending}>
    {pending ? busy : children}
  </button>
);

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, null);
  return (
    <Form action={action} className="stack">
      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" type="text" autoComplete="name" required maxLength={80} />
      </div>
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="password">
          Password <small>at least 10 characters</small>
        </label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <Submit pending={pending} busy="Creating your account...">Create account</Submit>
      <Say state={state} />
      <p className="quiet">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </Form>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <Form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <Submit pending={pending} busy="Signing in...">Sign in</Submit>
      <Say state={state} />
      <p className="quiet">
        <Link href="/forgot">Forgot your password?</Link>
      </p>
      <p className="quiet">
        New to Guava Kite? <Link href="/signup">Create an account</Link>
      </p>
    </Form>
  );
}

const Code = () => (
  <div className="field">
    <label htmlFor="code">6-digit code</label>
    <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={9} className="code-input" />
  </div>
);

export function VerifyForm() {
  const [state, action, pending] = useActionState(verify, null);
  const [again, send, sending] = useActionState(resend, null);
  return (
    <>
      <Form action={action} className="stack">
        <Code />
        <Submit pending={pending} busy="Checking...">Confirm</Submit>
        <Say state={state} />
      </Form>
      <form action={send} className="stack" >
        <button className="btn plain wide" disabled={sending}>
          {sending ? "Sending..." : "Send a new code"}
        </button>
        <Say state={again} />
      </form>
    </>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgot, { step: "email" });
  return (
    <Form action={action} className="stack" key={state.step}>
      <input type="hidden" name="step" value={state.step} />
      {state.step === "email" ? (
        <>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" defaultValue={state.email} required />
          </div>
          <Submit pending={pending} busy="Sending...">Send me a code</Submit>
        </>
      ) : (
        <>
          <input type="hidden" name="email" value={state.email} />
          <p className="msg">If {state.email} has an account, a code is on its way.</p>
          <Code />
          <div className="field">
            <label htmlFor="password">
              New password <small>at least 10 characters</small>
            </label>
            <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
          </div>
          <Submit pending={pending} busy="Saving...">Set new password</Submit>
        </>
      )}
      <Say state={state.error ? { error: state.error } : null} />
      <p className="quiet">
        <Link href="/login">Back to sign in</Link>
      </p>
    </Form>
  );
}
