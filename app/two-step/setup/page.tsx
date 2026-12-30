import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth/session";
import { beginTotpSetup, pendingSetupSecret } from "@/lib/auth/mfa";
import { otpauthUri } from "@/lib/auth/totp";
import { logoutAction } from "@/app/(auth)/actions";
import { SetupForm } from "./SetupForm";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Set up two-step sign-in · Polly" };
export const dynamic = "force-dynamic";

export default async function TwoStepSetupPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.totpEnabled) {
    return (
      <>
        <h1>Two-step sign-in is on</h1>
        <p className="muted">Each sign-in asks for a code from your authenticator app. If you don&apos;t have your phone, use one of your recovery codes instead.</p>
        <p className="small muted">Lost both? {user.isPlatformAdmin ? "Another platform admin" : `Your organization's Polly admin, or ${SUPPORT_EMAIL},`} can reset it for you.</p>
        <p><Link className="btn" href={user.isPlatformAdmin ? "/platform" : "/admin"}>Continue</Link></p>
      </>
    );
  }
  const secret = (await pendingSetupSecret(user.id)) ?? (await beginTotpSetup(user.id));
  const qrSvg = await QRCode.toString(otpauthUri(secret, user.email), { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return (
    <>
      <h1>Set up two-step sign-in</h1>
      <p className="muted">
        {user.isPlatformAdmin
          ? "Platform admin accounts need a second step at sign-in. This takes about a minute."
          : "Add a second step at sign-in to protect your account."}
      </p>
      <ol className="steps">
        <li>
          Open an authenticator app on your phone (Microsoft Authenticator, Google Authenticator, 1Password, Authy or similar) and add an account by scanning this code:
          <div className="qr qr-setup" dangerouslySetInnerHTML={{ __html: qrSvg }} role="img" aria-label="QR code for your authenticator app" />
          <details>
            <summary className="small">Can&apos;t scan? Enter this key instead</summary>
            <code className="secret-key">{secret.match(/.{1,4}/g)?.join(" ")}</code>
            <p className="small muted">Account: {user.email} · Type: time-based</p>
          </details>
        </li>
        <li>Enter the 6-digit code the app shows:</li>
      </ol>
      <SetupForm continueHref={user.isPlatformAdmin ? "/platform" : "/admin"} />
      {user.isPlatformAdmin ? (
        <form action={logoutAction}>
          <button className="btn-link small">Sign out instead</button>
        </form>
      ) : (
        <p className="small"><Link href="/admin">Not now</Link></p>
      )}
    </>
  );
}
