import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "../forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentUser()) redirect("/");
  return (
    <>
      <h1>Sign in</h1>
      <p className="lead">Welcome back.</p>
      <LoginForm next={typeof next === "string" ? next : "/"} />
    </>
  );
}
