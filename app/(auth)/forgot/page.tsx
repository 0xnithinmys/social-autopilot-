import { ForgotForm } from "../forms";

export const metadata = { title: "New password" };

export default function ForgotPage() {
  return (
    <>
      <h1>Set a new password</h1>
      <p className="lead">We email you a code to confirm it is you.</p>
      <ForgotForm />
    </>
  );
}
