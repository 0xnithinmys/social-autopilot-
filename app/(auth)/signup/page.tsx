import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { SignupForm } from "../forms";

export const metadata = { title: "Create an account" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/");
  return (
    <>
      <h1>Fly your first post today</h1>
      <p className="lead">Free to start. No card needed.</p>
      <SignupForm />
    </>
  );
}
