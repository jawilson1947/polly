import { ForgotForm } from "../forms";

export const metadata = { title: "Reset password · Polly" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1>Reset your password</h1>
      <p className="muted">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      <ForgotForm />
    </>
  );
}
