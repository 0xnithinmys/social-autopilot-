import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions";
import { VerifyForm } from "../forms";

export const metadata = { title: "Confirm your email" };

export default async function VerifyPage() {
  const u = await requireUser("session");
  if (u.verified) redirect("/");
  return (
    <>
      <h1>Check your email</h1>
      <p className="lead">
        We sent a code to <b>{u.email}</b>. Your free credits are added when you confirm it.
      </p>
      <VerifyForm />
      <form action={logout}>
        <button className="btn plain wide">Use another email</button>
      </form>
    </>
  );
}
