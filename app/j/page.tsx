import { redirect } from "next/navigation";
import { normalizeCode } from "@/lib/sessions";
import { PollyLogo } from "@/components/Logo";

export const metadata = { title: "Join a poll · Polly" };

async function go(formData: FormData) {
  "use server";
  const code = normalizeCode(String(formData.get("code") ?? ""));
  redirect(code ? `/j/${code}` : "/j");
}

export default function JoinPage() {
  return (
    <main className="phone-card">
      <p className="brand"><PollyLogo size={22} /></p>
      <h1>Join a poll</h1>
      <form action={go} className="stack">
        <label>
          Code shown on the screen
          <input
            name="code"
            required
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            inputMode="text"
            maxLength={8}
            className="code-input"
            placeholder="ABC123"
          />
        </label>
        <button className="btn btn-big" type="submit">Join</button>
      </form>
    </main>
  );
}
