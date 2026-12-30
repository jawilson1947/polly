import "server-only";
import { serverEnv } from "@/lib/env";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/site";

type Message = { to: string; subject: string; text: string; html: string };

function parseFrom(from: string): { email: string; name?: string } {
  const m = from.match(/^\s*(.*?)\s*<\s*([^>]+)\s*>\s*$/);
  return m ? { name: m[1] || undefined, email: m[2] } : { email: from.trim() };
}

/**
 * Sends an email through SendGrid's v3 API. Without SENDGRID_API_KEY (local
 * development), the message is printed to the server console instead.
 */
export async function sendEmail(msg: Message): Promise<void> {
  const env = serverEnv();
  if (!env.SENDGRID_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new Error("SENDGRID_API_KEY is not set.");
    console.log(`\n--- EMAIL (not sent: SENDGRID_API_KEY missing) ---\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n---\n`);
    return;
  }
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SENDGRID_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: msg.to }] }],
      from: parseFrom(env.EMAIL_FROM),
      subject: msg.subject,
      content: [
        { type: "text/plain", value: msg.text },
        { type: "text/html", value: msg.html },
      ],
      tracking_settings: { click_tracking: { enable: false, enable_text: false } },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`SendGrid error ${res.status}: ${detail.slice(0, 300)}`);
  }
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Absolute URL of the logo image (emails can only show images by full address). */
const logoUrl = () => `${serverEnv().APP_URL.replace(/\/$/, "")}/brand/polly-mark-128.png`;

function layout(heading: string, body: string, buttonText: string, link: string, footer: string, extraHtml = ""): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#1a1a1a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:520px;background:#fff;border-radius:8px;padding:32px" cellpadding="0" cellspacing="0"><tr><td>
<p style="margin:0 0 4px;font-size:22px;font-weight:900;font-family:Nunito,Segoe UI,Arial,sans-serif;color:#0F3B37"><img src="${logoUrl()}" width="30" height="30" alt="" style="vertical-align:middle;margin-right:6px;border:0">Polly</p>
<h1 style="font-size:22px;margin:16px 0">${escape(heading)}</h1>
<p style="font-size:15px;line-height:1.5;margin:0 0 24px">${body}</p>
<p style="margin:0 0 24px"><a href="${escape(link)}" style="background:#0B7A6D;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;display:inline-block">${escape(buttonText)}</a></p>
${extraHtml}<p style="font-size:13px;color:#6b6b6b;line-height:1.5;margin:0">${escape(footer)}<br>If the button doesn't work, copy this link:<br><span style="word-break:break-all">${escape(link)}</span></p>
</td></tr></table></td></tr></table></body></html>`;
}

export function inviteEmail(opts: { to: string; orgName: string; role: string; inviterName: string; link: string; twoStepUrl?: string; addinSetupUrl?: string; manifestUrl?: string }): Message {
  const roleText = opts.role === "admin" ? "an admin" : "a facilitator";
  const intro = `${opts.inviterName} invited you to join ${opts.orgName} on Polly as ${roleText}.`;
  const footer = "This invitation expires in 7 days.";
  // Everyone gets the PowerPoint add-in setup link; organization admins also get the manifest for their IT department.
  const admin = opts.role === "admin" && opts.manifestUrl;
  const addinIntro = admin
    ? `Your Microsoft 365 admin can install the add-in once for everyone in ${opts.orgName}, or people can install it themselves.`
    : "If Polly isn't in your PowerPoint yet, you can install it yourself.";
  const addinText = opts.addinSetupUrl
    ? `\n\nUsing PowerPoint? ${addinIntro}\nSetup steps (after you sign in): ${opts.addinSetupUrl}${admin ? `\nManifest file: ${opts.manifestUrl}` : ""}`
    : "";
  const addinHtml = opts.addinSetupUrl
    ? `<div style="border-top:1px solid #e3e5e8;padding-top:20px;margin:0 0 24px">
<p style="font-size:15px;font-weight:700;margin:0 0 8px;color:#0F3B37">Set up the PowerPoint add-in</p>
<p style="font-size:14px;line-height:1.5;margin:0 0 8px">Polly puts polls right on your PowerPoint slides. ${escape(addinIntro)}</p>
<p style="font-size:14px;line-height:1.5;margin:0"><a href="${escape(opts.addinSetupUrl)}" style="color:#0B7A6D;font-weight:600">See the setup steps</a> (after you sign in)${admin ? ` · <a href="${escape(opts.manifestUrl!)}" style="color:#0B7A6D;font-weight:600">Download the manifest file</a>` : ""}</p>
</div>`
    : "";
  const twoStep = `Two-step sign-in is optional but recommended${opts.role === "admin" ? ", especially for admins" : ""}. It asks for a code from an app on your phone as well as your password.`;
  const twoStepText = opts.twoStepUrl ? `\n\nKeep your account safe: ${twoStep}\nSet it up (after you sign in): ${opts.twoStepUrl}` : "";
  const twoStepHtml = opts.twoStepUrl
    ? `<div style="border-top:1px solid #e3e5e8;padding-top:20px;margin:0 0 24px">
<p style="font-size:15px;font-weight:700;margin:0 0 8px;color:#0F3B37">Keep your account safe</p>
<p style="font-size:14px;line-height:1.5;margin:0">${escape(twoStep)} <a href="${escape(opts.twoStepUrl)}" style="color:#0B7A6D;font-weight:600">Set it up</a> (after you sign in)</p>
</div>`
    : "";
  return {
    to: opts.to,
    subject: `You're invited to ${opts.orgName} on Polly`,
    text: `${intro}\n\nSet your password and sign in:\n${opts.link}${addinText}${twoStepText}\n\n${footer}`,
    html: layout(`Join ${opts.orgName}`, escape(intro) + " Set a password to get started.", "Accept invitation", opts.link, footer, addinHtml + twoStepHtml),
  };
}

/** Billing reminders and receipts. */
export function billingEmail(opts: { to: string; subject: string; heading: string; lines: string[]; buttonText: string; link: string }): Message {
  const footer = `Questions? Write to ${SUPPORT_EMAIL} or call ${SUPPORT_PHONE}.`;
  return {
    to: opts.to,
    subject: opts.subject,
    text: `${opts.lines.join("\n\n")}\n\n${opts.buttonText}:\n${opts.link}\n\n${footer}`,
    html: layout(opts.heading, opts.lines.map(escape).join("<br><br>"), opts.buttonText, opts.link, footer),
  };
}

export function resetEmail(opts: { to: string; link: string }): Message {
  const footer = "This link expires in 1 hour. If you didn't ask to reset your password, ignore this email.";
  return {
    to: opts.to,
    subject: "Reset your Polly password",
    text: `Someone asked to reset the password for this Polly account.\n\nChoose a new password:\n${opts.link}\n\n${footer}`,
    html: layout("Reset your password", "Someone asked to reset the password for this Polly account.", "Choose a new password", opts.link, footer),
  };
}

export function twoStepResetEmail(opts: { to: string; byName: string; link: string }): Message {
  const lines = [
    `${opts.byName} turned off two-step sign-in for your Polly account, so you can sign in with just your password or Google. You've been signed out everywhere.`,
    "To turn it back on, sign in and choose Two-step sign-in at the top of the page. You can then delete the old Polly entry from your authenticator app.",
  ];
  const footer = `If you didn't ask for this, change your password and write to ${SUPPORT_EMAIL}.`;
  return {
    to: opts.to,
    subject: "Two-step sign-in was turned off for your Polly account",
    text: `${lines.join("\n\n")}\n\nSign in:\n${opts.link}\n\n${footer}`,
    html: layout("Two-step sign-in was turned off", lines.map(escape).join("<br><br>"), "Sign in", opts.link, footer),
  };
}

export function platformAdminEmail(opts: { to: string; inviterName: string; link: string; hasPassword: boolean }): Message {
  const intro = `${opts.inviterName} made you a Polly platform admin. Platform admins set up organizations and their users.`;
  const footer = opts.hasPassword ? "You'll be asked to set up two-step sign-in the next time you sign in." : "This invitation expires in 7 days. You'll also set up two-step sign-in.";
  return {
    to: opts.to,
    subject: "You're a Polly platform admin",
    text: `${intro}\n\n${opts.hasPassword ? "Sign in" : "Set your password"}:\n${opts.link}\n\n${footer}`,
    html: layout("Polly platform admin", escape(intro), opts.hasPassword ? "Sign in" : "Set your password", opts.link, footer),
  };
}
